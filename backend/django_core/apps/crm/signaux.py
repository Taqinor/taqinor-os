"""CAD-K — CAD133 : ce que le client FAIT, à côté de ce qu'il a DIT.

Audit L3 du 21/09/2026, section CAD-K. ``compute_score`` additionne des
DÉCLARATIONS de capture (champs remplis, facture, canal, type d'installation,
ancienneté, questionnaire) et aucun COMPORTEMENT ; pire, la composante
fraîcheur comptait l'âge du LEAD, si bien qu'un prospect qui répond
aujourd'hui après quatre mois de silence recevait 1 point sur 12, comme un
dossier mort.

Ce module rassemble les signaux de comportement **déjà en base** — rien n'est
capté en plus, rien n'est inventé :

  * proposition OUVERTE, ROUVERTE, LUE EN DÉTAIL — lus par le point d'entrée
    cross-app ``apps.ventes.selectors.engagement_proposition_du_lead``
    (jamais ``ventes.models`` : frontière M3) ;
  * QUESTIONNAIRE répondu (``QuestionnaireLien.derniere_reponse_at``) ;
  * RAPPEL demandé (``Lead.contact_preference_set_at``) ;
  * une issue « joint » ou « intéressé » dans le chatter (même définition que
    ``kpi_cadences`` et CAD131 — deux KPI qui compteraient « joint »
    autrement seraient impossibles à confronter).

Il sert à DEUX choses dans ``scoring`` : la composante comportement, et la
FRAÎCHEUR, qui repart désormais de la DERNIÈRE interaction plutôt que de la
date de création.

Lecture seule, sans effet de bord, et tolérante : un signal illisible vaut
« absent », jamais une exception — un badge de score ne fait pas tomber une
fiche lead.
"""
import logging

logger = logging.getLogger(__name__)


def _issues_joint():
    """L5F-267 — « on a eu le client au bout du fil » : la SEULE définition est
    ``cadence_plan.ISSUES_CLIENT_JOINT`` (joint, intéressé, visite acceptée),
    celle du cockpit et du contrôle du suivi. Lue ici, jamais recopiée."""
    from .cadence_plan import ISSUES_CLIENT_JOINT
    return ISSUES_CLIENT_JOINT


def _issues_joint_du_score():
    """Ce que le SCORE compte comme « client joint » : les mêmes issues SANS la
    visite acceptée. La compter avancerait l'attribution automatique
    (``leads_score.maybe_assign_mql``) : le fondateur n'en a pas décidé."""
    return tuple(i for i in _issues_joint() if i != 'visite_acceptee')


#: Marqueur « ce lead ne porte PAS l'annotation » — distinct d'une annotation
#: présente qui vaut ``None`` (le fait existe, il est simplement vide).
_ABSENT = object()


#: L5F-300 — les genres du journal qui sont un contact avec le client.
_GENRES_CONTACT = ('appel', 'whatsapp', 'email')


def _annotation(lead, nom):
    """Valeur d'une annotation de :func:`annotations_signaux`, ou ``_ABSENT``.

    Un lead servi par ``LeadViewSet`` porte ces attributs (posés en SQL avec
    la ligne elle-même) ; un lead construit ailleurs (service, import, test)
    ne les porte pas et chaque fait est alors relu par sa propre requête —
    comportement d'avant, inchangé.
    """
    return getattr(lead, nom, _ABSENT)


def _engagement_proposition(lead):
    """L'engagement du client sur sa proposition, via ``ventes.selectors``."""
    vide = {'ouverte': False, 'vues': 0, 'lue_en_detail': False,
            'derniere_vue': None}
    vues = _annotation(lead, 'sig_vues_proposition')
    if vues is not _ABSENT:
        premiere = getattr(lead, 'sig_premiere_vue_proposition', None)
        profond = getattr(lead, 'sig_lecture_profonde_at', None)
        vues = int(vues or 0)
        instants = [i for i in (premiere, profond) if i is not None]
        return {
            'ouverte': premiere is not None or vues > 0,
            'vues': vues,
            'lue_en_detail': profond is not None,
            'derniere_vue': max(instants) if instants else None,
        }
    try:
        from apps.ventes.selectors import engagement_proposition_du_lead
        return engagement_proposition_du_lead(
            getattr(lead, 'pk', None), getattr(lead, 'company', None))
    except Exception:  # noqa: BLE001 — un score ne fait jamais tomber un lead (D-ENF22-BLE001)
        logger.warning("engagement proposition : échec ignoré, comportement dégradé", exc_info=True)
        return vide


def _questionnaire_repondu_le(lead):
    """Instant de la dernière réponse au questionnaire, ou ``None``."""
    depuis_annotation = _annotation(lead, 'sig_questionnaire_repondu_le')
    if depuis_annotation is not _ABSENT:
        return depuis_annotation
    try:
        from django.db.models import Max

        from .models import QuestionnaireLien
        return (QuestionnaireLien.objects
                .filter(lead=lead)
                .aggregate(dernier=Max('derniere_reponse_at'))
                .get('dernier'))
    except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.warning("questionnaire repondu le : échec ignoré, comportement dégradé", exc_info=True)
        return None


