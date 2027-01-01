"""XFSM17 — Scorecard technicien (coaching).

Combine en UNE vue par technicien les briques déjà existantes, jamais
regroupées ensemble :
  * interventions terminées + durée réelle vs estimée (F15, XFSM22)
  * récidives (XFSM15, `sav.Ticket.est_recidive`)
  * ponctualité (XFSM5, `installations.selectors.taux_ponctualite`)
  * utilisation (FG299, `installations.selectors.plan_de_charge_equipes`)

Lecture seule, multi-tenant. Réservé responsable/admin — JAMAIS visible par
le technicien lui-même, et n'expose AUCUN coût interne (prix d'achat,
marge). Compare le technicien à la moyenne de l'équipe (tous les
techniciens actifs sur la période).
"""
from datetime import date

from .export_fichier import (
    PARAM_SORTIE, export_xlsx, sortie_demandee, valider_sortie,
)
from authentication.permissions import (IsAdminOrResponsableTier,  # ALEC27
                                        IsResponsableOrAdmin)
from .gardes_lecture import lecture_source  # ADRG70
from apps.roles.permissions import DroitDeLaGrille  # ASEC50
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers as drf_serializers
from drf_spectacular.utils import inline_serializer


def _qdate(value):
    """Parse une date ?from=/?to= au format ISO, ou None.

    BUG réel corrigé : les chaînes brutes de ``request.query_params``
    passaient telles quelles jusqu'à ``plan_de_charge_equipes`` /
    ``_jours_ouvres`` (installations/selectors.py), qui fait de
    l'arithmétique de dates (``jour.weekday()``) — un ``AttributeError``
    garanti dès que ``?from=&to=`` sont fournis (donc dès qu'on filtre par
    période, le cas d'usage principal du paramètre)."""
    try:
        return date.fromisoformat((value or '').strip())
    except (ValueError, TypeError):
        return None


def _co(user):
    if user.company_id:
        return {'company': user.company}
    if user.is_superuser:
        return {}
    return None


def _pct(numerator, denominator):
    if not denominator:
        return None
    return round(numerator / denominator * 100, 1)


def _avg(values):
    vals = [v for v in values if v is not None]
    if not vals:
        return None
    return round(sum(vals) / len(vals), 1)


def _technicien_stats(company, technicien, *, start=None, end=None):
    """Statistiques brutes d'UN technicien sur la fenêtre [start, end]."""
    from apps.installations import selectors as installations_selectors
    from apps.installations.field_capture import labour_days_for_intervention
    from apps.installations.models import Intervention
    from apps.sav.models import Ticket

    interv_qs = Intervention.objects.filter(
        company=company, technicien=technicien, annulee=False)
    if start:
        interv_qs = interv_qs.filter(date_prevue__gte=start)
    if end:
        interv_qs = interv_qs.filter(date_prevue__lte=end)
    interventions = list(interv_qs.select_related('installation'))

    terminees = [
        i for i in interventions
        if i.statut in (Intervention.Statut.TERMINEE, Intervention.Statut.VALIDEE)
    ]
    durees_reelles = []
    for i in terminees:
        jours = labour_days_for_intervention(i)
        if jours is not None:
            durees_reelles.append(float(jours))

    # AANA24 / D-AANA-2 — un ticket annulé sort de tout taux (même base que
    # reports_field / sav_sla).
    ticket_qs = Ticket.objects.filter(
        company=company, technicien_responsable=technicien, annule=False)
    if start:
        ticket_qs = ticket_qs.filter(date_creation__date__gte=start)
    if end:
        ticket_qs = ticket_qs.filter(date_creation__date__lte=end)
    tickets = list(ticket_qs)
    recidives = sum(1 for t in tickets if t.est_recidive)

    ponctualite = installations_selectors.taux_ponctualite(
        company, debut=start, fin=end, technicien_id=technicien.id)

    utilisation_pct = None
    if start and end:
        plan = installations_selectors.plan_de_charge_equipes(
            company, start, end)
        entry = next(
            (t for t in plan['techniciens'] if t['technicien_id'] == technicien.id),
            None)
        if entry:
            utilisation_pct = entry['charge_pct']

    return {
        'technicien_id': technicien.id,
        'technicien': technicien.get_full_name() or technicien.username,
        'interventions_total': len(interventions),
        'interventions_terminees': len(terminees),
        'duree_reelle_moyenne_jours': _avg(durees_reelles),
        'nb_recidives': recidives,
        'taux_recidive_pct': _pct(recidives, len(tickets)),
        'ponctualite_pct': ponctualite['taux_pct'],
        'utilisation_pct': utilisation_pct,
    }


_TECHNICIEN_SCORECARD_TECHNICIEN_SCORECARD_REPONSE = inline_serializer(
    'TechnicienScorecardTechnicienScorecardReponse', {
        'scorecard': drf_serializers.JSONField(allow_null=True),
        'moyenne_equipe': drf_serializers.JSONField(allow_null=True),
    })


