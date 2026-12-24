"""P102-01 — la partie commune de deux contours tracés (PUR, stdlib seulement).

Deux pans, ou un pan et un champ au sol, tracés au même endroit y compteraient
leurs panneaux deux fois. Jumeau de l'atelier : ``partieCommune`` du module
``recouvrementPans.ts`` de l'outil de toit (même algorithme, mêmes seuils,
mêmes cas de test).
"""
from __future__ import annotations

from .geo import projeteur_local

__all__ = ['RECOUVREMENT_MIN_M2', 'RECOUVREMENT_MIN_PART', 'aire_commune_m2']

#: Un recouvrement n'est retenu qu'au-delà de 0,05 m² ET de 1 % du plus petit
#: des deux : une arête ou un sommet partagé (faîtage, noue), à la précision
#: d'un clic près, n'en est pas un.
RECOUVREMENT_MIN_M2 = 0.05
RECOUVREMENT_MIN_PART = 0.01
_EPSILON = 1e-12


def _croix(o, a, b):
    return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])


def _aire_signee(points):
    return sum(points[i - 1][0] * points[i][1] - points[i][0] * points[i - 1][1]
               for i in range(len(points))) / 2


def _est_oreille(points, i):
    """Un sommet posé SUR la diagonale ``c -> a`` (creux d'un toit en L) retient l'oreille comme un sommet dedans."""
    a, b, c = points[i - 1], points[i], points[(i + 1) % len(points)]
    return _croix(a, b, c) > _EPSILON and not any(
        _croix(a, b, q) > 0 and _croix(b, c, q) > 0 and _croix(c, a, q) >= -_EPSILON
        for q in points if q not in (a, b, c))


def _trianguler(contour):
    """Contour simple (concave compris) -> triangles directs (« oreilles ») ;
    contour dégénéré : les triangles trouvés, sans boucler."""
    points = list(contour) if _aire_signee(contour) >= 0 else list(contour)[::-1]
    triangles = []
    while len(points) > 3:
        rangs = range(len(points))
        aligne = next((i for i in rangs if abs(_croix(
            points[i - 1], points[i], points[(i + 1) % len(points)])) <= _EPSILON), None)
        if aligne is None:
            aligne = next((i for i in rangs if _est_oreille(points, i)), None)
            if aligne is None:
                return triangles
            triangles.append([points[aligne - 1], points[aligne],
                              points[(aligne + 1) % len(points)]])
        del points[aligne]
    if len(points) == 3 and _aire_signee(points) > _EPSILON:
        triangles.append(points)
    return triangles


def _couper(sujet, coupe):
    """Le triangle ``sujet`` coupé par le triangle ``coupe`` (tous deux directs)."""
    for i in range(len(coupe)):
        a, b = coupe[i - 1], coupe[i]
        entree, sujet = sujet, []
        for k, q in enumerate(entree):
            r = entree[(k + 1) % len(entree)]
            dq, dr = _croix(a, b, q), _croix(a, b, r)
            if dq >= 0:
                sujet.append(q)
            if dq * dr < 0:
                part = dq / (dq - dr)
                sujet.append((q[0] + (r[0] - q[0]) * part, q[1] + (r[1] - q[1]) * part))
    return sujet


def aire_commune_m2(a, b):
    """L'aire (m²) commune à deux contours ``[(lng, lat), …]`` ; ``0.0`` sous le
    seuil (contours disjoints, ou qui se touchent seulement)."""
    if len(a) < 3 or len(b) < 3:
        return 0.0
    projeter = projeteur_local(a[0])
    en_metres_a, en_metres_b = [projeter(p) for p in a], [projeter(p) for p in b]
    for axe in (0, 1):
        de_a, de_b = [p[axe] for p in en_metres_a], [p[axe] for p in en_metres_b]
        if min(de_a) >= max(de_b) or min(de_b) >= max(de_a):
            return 0.0
    triangles_b = _trianguler(en_metres_b)
    aire = 0.0
    for triangle_a in _trianguler(en_metres_a):
        for triangle_b in triangles_b:
            morceau = _couper(triangle_a, triangle_b)
            aire += max(0.0, _aire_signee(morceau)) if len(morceau) >= 3 else 0.0
    plus_petit = min(abs(_aire_signee(en_metres_a)), abs(_aire_signee(en_metres_b)))
    if aire <= RECOUVREMENT_MIN_M2 or aire <= RECOUVREMENT_MIN_PART * plus_petit:
        return 0.0
    return aire
