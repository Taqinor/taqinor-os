"""N49/N70/N95/N78/N80 — Insights (lecture seule, multi-tenant, ADDITIF).

Quatre endpoints GET d'agrégation pure sur la donnée EXISTANTE — aucune
migration, aucun nouveau champ modèle.

  * N49  recurring-revenue : valeur récurrente des contrats de maintenance.
  * N70+N95 audit-log      : flux d'activité unifié (qui a fait quoi + audit).
  * N78  job-costing       : marge par chantier (ADMIN ; prix d'achat INTERNE,
                             jamais dans un export client).
  * N80  analytics         : délais lead→signature→mise en service, kWc/mois.

Le prix d'achat (`Produit.prix_achat`) n'apparaît QUE dans le JSON admin de
job-costing — jamais dans un export xlsx, jamais côté client (précédent :
`stock_report.valorisation_achat`).
"""
from collections import defaultdict
from datetime import date, datetime, timedelta
from decimal import Decimal

from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from authentication.permissions import IsAdminRole, IsResponsableOrAdmin
from .gardes_lecture import VoitPrixVente, lecture_source  # ADRG70
from .services import borner_portee  # ALEC22 — portée du rôle
from apps.roles.permissions import DroitDeLaGrille  # ASEC50
from apps.audit.views import CanViewActivityLog  # ADRG69
from core.champs_stricts import MOTIF_NON_BLANC_SANS_NUL
from core.texte_libre import masque, sans_montant
from .query_params import DATE_OU_VIDE, date_param, entier_param
from .export_fichier import PARAM_SORTIE, export_xlsx, valider_sortie
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers as drf_serializers
from drf_spectacular.utils import inline_serializer


def _co(user):
    """Filtre société (kwargs) ou None pour un utilisateur sans accès.

    Même patron exact que `apps/reporting/reports.py`.
    """
    if user.company_id:
        return {'company': user.company}
    if user.is_superuser:
        return {}
    return None


def _maybe_xlsx(request, filename, headers, rows, title, **filtrage):
    """Renvoie une réponse .xlsx si ?export=xlsx, sinon None."""
    if request.query_params.get('export') == 'xlsx':
        return export_xlsx(filename, headers, rows, title, request=request,
                           **filtrage)
    return None


def _qdate(value):
    """Parse une date ?from=/?to= au format ISO, ou None."""
    try:
        return date.fromisoformat((value or '').strip())
    except (ValueError, TypeError):
        return None


def _filtres_cohortes(request, start, end):
    """Fenêtre et regroupement à écrire quand la route a reçu des filtres."""
    recu = _qdate(request.query_params.get('from')) or _qdate(
        request.query_params.get('to'))
    return {
        'debut': start if recu else None, 'fin': end if recu else None,
        'filtres': {'Regroupement': request.query_params.get('group_by')},
    }


def _nombre(valeur):
    """Montant servi en texte -> nombre pour le .xlsx (None reste vide)."""
    return Decimal(valeur) if isinstance(valeur, str) and valeur else valeur


# Facteur mensuel-équivalent par périodicité de contrat. On lit la table
# `MONTHS` du modèle (mois entre deux visites) et on convertit en part de mois.
def _monthly_factor(periodicite):
    """Part d'un mois représentée par une visite (1/n mois entre visites)."""
    from apps.sav.models import ContratMaintenance
    months = ContratMaintenance.MONTHS.get(periodicite, 12)
    if not months:
        return Decimal('0')
    return Decimal('1') / Decimal(months)


_INSIGHTS_RECURRING_REVENUE_REPONSE = inline_serializer('InsightsRecurringRevenueReponse', {
    'monthly_total': drf_serializers.JSONField(allow_null=True),
    'annual_total': drf_serializers.JSONField(allow_null=True),
    'active_count': drf_serializers.JSONField(allow_null=True),
    'lapsed_count': drf_serializers.JSONField(allow_null=True),
    'upcoming_count': drf_serializers.JSONField(allow_null=True),
    'upcoming': drf_serializers.JSONField(allow_null=True),
    'contracts': drf_serializers.JSONField(allow_null=True),
})