@extend_schema(
    parameters=[
        PARAM_SORTIE,
        OpenApiParameter('technicien', OpenApiTypes.INT, required=True),
        OpenApiParameter('from', OpenApiTypes.STR, required=False),
        OpenApiParameter('to', OpenApiTypes.STR, required=False),
        OpenApiParameter('export', OpenApiTypes.STR, required=False),
    ],
    responses={(200, 'application/json'): _TECHNICIEN_SCORECARD_TECHNICIEN_SCORECARD_REPONSE,
               (200, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'): OpenApiTypes.BINARY})
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin, IsAdminOrResponsableTier,
                     lecture_source('installations'),
                     DroitDeLaGrille('reporting_export', export=('xlsx',))])
@valider_sortie
def technicien_scorecard(request):
    """XFSM17 — Scorecard technicien (`insights/technicien-scorecard/`).

    `?technicien=<id>` (requis) et `?periode=&from=&to=` (fenêtre optionnelle
    sur `date_prevue`/`date_creation`). Renvoie le scorecard du technicien
    ainsi que la MOYENNE ÉQUIPE (tous les techniciens de la société ayant au
    moins une intervention sur la fenêtre) pour comparaison. Jamais de coût
    interne. `?export=xlsx` renvoie un tableau récapitulatif technicien vs
    moyenne équipe."""
    co = _co(request.user)
    if co is None:
        return Response({'detail': 'Accès refusé.'}, status=403)

    from django.contrib.auth import get_user_model
    from apps.installations.models import Intervention

    technicien_id = request.query_params.get('technicien')
    if not technicien_id:
        return Response({'detail': '?technicien est requis.'}, status=400)

    User = get_user_model()
    try:
        technicien = User.objects.get(id=technicien_id, company=request.user.company)
    except (User.DoesNotExist, ValueError):
        return Response({'detail': 'Technicien introuvable.'}, status=404)
    # ALEC27 — le responsable ne lit que les techniciens de sa portée.
    visibles = request.user.visible_user_ids()
    if visibles is not None and technicien.id not in visibles:
        return Response({'detail': 'Technicien introuvable.'}, status=404)

    start = _qdate(request.query_params.get('from'))
    end = _qdate(request.query_params.get('to'))

    scorecard = _technicien_stats(
        request.user.company, technicien, start=start, end=end)

    # ── Moyenne équipe : tous les techniciens ayant au moins une intervention
    # sur la fenêtre (même bassin que XFSM2 `_techniciens_eligibles`). ──
    equipe_qs = Intervention.objects.filter(
        company=request.user.company, technicien__isnull=False, annulee=False)
    if start:
        equipe_qs = equipe_qs.filter(date_prevue__gte=start)
    if end:
        equipe_qs = equipe_qs.filter(date_prevue__lte=end)
    equipe_ids = list(
        equipe_qs.values_list('technicien_id', flat=True).distinct())

    stats_equipe = []
    for uid in equipe_ids:
        try:
            u = User.objects.get(id=uid)
        except User.DoesNotExist:
            continue
        stats_equipe.append(
            _technicien_stats(request.user.company, u, start=start, end=end))

    def _moyenne_equipe(key):
        return _avg([s[key] for s in stats_equipe])

    moyenne_equipe = {
        'nb_techniciens': len(stats_equipe),
        'interventions_terminees': _moyenne_equipe('interventions_terminees'),
        'duree_reelle_moyenne_jours': _moyenne_equipe('duree_reelle_moyenne_jours'),
        'taux_recidive_pct': _moyenne_equipe('taux_recidive_pct'),
        'ponctualite_pct': _moyenne_equipe('ponctualite_pct'),
        'utilisation_pct': _moyenne_equipe('utilisation_pct'),
    }

    result = {
        'scorecard': scorecard,
        'moyenne_equipe': moyenne_equipe,
    }

    if request.query_params.get('export') == 'xlsx':
        rows = [
            ['Technicien', scorecard['interventions_terminees'],
             scorecard['duree_reelle_moyenne_jours'],
             scorecard['taux_recidive_pct'], scorecard['ponctualite_pct'],
             scorecard['utilisation_pct']],
            ['Moyenne équipe', moyenne_equipe['interventions_terminees'],
             moyenne_equipe['duree_reelle_moyenne_jours'],
             moyenne_equipe['taux_recidive_pct'],
             moyenne_equipe['ponctualite_pct'],
             moyenne_equipe['utilisation_pct']],
        ]
        nom = technicien.get_full_name() or technicien.username
        libelle = ''
        if sortie_demandee(request) == 'donnees':
            # F27 — la ligne du technicien seule : la moyenne est un agrégat.
            libelle, rows = 'Technicien', [[nom, *rows[0][1:]]]
        return export_xlsx(
            'scorecard-technicien.xlsx',
            [libelle, 'Interventions terminées', 'Durée réelle moy. (j)',
             '% récidive', '% ponctualité', '% utilisation'],
            rows, 'Scorecard', debut=start, fin=end,
            filtres={'Technicien': nom}, request=request)

    return Response(result)
