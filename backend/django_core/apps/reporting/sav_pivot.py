"""ZSAV7 — pivot/graphique tickets SAV (technicien×statut…) via le dataset BI
`sav_tickets` déclaré côté `apps.sav.bi_datasets`, lu par le noyau
(`core.data_explorer`/`core.pivot`) — jamais d'import de `apps.sav.models`
depuis `reporting` (frontière cross-app, contrat import-linter).

Le coût interne (`Ticket.cout`) est MASQUÉ sans la permission
`prix_achat_voir` (`request.user.can_view_buy_prices`) — jamais exposé côté
JSON ni export xlsx sans elle."""
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from authentication.permissions import IsResponsableOrAdmin
from apps.roles.permissions import DroitDeLaGrille  # ASEC50
from .export_fichier import PARAM_SORTIE, export_xlsx, valider_sortie
from .gardes_lecture import lecture_source  # ADRG70
from .query_params import DATE_OU_VIDE, date_param
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers as drf_serializers
from drf_spectacular.utils import inline_serializer


def _co(user):
    if user.company_id:
        return user.company
    return None


_SAV_PIVOT_SAV_TICKETS_PIVOT_REPONSE = inline_serializer('SavPivotSavTicketsPivotReponse', {
    'row_keys': drf_serializers.JSONField(required=False, allow_null=True),
    'col_keys': drf_serializers.JSONField(required=False, allow_null=True),
    'cells': drf_serializers.JSONField(required=False, allow_null=True),
    'row_totals': drf_serializers.JSONField(required=False, allow_null=True),
    'col_totals': drf_serializers.JSONField(required=False, allow_null=True),
    'grand_total': drf_serializers.JSONField(required=False, allow_null=True),
    'agg': drf_serializers.JSONField(required=False, allow_null=True),
    'measure': drf_serializers.JSONField(required=False, allow_null=True),
})


# ENF11 — champs interrogeables du dataset `sav_tickets` (miroir de
# `apps.sav.bi_datasets.FIELDS`, gardé identique par un test : reporting ne
# l'importe pas, frontière cross-app). Un autre champ répond 400.
PIVOT_CHAMPS = [
    'id', 'statut', 'priorite', 'type', 'technicien_responsable_id',
    'technicien_responsable__username', 'mois_ouverture', 'cout',
    'delai_resolution_jours',
]


