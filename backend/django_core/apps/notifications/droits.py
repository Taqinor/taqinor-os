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


def mes_approbations(user):
    """NT-21 — les approbations que ``user`` peut décider, prêtes à l'être
    depuis la cloche : celles de la boîte, par ses règles et avec ses mots."""
    from apps.reporting import approbations, approbations_droits
    lignes = approbations.masquer_achats([
        approbations._ligne(source, objet) for source, objet, droit
        in approbations_droits.examiner(approbations_droits.Decideur(user))
        if droit.peut], user)
    return [{'source': ligne['source'], 'id': ligne['id'],
             'libelle': ligne['libelle'], 'montant': ligne['montant'],
             'demandeur': ligne['demandeur'] or ''} for ligne in lignes]
