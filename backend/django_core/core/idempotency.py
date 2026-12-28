"""YDATA12 + YAPIC9 — idempotence, DEUX mécanismes DISTINCTS dans ce même
module fondation :

  * ``ProcessedWebhookEvent``/``dedupe_event`` (YDATA12) — webhooks ENTRANTS
    (ex. ``apps/crm/webhooks.py``) : insertion AVANT tout effet, DANS une
    transaction, contrainte unique ``(company, source, event_id)``.
  * ``IdempotencyRecord``/``IdempotentCreateMixin`` (YAPIC9) — POST INTERNES
    de l'ERP authentifiés JWT (créer devis/facture/BC/ticket…) : REJOUE la
    réponse mémorisée pour un ``Idempotency-Key`` déjà vu avec un corps
    IDENTIQUE ; 409 si le corps DIFFÈRE ; sans en-tête, comportement inchangé.

Distincts de deux mécanismes voisins déjà dans le repo (jamais réécrits ici) :
  * ``core/webhooks.py`` — dispatch SORTANT de webhooks signés (existant).
  * ``core.ProcessedEvent`` (``core/models.py``, NTPLT9/10) — dédup du
    CONSOMMATEUR du bus d'événements interne (``event_id`` + ``handler_name``,
    sans FK company) : périmètre différent de ``ProcessedWebhookEvent``.
  * ``apps/publicapi/idempotency.py`` (XPLT5) — idempotence des ÉCRITURES de
    l'API PUBLIQUE PAR CLÉ API (``Idempotency-Key`` scopé par ``ApiKey``).
    ``core.IdempotencyRecord`` ci-dessous est le pendant pour les POST
    INTERNES JWT — un seul modèle d'idempotence PAR périmètre dans tout le
    repo, jamais un second dans publicapi pour ce cas.

``dedupe_event`` insère la ligne (contrainte unique
``(company, source, event_id)``) DANS une transaction, AVANT tout effet de
bord : la 2ᵉ arrivée concurrente lève IntegrityError → l'appelant répond
"déjà traité" (200) sans rejouer l'effet, au lieu du pattern
lecture-puis-décision (race condition classique).
"""
from __future__ import annotations

import hashlib
import json
import threading
from contextvars import ContextVar
from datetime import timedelta

from django.db import DatabaseError, IntegrityError, connection, models, transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import APIException

import logging

logger = logging.getLogger(__name__)


class ProcessedWebhookEvent(models.Model):
    """Marque un événement webhook ENTRANT comme traité — une seule fois
    par ``(company, source, event_id)``.

    Champs déclarés directement (plutôt qu'hériter ``core.models.TenantModel``,
    ARC1) : ``core/models.py`` réexportera CE modèle en bas de fichier pour la
    découverte Django (même pattern que ``apps/installations/models.py`` avec
    ses fichiers ``models_*`` éclatés) — hériter ``TenantModel`` depuis ici
    créerait un import circulaire (``core.models`` importerait
    ``core.idempotency`` qui importerait ``core.models``)."""

    company = models.ForeignKey(
        'authentication.Company',
        # on_delete: dedup ledger rows are meaningless once the tenant
        # itself is gone — same CASCADE convention as every other
        # company-scoped model (checked in YDATA1/2's on_delete sweep).
        on_delete=models.CASCADE,
        related_name='core_processedwebhookevent_set',
        verbose_name='Société',
    )
    source = models.CharField('Source', max_length=100)
    event_id = models.CharField('Event ID', max_length=200)
    created_at = models.DateTimeField('Créé le', auto_now_add=True)

    class Meta:
        verbose_name = 'Événement webhook traité'
        verbose_name_plural = 'Événements webhook traités'
        constraints = [
            models.UniqueConstraint(
                fields=['company', 'source', 'event_id'],
                name='core_processedwebhookevent_unique',
            ),
        ]
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.source}:{self.event_id}'


