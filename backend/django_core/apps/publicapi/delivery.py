"""Service de livraison des webhooks (N89 ; fiabilisé YAPIC8 ; NTAPI9).

POST best-effort, signé HMAC-SHA256, vers chaque webhook activé d'une société
abonnée à l'évènement. Chaque tentative est journalisée dans WebhookDelivery.
Jamais bloquant : toute exception est attrapée et tracée, l'enregistrement
métier d'origine n'est pas affecté.

YAPIC8 — livraison FIABLE :
  * l'émission automatique passe par une tâche Celery (`tasks.deliver_webhook`)
    avec backoff exponentiel + jitter et fenêtre de reprise bornée ;
  * la signature HMAC couvre un horodatage (`X-Taqinor-Timestamp` concaténé au
    corps : ``f"{timestamp}.".encode() + body``) — un rejeu hors tolérance est
    rejetable par le receveur ;
  * un ``event_id`` (uuid4) STABLE est posé dans le payload, réutilisé à
    l'identique par le replay (FG102) et partagé par toutes les tentatives.

NTAPI9 — format de signature auto-suffisant façon Stripe, en PLUS du format
legacy ci-dessus (jamais un remplacement — l'ancien en-tête reste valide à
l'identique, aucune rupture pour les intégrations existantes) :
``X-Taqinor-Signature-V2: t=<epoch>,v1=<hex>`` où ``<hex>`` est EXACTEMENT
``sign_payload(secret, body, timestamp=t)`` — un consommateur peut vérifier
sans dépendre d'un second en-tête séparé pour l'horodatage, et rejeter un
``t`` hors fenêtre de tolérance (300 s par défaut) directement depuis cette
seule valeur.
"""
import hashlib
import hmac
import json
import logging
import time
import uuid

import httpx

from .models import Webhook, WebhookDelivery
from .validators import UnsafeWebhookURL, validate_webhook_target_url

logger = logging.getLogger(__name__)

# En-tête LEGACY portant la signature HMAC-SHA256 (hex, seule) de
# `timestamp.body` — conservé À L'IDENTIQUE (NTAPI9 : « garder l'ancien
# en-tête hex en parallèle pour compat »).
SIGNATURE_HEADER = 'X-Taqinor-Signature'
# NTAPI9 — format auto-suffisant façon Stripe : "t=<epoch>,v1=<hex>". Le
# ``hex`` est EXACTEMENT le même calcul que `SIGNATURE_HEADER` — seul le
# conditionnement change (horodatage + signature dans une SEULE valeur).
SIGNATURE_HEADER_V2 = 'X-Taqinor-Signature-V2'
EVENT_HEADER = 'X-Taqinor-Event'
# YAPIC8 — horodatage d'émission (epoch secondes) COUVERT par la signature.
TIMESTAMP_HEADER = 'X-Taqinor-Timestamp'
# Clé stable d'identité d'évènement dans le payload (uuid4).
EVENT_ID_KEY = 'event_id'
# NTAPI8 — numéro de la tentative PROGRAMMÉE (long-tail, `retry.py`) en cours,
# posé uniquement par ces reprises (absent de l'envoi original/des reprises
# Celery immédiates YAPIC8).
DELIVERY_ATTEMPT_HEADER = 'X-Taqinor-Delivery-Attempt'
# NTAPI10 — clé d'idempotence (= `event_id`), UNE par évènement source,
# partagée par TOUTES les tentatives (le consommateur déduplique dessus).
IDEMPOTENCY_HEADER = 'X-Taqinor-Idempotency-Key'
DELIVERY_TIMEOUT = 5.0  # secondes
# NTAPI9 — fenêtre de tolérance par défaut (secondes) pour la vérification
# anti-rejeu du format V2 côté CONSOMMATEUR (documentée dans `docs.py`/FG105 ;
# `verify_signature_v2` ci-dessous n'est jamais appelée par l'ÉMETTEUR — c'est
# un utilitaire de référence pour les tests/la doc).
DEFAULT_SIGNATURE_TOLERANCE_SECONDS = 300


