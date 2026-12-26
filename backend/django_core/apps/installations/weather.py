"""XFSM21 — Météo sur le planning (travaux toiture).

Intègre Open-Meteo (https://open-meteo.com/ — gratuit, SANS clé, sans compte)
pour récupérer la prévision J+3 aux coordonnées GPS des interventions de type
POSE planifiées, et positionner un drapeau `meteo_risque` selon des seuils
paramétrables (pluie / vent). Panne API → no-op SILENCIEUX (aucune exception ne
remonte, `meteo_risque` reste inchangé) : c'est un confort opérationnel, jamais
un blocage.

Seuils (ACHT1901, décision D-CHL5-2 du 23/12/2026 — UN seul endroit, les
constantes ci-dessous, lues par ``causes_du_risque``) :
  * pluie annoncée : au moins ``SEUIL_PLUIE_MM`` mm cumulés sur le jour ;
  * vent : rafale STRICTEMENT au-dessus de ``SEUIL_VENT_KMH`` km/h.
Un dépassement de L'UN des deux suffit à signaler le risque.

ACHT1901 — risque servi au bureau (Planning, « Aujourd'hui ») pour une pose ou
un travail électrique daté : ``risques_meteo`` ne lit QUE le cache (aucun appel
réseau dans une requête d'écran). Le cache est rempli par tout appel réussi de
``fetch_forecast`` (balayage quotidien, météo de « Ma journée ») et par
``memoriser_previsions`` (une plage de jours en un appel, pour un balayage).
Sans prévision en cache : aucune entrée, jamais un risque supposé.
"""
import logging
from datetime import date, timedelta
from functools import lru_cache

logger = logging.getLogger(__name__)

_OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
_TIMEOUT_S = 8
_CHAMPS_DU_JOUR = 'precipitation_sum,windgusts_10m_max,weather_code,temperature_2m_max'
#: ACHT1940 — ciel du jour, d'après le code météo WMO de la source. Un code
#: absent de cette table n'a pas de mot : le ciel n'est pas dit.
_CIEL_PAR_CODE = {code: ciel for ciel, codes in {
    'soleil': (0, 1), 'nuageux': (2, 3), 'brouillard': (45, 48),
    'pluie': (51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82),
    'neige': (71, 73, 75, 77, 85, 86), 'orage': (95, 96, 99)}.items() for code in codes}

# Seuils — pluie cumulée (mm) et rafale de vent (km/h) sur le jour.
SEUIL_PLUIE_MM = 5
SEUIL_VENT_KMH = 40
#: ACHT1901 — travaux exposés : la pose, et le travail électrique.
TYPES_ELECTRIQUES = ('raccordement', 'mise_en_service', 'reverification_62446')
NATURE_POSE, NATURE_ELECTRICITE = 'pose', 'electricite'
#: Une prévision reste lisible jusqu'au jour visé (balayage à J-3 compris).
CACHE_PREVISION_TTL_S = 4 * 24 * 3600
#: ~1 km : assez pour « pluie sur le chantier », une clé par site et par jour.
COORD_PRECISION = 2
_JOURS = ('lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche')


@lru_cache(maxsize=1024)
def _ville_situee(texte):
    from apps.parametres.villes_resolution import resoudre_ville
    lu = resoudre_ville(texte)
    return (lu['ville'], *lu['coords']) if lu['statut'] in ('exacte', 'corrigee') else None


def point_meteo(lat, lng, ville):
    """Décision du 24/12/2026 — où lire la météo d'un chantier : son site, à
    défaut sa VILLE (table des villes du dépôt, aucun appel). ``source`` dit
    ``'site'`` ou ``'ville'`` ; ville inconnue ou ambiguë : aucun point."""
    if lat is not None and lng is not None:
        return {'lat': lat, 'lng': lng, 'ville': ville or None, 'source': 'site'}
    situee = _ville_situee(ville) if ville else None
    if situee is None:
        return {'lat': None, 'lng': None, 'ville': ville or None, 'source': None}
    return {'lat': situee[1], 'lng': situee[2], 'ville': situee[0], 'source': 'ville'}


