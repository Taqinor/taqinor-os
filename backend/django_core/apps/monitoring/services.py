"""
Services monitoring — synchronisation des relevés + évaluation N52.

`sync_system` appelle le fournisseur configuré et stocke les relevés renvoyés
(source='auto'), de façon IDEMPOTENTE via `external_id`. No-op sûr quand aucun
fournisseur n'est configuré (renvoie 0 relevé importé).

`evaluate_underperformance` compare la production récente d'un système à son
attendu (config.expected_annual_kwh ; sans référence semée = « en attente de
référence », aucun drapeau — CIQ643). Sous le seuil société (MonitoringSettings), on ouvre (idempotent)
un drapeau ; et si la société a activé l'auto-ticket, on crée UN ticket SAV
préventif lié au drapeau — jamais deux pour un même drapeau ouvert. Repasse
au-dessus du seuil : on ferme le drapeau ouvert.

AUD522 — l'existence d'un relevé était vérifiée SANS borne de date : un
système dont le SEUL relevé date de plus d'un an (hors de la fenêtre récente
de 365 j que `actual` somme) était donc évalué comme une vraie production à
0 % chaque nuit, plutôt que reconnu comme une absence de DONNÉES récentes.
Le résultat porte désormais `data_status` ∈ {no_data_ever, stale_data,
evaluated} : seul `evaluated` déclenche un drapeau/ticket, les deux autres
sont des no-op tracés (le rapport O&M / le fleet dashboard peuvent afficher
« données manquantes » au lieu d'une fausse alarme production).
"""
import logging
from datetime import timedelta
from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.utils import timezone

from .models import (
    MonitoringConfig, MonitoringSettings, ProductionReading,
    ProductionWarranty, UnderperformanceFlag,
)
from .providers import _coerce_reading, get_provider

logger = logging.getLogger(__name__)

# CIQ643 — plus d'attendu inventé : sans ``expected_annual_kwh`` semé (recette
# FG278 ou étude du devis), aucune évaluation ni drapeau.
# Fenêtre (jours) de récence pour l'évaluation de performance.
RECENT_WINDOW_DAYS = 365


def get_or_create_config(installation):
    """Config de supervision d'un système (créée à défaut, provider 'noop')."""
    obj, _ = MonitoringConfig.objects.get_or_create(
        installation=installation,
        defaults={'company': installation.company})
    return obj


def seed_expected_annual_kwh(installation):
    """YSERV8 — sème ``expected_annual_kwh`` du config depuis l'étude/la recette.

    À la mise en service d'un chantier, raccorde la production attendue déjà
    calculée en amont : priorité au test de performance de réception FG278 (PR
    initial mesuré), sinon à la production annuelle de l'``etude_params`` du
    devis lié. Lectures cross-app via ``apps.ventes.selectors`` uniquement
    (jamais un import de ``ventes.models``).

    NE JAMAIS écraser une valeur déjà présente : on ne sème que si
    ``expected_annual_kwh`` est NULL (valeur manuelle ou déjà semée préservée).
    Renvoie le config (mis à jour ou inchangé). No-op si aucune source.
    """
    from apps.ventes import selectors as ventes_selectors

    config = get_or_create_config(installation)
    # Valeur déjà renseignée (manuelle ou semée) : on n'écrase jamais.
    if config.expected_annual_kwh is not None:
        return config

    expected = ventes_selectors.pr_initial_pour_chantier(installation.id)
    if expected is None:
        devis_id = getattr(installation, 'devis_id', None)
        if devis_id is not None:
            expected = ventes_selectors.production_attendue_pour_devis(devis_id)
    if expected is None:
        return config

    config.expected_annual_kwh = expected
    config.save(update_fields=['expected_annual_kwh'])
    return config


def sync_system(installation, *, user=None):
    """Synchronise les relevés d'un système via son fournisseur configuré.

    Renvoie (nb_importes, provider_key). No-op sûr (0) si aucun fournisseur
    actif/configuré. Idempotent : un relevé auto déjà présent (même
    external_id) n'est pas re-créé.
    """
    config = get_or_create_config(installation)
    provider = get_provider(config.provider)
    raw_readings = provider.fetch_recent(installation, config) or []
    imported = 0
    for raw in raw_readings:
        try:
            data = _coerce_reading(raw)
        except (ValueError, TypeError, InvalidOperation):
            continue
        if data['date'] is None:
            continue
        ext = data['external_id']
        if ext:
            exists = ProductionReading.objects.filter(
                installation=installation, source=ProductionReading.Source.AUTO,
                external_id=ext).exists()
            if exists:
                continue
        # AMON9 — même règle que la saisie (AMON1) : un relevé fournisseur qui
        # recouvre un relevé existant (manuel, CSV, auto) est écarté.
        from .selectors import releve_chevauchant
        if releve_chevauchant(installation, data['date'],
                              data['period_days']) is not None:
            continue
        ProductionReading.objects.create(
            company=installation.company, installation=installation,
            date=data['date'], period_days=data['period_days'],
            energy_kwh=Decimal(str(data['energy_kwh'])),
            source=ProductionReading.Source.AUTO, external_id=ext,
            created_by=user)
        imported += 1
    config.last_sync = timezone.now()
    config.save(update_fields=['last_sync'])
    return imported, config.provider


_NON_FOURNI = object()


def premiers_releves(installation_ids):
    """ASAV62 — ``{installation_id: date du premier relevé}`` en UNE requête
    (les listes du parc la passent à ``attendu_periode`` : pas de N+1)."""
    from django.db.models import Min
    return dict(ProductionReading.objects
                .filter(installation_id__in=list(installation_ids))
                .values('installation')
                .annotate(premier=Min('date'))
                .values_list('installation', 'premier'))