def sign_payload(secret, body_bytes, timestamp=None):
    """Signature HMAC-SHA256 (hex) du corps brut avec le secret du webhook.

    YAPIC8 : si ``timestamp`` est fourni, la signature couvre
    ``f"{timestamp}.".encode() + body_bytes`` (protection anti-rejeu). Sans
    timestamp, comportement historique (corps seul) — conservé pour compat.
    """
    if timestamp is not None:
        body_bytes = f'{timestamp}.'.encode('utf-8') + body_bytes
    return hmac.new(
        secret.encode('utf-8'), body_bytes, hashlib.sha256
    ).hexdigest()


def build_signature_v2(secret, body_bytes, timestamp):
    """NTAPI9 — valeur de ``SIGNATURE_HEADER_V2`` : ``"t=<epoch>,v1=<hex>"``.

    ``<hex>`` est calculé EXACTEMENT comme ``sign_payload(secret, body,
    timestamp=timestamp)`` — même algorithme, seul le transport change (un
    consommateur récupère horodatage + signature d'un SEUL en-tête)."""
    hex_signature = sign_payload(secret, body_bytes, timestamp=timestamp)
    return f't={timestamp},v1={hex_signature}'


def verify_signature_v2(secret, body_bytes, header_value, *,
                        tolerance_seconds=DEFAULT_SIGNATURE_TOLERANCE_SECONDS,
                        now=None):
    """Référence de vérification côté CONSOMMATEUR du format ``t=…,v1=…``
    (utilitaire pour tests/doc — jamais appelé par l'émetteur).

    Renvoie ``True`` si la signature est valide ET que ``t`` est dans la
    fenêtre de tolérance (anti-rejeu) ; ``False`` sinon (jamais d'exception :
    un en-tête malformé est simplement invalide)."""
    try:
        parts = dict(
            item.split('=', 1) for item in header_value.split(',') if '=' in item)
        timestamp = int(parts['t'])
        received = parts['v1']
    except (KeyError, ValueError, AttributeError):
        return False
    now = int(now if now is not None else time.time())
    if abs(now - timestamp) > tolerance_seconds:
        return False
    expected = sign_payload(secret, body_bytes, timestamp=str(timestamp))
    # QJR413 (a) — COMPARER EN BYTES. ``compare_digest(str, str)`` lève un
    # ``TypeError`` non intercepté dès qu'un opérande porte un caractère
    # non-ASCII : un ``v1=`` hostile dans l'en-tête de signature levait donc
    # au lieu d'être simplement INVALIDE (la docstring promet « jamais
    # d'exception »). Même patron que ``ventes.domain.cycle_vie``.
    return hmac.compare_digest(expected.encode('utf-8'),
                               str(received).encode('utf-8'))


def ensure_event_id(payload):
    """Retourne un payload portant un ``event_id`` stable (uuid4), sans muter
    l'original s'il en a déjà un. Réutilisé à l'identique par le replay."""
    if isinstance(payload, dict) and payload.get(EVENT_ID_KEY):
        return payload
    new = dict(payload) if isinstance(payload, dict) else {'data': payload}
    new[EVENT_ID_KEY] = str(uuid.uuid4())
    return new


