"""Sélecteurs LECTURE SEULE du domaine Installations exposés aux AUTRES apps.

Point d'entrée cross-app : les autres apps lisent les chantiers / interventions /
réservations de stock à travers ces fonctions plutôt qu'en important
`apps.installations.models` directement (voir CLAUDE.md, règle de modularité).
Comportement strictement identique aux requêtes inline d'origine.
"""
import logging
from django.db.models import Sum


def installation_for_devis(devis, company=None):
    """Le chantier lié à un devis (ou None). Lecture seule.

    CHT12 — ``company`` est OPTIONNEL (défaut ``None`` = comportement
    inchangé) : un appelant qui la fournit obtient une lecture scopée société
    (jamais de fuite cross-tenant même si le devis passé appartient, par bug
    amont, à une autre société)."""
    from .models import Installation
    qs = Installation.objects.filter(devis=devis)
    if company is not None:
        qs = qs.filter(company=company)
    return qs.first()


def niveau_tension_chantier(installation):
    """CIQ615 — niveau de tension d'un chantier (CIQ610) et sa provenance :
    ``{'niveau': 'bt'|'mt'|None, 'source': 'mesure_visite'|'declare'|None}``.
    Lecture seule ; ``installation`` None → tout None."""
    return {
        'niveau': getattr(installation, 'niveau_tension', None),
        'source': getattr(installation, 'niveau_tension_source', None),
    }


def calepinage_retenu_du_chantier(installation):
    """CAL209/CAL245 — le bloc « calepinage retenu » d'UN chantier, ou None.

    Le chantier ne porte AUCUN champ calepinage (règle fondateur 12/09/2026
    « le module chantier ne garde QUE son cœur ») : il se BRANCHE sur le
    sélecteur ``apps.calepinage.selectors.calepinage_retenu_pour_devis``
    (import fonction-local — frontière inter-apps) plutôt que de dupliquer sa
    donnée ou d'importer ``apps.calepinage.models``. Ajoute le lien du plan de
    pose 3D, déjà servi côté ventes pour le même devis
    (``frontend/src/pages/ventes/RoofViewerPage.jsx``, route
    ``/ventes/devis/<id>/3d``) — aucun recalcul, une simple composition de
    deux routes déjà réelles.

    Renvoie ``None`` quand le chantier n'a pas de devis, ou quand ce devis n'a
    pas de calepinage avec une variante retenue."""
    from .calepinage_retenu import bloc_calepinage_retenu

    return bloc_calepinage_retenu(installation)


def devis_id_du_chantier(company, chantier_id):
    """CHT12 — id du devis lié à un chantier, scopé société (ou None).

    Point d'entrée cross-app en LECTURE SEULE (ex. ``gestion_projet`` pour
    résoudre les montants d'un projet via ``ventes.selectors.montants_devis``)
    — jamais un import direct de ``installations.models``."""
    from .models import Installation
    if not company or not chantier_id:
        return None
    return Installation.objects.filter(
        pk=chantier_id, company=company).values_list(
        'devis_id', flat=True).first()


def devis_ids_des_chantiers(company, chantier_ids):
    """CHT13-portefeuille — jumeau BATCH de ``devis_id_du_chantier`` : le
    devis_id de PLUSIEURS chantiers en UNE requête, scopé société.

    Renvoie ``{chantier_id: devis_id}`` — un chantier introuvable, hors
    société, ou sans devis rattaché est simplement ABSENT du dict (jamais une
    clé à ``None``). Point d'entrée cross-app en LECTURE SEULE (ex.
    ``gestion_projet.selectors.tableau_portefeuille`` pour résoudre en masse
    les ``ProjetChantier`` d'un portefeuille sans réintroduire le N+1 que la
    vectorisation AUDV16 élimine) — jamais un import direct de
    ``installations.models``."""
    from .models import Installation
    if not company or not chantier_ids:
        return {}
    return dict(
        Installation.objects.filter(
            pk__in=list(chantier_ids), company=company,
            devis_id__isnull=False,
        ).values_list('id', 'devis_id'))


def chantiers_receptionnes(company, *, date_debut=None, date_fin=None):
    """YSERV10 — ``(id, client_id, date_reception)`` de chaque chantier
    RÉCEPTIONNÉ (``date_reception`` posé, jamais approximé) de ``company``,
    optionnellement borné à une période sur ``date_reception``. Point
    d'entrée cross-app en LECTURE SEULE pour le KPI taux d'attache
    (``apps.sav.selectors.taux_attache``) — jamais un import direct de
    ``Installation`` hors de ce module."""
    from .models import Installation

    qs = Installation.objects.filter(
        company=company, statut=Installation.Statut.RECEPTIONNE,
        date_reception__isnull=False, annule=False)  # ACSV103
    if date_debut is not None:
        qs = qs.filter(date_reception__gte=date_debut)
    if date_fin is not None:
        qs = qs.filter(date_reception__lte=date_fin)
    return list(qs.values_list('id', 'client_id', 'date_reception'))


def demandes_achat_soumises_stale(company, cutoff):
    """VX213 (d) — réquisitions d'achat restées SOUMISE (jamais décidées) et
    inchangées depuis ``cutoff`` (datetime seuil). Lecture seule, exposée au
    balayage SLA de ``notifications`` (miroir de ``_sweep_sav_breaching``).

    ``date_modification`` (auto_now) reflète la dernière touche : une DA soumise
    non décidée n'est plus modifiée, donc c'est le proxy de « soumise depuis ».
    Scopée company ; le sweep en dérive les approbateurs (managers)."""
    from .models import DemandeAchat
    return (DemandeAchat.objects
            .filter(company=company,
                    statut=DemandeAchat.Statut.SOUMISE,
                    date_modification__lte=cutoff)
            .select_related('chantier'))


def demandes_achat_converties(company, *, debut=None, fin=None):
    """NTP2P17 — ``(id, date_creation, bon_commande_id)`` de chaque
    ``DemandeAchat`` CONVERTIE en bon de commande (``bon_commande`` posé,
    YPROC5), optionnellement bornée sur ``date_creation`` de la demande.
    Point d'entrée cross-app en LECTURE SEULE pour le dashboard spend
    management (``apps.stock.selectors.tableau_bord_achats``) — jamais un
    import direct de ``DemandeAchat`` hors de ce module."""
    from .models import DemandeAchat

    qs = DemandeAchat.objects.filter(
        company=company, bon_commande__isnull=False)
    if debut is not None:
        qs = qs.filter(date_creation__date__gte=debut)
    if fin is not None:
        qs = qs.filter(date_creation__date__lte=fin)
    return [
        (demande_id, date_creation.date() if date_creation else None,
         bon_commande_id)
        for demande_id, date_creation, bon_commande_id in qs.values_list(
            'id', 'date_creation', 'bon_commande_id')
    ]


def comptes_demandes_achat_par_statut(company, *, debut=None, fin=None):
    """NTP2P47 — nombre de ``DemandeAchat`` par statut (``brouillon``/
    ``soumise``/``approuvee``/``refusee``/``commandee``), optionnellement
    borné sur ``date_creation``. Un statut sans aucune ligne renvoie 0 —
    jamais une clé absente.

    Point d'entrée cross-app en LECTURE SEULE pour
    ``apps.reporting.p2p_kpi.dashboard_p2p`` (``taux_conversion_pct``) —
    jamais un import direct de ``DemandeAchat`` hors de ce module."""
    from django.db.models import Count
    from .models import DemandeAchat

    qs = DemandeAchat.objects.filter(company=company)
    if debut is not None:
        qs = qs.filter(date_creation__date__gte=debut)
    if fin is not None:
        qs = qs.filter(date_creation__date__lte=fin)
    comptes = dict(
        qs.values_list('statut').annotate(n=Count('id')).values_list(
            'statut', 'n'))
    return {
        statut: comptes.get(statut, 0)
        for statut, _label in DemandeAchat.Statut.choices
    }


def installation_summaries_for_devis(devis_qs):
    """Map {devis_id: {id, reference, statut}} des chantiers liés à un lot de
    devis — une seule requête (évite un N+1 sur la fiche lead)."""
    from .models import Installation
    return {
        i.devis_id: {'id': i.id, 'reference': i.reference, 'statut': i.statut}
        for i in Installation.objects.filter(devis__in=devis_qs)
    }


def installation_scoped(company, pk):
    """Chantier (Installation) scopé société, par id, avec client préchargé."""
    from .models import Installation
    return (Installation.objects
            .filter(company=company, id=pk)
            .select_related('client')
            .first())


def installation_gps_map(installation_ids):
    """Map {installation_id: (gps_lat, gps_lng)} pour un lot de chantiers — une
    seule requête. Lecture seule, point d'entrée cross-app : les autres apps
    (ex. SAV, pour le tri de tournée par proximité) lisent le GPS du chantier à
    travers ce sélecteur plutôt qu'en important `installations.models`. Une
    coordonnée manquante reste à None (l'appelant la traite comme « sans GPS »).
    """
    from .models import Installation
    rows = (Installation.objects
            .filter(id__in=installation_ids)
            .values_list('id', 'gps_lat', 'gps_lng'))
    return {iid: (lat, lng) for iid, lat, lng in rows}


def references_installations(company_id, installation_ids):
    """AMON96 — {installation_id: référence} d'un lot de chantiers de la
    société, en une requête (libellé lisible d'un système hors installations)."""
    from .models import Installation
    return dict(Installation.objects.filter(company_id=company_id, id__in=list(installation_ids))
                .values_list('id', 'reference'))


def active_installation_locations(company):
    """PUB79 — Chantiers ACTIFS (hors ``CLOTURE``) avec GPS + ville, pour les
    déclencheurs cross-app lisant la météo par emplacement (ex.
    ``apps.adsengine.weather_trigger`` — canicule ⇒ angle pompage/climatisation)
    — jamais un import direct d'``Installation`` hors de ce module. Un chantier
    sans GPS est simplement absent (jamais une coordonnée fabriquée). Lecture
    seule, scopée société. Renvoie une LISTE de dicts ``{installation_id,
    ville, gps_lat, gps_lng}``."""
    from .models import Installation
    qs = (Installation.objects
          .filter(company=company)
          .exclude(statut=Installation.Statut.CLOTURE)
          .exclude(gps_lat__isnull=True)
          .exclude(gps_lng__isnull=True)
          .only('id', 'site_ville', 'gps_lat', 'gps_lng'))
    return [
        {'installation_id': i.id, 'ville': i.site_ville or '',
         'gps_lat': i.gps_lat, 'gps_lng': i.gps_lng}
        for i in qs
    ]


def fresh_installation_geo_seeds(company, *, days=14, today=None):
    """PUB66 — Chantiers CRÉÉS dans les ``days`` derniers jours, AVEC un GPS
    exploitable (lat/lng non nuls) — la base du halo géographique
    publicitaire autour d'une installation fraîche. Ne renvoie AUCUNE donnée
    client (ni nom, ni adresse) : uniquement id/référence/coordonnées — le
    ciblage géo PUR ne nécessite aucun consentement (contrairement à toute
    mention/photo du chantier, gatée PUB75, hors périmètre ici). Scopé
    société. Renvoie ``[{'id', 'reference', 'gps_lat', 'gps_lng'}, ...]``."""
    from datetime import timedelta

    from django.utils import timezone

    from .models import Installation

    today = today or timezone.now()
    since = today - timedelta(days=days)
    return list(
        Installation.objects
        .filter(company=company, date_creation__gte=since,
                gps_lat__isnull=False, gps_lng__isnull=False)
        .values('id', 'reference', 'gps_lat', 'gps_lng'))


def installation_qs_for_remise():
    """Queryset Installation prêt pour la fiche de remise (relations préchargées).
    L'appelant applique son propre scope société puis filtre par pk."""
    from .models import Installation
    return (Installation.objects
            .select_related('client', 'devis', 'company',
                            'technicien_responsable')
            .prefetch_related('devis__lignes__produit'))


def pack_remise_vivant(installation):
    """ACSV38 — pack de remise PERSISTÉ relu vivant : pièces et verdict de
    ``services.assemble_handover_pieces`` (ceux du gate), méta du pack gardée
    (``pack``, ``monitoring_acces``) ; ``None`` sans pack persisté."""
    pack = getattr(installation, 'handover_pack', None)
    if pack is None:
        return None
    from .services import assemble_handover_pieces
    return {**assemble_handover_pieces(installation), 'pack': pack,
            'monitoring_acces': pack.monitoring_acces or '', 'persiste': True}


def intervention_scoped(company, pk):
    """Intervention scopée société, par id, avec chantier + client préchargés."""
    from .models import Intervention
    return (Intervention.objects
            .filter(company=company, id=pk)
            .select_related('installation', 'installation__client')
            .first())


def colis_scoped(company, pk):
    """ZSTK5 — Colis de préparation (FG322) scopé société, par id, avec
    chantier/client + lignes préchargés (résolution du jeton scannable
    ``COLIS:<id>`` par ``apps.stock.views.produit``)."""
    from .models import Colis
    return (Colis.objects
            .filter(company=company, id=pk)
            .select_related('installation', 'installation__client')
            .prefetch_related('lignes')
            .first())


def intervention_recente_pour_chantier(company, installation_id, *,
                                       depuis_jours, avant=None,
                                       exclure_ticket_id=None):
    """XFSM15 — la plus récente ``Intervention`` TERMINÉE/VALIDÉE du même
    chantier dans les ``depuis_jours`` derniers jours (avant ``avant``, ou
    aujourd'hui). Sert à suggérer une récidive à la création d'un ticket SAV
    sans que ``apps.sav`` importe ``installations.models`` directement.

    ``exclure_ticket_id`` écarte l'intervention déjà liée au ticket en cours
    d'édition (évite qu'un ticket se suggère lui-même comme son origine).
    Renvoie ``None`` si aucune intervention récente ne matche."""
    from django.utils import timezone
    from .models import Intervention

    if not installation_id or not depuis_jours:
        return None
    avant = avant or timezone.localdate()
    seuil = avant - timezone.timedelta(days=int(depuis_jours))
    statuts_ok = [Intervention.Statut.TERMINEE, Intervention.Statut.VALIDEE]
    qs = (Intervention.objects
          .filter(company=company, installation_id=installation_id,
                  statut__in=statuts_ok, date_realisee__isnull=False,
                  date_realisee__gte=seuil, date_realisee__lte=avant)
          .order_by('-date_realisee'))
    if exclure_ticket_id:
        qs = qs.exclude(ticket_id=exclure_ticket_id)
    return qs.first()


def interventions_ouvertes_pour_ticket(ticket_id):
    """YSERV2 — Interventions liées à ``ticket_id`` PAS ENCORE TERMINÉE/
    VALIDÉE. Point d'entrée cross-app en LECTURE SEULE pour la garde de
    clôture ``apps.sav.views.TicketViewSet`` (jamais un import du modèle
    ``Intervention`` depuis ``sav``). Renvoie une liste de dicts plats
    (jamais l'instance ORM) — vide si aucune intervention liée."""
    from .models import Intervention

    if not ticket_id:
        return []
    statuts_ouverts = [
        s for s in Intervention.Statut.values
        if s not in (Intervention.Statut.TERMINEE, Intervention.Statut.VALIDEE)
    ]
    qs = Intervention.objects.filter(
        ticket_id=ticket_id, statut__in=statuts_ouverts)
    return [{'id': i.id, 'statut': i.statut} for i in qs]


def reserved_quantity_for_produit(produit):
    """Quantité d'un produit ENGAGÉE par des réservations actives et non
    encore consommées — chantier (N14) + ordre d'assemblage (XMFG2). Lecture
    seule."""
    agg = (_active_reservations()
           .filter(produit=produit)
           .aggregate(total=Sum('quantite')))
    agg_asm = (_active_reservations_assemblage()
               .filter(produit=produit)
               .aggregate(total=Sum('quantite')))
    return (agg['total'] or 0) + (agg_asm['total'] or 0)


def serie_entrepot_scoped_by_serial(company, produit_id, numero_serie):
    """ZSTK6 — `SerieEntrepot` (FG323) scopée société, par (produit, n° de
    série), avec chantier + client préchargés. Point d'entrée cross-app pour
    le résolveur de scan de `apps.stock` (jamais son modèle importé
    directement) — LECTURE SEULE, None si introuvable/hors société."""
    from .models import SerieEntrepot
    return (SerieEntrepot.objects
            .filter(company=company, produit_id=produit_id,
                    numero_serie=numero_serie)
            .select_related('installation', 'installation__client')
            .first())


def series_en_stock(company, produit_id, numeros):
    """AAPV22 — {numéro: référence de réception} des séries de ``numeros``
    déjà en rayon (EN_STOCK ou RESERVE) pour ce produit, scopé société.
    Lecture cross-app consommée par stock (refus d'un doublon à l'entrée)."""
    from .models import SerieEntrepot
    numeros = [n for n in (numeros or []) if n]
    if company is None or produit_id is None or not numeros:
        return {}
    return dict(SerieEntrepot.objects.filter(
        company=company, produit_id=produit_id, numero_serie__in=numeros,
        statut__in=[SerieEntrepot.Statut.EN_STOCK,
                    SerieEntrepot.Statut.RESERVE],
    ).values_list('numero_serie', 'reference_reception'))


def reserved_quantities_for_company(company):
    """Map {produit_id: quantité réservée active} pour toute la société —
    chantier (N14) + ordre d'assemblage (XMFG2), un seul agrégat par source
    (évite un N+1 sur la liste produits). Lecture seule."""
    rows = (_active_reservations()
            .filter(company=company)
            .values('produit_id')
            .annotate(total=Sum('quantite')))
    out = {r['produit_id']: (r['total'] or 0) for r in rows}
    rows_asm = (_active_reservations_assemblage()
                .filter(company=company)
                .values('produit_id')
                .annotate(total=Sum('quantite')))
    for r in rows_asm:
        out[r['produit_id']] = out.get(r['produit_id'], 0) + (r['total'] or 0)
    return out


def _active_reservations_assemblage():
    from .models import ReservationAssemblage
    return ReservationAssemblage.objects.filter(active=True, consomme=False)


def own_reservation_map(installation):
    """Map {produit_id: quantité} des réservations actives non consommées propres
    à CE chantier (pour ne pas les décompter de son propre disponible)."""
    rows = (_active_reservations()
            .filter(installation=installation)
            .values_list('produit_id', 'quantite'))
    return {pid: qte for pid, qte in rows}


def reservations_anterieures_map(installation):
    """AAPV70 — {produit_id: quantité} déjà promise par les réservations
    actives non consommées des AUTRES chantiers posées AVANT celle de ce
    chantier (ordre ``(date_creation, id)`` ; toutes si le chantier n'en a
    pas pour ce produit), + les réservations d'assemblage actives. Le stock
    sert d'abord ces réservations antérieures (contrat lu par AAPV15)."""
    base = _active_reservations().filter(company=installation.company_id)
    propres = {pid: (dc, rid) for pid, dc, rid in base.filter(
        installation=installation).values_list('produit_id', 'date_creation', 'id')}
    out = {pid: 0 for pid in propres}
    for pid, qte, dc, rid in base.exclude(installation=installation).values_list(
            'produit_id', 'quantite', 'date_creation', 'id'):
        if pid not in propres or (dc, rid) < propres[pid]:
            out[pid] = out.get(pid, 0) + (qte or 0)
    for pid, qte in _active_reservations_assemblage().filter(
            company=installation.company_id).values_list('produit_id', 'quantite'):
        out[pid] = out.get(pid, 0) + (qte or 0)
    return out


def update_installation_lead(absorbed_lead, survivor_lead):
    """Réassigne les chantiers liés au lead absorbé vers le lead survivant (fusion
    de leads). Renvoie le nombre de chantiers réassignés."""
    from .models import Installation
    return Installation.objects.filter(lead=absorbed_lead).update(
        lead=survivor_lead)


# ── XMFG3 — Assembler-à-la-commande : kit actif par produit composite ────────

def kit_map_for_produits_composes(company, produit_ids):
    """XMFG3 — map {produit_id: kit_id} pour les produits qui sont l'article
    composite (`produit_compose`) d'un KIT ACTIF de cette société. Point
    d'entrée cross-app pour `stock` (réappro FG54/FG364 : distinguer
    « acheter » de « assembler N »). Lecture seule."""
    from .models import Kit
    if not produit_ids:
        return {}
    rows = (Kit.objects
            .filter(company=company, active=True,
                    produit_compose_id__in=produit_ids)
            .values_list('produit_compose_id', 'id'))
    return {pid: kid for pid, kid in rows}