def debut_couverture(installation, debut, premier_releve=_NON_FOURNI):
    """ASAV62 — premier jour réellement couvert de la période démarrant à
    ``debut`` : pas avant la mise en service ni avant le premier relevé
    (``premier_releve`` : date déjà connue de l'appelant, ``None`` = aucun
    relevé ; non fourni = lu en base)."""
    debut_effectif = debut
    mise_en_service = getattr(installation, 'date_mise_en_service', None)
    if mise_en_service and mise_en_service > debut_effectif:
        debut_effectif = mise_en_service
    if premier_releve is _NON_FOURNI:
        premier = (ProductionReading.objects
                   .filter(installation=installation)
                   .order_by('date').values_list('date', flat=True).first())
    else:
        premier = premier_releve
    if premier and premier > debut_effectif:
        debut_effectif = premier
    return debut_effectif


def attendu_periode(installation, config, debut, fin,
                    premier_releve=_NON_FOURNI):
    """ASAV62 — production attendue (kWh) sur la période RÉELLEMENT couverte
    de ``[debut, fin]`` : bornée par la mise en service et par le premier
    relevé du système (un système neuf n'est pas jugé sur 365 jours dont il
    n'a vécu que 30). ``None`` si aucune référence annuelle (CIQ643 — pas de
    repli inventé). UN seul helper pour l'évaluation de sous-performance,
    ``om_metrics``, ``fleet_overview``, ``benchmark_parc`` et le rapport O&M."""
    annual = config.expected_annual_kwh
    if annual is None:
        # CIQ643 — pas de repli inventé : « en attente de référence ».
        return None
    debut_effectif = debut_couverture(installation, debut, premier_releve)
    if debut_effectif == debut:
        # Fenêtre entière (comportement d'origine : ``(fin - debut).days``
        # jours, soit ]debut ; fin]).
        debut_effectif = debut + timedelta(days=1)
    # Période bornée : le jour de départ compte (un relevé par jour).
    return attendu_entre(annual, debut_effectif, fin)


def attendu_entre(annuel, debut, fin):
    """AMON29 — attendu (kWh) de ``[debut, fin]`` (bornes incluses) réparti
    selon le profil mensuel déjà imprimé au devis
    (``MOROCCO_SOLAR_MONTHLY_WEIGHTS``, somme = 1) : annuel × Σ mois (poids ×
    jours du mois dans la période / jours du mois) — jamais annuel / 365 à
    plat (un premier hiver n'est plus jugé contre la moyenne annuelle)."""
    import calendar

    from apps.ventes.selectors_calepinage import poids_solaires_mensuels

    poids = poids_solaires_mensuels()

    total = Decimal('0')
    jour = debut
    while jour <= fin:
        nb_mois = calendar.monthrange(jour.year, jour.month)[1]
        fin_mois = jour.replace(day=nb_mois)
        jours = (min(fin_mois, fin) - jour).days + 1
        total += (Decimal(str(poids[jour.month - 1]))
                  * Decimal(jours) / Decimal(nb_mois))
        jour = fin_mois + timedelta(days=1)
    return Decimal(str(annuel)) * total


def _expected_recent_kwh(installation, config, window_days, today=None,
                         premier_releve=_NON_FOURNI):
    """Production attendue (kWh) sur la fenêtre récente — voir
    ``attendu_periode``. None si inconnaissable."""
    today = today or timezone.localdate()
    return attendu_periode(
        installation, config, today - timedelta(days=window_days), today,
        premier_releve)


def releves_recouvrant(installation, debut, fin, base=None):
    """AMON22 — ``[(date, period_days, energy_kwh)]`` des relevés dont la
    période ``[date, date + period_days)`` RECOUVRE ``[debut, fin]`` (un
    relevé à cheval sur un bord compte, un relevé reçu en retard aussi).
    ``base`` : gestionnaire de lecture (réplica analytique, YHARD9)."""
    from django.db.models import Max
    qs = (base if base is not None else ProductionReading.objects).filter(
        installation=installation)
    plus_longue = qs.aggregate(m=Max('period_days'))['m'] or 1
    lignes = qs.filter(
        date__gt=debut - timedelta(days=plus_longue), date__lte=fin,
    ).values_list('date', 'period_days', 'energy_kwh')
    return [(jour, periode, kwh) for jour, periode, kwh in lignes
            if jour + timedelta(days=max(int(periode or 1), 1)) > debut]


def production_couverte(releves, debut, fin):
    """AMON22 — production (kWh) de ``releves`` dans ``[debut, fin]`` : chaque
    relevé compte au prorata de ses jours dans la fenêtre (``kWh × jours
    dedans / period_days``), jamais en entier quand il déborde."""
    total = Decimal('0')
    fin_excl = fin + timedelta(days=1)
    for jour, periode, kwh in releves:
        periode = max(int(periode or 1), 1)
        dedans = (min(jour + timedelta(days=periode), fin_excl)
                  - max(jour, debut)).days
        if dedans > 0:
            total += Decimal(str(kwh)) * Decimal(dedans) / Decimal(periode)
    return total


def fenetre_couverte(installation, releves, since, today,
                     premier_releve=_NON_FOURNI):
    """AMON22 — ``(debut, fin, intervalles)`` de la fenêtre réellement
    couverte : début = ``debut_couverture`` (mise en service / premier
    relevé ; ``premier_releve`` déjà lu par l'appelant, AMON101), fin =
    min(aujourd'hui, dernier jour couvert par un relevé), intervalles = union
    des périodes des relevés dedans. ``None`` si aucun jour couvert."""
    from .analytics import intervalles_couverts_par_releves
    if not releves:
        return None
    debut = debut_couverture(installation, since, premier_releve)
    fin = min(today, max(jour + timedelta(days=max(int(periode or 1), 1) - 1)
                         for jour, periode, _kwh in releves))
    intervalles = intervalles_couverts_par_releves(
        [(jour, periode) for jour, periode, _kwh in releves], debut, fin)
    if not intervalles:
        return None
    return debut, fin, intervalles


def attendu_intervalles(config, intervalles):
    """AMON22 — attendu (kWh) sur les seuls jours couverts (intervalles
    ``[debut, fin)``), au profil mensuel (AMON29, ``attendu_entre``).
    ``None`` sans référence annuelle (CIQ643)."""
    annual = config.expected_annual_kwh
    if annual is None:
        return None
    return sum((attendu_entre(annual, debut, fin - timedelta(days=1))
                for debut, fin in intervalles), Decimal('0'))


