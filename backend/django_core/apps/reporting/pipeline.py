"""T7 — tableau de bord valeur du pipeline (lecture seule, multi-tenant).

Total MAD par étape, prévision pondérée (probabilité par étape × valeur),
devis par statut (avec expiration à la volée), et gains/pertes par motif.
Tout est calculé à la lecture ; rien n'est persisté.
"""
from datetime import date, datetime
from decimal import Decimal

from django.db.models import prefetch_related_objects
from django.utils import timezone

from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from authentication.permissions import IsAuthenticatedInterne, IsResponsableOrAdmin
from .gardes_lecture import lecture_source  # ADRG70
from .services import borner_portee  # ALEC22 — portée du rôle
from apps.crm import stages as stage_mod
from core.score_params import NOM_WIN_PROBA, resoudre
from core.win_probability import (
    DEFAUTS_PARAMS,
    base_probability_for_stage,
    win_probability,
)
from drf_spectacular.utils import extend_schema
from rest_framework import serializers as drf_serializers
from drf_spectacular.utils import inline_serializer

import logging

logger = logging.getLogger(__name__)


def _co_filter(user):
    if user.company_id:
        return {'company': user.company}
    if user.is_superuser:
        return {}
    return None


# Probabilité de conversion heuristique par étape (prévision pondérée).
# COLD = quasi nul (parking) ; SIGNED = acquis.
#
# FG362 — cette table STATIQUE par étape reste le REPLI : la prévision pondérée
# utilise désormais le scorer par lead `core.win_probability.win_probability`
# (probabilité PAR lead à partir de ses features), et ne retombe sur cette table
# d'étape que si les features sont absentes (dégradation propre). La table de
# base du scorer reproduit ces mêmes poids, donc le repli est identique 1:1.
# AANA44 — clés lues dans `apps.crm.stages` (STAGES.py, règle #2), jamais en
# littéral.
_STAGE_WEIGHTS = {
    stage_mod.NEW: Decimal('0.10'),
    stage_mod.CONTACTED: Decimal('0.20'),
    stage_mod.QUOTE_SENT: Decimal('0.40'),
    stage_mod.FOLLOW_UP: Decimal('0.60'),
    stage_mod.SIGNED: Decimal('1.00'),
    stage_mod.COLD: Decimal('0.05'),
}


def _lead_age_days(lead):
    """Jours depuis la dernière activité du lead (fraîcheur).

    Préfère ``relance_date`` (dernière relance planifiée) si disponible, sinon
    ``date_creation``. Renvoie ``None`` si rien d'exploitable (le scorer ignore
    alors la recency)."""
    now = timezone.now()
    ref = getattr(lead, 'relance_date', None) or getattr(
        lead, 'date_creation', None)
    if ref is None:
        return None
    try:
        if isinstance(ref, datetime):
            delta = now - ref
        elif isinstance(ref, date):
            delta = now.date() - ref
            return max(0.0, float(delta.days))
        else:
            return None
        return max(0.0, delta.total_seconds() / 86400.0)
    except Exception:
        logger.warning("lead age days : échec ignoré, comportement dégradé", exc_info=True)
        return None


def _lead_win_weight(lead):
    """Probabilité de gain d'un lead (FG362), en :class:`Decimal`.

    Construit les FEATURES du lead (étape, perdu, fraîcheur, priorité, canal)
    et délègue au scorer pur `core.win_probability`. Tout échec retombe sur la
    probabilité d'étape statique (repli identique à l'ancien comportement)."""
    stage = getattr(lead, 'stage', None)
    try:
        features = {
            'stage': stage,
            'perdu': bool(getattr(lead, 'perdu', False)),
            'age_days': _lead_age_days(lead),
            'priorite': getattr(lead, 'priorite', None),
            'canal': getattr(lead, 'canal', None),
        }
        prob = win_probability(features).probability
        return Decimal(str(prob))
    except Exception:
        # Repli : table d'étape statique (via le scorer, sinon poids historique).
        logger.warning("lead win weight : échec ignoré, comportement dégradé", exc_info=True)
        fallback = _STAGE_WEIGHTS.get(stage)
        if fallback is not None:
            return fallback
        return Decimal(str(base_probability_for_stage(stage)))