def materiel_consigne_quantite_totale(company):
    """YSTCK8 — quantité TOTALE de matériel consigné DÉTENU (FG327,
    `MaterielConsigne`, non possédé — jamais valorisé). Point d'entrée
    cross-app pour `stock` (garde de valorisation
    `stock_valuation_excludes_materiel_consigne`), lecture seule."""
    from django.db.models import Sum
    from .models_consignation import MaterielConsigne
    agg = (MaterielConsigne.objects
           .filter(company=company, statut=MaterielConsigne.Statut.DETENU)
           .aggregate(total=Sum('quantite')))
    return agg['total'] or 0


def _active_reservations():
    from .models import StockReservation
    return StockReservation.objects.filter(active=True, consomme=False)


# ── FG294 — Budget projet vs réel (engagé / dépensé) ─────────────────────────
# Le sélecteur ci-dessous AGRÈGE le réel d'un budget de programme à partir de
# trois sources qui vivent dans D'AUTRES apps, sans JAMAIS importer leurs
# modèles (règle de modularité CLAUDE.md, contrat import-linter) :
#   * devis du programme (``ProjetDevis`` → ``ventes.Devis``) — montant contracté
#     CLIENT (HT/TTC), lu via ``apps.get_model('ventes', 'Devis')`` (lecture
#     ORM, aucune arête d'import au chargement) ;
#   * coûts fournisseur rattachés (``BudgetEngagement`` → BCF / facture
#     fournisseur) — engagé = montant commandé du BCF, dépensé = montant facturé,
#     lus via ``apps.stock.selectors`` (import LOCAL à la fonction) ;
#   * main-d'œuvre des chantiers du programme (``Installation.labour_*`` ×
#     ``tarif_jour_mo``), même app — FK directe.
# Toute donnée manquante DÉGRADE proprement (montant = 0) ; aucun statut n'est
# touché.

def _dec(value):
    from decimal import Decimal, InvalidOperation
    if value is None:
        return Decimal('0')
    try:
        return Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        return Decimal('0')


def _devis_totaux_programme(projet):
    """(Σ total HT, Σ total TTC) des devis rattachés au programme. Lu via
    ``apps.get_model`` — aucune arête d'import vers ``ventes`` au chargement. Un
    devis introuvable / illisible dégrade à 0."""
    from decimal import Decimal
    from django.apps import apps as django_apps
    devis_ids = list(projet.devis.values_list('devis_id', flat=True))
    if not devis_ids:
        return Decimal('0'), Decimal('0')
    devis_model = django_apps.get_model('ventes', 'Devis')
    total_ht = Decimal('0')
    total_ttc = Decimal('0')
    for devis in devis_model.objects.filter(id__in=devis_ids):
        try:
            total_ht += _dec(devis.total_ht)
            total_ttc += _dec(devis.total_ttc)
        except Exception:  # pragma: no cover - défensif
            logging.getLogger(__name__).warning(
                "installations._devis_totaux_programme : exception ignorée", exc_info=True)
            continue
    return total_ht, total_ttc


def _engagements_fournisseur(budget, company):
    """Réel fournisseur d'un budget, ventilé par catégorie.

    Renvoie ``(engage_par_cat, depense_par_cat)`` — deux dicts
    {catégorie: Decimal}. Engagé = Σ montants COMMANDÉS des BCF rattachés ;
    dépensé = Σ montants HT FACTURÉS des factures fournisseur rattachées. Les
    montants sont lus via ``apps.stock.selectors`` (import LOCAL — aucune arête
    d'import au chargement). Un objet introuvable pour la société dégrade à 0."""
    from decimal import Decimal
    from apps.stock import selectors as stock_selectors
    engage = {}
    depense = {}
    for eng in budget.engagements.all():
        cat = eng.categorie
        if eng.source == eng.Source.BON_COMMANDE and eng.bon_commande_id:
            bon = stock_selectors.get_bon_commande_fournisseur(
                company, eng.bon_commande_id)
            montant = (stock_selectors.montant_commande_bcf(bon)
                       if bon is not None else Decimal('0'))
            engage[cat] = engage.get(cat, Decimal('0')) + _dec(montant)
        elif eng.source == eng.Source.FACTURE and eng.facture_id:
            montant = _facture_fournisseur_ht(company, eng.facture_id)
            depense[cat] = depense.get(cat, Decimal('0')) + _dec(montant)
    return engage, depense


def _facture_fournisseur_ht(company, facture_id):
    """Montant HT d'une facture fournisseur scopée société (0 si introuvable).
    Lu via ``apps.get_model`` — aucune arête d'import vers ``stock`` au
    chargement."""
    from decimal import Decimal
    from django.apps import apps as django_apps
    model = django_apps.get_model('achats', 'FactureFournisseur')
    fac = model.objects.filter(id=facture_id, company=company).first()
    if fac is None:
        return Decimal('0')
    return _dec(fac.montant_ht)


def _main_oeuvre_reelle(projet, tarif_jour):
    """(jours-homme réels Σ, coût main-d'œuvre réel) des chantiers du programme.

    Σ ``Installation.labour_jours_reels`` sur les chantiers rattachés
    (``ProjetChantier`` → ``Installation``, même app, FK directe) × ``tarif_jour``
    (MAD/jour). Tarif 0 → coût 0."""
    from decimal import Decimal
    from .models import Installation
    inst_ids = list(projet.chantiers.values_list('installation_id', flat=True))
    if not inst_ids:
        return Decimal('0'), Decimal('0')
    jours = Decimal('0')
    for inst in Installation.objects.filter(id__in=inst_ids):
        jours += _dec(inst.labour_jours_reels)
    return jours, jours * _dec(tarif_jour)


def budget_projet_synthese(budget):
    """FG294 — synthèse budget vs réel (engagé / dépensé) d'un programme.

    AGRÈGE, pour le ``BudgetProjet`` donné, le réel à partir des devis du
    programme, des bons de commande / factures fournisseur rattachés et de la
    main-d'œuvre des chantiers, puis le compare au budget par catégorie et au
    total, et lève un drapeau de DÉPASSEMENT.

    Renvoie un dict plat (jamais d'instance de modèle d'une autre app) :
      ``devise`` ; ``budget`` (par catégorie + total) ;
      ``engage`` / ``depense`` (par catégorie + total — engagé = BCF commandés +
      main-d'œuvre, dépensé = factures fournisseur + main-d'œuvre) ;
      ``reste`` (budget total − dépensé total) ;
      ``devis_total_ht`` / ``devis_total_ttc`` (montant contracté client) ;
      ``seuil_alerte_pct`` ; ``depassement`` (bool) ; ``categories_depassees``
      (liste des catégories dont le dépensé excède le budget).

    Le ``depassement`` est vrai quand le dépensé total dépasse le budget total
    majoré du seuil (``budget × (1 + seuil/100)``). Lecture seule, import-linter
    safe (lectures cross-app via sélecteurs / ``apps.get_model``)."""
    from decimal import Decimal
    company = budget.company
    projet = budget.projet

    budget_cat = {
        'materiel': _dec(budget.budget_materiel),
        'main_oeuvre': _dec(budget.budget_main_oeuvre),
        'sous_traitance': _dec(budget.budget_sous_traitance),
        'divers': _dec(budget.budget_divers),
    }
    budget_total = sum(budget_cat.values(), Decimal('0'))

    eng_fourn, dep_fourn = _engagements_fournisseur(budget, company)
    mo_jours, mo_cout = _main_oeuvre_reelle(projet, budget.tarif_jour_mo)

    cats = ('materiel', 'main_oeuvre', 'sous_traitance', 'divers')
    engage_cat = {c: eng_fourn.get(c, Decimal('0')) for c in cats}
    depense_cat = {c: dep_fourn.get(c, Decimal('0')) for c in cats}
    # La main-d'œuvre des chantiers s'ajoute à la catégorie main_oeuvre, à la
    # fois en engagé et en dépensé (le temps passé est un coût encouru).
    engage_cat['main_oeuvre'] += mo_cout
    depense_cat['main_oeuvre'] += mo_cout

    engage_total = sum(engage_cat.values(), Decimal('0'))
    depense_total = sum(depense_cat.values(), Decimal('0'))

    seuil = _dec(budget.seuil_alerte_pct)
    plafond = budget_total * (Decimal('1') + seuil / Decimal('100'))
    depassement = budget_total > 0 and depense_total > plafond
    categories_depassees = [
        c for c in cats if budget_cat[c] > 0 and depense_cat[c] > budget_cat[c]
    ]

    devis_ht, devis_ttc = _devis_totaux_programme(projet)

    def _floats(d):
        return {k: float(v) for k, v in d.items()}

    return {
        'budget_id': budget.id,
        'projet_id': projet.id,
        'devise': budget.devise,
        'budget': {**_floats(budget_cat), 'total': float(budget_total)},
        'engage': {**_floats(engage_cat), 'total': float(engage_total)},
        'depense': {**_floats(depense_cat), 'total': float(depense_total)},
        'reste': float(budget_total - depense_total),
        'main_oeuvre_jours_reels': float(mo_jours),
        'devis_total_ht': float(devis_ht),
        'devis_total_ttc': float(devis_ttc),
        'seuil_alerte_pct': float(seuil),
        'depassement': bool(depassement),
        'categories_depassees': categories_depassees,
    }


# ── FG295 — P&L de projet consolidé (revenu − coûts → marge) ─────────────────
# Le sélecteur ``projet_pnl`` consolide, pour UN ``Projet``, le résultat de TOUS
# ses chantiers : REVENU (factures CLIENT émises sur les devis du programme) −
# COÛTS (matériel via BCF/factures fournisseur, sous-traitance, imports, et
# main-d'œuvre des chantiers) → marge brute + marge %. Il RÉUTILISE l'agrégation
# des coûts réels de FG294 (``_engagements_fournisseur`` + ``_main_oeuvre_reelle``)
# et lit les apps ``ventes``/``stock`` SANS importer leurs modèles
# (``apps.get_model`` + ``apps.stock.selectors`` — import-linter safe). Toute
# donnée manquante DÉGRADE proprement à 0 ; AUCUN statut n'est touché.

def _factures_revenu_programme(projet, company):
    """(Σ revenu HT, Σ revenu TTC) des factures CLIENT émises sur les devis du
    programme. Lu via ``apps.get_model('facturation', 'Facture')`` — aucune
    arête d'import vers ``facturation`` au chargement (ODX17 — Facture a
    déménagé de ``ventes`` vers ``facturation``, même table physique). Les
    factures ANNULÉES sont exclues (elles ne sont pas un revenu). Une facture
    introuvable / illisible dégrade à 0. Le revenu est scopé société (jamais
    la facture d'une autre société)."""
    from decimal import Decimal
    from django.apps import apps as django_apps
    devis_ids = list(projet.devis.values_list('devis_id', flat=True))
    if not devis_ids:
        return Decimal('0'), Decimal('0')
    facture_model = django_apps.get_model('facturation', 'Facture')
    revenu_ht = Decimal('0')
    revenu_ttc = Decimal('0')
    factures = (facture_model.objects
                .filter(devis_id__in=devis_ids, company=company)
                .exclude(statut='annulee'))
    for facture in factures:
        try:
            revenu_ht += _dec(facture.total_ht)
            revenu_ttc += _dec(facture.total_ttc)
        except Exception:  # pragma: no cover - défensif
            logging.getLogger(__name__).warning(
                "installations._factures_revenu_programme : exception ignorée", exc_info=True)
            continue
    return revenu_ht, revenu_ttc


def projet_pnl(projet):
    """FG295 — P&L de projet CONSOLIDÉ : résultat (marge) de TOUS les chantiers
    d'un programme, sous-traitance et imports inclus.

    REVENU = Σ factures CLIENT émises sur les devis du programme (HT/TTC) ;
    COÛTS = coûts RÉELS encourus = dépensé fournisseur (matériel + sous-traitance
    + divers/imports, via les ``BudgetEngagement`` du budget du programme) +
    main-d'œuvre des chantiers (jours réels × tarif). On RÉUTILISE l'agrégation
    de FG294 : si le programme n'a pas de budget, le coût fournisseur dégrade à 0
    et seule la main-d'œuvre est comptée (tarif 0 → 0).

    Renvoie un dict PLAT (jamais d'instance de modèle d'une autre app) :
      ``devise`` ; ``revenu`` (ht/ttc) ; ``couts`` (par catégorie + total) ;
      ``marge_brute`` (revenu HT − coûts) ; ``marge_pct`` (marge / revenu HT,
      0 si revenu nul) ; ``main_oeuvre_jours_reels``. Lecture seule, import-linter
      safe (lectures cross-app via ``apps.get_model`` / ``apps.stock.selectors``).
    """
    from decimal import Decimal
    company = projet.company

    revenu_ht, revenu_ttc = _factures_revenu_programme(projet, company)

    # ── Coûts réels — réutilise l'agrégation FG294 ──────────────────────────
    # Coûts fournisseur (matériel / sous-traitance / divers-imports) = DÉPENSÉ
    # des factures fournisseur rattachées au budget du programme. L'engagé (BCF
    # commandé non encore facturé) n'est PAS un coût ENCOURU : un P&L compte le
    # dépensé. Sans budget rattaché → 0 (dégradation propre).
    budget = getattr(projet, 'budget', None)
    cats = ('materiel', 'main_oeuvre', 'sous_traitance', 'divers')
    couts_cat = {c: Decimal('0') for c in cats}
    tarif_jour = budget.tarif_jour_mo if budget is not None else Decimal('0')
    if budget is not None:
        _eng_fourn, dep_fourn = _engagements_fournisseur(budget, company)
        for c in cats:
            couts_cat[c] += dep_fourn.get(c, Decimal('0'))

    # Main-d'œuvre des chantiers (jours réels × tarif) — même app, FK directe.
    mo_jours, mo_cout = _main_oeuvre_reelle(projet, tarif_jour)
    couts_cat['main_oeuvre'] += mo_cout

    couts_total = sum(couts_cat.values(), Decimal('0'))
    marge_brute = revenu_ht - couts_total
    marge_pct = (marge_brute / revenu_ht * Decimal('100')
                 if revenu_ht > 0 else Decimal('0'))

    def _floats(d):
        return {k: float(v) for k, v in d.items()}

    return {
        'projet_id': projet.id,
        'devise': budget.devise if budget is not None else 'MAD',
        'revenu': {'ht': float(revenu_ht), 'ttc': float(revenu_ttc)},
        'couts': {**_floats(couts_cat), 'total': float(couts_total)},
        'marge_brute': float(marge_brute),
        'marge_pct': float(marge_pct),
        'main_oeuvre_jours_reels': float(mo_jours),
    }


# ── FG299 — Plan de charge des équipes (capacité vs affecté) ─────────────────
# Vue de PLAN DE CHARGE des équipes terrain : sur une fenêtre de dates, on
# compare la CAPACITÉ de chaque technicien (jours ouvrés × heures/jour) à sa
# CHARGE AFFECTÉE (interventions où il est technicien principal OU membre
# d'équipe, dont `date_prevue` tombe dans la fenêtre) pour détecter la
# SUR-RÉSERVATION (sur-booking). Pure agrégation — aucun nouveau modèle, lecture
# seule, scopée société. Distinct de PROJ18 (ressources de PROGRAMME, app
# gestion_projet) : ici ce sont les ÉQUIPES TERRAIN sur les interventions.
#
# Effort d'une intervention : on compte 1 intervention ≈ 1 journée de travail
# (proxy le plus simple et lisible — il n'existe pas de durée saisie par
# intervention), soit `heures_par_jour` heures de charge. La capacité est en
# jours ouvrés (lundi→vendredi) de la fenêtre × `heures_par_jour`.

def _jours_ouvres(debut, fin):
    """Nombre de jours ouvrés (lundi→vendredi) dans la fenêtre [debut, fin]
    INCLUSIVE. 0 si la fenêtre est vide/inversée. Pas de dépendance externe
    (aucun calendrier de jours fériés) — garde simple et déterministe."""
    if debut is None or fin is None or fin < debut:
        return 0
    import datetime
    jours = 0
    jour = debut
    un = datetime.timedelta(days=1)
    while jour <= fin:
        if jour.weekday() < 5:  # 0=lundi … 4=vendredi
            jours += 1
        jour += un
    return jours


def membres_intervention(interv):
    """DC40 — membres (ids d'utilisateurs) affectés à une intervention, résolus
    via l'équipe terrain CANONIQUE.

    Une seule DÉFINITION d'équipe : quand ``equipe_ref`` (FK → ``Equipe``) est
    posée, les membres proviennent de l'équipe canonique (``Equipe.membres``) ;
    sinon on retombe sur le M2M ad-hoc historique (``Intervention.equipe``). Le
    ``technicien`` principal est toujours inclus s'il existe. Utilise les caches
    de prefetch (``.all()``) — jamais de requête par intervention (pas de N+1).

    Renvoie un ``set`` d'ids d'utilisateurs (sans doublon)."""
    membres = set()
    if interv.technicien_id:
        membres.add(interv.technicien_id)
    equipe_ref = getattr(interv, 'equipe_ref', None)
    if equipe_ref is not None:
        # Équipe CANONIQUE : les membres proviennent d'``Equipe.membres``.
        for membre in equipe_ref.membres.all():
            membres.add(membre.id)
    else:
        # Repli sur le M2M ad-hoc historique de l'intervention.
        for membre in interv.equipe.all():
            membres.add(membre.id)
    return membres


def interventions_actives(company, debut, fin):
    """ACHT39 — LA notion « ressource occupée » de la planification : les
    interventions NON annulées de la société dont ``date_prevue`` tombe dans
    [debut, fin] (inclusif), avec l'équipe canonique/ad-hoc préchargée
    (``membres_intervention`` ne requête plus). Lue par ``conflits_affectation``,
    ``plan_de_charge_equipes`` et ``suggerer_creneau`` : les trois vues donnent
    la même charge. Renvoie un queryset (l'appelant ajoute ses ``only`` /
    ``select_related``)."""
    from .models import Intervention
    return (Intervention.objects
            .filter(company=company, annulee=False)
            .filter(date_prevue__gte=debut, date_prevue__lte=fin)
            .prefetch_related('equipe', 'equipe_ref__membres'))


