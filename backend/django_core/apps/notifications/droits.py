"""Nul n'est prévenu d'un objet qu'il n'a pas le droit de voir (NT-07)."""
import copy

from .module_gating import EVENT_MODULE
from .types_evenements import EventType

#: Module propriétaire → droit de lecture qui ouvre ses écrans.
DROIT_DU_MODULE = {
    'crm': 'crm_voir', 'ventes': 'ventes_voir', 'sav': 'sav_voir',
    'installations': 'installation_voir', 'stock': 'stock_voir',
    'qhse': 'qhse_voir', 'paie': 'paie_voir', 'gestion_projet': 'projet_voir',
}
#: Types hors de la carte des modules, dont l'objet est pourtant une vente.
DROIT_DU_TYPE = {EventType.TRANCHE_A_FACTURER: 'ventes_voir',
                 EventType.ADSENGINE_ALERT: 'adsengine_view'}
#: Envoyés à une fonction et non à une personne désignée : qui ne peut pas en
#: ouvrir la page n'est pas prévenu. Ce qu'on confie, décide ou répond à
#: quelqu'un de précis lui parvient toujours, sans lien si besoin.
POUR_QUI_OUVRE = frozenset({
    EventType.BON_COMMANDE_CREE, EventType.DA_SOUMISE_STALE,
    EventType.OUTILLAGE_CALIBRATION_PROCHE,
    EventType.VISITE_TERRAIN_A_VALIDER, EventType.VISITEUR_APPAREIL_PARTAGE,
    EventType.VISITEUR_CONCURRENT_SUSPECTE, EventType.PORTAIL_DEMANDE_CLIENT,
    EventType.MONITORING_RAPPORT, EventType.MONITORING_SOUS_PERFORMANCE,
    EventType.API_WEBHOOK_DESACTIVE,
})
#: Son propre agenda : un commercial terrain n'a pas le CRM mais a ses visites.
SANS_DROIT = frozenset({EventType.APPOINTMENT_REMINDER})


def a_le_droit(user, code):
    """Un compte interne à rôle fin doit porter ``code`` ; un compte hérité
    sans rôle, un administrateur et un compte portail ne sont pas jugés ici."""
    if (not user.role_id or user.portee != user.PORTEE_INTERNE
            or user.is_admin_role):
        return True
    return user.has_erp_permission(code)


def compte_dans(user, company):
    """``user`` tel que cette société le connaît. Une personne de deux sociétés
    a un rôle dans chacune : celui de sa société d'attache ne dit rien de ce
    qu'elle peut voir dans l'autre."""
    if company is None or user.company_id == company.pk:
        return user
    from authentication.active_company import role_dans_societe
    autorise, role = role_dans_societe(user, company.pk)
    if not autorise:
        return user
    ici = copy.copy(user)
    ici.company, ici.role = company, role
    return ici


def _droit_du_lien(link):
    chemin = str(link or '').split('?')[0].strip('/').split('/')[0]
    return DROIT_DU_MODULE.get(
        'installations' if chemin == 'chantiers' else chemin)


def peut_voir(user, event_type, link=None):
    """``user`` peut-il ouvrir l'objet qu'annonce ``event_type`` ? Un type
    sans droit connu n'est jamais retenu. Une ligne qui mène à un écran que la
    personne peut ouvrir (la demande d'un client sur un chantier) passe."""
    if event_type in SANS_DROIT:
        return True
    if event_type == EventType.LEAD_ASSIGNED and link == '':
        return True  # une activité personnelle confiée, pas un prospect
    if event_type in POUR_QUI_OUVRE:
        from .liens import lien_a_ouvrir
        return bool(lien_a_ouvrir(user, event_type, link))
    code = DROIT_DU_TYPE.get(event_type) or DROIT_DU_MODULE.get(
        EVENT_MODULE.get(event_type))
    if code is None or a_le_droit(user, code):
        return True
    autre = _droit_du_lien(link)
    return autre is not None and a_le_droit(user, autre)


def a_prevenir(source, objet, company,
               event_type=EventType.APPROVAL_REQUESTED):
    """À qui annoncer une demande à décider : les responsables (ou la règle de
    routage) qui PEUVENT la décider eux-mêmes, par la règle de la boîte ; tous
    si aucun ne le peut, pour qu'une demande ne se perde pas.

    Une étape réservée à un rôle (fondateur, 02/01/2027) se cherche dans toute
    la société : ses porteurs et le Directeur ne sont pas tous responsables."""
    from apps.reporting.approbations_droits import Decideur, droit_sur
    from .selectors import utilisateurs_internes_actifs
    from .sweeps import _managers
    vises = list(_managers(company, event_type))
    candidats = vises
    if source == 'workflow' and objet.step_def.role_requis.strip():
        candidats = utilisateurs_internes_actifs(company)

    def decide(user):
        droit = droit_sur(source, objet, Decideur(user))
        return droit.peut and droit.au_nom_de is None

    return [u for u in candidats if decide(u)] or vises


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
