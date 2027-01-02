"""ASEC59 — garde d'ÉCRITURE ACL des gestes GED restés sans ACL.

Sortie de ``views.py`` (fichier-mur, budget 0 ligne nette — C20) : les gestes
qui modifient un document exigent l'ACL d'écriture
(``selectors.assert_acl_niveau(…, 'ecriture')``, 403 comme ``purger``).
"""
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError

from . import selectors
from .corps_requete import _pk
from .liens import fin_de_lien
from .models import Document, Folder

#: Actions de ``DocumentViewSet`` soumises à l'ACL d'écriture (ASEC59).
ACTIONS_ECRITURE_ASEC59 = (
    'verrouiller', 'deverrouiller', 'office_ouvrir', 'demander_revue',
    'archiver_legalement', 'placer_legal_hold', 'lever_legal_hold',
    'planifier',
)


def exiger_ecriture(document, user, visible=False):
    """403 si ``user`` n'a pas l'écriture sur ``document`` ; avec
    ``visible``, 404 « Document inconnu. » d'abord s'il ne le voit pas."""
    if document is None:
        return
    if visible and not selectors.documents_visible_to_user(
            user).filter(pk=document.pk).exists():
        raise NotFound('Document inconnu.')
    try:
        selectors.assert_acl_niveau(document, user, 'ecriture')
    except PermissionError as exc:
        raise PermissionDenied(str(exc))


def exiger_dossier(folder, user):
    """Ranger dans ``folder`` : 404 s'il ne se lit pas, 403 sans l'écriture."""
    if folder is None or not selectors.folder_lisible(folder, user):
        raise NotFound({'folder': 'Dossier inconnu.'})
    exiger_ecriture(folder, user)
    return folder


def dossier_cible(request):
    """Le dossier où la demande dépose ses fichiers, lu du corps (``folder``) et
    jugé une fois pour tous les dépôts : 400 absent, 404 inconnu, 403 en lecture seule."""
    if not (voulu := request.data.get('folder')):
        raise ValidationError({'folder': 'Le dossier cible est requis.'})
    return exiger_dossier(Folder.objects.filter(
        company=request.user.company, pk=_pk(voulu, 'folder')).first(), request.user)


def document_lu(user, pk):
    """Le document ``pk`` si ``user`` le lit, à sa place ou à la corbeille."""
    siens = Document.objects.filter(pk=pk)
    return siens.filter(pk__in=selectors.document_ids_visibles(user)).first() or siens.filter(
        pk__in=selectors.documents_corbeille(user).values('pk')).first()


class LienEcritureMixin:
    """Un lien vers une fiche que la personne n'ouvre pas n'existe pas pour
    elle. Délier modifie le document : écriture ACL exigée."""

    def get_queryset(self):
        from apps.records.portee_fiches import fiches_hors_portee
        return super().get_queryset().exclude(fiches_hors_portee(self.request.user))

    def perform_destroy(self, instance):
        exiger_ecriture(instance.document, self.request.user)
        super().perform_destroy(instance)


def gardes_d_un_lien_client(action):
    """DT-40 (D-PP-20) — un lien qui sort de la société (partage, dépôt) part
    d'un responsable ou de la direction ; son auteur peut aussi le couper. Dans tous
    les cas il faut le droit « gérer les documents » de la grille des rôles."""
    from authentication.permissions import HasPermissionOrLegacy, IsAdminOrResponsableTier

    class AuteurOuResponsable(IsAdminOrResponsableTier):
        """Le palier responsable, ou la personne qui a créé CE lien."""
        message = "Seul l'auteur du lien, un responsable ou le Directeur peut le couper."

        def has_permission(self, request, view):
            return True  # la règle porte sur le lien, pas sur la route

        def has_object_permission(self, request, view, lien):
            return lien.created_by_id == request.user.pk or super().has_permission(request, view)

    if action in ('create', 'update', 'partial_update'):
        return [HasPermissionOrLegacy('ged_gerer')(), IsAdminOrResponsableTier()]
    return [HasPermissionOrLegacy('ged_gerer')(), AuteurOuResponsable()]


class FinDeLienMixin:
    """Vider la date d'un lien (partage ou dépôt) le rend à trente jours,
    jamais éternel : même règle qu'à la création (D-PP-12)."""

    def perform_update(self, serializer):
        recu = serializer.validated_data
        serializer.save(**({'expires_at': fin_de_lien(recu['expires_at'])} if 'expires_at' in recu else {}))


class PartageEcritureMixin(FinDeLienMixin):
    """Partage public : document visible (404) puis écriture (403).
    company + created_by posés côté serveur (jamais du corps) ; le document
    est validé company-scopé dans le serializer (`validate_document`)."""

    def perform_create(self, serializer):
        exiger_ecriture(serializer.validated_data['document'],
                        self.request.user, visible=True)
        serializer.save(
            company=self.request.user.company,
            created_by=self.request.user,
            expires_at=fin_de_lien(serializer.validated_data.get('expires_at')))

    def perform_update(self, serializer):
        exiger_ecriture(serializer.validated_data.get(
            'document', serializer.instance.document),
            self.request.user, visible=True)
        super().perform_update(serializer)


class PlanificationEcritureMixin:
    """Planifier un document exige l'écriture ACL sur ce document."""

    def perform_create(self, serializer):
        exiger_ecriture(serializer.validated_data.get('document'),
                        self.request.user)
        serializer.save(
            company=self.request.user.company, created_by=self.request.user)
