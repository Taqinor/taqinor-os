"""Qui ouvre quel écran : la règle qui décide du lien d'une notification.

``contract_samples/acces_ecrans.json`` porte une règle par écran ; un chemin
absent est ouvert à tout compte interne. Deux tests l'empêchent de vieillir :
le serveur est interrogé avec chaque rôle fourni, le routeur aussi.
"""
import functools
import json
from pathlib import Path

from authentication.permissions import peut_lire_module

_FICHIER = (Path(__file__).resolve().parent / 'contract_samples'
            / 'acces_ecrans.json')


@functools.cache
def _lu():
    return json.loads(_FICHIER.read_text('utf-8'))


def ouverts():
    """Les écrans que tout compte interne ouvre."""
    return tuple(_lu()['ouverts'])


@functools.cache
def regles():
    """Les règles, de la plus précise à la plus large."""
    return tuple(sorted(_lu()['regles'], key=lambda r: -len(r['chemin'])))


def regle_de(lien):
    """La règle de l'onglet visé s'il a la sienne, sinon celle de l'écran."""
    lien = str(lien or '').split('#')[0]
    chemin = lien.split('?')[0].rstrip('/')
    return next((r for r in regles() if r['chemin'] in (lien, chemin)
                 or chemin.startswith(r['chemin'] + '/')), {})


def _porte_le_droit(user, regle):
    codes = regle.get('droits')
    if codes:
        if user.role_id or regle.get('strict'):
            return any(user.has_erp_permission(code) for code in codes)
        return user.is_responsable or regle.get('sans_role', False)
    module = regle.get('module')
    return module is None or peut_lire_module(user, module) or any(
        user.has_erp_permission(code) for code in regle.get('octroi', ()))


def peut_ouvrir(user, lien):
    """``user`` voit-il l'écran ``lien`` plutôt qu'un « accès refusé » ?"""
    regle = regle_de(lien)
    if not regle or user.is_superuser:
        return True
    paliers = regle.get('paliers')
    if paliers and user.menu_tier not in paliers:
        return False
    return _porte_le_droit(user, regle)
