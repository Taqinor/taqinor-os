"""VX208 — Taxonomie STATIQUE de sévérité/catégorie/nature des `EventType`.

`EventType` avait 42+ valeurs sans rang de sévérité ni catégorie : la cloche
affichait un incident QHSE critique noyé sous des digests, et rien ne
distinguait une notification qui appelle une ACTION (assigner un lead, décider
une approbation) d'une simple INFO (un digest, une annonce publiée). Ce module
fournit trois dicts FERMÉS, indexés par la clé `EventType` — AUCUNE migration
(dérivé en lecture, jamais persisté). Un type non répertorié retombe sur les
défauts sûrs (`'normal'` / `'general'` / info) plutôt qu'une exception — ça ne
casse jamais si un futur `EventType` est ajouté sans être immédiatement classé
ici (l'agent qui l'ajoute est encouragé à le classer, mais ce n'est jamais
bloquant).

Utilisé par `serializers.NotificationSerializer` (exposé en lecture,
`severity`/`category`) et par le frontend (`NotificationBell.jsx`) pour :
  - trier un `INCIDENT_CRITICAL` au-dessus de N `DIGEST` (rang de sévérité) ;
  - grouper par catégorie + dédoublonner par `link` ;
  - séparer le compteur ACTIONS (rouge) du compteur INFOS (point gris) —
    `DIGEST` ne doit JAMAIS compter dans le badge d'actions (`digests.py:169`
    le pousse déjà dans `notify()`, donc dans `feedUnread`/badge, sans
    distinction — c'est le bug (b) que VX208 corrige).
"""
from __future__ import annotations

from .types_evenements import EventType

# ─────────────────────────────────────────────────────────────────────────────
# Sévérité — 'critique' > 'normal' > 'info'. Rang numérique pour le tri
# (0 = le plus sévère, remonte en tête de liste devant tout le reste).
# ─────────────────────────────────────────────────────────────────────────────

CRITIQUE = 'critique'
NORMAL = 'normal'
INFO = 'info'

_SEVERITY_RANK = {CRITIQUE: 0, NORMAL: 1, INFO: 2}

# Incidents / SLA franchis / urgences réelles — remontent toujours en tête,
# liseré rouge côté frontend.
EVENT_SEVERITY = {
    EventType.INCIDENT_CRITICAL: CRITIQUE,
    EventType.HOT_LEAD_UNREAD: CRITIQUE,
    EventType.LEAD_CALLBACK_SLA_BREACH: CRITIQUE,
    # MRY17 — l'objectif « rappelé en moins de 5 minutes » est dépassé :
    # même rang que HOT_LEAD_UNREAD (tête de liste, liseré rouge). N1
    # (25/09/2026) : la sévérité ne décide plus de l'HEURE d'envoi — toute
    # notification émise hors fenêtre de travail est reportée à l'ouverture,
    # et le délai de premier contact ne court de toute façon qu'en minutes
    # ouvrées (`crm.horaires`).
    EventType.PREMIER_CONTACT_DEPASSE: CRITIQUE,
    EventType.SAV_TICKET_BREACHING: CRITIQUE,
    EventType.DA_SOUMISE_STALE: CRITIQUE,
    EventType.APPROVAL_ESCALATED: CRITIQUE,
    EventType.FLOTTE_DTC_CRITIQUE: CRITIQUE,
    EventType.FLOTTE_ZONE_ALERTE: CRITIQUE,
    EventType.BCF_LATE: CRITIQUE,
    # NTRET32 — écart de clôture caisse au-delà du seuil configuré : alerte
    # proactive au gérant/directeur, même rang qu'un incident financier.
    EventType.CAISSE_ECART_ANORMAL: CRITIQUE,
    # T-TRACE — les deux alertes ROUGES anti-fraude. Le fondateur a demandé
    # « clearly notified … with red » : la sévérité CRITIQUE EST le rouge du
    # système (liseré rouge + tête de liste côté cloche) — jamais un simple
    # préfixe décoratif dans le titre.
    EventType.VISITEUR_APPAREIL_PARTAGE: CRITIQUE,
    EventType.VISITEUR_CONCURRENT_SUSPECTE: CRITIQUE,

    # Informationnel pur — jamais une action attendue de l'utilisateur.
    EventType.DIGEST: INFO,
    EventType.ANNONCE_PUBLISHED: INFO,
    EventType.ANNONCE_READ_REMINDER: INFO,
    EventType.DEVIS_OPENED: INFO,
    EventType.FACTURE_PAYEE: INFO,
    EventType.CONTRAT_SIGNE: INFO,
    EventType.SAV_TICKET_RESOLU: INFO,
    EventType.SAV_EQUIPEMENT_REMPLACE: INFO,
    EventType.PROJET_STATUT_CHANGE: INFO,
    EventType.MONITORING_RAPPORT: INFO,
    EventType.BON_COMMANDE_CREE: INFO,
    EventType.SAV_VISITES_AUTO_GENEREES: INFO,
    EventType.NPS_PROMOTEUR: INFO,
    EventType.POST_SOCIAL_RAPPEL: INFO,
    EventType.CHAT_MESSAGE: INFO,
}


