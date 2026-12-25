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


def empreinte(valeur):
    """Une clé de ``valeur`` qui dit TOUT ce qui la distingue : pour une liste, un tuple ou un dict, son
    type, son contenu et ses attributs (un barème est une liste qui porte son seuil HORS de son ``repr``) ;
    pour le reste, son ``repr``."""
    if isinstance(valeur, dict):
        contenu = tuple((repr(cle), empreinte(v)) for cle, v in valeur.items())
    elif isinstance(valeur, (list, tuple)):
        contenu = tuple(empreinte(v) for v in valeur)
    else:
        return repr(valeur)
    attributs = getattr(valeur, '__dict__', None)
    return (type(valeur).__qualname__, contenu, empreinte(attributs) if attributs else None)


def copie_une_fois(fonction, **arguments):
    """``fonction(**arguments)``, calculée une fois pour les mêmes arguments dans le carnet ouvert ;
    chaque appelant reçoit SA copie. La clé est l':func:`empreinte` des arguments, gardés avec le
    résultat : une identité ``id()`` lue dans un ``repr`` reste celle du même objet."""
    if not carnet_ouvert():
        return fonction(**arguments)
    resultat, _gardes = une_fois(
        (fonction.__module__, fonction.__qualname__,
         tuple((nom, empreinte(arguments[nom])) for nom in sorted(arguments))),
        lambda: (fonction(**arguments), arguments))
    return deepcopy(resultat)