def marquer_devis_signes(leads):
    """F6/D2 — pose sur chaque lead SIGNÉ les identifiants de ses devis signés
    en vigueur (``ventes.selectors.devis_signes_en_vigueur``), lus en UNE fois
    pour tout le lot : ``_lead_value`` ne relit plus rien lead par lead."""
    from apps.ventes.selectors import devis_signes_en_vigueur

    signes = [le for le in leads if le.stage == stage_mod.SIGNED]
    if not signes:
        return
    ids = set(devis_signes_en_vigueur(
        None, lead_ids=[le.pk for le in signes]).values_list('pk', flat=True))
    for lead in signes:
        lead._f6_devis_signes = ids


def _devis_signes_du_lead(lead):
    """F6/D2 — les devis signés en vigueur d'un lead SIGNÉ ; vide sinon."""
    if lead.stage != stage_mod.SIGNED:
        return []
    if not hasattr(lead, '_f6_devis_signes'):
        marquer_devis_signes([lead])
    return [d for d in lead.devis.all() if d.pk in lead._f6_devis_signes]


def _devis_qui_valent(lead):
    """F6/D2 — les devis qui font la valeur d'un lead : pour un lead SIGNÉ,
    ses devis signés en vigueur et RIEN d'autre (sans devis signé, aucune
    valeur : ``signes_sans_devis`` les compte) ; sinon son devis en jeu, LE
    devis retenu de la fiche et de l'export (L5F-293, ``crm.devis_retenu`` :
    l'accepté, sinon le plus récent ni refusé ni remplacé)."""
    if lead.stage == stage_mod.SIGNED:
        return _devis_signes_du_lead(lead)
    from apps.crm.devis_selectors import devis_retenu_de
    retenu = devis_retenu_de(lead)
    return [retenu] if retenu is not None else []


def _ttc_du_devis(devis):
    """R3 — le total TTC d'un devis chargé en lot, calculé UNE fois par
    instance (la valeur de son lead et le bloc « par statut » le relisent)."""
    if not hasattr(devis, '_r3_ttc'):
        devis._r3_ttc = Decimal(str(devis.total_ttc or 0))
    return devis._r3_ttc


def _lead_value(lead):
    """Valeur pipeline d'un lead = total TTC des devis de
    ``_devis_qui_valent`` (F6/D2).

    APRF14 (C-APRF-004) — calculée UNE fois par lead : quand ses devis sont
    préchargés (``leads_avec_devis_totaux``), la valeur est mémoïsée sur
    l'instance — ``pipeline`` la relisait 2 à 3 fois par lead (étape,
    prévision, gagnés/perdus), chaque fois au prix de ``total_ttc``. Sans
    préchargement, aucun mémo (une instance dont les devis changent entre deux
    appels relit la base, comme avant). Survivant unique : ``commercial.py``
    importe celui-ci."""
    prefetch = getattr(lead, '_prefetched_objects_cache', None) or {}
    memo = 'devis' in prefetch
    if memo and hasattr(lead, '_aprf14_valeur'):
        return lead._aprf14_valeur
    valeur = Decimal('0')
    for devis in _devis_qui_valent(lead):
        try:
            valeur += _ttc_du_devis(devis) if memo else Decimal(str(devis.total_ttc or 0))
        except Exception:
            logger.warning("lead value : échec ignoré, comportement dégradé", exc_info=True)
    if memo:
        lead._aprf14_valeur = valeur
    return valeur


def _montant_du_devis(devis):
    """Le total TTC de ``devis`` ; 0 sans devis ou s'il ne se calcule pas."""
    if devis is None:
        return Decimal('0')
    try:
        return Decimal(str(devis.total_ttc or 0))
    except Exception:
        logger.warning("lead value : échec ignoré, comportement dégradé", exc_info=True)
        return Decimal('0')


def _valeur_perdue(lead):
    """Ce qu'un lead PERDU représentait : son dernier devis, même refusé (un
    devis refusé n'est jamais « retenu », la perte vaudrait toujours 0)."""
    return _montant_du_devis(
        max(lead.devis.all(), key=lambda d: d.id, default=None))