def severity_of(event_type: str) -> str:
    """Sévérité de `event_type` — `'normal'` par défaut (jamais d'exception)."""
    return EVENT_SEVERITY.get(event_type, NORMAL)


def severity_rank(event_type: str) -> int:
    """Rang numérique pour le tri (0 = le plus sévère). Défaut = rang `normal`."""
    return _SEVERITY_RANK.get(severity_of(event_type), _SEVERITY_RANK[NORMAL])


# ─────────────────────────────────────────────────────────────────────────────
# Catégorie — regroupement d'affichage (frontend : groupement par catégorie).
# ─────────────────────────────────────────────────────────────────────────────

EVENT_CATEGORY = {
    EventType.LEAD_ASSIGNED: 'ventes',
    # CRX27 — même catégorie d'affichage que la clé qu'ils empruntaient.
    EventType.COMPTE_A_REACTIVER: 'ventes',
    EventType.LEAD_NON_CONTACTE: 'ventes',
    EventType.LEAD_NEW: 'ventes',
    EventType.DEVIS_ACCEPTED: 'ventes',
    EventType.DEVIS_OPENED: 'ventes',
    EventType.DEVIS_REPLY: 'ventes',
    EventType.DEVIS_NUDGE_DUE: 'ventes',
    EventType.HOT_LEAD_UNREAD: 'ventes',
    EventType.CLIENT_CONTACT_REQUEST: 'ventes',
    EventType.DEVIS_SUPERIOR_CONTACT_REQUESTED: 'ventes',
    EventType.LEAD_CALLBACK_REQUESTED: 'ventes',
    EventType.LEAD_CALLBACK_SLA_BREACH: 'ventes',
    EventType.DEVIS_EXPIRED: 'ventes',
    # T-TRACE — alertes anti-fraude : c'est le commercial (et la direction)
    # qui arbitre, donc la catégorie « ventes ».
    EventType.VISITEUR_APPAREIL_PARTAGE: 'ventes',
    EventType.VISITEUR_CONCURRENT_SUSPECTE: 'ventes',
    EventType.FACTURE_OVERDUE: 'finance',
    EventType.FACTURE_PAYEE: 'finance',
    EventType.BON_COMMANDE_CREE: 'finance',
    EventType.CHANTIER_DUE: 'chantier',
    EventType.CHANTIER_ASSIGNE: 'chantier',
    # CHT9 — désenchevêtrés de CHANTIER_DUE (doctrine « un EventType = un fait
    # métier », voir notifications/models.py) : même catégorie d'affichage.
    EventType.INTERVENTION_ASSIGNEE: 'chantier',
    EventType.INTERVENTION_REPLANIFIEE: 'chantier',
    EventType.INTERVENTION_ANNULEE: 'chantier',
    EventType.TRANCHE_A_FACTURER: 'chantier',
    EventType.CHANTIER_MATERIEL_CONFIRME: 'chantier',
    EventType.CHANTIER_LIEN_DEMANDE: 'chantier',  # PT-18
    EventType.OUTILLAGE_CALIBRATION_PROCHE: 'chantier',  # ACHT75
    EventType.WARRANTY_EXPIRING: 'sav',
    EventType.MAINTENANCE_DUE: 'sav',
    EventType.SAV_TICKET_OPENED: 'sav',
    EventType.SAV_TICKET_ASSIGNE: 'sav',  # NT-01
    EventType.SAV_TICKET_BREACHING: 'sav',
    EventType.SAV_ACTIVITE_DUE: 'sav',
    EventType.SAV_TICKET_FOLLOWED_UPDATE: 'sav',
    EventType.SAV_VISITES_AUTO_GENEREES: 'sav',
    EventType.SAV_TICKET_RESOLU: 'sav',
    EventType.SAV_EQUIPEMENT_REMPLACE: 'sav',
    EventType.STOCK_LOW: 'stock',
    EventType.STOCK_EXPIRATION_SOON: 'stock',
    EventType.SUPPLIER_DOC_EXPIRING: 'stock',
    EventType.BCF_LATE: 'stock',
    EventType.BCF_CANCELLED: 'stock',
    EventType.BCF_RELANCE_PROPOSEE: 'stock',
    EventType.CHAT_MESSAGE: 'communication',
    EventType.CHAT_MENTION: 'communication',
    EventType.ANNONCE_PUBLISHED: 'communication',
    EventType.ANNONCE_READ_REMINDER: 'communication',
    EventType.DIGEST: 'communication',
    EventType.APPROVAL_REQUESTED: 'approbations',
    EventType.APPROVAL_DECIDED: 'approbations',
    EventType.APPROVAL_REMINDER: 'approbations',
    EventType.APPROVAL_ESCALATED: 'approbations',
    EventType.DA_DECIDEE: 'approbations',
    EventType.DA_SOUMISE_STALE: 'approbations',
    EventType.PROJET_RETARD: 'projet',
    EventType.PROJET_STATUT_CHANGE: 'projet',
    EventType.FLOTTE_BUDGET_DEPASSEMENT: 'flotte',
    EventType.FLOTTE_ZONE_ALERTE: 'flotte',
    EventType.FLOTTE_DTC_CRITIQUE: 'flotte',
    EventType.GED_SIGNATURE_EXPIRATION_PROCHE: 'ged',
    EventType.CONTRAT_SIGNE: 'ged',
    EventType.INCIDENT_CRITICAL: 'qhse',
    EventType.POST_SOCIAL_RAPPEL: 'marketing',
    EventType.NPS_PROMOTEUR: 'marketing',
    EventType.MONITORING_RAPPORT: 'exploitation',
    EventType.PAIE_RIB_DIVERGENCE: 'rh',
    EventType.PAIE_RUN_PRET: 'rh',
    EventType.FOURNISSEUR_CANDIDATURE: 'stock',  # ASOC28
}