def _record(webhook, event, payload, *, status, response_status, error):
    """Journalise UNE tentative dans WebhookDelivery. Ne lève jamais.

    Renvoie l'instance créée (ou ``None`` si la journalisation elle-même a
    échoué) — NTAPI8 s'en sert pour programmer la première reprise
    long-tail sans dupliquer la requête de lecture."""
    try:
        event_id = (payload.get(EVENT_ID_KEY, '')
                    if isinstance(payload, dict) else '')
        enregistrement = WebhookDelivery.objects.create(
            company_id=webhook.company_id,
            webhook=webhook,
            event=event,
            payload=payload,
            event_id=event_id,
            # NTAPI10 — même valeur que `event_id` : une clé par évènement
            # SOURCE, jamais un second UUID indépendant.
            idempotency_key=event_id,
            status=status,
            response_status=response_status,
            error=(error or '')[:1000],
        )
    except Exception:  # noqa: BLE001 — ne jamais propager (D-ENF22-BLE001)
        logger.exception('Could not log webhook delivery')
        return None
    # NTAPI11 — la tentative est journalisée : c'est le SEUL endroit où toutes
    # les voies de livraison (envoi initial, reprises Celery YAPIC8, reprises
    # programmées NTAPI8, replay manuel FG102) se rejoignent — donc le seul
    # point d'accroche qui ne peut pas être contourné. Best-effort.
    from .webhook_health import apres_livraison
    apres_livraison(webhook, status)
    return enregistrement


#: L'essai lancé depuis Paramètres : hors du catalogue des évènements.
EVENEMENT_ESSAI = 'webhook.test'
#: Écrit dans l'historique ; n'est pas une panne de la cible (``webhook_health``).
COUPURE_ROLE = "Coupé : abonnement retiré, ou le rôle de son auteur ne permet plus cet évènement."


def _send(webhook, event, payload, extra_headers=None):
    """Effectue UNE tentative HTTP signée. Retourne
    ``(outcome, response_status, error)`` avec ``outcome`` ∈
    {'success', 'failed', 'blocked'}. Ne lève jamais.

    'blocked' = cible SSRF (permanent, ne pas retenter) ; 'failed' =
    non-2xx ou erreur réseau (retentable) ; 'success' = 2xx.

    ``extra_headers`` (NTAPI8) : en-têtes additionnels fusionnés APRÈS les
    en-têtes standards (ex. ``X-Taqinor-Delivery-Attempt`` posé par les
    reprises programmées `retry.py`) — jamais utilisé par l'envoi original.
    """
    # REP-1 — envoi déjà en file, reprise ou rejeu : l'abonnement et le rôle de
    # l'auteur se relisent ici. L'essai depuis l'écran ne porte aucune donnée.
    if event != EVENEMENT_ESSAI and not webhook.subscribes_to(event):
        return 'blocked', None, COUPURE_ROLE
    # ERR46 — garde-fou anti-SSRF AU MOMENT de la livraison (defense-in-depth) :
    # même si une URL interne a été stockée avant, ou si le DNS a été ré-pointé
    # (rebinding), on ne POST jamais vers un hôte interne.
    try:
        validate_webhook_target_url(webhook.target_url)
    except UnsafeWebhookURL as exc:
        logger.warning('Webhook delivery blocked (SSRF) (%s): %s',
                       webhook.target_url, exc)
        return 'blocked', None, f'URL bloquée (SSRF) : {exc}'

    body_bytes = json.dumps(payload, default=str, sort_keys=True).encode('utf-8')
    timestamp = str(int(time.time()))
    signature = sign_payload(webhook.secret, body_bytes, timestamp=timestamp)
    headers = {
        'Content-Type': 'application/json',
        SIGNATURE_HEADER: signature,
        # NTAPI9 — format auto-suffisant, EN PLUS du legacy ci-dessus (jamais
        # un remplacement).
        SIGNATURE_HEADER_V2: build_signature_v2(
            webhook.secret, body_bytes, timestamp),
        TIMESTAMP_HEADER: timestamp,
        EVENT_HEADER: event,
        # NTAPI10 — même valeur sur TOUTES les tentatives (envoi original +
        # reprises) : le consommateur déduplique sur cette clé.
        IDEMPOTENCY_HEADER: (
            payload.get(EVENT_ID_KEY, '') if isinstance(payload, dict) else ''),
    }
    if extra_headers:
        headers.update(extra_headers)
    try:
        resp = httpx.post(
            webhook.target_url, content=body_bytes,
            headers=headers, timeout=DELIVERY_TIMEOUT)
    except Exception as exc:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
        logger.warning('Webhook delivery failed (%s): %s',
                       webhook.target_url, exc)
        return 'failed', None, str(exc)
    ok = 200 <= resp.status_code < 300
    return ('success' if ok else 'failed'), resp.status_code, (
        '' if ok else f'HTTP {resp.status_code}')