def plan_de_charge_equipes(company, debut, fin, heures_par_jour=8):
    """FG299 — plan de charge des équipes terrain : capacité vs affecté par
    technicien sur la fenêtre [debut, fin] inclusive, avec drapeau de
    SUR-RÉSERVATION.

    Pour CHAQUE technicien de la société qui porte au moins une intervention
    dans la fenêtre (comme technicien principal OU comme membre d'équipe), on
    calcule :
      * ``capacite_heures`` = jours ouvrés de la fenêtre × ``heures_par_jour`` ;
      * ``affecte_count``   = nombre d'interventions distinctes affectées ;
      * ``affecte_heures``  = ``affecte_count`` × ``heures_par_jour`` ;
      * ``charge_pct``      = affecté / capacité × 100 (0 si capacité nulle) ;
      * ``sur_reservation`` = affecté > capacité (jamais vrai si capacité 0 et
        affecté 0 ; vrai si une charge existe alors que la capacité est nulle,
        ex. fenêtre sans aucun jour ouvré → toute affectation est en
        sur-réservation).

    Renvoie un dict PLAT (jamais d'instance de modèle d'une autre app) :
      ``debut`` / ``fin`` (ISO) ; ``heures_par_jour`` ; ``jours_ouvres`` ;
      ``capacite_heures`` (par technicien, identique pour tous) ;
      ``techniciens`` (liste triée nom) ; ``totaux`` (Σ capacité / Σ affecté /
      nb en sur-réservation). Lecture seule, scopée société, garde
      division-par-zéro. Une intervention sans aucun technicien ni équipe est
      regroupée sous ``non_assigne`` (affichée pour visibilité, jamais en
      sur-réservation)."""
    from collections import OrderedDict
    from django.contrib.auth import get_user_model

    try:
        heures_par_jour = float(heures_par_jour)
    except (TypeError, ValueError):
        heures_par_jour = 8.0
    if heures_par_jour < 0:
        heures_par_jour = 0.0

    jours_ouvres = _jours_ouvres(debut, fin)
    capacite_heures = jours_ouvres * heures_par_jour

    # DC40 — on résout les membres via l'équipe terrain CANONIQUE
    # (``equipe_ref``) quand elle est posée, sinon via le M2M ad-hoc historique.
    # On prefetch les DEUX pour éviter tout N+1 (``membres_intervention``).
    qs = interventions_actives(company, debut, fin).only(
        'id', 'technicien_id', 'date_prevue', 'equipe_ref_id')

    # {user_id|None: set(intervention_id)} — un set évite de compter deux fois
    # une intervention où un technicien est À LA FOIS principal et membre.
    affecte = OrderedDict()
    non_assigne = set()
    for interv in qs:
        # Membres résolus via l'équipe canonique (repli M2M ad-hoc) — DC40.
        membres = membres_intervention(interv)
        if not membres:
            non_assigne.add(interv.id)
            continue
        for membre_id in membres:
            affecte.setdefault(membre_id, set()).add(interv.id)

    User = get_user_model()
    user_ids = [uid for uid in affecte if uid is not None]
    users = {u.id: u for u in User.objects.filter(id__in=user_ids)} \
        if user_ids else {}

    def _nom(user, uid):
        if user is None:
            return str(uid)
        nom = ''
        getter = getattr(user, 'get_full_name', None)
        if callable(getter):
            nom = (getter() or '').strip()
        return nom or getattr(user, 'username', str(uid))

    techniciens = []
    total_affecte = 0
    nb_sur_reservation = 0
    for uid, interv_ids in affecte.items():
        count = len(interv_ids)
        affecte_heures = count * heures_par_jour
        total_affecte += count
        if capacite_heures > 0:
            charge_pct = affecte_heures / capacite_heures * 100
        else:
            charge_pct = 0.0
        sur_reservation = affecte_heures > capacite_heures
        if sur_reservation:
            nb_sur_reservation += 1
        techniciens.append({
            'technicien_id': uid,
            'nom': _nom(users.get(uid), uid),
            'capacite_heures': float(capacite_heures),
            'affecte_count': count,
            'affecte_heures': float(affecte_heures),
            'charge_pct': round(float(charge_pct), 1),
            'sur_reservation': bool(sur_reservation),
        })

    techniciens.sort(key=lambda t: t['nom'].lower())

    return {
        'debut': debut.isoformat() if debut is not None else None,
        'fin': fin.isoformat() if fin is not None else None,
        'heures_par_jour': float(heures_par_jour),
        'jours_ouvres': jours_ouvres,
        'capacite_heures': float(capacite_heures),
        'techniciens': techniciens,
        'non_assigne_count': len(non_assigne),
        'totaux': {
            'capacite_heures': float(capacite_heures * len(techniciens)),
            'affecte_count': total_affecte,
            'nb_sur_reservation': nb_sur_reservation,
        },
    }


# ── FG301 — Nivellement de charge (resource levelling) ───────────────────────
# Construit sur FG299 (plan de charge) + FG300 (conflits) : à partir de la charge
# par technicien sur une fenêtre, on PROPOSE de déplacer des interventions des
# techniciens SUR-CHARGÉS (affecté > capacité) vers les techniciens SOUS-CHARGÉS
# (affecté < capacité) pour rééquilibrer. C'est une proposition LECTURE SEULE :
# rien n'est jamais muté — on renvoie une liste de déplacements suggérés
# (quelle intervention → quel technicien sous-chargé). Pure agrégation, scopée
# société, aucun nouveau modèle.
#
# Capacité = jours ouvrés de la fenêtre (proxy : 1 intervention ≈ 1 journée, comme
# FG299) ; ``heures_par_jour`` ne sert qu'à exprimer les heures pour cohérence
# d'affichage. Un technicien est sur-chargé si son nombre d'interventions affectées
# dépasse les jours ouvrés disponibles. Pour chaque excédent on cherche le
# technicien sous-chargé avec le PLUS de marge restante, en ÉVITANT de recréer un
# conflit FG300 (on ne propose pas un destinataire déjà affecté ce jour-là).

def nivellement_charge(company, debut, fin, heures_par_jour=8):
    """FG301 — propose un rééquilibrage des interventions des techniciens
    SUR-CHARGÉS vers les SOUS-CHARGÉS, sur la fenêtre [debut, fin] inclusive.

    Réutilise la logique de charge de FG299 : pour chaque technicien (principal
    OU membre d'équipe) on compte ses interventions distinctes prévues dans la
    fenêtre, comparé à la capacité = jours ouvrés (proxy 1 intervention ≈ 1 jour).
    Un technicien dont la charge dépasse la capacité est SUR-CHARGÉ ; en dessous,
    SOUS-CHARGÉ (marge = capacité − charge).

    Pour chaque intervention en excès d'un technicien sur-chargé, on propose de la
    déplacer vers le technicien sous-chargé qui a LE PLUS de marge restante, sans
    recréer un conflit FG300 (jamais un destinataire déjà affecté ce jour-là, ni
    déjà ciblé par une proposition le même jour). Les interventions déplacées
    « en premier » sont celles dont la date est la plus tardive (on garde le début
    de fenêtre stable). Une intervention sans date prévue n'est jamais proposée
    (pas de créneau ⇒ pas de risque de conflit à arbitrer).

    Renvoie un dict PLAT (jamais d'instance de modèle d'une autre app) :
      ``debut`` / ``fin`` (ISO ou None) ; ``heures_par_jour`` ; ``jours_ouvres`` ;
      ``capacite_jours`` (= jours ouvrés, identique pour tous) ;
      ``surcharges`` (techniciens sur-chargés : {technicien_id, nom, charge,
        capacite, exces}) ; ``propositions`` (liste de déplacements suggérés,
        triée par date puis nom source) — chaque entrée =
        {intervention_id, installation_id, type_intervention, date, de_id,
         de_nom, vers_id, vers_nom} ; ``totaux`` (nb_surcharges,
         nb_propositions, nb_non_resolues = interventions en excès sans
         destinataire possible).
    Lecture seule, NE MUTE RIEN, scopée société, garde division-par-zéro et
    fenêtre vide/None/inversée (renvoie des listes vides, jamais d'exception).
    """
    from collections import OrderedDict
    from django.contrib.auth import get_user_model
    from .models import Intervention

    try:
        heures_par_jour = float(heures_par_jour)
    except (TypeError, ValueError):
        heures_par_jour = 8.0
    if heures_par_jour < 0:
        heures_par_jour = 0.0

    jours_ouvres = _jours_ouvres(debut, fin)

    base = {
        'debut': debut.isoformat() if debut is not None else None,
        'fin': fin.isoformat() if fin is not None else None,
        'heures_par_jour': float(heures_par_jour),
        'jours_ouvres': jours_ouvres,
        'capacite_jours': jours_ouvres,
        'surcharges': [],
        'propositions': [],
        'totaux': {
            'nb_surcharges': 0,
            'nb_propositions': 0,
            'nb_non_resolues': 0,
        },
    }
    # Fenêtre vide / None / inversée → rien à niveler (garde explicite).
    if debut is None or fin is None or fin < debut:
        return base

    # DC40 — résolution des membres via l'équipe CANONIQUE (repli M2M ad-hoc).
    qs = (Intervention.objects
          .filter(company=company)
          .filter(date_prevue__gte=debut, date_prevue__lte=fin)
          .filter(date_prevue__isnull=False)
          .prefetch_related('equipe', 'equipe_ref__membres')
          .only('id', 'installation_id', 'type_intervention',
                'technicien_id', 'date_prevue', 'equipe_ref_id'))

    # {user_id: OrderedDict{intervention_id: interv}} — affectation par technicien.
    # Un OrderedDict évite de compter deux fois une intervention où un technicien
    # est À LA FOIS principal ET membre d'équipe (clé = id).
    affecte = OrderedDict()
    # {user_id: set(jour)} — jours déjà occupés par chaque technicien (pour ne pas
    # recréer un conflit FG300 en déplaçant une intervention vers lui).
    jours_occupes = {}

    for interv in qs.order_by('date_prevue', 'id'):
        membres = membres_intervention(interv)
        for membre_id in membres:
            affecte.setdefault(membre_id, OrderedDict())[interv.id] = interv
            jours_occupes.setdefault(membre_id, set()).add(interv.date_prevue)

    if not affecte:
        return base

    capacite = jours_ouvres  # jours ouvrés ; proxy 1 intervention ≈ 1 jour

    # Noms des techniciens (un seul accès DB).
    User = get_user_model()
    users = {u.id: u for u in User.objects.filter(id__in=list(affecte))}

    def _nom(uid):
        user = users.get(uid)
        if user is None:
            return str(uid)
        getter = getattr(user, 'get_full_name', None)
        nom = ''
        if callable(getter):
            nom = (getter() or '').strip()
        return nom or getattr(user, 'username', str(uid))

    # Marge restante par technicien sous-chargé (capacité − charge), mutée au fil
    # des propositions pour répartir équitablement.
    marge = {}
    surcharges = []
    for uid, intervs in affecte.items():
        charge = len(intervs)
        if charge > capacite:
            surcharges.append((uid, charge))
        elif charge < capacite:
            marge[uid] = capacite - charge

    surcharges.sort(key=lambda s: (-(s[1]), _nom(s[0]).lower(), s[0]))

    propositions = []
    nb_non_resolues = 0

    for uid, charge in surcharges:
        exces = charge - capacite
        if exces <= 0:
            continue
        intervs = affecte[uid]
        # On déplace en priorité les interventions les plus TARDIVES (garde le
        # début de fenêtre stable) ; tri déterministe par date puis id.
        candidats = sorted(
            intervs.values(),
            key=lambda iv: (iv.date_prevue, iv.id), reverse=True)
        deplaces = 0
        for interv in candidats:
            if deplaces >= exces:
                break
            jour = interv.date_prevue
            # Destinataires éligibles : sous-chargés, marge > 0, pas eux-mêmes,
            # PAS déjà occupés ce jour-là (anti-conflit FG300), pas déjà affectés
            # à CETTE intervention.
            deja = set(affecte.get(interv.id, {}))  # techniciens de l'interv
            meilleur = None
            meilleure_marge = 0
            for dest_id, m in marge.items():
                if m <= 0 or dest_id == uid or dest_id in deja:
                    continue
                if jour in jours_occupes.get(dest_id, set()):
                    continue
                if m > meilleure_marge:
                    meilleure_marge = m
                    meilleur = dest_id
            if meilleur is None:
                nb_non_resolues += 1
                continue
            propositions.append({
                'intervention_id': interv.id,
                'installation_id': interv.installation_id,
                'type_intervention': interv.type_intervention,
                'date': jour.isoformat(),
                'de_id': uid,
                'de_nom': _nom(uid),
                'vers_id': meilleur,
                'vers_nom': _nom(meilleur),
            })
            # Met à jour l'état pour les propositions suivantes (équité +
            # anti-conflit) — n'écrit RIEN en base.
            marge[meilleur] -= 1
            jours_occupes.setdefault(meilleur, set()).add(jour)
            deplaces += 1

    surcharges_out = [{
        'technicien_id': uid,
        'nom': _nom(uid),
        'charge': charge,
        'capacite': capacite,
        'exces': charge - capacite,
    } for uid, charge in surcharges]

    propositions.sort(key=lambda p: (p['date'], p['de_nom'].lower(),
                                     p['intervention_id']))

    base['surcharges'] = surcharges_out
    base['propositions'] = propositions
    base['totaux'] = {
        'nb_surcharges': len(surcharges_out),
        'nb_propositions': len(propositions),
        'nb_non_resolues': nb_non_resolues,
    }
    return base


def reserve_scoped(company, pk):
    """Réserve (F16 — point de finition) scopée société, par id, ou ``None``.

    Point d'entrée cross-app LECTURE SEULE : les autres apps (ex. QHSE, pour le
    pont Réserve → NCR) lisent une ``Reserve`` à travers ce sélecteur plutôt
    qu'en important ``installations.models`` directement. Scopé société :
    ``None`` si la réserve n'appartient pas à ``company``."""
    from .models import Reserve
    return (Reserve.objects
            .filter(company=company, pk=pk)
            .select_related('intervention', 'intervention__installation')
            .first())


def reserve_resume(reserve):
    """Résumé LECTURE SEULE d'une ``Reserve`` pour un pont cross-app (→ NCR).

    Renvoie un dict plat ``{id, description, statut, intervention_id,
    chantier_id}`` — jamais l'instance du modèle — pour qu'une autre app
    construise une fiche (ex. non-conformité QHSE) sans importer le modèle ni
    coupler les apps. ``chantier_id`` est l'id du chantier (Installation) de
    l'intervention, ``None`` s'il n'y en a pas."""
    intervention = getattr(reserve, 'intervention', None)
    # CIQ628 — une réserve peut être posée directement sur le chantier.
    chantier_id = (getattr(intervention, 'installation_id', None)
                   or getattr(reserve, 'installation_id', None))
    return {
        'id': reserve.id,
        'description': reserve.description or '',
        'statut': reserve.statut,
        'intervention_id': reserve.intervention_id,
        'chantier_id': chantier_id,
    }


# ── FG300 — Détection de conflits d'affectation (double-booking) ─────────────
# Alerte quand une MÊME ressource (technicien principal, membre d'équipe, ou
# camionnette) est affectée à DEUX interventions ou plus dont les créneaux se
# CHEVAUCHENT. Les interventions ne portent qu'une DATE (`date_prevue`, granularité
# jour) — le « créneau » est donc la journée : deux interventions de la même
# ressource le MÊME jour se chevauchent et constituent un conflit. Pure détection,
# lecture seule, scopée société, AUCUN nouveau modèle. Distinct de FG299 (plan de
# charge agrégé) : ici on liste les COLLISIONS concrètes à corriger.

def conflits_affectation(company, debut, fin):
    """FG300 — liste les conflits d'affectation (double-booking) d'une ressource
    sur la fenêtre [debut, fin] inclusive.

    Une ressource est un TECHNICIEN (principal OU membre d'équipe) ou une
    CAMIONNETTE (`Intervention.camionnette`, un EmplacementStock). Un conflit
    existe quand la même ressource porte ≥ 2 interventions dont le créneau se
    chevauche ; les interventions n'ayant qu'une date prévue (granularité jour),
    le chevauchement = même `date_prevue`. Seules les interventions dont
    `date_prevue` tombe dans [debut, fin] sont considérées (les interventions
    sans date prévue sont ignorées : pas de créneau ⇒ pas de collision).

    Renvoie un dict PLAT (jamais d'instance de modèle) :
      ``debut`` / ``fin`` (ISO ou None) ; ``conflits`` (liste triée par date puis
      type de ressource puis nom), chaque entrée =
        ``{type, ressource_id, ressource_nom, date, interventions: [{id,
        installation_id, type_intervention, statut}], count}`` ;
      ``totaux`` (``nb_conflits``, ``nb_techniciens``, ``nb_camionnettes``).
    Lecture seule, scopée société. Garde les fenêtres vides/None : si la fenêtre
    est absente ou inversée, renvoie une liste vide (jamais d'exception)."""
    from collections import OrderedDict
    from django.contrib.auth import get_user_model

    base = {
        'debut': debut.isoformat() if debut is not None else None,
        'fin': fin.isoformat() if fin is not None else None,
        'conflits': [],
        'totaux': {'nb_conflits': 0, 'nb_techniciens': 0, 'nb_camionnettes': 0},
    }
    # Fenêtre vide / None / inversée → aucune collision (garde explicite).
    if debut is None or fin is None or fin < debut:
        return base

    # DC40 — membres résolus via l'équipe CANONIQUE (repli M2M ad-hoc).
    qs = (interventions_actives(company, debut, fin)
          .select_related('camionnette')
          .only('id', 'installation_id', 'type_intervention', 'statut',
                'date_prevue', 'technicien_id', 'camionnette_id',
                'equipe_ref_id', 'camionnette__nom'))

    # (jour, type, ressource_id) → liste d'interventions partageant le créneau.
    # OrderedDict pour un parcours déterministe (ordre d'insertion = tri date qs).
    par_creneau = OrderedDict()
    tech_ids = set()
    # {camionnette_id: nom} — lu sur l'instance FK déjà chargée (select_related),
    # sans importer le modèle de stock (couplage évité).
    camion_noms = {}

    def _add(jour, type_ressource, ressource_id, interv):
        if ressource_id is None:
            return
        cle = (jour, type_ressource, ressource_id)
        par_creneau.setdefault(cle, []).append(interv)

    for interv in qs.order_by('date_prevue', 'id'):
        jour = interv.date_prevue
        # Membres = technicien principal + équipe canonique (repli ad-hoc) —
        # ``_add`` déduplique déjà par créneau, mais on couvre chaque membre.
        for membre_id in membres_intervention(interv):
            tech_ids.add(membre_id)
            _add(jour, 'technicien', membre_id, interv)
        if interv.camionnette_id:
            camion = getattr(interv, 'camionnette', None)
            nom_camion = getattr(camion, 'nom', None) if camion else None
            if nom_camion:
                camion_noms[interv.camionnette_id] = nom_camion
            _add(jour, 'camionnette', interv.camionnette_id, interv)

    # Évite de compter deux fois une intervention où un technicien est À LA FOIS
    # principal ET membre d'équipe sur le même créneau (dédoublonnage par id).
    for cle, intervs in par_creneau.items():
        seen = set()
        uniques = []
        for iv in intervs:
            if iv.id not in seen:
                seen.add(iv.id)
                uniques.append(iv)
        par_creneau[cle] = uniques

    # Noms des techniciens (un seul accès DB).
    User = get_user_model()
    users = {u.id: u for u in User.objects.filter(id__in=tech_ids)} \
        if tech_ids else {}

    def _nom_user(uid):
        user = users.get(uid)
        if user is None:
            return str(uid)
        getter = getattr(user, 'get_full_name', None)
        nom = ''
        if callable(getter):
            nom = (getter() or '').strip()
        return nom or getattr(user, 'username', str(uid))

    def _nom_camion(eid):
        # Nom déjà capté sur l'instance FK chargée ; sinon repli sur l'id.
        return camion_noms.get(eid) or f'#{eid}'

    conflits = []
    nb_tech = 0
    nb_camion = 0
    for (jour, type_ressource, ressource_id), intervs in par_creneau.items():
        if len(intervs) < 2:
            continue  # un seul créneau ⇒ pas de collision
        if type_ressource == 'technicien':
            nom = _nom_user(ressource_id)
            nb_tech += 1
        else:
            nom = _nom_camion(ressource_id)
            nb_camion += 1
        conflits.append({
            'type': type_ressource,
            'ressource_id': ressource_id,
            'ressource_nom': nom,
            'date': jour.isoformat(),
            'count': len(intervs),
            'interventions': [{
                'id': iv.id,
                'installation_id': iv.installation_id,
                'type_intervention': iv.type_intervention,
                'statut': iv.statut,
            } for iv in intervs],
        })

    conflits.sort(key=lambda c: (
        c['date'], c['type'], c['ressource_nom'].lower(), c['ressource_id']))

    base['conflits'] = conflits
    base['totaux'] = {
        'nb_conflits': len(conflits),
        'nb_techniciens': nb_tech,
        'nb_camionnettes': nb_camion,
    }
    return base


# ── FG302 — Calendrier de disponibilité des ressources terrain ───────────────
# ``IndisponibiliteRessource`` (congé/formation/arrêt/autre) marque une ressource
# — TECHNICIEN (utilisateur) ou CAMIONNETTE (EmplacementStock) — comme absente sur
# [date_debut, date_fin] inclusive. Le plan de charge (FG299), la détection de
# conflits (FG300) et le nivellement (FG301) peuvent appeler ``ressource_indisponible``
# pour EXCLURE une ressource absente. Pure lecture, scopée société.