@extend_schema(
    parameters=[
        PARAM_SORTIE,
        OpenApiParameter('export', OpenApiTypes.STR, required=False),
    ],
    responses={(200, 'application/json'): _INSIGHTS_RECURRING_REVENUE_REPONSE,
               (200, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'): OpenApiTypes.BINARY})
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin, lecture_source('sav'),
                     VoitPrixVente,  # D-ACAL-165 — prix des contrats
                     DroitDeLaGrille('reporting_export', export=('xlsx',))])
@valider_sortie
def recurring_revenue(request):
    """N49 — revenu récurrent des contrats de maintenance actifs.

    Total mensuel-équivalent et annuel-équivalent, contrats à renouveler /
    prochaine visite sous ~90 jours, et nombre de contrats inactifs (lapsed).
    """
    co = _co(request.user)
    if co is None:
        return Response({'detail': 'Accès refusé.'}, status=403)
    from apps.sav.models import ContratMaintenance

    actifs = (ContratMaintenance.objects
              .filter(**co, actif=True)
              .select_related('client', 'installation'))
    inactifs = ContratMaintenance.objects.filter(**co, actif=False).count()

    monthly_total = Decimal('0')
    annual_total = Decimal('0')
    upcoming = []
    contracts = []
    today = date.today()
    horizon = today + timedelta(days=90)

    periodicite_labels = dict(ContratMaintenance.Periodicite.choices)

    for c in actifs:
        prix = c.prix or Decimal('0')
        factor = _monthly_factor(c.periodicite)
        monthly = prix * factor
        monthly_total += monthly
        annual_total += monthly * Decimal('12')
        prochaine = c.prochaine_visite()
        client_nom = str(c.client) if c.client_id else '—'
        row = {
            'id': c.pk,
            'client': client_nom,
            'periodicite': c.periodicite,
            'periodicite_label': periodicite_labels.get(
                c.periodicite, c.periodicite),
            'prix': str(prix),
            'prochaine_visite': prochaine.isoformat() if prochaine else None,
            'monthly_equivalent': str(monthly),
        }
        contracts.append(row)
        if prochaine and today <= prochaine <= horizon:
            upcoming.append(row)

    upcoming.sort(key=lambda r: r['prochaine_visite'] or '')

    rows = [[c['client'], c['periodicite_label'], Decimal(c['prix']),
             date.fromisoformat(c['prochaine_visite'])
             if c['prochaine_visite'] else None,
             Decimal(c['monthly_equivalent'])]
            for c in contracts]
    x = _maybe_xlsx(
        request, 'revenu-recurrent.xlsx',
        ['Client', 'Périodicité', 'Prix', 'Prochaine visite', 'Mensuel équiv.'],
        rows, 'Revenu récurrent')
    if x:
        return x

    return Response({
        'monthly_total': str(monthly_total),
        'annual_total': str(annual_total),
        'active_count': len(contracts),
        'lapsed_count': inactifs,
        'upcoming_count': len(upcoming),
        'upcoming': upcoming,
        'contracts': contracts,
    })


# ── N70 + N95 — flux d'audit/activité unifié ──
# Libellés FR par type d'objet + clé de filtre ?type=.
_TYPE_LABELS = {
    'lead': 'Lead',
    'devis': 'Devis',
    'chantier': 'Chantier',
    'sav': 'Ticket SAV',
    'parametres': 'Paramètres',
}

# N83 — clé de route front par type, pour les liens profonds object_ref. Le
# frontend mappe `object_type` + `object_id` vers la fiche concernée.
_TYPE_ROUTE = {
    'lead': 'lead',
    'devis': 'devis',
    'chantier': 'chantier',
    'sav': 'ticket',
}


def _field_change(label, old_value, new_value):
    """N83 — format UNIQUE « champ : ancien → nouveau », identique pour le
    chatter (LeadActivity & co.) ET SettingsAuditLog. Source de vérité unique
    du rendu d'un changement de champ dans le Journal."""
    label = label or 'champ'
    old = old_value if old_value not in (None, '') else '∅'
    new = new_value if new_value not in (None, '') else '∅'
    return f'{label} : {old} → {new}'


def _avant_apres(ligne, user):
    """Avant / après d'une ligne de journal, montants réservés au bureau ; une
    ligne de COÛT est retirée sans le droit (c'est un prix, pas un texte)."""
    if getattr(ligne, 'field', None) == 'cout' and masque(user):
        return '', ''
    avant, apres = ligne.old_value, ligne.new_value
    if hasattr(ligne, 'lead_id'):  # CRX19 — coordonnées : règle de la fiche lead
        from apps.crm.serializers_journal import masquer_valeurs_chatter
        avant, apres = masquer_valeurs_chatter(ligne.field, avant, apres, user)
    return (sans_montant(avant, user, ligne, 'old_value'),
            sans_montant(apres, user, ligne, 'new_value'))


def _activity_summary(act, user=None):
    """Résumé lisible d'une entrée de chatter (LeadActivity & co.), tel que
    ``user`` le lit (montants réservés au bureau)."""
    kind = getattr(act, 'kind', '')
    if kind == 'note':
        from apps.installations.activity import corps_lu
        return (sans_montant(corps_lu(act, user), user, act, 'body') or 'Note').strip()
    if kind == 'creation':
        return 'Création'
    return _field_change(
        act.field_label or act.field,
        *(_avant_apres(act, user)))


def _resume_reglage(log, user):
    """Résumé d'une ligne du journal des paramètres. Commission et prix cible :
    le changement est dit, ses valeurs vont au Directeur seul."""
    from apps.parametres.montants_reglages import VALEUR_RESERVEE, valeur_de_journal_reservee
    libelle = log.field_label or log.field or log.section
    if valeur_de_journal_reservee(log.field, user):
        return f'{libelle} : modifié ({VALEUR_RESERVEE})'
    return _field_change(libelle, *_avant_apres(log, user))


def _username(user):
    return getattr(user, 'username', '') if user else ''


_INSIGHTS_AUDIT_LOG_REPONSE = inline_serializer('InsightsAuditLogReponse', {
    'count': drf_serializers.JSONField(allow_null=True),
    'items': drf_serializers.JSONField(allow_null=True),
})


@extend_schema(
    parameters=[
        PARAM_SORTIE,
        OpenApiParameter('limit', OpenApiTypes.INT, required=False),
        OpenApiParameter('since', DATE_OU_VIDE, required=False),
        OpenApiParameter('type', OpenApiTypes.STR, required=False),
        OpenApiParameter('user', OpenApiTypes.STR, required=False),
    ],
    responses={200: _INSIGHTS_AUDIT_LOG_REPONSE})
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin, CanViewActivityLog,
                     DroitDeLaGrille('reporting_export', export=('xlsx',))])
@valider_sortie
def audit_log(request):
    """N70 + N95 — journal d'activité unifié, company-scopé, trié par date.

    Fusionne LeadActivity, DevisActivity, InstallationActivity, TicketActivity
    et SettingsAuditLog. Filtres : ?user=<id|username>, ?type=<lead|devis|
    chantier|sav|parametres>, ?since=YYYY-MM-DD. Limite par défaut 200.
    """
    co = _co(request.user)
    if co is None:
        return Response({'detail': 'Accès refusé.'}, status=403)

    from apps.crm.models import LeadActivity
    from apps.ventes.models import DevisActivity
    from apps.installations.models import InstallationActivity
    from apps.sav.models import TicketActivity
    from apps.parametres.models import SettingsAuditLog
    from core.numbering import PREFIXE_EXEMPLE

    type_filter = request.query_params.get('type')
    user_filter = request.query_params.get('user')
    # api-fuzz full 24/10 — ``since`` est une date au schéma (ou vide = borne
    # non posée) : une valeur illisible = 400 (elle était ignorée en silence).
    since_raw = date_param(request, 'since')
    since = datetime.strptime(since_raw, '%Y-%m-%d').date() if since_raw else None
    # ERR-ENF11-FUZZ-REPORTING — ``limit`` est un entier au schéma : une valeur
    # illisible, vide ou répétée = 400 (elle retombait sur 200).
    limit = max(1, min(entier_param(request, 'limit', 200), 1000))

    def _user_match(user_obj):
        """Filtre utilisateur tolérant : id numérique OU username."""
        if not user_filter:
            return True
        if user_obj is None:
            return False
        if str(user_obj.pk) == str(user_filter):
            return True
        return getattr(user_obj, 'username', None) == user_filter

    items = []
    # F8 — le fichier annonce qu'un plafond a écarté des lignes.
    export = request.query_params.get('export') == 'xlsx'
    coupe = False

    def act_date(act):
        # Le chatter porte created_at ; SettingsAuditLog porte timestamp.
        return getattr(act, 'created_at', None) or getattr(act, 'timestamp')

    def _au_dela(qs):
        """Une entrée de la période demandée reste au-delà de la borne."""
        if not export:
            return False
        return any(not (since and act_date(act).date() < since)
                   for act in qs[limit:limit + 1])

    # Chacune des sources : (clé type, queryset, accès objet→ref, accès→id).
    # N83 — `ref_fn` donne le libellé affiché, `id_fn` la PK de l'objet lié pour
    # le lien profond du Journal (object_type + object_id côté front).
    def _collect(type_key, qs, ref_fn, id_fn):
        nonlocal coupe
        if type_filter and type_filter != type_key:
            return
        coupe = coupe or _au_dela(qs)
        for act in qs[:limit]:
            if since and act_date(act).date() < since:
                continue
            user_obj = getattr(act, 'user', None)
            if not _user_match(user_obj):
                continue
            obj_id = id_fn(act)
            items.append({
                'date': act_date(act).isoformat(),
                'user': _username(user_obj),
                'type': type_key,
                'type_label': _TYPE_LABELS[type_key],
                'object_ref': ref_fn(act),
                # Lien profond : type de route + id (None = pas de cible).
                'object_type': _TYPE_ROUTE.get(type_key),
                'object_id': obj_id,
                'summary': _activity_summary(act, request.user),
            })

    # Pour limiter le coût, on borne chaque source à `limit` entrées récentes.
    # PEM24 — le chatter ne filtre pas l'exemple : écarté AVANT la borne.
    _collect('lead',
             LeadActivity.objects.filter(**co).exclude(lead__exemple=True)
             .select_related('user', 'lead'),
             lambda a: str(a.lead) if a.lead_id else '—',
             lambda a: a.lead_id)
    _collect('devis',
             DevisActivity.objects.filter(**co)
             .exclude(devis__reference__startswith=PREFIXE_EXEMPLE)
             .select_related('user', 'devis'),
             lambda a: a.devis.reference if a.devis_id else '—',
             lambda a: a.devis_id)
    _collect('chantier',
             InstallationActivity.objects.filter(**co)
             .select_related('user', 'installation'),
             lambda a: a.installation.reference if a.installation_id else '—',
             lambda a: a.installation_id)
    _collect('sav',
             TicketActivity.objects.filter(**co)
             .select_related('user', 'ticket'),
             lambda a: a.ticket.reference if a.ticket_id else '—',
             lambda a: a.ticket_id)

    # SettingsAuditLog : même format de changement que le chatter (L16) via le
    # helper unique `_field_change`. Pas de cible profonde (réglage de société).
    if not type_filter or type_filter == 'parametres':
        reglages = (SettingsAuditLog.objects.filter(**co)
                    .select_related('user'))
        coupe = coupe or _au_dela(reglages)
        for log in reglages[:limit]:
            if since and log.timestamp.date() < since:
                continue
            if not _user_match(log.user):
                continue
            summary = _resume_reglage(log, request.user)
            items.append({
                'date': log.timestamp.isoformat(),
                'user': _username(log.user),
                'type': 'parametres',
                'type_label': _TYPE_LABELS['parametres'],
                'object_ref': log.section,
                'object_type': None,
                'object_id': None,
                'summary': summary,
            })

    items.sort(key=lambda it: it['date'], reverse=True)
    coupe = coupe or len(items) > limit
    items = items[:limit]

    rows = [[datetime.fromisoformat(it['date']), it['user'], it['type_label'],
             it['object_ref'], it['summary']] for it in items]
    x = _maybe_xlsx(
        request, 'journal-activite.xlsx',
        ['Date', 'Utilisateur', 'Type', 'Référence', 'Action'],
        rows, 'Journal', debut=since, filtres={
            'Type': _TYPE_LABELS.get(type_filter, type_filter),
            'Utilisateur': user_filter},
        coupure=(limit, None) if export and coupe else None)
    if x:
        return x

    return Response({'count': len(items), 'items': items})