MOTIF_DONNEES_INDISPONIBLES = 'donnees_indisponibles'
MOTIF_PERFORMANCE_RETABLIE = 'performance_retablie'
MOTIF_SUPERVISION_RESILIEE = 'supervision_resiliee'
MOTIF_EQUIPEMENT_REMPLACE = 'equipement_remplace'


def _fermer_episode(installation, motif, note, user=None, drapeau_id=None):
    """ASAV70 — termine l'épisode de sous-performance : ferme le drapeau
    OUVERT du système (verrou de ligne) avec son motif et sa note. No-op
    s'il n'y en a pas. Un nouvel épisode réel rouvrira un drapeau neuf.
    AMON24 — ``user`` : auteur d'un classement manuel (``cloture_par``) ;
    ``drapeau_id`` : ne ferme que CE drapeau (classement d'une ligne)."""
    with transaction.atomic():
        ouverts = (UnderperformanceFlag.objects.select_for_update()
                   .filter(installation=installation, is_open=True))
        if drapeau_id is not None:
            ouverts = ouverts.filter(pk=drapeau_id)
        drapeau = ouverts.first()
        if drapeau is None:
            return None
        drapeau.is_open = False
        drapeau.date_cloture = timezone.now()
        drapeau.motif_cloture = motif
        drapeau.note_cloture = note
        drapeau.cloture_par = user
        drapeau.save(update_fields=[
            'is_open', 'date_cloture', 'motif_cloture', 'note_cloture',
            'cloture_par'])
        return drapeau


MOTIF_CLASSE_MANUELLEMENT = 'classe_manuellement'


def evaluate_underperformance(installation, *, user=None, today=None):
    """Évalue la performance d'un système et gère drapeau + ticket (N52).

    Renvoie un dict {evaluated, underperforming, ratio_pct, flag, ticket,
    data_status}. ``data_status`` ∈ {no_data_ever, stale_data, evaluated} —
    AUD522 : seul ``evaluated`` déclenche une évaluation réelle ;
    ``stale_data`` (un relevé existe, mais aucun dans la fenêtre récente de
    365 j) est un no-op tracé, jamais une fausse « production à 0 % ».
    Ne fait RIEN de destructif ; l'auto-ticket n'est créé que si la société a
    activé la bascule. Idempotent : un drapeau ouvert ⇒ pas de second ticket.
    """
    today = today or timezone.localdate()
    company = installation.company
    settings_obj = MonitoringSettings.get(company) if company else None
    config = get_or_create_config(installation)

    result = {'evaluated': False, 'underperforming': False,
              'ratio_pct': None, 'flag': None, 'ticket': None,
              'data_status': 'no_data_ever'}

    # ASAV69 — un site RETIRÉ du parc n'est ni évalué ni signalé : aucun
    # drapeau, aucun ticket SAV au nom d'un client dont le site est retiré.
    if getattr(installation, 'parc_actif', True) is False:
        result['data_status'] = 'site_retire'
        _fermer_episode(
            installation, MOTIF_DONNEES_INDISPONIBLES,
            'Système retiré du parc : évaluation impossible.')
        return result

    # AMON10 — supervision résiliée sans abonnement actif restant : ni
    # évaluation ni ticket, l'épisode ouvert est clos (patron ASAV69).
    from .selectors import supervision_resiliee
    if supervision_resiliee(installation):
        result['data_status'] = MOTIF_SUPERVISION_RESILIEE
        _fermer_episode(installation, MOTIF_SUPERVISION_RESILIEE,
                        'Supervision résiliée : système plus évalué.')
        return result

    # AMON22 — réel ET attendu sur les seuls jours COUVERTS par les relevés
    # ([début de couverture ; min(aujourd'hui, fin du dernier relevé)],
    # relevés au prorata aux bords) : une saisie en retard n'est plus une
    # sous-performance. AUD522 — « donnée récente » = un relevé recouvre la
    # fenêtre ; sinon `stale_data` (relevé plus ancien) ou `no_data_ever`.
    since = today - timedelta(days=RECENT_WINDOW_DAYS)
    # AMON4 — après un remplacement d'équipement, on ne réévalue que depuis
    # le remplacement (l'épisode d'avant a été clos par le récepteur).
    remplacement = (UnderperformanceFlag.objects
                    .filter(installation=installation,
                            motif_cloture=MOTIF_EQUIPEMENT_REMPLACE,
                            date_cloture__isnull=False)
                    .order_by('-date_cloture')
                    .values_list('date_cloture', flat=True).first())
    if remplacement is not None:
        since = max(since, timezone.localtime(remplacement).date())
    releves = releves_recouvrant(installation, since, today)
    fenetre = fenetre_couverte(installation, releves, since, today)
    if fenetre is None:
        has_ever = ProductionReading.objects.filter(
            installation=installation).exists()
        result['data_status'] = 'stale_data' if has_ever else 'no_data_ever'
        # ASAV70 — plus d'évaluation possible : l'épisode ouvert se termine.
        _fermer_episode(
            installation, MOTIF_DONNEES_INDISPONIBLES,
            'Aucun relevé récent : évaluation impossible '
            f'({result["data_status"]}).')
        return result
    debut, fin, intervalles = fenetre
    expected = attendu_intervalles(config, intervalles)
    if not expected or expected <= 0:
        # CIQ643 — des relevés récents existent mais aucune référence n'a été
        # semée : aucune évaluation, aucun drapeau.
        result['data_status'] = 'en_attente_reference'
        # ASAV70 — référence retirée : l'épisode ouvert se termine.
        _fermer_episode(
            installation, MOTIF_DONNEES_INDISPONIBLES,
            'Référence de production retirée : évaluation impossible.')
        return result

    actual = production_couverte(releves, debut, fin)
    ratio = (actual / expected) * Decimal('100')
    result.update(evaluated=True, ratio_pct=ratio.quantize(Decimal('0.01')),
                  data_status='evaluated')

    threshold_pct = (settings_obj.underperf_threshold_pct
                     if settings_obj else Decimal('20'))
    # Sous-performe si le ratio est sous (100 - seuil) % de l'attendu.
    floor_pct = Decimal('100') - Decimal(str(threshold_pct))

    # ERR47 — lecture-puis-création du drapeau ouvert SANS verrou : deux
    # évaluations concurrentes pour un même système inséraient toutes deux,
    # violant la contrainte partielle uniq_open_underperf_flag (500). On rend
    # l'open/close atomique et on verrouille le drapeau ouvert existant
    # (select_for_update) ou on le crée idempotemment via get_or_create —
    # défendu par la contrainte unique partielle en dernier recours.
    with transaction.atomic():
        open_flag = (UnderperformanceFlag.objects
                     .select_for_update()
                     .filter(installation=installation, is_open=True)
                     .first())

        if ratio < floor_pct:
            result['underperforming'] = True
            if open_flag is None:
                open_flag, _created = (
                    UnderperformanceFlag.objects.get_or_create(
                        installation=installation, is_open=True,
                        defaults={'company': company,
                                  'ratio_pct': result['ratio_pct']}))
                if not _created:
                    open_flag.ratio_pct = result['ratio_pct']
                    open_flag.save(update_fields=['ratio_pct'])
                else:
                    # AMON87 — une notification à l'OUVERTURE de l'épisode.
                    drapeau = open_flag
                    transaction.on_commit(
                        lambda: _notifier_drapeau(installation, drapeau))
            else:
                open_flag.ratio_pct = result['ratio_pct']
                open_flag.save(update_fields=['ratio_pct'])
            result['flag'] = open_flag
            # Auto-ticket SAV — seulement si activé ET pas déjà lié (idempotent).
            if (settings_obj and settings_obj.auto_create_ticket
                    and open_flag.ticket_id is None):
                ticket = _create_underperf_ticket(installation, open_flag, user)
                if ticket is not None:
                    open_flag.ticket = ticket
                    open_flag.save(update_fields=['ticket'])
                    result['ticket'] = ticket
            elif open_flag.ticket_id is not None:
                result['ticket'] = open_flag.ticket
        else:
            # Performance revenue au-dessus du seuil : on ferme le drapeau ouvert.
            if open_flag is not None:
                open_flag.is_open = False
                open_flag.date_cloture = timezone.now()
                open_flag.motif_cloture = MOTIF_PERFORMANCE_RETABLIE
                open_flag.note_cloture = (
                    'Production revenue au-dessus du seuil.')
                open_flag.save(update_fields=[
                    'is_open', 'date_cloture', 'motif_cloture',
                    'note_cloture'])
    return result


