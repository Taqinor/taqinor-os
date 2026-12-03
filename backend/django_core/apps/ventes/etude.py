"""PV69/70/72/73 — étude bancable v1 : `Devis.etude_params['simulation']`.

Orchestrateur PUR (aucune écriture DB, aucun changement de statut — règle #4)
qui agrège, par zone (pan de toiture), le productible PVGIS et une année météo
type (TMY) déjà offline-safe (``apps.parametres.pvgis.fetch_productible`` /
``apps.ventes.weather_feed.fetch_irradiance_tmy``) puis applique l'arbre de
pertes (`apps.ventes.solar_design.simulate_bankable_yield`) pour produire un
ratio de performance (PR) et les scénarios P50/P90/P75.

PV70 ajoute le pont vers la matrice d'ombrage 12×24 de shadingUi.ts
(``factors[mois][heure] ∈ [0,1]``, 1 = plein soleil — convention WJ19/WJ21) :
quand une zone en porte une (fournie directement ou lue dans
``Devis.roof_layout``), la perte annuelle d'ombrage est une moyenne PONDÉRÉE
PRODUCTION (jamais une moyenne plate) — chaque cellule mois×heure pèse selon
la part mensuelle réelle (TMY) × la forme horaire ciel clair
(:func:`~apps.ventes.solar_design.clearsky_hourly_irradiance`). Sans matrice,
repli sur :func:`~apps.ventes.solar_design.shading_analysis` (horizon/obstacles
qualitatifs) puis, à défaut, aucun ombrage.

PV72 ferme la chaîne complète : autoconsommation horaire
(``hourly_self_consumption`` sur les courbes charge/production 288 points —
charge fournie ou synthétisée depuis la conso du lead, production issue de
:func:`production_horaire_zone`), net-metering du surplus
(``net_metering_savings``, tarifs par tranche SAISIS par la société —
CALX274, économie omise avec motif sans eux), puissance souscrite
recommandée (``optimize_subscribed_power``, UNIQUEMENT en industriel/
commercial — bloc minimal honnête ailleurs), dégradation garantie
(``module_degradation_curve``) et projection 25 ans VAN/TRI
(``tariff_escalation_projection``, coût initial = ``Devis.total_ht``).

PV73 met les deux fetchers PVGIS derrière un cache SYSTÈME (``core/cache``,
``company=None`` — la physique d'un point GPS ne dépend pas du tenant qui
consulte) : productible 6 h, TMY 7 jours. ``force_refresh`` court-circuite la
LECTURE mais réécrit toujours l'entrée.

ADDITIF STRICT (PV69/règle #2) : ce module ne touche JAMAIS les clés
historiques d'``etude_params`` (``production_annuelle``, ``economies_annuelles``,
``payback``…) — la table 5 villes QX38 reste la source CANONIQUE pour
l'écran/le PDF. ``run_bankable_study`` se contente de RENVOYER un dict prêt à
être posé, par l'appelant, dans ``etude_params['simulation']`` (PV74, hors de
ce fichier) — jamais un ``devis.save()`` ici.

CALX197 met fin aux DEUX ombrages du même toit. La chaîne du calepinage
mesure désormais l'ombrage heure par heure (``cascade``, CALX147/148/157) :
quand le devis porte un calepinage SIMULÉ, l'étude ne recalcule plus rien —
elle LIT les quatre étapes d'ombrage de cette cascade
(:data:`ETAPES_OMBRAGE_CASCADE`) et publie leur perte composée. La lecture
passe par ``apps.calepinage.selectors`` (jamais ``.models``, jamais
``.services`` : la frontière inter-apps d'import-linter), et la provenance
retenue est PUBLIÉE sous ``origine_ombrage`` (:data:`ORIGINE_OMBRAGE_ETUDE` /
:data:`ORIGINE_OMBRAGE_CALEPINAGE`) — aucun écran n'a plus à deviner qui a
parlé. Sans calepinage simulé, le chemin PV70 ci-dessus reste intact, mot pour
mot.

Le dict renvoyé suit EXACTEMENT le contrat
``apps/ventes/contract_samples/simulation.json`` (PACT10) : chaque sous-bloc
n'expose QUE les clés du contrat, jamais les clés internes des fonctions
``solar_design`` (ex. ``applied_losses``, ``z_p90`` de
:func:`~apps.ventes.solar_design.simulate_bankable_yield` sont absorbées ici,
pas recopiées).

Hors de ``quote_engine`` (règle #4) : ce module ne rend AUCUN PDF, ne change
AUCUN statut de devis, n'expose AUCUN prix d'achat/marge.
"""
from __future__ import annotations

import datetime as _dt
import logging
import math

from apps.ventes.quote_engine.pricing import (
    PRODUCTION_DERATE,
    PVGIS_BUILTIN_LOSS,
    SYSTEM_LOSS_TOTAL,
)
from apps.ventes.solar_design import (
    DEFAULT_LOSS_FACTORS,
    SUBSCRIBED_CURVE_UNIT_KW,
    TYPICAL_LOAD_PROFILE_COMMERCIAL,
    TYPICAL_LOAD_PROFILE_RESIDENTIAL,
    hourly_self_consumption,
    optimize_subscribed_power,
    simulate_bankable_yield,
)
from apps.ventes.solar_finance import (
    DEFAULT_DISCOUNT_RATE,
    DEFAULT_MODULE_DEGRADATION,
    module_degradation_curve,
    net_metering_savings,
    tariff_escalation_projection,
)

logger = logging.getLogger(__name__)

# Version du schéma `etude_params['simulation']` — incrémentée à tout
# changement de forme (jamais de mutation silencieuse d'un schéma déjà posé).
SIMULATION_VERSION = 1

#: CALX197 — les deux SEULES provenances possibles de la perte d'ombrage
#: publiée par l'étude. ``'etude'`` = le chemin PV70 de ce module (matrice
#: 12×24 pondérée production, ou repli horizon/obstacles) ; ``'calepinage'`` =
#: la cascade de pertes du calepinage simulé, qui a mesuré le même toit heure
#: par heure. Une troisième valeur n'existe pas : un écran qui lit
#: ``origine_ombrage`` sait toujours qui a parlé.
ORIGINE_OMBRAGE_ETUDE = 'etude'
ORIGINE_OMBRAGE_CALEPINAGE = 'calepinage'

#: CALX197 — les étapes de la cascade (``chaine_pertes.ORDRE_ETAPES``,
#: CALX148) qui DISENT l'ombrage d'un toit, dans leur ordre d'application :
#: masque lointain, ombrage proche, accès solaire module par module, puis
#: auto-ombrage entre rangées. Les autres postes de la cascade (thermique,
#: ohmique, onduleur…) ne sont PAS de l'ombrage et ne rentrent jamais ici :
#: l'étude applique déjà son propre arbre de pertes pour eux.
ETAPES_OMBRAGE_CASCADE = (
    'horizon', 'ombrage_proche', 'acces_module', 'inter_rangees',
)


def _num(value, default=0.0):
    """Float tolérant : illisible/``None`` → ``default`` (jamais d'exception)."""
    try:
        return float(value)
    except (TypeError, ValueError):
        return float(default)