# ── N78 — coût de revient par chantier (ADMIN ; marge INTERNE) ───────────────
def _marge_devis(devis):
    """AANA23 — LA marge interne d'un devis (fonction UNIQUE : commissions
    MARGE_INTERNE, job-costing, rentabilité). INTERNE — ``prix_achat`` n'est
    lu que côté serveur, jamais rendu dans un export/PDF client.

    AANA80 — CA HT = ``option_totaux(devis)['ht']`` (= ``Devis.total_ht`` :
    option retenue, remises, ×N villas, palier) ; coût = ``prix_achat`` ×
    quantité VENDUE (``lignes_vendues`` : option retenue × villas).
    Renvoie ``{'ca_ht', 'cout', 'marge', 'cout_manquant'}`` ; ``marge`` ne
    somme que les lignes dont le prix d'achat est CONNU (une ligne sans coût
    connu ne fabrique pas de marge). D5 — ``cout_manquant`` : aucune ligne
    vendue, une ligne chiffrée sans produit, ou un produit au prix d'achat
    vide ou nul. Utilise ``devis.lignes`` (prefetch conseillé, avec ``produit``).
    """
    from apps.ventes.utils.options import lignes_vendues, option_totaux
    # AANA80 — CA = total HT du devis (option retenue, ×N villas, palier) ;
    # coût = lignes VENDUES ; marge = CA au prorata des lignes à coût connu.
    ca_ht = Decimal(option_totaux(devis)['ht'])
    vendues = lignes_vendues(devis)
    brut = sum((Decimal(str(li.total_ht)) for li, _q in vendues), Decimal('0'))
    connues = [(li, q) for li, q in vendues
               if li.produit is not None and li.produit.prix_achat is not None]
    cout = sum((Decimal(li.produit.prix_achat) * q for li, q in connues), Decimal('0'))
    brut_connu = sum((Decimal(str(li.total_ht)) for li, _q in connues), Decimal('0'))
    marge = (ca_ht * brut_connu / brut if brut else Decimal('0')) - cout
    cout_manquant = not vendues or any(
        not li.produit.prix_achat if li.produit is not None else li.total_ht
        for li, _q in vendues)
    return {'ca_ht': ca_ht, 'cout': cout, 'marge': marge,
            'cout_manquant': cout_manquant}


def _facture_ht_vente(devis):
    """VNT109 — « facturé » HT d'un chantier = Σ HT des factures ÉMISES de
    la vente de son devis (toute la chaîne de versions : un acompte re-pointé
    sur la V2 reste au chantier de la V1), lues par la façade ventes ; jamais
    un brouillon (prévu) ni une annulée. Préchargez ``devis__factures``."""
    from apps.ventes.selectors import factures_de_la_vente
    from .metriques_ca import ht_net  # ASOC73 — net d'avoirs (D-ASOC-5)
    return sum((ht_net(f) for f in factures_de_la_vente(
        devis, emises=True)), Decimal('0')) if devis else Decimal('0')


COUT_MANQUANT = 'coût manquant'


def _cout_complet(chantier):
    """D5 — coût matière du chantier, ou ``None`` s'il n'est pas connu en
    entier (pas de devis, prix d'achat non saisi) : jamais une marge inventée.
    """
    if not chantier.devis_id:
        return None
    lecture = _marge_devis(chantier.devis)
    return None if lecture['cout_manquant'] else lecture['cout']


def _ligne_chantier(chantier, invoiced, cost):
    """Une ligne du coût de revient ; coût, marge et % valent ``None`` quand
    le coût est manquant."""
    margin = None if cost is None else invoiced - cost
    return {
        'ref': chantier.reference,
        'client': str(chantier.client) if chantier.client_id else '—',
        'invoiced_ht': str(invoiced),
        'cout_manquant': cost is None,
        'cost_estimate': None if cost is None else str(cost),   # INTERNE
        'margin': None if cost is None else str(margin),        # INTERNE
        'margin_pct': None if cost is None else round(          # INTERNE
            float(margin / invoiced * 100) if invoiced else 0.0, 1),
    }


def _xlsx_cout(ligne, cle):
    return COUT_MANQUANT if ligne[cle] is None else Decimal(ligne[cle])


_INSIGHTS_JOB_COSTING_REPONSE = inline_serializer('InsightsJobCostingReponse', {
    'internal': drf_serializers.JSONField(allow_null=True),
    'total_invoiced_ht': drf_serializers.JSONField(allow_null=True),
    'total_cost_estimate': drf_serializers.JSONField(allow_null=True),
    'total_margin': drf_serializers.JSONField(allow_null=True),
    'nb_cout_manquant': drf_serializers.IntegerField(),
    'chantiers': drf_serializers.JSONField(allow_null=True),
    'margin_by_month': drf_serializers.JSONField(allow_null=True),
    'en_cours': drf_serializers.JSONField(),
})


@extend_schema(
    parameters=[PARAM_SORTIE],
    responses={200: _INSIGHTS_JOB_COSTING_REPONSE})
@api_view(['GET'])
@permission_classes([IsAdminRole,
                     DroitDeLaGrille('reporting_export', export=('xlsx',))])
