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
from .metriques_ca import encaissements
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
    """Parse une date au format ISO, ou None. Avant 1900 : illisible (la
    période de comparaison sortirait du calendrier)."""
    try:
        lue = date.fromisoformat((value or '').strip())
    except (ValueError, TypeError):
        return None
    return lue if lue.year >= 1900 else None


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

    # F5 / D1 — encaissé = argent reçu à la date du paiement, TTC (sans
    # ``from``/``to`` : le mois en cours). D3 — créances = la balance âgée.
    du_p, au_p = _periode_encaisse(request)
    ca_paye = _encaisse(request.user, du_p, au_p)
    factures_dues = _factures_de_la_balance(request.user)
    ca_attente = sum((f.montant_du for f in factures_dues), Decimal('0'))
    # D12 / D4 — la part en retard dès le premier jour, sur les mêmes factures.
    ca_echu = sum((f.montant_du for f in factures_dues if f.jours_retard > 0), Decimal('0'))

    nb_clients = Client.objects.filter(**co).count()

    # Valeur stock = quantite * prix_vente ; ``None`` (ni calculée ni servie)
    # sans le droit aux montants du stock de la société.
    valeur_stock = None
    if lit_la_valeur_du_stock(request.user):
        valeur_stock = float(sum(
            (p.quantite_stock or 0) * p.prix_vente
            for p in Produit.objects.filter(**co, is_archived=False)))

    # ── Encaissé mensuel (12 derniers mois, au mois du paiement) ─────────────
    ca_mensuel = _ca_mensuel(request.user.company, request.user)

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

    # ── Créances clients (les factures de la balance âgée) ────────────────
    creances_list, nb_clients_debiteurs = _creances(factures_dues)

    # ── Export .xlsx (KPIs + créances clients) — scopé société ────────────
    if request.query_params.get('export') == 'xlsx':
        from apps.crm.exports import build_xlsx_response
        headers = ['Section', 'Libellé', 'Valeur', 'Détail']
        rows = [
            ['KPI', 'Encaissé TTC (MAD), du %s au %s' % (
                du_p.strftime('%d/%m/%Y'), au_p.strftime('%d/%m/%Y')),
             float(ca_paye), 'Paiements reçus, à la date du paiement'],
            ['KPI', 'En attente de paiement TTC (MAD)', float(ca_attente),
             'Total dû de la balance âgée'],
            ['KPI', 'Clients actifs', nb_clients, 'Total base clients'],
        ]
        if valeur_stock is not None:
            rows.append(['KPI', 'Valeur du stock (MAD)', valeur_stock,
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
    # Sans ``from``, aucune période n'est demandée : pas de comparaison.
    # ``to`` absent = aujourd'hui.
    compare = request.query_params.get('compare')
    comparison = None
    from_param = _qdate(request.query_params.get('from'))
    if compare in ('prev', 'yoy') and from_param:
        to_param = _qdate(request.query_params.get('to')) or date.today()
        if compare == 'prev':
            p_start, p_end = _prior_period(from_param, to_param)
        else:
            p_start, p_end = _yoy_period(from_param, to_param)
        prev_ca = _encaisse(request.user, p_start, p_end)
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
            'ca_paye': _compare_kpi(ca_paye, prev_ca),
            'nb_leads': _compare_kpi(curr_leads_count, prev_leads),
        }

    return Response({
        'kpis': {
            'ca_paye': float(ca_paye),
            'ca_paye_base': 'TTC',
            'ca_paye_du': du_p.isoformat(),
            'ca_paye_au': au_p.isoformat(),
            'ca_attente': float(ca_attente),
            'ca_attente_echu': float(ca_echu),
            'ca_attente_base': 'TTC',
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


def _periode_encaisse(request):
    """``(du, au)`` de la tuile : ``from``/``to``, sinon le mois en cours."""
    au = _qdate(request.query_params.get('to')) or date.today()
    du = _qdate(request.query_params.get('from')) or au.replace(day=1)
    return du, au


def _encaisse(user, du, au):
    """Argent reçu de ``[du, au]`` (TTC, date du paiement), portée du rôle."""
    return encaissements(user.company, du, au, user=user).montant


def _factures_de_la_balance(user):
    """Les factures de la balance âgée : le même prédicat, la même portée."""
    from apps.facturation.recouvrement import (
        facture_relancable, factures_dues_qs)
    return [f for f in factures_dues_qs(user) if facture_relancable(f)[0]]


def _creances(factures):
    """``(10 plus gros débiteurs, nombre de débiteurs)`` — TTC restant dû et
    retard de ``Facture.jours_retard`` (repli 30 jours compris)."""
    creances = {}
    for f in factures:
        ligne = creances.setdefault(f.client_id, {
            'client': str(f.client), 'nb_factures': 0,
            'montant_total': Decimal('0'), 'jours_retard_max': 0})
        ligne['nb_factures'] += 1
        ligne['montant_total'] += f.montant_du
        ligne['jours_retard_max'] = max(
            ligne['jours_retard_max'], f.jours_retard)
    triees = sorted(creances.values(), key=lambda c: c['montant_total'],
                    reverse=True)
    return ([{**c, 'montant_total': float(c['montant_total'])}
             for c in triees[:10]], len(creances))


def _ca_mensuel(company, user):
    """Argent reçu (TTC) par mois CALENDAIRE de paiement, 12 mois finissant ce
    mois : ``[{'mois': 'Jan 2025', 'ca': 12345.67}, ...]``."""
    mois_labels = ('Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun', 'Jul', 'Aoû',
                   'Sep', 'Oct', 'Nov', 'Déc')
    aujourdhui = date.today()
    rang = aujourdhui.year * 12 + aujourdhui.month - 1
    mois = [(r // 12, r % 12 + 1) for r in range(rang - 11, rang + 1)]
    # UNE lecture de toute la fenêtre, puis les lignes au mois du paiement.
    recu = dict.fromkeys(mois, Decimal('0'))
    for ligne in encaissements(company, date(*mois[0], 1), aujourdhui,
                               user=user).lignes:
        recu[(ligne.date.year, ligne.date.month)] += ligne.montant
    return [{'mois': f'{mois_labels[m - 1]} {annee}',
             'ca': float(recu[(annee, m)])} for annee, m in mois]
