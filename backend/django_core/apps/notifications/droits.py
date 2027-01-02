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


def _achats_a_decider(user, company):
    from apps.installations.selectors import demandes_achat_en_attente
    from apps.stock.selectors import sod_stricte_active
    from core.permissions import _user_has_or_legacy
    if not (user.is_responsable
            and _user_has_or_legacy(user, 'approuver_demande_achat')):
        return []
    attente = demandes_achat_en_attente(company)
    if sod_stricte_active(company):
        attente = attente.exclude(created_by=user)
    return list(attente)


def _documents_a_decider(user, company):
    from apps.ged.selectors import demandes_approbation_en_attente
    admin = user.is_admin_role or user.is_superuser
    return [
        d for d in demandes_approbation_en_attente(company)
        if d.demandeur_id != user.pk
        and (admin or d.approbateur_id == user.pk
             or (d.approbateur_id is None and user.is_responsable))]


def _automatisations_a_decider(user, company):
    from apps.automation.selectors import approvals_en_attente
    from core.workflow import a_palier_approbateur
    if not a_palier_approbateur(user):
        return []
    attente = approvals_en_attente(company)
    if not (user.is_admin_role or user.is_superuser):
        attente = attente.exclude(requested_by=user)
    return list(attente)


def _etapes_a_decider(user, company):
    from core.workflow import (
        a_palier_approbateur, decide_sa_propre_demande,
        pending_steps_for_company)
    if not a_palier_approbateur(user):
        return []
    return [etape for etape in pending_steps_for_company(company)
            if not decide_sa_propre_demande(user, etape.instance.demandeur)]


#: Une clé par source de la boîte d'approbations ; un test vérifie qu'aucune
#: source de ``reporting.approbations`` n'est oubliée ici.
A_DECIDER = {
    'automation': _automatisations_a_decider,
    'ged': _documents_a_decider,
    'installations': _achats_a_decider,
    'workflow': _etapes_a_decider,
}


def a_prevenir(source, objet, company,
               event_type=EventType.APPROVAL_REQUESTED):
    """À qui annoncer une demande à décider : les responsables (ou la règle de
    routage) qui PEUVENT la décider ; tous si aucun ne le peut, pour qu'une
    demande ne se perde pas."""
    from .sweeps import _managers
    vises = list(_managers(company, event_type))
    lire = A_DECIDER[source]
    return [u for u in vises if any(
        o.pk == objet.pk for o in lire(u, company))] or vises


def approbations_a_decider(user, company):
    """Le nombre d'approbations en attente que ``user`` peut décider lui-même."""
    return sum(len(lire(user, company)) for lire in A_DECIDER.values())


#: NT-21 — ce que la cloche montre de chaque demande : (ce qu'on demande, qui
#: le demande). Mêmes mots que la page Approbations.
_LIBELLES = {
    'automation': lambda a: (
        a.description or (a.rule.nom if a.rule_id else 'Automatisation'),
        a.requested_by),
    'ged': lambda d: (f'Document {d.document.nom}', d.demandeur),
    'installations': lambda da: (
        f'Réquisition {da.reference}', da.created_by),
    'workflow': lambda e: (
        e.step_def.nom if e.step_def_id else 'Étape', e.instance.demandeur),
}


def mes_approbations(user, company):
    """NT-21 — les approbations que ``user`` peut décider, prêtes à l'être
    depuis la cloche."""
    lignes = []
    for source, lire in A_DECIDER.items():
        for objet in lire(user, company):
            libelle, demandeur = _LIBELLES[source](objet)
            # Le montant d'une réquisition est une estimation d'ACHAT.
            montant = (objet.montant_estime if source == 'installations'
                       and user.can_view_buy_prices else None)
            lignes.append({
                'source': source, 'id': objet.pk, 'libelle': libelle,
                'demandeur': (demandeur.get_full_name() or demandeur.username
                              if demandeur else ''),
                'montant': montant})
    return lignes