def ressource_indisponible(company, user_or_vehicle, debut, fin):
    """FG302 — ``True`` si la ressource ``user_or_vehicle`` est marquée
    indisponible (congé/formation/arrêt/autre) à un quelconque moment de la
    fenêtre [debut, fin] inclusive, pour la société donnée.

    ``user_or_vehicle`` accepte soit une instance (utilisateur OU
    ``EmplacementStock`` camionnette), soit un id entier — interprété comme un
    technicien quand c'est un entier (cas le plus courant côté FG299/300/301).
    Une indisponibilité [d, f] CHEVAUCHE la fenêtre [debut, fin] dès que
    ``d <= fin`` ET ``f >= debut`` (chevauchement d'intervalles inclusifs).

    Garde les fenêtres None/inversées : renvoie ``False`` (aucune contrainte) si
    la fenêtre est absente ou inversée, ou si la ressource est ``None``. Lecture
    seule, scopée société (jamais d'indisponibilité d'une autre société)."""
    from django.db.models import Q
    from .models import IndisponibiliteRessource

    if user_or_vehicle is None or debut is None or fin is None or fin < debut:
        return False

    # Résout la ressource en filtre technicien OU camionnette.
    tech_id = None
    camion_id = None
    if isinstance(user_or_vehicle, int):
        tech_id = user_or_vehicle
    else:
        meta = getattr(user_or_vehicle, '_meta', None)
        model_name = getattr(meta, 'model_name', '') if meta else ''
        if model_name == 'emplacementstock':
            camion_id = getattr(user_or_vehicle, 'pk', None)
        else:
            # Utilisateur (ou tout autre objet porteur d'un pk) → technicien.
            tech_id = getattr(user_or_vehicle, 'pk', None)

    if tech_id is None and camion_id is None:
        return False

    cible = Q(technicien_id=tech_id) if tech_id is not None \
        else Q(camionnette_id=camion_id)

    return (IndisponibiliteRessource.objects
            .filter(company=company)
            .filter(cible)
            .filter(date_debut__lte=fin, date_fin__gte=debut)
            .exists())


# ── FG303 — Planning des camionnettes (capacité véhicule) ────────────────────
# Vue de PLANNING PAR VÉHICULE : sur une fenêtre de dates, on regroupe PAR
# CAMIONNETTE (``Intervention.camionnette`` — un ``stock.EmplacementStock``) les
# interventions qui lui sont affectées, avec leur date / chantier / technicien,
# et on dérive une CHARGE JOURNALIÈRE (combien d'interventions par jour) en
# EXCLUANT les jours où la camionnette est marquée INDISPONIBLE (FG302
# ``IndisponibiliteRessource``). Pure agrégation — aucun nouveau modèle, lecture
# seule, scopée société. Cohérent avec FG300 (conflits) : deux interventions le
# MÊME jour sur la même camionnette sont une SUR-RÉSERVATION du véhicule.
#
# La granularité reste la JOURNÉE (les interventions ne portent qu'une
# ``date_prevue``). La « capacité » d'une camionnette est, par jour ouvré
# disponible, 1 intervention (proxy simple, comme FG299/FG301) ; au-delà le jour
# est en SUR-RÉSERVATION. Un jour d'indisponibilité a une capacité nulle : toute
# intervention ce jour-là est en sur-réservation (le véhicule est censé absent).

def planning_camionnettes(company, debut, fin, capacite_jour=1):
    """FG303 — planning par camionnette sur la fenêtre [debut, fin] inclusive.

    Pour CHAQUE camionnette (``Intervention.camionnette`` — un EmplacementStock)
    qui porte au moins une intervention datée dans la fenêtre, on renvoie :
      * ``interventions`` : la liste (triée par date puis id) des interventions
        affectées, chacune = {id, date, chantier_id, chantier_reference,
        type_intervention, statut, technicien_id, technicien_nom} ;
      * ``charge`` : la charge JOURNALIÈRE = liste {date, count, indisponible,
        sur_reservation} pour chaque jour de la fenêtre où la camionnette a ≥ 1
        intervention OU est indisponible ; ``indisponible`` reflète FG302,
        ``sur_reservation`` est vrai quand ``count`` dépasse la capacité du jour
        (0 si indisponible, sinon ``capacite_jour``) ;
      * ``total_interventions`` / ``jours_sur_reservation`` (compteurs).

    Une indisponibilité FG302 [d, f] retire la capacité du véhicule sur ces jours
    (capacité 0) — toute intervention qui y tombe est donc en sur-réservation, et
    un jour 100 % indisponible sans intervention apparaît quand même dans
    ``charge`` (indisponible=True, count=0) pour la visibilité.

    Renvoie un dict PLAT (jamais d'instance de modèle d'une autre app) :
      ``debut`` / ``fin`` (ISO ou None) ; ``capacite_jour`` ;
      ``camionnettes`` (liste triée par nom) ; ``totaux`` (nb_camionnettes,
      nb_interventions, nb_jours_sur_reservation). Lecture seule, scopée société,
      garde les fenêtres vides/None/inversées (renvoie des listes vides, jamais
      d'exception). Le nom de la camionnette est lu sur l'instance FK déjà
      chargée (``select_related``) — le modèle de stock n'est JAMAIS importé."""
    from collections import OrderedDict
    from django.contrib.auth import get_user_model
    from .models import Intervention

    try:
        capacite_jour = int(capacite_jour)
    except (TypeError, ValueError):
        capacite_jour = 1
    if capacite_jour < 0:
        capacite_jour = 0

    base = {
        'debut': debut.isoformat() if debut is not None else None,
        'fin': fin.isoformat() if fin is not None else None,
        'capacite_jour': capacite_jour,
        'camionnettes': [],
        'totaux': {
            'nb_camionnettes': 0,
            'nb_interventions': 0,
            'nb_jours_sur_reservation': 0,
        },
    }
    # Fenêtre vide / None / inversée → rien à planifier (garde explicite).
    if debut is None or fin is None or fin < debut:
        return base

    qs = (Intervention.objects
          .filter(company=company)
          .filter(date_prevue__gte=debut, date_prevue__lte=fin)
          .filter(date_prevue__isnull=False)
          .filter(camionnette__isnull=False)
          .select_related('camionnette', 'installation', 'technicien')
          .only('id', 'date_prevue', 'type_intervention', 'statut',
                'technicien_id', 'camionnette_id', 'camionnette__nom',
                'installation_id', 'installation__reference'))

    # {camionnette_id: {'nom': str, 'interventions': [interv]}} — ordre stable.
    par_camion = OrderedDict()
    tech_ids = set()
    for interv in qs.order_by('date_prevue', 'id'):
        cid = interv.camionnette_id
        camion = getattr(interv, 'camionnette', None)
        nom = getattr(camion, 'nom', None) if camion else None
        entree = par_camion.setdefault(
            cid, {'nom': nom or f'#{cid}', 'interventions': []})
        entree['interventions'].append(interv)
        if interv.technicien_id:
            tech_ids.add(interv.technicien_id)

    # Noms des techniciens (un seul accès DB).
    User = get_user_model()
    users = {u.id: u for u in User.objects.filter(id__in=tech_ids)} \
        if tech_ids else {}

    def _nom_user(uid):
        if uid is None:
            return None
        user = users.get(uid)
        if user is None:
            return str(uid)
        getter = getattr(user, 'get_full_name', None)
        nom = ''
        if callable(getter):
            nom = (getter() or '').strip()
        return nom or getattr(user, 'username', str(uid))

    # Jours d'indisponibilité par camionnette (FG302) recoupant la fenêtre.
    indispo_jours = _camionnette_indispo_jours(
        company, list(par_camion), debut, fin)

    camionnettes = []
    total_interventions = 0
    total_jours_sur = 0
    for cid, entree in par_camion.items():
        intervs = entree['interventions']
        total_interventions += len(intervs)
        jours_indispo = indispo_jours.get(cid, set())

        # Charge journalière : compte des interventions par jour.
        par_jour = OrderedDict()
        for interv in intervs:
            jour = interv.date_prevue
            par_jour[jour] = par_jour.get(jour, 0) + 1

        # Réunit les jours « avec interventions » et les jours « indisponibles »
        # (pour qu'un jour 100 % absent reste visible, count=0).
        jours = set(par_jour) | jours_indispo
        charge = []
        for jour in sorted(jours):
            count = par_jour.get(jour, 0)
            indisponible = jour in jours_indispo
            cap = 0 if indisponible else capacite_jour
            sur_reservation = count > cap
            if sur_reservation:
                total_jours_sur += 1
            charge.append({
                'date': jour.isoformat(),
                'count': count,
                'indisponible': indisponible,
                'sur_reservation': bool(sur_reservation),
            })

        interventions_out = [{
            'id': interv.id,
            'date': interv.date_prevue.isoformat(),
            'chantier_id': interv.installation_id,
            'chantier_reference': getattr(
                getattr(interv, 'installation', None), 'reference', '') or '',
            'type_intervention': interv.type_intervention,
            'statut': interv.statut,
            'technicien_id': interv.technicien_id,
            'technicien_nom': _nom_user(interv.technicien_id),
        } for interv in sorted(
            intervs, key=lambda iv: (iv.date_prevue, iv.id))]

        camionnettes.append({
            'camionnette_id': cid,
            'nom': entree['nom'],
            'interventions': interventions_out,
            'charge': charge,
            'total_interventions': len(intervs),
            'jours_sur_reservation': sum(
                1 for c in charge if c['sur_reservation']),
        })

    camionnettes.sort(key=lambda c: (c['nom'].lower(), c['camionnette_id']))

    base['camionnettes'] = camionnettes
    base['totaux'] = {
        'nb_camionnettes': len(camionnettes),
        'nb_interventions': total_interventions,
        'nb_jours_sur_reservation': total_jours_sur,
    }
    return base


def _camionnette_indispo_jours(company, camion_ids, debut, fin):
    """FG303 — pour un lot de camionnettes, l'ensemble des JOURS de la fenêtre
    [debut, fin] inclusive où chacune est marquée indisponible (FG302
    ``IndisponibiliteRessource`` de cible camionnette). Renvoie
    {camionnette_id: set(date)}. Lecture seule, scopée société. Une
    indisponibilité [d, f] est tronquée à la fenêtre demandée."""
    import datetime
    from .models import IndisponibiliteRessource

    out = {}
    if not camion_ids or debut is None or fin is None or fin < debut:
        return out

    rows = (IndisponibiliteRessource.objects
            .filter(company=company)
            .filter(camionnette_id__in=list(camion_ids))
            .filter(date_debut__lte=fin, date_fin__gte=debut)
            .values_list('camionnette_id', 'date_debut', 'date_fin'))
    un = datetime.timedelta(days=1)
    for cid, d_debut, d_fin in rows:
        # Tronque l'indisponibilité à la fenêtre demandée (bornes inclusives).
        jour = max(d_debut, debut)
        borne = min(d_fin, fin)
        jours = out.setdefault(cid, set())
        while jour <= borne:
            jours.add(jour)
            jour += un
    return out


def chantier_card(chantier_id, company):
    """S8 — fiche-carte LECTURE SEULE d'un chantier (Installation) pour le
    partage dans la messagerie. Scopée société : None si le chantier n'appartient
    pas à la société. Format {label, subtitle, url}."""
    from .models import Installation
    chantier = (Installation.objects.filter(pk=chantier_id, company=company)
                .select_related('client').first())
    if chantier is None:
        return None
    parts = []
    try:
        parts.append(chantier.get_statut_display())
    except Exception:  # pragma: no cover - défensif
        logging.getLogger(__name__).warning("installations.chantier_card : exception ignorée", exc_info=True)
        pass
    client = getattr(chantier, 'client', None)
    if client is not None:
        parts.append(str(client))
    if getattr(chantier, 'site_ville', None):
        parts.append(chantier.site_ville)
    return {
        'label': f'Chantier {chantier.reference}',
        'subtitle': ' · '.join(p for p in parts if p),
        # CHT7 — `/installations/<id>` est un 404 réel : la fiche chantier vit
        # sur `/chantiers` (InstallationsPage.jsx:343 lit `?id=`).
        'url': f'/chantiers?id={chantier.pk}',
    }


def sous_traitant_attestations_manquantes(sous_traitant, a_la_date=None):
    """FG307 — liste des pièces obligatoires expirées/manquantes d'un
    sous-traitant à une date (aujourd'hui par défaut). Lecture seule.

    Une pièce OBLIGATOIRE invalide (expirée) compte ; une attestation absente
    n'est PAS énumérée ici (on ne devine pas le référentiel exigé), mais
    ``sous_traitant_affectable`` ci-dessous traite l'absence totale comme un
    blocage explicite côté appelant. Renvoie une liste de dicts
    {type_piece, date_expiration}."""
    manquantes = []
    # DC34 — `sous_traitant` est un stock.Fournisseur(type='service') ; ses
    # attestations sont accessibles via le related_name `installations_*`.
    for att in sous_traitant.installations_attestations.all():
        if att.obligatoire and not att.est_valide(a_la_date):
            manquantes.append({
                'type_piece': att.type_piece,
                'date_expiration': att.date_expiration,
            })
    return manquantes


def sous_traitant_affectable(sous_traitant, a_la_date=None):
    """FG307 — vrai si le sous-traitant peut être affecté à une date : actif ET
    aucune pièce obligatoire expirée. Lecture seule, point d'entrée cross-app
    (le planning/l'affectation lisent ce sélecteur plutôt que la table
    d'attestations directement).

    DC34 — le drapeau ``actif`` vit désormais sur le profil sous-traitant
    (``stock.SousTraitantProfile``) porté par le Fournisseur ; on le lit à
    travers le sélecteur stock (jamais d'import de apps.stock.models)."""
    from apps.stock.selectors import sous_traitant_est_actif
    if not sous_traitant_est_actif(sous_traitant):
        return False
    return not sous_traitant_attestations_manquantes(sous_traitant, a_la_date)


def sous_traitant_scorecard(sous_traitant):
    """FG308 — scorecard cumulée d'un sous-traitant : moyenne de chaque axe
    (qualité / délai / sécurité) et note globale sur toutes ses évaluations.
    Lecture seule, point d'entrée cross-app. Renvoie un dict (None si aucune
    évaluation)."""
    from django.db.models import Avg
    # DC34 — `sous_traitant` est un stock.Fournisseur(type='service') ; ses
    # évaluations sont accessibles via le related_name `installations_*`.
    agg = sous_traitant.installations_evaluations.aggregate(
        qualite=Avg('note_qualite'),
        delai=Avg('note_delai'),
        securite=Avg('note_securite'),
    )
    nb = sous_traitant.installations_evaluations.count()
    if nb == 0:
        return {
            'nb_evaluations': 0,
            'note_qualite': None,
            'note_delai': None,
            'note_securite': None,
            'note_globale': None,
        }

    def _r(v):
        return round(v, 2) if v is not None else None

    moyennes = [agg['qualite'], agg['delai'], agg['securite']]
    valides = [m for m in moyennes if m is not None]
    globale = round(sum(valides) / len(valides), 2) if valides else None
    return {
        'nb_evaluations': nb,
        'note_qualite': _r(agg['qualite']),
        'note_delai': _r(agg['delai']),
        'note_securite': _r(agg['securite']),
        'note_globale': globale,
    }


def rfq_comparatif(rfq):
    """FG311 — comparatif des offres d'une RFQ : nombre d'offres, offre la moins
    chère, offre la plus rapide (délai), offre retenue. Lecture seule, point
    d'entrée cross-app. Montants INTERNES. Renvoie un dict."""
    offres = list(rfq.offres.all())
    if not offres:
        return {
            'nb_offres': 0,
            'moins_chere_id': None,
            'plus_rapide_id': None,
            'retenue_id': None,
        }
    moins_chere = min(offres, key=lambda o: o.montant_ht)
    avec_delai = [o for o in offres if o.delai_jours is not None]
    plus_rapide = min(avec_delai, key=lambda o: o.delai_jours) if (
        avec_delai) else None
    retenue = next((o for o in offres if o.retenue), None)
    return {
        'nb_offres': len(offres),
        'moins_chere_id': moins_chere.id,
        'plus_rapide_id': plus_rapide.id if plus_rapide else None,
        'retenue_id': retenue.id if retenue else None,
    }


def bcf_montant_achat(company, bcf_id):
    """FG312 — total d'achat HT d'un bon de commande fournisseur scopé société
    (0 si introuvable). Lu via ``apps.get_model`` — aucune arête d'import vers
    ``stock`` au chargement. Montant INTERNE."""
    from decimal import Decimal
    from django.apps import apps as django_apps
    model = django_apps.get_model('achats', 'BonCommandeFournisseur')
    bcf = model.objects.filter(id=bcf_id, company=company).first()
    if bcf is None:
        return Decimal('0')
    return _dec(bcf.total_achat)


def seuil_approbation_bcf_actif(company):
    """FG312 — le seuil d'approbation BCF actif d'une société (ou None). Lecture
    seule."""
    from .models import SeuilApprobationBCF
    return (SeuilApprobationBCF.objects
            .filter(company=company, actif=True)
            .order_by('-date_creation')
            .first())


def palier_requis_bcf(company, montant):
    """FG312 — palier requis (responsable/admin) pour approuver un BCF de
    ``montant`` selon le seuil actif. Sans seuil configuré, le défaut est
    « admin » (prudence : tout achat exige le palier le plus haut). Lecture
    seule."""
    from .models_approbation_bcf import PALIER_ADMIN
    seuil = seuil_approbation_bcf_actif(company)
    if seuil is None:
        return PALIER_ADMIN
    return seuil.palier_requis(montant)


def bcf_approbation_valide(company, bcf_id, montant):
    """YPROC4 — l'ENVOI d'un BCF est-il autorisé côté approbation FG312 ?

    Sans seuil ``SeuilApprobationBCF`` actif configuré pour la société :
    ``True`` (compatibilité totale — le workflow d'approbation n'existe pas
    pour cette société, comportement historique inchangé).

    Avec un seuil actif : exige une ``ApprobationBCF`` existante pour ce BCF,
    au palier requis par le montant ACTUEL (``palier_requis_bcf``), ET dont le
    ``montant_approuve`` couvre au moins ce montant actuel — une hausse du
    total du BCF depuis l'approbation invalide celle-ci (cohérent avec la
    ré-approbation XPUR18). Lecture seule, jamais d'écriture ici."""
    from decimal import Decimal
    from .models_approbation_bcf import (
        PALIER_ADMIN, PALIER_RESPONSABLE, ApprobationBCF,
    )

    seuil = seuil_approbation_bcf_actif(company)
    if seuil is None:
        return True

    montant = montant or Decimal('0')
    palier_requis = seuil.palier_requis(montant)
    approbation = (ApprobationBCF.objects
                   .filter(company=company, bcf_id=bcf_id)
                   .order_by('-date_approbation')
                   .first())
    if approbation is None:
        return False
    # AAPV48 — un palier SUPÉRIEUR OU ÉGAL au requis reste valide.
    rang = {PALIER_RESPONSABLE: 0, PALIER_ADMIN: 1}
    if rang.get(approbation.palier, -1) < rang.get(palier_requis, 0):
        return False
    if (approbation.montant_approuve or Decimal('0')) < montant:
        return False
    return True


def palier_manquant_bcf_detail(company, montant):
    """YPROC4 — libellé FR du palier requis pour le message de refus 400
    quand ``bcf_approbation_valide`` est faux (jamais utilisé pour bloquer
    directement — seulement pour le message)."""
    from .models_approbation_bcf import PALIER_CHOICES
    palier = palier_requis_bcf(company, montant)
    libelles = dict(PALIER_CHOICES)
    return libelles.get(palier, palier)


def controle_budgetaire_commande(company, montant, *, projet_id=None,
                                 categorie='materiel'):
    """FG313 — contrôle budgétaire AVANT de valider une commande : un montant
    d'achat prévu tient-il dans le budget restant du programme ?

    Compare ``montant`` au reste de la catégorie (``materiel`` par défaut) du
    ``BudgetProjet`` du programme (engagé déjà déduit), et au reste total. Sans
    budget configuré pour le programme, on n'a pas de référence : ``controle =
    'non_configure'`` (l'appelant décide — on ne bloque pas faute de budget).
    Lecture seule, import-linter safe. Montants INTERNES. Renvoie un dict plat."""
    from decimal import Decimal
    from .models import BudgetProjet

    montant = _dec(montant)
    if not projet_id:
        return {
            'controle': 'non_configure',
            'depasse': False,
            'reste_categorie': None,
            'reste_total': None,
            'montant': float(montant),
        }
    budget = (BudgetProjet.objects
              .filter(company=company, projet_id=projet_id)
              .select_related('projet')
              .first())
    if budget is None:
        return {
            'controle': 'non_configure',
            'depasse': False,
            'reste_categorie': None,
            'reste_total': None,
            'montant': float(montant),
        }
    synthese = budget_projet_synthese(budget)
    budget_cat = Decimal(str(synthese['budget'].get(categorie, 0)))
    engage_cat = Decimal(str(synthese['engage'].get(categorie, 0)))
    reste_cat = budget_cat - engage_cat
    reste_total = Decimal(str(synthese['budget']['total'])) - Decimal(
        str(synthese['engage']['total']))
    depasse = montant > reste_cat
    return {
        'controle': 'ok' if not depasse else 'depassement',
        'depasse': depasse,
        'categorie': categorie,
        'reste_categorie': float(reste_cat),
        'reste_total': float(reste_total),
        'montant': float(montant),
    }


