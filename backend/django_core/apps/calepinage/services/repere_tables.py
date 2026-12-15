"""Lot 25 (D-ACAL-264) — le REPÈRE des tables d'une surface de pose.

Un champ au sol TRACÉ garde son contour (``poseSurfaces[].contourM``, repère
est/nord de la carte). Depuis le lot 25, l'écran tourne ce contour dans le
repère des RANGÉES (``@roofpro/numerotation::versRepereRangees``) avant
d'appeler le moteur : les ``engine.tables`` enregistrées sont alors dans ce
repère tourné, et le document le dit par le marqueur
``engine.repereTables = "rangees"``.

Ce module est la SEULE fonction serveur qui ramène une table dans le repère
du contour (position ET orientation). Règle, du contrat :

* un lecteur tourne si et seulement si le marqueur vaut EXACTEMENT
  ``"rangees"`` ET ``rowAzimuthDeg`` est saisi ET n'est pas ≡ 180 mod 360 ;
  il ne regarde ni ``vertices`` ni ``kind`` pour en décider ;
* sinon : identité — le dessin d'avant le lot 25, au bit près.

Module pur (aucun modèle, aucune I/O).
"""
from __future__ import annotations

import math

from .valeurs import nombre

#: La seule valeur du marqueur (contrat arrêté, ne pas renommer).
REPERE_RANGEES = 'rangees'

#: La phrase dite pour un ancien champ « à recalculer » (:func:`est_a_recalculer`) : le texte de l'écran, mot pour
#: mot (``apps/web/src/scripts/roofPro11/numerotation.ts::PHRASE_CHAMP_A_RECALCULER`` — égalité tenue par
#: ``test_acal_planche_surfaces_pose``). Le plan la porte en clair ; elle n'empêche jamais un document.
PHRASE_A_RECALCULER = ('Ce champ a été calculé avant que son tracé soit orienté selon ses rangées : '
                       'recalculez-le pour que les tables suivent le tracé.')


def _vers_repere_rangees(x, y, azimut_deg):
    """Jumeau Python de ``numerotation.ts::versRepereRangees`` : (est, nord)
    → repère des rangées (x le long des rangées, perpendiculaires à la visée).
    Le retour vers la carte est la même rotation d'azimut OPPOSÉ."""
    az = (azimut_deg or 0) * (math.pi / 180)
    angle = math.atan2(math.sin(az), -math.cos(az))
    ca, sa = math.cos(angle), math.sin(angle)
    return (x * ca + y * sa, -x * sa + y * ca)


def _azimut_tourne(surface):
    """L'azimut saisi s'il fait tourner (≠ 180 mod 360), sinon ``None``."""
    if not isinstance(surface, dict):
        return None
    az = nombre(surface.get('rowAzimuthDeg'))
    if az is None or az % 360.0 == 180.0:
        return None
    return az


def _marquee(surface):
    moteur = surface.get('engine') if isinstance(surface, dict) else None
    return isinstance(moteur, dict) and moteur.get('repereTables') == REPERE_RANGEES


def retour_carte(surface):
    """``None`` (identité : marqueur absent, azimut non saisi ou plein sud) ou
    la fonction ``(x, y) -> (x, y)`` qui ramène un point des ``engine.tables``
    dans le repère de ``contourM``."""
    az = _azimut_tourne(surface)
    if az is None or not _marquee(surface):
        return None

    def vers_carte(point):
        return _vers_repere_rangees(point[0], point[1], -az)

    return vers_carte


def coins_de_table(table, vers_carte=None):
    """Les QUATRE coins d'une table ``(x0, y0, x1, y1)`` (repère du moteur),
    ramenés dans le repère du contour par ``vers_carte`` (``None`` : tels
    quels, l'ordre de dessin d'avant le lot 25)."""
    x0, y0, x1, y1 = table
    coins = ((x0, y0), (x1, y0), (x1, y1), (x0, y1))
    if vers_carte is None:
        return coins
    return tuple(vers_carte(coin) for coin in coins)


def est_a_recalculer(surface):
    """Ancien champ dont les tables ont été posées sur le contour NON tourné :
    champ au sol (``kind == 'sol'``) tracé (``vertices`` ≥ 3 sommets), azimut
    saisi ≠ 180 mod 360, tables présentes, marqueur absent."""
    if not isinstance(surface, dict) or surface.get('kind') != 'sol':
        return False
    sommets = surface.get('vertices')
    if not isinstance(sommets, (list, tuple)) or len(sommets) < 3:
        return False
    if _azimut_tourne(surface) is None:
        return False
    moteur = surface.get('engine')
    if not isinstance(moteur, dict) or not moteur.get('tables'):
        return False
    return moteur.get('repereTables') != REPERE_RANGEES
