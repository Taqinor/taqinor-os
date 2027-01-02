"""Export Excel (.xlsx) de la balance âgée — créances par tranche d'âge.

Miroir de l'export journal des ventes (apps.ventes) côté reporting : une ligne
par client avec ses encours bucketés 0–30 / 31–60 / 61–90 / 90+ jours + total.
Lecture seule, borné à la société (multi-tenant). `openpyxl` (pré-approuvé) est
importé À LA DEMANDE par `export_fichier.reponse_xlsx`.

Aucun prix d'achat ni marge n'est exposé : seuls les montants dus visibles.
"""
from decimal import Decimal

from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from authentication.permissions import IsResponsableOrAdmin
from .gardes_lecture import lecture_source  # ADRG70
from .export_fichier import (
    PARAM_SORTIE, nom_donnees, reponse_xlsx, sortie_demandee,
    valider_sortie,
)
from apps.roles.permissions import DroitDeLaGrille  # ASEC50
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema


def _s2(x):
    """Decimal → flottant au centime (valeur numérique de la cellule)."""
    return float(Decimal(x).quantize(Decimal('0.01')))


BALANCE_AGEE_HEADERS = [
    'Client', '0–30 j', '31–60 j', '61–90 j', '90+ j', 'Total dû',
]


#: Tranches de l'écran (paramètre ``bucket``) : colonne du résumé et libellé.
TRANCHES = {
    '0_30': (1, '0–30 j'), '31_60': (2, '31–60 j'),
    '61_90': (3, '61–90 j'), '90_plus': (4, '90+ j'),
}

DETAIL_HEADERS = [
    'Client', 'ICE', 'Facture', "Date d'émission", 'Échéance',
    'Jours de retard', 'Tranche', 'Montant dû',
]


def _tranche_de(jours):
    if jours <= 30:
        return '0_30'
    if jours <= 60:
        return '31_60'
    if jours <= 90:
        return '61_90'
    return '90_plus'


def _balance(user, tranche=None, totaux=True):
    """(résumé par client, détail par facture), bornés à la société.

    Réutilise la même source/bucketing que l'endpoint JSON
    `/ventes/balance-agee/` (apps.ventes.recouvrement._facture_due_rows)
    pour rester cohérent au centime. ``tranche`` filtre comme l'écran : les
    clients ayant un montant dans la tranche, avec toutes leurs colonnes (et
    donc toutes leurs factures dues au détail).
    """
    from apps.ventes.recouvrement import _facture_due_rows

    by_client = {}
    for f in _facture_due_rows(user):
        entry = by_client.setdefault(f.client_id, {
            'client_nom': f"{f.client.nom} {f.client.prenom or ''}".strip(),
            'ice': f.client.ice or '',
            '0_30': Decimal('0'), '31_60': Decimal('0'),
            '61_90': Decimal('0'), '90_plus': Decimal('0'),
            'total': Decimal('0'), 'factures': [],
        })
        cle = _tranche_de(f.jours_retard)
        entry[cle] += f.montant_du
        entry['total'] += f.montant_du
        entry['factures'].append((f, cle))

    ordered = sorted(
        by_client.values(), key=lambda e: e['total'], reverse=True)
    if tranche:
        ordered = [e for e in ordered if e[tranche] > 0]
    rows = [[
        e['client_nom'],
        _s2(e['0_30']), _s2(e['31_60']),
        _s2(e['61_90']), _s2(e['90_plus']), _s2(e['total']),
    ] for e in ordered]
    detail = [[
        e['client_nom'], e['ice'], f.reference, f.date_emission,
        f.echeance_exigible, f.jours_retard, TRANCHES[cle][1],
        _s2(f.montant_du),
    ] for e in ordered for f, cle in sorted(
        e['factures'], key=lambda p: p[0].jours_retard, reverse=True)]
    # Pied de page : totaux par tranche (réconciliation comptable).
    if rows and totaux:
        rows.append([
            'Total',
            sum(r[1] for r in rows), sum(r[2] for r in rows),
            sum(r[3] for r in rows), sum(r[4] for r in rows),
            sum(r[5] for r in rows),
        ])
        detail.append(
            ['Total', '', '', None, None, None, '',
             sum(r[7] for r in detail)])
    return rows, detail


def balance_agee_rows(user):
    """Lignes de la balance âgée (une par client + pied « Total »)."""
    return _balance(user)[0]


@extend_schema(
    parameters=[PARAM_SORTIE, OpenApiParameter(
        'bucket', OpenApiTypes.STR, required=False,
        enum=['all', *TRANCHES])],
    responses={(200, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'): OpenApiTypes.BINARY})
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin, lecture_source('ventes'),
                     DroitDeLaGrille('reporting_export')])
@valider_sortie
def balance_agee_export(request):
    """GET → .xlsx de la balance âgée (résumé par client + détail par facture),
    borné à la société de l'utilisateur connecté. ``?bucket=`` suit la tranche
    choisie à l'écran. ``?sortie=donnees`` : une ligne par facture."""
    user = request.user
    if not user.company_id and not user.is_superuser:
        return Response({'detail': 'Accès refusé.'}, status=403)
    tranche = request.query_params.get('bucket') or 'all'
    if tranche != 'all' and tranche not in TRANCHES:
        return Response({'detail': 'Tranche inconnue.'}, status=400)
    tranche = None if tranche == 'all' else tranche
    donnees = sortie_demandee(request) == 'donnees'
    rows, detail = _balance(user, tranche, totaux=not donnees)
    # Même « aujourd'hui » que ``Facture.jours_retard``, qui classe les lignes.
    arrete = timezone.now().date()
    nom = f'balance-agee-{arrete.isoformat()}'
    libelle = 'toutes'
    if tranche:
        nom += '-' + tranche.replace('_plus', '-plus').replace('_', '-')
        libelle = TRANCHES[tranche][1]
    if donnees:
        return reponse_xlsx(nom_donnees(nom), DETAIL_HEADERS, detail,
                            sheet_title='Détail par facture')
    return reponse_xlsx(
        f'{nom}.xlsx', BALANCE_AGEE_HEADERS, rows, sheet_title='Balance âgée',
        entete=[f'Balance âgée arrêtée au {arrete:%d/%m/%Y} — tranche : {libelle}'],
        feuilles=[('Détail par facture', DETAIL_HEADERS, detail)],
    )
