"""T13/T14/T15 — Hub « Rapports » (lecture seule, multi-tenant).

Trois rapports agrégés à la lecture : ventes/pipeline (T13), stock (T14),
service chantier+SAV (T15). Chacun renvoie du JSON ; avec ?format=xlsx il
renvoie un .xlsx (table principale). Le PRIX D'ACHAT (stock) est interne :
présent dans le rapport stock (usage interne), jamais dans un export client.
"""
from datetime import date, timedelta
from decimal import Decimal

from django.db import transaction
from django.db.models import Count, Sum, F, DecimalField
from django.db.models.functions import Coalesce
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from authentication.permissions import IsResponsableOrAdmin
from .gardes_lecture import lecture_source  # ADRG70
from .services import borner_portee, lit_la_valeur_du_stock  # ALEC22 — portée du rôle
from apps.roles.permissions import DroitDeLaGrille  # ASEC50
from .export_fichier import PARAM_SORTIE, export_xlsx, valider_sortie
from apps.crm import stages as stage_mod
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers as drf_serializers
from drf_spectacular.utils import inline_serializer

import logging

logger = logging.getLogger(__name__)


def _co(user):
    if user.company_id:
        return {'company': user.company}
    if user.is_superuser:
        return {}
    return None


def _maybe_xlsx(request, filename, headers, rows, title, **filtrage):
    # NB: on n'utilise PAS le paramètre `format` (réservé par DRF pour la
    # négociation de contenu) — d'où `export=xlsx`.
    if request.query_params.get('export') == 'xlsx':
        return export_xlsx(filename, headers, rows, title, request=request,
                           **filtrage)
    return None


# FG95 — export PDF branded (WeasyPrint + Jinja2)
def _maybe_pdf(request, pdf_title, sections, pdf_filename, period_label=''):
    """Retourne un HttpResponse PDF si ?export=pdf, sinon None.

    Jamais de prix d'achat dans les sections transmises ici.
    """
    if request.query_params.get('export') != 'pdf':
        return None
    from apps.parametres.models import CompanyProfile
    from apps.reporting.report_pdf import render_report_pdf, pdf_response
    try:
        profile = CompanyProfile.lire(company=request.user.company)
    except Exception:
        logger.warning("maybe pdf : échec ignoré, comportement dégradé", exc_info=True)
        profile = None
    pdf_bytes = render_report_pdf(
        title=pdf_title,
        sections=sections,
        company_profile=profile,
        period_label=period_label,
    )
    return pdf_response(pdf_bytes, filename=pdf_filename)


def _qdate(value):
    """Parse une date ?from=/?to= au format ISO (AAAA-MM-JJ), ou None."""
    try:
        return date.fromisoformat((value or '').strip())
    except (ValueError, TypeError):
        return None


def _period(request):
    """Fenêtre de période depuis ?from=&to= (chacune optionnelle)."""
    return (_qdate(request.query_params.get('from')),
            _qdate(request.query_params.get('to')))


# ── FG92 — comparaison périodique ─────────────────────────────────────────────
def _prior_window(start, end):
    """Décale la fenêtre d'un écart équivalent (MoM)."""
    today = date.today()
    s = start or today.replace(day=1)
    e = end or today
    span = (e - s).days + 1
    return s - timedelta(days=span), e - timedelta(days=span)


def _yoy_window(start, end):
    """Même fenêtre, un an avant."""
    today = date.today()
    s = start or today.replace(day=1)
    e = end or today
    try:
        ps = s.replace(year=s.year - 1)
    except ValueError:
        ps = s - timedelta(days=366)
    try:
        pe = e.replace(year=e.year - 1)
    except ValueError:
        pe = e - timedelta(days=366)
    return ps, pe


def _compare_kpi(current, previous):
    """Retourne {current, previous, delta_pct}."""
    c, p = float(current), float(previous)
    delta = round((c - p) / p * 100, 1) if p else None
    return {'current': c, 'previous': p, 'delta_pct': delta}


