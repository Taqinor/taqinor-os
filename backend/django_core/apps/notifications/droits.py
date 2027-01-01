"""Nul n'est prévenu d'un objet qu'il n'a pas le droit de voir (NT-07)."""
from .module_gating import EVENT_MODULE
from .types_evenements import EventType

#: Module propriétaire → droit de lecture qui ouvre ses écrans.
DROIT_DU_MODULE = {
    'crm': 'crm_voir', 'ventes': 'ventes_voir', 'sav': 'sav_voir',
    'installations': 'installation_voir', 'stock': 'stock_voir',
    'qhse': 'qhse_voir', 'paie': 'paie_voir', 'gestion_projet': 'projet_voir',
}
#: Types hors de la carte des modules, dont l'objet est pourtant une vente.
DROIT_DU_TYPE = {EventType.TRANCHE_A_FACTURER: 'ventes_voir'}
#: Son propre agenda : un commercial terrain n'a pas le CRM mais a ses visites.
SANS_DROIT = frozenset({EventType.APPOINTMENT_REMINDER})


def a_le_droit(user, code):
    """Un compte interne à rôle fin doit porter ``code`` ; un compte hérité
    sans rôle, un administrateur et un compte portail ne sont pas jugés ici."""
    if (not user.role_id or user.portee != user.PORTEE_INTERNE
            or user.is_admin_role):
        return True
    return user.has_erp_permission(code)


def peut_voir(user, event_type):
    """``user`` peut-il ouvrir l'objet qu'annonce ``event_type`` ? Un type
    sans droit connu n'est jamais retenu."""
    if event_type in SANS_DROIT:
        return True
    code = DROIT_DU_TYPE.get(event_type) or DROIT_DU_MODULE.get(
        EVENT_MODULE.get(event_type))
    return code is None or a_le_droit(user, code)


def _achats_a_decider(user, company):
    from apps.installations.selectors import demandes_achat_en_attente
    from apps.stock.selectors import sod_stricte_active
    from core.permissions import _user_has_or_legacy
    if not (user.is_responsable
            and _user_has_or_legacy(user, 'approuver_demande_achat')):
        return 0
    attente = demandes_achat_en_attente(company)
    if sod_stricte_active(company):
        attente = attente.exclude(created_by=user)
    return attente.count()


def _documents_a_decider(user, company):
    from apps.ged.selectors import demandes_approbation_en_attente
    admin = user.is_admin_role or user.is_superuser
    return sum(
        1 for d in demandes_approbation_en_attente(company)
        if d.demandeur_id != user.pk
        and (admin or d.approbateur_id == user.pk
             or (d.approbateur_id is None and user.is_responsable)))


def _automatisations_a_decider(user, company):
    from apps.automation.selectors import approvals_en_attente
    from core.workflow import a_palier_approbateur
    if not a_palier_approbateur(user):
        return 0
    attente = approvals_en_attente(company)
    if not (user.is_admin_role or user.is_superuser):
        attente = attente.exclude(requested_by=user)
    return attente.count()


def _etapes_a_decider(user, company):
    from core.workflow import (
        a_palier_approbateur, decide_sa_propre_demande,
        pending_steps_for_company)
    if not a_palier_approbateur(user):
        return 0
    return sum(1 for etape in pending_steps_for_company(company)
               if not decide_sa_propre_demande(user, etape.instance.demandeur))


#: Une clé par source de la boîte d'approbations ; un test vérifie qu'aucune
#: source de ``reporting.approbations`` n'est oubliée ici.
A_DECIDER = {
    'automation': _automatisations_a_decider,
    'ged': _documents_a_decider,
    'installations': _achats_a_decider,
    'workflow': _etapes_a_decider,
}


def approbations_a_decider(user, company):
    """Le nombre d'approbations en attente que ``user`` peut décider lui-même."""
    return sum(compter(user, company) for compter in A_DECIDER.values())