def _deliver_one(webhook, event, payload):
    """Livre un évènement à UN webhook, de façon SYNCHRONE, en journalisant une
    tentative. Ne lève jamais. Utilisé par le replay/test manuels (FG102) —
    l'émission automatique passe par la tâche Celery `tasks.deliver_webhook`."""
    payload = ensure_event_id(payload)
    outcome, response_status, error = _send(webhook, event, payload)
    status = (WebhookDelivery.Statut.SUCCESS if outcome == 'success'
              else WebhookDelivery.Statut.FAILED)
    _record(webhook, event, payload,
            status=status, response_status=response_status, error=error)
    return outcome


def _journaliser_flux(company_id, event, payload):
    """NTAPI17 — ajoute l'évènement au journal append-only consommable.

    Best-effort : le flux est un canal d'OBSERVATION, il ne doit jamais faire
    échouer l'enregistrement métier ni empêcher la livraison webhook."""
    try:
        from .events_feed import enregistrer
        enregistrer(
            company_id, event, payload,
            event_id=(payload.get(EVENT_ID_KEY, '')
                      if isinstance(payload, dict) else ''))
    except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
        logger.exception('Could not append event %s to the public feed', event)


def dispatch_event(company_id, event, payload):
    """Livre `event` à tous les webhooks activés de la société abonnés, via la
    tâche Celery `deliver_webhook` (retries + backoff). Best-effort, jamais
    bloquant pour l'appelant. Le même `event_id` est partagé par toutes les
    cibles et toutes les tentatives.

    AANA31 — la mise en file n'a lieu qu'AU COMMIT de la transaction courante
    (``transaction.on_commit``, patron de ``core.events.emit_reliable``) : un
    geste métier annulé (rollback) ne livre jamais un évènement fantôme. Le
    journal du flux est écrit DANS la transaction : il est annulé avec elle.
    Hors transaction (autocommit), ``on_commit`` exécute immédiatement."""
    if not company_id:
        return
    payload = ensure_event_id(payload)
    # NTAPI17 — le flux PULL est alimenté par les MÊMES signaux, AVANT et
    # INDÉPENDAMMENT de tout abonnement webhook : un client sans URL publique
    # doit voir l'évènement même si personne n'y est abonné en push, un
    # évènement filtré par NTAPI12 pour un webhook reste lisible dans le flux,
    # et une table `Webhook` momentanément illisible (early-return ci-dessous)
    # ne doit pas créer un TROU dans le journal consommable.
    _journaliser_flux(company_id, event, payload)
    # NTPLT11 — la mise en file passe par l'OUTBOX DURABLE (`core.events.
    # enqueue_durable`) : la ligne est écrite DANS la transaction (annulée
    # avec elle — AANA31 tient toujours), la mise en file est tentée AU
    # COMMIT, et un broker/Redis coupé à cet instant ne perd plus rien — le
    # worker `core.dispatch_outbox` la rejoue au redémarrage. Aucune ligne si
    # aucun webhook actif n'est abonné : l'outbox ne grossit pas pour rien.
    from django.db import transaction
    try:
        # Point de sauvegarde : une erreur base ici ne casse jamais la
        # transaction de l'appelant.
        with transaction.atomic():
            if not _webhooks_abonnes(company_id, event):
                return
            from core.events import enqueue_durable
            enqueue_durable(
                EFFET_WEBHOOK,
                {'company_id': company_id, 'event': event,
                 'payload': payload},
                company=company_id)
    except Exception:  # noqa: BLE001 — jamais bloquant pour l'appelant (D-ENF22-BLE001)
        logger.exception('Could not schedule webhook delivery %s', event)