def landed_cost_dossier(dossier):
    """FG316 — coût de revient débarqué (landed cost) d'un dossier d'import.

    Répartit le TOTAL des frais (``FraisImport``) sur les lignes de SKU
    (``LandedCostLigne``) AU PRORATA de leur valeur FOB, puis renvoie, par ligne,
    la quote-part de frais, le coût débarqué total et le coût débarqué unitaire.
    Montants INTERNES — jamais client-facing. Lecture seule, import-linter safe.
    Renvoie un dict {total_fob, total_frais, total_landed, lignes:[...]}."""
    from decimal import Decimal

    lignes = list(dossier.landed_lignes.all())
    total_frais = sum((f.montant for f in dossier.frais.all()), Decimal('0'))
    total_fob = sum((ln.valeur_fob for ln in lignes), Decimal('0'))

    details = []
    total_landed = Decimal('0')
    for ln in lignes:
        if total_fob > 0:
            quote_part = (total_frais * ln.valeur_fob / total_fob).quantize(
                Decimal('0.01'))
        else:
            quote_part = Decimal('0')
        landed_total = (ln.valeur_fob or Decimal('0')) + quote_part
        q = ln.quantite or Decimal('0')
        landed_unitaire = (
            (landed_total / q).quantize(Decimal('0.01'))
            if q else Decimal('0'))
        total_landed += landed_total
        details.append({
            'ligne_id': ln.id,
            'produit_id': ln.produit_id,
            'designation': ln.designation,
            'quantite': float(q),
            'valeur_fob': float(ln.valeur_fob or Decimal('0')),
            'quote_part_frais': float(quote_part),
            'cout_debarque_total': float(landed_total),
            'cout_debarque_unitaire': float(landed_unitaire),
        })
    return {
        'dossier_id': dossier.id,
        'total_fob': float(total_fob),
        'total_frais': float(total_frais),
        'total_landed': float(total_landed),
        'lignes': details,
    }


def prix_convenu_fournisseur(company, produit_id, *, fournisseur_id=None,
                             a_la_date=None):
    """FG318 — prix convenu d'un produit auprès d'un fournisseur À UNE DATE,
    d'après les contrats de prix EN VIGUEUR (actif + période couvrante). Si
    plusieurs contrats matchent, on prend la plus haute version. Lecture seule,
    montants INTERNES. Renvoie un dict (prix None si aucun accord en vigueur)."""
    from .models import ContratPrixLigne

    qs = (ContratPrixLigne.objects
          .filter(contrat__company=company, produit_id=produit_id)
          .select_related('contrat'))
    if fournisseur_id:
        qs = qs.filter(contrat__fournisseur_id=fournisseur_id)
    candidates = [
        ln for ln in qs if ln.contrat.est_en_vigueur(a_la_date)
    ]
    if not candidates:
        return {
            'produit_id': produit_id,
            'prix_convenu': None,
            'remise_pct': None,
            'contrat_id': None,
            'version': None,
        }
    meilleur = max(candidates, key=lambda ln: ln.contrat.version)
    return {
        'produit_id': produit_id,
        'prix_convenu': float(meilleur.prix_convenu),
        'remise_pct': (
            float(meilleur.remise_pct)
            if meilleur.remise_pct is not None else None),
        'contrat_id': meilleur.contrat_id,
        'version': meilleur.contrat.version,
    }


def _bin_respecte_capacite(bin_loc, produit_id, quantite):
    """ZSTK9 - le casier respecte-t-il la capacite/compatibilite de sa
    categorie de stockage pour CETTE quantite entrante ? Sans categorie posee
    sur le casier, toujours True (comportement historique inchange)."""
    cat = getattr(bin_loc, 'categorie', None)
    if cat is None:
        return True
    from django.db.models import Sum
    from .models import BinAffectation
    existantes = BinAffectation.objects.filter(bin=bin_loc)
    if not cat.melange_autorise:
        autre_produit = existantes.exclude(produit_id=produit_id).exists()
        if autre_produit:
            return False
    if cat.qte_max is not None:
        deja = existantes.filter(produit_id=produit_id).aggregate(
            total=Sum('quantite'))['total'] or 0
        if deja + (quantite or 0) > cat.qte_max:
            return False
    return True


def _bin_cible_regle(company, produit_id, emplacement_id=None):
    """ZSTK9 - casier cible depuis la premiere `RegleRangement` ACTIVE
    applicable (par priorite croissante), ou None sans regle. Une regle par
    `produit` prime sur une regle par `categorie_produit` de meme priorite
    (ordre naturel de la requete : produit d'abord)."""
    from .models_storage_rules import RegleRangement
    qs = RegleRangement.objects.filter(
        company=company, actif=True, bin_cible__archived=False)
    if emplacement_id:
        qs = qs.filter(bin_cible__emplacement_id=emplacement_id)
    par_produit = qs.filter(produit_id=produit_id).select_related(
        'bin_cible').order_by('priorite', 'id').first()
    if par_produit is not None:
        return par_produit.bin_cible

    produit = None
    try:
        from apps.stock.selectors import get_produit_scoped
        produit = get_produit_scoped(company, produit_id)
    except Exception:  # pragma: no cover - defensif
        logging.getLogger(__name__).warning("installations._bin_cible_regle : exception ignorée", exc_info=True)
        produit = None
    categorie_nom = (
        getattr(produit.categorie, 'nom', None)
        if produit is not None and produit.categorie_id else None)
    if not categorie_nom:
        return None
    par_categorie = qs.filter(
        categorie_produit__iexact=categorie_nom).select_related(
        'bin_cible').order_by('priorite', 'id').first()
    return par_categorie.bin_cible if par_categorie is not None else None


def suggerer_bin_putaway(company, produit_id, emplacement_id=None,
                         quantite=0):
    """FG320/ZSTK9 - casier suggere pour ranger un produit recu.

    Priorite 0 (ZSTK9) : une `RegleRangement` ACTIVE applicable (par produit
    ou categorie produit, priorite croissante) dont le casier respecte sa
    capacite/compatibilite (`CategorieStockage`) pour la quantite entrante.
    Priorite 1 : un casier deja affecte a ce produit (FG319 BinAffectation),
    le plus rempli d'abord (sous la meme garde de capacite). Priorite 2 : le
    premier casier non archive de l'emplacement, par ordre de parcours, dont
    la capacite n'est pas depassee. Sans regle ni categorie posee nulle part,
    le comportement reste BYTE-IDENTIQUE a l'historique (FG320)."""
    from .models import BinLocation, BinAffectation

    regle_bin = _bin_cible_regle(company, produit_id, emplacement_id)
    if regle_bin is not None and _bin_respecte_capacite(
            regle_bin, produit_id, quantite):
        return regle_bin

    aff_qs = BinAffectation.objects.filter(
        company=company, produit_id=produit_id, bin__archived=False)
    if emplacement_id:
        aff_qs = aff_qs.filter(bin__emplacement_id=emplacement_id)
    for aff in aff_qs.select_related('bin').order_by('-quantite'):
        if _bin_respecte_capacite(aff.bin, produit_id, quantite):
            return aff.bin

    bin_qs = BinLocation.objects.filter(company=company, archived=False)
    if emplacement_id:
        bin_qs = bin_qs.filter(emplacement_id=emplacement_id)
    for candidate in bin_qs.order_by('ordre', 'code'):
        if _bin_respecte_capacite(candidate, produit_id, quantite):
            return candidate
    return None


def proposer_reapprovisionnement(company, quantites_actuelles=None):
    """FG326 - propositions de reapprovisionnement multi-depots.

    Pour chaque regle active dont le stock courant de l'emplacement cible passe
    sous `seuil_min`, propose un transfert depuis `emplacement_source` pour
    remonter a `seuil_max`. `quantites_actuelles` est un dict optionnel
    {regle_id: quantite} fourni par l'appelant ; a defaut, on lit le stock total
    du produit via stock.selectors (proxy consultatif). Couche de PROPOSITION :
    n'execute aucun mouvement.
    """
    from .models import RegleReappro
    from apps.stock import selectors as stock_selectors
    quantites_actuelles = quantites_actuelles or {}
    regles = RegleReappro.objects.filter(
        company=company, active=True,
    ).select_related('produit', 'emplacement_cible', 'emplacement_source')
    propositions = []
    for regle in regles:
        if regle.id in quantites_actuelles:
            actuel = quantites_actuelles[regle.id]
        else:
            produit = stock_selectors.get_produit_scoped(
                company, regle.produit_id)
            actuel = getattr(produit, 'quantite_stock', 0) or 0
        if actuel < regle.seuil_min:
            a_transferer = max(regle.seuil_max - actuel, 0)
            if a_transferer > 0:
                propositions.append({
                    'regle_id': regle.id,
                    'produit_id': regle.produit_id,
                    'produit_nom': getattr(regle.produit, 'nom', None),
                    'emplacement_cible_id': regle.emplacement_cible_id,
                    'emplacement_source_id': regle.emplacement_source_id,
                    'quantite_actuelle': actuel,
                    'seuil_min': regle.seuil_min,
                    'seuil_max': regle.seuil_max,
                    'quantite_proposee': a_transferer,
                })
    return propositions


def _haversine_km(lat1, lng1, lat2, lng2):
    """Distance approximative (km) entre deux points GPS (formule de Haversine)."""
    from math import radians, sin, cos, asin, sqrt
    lat1, lng1, lat2, lng2 = map(
        lambda v: radians(float(v)), (lat1, lng1, lat2, lng2))
    dlat = lat2 - lat1
    dlng = lng2 - lng1
    a = sin(dlat / 2) ** 2 + cos(lat1) * cos(lat2) * sin(dlng / 2) ** 2
    return 2 * 6371.0 * asin(sqrt(a))


def optimiser_tournee_livraison(company, jour, depart_lat=None,
                                depart_lng=None):
    """FG332 - ordonne les livraisons d'un jour par proximite (tournee).

    Recupere les livraisons planifiees/en transit de `jour`, lit la position GPS
    du SITE de chaque chantier, et les ordonne par plus proche voisin a partir
    d'un point de depart (le depot, si fourni, sinon la premiere livraison
    geolocalisee). Les livraisons sans GPS sont listees a la fin (non
    ordonnables). Lecture seule, consultative - n'execute aucune livraison.
    """
    from .models import Livraison
    qs = Livraison.objects.filter(
        company=company, date_prevue=jour,
        statut__in=[Livraison.Statut.PLANIFIEE, Livraison.Statut.EN_TRANSIT],
    ).select_related('installation')

    geolocalisees = []
    sans_gps = []
    for liv in qs:
        inst = liv.installation
        lat = getattr(inst, 'gps_lat', None)
        lng = getattr(inst, 'gps_lng', None)
        item = {
            'livraison_id': liv.id,
            'reference': liv.reference,
            'installation_id': liv.installation_id,
            'gps_lat': float(lat) if lat is not None else None,
            'gps_lng': float(lng) if lng is not None else None,
        }
        if lat is not None and lng is not None:
            geolocalisees.append(item)
        else:
            sans_gps.append(item)

    ordre = []
    restantes = list(geolocalisees)
    if restantes:
        if depart_lat is not None and depart_lng is not None:
            cur_lat, cur_lng = float(depart_lat), float(depart_lng)
        else:
            premiere = restantes.pop(0)
            premiere['ordre'] = 1
            ordre.append(premiere)
            cur_lat, cur_lng = premiere['gps_lat'], premiere['gps_lng']
        while restantes:
            prochain = min(restantes, key=lambda it: _haversine_km(
                cur_lat, cur_lng, it['gps_lat'], it['gps_lng']))
            prochain['ordre'] = len(ordre) + 1
            ordre.append(prochain)
            restantes.remove(prochain)
            cur_lat, cur_lng = prochain['gps_lat'], prochain['gps_lng']

    for item in sans_gps:
        item['ordre'] = None

    return {
        'jour': str(jour),
        'tournee': ordre,
        'sans_gps': sans_gps,
        'total': len(ordre) + len(sans_gps),
    }


def emplacement_a_decrementer_livraison(livraison):
    """FG333 - quel emplacement decrementer pour une livraison.

    En mode `depot`, c'est le depot de la livraison (le materiel y transite et
    en sort). En mode `direct_site`, le materiel est livre DIRECTEMENT sur site
    par le fournisseur sans passer par le depot : aucun emplacement a
    decrementer (retourne None). La decrementation reelle reste pilotee par le
    module stock ; ce helper lui indique la cible.
    """
    from .models import Livraison
    if livraison.mode_acheminement == Livraison.ModeAcheminement.DIRECT_SITE:
        return None
    return livraison.depot


# ── XKB1 — boîte d'approbations centralisée (lecture cross-app) ──────────────

def demandes_achat_en_attente(company):
    """XKB1 — réquisitions d'achat (FG310) SOUMISES d'une société (QuerySet).

    Sélecteur company-wide LECTURE SEULE utilisé par l'agrégateur
    d'approbations cross-app (``apps/reporting``). « En attente » = statut
    ``SOUMISE`` (seul statut approuvable, cf. ``DemandeAchatViewSet.approuver``).

    AUD312 — les demandes portant un plan d'approbation NTP2P2 encore en
    cours (au moins une ``EtapeApprobationAchat`` ``en_attente``) sont EXCLUES :
    elles ne se décident que par « approuver-etape », étape par étape. Les
    lister ici proposait une décision en un coup que le service refuse
    désormais — et faisait perdre le nombre d'approbations exigé ainsi que la
    séparation des tâches.
    """
    from .models import DemandeAchat, EtapeApprobationAchat
    return (DemandeAchat.objects
            .filter(company=company, statut=DemandeAchat.Statut.SOUMISE)
            .exclude(etapes_approbation__statut=(
                EtapeApprobationAchat.Statut.EN_ATTENTE))
            .select_related('chantier', 'programme')
            .order_by('date_besoin', 'id'))


def demandes_achat_soumises_depuis(company, seuil_date):
    """NTP2P30 — TOUTES les ``DemandeAchat`` SOUMISE (approbation directe OU
    plan d'approbation NTP2P2 en cours — contrairement à
    ``demandes_achat_en_attente``, XKB1, qui exclut volontairement les
    secondes) dont la dernière modification remonte à ``seuil_date`` ou
    avant. Point d'entrée cross-app SANCTIONNÉ pour le wizard de clôture de
    fin de mois achats (``stock.selectors.checklist_cloture_achats``) : lit
    ICI, jamais un import direct de ``installations.models`` depuis
    ``stock``. LECTURE SEULE."""
    from .models import DemandeAchat
    return list(
        DemandeAchat.objects.filter(
            company=company, statut=DemandeAchat.Statut.SOUMISE,
            updated_at__date__lte=seuil_date,
        ).select_related('chantier', 'programme').order_by('updated_at'))


# ── XSTK22 — suivi de livraison côté client (portail FG228) ─────────────────

def livraisons_client_portail(company, client_id):
    """XSTK22 — livraisons SCOPÉES à un client (celles de SES chantiers),
    au format PLAT attendu par le portail : date prévue, statut, numéro de
    suivi, articles (désignation/quantité SEULEMENT), et un lien de
    téléchargement de la preuve de livraison (FG330) une fois livrée.

    N'expose JAMAIS ``cout_transport`` ni un prix d'achat — c'est le contrat
    de ce sélecteur (testé). Lecture seule, scopée société ET client (jamais
    les livraisons d'un autre client)."""
    from .models import Livraison

    qs = (Livraison.objects
          .filter(company=company, installation__client_id=client_id)
          .select_related('installation')
          .prefetch_related('lignes', 'preuve')
          .order_by('-date_prevue', '-date_creation'))

    out = []
    for liv in qs:
        preuve = getattr(liv, 'preuve', None)
        out.append({
            'id': liv.id,
            'reference': liv.reference,
            'chantier_id': liv.installation_id,
            'date_prevue': liv.date_prevue,
            'statut': liv.statut,
            'statut_display': liv.get_statut_display(),
            'numero_suivi': liv.numero_suivi,
            'articles': [
                {'designation': ligne.designation
                 or (ligne.produit.nom if ligne.produit_id else ''),
                 'quantite': ligne.quantite}
                for ligne in liv.lignes.all()
            ],
            'pod_disponible': preuve is not None,
            # AUD301 — ce lien pointait vers l'endpoint INTERNE
            # `/installations/preuves-livraison/<id>/` (`PreuveLivraisonViewSet`,
            # `IsAnyRole`), dont `authentication.permissions` exclut
            # explicitement `portee != 'interne'` : un compte
            # `portee=portail_client` obtenait 403 à CHAQUE clic sur « Voir la
            # preuve de livraison », depuis l'introduction de la fonctionnalité
            # — et même en interne, la réponse était du JSON brut (la photo = un
            # id d'Attachment), pas un document consultable. Le lien pointe
            # désormais vers la route PORTAIL, scopée au client connecté.
            'pod_url': (
                f'/api/django/portail/mes-livraisons/{liv.id}/preuve/'
                if preuve is not None else None),
        })
    return out


def preuve_livraison_client_portail(company, client_id, livraison_id):
    """AUD301 — la preuve de livraison (FG330) d'UNE livraison, scopée au
    client du compte portail connecté. ``None`` si la livraison n'est pas la
    sienne, n'existe pas, ou n'a pas encore de preuve.

    Renvoie un document CONSULTABLE (et non le JSON brut du serializer
    interne) : nom du signataire, tracé de signature, horodatage, position
    GPS, note, et l'ID de la pièce jointe photo — que la vue portail sert
    elle-même en flux (l'endpoint générique `records/attachments/<id>/download/`
    est `IsAnyRole`, donc fermé aux comptes portail).

    N'expose JAMAIS ``cout_transport`` ni un prix d'achat — même contrat
    client-safe que ``livraisons_client_portail``."""
    from .models import Livraison

    if client_id is None or livraison_id is None:
        return None
    liv = (Livraison.objects
           .filter(company=company, id=livraison_id,
                   installation__client_id=client_id)
           .select_related('preuve', 'preuve__photo')
           .first())
    if liv is None:
        return None
    preuve = getattr(liv, 'preuve', None)
    if preuve is None:
        return None
    photo = preuve.photo
    return {
        'livraison_id': liv.id,
        'livraison_reference': liv.reference,
        'signataire_nom': preuve.signataire_nom or None,
        'signature_image': preuve.signature_data or None,
        'horodatage': preuve.horodatage,
        'note': preuve.note or None,
        'gps_lat': preuve.gps_lat,
        'gps_lng': preuve.gps_lng,
        'photo_attachment_id': photo.id if photo is not None else None,
        'photo_url': (
            f'/api/django/portail/mes-livraisons/{liv.id}/preuve-photo/'
            if photo is not None else None),
    }


# ── XMFG15 — Analyse d'écarts par ordre + tableau de bord atelier ────────────
# Coût composants PRÉVU (BOM/lignes × cout_achat_courant) vs CONSOMMÉ réel
# (mouvements XMFG1 SORTIE + rebuts XMFG11 REBUT rattachés à la référence de
# l'ordre), temps prévu vs réel (XMFG14 `totaux_temps_ordre`). RESPONSABLE/
# ADMIN uniquement (coûts d'achat) — la permission est vérifiée côté vue.

