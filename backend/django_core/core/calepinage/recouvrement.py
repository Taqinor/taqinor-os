"""P102-01 — la partie commune de deux contours tracés (PUR, stdlib seulement).

Deux pans, ou un pan et un champ au sol, tracés au même endroit y compteraient
leurs panneaux deux fois. Jumeau de l'atelier : ``partieCommune`` du module
``recouvrementPans.ts`` de l'outil de toit (même algorithme, mêmes seuils,
mêmes cas de test).
"""
from __future__ import annotations

import math

from .geo import projeteur_local

__all__ = ['RECOUVREMENT_MIN_M2', 'RECOUVREMENT_MIN_PART', 'RECOUVREMENT_TOLERANCE_M', 'NIVEAU_DISTINCT_M',
           'aire_commune_m2', 'niveaux_distincts']

#: Un recouvrement n'est retenu qu'au-delà de 0,05 m² ET de 1 % du plus petit
#: des deux : une arête ou un sommet partagé (faîtage, noue), à la précision
#: d'un clic près, n'en est pas un.
RECOUVREMENT_MIN_M2 = 0.05
RECOUVREMENT_MIN_PART = 0.01
#: Et nulle part plus profond que 10 cm : l'erreur de deux clics sur l'image, très
#: en dessous de la largeur d'un panneau (environ 1 m), où aucun panneau ne tient.
RECOUVREMENT_TOLERANCE_M = 0.10
#: Deux hauteurs de bâtiment saisies qui s'écartent d'au moins 1 m : deux niveaux
#: (un étage fait davantage, une erreur de mesure moins).
NIVEAU_DISTINCT_M = 1.0
#: La profondeur est lue au centimètre près (2 x 5 mm, un rayon).
_PRECISION_M = 0.005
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


def _profondeur_signee(p, contour):
    """La distance de ``p`` au bord du contour : positive dedans, négative dehors."""
    dedans, distance = False, math.inf
    for i, (x2, y2) in enumerate(contour):
        x1, y1 = contour[i - 1]
        dx, dy = x2 - x1, y2 - y1
        carre = dx * dx + dy * dy
        t = max(0.0, min(1.0, ((p[0] - x1) * dx + (p[1] - y1) * dy) / carre)) if carre else 0.0
        distance = min(distance, math.hypot(p[0] - x1 - t * dx, p[1] - y1 - t * dy))
        if (y1 > p[1]) != (y2 > p[1]) and p[0] < x1 + dx * (p[1] - y1) / dy:
            dedans = not dedans
    return distance if dedans else -distance


def _depasse_la_tolerance(a, b):
    """Un disque de ``RECOUVREMENT_TOLERANCE_M`` de diamètre tient-il dans la partie commune ? Le rectangle commun
    est coupé en deux tant qu'il peut encore en contenir un (la distance au bord varie d'au plus 1 m par mètre)."""
    rayon = RECOUVREMENT_TOLERANCE_M / 2
    cases = [tuple(borne(garde(p[axe] for p in a), garde(p[axe] for p in b))
                   for borne, garde in ((max, min), (min, max)) for axe in (0, 1))]
    while cases:
        x1, y1, x2, y2 = cases.pop()
        centre = ((x1 + x2) / 2, (y1 + y2) / 2)
        profondeur = min(_profondeur_signee(centre, a), _profondeur_signee(centre, b))
        if profondeur > rayon:
            return True
        if profondeur + math.hypot(x2 - x1, y2 - y1) / 2 <= rayon + _PRECISION_M:
            continue
        if x2 - x1 >= y2 - y1:
            cases += [(x1, y1, centre[0], y2), (centre[0], y1, x2, y2)]
        else:
            cases += [(x1, y1, x2, centre[1]), (x1, centre[1], x2, y2)]
    return False


def niveaux_distincts(hauteur_a, hauteur_b):
    """Un étage au-dessus d'un toit bas : deux hauteurs SAISIES, écartées d'au moins ``NIVEAU_DISTINCT_M``.
    Une hauteur absente (``None``) ne distingue rien."""
    return hauteur_a is not None and hauteur_b is not None and abs(hauteur_a - hauteur_b) >= NIVEAU_DISTINCT_M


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
    if aire <= RECOUVREMENT_MIN_M2 or aire <= RECOUVREMENT_MIN_PART * plus_petit \
            or not _depasse_la_tolerance(en_metres_a, en_metres_b):
        return 0.0
    return aire