def _derniere_activite_le(lead, *, issues=None,
                          annotation='sig_derniere_activite'):
    """Instant de la dernière ligne de chatter, éventuellement filtrée."""
    depuis_annotation = _annotation(lead, annotation)
    if depuis_annotation is not _ABSENT:
        return depuis_annotation
    try:
        from django.db.models import Max

        from .models import LeadActivity
        qs = LeadActivity.objects.filter(lead=lead)
        if issues is not None:
            qs = qs.filter(outcome__in=issues)
        return qs.aggregate(dernier=Max('created_at')).get('dernier')
    except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.warning("derniere activite le : échec ignoré, comportement dégradé", exc_info=True)
        return None


def _q_contact():
    """Un contact RÉEL du journal : appel, WhatsApp ou e-mail, sauf l'appel
    « non joint » — la règle de ``selectors.activites_de_contact``, que lit
    la colonne « Dernier contact » de la liste."""
    from django.db.models import Q
    return Q(kind__in=_GENRES_CONTACT) & ~Q(kind='appel', outcome='non_joint')


def _activites_le(lead):
    """L5F-300 — ``(dernière ligne du journal, dernier contact, dernier appel
    joint, le même sans la visite acceptée)`` : le dernier contact est un appel, un WhatsApp ou un e-mail ; la
    ligne de création, une note ou une modification n'en sont pas un. Les
    annotations quand elles sont là, sinon UNE requête pour toutes."""
    annotes = tuple(_annotation(lead, nom) for nom in (
        'sig_derniere_activite', 'sig_dernier_contact',
        'sig_derniere_activite_jointe', 'sig_derniere_activite_jointe_score'))
    if _ABSENT not in annotes:
        return annotes
    try:
        from django.db.models import Max, Q

        from .models import LeadActivity
        lu = LeadActivity.objects.filter(lead=lead).aggregate(
            derniere=Max('created_at'),
            contact=Max('created_at', filter=_q_contact()),
            jointe=Max('created_at', filter=Q(outcome__in=_issues_joint())),
            score=Max('created_at',
                      filter=Q(outcome__in=_issues_joint_du_score())))
        return (lu.get('derniere'), lu.get('contact'), lu.get('jointe'),
                lu.get('score'))
    except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.warning("activites le : échec ignoré, comportement dégradé", exc_info=True)
        return None, None, None, None


def lire_le_dossier(lead):
    """Les faits que lisent :func:`fraicheur_du_dossier` ET
    :func:`signaux_comportement`, en une seule passe : à remettre aux deux
    (``lu=``) quand l'appelant a besoin des deux. ``None`` sans dossier."""
    if lead is None or getattr(lead, 'pk', None) is None:
        return None
    return {'activites': _activites_le(lead),
            'engagement': _engagement_proposition(lead),
            'questionnaire': _questionnaire_repondu_le(lead)}


def fraicheur_du_dossier(lead, lu=None):
    """L5F-300 — ``(dernière interaction, dernier échange)`` en une passe :
    le même instant que :func:`derniere_interaction`, et l'instant du dernier
    échange RÉEL avec le client (contact du journal, proposition consultée,
    questionnaire répondu, préférence de contact posée) — ``None`` quand le
    dossier n'en a jamais eu. Une note, une modification ou un appel non
    joint font bouger le premier, jamais le second."""
    lu = lu or lire_le_dossier(lead)
    if lu is None:
        return None, None
    derniere, contact, _jointe, _score = lu['activites']
    echanges = [
        contact,
        lu['engagement'].get('derniere_vue'),
        lu['questionnaire'],
        getattr(lead, 'contact_preference_set_at', None),
    ]
    reels = [i for i in echanges if i is not None]
    instants = [i for i in [derniere, *reels] if i is not None]
    return (max(instants) if instants else None,
            max(reels) if reels else None)


