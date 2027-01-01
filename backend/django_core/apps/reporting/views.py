from datetime import date, timedelta
from decimal import Decimal

from django.db.models import Sum, Count
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from apps.ventes.models import Facture, LigneFacture, Devis
from apps.stock.models import Produit
from apps.crm.models import Client
from authentication.permissions import IsResponsableOrAdmin
from .export_fichier import (
    PARAM_SORTIE, export_xlsx, ligne_coupure, sortie_demandee, valider_sortie,
)
from .gardes_lecture import lecture_source  # ADRG70
from apps.roles.permissions import DroitDeLaGrille  # ADRG73
from core.analytics_db import analytics_queryset
from .metriques_ca import _part_ht  # ASOC73 — déplacé (1 définition)
# RPT1 — le calcul du CA encaissé vit dans ``metriques_ca`` (l'assistant lit le
# MÊME) ; les noms d'origine restent ceux de ce module.
from .metriques_ca import STATUTS_CA as _STATUTS_CA
from .metriques_ca import avec_du as _avec_du
from .metriques_ca import ca_encaisse_ht as _ca_encaisse_ht
from .metriques_ca import ht_encaisse as _ht_encaisse
from .services import borner_portee, lit_la_valeur_du_stock, portee_du_role  # ALEC22 / ALEC55 — portée du rôle
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers as drf_serializers
from drf_spectacular.utils import inline_serializer

import logging

logger = logging.getLogger(__name__)


def _co(user):
    """Return company filter kwargs or None for superuser."""
    if user.company_id:
        return {'company': user.company}
    if user.is_superuser:
        return {}
    return None


# ── FG92 — comparaison périodique ─────────────────────────────────────────────
def _prior_period(start, end):
    """Retourne (prev_start, prev_end) décalé d'un mois ou d'un an.

    Si start/end sont None, on calcule la fenêtre du mois courant vs le mois
    précédent (compare='prev') ou le même mois l'an passé (compare='yoy').
    """
    today = date.today()
    if start is None or end is None:
        # Par défaut : mois courant
        start = today.replace(day=1)
        end = today
    span = (end - start).days + 1
    return start - timedelta(days=span), end - timedelta(days=span)


def _yoy_period(start, end):
    """Même fenêtre, un an avant."""
    today = date.today()
    if start is None or end is None:
        start = today.replace(day=1)
        end = today
    try:
        prev_start = start.replace(year=start.year - 1)
    except ValueError:
        prev_start = start - timedelta(days=366)
    try:
        prev_end = end.replace(year=end.year - 1)
    except ValueError:
        prev_end = end - timedelta(days=366)
    return prev_start, prev_end


def _compare_kpi(current, previous):
    """Retourne {current, previous, delta_pct} pour un KPI numérique."""
    delta = None
    if previous and float(previous) != 0:
        delta = round((float(current) - float(previous)) / float(previous) * 100, 1)
    return {
        'current': float(current),
        'previous': float(previous),
        'delta_pct': delta,
    }


def _qdate(value):
    """Parse une date au format ISO, ou None."""
    try:
        return date.fromisoformat((value or '').strip())
    except (ValueError, TypeError):
        return None


_VIEWS_DASHBOARD_REPONSE = inline_serializer('ViewsDashboardReponse', {
    'kpis': drf_serializers.JSONField(allow_null=True),
    'ca_mensuel': drf_serializers.JSONField(allow_null=True),
    'top_produits': drf_serializers.JSONField(allow_null=True),
    'statuts_factures': drf_serializers.JSONField(allow_null=True),
    'conversion': drf_serializers.JSONField(allow_null=True),
    'stock_alerte': drf_serializers.JSONField(allow_null=True),
    'creances': drf_serializers.JSONField(allow_null=True),
    'comparison': drf_serializers.JSONField(allow_null=True),
})