def releves_annee(installation, year):
    """AMON106 — relevés qui RECOUVRENT l'année calendaire ``year``."""
    from datetime import date as _date
    return releves_recouvrant(
        installation, _date(year, 1, 1), _date(year, 12, 31))


def production_for_calendar_year(installation, year):
    """Production (kWh) d'une année calendaire — AMON106 : chaque relevé au
    prorata de ses jours dans l'année (à cheval : sa part dans chacune)."""
    from datetime import date as _date
    return production_couverte(releves_annee(installation, year),
                               _date(year, 1, 1), _date(year, 12, 31))


def _guaranteed_kwh_for_period(warranty, year, today, installation=None):
    """AUD508 — productible garanti pour la PÉRIODE ÉCOULÉE de ``year``.

    ``guaranteed_kwh_for_year`` renvoie l'objectif ANNUEL COMPLET, dégradé
    depuis l'année de référence — correct pour une année déjà terminée
    (``year != today.year``), où le réel comparé couvre lui aussi l'année
    entière. Mais pour l'année EN COURS (``year == today.year``), le réel
    (``production_for_calendar_year``) ne peut sommer QUE les relevés déjà
    reçus depuis le 1er janvier — comparer ce réel forcément partiel à un
    objectif annuel complet gonfle mécaniquement le manque et la
    compensation MAD tant que l'année n'est pas finie. On prorate donc le
    garanti selon le profil mensuel de production (``attendu_entre``,
    AMON107 — jamais jours / jours de l'année).

    Renvoie ``(guaranteed_kwh, year_in_progress)`` — ``year_in_progress``
    laisse l'appelant exposer un flag explicite (jamais une compensation
    affichée comme définitivement due en cours d'année).

    AMON40 — et borné à la PÉRIODE COUVERTE : début = max(1er janvier,
    1er janvier de ``start_year``, mise en service, premier relevé)
    (``debut_couverture``, quand ``installation`` est fourni), fin =
    min(31/12, ``today``) — un système mis en service en septembre n'est
    plus jugé sur un garanti couru depuis janvier. AMON105 — et au dernier
    jour couvert par un relevé (des relevés arrêtés en juin ne font plus
    courir le garanti jusqu'à aujourd'hui).
    """
    from datetime import date as _date
    guaranteed_full = warranty.guaranteed_kwh_for_year(year)
    premier_janvier = _date(year, 1, 1)
    debut = max(premier_janvier, _date(int(warranty.start_year), 1, 1))
    fin = min(_date(year, 12, 31), today)
    if installation is not None:
        debut = debut_couverture(installation, debut)
        releves = releves_recouvrant(installation, debut, fin)
        if releves:
            fin = min(fin, max(jour + timedelta(days=max(int(p or 1), 1) - 1)
                               for jour, p, _kwh in releves))
    year_in_progress = year == today.year
    if debut == premier_janvier and fin == _date(year, 12, 31):
        return guaranteed_full, year_in_progress
    # AMON107 (D-AMON-3) — prorata au PROFIL MENSUEL de l'attendu
    # (``attendu_entre``), jamais jours / jours de l'année.
    fraction = attendu_entre(1, debut, fin) if fin >= debut else Decimal('0')
    return guaranteed_full * fraction, year_in_progress