def leads_avec_devis_totaux(qs):
    """APRF14 — précharge les devis des leads AVEC ce que lit ``total_ttc``
    (``ventes.selectors.devis_avec_totaux`` : ``lignes__produit``) et la
    société (lue par l'expiration à la volée). Prend et rend un queryset de
    leads ; aucun montant ne change."""
    from django.db.models import Prefetch

    from apps.ventes.models import Devis
    from apps.ventes.selectors import devis_avec_totaux
    return qs.prefetch_related(Prefetch(
        'devis',
        queryset=devis_avec_totaux(Devis.objects.select_related('company'))))


def durees_par_etape(leads):
    """APRF14 (C-APRF-026) — durées de séjour (jours) par étape pour ``leads``,
    lues en UNE requête ``LeadActivity`` (et non une par lead).

    Helper unique partagé par ``funnel_velocity`` et
    ``commercial.commercial_dashboard`` : même reconstitution qu'avant (entrée
    en NEW à la création, puis chaque changement d'étape du chatter, libellé →
    clé STAGES.py ; durées hors [0, 730] j ignorées). Rend
    ``{clé d'étape: [jours, ...]}`` pour toutes les clés de ``STAGES``."""
    from apps.crm.models import LeadActivity

    leads = list(leads)
    stage_dwell = {key: [] for key in stage_mod.STAGES}
    if not leads:
        return stage_dwell
    label_vers_cle = {v: k for k, v in stage_mod.STAGE_LABELS.items()}
    changements = {}
    lignes = (LeadActivity.objects
              .filter(lead_id__in=[le.pk for le in leads],
                      kind=LeadActivity.Kind.MODIFICATION, field='stage')
              .order_by('lead_id', 'created_at', 'id')
              .values_list('lead_id', 'created_at', 'new_value'))
    for lead_id, created_at, new_value in lignes:
        changements.setdefault(lead_id, []).append(
            (created_at, label_vers_cle.get(new_value, new_value)))
    for lead in leads:
        events = [(lead.date_creation, stage_mod.NEW)]
        events.extend(changements.get(lead.pk, []))
        for i in range(len(events) - 1):
            t_in, stage = events[i]
            t_out, _ = events[i + 1]
            if stage in stage_dwell and t_in and t_out:
                try:
                    days = (t_out - t_in).total_seconds() / 86400
                    if 0 <= days <= 730:  # ignore les valeurs aberrantes
                        stage_dwell[stage].append(days)
                except Exception:
                    logger.warning("durees par etape : échec ignoré, comportement dégradé", exc_info=True)
    return stage_dwell


def _lead_has_devis_actif(lead):
    """XSAL7 — True si le lead a AU MOINS un devis actif (is_active, ni
    refusé ni expiré). Sert de garde anti-double-comptage : un lead AVEC
    devis actif contribue via ``_lead_value`` (le devis) ; un lead SANS devis
    actif contribue via ``montant_estime`` — jamais les deux à la fois."""
    from apps.ventes.utils.expiry import is_expired
    for devis in lead.devis.all():
        if not devis.is_active:
            continue
        if devis.statut == 'refuse':
            continue
        try:
            if is_expired(devis):
                continue
        except Exception:
            logger.warning("lead has devis actif : échec ignoré, comportement dégradé", exc_info=True)
        return True
    return False


def _devis_signes(co):
    """AANA19 / D-AANA-5 — LE queryset unique des devis « signés » du pilotage.

    « Signé » = ``statut=accepte`` ET ``is_active=True`` : réviser un devis
    accepté (``ventes.domain.cycle_vie.reviser_devis``) laisse la V1 acceptée
    mais INACTIVE ; la compter en plus de la V2 doublait commissions,
    classement, vélocité et tableau de bord. Même règle que
    ``_lead_has_devis_actif`` ci-dessus. Tous les sites du reporting passent
    par ici (commissions, classement, vélocité, analytics, tableau de bord) —
    ne jamais réécrire ce filtre en local.

    VNT22 — délègue à ``ventes.selectors.devis_signes_en_vigueur`` (dernier
    accepté de chaque chaîne de RÉVISION : la V1 reste comptée tant que sa
    révision n'est pas acceptée, ADEV46) ; ``co = {}`` (superutilisateur
    sans société) = toutes sociétés, comme hier.
    """
    from apps.ventes.selectors import devis_signes_en_vigueur
    return devis_signes_en_vigueur((co or {}).get('company'))