_CATEGORY_DEFAULT = 'general'


def category_of(event_type: str) -> str:
    """Catégorie d'affichage de `event_type` — `'general'` par défaut."""
    return EVENT_CATEGORY.get(event_type, _CATEGORY_DEFAULT)


# ─────────────────────────────────────────────────────────────────────────────
# Nature — ACTION attendue de l'utilisateur, vs simple INFO. `DIGEST` est
# TOUJOURS une info (jamais une action) : c'est le cœur du bug (b) — avant ce
# fix, un digest gonflait le même badge qu'une vraie action.
# ─────────────────────────────────────────────────────────────────────────────

#: L1 (fondateur, 02/01/2027) — un client qui demande qu'on le rappelle reste
#: en tête de « À faire » tant que sa ligne est ouverte.
EN_TETE = frozenset({
    EventType.LEAD_CALLBACK_REQUESTED, EventType.CLIENT_CONTACT_REQUEST})

ACTION_EVENT_TYPES = frozenset({
    EventType.LEAD_ASSIGNED,
    EventType.SAV_TICKET_ASSIGNE,  # NT-01 — une passation se traite
    # CRX27 — les deux alertes séparées restent des ACTIONS attendues (elles
    # l'étaient déjà sous la clé ``lead_assigned``) : réactiver un compte
    # dormant et rattraper un lead non contacté sont des gestes, pas des infos.
    EventType.COMPTE_A_REACTIVER,
    EventType.LEAD_NON_CONTACTE,
    EventType.LEAD_NEW,
    EventType.HOT_LEAD_UNREAD,
    EventType.CLIENT_CONTACT_REQUEST,
    EventType.DEVIS_SUPERIOR_CONTACT_REQUESTED,
    EventType.LEAD_CALLBACK_REQUESTED,
    EventType.LEAD_CALLBACK_SLA_BREACH,
    EventType.DEVIS_NUDGE_DUE,
    EventType.CHANTIER_DUE,
    EventType.CHANTIER_ASSIGNE,
    EventType.FACTURE_OVERDUE,
    EventType.WARRANTY_EXPIRING,
    EventType.MAINTENANCE_DUE,
    EventType.STOCK_LOW,
    EventType.STOCK_EXPIRATION_SOON,
    EventType.SAV_TICKET_OPENED,
    EventType.SAV_TICKET_BREACHING,
    EventType.SAV_ACTIVITE_DUE,
    EventType.CHAT_MENTION,
    EventType.APPROVAL_REQUESTED,
    EventType.APPROVAL_REMINDER,
    EventType.APPROVAL_ESCALATED,
    EventType.SUPPLIER_DOC_EXPIRING,
    EventType.BCF_LATE,
    EventType.PROJET_RETARD,
    EventType.FLOTTE_BUDGET_DEPASSEMENT,
    EventType.FLOTTE_ZONE_ALERTE,
    EventType.FLOTTE_DTC_CRITIQUE,
    EventType.GED_SIGNATURE_EXPIRATION_PROCHE,
    EventType.DEVIS_EXPIRED,
    EventType.INCIDENT_CRITICAL,
    EventType.PAIE_RIB_DIVERGENCE,
    EventType.DA_DECIDEE,
    EventType.DA_SOUMISE_STALE,
    EventType.ANNONCE_READ_REMINDER,
    # T-TRACE — une alerte anti-fraude attend une DÉCISION humaine (fusionner,
    # écarter, refuser le devis) : elle compte dans le badge ACTIONS, jamais
    # dans les infos.
    EventType.VISITEUR_APPAREIL_PARTAGE,
    EventType.VISITEUR_CONCURRENT_SUSPECTE,
    # CHT9 — 4 des 5 désenchevêtrés de CHANTIER_DUE attendent un geste
    # (prendre en charge la nouvelle affectation/le nouveau créneau, émettre
    # la facture, confirmer la réception du matériel) ; INTERVENTION_ANNULEE
    # reste volontairement une INFO — rien à faire, l'intervention n'aura
    # simplement pas lieu.
    EventType.INTERVENTION_ASSIGNEE,
    EventType.INTERVENTION_REPLANIFIEE,
    EventType.TRANCHE_A_FACTURER,
    EventType.CHANTIER_MATERIEL_CONFIRME,
    # PT-18 — un lien à renvoyer au client.
    EventType.CHANTIER_LIEN_DEMANDE,
    # ASOC20 — une demande client (renouveler/résilier) attend un geste.
    EventType.SAV_DEMANDE_CONTRAT_PORTAIL,
    # NT-12 — quelqu'un attend la suite : répondre, rappeler, se rendre sur
    # place, valider, corriger. Un devis accepté en fait partie : il lance le
    # dossier, et il doit se voir sans ouvrir la cloche.
    EventType.DEVIS_REPLY, EventType.LEAD_RATTRAPE, EventType.RELANCE_DUE,
    EventType.PREMIER_CONTACT_DEPASSE,
    EventType.DEVIS_ACCEPTED,
    EventType.VISITE_TERRAIN_ASSIGNEE, EventType.VISITE_TERRAIN_A_REFAIRE,
    EventType.VISITE_TERRAIN_A_VALIDER, EventType.VISITE_TERRAIN_VALIDEE,
    EventType.VISITE_RETOUR_TERRAIN,
    EventType.BON_COMMANDE_CREE, EventType.BCF_RELANCE_PROPOSEE,
    EventType.FOURNISSEUR_CANDIDATURE,
    EventType.POST_SOCIAL_RAPPEL, EventType.PAIE_ECHEANCE_RAPPEL,
    EventType.FETES_MOBILES_A_SAISIR,
    EventType.EDUCATION_REINSCRIPTION_RELANCE,
    EventType.SNOOZE_REVEIL, EventType.APPOINTMENT_REMINDER,
    EventType.TACHES_RELANCE, EventType.TACHES_RAPPEL,
    EventType.EXPORT_REVERSIBILITE_PRET,
    EventType.DOSSIER_ECHEANCE_DEPASSEE, EventType.TRANSPORT_ETAPE_RETARD,
    EventType.OUTILLAGE_CALIBRATION_PROCHE, EventType.CAISSE_ECART_ANORMAL,
    EventType.PORTAIL_DEMANDE_CLIENT, EventType.PORTAIL_DEVIS_PRET,
    EventType.PORTAIL_FACTURE_ECHUE,
    EventType.SECURITY_ALERT, EventType.IMPERSONATION_REQUESTED,
    EventType.CONSENTEMENT_RETIRE_TRAITE, EventType.COHERENCE_VIOLATION,
    EventType.API_WEBHOOK_DESACTIVE, EventType.API_TAUX_ERREUR_ELEVE,
    EventType.USAGE_QUOTA_SEUIL_FRANCHI, EventType.TRAVAIL_DE_FOND_ECHOUE,
    EventType.TRUST_CENTER_AUDIT_EXPIRE,
    EventType.MONITORING_SOUS_PERFORMANCE, EventType.ADSENGINE_ALERT,
    EventType.VEILLE_AO_ALARME_SILENCE, EventType.ADMIN_ALERTE,
})