@valider_sortie
def job_costing(request):
    """N78 — coût de revient & marge par chantier (ADMIN UNIQUEMENT).

    Facturé HT (Σ total HT des factures liées au chantier via son devis) vs
    coût estimé (Σ prix_achat × quantité des lignes du devis lié). Marge et %
    de marge par chantier + récap mensuel.

    HYPOTHÈSE DE LIAISON : on privilégie le chemin devis→chantier (le chantier
    porte un FK `devis`). VNT109 — le facturé est celui de la VENTE de ce
    devis (factures ÉMISES de toute la chaîne de versions, façade
    ``apps.ventes.selectors.factures_de_la_vente``) : un acompte re-pointé sur
    la V2 reste au chantier de la V1, un brouillon n'est jamais facturé.

    D5 — chantiers annulés exclus ; un chantier au coût incomplet n'a pas de
    marge, sort des totaux et du récap mensuel, et y est compté
    (``nb_cout_manquant``).
    """
    co = _co(request.user)
    if co is None:
        return Response({'detail': 'Accès refusé.'}, status=403)
    from apps.installations.models import Installation

    chantiers = (Installation.objects
                 .filter(**co, annule=False)
                 .select_related('client', 'devis')
                 .prefetch_related('devis__lignes__produit',
                                   'devis__factures__lignes',
                                   # ASOC73 — facturé net d'avoirs (ht_net)
                                   'devis__factures__avoirs__lignes'))

    rows = []
    monthly = defaultdict(lambda: {'invoiced': Decimal('0'),
                                   'cost': Decimal('0'),
                                   'complets': 0, 'manquants': 0})
    total_invoiced = Decimal('0')
    total_cost = Decimal('0')
    en_cours = {'invoiced': Decimal('0'), 'cost': Decimal('0'),
                'nombre': 0, 'complets': 0, 'manquants': 0}

    for ch in chantiers:
        invoiced = _facture_ht_vente(ch.devis)
        cost = _cout_complet(ch)
        if cost is not None:
            total_invoiced += invoiced
            total_cost += cost
        # D22 — mois de FIN du chantier ; un chantier pas fini n'est dans
        # aucun mois, il est compté à part (mois + en cours = total).
        fin = fin_du_chantier(ch)
        if fin is None:
            en_cours['nombre'] += 1
        mois = monthly[fin.strftime('%Y-%m')] if fin else en_cours
        if cost is None:
            mois['manquants'] += 1
        else:
            mois['complets'] += 1
            mois['invoiced'] += invoiced
            mois['cost'] += cost
        rows.append(_ligne_chantier(ch, invoiced, cost))

    margin_by_month = [
        {
            'mois': k,
            'invoiced': str(v['invoiced']),
            'cost': str(v['cost']),
            'margin': (str(v['invoiced'] - v['cost'])
                       if v['complets'] else None),
            'nb_cout_manquant': v['manquants'],
        }
        for k, v in sorted(monthly.items())
    ]

    total_margin = total_invoiced - total_cost

    # Export interne (clairement marqué interne) — toléré pour l'admin, mais
    # JAMAIS un export client. On garde le prix d'achat hors de ce fichier en
    # n'exportant que les colonnes facturé/coût/marge agrégées par chantier.
    rows_xlsx = [[r['ref'], r['client'], Decimal(r['invoiced_ht']),
                  _xlsx_cout(r, 'cost_estimate'), _xlsx_cout(r, 'margin'),
                  COUT_MANQUANT if r['cout_manquant'] else r['margin_pct']]
                 for r in rows]
    x = _maybe_xlsx(
        request, 'cout-revient-INTERNE.xlsx',
        ['Réf chantier', 'Client', 'Facturé HT', 'Coût estimé (interne)',
         'Marge (interne)', 'Marge %'],
        rows_xlsx, 'Coût de revient (interne)')
    if x:
        return x

    return Response({
        'internal': True,
        'total_invoiced_ht': str(total_invoiced),
        'total_cost_estimate': str(total_cost),
        'total_margin': str(total_margin),
        'nb_cout_manquant': sum(1 for r in rows if r['cout_manquant']),
        'chantiers': rows,
        'margin_by_month': margin_by_month,
        'en_cours': {
            'nombre': en_cours['nombre'],
            'invoiced': str(en_cours['invoiced']),
            'cost': str(en_cours['cost']),
            'margin': str(en_cours['invoiced'] - en_cours['cost']),
            'nb_cout_manquant': en_cours['manquants'],
        },
    })


# ── N80 — analytics métier ──
def fin_du_chantier(chantier):
    """D22 — la fin d'un chantier : réception, sinon clôture ; ``None`` : pas
    fini. Jamais sa date de signature à la place."""
    return chantier.date_reception or chantier.date_cloture


def _days_between(d1, d2):
    """Jours entre deux dates (None si l'une manque)."""
    if not d1 or not d2:
        return None
    return (d2 - d1).days


_INSIGHTS_ANALYTICS_REPONSE = inline_serializer('InsightsAnalyticsReponse', {
    'avg_days_lead_to_signature': drf_serializers.JSONField(allow_null=True),
    'lead_to_signature_count': drf_serializers.JSONField(allow_null=True),
    'avg_days_signature_to_commissioning': drf_serializers.JSONField(allow_null=True),
    'signature_to_commissioning_count': drf_serializers.JSONField(allow_null=True),
    'kwc_by_month': drf_serializers.JSONField(allow_null=True),
    'lead_to_signature_non_mesures': drf_serializers.IntegerField(),
    'kwc_en_cours': drf_serializers.JSONField(),
})


@extend_schema(
    parameters=[PARAM_SORTIE],
    responses={200: _INSIGHTS_ANALYTICS_REPONSE})
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin, lecture_source('ventes'),
                     DroitDeLaGrille('reporting_export', export=('xlsx',))])
@valider_sortie
def analytics(request):
    """N80 — analytics lecture seule.

    - délai moyen premier contact → signature (D3 : ``first_contacted_at`` →
      date d'acceptation du devis signé lié au lead) ;
    - délai moyen signature→mise en service (date d'acceptation → chantier
      réceptionné/clôturé) ;
    - kWc installés par mois de FIN de chantier ; ceux des chantiers pas finis
      sont comptés à part (D22).
    """
    co = _co(request.user)
    if co is None:
        return Response({'detail': 'Accès refusé.'}, status=403)
    from apps.installations.models import Installation

    # ── lead → signature : devis acceptés portant un lead ──
    # AANA19 — devis signés = acceptés ACTIFS (helper unique du reporting).
    from apps.reporting.pipeline import _devis_signes
    from apps.reporting.services import delai_contact_signature
    devis_acceptes = (borner_portee(_devis_signes(co), request.user, 'devis')  # ALEC22
                      .exclude(lead__isnull=True)
                      .select_related('lead'))
    delais = [delai_contact_signature(d.lead, d.date_acceptation)
              for d in devis_acceptes]
    lead_to_sign_days = [j for j in delais if j is not None]

    # ── signature → mise en service : chantiers réceptionnés/clôturés issus
    #    d'un devis accepté (date d'acceptation → date de réception/clôture) ──
    chantiers = (borner_portee(Installation.objects.filter(annule=False, **co),  # D5
                               request.user, 'chantiers').select_related('devis'))
    sign_to_commission_days = []
    kwc_par_mois = defaultdict(Decimal)
    kwc_en_cours = {'nombre': 0, 'kwc': Decimal('0')}
    for ch in chantiers:
        commission = fin_du_chantier(ch)
        sign = ch.date_signature
        if sign is None and ch.devis_id and ch.devis:
            sign = ch.devis.date_acceptation
        days = _days_between(sign, commission)
        if days is not None and days >= 0:
            sign_to_commission_days.append(days)
        # D22 — « installé » = chantier fini ; les autres sont comptés à part.
        kwc = ch.puissance_installee_kwc
        if kwc and commission:
            kwc_par_mois[commission.strftime('%Y-%m')] += Decimal(kwc)
        elif kwc:
            kwc_en_cours['nombre'] += 1
            kwc_en_cours['kwc'] += Decimal(kwc)

    def _avg(xs):
        return round(sum(xs) / len(xs), 1) if xs else None

    kwc_series = [
        {'mois': k, 'kwc': str(v)}
        for k, v in sorted(kwc_par_mois.items())
    ]

    rows = [[s['mois'], Decimal(s['kwc'])] for s in kwc_series]
    x = _maybe_xlsx(
        request, 'analytics-kwc.xlsx',
        ['Mois', 'kWc installés'], rows, 'kWc par mois')
    if x:
        return x

    return Response({
        'avg_days_lead_to_signature': _avg(lead_to_sign_days),
        'lead_to_signature_count': len(lead_to_sign_days),
        'lead_to_signature_non_mesures': len(delais) - len(lead_to_sign_days),
        'avg_days_signature_to_commissioning': _avg(sign_to_commission_days),
        'signature_to_commissioning_count': len(sign_to_commission_days),
        'kwc_by_month': kwc_series,
        'kwc_en_cours': {**kwc_en_cours, 'kwc': str(kwc_en_cours['kwc'])},
    })