def dedupe_event(*, company, source: str, event_id: str) -> bool:
    """Tente d'enregistrer CET événement comme "en cours de traitement".

    Renvoie ``True`` si c'est la PREMIÈRE fois que ce triplet est vu — le
    code appelant doit alors procéder normalement à ses effets de bord.
    Renvoie ``False`` si ce triplet a déjà été enregistré (course perdue ou
    rejeu) — l'appelant doit répondre "déjà traité" SANS rejouer l'effet.

    L'insertion se fait DANS ``transaction.atomic()`` avant tout effet : deux
    arrivées concurrentes ne peuvent jamais toutes deux gagner (la 2ᵉ lève
    IntegrityError sur la contrainte unique DB, pas une simple lecture
    optimiste)."""
    try:
        with transaction.atomic():
            ProcessedWebhookEvent.objects.create(
                company=company, source=source, event_id=event_id,
            )
        return True
    except IntegrityError:
        return False


# ─────────────────────────────────────────────────────────────────────────
# YAPIC9 — mixin d'idempotence réutilisable pour tout endpoint de création
# interne (`Idempotency-Key`).
# ─────────────────────────────────────────────────────────────────────────

IDEMPOTENCY_KEY_HEADER = 'HTTP_IDEMPOTENCY_KEY'


class IdempotencyRecord(models.Model):
    """YAPIC9 — mémorise la réponse d'un POST de création INTERNE (JWT) pour
    un en-tête ``Idempotency-Key`` donné, scopé par ``(company, endpoint,
    key)``. Rejouer le MÊME triplet avec un corps IDENTIQUE renvoie la
    réponse mémorisée (pas de nouvelle création) ; un corps DIFFÉRENT → 409.

    C'est LE modèle foundation partagé que XPLT5 (``apps/publicapi``) aurait
    dû réutiliser plutôt que d'en créer un second scopé par ``ApiKey`` — les
    deux couvrent des périmètres distincts (API publique par clé vs POST
    interne JWT) et coexistent, un seul modèle par périmètre.

    Champs déclarés directement (voir ``ProcessedWebhookEvent`` ci-dessus
    pour la même raison : éviter l'import circulaire avec ``core/models.py``,
    qui réexporte ce modèle en tout dernier)."""

    company = models.ForeignKey(
        'authentication.Company',
        # on_delete: le ledger d'idempotence n'a plus de sens une fois le
        # tenant supprimé — même convention CASCADE que partout ailleurs.
        on_delete=models.CASCADE,
        related_name='core_idempotencyrecord_set',
        verbose_name='Société',
    )
    key = models.CharField('Clé', max_length=255)
    endpoint = models.CharField('Endpoint', max_length=200)
    request_fingerprint = models.CharField('Empreinte requête', max_length=64)
    response_status = models.IntegerField('Statut réponse')
    response_body = models.JSONField('Corps réponse', default=dict, blank=True)

    class Etat(models.TextChoices):
        # ERR-AGNR40-IDEMPOTENCE-EN-VOL — la clé est RÉSERVÉE avant la
        # création (« en cours »), puis la réponse y est posée (« terminé »).
        EN_COURS = 'en_cours', 'En cours'
        TERMINE = 'termine', 'Terminé'

    etat = models.CharField(
        'État', max_length=10, choices=Etat.choices, default=Etat.TERMINE)
    created_at = models.DateTimeField('Créé le', auto_now_add=True)

    class Meta:
        verbose_name = "Enregistrement d'idempotence"
        verbose_name_plural = "Enregistrements d'idempotence"
        ordering = ['-created_at']
        constraints = [
            models.UniqueConstraint(
                fields=['company', 'endpoint', 'key'],
                name='core_idempotencyrecord_unique',
            ),
        ]

    def __str__(self):
        return f'{self.endpoint}:{self.key}'