@extend_schema(
    parameters=[
        PARAM_SORTIE,
        OpenApiParameter('compare', OpenApiTypes.STR, required=False),
        OpenApiParameter('from', OpenApiTypes.STR, required=False),
        OpenApiParameter('to', OpenApiTypes.STR, required=False),
        OpenApiParameter('export', OpenApiTypes.STR, required=False),
    ],
    responses={(200, 'application/json'): _VIEWS_DASHBOARD_REPONSE,
               (200, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'): OpenApiTypes.BINARY})
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin, lecture_source('ventes'),
                     DroitDeLaGrille('reporting_export', export=('xlsx',))])
@valider_sortie
def dashboard(request):
    """
    Retourne tous les agregats pour la page Reporting en un seul appel.
    Toutes les donnees sont filtrees par company de l'utilisateur connecte.
    """
    co = _co(request.user)
    if co is None:
        return Response({'detail': 'Acces refuse.'}, status=403)

    # ── KPIs ──────────────────────────────────────────────────────────────────
    factures_qs = borner_portee(Facture.objects.filter(**co), request.user, 'factures')  # ALEC22

    # AANA20 / D-AANA-6 / AANA55 — encaissé = part HT des paiements reçus, attente = part HT de
    # ``montant_du`` (avoirs déduits), sur émises, en retard et payées.
    # APRF13 — lues UNE fois, préchargées (``factures_avec_montant_du``).
    factures_ca = _avec_du(factures_qs.filter(statut__in=_STATUTS_CA))
    ca_paye = _ca_encaisse_ht(factures_ca)
    ca_attente = _ca_attente_ht(factures_ca)

    nb_clients = Client.objects.filter(**co).count()

    # Valeur stock = quantite * prix_vente ; ``None`` (ni calculée ni servie)
    # sans le droit aux montants du stock de la société.
    valeur_stock = None
    if lit_la_valeur_du_stock(request.user):
        valeur_stock = float(sum(
            (p.quantite_stock or 0) * p.prix_vente
            for p in Produit.objects.filter(**co, is_archived=False)))

    # ── CA mensuel (12 derniers mois) ─────────────────────────────────────────
    debut = date.today().replace(day=1) - timedelta(days=365)
    # CA HT encaissé par mois (même règle — AANA55)
    ca_mensuel = _ca_mensuel([
        (f, du) for f, du in factures_ca
        if f.date_emission is not None and f.date_emission >= debut
    ])

    # ── Top 5 produits vendus ─────────────────────────────────────────────────
    # YHARD9 — agrégats BI (lecture seule) : route vers le réplica analytique si
    # configuré, no-op strict sinon. Scoping société inchangé (filtres préservés).
    top_produits = (
        analytics_queryset(LigneFacture.objects)
        .filter(facture__in=factures_qs.filter(statut=Facture.Statut.PAYEE))
        .values('produit__nom')
        .annotate(qte=Sum('quantite'))
        .order_by('-qte')[:5]
    )

    # ── Statuts des factures ──────────────────────────────────────────────────
    statuts_factures = (
        analytics_queryset(factures_qs)
        .values('statut')
        .annotate(nb=Count('id'))
        .order_by('statut')
    )
    statut_labels = {
        'brouillon': 'Brouillon',
        'emise': 'Émise',
        'payee': 'Payée',
        'en_retard': 'En retard',
        'annulee': 'Annulée',
    }
    statut_colors = {
        'brouillon': '#94a3b8',
        'emise': '#3b82f6',
        'payee': '#22c55e',
        'en_retard': '#ef4444',
        'annulee': '#f59e0b',
    }

    # ── Taux conversion Devis → Facture ───────────────────────────────────────
    devis_qs = borner_portee(Devis.objects.filter(**co), request.user, 'devis')
    nb_devis_total = devis_qs.count()
    # AANA19 — signés = acceptés ACTIFS (helper unique du reporting).
    from apps.reporting.pipeline import _devis_signes
    nb_devis_acceptes = borner_portee(_devis_signes(co), request.user, 'devis').count()
    nb_factures_emises = factures_qs.exclude(
        statut__in=[Facture.Statut.BROUILLON, Facture.Statut.ANNULEE]
    ).count()
    # AANA58 (D-AANA-VER-1) — taux SERVI = celui du Quote-to-cash : acceptés ÷ devis
    # ENVOYÉS dans la période (from/to, sinon 365 j), via LE sélecteur ventes.
    from apps.ventes.selectors import taux_acceptation_periode
    fin_t = _qdate(request.query_params.get('to')) or date.today()
    debut_t = _qdate(request.query_params.get('from')) or fin_t - timedelta(days=365)
    taux_acc = taux_acceptation_periode(co.get('company'), debut_t, fin_t, portee_du_role(request.user))  # ALEC55

    # ── Stock critique (produits sous seuil, seuil > 0) ───────────────────────
    from django.db.models import F

    from apps.stock.selectors_promis import sans_les_muets
    stock_alerte_list = list(
        sans_les_muets(Produit.objects.filter(**co, is_archived=False))
        .exclude(seuil_alerte=0)
        .filter(quantite_stock__lte=F('seuil_alerte'))
        .order_by('quantite_stock')
        .values('nom', 'quantite_stock', 'seuil_alerte')[:15]
    )

    # ── Créances clients ──────────────────────────────────────────────────────
    # AANA20 / D-AANA-6 — la créance est ``Facture.montant_du`` (TTC restant
    # dû : paiements, retenues, avoirs et abandons déduits, notes de débit
    # ajoutées), jamais une somme HT de lignes.
    today = date.today()
    factures_impayees = _avec_du(
        factures_qs
        .filter(statut__in=[Facture.Statut.EMISE, Facture.Statut.EN_RETARD])
        .select_related('client')
    )
    creances = {}
    for f, montant in factures_impayees:
        if montant <= 0:
            continue
        cid = f.client_id
        if cid not in creances:
            creances[cid] = {
                'client': str(f.client),
                'nb_factures': 0,
                'montant_total': Decimal('0'),
                'jours_retard_max': 0,
            }
        creances[cid]['nb_factures'] += 1
        creances[cid]['montant_total'] += montant
        if f.date_echeance:
            retard = (today - f.date_echeance).days
            if retard > creances[cid]['jours_retard_max']:
                creances[cid]['jours_retard_max'] = retard

    nb_clients_debiteurs = len(creances)
    creances_list = sorted(
        [
            {**v, 'montant_total': float(v['montant_total'])}
            for v in creances.values()
        ],
        key=lambda x: x['montant_total'],
        reverse=True,
    )[:10]

    # ── Export .xlsx (KPIs + créances clients) — scopé société ────────────
    if request.query_params.get('export') == 'xlsx':
        from apps.crm.exports import build_xlsx_response
        headers = ['Section', 'Libellé', 'Valeur', 'Détail']
        rows = [
            ['KPI', 'CA encaissé HT (DH)', float(ca_paye), 'Factures payées'],
            ['KPI', 'En attente de paiement HT (DH)', float(ca_attente),
             'Émises + en retard (+ reliquats)'],
            ['KPI', 'Clients actifs', nb_clients, 'Total base clients'],
        ]
        if valeur_stock is not None:
            rows.append(['KPI', 'Valeur du stock (DH)', valeur_stock,
                         'Prix vente × quantité'])
        for c in creances_list:
            rows.append([
                'Créance TTC restant dû', c['client'], c['montant_total'],
                f"{c['nb_factures']} facture(s) · retard max "
                f"{c['jours_retard_max']} j",
            ])
        coupe = nb_clients_debiteurs > len(creances_list)
        if sortie_demandee(request) == 'donnees':
            return export_xlsx(
                'reporting-dashboard.xlsx', headers, rows, 'Reporting',
                request=request,
                coupure=(len(creances_list), nb_clients_debiteurs)
                if coupe else None)
        if coupe:
            rows.append(ligne_coupure(len(creances_list), nb_clients_debiteurs)
                        + ['Créances clients', '', ''])
        return build_xlsx_response(
            'reporting-dashboard.xlsx', headers, rows, sheet_title='Reporting')

    # ── FG92 — comparaison période (?compare=prev|yoy) ───────────────────────
    # Sans ``from``, la valeur courante porte sur tout l'historique : rien ne
    # lui est comparable, donc pas de comparaison. ``to`` absent = aujourd'hui.
    compare = request.query_params.get('compare')
    comparison = None
    from_param = _qdate(request.query_params.get('from'))
    if compare in ('prev', 'yoy') and from_param:
        to_param = _qdate(request.query_params.get('to')) or date.today()
        if compare == 'prev':
            p_start, p_end = _prior_period(from_param, to_param)
        else:
            p_start, p_end = _yoy_period(from_param, to_param)
        prev_fqs = factures_qs.filter(
            date_emission__gte=p_start,
            date_emission__lte=p_end)
        prev_ca = _ca_encaisse_ht(prev_fqs.filter(statut__in=_STATUTS_CA))
        prev_leads = 0
        try:
            from apps.crm.models import Lead
            prev_leads = borner_portee(Lead.objects.filter(
                **co, is_archived=False, date_creation__date__gte=p_start,
                date_creation__date__lte=p_end), request.user, 'leads').count()
        except Exception:
            logger.warning("dashboard : échec ignoré, comportement dégradé", exc_info=True)
        from apps.crm.models import Lead
        curr_from = _qdate(request.query_params.get('from'))
        curr_to = _qdate(request.query_params.get('to'))
        curr_fqs_f = factures_qs
        if curr_from:
            curr_fqs_f = curr_fqs_f.filter(date_emission__gte=curr_from)
        if curr_to:
            curr_fqs_f = curr_fqs_f.filter(date_emission__lte=curr_to)
        curr_ca = _ca_encaisse_ht(curr_fqs_f.filter(statut__in=_STATUTS_CA))
        curr_leads = borner_portee(Lead.objects.filter(**co, is_archived=False), request.user, 'leads')  # ASUP50
        if curr_from:
            curr_leads = curr_leads.filter(date_creation__date__gte=curr_from)
        if curr_to:
            curr_leads = curr_leads.filter(date_creation__date__lte=curr_to)
        curr_leads_count = curr_leads.count()
        comparison = {
            'period': compare,
            'prev_start': p_start.isoformat(),
            'prev_end': p_end.isoformat(),
            'ca_paye': _compare_kpi(curr_ca, prev_ca),
            'nb_leads': _compare_kpi(curr_leads_count, prev_leads),
        }

    return Response({
        'kpis': {
            'ca_paye': float(ca_paye),
            'ca_attente': float(ca_attente),
            'nb_clients': nb_clients,
            'valeur_stock': valeur_stock,
        },
        'ca_mensuel': ca_mensuel,
        'top_produits': [
            {'nom': t['produit__nom'], 'qte': float(t['qte'])}
            for t in top_produits
        ],
        'statuts_factures': [
            {
                'name': statut_labels.get(s['statut'], s['statut']),
                'value': s['nb'],
                'color': statut_colors.get(s['statut'], '#94a3b8'),
            }
            for s in statuts_factures
        ],
        'conversion': {
            'nb_devis': nb_devis_total,
            'nb_acceptes': nb_devis_acceptes,
            'nb_factures': nb_factures_emises,
            'taux_acceptation_pct': taux_acc['taux_pct'],
            'nb_envoyes_periode': taux_acc['envoyes'],
            'nb_acceptes_periode': taux_acc['acceptes'],
        },
        'stock_alerte': stock_alerte_list,
        'creances': creances_list,
        'comparison': comparison,
    })


def _ca_attente_ht(factures):
    """AANA55 — CA HT en attente : part HT de ``montant_du`` (paiements et
    avoirs déduits) de chaque facture (queryset ou paires ``_avec_du``)."""
    return sum((_part_ht(f, du) for f, du in _avec_du(factures)),
               Decimal('0'))


def _ca_mensuel(factures_qs):
    """
    Retourne le CA HT ENCAISSÉ par mois pour les 12 derniers mois.
    Format : [{'mois': 'Jan 2025', 'ca': 12345.67}, ...]

    AANA55 — part HT des paiements reçus (``_ht_encaisse``), jamais une
    somme de lignes ni le ``total_ht`` d'une facture soldée par un avoir.
    """
    from collections import defaultdict

    par_mois = defaultdict(Decimal)
    for f, _du in _avec_du(factures_qs):  # APRF13 — queryset ou paires
        cle = f.date_emission.strftime('%Y-%m')
        par_mois[cle] += _ht_encaisse(f)

    mois_labels = {
        '01': 'Jan', '02': 'Fév', '03': 'Mar', '04': 'Avr',
        '05': 'Mai', '06': 'Jun', '07': 'Jul', '08': 'Aoû',
        '09': 'Sep', '10': 'Oct', '11': 'Nov', '12': 'Déc',
    }

    result = []
    # Recule de mois CALENDAIRES (12 mois distincts finissant ce mois) — un
    # recul en jours (i*30) dérive et peut sauter ou dupliquer un mois.
    cur = date.today().replace(day=1)
    months = []
    for _ in range(12):
        months.append(cur)
        # Mois précédent : le 1er du mois courant moins un jour, ramené au 1er.
        cur = (cur - timedelta(days=1)).replace(day=1)
    for d in reversed(months):
        cle = d.strftime('%Y-%m')
        mois_num = d.strftime('%m')
        label = f"{mois_labels[mois_num]} {d.year}"
        result.append({'mois': label, 'ca': float(par_mois.get(cle, 0))})

    return result
