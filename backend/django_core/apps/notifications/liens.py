"""NT-08 / NT-09 — la page qu'un clic sur une notification ouvre vraiment.

La ligne en base garde le ``link`` de l'émetteur (plusieurs balayages
dédoublonnent dessus) ; c'est à la SORTIE — cloche, push, e-mail — que
``lien_a_ouvrir`` remplace une adresse sans écran par la bonne, et donne une
destination aux envois qui n'en portent pas. Les notifications déjà reçues en
profitent aussi.
"""
import re

from .acces import peut_ouvrir
from .types_evenements import EventType as E

_COMPTE = '/parametres?onglet=securite_compte'
#: Ouverte à tous les comptes : la remplace pour qui n'a pas les Paramètres.
_APPAREILS = '/mes-appareils'
_CHANTIERS, _STOCK, _SAV = '/chantiers', '/stock', '/sav'
_LEADS, _DEVIS, _FACTURES = '/crm/leads', '/ventes/devis', '/ventes/factures'
_TACHES, _VISITES = '/taches/aujourdhui', '/visites'
_ACHATS = '/stock/bons-commande-fournisseur'
_ACCUEIL = '/dashboard'

#: Adresses encore émises mais qu'aucun écran ne sert → la page réelle.
_REDIRECTIONS = [(re.compile(motif), cible) for motif, cible in (
    (r'^/sav/tickets/(\d+)/?$', r'/sav?id=\1'),
    (r'^/crm/leads/(\d+)/?$', r'/crm/leads?lead=\1'),
    (r'^/approbations/(automation|workflow)/\d+/?$',
     r'/approbations?source=\1'),
    (r'^/ventes/devis/(\d+)/?$', r'/ventes/devis?devis=\1'),
    (r'^/crm/clients/?$', '/crm'),
    (r'^/crm(?:/clients)?\?client=(\d+)$', r'/crm?id=\1'),
    (r'^/chantiers/demandes-achat\?demande=(\d+)$',
     r'/chantiers/demandes-achat?da=\1'),
    (r'^/chantiers/consultations/?$', '/chantiers/approvisionnement'),
    (r'^/parametres/api/?$', '/parametres?onglet=api'),
    (r'^/api/django/core/export-reversibilite/.*$',
     '/parametres/export-reversibilite'),
    (r'^stock-relance-bcf-.*$', _ACHATS),
    (r'^stock-doc-fournisseur-.*$', '/stock/fournisseurs/conformite'),
    (r'^stock-.*$', _STOCK),
    # Une nouveauté de l'éditeur se lit dans l'onglet « Annonces » de la
    # cloche, elle n'a pas de page.
    (r'^/admin/annonces/\d+/?$', ''),
)]