_INSIGHTS_COMMISSIONS_REPONSE = inline_serializer('InsightsCommissionsReponse', {
    'enabled': drf_serializers.JSONField(allow_null=True),
    'mode': drf_serializers.JSONField(allow_null=True),
    'valeur': drf_serializers.JSONField(allow_null=True),
    'base_label': drf_serializers.JSONField(required=False, allow_null=True),
    'rows': drf_serializers.JSONField(allow_null=True),
    'total': drf_serializers.JSONField(allow_null=True),
})


@extend_schema(
    parameters=[
        PARAM_SORTIE,
        OpenApiParameter('from', OpenApiTypes.STR, required=False),
        OpenApiParameter('to', OpenApiTypes.STR, required=False),
    ],
    responses={200: _INSIGHTS_COMMISSIONS_REPONSE})
@api_view(['GET'])
@permission_classes([IsAdminRole,
                     DroitDeLaGrille('reporting_export', export=('xlsx',))])
@valider_sortie
def commissions(request):
    """N99/XSAL6 — commissions commerciales (ADMIN UNIQUEMENT, donnée sensible).

    Mode SOCIÉTÉ configurable dans Paramètres (mode + valeur) : 'pct_devis' (%
    du HT des devis signés) ou 'par_kwc' (MAD par kWc installé des chantiers
    issus des devis signés). Désactivé par défaut (mode 'off') → aucune
    commission par ce chemin. Le commercial = le responsable du lead du devis,
    sinon son créateur. Période optionnelle sur la date d'acceptation :
    ?from=&to=.

    XSAL6 — pour CHAQUE devis, ``apps.ventes.selectors.resoudre_plan_commission``
    résout D'ABORD un ``PlanCommission`` actif du commercial (dédié, puis
    défaut société) ; s'il existe, la commission de CE devis est calculée
    depuis SON `base`/`taux_pct`/`montant_par_kwc` — jamais le mode société.
    Comportement HISTORIQUE inchangé pour tout commercial sans plan actif
    (résolveur → `None`, on retombe alors sur le mode société ci-dessus,
    identique en tous points au calcul d'avant XSAL6).
    """
    co = _co(request.user)
    if co is None:
        return Response({'detail': 'Accès refusé.'}, status=403)
    from django.db.models import Prefetch

    from apps.parametres.models import CompanyProfile
    from apps.ventes.models import LigneDevis, PlanCommission
    from apps.ventes.selectors import resoudre_plan_commission
    from apps.installations.models import Installation

    company = getattr(request.user, 'company', None)
    profile = CompanyProfile.lire(company)
    mode = getattr(profile, 'commission_mode', 'off') or 'off'
    valeur = profile.commission_valeur
    mode_active = mode in ('pct_devis', 'par_kwc') and valeur is not None
    # XSAL6 — un PlanCommission actif (dédié ou par défaut société) peut
    # activer des commissions MÊME quand le mode société est 'off' ; sans
    # AUCUN plan actif, ce booléen reste False et le comportement historique
    # (court-circuit ci-dessous) est byte-identique à avant XSAL6.
    has_plans = PlanCommission.objects.filter(company=company, actif=True).exists()
    if not mode_active and not has_plans:
        return Response({
            'enabled': False, 'mode': mode,
            'valeur': str(valeur) if valeur is not None else None,
            'rows': [], 'total': '0',
        })
    valeur = Decimal(valeur) if valeur is not None else None

    # AANA19 — une révision acceptée n'est pas une seconde vente.
    from apps.reporting.pipeline import _devis_signes
    signed = (_devis_signes(co)
              .select_related('lead', 'lead__owner', 'created_by')
              .prefetch_related(
                  Prefetch('lignes', queryset=LigneDevis.objects
                           .select_related('produit'))))
    start = _qdate(request.query_params.get('from'))
    end = _qdate(request.query_params.get('to'))
    if start:
        signed = signed.filter(date_acceptation__gte=start)
    if end:
        signed = signed.filter(date_acceptation__lte=end)

    # kWc installé par devis (chemin devis→chantier) — calculé dans TOUS les
    # cas désormais (un PlanCommission PAR_KWC peut s'appliquer même si le
    # mode société n'est pas 'par_kwc').
    kwc_by_devis = defaultdict(Decimal)
    insts = (Installation.objects.filter(**co)
             .exclude(devis__isnull=True)
             .values_list('devis_id', 'puissance_installee_kwc'))
    for devis_id, kwc in insts:
        if kwc:
            kwc_by_devis[devis_id] += Decimal(kwc)

    agg = {}
    for d in signed:
        if d.lead_id and d.lead and d.lead.owner_id:
            owner = d.lead.owner
        else:
            owner = d.created_by
        uid = owner.id if owner else 0

        plan = resoudre_plan_commission(company, owner) if owner is not None else None
        if plan is None and not mode_active:
            # Ni plan dédié/défaut, ni mode société actif : rien à ajouter
            # pour ce devis (comportement historique — pas de ligne fantôme).
            continue

        slot = agg.setdefault(uid, {
            'commercial': _username(owner) or '—', 'base': Decimal('0'),
            'commission': Decimal('0'), 'count': 0})
        slot['count'] += 1

        if plan is not None:
            if plan.base == PlanCommission.Base.CA_DEVIS_SIGNE:
                base = Decimal(d.total_ht)
                slot['base'] += base
                slot['commission'] += base * (plan.taux_pct or Decimal('0')) / Decimal('100')
            elif plan.base == PlanCommission.Base.PAR_KWC:
                kwc = kwc_by_devis.get(d.id, Decimal('0'))
                slot['base'] += kwc
                slot['commission'] += kwc * (plan.montant_par_kwc or Decimal('0'))
            elif plan.base == PlanCommission.Base.MARGE_INTERNE:
                # AANA23 — remises de ligne ET globale déduites, lignes
                # comptées dans les totaux seulement (fonction unique).
                marge = _marge_devis(d)['marge']
                slot['base'] += marge
                slot['commission'] += marge * (plan.taux_pct or Decimal('0')) / Decimal('100')
            continue

        # Repli : comportement historique (mode société), inchangé.
        if mode == 'pct_devis':
            base = Decimal(d.total_ht)
            slot['base'] += base
            slot['commission'] += base * valeur / Decimal('100')
        else:
            kwc = kwc_by_devis.get(d.id, Decimal('0'))
            slot['base'] += kwc
            slot['commission'] += kwc * valeur

    rows = sorted(agg.values(),
                  key=lambda r: r['commission'], reverse=True)
    out = [{
        'commercial': r['commercial'], 'count': r['count'],
        'base': str(r['base']), 'commission': str(r['commission']),
    } for r in rows]
    total = sum((r['commission'] for r in rows), Decimal('0'))
    if mode == 'pct_devis':
        base_label = 'HT signé'
    elif mode == 'par_kwc':
        base_label = 'kWc installé'
    else:
        # XSAL6 — mode société 'off' mais des PlanCommission actifs pilotent
        # les lignes ci-dessus (bases potentiellement mixtes par commercial).
        base_label = 'Base du plan'

    x = _maybe_xlsx(
        request, 'commissions.xlsx',
        ['Commercial', 'Devis signés', base_label, 'Commission'],
        [[r['commercial'], r['count'], r['base'], r['commission']]
         for r in rows],
        'Commissions', debut=start, fin=end)
    if x:
        return x

    return Response({
        'enabled': True, 'mode': mode,
        'valeur': str(valeur) if valeur is not None else None,
        'base_label': base_label, 'rows': out, 'total': str(total),
    })