def cle_prevision(lat, lng, jour):
    return (f'acht1901:prevision:{round(float(lat), COORD_PRECISION)}:'
            f'{round(float(lng), COORD_PRECISION)}:{jour.isoformat()}')


def _memoriser(lat, lng, jour, prevision):
    """Range une prévision LUE dans le cache ; ne lève jamais (confort)."""
    try:
        from django.core.cache import cache
        cache.set(cle_prevision(lat, lng, jour), prevision, CACHE_PREVISION_TTL_S)
    except Exception as exc:  # pragma: no cover - cache indisponible
        logger.info('Prévision non mise en cache : %s', exc)


def _fetch_json(url, params):
    """GET JSON best-effort (requests si dispo, sinon urllib). Renvoie None
    sur tout échec réseau/parsing — ne lève JAMAIS."""
    try:
        import requests as _requests
    except ImportError:
        import json as _json
        import urllib.parse as _urllib_parse
        import urllib.request as _urllib_request
        full_url = f"{url}?{_urllib_parse.urlencode(params)}"
        try:
            with _urllib_request.urlopen(full_url, timeout=_TIMEOUT_S) as resp:
                return _json.loads(resp.read().decode())
        except Exception as exc:
            logger.info("Open-Meteo lookup failed (urllib): %s", exc)
            return None

    try:
        resp = _requests.get(url, params=params, timeout=_TIMEOUT_S)
        resp.raise_for_status()
        return resp.json()
    except Exception as exc:
        logger.info("Open-Meteo lookup failed (requests): %s", exc)
        return None


def _ciel_et_temperature(daily, rang):
    """ACHT1940 — code du ciel et température maximale du jour ``rang`` ; une
    valeur que la source n'a pas donnée n'a pas de clé."""
    lu = {}
    for cle, champ in (('code_ciel', 'weather_code'), ('temperature_max_c', 'temperature_2m_max')):
        valeurs = daily.get(champ) or []
        if rang < len(valeurs) and valeurs[rang] is not None:
            lu[cle] = valeurs[rang]
    return lu


def ciel_du_jour(prevision):
    """ACHT1940 — ``(ciel, temperature_c)`` d'une prévision lue : mot-clé du
    ciel et degrés arrondis ; ``None`` pour ce qui n'est pas connu."""
    degres = prevision.get('temperature_max_c')
    return (_CIEL_PAR_CODE.get(prevision.get('code_ciel')),
            None if degres is None else round(degres))


def ciels_par_jour(lus):
    """ACHT1940 — le ciel des travaux LUS (liste ``lus`` de ``risques_meteo``) :
    une ligne par jour et par lieu, les lignes identiques réunies, jamais une
    moyenne entre deux villes. Ni ciel ni température connus : aucune ligne."""
    lignes = {(t['jour'], t.get('source') or 'site', t.get('ville') or '', *ciel_du_jour(t['prevision']))
              for t in lus}
    connues = [x for x in lignes if x[3] is not None or x[4] is not None]
    connues.sort(key=lambda x: (*x[:3], x[3] or '', x[4] if x[4] is not None else -100))
    return [{'date': jour.isoformat(), 'ville': ville or None, 'source': source,
             'ciel': ciel, 'temperature_c': degres}
            for jour, source, ville, ciel, degres in connues]


def fetch_forecast(lat, lng, target_date):
    """Prévision quotidienne (pluie cumulée mm, rafale de vent max km/h) pour
    ``target_date`` (date) au point (lat, lng). Renvoie
    {"precipitation_mm": float, "windgusts_kmh": float}, avec ``code_ciel`` et
    ``temperature_max_c`` quand la source les donne, ou None si le point
    GPS manque, la date est hors couverture, ou l'API échoue."""
    if lat is None or lng is None or target_date is None:
        return None
    data = _fetch_json(_OPEN_METEO_URL, {
        'latitude': float(lat), 'longitude': float(lng),
        'daily': _CHAMPS_DU_JOUR,
        'timezone': 'Africa/Casablanca',
        'start_date': target_date.isoformat(),
        'end_date': target_date.isoformat(),
    })
    if not data:
        return None
    daily = data.get('daily') or {}
    try:
        precip = daily.get('precipitation_sum', [None])[0]
        vent = daily.get('windgusts_10m_max', [None])[0]
    except (IndexError, TypeError):
        return None
    if precip is None and vent is None:
        return None
    prevision = {
        'precipitation_mm': precip,
        'windgusts_kmh': vent,
        **_ciel_et_temperature(daily, 0),
    }
    _memoriser(lat, lng, target_date, prevision)   # ACHT1901 — lue sans réseau ensuite
    return prevision