def production_warranty_status(installation, *, year=None, today=None):
    """FG282 — production réelle vs productible garanti (dégradé) d'une année.

    AUD508 — pour l'année EN COURS, le garanti comparé est PRORATÉ au jour de
    l'année écoulé (voir ``_guaranteed_kwh_for_period``) : comparer un réel
    forcément partiel à un objectif annuel complet gonflait mécaniquement le
    manque et la « compensation due » tant que l'année n'était pas finie.

    Renvoie un dict {has_warranty, year, year_in_progress, guaranteed_kwh,
    actual_kwh, shortfall_kwh, compensation_mad, within_tolerance}. No-op
    gracieux (has_warranty=False) si aucune garantie de production n'est
    configurée pour le système. ``today`` (optionnel) fige la date de
    référence — tests déterministes, jamais utilisé en production où le
    défaut (``timezone.localdate()``) s'applique.
    """
    warranty = getattr(installation, 'production_warranty', None)
    if warranty is None:
        warranty = (ProductionWarranty.objects
                    .filter(installation=installation).first())
    if warranty is None:
        return {'has_warranty': False}

    today = today or timezone.localdate()
    year = int(year or today.year)
    if year < int(warranty.start_year):
        # AMON40 — aucune garantie avant son année de départ (404 en vue).
        return {'has_warranty': False}
    guaranteed, year_in_progress = _guaranteed_kwh_for_period(
        warranty, year, today, installation)
    actual = production_for_calendar_year(installation, year)
    q2 = Decimal('0.01')
    if not releves_annee(installation, year):
        # AMON40 — sans relevé (AMON106 : recouvrant l'année) : réel et
        # compensation NON mesurés (null).
        return {
            'has_warranty': True, 'year': year,
            'year_in_progress': year_in_progress,
            'guaranteed_kwh': guaranteed.quantize(q2), 'actual_kwh': None,
            'shortfall_kwh': None, 'within_tolerance': None,
            'compensation_mad': None,
        }

    shortfall = guaranteed - actual
    if shortfall < 0:
        shortfall = Decimal('0')

    tolerance_kwh = guaranteed * (Decimal(str(warranty.tolerance_pct))
                                  / Decimal('100'))
    within_tolerance = shortfall <= tolerance_kwh
    # On ne compense que la part au-delà de la franchise contractuelle.
    compensable = Decimal('0') if within_tolerance else (shortfall - tolerance_kwh)
    compensation = (compensable
                    * Decimal(str(warranty.compensation_mad_per_kwh)))

    return {
        'has_warranty': True,
        'year': year,
        'year_in_progress': year_in_progress,
        'guaranteed_kwh': guaranteed.quantize(q2),
        'actual_kwh': actual.quantize(q2),
        'shortfall_kwh': shortfall.quantize(q2),
        'within_tolerance': within_tolerance,
        'compensation_mad': compensation.quantize(q2),
    }


def warranty_curve_overlay(installation, *, years=None, today=None,
                           drift_threshold_pct=None):
    """FG284 — superpose production mesurée et courbe garantie de dégradation.

    Pour chaque année écoulée depuis `start_year`, compare la production réelle
    au productible garanti dégradé de cette année (depuis ProductionWarranty).
    Une dérive ANORMALE = la production réelle tombe sous le garanti de plus de
    `drift_threshold_pct` (au-delà de la tolérance contractuelle). Le drapeau
    `manufacturer_recourse` signale un recours fabricant probable.

    AUD508 — le point de l'année EN COURS compare lui aussi le garanti
    PRORATÉ au jour écoulé (``_guaranteed_kwh_for_period``), jamais l'objectif
    annuel complet : sinon un système simplement à mi-parcours de sa
    production annuelle s'affichait en dérive anormale et pouvait allumer à
    tort ``manufacturer_recourse``.

    Renvoie {has_warranty, threshold_pct, manufacturer_recourse, points:[...]}
    — chaque point porte aussi ``year_in_progress``. No-op gracieux
    (has_warranty=False) sans garantie configurée. 100 % lecture.
    """
    warranty = getattr(installation, 'production_warranty', None)
    if warranty is None:
        warranty = (ProductionWarranty.objects
                    .filter(installation=installation).first())
    if warranty is None:
        return {'has_warranty': False}

    today = today or timezone.localdate()
    last_year = today.year
    start = int(warranty.start_year)
    if years:
        year_list = [int(start) + i for i in range(int(years))]
    else:
        year_list = list(range(start, last_year + 1))

    threshold = Decimal(str(
        drift_threshold_pct if drift_threshold_pct is not None
        else warranty.tolerance_pct or 5))

    points = []
    recourse = False
    for year in year_list:
        guaranteed, year_in_progress = _guaranteed_kwh_for_period(
            warranty, year, today, installation)
        actual = production_for_calendar_year(installation, year)
        has_data = bool(releves_annee(installation, year))  # AMON106
        drift_pct = None
        anomalous = False
        # Garanti < 0,01 kWh (arrondi à 0,00) : dérive non définie. Un garanti
        # infinitésimal (forte dégradation sur des décennies) donnait une dérive
        # démesurée que ``quantize`` refuse (InvalidOperation -> 500).
        if has_data and guaranteed >= Decimal('0.01'):
            # Dérive = (garanti - réel) / garanti × 100 (positive = sous-prod).
            drift_pct = ((guaranteed - actual) / guaranteed) * Decimal('100')
            anomalous = drift_pct > threshold
            if anomalous:
                recourse = True
        points.append({
            'year': year,
            'year_in_progress': year_in_progress,
            'guaranteed_kwh': guaranteed.quantize(Decimal('0.01')),
            'actual_kwh': (actual.quantize(Decimal('0.01'))
                           if has_data else None),
            'drift_pct': (drift_pct.quantize(Decimal('0.01'))
                          if drift_pct is not None else None),
            'anomalous': anomalous,
        })

    return {
        'has_warranty': True,
        'installation': installation.id,
        'threshold_pct': threshold.quantize(Decimal('0.01')),
        'manufacturer_recourse': recourse,
        'points': points,
    }