# ── FG93 — Classement commerciaux ───────────────────────────────────────────
_INSIGHTS_SALES_LEADERBOARD_REPONSE = inline_serializer('InsightsSalesLeaderboardReponse', {
    'rows': drf_serializers.JSONField(allow_null=True),
    'total_commerciaux': drf_serializers.JSONField(allow_null=True),
})


@extend_schema(
    parameters=[
        PARAM_SORTIE,
        OpenApiParameter('from', OpenApiTypes.STR, required=False),
        OpenApiParameter('to', OpenApiTypes.STR, required=False),
    ],
    responses={200: _INSIGHTS_SALES_LEADERBOARD_REPONSE})
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin, lecture_source('ventes'),
                     DroitDeLaGrille('reporting_export', export=('xlsx',))])
@valider_sortie
def sales_leaderboard(request):
    """FG93 — Classement commerciaux (CA signé, taux de victoire, deal moyen,
    kWc par responsable).

    Responsable = owner du lead associé au devis, sinon created_by. Commission
    et prix d'achat EXCLUS — indicateurs purement commerciaux. Période
    optionnelle ?from=&to= sur la date d'acceptation du devis.
    """
    co = _co(request.user)
    if co is None:
        return Response({'detail': 'Accès refusé.'}, status=403)
    from apps.installations.models import Installation
    from decimal import Decimal

    # AANA62 — population de devis signés construite DANS build_leaderboard.
    start = _qdate(request.query_params.get('from'))
    end = _qdate(request.query_params.get('to'))

    # kWc installé par devis (chemin devis→chantier).
    kwc_by_devis = defaultdict(Decimal)
    insts = (Installation.objects.filter(**co)
             .exclude(devis__isnull=True)
             .values_list('devis_id', 'puissance_installee_kwc'))
    for devis_id, kwc in insts:
        if kwc:
            kwc_by_devis[devis_id] += Decimal(kwc)

    # WIR82 — calcul UNIQUE partagé avec commercial.commercial_dashboard via
    # reporting.services.build_leaderboard (plus de doublon divergent).
    # AANA21/AANA22 — le taux individuel = LE taux de gain partagé, sur la
    # fenêtre de leads construite DANS build_leaderboard (bornes inclusives).
    from apps.reporting.services import build_leaderboard, portee_du_role
    rows = build_leaderboard(kwc_by_devis, co, start, end, portee_du_role(request.user))  # ALEC22

    x = _maybe_xlsx(
        request, 'classement-commerciaux.xlsx',
        ['Commercial', 'CA HT signé', 'Devis signés', 'Deal moyen HT', 'kWc', 'Taux victoire %'],
        [[r['commercial'], _nombre(r['ca_ht']), r['nb_devis_signes'],
          _nombre(r['avg_deal_ht']), _nombre(r['kwc']),
          '—' if r['win_rate_pct'] is None else r['win_rate_pct']]
         for r in rows],
        'Classement commerciaux', debut=start, fin=end)
    if x:
        return x

    return Response({'rows': rows, 'total_commerciaux': len(rows)})


# ── FG94 — Reporting des champs personnalisés ─────────────────────────────────
# ERR-ENF11-FUZZ-REPORTING — ``module``/``code`` vides = 400 : le schéma le dit
# (au moins un caractère non blanc) au lieu de l'annoncer comme une chaîne libre.
#: ENF11 (nocturne 15/10) — non blanc ET sans caractère nul (un nul atteignait
#: PostgreSQL : ValueError → 500) ; ``cf_group_by`` applique ce même motif.
_TEXTE_NON_VIDE = {'type': 'string', 'minLength': 1, 'pattern': MOTIF_NON_BLANC_SANS_NUL}

_INSIGHTS_CF_GROUP_BY_REPONSE = inline_serializer('InsightsCfGroupByReponse', {
    'module': drf_serializers.JSONField(allow_null=True),
    'code': drf_serializers.JSONField(allow_null=True),
    'libelle': drf_serializers.JSONField(allow_null=True),
    'rows': drf_serializers.JSONField(allow_null=True),
    'total': drf_serializers.JSONField(allow_null=True),
})


@extend_schema(
    parameters=[
        PARAM_SORTIE,
        OpenApiParameter('module', _TEXTE_NON_VIDE, required=True),
        OpenApiParameter('code', _TEXTE_NON_VIDE, required=True),
        OpenApiParameter(
            'export', OpenApiTypes.STR, required=False,
            description="'xlsx' : télécharge la répartition en .xlsx."),
    ],
    responses={200: _INSIGHTS_CF_GROUP_BY_REPONSE})
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin,
                     DroitDeLaGrille('reporting_export', export=('xlsx',))])