#: Destination d'un envoi sans lien, par type d'événement.
DESTINATIONS = {
    E.LEAD_ASSIGNED: _LEADS, E.LEAD_NEW: _LEADS,
    E.LEAD_NON_CONTACTE: _LEADS, E.HOT_LEAD_UNREAD: _LEADS,
    E.LEAD_CALLBACK_REQUESTED: _LEADS, E.LEAD_CALLBACK_SLA_BREACH: _LEADS,
    E.LEAD_RATTRAPE: _LEADS, E.PREMIER_CONTACT_DEPASSE: _LEADS,
    E.COMPTE_A_REACTIVER: '/crm', E.NPS_PROMOTEUR: '/crm/parrainage',
    E.RELANCE_DUE: '/crm/relances', E.CRM_BILAN_HEBDO: '/crm/cockpit',
    E.CONSENTEMENT_RETIRE_TRAITE: _LEADS,
    E.VISITEUR_APPAREIL_PARTAGE: '/crm/visiteurs',
    E.VISITEUR_CONCURRENT_SUSPECTE: '/crm/visiteurs',
    E.DEVIS_ACCEPTED: _DEVIS, E.DEVIS_OPENED: _DEVIS, E.DEVIS_REPLY: _DEVIS,
    E.DEVIS_NUDGE_DUE: _DEVIS, E.DEVIS_EXPIRED: _DEVIS,
    E.CLIENT_CONTACT_REQUEST: _DEVIS,
    E.DEVIS_SUPERIOR_CONTACT_REQUESTED: _DEVIS,
    E.COHERENCE_VIOLATION: _DEVIS, E.CONTRAT_SIGNE: '/sav/contrats',
    E.FACTURE_OVERDUE: _FACTURES, E.FACTURE_PAYEE: _FACTURES,
    E.TRANCHE_A_FACTURER: _CHANTIERS,
    E.BON_COMMANDE_CREE: '/ventes/bons-commande',
    E.CHANTIER_DUE: _CHANTIERS, E.CHANTIER_ASSIGNE: _CHANTIERS,
    E.CHANTIER_MATERIEL_CONFIRME: _CHANTIERS,
    E.CHANTIER_LIEN_DEMANDE: _CHANTIERS,
    E.DA_DECIDEE: '/chantiers/demandes-achat',
    E.DA_SOUMISE_STALE: '/chantiers/demandes-achat',
    E.INTERVENTION_ASSIGNEE: '/interventions',
    E.INTERVENTION_REPLANIFIEE: '/interventions',
    E.INTERVENTION_ANNULEE: '/interventions',
    E.STOCK_LOW: _STOCK, E.STOCK_EXPIRATION_SOON: _STOCK,
    E.SUPPLIER_DOC_EXPIRING: '/stock/fournisseurs/conformite',
    E.FOURNISSEUR_CANDIDATURE: '/stock/fournisseurs',
    E.BCF_LATE: _ACHATS, E.BCF_CANCELLED: _ACHATS,
    E.BCF_RELANCE_PROPOSEE: _ACHATS,
    E.INCIDENT_CRITICAL: '/stock/entrepot/qualite',
    E.OUTILLAGE_CALIBRATION_PROCHE: '/outillage',
    E.SAV_TICKET_OPENED: _SAV, E.SAV_TICKET_ASSIGNE: _SAV,
    E.SAV_TICKET_BREACHING: _SAV, E.SAV_TICKET_RESOLU: _SAV,
    E.SAV_TICKET_FOLLOWED_UPDATE: _SAV, E.SAV_ACTIVITE_DUE: _SAV,
    E.SAV_EQUIPEMENT_REMPLACE: '/equipements',
    E.WARRANTY_EXPIRING: '/equipements',
    E.MAINTENANCE_DUE: '/sav/contrats',
    E.SAV_VISITES_AUTO_GENEREES: '/sav/contrats',
    E.SAV_DEMANDE_CONTRAT_PORTAIL: '/sav/contrats',
    E.SLA_CREDIT_RECALCULE: '/parametres/sla',
    E.MONITORING_RAPPORT: '/production/rapports',
    E.MONITORING_SOUS_PERFORMANCE: '/production',
    E.VISITE_TERRAIN_ASSIGNEE: _VISITES, E.VISITE_TERRAIN_VALIDEE: _VISITES,
    E.VISITE_TERRAIN_A_REFAIRE: _VISITES, E.VISITE_RETOUR_TERRAIN: _VISITES,
    E.VISITE_TERRAIN_A_VALIDER: '/visites/revue',
    E.APPOINTMENT_REMINDER: '/calendrier',
    E.APPROVAL_REQUESTED: '/approbations',
    E.APPROVAL_DECIDED: '/approbations',
    E.APPROVAL_REMINDER: '/approbations',
    E.APPROVAL_ESCALATED: '/approbations',
    E.GED_SIGNATURE_EXPIRATION_PROCHE: '/ged',
    E.ANNONCE_PUBLISHED: '/annonces', E.ANNONCE_READ_REMINDER: '/annonces',
    E.DIGEST: _ACCUEIL, E.SNOOZE_REVEIL: '/activites',
    E.SECURITY_CHANGE: _COMPTE,
    E.IMPERSONATION_REQUESTED: '/admin/impersonation',
    E.PORTAIL_DEMANDE_CLIENT: '/portail/administration',
    E.PORTAIL_DEVIS_PRET: '/portail/client/devis',
    E.PORTAIL_FACTURE_ECHUE: '/portail/client/factures',
    E.PORTAIL_JALON_CHANTIER_ATTEINT: '/portail/client/chantiers',
    E.PORTAIL_TICKET_MAJ: '/portail/client/sav',
    E.ADSENGINE_ALERT: '/publicite/cockpit',
    E.POST_SOCIAL_RAPPEL: '/publicite/cockpit',
    E.API_WEBHOOK_DESACTIVE: '/parametres?onglet=api',
    E.API_TAUX_ERREUR_ELEVE: '/parametres?onglet=api',
    E.EXPORT_REVERSIBILITE_PRET: '/parametres/export-reversibilite',
    E.USAGE_QUOTA_SEUIL_FRANCHI: '/parametres/limites-usage',
    E.FETES_MOBILES_A_SAISIR: '/parametres?onglet=notifications',
    E.TRAVAIL_DE_FOND_ECHOUE: '/parametres/etat-dependances',
    E.UXVIEWS_FAVORIS_OBSOLETES: _ACCUEIL,
    E.UXVIEWS_VUE_EQUIPE_MODIFIEE: _ACCUEIL,
    E.TACHES_PLAN_DU_JOUR: _TACHES, E.TACHES_BILAN_SOIR: _TACHES,
    E.TACHES_RELANCE: _TACHES, E.TACHES_RAPPEL: _TACHES,
    E.ADMIN_ALERTE: '/parametres', E.REGLAGES_INFO: '/parametres',
}