_REPORTS_SALES_REPORT_REPONSE = inline_serializer('ReportsSalesReportReponse', {
    'funnel': drf_serializers.JSONField(allow_null=True),
    'total_leads': drf_serializers.JSONField(allow_null=True),
    'par_responsable': drf_serializers.JSONField(allow_null=True),
    'par_canal': drf_serializers.JSONField(allow_null=True),
    'perdus_par_motif': drf_serializers.JSONField(allow_null=True),
    'devis_par_statut': drf_serializers.JSONField(allow_null=True),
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
    responses={(200, 'application/json'): _REPORTS_SALES_REPORT_REPONSE,
               (200, 'application/pdf'): OpenApiTypes.BINARY,
               (200, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'): OpenApiTypes.BINARY})
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin, lecture_source('ventes'),
                     DroitDeLaGrille('reporting_export', export=('xlsx', 'pdf'))])
@valider_sortie
def sales_report(request):
    """T13 — ventes/pipeline : funnel par étape, par responsable, par canal,
    par mois, gains/pertes par motif."""
    co = _co(request.user)
    if co is None:
        return Response({'detail': 'Accès refusé.'}, status=403)
    from apps.crm.models import Lead
    from apps.ventes.models import Devis
    from apps.ventes.utils.expiry import is_expired

    start, end = _period(request)
    leads = borner_portee(Lead.objects.filter(**co, is_archived=False), request.user, 'leads')  # ALEC22
    if start:
        leads = leads.filter(date_creation__date__gte=start)
    if end:
        leads = leads.filter(date_creation__date__lte=end)

    # AANA21 / D-AANA-1 — un lead perdu ne compte dans AUCUNE étape (même
    # règle que pipeline/commercial) ; « gagné » = SIGNED non perdu.
    from apps.reporting.services import _leads_gagnes, q_lead_gagne
    funnel = []
    total = leads.count()
    for key in stage_mod.STAGES:
        n = leads.filter(stage=key, perdu=False).count()
        funnel.append({'stage': key, 'label': stage_mod.STAGE_LABELS.get(key, key),
                       'count': n})
    par_responsable = list(
        leads.values('owner__username')
        .annotate(count=Count('id'),
                  gagnes=Count('id', filter=q_lead_gagne()))
        .order_by('-count'))
    par_canal = list(
        leads.values('canal').annotate(count=Count('id')).order_by('-count'))
    perdus = list(
        leads.filter(perdu=True).values('motif_perte')
        .annotate(count=Count('id')).order_by('-count'))

    # ── Devis par statut (expiration à la volée) — un bucket « Expiré »
    #    apparaît pour les devis en attente dont la validité est dépassée. ──
    # AANA19 — seules les versions ACTIVES (une révision remplacée n'est pas
    # un second devis ; même règle que pipeline.devis_par_statut).
    devis_qs = borner_portee(Devis.objects.filter(**co, is_active=True), request.user, 'devis')
    if start:
        devis_qs = devis_qs.filter(date_creation__date__gte=start)
    if end:
        devis_qs = devis_qs.filter(date_creation__date__lte=end)
    statut_labels = dict(Devis.Statut.choices)
    statut_labels['expire'] = 'Expiré'
    devis_buckets = {}
    for d in devis_qs:
        statut = 'expire' if is_expired(d) else d.statut
        devis_buckets[statut] = devis_buckets.get(statut, 0) + 1
    devis_par_statut = [
        {'statut': k, 'label': statut_labels.get(k, k), 'count': v}
        for k, v in sorted(devis_buckets.items(), key=lambda kv: -kv[1])
    ]

    rows = [[f['label'], f['count']] for f in funnel]
    x = _maybe_xlsx(request, 'rapport-ventes.xlsx',
                    ['Étape', 'Leads'], rows, 'Ventes',
                    debut=start, fin=end)
    if x:
        return x

    # FG95 — export PDF branded
    period_label = ''
    if start or end:
        _s = start.isoformat() if start else '…'
        _e = end.isoformat() if end else "aujourd'hui"
        period_label = f"{_s} → {_e}"
    p = _maybe_pdf(
        request, 'Rapport Ventes',
        sections=[
            {'title': 'Funnel pipeline',
             'kv': [{'label': 'Leads total', 'value': str(total)}],
             'table': {'headers': ['Étape', 'Leads'], 'rows': rows}},
            {'title': 'Par canal',
             'kv': None,
             'table': {'headers': ['Canal', 'Leads'],
                       'rows': [[c['canal'] or '—', c['count']] for c in par_canal]}},
            {'title': 'Pertes par motif',
             'kv': None,
             'table': {'headers': ['Motif', 'Leads perdus'],
                       'rows': [[p['motif_perte'] or '—', p['count']] for p in perdus]}},
        ],
        pdf_filename='rapport-ventes.pdf',
        period_label=period_label,
    )
    if p:
        return p

    # FG92 — comparaison périodique (?compare=prev|yoy)
    # Sans ``from``, la valeur courante porte sur tout l'historique : pas de
    # fenêtre comparable, donc pas de comparaison.
    comparison = None
    compare = request.query_params.get('compare')
    if compare in ('prev', 'yoy') and start:
        if compare == 'prev':
            p_start, p_end = _prior_window(start, end)
        else:
            p_start, p_end = _yoy_window(start, end)
        prev_leads = borner_portee(Lead.objects.filter(**co, is_archived=False), request.user, 'leads')
        if p_start:
            prev_leads = prev_leads.filter(date_creation__date__gte=p_start)
        if p_end:
            prev_leads = prev_leads.filter(date_creation__date__lte=p_end)
        prev_total = prev_leads.count()
        prev_signed = _leads_gagnes(prev_leads).count()
        curr_signed = _leads_gagnes(leads).count()
        comparison = {
            'period': compare,
            'prev_start': p_start.isoformat() if p_start else None,
            'prev_end': p_end.isoformat() if p_end else None,
            'total_leads': _compare_kpi(total, prev_total),
            'leads_signes': _compare_kpi(curr_signed, prev_signed),
        }

    return Response({
        'funnel': funnel, 'total_leads': total,
        'par_responsable': par_responsable, 'par_canal': par_canal,
        'perdus_par_motif': perdus,
        'devis_par_statut': devis_par_statut,
        'comparison': comparison,
    })


_REPORTS_STOCK_REPORT_REPONSE = inline_serializer('ReportsStockReportReponse', {
    # D-ACAL-165 — absente sans « voir les prix de vente » (required=False, comme l'achat).
    'valorisation_vente': drf_serializers.JSONField(required=False, allow_null=True),
    'valorisation_achat': drf_serializers.JSONField(required=False, allow_null=True),
    'par_categorie': drf_serializers.JSONField(allow_null=True),
    'bas_stock': drf_serializers.JSONField(allow_null=True),
})


@extend_schema(
    parameters=[
        PARAM_SORTIE,
        OpenApiParameter('from', OpenApiTypes.STR, required=False),
        OpenApiParameter('to', OpenApiTypes.STR, required=False),
        OpenApiParameter('export', OpenApiTypes.STR, required=False),
    ],
    responses={(200, 'application/json'): _REPORTS_STOCK_REPORT_REPONSE,
               (200, 'application/pdf'): OpenApiTypes.BINARY,
               (200, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'): OpenApiTypes.BINARY})
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin, lecture_source('stock'),
                     DroitDeLaGrille('reporting_export', export=('xlsx', 'pdf')),
                     DroitDeLaGrille('stock_export', export=('xlsx', 'pdf'))])  # ADRG158
@valider_sortie
def stock_report(request):
    """T14 — stock : valorisation (vente + achat interne), bas stock, par
    catégorie. Le prix d'achat reste un repère INTERNE."""
    co = _co(request.user)
    if co is None:
        return Response({'detail': 'Accès refusé.'}, status=403)
    from apps.stock.models import Produit
    qs = Produit.objects.filter(**co, is_archived=False)

    dec = DecimalField()
    sum_vente = Coalesce(
        Sum(F('prix_vente') * F('quantite_stock'), output_field=dec),
        Decimal('0'))
    # AANA26 — la valorisation d'ACHAT n'est servie qu'à `can_view_buy_prices`
    # (permission `prix_achat_voir`, repli légacy) : la clé est ABSENTE sinon
    # (même patron que sav_pivot). Pas même calculée pour les autres.
    voit_achat = bool(getattr(request.user, 'can_view_buy_prices', False))
    val_achat = None
    if voit_achat:
        # ASTK42 (C-ASTK-008) — la valeur de l'écran Valorisation, lue via le
        # sélecteur source unique (coût de l'accesseur unique × quantité,
        # marchandise de tiers et produits archivés exclus) — plus jamais
        # `prix_achat × quantite_stock` (1 000,00 au lieu de 500,00 pour un
        # produit catalogue 100 reçu 10 @ 50).
        # Superutilisateur sans société (co = {}) : somme des sociétés
        # présentes dans le périmètre, comme l'ancien agrégat global.
        from apps.stock.selectors import valeur_stock_par_produit
        if co.get('company') is not None:
            societes = [co['company']]
        else:
            from authentication.models import Company
            societes = list(Company.objects.filter(
                id__in=qs.values('company_id')))
        val_achat = Decimal('0.00')
        for societe in societes:
            val_achat += sum(
                valeur_stock_par_produit(societe).values(), Decimal('0.00'))
    # D-ACAL-165 (fondateur, 26/11/2026) — sans « voir les prix de vente »
    # (Technicien, Technicien responsable), AUCUNE valorisation de vente : ni
    # clé JSON, ni colonne XLSX, ni ligne / colonne PDF, ni même l'ORDRE des
    # catégories par valeur (trié par nom) ; le bas stock reste.
    # Même règle, même fonction que la tuile du tableau de bord : une valeur de
    # TOUTE la société ne va pas à un compte borné à ses propres chiffres
    # (Commercial), même s'il voit les prix de vente.
    voit_vente = lit_la_valeur_du_stock(request.user)
    val_vente = qs.aggregate(t=sum_vente)['t'] if voit_vente else None
    par_categorie = list(
        qs.values('categorie__nom')
        .annotate(nb=Count('id'), valeur_vente=sum_vente)
        .order_by('-valeur_vente' if voit_vente else 'categorie__nom'))
    # ERR57 — `seuil_alerte=0` signifie « aucun seuil » : exclu de la liste bas
    # stock (cohérent avec le dashboard), sinon tout produit à 0 en stock par
    # défaut serait faussement signalé.
    from apps.stock.selectors_promis import sans_les_muets
    bas_stock = list(
        sans_les_muets(qs).exclude(seuil_alerte=0)
        .filter(quantite_stock__lte=F('seuil_alerte'))
        .values('nom', 'sku', 'quantite_stock', 'seuil_alerte')[:200])

    rows = [[c['categorie__nom'] or '—', c['nb'], str(c['valeur_vente'])][:3 if voit_vente else 2]
            for c in par_categorie]
    x = _maybe_xlsx(request, 'rapport-stock.xlsx',
                    ['Catégorie', 'Articles', 'Valeur vente HT'][:3 if voit_vente else 2],
                    # Le .xlsx reçoit le montant en nombre, pas le texte du PDF.
                    [[c['categorie__nom'] or '—', c['nb'], c['valeur_vente']][:3 if voit_vente else 2]
                     for c in par_categorie], 'Stock')
    if x:
        return x

    # FG95 — export PDF branded (valorisation achat JAMAIS dans le PDF client)
    p = _maybe_pdf(
        request, 'Rapport Stock',
        sections=[
            {'title': 'Valorisation par catégorie' if voit_vente else 'Articles par catégorie',
             'kv': [{'label': 'Valeur vente totale (HT)',
                     'value': f'{val_vente:,.0f} MAD'}] if voit_vente else None,
             'table': {'headers': ['Catégorie', 'Articles', 'Valeur vente HT (MAD)'][:3 if voit_vente else 2],
                       'rows': rows}},
            {'title': 'Articles en bas stock',
             'kv': None,
             'table': {'headers': ['Nom', 'SKU', 'Quantité', 'Seuil alerte'],
                       'rows': [[b['nom'], b['sku'] or '—',
                                 b['quantite_stock'], b['seuil_alerte']]
                                for b in bas_stock]}},
        ],
        pdf_filename='rapport-stock.pdf',
    )
    if p:
        return p

    par_categorie_out = [
        {**c, 'valeur_vente': str(c['valeur_vente'])} for c in par_categorie]
    if not voit_vente:  # D-ACAL-165 — ni total ni valeur par catégorie
        return Response({
            'par_categorie': [{'categorie__nom': c['categorie__nom'], 'nb': c['nb']}
                              for c in par_categorie],
            'bas_stock': bas_stock,
        })
    if not voit_achat:
        return Response({
            'valorisation_vente': str(val_vente),
            'par_categorie': par_categorie_out,
            'bas_stock': bas_stock,
        })
    return Response({
        'valorisation_vente': str(val_vente),
        'valorisation_achat': str(val_achat),  # interne, non client-facing
        'par_categorie': par_categorie_out,
        'bas_stock': bas_stock,
    })


_REPORTS_SERVICE_REPORT_REPONSE = inline_serializer('ReportsServiceReportReponse', {
    'chantiers_par_statut': drf_serializers.JSONField(allow_null=True),
    'interventions_par_technicien': drf_serializers.JSONField(allow_null=True),
    'tickets_par_statut': drf_serializers.JSONField(allow_null=True),
    'tickets_ouverts': drf_serializers.JSONField(allow_null=True),
    'tickets_resolus': drf_serializers.JSONField(allow_null=True),
    'garanties_expirantes_90j': drf_serializers.JSONField(allow_null=True),
    'resolution_a_distance': drf_serializers.JSONField(allow_null=True),
})


@extend_schema(
    parameters=[
        PARAM_SORTIE,
        OpenApiParameter('from', OpenApiTypes.STR, required=False),
        OpenApiParameter('to', OpenApiTypes.STR, required=False),
        OpenApiParameter('export', OpenApiTypes.STR, required=False),
    ],
    responses={(200, 'application/json'): _REPORTS_SERVICE_REPORT_REPONSE,
               (200, 'application/pdf'): OpenApiTypes.BINARY,
               (200, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'): OpenApiTypes.BINARY})
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin, lecture_source('installations'),
                     DroitDeLaGrille('reporting_export', export=('xlsx', 'pdf'))])
@valider_sortie
def service_report(request):
    """T15 — service : chantiers par statut, activité technicien, SAV ouverts
    vs résolus, garanties expirant ≤90 j."""
    co = _co(request.user)
    if co is None:
        return Response({'detail': 'Accès refusé.'}, status=403)
    from apps.installations.models import Installation, Intervention
    from apps.sav.models import Equipement, Ticket

    start, end = _period(request)
    inst_qs = Installation.objects.filter(**co)
    interv_qs = Intervention.objects.filter(**co)
    # AANA24 / D-AANA-2 — UNE base de tickets : les annulés sont exclus de
    # tout compte (ouverts, résolus, par statut), comme reports_field.
    ticket_qs = Ticket.objects.filter(**co, annule=False)
    if start:
        inst_qs = inst_qs.filter(date_creation__date__gte=start)
        interv_qs = interv_qs.filter(date_prevue__gte=start)
        ticket_qs = ticket_qs.filter(date_creation__date__gte=start)
    if end:
        inst_qs = inst_qs.filter(date_creation__date__lte=end)
        interv_qs = interv_qs.filter(date_prevue__lte=end)
        ticket_qs = ticket_qs.filter(date_creation__date__lte=end)

    chantiers_statut = list(
        inst_qs.values('statut')
        .annotate(count=Count('id')).order_by('-count'))
    interventions_tech = list(
        interv_qs.values('technicien__username')
        .annotate(count=Count('id')).order_by('-count'))
    tickets_statut = list(
        ticket_qs.values('statut')
        .annotate(count=Count('id')).order_by('-count'))
    open_statuts = list(Ticket.OPEN_STATUTS)
    tickets_ouverts = ticket_qs.filter(statut__in=open_statuts).count()
    tickets_resolus = ticket_qs.exclude(
        statut__in=open_statuts).count()
    horizon = date.today() + timedelta(days=90)
    garanties = Equipement.objects.filter(
        **co, date_fin_garantie__gte=date.today(),
        date_fin_garantie__lte=horizon).count()

    # YSERV12 — taux de résolution à distance (KPI d'évitement de
    # déplacement). Company requise par le sélecteur ; superuser sans société
    # (co == {}) est simplement omis (comme les autres compteurs ci-dessus,
    # qui sont déjà scopés implicitement par ticket_qs).
    resolution_a_distance = None
    if request.user.company_id:
        from apps.sav.selectors import taux_resolution_a_distance
        resolution_a_distance = taux_resolution_a_distance(
            request.user.company, date_debut=start, date_fin=end,
            group_by_technicien=True)

    # Exports : libellés des `choices` des modèles ; le JSON garde les codes.
    libelles_chantier = dict(Installation._meta.get_field('statut').choices)
    libelles_ticket = dict(Ticket.Statut.choices)
    rows = [[libelles_chantier.get(c['statut'], c['statut']), c['count']]
            for c in chantiers_statut]
    x = _maybe_xlsx(request, 'rapport-service.xlsx',
                    ['Statut chantier', 'Nombre'], rows, 'Service',
                    debut=start, fin=end)
    if x:
        return x

    # FG95 — export PDF branded
    p = _maybe_pdf(
        request, 'Rapport Service',
        sections=[
            {'title': 'Chantiers par statut',
             'kv': None,
             'table': {'headers': ['Statut', 'Nombre'], 'rows': rows}},
            {'title': 'Interventions par technicien',
             'kv': None,
             'table': {'headers': ['Technicien', 'Interventions'],
                       'rows': [[i['technicien__username'] or '—', i['count']]
                                for i in interventions_tech]}},
            {'title': 'Tickets par statut',
             'kv': [{'label': 'Tickets ouverts', 'value': str(tickets_ouverts)},
                    {'label': 'Tickets résolus', 'value': str(tickets_resolus)},
                    {'label': 'Garanties expirant ≤90 j',
                     'value': str(garanties)}],
             'table': {'headers': ['Statut ticket', 'Nombre'],
                       'rows': [[libelles_ticket.get(t['statut'], t['statut']),
                                 t['count']] for t in tickets_statut]}},
        ],
        pdf_filename='rapport-service.pdf',
    )
    if p:
        return p

    return Response({
        'chantiers_par_statut': chantiers_statut,
        'interventions_par_technicien': interventions_tech,
        'tickets_par_statut': tickets_statut,
        'tickets_ouverts': tickets_ouverts,
        'tickets_resolus': tickets_resolus,
        'garanties_expirantes_90j': garanties,
        # YSERV12 — KPI d'évitement de déplacement.
        'resolution_a_distance': resolution_a_distance,
    })


# ── ARC40 — KPI fédérés pilotés par le registre plateforme ───────────────────

_REPORTS_KPI_FEDERES_REPONSE = inline_serializer('ReportsKpiFederesReponse', {
    'count': drf_serializers.JSONField(allow_null=True),
    'tuiles': drf_serializers.JSONField(required=False, allow_null=True),
    'badges': drf_serializers.JSONField(allow_null=True),
})


@extend_schema(
    parameters=[
        OpenApiParameter('vue', OpenApiTypes.STR, required=False),
    ],
    responses={200: _REPORTS_KPI_FEDERES_REPONSE})
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin])
def kpi_federes(request):
    """ARC40 — endpoint KPI fédéré : agrège les tuiles des providers déclarés.

    Avant ARC40, ce hub n'agrégeait que 3 rapports (ventes/stock/service) —
    rh/paie/contrats/compta/gestion_projet/qhse avaient une empreinte
    reporting NULLE. Cet endpoint itère la surface ``kpi_providers`` du
    registre plateforme (``core.platform.kpi_providers(company)`` — gatée
    ``ModuleToggle`` : un module OFF disparaît avec ses tuiles) : chaque
    provider est un CALLABLE DOTTED (ex.
    ``apps.crm.kpis.kpi_crm``) résolu à l'exécution,
    appelé ``provider(company)``, qui renvoie des tuiles normalisées
    ``{id, label, valeur, unite?}``. Le reporting n'importe AUCUN modèle des
    apps fournisseuses — la frontière inter-app passe par leurs selectors.

    Un provider déclaré apparaît donc SANS toucher ce fichier ; une clé
    non-dotted (héritage informatif, ex. ``crm_sales_report``) ou un dotted
    introuvable est ignoré silencieusement (jamais un 500 pour une
    déclaration cassée). Company-scopé : un superuser sans société reçoit une
    liste vide (mêmes conventions que les autres rapports).

    ODY10 — « badges vivants » du Menu d'accueil. La réponse porte désormais
    AUSSI une clé ``badges`` : au plus UN compteur par app, DÉRIVÉ des tuiles
    déjà collectées ci-dessus — aucune requête supplémentaire, aucune
    ré-agrégation à la main, aucune migration. ``?vue=badges`` renvoie les
    badges SEULS (charge utile légère pour une grille qui ne veut pas des
    tuiles détaillées). Un module désactivé pour la société disparaît du
    registre plateforme, donc de ses tuiles, donc de son badge : le gating
    ModuleToggle s'applique sans une ligne de plus. Le scope société vient de
    ``request.user.company`` : la société A ne peut structurellement pas voir
    les compteurs de B.
    """
    import importlib

    from core import platform as core_platform

    company = request.user.company
    if company is None:
        return Response({'count': 0, 'tuiles': [], 'badges': []})

    tuiles = []
    for dotted in sorted(core_platform.kpi_providers(company)):
        if '.' not in dotted:
            # Clé libre héritée (informative), pas un provider résoluble.
            continue
        module_path, func_name = dotted.rsplit('.', 1)
        try:
            provider = getattr(importlib.import_module(module_path), func_name)
        except (ImportError, AttributeError):
            # Provider déclaré mais introuvable : ignoré, jamais un 500.
            continue
        try:
            # Savepoint : une requête en échec ne casse pas la transaction
            # des providers suivants.
            with transaction.atomic():
                resultats = list(provider(company) or [])
        except Exception:  # noqa: BLE001 — un module en panne se tait seul
            logger.exception('kpi_federes : provider %s en erreur', dotted)
            continue
        for tuile in resultats:
            if (not isinstance(tuile, dict) or 'id' not in tuile
                    or 'label' not in tuile or 'valeur' not in tuile):
                continue  # tuile non conforme à la forme normalisée : ignorée
            normalisee = {
                'id': tuile['id'],
                'label': tuile['label'],
                'valeur': tuile['valeur'],
                'provider': dotted,
            }
            if tuile.get('unite'):
                normalisee['unite'] = tuile['unite']
            tuiles.append(normalisee)

    badges = _badges_depuis_tuiles(tuiles)
    # ODY10 — le parametre s'appelle `vue`, PAS `format` : `format` est
    # reserve par la negociation de contenu de DRF (URL_FORMAT_OVERRIDE),
    # qui cherche un renderer nomme « badges », n'en trouve aucun et repond
    # 404 avant meme que cette reponse soit rendue.
    if request.query_params.get('vue') == 'badges':
        return Response({'count': len(badges), 'badges': badges})
    return Response({'count': len(tuiles), 'tuiles': tuiles, 'badges': badges})


# ── ODY10 — dérivation des badges d'app (aucune requête, aucun modèle) ───────

#: Providers hébergés hors de leur app : la clé de la tuile qu'ils nourrissent.
_APP_DU_PROVIDER = {
    'apps.reporting.calepinage_kpis.kpi_calepinage': 'calepinage',
}


def _cle_app_depuis_provider(dotted):
    """``apps.stock.selectors.kpi_x`` → ``'stock'`` (la clé de module du
    manifest).

    Par convention le label d'app Django et la clé ``module`` déclarée dans
    ``apps/<x>/platform.py`` coïncident — c'est déjà l'invariant que
    ``scripts/check_modules.py`` fait respecter côté frontend. Un dotted qui
    ne suit pas la forme ``apps.<label>....`` (provider hors app métier)
    renvoie ``None`` et n'a donc pas de badge : jamais une clé inventée.
    """
    if dotted in _APP_DU_PROVIDER:
        return _APP_DU_PROVIDER[dotted]
    parties = dotted.split('.')
    if len(parties) >= 3 and parties[0] == 'apps' and parties[1]:
        return parties[1]
    return None


def _valeur_de_badge(valeur):
    """Un badge n'affiche qu'un COMPTEUR strictement positif.

    Un « 0 » n'est pas une information sur une grille d'accueil, c'est du
    bruit (même choix qu'Odoo, qui masque ses compteurs nuls) ; une valeur
    textuelle (ex. le titre de la meilleure idée) n'est pas un compteur.
    ``bool`` est exclu explicitement — en Python ``isinstance(True, int)``
    est vrai, et ``True`` deviendrait un badge « 1 ».
    """
    if isinstance(valeur, bool) or not isinstance(valeur, (int, float)):
        return None
    return valeur if valeur > 0 else None


def _badges_depuis_tuiles(tuiles):
    """Au plus UN badge par app, dérivé des tuiles DÉJÀ collectées.

    Sélection déterministe : la PREMIÈRE tuile de l'app (les providers sont
    itérés triés, et chaque provider rend ses tuiles dans un ordre stable)
    dont la valeur est un compteur strictement positif. Une app dont aucune
    tuile n'est un compteur positif n'a simplement pas de badge — on n'invente
    jamais un chiffre pour remplir la grille.
    """
    badges = []
    vues = set()
    for tuile in tuiles:
        app = _cle_app_depuis_provider(tuile.get('provider', ''))
        if not app or app in vues:
            continue
        valeur = _valeur_de_badge(tuile.get('valeur'))
        if valeur is None:
            continue
        vues.add(app)
        badge = {
            'app': app,
            'valeur': valeur,
            'label': tuile['label'],
            'tuile': tuile['id'],
        }
        if tuile.get('unite'):
            badge['unite'] = tuile['unite']
        badges.append(badge)
    return badges