@valider_sortie
def cf_group_by(request):
    """FG94 — Agrégation (group-by) sur un champ personnalisé.

    Paramètres :
      ?module=lead|client|produit|devis|installation|ticket
      ?code=<code_du_champ>
    Renvoie le compte d'enregistrements par valeur du champ personnalisé
    (depuis custom_data[code]), borné à la société. Seuls les champs avec
    `visible_liste=True` sont aggregables (dead flag activé). Les valeurs
    manquantes ou vides sont regroupées sous '(vide)'.
    """
    co = _co(request.user)
    if co is None:
        return Response({'detail': 'Accès refusé.'}, status=403)

    module = request.query_params.get('module', '').strip()
    code = request.query_params.get('code', '').strip()

    if not module or not code:
        return Response(
            {'detail': 'Paramètres requis : ?module=<module>&code=<code>'},
            status=400)
    if '\x00' in module or '\x00' in code:
        return Response(
            {'detail': 'Paramètres module/code : texte sans caractère nul attendu.'},
            status=400)

    # Vérifier que le champ est bien visible_liste pour ce module.
    from apps.customfields.models import CustomFieldDef
    try:
        cf_def = CustomFieldDef.objects.get(
            company=request.user.company, module=module, code=code,
            actif=True, visible_liste=True)
    except CustomFieldDef.DoesNotExist:
        # Superuser sans company ou champ non visible_liste.
        if request.user.is_superuser:
            try:
                cf_def = CustomFieldDef.objects.get(
                    module=module, code=code, actif=True, visible_liste=True)
            except CustomFieldDef.DoesNotExist:
                return Response(
                    {'detail': 'Champ non trouvé ou non visible dans les listes.'},
                    status=404)
        else:
            return Response(
                {'detail': 'Champ non trouvé ou non visible dans les listes.'},
                status=404)

    # Résoudre le modèle cible.
    model = _cf_module_model(module)
    if model is None:
        return Response({'detail': f'Module {module!r} non supporté.'}, status=400)

    qs = model.objects.filter(**co)
    buckets = defaultdict(int)
    for row in qs.values_list('custom_data', flat=True).iterator():
        val = (row or {}).get(code)
        key = str(val).strip() if val not in (None, '') else '(vide)'
        buckets[key] += 1

    rows = sorted(
        [{'valeur': k, 'count': v} for k, v in buckets.items()],
        key=lambda r: -r['count'])

    x = _maybe_xlsx(
        request, f'cf-{module}-{code}.xlsx',
        [cf_def.libelle, 'Nombre'],
        [[r['valeur'], r['count']] for r in rows],
        f'{cf_def.libelle} par valeur')
    if x:
        return x

    return Response({
        'module': module, 'code': code, 'libelle': cf_def.libelle,
        'rows': rows, 'total': sum(r['count'] for r in rows),
    })


def _cf_module_model(module):
    """Résout un module CustomField vers le modèle Django porteur de custom_data.

    WIR83 — source UNIQUE : délègue au registre data-driven de customfields
    (``registry.get_model``, ARC14/ARC31) au lieu de re-hardcoder la liste des
    modules déjà déclarée par ``CustomFieldDef.Module`` / ``_register_native_modules``.
    Toute app nouvellement enregistrée devient ainsi automatiquement analysable
    ici, sans dérive possible entre les deux endroits.
    """
    from apps.customfields import registry
    return registry.get_model(module)


# ── FG98 — Analyse cohortes / saisonnalité ────────────────────────────────────

_INSIGHTS_COHORTS_REPONSE = inline_serializer('InsightsCohortsReponse', {
    'from': drf_serializers.JSONField(allow_null=True),
    'to': drf_serializers.JSONField(allow_null=True),
    'group_by': drf_serializers.JSONField(allow_null=True),
    'cohorts': drf_serializers.JSONField(allow_null=True),
})


@extend_schema(
    parameters=[
        PARAM_SORTIE,
        OpenApiParameter('from', OpenApiTypes.STR, required=False),
        OpenApiParameter('to', OpenApiTypes.STR, required=False),
        OpenApiParameter('group_by', OpenApiTypes.STR, required=False),
    ],
    responses={200: _INSIGHTS_COHORTS_REPONSE})
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin, lecture_source('crm'),
                     DroitDeLaGrille('reporting_export', export=('xlsx',))])
@valider_sortie
def cohorts(request):
    """FG98 — Cohortes de leads par mois d'acquisition.

    Paramètres optionnels :
      ?from=YYYY-MM-DD  &to=YYYY-MM-DD  — fenêtre (défaut : 12 mois)
      ?group_by=canal   — dimension de regroupement secondaire (défaut : aucune)

    Retourne pour chaque mois d'acquisition :
      - nb_leads           : leads entrants dans la cohorte
      - devis_envoyes      : devis envoyés à ces leads (toute date d'envoi)
      - devis_signes       : ceux d'entre eux qui sont signés en vigueur
      - taux_signature     : devis signés ÷ devis envoyés, % (D3) ; ``None``
        sans envoi
      - avg_days_to_sign   : premier contact → signature, en jours (D3)

    Les données sont company-scopées côté serveur.
    """
    from apps.crm.models import Lead

    co = _co(request.user)
    if co is None:
        return Response({'detail': 'Accès refusé.'}, status=403)

    start = _qdate(request.query_params.get('from'))
    end = _qdate(request.query_params.get('to'))

    # Fenêtre par défaut : 12 mois glissants. CRX26/AUD836 — date MÉTIER
    # (Casablanca), jamais `date.today()` (fuseau système du serveur, qui
    # peut diverger d'un jour autour de minuit).
    from core.dates import aujourd_hui_local, maintenant_local
    today = aujourd_hui_local()
    if not end:
        end = today
    if not start:  # douze mois jusqu'à la fin demandée, jamais après elle
        start = (end.replace(day=1) - timedelta(days=365)).replace(day=1)

    qs = borner_portee(Lead.objects.filter(
        **co, is_archived=False,
        date_creation__date__gte=start,
        date_creation__date__lte=end,
    ), request.user, 'leads')  # ALEC22

    group_by = request.query_params.get('group_by', '').strip()
    valid_group_by = {'canal'}  # champs supportés pour le group-by secondaire

    # Buckets par mois d'acquisition.
    cohort_map: dict = defaultdict(lambda: {
        'leads': 0, 'envoyes': 0, 'signes': 0, 'durees': []
    })
    # D3 — le taux est celui de « Mes chiffres » : signés ÷ envoyés, sur les
    # DEVIS des leads de la cohorte ; un lead ne compte pas comme un devis.
    from apps.reporting.services import delai_contact_signature
    from apps.ventes.selectors import (
        devis_envoyes_periode, devis_signes_en_vigueur)
    leads = list(qs.only(
        'id', 'company', 'date_creation', 'canal', 'first_contacted_at'))
    ids = [lead.pk for lead in leads]
    signatures = defaultdict(dict)
    for lead_id, pk, signe_le in devis_signes_en_vigueur(
            co.get('company'), lead_ids=ids).values_list(
                'lead_id', 'pk', 'date_acceptation'):
        signatures[lead_id][pk] = signe_le
    envois = defaultdict(set)
    for societe in {lead.company_id for lead in leads}:
        for lead_id, pk in devis_envoyes_periode(
                societe, en_vigueur=True).filter(
                    lead_id__in=ids).values_list('lead_id', 'pk'):
            envois[lead_id].add(pk)

    for lead in leads:
        # CRX26/AUD836 — le mois de cohorte se lit dans le fuseau MÉTIER : un
        # `.strftime()` direct sur le datetime chargé (UTC, tel que renvoyé
        # par le driver DB) peut le ranger dans le mois PRÉCÉDENT autour de
        # minuit heure marocaine.
        month_key = (maintenant_local(lead.date_creation).strftime('%Y-%m')
                     if lead.date_creation else 'inconnu')
        dim_key = month_key
        if group_by in valid_group_by:
            canal = getattr(lead, 'canal', '') or ''
            dim_key = f'{month_key}/{canal or "—"}'

        bucket = cohort_map[dim_key]
        bucket['leads'] += 1
        bucket['envoyes'] += len(envois[lead.pk])
        bucket['signes'] += len(envois[lead.pk] & signatures[lead.pk].keys())
        bucket['durees'] += [
            jours for jours in (delai_contact_signature(lead, signe_le)
                                for signe_le in signatures[lead.pk].values())
            if jours is not None]

    result = []
    for key in sorted(cohort_map.keys()):
        bucket = cohort_map[key]
        signes, envoyes = bucket['signes'], bucket['envoyes']
        durees = bucket['durees']
        taux = round(signes / envoyes * 100, 1) if envoyes else None
        avg_days = round(sum(durees) / len(durees), 1) if durees else None
        entry = {
            'cohorte': key,
            'nb_leads': bucket['leads'],
            'devis_envoyes': envoyes,
            'devis_signes': signes,
            'taux_signature': taux,
            'avg_days_to_sign': avg_days,
        }
        result.append(entry)

    x = _maybe_xlsx(
        request, 'cohortes.xlsx',
        ['Cohorte', 'Leads', 'Devis envoyés', 'Dont signés',
         'Taux de signature (%)', 'Premier contact → signature (j)'],
        [[r['cohorte'], r['nb_leads'], r['devis_envoyes'], r['devis_signes'],
          r['taux_signature'], r['avg_days_to_sign']]
         for r in result],
        'Cohortes', **_filtres_cohortes(request, start, end))
    if x:
        return x

    return Response({
        'from': start.isoformat(),
        'to': end.isoformat(),
        'group_by': group_by or None,
        'cohorts': result,
    })