def _lead_forecast_value(lead):
    """XSAL7 — Valeur pipeline pondérable d'un lead pour le forecast :
    ``_lead_value`` (son devis) s'il a un devis signé en vigueur ou actif,
    SINON ``montant_estime`` (saisie libre pré-devis) — jamais les deux (pas
    de double comptage). D2 — un lead SIGNÉ ne vaut que son devis signé."""
    if lead.stage == stage_mod.SIGNED or _lead_has_devis_actif(lead):
        return _lead_value(lead)
    if lead.montant_estime is not None:
        try:
            return Decimal(str(lead.montant_estime))
        except Exception:
            logger.warning("lead forecast value : échec ignoré, comportement dégradé", exc_info=True)
            return Decimal('0')
    return Decimal('0')


_PIPELINE_PIPELINE_REPONSE = inline_serializer('PipelinePipelineReponse', {
    'par_etape': drf_serializers.JSONField(allow_null=True),
    'prevision_ponderee': drf_serializers.JSONField(allow_null=True),
    'devis_par_statut': drf_serializers.JSONField(allow_null=True),
    'gagnes': drf_serializers.JSONField(allow_null=True),
    'perdus_par_motif': drf_serializers.JSONField(allow_null=True),
})


@extend_schema(
    responses={200: _PIPELINE_PIPELINE_REPONSE})
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin, lecture_source('crm')])
def pipeline(request):
    co = _co_filter(request.user)
    if co is None:
        return Response({'detail': 'Accès refusé.'}, status=403)

    from apps.crm.models import Lead
    from apps.ventes.models import Devis
    from apps.ventes.utils.expiry import is_expired

    # APRF14 — devis préchargés AVEC leurs totaux (requêtes constantes).
    leads = list(leads_avec_devis_totaux(
        borner_portee(Lead.objects.filter(**co, is_archived=False), request.user, 'leads')))  # ALEC22
    marquer_devis_signes(leads)

    # ── Valeur par étape + prévision pondérée ────────────────────────────
    par_etape = []
    forecast = Decimal('0')
    for key in stage_mod.STAGES:
        in_stage = [le for le in leads if le.stage == key and not le.perdu]
        valeur = sum((_lead_value(le) for le in in_stage), Decimal('0'))
        # FG362 — prévision pondérée par lead : chaque lead contribue sa valeur
        # × SA probabilité de gain (scorer pur), pas un poids fixe d'étape.
        # XSAL7 — la valeur pondérée utilise ``_lead_forecast_value`` : un lead
        # SANS devis actif contribue son ``montant_estime`` (saisie libre
        # pré-devis) au lieu de peser zéro ; un lead AVEC devis actif contribue
        # toujours la valeur du devis (jamais les deux — pas de double compte).
        forecast += sum(
            (_lead_forecast_value(le) * _lead_win_weight(le) for le in in_stage),
            Decimal('0'),
        )
        par_etape.append({
            'stage': key,
            'label': stage_mod.STAGE_LABELS.get(key, key),
            'count': len(in_stage),
            'valeur': str(valeur),
        })

    # ── Devis par statut (expiration à la volée) ─────────────────────────
    # AANA19 — seules les versions ACTIVES : une révision remplacée n'est pas
    # un second devis (ni une seconde vente si elle était acceptée).
    statut_labels = dict(Devis.Statut.choices)
    buckets = {}
    # R3 — un devis déjà chargé avec son lead n'est ni relu ni recalculé : ses
    # lignes et son total viennent de la lecture ci-dessus ; seuls les devis
    # sans lead lu ici chargent les leurs (``lignes__produit``, en lot).
    deja_lus = {d.pk: d for le in leads for d in le.devis.all()}
    devis_actifs = [deja_lus.get(d.pk, d) for d in borner_portee(
        Devis.objects.filter(**co, is_active=True), request.user, 'devis').select_related('company')]
    prefetch_related_objects(
        [d for d in devis_actifs if d.pk not in deja_lus], 'lignes__produit')
    for d in devis_actifs:
        statut = 'expire' if is_expired(d) else d.statut
        b = buckets.setdefault(statut, {'count': 0, 'valeur': Decimal('0')})
        b['count'] += 1
        try:
            b['valeur'] += _ttc_du_devis(d)
        except Exception:
            logger.warning("pipeline : échec ignoré, comportement dégradé", exc_info=True)
    devis_par_statut = [
        {'statut': k, 'label': statut_labels.get(k, k),
         'count': v['count'], 'valeur': str(v['valeur'])}
        for k, v in buckets.items()
    ]

    # ── Gains / pertes ───────────────────────────────────────────────────
    gagnes = [le for le in leads
              if le.stage == stage_mod.SIGNED and not le.perdu]
    perdus = [le for le in leads if le.perdu]
    perte_par_motif = {}
    for le in perdus:
        motif = le.motif_perte or 'Non précisé'
        m = perte_par_motif.setdefault(motif, {'count': 0, 'valeur': Decimal('0')})
        m['count'] += 1
        m['valeur'] += _valeur_perdue(le)

    return Response({
        'par_etape': par_etape,
        'prevision_ponderee': str(forecast),
        'devis_par_statut': devis_par_statut,
        'gagnes': {
            'count': len(gagnes),
            'valeur': str(sum((_lead_value(le) for le in gagnes), Decimal('0'))),
            'sans_devis_signe': sum(
                1 for le in gagnes if not _devis_signes_du_lead(le)),
        },
        'perdus_par_motif': [
            {'motif': k, 'count': v['count'], 'valeur': str(v['valeur'])}
            for k, v in sorted(perte_par_motif.items(),
                               key=lambda kv: -kv[1]['count'])
        ],
    })