def _notifier_drapeau(installation, flag):
    """AMON87 — notifie les responsables (``monitoring_sous_performance``)
    qu'un épisode de sous-performance s'ouvre. Best-effort : un échec d'envoi
    ne change jamais l'évaluation (patron ``report._notify_rapport_envoye``)."""
    try:
        from apps.notifications import services as notif_services
        company = installation.company
        ref = getattr(installation, 'reference', None) or f'#{installation.pk}'
        notif_services.notify_many(
            notif_services.resolve_recipients(
                company, 'monitoring_sous_performance'),
            'monitoring_sous_performance',
            title=f'Sous-performance — {ref} : {flag.ratio_pct} % de l’attendu',
            body='Production sous le seuil de la supervision : vérification '
                 'à prévoir.', company=company)
    except Exception:
        logger.warning('AMON87 : notification de sous-performance ignorée '
                       '(installation %s)', installation.pk, exc_info=True)


def _create_underperf_ticket(installation, flag, user):
    """Crée UN ticket SAV préventif pour un drapeau de sous-performance.

    WIR88 — passe par la frontière services de l'app SAV
    (``apps.sav.services.creer_ticket_preventif``) au lieu d'instancier
    ``sav.Ticket`` directement (M3 : pas d'import de models cross-app). Le
    client vient du chantier. No-op (None) si le chantier n'a pas de client.
    """
    from apps.sav import services as sav_services

    client = getattr(installation, 'client', None)
    if client is None:
        return None
    # AMON26 — rechute : le ticket préventif encore OUVERT de l'épisode
    # précédent est repris, jamais un second à côté.
    from apps.sav import selectors as sav_selectors
    precedent = (UnderperformanceFlag.objects
                 .filter(installation=installation, is_open=False,
                         ticket__isnull=False)
                 .order_by('-date_cloture', '-id')
                 .values_list('ticket_id', flat=True).first())
    ticket = (sav_selectors.ticket_scoped(installation.company, precedent)
              if precedent else None)
    if (ticket is not None and ticket.statut in type(ticket).OPEN_STATUTS
            and not ticket.annule):
        return ticket
    ratio = flag.ratio_pct

    return sav_services.creer_ticket_preventif(
        company=installation.company, client=client, installation=installation,
        description=(
            'Sous-performance détectée par la supervision : production '
            f'à {ratio} % de l\'attendu sur 12 mois. Vérification requise.'),
        created_by=user)


# ── NTNRG27 — Registre des certificats carbone émis ─────────────────────────

PREFIXE_REFERENCE_CERTIFICAT_CO2 = 'CERT-CO2'


def emettre_certificat_carbone(company, *, installation_id=None, client_id=None,
                               periode_debut, periode_fin, tco2_evitees,
                               fichier_key=''):
    """NTNRG27 — Émet un certificat carbone (registre, anti-double-comptage).

    Exactement UNE cible : `installation_id` (certificat PAR SITE) OU
    `client_id` (certificat CONSOLIDÉ multi-sites) — jamais les deux, jamais
    aucune. Un certificat dont la période RECOUVRE celle d'un certificat de
    la même cible, ou d'une cible qui partage ses relevés (site ↔ client
    consolidé), est REFUSÉ (``CertificatCarboneDoublon``, AMON42) — jamais un
    doublon silencieux qui compterait deux fois le même CO₂ évité.

    La référence (``CERT-CO2-YYYYMM-NNNN``) est posée côté serveur, race-safe
    (``core.numbering`` — plus-haut-utilisé+1 par société/mois, jamais un
    ``count()+1``).
    """
    from .models import CertificatCarbone

    if bool(installation_id) == bool(client_id):
        raise ValueError(
            'Indiquez soit un système (installation_id), soit un client '
            '(client_id), jamais les deux ni aucun.')
    if periode_fin < periode_debut:
        raise ValueError('periode_fin doit être postérieure ou égale à periode_debut.')

    from core.numbering import create_with_reference

    def _creer(reference):
        return CertificatCarbone.objects.create(
            company=company, installation_id=installation_id,
            client_id=client_id, periode_debut=periode_debut,
            periode_fin=periode_fin, tco2_evitees=tco2_evitees,
            reference=reference, fichier_key=fichier_key or '')

    with transaction.atomic():
        existant = _certificat_recouvrant(
            company, installation_id, client_id, periode_debut, periode_fin)
        if existant is not None:
            raise CertificatCarboneDoublon(
                f'La période recouvre {existant.reference} (même cible ou '
                'relevés partagés site ↔ client) : anti-double-comptage.')
        return create_with_reference(
            CertificatCarbone, PREFIXE_REFERENCE_CERTIFICAT_CO2, company,
            _creer)


def _certificat_recouvrant(company, installation_id, client_id, debut, fin):
    """AMON42 — premier certificat (verrouillé) dont la période recouvre
    [debut ; fin] sur la cible OU sur une cible qui partage ses relevés :
    le client consolidé d'un site, les sites (relevés) d'un client."""
    from django.db.models import Q

    from apps.installations import selectors as installations_selectors

    from .models import CertificatCarbone

    if installation_id:
        cible = Q(installation_id=installation_id)
        client_du_site = installations_selectors.chantier_client_id(
            company, installation_id)
        if client_du_site:
            cible |= Q(client_id=client_du_site)
    else:
        sites = ProductionReading.objects.filter(
            company=company, installation__client_id=client_id,
        ).values_list('installation_id', flat=True).distinct()
        cible = Q(client_id=client_id) | Q(installation_id__in=list(sites))
    # AMON93 — un certificat ANNULÉ ne compte plus.
    return (CertificatCarbone.objects.select_for_update()
            .filter(cible, company=company, periode_debut__lte=fin,
                    periode_fin__gte=debut,
                    statut=CertificatCarbone.Statut.EMIS)
            .order_by('periode_debut', 'id').first())


