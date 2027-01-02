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
            .select_related('rule', 'requested_by', 'decided_by__role'))


def suppleances_notees(approvals):
    """L5 (H5) — ``{id d'approbation: compte absent}`` : au nom de qui un
    suppléant a décidé. L'approbation n'a pas de champ pour cela ;
    ``services.decider_approval`` le note au journal, relu ici pour les SEULES
    décisions d'un compte sans palier approbateur (donc d'un suppléant)."""
    from django.contrib.auth import get_user_model

    from core import audit_registry
    from core.workflow import a_palier_approbateur

    from .services import NOTE_AU_NOM_DE
    noms = {}
    for approval in approvals:
        if (approval.decided_by is None
                or a_palier_approbateur(approval.decided_by)):
            continue
        for ligne in audit_registry.lignes(approval, 'status'):
            if NOTE_AU_NOM_DE in (ligne.detail or ''):
                noms[approval] = ligne.detail.rpartition(NOTE_AU_NOM_DE)[2]
    if not noms:
        return {}
    comptes = {(compte.company_id, compte.username): compte
               for compte in get_user_model().objects.filter(
                   username__in=set(noms.values()))}
    return {approval.pk: comptes[approval.company_id, nom]
            for approval, nom in noms.items()
            if (approval.company_id, nom) in comptes}


def approvals_decidees(company, depuis, compte=None):
    """L5 — approbations d'automatisation décidées depuis ``depuis`` ; avec
    ``compte``, les siennes et celles décidées en son nom. Lecture seule."""
    from django.db.models import Q

    from .models import AutomationApproval
    decidees = (AutomationApproval.objects
                .filter(company=company, decided_at__gte=depuis)
                .exclude(status=AutomationApproval.Status.PENDING)
                .select_related('rule', 'requested_by', 'decided_by__role'))
    if compte is None:
        return decidees
    en_son_nom = [pk for pk, absent in suppleances_notees(
        decidees.exclude(decided_by=None)).items() if absent.pk == compte.pk]
    return decidees.filter(Q(decided_by=compte) | Q(pk__in=en_son_nom))


def demandes_libres_decidees(company, depuis, compte=None):
    """L5 — demandes libres décidées, renvoyées pour complément ou ayant reçu
    une voix depuis ``depuis`` ; avec ``compte``, celles où il a décidé, ou
    l'un de ses suppléants en son nom. Lecture seule."""
    from django.db.models import Q

    demandes = _demandes_libres_suivies(company.pk).filter(
        Q(decided_at__gte=depuis) | Q(decisions__date_creation__gte=depuis))
    if compte is not None:
        demandes = demandes.filter(
            Q(decided_by=compte) | Q(decided_on_behalf_of=compte)
            | Q(decisions__decided_by=compte)
            | Q(decisions__on_behalf_of=compte))
    return demandes.distinct()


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


def champs_de_la_demande(req):
    """``(clé, libellé, valeur)`` de ce que le demandeur a rempli : les champs
    communs d'abord, puis ceux que la société a nommés sur le type (« motif »).
    Une clé hors du formulaire n'est pas servie."""
    from .models import ApprovalFieldKey

    payload = req.payload if isinstance(req.payload, dict) else {}
    type_ = req.request_type
    propres = [cle for cle in dict.fromkeys([
        *(type_.champs_requis or []), *(type_.champs_optionnels or []),
        *(type_.champs_config or {})]) if cle not in ApprovalFieldKey.values]
    libelles = [(cle, str(ApprovalFieldKey(cle).label))
                for cle in ApprovalFieldKey.values]
    libelles += [(cle, cle[:1].upper() + cle[1:]) for cle in propres]
    return [(cle, libelle, payload[cle]) for cle, libelle in libelles
            if payload.get(cle) not in (None, '', [], {})]


def pieces_de_la_demande(req):
    """Les pièces jointes d'une demande libre, dans la société de celle-ci."""
    from django.contrib.contenttypes.models import ContentType

    from apps.records.models import Attachment

    return Attachment.objects.filter(
        company_id=req.company_id, object_id=req.pk,
        content_type=ContentType.objects.get_for_model(type(req)),
    ).order_by('pk')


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


def suppleances_en_cours(company, *, at=None):
    """L5 (H5) — ``{suppléant: [comptes qu'il remplace en ce moment]}`` pour la
    société : :func:`delegants_actifs` lu en une requête pour tout le monde."""
    from django.db.models import F
    from django.utils import timezone

    from .models import ApprovalDelegation
    at = at or timezone.now()
    lignes = (ApprovalDelegation.objects
              .filter(company=company, suppleant__company=company,
                      suppleant__is_active=True, delegant__company=company,
                      delegant__is_active=True,
                      date_debut__lte=at, date_fin__gte=at)
              .exclude(delegant=F('suppleant'))
              .select_related('delegant__role', 'suppleant__role')
              .order_by('date_debut', 'id'))
    remplaces = {}
    for ligne in lignes:
        remplaces.setdefault(ligne.suppleant, {})[
            ligne.delegant_id] = ligne.delegant
    return {suppleant: list(absents.values())
            for suppleant, absents in remplaces.items()}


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


def _ecrit_au_client(action_type, config):
    """Vrai si l'action envoie un e-mail à la personne de la fiche, seule ou
    dans une boucle. WhatsApp n'y est pas : il crée une tâche de l'équipe."""
    from .models import ActionType
    if action_type == ActionType.SEND_EMAIL:
        return True
    sous = (config or {}).get('sous_actions') if isinstance(config, dict) else None
    return (action_type == ActionType.FOR_EACH and isinstance(sous, list)
            and any(isinstance(s, dict)
                    and (s.get('action_type') or '').strip() == ActionType.SEND_EMAIL
                    for s in sous))


def regles_qui_ecrivent_au_client(company):
    """TP-55 — les règles ACTIVES de ``company`` qui envoient un e-mail au
    client ou au prospect : ``[{id, nom, declencheur, avec_accord}]``. Quand une
    règle a des étapes, elles remplacent son action unique (règle du moteur) ;
    un déclencheur de module parqué ne part jamais, sa règle n'est pas listée."""
    from .models import AutomationRule
    regles = (AutomationRule.objects.filter(company=company, enabled=True)
              .exclude(trigger_type__in=DECLENCHEURS_PARQUES)
              .prefetch_related('steps'))
    lignes = []
    for regle in regles:
        actions = [(e.action_type, e.action_config) for e in regle.steps.all()]
        if any(_ecrit_au_client(*a) for a in
               actions or [(regle.action_type, regle.action_config)]):
            lignes.append({'id': regle.pk, 'nom': regle.nom,
                           'declencheur': regle.get_trigger_type_display(),
                           'avec_accord': regle.requires_approval})
    return lignes