class IdempotencyConflict(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = (
        "Cette « Idempotency-Key » a déjà été utilisée avec un corps de "
        "requête différent."
    )
    default_code = 'idempotency_conflict'


class IdempotencyEnCours(APIException):
    """ERR-AGNR40-IDEMPOTENCE-EN-VOL — la MÊME requête (même clé, même corps)
    est encore en train de s'exécuter : rien n'est créé, l'écran réessaie avec
    la même clé et reçoit la réponse mémorisée dès que la première a fini."""
    status_code = status.HTTP_409_CONFLICT
    # Corps dict : ``code`` est servi À LA RACINE (l'enveloppe ``error`` du
    # handler global ne porte que ``api_error`` pour une APIException maison),
    # pour que l'écran distingue « en cours » d'un vrai conflit.
    default_detail = {
        'detail': ("Une requête identique est déjà en cours de traitement — "
                   "réessayez dans quelques secondes."),
        'code': 'idempotency_en_cours',
    }
    default_code = 'idempotency_en_cours'


# Une réservation « en cours » plus vieille que ce délai est abandonnée (le
# processus qui la tenait est mort) : la clé est reprise, jamais bloquée à vie.
# Le verrou ci-dessous le dit tout de suite ; ce délai reste le repli sans lui.
RESERVATION_EXPIREE = timedelta(minutes=15)

#: Lot 92, U2 — la réservation du geste en cours d'exécution (``None`` sans clé d'idempotence).
_RESERVATION = ContextVar('core_idempotence_reservation', default=None)
CLE_AVANCEMENT = 'avancement'


def noter_avancement(valeur):
    """Range sur la réservation en cours ce que le geste vient de créer (JSON), à appeler DANS la transaction qui le
    crée : un processus tué ensuite laisse sa trace, et le même envoi reprend au lieu de créer une seconde fois
    (:func:`avancement`). Sans clé d'idempotence, sans effet."""
    reservation = _RESERVATION.get()
    if reservation is not None:
        reservation.response_body = {CLE_AVANCEMENT: valeur}
        reservation.save(update_fields=['response_body'])


def avancement():
    """Ce que la tentative interrompue de CE geste avait déjà créé (:func:`noter_avancement`), sinon ``None``."""
    reservation = _RESERVATION.get()
    return (reservation.response_body or {}).get(CLE_AVANCEMENT) if reservation is not None else None


#: Les verrous tenus par CE processus : un verrou de session PostgreSQL est ré-entrant sur sa propre connexion.
_VERROUS_TENUS = set()
_GARDE_VERROUS = threading.Lock()


def _prendre_verrou(company, endpoint, key):
    """Lot 91, N3 (L90I-2) — le verrou de session PostgreSQL de la requête qui s'exécute. Un processus tué (délai de
    gunicorn, mémoire, redémarrage : l'écran reçoit une 502) ne libère pas sa réservation, et le même
    « Enregistrer » restait refusé un quart d'heure ; PostgreSQL, lui, rend le verrou dès que la connexion tombe.

    Rend l'entier du verrou pris, ``False`` si la même requête tourne vraiment, ``None`` quand on ne peut pas le
    savoir (autre base, ou pgbouncer en mode transaction) : seule l'expiration décide alors."""
    if connection.vendor != 'postgresql' or connection.settings_dict.get('DISABLE_SERVER_SIDE_CURSORS'):
        return None
    empreinte = hashlib.sha256(json.dumps([company.pk, endpoint, key]).encode('utf-8')).digest()
    cle = int.from_bytes(empreinte[:8], 'big', signed=True)
    with _GARDE_VERROUS:
        if cle in _VERROUS_TENUS:
            return False
        _VERROUS_TENUS.add(cle)
    pris = False
    try:
        with connection.cursor() as curseur:
            curseur.execute('SELECT pg_try_advisory_lock(%s)', [cle])
            pris = curseur.fetchone()[0]
    finally:
        if not pris:
            _VERROUS_TENUS.discard(cle)
    return cle if pris else False


def _rendre_verrou(cle):
    """Rend le verrou de :func:`_prendre_verrou` (sans effet sur ``None`` / ``False``). Ne lève jamais."""
    if cle is None or cle is False:
        return
    try:
        with connection.cursor() as curseur:
            curseur.execute('SELECT pg_advisory_unlock(%s)', [cle])
    except DatabaseError:  # connexion perdue : PostgreSQL a déjà rendu le verrou
        logger.warning("idempotence : verrou non rendu, la fin de la connexion le rendra", exc_info=True)
    finally:
        _VERROUS_TENUS.discard(cle)


def _fingerprint(body) -> str:
    canonical = json.dumps(body, default=str, sort_keys=True).encode('utf-8')
    return hashlib.sha256(canonical).hexdigest()


class IdempotentCreateMixin:
    """Mixin OPT-IN : un ``ModelViewSet`` qui en hérite (AVANT
    ``CreateModelMixin``/``ModelViewSet`` dans son MRO — l'ordre des bases
    Python détermine quelle ``create()`` gagne) gagne le contrat
    ``Idempotency-Key`` sur son action ``create`` SANS toucher à
    ``perform_create``.

    Sans en-tête ``Idempotency-Key`` : comportement ACTUEL inchangé (chemin
    normal, aucune requête DB supplémentaire). Avec l'en-tête :
      * clé déjà vue + corps IDENTIQUE (même empreinte) -> la réponse
        mémorisée est rejouée, AUCUNE nouvelle création ;
      * clé déjà vue + corps DIFFÉRENT -> 409 ``IdempotencyConflict`` ;
      * clé neuve -> le ``create()`` normal s'exécute, puis la réponse est
        mémorisée pour un rejeu futur.

    ``company`` est TOUJOURS résolue serveur (``request.user.company``),
    jamais acceptée du corps de requête — la clé est scopée par
    ``(company, endpoint)``, donc jamais partagée entre sociétés."""

    def _idempotency_key(self, request):
        raw = (request.META.get(IDEMPOTENCY_KEY_HEADER)
               or request.headers.get('Idempotency-Key'))
        return raw.strip()[:255] if raw else None

    def _idempotency_endpoint(self):
        return f'{self.__class__.__module__}.{self.__class__.__qualname__}'

    def create(self, request, *args, **kwargs):
        return self._avec_idempotence(
            request, lambda: super(IdempotentCreateMixin, self).create(
                request, *args, **kwargs))

    def _avec_idempotence(self, request, creer, suffixe='', cle=None):
        """Le contrat ``Idempotency-Key`` autour d'un geste de création
        ``creer()`` (sans argument, rend la ``Response``) : ``create`` l'emploie,
        et une action de création dédiée aussi (AGNR40 — ``POST
        /ventes/devis/atomic/``, le VRAI chemin de création du générateur).
        ``suffixe`` sépare l'espace de clés d'une action de celui de ``create``
        (même endpoint de vue, deux gestes distincts). Sans en-tête : ``creer()``
        tel quel, aucune requête supplémentaire. ``cle`` : une clé dérivée par
        le serveur (ERR-AGNR-VERROU-DEVIS-NEUF, ``replace-lines``), à la place
        de l'en-tête."""
        idem_key = cle or self._idempotency_key(request)
        if not idem_key:
            return creer()

        from rest_framework.response import Response

        company = getattr(request.user, 'company', None)
        endpoint = self._idempotency_endpoint()
        if suffixe:
            endpoint = f'{endpoint}.{suffixe}'
        fingerprint = _fingerprint(request.data)

        if company is None:
            return creer()

        reservation = _reserver(company, endpoint, idem_key, fingerprint)
        if isinstance(reservation, Response):
            return reservation
        try:
            return _executer_reserve(reservation, creer)
        finally:
            _rendre_verrou(reservation.verrou)


def _executer_reserve(reservation, creer):
    """``creer()`` sous sa réservation : la réponse y est mémorisée, un refus ou un échec la rend."""
    jeton = _RESERVATION.set(reservation)
    try:
        response = creer()
    except BaseException:
        _liberer(reservation)
        raise
    finally:
        _RESERVATION.reset(jeton)
    if response.status_code >= 400:
        # Un refus n'est pas mémorisé : corriger puis renvoyer la même
        # clé doit pouvoir créer (le rejeu ne vaut que pour un succès).
        _liberer(reservation)
        return response
    try:
        reservation.etat = IdempotencyRecord.Etat.TERMINE
        reservation.response_status = response.status_code
        reservation.response_body = response.data
        with transaction.atomic():
            reservation.save(update_fields=['etat', 'response_status', 'response_body'])
    except Exception:  # noqa: BLE001 — l'idempotence est un CONFORT, ne (D-ENF22-BLE001)
        # doit jamais faire échouer une création qui a déjà réussi.
        logger.warning("avec idempotence : échec ignoré, comportement dégradé", exc_info=True)
        _liberer(reservation)
    return response


def _reserver(company, endpoint, key, fingerprint):
    """ERR-AGNR40-IDEMPOTENCE-EN-VOL — réserve la clé AVANT la création : la
    ligne « en cours » est insérée sous la contrainte unique
    ``(company, endpoint, key)``, donc deux arrivées concurrentes ne peuvent
    jamais toutes deux créer. Rend la ligne réservée, ou une ``Response`` à
    rejouer (requête déjà terminée) ; lève ``IdempotencyConflict`` (corps
    différent) ou ``IdempotencyEnCours`` (même requête encore en vol).

    La ligne rendue porte ``verrou`` : l'appelant le rend (:func:`_rendre_verrou`) quand il a fini."""
    verrou = _prendre_verrou(company, endpoint, key)
    reservation = None
    try:
        reservation = _reserver_sous_verrou(company, endpoint, key, fingerprint, verrou)
        return reservation
    finally:
        if isinstance(reservation, IdempotencyRecord):
            reservation.verrou = verrou
        else:
            _rendre_verrou(verrou)


def _reserver_sous_verrou(company, endpoint, key, fingerprint, verrou):
    from rest_framework.response import Response

    entamee = {}
    for _essai in range(3):
        try:
            if verrou is False:  # la même requête tourne : on lit sa ligne, on n'en pose jamais une seconde
                raise IntegrityError
            with transaction.atomic():
                return IdempotencyRecord.objects.create(
                    company=company, endpoint=endpoint, key=key,
                    request_fingerprint=fingerprint, response_status=0,
                    response_body=entamee, etat=IdempotencyRecord.Etat.EN_COURS)
        except IntegrityError:
            existing = IdempotencyRecord.objects.filter(
                company=company, endpoint=endpoint, key=key).first()
            if existing is None:
                if verrou is False:
                    break
                continue  # réservation libérée entre-temps : on retente
            if existing.request_fingerprint != fingerprint:
                raise IdempotencyConflict()
            if existing.etat == IdempotencyRecord.Etat.TERMINE:
                return Response(
                    existing.response_body, status=existing.response_status)
            if verrou is not False and (
                    verrou is not None or existing.created_at < timezone.now() - RESERVATION_EXPIREE):
                # Réservation abandonnée (processus mort : son verrou est libre) : reprise, avec ce qu'il a créé.
                entamee = existing.response_body or {}
                IdempotencyRecord.objects.filter(
                    pk=existing.pk, etat=IdempotencyRecord.Etat.EN_COURS,
                    created_at=existing.created_at).delete()
                continue
            raise IdempotencyEnCours()
    raise IdempotencyEnCours()


def _liberer(reservation):
    """Rend la clé (création refusée ou en échec) : jamais une clé bloquée. Ce que le geste a déjà créé et noté
    (:func:`noter_avancement`) reste sur la réservation, dite abandonnée : le même envoi le reprend aussitôt."""
    try:
        if IdempotencyRecord.objects.filter(
                pk=reservation.pk, etat=IdempotencyRecord.Etat.EN_COURS, response_body__has_key=CLE_AVANCEMENT,
        ).update(created_at=timezone.now() - RESERVATION_EXPIREE - timedelta(seconds=1)):
            return
        IdempotencyRecord.objects.filter(
            pk=reservation.pk, etat=IdempotencyRecord.Etat.EN_COURS).delete()
    except Exception:  # noqa: BLE001 — libération best-effort (D-ENF22-BLE001)
        # la réservation expire seule (RESERVATION_EXPIREE).
        logger.warning("avec idempotence : libération ignorée", exc_info=True)