#: L'onglet où le geste attendu se fait, quand le lien n'ouvre que la fiche.
#: Jamais pour une citation : on y répond depuis la cloche.
_ONGLETS = {
    (E.CHANTIER_MATERIEL_CONFIRME, '/chantiers?id='): 'materiel',
    (E.DA_DECIDEE, '/chantiers?id='): 'materiel',
    (E.SNOOZE_REVEIL, '/crm/leads?lead='): 'activites',
}

#: Types sans page : le texte dit tout, ou le module n'est pas au produit.
SANS_PAGE = frozenset({
    # Chaque émetteur pose le sien : ses propres sessions, le compte d'un
    # autre ou une archive ne s'ouvrent pas au même endroit.
    E.SECURITY_ALERT,
    # Le dossier transverse du socle n'a pas d'écran (les « dossiers
    # réglementaires » des ventes sont un autre objet).
    E.DOSSIER_ECHEANCE_DEPASSEE,
    E.MAINTENANCE_WINDOW_ANNOUNCED, E.PRODUCT_ANNOUNCEMENT,
    E.CHAT_MESSAGE, E.CHAT_MENTION, E.TRUST_CENTER_AUDIT_EXPIRE,
    E.PROJET_RETARD, E.PROJET_STATUT_CHANGE,
    E.FLOTTE_BUDGET_DEPASSEMENT, E.FLOTTE_ZONE_ALERTE, E.FLOTTE_DTC_CRITIQUE,
    E.PAIE_RIB_DIVERGENCE, E.PAIE_RUN_PRET, E.PAIE_ECHEANCE_RAPPEL,
    E.IDEA_VOTE, E.IDEA_RECEIVED, E.IDEA_RETAINED, E.IDEA_REALIZED,
    E.INNOVATION_CAMPAIGN, E.FEEDBACK_DIGEST, E.FEEDBACK_STARRED,
    E.EDUCATION_REINSCRIPTION_RELANCE, E.VEILLE_AO_NOUVEAUX_AVIS,
    E.VEILLE_AO_ALARME_SILENCE, E.TRANSPORT_ETAPE_RETARD,
    E.SCM_PREVISIONS_GENEREES, E.SCM_CYCLE_SOP_OUVERT,
    E.SCM_ECART_PREVISION_IMPORTANT, E.CAISSE_ECART_ANORMAL,
})


def normaliser(lien):
    """L'adresse réelle d'un lien émis (inchangé s'il est déjà bon)."""
    lien = str(lien or '')
    for motif, cible in _REDIRECTIONS:
        if motif.match(lien):
            return motif.sub(cible, lien)
    return lien


def _a_l_onglet(event_type, lien):
    for (type_, debut), onglet in _ONGLETS.items():
        if type_ == event_type and lien.startswith(debut) and '&' not in lien:
            return f'{lien}&onglet={onglet}'
    return lien


def lien_a_ouvrir(user, event_type, lien):
    """La page montrée à ``user`` : celle de l'émetteur, sinon celle du type,
    et chaîne vide quand il ne peut ouvrir ni l'une ni l'autre. Le même écran
    sur un autre onglet n'est pas un repli : il ne montre pas l'objet."""
    voulue = _a_l_onglet(event_type, normaliser(lien))
    generale = DESTINATIONS.get(event_type, '')
    meme_ecran = voulue and voulue.split('?')[0] == generale
    pages = [voulue, '' if meme_ecran else generale]
    if _COMPTE in pages:
        pages.append(_APPAREILS)
    return next((p for p in pages if p and peut_ouvrir(user, p)), '')


def lien_suivi(link, ligne, canal):
    """``link`` qui dit aussi quelle notification l'a ouvert, et par quel
    canal (``notif=12.email``) : l'application la marque lue et retire la
    marque de l'adresse."""
    if ligne is None or ligne.pk is None:
        return link
    page, diese, ancre = str(link).partition('#')
    page += ('&' if '?' in page else '?') + f'notif={ligne.pk}.{canal}'
    return page + diese + ancre