def _maybe_num(value):
    """Float tolérant qui préserve ``None`` (jamais un 0.0 fabriqué)."""
    if value is None:
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _iso_z(value):
    """Horodatage ISO-8601 UTC suffixé ``Z`` (forme du contrat PACT10)."""
    if value.tzinfo is None:
        value = value.replace(tzinfo=_dt.timezone.utc)
    return value.astimezone(_dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def _company_settings(devis):
    """Réglages Tarification & ROI (PVGIS + tarifs) de la société du devis.

    Import paresseux (``parametres`` est une app fondation exemptée de la
    frontière cross-app — CLAUDE.md) : on reste aligné sur le style du reste
    de ``apps/ventes`` (imports d'``apps.parametres`` faits au point d'usage).
    """
    from apps.parametres.models_tariff import TariffSettings
    return TariffSettings.get(company=getattr(devis, 'company', None))


def _resolved_tilt_azimuth(settings, tilt, azimuth):
    """Résout tilt/azimut EFFECTIFS (défauts société appliqués si absents).

    Nécessaire pour une clé de cache SYSTÈME correcte (PV73) : deux sociétés
    aux défauts différents qui appellent toutes deux avec ``tilt=None`` ne
    doivent JAMAIS collisionner sur la même entrée — on résout donc la valeur
    RÉELLEMENT utilisée avant de bâtir la clé, exactement comme le ferait
    ``apps.parametres.pvgis.fetch_productible`` en interne.
    """
    from apps.parametres.pvgis_profils import PVGIS_ANGLE_DEG  # fondateur 03/12/2026 : 20°
    t = tilt if tilt is not None else getattr(settings, 'inclinaison_defaut_deg', PVGIS_ANGLE_DEG)
    a = azimuth if azimuth is not None else getattr(settings, 'azimut_defaut_deg', 0)
    try:
        t = float(t)
    except (TypeError, ValueError):
        t = float(PVGIS_ANGLE_DEG)
    try:
        a = float(a)
    except (TypeError, ValueError):
        a = 0.0
    return t, a


def _inclinaison_par_defaut(settings, devis):
    """Fondateur 03/12/2026 — l'« Inclinaison par défaut » de la société pour
    ce devis, sans désaccord avec l'inclinaison SUPPOSÉE du moteur
    (``regles_calcul.angle_suppose_du_devis``) : la valeur réglée, sauf une
    société restée au défaut (20 depuis la migration 0149, 30 avant) sur un
    devis envoyé avant la coupure — il garde 30, comme il l'a reçu. ``None``
    (réglage absent, aucun devis) : le repli de :func:`_resolved_tilt_azimuth`."""
    from apps.parametres.pvgis_profils import PVGIS_ANGLE_DEG
    valeur = getattr(settings, 'inclinaison_defaut_deg', None)
    if devis is not None and valeur in (None, PVGIS_ANGLE_DEG):
        from apps.ventes.domain.regles_calcul import angle_suppose_du_devis
        return angle_suppose_du_devis(devis)
    return valeur


def _productible_cache_key(lat, lon, tilt, azimuth):
    """Clé de cache système PV73 — arrondie pour regrouper les points voisins."""
    return f'pvgis:prod:{lat:.3f}:{lon:.3f}:{tilt:.0f}:{azimuth:.0f}'


def _tmy_cache_key(lat, lon):
    """Clé de cache système PV73 (TMY, pas de tilt/azimut — climat du point)."""
    return f'pvgis:tmy:{lat:.3f}:{lon:.3f}'


# PV73 — TTL du cache PVGIS SYSTÈME (core/cache, company=None — partagé entre
# TOUTES les sociétés : la physique du point GPS ne dépend pas du tenant).
# Productible : 6 h (assez court pour absorber une correction PVGIS amont,
# assez long pour épargner un aller-retour réseau par relance d'étude).
_PVGIS_PROD_CACHE_TTL_S = 6 * 60 * 60
# TMY (climatologie) : 7 jours — un profil météo type ne change pas d'un jour
# à l'autre, contrairement au productible ponctuel.
_PVGIS_TMY_CACHE_TTL_S = 7 * 24 * 60 * 60


def _fetch_productible(settings, lat, lon, *, peakpower_kwc=1.0,
                       tilt=None, azimuth=None, force_refresh=False):
    """Point de bascule UNIQUE vers PVGIS productible — cache SYSTÈME (PV73).

    ``force_refresh=True`` court-circuite la LECTURE du cache (on force un
    fetch réel) mais réécrit tout de même l'entrée ensuite (le prochain appel
    normal profite du résultat frais). Coordonnées illisibles → aucun cache
    (le fetcher lui-même retombe sur son repli manuel, jamais d'exception ici).
    """
    from apps.parametres.pvgis import fetch_productible
    from core import cache as tenant_cache

    try:
        latf = float(lat)
        lonf = float(lon)
    except (TypeError, ValueError):
        return fetch_productible(settings, lat, lon, peakpower_kwc=peakpower_kwc,
                                 tilt=tilt, azimuth=azimuth)

    tilt_r, az_r = _resolved_tilt_azimuth(settings, tilt, azimuth)
    key = _productible_cache_key(latf, lonf, tilt_r, az_r)

    if not force_refresh:
        cached = tenant_cache.get(None, key)
        if cached is not None:
            return cached

    result = fetch_productible(settings, lat, lon, peakpower_kwc=peakpower_kwc,
                               tilt=tilt, azimuth=azimuth)
    tenant_cache.set(None, key, result, _PVGIS_PROD_CACHE_TTL_S)
    return result


def _fetch_tmy(lat, lon, *, force_refresh=False):
    """Point de bascule UNIQUE vers PVGIS TMY — cache SYSTÈME (PV73).

    Même politique que :func:`_fetch_productible` (``force_refresh`` bypass la
    lecture, réécrit toujours) avec une clé plus courte (pas de tilt/azimut —
    la TMY est une propriété du point GPS, pas de l'orientation des modules).
    """
    from apps.ventes.weather_feed import fetch_irradiance_tmy
    from core import cache as tenant_cache

    try:
        latf = float(lat)
        lonf = float(lon)
    except (TypeError, ValueError):
        return fetch_irradiance_tmy(lat, lon)

    key = _tmy_cache_key(latf, lonf)

    if not force_refresh:
        cached = tenant_cache.get(None, key)
        if cached is not None:
            return cached

    result = fetch_irradiance_tmy(lat, lon)
    tenant_cache.set(None, key, result, _PVGIS_TMY_CACHE_TTL_S)
    return result


def _zone_monthly_share(tmy_result):
    """Part mensuelle de l'irradiation (12 valeurs, somme = 1) depuis un TMY.

    Repli parts égales (1/12 chacune) si le profil est absent/illisible — le
    TMY est déjà offline-safe (repli climatique), ce champ n'est donc JAMAIS
    vide, seulement moins précis hors-ligne.
    """
    monthly = (tmy_result or {}).get('irradiance_mensuelle_kwh_m2')
    if not monthly or len(monthly) != 12:
        return [1.0 / 12.0] * 12
    total = sum(max(0.0, _num(v)) for v in monthly)
    if total <= 0:
        return [1.0 / 12.0] * 12
    return [max(0.0, _num(v)) / total for v in monthly]


def _valid_matrix(value):
    """Valide une matrice 12×24 (listes de listes) — sinon ``None`` (tolérant).

    Lecture TOLÉRANTE par construction : la matrice PV71 (sérialisation côté
    web) n'existe pas encore sur tous les devis, et une forme mal formée ne
    doit jamais faire échouer l'étude, seulement retomber sur le repli
    ``shading_analysis``/aucun ombrage.
    """
    if not isinstance(value, list) or len(value) != 12:
        return None
    for row in value:
        if not isinstance(row, list) or len(row) != 24:
            return None
    return value


def _zone_shading_matrix(devis, zone, index):
    """Résout la matrice 12×24 d'une zone : zone fournie → `Devis.roof_layout`
    (par zone, appariée sur ``label`` puis sur l'index) → repli global du
    layout → ``None`` (pas de matrice).

    Clé tolérante : accepte ``shading12x24`` au niveau zone ET au niveau
    global du layout (PV71 choisit encore où la matrice voyage côté web).
    """
    matrix = _valid_matrix((zone or {}).get('shading12x24'))
    if matrix is not None:
        return matrix

    layout = getattr(devis, 'roof_layout', None) or {}
    if not isinstance(layout, dict):
        return None

    layout_zones = layout.get('zones')
    if isinstance(layout_zones, list):
        label = (zone or {}).get('label')
        if label:
            for lz in layout_zones:
                if isinstance(lz, dict) and lz.get('label') == label:
                    matrix = _valid_matrix(lz.get('shading12x24'))
                    if matrix is not None:
                        return matrix
        if 0 <= index < len(layout_zones) and isinstance(layout_zones[index], dict):
            matrix = _valid_matrix(layout_zones[index].get('shading12x24'))
            if matrix is not None:
                return matrix

    return _valid_matrix(layout.get('shading12x24'))


def _hour_weight_shape():
    """Poids horaire (24 valeurs, somme = 1) — forme ciel clair centrée midi.

    Réutilise :func:`~apps.ventes.solar_design.clearsky_hourly_irradiance`
    (jamais une nouvelle forme inventée) : une heure de production réelle pèse
    plus qu'une heure d'aube/crépuscule dans la moyenne pondérée de pertes.
    """
    from apps.ventes.solar_design import clearsky_hourly_irradiance
    shape = clearsky_hourly_irradiance(1.0)
    total = sum(shape) or 1.0
    return [v / total for v in shape]


def _zone_production_weights(monthly_share):
    """Matrice de poids 12×24 (somme = 1) : part mensuelle réelle (TMY) × forme
    horaire ciel clair — jamais une moyenne plate mois par mois NI heure par
    heure."""
    hour_shape = _hour_weight_shape()
    return [[m_share * h for h in hour_shape] for m_share in monthly_share]


def _weighted_shading_loss_pct(matrix, weights):
    """Perte d'ombrage annuelle (%) pondérée PRODUCTION depuis une matrice 12×24.

    ``matrix[m][h]`` ∈ [0, 1] = facteur de production retenu à cette cellule
    (1 = plein soleil, 0 = totalement masqué — convention shadingUi.ts). Chaque
    cellule pèse selon ``weights`` (part mensuelle réelle × forme horaire ciel
    clair) : une heure creuse masquée compte donc peu dans la moyenne — JAMAIS
    une moyenne plate sur les 288 cellules. Valeurs illisibles/hors [0,1] sont
    bornées, jamais rejetées.
    """
    total_w = 0.0
    total_loss_w = 0.0
    for m in range(min(12, len(matrix or []))):
        row = matrix[m] or []
        wrow = weights[m] if m < len(weights) else [0.0] * 24
        for h in range(min(24, len(row))):
            factor = min(1.0, max(0.0, _num(row[h], 1.0)))
            loss = 1.0 - factor
            w = wrow[h] if h < len(wrow) else 0.0
            total_loss_w += loss * w
            total_w += w
    if total_w <= 0:
        return 0.0
    return round(total_loss_w / total_w * 100.0, 2)


def _perte_ombrage_cascade(cascade):
    """CALX197 — la perte d'ombrage (%) que dit une cascade, ou ``None``.

    Les quatre étapes d'ombrage (:data:`ETAPES_OMBRAGE_CASCADE`) s'appliquent
    l'une APRÈS l'autre sur la même série horaire : leur perte d'ensemble est
    donc la composition ``1 − Π (1 − perte_pct)``, pas une addition — chaque
    ``perte_pct`` est un pourcentage de l'énergie qui ENTRE dans son étape, et
    les additionner compterait deux fois ce que l'étape précédente a déjà
    retiré. Cette composition vaut exactement, par construction, le rapport
    des kWh publiés par la cascade (``kwh_apres`` de la dernière étape
    d'ombrage ÷ ``kwh_avant`` de la première), sans rien recalculer.

    Une étape OMISE (``motif_omission`` non vide, donc ``perte_pct`` à
    ``null``) est IGNORÉE : elle ne coûte pas « 0 % », elle ne dit rien
    (contrat ``calepinage_pertes_cascade.json``, règle 2). Quand AUCUNE des
    quatre n'a de perte mesurée, la fonction rend ``None`` — l'étude reprend
    alors son propre chemin, jamais un ombrage nul fabriqué.
    """
    etapes = (cascade or {}).get('etapes')
    if not isinstance(etapes, list):
        return None
    reste = 1.0
    mesuree = False
    for etape in etapes:
        if not isinstance(etape, dict):
            continue
        if etape.get('etape') not in ETAPES_OMBRAGE_CASCADE:
            continue
        if etape.get('motif_omission'):
            continue
        pct = _maybe_num(etape.get('perte_pct'))
        if pct is None:
            continue
        reste *= 1.0 - pct / 100.0
        mesuree = True
    if not mesuree:
        return None
    # Bornage [0 %, 100 %] : aucune des quatre étapes n'est un gain (le
    # bifacial, seul gain de la chaîne, vient APRÈS elles et n'est pas de
    # l'ombrage), donc une valeur hors bornes signalerait une cascade
    # illisible — l'étude la borne plutôt que de publier une production
    # gonflée par un ombrage négatif.
    return round(min(1.0, max(0.0, 1.0 - reste)) * 100.0, 2)


#: ACAL144 — l'avertissement publié quand l'ombrage du calepinage est
#: PÉRIMÉ (conception retouchée sans resimuler) : l'étude reprend son propre
#: chemin et le DIT.
AVERTISSEMENT_OMBRAGE_PERIME = (
    'ombrage du calepinage périmé : relancez la simulation')


def _ombrage_du_calepinage(devis):
    """ACAL144 (C-ACAL-075/078) — l'ombrage SERVI du calepinage de ce devis.

    Une SEULE lecture : ``apps.calepinage.selectors.ombrage_servi`` (import
    fonction-local, frontière inter-apps), adossée au verdict de fraîcheur de
    GET resultat/ (empreinte de simulation). Plus de vérification codée à la
    main (l'ancienne comparaison ``cascade.hash_entree == entete.hash_entree``
    était une tautologie) ni de condition « une variante est retenue »
    (D-ACAL-2 : retenir l'écrit comme conception courante).

    Rend ``None`` (pas de calepinage simulé), ``{'perime': True, …}``
    (l'étude reprend son chemin et l'avertit), ou ``{'perime': False,
    'par_pan': {<label>: pct}, 'global': pct}``. Ne lève JAMAIS.
    """
    try:
        from apps.calepinage.selectors import ombrage_servi

        devis_id = getattr(devis, 'pk', None)
        company = getattr(devis, 'company', None)
        if not devis_id or company is None:
            return None
        return ombrage_servi(devis_id, company)
    except Exception:  # noqa: BLE001 — une étude ne tombe jamais sur une lecture (D-ENF22-BLE001)
        logger.warning("ACAL144 : ombrage du calepinage illisible pour le "
                       "devis %s", getattr(devis, 'pk', None), exc_info=True)
        return None


def _ombrage_de_la_zone(servi, zone, nombre_de_zones):
    """ACAL144 — la perte d'ombrage (%) de CETTE zone d'étude, ou ``None``.

    Zone d'étude ↔ pan du calepinage par leur LIBELLÉ (la zone d'étude naît
    du pan du document) : chaque zone lit la valeur de SON pan, jamais une
    valeur unique pour tous. Une seule zone et un seul total publié : le total.
    Sans correspondance, ``None`` — la zone garde le chemin d'étude.
    """
    if not servi or servi.get('perime'):
        return None
    par_pan = servi.get('par_pan') or {}
    label = str((zone or {}).get('label') or '')
    if label and label in par_pan:
        return _maybe_num(par_pan[label])
    if nombre_de_zones == 1 and len(par_pan) <= 1:
        if par_pan:
            return _maybe_num(next(iter(par_pan.values())))
        return _maybe_num(servi.get('global'))
    return None


def _zone_shading(devis, zone, index, monthly_share, ombrage_calepinage=None):
    """Perte d'ombrage annuelle (%) d'une zone + matrice résolue (ou ``None``).

    CALX197 — ``ombrage_calepinage`` (un pourcentage, jamais ``0`` par
    défaut) court-circuite TOUT le calcul ci-dessous : la cascade du
    calepinage a déjà mesuré ce toit, l'étude n'en produit pas un second
    chiffre. Aucune matrice n'est alors résolue — la résoudre serait
    exactement le deuxième calcul que la tâche supprime — et l'ombrage est
    appliqué UNE fois, par l'arbre de pertes agrégé, comme il l'est déjà pour
    le repli horizon/obstacles.

    Ordre sinon : matrice 12×24 réelle (moyenne pondérée production) → repli
    ``shading_analysis`` (horizon/obstacles qualitatifs, zone['horizon_profile']
    / zone['obstacles']) → aucun ombrage (0 %) si rien n'est fourni. La matrice
    PVGIS-horizon (« printhorizon ») est EXPLICITEMENT hors v1 (forme non
    vérifiée par le founder) — jamais appelée ici.
    """
    if ombrage_calepinage is not None:
        return _num(ombrage_calepinage), None

    matrix = _zone_shading_matrix(devis, zone, index)
    if matrix is not None:
        weights = _zone_production_weights(monthly_share)
        return _weighted_shading_loss_pct(matrix, weights), matrix

    horizon = (zone or {}).get('horizon_profile')
    obstacles = (zone or {}).get('obstacles')
    if horizon or obstacles:
        from apps.ventes.solar_design import shading_analysis
        result = shading_analysis(horizon, obstacles)
        return _num(result.get('annual_loss_pct')), None

    return 0.0, None


def _monthly_share_valide(monthly_share):
    """QJR138 — 12 parts mensuelles normalisées, ou parts égales à défaut.

    Tolérant par construction (comme tout ce module) : longueur ≠ 12, valeurs
    illisibles ou somme nulle → répartition ÉGALE, jamais d'exception.
    """
    if not monthly_share or len(monthly_share) != 12:
        return [1.0 / 12.0] * 12
    parts = [max(0.0, _num(v, 0.0)) for v in monthly_share]
    total = sum(parts)
    if total <= 0:
        return [1.0 / 12.0] * 12
    return [p / total for p in parts]


def production_horaire_zone(zone, matrix=None, monthly_share=None):
    """PV70/QJR138 — courbe de production horaire d'une zone (12 × 24 = 288 pts).

    Tuile un jour-type mensuel (forme ciel clair,
    :func:`~apps.ventes.solar_design.clearsky_hourly_irradiance`) sur les 12
    mois selon ``monthly_share`` — la part mensuelle RÉELLE (TMY) de la zone,
    la même que celle qui pondère déjà la perte d'ombrage — puis dérate chaque
    cellule par ``matrix`` (12×24, facteurs [0,1], convention shadingUi.ts)
    quand fournie. ``zone`` est le dict ENRICHI (issu de ``run_bankable_study``,
    porte ``base_production_kwh``) — sert de courbe de production à
    :func:`~apps.ventes.solar_design.hourly_self_consumption` (PV72).

    QJR138 — DEUX corrections, toutes deux dans le sens qui MAJORAIT l'économie
    annoncée :

    * ``production_nette_kwh`` porte la production NETTE (arbre de pertes
      appliqué, hors ombrage — la matrice s'en charge cellule par cellule).
      Sans elle, la courbe valait le productible BRUT : ≈ 20 % au-dessus de la
      ``p50_kwh`` publiée dans le même dict, et l'autoconsommation avec.
      Absente → repli sur ``base_production_kwh`` (appel isolé, comportement
      historique).
    * ``monthly_share`` remplace la répartition mensuelle plate. Charge ET
      production lissées à plat, ``Σ min(charge, production)`` se prenait sur
      des moyennes : par concavité de ``min``, l'autoconsommation était
      SYSTÉMATIQUEMENT majorée et le déséquilibre saisonnier été/hiver — la
      raison même de vendre une batterie — disparaissait. Absente → parts
      égales (comportement historique).

    Base absente/≤ 0 → 288 zéros (jamais d'exception).
    """
    zone = zone or {}
    base = _maybe_num(zone.get('production_nette_kwh'))
    if base is None:
        base = _num(zone.get('base_production_kwh'), 0.0)
    if base <= 0:
        return [0.0] * 288
    parts = _monthly_share_valide(monthly_share)
    hour_shape = _hour_weight_shape()
    curve = []
    for m in range(12):
        monthly_kwh = base * parts[m]
        row = matrix[m] if matrix and m < len(matrix) else None
        for h in range(24):
            factor = 1.0
            if row and h < len(row):
                factor = min(1.0, max(0.0, _num(row[h], 1.0)))
            curve.append(round(monthly_kwh * hour_shape[h] * factor, 5))
    return curve


def _zone_base_production(settings, zone, *, devis=None, index=0,
                          force_refresh=False, ombrage_calepinage=None):
    """Contexte productible d'une zone (pan) : PVGIS + TMY, jamais d'exception.

    Renvoie ``{base_production_kwh, source, monthly_share,
    shading_annual_loss_pct, shading_matrix, warnings}``. ``source`` vaut
    ``'manual'`` dès qu'AU MOINS un des deux fetchers est retombé en repli
    hors-ligne (reporting conservateur : ``'pvgis'`` garantit que TOUT le
    calcul de la zone est ancré sur des données réseau réelles).

    ``ombrage_calepinage`` (CALX197) est le pourcentage LU dans la cascade du
    calepinage simulé, résolu UNE fois pour le devis : toutes les zones du
    même toit portent donc le même chiffre, celui du moteur qui l'a mesuré.
    """
    zone = zone or {}
    lat = zone.get('lat')
    lon = zone.get('lon')
    kwc = _num(zone.get('kwc'))
    tilt = zone.get('tilt')
    if tilt is None:
        tilt = _inclinaison_par_defaut(settings, devis)
    azimuth = zone.get('azimuth')
    label = zone.get('label') or '?'

    prod_res = _fetch_productible(
        settings, lat, lon, peakpower_kwc=1.0, tilt=tilt, azimuth=azimuth,
        force_refresh=force_refresh) or {}
    tmy_res = _fetch_tmy(lat, lon, force_refresh=force_refresh) or {}

    productible = _num(prod_res.get('productible_kwh_kwc'))
    base_kwh = round(productible * kwc, 1)

    warnings = []
    if prod_res.get('source') != 'pvgis' or tmy_res.get('source') != 'pvgis':
        source = 'manual'
        reason = prod_res.get('reason') or tmy_res.get('reason')
        if reason:
            warnings.append(f"zone {label} : source dégradée ({reason})")
    else:
        source = 'pvgis'

    monthly_share = _zone_monthly_share(tmy_res)
    shading_pct, shading_matrix = _zone_shading(
        devis, zone, index, monthly_share,
        ombrage_calepinage=ombrage_calepinage)

    return {
        'base_production_kwh': base_kwh,
        'source': source,
        'monthly_share': monthly_share,
        'shading_annual_loss_pct': shading_pct,
        'shading_matrix': shading_matrix,
        'warnings': warnings,
    }


def base_avant_pertes_kwh(base_production_kwh):
    """QJR114 — productible PVGIS (**net** de ``loss``) → base AVANT pertes.

    ``apps.parametres.pvgis.fetch_productible`` interroge PVGIS avec
    ``loss=14`` : la valeur rendue (et, hors ligne, le réglage manuel qui la
    remplace) est DÉJÀ nette de ces 14 %. ``simulate_bankable_yield`` exige au
    contraire une base « AVANT pertes » et réapplique un arbre complet — passer
    la valeur nette telle quelle dérate DEUX FOIS (28,3 % cumulés au lieu des
    20 % tranchés par le fondateur). On remonte donc d'abord au brut, une seule
    fois, avec la constante que tout le dépôt partage déjà
    (``pricing.PVGIS_BUILTIN_LOSS``).
    """
    base = _num(base_production_kwh, 0.0)
    if base <= 0:
        return 0.0
    reste = 1.0 - _num(PVGIS_BUILTIN_LOSS, 0.0)
    if reste <= 0:
        return base
    return base / reste


def production_nette_canonique_kwh(base_production_kwh, shading_fraction=0.0):
    """QJR114 — production annuelle NETTE au derate canonique du dépôt.

    C'est la référence UNIQUE : ``productible PVGIS (net 14 %) ×
    PRODUCTION_DERATE`` — la formule exacte de ``pricing`` (carte « Production
    annuelle ») et d'``etude_horaire`` — moins l'ombrage MESURÉ du site. Le
    bloc bancable doit atterrir dessus : c'est ce que la garde de QJR114
    épingle, et ce que la courbe horaire consomme.
    """
    base = _num(base_production_kwh, 0.0)
    if base <= 0:
        return 0.0
    ombrage = min(1.0, max(0.0, _num(shading_fraction, 0.0)))
    return base * PRODUCTION_DERATE * (1.0 - ombrage)


def loss_factors_canoniques(shading_fraction=0.0):
    """QJR114 — l'arbre de pertes CALÉ sur les 20 % du fondateur.

    ``DEFAULT_LOSS_FACTORS`` est le défaut marché du module PUR
    ``solar_design`` : son produit vaut ≈ 0,827 (17,3 % de pertes), alors que
    le dépôt entier — ``pricing.SYSTEM_LOSS_TOTAL``, ``etude_horaire``,
    ``solar.js`` — retient **20 % AU TOTAL** (ordre fondateur du 18/08). Publier
    les deux, c'est publier deux productions pour la même installation.

    On garde donc les postes du contrat PACT10 (clés inchangées) mais on les
    cale sur le total tranché, par une remise à l'échelle EXACTE en log :
    ``1 − f'ᵢ = (1 − fᵢ)^k`` avec ``k = ln(1 − SYSTEM_LOSS_TOTAL) / Σ ln(1 − fᵢ)``.
    Le produit vaut alors ``1 − SYSTEM_LOSS_TOTAL`` à la virgule près, chaque
    poste garde son poids RELATIF d'origine, et aucun chiffre n'est inventé :
    tout se dérive des deux seules sources déjà présentes au dépôt.

    ``shading_fraction`` est une perte MESURÉE du site (matrice 12×24 ou
    horizon), pas un poste générique : elle n'entre pas dans le calage et vient
    s'ajouter telle quelle — la garde de QJR114 s'énonce donc « à ombrage nul ».
    """
    rendements = {}
    somme_log = 0.0
    for poste, frac in DEFAULT_LOSS_FACTORS.items():
        r = 1.0 - min(1.0, max(0.0, _num(frac, 0.0)))
        if r <= 0.0:
            # Poste dégénéré (perte de 100 %) : rien à caler, on rend l'arbre
            # d'origine plutôt qu'un log de zéro.
            return {**DEFAULT_LOSS_FACTORS, 'shading': shading_fraction}
        rendements[poste] = r
        somme_log += math.log(r)
    cible = 1.0 - _num(SYSTEM_LOSS_TOTAL, 0.0)
    if somme_log >= 0.0 or cible <= 0.0:
        return {**DEFAULT_LOSS_FACTORS, 'shading': shading_fraction}
    k = math.log(cible) / somme_log
    factors = {poste: 1.0 - (r ** k) for poste, r in rendements.items()}
    factors['shading'] = shading_fraction
    return factors


def _pr_block(base_production_kwh, kwc_total, loss_factors):
    """Bloc ``pr`` du contrat (clés EXACTES) depuis ``simulate_bankable_yield``.

    Absorbe les clés internes de ``simulate_bankable_yield`` (``applied_losses``,
    ``z_p90``, ``z_p75``, ``base_production_kwh``, ``warnings``) qui n'ont pas
    de place dans le contrat — seules ``warnings`` remonte, fondue dans les
    avertissements globaux de l'étude par l'appelant.
    """
    sim = simulate_bankable_yield(
        base_production_kwh, loss_factors=loss_factors, kwc=kwc_total)
    loss_breakdown_pct = {
        poste: detail['pct'] for poste, detail in sim['loss_breakdown'].items()
    }
    pr = {
        'performance_ratio': sim['performance_ratio'],
        'total_loss_pct': sim['total_loss_pct'],
        'loss_breakdown': loss_breakdown_pct,
        'p50_kwh': sim['p50_kwh'],
        'p90_kwh': sim['p90_kwh'],
        'p75_kwh': sim['p75_kwh'],
        'annual_variability': sim['annual_variability'],
        'specific_yield_kwh_kwc': sim['specific_yield_kwh_kwc'],
    }
    return pr, sim['warnings']


def _load_profile_key(devis):
    """Profil de charge type à utiliser : commercial (C&I) ou résidentiel."""
    mode = getattr(devis, 'mode_installation', None)
    return 'commercial' if mode in ('industriel', 'commercial') else 'residential'


def _daily_load_kwh_from_devis(devis):
    """Charge journalière (kWh/j) dérivée de la conso mensuelle du lead.

    Source UNIQUE : ``crm.selectors.conso_mensuelle_kwh_pour_devis`` (kWh/mois
    → kWh/j, ×12÷365) — la fiche, et QJR662 le kWh déclaré sur le site en
    repli pour un lead industriel / commercial.
    Absent (pas de lead, ou lead sans conso saisie) → 0.0 : le bloc
    ``self_consumption`` reste structurellement complet (jamais d'exception)
    mais honnêtement à 0 plutôt qu'un chiffre inventé depuis un montant MAD
    (aucune inversion fiable du barème ONEE progressif/sélectif sans le
    modèle tarifaire complet — mieux vaut 0 documenté qu'un prix moyen faux).
    """
    from apps.crm.selectors import conso_mensuelle_kwh_pour_devis
    conso = conso_mensuelle_kwh_pour_devis(devis)
    if conso is None:
        return 0.0
    return _num(conso) * 12.0 / 365.0


def _tiled_load_curve(daily_load_kwh, profile_key):
    """Courbe de charge 288 points (12 mois × jour-type 24 h, même résolution
    que :func:`production_horaire_zone`) depuis une charge journalière.

    Réutilise les MÊMES profils publics que l'auto-synthèse propre à
    ``hourly_self_consumption`` (``TYPICAL_LOAD_PROFILE_RESIDENTIAL`` /
    ``_COMMERCIAL``) — pas une forme inventée — mais les tuile sur 12 mois
    (répartition mensuelle égale, faute de courbe de charge mensuelle réelle)
    pour matcher la résolution de la courbe de production agrégée, plutôt que
    le jour-type unique (24 pts) que produirait l'auto-synthèse interne, ce
    qui tronquerait la production réelle à un seul jour.
    """
    annual = _num(daily_load_kwh, 0.0) * 365.0
    if annual <= 0:
        return [0.0] * 288
    profile = TYPICAL_LOAD_PROFILE_COMMERCIAL if profile_key == 'commercial' \
        else TYPICAL_LOAD_PROFILE_RESIDENTIAL
    total_shape = sum(profile) or 1.0
    monthly = annual / 12.0
    curve = []
    for _ in range(12):
        curve.extend(round(monthly * (p / total_shape), 5) for p in profile)
    return curve


#: CIQ121 — motif d'omission de l'autoconsommation d'un devis C&I sans étude.
MOTIF_SANS_ETUDE_CI = (
    "étude C&I absente (profil de charge déclaré non calculé) : "
    "autoconsommation omise — jamais un profil type codé")

#: CIQ121 — la puissance souscrite ne baisse que si le client la RÉVISE : la
#: prime fixe n'est jamais une économie attribuée au PV seul.
MENTION_PUISSANCE_SOUSCRITE = (
    "la puissance souscrite ne baisse que si le client la révise ; "
    "non attribuable au PV seul")


def _courbe_ci_depuis_etude(devis):
    """CIQ121 — 288 points « 12 mois × 24 h » (énergie du mois à chaque heure)
    déroulés depuis les ``jours_types`` de l'étude C&I du devis
    (``etude_params.etude_ci.profil_charge``), ou ``None`` sans étude.

    Σ courbe = Σ (charge × nb_jours) des jours types : même énergie annuelle."""
    etude = ((getattr(devis, 'etude_params', None) or {}).get('etude_ci') or {})
    jours_types = (etude.get('profil_charge') or {}).get('jours_types') or []
    if not jours_types:
        return None
    curve = [0.0] * 288
    for jt in jours_types:
        try:
            m = int(jt.get('mois')) - 1
        except (TypeError, ValueError):
            continue
        charge = jt.get('charge_kwh') or []
        if not 0 <= m < 12 or len(charge) != 24:
            continue
        n = _num(jt.get('nb_jours'), 0.0)
        for h in range(24):
            curve[m * 24 + h] += _num(charge[h], 0.0) * n
    return curve


def _hourly_flows(load_curve, production_curve):
    """Aligne charge/production heure par heure → surplus injecté / import réseau.

    Même règle que ``hourly_self_consumption`` (autoconsommé[h] =
    min(charge[h], production[h])), mais renvoie les SÉRIES complètes :
    ``net_metering_savings`` et ``optimize_subscribed_power`` raisonnent heure
    par heure, pas seulement en agrégat annuel.
    """
    load = [max(0.0, _num(v)) for v in (load_curve or [])]
    prod = [max(0.0, _num(v)) for v in (production_curve or [])]
    n = min(len(load), len(prod))
    surplus = []
    imported = []
    for i in range(n):
        sc = load[i] if load[i] < prod[i] else prod[i]
        surplus.append(prod[i] - sc)
        imported.append(load[i] - sc)
    return load[:n], prod[:n], surplus, imported


#: QJR139 — jours réels de chaque mois. Les courbes 288 points de ce module
#: sont « 12 mois × jour type » : chaque case porte l'ÉNERGIE de tout le mois à
#: cette heure-là. Pour en tirer une PUISSANCE, on divise par le nombre de jours
#: du mois. Table importée de ``apps.parametres.pvgis_profils`` (app fondation,
#: exemptée de la frontière cross-app) — jamais retapée.
def _jours_par_mois():
    from apps.parametres.pvgis_profils import JOURS_PAR_MOIS
    return JOURS_PAR_MOIS


def courbe_mensuelle_en_kw(curve):
    """QJR139 — 288 points d'ÉNERGIE MENSUELLE → 288 puissances (kW).

    ``_tiled_load_curve`` et :func:`production_horaire_zone` produisent une
    grille « 12 mois × 24 h » où ``curve[m*24 + h]`` vaut l'énergie consommée
    (ou produite) pendant l'heure ``h`` de TOUT le mois ``m``. Lue comme une
    puissance instantanée, la case du soir d'un foyer à 12 000 kWh/an vaut
    ≈ 90 « kW » au lieu de ≈ 3 kW réels — c'est exactement ce que recevait
    ``optimize_subscribed_power``, dont la puissance souscrite recommandée
    sortait donc ~30× trop grande.

    On divise chaque case par le nombre RÉEL de jours de son mois : la case
    devient l'énergie de cette heure sur le JOUR MOYEN du mois, c'est-à-dire la
    puissance moyenne (kW) de cette heure.

    Longueur ≠ 288 → ``None`` : la grille n'est pas celle de ce module, son
    unité n'est donc pas établie et l'appelant devra le DIRE plutôt que de
    supposer (règle « omettre plutôt que publier »).
    """
    serie = list(curve or [])
    if len(serie) != 288:
        return None
    jours = _jours_par_mois()
    sortie = []
    for m in range(12):
        n = jours[m] if m < len(jours) else 30
        n = n if n else 1
        for h in range(24):
            sortie.append(_num(serie[m * 24 + h], 0.0) / n)
    return sortie


def _subscribed_power_block(devis, load_curve, production_curve):
    """Bloc ``subscribed_power`` du contrat — UNIQUEMENT calculé en industriel/
    commercial (règle métier : la notion de puissance souscrite optimisée ne
    s'applique pas au résidentiel/agricole). La clé du contrat est TOUJOURS
    émise (conformité au jeu de clés) ; hors C&I, un bloc minimal honnête
    (valeurs ``None``) plutôt qu'un chiffre hors-sujet.
    """
    mode = getattr(devis, 'mode_installation', None)
    if mode not in ('industriel', 'commercial'):
        return (
            {
                'peak_reduction_pct': None,
                'recommended_subscribed': None,
                'annual_saving': None,
                'mention': None,
            },
            [],
        )

    current_subscribed_kva = None
    etude = getattr(devis, 'etude_params', None) or {}
    for key in ('puissance_souscrite_kva', 'puissance_souscrite', 'subscribed_kva'):
        if etude.get(key) is not None:
            current_subscribed_kva = etude.get(key)
            break

    # QJR139 — LES DEUX COURBES PARTENT EN kW, ET LEUR UNITÉ EST DÉCLARÉE.
    # Elles portaient jusqu'ici l'ÉNERGIE MENSUELLE de chaque heure, lue comme
    # une puissance instantanée par ``optimize_subscribed_power`` :
    # ``recommended_subscribed`` et ``peak_pre_pv_kw`` sortaient absurdes (seul
    # le ratio ``peak_reduction_pct`` survivait). Une grille qui n'est pas celle
    # de ce module (longueur ≠ 288) a une unité NON ÉTABLIE : on la déclare
    # telle quelle et la garde de ``solar_design`` refuse — plutôt qu'un
    # nombre plausible et faux répété de vive voix par le vendeur.
    load_kw = courbe_mensuelle_en_kw(load_curve)
    prod_kw = courbe_mensuelle_en_kw(production_curve)
    if load_kw is None or prod_kw is None:
        result = optimize_subscribed_power(
            load_curve=load_curve, production_curve=production_curve,
            curve_unit=None,
            current_subscribed_kva=current_subscribed_kva)
    else:
        result = optimize_subscribed_power(
            load_curve=load_kw, production_curve=prod_kw,
            curve_unit=SUBSCRIBED_CURVE_UNIT_KW,
            current_subscribed_kva=current_subscribed_kva)
    # CIQ121 — aucune économie de prime fixe / puissance souscrite attribuée au
    # PV seul (convention 2 ; la prime ONEE porte sur la puissance SOUSCRITE,
    # qui ne bouge que si le client la révise). La pointe post-PV reste une
    # indication INTERNE.
    block = {
        'peak_reduction_pct': result['peak_reduction_pct'],
        'recommended_subscribed': result['recommended_subscribed'],
        'annual_saving': None,
        'mention': MENTION_PUISSANCE_SOUSCRITE,
    }
    return block, result['warnings']


def _cout_investissement(devis, mode):
    """C-RHOR-003 — l'investissement comparé aux économies de la projection.

    Les économies sont valorisées au prix TTC du kWh (``effective_kwh_price``) :
    un particulier ne récupère pas la TVA, son investissement est donc le
    total TTC. Niveau de règles 3 seulement (avant : total HT, chiffre
    d'origine) ; les autres segments gardent le HT (TVA récupérable).
    """
    from apps.ventes.domain.regles_calcul import (
        REGLES_CORRIGEES_2710, regles_au_moins)
    champ = 'total_ht'
    if mode == 'residentiel' and regles_au_moins(devis, REGLES_CORRIGEES_2710):
        champ = 'total_ttc'
    return _num(getattr(devis, champ, None), 0.0)


def _annual_savings_year1(settings, self_consumed_kwh, classe):
    """Économie annuelle year-1 de l'énergie AUTOCONSOMMÉE, ancrée sur le prix
    marginal réellement payé (``apps.parametres.tariff.effective_kwh_price`` —
    même logique que ``tariff_service.compute_roi``), jamais un tarif moyen
    inventé. Le surplus compensé est valorisé À PART par
    ``net_metering_savings`` (additionné par l'appelant) : les deux montants
    ne se recouvrent jamais (énergie autoconsommée vs énergie injectée).
    """
    if self_consumed_kwh <= 0:
        return 0.0
    from apps.parametres import tariff as tariff_service
    conso_mensuelle_repr = self_consumed_kwh / 12.0
    prix = tariff_service.effective_kwh_price(settings, conso_mensuelle_repr, classe)
    return float(prix) * self_consumed_kwh


def run_bankable_study(devis, *, zones, load_curve=None, force_refresh=False,
                       computed_at=None):
    """PV69/70/72 — chaîne complète : productible → ombrage → PR → autoconso →
    net-metering → puissance souscrite → dégradation → projection 25 ans.

    Paramètres
    ----------
    devis : ``Devis`` — résout la société (réglages PVGIS + tarifs), la
        matrice d'ombrage 12×24 (``devis.roof_layout``, PV70, repli tolérant),
        la conso du lead (``devis.lead.conso_mensuelle_kwh``, PV72, repli 0) et
        le coût initial (``devis.total_ht``, PV72) ; jamais écrit (aucun
        ``devis.save()`` ici).
    zones : liste de ``{label, lat, lon, tilt, azimuth, kwc, shading12x24?,
        horizon_profile?, obstacles?}`` — un pan de toiture par élément. Une
        zone illisible (kWc/coords manquants) ne fait jamais échouer l'étude :
        elle contribue 0 kWh, jamais d'exception.
    load_curve : courbe de charge horaire explicite (n'importe quelle
        longueur) ; absente → synthétisée depuis la conso du lead, tuilée sur
        288 points (12 mois × jour-type) pour matcher la courbe de production
        agrégée (voir :func:`_tiled_load_curve`).
    force_refresh : réservé à PV73 (cache PVGIS système) — sans effet tant que
        le cache n'est pas branché (comportement inchangé).
    computed_at : ``datetime`` figé pour un rendu déterministe (tests) ;
        défaut = maintenant (``django.utils.timezone.now``, appelé ici pour
        rester du code applicatif, pas le module PUR ``solar_design``).

    Retourne un dict JSON-sérialisable conforme au contrat PACT10 COMPLET :
    ``{version, computed_at, source, origine_ombrage, zones, pr,
    self_consumption, net_metering, subscribed_power, degradation,
    projection_25y, warnings}``. ``origine_ombrage`` (CALX197) nomme le moteur
    qui a mesuré l'ombrage des zones. Ne lève JAMAIS.
    """
    if computed_at is None:
        from django.utils import timezone
        computed_at = timezone.now()

    warnings = []
    settings = _company_settings(devis)

    # CALX197 — UN toit, UN ombrage : la cascade du calepinage simulé est
    # interrogée UNE seule fois, avant la boucle des pans. Absente, tout ce
    # qui suit est le chemin d'hier, inchangé.
    # ACAL144 — UNE lecture servie (fraîcheur comprise), puis zone par zone.
    servi = _ombrage_du_calepinage(devis)
    if servi is not None and servi.get('perime'):
        warnings.append(AVERTISSEMENT_OMBRAGE_PERIME)
    nombre_de_zones = len(zones or [])
    ombrages_zones = [_ombrage_de_la_zone(servi, zone or {}, nombre_de_zones)
                      for zone in (zones or [])]
    origine_ombrage = (ORIGINE_OMBRAGE_CALEPINAGE
                       if any(o is not None for o in ombrages_zones)
                       else ORIGINE_OMBRAGE_ETUDE)

    zones_out = []
    zone_curves = []
    base_total = 0.0
    kwc_total = 0.0
    sources = set()

    for index, zone in enumerate(zones or []):
        zone = zone or {}
        ombrage_calepinage = ombrages_zones[index]
        ctx = _zone_base_production(
            settings, zone, devis=devis, index=index,
            force_refresh=force_refresh,
            ombrage_calepinage=ombrage_calepinage)
        kwc = _num(zone.get('kwc'))
        zones_out.append({
            'label': zone.get('label') or '',
            'lat': _maybe_num(zone.get('lat')),
            'lon': _maybe_num(zone.get('lon')),
            'tilt': _maybe_num(zone.get('tilt')),
            'azimuth': _maybe_num(zone.get('azimuth')),
            'kwc': kwc,
            'base_production_kwh': ctx['base_production_kwh'],
            'shading_annual_loss_pct': ctx['shading_annual_loss_pct'],
        })
        # PV72/QJR138 — courbe de production horaire de la zone. Elle part de la
        # production NETTE (arbre de pertes canonique appliqué UNE fois, hors
        # ombrage : la matrice le fait cellule par cellule) et suit la part
        # mensuelle RÉELLE (TMY) — la même que celle qui pondère déjà la perte
        # d'ombrage. Elle somme donc EXACTEMENT à la ``p50_kwh`` publiée, au
        # lieu de la dépasser d'environ 20 %.
        # CALX197 — quand c'est la CASCADE qui a mesuré l'ombrage, il n'y a
        # plus de matrice pour le retirer cellule par cellule : la perte est
        # alors retirée UNE fois, globalement, pour que la courbe continue de
        # sommer à la ``p50_kwh`` publiée (QJR138) au lieu de la dépasser.
        ombrage_de_la_courbe = (
            ctx['shading_annual_loss_pct'] / 100.0
            if ombrage_calepinage is not None else 0.0)
        zone_curves.append(production_horaire_zone(
            {**zones_out[-1],
             'production_nette_kwh': production_nette_canonique_kwh(
                 ctx['base_production_kwh'], ombrage_de_la_courbe)},
            ctx['shading_matrix'],
            monthly_share=ctx['monthly_share']))
        base_total += ctx['base_production_kwh']
        kwc_total += kwc
        sources.add(ctx['source'])
        warnings.extend(ctx['warnings'])

    if not zones_out:
        warnings.append("aucune zone fournie — étude vide")

    source = 'manual' if ('manual' in sources or not sources) else 'pvgis'

    # PV70 — le poste 'shading' agrégé est une moyenne PONDÉRÉE PRODUCTION des
    # pertes d'ombrage par zone (Σ zone.base_production_kwh × zone.perte),
    # jamais une moyenne plate entre zones : un pan minoritaire très ombragé ne
    # doit pas peser autant qu'un grand pan bien exposé.
    shading_fraction = 0.0
    if base_total > 0:
        shading_fraction = sum(
            (z['base_production_kwh'] / base_total)
            * (z['shading_annual_loss_pct'] / 100.0)
            for z in zones_out)

    # QJR114 — le derate ne s'applique plus DEUX FOIS. ``base_total`` est le
    # productible PVGIS, DÉJÀ net des 14 % demandés à l'API : on remonte au brut
    # (base_avant_pertes_kwh) et on n'applique qu'UN seul arbre, calé sur les
    # 20 % du fondateur (loss_factors_canoniques). Résultat exact :
    #     p50 = base_total × PRODUCTION_DERATE × (1 − ombrage)
    # soit, à ombrage nul, EXACTEMENT la production annuelle canonique publiée
    # par ``pricing`` sur la même page — plus deux vérités concurrentes.
    loss_factors = loss_factors_canoniques(shading_fraction)
    pr, sim_warnings = _pr_block(
        base_avant_pertes_kwh(base_total), kwc_total, loss_factors)
    warnings.extend(sim_warnings)

    # PV72 — production agrégée horaire (Σ des courbes de zone, 288 pts).
    production_curve = (
        [sum(vals) for vals in zip(*zone_curves)] if zone_curves else [])

    # PV72 — charge horaire : explicite si fournie, sinon synthétisée depuis
    # la conso du lead (même résolution 288 pts que la production, voir
    # _tiled_load_curve — jamais l'auto-synthèse 24 pts interne à
    # hourly_self_consumption, qui tronquerait la production réelle).
    sans_etude_ci = False
    if load_curve:
        load_curve_resolved = list(load_curve)
    elif getattr(devis, 'mode_installation', None) in ('industriel', 'commercial'):
        # CIQ121 — la charge C&I vient de l'étude C&I (profil DÉCLARÉ, jours
        # types déroulés) ; sans étude, l'autoconsommation est OMISE, jamais
        # le profil « commercial » codé sans source.
        load_curve_resolved = _courbe_ci_depuis_etude(devis)
        if load_curve_resolved is None:
            sans_etude_ci = True
            warnings.append(MOTIF_SANS_ETUDE_CI)
            load_curve_resolved = []
    else:
        daily_load = _daily_load_kwh_from_devis(devis)
        if daily_load <= 0:
            warnings.append(
                "consommation du lead non renseignée — autoconsommation non "
                "estimable (0 par construction, jamais un chiffre inventé)")
        load_curve_resolved = _tiled_load_curve(
            daily_load, _load_profile_key(devis))

    if sans_etude_ci:
        self_consumption = {
            'hours': 0, 'self_consumption_rate': None, 'coverage_rate': None,
            'self_consumed_kwh': None, 'surplus_kwh': None, 'grid_import_kwh': None,
        }
    else:
        sc_result = hourly_self_consumption(
            load_curve=load_curve_resolved, production_curve=production_curve)
        self_consumption = {
            'hours': sc_result['hours'],
            'self_consumption_rate': sc_result['self_consumption_rate'],
            'coverage_rate': sc_result['coverage_rate'],
            'self_consumed_kwh': sc_result['self_consumed_kwh'],
            'surplus_kwh': sc_result['surplus_kwh'],
            'grid_import_kwh': sc_result['grid_import_kwh'],
        }
        warnings.extend(sc_result['warnings'])

    _, _, surplus_curve, import_curve = _hourly_flows(
        load_curve_resolved, production_curve)

    mode = getattr(devis, 'mode_installation', None)
    classe = 'agricole' if mode == 'agricole' else 'residentiel'

    # CALX274 — les tarifs par tranche sont ceux SAISIS par la société
    # (Paramètres → Tarification & ROI, avec source et date) : plus aucun
    # défaut « à confirmer ». Sans grille saisie, l'économie du surplus est
    # OMISE (None + motif dans les avertissements) quand la compensation est
    # activée ; le toggle réel de compensation société reste branché (13-09 :
    # OFF par défaut au Maroc ⇒ économie nulle par le régime).
    from apps.parametres import tariff as tariff_service
    tou = tariff_service.tou_depuis_reglages(settings) or {}
    nm_result = net_metering_savings(
        injected_curve=surplus_curve, import_curve=import_curve,
        days_per_year=1,
        hour_tranches=tou.get('heures'),
        tranche_tariffs=tou.get('tarifs'),
        surplus_injecte_compense=bool(settings.surplus_injecte_compense))
    net_metering = {
        'annual_savings_mad': nm_result['annual_savings_mad'],
        'annual_compensated_kwh': nm_result['annual_compensated_kwh'],
        'annual_spill_value_mad': nm_result['annual_spill_value_mad'],
    }
    warnings.extend(nm_result['warnings'])

    subscribed_power, sp_warnings = _subscribed_power_block(
        devis, load_curve_resolved, production_curve)
    warnings.extend(sp_warnings)

    deg_result = module_degradation_curve(
        production_year1=base_total if base_total > 0 else None,
        annual_degradation_rate=DEFAULT_MODULE_DEGRADATION)  # CALX286 — D12
    degradation = {
        'factor_year1': deg_result['summary']['factor_year1'],
        'factor_last_year': deg_result['summary']['factor_last_year'],
        'any_warranty_breach': deg_result['summary']['any_warranty_breach'],
    }
    warnings.extend(deg_result['warnings'])

    # CALX274 — une économie de surplus OMISE (aucun tarif horaire saisi)
    # n'entre pas dans le flux : la projection porte sur l'autoconsommation
    # seule, et l'avertissement de ``net_metering_savings`` le dit.
    annual_savings_year1 = (
        _annual_savings_year1(settings, self_consumption['self_consumed_kwh'] or 0.0, classe)
        + (net_metering['annual_savings_mad'] or 0.0))
    upfront_cost = _cout_investissement(devis, mode)
    # CALX279 — l'indexation est celle SAISIE par la société (avec sa
    # source) ; sans elle la projection est à tarif constant (0 %, décision
    # fondateur QRES54) et le dit — plus jamais les 6 %/an implicites.
    indexation = tariff_service.indexation_depuis_reglages(settings)
    # CALX286 — dégradation et actualisation ne sont plus implicites dans
    # ``solar_design`` : l'étude passe EXPLICITEMENT les valeurs qu'elle
    # utilisait jusqu'ici (D12, résultats identiques) ; les réglages société
    # sourcés les remplaceront (CALX281/CALX284).
    proj_result = tariff_escalation_projection(
        annual_savings_year1=annual_savings_year1, upfront_cost=upfront_cost,
        escalation_rate=indexation['taux'] if indexation else None,
        degradation_rate=DEFAULT_MODULE_DEGRADATION,
        discount_rate=DEFAULT_DISCOUNT_RATE)
    if proj_result['summary'].get('indexation_mention'):
        warnings.append(
            "projection 25 ans à tarif constant : "
            f"{proj_result['summary']['indexation_mention']}")
    projection_25y = {
        'npv': proj_result['summary']['npv'],
        'irr': proj_result['summary']['irr'],
        'payback_year': proj_result['summary']['payback_year'],
        'discounted_payback_year': proj_result['summary']['discounted_payback_year'],
    }
    warnings.extend(proj_result['warnings'])

    return {
        'version': SIMULATION_VERSION,
        'computed_at': _iso_z(computed_at),
        'source': source,
        # CALX197 — qui a mesuré l'ombrage publié ci-dessous : le calepinage
        # (cascade) ou l'étude elle-même. Toujours présent, jamais deviné.
        'origine_ombrage': origine_ombrage,
        'zones': zones_out,
        'pr': pr,
        'self_consumption': self_consumption,
        'net_metering': net_metering,
        'subscribed_power': subscribed_power,
        'degradation': degradation,
        'projection_25y': projection_25y,
        'warnings': warnings,
    }