def signaux_comportement(lead, lu=None):
    """Les signaux de comportement d'un lead, tous déjà en base.

    Renvoie ``{proposition_ouverte, proposition_rouverte, lue_en_detail,
    questionnaire_repondu, rappel_demande, client_joint, client_joint_score}``
    (le dernier : la règle que lit le score, L5F-267) — des booléens,
    jamais des scores : la pondération vit dans ``scoring``, à un seul
    endroit.
    """
    if lead is None or getattr(lead, 'pk', None) is None:
        return {
            'proposition_ouverte': False, 'proposition_rouverte': False,
            'lue_en_detail': False, 'questionnaire_repondu': False,
            'rappel_demande': False, 'client_joint': False,
            'client_joint_score': False,
        }
    engagement = lu['engagement'] if lu else _engagement_proposition(lead)
    questionnaire = (lu['questionnaire'] if lu
                     else _questionnaire_repondu_le(lead))
    jointe = (lu['activites'][2] if lu
              else _derniere_activite_le(
                  lead, issues=_issues_joint(),
                  annotation='sig_derniere_activite_jointe'))
    jointe_score = (lu['activites'][3] if lu
                    else _derniere_activite_le(
                        lead, issues=_issues_joint_du_score(),
                        annotation='sig_derniere_activite_jointe_score'))
    return {
        'proposition_ouverte': bool(engagement.get('ouverte')),
        # « Rouverte » = revenue DESSUS, pas juste ouverte une fois.
        'proposition_rouverte': int(engagement.get('vues') or 0) >= 2,
        'lue_en_detail': bool(engagement.get('lue_en_detail')),
        'questionnaire_repondu': questionnaire is not None,
        'rappel_demande': getattr(
            lead, 'contact_preference_set_at', None) is not None,
        'client_joint': jointe is not None,
        'client_joint_score': jointe_score is not None,
    }


def derniere_interaction(lead):
    """Le plus récent signe de vie du dossier, ou ``None``.

    C'est la base de la FRAÎCHEUR depuis CAD133 : un prospect qui répond
    aujourd'hui après quatre mois de silence n'est pas un dossier mort, et
    compter l'âge du LEAD le rangeait pourtant avec eux. On prend le plus
    récent de : dernière ligne de chatter, dernière consultation de la
    proposition, dernière réponse au questionnaire, pose de la préférence de
    contact. Aucun de ces instants n'existe ⇒ ``None``, et l'appelant retombe
    sur la date de création — c'est la vérité, pas un repli inventé.
    """
    if lead is None or getattr(lead, 'pk', None) is None:
        return None
    instants = [
        _derniere_activite_le(lead),
        _engagement_proposition(lead).get('derniere_vue'),
        _questionnaire_repondu_le(lead),
        getattr(lead, 'contact_preference_set_at', None),
    ]
    instants = [i for i in instants if i is not None]
    return max(instants) if instants else None


# ── CAD-K ── CAD133 (budget de requêtes) ────────────────────────────────────
def annotations_signaux():
    """Les cinq faits de ce module, posés en ANNOTATIONS sur un queryset.

    LE BUG QUE CECI CORRIGE. Les signaux ci-dessus sont lus PAR LEAD par
    ``scoring`` (fraîcheur + comportement), lui-même appelé par
    ``LeadSerializer`` pour chaque ligne : la liste des leads exécutait 16
    requêtes PAR LIGNE (415 requêtes pour 25 leads au lieu d'un budget fixe),
    et la fiche 16 de plus. Rien de ce que ces signaux LISENT n'a changé —
    seulement le nombre d'allers-retours : les agrégats deviennent des
    sous-requêtes corrélées, calculées avec la ligne du lead.

    Les faits ``ShareLink`` viennent de ``apps.ventes.selectors`` (frontière
    M3 : jamais ``ventes.models`` depuis ``apps.crm``). Un lead qui ne porte
    pas ces attributs retombe sur la lecture requête-par-requête d'avant.
    """
    from django.db.models import DateTimeField, Max, OuterRef, Q, Subquery

    from .models import LeadActivity, QuestionnaireLien

    activites = (LeadActivity.objects
                 .filter(lead=OuterRef('pk'))
                 .order_by()
                 .values('lead'))
    questionnaires = (QuestionnaireLien.objects
                      .filter(lead=OuterRef('pk'))
                      .order_by()
                      .values('lead'))
    annotations = {
        'sig_derniere_activite': Subquery(
            activites.annotate(
                valeur=Max('created_at')).values('valeur')[:1],
            output_field=DateTimeField()),
        'sig_derniere_activite_jointe': Subquery(
            activites.annotate(
                valeur=Max('created_at',
                           filter=Q(outcome__in=_issues_joint()))
            ).values('valeur')[:1],
            output_field=DateTimeField()),
        'sig_derniere_activite_jointe_score': Subquery(
            activites.annotate(
                valeur=Max('created_at',
                           filter=Q(outcome__in=_issues_joint_du_score()))
            ).values('valeur')[:1],
            output_field=DateTimeField()),
        'sig_dernier_contact': Subquery(
            activites.annotate(
                valeur=Max('created_at', filter=_q_contact())
            ).values('valeur')[:1],
            output_field=DateTimeField()),
        'sig_questionnaire_repondu_le': Subquery(
            questionnaires.annotate(
                valeur=Max('derniere_reponse_at')).values('valeur')[:1],
            output_field=DateTimeField()),
    }
    try:
        from apps.ventes.selectors import annotations_engagement_proposition
        annotations.update(annotations_engagement_proposition())
    except Exception:  # noqa: BLE001 — un score ne fait jamais tomber une liste (D-ENF22-BLE001)
        logger.warning("annotations signaux : échec ignoré, comportement dégradé", exc_info=True)
    return annotations
