"""ASEC59 — garde d'ÉCRITURE ACL des gestes GED restés sans ACL.

Sortie de ``views.py`` (fichier-mur, budget 0 ligne nette — C20) : les gestes
qui modifient un document exigent l'ACL d'écriture
(``selectors.assert_acl_niveau(…, 'ecriture')``, 403 comme ``purger``).
"""
from rest_framework.exceptions import NotFound, PermissionDenied

from . import selectors
from .liens import fin_de_lien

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