def analyse_ecarts_ordre(ordre):
    """XMFG15 — analyse prévu-vs-réel d'un ordre d'assemblage : coût composants
    (prévu = BOM/lignes valorisées au coût d'achat courant ; réel = mouvements
    SORTIE + REBUT rattachés à ``ordre.reference``) et temps (XMFG14). Renvoie
    un dict PLAT :
      ``cout``: {prevu, reel, ecart, ecart_pct}
      ``temps``: {prevu, reel, ecart, complet} (minutes — XMFG14, `None` si
        aucune durée attendue n'est renseignée)
      ``rebut``: {quantite, cout} (partie du coût réel imputable au rebut)
    Lecture seule, ne mute rien."""
    from decimal import Decimal
    from apps.stock.selectors import mouvements_par_reference
    from .services import cout_prevu_assemblage, totaux_temps_ordre

    cout_prevu = cout_prevu_assemblage(ordre)

    cout_reel = Decimal('0')
    cout_rebut = Decimal('0')
    qte_rebut = 0
    for mvt in mouvements_par_reference(ordre.company, ordre.reference):
        prix = getattr(mvt.produit, 'prix_achat', None) or Decimal('0')
        montant = Decimal(str(mvt.quantite)) * Decimal(str(prix))
        if mvt.type_mouvement == 'sortie':
            cout_reel += montant
        elif mvt.type_mouvement == 'rebut':
            cout_reel += montant
            cout_rebut += montant
            qte_rebut += mvt.quantite

    ecart_cout = cout_reel - cout_prevu
    ecart_pct = (float(ecart_cout / cout_prevu * 100)
                 if cout_prevu else (0.0 if cout_reel == 0 else None))

    temps = totaux_temps_ordre(ordre)
    temps_prevu = temps['prevu']
    temps_ecart = (
        temps['reel'] - temps_prevu if temps_prevu is not None else None)

    return {
        'ordre_id': ordre.id,
        'reference': ordre.reference,
        'cout': {
            'prevu': float(cout_prevu),
            'reel': float(cout_reel),
            'ecart': float(ecart_cout),
            'ecart_pct': ecart_pct,
        },
        'temps': {
            'prevu': temps_prevu,
            'reel': temps['reel'],
            'ecart': temps_ecart,
            'complet': temps['complet'],
        },
        'rebut': {
            'quantite': qte_rebut,
            'cout': float(cout_rebut),
        },
    }


def panneau_atelier(company, *, date_debut=None, date_fin=None):
    """XMFG15 — panneau « Atelier » : ordres en retard (date_prevue dépassée,
    non terminés/annulés), en cours, terminés sur la période, taux de rebut
    (quantité rebutée / quantité totale consommée+rebutée sur les ordres
    terminés de la période), écart moyen (%) de coût sur les ordres terminés
    de la période. Filtrable par période (``date_creation`` pour les ordres
    en cours, ``date_terminaison`` pour les terminés). Lecture seule, scopée
    société."""
    from datetime import date as _date
    from .models import OrdreAssemblage

    today = _date.today()

    en_retard = list(OrdreAssemblage.objects.filter(
        company=company, statut=OrdreAssemblage.Statut.PLANIFIE,
        date_prevue__lt=today).select_related('kit'))
    en_cours = list(OrdreAssemblage.objects.filter(
        company=company, statut=OrdreAssemblage.Statut.EN_COURS)
        .select_related('kit'))

    termines_qs = OrdreAssemblage.objects.filter(
        company=company, statut=OrdreAssemblage.Statut.TERMINE)
    if date_debut is not None:
        termines_qs = termines_qs.filter(date_terminaison__date__gte=date_debut)
    if date_fin is not None:
        termines_qs = termines_qs.filter(date_terminaison__date__lte=date_fin)
    termines = list(termines_qs.select_related('kit'))

    qte_rebut_totale = 0
    qte_consomme_totale = 0
    ecarts_pct = []
    for ordre in termines:
        analyse = analyse_ecarts_ordre(ordre)
        qte_rebut_totale += analyse['rebut']['quantite']
        cout_prevu = analyse['cout']['prevu']
        if cout_prevu:
            qte_consomme_totale += 1  # comptage d'ordres, pas de quantité brute
        if analyse['cout']['ecart_pct'] is not None:
            ecarts_pct.append(analyse['cout']['ecart_pct'])

    taux_rebut = (
        qte_rebut_totale / max(len(termines), 1) if termines else 0.0)
    ecart_moyen_pct = (
        sum(ecarts_pct) / len(ecarts_pct) if ecarts_pct else 0.0)

    def _card(ordre):
        return {
            'id': ordre.id, 'reference': ordre.reference,
            'kit_id': ordre.kit_id,
            'kit_nom': getattr(ordre.kit, 'nom', None),
            'date_prevue': ordre.date_prevue,
            'statut': ordre.statut,
        }

    return {
        'debut': date_debut, 'fin': date_fin,
        'en_retard': [_card(o) for o in en_retard],
        'en_cours': [_card(o) for o in en_cours],
        'termines': [_card(o) for o in termines],
        'totaux': {
            'nb_en_retard': len(en_retard),
            'nb_en_cours': len(en_cours),
            'nb_termines': len(termines),
            'taux_rebut_moyen': round(taux_rebut, 2),
            'ecart_cout_moyen_pct': round(ecart_moyen_pct, 2),
        },
    }


# ── XFSM5 — Fenêtres de RDV promises + taux de ponctualité ───────────────────

def taux_ponctualite(company, *, debut=None, fin=None, technicien_id=None):
    """XFSM5 — KPI « taux d'arrivée à l'heure » : proportion des interventions
    ARRIVÉES (`arrivee_site_le` renseigné) dont `arrivee_dans_fenetre` est
    True, parmi celles où une fenêtre était promise et où l'arrivée a eu
    lieu. Filtrable par période (`arrivee_site_le`) et par technicien.
    Lecture seule via `apps.installations.selectors` (jamais d'import de
    models depuis `reporting`). Renvoie un dict PLAT
    {nb_mesurees, nb_a_lheure, taux_pct} — `taux_pct` est None si aucune
    intervention mesurable (jamais de division par zéro)."""
    from .models import Intervention

    qs = Intervention.objects.filter(
        company=company, arrivee_site_le__isnull=False,
        arrivee_dans_fenetre__isnull=False)
    if debut is not None:
        qs = qs.filter(arrivee_site_le__date__gte=debut)
    if fin is not None:
        qs = qs.filter(arrivee_site_le__date__lte=fin)
    if technicien_id is not None:
        qs = qs.filter(technicien_id=technicien_id)

    nb_mesurees = qs.count()
    nb_a_lheure = qs.filter(arrivee_dans_fenetre=True).count()
    taux_pct = (
        round(nb_a_lheure / nb_mesurees * 100, 2) if nb_mesurees else None)
    return {
        'nb_mesurees': nb_mesurees,
        'nb_a_lheure': nb_a_lheure,
        'taux_pct': taux_pct,
    }


# ── XFSM2 — Assistant de planification : créneau + technicien suggérés ──────
# Combine les ingrédients déjà existants (plan de charge FG299, conflits
# FG300, indisponibilités FG302, jours ouvrés, GPS chantier + haversine) SANS
# RIEN muter : pure lecture, propositions classées.

def _techniciens_eligibles(company):
    """Techniciens éligibles : utilisateurs de la société déjà affectés à au
    moins une intervention (même bassin que FG299/FG301) — évite de proposer
    un compte admin/commercial jamais affecté sur le terrain."""
    from django.contrib.auth import get_user_model
    from .models import Intervention
    User = get_user_model()
    ids = set(Intervention.objects.filter(
        company=company, technicien_id__isnull=False)
        .values_list('technicien_id', flat=True).distinct())
    if not ids:
        return list(User.objects.filter(company=company))
    return list(User.objects.filter(company=company, id__in=ids))


def suggerer_creneau(company, *, chantier_id, type_intervention, duree_jours=1,
                     date_cible=None, n=3):
    """XFSM2 — les N (défaut 3) meilleures propositions de créneau + technicien
    pour un chantier/type/durée donnés, classées par :
      1. pas de conflit (FG300 : le technicien n'a AUCUNE intervention prévue
         ce jour) ni d'indisponibilité (FG302) ;
      2. charge la plus faible (nb d'interventions déjà planifiées, FG299) ;
      3. distance au site la plus courte depuis les interventions DÉJÀ
         planifiées du technicien ce jour-là (0 si aucune — dépôt inconnu).
    Fenêtre de recherche : 14 jours ouvrés à partir de ``date_cible`` (défaut
    aujourd'hui). Lecture seule, NE MUTE RIEN, scopée société. Renvoie
    ``{propositions: [{technicien_id, nom, date, score...}], chantier_id}``.
    APRF41 — calcul partagé avec la replanification en masse
    (`planification_lot.suggerer_creneaux_lot`) : mêmes propositions."""
    import datetime
    from .planification_lot import contexte_planification, duree_valide, propositions_chantier

    chantier = installation_scoped(company, chantier_id)
    if chantier is None:
        return {'chantier_id': chantier_id, 'propositions': []}

    if date_cible is None:
        date_cible = datetime.date.today()

    techniciens = _techniciens_eligibles(company)
    if not techniciens:
        return {'chantier_id': chantier_id, 'propositions': []}

    duree_jours = duree_valide(duree_jours)
    ctx = contexte_planification(company, techniciens, date_cible, duree_jours)
    return {
        'chantier_id': chantier_id,
        'propositions': propositions_chantier(chantier, ctx, date_cible, duree_jours, n),
    }


# ── XFSM7 — lien public « technicien en route » ──────────────────────────────
# Vitesse moyenne par défaut (km/h) pour l'ETA indicative — pas de service
# externe, juste une estimation de trajet urbain/interurbain marocain.
VITESSE_MOYENNE_KMH_DEFAUT = 40


def intervention_public_payload(interv):
    """XFSM7 — payload public (read-only, tokenisé) du suivi de visite : statut
    courant, nom (+ avatar si disponible) du technicien, fenêtre promise
    (XFSM5), et ETA estimée UNIQUEMENT si l'intervention est « En route » et
    qu'une position de départ + le GPS du chantier sont connus (distance
    haversine / vitesse moyenne paramétrable). Aucune donnée interne (jamais de
    coûts, jamais de position GPS live — voir XFSM23)."""
    from .field_services import haversine_km
    from .models import Intervention

    inst = interv.installation
    technicien = interv.technicien
    technicien_nom = None
    technicien_avatar_url = None
    if technicien is not None:
        # APDF41 — page publique : jamais l'identifiant de connexion.
        from apps.parametres.selectors import nom_intervenant
        technicien_nom = nom_intervenant(technicien, interv.company) or None
        avatar_key = getattr(technicien, 'avatar_key', '')
        if avatar_key:
            from authentication.avatars import presign_avatar
            technicien_avatar_url = presign_avatar(avatar_key)

    eta_minutes = None
    distance_km = None
    if (interv.statut == Intervention.Statut.EN_ROUTE
            and interv.depart_gps_lat is not None
            and interv.depart_gps_lng is not None):
        distance_km = haversine_km(
            interv.depart_gps_lat, interv.depart_gps_lng,
            getattr(inst, 'gps_lat', None), getattr(inst, 'gps_lng', None))
        if distance_km is not None:
            vitesse = VITESSE_MOYENNE_KMH_DEFAUT
            eta_minutes = round((distance_km / vitesse) * 60) if vitesse else None

    return {
        'statut': interv.statut,
        'statut_display': interv.get_statut_display(),
        'technicien_nom': technicien_nom,
        'technicien_avatar_url': technicien_avatar_url,
        'fenetre_debut': interv.fenetre_debut.isoformat() if interv.fenetre_debut else None,
        'fenetre_fin': interv.fenetre_fin.isoformat() if interv.fenetre_fin else None,
        'date_prevue': interv.date_prevue.isoformat() if interv.date_prevue else None,
        'distance_km': distance_km,
        'eta_minutes': eta_minutes,
        'site_ville': getattr(inst, 'site_ville', None),
    }


# ── ZFSM2 — lien public tokenisé du compte-rendu signé ───────────────────────
def intervention_rapport_public_payload(interv, request=None):
    """ZFSM2 — payload public (read-only, tokenisé) du compte-rendu signé :
    mêmes données que le PDF F19 (photos avant/après, réserves, matériel
    consommé SANS prix d'achat ni marge, signature), plus un lien de
    téléchargement du PDF. Aucune donnée interne."""
    from . import intervention_pdf

    inst = interv.installation
    return {
        'statut': interv.statut,
        'statut_display': interv.get_statut_display(),
        'type_intervention_display': interv.get_type_intervention_display(),
        'chantier_reference': getattr(inst, 'reference', None),
        'site_ville': getattr(inst, 'site_ville', None),
        'date_realisee': (
            interv.date_realisee.isoformat() if interv.date_realisee else None),
        'equipe': intervention_pdf._equipe_payload(interv),
        # APDF38 — URL tokenisées (route publique), plus le téléchargement
        # authentifié de ``records``.
        'photos': intervention_pdf._photos_payload(
            interv, public_token=interv.lien_rapport_token, request=request),
        'serials': intervention_pdf._serials_payload(interv),
        'consommation': intervention_pdf._consommation_payload(interv),
        'reserves': intervention_pdf._reserves_payload(interv),
        'signataire_nom': interv.signataire_nom or None,
        'signe_le': interv.signe_le.isoformat() if interv.signe_le else None,
        # AFAC94 — lien client ABSOLU (même constructeur que les photos).
        'pdf_url': intervention_pdf._public_url(
            f'/api/django/public/installations/intervention-rapport/'
            f'{interv.lien_rapport_token}/pdf/', request),
    }


# ── XFSM10 — astreinte / rotation après-heures ────────────────────────────────
def technicien_astreinte(company, dt):
    """XFSM10 — technicien d'astreinte couvrant l'instant ``dt`` (datetime
    aware) pour ``company``, ou None si aucune astreinte ne couvre ce moment.
    Lecture seule — consommable par d'autres apps (SAV pour le routage des
    urgences hors heures, paie pour la prime d'astreinte)."""
    from .models import Astreinte
    if company is None or dt is None:
        return None
    a = (Astreinte.objects
         .filter(company=company, date_debut__lte=dt, date_fin__gt=dt)
         .select_related('technicien')
         .order_by('-date_debut')
         .first())
    return a.technicien if a else None


def astreintes_periode(company, date_debut, date_fin):
    """XFSM10 — astreintes de ``company`` chevauchant [date_debut, date_fin)
    (bornes datetime aware). Lecture seule — consommable par la paie pour la
    prime d'astreinte (jamais d'import de ``apps.paie.models`` ici)."""
    from .models import Astreinte
    if company is None:
        return Astreinte.objects.none()
    qs = Astreinte.objects.filter(company=company)
    if date_debut is not None:
        qs = qs.filter(date_fin__gt=date_debut)
    if date_fin is not None:
        qs = qs.filter(date_debut__lt=date_fin)
    return qs.select_related('technicien').order_by('date_debut')


# ── XFSM22 — durée & pièces suggérées par l'historique (heuristique) ────────
_TOP_N_PIECES_DEFAUT = 5
_MIN_HISTORIQUE = 3  # silencieux sous ce nombre d'interventions d'historique.


def _mediane(valeurs):
    vals = sorted(v for v in valeurs if v is not None)
    n = len(vals)
    if n == 0:
        return None
    milieu = n // 2
    if n % 2 == 1:
        return vals[milieu]
    return (vals[milieu - 1] + vals[milieu]) / 2


def suggestion_duree_intervention(company, type_intervention, technicien=None):
    """XFSM22 — durée suggérée (minutes) = médiane des durées réelles F15 des
    interventions TERMINÉES de même ``type_intervention``, sur le même
    technicien s'il a assez d'historique (≥ ``_MIN_HISTORIQUE``), sinon replié
    sur toute la société. Silencieux (None) sous le seuil d'historique — pur
    sélecteur lecture seule, aucune dépendance ML."""
    from .field_capture import crew_time
    from .models import Intervention

    def _durees(qs):
        durees = []
        for interv in qs:
            minutes = crew_time(interv)['duree_sur_site_min']
            if minutes is not None:
                durees.append(minutes)
        return durees

    base = Intervention.objects.filter(
        company=company, type_intervention=type_intervention,
        statut__in=(Intervention.Statut.TERMINEE, Intervention.Statut.VALIDEE))

    if technicien is not None:
        qs_tech = base.filter(technicien=technicien)
        durees_tech = _durees(qs_tech)
        if len(durees_tech) >= _MIN_HISTORIQUE:
            return {
                'duree_suggeree_min': _mediane(durees_tech),
                'echantillon': len(durees_tech),
                'portee': 'technicien',
            }

    durees_societe = _durees(base)
    if len(durees_societe) < _MIN_HISTORIQUE:
        return {
            'duree_suggeree_min': None,
            'echantillon': len(durees_societe),
            'portee': 'societe',
        }
    return {
        'duree_suggeree_min': _mediane(durees_societe),
        'echantillon': len(durees_societe),
        'portee': 'societe',
    }


def suggestion_pieces_intervention(
        company, type_intervention, type_installation=None, top_n=_TOP_N_PIECES_DEFAUT):
    """XFSM22 — top-N produits les plus consommés (F11) sur les interventions
    similaires (même ``type_intervention`` + ``type_installation`` du chantier
    si fourni), triés par quantité totale consommée décroissante. Silencieux
    ([]) sous le seuil d'historique — pur sélecteur lecture seule."""
    from .models import ConsommationLigne, Intervention

    interventions = Intervention.objects.filter(
        company=company, type_intervention=type_intervention,
        statut__in=(Intervention.Statut.TERMINEE, Intervention.Statut.VALIDEE))
    if type_installation:
        interventions = interventions.filter(
            installation__type_installation=type_installation)

    if interventions.count() < _MIN_HISTORIQUE:
        return []

    lignes = (ConsommationLigne.objects
              .filter(consommation__intervention__in=interventions)
              .exclude(produit__isnull=True)
              .values('produit_id', 'designation')
              .annotate(total=Sum('quantite_utilisee'))
              .order_by('-total'))
    return [
        {
            'produit_id': row['produit_id'],
            'designation': row['designation'],
            'quantite_totale': row['total'],
        }
        for row in lignes[:max(int(top_n or _TOP_N_PIECES_DEFAUT), 1)]
    ]


def consommations_appliquees_du_ticket(company, ticket_id):
    """ACSV101 — lignes F11 catalogue appliquées au stock des interventions NON
    annulées du ticket (bornées à ``company``) : entrée ``pieces`` de sa facture."""
    from types import SimpleNamespace
    from .models import ConsommationLigne
    lignes = (ConsommationLigne.objects
              .filter(company=company, consommation__intervention__ticket_id=ticket_id,
                      consommation__intervention__annulee=False,
                      stock_applique=True, produit__isnull=False,
                      quantite_utilisee__gt=0)
              .select_related('produit').order_by('pk'))
    return [SimpleNamespace(produit=li.produit, quantite=li.quantite_utilisee)
            for li in lignes]


def intervention_export_row(interv):
    """ZFSM7 — une ligne PLATE de l'export xlsx des interventions : chantier,
    client, ville, type, statut, priorité, dates, technicien, équipe, durée
    réelle (F15, `field_capture.crew_time`). SANS AUCUN coût interne ni marge
    (lecture seule, aucun champ `prix*`/`cout*`)."""
    from . import field_capture
    inst = interv.installation
    client_nom = ''
    if inst is not None and inst.client_id:
        client = inst.client
        client_nom = f'{getattr(client, "prenom", "") or ""} '.strip()
        client_nom = f'{client_nom} {getattr(client, "nom", "") or ""}'.strip()
    duree = field_capture.crew_time(interv).get('duree_sur_site_min')
    equipe_noms = ', '.join(
        u.username for u in interv.equipe.all()) if interv.pk else ''
    return [
        inst.reference if inst else '',
        client_nom,
        getattr(inst, 'site_ville', '') or '' if inst else '',
        interv.get_type_intervention_display(),
        interv.get_statut_display(),
        interv.get_priorite_display(),
        interv.date_prevue,
        interv.date_realisee,
        getattr(interv.technicien, 'username', '') or '',
        equipe_noms,
        duree if duree is not None else '',
    ]


# ── XMFG19 — Remplacement de masse d'un composant ───────────────────────────

def kits_utilisant_produit(company, produit_id):
    """XMFG19 — kits de pré-assemblage (FG328) de cette société utilisant ce
    produit dans leur nomenclature. Lecture seule, exposée à `stock` pour la
    préview du remplacement de masse. Renvoie une liste de dicts plats
    {kit_id, kit_nom, composant_id, quantite} — jamais d'instance exposée."""
    from .models import KitComposant
    out = []
    for c in (KitComposant.objects
              .filter(kit__company=company, produit_id=produit_id)
              .select_related('kit')
              .order_by('kit__nom', 'id')):
        out.append({
            'kit_id': c.kit_id,
            'kit_nom': c.kit.nom,
            'composant_id': c.id,
            'quantite': c.quantite,
        })
    return out


# ── VX214 — kinds d'EXÉCUTION pour « Ma file » (jamais une 2ᵉ boîte) ────────