def annuler_certificat_carbone(certificat, *, motif, user=None):
    """AMON93 — annule un certificat émis (motif obligatoire, auteur et date
    tracés) sous verrou de ligne ; la même cible et période redeviennent
    émissibles. Déjà annulé : ``CertificatCarboneError`` d'état (409)."""
    from .models import CertificatCarbone

    motif = motif.replace('\x00', '').strip() if isinstance(motif, str) else ''
    if not motif:
        raise CertificatCarboneError(
            'Indiquez le motif de l’annulation.', champ='motif')
    with transaction.atomic():
        verrou = CertificatCarbone.objects.select_for_update().get(
            pk=certificat.pk)
        if verrou.statut == CertificatCarbone.Statut.ANNULE:
            raise CertificatCarboneError('Certificat déjà annulé.', etat=True)
        verrou.statut = CertificatCarbone.Statut.ANNULE
        verrou.motif_annulation = motif[:500]
        verrou.annule_le = timezone.now()
        verrou.annule_par = user
        verrou.save(update_fields=[
            'statut', 'motif_annulation', 'annule_le', 'annule_par'])
    return verrou


# ── ASAV100 — Abonnements de supervision (D-ASAV-4 option (b), ASAV93) ──────
# Rend utilisable ``AbonnementMonitoring`` (table conservée de l'ancienne app
# compta) : création depuis l'écran SAV/monitoring et résiliation qui émet
# ``abonnement_monitoring_resilie`` — l'abonné ``receivers.
# _arreter_supervision_a_la_resiliation`` coupe la supervision du système lié.
# Aucun chiffre inventé : le montant est SAISI (jamais un défaut à 0).


class AbonnementMonitoringError(ValueError):
    """Création/résiliation d'abonnement refusée ; ``champ`` nomme le champ
    fautif (``None`` = erreur globale)."""

    def __init__(self, message, champ=None, etat=False, introuvable=False):
        super().__init__(message)
        self.message = message
        self.champ = champ
        # ENF11 (nocturne 15/10) — mêmes drapeaux que CertificatCarboneError :
        # ``introuvable`` = id bien formé hors société (404, même corps qu'un
        # absent), ``etat`` = la fiche s'oppose (système sans client : 409).
        self.etat = etat
        self.introuvable = introuvable


def creer_abonnement_monitoring(company, *, installation_id, periodicite,
                                montant, date_debut=None, user=None):
    """ASAV100 — crée un abonnement ACTIF pour un système de la société.

    Le client est résolu côté serveur depuis le système (jamais lu du corps) ;
    un système inconnu, d'une autre société ou sans client est refusé. Le
    montant doit être saisi (> 0)."""
    from apps.installations import selectors as installations_selectors

    from .models import AbonnementMonitoring

    installation = installations_selectors.installation_scoped(
        company, installation_id)
    if installation is None:
        raise AbonnementMonitoringError(
            'Système inconnu ou sans client.', champ='installation_id',
            introuvable=True)
    if not installation.est_du_parc:  # AMON11 — règle unique AMON80
        raise AbonnementMonitoringError(
            'Seul un système du parc (réceptionné, actif, non annulé) peut '
            'être abonné.', etat=True)
    client_id = installations_selectors.chantier_client_id(
        company, installation_id)
    if client_id is None:
        raise AbonnementMonitoringError(
            'Système inconnu ou sans client.', champ='installation_id',
            etat=True)
    if montant is None or Decimal(str(montant)) <= 0:
        raise AbonnementMonitoringError(
            'Saisir le montant par période.', champ='montant')
    debut = date_debut or timezone.localdate()
    with transaction.atomic():
        # AMON5 — un seul abonnement ACTIF par système (verrou de lignes).
        actifs = list(AbonnementMonitoring.objects.select_for_update().filter(
            company=company, installation_id=installation_id,
            statut=AbonnementMonitoring.Statut.ACTIF).values_list('pk', flat=True))
        if actifs:
            raise AbonnementMonitoringError(
                'Ce système a déjà un abonnement actif : résiliez-le d’abord.',
                etat=True)
        abonnement = AbonnementMonitoring.objects.create(
            company=company, client_id=client_id,
            installation_id=installation_id, periodicite=periodicite,
            montant=montant, statut=AbonnementMonitoring.Statut.ACTIF,
            date_debut=debut)
        # AMON84 — la supervision coupée par une résiliation est rallumée
        # (pendant du récepteur) ; un système jamais abonné reste tel quel.
        if AbonnementMonitoring.objects.filter(
                company=company, installation_id=installation_id,
                statut=AbonnementMonitoring.Statut.RESILIE).exists():
            from .models import MonitoringConfig
            MonitoringConfig.objects.filter(
                company=company, installation_id=installation_id,
                enabled=False).update(enabled=True)
        return abonnement


def resilier_abonnement_monitoring(abonnement, *, motif, user=None):
    """ASAV100 — résilie un abonnement (motif obligatoire) et émet
    ``abonnement_monitoring_resilie`` : l'abonné monitoring coupe la
    supervision automatique du système lié. Un abonnement déjà résilié est
    refusé (jamais deux émissions pour la même résiliation)."""
    from core.events import abonnement_monitoring_resilie

    from .models import AbonnementMonitoring

    # ERR-ENF11 (cron 41296444614) : NUL refusé par PostgreSQL (500), non-texte = pas de motif.
    motif = motif.replace('\x00', '').strip() if isinstance(motif, str) else ''
    if abonnement.statut == AbonnementMonitoring.Statut.RESILIE:
        raise AbonnementMonitoringError(
            'Abonnement déjà résilié.', etat=True)
    if not motif:
        raise AbonnementMonitoringError(
            'Indiquez le motif de résiliation.', champ='motif')
    with transaction.atomic():
        # YDATA16 — verrou de ligne : deux résiliations concurrentes
        # n'émettent jamais deux fois l'événement.
        verrou = (AbonnementMonitoring.objects.select_for_update()
                  .only('statut').get(pk=abonnement.pk))
        if verrou.statut == AbonnementMonitoring.Statut.RESILIE:
            raise AbonnementMonitoringError(
                'Abonnement déjà résilié.', etat=True)
        abonnement.statut = AbonnementMonitoring.Statut.RESILIE
        abonnement.motif_resiliation = motif[:255]
        # AMON7 — date et auteur tracés.
        abonnement.date_resiliation = timezone.now()
        abonnement.resilie_par = user
        abonnement.save(update_fields=[
            'statut', 'motif_resiliation', 'date_resiliation', 'resilie_par'])
        abonnement_monitoring_resilie.send(
            sender=AbonnementMonitoring, abonnement=abonnement, motif=motif,
            company=abonnement.company)
    return abonnement