# FG29 — Vélocité du funnel (jours moyens par étape) ─────────────────────────

_PIPELINE_FUNNEL_VELOCITY_REPONSE = inline_serializer('PipelineFunnelVelocityReponse', {
    'velocity': drf_serializers.JSONField(allow_null=True),
})


@extend_schema(
    responses={200: _PIPELINE_FUNNEL_VELOCITY_REPONSE})
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin, lecture_source('crm')])
def funnel_velocity(request):
    """Temps moyen de séjour par étape du pipeline (FG29).

    Calcule, pour chaque étape de l'historique chatter, le délai moyen entre
    l'entrée dans l'étape et la sortie (basé sur LeadActivity stage changes).
    Inclut aussi les leads actuellement dans chaque étape (stalled).
    """
    co = _co_filter(request.user)
    if co is None:
        return Response({'detail': 'Accès refusé.'}, status=403)

    from apps.crm.models import Lead

    # APRF14 — durées par étape en UNE requête LeadActivity (helper partagé
    # avec commercial_dashboard), au lieu d'une requête par lead.
    leads = list(borner_portee(Lead.objects.filter(**co, is_archived=False), request.user, 'leads'))  # ALEC22
    stage_dwell = durees_par_etape(leads)
    stalled = {key: 0 for key in stage_mod.STAGES}
    for lead in leads:
        # Lead actuellement dans son étape (comptage stalled)
        current_stage = lead.stage
        if current_stage in stalled:
            stalled[current_stage] += 1

    result = []
    for key in stage_mod.STAGES:
        dwells = stage_dwell[key]
        avg_days = round(sum(dwells) / len(dwells), 1) if dwells else None
        result.append({
            'stage': key,
            'label': stage_mod.STAGE_LABELS.get(key, key),
            'avg_days': avg_days,
            'sample_count': len(dwells),
            'currently_in_stage': stalled[key],
        })

    return Response({'velocity': result})


_PROBABILITES_ETAPE_REPONSE = inline_serializer('ReportingProbabilitesEtapeReponse', {
    'probabilites': drf_serializers.DictField(child=drf_serializers.FloatField()),
})


@extend_schema(responses={200: _PROBABILITES_ETAPE_REPONSE})
@api_view(['GET'])
@permission_classes([IsAuthenticatedInterne])
def probabilites_etape(request):
    """AANA66 (D-AANA-VER-2) — LA table des probabilités de base par étape
    (``core.win_probability``), recalibrée par société (``score_params.
    resoudre``), ouverte à tout rôle de la société (sans société : table du
    code). Clés : STAGES.py."""
    params = resoudre(request.user.company, NOM_WIN_PROBA, DEFAUTS_PARAMS)
    return Response({'probabilites': {
        cle: float(base_probability_for_stage(cle, params))
        for cle in stage_mod.STAGES}})
