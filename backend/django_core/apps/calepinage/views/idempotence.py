"""CAL21 / ACAL2047 — l'enveloppe ``Idempotency-Key`` des ``@action`` du calepinage (sortie de ``calepinages.py``)."""
import json
import logging

from rest_framework.response import Response

from core.idempotency import (
    IDEMPOTENCY_KEY_HEADER, IdempotencyRecord, _fingerprint, _liberer, _rendre_verrou, _reserver,
)

logger = logging.getLogger(__name__)


class ActionIdempotenteMixin:
    """CAL21 — le contrat ``Idempotency-Key`` de ``core.idempotency``, pour une
    ``@action``.

    ``IdempotentCreateMixin`` ne couvre que ``create`` ; une action métier en a
    autant besoin — un double-clic ou un rejeu réseau ne doit pas basculer deux
    fois la variante retenue d'un dossier.

    L'EMPREINTE inclut la CIBLE et le nom de l'action, pas seulement le corps :
    sans cela, deux ``retenir`` sur DEUX variantes, envoyés avec la même clé et
    un corps vide, auraient la même empreinte et le second rejouerait la
    réponse du premier — il aurait retenu la mauvaise variante EN SILENCE.
    (Un autre module du dépôt porte le même mixin ; on ne l'importe pas — une
    app n'importe jamais les vues d'une autre.)
    """

    def _cle_idempotence(self, request):
        brut = (request.META.get(IDEMPOTENCY_KEY_HEADER)
                or request.headers.get('Idempotency-Key'))
        return brut.strip()[:255] if brut else None

    def _empreinte_idempotence(self, request):
        return _fingerprint({
            'action': getattr(self, 'action', ''),
            'cible': str(self.kwargs.get('pk', '')),
            'sous_cible': str(self.kwargs.get('variante_id', '')),
            'corps': json.loads(json.dumps(request.data, default=str)),
        })

    def executer_idempotent(self, request, calcul):
        cle = self._cle_idempotence(request)
        if not cle:
            return calcul()
        company = getattr(request.user, 'company', None)
        endpoint = '%s.%s' % (type(self).__qualname__,
                              getattr(self, 'action', ''))
        empreinte = self._empreinte_idempotence(request)
        if company is None:
            return calcul()
        # ACAL2047 — la clé est RÉSERVÉE avant le calcul (primitive de
        # ``core.idempotency``, celle d'AGNR40) : un second envoi arrivé
        # pendant que le premier tourne encore ne crée rien (409 « en
        # cours »), un second envoi après coup rejoue la réponse mémorisée.
        reservation = _reserver(company, endpoint, cle, empreinte)
        if isinstance(reservation, Response):
            return reservation
        try:
            return self._executer_reserve(reservation, calcul)
        finally:
            _rendre_verrou(reservation.verrou)

    @staticmethod
    def _executer_reserve(reservation, calcul):
        try:
            reponse = calcul()
        except BaseException:
            _liberer(reservation)
            raise
        if reponse.status_code >= 400:
            # Un refus n'est pas mémorisé : corriger puis renvoyer la même
            # clé doit pouvoir réussir.
            _liberer(reservation)
            return reponse
        try:
            # NORMALISÉ avant écriture : un `Decimal` ou un `datetime` resté
            # dans le corps ferait échouer le `json.dumps` du JSONField.
            reservation.etat = IdempotencyRecord.Etat.TERMINE
            reservation.response_status = reponse.status_code
            reservation.response_body = json.loads(
                json.dumps(reponse.data, default=str))
            reservation.save(update_fields=[
                'etat', 'response_status', 'response_body'])
        except Exception:  # l'idempotence est un CONFORT : elle
            # ne fait jamais échouer une action qui a déjà réussi.
            logger.warning("executer idempotent : échec ignoré, comportement dégradé", exc_info=True)
            _liberer(reservation)
        return reponse
