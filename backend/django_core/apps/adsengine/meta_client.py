"""ENG4 — Client Meta Marketing API v25 (httpx).

SÉCURITÉ (extension permanente de la règle #3) : toute création de campagne /
adset / ad naît **TOUJOURS** ``status='PAUSED'`` — la valeur est codée EN DUR
dans le corps de chaque méthode de création, jamais un paramètre ni un kwarg par
défaut. Les signatures de création n'acceptent AUCUN ``status`` (le passer lève
``TypeError``, garanti par le langage) et, par défense en profondeur, tout
``status`` glissé via ``extra_fields`` est retiré puis réécrit en ``PAUSED``.

**Aucune méthode d'activation / dé-pause n'existe dans ce client** — c'est
volontaire et vérifié par test. Le token vient de ``MetaConnection.credentials``
(System-User long-lived) et voyage dans l'en-tête ``Authorization: Bearer`` —
jamais dans l'URL (aucune fuite de secret dans les logs/query strings).

Aucune dépendance pip nouvelle : ``httpx`` est déjà épinglé.
"""
from __future__ import annotations

import base64
import json
import logging
import time

import httpx

# Version figée de l'API Marketing (recherche 16/07 : v25). SOURCE UNIQUE :
# ADSENG2 l'a extraite dans ``api_version`` (plain-constant, sans dépendance)
# pour que l'émetteur CAPI côté ventes partage EXACTEMENT la même version — plus
# jamais deux littéraux divergents. Ré-exportée ici pour les importeurs existants.
from . import api_version as _api_version

GRAPH_BASE_URL = _api_version.GRAPH_BASE_URL
GRAPH_VERSION = _api_version.GRAPH_VERSION  # ré-export (tests adseng2)

logger = logging.getLogger(__name__)

# Statut FORCÉ de toute création — codé en dur, jamais surchargeable.
FORCED_STATUS = 'PAUSED'

# ── ADSDEEP4 — Fenêtres d'attribution, SOURCE UNIQUE ─────────────────────────
# ``action_attribution_windows`` demandé sur chaque pull d'insights de
# conversion. Fenêtres VIVANTES au 2026-07 après DEUX refontes Meta (PUB39,
# re-validées 2026-07-19 contre la doc courante) :
#   - 2026-01-12 : ``7d_view`` et ``28d_view`` SUPPRIMÉES d'Ads Manager/API —
#     la plus longue fenêtre de VUE disponible est désormais 1 j ;
#   - 2026-03 : refonte du CLICK-THROUGH, désormais LINK-CLICKS-ONLY. Les
#     interactions sociales (likes/partages/enregistrements/commentaires) et
#     l'ancien « engaged-view » (seuil abaissé de 10 s à 5 s) basculent dans une
#     fenêtre « engage-through » (ex « engaged-view », valeur API ``1d_ev``). On
#     la demande EXPLICITEMENT pour ne pas PERDRE ces conversions qui ne comptent
#     plus en click-through.
# Sources (2026) : PPC Land « Meta restricts attribution windows… » (Insights
# API) ; Jon Loomer « How Meta Ads Attribution Works in 2026 » ; adsuploader
# « Meta Click Attribution in 2026: Only Link Clicks Count Now » ; valeur API
# ``1d_ev`` = doc Ads Action Stats (Graph API v25). Les fenêtres ``7d_view``/
# ``28d_view`` demandées renvoient SILENCIEUSEMENT aucune donnée — jamais les
# coder. Un test-garde (``test_attribution_windows``) échoue si une fenêtre morte
# réapparaît, ou si la liste vivante diverge de la doc.
ATTRIBUTION_WINDOWS = ('1d_click', '7d_click', '1d_view', '1d_ev')

# Fenêtres INTERDITES (mortes en silence) — listées pour la garde uniquement,
# jamais émises.
DEAD_ATTRIBUTION_WINDOWS = ('7d_view', '28d_view')


# ── PUB35 — Attribution INCRÉMENTALE native Meta ─────────────────────────────
# Contre-vérification CAUSALE des choix du bandit : les conversions ATTRIBUÉES
# (dans la fenêtre de clic) ≠ INCRÉMENTALES (celles qui n'auraient PAS eu lieu
# sans la pub — mesurées par le modèle d'attribution incrémentale Meta, déployé
# progressivement depuis avr. 2025). La disponibilité de ces colonnes est en
# DÉPLOIEMENT PROGRESSIF côté Meta, jamais garantie pour un compte donné (surtout
# hors US) : on les DEMANDE seulement si un probe les valide, sinon on dégrade
# proprement (aucune erreur, aucune donnée stockée). Noms candidats à revalider
# au fil du déploiement (cf. PUB39 pour les fenêtres d'attribution).
INCREMENTAL_ATTRIBUTION_FIELDS = (
    'incremental_conversions',
    'incremental_conversion_value',
)


def _incremental_to_float(value):
    """PUB35 — Une métrique incrémentale peut arriver en scalaire OU en liste
    façon AdsActionStats (``[{'value': ..}]``). Renvoie un float agrégé, ou
    ``None`` si illisible (jamais d'exception)."""
    if value in (None, ''):
        return None
    if isinstance(value, list):
        total = None
        for item in value:
            if not isinstance(item, dict):
                continue
            try:
                total = (total or 0.0) + float(item.get('value'))
            except (TypeError, ValueError):
                continue
        return total
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def parse_incremental_attribution(row):
    """PUB35 — Extrait les métriques d'attribution incrémentale d'une ligne
    d'insight (dict). Renvoie un dict ``{champ: float}`` des SEULES clés présentes
    et lisibles, ou ``{}`` si aucune (compte sans la colonne → dégradation
    propre : rien n'est stocké, aucun affichage incrémental)."""
    row = row or {}
    out = {}
    for field in INCREMENTAL_ATTRIBUTION_FIELDS:
        if field in row:
            val = _incremental_to_float(row[field])
            if val is not None:
                out[field] = val
    return out


# ── Taxonomie d'erreurs ──────────────────────────────────────────────────────
# ── ADSDEEP5 — Budgeteur de rate-limit ───────────────────────────────────────
# Seuil (%) d'utilisation au-delà duquel on RALENTIT la boucle AVANT de heurter
# l'erreur 613 (BUC compte). Meta scale les limites au spend : un petit compte
# atteint vite le plafond, d'où un backoff préventif plutôt que réactif.
THROTTLE_SLOWDOWN_PCT = 90.0
# Pause (s) injectée avant une requête quand l'usage connu franchit le seuil.
THROTTLE_SLEEP_SECONDS = 2.0
# Préfixe de clé de cache où l'état d'usage le plus récent est mémorisé PAR
# compte (lu par ``wiring-health`` — le client vit le temps d'une synchro).
THROTTLE_CACHE_PREFIX = 'adsengine-throttle'
THROTTLE_CACHE_TTL = 3600  # 1 h — au-delà l'info est périmée (fenêtre BUC = 1 h)


def _to_pct(value):
    """Convertit une valeur d'en-tête en float (%), ou None si illisible."""
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def parse_usage_headers(headers):
    """ADSDEEP5 — Extrait l'état d'usage des en-têtes de rate-limit Meta.

    Lit ``X-FB-Ads-Insights-Throttle`` (``app_id_util_pct``/``acc_id_util_pct``/
    ``ads_api_access_tier``), ``X-Ad-Account-Usage`` (``acc_id_util_pct``) et
    ``X-Business-Use-Case-Usage`` (par type : ``call_count``/``total_cputime``/
    ``total_time``/``estimated_time_to_regain_access``). Renvoie un dict
    ``{usage_pct, insights_throttle, account_usage, buc, tier}`` où ``usage_pct``
    est le MAX de tous les pourcentages connus (le budget le plus contraint).
    Robuste à un en-tête absent ou à un JSON illisible (ignoré)."""
    import json as _json

    headers = headers or {}
    pcts = []
    insights_throttle = {}
    account_usage = {}
    buc = {}
    tier = ''

    raw_throttle = headers.get('X-FB-Ads-Insights-Throttle')
    if raw_throttle:
        try:
            insights_throttle = _json.loads(raw_throttle) or {}
        except (ValueError, TypeError):
            insights_throttle = {}
        for key in ('app_id_util_pct', 'acc_id_util_pct'):
            p = _to_pct(insights_throttle.get(key))
            if p is not None:
                pcts.append(p)
        tier = insights_throttle.get('ads_api_access_tier', '') or ''

    raw_acct = headers.get('X-Ad-Account-Usage')
    if raw_acct:
        try:
            account_usage = _json.loads(raw_acct) or {}
        except (ValueError, TypeError):
            account_usage = {}
        p = _to_pct(account_usage.get('acc_id_util_pct'))
        if p is not None:
            pcts.append(p)

    raw_buc = headers.get('X-Business-Use-Case-Usage')
    if raw_buc:
        try:
            buc = _json.loads(raw_buc) or {}
        except (ValueError, TypeError):
            buc = {}
        for entries in (buc or {}).values():
            for entry in (entries or []):
                if not isinstance(entry, dict):
                    continue
                for key in ('call_count', 'total_cputime', 'total_time'):
                    p = _to_pct(entry.get(key))
                    if p is not None:
                        pcts.append(p)

    return {
        'usage_pct': max(pcts) if pcts else None,
        'insights_throttle': insights_throttle,
        'account_usage': account_usage,
        'buc': buc,
        'tier': tier,
    }


def rate_limit_status(ad_account_id):
    """ADSDEEP5 — État d'usage rate-limit mémorisé pour un compte (lu par
    ``wiring-health``). Renvoie ``{usage_pct, tier, throttled}`` ou ``None`` si
    aucune réponse récente n'a été observée. ``throttled`` = usage ≥ seuil."""
    if not ad_account_id:
        return None
    try:
        from django.core.cache import cache
        state = cache.get(f'{THROTTLE_CACHE_PREFIX}:{ad_account_id}')
    except Exception:  # noqa: BLE001 — cache indisponible (D-ENF22-BLE001)
        logger.warning("meta_client.rate_limit_status : erreur ignorée (mode dégradé)", exc_info=True)
        return None
    if not state:
        return None
    pct = state.get('usage_pct')
    return {
        'usage_pct': pct,
        'tier': state.get('tier', ''),
        'throttled': bool(pct is not None and pct >= THROTTLE_SLOWDOWN_PCT),
    }


class MetaError(Exception):
    """Erreur générique côté client Meta (réseau, ou non classée)."""

    def __init__(self, message, *, code=None, subcode=None):
        super().__init__(message)
        self.code = code
        self.subcode = subcode


class MetaAuthError(MetaError):
    """Token expiré / invalide / permissions insuffisantes (code 190, HTTP 401)."""


class MetaRateLimitError(MetaError):
    """Limite de débit atteinte (codes 4/17/32/613, HTTP 429) — transitoire."""


class MetaAPIError(MetaError):
    """Autre erreur applicative renvoyée par l'API Meta."""