def memoriser_previsions(lat, lng, debut, nb_jours=8):
    """ACHT1901 — prévisions de ``nb_jours`` jours à partir de ``debut`` en UN
    appel, rangées dans le cache jour par jour. Pour un balayage planifié
    (jamais une requête d'écran). Renvoie le nombre de jours rangés ; 0 sur
    point manquant ou panne (silencieux)."""
    if lat is None or lng is None or debut is None:
        return 0
    data = _fetch_json(_OPEN_METEO_URL, {
        'latitude': float(lat), 'longitude': float(lng),
        'daily': _CHAMPS_DU_JOUR,
        'timezone': 'Africa/Casablanca',
        'start_date': debut.isoformat(),
        'end_date': (debut + timedelta(days=nb_jours - 1)).isoformat(),
    })
    daily = (data or {}).get('daily') or {}
    ranges = 0
    try:
        for rang, (jour, precip, vent) in enumerate(zip(
                daily.get('time') or [], daily.get('precipitation_sum') or [],
                daily.get('windgusts_10m_max') or [])):
            if precip is None and vent is None:
                continue
            _memoriser(lat, lng, date.fromisoformat(jour),
                       {'precipitation_mm': precip, 'windgusts_kmh': vent,
                        **_ciel_et_temperature(daily, rang)})
            ranges += 1
    except (TypeError, ValueError):
        return ranges
    return ranges


def causes_du_risque(forecast):
    """ACHT1901 — LA règle du risque : ``None`` sans prévision exploitable,
    sinon la liste (éventuellement vide) de ses causes, ``'pluie'`` (au moins
    ``SEUIL_PLUIE_MM`` mm) et ``'vent'`` (rafale au-dessus de
    ``SEUIL_VENT_KMH`` km/h, strictement)."""
    if not forecast:
        return None
    precip = forecast.get('precipitation_mm')
    vent = forecast.get('windgusts_kmh')
    if precip is None and vent is None:
        return None
    causes = []
    if precip is not None and precip >= SEUIL_PLUIE_MM:
        causes.append('pluie')
    if vent is not None and vent > SEUIL_VENT_KMH:
        causes.append('vent')
    return causes


def nature_exposee(type_intervention):
    """``'pose'`` / ``'electricite'`` pour un travail exposé, ``None`` sinon."""
    if type_intervention == NATURE_POSE:
        return NATURE_POSE
    return NATURE_ELECTRICITE if type_intervention in TYPES_ELECTRIQUES else None


def _texte_risque(causes, jour, ville, nature, client, source=None):
    annonce = {('pluie',): 'Pluie annoncée', ('vent',): 'Vent fort annoncé'}.get(
        tuple(causes), 'Pluie et vent fort annoncés')
    quoi = 'pose' if nature == NATURE_POSE else 'électricité'
    ou = (f' à {ville}' if ville else '') + (' (météo de la ville)' if source == 'ville' else '')
    qui = f' ({client})' if client else ''
    return f'{annonce} {_JOURS[jour.weekday()]} {jour.day}{ou} : {quoi} à revoir{qui}.'