def affectations_pour(user):
    """VX214 — items d'EXÉCUTION (installations) affectés à `user`, prêts pour
    l'union « Ma file » (``apps.records.views.ma_file``) — contrat commun
    ``{kind, title, due, link, urgency}``, MÊME forme que ``crm.selectors.
    ma_file_commercial_items`` (VX83). Lecture seule, scopée société +
    utilisateur ; jamais un import de ``notifications``/``records``.

    Trois familles :
      * chantiers ASSIGNÉS à ce technicien, encore actifs (statut canonique
        AVANT réception — ``RECEPTIONNE``/``CLOTURE`` exclus) — kind
        ``chantier_assigne`` ;
      * interventions DU JOUR (ou en retard) de ce technicien, pas encore
        terminées — kind ``intervention_du_jour`` ;
      * DA APPROUVÉES dont ce user est le demandeur, pas encore commandées
        (transition suivante = ``marquer_commandee``) — kind
        ``da_approuvee_a_commander``.
    """
    if user is None or not getattr(user, 'company_id', None):
        return []
    from .models import DemandeAchat, Installation, Intervention

    company = user.company
    today = None
    items = []

    actifs = [
        s for s in Installation.STATUT_ORDER
        if s not in (Installation.Statut.RECEPTIONNE, Installation.Statut.CLOTURE)
    ]
    chantiers = (Installation.objects
                 .filter(company=company, technicien_responsable=user,
                         statut__in=actifs)
                 .select_related('client')
                 .order_by('date_pose_prevue'))
    for inst in chantiers:
        if today is None:
            from django.utils import timezone
            today = timezone.localdate()
        due = inst.date_pose_prevue
        if due is None:
            urgency = 'today'
        elif due < today:
            urgency = 'overdue'
        elif due == today:
            urgency = 'today'
        else:
            urgency = 'upcoming'
        client_nom = getattr(inst.client, 'nom', '') or ''
        items.append({
            'kind': 'chantier_assigne',
            'title': f'Chantier {client_nom or ("#" + str(inst.id))} — '
                     f'{inst.get_statut_display()}',
            'due': due,
            'link': f'/chantiers?id={inst.id}',
            'urgency': urgency,
        })

    non_terminees = [
        s for s in Intervention.STATUT_ORDER
        if s not in (Intervention.Statut.TERMINEE, Intervention.Statut.VALIDEE)
    ]
    interventions = (Intervention.objects
                     .filter(company=company, technicien=user,
                             statut__in=non_terminees)
                     .select_related('installation', 'installation__client')
                     .order_by('date_prevue'))
    for interv in interventions:
        if today is None:
            from django.utils import timezone
            today = timezone.localdate()
        due = interv.date_prevue
        if due is None:
            urgency = 'today'
        elif due < today:
            urgency = 'overdue'
        elif due == today:
            urgency = 'today'
        else:
            urgency = 'upcoming'
        # Ne remonte QUE le jour même/en retard dans « Ma file » (une
        # intervention de la semaine prochaine n'a pas sa place dans la file
        # d'aujourd'hui — « Ma journée » F22 reste l'écran de planning complet).
        if urgency == 'upcoming':
            continue
        client_nom = getattr(getattr(interv, 'installation', None), 'client', None)
        client_nom = getattr(client_nom, 'nom', '') or ''
        items.append({
            'kind': 'intervention_du_jour',
            'title': f'Intervention {interv.get_type_intervention_display()} — '
                     f'{client_nom or ("chantier #" + str(interv.installation_id))}',
            'due': due,
            'link': f'/chantiers?id={interv.installation_id}' if interv.installation_id else None,
            'urgency': urgency,
        })

    das = (DemandeAchat.objects
           .filter(company=company, statut=DemandeAchat.Statut.APPROUVEE,
                   created_by=user)
           .order_by('date_decision'))
    for da in das:
        items.append({
            'kind': 'da_approuvee_a_commander',
            'title': f'Réquisition {da.reference} approuvée — à commander',
            'due': None,
            'link': f'/chantiers?id={da.chantier_id}' if da.chantier_id else None,
            'urgency': 'today',
        })

    return items


# ── PUB63/PUB73 — Photos de chantier exposées à la créathèque (adsengine) ────

def chantier_photos(company, chantier_id, *, phase=None):
    """PUB63/PUB73 — Photos (``records.Attachment`` images) d'un chantier
    (Installation), optionnellement filtrées par ``phase`` (avant/pendant/après).

    Point d'entrée cross-app LECTURE SEULE pour ``apps.adsengine`` (la
    créathèque n'importe jamais ``installations.models`` ; ``records`` est une
    app socle, import autorisé). Company-scopé. Renvoie un queryset
    ``Attachment`` (le plus récent d'abord, ordering du modèle)."""
    from django.contrib.contenttypes.models import ContentType

    from apps.records.models import Attachment

    from .models import Installation

    ct = ContentType.objects.get_for_model(Installation)
    qs = Attachment.objects.filter(
        company=company, content_type=ct, object_id=chantier_id,
        mime__startswith='image/')
    if phase:
        qs = qs.filter(phase=phase)
    return qs


def chantier_a_photos(company, chantier_id, *, phase=None):
    """PUB63 — Vrai si le chantier a au moins une photo (option : d'une phase
    donnée). Lecture seule, scopée société."""
    return chantier_photos(company, chantier_id, phase=phase).exists()


def chantier_photo(company, chantier_id, attachment_id):
    """PUB73 — Une photo précise (``records.Attachment`` image) d'un chantier,
    scopée société ET chantier (``None`` si l'attachment n'appartient pas à ce
    chantier / cette société). Point d'entrée cross-app LECTURE SEULE pour la
    créathèque (``apps.adsengine``)."""
    return chantier_photos(company, chantier_id).filter(pk=attachment_id).first()


def chantier_ville(company, chantier_id):
    """PUB63/PUB85 — Ville du site d'un chantier (Installation), ou ``None``.
    Lecture seule, scopée société — fait de localisation vérifié pour un brief
    témoignage ancré (« installation à Marrakech »)."""
    from .models import Installation

    chantier = (Installation.objects
                .filter(pk=chantier_id, company=company).first())
    if chantier is None:
        return None
    return (getattr(chantier, 'site_ville', '') or '').strip() or None


def nb_fiches_recette_instrument(company, outil_id):
    """ACHT73 — nombre de fiches de recette IEC 62446-1 de la société dont
    l'instrument est l'outil ``outil_id`` (``instrument_id`` entier, sans FK) ;
    lecture seule, lue par la garde de suppression de l'outil."""
    from .models import CommissioningRecord

    return CommissioningRecord.objects.filter(
        company=company, instrument_id=outil_id).count()


def chantier_client_id(company, chantier_id):
    """AACQ5 — id du client propriétaire d'un chantier (``Installation.client``),
    ou ``None`` (chantier inconnu, d'une autre société, ou sans client).
    Lecture seule, scopée société : permet à la créathèque de recouper un
    consentement avec le propriétaire réel d'une photo de chantier sans
    importer ``installations.models``."""
    from .models import Installation

    return (Installation.objects
            .filter(pk=chantier_id, company=company)
            .values_list('client_id', flat=True).first())


# ── NTPRT9 — Prochain jalon de chantier (tableau de bord portail client) ────

def prochain_jalon_client_portail(company, client_id):
    """NTPRT9 — Prochain jalon de chantier NON ATTEINT d'un client, pour la
    carte « Prochain jalon » du tableau de bord portail
    (``apps.portail.views_client``). ``None`` si le client n'a aucun chantier
    actif ou si tous ses jalons publiés sont déjà atteints — jamais un
    jalon fabriqué pour remplir la carte.

    Lit la timeline PORTAIL déjà synchronisée automatiquement (CHT11,
    ``apps.portail.selectors.jalons_du_chantier`` — jamais un import de
    ``apps.portail.models`` depuis installations, même patron que
    ``apps.installations.services.synchroniser_jalon_portail``), chantier le
    plus récent (non annulé) en premier."""
    from apps.portail.selectors import jalons_du_chantier

    from .models import Installation

    if company is None or not client_id:
        return None
    chantiers = (Installation.objects
                 .filter(company=company, client_id=client_id, annule=False)
                 .order_by('-date_creation')
                 .values_list('id', 'reference'))
    for chantier_id, reference in chantiers:
        jalon = jalons_du_chantier(company, chantier_id).filter(
            atteint=False).first()
        if jalon is not None:
            return {
                'chantier_id': chantier_id,
                'chantier_reference': reference,
                'libelle': jalon.libelle,
                'date_jalon': jalon.date_jalon,
            }
    return None


# ── NTPRT14 — « Mes chantiers » côté portail client (lecture seule) ────────

def chantiers_du_client_portail(company, client_id):
    """NTPRT14 — Chantiers (Installation) visibles par le client sur son
    portail « Mes chantiers », au format PLAT attendu par l'écran. AUCUNE
    donnée financière (BOM/prix exclus — le contrat de ce sélecteur, jamais
    étendu). Scopée société ET client (jamais les chantiers d'un autre
    client) ; les chantiers annulés n'ont rien à montrer au client."""
    from .models import Installation

    if company is None or not client_id:
        return []
    qs = (Installation.objects
          .filter(company=company, client_id=client_id, annule=False)
          .order_by('-date_creation'))
    return [{
        'id': c.id,
        'reference': c.reference,
        'statut': c.statut,
        'statut_display': c.get_statut_display(),
        'site_ville': c.site_ville,
        'date_creation': c.date_creation,
    } for c in qs]


def chantier_du_client_portail_obj(company, client_id, chantier_id):
    """NTPRT14 — UN chantier (objet ORM) du client, ou ``None``. Le triplet
    (société, client, id) est exigé : un chantier d'un autre client — ou
    d'une autre société — est INTROUVABLE, jamais « trouvé puis refusé ».
    ADOC126 — un chantier ANNULÉ l'est aussi (même périmètre que la liste
    ``chantiers_du_client_portail`` : absent de la liste ⇒ 404 partout)."""
    from .models import Installation

    if company is None or not client_id or not chantier_id:
        return None
    return Installation.objects.filter(
        company=company, client_id=client_id, pk=chantier_id,
        annule=False).first()


def reception_chantier(company, chantier_id):
    """CIQ629 — bloc ``reception`` du contrat ``recette_ci.json`` d'un
    chantier de la société (provisoire, définitive, date prévue,
    définitive possible), ou ``None`` hors société. Lu par la partie D2
    (dernier jalon, libération de la retenue) ; lecture seule."""
    from .models import Installation
    if company is None or not chantier_id:
        return None
    chantier = Installation.objects.filter(
        company=company, pk=chantier_id).first()
    if chantier is None:
        return None
    from .services import reception_contrat
    return reception_contrat(chantier)


#: CIQ631 — libellés des essais imprimés au PV C&I (liste blanche).
_ESSAIS_PV_CI = (
    ('doc_dossier_ok', 'Dossier technique'),
    ('doc_schema_ok', 'Schémas'),
    ('doc_datasheets_ok', 'Fiches techniques'),
    ('visuel_structure_ok', 'Inspection de la structure'),
    ('visuel_cablage_ok', 'Inspection du câblage'),
    ('visuel_terre_ok', 'Inspection de la mise à la terre'),
    ('continuite_terre_ok', 'Continuité de terre'),
    ('polarite_ok', 'Polarité'),
    ('isolement_ok', "Résistance d'isolement"),
    ('performance_ok', 'Vérification de performance'),
    ('securite_coupure_ok', 'Coupure de sécurité'),
    ('securite_signalisation_ok', 'Signalisation'),
)


def pv_recette_ci(chantier):
    """CIQ631 — résumé LISTE BLANCHE de la recette et des réserves OUVERTES
    d'un chantier industriel pour le PV : {date, resultat, pr, pr_libelle,
    essais: [{libelle, ok}], reserves: [{description, date_echeance,
    responsable}]}. ``None`` hors chantier industriel. Jamais l'instrument,
    le technicien, un prix ni ``prix_achat``."""
    from .models import CommissioningRecord, Installation
    if (chantier.type_installation
            != Installation.TypeInstallation.INDUSTRIEL):
        return None
    from .services import LIBELLE_PR, pr_mesure_recette, reserves_ouvertes
    record = CommissioningRecord.objects.filter(installation=chantier).first()
    recette = None
    if record is not None:
        recette = {
            'date': record.date_essai,
            'resultat': record.get_resultat_display(),
            'pr': pr_mesure_recette(record),
            'pr_libelle': LIBELLE_PR,
            'essais': [{'libelle': libelle, 'ok': getattr(record, champ)}
                       for champ, libelle in _ESSAIS_PV_CI],
        }
    return {
        'recette': recette,
        'reserves': [{'description': r.description or '',
                      'date_echeance': r.date_echeance,
                      'responsable': r.responsable or ''}
                     for r in reserves_ouvertes(chantier)],
    }


def recette_pompage_portail(company, client_id, chantier_id):
    """AGR612 — la recette POMPAGE d'UN chantier du client, réduite au
    sous-objet ``vue_portail`` du contrat ``recette_pompage.json`` (lecture
    seule). ``None`` si le chantier n'est pas celui du client (triplet
    société/client/id exigé) ou s'il n'a pas de fiche. Jamais l'instrument,
    le technicien, un prix ni ``prix_achat``."""
    chantier = chantier_du_client_portail_obj(company, client_id, chantier_id)
    if chantier is None:
        return None
    from .models import RecettePompage
    recette = RecettePompage.objects.filter(installation=chantier).first()
    if recette is None:
        return None
    from .services import vue_portail_recette_pompage
    return vue_portail_recette_pompage(recette)


def recette_ci_portail(company, client_id, chantier_id):
    """CIQ635 — la recette C&I d'UN chantier du client, réduite au
    sous-objet ``vue_portail`` du contrat ``recette_ci.json`` (lecture
    seule) : {date, resultat, pr, pr_libelle, reserves_ouvertes, dates de
    réception}. ``None`` si le chantier n'est pas celui du client (triplet
    société/client/id exigé) ou s'il n'a pas de fiche. Jamais l'instrument,
    le technicien, un prix ni ``prix_achat``."""
    chantier = chantier_du_client_portail_obj(company, client_id, chantier_id)
    if chantier is None:
        return None
    from .models import CommissioningRecord
    record = CommissioningRecord.objects.filter(
        installation=chantier).first()
    if record is None:
        return None
    from .services import (
        LIBELLE_PR, pr_mesure_recette, reception_contrat, reserves_ouvertes,
    )
    reception = reception_contrat(chantier)
    return {
        'date': (record.date_essai.isoformat()
                 if record.date_essai else None),
        'resultat': record.resultat,
        'pr': pr_mesure_recette(record),
        'pr_libelle': LIBELLE_PR,
        'reserves_ouvertes': [
            {'description': r.description or '',
             'date_echeance': (r.date_echeance.isoformat()
                               if r.date_echeance else None)}
            for r in reserves_ouvertes(chantier)],
        'date_reception_provisoire': reception['date_reception_provisoire'],
        'date_reception_definitive': reception['date_reception_definitive'],
    }


def photos_chantier_client_portail(company, client_id, chantier_id, *, phase=None):
    """NTPRT14 — Photos (``records.Attachment``) d'UN chantier du client, au
    format PLAT attendu par la galerie portail avant/pendant/après. Réutilise
    ``chantier_photos`` (PUB63/PUB73, déjà le contrat client-safe : jamais un
    champ financier) APRÈS avoir vérifié que le chantier appartient bien au
    client — une liste vide si ce n'est pas le cas, jamais les photos d'un
    autre client."""
    chantier = chantier_du_client_portail_obj(company, client_id, chantier_id)
    if chantier is None:
        return []
    return [{
        'id': p.id,
        'phase': p.phase or None,
        'filename': p.filename,
        'created_at': p.created_at,
        'url': (f'/api/django/portail/mes-chantiers/{chantier_id}/photo/'
                f'{p.id}/'),
    } for p in chantier_photos(company, chantier_id, phase=phase)]


def photo_chantier_client_portail(company, client_id, chantier_id, attachment_id):
    """NTPRT14 — UNE photo (``records.Attachment``) d'un chantier du client,
    ou ``None``. Garde exigée AVANT de relayer les octets (voir
    ``apps.portail.views_client.MesChantiersPortailViewSet.photo``) — même
    patron que ``preuve_livraison_client_portail``/``chantier_photo``."""
    chantier = chantier_du_client_portail_obj(company, client_id, chantier_id)
    if chantier is None:
        return None
    return chantier_photos(company, chantier_id).filter(
        pk=attachment_id).first()


def produits_recemment_demandes(company, user_id, *, limite=5):
    """NTP2P22 — ids des derniers produits demandés PAR CET employé.

    Frontière cross-app : ``stock`` (catalogue d'achat) lit l'historique de
    demandes PAR ICI, jamais en important ``installations.models``. Ordre :
    de la demande la plus récente à la plus ancienne, dédoublonné, borné à
    ``limite``. Liste vide si l'employé n'a jamais rien demandé.
    """
    from .models import DemandeAchatLigne

    if company is None or not user_id:
        return []
    lignes = (DemandeAchatLigne.objects
              .filter(demande__company=company,
                      demande__created_by_id=user_id,
                      produit__isnull=False)
              .order_by('-demande__date_creation', '-id')
              .values_list('produit_id', flat=True)[:limite * 10])
    vus, resultat = set(), []
    for produit_id in lignes:
        if produit_id in vus:
            continue
        vus.add(produit_id)
        resultat.append(produit_id)
        if len(resultat) >= limite:
            break
    return resultat


def chantiers_utilisant_produit(company, produit_id, limit=20, *, user=None):
    """STKCAT25 — les chantiers RÉCENTS qui consomment ce produit.

    Frontière cross-app : ``apps.stock`` (onglet « Utilisé dans » de la fiche
    produit) lit les chantiers PAR ICI — jamais un import de
    ``apps.installations.models`` depuis une autre app.

    LE LIEN EST RÉEL, PAS INVENTÉ. ``StockReservation`` (N14,
    ``models_chantier.py``) est la SEULE table qui relie un chantier à un SKU
    du catalogue : une ligne par (chantier, produit), semée à la création du
    chantier depuis la nomenclature GELÉE du devis
    (``services.seed_reservations``). On ne scanne PAS le JSON
    ``Installation.bom`` : c'est la même information, mais non requêtable sans
    parcourir toute la table — et la réservation est ce que le stock engage
    VRAIMENT. Conséquence assumée et documentée : un chantier dont une ligne de
    BOM pointait un produit invalide au moment du semis (donc sans réservation)
    n'apparaît pas ici.

    Les réservations LIBÉRÉES ou CONSOMMÉES comptent : la question posée est
    « ce produit a-t-il servi sur ce chantier ? », pas « l'engagement
    est-il encore ouvert ? » (ça, c'est l'onglet « Prévisionnel »).

    ``user`` (optionnel, mot-clé) rejoue la portée de
    ``InstallationViewSet.get_queryset`` —
    ``scope_queryset(..., ['technicien_responsable', 'created_by'])``. Sans
    ``user``, la lecture reste bornée à la SOCIÉTÉ (jamais globale).

    Renvoie une liste de dicts ``{id, reference, client_nom, statut, date}``,
    du plus récent au plus ancien, bornée à ``limit``. Aucun montant, aucun
    prix d'achat. Forme contractuelle :
    ``apps/stock/contract_samples/produit_utilise_dans.json``.
    """
    from core.scoping import scope_queryset

    from .models import Installation

    if company is None or not produit_id:
        return []
    try:
        limite = int(limit)
    except (TypeError, ValueError):
        limite = 0
    if limite <= 0:
        return []

    qs = Installation.objects.filter(
        company=company, reservations__produit_id=produit_id)
    if user is not None:
        qs = scope_queryset(
            qs, user, ['technicien_responsable', 'created_by'])
    qs = (qs.select_related('client').distinct()
            .order_by('-date_creation', '-id'))

    lignes = []
    for chantier in qs[:limite]:
        client = chantier.client
        lignes.append({
            'id': chantier.id,
            'reference': chantier.reference or '',
            'client_nom': (getattr(client, 'nom', '') or '') if client else '',
            'statut': chantier.statut or '',
            'date': (chantier.date_creation.date().isoformat()
                     if chantier.date_creation else ''),
        })
    return lignes