class MetaClient:
    """Client minimal de l'API Marketing v25.

    LECTURES : campagnes / adsets / ads / insights.
    CRÉATIONS : campagne / adset / ad — TOUJOURS PAUSED, jamais activables.

    Le client est injectable (``http_client=`` un ``httpx.Client``) pour être
    testé sans réseau (``httpx.MockTransport``).
    """

    def __init__(self, *, access_token, ad_account_id=None, page_id=None,
                 ig_user_id=None, base_url=GRAPH_BASE_URL, http_client=None,
                 max_retries=3, backoff_base=0.5):
        if not access_token:
            raise MetaAuthError(
                "Token Meta manquant : connexion non configurée ou désactivée.")
        self._token = access_token
        self.ad_account_id = ad_account_id
        self.page_id = page_id
        self.ig_user_id = ig_user_id
        self._base_url = base_url.rstrip('/')
        self._client = http_client or httpx.Client(timeout=30.0)
        self._owns_client = http_client is None
        self._max_retries = max_retries
        self._backoff_base = backoff_base
        # ADSDEEP5 — état d'usage rate-limit le plus récent (rempli à chaque
        # réponse). ``usage_pct`` guide le backoff préventif AVANT le 613.
        self.usage_state = {}

    @classmethod
    def from_connection(cls, connection, **kwargs):
        """Construit un client depuis une ``MetaConnection`` (token write-only).

        Lève ``MetaAuthError`` si aucun ``access_token`` n'est présent — le
        moteur no-ope proprement en amont (jamais d'appel réseau sans token).
        """
        token = (connection.credentials or {}).get('access_token')
        return cls(
            access_token=token,
            ad_account_id=connection.ad_account_id or None,
            page_id=connection.page_id or None,
            ig_user_id=getattr(connection, 'ig_user_id', '') or None,
            **kwargs,
        )

    # ── Transport (retry/backoff + classification d'erreurs) ─────────────────
    def _account_edge(self, edge):
        if not self.ad_account_id:
            raise MetaError("ad_account_id manquant sur la connexion Meta.")
        acct = self.ad_account_id
        if not str(acct).startswith('act_'):
            acct = f'act_{acct}'
        return f'{acct}/{edge}'

    def _page_edge(self, edge):
        """ADSDEEP49 — Chemin d'un edge de la Page (``<page_id>/<edge>``). Lève si
        la connexion n'a pas de ``page_id`` (aucun appel sur une Page inconnue)."""
        if not self.page_id:
            raise MetaError("page_id manquant sur la connexion Meta.")
        return f'{self.page_id}/{edge}'

    def _ig_edge(self, edge):
        """ADSDEEP55 — Chemin d'un edge du compte IG (``<ig_user_id>/<edge>``).
        Lève si la connexion n'a pas d'``ig_user_id`` (aucun appel sur un compte
        Instagram inconnu — tout le pan IG no-ope proprement en amont)."""
        if not self.ig_user_id:
            raise MetaError("ig_user_id manquant sur la connexion Meta.")
        return f'{self.ig_user_id}/{edge}'

    def _sleep(self, attempt):
        if self._backoff_base:
            time.sleep(self._backoff_base * (2 ** (attempt - 1)))

    def _classify(self, resp):
        try:
            error = (resp.json() or {}).get('error', {}) or {}
        except ValueError:
            error = {}
        code = error.get('code')
        subcode = error.get('error_subcode')
        message = error.get('message') or f'HTTP {resp.status_code}'
        if code == 190 or resp.status_code == 401:
            return MetaAuthError(
                f'Token Meta expiré ou invalide : {message}',
                code=code, subcode=subcode)
        if code in (4, 17, 32, 613) or resp.status_code == 429:
            return MetaRateLimitError(
                f'Limite de débit Meta : {message}', code=code, subcode=subcode)
        return MetaAPIError(
            f'Erreur API Meta : {message}', code=code, subcode=subcode)

    def _maybe_throttle(self):
        """ADSDEEP5 — Backoff PRÉVENTIF : si le dernier usage connu franchit le
        seuil, on dort brièvement AVANT la requête (évite de heurter le 613)."""
        pct = (self.usage_state or {}).get('usage_pct')
        if pct is not None and pct >= THROTTLE_SLOWDOWN_PCT:
            if THROTTLE_SLEEP_SECONDS:
                time.sleep(THROTTLE_SLEEP_SECONDS)

    def _record_usage(self, resp):
        """Mémorise l'état d'usage des en-têtes de la réponse (sur l'instance +
        cache par compte pour ``wiring-health``). Best-effort, jamais bloquant."""
        try:
            state = parse_usage_headers(getattr(resp, 'headers', {}) or {})
        except Exception:  # noqa: BLE001 — l'usage n'empêche jamais la requête (D-ENF22-BLE001)
            logger.warning("meta_client.MetaClient._record_usage : erreur ignorée (mode dégradé)", exc_info=True)
            return
        if state.get('usage_pct') is None and not state.get('insights_throttle'):
            return
        self.usage_state = state
        if not self.ad_account_id:
            return
        try:
            from django.core.cache import cache
            cache.set(
                f'{THROTTLE_CACHE_PREFIX}:{self.ad_account_id}',
                state, THROTTLE_CACHE_TTL)
        except Exception:  # noqa: BLE001 — cache indisponible : no-op (D-ENF22-BLE001)
            logger.warning("meta_client.MetaClient._record_usage : erreur ignorée (mode dégradé)", exc_info=True)

    # AACQ17 — l'API Graph n'a AUCUNE idempotence : rejouer un POST dont la
    # réponse s'est perdue (timeout de lecture, 5xx) peut créer DEUX objets /
    # publier DEUX fois. Seuls les GET (et cette liste blanche justifiée) sont
    # rejoués. Liste blanche : ``<nœud>/insights`` en POST = démarrage d'un
    # RAPPORT asynchrone (``insights_backfill``), sans aucun effet visible.
    _REPLAYABLE_POST_SUFFIXES = ('/insights',)
    LOST_RESPONSE_FR = (
        "Réponse de Meta perdue après l'envoi : l'écriture a pu être faite — "
        "vérifier dans Meta avant de relancer (aucune relance automatique).")

    def _replayable(self, method, path):
        if str(method).upper() == 'GET':
            return True
        clean = '/' + str(path).strip('/')
        return any(clean.endswith(sfx) for sfx in self._REPLAYABLE_POST_SUFFIXES)

    def _request(self, method, path, *, params=None, data=None):
        url = f'{self._base_url}/{path.lstrip("/")}'
        # Token dans l'en-tête (jamais dans l'URL) : aucun secret en query string.
        headers = {'Authorization': f'Bearer {self._token}'}
        replayable = self._replayable(method, path)
        attempt = 0
        while True:
            attempt += 1
            self._maybe_throttle()
            try:
                resp = self._client.request(
                    method, url, params=params, data=data, headers=headers)
            except httpx.ConnectError as exc:
                # Connexion jamais établie : la requête n'a pas atteint Meta,
                # la rejouer ne peut rien dupliquer.
                if attempt <= self._max_retries:
                    self._sleep(attempt)
                    continue
                raise MetaError(f'Erreur réseau Meta : {exc}') from exc
            except httpx.TransportError as exc:
                if replayable and attempt <= self._max_retries:
                    self._sleep(attempt)
                    continue
                if not replayable:
                    raise MetaError(self.LOST_RESPONSE_FR) from exc
                raise MetaError(f'Erreur réseau Meta : {exc}') from exc
            self._record_usage(resp)
            if resp.status_code >= 400:
                err = self._classify(resp)
                # Limite de débit : Meta a REFUSÉ la requête (rien d'écrit) —
                # rejouable même en POST. Un 5xx sur un POST : réponse perdue.
                rate_limited = isinstance(err, MetaRateLimitError)
                server_error = resp.status_code >= 500
                if ((rate_limited or (server_error and replayable))
                        and attempt <= self._max_retries):
                    self._sleep(attempt)
                    continue
                if server_error and not replayable and not rate_limited:
                    raise MetaError(
                        self.LOST_RESPONSE_FR,
                        code=getattr(err, 'code', None),
                        subcode=getattr(err, 'subcode', None)) from err
                raise err
            try:
                return resp.json()
            except ValueError:
                return {}

    # ── Lectures ─────────────────────────────────────────────────────────────
    # Champs demandés PAR DÉFAUT à l'API Graph pour la synchro des miroirs.
    # SANS ``fields`` explicite, un edge Graph ne renvoie que ``id`` — d'où des
    # miroirs sans nom/statut/objectif/budget (colonnes vides à l'écran). On
    # demande donc exactement ce que ``sync.py`` exploite pour chaque niveau.
    CAMPAIGN_SYNC_FIELDS = (
        'id', 'name', 'status', 'effective_status', 'objective',
        'daily_budget', 'lifetime_budget')
    ADSET_SYNC_FIELDS = (
        'id', 'name', 'status', 'effective_status', 'campaign_id',
        'daily_budget', 'lifetime_budget')
    AD_SYNC_FIELDS = ('id', 'name', 'status', 'effective_status', 'adset_id')

    def get_account(self, *, fields=None):
        """Nœud du compte publicitaire (LECTURE) — ex. sa devise (``currency``,
        ISO-4217) : Meta rapporte TOUS les montants dans la devise du compte."""
        if not self.ad_account_id:
            raise MetaError("ad_account_id manquant sur la connexion Meta.")
        acct = self.ad_account_id
        if not str(acct).startswith('act_'):
            acct = f'act_{acct}'
        payload = self._request(
            'GET', acct, params={'fields': ','.join(fields or ('currency',))})
        return payload if isinstance(payload, dict) else {}

    # PUB97 / ERR-PUB97-MONTANT-DU-PRIS-POUR-SOLDE — champs de trésorerie du
    # nœud de compte. Référence Marketing API (nœud « Ad Account », table
    # « Fields », lue le 09/12/2026) — jamais devinés :
    #   * ``balance`` = « Bill amount due for this Ad Account. » : le MONTANT DÛ
    #     (il MONTE avec la dépense). Ce n'est PAS de l'argent restant ;
    #   * ``is_prepay_account`` = « If this ad account is a prepay. Other option
    #     would be a postpay account. » ;
    #   * ``spend_cap`` = « The maximum amount that can be spent by this Ad
    #     Account. When the amount is reached, all delivery stops. A value of 0
    #     means no spending-cap. » ;
    #   * ``amount_spent`` = « Current amount spent by the account with respect
    #     to spend_cap. Or total amount in the absence of spend_cap. » ;
    #   * ``funding_source_details`` : ``TYPE`` (type du moyen de paiement) et
    #     ``DISPLAY_STRING`` (« How the payment method is shown ») — ses seuls
    #     montants documentés sont ceux des coupons.
    # AUCUN champ documenté ne donne les fonds prépayés restants. Le seul
    # « argent restant avant l'arrêt de la diffusion » documenté est
    # ``spend_cap − amount_spent``, quand le compte a un plafond de dépense.
    # Montants en unités MINEURES (centimes) de la devise du compte.
    ACCOUNT_BALANCE_FIELDS = (
        'balance', 'spend_cap', 'amount_spent', 'currency',
        'funding_source_details', 'is_prepay_account')
    # Repli : mêmes champs SANS ``is_prepay_account`` (Meta le réserve aux
    # jetons ayant la tâche ADVERTISE/MANAGE sur le compte) — le mode de
    # paiement reste alors inconnu, jamais deviné.
    ACCOUNT_BALANCE_FIELDS_SANS_MODE = (
        'balance', 'spend_cap', 'amount_spent', 'currency',
        'funding_source_details')
    # ``funding_source_details.type`` — noms de l'énumération documentée.
    FUNDING_TYPE_NAMES = {
        0: 'UNSET', 1: 'CREDIT_CARD', 2: 'FACEBOOK_WALLET',
        3: 'FACEBOOK_PAID_CREDIT', 4: 'FACEBOOK_EXTENDED_CREDIT', 5: 'ORDER',
        6: 'INVOICE', 7: 'FACEBOOK_TOKEN', 8: 'EXTERNAL_FUNDING', 9: 'FEE',
        10: 'FX', 11: 'DISCOUNT', 12: 'PAYPAL_TOKEN',
        13: 'PAYPAL_BILLING_AGREEMENT', 14: 'FS_NULL', 15: 'EXTERNAL_DEPOSIT',
        16: 'TAX', 17: 'DIRECT_DEBIT', 18: 'DUMMY', 19: 'ALTPAY',
        20: 'STORED_BALANCE',
    }

    @staticmethod
    def _minor_to_major(value):
        """Convertit une unité mineure Meta (centimes, str) en majeure (Decimal),
        ou ``None`` si absente/illisible (dégradation propre)."""
        from decimal import Decimal, InvalidOperation
        if value in (None, ''):
            return None
        try:
            return (Decimal(str(value)) / Decimal('100')).quantize(
                Decimal('0.01'))
        except (InvalidOperation, ValueError, TypeError):
            return None

    @staticmethod
    def _to_bool_or_none(value):
        """Booléen Graph (bool, ou 'true'/'false') → bool ; absent/illisible →
        ``None`` (jamais deviné)."""
        if isinstance(value, bool):
            return value
        if isinstance(value, str):
            low = value.strip().lower()
            if low in ('true', '1'):
                return True
            if low in ('false', '0'):
                return False
        return None

    def get_account_balance(self):
        """PUB97 — Trésorerie du compte publicitaire (LECTURE).

        Renvoie un dict normalisé (montants en unités MAJEURES de la devise du
        compte) ::

            {'currency': str,
             'is_prepay_account': bool|None,   # None = non communiqué
             'amount_due': Decimal|None,       # champ Graph ``balance``
             'spend_cap': Decimal|None, 'amount_spent': Decimal|None,
             'funding_type': int|None, 'funding_type_name': str,
             'funding_display': str,
             'funds_left': Decimal|None, 'funds_left_source': str}

        ``amount_due`` est le MONTANT DÛ (« Bill amount due ») : il monte avec
        la dépense, ce n'est jamais un solde restant (ERR-PUB97-MONTANT-DU-
        PRIS-POUR-SOLDE) — d'où son nom, et l'absence de clé ``balance``.

        ``funds_left`` est le SEUL chiffre sur lequel un runway peut être
        calculé. Il n'est rempli que pour un compte PRÉPAYÉ confirmé
        (``is_prepay_account`` vrai) ayant un plafond de dépense
        (``spend_cap`` > 0) et un ``amount_spent`` lisible : ``spend_cap −
        amount_spent`` (borné à 0), source ``anomaly.FUNDS_SOURCE_SPEND_CAP``.
        Partout ailleurs (post-payé, mode inconnu, prépayé sans plafond) il
        vaut ``None`` et ``funds_left_source`` ``''`` : l'appelant marque la
        surveillance dégradée, sans alarme.

        Si Meta refuse la lecture avec ``is_prepay_account`` (champ réservé à
        certaines tâches du jeton), on relit SANS ce champ : mode de paiement
        inconnu. Une panne d'auth/débit n'est jamais masquée par ce repli."""
        from decimal import Decimal

        from .anomaly import FUNDS_SOURCE_SPEND_CAP

        try:
            payload = self.get_account(fields=self.ACCOUNT_BALANCE_FIELDS)
        except MetaAPIError:
            payload = self.get_account(
                fields=self.ACCOUNT_BALANCE_FIELDS_SANS_MODE)
        is_prepay = self._to_bool_or_none(payload.get('is_prepay_account'))
        spend_cap = self._minor_to_major(payload.get('spend_cap'))
        amount_spent = self._minor_to_major(payload.get('amount_spent'))

        fsd = payload.get('funding_source_details')
        fsd = fsd if isinstance(fsd, dict) else {}
        try:
            funding_type = int(fsd.get('type'))
        except (TypeError, ValueError):
            funding_type = None

        funds_left, source = None, ''
        if (is_prepay is True and spend_cap is not None and spend_cap > 0
                and amount_spent is not None):
            funds_left = max(spend_cap - amount_spent, Decimal('0.00'))
            source = FUNDS_SOURCE_SPEND_CAP
        return {
            'currency': payload.get('currency') or '',
            'is_prepay_account': is_prepay,
            'amount_due': self._minor_to_major(payload.get('balance')),
            'spend_cap': spend_cap,
            'amount_spent': amount_spent,
            'funding_type': funding_type,
            'funding_type_name': self.FUNDING_TYPE_NAMES.get(funding_type, ''),
            'funding_display': str(fsd.get('display_string') or '')[:120],
            'funds_left': funds_left,
            'funds_left_source': source,
        }

    # PUB101 — santé du compte : codes Meta ``account_status`` / ``disable_reason``
    # traduits en libellés FR. Un compte ≠ ACTIF (1) ressemble à une panne de
    # données — on le LIT plutôt que de le deviner. Codes : dossier Graph API
    # AdAccount (jamais devinés en dur ailleurs).
    ACCOUNT_STATUS_FR = {
        1: 'Actif', 2: 'Désactivé', 3: 'Impayé (non réglé)',
        7: 'En revue de risque', 8: 'En attente de règlement',
        9: 'Période de grâce', 100: 'Fermeture en attente',
        101: 'Fermé', 201: 'Actif (tout)', 202: 'Fermé (tout)',
    }
    DISABLE_REASON_FR = {
        0: '', 1: 'Politique d\'intégrité des annonces',
        2: 'Revue propriété intellectuelle', 3: 'Risque de paiement',
        4: 'Compte gris fermé', 5: 'Revue AFC', 6: 'Intégrité business (RAR)',
        7: 'Fermeture permanente', 8: 'Compte revendeur inutilisé',
        9: 'Compte inutilisé',
    }
    # Statuts SAINS (aucune alerte). Tout autre statut connu déclenche une alerte.
    ACCOUNT_STATUS_HEALTHY = frozenset({1, 201})
    ACCOUNT_HEALTH_FIELDS = ('account_status', 'disable_reason', 'name')

    def get_account_health(self):
        """PUB101 — Santé du compte publicitaire (LECTURE).

        Renvoie ``{'account_status': int|None, 'account_status_label': str,
        'disable_reason': int|None, 'disable_reason_label': str,
        'is_healthy': bool, 'name': str}``. Dégradation propre si l'API n'expose
        pas le statut (``account_status`` None → ``is_healthy`` True, pas
        d'alarme : on ne devine pas une panne)."""
        payload = self.get_account(fields=self.ACCOUNT_HEALTH_FIELDS)
        raw_status = payload.get('account_status')
        raw_reason = payload.get('disable_reason')
        try:
            status = int(raw_status) if raw_status is not None else None
        except (TypeError, ValueError):
            status = None
        try:
            reason = int(raw_reason) if raw_reason is not None else None
        except (TypeError, ValueError):
            reason = None
        return {
            'account_status': status,
            'account_status_label': self.ACCOUNT_STATUS_FR.get(
                status, '') if status is not None else '',
            'disable_reason': reason,
            'disable_reason_label': self.DISABLE_REASON_FR.get(reason, ''),
            'is_healthy': status is None or status in self.ACCOUNT_STATUS_HEALTHY,
            'name': payload.get('name') or '',
        }

    def get_campaigns(self, *, fields=None, limit=None):
        return self._read_list(self._account_edge('campaigns'),
                               fields=fields or self.CAMPAIGN_SYNC_FIELDS,
                               limit=limit)

    def get_adsets(self, *, fields=None, limit=None):
        return self._read_list(self._account_edge('adsets'),
                               fields=fields or self.ADSET_SYNC_FIELDS,
                               limit=limit)

    def get_ads(self, *, fields=None, limit=None):
        return self._read_list(self._account_edge('ads'),
                               fields=fields or self.AD_SYNC_FIELDS,
                               limit=limit)

    def get_insights(self, object_id, *, fields=None, params=None):
        """Insights d'un objet (compte/campagne/adset/ad). Renvoie la liste
        ``data`` COMPLÈTE (toutes les pages), jamais ``None``."""
        query = dict(params or {})
        if fields:
            query['fields'] = ','.join(fields)
        return self._paged(f'{object_id}/insights', params=query)

    def incremental_attribution_available(self):
        """PUB35 — ÉTAPE 1 : les colonnes d'attribution incrémentale sont-elles
        exposées pour CE compte publicitaire ? Déploiement progressif Meta →
        jamais supposé, toujours vérifié avant d'ajouter les champs à un pull
        (un champ inconnu ferait échouer TOUT l'appel insights).

        Tente une lecture minimale (hier, niveau compte) des champs incrémentaux.
        Renvoie ``True`` si l'API les accepte ET renvoie au moins une clé
        incrémentale ; ``False`` sinon (champ inconnu, erreur Graph, ou données
        absentes) — dégradation propre, jamais d'exception propagée."""
        acct = str(self.ad_account_id or '').strip()
        if not acct:
            return False
        node = acct if acct.startswith('act_') else f'act_{acct}'
        try:
            rows = self.get_insights(
                node, fields=INCREMENTAL_ATTRIBUTION_FIELDS,
                params={'date_preset': 'yesterday'})
        except MetaError:
            return False  # champ inconnu / non déployé → indisponible
        for row in rows or []:
            if parse_incremental_attribution(row):
                return True
        return False

    # ── Créatif LIVE (ADSDEEP11/12/13) ───────────────────────────────────────
    # Sous-champs du nœud ``creative`` demandés pour miroiter le créatif diffusé
    # (dossier creative-retrieval §1). ``body`` n'est PAS peuplé pour les vidéos
    # → on lit aussi ``object_story_spec``/``asset_feed_spec``.
    # FIXPUB5 (2026-07-20) — ``description`` retiré : champ mort sur le nœud
    # creative (Graph v25 → « (#100) Tried accessing nonexisting field ») ; il
    # faisait échouer 16/16 fetches EN SILENCE (le sync avale les exceptions
    # par ad). La description vit déjà dans object_story_spec/asset_feed_spec.
    CREATIVE_SUBFIELDS = (
        'id', 'body', 'title', 'call_to_action_type',
        'image_hash', 'video_id', 'thumbnail_url', 'image_url',
        'instagram_permalink_url', 'effective_object_story_id',
        'object_story_spec', 'asset_feed_spec')

    def get_ad_creative(self, ad_id):
        """ADSDEEP11 — Lit le nœud ``creative{…}`` d'une ad (le créatif LIVE).
        Renvoie le dict ``creative`` (ou ``{}``)."""
        sub = '{' + ','.join(self.CREATIVE_SUBFIELDS) + '}'
        payload = self._request(
            'GET', f'{ad_id}', params={'fields': f'creative{sub}'})
        creative = (payload or {}).get('creative')
        return creative if isinstance(creative, dict) else {}

    def get_video_source(self, video_id):
        """ADSDEEP12 — URL mp4 CDN JOUABLE d'une vidéo (``source``). EXPIRE
        ~1 h : ne JAMAIS la persister — refetch à l'affichage (cache court)."""
        payload = self._request(
            'GET', f'{video_id}',
            params={'fields': 'source,picture,length,permalink_url'})
        return payload if isinstance(payload, dict) else {}

    def get_ad_image(self, image_hash):
        """ADSDEEP12 — Métadonnées d'image par hash ; ``permalink_url`` est la
        seule URL PERMANENTE utilisable pour l'affichage (``url``/``url_128``
        sont temporaires)."""
        if not self.ad_account_id:
            raise MetaError("ad_account_id manquant sur la connexion Meta.")
        payload = self._request(
            'GET', self._account_edge('adimages'),
            params={'hashes': json.dumps([image_hash]),
                    'fields': 'hash,url,url_128,permalink_url,name,width,height'})
        data = (payload or {}).get('data') or []
        return data[0] if data else {}

    def get_ad_leads(self, ad_id, *, since_unix=None):
        """ADSDEEP18 — Leads d'une ad lead-form (``GET /<ad_id>/leads``).

        Renvoie la liste des leads (``id``/``created_time``/``field_data``/
        ``form_id``/``ad_id``). Fenêtre Meta = 90 j (les leads plus anciens sont
        supprimés côté Meta — Odoo est la seule source historique). Filtrage date
        optionnel via ``since_unix`` (``time_created > since``)."""
        params = {
            'fields': 'id,created_time,ad_id,form_id,field_data',
        }
        if since_unix is not None:
            params['filtering'] = json.dumps([{
                'field': 'time_created', 'operator': 'GREATER_THAN',
                'value': int(since_unix)}])
        return self._paged(f'{ad_id}/leads', params=params)

    def get_ad_targeting_ids(self, ad_id):
        """ADSDEEP18 — Résout ``adset_id``/``campaign_id`` d'une ad (le lead ne
        les porte pas — dossier leads-capi §1)."""
        payload = self._request(
            'GET', f'{ad_id}', params={'fields': 'adset_id,campaign_id'})
        if not isinstance(payload, dict):
            return {'adset_id': '', 'campaign_id': ''}
        return {
            'adset_id': str(payload.get('adset_id') or ''),
            'campaign_id': str(payload.get('campaign_id') or ''),
        }

    def get_ad_previews(self, ad_id, ad_format):
        """ADSDEEP13 — Snippet iframe d'aperçu Meta pour un format. L'iframe
        n'est valide que 24 h → jamais persister, refetch par affichage."""
        rows = self._paged(
            f'{ad_id}/previews', params={'ad_format': ad_format})
        return rows[0].get('body', '') if rows else ''

    # ── ADSDEEP49 — Posts ORGANIQUES de Page (lecture + cross-check ads_posts) ─
    # ``application`` permet de déduire ``created_by_app`` côté synchro : l'app ne
    # peut ÉDITER que les posts créés par elle-même (dossier organic-posts §1).
    PAGE_POST_FIELDS = (
        'id', 'message', 'created_time', 'permalink_url', 'is_published',
        'scheduled_publish_time', 'application')

    def get_page_posts(self, *, fields=None, limit=None):
        """ADSDEEP49 — Lit les posts de la Page (``GET /<page_id>/posts``).
        Renvoie la liste COMPLÈTE (toutes les pages, curseur ``after``)."""
        return self._read_list(
            self._page_edge('posts'),
            fields=fields or self.PAGE_POST_FIELDS, limit=limit)

    def get_ads_posts_ids(self):
        """ADSDEEP49 — Ensemble des IDs de TOUS les posts de la Page utilisés en
        ads (dark compris) via ``GET /<page_id>/ads_posts``. Sert au cross-check
        ``ad_linked`` (un post adossé à une pub est risqué à éditer/supprimer —
        dossier organic-posts §1)."""
        rows = self._read_list(self._page_edge('ads_posts'), fields=('id',))
        return {
            str(r.get('id') or '').strip()
            for r in rows or [] if isinstance(r, dict) and r.get('id')}

    def _read_list(self, path, *, fields=None, limit=None):
        params = {}
        if fields:
            params['fields'] = ','.join(fields)
        if limit is not None:
            params['limit'] = limit
        return self._paged(path, params=params or None)

    def _paged(self, path, *, params=None):
        """Suit la pagination Graph (curseur ``paging.cursors.after``) et
        concatène TOUTES les pages. Sans cela, seule la 1re page (~25 lignes) est
        lue → dépense TRONQUÉE dès qu'un objet a un historique long (insights
        ventilés par jour sur plusieurs mois : ex. 600 $ affichés au lieu du
        total réel). Le curseur voyage en paramètre ``after`` (jamais l'URL
        ``next`` renvoyée par Graph, qui embarque le token en clair). Borne dure
        anti-boucle."""
        rows = []
        base = dict(params or {})
        after = None
        for _ in range(1000):  # borne dure (~25k lignes) — jamais infini
            query = dict(base)
            if after:
                query['after'] = after
            payload = self._request('GET', path, params=query or None)
            if not isinstance(payload, dict):
                break
            rows.extend(payload.get('data', []) or [])
            paging = payload.get('paging') or {}
            after = (paging.get('cursors') or {}).get('after')
            if not after or not paging.get('next'):
                break
        return rows

    # ── Créations (TOUJOURS PAUSED — jamais de kwarg status) ─────────────────
    @staticmethod
    def _forced_status_payload(base, extra_fields):
        """Fusionne ``base`` + ``extra_fields`` puis IMPOSE ``status=PAUSED``.

        Tout ``status`` glissé dans ``extra_fields`` est retiré ; ``PAUSED`` est
        écrit EN DERNIER pour gagner sur toute valeur résiduelle. Défense en
        profondeur : les signatures publiques n'acceptent déjà aucun ``status``.
        """
        payload = dict(base)
        extras = dict(extra_fields or {})
        extras.pop('status', None)
        payload.update(extras)
        payload['status'] = FORCED_STATUS  # codé en dur, mot final
        return payload

    def create_campaign(self, *, name, objective, special_ad_categories=None,
                        extra_fields=None):
        """Crée une campagne — TOUJOURS PAUSED (aucun ``status`` acceptable)."""
        base = {
            'name': name,
            'objective': objective,
            'special_ad_categories': special_ad_categories or [],
        }
        payload = self._forced_status_payload(base, extra_fields)
        return self._request(
            'POST', self._account_edge('campaigns'), data=payload)

    def create_adset(self, *, name, campaign_id, extra_fields=None):
        """Crée un ad set — TOUJOURS PAUSED (aucun ``status`` acceptable)."""
        base = {'name': name, 'campaign_id': campaign_id}
        payload = self._forced_status_payload(base, extra_fields)
        return self._request(
            'POST', self._account_edge('adsets'), data=payload)

    def create_ad(self, *, name, adset_id, extra_fields=None):
        """Crée une ad — TOUJOURS PAUSED (aucun ``status`` acceptable)."""
        base = {'name': name, 'adset_id': adset_id}
        payload = self._forced_status_payload(base, extra_fields)
        return self._request(
            'POST', self._account_edge('ads'), data=payload)

    def duplicate_adset_with_ad(self, *, campaign_id, new_adset_name,
                                new_ad_name, creative_id,
                                adset_extra_fields=None, ad_extra_fields=None):
        """ADSDEEP37 — Duplique un ad set (+ UNE ad qui RÉUTILISE le créatif LIVE
        de la source) : 2 créations en séquence, TOUJOURS PAUSED (aucune des
        deux signatures internes n'accepte de ``status`` — même garantie que
        les créations normales, invariant permanent règle #3).

        ``creative_id`` DOIT venir d'``AdCreativeMirror.creative_meta_id``
        (dossier ADSDEEP11 — un ``AdMirror`` seul ne porte PAS le créatif, donc
        dupliquer sans passer par le miroir de créatif est impossible).
        ``adset_extra_fields`` porte la copie du budget/ciblage de la source
        (construit par l'appelant depuis le miroir — « adset = copie du payload
        miroir »). Renvoie ``{adset, ad}`` (les deux payloads Graph)."""
        adset = self.create_adset(
            name=new_adset_name, campaign_id=campaign_id,
            extra_fields=adset_extra_fields)
        new_adset_id = str((adset or {}).get('id') or '')
        if not new_adset_id:
            raise MetaError(
                "Duplication : création de l'ad set échouée (aucun id renvoyé).")
        extra = dict(ad_extra_fields or {})
        extra.pop('status', None)
        extra['creative'] = json.dumps({'creative_id': creative_id})
        ad = self.create_ad(
            name=new_ad_name, adset_id=new_adset_id, extra_fields=extra)
        return {'adset': adset, 'ad': ad}

    def create_ad_with_object_story_spec(self, *, name, adset_id,
                                         object_story_spec, extra_fields=None):
        """ADSENG30 — Crée une ad « style post » via ``object_story_spec``.

        Un ad ``object_story_spec`` (message + ``page_id``) fait créer par Meta
        le post sous-jacent EN EFFET DE BORD — c'est le chemin des tests type
        « boosted post », ENTIÈREMENT dans le scope ``ads_management`` existant
        (PAS de nouvelle App Review). La publication ORGANIQUE
        (``pages_manage_posts``) reste GATED / hors périmètre : cette méthode ne
        publie AUCUN contenu organique, elle crée un ad.

        INVARIANT PERMANENT (règle #3) : comme toutes les méthodes de création,
        elle n'accepte AUCUN ``status`` (le passer lève ``TypeError``) et FORCE
        ``status=PAUSED`` via ``_forced_status_payload`` (mot final, même défense
        en profondeur) — jamais un chemin qui puisse créer un objet ACTIF. Le
        ``object_story_spec`` est encodé JSON dans le champ ``creative`` (les
        objets imbriqués voyagent en JSON dans les paramètres de formulaire Meta).
        """
        base = {
            'name': name,
            'adset_id': adset_id,
            'creative': json.dumps({'object_story_spec': object_story_spec}),
        }
        payload = self._forced_status_payload(base, extra_fields)
        return self._request(
            'POST', self._account_edge('ads'), data=payload)

    # ── PUB117 — Écriture de CRÉATIFS (adcreatives + ad à spec dynamique) ─────
    @staticmethod
    def _encode_nested(fields):
        """Encode en JSON les valeurs IMBRIQUÉES (dict/list) d'un dict de champs
        de formulaire Meta — les objets ne voyagent pas autrement dans un
        ``application/x-www-form-urlencoded``. Un ``status`` est RETIRÉ au
        passage (défense en profondeur : aucune écriture de créatif ne porte de
        statut)."""
        encoded = {}
        for key, value in dict(fields or {}).items():
            if key == 'status':
                continue
            encoded[key] = (json.dumps(value)
                            if isinstance(value, (dict, list)) else value)
        return encoded

    def create_adcreative(self, *, name, object_story_spec=None,
                          asset_feed_spec=None, extra_fields=None):
        """PUB117 — Crée un ADCREATIVE au compte (``POST /act_<id>/adcreatives``).

        Le client savait LIRE ``object_story_spec``/``asset_feed_spec`` d'un
        créatif diffusé (miroir ADSDEEP11) mais pas en ÉCRIRE un : aucun chemin
        ne pouvait donc fabriquer un créatif neuf (seuls ``swap_ad_creative`` et
        ``boost_page_post`` en créaient un, chacun enfermé dans son propre
        scénario).

        Un adcreative est **INERTE** : il ne diffuse RIEN tant qu'aucune ad ne le
        porte — et une ad, elle, naît TOUJOURS PAUSED (``_forced_status_payload``).
        Un adcreative n'a d'ailleurs pas de ``status`` côté Graph : cette méthode
        n'en écrit donc AUCUN et n'accepte aucun kwarg ``status`` (le passer lève
        ``TypeError``, signature fermée comme toutes les écritures du client —
        invariant permanent règle #3). Un ``status`` glissé via ``extra_fields``
        est retiré, jamais réémis.

        Au moins une des deux specs est requise (fail-fast local : jamais un
        aller-retour réseau pour un créatif vide). Les objets imbriqués voyagent
        encodés JSON (``_encode_nested``)."""
        if not object_story_spec and not asset_feed_spec:
            raise MetaError(
                "create_adcreative exige object_story_spec ou asset_feed_spec.")
        base = {'name': name}
        if object_story_spec:
            base['object_story_spec'] = object_story_spec
        if asset_feed_spec:
            base['asset_feed_spec'] = asset_feed_spec
        payload = self._encode_nested({**base, **dict(extra_fields or {})})
        return self._request(
            'POST', self._account_edge('adcreatives'), data=payload)

    def create_ad_with_asset_feed_spec(self, *, name, adset_id,
                                       asset_feed_spec, object_story_spec=None,
                                       extra_fields=None):
        """PUB117 — Crée une ad à spec créative DYNAMIQUE (``asset_feed_spec``
        INLINE dans ``creative``) : Meta recombine lui-même les visuels × titres ×
        textes fournis et auto-teste les combinaisons à l'impression (chemin DCO).

        INVARIANT PERMANENT (règle #3) : comme TOUTE création d'ad, elle
        n'accepte AUCUN ``status`` (le passer lève ``TypeError``) et FORCE
        ``status=PAUSED`` via ``_forced_status_payload`` (mot final) — un
        ``status=ACTIVE`` glissé dans ``extra_fields`` est retiré puis écrasé.

        PUB-P8/C2 — l'ACTEUR est obligatoire : ``object_story_spec`` doit porter
        le ``page_id`` de la Page qui publie (le créatif partait sans acteur, ce
        que Graph refuse — et la proposition n'échouait qu'à l'application). Son
        absence est un refus LOCAL en français, jamais un aller-retour réseau.

        La VALIDATION du contenu de la spec (plafonds 10 visuels × 5 titres ×
        5 textes, exclusion mutuelle DCO ↔ rotation) appartient à ``dco.py`` et
        se fait chez l'appelant : ici on borne seulement le cas vide (fail-fast,
        aucun appel réseau pour une spec absente)."""
        if not asset_feed_spec:
            raise MetaError(
                "create_ad_with_asset_feed_spec exige un asset_feed_spec.")
        story = dict(object_story_spec or {})
        if not str(story.get('page_id') or '').strip():
            raise MetaError(
                "Créatif dynamique sans acteur : object_story_spec.page_id est "
                "obligatoire (la Page qui publie) — rien n'est envoyé à Meta.")
        base = {
            'name': name,
            'adset_id': adset_id,
            'creative': json.dumps({'asset_feed_spec': asset_feed_spec,
                                    'object_story_spec': story}),
        }
        payload = self._forced_status_payload(base, extra_fields)
        return self._request(
            'POST', self._account_edge('ads'), data=payload)

    # ── PUB122 — Upload de MÉDIAS AU COMPTE (adimages / advideos) ─────────────
    # Le client n'avait que les edges de PAGE (``upload_page_photo``/
    # ``upload_page_video``) : un média de la créathèque MinIO ne pouvait donc
    # JAMAIS devenir un ``image_hash`` / ``video_id`` de COMPTE — or ce sont ces
    # deux identifiants (et eux seuls) qu'un ``object_story_spec`` /
    # ``asset_feed_spec`` de créatif publicitaire référence.
    # Un média uploadé ne DIFFUSE rien : aucun statut n'existe sur ces edges, et
    # aucune de ces méthodes n'en écrit ni n'en accepte (règle #3).
    @staticmethod
    def image_hash_from_payload(payload):
        """Extrait le ``hash`` d'une réponse ``/adimages``.

        Graph répond sous la forme ``{"images": {"<clé>": {"hash": …, "url": …}}}``
        (la clé dépend du nom de fichier envoyé) : on prend le premier bloc plutôt
        que de deviner la clé. Repli sur un ``hash`` à la racine. Renvoie ``''``
        si la réponse n'en porte aucun (dégradation propre : l'appelant traite
        l'absence de hash comme un échec EXPLICITE, jamais comme un succès)."""
        if not isinstance(payload, dict):
            return ''
        images = payload.get('images')
        if isinstance(images, dict):
            for block in images.values():
                if isinstance(block, dict) and block.get('hash'):
                    return str(block['hash'])
        return str(payload.get('hash') or '')

    def upload_ad_image(self, *, image_bytes=None, image_url='', name='',
                        extra_fields=None):
        """PUB122 — Upload une IMAGE au compte (``POST /act_<id>/adimages``).

        Deux sources, dans cet ordre de préférence :
          * ``image_bytes`` — les octets du fichier, transmis en base64 dans le
            paramètre de formulaire ``bytes`` (le corps est un
            ``application/x-www-form-urlencoded`` : un binaire brut n'y passe pas) ;
          * ``image_url`` — une URL distante (ex. présignée MinIO) dans ``url``.

        Renvoie le payload Graph brut ; ``image_hash_from_payload`` en extrait le
        hash. Aucun ``status`` n'est jamais émis ni accepté (une image de compte
        n'a pas de statut et ne diffuse rien tant qu'aucune ad ne la porte —
        invariant permanent règle #3). Source absente ⇒ refus LOCAL (fail-fast,
        aucun aller-retour réseau)."""
        if image_bytes is None and not image_url:
            raise MetaError(
                "upload_ad_image exige image_bytes ou image_url.")
        body = {}
        if image_bytes is not None:
            body['bytes'] = base64.b64encode(image_bytes).decode('ascii')
        else:
            body['url'] = image_url
        if name:
            body['name'] = name
        extras = dict(extra_fields or {})
        extras.pop('status', None)  # jamais de statut sur un média de compte
        body.update(extras)
        return self._request(
            'POST', self._account_edge('adimages'), data=body)

    def upload_ad_video(self, *, file_url='', name='', extra_fields=None):
        """PUB122 — Upload une VIDÉO au compte (``POST /act_<id>/advideos``).

        Chemin SIMPLE d'abord : ``file_url`` (URL distante — une présignée MinIO
        suffit, Meta va chercher le fichier lui-même). Le chemin CHUNKÉ (Resumable
        Upload, pour un envoi octet par octet depuis ce process) n'est
        DÉLIBÉRÉMENT pas implémenté ici : il exige un protocole start/transfer/
        finish en plusieurs requêtes multipart, que ce client — tout en
        ``application/x-www-form-urlencoded`` — ne porte pas. À câbler le jour où
        un média n'est pas atteignable par URL.

        Renvoie le payload Graph brut (``{'id': <video_id>}``). Aucun ``status``
        n'est jamais émis ni accepté (règle #3). ``file_url`` absent ⇒ refus
        LOCAL (fail-fast, aucun appel réseau)."""
        if not file_url:
            raise MetaError(
                "upload_ad_video exige un file_url (URL atteignable par Meta ; "
                "l'upload chunké n'est pas câblé).")
        body = {'file_url': file_url}
        if name:
            body['name'] = name
        extras = dict(extra_fields or {})
        extras.pop('status', None)  # jamais de statut sur un média de compte
        body.update(extras)
        return self._request(
            'POST', self._account_edge('advideos'), data=body)

    # ── ADSDEEP34 — A/B test NATIF Meta (ad_studies, SPLIT_TEST_V2) ──────────
    # Bornes documentées (dossier §7) : 2-5 cellules, ``treatment_percentage``
    # >= 10 %, somme des cellules = 100 %. Validées ICI (fail-fast) — jamais un
    # rejet Graph tardif après un aller-retour réseau.
    AD_STUDY_MIN_CELLS = 2
    AD_STUDY_MAX_CELLS = 5
    AD_STUDY_MIN_TREATMENT_PCT = 10

    @classmethod
    def _validate_ad_study_cells(cls, cells):
        cells = list(cells or [])
        if not (cls.AD_STUDY_MIN_CELLS <= len(cells) <= cls.AD_STUDY_MAX_CELLS):
            raise MetaError(
                "Une étude SPLIT_TEST_V2 exige entre "
                f"{cls.AD_STUDY_MIN_CELLS} et {cls.AD_STUDY_MAX_CELLS} cellules "
                f"(reçu {len(cells)}).")
        total_pct = sum(float(c.get('treatment_percentage', 0) or 0) for c in cells)
        if abs(total_pct - 100) > 0.01:
            raise MetaError(
                "La somme des treatment_percentage doit faire 100 "
                f"(reçu {total_pct}).")
        for cell in cells:
            pct = float(cell.get('treatment_percentage', 0) or 0)
            if pct < cls.AD_STUDY_MIN_TREATMENT_PCT:
                raise MetaError(
                    "Chaque cellule doit avoir treatment_percentage >= "
                    f"{cls.AD_STUDY_MIN_TREATMENT_PCT} % (reçu {pct} pour "
                    f"« {cell.get('name', '?')} »).")
        return cells

    def create_ad_study(self, *, name, cells, extra_fields=None):
        """ADSDEEP34 — Crée une étude A/B NATIVE Meta (``POST /act_<id>/ad_studies``,
        ``type=SPLIT_TEST_V2`` — dossier §7).

        ``cells`` : 2-5 dicts ``{name, treatment_percentage, campaigns|adsets|
        ads: [ids]}`` — ces ids référencent des objets DÉJÀ créés (par le reste
        du moteur, donc TOUJOURS nés PAUSED — cette méthode ne crée ni campagne
        ni adset elle-même et n'envoie AUCUN ``status`` : une étude ne porte pas
        de statut de type campagne/adset).

        IMMUABLE APRÈS LANCEMENT (dossier §7) : ``treatment_percentage`` et
        ``start_time`` ne peuvent plus changer une fois l'étude créée — l'UI
        DOIT l'annoncer à l'approbateur AVANT la proposition (``services.
        propose_ad_study`` porte l'avertissement) ; ce client, lui, ne fait que
        transmettre — il ne « réédite » jamais une étude déjà lancée."""
        cells = self._validate_ad_study_cells(cells)
        base = {'name': name, 'type': 'SPLIT_TEST_V2', 'cells': json.dumps(cells)}
        payload = dict(base)
        extras = dict(extra_fields or {})
        extras.pop('status', None)  # une étude ne porte pas de champ status
        payload.update(extras)
        return self._request(
            'POST', self._account_edge('ad_studies'), data=payload)

    def get_ad_study_results(self, study_id):
        """ADSDEEP34 — Lit (LECTURE SEULE) les résultats d'une étude native déjà
        créée (``GET /<study_id>``). Renvoie le dict brut (ou ``{}``) — la
        normalisation en ``DecisionLog`` vit dans ``services.
        sync_ad_study_results`` (aucun write Meta ici)."""
        payload = self._request('GET', f'{study_id}', params={'fields': (
            'id,name,type,cells,start_time,end_time,confidence_level,results')})
        return payload if isinstance(payload, dict) else {}

    # ── Éditions d'objets existants (ADSDEEP30 — JAMAIS de status) ───────────
    @staticmethod
    def _edit_payload(base, extra_fields):
        """Fusionne ``base`` + ``extra_fields`` en RETIRANT tout ``status``.

        Les méthodes d'édition (échange de créatif / renommage / plafond) ne
        touchent JAMAIS au statut : un ``status`` glissé via ``extra_fields`` est
        retiré et n'est jamais réémis — aucune d'elles ne peut donc activer /
        dé-pauser un objet (invariant permanent règle #3). À la DIFFÉRENCE des
        créations, on n'écrit PAS ``PAUSED`` : une édition laisse le statut Meta
        inchangé (elle ne repause pas non plus un objet en ligne — elle n'écrit
        aucun statut du tout)."""
        payload = dict(base)
        extras = dict(extra_fields or {})
        extras.pop('status', None)
        payload.update(extras)
        payload.pop('status', None)  # mot final : jamais de status sur une édition
        return payload

    def swap_ad_creative(self, *, ad_id, creative_spec=None, creative_id=None,
                         extra_fields=None):
        """ADSDEEP30 — Remplace le créatif d'une ad EXISTANTE (dossier §4).

        ``AdCreative`` est **write-once** pour son contenu : on ne peut pas éditer
        le texte / média d'un créatif en place. Le SEUL chemin est donc :

          1. créer un NOUVEAU adcreative (``POST /act_<id>/adcreatives``) portant
             le nouveau contenu (``creative_spec``) — sauf si ``creative_id`` est
             déjà fourni (réutilisation d'un créatif existant) ;
          2. le rattacher à l'ad SANS rien toucher d'autre :
             ``POST /<ad_id>`` avec ``{"creative": {"creative_id": <nouveau>}}``.

        Même ``ad_id`` → l'historique d'insights est conservé. AUCUN ``status``
        n'est envoyé à AUCUNE des deux étapes : la méthode ne peut ni créer un
        objet actif ni dé-pauser l'ad (invariant permanent règle #3). ⚠ côté Meta
        c'est un *significant edit* (re-review + reset d'apprentissage) et un
        changement de texte crée un NOUVEAU post (perte de preuve sociale) —
        l'avertissement est porté par la couche EngineAction (ADSDEEP31), pas ici.

        Renvoie ``{creative_id, created_creative, ad_update}``.
        """
        new_creative_id = str(creative_id or '').strip()
        created = None
        if not new_creative_id:
            if not creative_spec:
                raise MetaError(
                    "swap_ad_creative exige creative_spec ou creative_id.")
            # Les objets imbriqués (object_story_spec, asset_feed_spec…) voyagent
            # en JSON dans les paramètres de formulaire Meta. ``status`` retiré :
            # jamais posé sur le nouveau créatif non plus (``_encode_nested``).
            spec = self._encode_nested(creative_spec)
            created = self._request(
                'POST', self._account_edge('adcreatives'), data=spec)
            new_creative_id = str((created or {}).get('id') or '').strip()
            if not new_creative_id:
                raise MetaError(
                    "Création du nouveau créatif échouée : aucun id renvoyé.")
        base = {'creative': json.dumps({'creative_id': new_creative_id})}
        payload = self._edit_payload(base, extra_fields)
        result = self._request('POST', f'{ad_id}', data=payload)
        return {
            'creative_id': new_creative_id,
            'created_creative': created,
            'ad_update': result if isinstance(result, dict) else {
                'result': result},
        }

    def rename_object(self, *, object_id, name, extra_fields=None):
        """ADSDEEP30 — Renomme un objet Meta (campagne / adset / ad / créatif) :
        le SEUL champ édité est ``name``. ``POST /<object_id>`` avec ``{name}``.
        Aucun ``status`` n'est jamais envoyé (invariant permanent : le renommage
        ne peut ni activer ni dé-pauser — règle #3)."""
        base = {'name': name}
        payload = self._edit_payload(base, extra_fields)
        return self._request('POST', f'{object_id}', data=payload)

    def update_adset_budget(self, *, adset_id, daily_budget, extra_fields=None):
        """AACQ4 — Pose le budget QUOTIDIEN d'un ad set EXISTANT :
        ``POST /<adset_id>`` avec ``{daily_budget}`` (entier, unités MINEURES
        de la devise du compte, comme Meta l'exige). Édition : AUCUN ``status``
        n'est jamais envoyé (``_edit_payload`` — invariant permanent règle #3 :
        un changement de budget ne peut ni activer ni dé-pauser). Les
        garde-fous (plafond, variation, pas, propriété miroir) sont appliqués
        AVANT par ``services._guard_before_dispatch``."""
        if not str(adset_id or '').strip():
            raise MetaError("update_adset_budget : adset_id requis.")
        try:
            amount_f = float(daily_budget)
            amount = int(amount_f)
        except (TypeError, ValueError, OverflowError):
            raise MetaError(
                "update_adset_budget : daily_budget entier requis (unités "
                "mineures de la devise du compte).") from None
        if amount <= 0 or amount_f != amount:
            raise MetaError(
                "update_adset_budget : daily_budget doit être un entier "
                "strictement positif.")
        payload = self._edit_payload({'daily_budget': amount}, extra_fields)
        return self._request('POST', f'{adset_id}', data=payload)

    def set_adset_schedule(self, *, adset_id, adset_schedule, extra_fields=None):
        """ADSDEEP36 — Dayparting NATIF Meta : pose ``adset_schedule`` sur un ad
        set (exige côté Meta un ad set en BUDGET LIFETIME + pacing day_parting —
        contrainte NON vérifiable depuis ce seul appel réseau ; l'appelant
        (``services.propose_native_schedule``) choisit ce chemin uniquement pour
        les ad sets lifetime-budget, jamais pour du budget quotidien).

        Chaque plage DOIT être bornée à l'HEURE PLEINE (``start_minute``/
        ``end_minute`` multiples de 60) — validé ICI (fail-fast), jamais laissé
        remonter en erreur Graph tardive. Édition : AUCUN ``status`` n'est
        jamais envoyé (invariant permanent règle #3 — un horaire ne peut ni
        activer ni dé-pauser)."""
        for block in adset_schedule or []:
            start = block.get('start_minute')
            end = block.get('end_minute')
            if start is None or end is None or start % 60 != 0 or end % 60 != 0:
                raise MetaError(
                    "adset_schedule : chaque plage doit être bornée à l'heure "
                    f"pleine (minutes multiples de 60) — reçu start={start}, "
                    f"end={end}.")
        base = {'adset_schedule': json.dumps(list(adset_schedule or []))}
        payload = self._edit_payload(base, extra_fields)
        return self._request('POST', f'{adset_id}', data=payload)

    def set_campaign_spend_cap(self, *, campaign_id, spend_cap,
                               extra_fields=None):
        """ADSDEEP30 — Pose le plafond de dépense TOTAL d'une campagne
        (``spend_cap``, unités mineures Meta ; ``0`` = sans plafond — dossier §1).
        ``POST /<campaign_id>``. Un plafond ne PEUT QUE limiter la dépense — il
        n'active jamais rien : aucun ``status`` n'est envoyé (invariant permanent
        règle #3)."""
        base = {'spend_cap': spend_cap}
        payload = self._edit_payload(base, extra_fields)
        return self._request('POST', f'{campaign_id}', data=payload)

    # ── ADSDEEP50 — Éditer le texte d'un post de Page (message SEUL) ──────────
    def edit_page_post(self, *, post_id, message, extra_fields=None):
        """ADSDEEP50 — Édite le TEXTE d'un post de Page (``POST /<post_id>``).

        SEUL le ``message`` est éditable : le visuel (image/vidéo) d'un post
        PUBLIÉ est IMMUABLE côté Meta (dossier organic-posts §1 — le changer =
        supprimer + recréer, perte de l'historique d'engagement). Comme toute
        édition, AUCUN ``status`` n'est jamais envoyé (invariant permanent
        règle #3). La contrainte « posts créés par l'app SEULEMENT » est vérifiée
        en amont (``services.propose_edit_post`` refuse proprement un post non
        créé par l'app) — Meta la rejetterait de toute façon."""
        base = {'message': message}
        payload = self._edit_payload(base, extra_fields)
        return self._request('POST', f'{post_id}', data=payload)

    # ── ADSDEEP51 — Publier des posts de Page (organique, pages_manage_posts) ─
    # Fenêtre de programmation Meta (dossier organic-posts §2) : 10 min à 30 j.
    SCHEDULE_MIN_SECONDS = 10 * 60
    SCHEDULE_MAX_SECONDS = 30 * 24 * 3600
    # Taille max d'une vidéo (Resumable Upload API, dossier §2) : 1,75 Go.
    MAX_VIDEO_BYTES = int(1.75 * 1024 * 1024 * 1024)

    def _validate_schedule(self, scheduled_publish_time):
        """Fail-fast : une programmation doit tomber entre 10 min et 30 j dans le
        futur (jamais un rejet Graph tardif après un aller-retour réseau)."""
        try:
            ts = int(scheduled_publish_time)
        except (TypeError, ValueError):
            raise MetaError(
                "scheduled_publish_time doit être un horodatage unix (secondes).")
        delta = ts - int(time.time())
        if not (self.SCHEDULE_MIN_SECONDS <= delta <= self.SCHEDULE_MAX_SECONDS):
            raise MetaError(
                "La programmation d'un post doit tomber entre 10 minutes et "
                "30 jours dans le futur (dossier organic-posts §2).")

    def create_page_post(self, *, message='', link='', published=True,
                         scheduled_publish_time=None, attached_media=None,
                         extra_fields=None):
        """ADSDEEP51 — Crée un post via ``POST /<page_id>/feed``. Trois modes :

          * PUBLIÉ — ``published=True`` (affiché tout de suite) ;
          * DARK — ``published=False`` SANS programmation : objet post complet
            jamais affiché sur la Page, réutilisable en ad (``object_story_id``) ;
          * PROGRAMMÉ — ``published=False`` + ``scheduled_publish_time`` (fenêtre
            10 min-30 j revalidée ici, fail-fast).

        ``attached_media`` porte les ``{"media_fbid": …}`` des photos
        pré-uploadées (post multi-photos). Ce n'est PAS un objet publicitaire :
        aucun ``status`` de campagne/adset/ad n'est en jeu ici."""
        if scheduled_publish_time is not None:
            published = False
            self._validate_schedule(scheduled_publish_time)
        body = {'published': 'true' if published else 'false'}
        if message:
            body['message'] = message
        if link:
            body['link'] = link
        if scheduled_publish_time is not None:
            body['scheduled_publish_time'] = int(scheduled_publish_time)
        for i, media in enumerate(attached_media or []):
            body[f'attached_media[{i}]'] = json.dumps(media)
        body.update(dict(extra_fields or {}))
        return self._request('POST', self._page_edge('feed'), data=body)

    def upload_page_photo(self, *, image_url='', published=False, caption='',
                          extra_fields=None):
        """ADSDEEP51 — Upload une photo (``POST /<page_id>/photos``).
        ``published=False`` (défaut) sert au post multi-photos (récupérer le
        ``id``/media_fbid sans afficher) ; ``published=True`` = simple
        publication photo."""
        body = {'published': 'true' if published else 'false'}
        if image_url:
            body['url'] = image_url
        if caption:
            body['caption'] = caption
        body.update(dict(extra_fields or {}))
        return self._request('POST', self._page_edge('photos'), data=body)

    def create_multi_photo_post(self, *, message='', image_urls=None,
                                extra_fields=None):
        """ADSDEEP51 — Post multi-photos : upload chaque photo ``published=false``
        (récupère les media_fbid) puis ``POST /feed`` avec ``attached_media``
        (dossier organic-posts §2)."""
        media = []
        for url in image_urls or []:
            photo = self.upload_page_photo(image_url=url, published=False)
            fbid = str((photo or {}).get('id') or '').strip()
            if not fbid:
                raise MetaError(
                    "Upload photo échoué (aucun id/media_fbid renvoyé).")
            media.append({'media_fbid': fbid})
        return self.create_page_post(
            message=message, published=True, attached_media=media,
            extra_fields=extra_fields)

    def upload_page_video(self, *, file_url='', message='', file_size=None,
                          extra_fields=None):
        """ADSDEEP51 — Publie une vidéo (``POST /<page_id>/videos``). Les gros
        fichiers passent par la Resumable Upload API côté client d'upload ; ici on
        BORNE la taille à 1,75 Go (dossier §2, fail-fast) et on transmet
        ``file_url`` + ``description``."""
        if file_size is not None:
            try:
                size = int(file_size)
            except (TypeError, ValueError):
                size = 0
            if size > self.MAX_VIDEO_BYTES:
                raise MetaError(
                    "Vidéo trop lourde : 1,75 Go maximum (dossier "
                    "organic-posts §2).")
        body = {}
        if file_url:
            body['file_url'] = file_url
        if message:
            body['description'] = message
        body.update(dict(extra_fields or {}))
        return self._request('POST', self._page_edge('videos'), data=body)

    # ── ADSDEEP52 — Booster un post existant (object_story_id — preuve sociale) ─
    def boost_page_post(self, *, post_id, adset_id, name, extra_fields=None):
        """ADSDEEP52 — Booste un post EXISTANT : crée un adcreative portant
        ``object_story_id`` (la preuve sociale — J'aime/commentaires/partages —
        est PRÉSERVÉE ; on n'utilise JAMAIS ``object_story_spec`` ici, qui
        créerait un post NEUF aux compteurs à zéro) puis une ad qui le porte,
        née PAUSED (invariant permanent règle #3 — ``create_ad`` force PAUSED,
        aucune activation possible).

        Renvoie ``{creative, ad}`` (les deux payloads Graph)."""
        if not post_id:
            raise MetaError("boost_page_post exige un post_id.")
        creative = self._request(
            'POST', self._account_edge('adcreatives'),
            data={'object_story_id': post_id})
        creative_id = str((creative or {}).get('id') or '').strip()
        if not creative_id:
            raise MetaError(
                "Boost : création du créatif échouée (aucun id renvoyé).")
        extra = dict(extra_fields or {})
        extra.pop('status', None)
        extra['creative'] = json.dumps({'creative_id': creative_id})
        ad = self.create_ad(name=name, adset_id=adset_id, extra_fields=extra)
        return {'creative': creative, 'ad': ad}

    # ── ADSDEEP53 — Commentaires (posts organiques ET dark/ad posts) ─────────
    # Champs demandés par défaut (dossier organic-posts §3). ``is_hidden`` est
    # DÉLIBÉRÉMENT re-lu par ``get_comment`` après tout masquage : il est
    # « éventuellement consistant » (masqué côté API mais parfois visible côté FB,
    # unhide parfois refusé alors que hide passe) — on ne le CROIT jamais en
    # aveugle (read-back obligatoire, dossier §3).
    COMMENT_FIELDS = (
        'id', 'message', 'from', 'created_time', 'like_count', 'is_hidden',
        'can_hide', 'can_remove', 'comment_count', 'permalink_url', 'parent')

    def get_object_comments(self, object_id, *, fields=None, comment_filter='toplevel',
                            limit=None):
        """ADSDEEP53 — Lit les commentaires d'un objet (``GET /<object_id>/
        comments``). ``object_id`` = un post organique OU l'``effective_object_
        story_id`` d'un dark post (mêmes edges — dossier §3). ``comment_filter``
        ∈ {toplevel, stream}. Renvoie la liste COMPLÈTE (toutes les pages)."""
        params = {'fields': ','.join(fields or self.COMMENT_FIELDS)}
        if comment_filter:
            params['filter'] = comment_filter
        if limit is not None:
            params['limit'] = limit
        return self._paged(f'{object_id}/comments', params=params)

    def get_comment(self, comment_id, *, fields=None):
        """ADSDEEP53 — Re-lit UN commentaire (``GET /<comment_id>``) — le read-back
        du masquage. Renvoie le dict brut (ou ``{}``)."""
        payload = self._request(
            'GET', f'{comment_id}',
            params={'fields': ','.join(fields or self.COMMENT_FIELDS)})
        return payload if isinstance(payload, dict) else {}

    def hide_comment(self, *, comment_id, hidden=True):
        """ADSDEEP53 — Masque / démasque un commentaire (``POST /<comment_id>``
        ``is_hidden=…``). ``is_hidden`` est l'un des DEUX seuls champs écrivables
        d'un commentaire (avec ``message``). AUCUN ``status`` d'objet publicitaire
        n'est en jeu ici. Le read-back de vérification est fait par l'appelant
        (``services._dispatch_hide_comment`` re-GET puis compare)."""
        return self._request(
            'POST', f'{comment_id}',
            data={'is_hidden': 'true' if hidden else 'false'})

    def reply_to_comment(self, *, comment_id, message, attachment_url=None):
        """ADSDEEP53 — Répond à un commentaire (``POST /<comment_id>/comments``)."""
        body = {'message': message}
        if attachment_url:
            body['attachment_url'] = attachment_url
        return self._request('POST', f'{comment_id}/comments', data=body)

    def delete_comment(self, *, comment_id):
        """ADSDEEP53 — Supprime un commentaire (``DELETE /<comment_id>``) — la Page
        propriétaire de l'objet. Passe TOUJOURS par une ``EngineAction`` approuvée
        (jamais un appel direct non journalisé)."""
        return self._request('DELETE', f'{comment_id}')

    def private_reply(self, *, comment_id, message):
        """ADSDEEP53 — Réponse privée (DM) à un commentaire (``POST /<comment_id>/
        private_replies``). Meta n'en autorise QU'UNE par commentaire, dans les
        7 jours (dossier §3) — le garde-fou est appliqué à la proposition
        (``services.propose_private_reply``) ; ce client ne fait que transmettre."""
        return self._request(
            'POST', f'{comment_id}/private_replies', data={'message': message})

    # ── ADSDEEP55 — Instagram (compte Business relié à la Page) ──────────────
    # ``caption`` est LECTURE SEULE (immuable après publication, dossier §4) —
    # aucune méthode d'édition de légende n'existe (analogue à l'absence de toute
    # méthode d'activation, invariant #3). Le SEUL champ écrivable d'un média est
    # ``comment_enabled``.
    IG_MEDIA_FIELDS = (
        'id', 'caption', 'media_type', 'media_url', 'permalink', 'timestamp',
        'like_count', 'comments_count', 'is_comment_enabled')
    IG_COMMENT_FIELDS = (
        'id', 'text', 'username', 'timestamp', 'like_count', 'hidden',
        'parent_id')
    # Quota de publication IG (dossier §4) : 50 publications / 24 h (à vérifier
    # par compte via ``content_publishing_limit`` — jamais codé en dur comme
    # source de vérité, seulement en repli si l'endpoint ne renvoie rien).
    IG_PUBLISH_QUOTA_DEFAULT = 50
    # Spec REELS (dossier §4) : MP4/MOV H.264, ≤ 300 Mo.
    MAX_REEL_BYTES = 300 * 1024 * 1024
    IG_MEDIA_TYPES = ('IMAGE', 'VIDEO', 'REELS', 'STORIES', 'CAROUSEL')
    # États du container renvoyés par ``status_code`` (dossier §4).
    IG_CONTAINER_MAX_POLLS = 30
    IG_CONTAINER_POLL_SECONDS = 2.0

    def get_page_ig_account(self):
        """ADSDEEP55 — Résout l'``ig_user_id`` depuis la Page
        (``GET /<page_id>?fields=instagram_business_account{id,username}``).
        Renvoie l'ID (ou ``''`` si la Page n'a pas de compte IG relié)."""
        payload = self._request(
            'GET', self._page_edge('').rstrip('/'),
            params={'fields': 'instagram_business_account{id,username}'})
        acct = (payload or {}).get('instagram_business_account') or {}
        return str(acct.get('id') or '')

    def get_ig_media(self, *, fields=None, limit=None):
        """ADSDEEP55 — Lit les médias du compte IG (``GET /<ig_user_id>/media``).
        Renvoie la liste COMPLÈTE (toutes les pages)."""
        return self._read_list(
            self._ig_edge('media'), fields=fields or self.IG_MEDIA_FIELDS,
            limit=limit)

    def get_ig_media_comments(self, media_id, *, fields=None):
        """ADSDEEP55 — Commentaires d'un média IG
        (``GET /<ig_media_id>/comments``)."""
        return self._paged(
            f'{media_id}/comments',
            params={'fields': ','.join(fields or self.IG_COMMENT_FIELDS)})

    def hide_ig_comment(self, *, comment_id, hidden=True):
        """ADSDEEP55 — Masque / démasque un commentaire IG
        (``POST /<ig_comment_id>`` ``hide=…``)."""
        return self._request(
            'POST', f'{comment_id}',
            data={'hide': 'true' if hidden else 'false'})

    def reply_ig_comment(self, *, comment_id, message):
        """ADSDEEP55 — Répond à un commentaire IG
        (``POST /<ig_comment_id>/replies``)."""
        return self._request(
            'POST', f'{comment_id}/replies', data={'message': message})

    def delete_ig_comment(self, *, comment_id):
        """ADSDEEP55 — Supprime un commentaire IG (``DELETE /<ig_comment_id>``)."""
        return self._request('DELETE', f'{comment_id}')

    def set_ig_comment_enabled(self, *, media_id, enabled):
        """ADSDEEP55 — Coupe / rouvre les commentaires d'un média
        (``POST /<ig_media_id>`` ``comment_enabled=…`` — SEUL champ écrivable d'un
        média IG ; la légende, elle, est immuable)."""
        return self._request(
            'POST', f'{media_id}',
            data={'comment_enabled': 'true' if enabled else 'false'})

    def get_ig_publishing_limit(self):
        """ADSDEEP55 — Quota de publication du compte
        (``GET /<ig_user_id>/content_publishing_limit``). Renvoie
        ``{used, total}`` (``used`` = ``quota_usage`` ; ``total`` = ``config.
        quota_total`` ou le repli 50). Robuste à un payload absent/partiel."""
        payload = self._request(
            'GET', self._ig_edge('content_publishing_limit'),
            params={'fields': 'config,quota_usage'})
        data = (payload or {}).get('data') or []
        row = data[0] if data else (payload or {})
        used = row.get('quota_usage')
        config = row.get('config') or {}
        total = config.get('quota_total', self.IG_PUBLISH_QUOTA_DEFAULT)
        try:
            used = int(used) if used is not None else None
        except (TypeError, ValueError):
            used = None
        try:
            total = int(total)
        except (TypeError, ValueError):
            total = self.IG_PUBLISH_QUOTA_DEFAULT
        return {'used': used, 'total': total}

    def create_ig_container(self, *, image_url=None, video_url=None,
                            media_type=None, caption='', alt_text=None,
                            file_size=None, extra_fields=None):
        """ADSDEEP55 — Crée un container de publication
        (``POST /<ig_user_id>/media``). ``caption`` est posée ICI (à la création)
        et devient IMMUABLE après publication (aucune ré-édition). Un Reel
        (``media_type=REELS``) exige ``video_url`` et est borné à 300 Mo (fail-fast).
        Renvoie ``{id: creation_id}``."""
        mtype = str(media_type or '').strip().upper()
        if mtype and mtype not in self.IG_MEDIA_TYPES:
            raise MetaError(
                f"media_type Instagram invalide : {mtype} "
                f"(attendu l'un de {', '.join(self.IG_MEDIA_TYPES)}).")
        if mtype in ('VIDEO', 'REELS') and not video_url:
            raise MetaError(
                "Une publication vidéo/Reel exige video_url.")
        if mtype in ('IMAGE', '') and not image_url and not video_url:
            raise MetaError(
                "Une publication image exige image_url.")
        if file_size is not None:
            try:
                size = int(file_size)
            except (TypeError, ValueError):
                size = 0
            if size > self.MAX_REEL_BYTES:
                raise MetaError(
                    "Vidéo trop lourde pour un Reel : 300 Mo maximum "
                    "(dossier organic-posts-ig §4).")
        body = {}
        if image_url:
            body['image_url'] = image_url
        if video_url:
            body['video_url'] = video_url
        if mtype:
            body['media_type'] = mtype
        if caption:
            body['caption'] = caption
        if alt_text:
            body['alt_text'] = alt_text
        body.update(dict(extra_fields or {}))
        return self._request('POST', self._ig_edge('media'), data=body)

    def get_ig_container_status(self, creation_id):
        """ADSDEEP55 — État d'un container (``GET /<creation_id>?fields=status_code``).
        ``status_code`` ∈ {EXPIRED, ERROR, FINISHED, IN_PROGRESS, PUBLISHED}."""
        payload = self._request(
            'GET', f'{creation_id}', params={'fields': 'status_code,status'})
        return payload if isinstance(payload, dict) else {}

    def publish_ig_container(self, *, creation_id):
        """ADSDEEP55 — Publie un container prêt
        (``POST /<ig_user_id>/media_publish`` ``creation_id=…``). Renvoie
        ``{id: published_media_id}``."""
        return self._request(
            'POST', self._ig_edge('media_publish'),
            data={'creation_id': creation_id})

    def publish_ig_media(self, *, image_url=None, video_url=None,
                         media_type=None, caption='', alt_text=None,
                         file_size=None, extra_fields=None,
                         max_polls=None, poll_seconds=None):
        """ADSDEEP55 — Flux de publication IG COMPLET en 2 temps (dossier §4) :

          1. QUOTA — ``content_publishing_limit`` ; refus fail-fast si le quota
             24 h est atteint (``used >= total``) — jamais un rejet Graph tardif ;
          2. CONTAINER — ``create_ig_container`` (la ``caption`` est posée ici,
             immuable ensuite) ;
          3. POLL — attend ``status_code=FINISHED`` (lève sur ERROR/EXPIRED,
             borne dure de polls) ;
          4. PUBLISH — ``publish_ig_container``.

        Renvoie ``{creation_id, media_id, polls, quota}``. AUCUNE édition de
        légende n'est possible (par conception, comme l'absence d'activation)."""
        quota = self.get_ig_publishing_limit()
        if (quota.get('used') is not None
                and quota.get('total') is not None
                and quota['used'] >= quota['total']):
            raise MetaError(
                "Quota de publication Instagram atteint "
                f"({quota['used']}/{quota['total']} sur 24 h) — publication "
                "refusée (dossier organic-posts-ig §4).")
        container = self.create_ig_container(
            image_url=image_url, video_url=video_url, media_type=media_type,
            caption=caption, alt_text=alt_text, file_size=file_size,
            extra_fields=extra_fields)
        creation_id = str((container or {}).get('id') or '').strip()
        if not creation_id:
            raise MetaError(
                "Création du container Instagram échouée (aucun id renvoyé).")
        max_polls = int(max_polls or self.IG_CONTAINER_MAX_POLLS)
        poll_seconds = (self.IG_CONTAINER_POLL_SECONDS
                        if poll_seconds is None else poll_seconds)
        polls = 0
        for _ in range(max_polls):
            polls += 1
            status = self.get_ig_container_status(creation_id)
            code = str(status.get('status_code') or '').upper()
            if code == 'FINISHED':
                break
            if code in ('ERROR', 'EXPIRED'):
                raise MetaError(
                    f"Container Instagram en échec (status_code={code}).")
            if poll_seconds:
                time.sleep(poll_seconds)
        else:
            raise MetaError(
                "Container Instagram jamais prêt (status_code FINISHED non "
                f"atteint après {max_polls} vérifications).")
        published = self.publish_ig_container(creation_id=creation_id)
        media_id = str((published or {}).get('id') or '').strip()
        return {
            'creation_id': creation_id, 'media_id': media_id,
            'polls': polls, 'quota': quota}

    # NOTE : il n'existe DÉLIBÉRÉMENT aucune méthode d'édition de légende IG
    # (``edit_ig_caption``) — la caption est immuable après publication (dossier
    # §4), exactement comme il n'existe aucune méthode d'activation (invariant #3).

    # ── Mise en pause (PAUSED-only — jamais de kwarg status) ─────────────────
    def update_status_paused(self, *, object_id, level=None):
        """ENGFIX5 — Met un objet (campagne / adset / ad) en ``PAUSED`` — et RIEN
        d'autre. C'est l'action de SÉCURITÉ du moteur (le détecteur d'anomalie et
        le brief hebdo proposent des pauses ; sans cette méthode elles ne peuvent
        pas s'exécuter).

        INVARIANT PERMANENT (règle #3) : la méthode n'accepte AUCUN paramètre
        ``status`` — le passer lève ``TypeError`` (garanti par le langage), comme
        les méthodes de création. Le corps FORCE ``status=PAUSED`` via
        ``_forced_status_payload`` (mot final, même défense en profondeur que les
        créations) : il est impossible d'activer / dé-pauser quoi que ce soit par
        cette méthode. ``level`` (campaign/adset/ad) est purement indicatif
        (journalisation / routing) et n'influence jamais le statut posé."""
        payload = self._forced_status_payload({}, None)
        return self._request('POST', f'{object_id}', data=payload)

    # NOTE : il n'existe DÉLIBÉRÉMENT aucune méthode d'activation / dé-pause /
    # resume / enable. Une campagne ne peut jamais être activée par ce client
    # (règle permanente #3) — vérifié par test. ``update_status_paused`` ne peut,
    # elle, QUE poser PAUSED (aucun status paramétrable).

    # ── ADSDEEP33 — Lot (batch) Graph : opérations SIMPLES groupées ──────────
    # ``POST /?batch=[...]`` (dossier write-surface §8) : 50 opérations MAX, PAS
    # transactionnel (chaque sous-réponse s'inspecte individuellement),
    # ``error_user_msg`` FAIT pour être montré verbatim à l'approbateur. AUCUNE
    # clé d'idempotence côté Graph — un retry réseau peut dupliquer ; c'est donc
    # le JOURNAL EngineAction (réclamation CAS avant tout appel réseau, cf.
    # ``services.apply_batch``) qui sert d'unique dédup, jamais ce client.
    MAX_BATCH_OPERATIONS = 50

    @staticmethod
    def _encode_batch_body(body):
        """Encode un dict de champs en corps ``application/x-www-form-urlencoded``
        (les objets imbriqués voyagent en JSON, comme sur tout appel Graph)."""
        from urllib.parse import quote_plus
        parts = []
        for key, value in dict(body or {}).items():
            raw = json.dumps(value) if isinstance(value, (dict, list)) else str(value)
            parts.append(f'{quote_plus(str(key))}={quote_plus(raw)}')
        return '&'.join(parts)

    def build_batch_op_rename(self, *, object_id, name):
        """ADSDEEP33 — Opération de lot : renommage (même garde que
        ``rename_object`` — AUCUN ``status`` ne peut y être glissé)."""
        payload = self._edit_payload({'name': name}, None)
        return {'method': 'POST', 'relative_url': object_id,
                'body': self._encode_batch_body(payload)}

    def build_batch_op_spend_cap(self, *, campaign_id, spend_cap):
        """ADSDEEP33 — Opération de lot : plafond de dépense (même garde que
        ``set_campaign_spend_cap``)."""
        payload = self._edit_payload({'spend_cap': spend_cap}, None)
        return {'method': 'POST', 'relative_url': campaign_id,
                'body': self._encode_batch_body(payload)}

    def build_batch_op_pause(self, *, object_id):
        """ADSDEEP33 — Opération de lot : mise en pause. Le corps FORCE
        ``status=PAUSED`` via ``_forced_status_payload`` (MÊME défense en
        profondeur que ``update_status_paused`` — invariant permanent règle #3 :
        aucune opération de lot ne peut jamais activer / dé-pauser quoi que ce
        soit)."""
        payload = self._forced_status_payload({}, None)
        return {'method': 'POST', 'relative_url': object_id,
                'body': self._encode_batch_body(payload)}

    def batch_execute(self, operations):
        """ADSDEEP33 — Exécute un LOT d'opérations Graph en UN SEUL appel HTTP.

        ``operations`` : liste de dicts ``{method, relative_url, body}`` (voir
        les ``build_batch_op_*`` ci-dessus). Renvoie la liste des résultats DANS
        LE MÊME ORDRE, chacun ``{'success': True, 'body': {...}}`` ou
        ``{'success': False, 'error': {...}, 'error_user_msg': '...'}`` —
        ``error_user_msg`` est repris VERBATIM du champ Graph fait pour être
        montré à l'approbateur (dossier §8). PAS TRANSACTIONNEL : une opération
        en erreur n'annule jamais les autres — chaque sous-réponse est inspectée
        indépendamment. Lève ``MetaError`` en amont si le lot dépasse
        ``MAX_BATCH_OPERATIONS`` (jamais un rejet Graph tardif)."""
        if not operations:
            return []
        if len(operations) > self.MAX_BATCH_OPERATIONS:
            raise MetaError(
                f"Lot Graph limité à {self.MAX_BATCH_OPERATIONS} opérations "
                f"(reçu {len(operations)}).")
        batch_spec = [
            {'method': op.get('method', 'POST'),
             'relative_url': op.get('relative_url', ''),
             **({'body': op['body']} if op.get('body') else {})}
            for op in operations
        ]
        raw = self._request('POST', '', data={'batch': json.dumps(batch_spec)})
        rows = raw if isinstance(raw, list) else []
        results = []
        for row in rows:
            row = row or {}
            code = row.get('code')
            body_raw = row.get('body')
            try:
                body = json.loads(body_raw) if isinstance(body_raw, str) else (body_raw or {})
            except (ValueError, TypeError):
                body = {}
            if not isinstance(body, dict):
                body = {}
            if code is not None and 200 <= int(code) < 300:
                results.append({'success': True, 'body': body})
            else:
                err = body.get('error') or {}
                results.append({
                    'success': False,
                    'error': err,
                    'error_user_msg': err.get('error_user_msg', '') or '',
                })
        # Graph peut renvoyer MOINS de lignes qu'attendu sur une panne partielle
        # (défense) : les opérations sans sous-réponse sont marquées en échec
        # explicite (jamais un succès silencieux non prouvé).
        while len(results) < len(operations):
            results.append({
                'success': False, 'error': {},
                'error_user_msg': 'Aucune sous-réponse Graph reçue pour cette opération.',
            })
        return results

    # ── ADSDEEP57 — Custom Audiences (identifiants CRM DÉJÀ hachés SHA-256) ────
    # INVARIANT PII : ce client ne reçoit QUE des identifiants DÉJÀ hachés
    # SHA-256 — le hachage/normalisation vit dans ``audiences.py``, JAMAIS ici.
    # Il ne construit, n'accepte et n'émet JAMAIS de PII en clair. La création
    # d'une audience ne porte PAS de ``status`` (ce n'est ni une campagne, ni un
    # adset, ni une ad — l'invariant PAUSED règle #3 ne s'y applique pas).
    CUSTOM_AUDIENCE_MAX_USERS_PER_CALL = 10000

    def create_custom_audience(self, *, name, customer_file_source,
                               subtype='CUSTOM', description='',
                               extra_fields=None):
        """ADSDEEP57 — Crée une Custom Audience
        (``POST /act_<id>/customaudiences``). ``subtype=CUSTOM`` +
        ``customer_file_source`` (``USER_PROVIDED_ONLY`` par défaut). Aucune
        donnée utilisateur n'est envoyée ICI — le peuplement passe ensuite par
        ``add_users_to_audience`` (identifiants déjà hachés)."""
        base = {
            'name': name,
            'subtype': subtype,
            'customer_file_source': customer_file_source,
        }
        if description:
            base['description'] = description
        base.update(dict(extra_fields or {}))
        return self._request(
            'POST', self._account_edge('customaudiences'), data=base)

    def add_users_to_audience(self, *, audience_id, schema, data,
                              session=None, replace=False):
        """ADSDEEP57 — Peuple une Custom Audience. ``replace=True`` → edge
        ``usersreplace`` (remplacement ATOMIQUE de toute l'audience sur la
        session, sans reset du learning) ; sinon edge ``users`` (ajout).

        ``data`` = lignes d'identifiants DÉJÀ hachés SHA-256 (le client ne hache
        rien — aucune PII en clair ne transite ici). Borne DURE ≤10 000
        lignes/appel (fenêtre de session Meta) : au-delà, lève ``MetaError``
        AVANT tout aller-retour réseau (l'appelant découpe en sessions)."""
        rows = list(data or [])
        if len(rows) > self.CUSTOM_AUDIENCE_MAX_USERS_PER_CALL:
            raise MetaError(
                "Session Custom Audience limitée à "
                f"{self.CUSTOM_AUDIENCE_MAX_USERS_PER_CALL} lignes/appel "
                f"(reçu {len(rows)}).")
        edge = 'usersreplace' if replace else 'users'
        payload = {'payload': json.dumps({'schema': schema, 'data': rows})}
        if session is not None:
            payload['session'] = json.dumps(session)
        return self._request('POST', f'{audience_id}/{edge}', data=payload)

    def delete_custom_audience(self, *, audience_id):
        """ADSDEEP57 — Supprime une Custom Audience (``DELETE /<AUD_ID>``)."""
        return self._request('DELETE', f'{audience_id}')

    def get_audience(self, audience_id, *, fields=None):
        """ADSDEEP58 — Lit l'état d'une audience (LECTURE SEULE) : taille
        approximative + ``operation_status``/``delivery_status`` (préparation
        d'un lookalike). Renvoie le dict brut (ou ``{}``)."""
        flds = ','.join(fields or (
            'id', 'name', 'subtype', 'approximate_count_lower_bound',
            'approximate_count_upper_bound', 'operation_status',
            'delivery_status'))
        payload = self._request(
            'GET', f'{audience_id}', params={'fields': flds})
        return payload if isinstance(payload, dict) else {}

    def create_lookalike_audience(self, *, name, lookalike_spec,
                                  extra_fields=None):
        """ADSDEEP58 — Crée un lookalike (``subtype=LOOKALIKE`` +
        ``lookalike_spec`` JSON : ``origin_audience_id`` = l'audience seed ≥100
        matchés, ``country``, ``ratio``…). Aucune donnée utilisateur ici — le
        lookalike dérive d'une seed déjà peuplée côté Meta."""
        base = {
            'name': name,
            'subtype': 'LOOKALIKE',
            'lookalike_spec': json.dumps(lookalike_spec),
        }
        base.update(dict(extra_fields or {}))
        return self._request(
            'POST', self._account_edge('customaudiences'), data=base)

    def create_engagement_audience(self, *, name, rule, extra_fields=None):
        """ADSDEEP59 — Crée une audience d'ENGAGEMENT (``subtype=ENGAGEMENT`` +
        ``rule`` JSON ``event_sources`` page/ig_business/lead). AUCUNE donnée
        CRM n'est envoyée : l'objet est purement Meta-side (interactions
        formulaire/Page/IG déjà côté Meta), donc NON soumis au gate
        consentement des Custom Audiences CRM."""
        base = {
            'name': name,
            'subtype': 'ENGAGEMENT',
            'rule': json.dumps(rule),
        }
        base.update(dict(extra_fields or {}))
        return self._request(
            'POST', self._account_edge('customaudiences'), data=base)

    def get_delivery_estimate(self, *, targeting_spec,
                              optimization_goal='REACH'):
        """ADSDEEP59 — Estimation d'audience AVANT usage
        (``GET /act_<id>/delivery_estimate`` avec ``targeting_spec``, dossier
        §5). Renvoie le 1er élément ``data`` (``estimate_ready``, ``estimate_dau``,
        ``estimate_mau_*``…) ou ``{}``."""
        params = {
            'targeting_spec': json.dumps(targeting_spec),
            'optimization_goal': optimization_goal,
        }
        payload = self._request(
            'GET', self._account_edge('delivery_estimate'), params=params)
        if not isinstance(payload, dict):
            return {}
        data = payload.get('data')
        if isinstance(data, list) and data:
            return data[0] if isinstance(data[0], dict) else {}
        return payload if 'estimate_ready' in payload else {}

    # ── Hygiène ──────────────────────────────────────────────────────────────
    def close(self):
        if self._owns_client:
            self._client.close()

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()