# ── FG99 — Rentabilité par segment ───────────────────────────────────────────

_INSIGHTS_PROFITABILITY_REPONSE = inline_serializer('InsightsProfitabilityReponse', {
    'internal': drf_serializers.JSONField(allow_null=True),
    'segment': drf_serializers.JSONField(allow_null=True),
    'from': drf_serializers.JSONField(allow_null=True),
    'to': drf_serializers.JSONField(allow_null=True),
    'total_revenue_ht': drf_serializers.JSONField(allow_null=True),
    'total_cost_estimate': drf_serializers.JSONField(allow_null=True),
    'total_margin': drf_serializers.JSONField(allow_null=True),
    'rows': drf_serializers.JSONField(allow_null=True),
    'nb_cout_manquant': drf_serializers.IntegerField(),
})


@extend_schema(
    parameters=[
        PARAM_SORTIE,
        OpenApiParameter('from', OpenApiTypes.STR, required=False),
        OpenApiParameter('to', OpenApiTypes.STR, required=False),
        OpenApiParameter('segment', OpenApiTypes.STR, required=False,
                         enum=['type_installation', 'canal']),
    ],
    responses={200: _INSIGHTS_PROFITABILITY_REPONSE})
@api_view(['GET'])
@permission_classes([IsAdminRole,
                     DroitDeLaGrille('reporting_export', export=('xlsx',))])
@valider_sortie
def profitability(request):
    """FG99 — Rentabilité agrégée par segment (ADMIN uniquement).

    Prix d'achat utilisé UNIQUEMENT en interne (marge).  Jamais exposé dans
    un export client, jamais dans un PDF.

    Paramètres optionnels :
      ?segment=type_installation|canal   (défaut : type_installation)
      ?from=YYYY-MM-DD  &to=YYYY-MM-DD
      ?export=xlsx

    Retourne pour chaque valeur de segment :
      - segment_value   : valeur du segment
      - count           : nombre de chantiers
      - revenue_ht      : CA facturé HT (factures ÉMISES de la vente, VNT109)
      - cost_estimate   : coût matière estimé (HT achat × qté)  [INTERNE]
      - margin          : marge brute  [INTERNE]
      - margin_pct      : taux de marge  [INTERNE]
      - nb_cout_manquant : chantiers écartés des montants (D5)

    D5 — chantiers annulés exclus ; CA, coût et marge ne somment que les
    chantiers au coût complet.
    """
    co = _co(request.user)
    if co is None:
        return Response({'detail': 'Accès refusé.'}, status=403)

    from apps.installations.models import Installation

    segment_field = request.query_params.get('segment', 'type_installation')
    allowed = {'type_installation', 'canal'}
    if segment_field not in allowed:
        return Response(
            {'detail': f'?segment doit être parmi {sorted(allowed)}.'},
            status=400)

    start = _qdate(request.query_params.get('from'))
    end = _qdate(request.query_params.get('to'))

    chantiers_qs = (Installation.objects
                    .filter(**co, annule=False)
                    .select_related('devis', 'lead')
                    .prefetch_related('devis__lignes__produit',
                                      'devis__factures__lignes',
                                      'devis__factures__avoirs__lignes'))
    if start:
        chantiers_qs = chantiers_qs.filter(date_creation__date__gte=start)
    if end:
        chantiers_qs = chantiers_qs.filter(date_creation__date__lte=end)

    buckets: dict = defaultdict(lambda: {
        'count': 0, 'revenue': Decimal('0'), 'cost': Decimal('0'),
        'manquants': 0,
    })

    for ch in chantiers_qs:
        if segment_field == 'type_installation':
            key = ch.type_installation or '—'
        else:  # canal
            key = (ch.lead.canal if ch.lead_id and ch.lead else '') or '—'

        cost = _cout_complet(ch)
        buckets[key]['count'] += 1
        if cost is None:
            buckets[key]['manquants'] += 1
            continue
        buckets[key]['revenue'] += _facture_ht_vente(ch.devis)
        buckets[key]['cost'] += cost

    rows = []
    for key in sorted(buckets.keys()):
        b = buckets[key]
        margin = b['revenue'] - b['cost']
        margin_pct = (float(margin / b['revenue'] * 100)
                      if b['revenue'] else 0.0)
        aucun_complet = b['manquants'] == b['count']
        rows.append({
            'segment_value': key,
            'count': b['count'],
            'nb_cout_manquant': b['manquants'],
            'revenue_ht': str(b['revenue']),
            'cost_estimate': None if aucun_complet else str(b['cost']),  # INTERNE
            'margin': None if aucun_complet else str(margin),            # INTERNE
            'margin_pct': (None if aucun_complet                         # INTERNE
                           else round(margin_pct, 1)),
        })
    rows.sort(key=lambda r: Decimal(r['revenue_ht']), reverse=True)

    x = _maybe_xlsx(
        request, 'rentabilite-INTERNE.xlsx',
        ['Segment', 'Chantiers', 'CA facturé HT',
         'Coût estimé (interne)', 'Marge (interne)', 'Marge %',
         'Chantiers au coût manquant (écartés)'],
        [[r['segment_value'], r['count'], Decimal(r['revenue_ht']),
          _xlsx_cout(r, 'cost_estimate'), _xlsx_cout(r, 'margin'),
          COUT_MANQUANT if r['margin'] is None else r['margin_pct'],
          r['nb_cout_manquant']]
         for r in rows],
        'Rentabilité par segment (interne)', debut=start, fin=end,
        filtres={'Segment': request.query_params.get('segment')})
    if x:
        return x

    total_rev = sum((Decimal(r['revenue_ht']) for r in rows), Decimal('0'))
    total_cost = sum((Decimal(r['cost_estimate'] or 0) for r in rows),
                     Decimal('0'))

    return Response({
        'internal': True,
        'segment': segment_field,
        'from': start.isoformat() if start else None,
        'to': end.isoformat() if end else None,
        'total_revenue_ht': str(total_rev),
        'total_cost_estimate': str(total_cost),
        'total_margin': str(total_rev - total_cost),
        'nb_cout_manquant': sum(r['nb_cout_manquant'] for r in rows),
        'rows': rows,
    })
