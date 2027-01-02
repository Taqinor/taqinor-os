"""ODX23 — Gating ``ModuleToggle`` des notifications d'événements de module.

Un ``EventType`` appartenant sans ambiguïté à UN module métier (ex.
``WARRANTY_EXPIRING`` → ``sav``) ne doit plus notifier personne quand ce
module est désactivé pour la société du destinataire — même sémantique que
l'enforcement API (ODX4, 404) et le catalogue d'actions agent (ARC33) : un
module OFF disparaît de toutes les surfaces.

Whitelist FERMÉE et VOLONTAIREMENT PARTIELLE : seuls les types d'événement
dont l'app propriétaire est certaine sont mappés. Un ``EventType`` absent
d'``EVENT_MODULE`` (événements transverses/fondation — digest, annonces,
chat, approbations, NPS, rapport monitoring…) n'est JAMAIS gaté ici — comportement
historique inchangé, jamais une régression par omission.
"""
from __future__ import annotations

from .types_evenements import EventType

import logging

logger = logging.getLogger(__name__)

EVENT_MODULE = {
    # crm
    EventType.LEAD_ASSIGNED: 'crm',
    # CRX27 — parité avec la clé qu'ils empruntaient : ces deux alertes
    # restent gatées sur le module ``crm``, comme avant leur séparation.
    EventType.COMPTE_A_REACTIVER: 'crm',
    EventType.LEAD_NON_CONTACTE: 'crm',
    EventType.LEAD_NEW: 'crm',
    EventType.HOT_LEAD_UNREAD: 'crm',
    EventType.LEAD_CALLBACK_REQUESTED: 'crm',
    EventType.LEAD_CALLBACK_SLA_BREACH: 'crm',
    # MRY0 — alerte « webhook muet » : elle porte sur l'arrivée des leads.
    EventType.LEAD_RATTRAPE: 'crm',
    # MRY17 — le moteur de relances vit dans le CRM : module OFF,
    # plus aucune de ses notifications.
    EventType.RELANCE_DUE: 'crm',
    EventType.PREMIER_CONTACT_DEPASSE: 'crm',
    EventType.CRM_BILAN_HEBDO: 'crm',
    # ACRM41/42 — rappels et réservations de visite : agenda CRM.
    EventType.APPOINTMENT_REMINDER: 'crm',
    # ventes (Devis + Facture + BonCommande vivent dans apps.ventes)
    EventType.DEVIS_ACCEPTED: 'ventes',
    EventType.DEVIS_OPENED: 'ventes',
    EventType.DEVIS_REPLY: 'ventes',
    EventType.DEVIS_NUDGE_DUE: 'ventes',
    EventType.DEVIS_EXPIRED: 'ventes',
    EventType.CLIENT_CONTACT_REQUEST: 'ventes',
    EventType.DEVIS_SUPERIOR_CONTACT_REQUESTED: 'ventes',
    EventType.FACTURE_OVERDUE: 'ventes',
    EventType.FACTURE_PAYEE: 'ventes',
    # installations (chantier)
    EventType.CHANTIER_DUE: 'installations',
    EventType.CHANTIER_ASSIGNE: 'installations',
    EventType.CHANTIER_LIEN_DEMANDE: 'installations',  # PT-18
    # sav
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
    EventType.SAV_DEMANDE_CONTRAT_PORTAIL: 'sav',  # ASOC20
    # stock
    EventType.STOCK_LOW: 'stock',
    EventType.FOURNISSEUR_CANDIDATURE: 'stock',  # ASOC28
    EventType.STOCK_EXPIRATION_SOON: 'stock',
    EventType.SUPPLIER_DOC_EXPIRING: 'stock',
    EventType.BCF_LATE: 'stock',
    EventType.BCF_CANCELLED: 'stock',
    EventType.BCF_RELANCE_PROPOSEE: 'stock',
    # gestion_projet — l'app référence encore ces deux types directement
    # (SOLMVP19 ne retire que les imports notifications→gestion_projet).
    EventType.PROJET_RETARD: 'gestion_projet',
    EventType.PROJET_STATUT_CHANGE: 'gestion_projet',
    # flotte
    EventType.FLOTTE_BUDGET_DEPASSEMENT: 'flotte',
    EventType.FLOTTE_ZONE_ALERTE: 'flotte',
    EventType.FLOTTE_DTC_CRITIQUE: 'flotte',
    # Seul émetteur : le rappel d'un produit (apps.stock).
    EventType.INCIDENT_CRITICAL: 'stock',
    # paie
    EventType.PAIE_RIB_DIVERGENCE: 'paie',
    EventType.PAIE_RUN_PRET: 'paie',
    # veille_ao — une société qui n'a pas le module ne doit recevoir ni les
    # nouveaux avis ni l'alarme de silence d'une veille qu'elle n'a pas.
    EventType.VEILLE_AO_NOUVEAUX_AVIS: 'veille_ao',
    EventType.VEILLE_AO_ALARME_SILENCE: 'veille_ao',
    # AMON86 — une alerte de sous-performance n'est pas émise pour une société
    # dont le module monitoring est éteint.
    EventType.MONITORING_SOUS_PERFORMANCE: 'monitoring',
    # TCH20 — module ``taches`` éteint : ni plan, ni bilan, ni relance, ni rappel.
    EventType.TACHES_PLAN_DU_JOUR: 'taches',
    EventType.TACHES_BILAN_SOIR: 'taches',
    EventType.TACHES_RELANCE: 'taches',
    EventType.TACHES_RAPPEL: 'taches',
}


def event_module_disabled(event_type, company) -> bool:
    """``event_type`` appartient-il à un module désactivé pour ``company`` ?

    ``False`` (jamais gaté) pour un événement absent d'``EVENT_MODULE`` ou
    sans société. Best-effort : ne lève jamais (retombe sur ``False`` — ne
    bloque jamais une notification par excès de prudence).
    """
    module = EVENT_MODULE.get(event_type)
    if not module or company is None:
        return False
    try:
        from core.feature_flags import module_actif
        return not module_actif(company, module)
    except Exception:  # pragma: no cover - défensif
        logger.warning("event module disabled : échec ignoré, comportement dégradé", exc_info=True)
        return False