def risques_meteo(travaux, lus=None):
    """ACHT1901 — risques des travaux datés, lus dans le SEUL cache.

    ``travaux`` : ``[{jour, type, lat, lng, ...}]`` (les autres clés sont
    rendues telles quelles). Renvoie ``(risques, connues)`` : ``risques`` =
    les travaux exposés (pose ou électricité) dont la prévision en cache
    dépasse un seuil, enrichis de ``nature``, ``causes`` et ``texte`` (clés
    ``ville`` et ``client`` lues si présentes) ; ``connues`` = nombre de
    travaux exposés dont une prévision est en cache (ajoutés à la liste
    ``lus`` si elle est donnée, avec leur ``prevision``). UN aller-retour au cache, aucun appel réseau ;
    cache en panne = rien de connu."""
    exposes = []
    for t in travaux:
        nature = nature_exposee(t.get('type'))
        if nature and t.get('lat') is not None and t.get('lng') is not None and t.get('jour'):
            exposes.append((cle_prevision(t['lat'], t['lng'], t['jour']), nature, t))
    if not exposes:
        return [], 0
    try:
        from django.core.cache import cache
        previsions = cache.get_many(sorted({cle for cle, _n, _t in exposes}))
    except Exception as exc:  # pragma: no cover - cache indisponible
        logger.info('Prévisions illisibles : %s', exc)
        return [], 0
    risques, connues = [], 0
    for cle, nature, t in exposes:
        causes = causes_du_risque(previsions.get(cle))
        if causes is None:
            continue
        connues += 1
        if lus is not None:
            lus.append({**t, 'prevision': previsions[cle]})
        if causes:
            risques.append({**t, 'prevision': previsions[cle], 'nature': nature, 'causes': causes,
                            'texte': _texte_risque(causes, t['jour'], t.get('ville'),
                                                   nature, t.get('client'), t.get('source'))})
    return risques, connues


def evaluate_risk(
        forecast, seuil_pluie_mm=SEUIL_PLUIE_MM, seuil_vent_kmh=SEUIL_VENT_KMH):
    """True si la prévision dépasse un des deux seuils, False sinon, None si
    la prévision est absente/inexploitable."""
    if (seuil_pluie_mm, seuil_vent_kmh) == (SEUIL_PLUIE_MM, SEUIL_VENT_KMH):
        causes = causes_du_risque(forecast)     # ACHT1901 — la règle unique
        return None if causes is None else bool(causes)
    if not forecast:
        return None
    precip = forecast.get('precipitation_mm')
    vent = forecast.get('windgusts_kmh')
    if precip is None and vent is None:
        return None
    return bool((precip is not None and precip >= seuil_pluie_mm)
                or (vent is not None and vent > seuil_vent_kmh))


# ── PUB79 — Prévision de TEMPÉRATURE (canicule ⇒ déclencheur créatif pub) ────
# Même source Open-Meteo, même patron d'appel (STDLIB/``requests`` best-effort,
# repli SILENCIEUX hors-ligne) que ``fetch_forecast`` ci-dessus — jamais dupliqué,
# juste un autre paramètre ``daily``. Seuil par défaut : 38 °C (canicule Maroc).
SEUIL_TEMPERATURE_C = 38


def fetch_temperature_forecast(lat, lng, target_date):
    """PUB79 — Prévision de température MAXIMALE (°C) pour ``target_date`` au
    point (lat, lng) — même source/garanties que ``fetch_forecast`` (panne
    réseau/coordonnées manquantes → ``None`` SILENCIEUX, jamais une exception).
    Renvoie ``{"temperature_max_c": float}`` ou ``None``."""
    if lat is None or lng is None or target_date is None:
        return None
    data = _fetch_json(_OPEN_METEO_URL, {
        'latitude': float(lat), 'longitude': float(lng),
        'daily': 'temperature_2m_max',
        'timezone': 'Africa/Casablanca',
        'start_date': target_date.isoformat(),
        'end_date': target_date.isoformat(),
    })
    if not data:
        return None
    daily = data.get('daily') or {}
    try:
        temp_max = daily.get('temperature_2m_max', [None])[0]
    except (IndexError, TypeError):
        return None
    if temp_max is None:
        return None
    return {'temperature_max_c': temp_max}


def evaluate_canicule(forecast, seuil_temp_c=SEUIL_TEMPERATURE_C):
    """PUB79 — True si la température MAX prévue franchit ``seuil_temp_c``
    (canicule), False sinon, None si la prévision est absente/inexploitable
    (jamais un skip muet côté appelant — ``None`` reste distinguable de
    « pas de canicule »)."""
    if not forecast:
        return None
    temp = forecast.get('temperature_max_c')
    if temp is None:
        return None
    return temp >= seuil_temp_c
