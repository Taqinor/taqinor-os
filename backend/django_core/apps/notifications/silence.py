"""Les services d'envoi : lesquels on appelle, celui qui ne répond plus, et un
geste qui prévient beaucoup de monde.

L'adresse d'un appareil vient de son navigateur : le serveur n'appelle que les
services push connus, jamais une adresse choisie par la personne.

Un service muet n'est essayé qu'une fois par minute : sans cela, une annonce à
deux cents personnes attendrait deux cents fois le délai de réponse. Ce qui
n'est pas essayé compte comme échoué, et la reprise (``envois.py``) s'en charge.
"""
import contextlib
import contextvars
import logging
import re

import requests
from django.core.cache import cache
from urllib3.exceptions import ProtocolError

logger = logging.getLogger(__name__)

#: Le temps pendant lequel un service muet n'est plus essayé, en secondes.
REPOS = 60
#: Les envois d'un même geste qui partent tout de suite ; les suivants passent
#: par la file, un par un.
TOUT_DE_SUITE = 5

#: L'adresse entière est jugée, hôte suivi aussitôt d'une barre : ni port, ni
#: compte, ni barre inverse qu'un autre lecteur comprendrait autrement.
_ADRESSE = re.compile(r'https://([a-z0-9-]+(?:\.[a-z0-9-]+)+)/[\x21-\x7e]*')
#: La règle d'``adresse_push``, écrite pour le schéma publié de l'API.
MOTIF_ADRESSE_PUSH = (
    r'^https://(?:[a-z0-9-]+\.)+[a-z0-9-]*[a-z-][a-z0-9-]*/[\x21-\x7e]*$')
_HOTES = re.compile(
    r'fcm\.googleapis\.com|android\.googleapis\.com|jmt17\.google\.com'
    r'|[a-z0-9-]+\.push\.services\.mozilla\.com'
    r'|(?:[a-z0-9-]+\.)+notify\.windows\.com|[a-z0-9-]+\.push\.apple\.com')

_restants = contextvars.ContextVar('envois_tout_de_suite', default=None)


def adresse_push(endpoint):
    """L'hôte d'une adresse push bien formée, sinon ``''``. Une adresse IP n'en
    est pas une."""
    lue = _ADRESSE.fullmatch(endpoint or '')
    return lue[1] if lue and not lue[1].rpartition('.')[2].isdigit() else ''


def adresse_push_connue(endpoint):
    """Vrai si ``endpoint`` est celui d'un service push : le seul appelé."""
    return bool(_HOTES.fullmatch(adresse_push(endpoint)))


def _cle(service):
    return f'notifications:muet:{service}'


def est_muet(service):
    try:
        return bool(cache.get(_cle(service)))
    except Exception:  # noqa: BLE001 — sans cache, on essaie l'envoi (D-ENF22-BLE001)
        logger.warning('état du service %s illisible', service, exc_info=True)
        return False


def noter_panne(service, exc):
    """Retient que ``service`` n'a pas répondu ; un refus net n'est pas un
    silence : la personne suivante peut être acceptée."""
    if isinstance(exc, requests.exceptions.SSLError) or not isinstance(exc, (
            TimeoutError, ConnectionError,
            requests.Timeout, requests.ConnectionError)):
        return
    try:
        cache.set(_cle(service), True, REPOS)
    except Exception:  # noqa: BLE001 — sans cache, l'envoi suivant réessaie (D-ENF22-BLE001)
        logger.warning('panne du service %s non retenue', service, exc_info=True)


def a_pu_partir(exc):
    """Vrai si la demande était déjà transmise quand la réponse a manqué : la
    renvoyer pourrait livrer deux fois le même e-mail."""
    cause = exc.__cause__ or exc
    return isinstance(cause, requests.ReadTimeout) or (
        isinstance(cause, requests.ConnectionError)
        and isinstance(next(iter(cause.args), None), ProtocolError))


def deja_fait(geste):
    """Faux la première fois dans la journée, vrai ensuite."""
    try:
        return not cache.add(f'notifications:fait:{geste}', True, 24 * 3600)
    except Exception:  # noqa: BLE001 — sans cache, l'envoi part (D-ENF22-BLE001)
        logger.warning('geste %s non retenu', geste, exc_info=True)
        return False


@contextlib.contextmanager
def en_nombre(tout_de_suite=TOUT_DE_SUITE):
    """Le geste en cours prévient une liste de personnes ; 0 quand quelqu'un
    attend la réponse à l'écran."""
    jeton = _restants.set([tout_de_suite])
    try:
        yield
    finally:
        _restants.reset(jeton)


def passe_par_la_file():
    """Vrai si l'envoi qui vient d'être décidé doit attendre son tour."""
    restants = _restants.get()
    if restants is None:
        return False
    restants[0] -= 1
    return restants[0] < 0