def abonnements_actifs_installation(company, installation_id):
    """APOD15 — abonnements de supervision ACTIFS d'une installation (lue par
    son identifiant entier), dans la seule société ``company``. Queryset vide
    sans société ou sans identifiant."""
    from .models import AbonnementMonitoring

    if company is None or not installation_id:
        return AbonnementMonitoring.objects.none()
    return AbonnementMonitoring.objects.filter(
        company=company, installation_id=installation_id,
        statut=AbonnementMonitoring.Statut.ACTIF).order_by('id')


def resilier_abonnements_installation(company, installation_id, *, motif,
                                      user=None):
    """APOD15 — résilie chaque abonnement ACTIF d'une installation qui
    disparaît (chantier supprimé) : sans cela il resterait actif, orphelin.
    Chacun passe par ``resilier_abonnement_monitoring`` (motif, auteur, un
    événement par abonnement). Rend le nombre d'abonnements résiliés."""
    nombre = 0
    for abonnement in abonnements_actifs_installation(company, installation_id):
        resilier_abonnement_monitoring(abonnement, motif=motif, user=user)
        nombre += 1
    return nombre


def repointer_client_monitoring(company, *, ancien_client_id,
                                nouveau_client_id):
    """AMON12 — repointe les ``client_id`` entiers du monitoring (abonnements,
    certificats carbone) d'un client absorbé vers le survivant, dans la seule
    société ``company``. Même forme de rapport que
    ``core.merge.repointer_relations`` : ``(repointes, non_repointes)`` ; un
    point de sauvegarde par modèle, un conflit d'unicité est rapporté."""
    from django.db import IntegrityError

    from .models import AbonnementMonitoring, CertificatCarbone

    repointes, non_repointes = {}, []
    for modele in (AbonnementMonitoring, CertificatCarbone):
        etiquette = 'monitoring.%s.client_id' % modele.__name__
        try:
            with transaction.atomic():
                n = modele._base_manager.filter(
                    company=company, client_id=ancien_client_id,
                ).update(client_id=nouveau_client_id)
        except IntegrityError as exc:
            non_repointes.append({'relation': etiquette, 'motif': str(exc)})
            continue
        if n:
            repointes[etiquette] = n
    return repointes, non_repointes


# ── ASAV102 — émission d'un certificat carbone depuis l'écran ───────────────

class CertificatCarboneError(ValueError):
    """Émission refusée ; ``champ`` nomme le champ fautif (``None`` = global)."""

    def __init__(self, message, champ=None, etat=False, introuvable=False):
        super().__init__(message)
        self.message = message
        self.champ = champ
        # CI #997 fuzz — ``True`` : refus d'ÉTAT des données (aucune production
        # mesurée, certificat déjà émis) = 409, le corps était conforme.
        self.etat = etat
        # CI #997 fuzz (2) — ``True`` : identifiant BIEN FORMÉ qui ne désigne
        # aucun système de la société = 404 (même corps qu'il soit absent ou
        # d'une autre société — aucun oracle).
        self.introuvable = introuvable


class CertificatCarboneDoublon(ValueError):
    """Certificat identique déjà émis (même société, cible, période)."""


def emettre_certificat_carbone_mesure(company, *, installation_id=None,
                                      client_id=None, periode_debut,
                                      periode_fin):
    """ASAV102 (D-ASAV-4 option (b)) — émet un certificat du registre
    (``emettre_certificat_carbone``) dont les tCO₂ sont CALCULÉES depuis la
    production mesurée de la période (``report_carbon.tco2_evitees_periode``),
    jamais saisies. Sans production mesurée : refus (aucun certificat chiffré
    à zéro). Le système doit appartenir à la société."""
    from apps.installations import selectors as installations_selectors

    from .report_carbon import tco2_evitees_periode

    # ENF11 (nocturne 15/10) — deux règles croisées que le schéma ne sait pas
    # dire (cible XOR, ordre des bornes) : 409, comme ailleurs.
    if bool(installation_id) == bool(client_id):
        raise CertificatCarboneError(
            'Choisissez soit un système, soit un client (jamais les deux).',
            etat=True)
    if periode_fin < periode_debut:
        raise CertificatCarboneError(
            'La fin de période doit suivre son début.', champ='periode_fin',
            etat=True)
    if periode_fin > timezone.localdate():
        raise CertificatCarboneError(
            'La fin de période ne peut pas être dans le futur.',
            champ='periode_fin', etat=True)
    installation = None
    if installation_id:
        installation = installations_selectors.installation_scoped(
            company, installation_id)
        if installation is None:
            raise CertificatCarboneError(
                'Système inconnu.', champ='installation_id',
                introuvable=True)
    tonnes, has_data = tco2_evitees_periode(
        company, installation=installation, client_id=client_id,
        since=periode_debut, until=periode_fin)
    if has_data and tonnes is None:
        # AMON41 — jamais un certificat chiffré sur un facteur supposé.
        raise CertificatCarboneError(
            'Facteur d’émission du réseau non réglé (Paramètres) : aucun '
            'certificat chiffré.', etat=True)
    if not has_data:
        raise CertificatCarboneError(
            'Aucune production mesurée sur la période : aucun certificat '
            'chiffré ne peut être émis.', etat=True)
    try:
        certificat = emettre_certificat_carbone(
            company, installation_id=installation_id or None,
            client_id=client_id or None, periode_debut=periode_debut,
            periode_fin=periode_fin, tco2_evitees=tonnes)
    except ValueError as exc:
        raise CertificatCarboneError(
            str(exc), etat=isinstance(exc, CertificatCarboneDoublon)) from exc
    # AMON94 — le certificat devient un document : PDF déposé en GED
    # (`fichier_key`), best-effort.
    try:
        from .report_carbon import deposer_certificat_ged, render_certificat_pdf
        deposer_certificat_ged(certificat, render_certificat_pdf(certificat))
    except Exception:
        logger.warning('AMON94 : PDF du certificat %s non rendu',
                       certificat.reference, exc_info=True)
    return certificat