@extend_schema(
    parameters=[
        OpenApiParameter('rows', OpenApiTypes.STR, required=False,
                         enum=PIVOT_CHAMPS),
        OpenApiParameter('columns', OpenApiTypes.STR, required=False,
                         enum=PIVOT_CHAMPS),
        OpenApiParameter('export', OpenApiTypes.STR, required=False),
        PARAM_SORTIE,
    ],
    responses={(200, 'application/json'): _SAV_PIVOT_SAV_TICKETS_PIVOT_REPONSE,
               (200, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'): OpenApiTypes.BINARY})
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin, lecture_source('sav'),
                     DroitDeLaGrille('reporting_export', export=('xlsx',))])
@valider_sortie
def sav_tickets_pivot(request):
    """ZSAV7 — ``GET reporting/insights/sav-tickets-pivot/``.

    ``?rows=technicien_responsable__username&columns=statut`` (défaut :
    lignes=technicien, colonnes=statut, mesure=nombre). ``?export=xlsx``
    renvoie un tableau plat (une ligne par groupe rows×columns)."""
    from core import data_explorer
    from core.pivot import PivotSpec, build_pivot

    company = _co(request.user)
    if company is None:
        return Response({'detail': 'Accès refusé.'}, status=403)

    rows_field = request.query_params.get(
        'rows', 'technicien_responsable__username')
    columns_field = request.query_params.get('columns', 'statut')

    try:
        records = data_explorer.run_query(
            'sav_tickets', company, request.user, {
                'select': [rows_field, columns_field, 'id'],
            })
    except data_explorer.DatasetInconnu as exc:
        return Response({'detail': str(exc)}, status=404)
    except data_explorer.ChampNonAutorise as exc:
        return Response({'detail': str(exc)}, status=400)

    spec = PivotSpec(rows=[rows_field], columns=[columns_field], agg='count')
    pivot = build_pivot(records, spec)

    if request.query_params.get('export') == 'xlsx':
        headers = ([rows_field]
                   + [','.join(ck) for ck in pivot['col_keys']] + ['Total'])
        rows_out = []
        for rk in pivot['row_keys']:
            key = ','.join(rk)
            row_out = [key]
            for ck in pivot['col_keys']:
                ck_key = ','.join(ck)
                row_out.append(pivot['cells'].get(key, {}).get(ck_key, 0))
            row_out.append(pivot['row_totals'].get(key, 0))
            rows_out.append(row_out)
        return export_xlsx(
            'pivot-tickets-sav.xlsx', headers, rows_out, 'Tickets SAV',
            request=request)

    return Response(pivot)


_SAV_PIVOT_SAV_TICKETS_COUT_MOYEN_REPONSE = inline_serializer('SavPivotSavTicketsCoutMoyenReponse', {
    'rows': drf_serializers.JSONField(allow_null=True),
})


@extend_schema(
    responses={200: _SAV_PIVOT_SAV_TICKETS_COUT_MOYEN_REPONSE})
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin, lecture_source('sav')])
def sav_tickets_cout_moyen(request):
    """ZSAV7 — coût interne moyen par technicien (mesure gated
    `prix_achat_voir`). Renvoie 403 explicite sans la permission — jamais un
    JSON avec le champ silencieusement absent (pas d'ambiguïté "vide" vs
    "masqué")."""
    company = _co(request.user)
    if company is None:
        return Response({'detail': 'Accès refusé.'}, status=403)
    if not request.user.can_view_buy_prices:
        return Response(
            {'detail': 'Coût interne réservé (permission prix_achat_voir).'},
            status=403)

    from core import data_explorer

    rows = data_explorer.run_query(
        'sav_tickets', company, request.user, {
            'group_by': ['technicien_responsable__username'],
            'aggregates': [
                {'alias': 'cout_moyen', 'fn': 'avg', 'field': 'cout'},
                {'alias': 'n', 'fn': 'count', 'field': 'id'},
            ],
        })
    return Response({'rows': rows})


_SAV_PIVOT_SAV_TAUX_ATTACHE_REPONSE = inline_serializer('SavPivotSavTauxAttacheReponse', {
    'total': drf_serializers.JSONField(allow_null=True),
    'avec_contrat': drf_serializers.JSONField(allow_null=True),
    'taux_pct': drf_serializers.JSONField(allow_null=True),
})


@extend_schema(
    parameters=[
        OpenApiParameter('date_debut', DATE_OU_VIDE, required=False),
        OpenApiParameter('date_fin', DATE_OU_VIDE, required=False),
    ],
    responses={200: _SAV_PIVOT_SAV_TAUX_ATTACHE_REPONSE})
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin, lecture_source('sav')])
def sav_taux_attache(request):
    """YSERV10 — ``GET reporting/insights/sav-taux-attache/`` : part des
    chantiers réceptionnés de la période (``?date_debut=``/``?date_fin=``,
    ISO ``YYYY-MM-DD``) qui ont un contrat de maintenance actif ≤90 j après
    réception. Lu via ``apps.sav.selectors.taux_attache`` (frontière
    cross-app — jamais un import de ``apps.sav.models``)."""
    company = _co(request.user)
    if company is None:
        return Response({'detail': 'Accès refusé.'}, status=403)

    from apps.sav.selectors import taux_attache

    date_debut = date_param(request, 'date_debut')
    date_fin = date_param(request, 'date_fin')
    result = taux_attache(company, date_debut=date_debut, date_fin=date_fin)
    return Response(result)
