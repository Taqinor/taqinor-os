"""Ce qu'un compte peut lire d'une fiche vaut pour ses fichiers, ses commentaires
et ses activités : UNE portée par type de fiche, lue chez l'app qui la possède.

``resolve_target`` (une fiche nommée), ``pieces_visibles`` (listes, pièce lue par
son numéro) et la GED (document relié à une fiche) lisent ce module. Un type
absent de ``PORTEES`` n'a pas d'autre règle que la société et le droit du module
(``serializers.module_refuse``). Les leads gardent leur règle, plus ancienne
(``crm.selectors.portee_leads``, ACVI6).
"""
from django.db.models import Exists, OuterRef, Q

from .models import ALLOWED_TARGETS


def _clients(user):
    from apps.crm.selectors import client_base_qs
    from core.scoping import scope_client_queryset
    return scope_client_queryset(client_base_qs(user.company), user)


def _devis(user):
    from apps.ventes.selectors_libelles import _devis_visibles
    return _devis_visibles(user)


def _factures(user):
    from apps.ventes.selectors_libelles import _factures_visibles
    return _factures_visibles(user)


def _bons_commande(user):
    from apps.ventes.selectors_libelles import bons_commande_visibles
    return bons_commande_visibles(user)


def _dossiers(user):
    from apps.ventes.selectors_libelles import dossiers_reglementaires_visibles
    return dossiers_reglementaires_visibles(user)


def _chantiers(user):
    from apps.installations.selectors_portee import chantiers_lus
    return chantiers_lus(user)


def _demandes_achat(user):
    from apps.installations.portee_demandes_achat import demandes_du_compte
    return demandes_du_compte(user)


def _tickets(user):
    from apps.sav.selectors_assistant import tickets_visibles
    return tickets_visibles(user)


def _calepinages(user):
    from apps.calepinage.selectors import calepinages_visibles
    return calepinages_visibles(user, inclure_archives=True, inclure_exemples=True)


def _documents(user):
    from apps.ged.selectors import documents_visible_to_user
    return documents_visible_to_user(user)


#: Les fiches de la société que ``user`` ouvre, par type.
PORTEES = {
    ('crm', 'client'): _clients,
    ('ventes', 'devis'): _devis,
    ('facturation', 'facture'): _factures,
    ('ventes', 'boncommande'): _bons_commande,
    ('ventes', 'regulatorydossier'): _dossiers,
    ('installations', 'installation'): _chantiers,
    ('installations', 'demandeachat'): _demandes_achat,
    ('sav', 'ticket'): _tickets,
    ('calepinage', 'calepinage'): _calepinages,
    ('ged', 'document'): _documents,
}


def _portee(user, cible):
    """Les fiches de ce type que ``user`` lit ; ``None`` : aucune borne de plus."""
    if cible not in PORTEES or user is None or not getattr(user, 'company_id', None):
        return None
    if getattr(user, 'is_admin_role', False) or getattr(user, 'is_superuser', False):
        return None
    return PORTEES[cible](user)


def fiche_hors_portee(user, cible, pk):
    """Vrai si la fiche ``pk`` du type ``cible`` ne s'ouvre pas pour ``user``."""
    lisibles = _portee(user, cible)
    return lisibles is not None and not lisibles.filter(pk=pk).exists()


def fiches_hors_portee(user, sauf=()):
    """``Q`` (``content_type``, ``object_id``) : les fiches que ``user`` n'ouvre
    pas. ``sauf`` : types laissés à l'appelant (la GED juge ses documents)."""
    from django.contrib.contenttypes.models import ContentType

    from apps.crm.selectors import portee_leads  # ACVI106 — + périmètre d'entités
    from core.permissions import _user_has_or_legacy

    from .serializers import module_refuse

    ct = ContentType.objects.get(app_label='crm', model='lead')
    visibles = portee_leads(ct.model_class().objects.all(), user)
    if getattr(user, 'role', None) is not None and not _user_has_or_legacy(user, 'crm_voir'):
        visibles = visibles.none()
    hors = Q(content_type=ct) & ~Q(object_id__in=visibles.values('pk'))
    refuses = {app for app, _modele in ALLOWED_TARGETS if module_refuse(user, app)}
    for app_label in refuses:
        hors |= Q(content_type__app_label=app_label)
    for app_label, modele in PORTEES:
        lisibles = None if app_label in refuses or (app_label, modele) in sauf else _portee(user, (app_label, modele))
        if lisibles is not None:
            hors |= (Q(content_type__app_label=app_label, content_type__model=modele)
                     & ~Q(object_id__in=lisibles.order_by().values('pk')))
    return hors


def sans_fiche_lisible(liens, user, champ):
    """``Q`` d'un objet relié à des fiches (``liens``, lignes qui portent
    ``champ`` vers lui) dont AUCUNE ne s'ouvre pour ``user``. Un objet relié à
    rien n'est pas concerné : il garde la règle de son propre module."""
    siens = liens.filter(**{champ: OuterRef('pk')})
    return Q(Exists(siens)) & ~Q(Exists(siens.exclude(
        fiches_hors_portee(user, sauf=[('ged', 'document')]))))
