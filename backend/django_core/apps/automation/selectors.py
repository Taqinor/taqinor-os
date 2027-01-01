"""Sélecteurs LECTURE SEULE d'Automatisations exposés aux AUTRES apps.

Point d'entrée cross-app : les autres apps lisent les approbations
d'automatisation à travers ces fonctions plutôt qu'en important
`apps.automation.models` directement (voir CLAUDE.md, règle de modularité).
"""


#: APAR43 — déclencheurs dont l'ÉMETTEUR vit dans un module PARQUÉ
#: (``core.parked``) : refusés à la création/modification d'une règle (400
#: « déclencheur indisponible (module parqué) »), absents du brouillon IA et
#: de l'écran. Les règles existantes ne sont PAS supprimées.
DECLENCHEURS_PARQUES = frozenset({
    'projet_status_change',   # gestion_projet
    'projet_phase_change',    # gestion_projet
    'rfq_attribuee',          # achats avancés (RFQ)
})


def approvals_en_attente(company):
    """XKB1 — approbations d'automatisation EN ATTENTE d'une société
    (QuerySet). Sélecteur company-wide utilisé par l'agrégateur
    d'approbations cross-app (``apps/reporting``). Lecture seule, scopée
    société."""
    from .models import AutomationApproval
    return (AutomationApproval.objects
            .filter(company=company,
                    status=AutomationApproval.Status.PENDING)
            .select_related('rule')
            .order_by('date_creation', 'id'))


def demandes_libres_en_attente(company):
    """L5 (H6) — demandes d'approbation libres (note de frais, achat, congé…)
    EN ATTENTE d'une société, avec les décisions déjà prises de chacune. Une
    demande renvoyée pour complément n'y est plus. Lecture seule."""
    from .models import ApprovalRequest
    return (ApprovalRequest.objects
            .filter(company=company, status=ApprovalRequest.Status.PENDING)
            .select_related('request_type', 'demandeur')
            .prefetch_related('decisions')
            .order_by('date_creation', 'id'))


def approvals_demandees(user):
    """L5 — toutes les approbations d'automatisation que ``user`` a demandées
    dans sa société, quel que soit leur état. Lecture seule."""
    from .models import AutomationApproval
    return (AutomationApproval.objects
            .filter(company_id=user.company_id, requested_by=user)
            .exclude(company=None)
            .select_related('rule', 'requested_by', 'decided_by'))


def _demandes_libres_suivies(company_id):
    from .models import ApprovalRequest
    return (ApprovalRequest.objects
            .filter(company_id=company_id)
            .select_related('request_type', 'demandeur', 'decided_by',
                            'decided_on_behalf_of')
            .prefetch_related('decisions__decided_by',
                              'decisions__on_behalf_of'))


def demandes_libres_demandees(user):
    """L5 — toutes les demandes libres que ``user`` a déposées dans sa société,
    quel que soit leur état, avec leurs décisions. Lecture seule."""
    return _demandes_libres_suivies(user.company_id).filter(demandeur=user)


def delegants_actifs(suppleant, *, at=None):
    """L5 (H5) — les comptes que ``suppleant`` remplace EN CE MOMENT (suppléance
    d'absence XKB3), le rôle chargé. Bornés à sa société, des deux côtés de la
    ligne (ASEC30) ; un compte désactivé ne se remplace pas."""
    from django.utils import timezone

    from .models import ApprovalDelegation
    if not suppleant.company_id:
        return []
    at = at or timezone.now()
    lignes = (ApprovalDelegation.objects
              .filter(company_id=suppleant.company_id, suppleant=suppleant,
                      delegant__company_id=suppleant.company_id,
                      delegant__is_active=True,
                      date_debut__lte=at, date_fin__gte=at)
              .exclude(delegant=suppleant)
              .select_related('delegant__role')
              .order_by('date_debut', 'id'))
    return list({ligne.delegant_id: ligne.delegant
                 for ligne in lignes}.values())


def closed_rule_catalogue():
    """XPLT18 — catalogue FERMÉ des déclencheurs/actions/champs-date valides
    pour une ``AutomationRule``, exposé aux AUTRES apps (ex. ``apps.agent``,
    qui construit un brouillon de règle en langage naturel et doit valider le
    JSON produit par le LLM SANS jamais importer ``apps.automation.models``
    directement).

    Renvoie des types simples (listes/dicts de chaînes) — jamais les classes
    ``TriggerType``/``ActionType`` elles-mêmes — pour que l'appelant n'ait
    besoin d'aucune connaissance du modèle Django sous-jacent."""
    from .actions import ACTIONS_INDISPONIBLES
    from .models import ActionType, DATE_TRIGGER_TARGETS, TriggerType

    date_targets = {
        f'{app_label}.{model}': sorted(fields)
        for (app_label, model), fields in DATE_TRIGGER_TARGETS.items()
    }
    return {
        # APAR43 — un déclencheur parqué n'est jamais proposé.
        'trigger_types': sorted(
            v for v, _ in TriggerType.choices
            if v not in DECLENCHEURS_PARQUES),
        # APAR25 — une action sans fournisseur (SMS) n'est pas proposée.
        'action_types': sorted(
            v for v, _ in ActionType.choices
            if v not in ACTIONS_INDISPONIBLES),
        'date_trigger_targets': date_targets,
    }