def quantites_nomenclature_chantier(installation, plafond=False):
    """ACHT8 (C-ACHT-007) — LA lecture unique des quantités de la nomenclature
    gelée d'un chantier : ``{produit_id: quantité entière}``.

    * source : ``Installation.bom`` (gelée à l'acceptation : option retenue
      × N villas, ``services._freeze_bom``) — jamais les lignes courantes du
      devis ; nomenclature vide et devis lié → repli sur le gel du devis ;
    * arrondi par ligne : HALF_UP (``services.lignes_bom_entieres``, celui de
      la réservation N14 et de la sortie de vente) ; ``plafond=True`` = arrondi
      au plafond (ERR54 : commande prudente du besoin matériel du stock).
    Lecture pure ; ``services._bom_quantities`` lui délègue. Lisible par une
    autre app (stock) sans importer les services installations."""
    from .services import _freeze_bom

    bom = installation.bom or []
    if not bom and getattr(installation, 'devis_id', None):
        bom = _freeze_bom(installation.devis)
    return _quantites_bom(bom, plafond=plafond)


def quantites_nomenclature_devis(devis, plafond=False):
    """ACHT23 — mêmes quantités que ``quantites_nomenclature_chantier`` mais
    lues sur le GEL d'un devis (option retenue × N villas, options non
    activées exclues — ``services._freeze_bom``), pour un geste qui part du
    devis (« Assembler à la commande »)."""
    from .services import _freeze_bom
    return _quantites_bom(_freeze_bom(devis), plafond=plafond)


def _quantites_bom(bom, plafond=False):
    """Cœur commun : ``{produit_id: quantité entière}`` d'une nomenclature
    gelée (HALF_UP par ligne, ou plafond ERR54)."""
    import math
    from decimal import Decimal, InvalidOperation
    from .services import lignes_bom_entieres

    besoins = {}
    if plafond:
        for ligne in bom:
            if not isinstance(ligne, dict) or not ligne.get('produit_id'):
                continue
            try:
                qte = math.ceil(Decimal(str(ligne.get('quantite') or 0)))
            except (InvalidOperation, TypeError, ValueError):
                continue
            if qte <= 0:
                continue
            pid = ligne['produit_id']
            besoins[pid] = besoins.get(pid, 0) + int(qte)
        return besoins
    for produit_id, _designation, qte in lignes_bom_entieres(bom):
        if not produit_id:
            continue
        besoins[produit_id] = besoins.get(produit_id, 0) + qte
    return besoins


# ── Revue chantier 26/10/2026 — approvisionnement par chantier ─────────────

def quantites_deja_sorties_chantier(installation, produit_ids):
    """``{produit_id: quantité entière déjà SORTIE}`` pour ce chantier — la
    source unique ``services.quantite_deja_sortie_chantier`` (vente soldée +
    consommation terrain F11), lisible par ``stock`` (besoin matériel) sans
    importer les services installations. Lecture seule.

    Revue chantier (F1) — s'y ajoute la sortie N14 de ``consume_reservations``
    au passage « Installé » (réservation ``consomme=True``), au montant
    RÉELLEMENT sorti (``_quantite_sortie_chantier`` : le manque CHT5 d'une
    consommation partielle reste un manque) : sans elle, un chantier installé
    réaffichait toute sa nomenclature en manque. ``quantite_deja_sortie_
    chantier`` reste inchangé (les écrivains de réservation en dépendent)."""
    from decimal import ROUND_HALF_UP, Decimal
    from .services import _quantite_sortie_chantier
    return {
        pid: int(Decimal(str(_quantite_sortie_chantier(installation, pid)))
                 .quantize(Decimal('1'), rounding=ROUND_HALF_UP))
        for pid in produit_ids if pid}


def _raisons_pret_a_poser(installation, lignes, nb_manques, besoins):
    """Raisons (phrases FR courtes) qui empêchent la pose ; vide = prêt.

    Matériel : un manque NET (seul un BCF envoyé le sécurise) ; planning :
    date de pose et technicien responsable ; dossier loi 82-21 : le verdict
    de ``compute_chantier_readiness`` (FG77/CIQ617 — non concerné = ok)."""
    from .services import compute_chantier_readiness
    raisons = []
    if not lignes:
        raisons.append('Nomenclature vide')
    if nb_manques:
        raisons.append(f'{nb_manques} article{"s" if nb_manques > 1 else ""} '
                       'en manque')
    if installation.date_pose_prevue is None:
        raisons.append('Date de pose non fixée')
    if getattr(installation, 'technicien_responsable_id', None) is None:
        raisons.append('Aucun technicien responsable')
    readiness = compute_chantier_readiness(installation, besoins=besoins)
    for check in readiness.get('checks', []):
        if check.get('cle') == 'dossier' and check.get('statut') == 'bloquant':
            raisons.append(f"Loi 82-21 : {check.get('detail', '')}".rstrip())
    return raisons


def approvisionnement_chantier(installation):
    """Revue chantier 26/10/2026 — UNE réponse par chantier : ce qui manque,
    ce qui est commandé, ce qui est arrivé (contrat
    ``contract_samples/chantier_approvisionnement.json``, clé par clé).

    * ``lignes`` : la nomenclature gelée (plafond ERR54) confrontée au stock
      par ``stock.services.compute_besoin_materiel`` — `manque` = max(requis
      − déjà sorti − disponible, 0) − en commande ENVOYÉE (un brouillon ne
      sécurise rien, il est servi dans `en_commande_brouillon`) ; `recu` =
      Σ ``quantite_recue`` des lignes BCF du chantier ; `serie_attendue` =
      catégorie hors ``TYPES_HORS_PARC`` du SAV ;
    * ``bons_commande`` : les BCF ``chantier_origine`` (achats.selectors) ;
    * ``demandes_achat`` / ``reservations`` : DA et réservations actives ;
    * ``resume`` : compteurs + verdict « prêt à poser » et ses raisons.
    AUCUN prix (D-ASTK-2). Lecture seule."""
    from apps.achats.selectors import bcf_du_chantier
    from apps.sav.selectors import types_equipement_hors_parc
    from apps.stock.services import compute_besoin_materiel
    from .models import DemandeAchat, StockReservation

    besoins = compute_besoin_materiel(installation)
    bons_commande = bcf_du_chantier(installation)
    recu = {}
    for bon in bons_commande:
        for ligne in bon['lignes']:
            pid = ligne['produit_id']
            if pid:
                recu[pid] = recu.get(pid, 0) + (ligne['quantite_recue'] or 0)
    hors_parc = types_equipement_hors_parc()

    lignes = []
    for b in besoins:
        produit = b['produit']
        categorie = getattr(produit, 'categorie', None)
        type_equipement = getattr(categorie, 'type_equipement', None)
        # Fournisseur proposé = celui que « Commander » retiendra (le moins
        # cher N17, sinon le fournisseur catalogue) — jamais son prix.
        if b.get('fournisseur_min_id'):
            fournisseur_id = b['fournisseur_min_id']
            fournisseur_nom = b.get('fournisseur_min_nom')
        else:
            fournisseur_id = b.get('fournisseur_id')
            fournisseur_nom = b.get('fournisseur_nom')
        lignes.append({
            'produit_id': b['produit_id'],
            'sku': b['sku'],
            'designation': b['designation'],
            'serie_attendue': type_equipement not in hors_parc,
            'requis': b['requis'],
            'deja_sorti': b.get('deja_sorti', 0),
            'reserve_chantier': b.get('reserve_chantier', 0),
            'stock_total': b.get('stock_total', 0),
            'reserve_autres': b.get('reserve_autres', 0),
            'disponible': b['disponible'],
            'en_commande_brouillon': b.get('en_commande_brouillon', 0),
            'en_commande_envoye': b.get('en_commande', 0),
            'recu': recu.get(b['produit_id'], 0),
            'manque': b['manque'],
            'fournisseur_id': fournisseur_id,
            'fournisseur_nom': fournisseur_nom,
        })

    statuts_da = dict(DemandeAchat.Statut.choices)
    demandes_achat = []
    for da in (DemandeAchat.objects
               .filter(company_id=installation.company_id,
                       chantier_id=installation.pk)
               .prefetch_related('lignes').order_by('pk')):
        demandes_achat.append({
            'id': da.pk,
            'reference': da.reference,
            'objet': da.objet,
            'statut': da.statut,
            'statut_display': statuts_da.get(da.statut, da.statut),
            'bon_commande_id': da.bon_commande_id,
            'nb_lignes': len(da.lignes.all()),
        })

    reservations = [
        {'produit_id': r.produit_id,
         'designation': r.produit.nom if r.produit_id else '',
         'quantite': r.quantite,
         'statut': 'active'}
        for r in (StockReservation.objects
                  .filter(company_id=installation.company_id,
                          installation_id=installation.pk,
                          active=True, consomme=False)
                  .select_related('produit').order_by('pk'))
    ]

    nb_manques = sum(1 for li in lignes if li['manque'] > 0)
    raisons = _raisons_pret_a_poser(installation, lignes, nb_manques, besoins)
    return {
        'installation': installation.pk,
        'reference': installation.reference,
        'statut': installation.statut,
        'resume': {
            'nb_lignes': len(lignes),
            'nb_manques': nb_manques,
            'nb_en_commande': sum(
                1 for li in lignes if li['en_commande_envoye'] > 0),
            'nb_recues': sum(1 for li in lignes if li['recu'] > 0),
            'pret_a_poser': not raisons,
            'raisons': raisons,
        },
        'lignes': lignes,
        'bons_commande': bons_commande,
        'demandes_achat': demandes_achat,
        'reservations': reservations,
    }


# ── Revue chantier 26/10/2026 — séries attendues vs relevées (terrain) ──────
#: Libellés courts (singulier, pluriel) par type de catégorie, pour
#: l'avertissement « Séries manquantes : 8 panneaux, 1 onduleur ».
_LIBELLES_TYPE_SERIE = {
    'panneau': ('panneau', 'panneaux'),
    'onduleur': ('onduleur', 'onduleurs'),
    'batterie': ('batterie', 'batteries'),
    'pompe': ('pompe', 'pompes'),
    'variateur': ('variateur', 'variateurs'),
    'compteur': ('compteur', 'compteurs'),
}


def produits_porteurs_de_serie(installation):
    """``[(produit, quantité attendue)]`` — produits de la nomenclature gelée
    (``quantites_nomenclature_chantier``) qui entreront au parc SAV, donc
    PORTENT un n° de série (catégorie hors
    ``sav.selectors.types_equipement_hors_parc`` ; une catégorie non typée
    entre, comme au balayage du parc). Ordre de la nomenclature."""
    from apps.sav.selectors import types_equipement_hors_parc
    from apps.stock.selectors import get_produit_scoped
    if installation is None:
        return []
    hors_parc = types_equipement_hors_parc()
    out = []
    for produit_id, qte in quantites_nomenclature_chantier(
            installation).items():
        produit = get_produit_scoped(installation.company, produit_id)
        if produit is None or qte <= 0:
            continue
        categorie = getattr(produit, 'categorie', None)
        if getattr(categorie, 'type_equipement', None) in hors_parc:
            continue
        out.append((produit, int(qte)))
    return out


def produit_par_designation(porteurs, designation):
    """Le produit porteur de série dont le NOM égale ``designation`` (casse
    ignorée), seulement s'il est UNIQUE ; sinon ``None`` (jamais deviné)."""
    cible = (designation or '').strip().lower()
    if not cible:
        return None
    trouves = [p for p, _q in porteurs
               if (getattr(p, 'nom', '') or '').strip().lower() == cible]
    return trouves[0] if len(trouves) == 1 else None


def serials_attendus_intervention(intervention):
    """Contrat ``contract_samples/intervention_serials_attendus.json`` —
    par produit porteur de série de la nomenclature gelée du chantier :
    attendu (quantité), relevé (séries d'intervention ``ComponentSerial`` non
    vides de TOUTES les interventions du chantier + équipements du parc déjà
    sériés, dédoublonnés par n° casse ignorée), manquant, séries. Un relevé
    sans ``produit`` dont la désignation désigne un seul produit porteur
    compte pour ce produit (même règle que la poussée au parc). Aucun prix.
    Lecture pure, bornée à la société de l'intervention."""
    from apps.sav.selectors import equipements_series_du_chantier
    from .models import ComponentSerial
    inst = getattr(intervention, 'installation', None)
    vide = {'intervention': intervention.pk,
            'installation': getattr(inst, 'pk', None),
            'complet': True, 'nb_attendus': 0, 'nb_releves': 0,
            'produits': []}
    if inst is None:
        return vide
    company = intervention.company
    porteurs = produits_porteurs_de_serie(inst)
    if not porteurs:
        return vide
    vus = set()
    par_produit = {}
    releves = (ComponentSerial.objects
               .filter(company=company, intervention__installation=inst)
               .exclude(numero_serie='').order_by('id'))
    for s in releves:
        numero = (s.numero_serie or '').strip()
        cle = numero.upper()
        if not numero or cle in vus:
            continue
        produit_id = s.produit_id
        if produit_id is None:
            match = produit_par_designation(porteurs, s.designation)
            produit_id = getattr(match, 'pk', None)
        if produit_id is None:
            continue
        vus.add(cle)
        par_produit.setdefault(produit_id, []).append({
            'id': s.pk, 'numero_serie': numero,
            'intervention': s.intervention_id, 'source': 'intervention'})
    for eq in equipements_series_du_chantier(company, inst.pk):
        numero = (eq['numero_serie'] or '').strip()
        cle = numero.upper()
        if not numero or cle in vus:
            continue
        vus.add(cle)
        par_produit.setdefault(eq['produit_id'], []).append({
            'id': eq['id'], 'numero_serie': numero,
            'intervention': None, 'source': 'parc'})
    produits = []
    nb_attendus = nb_releves = 0
    for produit, attendu in porteurs:
        series = par_produit.get(produit.pk, [])
        releve = len(series)
        nb_attendus += attendu
        nb_releves += min(releve, attendu)
        produits.append({
            'produit_id': produit.pk,
            'sku': produit.sku or '',
            'designation': produit.nom or '',
            'marque': produit.marque or '',
            'attendu': attendu,
            'releve': releve,
            'manquant': max(attendu - releve, 0),
            'series': series,
        })
    return {
        'intervention': intervention.pk,
        'installation': inst.pk,
        'complet': all(p['manquant'] == 0 for p in produits),
        'nb_attendus': nb_attendus,
        'nb_releves': nb_releves,
        'produits': produits,
    }


def avertissement_series_manquantes(intervention):
    """Phrase CONSULTATIVE « Séries manquantes : 8 panneaux, 1 onduleur »
    (jamais bloquante), ou ``None`` quand tout est relevé. Regroupe par type
    de catégorie ; un produit non typé est nommé par sa désignation."""
    from apps.stock.selectors import get_produit_scoped
    attendus = serials_attendus_intervention(intervention)
    morceaux = {}
    for p in attendus['produits']:
        if not p['manquant']:
            continue
        produit = get_produit_scoped(intervention.company, p['produit_id'])
        categorie = getattr(produit, 'categorie', None)
        type_eq = getattr(categorie, 'type_equipement', None)
        cle = type_eq if type_eq in _LIBELLES_TYPE_SERIE else p['designation']
        morceaux[cle] = morceaux.get(cle, 0) + p['manquant']
    if not morceaux:
        return None
    parts = []
    for cle, nombre in morceaux.items():
        sing, plur = _LIBELLES_TYPE_SERIE.get(cle, (cle, cle))
        parts.append(f"{nombre} {sing if nombre == 1 else plur}")
    return "Séries manquantes : " + ", ".join(parts)


# ── ACHT27 (C-ACHT-025) — portée de visibilité (Feature F), source unique ──
#: Champs propriétaires/assignés qui bornent la portée d'un rôle restreint.
CHAMPS_PORTEE_INTERVENTION = ['technicien', 'created_by']
CHAMPS_PORTEE_CHANTIER = ['technicien_responsable', 'created_by']


def scoper_interventions(qs, user):
    """Restreint ``qs`` (déjà borné à la société) aux interventions visibles
    par ``user`` — lu par ``InterventionViewSet.get_queryset`` ET par la
    synchro terrain (`field_sync`). Portée 'all' → inchangé."""
    from core.scoping import scope_queryset
    return scope_queryset(qs, user, CHAMPS_PORTEE_INTERVENTION)


def scoper_chantiers(qs, user):
    """Jumeau chantier de ``scoper_interventions`` (InstallationViewSet +
    synchro terrain)."""
    from core.scoping import scope_queryset
    return scope_queryset(qs, user, CHAMPS_PORTEE_CHANTIER)


def scoper_chantiers_etat(qs, user):
    """ACHT1427 — portée du lecteur de l'ÉTAT (Commercial) : la règle même de
    ses devis (``ventes/views/devis.py::DevisViewSet.get_queryset``) — les
    chantiers d'un devis créé dans sa portée, ou d'un devis / lead dont il est
    le responsable (``crm.selectors.lead_ids_du_responsable``). Portée 'all'
    (Commercial responsable, ASEC 19/11) → tous les chantiers de la société."""
    from django.db.models import Q
    from core.scoping import visible_user_ids
    visibles = visible_user_ids(user)
    if visibles is None:
        return qs
    from apps.crm.selectors import lead_ids_du_responsable
    leads = lead_ids_du_responsable(user)
    return qs.filter(
        Q(devis__created_by__in=visibles) | Q(devis__lead_id__in=leads)
        | Q(lead_id__in=leads))


def scoper_chantiers_du_technicien(qs, user):
    """Rejeu C7 — la portée de ``scoper_chantiers`` PLUS les chantiers où
    ``user`` est le technicien d'une intervention NON annulée de SA société :
    le technicien affecté coche la check-list de son chantier (en ligne et par
    la synchro terrain) sans en être le responsable. Rien d'autre ne
    s'élargit : un technicien non affecté ou d'une autre société reste dehors.
    Portée 'all' → inchangé."""
    from django.db.models import Exists, OuterRef, Q
    from core.scoping import visible_user_ids
    from .models import Intervention
    portee = scoper_chantiers(qs, user)
    if visible_user_ids(user) is None:
        return portee
    affecte = Intervention.objects.filter(
        installation=OuterRef('pk'), technicien=user,
        company_id=user.company_id, annulee=False)
    return qs.filter(Q(pk__in=portee.values('pk')) | Q(Exists(affecte)))


def interventions_visibles(user):
    """Interventions de la société de ``user`` visibles dans sa portée."""
    from .models import Intervention
    return scoper_interventions(
        Intervention.objects.filter(company=user.company), user)


def chantiers_visibles(user):
    """Chantiers de la société de ``user`` visibles dans sa portée."""
    from .models import Installation
    return scoper_chantiers(
        Installation.objects.filter(company=user.company), user)


def nb_series_attendues_chantiers(company, installations):
    """ACHT1414 — ``{installation_id: nombre de séries attendues | None}`` en
    LOT (``installations`` : objets avec ``bom`` et ``pk``) : même règle que
    ``serials_attendus_intervention`` (``nb_attendus`` = somme des quantités
    de la nomenclature gelée des produits porteurs de série, via
    ``_quantites_bom``), sans une requête par chantier.

    Requêtes : une pour les produits existants de la société, une par type
    d'équipement « hors parc » (nombre fixe). ``None`` sans nomenclature gelée
    sur le chantier (le repli sur le gel du devis demanderait une requête par
    chantier : le chiffre reste « à renseigner ») ou sans produit porteur.
    Écart connu : un produit ARCHIVÉ d'un type hors parc compte ici comme
    porteur (la lecture par produit le sait hors parc)."""
    from apps.sav.selectors import types_equipement_hors_parc
    from apps.stock.selectors import (produits_par_type_equipement,
                                      valid_produit_ids)
    quantites = {i.pk: _quantites_bom(i.bom or []) for i in installations
                 if i.bom}
    ids = {pid for q in quantites.values() for pid in q}
    existants = valid_produit_ids(company, ids) if ids else set()
    hors_parc = set()
    if existants:
        for type_equipement in types_equipement_hors_parc():
            hors_parc.update(
                p.pk for p in produits_par_type_equipement(
                    company, type_equipement, avec_prix=False))
    porteurs = existants - hors_parc
    out = {i.pk: None for i in installations}
    for inst_id, q in quantites.items():
        total = sum(int(n) for pid, n in q.items()
                    if pid in porteurs and n > 0)
        out[inst_id] = total or None
    return out
