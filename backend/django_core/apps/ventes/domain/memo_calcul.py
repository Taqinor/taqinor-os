"""Lot 69 — le carnet d'UN calcul de conception : ce qui est déjà composé à l'identique
n'est pas recomposé.

``calculer_conception`` et l'aperçu n'écrivent ni catalogue ni réglage : pendant UN de ces
calculs, une même composition (mêmes réglages, mêmes arguments) rend le même résultat. Le
carnet s'ouvre au début du calcul et disparaît à sa fin. Hors carnet, :func:`une_fois`
calcule à chaque appel : aucune valeur ne survit à une requête.
"""
from contextlib import contextmanager
from contextvars import ContextVar
from copy import deepcopy

_CARNET = ContextVar('ventes_carnet_du_calcul', default=None)


@contextmanager
def carnet_du_calcul():
    """Ouvre le carnet ; un carnet déjà ouvert sert (l'aperçu englobe la conception)."""
    if _CARNET.get() is not None:
        yield
        return
    jeton = _CARNET.set({})
    try:
        yield
    finally:
        _CARNET.reset(jeton)


def carnet_ouvert():
    return _CARNET.get() is not None


def une_fois(cle, producteur):
    """``producteur()``, une fois par ``cle`` dans le carnet ouvert ; une exception n'est pas notée."""
    carnet = _CARNET.get()
    if carnet is None:
        return producteur()
    if cle not in carnet:
        carnet[cle] = producteur()
    return carnet[cle]


def copie_une_fois(fonction, **arguments):
    """``fonction(**arguments)``, calculée une fois pour les mêmes arguments dans le carnet ouvert ;
    chaque appelant reçoit SA copie. Les arguments sont gardés avec le résultat : une identité
    ``id()`` lue dans leur ``repr`` reste celle du même objet."""
    if not carnet_ouvert():
        return fonction(**arguments)
    resultat, _gardes = une_fois(
        (fonction.__module__, fonction.__qualname__, repr(sorted(arguments.items(), key=lambda paire: paire[0]))),
        lambda: (fonction(**arguments), arguments))
    return deepcopy(resultat)