#: NTPLT11 — nom de l'effet durable « mettre en file les webhooks abonnés »
#: (``OutboxEvent.event_name``, handler enregistré par ``PublicApiConfig``).
EFFET_WEBHOOK = 'publicapi.webhook'


def _webhooks_abonnes(company_id, event):
    """Webhooks ACTIFS de la société abonnés à ``event`` (avant filtres
    fins NTAPI12, évalués à la mise en file)."""
    return [w for w in Webhook.objects.filter(company_id=company_id,
                                              enabled=True)
            if w.subscribes_to(event)]


def livrer_effet_webhook(outbox_event):
    """NTPLT11 — handler DURABLE de ``EFFET_WEBHOOK`` (``subscribe_durable``).

    Met en file ``deliver_webhook`` pour chaque webhook abonné. IDEMPOTENT :
    chaque mise en file réussie est marquée PAR WEBHOOK
    (``effet_deja_applique``) — si le broker tombe au 2e webhook, le rejeu
    ne re-met pas le 1er en file. Une mise en file en échec lève
    ``EffetsPartiels`` : l'outbox garde la ligne et la rejoue (backoff), au
    lieu de la perdre en silence.
    Le même ``event_id`` (posé dans le payload à l'émission) traverse toutes
    les tentatives : le consommateur déduplique dessus (NTAPI10)."""
    from core.dispatch_outbox import (
        effet_deja_applique, marquer_effet_applique,
    )
    data = outbox_event.payload or {}
    _mettre_en_file(
        data.get('company_id'), data.get('event'), data.get('payload') or {},
        outbox_event=outbox_event,
        deja_fait=effet_deja_applique, marquer=marquer_effet_applique)


def _mettre_en_file(company_id, event, payload, *, outbox_event=None,
                    deja_fait=None, marquer=None):
    """AANA31 — met en file la livraison aux webhooks abonnés (après commit).

    Sans ``outbox_event`` (appel direct historique) : best-effort, ne lève
    jamais. Sous l'outbox (NTPLT11) : dédup par webhook, et une mise en file
    en échec est REMONTÉE pour que l'outbox rejoue."""
    try:
        webhooks = list(
            Webhook.objects.filter(company_id=company_id, enabled=True))
    except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.exception('Could not load webhooks for company %s', company_id)
        if outbox_event is not None:
            raise
        return
    from .tasks import deliver_webhook
    from .webhook_filters import webhook_accepte
    echec = None
    for webhook in webhooks:
        if not webhook.subscribes_to(event):
            continue
        # NTAPI12 — condition FINE par évènement (`Webhook.filtres`), évaluée
        # par `core.rules` sur le payload AVANT la mise en file. Sans filtre
        # sur cet évènement : toujours livré (comportement historique).
        if not webhook_accepte(webhook, event, payload):
            continue
        cle = f'{EFFET_WEBHOOK}:{webhook.id}'
        if outbox_event is not None and deja_fait(outbox_event, cle):
            continue
        try:
            deliver_webhook.delay(webhook.id, event, payload)
        except Exception as exc:  # noqa: BLE001 — broker indisponible ne bloque jamais (D-ENF22-BLE001)
            logger.exception('Could not enqueue webhook delivery %s', webhook.id)
            echec = exc
            continue
        if outbox_event is not None:
            marquer(outbox_event, cle)
    if echec is not None and outbox_event is not None:
        # Les webhooks déjà en file restent marqués (pas d'annulation) ; seul
        # le reste sera rejoué.
        from core.dispatch_outbox import EffetsPartiels
        raise EffetsPartiels(f'mise en file webhook en échec : {echec}')