#: NT-25 — les seules informations qui sonnent par défaut, parce que le push EST
#: l'envoi demandé : le résumé de 7 h 30 (D-PP-7) et les deux rendez-vous que
#: chacun règle dans Tâches.
INFO_QUI_SONNE = frozenset({
    EventType.DIGEST, EventType.TACHES_PLAN_DU_JOUR,
    EventType.TACHES_BILAN_SOIR,
})

#: NT-12 — « Pour information » : personne n'attend de geste. Tout type du
#: catalogue figure dans l'un des deux ensembles, jamais dans les deux.
INFO_EVENT_TYPES = frozenset({
    EventType.DEVIS_OPENED, EventType.CHAT_MESSAGE, EventType.APPROVAL_DECIDED,
    EventType.FACTURE_PAYEE, EventType.CONTRAT_SIGNE, EventType.BCF_CANCELLED,
    EventType.NPS_PROMOTEUR,
    EventType.SAV_TICKET_FOLLOWED_UPDATE, EventType.SAV_TICKET_RESOLU,
    EventType.SAV_EQUIPEMENT_REMPLACE, EventType.SAV_VISITES_AUTO_GENEREES,
    EventType.INTERVENTION_ANNULEE,
    EventType.PROJET_STATUT_CHANGE, EventType.MONITORING_RAPPORT,
    EventType.SLA_CREDIT_RECALCULE, EventType.PAIE_RUN_PRET,
    EventType.DIGEST, EventType.CRM_BILAN_HEBDO, EventType.FEEDBACK_DIGEST,
    EventType.TACHES_PLAN_DU_JOUR, EventType.TACHES_BILAN_SOIR,
    EventType.ANNONCE_PUBLISHED, EventType.PRODUCT_ANNOUNCEMENT,
    EventType.MAINTENANCE_WINDOW_ANNOUNCED, EventType.SECURITY_CHANGE,
    EventType.IDEA_VOTE, EventType.IDEA_RECEIVED, EventType.IDEA_RETAINED,
    EventType.IDEA_REALIZED, EventType.INNOVATION_CAMPAIGN,
    EventType.FEEDBACK_STARRED,
    EventType.VEILLE_AO_NOUVEAUX_AVIS, EventType.UXVIEWS_FAVORIS_OBSOLETES,
    EventType.UXVIEWS_VUE_EQUIPE_MODIFIEE,
    EventType.SCM_PREVISIONS_GENEREES, EventType.SCM_CYCLE_SOP_OUVERT,
    EventType.SCM_ECART_PREVISION_IMPORTANT,
    EventType.PORTAIL_JALON_CHANTIER_ATTEINT, EventType.PORTAIL_TICKET_MAJ,
    EventType.REGLAGES_INFO,
})


def is_action(event_type: str) -> bool:
    """True si `event_type` attend une action de l'utilisateur.

    `DIGEST` (et tout type absent de `ACTION_EVENT_TYPES`) n'en attend
    aucune : c'est une simple info, jamais comptée dans le badge ACTIONS."""
    if event_type == EventType.DIGEST:
        return False
    return event_type in ACTION_EVENT_TYPES
