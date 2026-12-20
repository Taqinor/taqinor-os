"""Lot 61 — la reprise de chaîne d'un groupe de modules, en COLONNES.

La simulation module par module (CALX182) reprend la chaîne de pertes pour
chaque groupe de modules d'un pan (``chaine_reprise.reprendre``). Les étapes
y copient les 8 784 points horaires (ou plus) à CHAQUE étape, et relisent
l'énergie point par point : c'est l'essentiel du temps de calcul.

Ici, les points d'une reprise deviennent une séquence PARESSEUSE
(:class:`PointsColonnes`) : les points de base, partagés, et des colonnes
``numpy.float64`` posées par-dessus. Les étapes qui savent lire des colonnes
(mise à l'échelle, lecture de l'énergie) calculent sur les colonnes ; toute
autre lecture (itération, indice) MATÉRIALISE les dicts, exactement ceux que
le calcul point par point aurait rendus.

Ce qui garantit les mêmes chiffres AU BIT PRÈS :

* les opérations élément par élément sont celles du point par point, dans le
  même ordre (``valeur * coefficient`` : une multiplication IEEE 754 binaire64,
  la même en numpy et en Python) ;
* aucune SOMME n'est confiée à ``np.sum`` (sommation par paires, résultat
  différent au dernier bit) : l'énergie est ``np.cumsum`` — l'accumulation
  STRICTEMENT séquentielle, de gauche à droite, du ``total += valeur`` d'avant
  — précédée de ``0.0 +`` (le ``total = 0.0`` d'avant : seul le signe d'un zéro
  initial pouvait différer). Le test ``Lot59MemesChiffresPlusVite`` le vérifie
  sur les valeurs RÉELLES d'une simulation, contre la boucle d'avant ;
* une colonne qui porte autre chose qu'un ``float`` ou ``None`` (un entier, un
  texte, un booléen) n'est PAS mise en colonne : l'étape repasse par le calcul
  point par point, qui reste la RÉFÉRENCE.

Le mode n'est actif que le temps d'une reprise (:func:`actives`) : hors de
ce bloc, rien ne change, et ``chaine_reprise.reprendre(..., colonnes=False)``
reste le calcul point par point d'avant, appelable par les tests.
"""
from __future__ import annotations

import contextlib
import contextvars
from collections.abc import Sequence

import numpy as np

__all__ = ['PointsColonnes', 'actives', 'est_actif', 'en_colonnes', 'en_liste',
           'energie_brute', 'horodatages', 'mettre_a_l_echelle',
           'somme_sequentielle', 'valeurs']

_ACTIF = contextvars.ContextVar('calepinage_chaine_en_colonnes',
                                default=False)


@contextlib.contextmanager
def actives():
    """Le temps du bloc, les mises à l'échelle rendent des colonnes."""
    jeton = _ACTIF.set(True)
    try:
        yield
    finally:
        _ACTIF.reset(jeton)


def est_actif():
    return _ACTIF.get()


class PointsColonnes(Sequence):
    """Des points horaires : une base de dicts + des colonnes posées dessus.

    ``_posees[nom] = (valeurs, posee)`` : là où ``posee`` est vrai, le point
    porte ``float(valeurs[i])`` dans ``nom`` ; ailleurs, la valeur de la base.
    Les tableaux ne sont JAMAIS modifiés en place (une étape en rend d'autres).
    """

    __slots__ = ('_base', '_posees', '_lues', '_liste')

    def __init__(self, base, posees=None, lues=None):
        self._base = base
        self._posees = dict(posees or {})
        self._lues = {} if lues is None else lues
        self._liste = None

    # ── la séquence : toute lecture point par point matérialise ──────────

    def __len__(self):
        return len(self._base)

    def __getitem__(self, indice):
        return self._materialiser()[indice]

    def __iter__(self):
        return iter(self._materialiser())

    def __reversed__(self):
        return reversed(self._materialiser())

    def __eq__(self, autre):
        if isinstance(autre, PointsColonnes):
            autre = autre._materialiser()
        return self._materialiser() == autre

    __hash__ = None

    def __repr__(self):
        return f'PointsColonnes({len(self._base)} points, ' \
               f'colonnes={list(self._posees)})'

    def __deepcopy__(self, memo):
        import copy
        return copy.deepcopy(self._materialiser(), memo)

    def _materialiser(self):
        """Les dicts que le point par point aurait rendus (mis en cache)."""
        if self._liste is None:
            liste = list(self._base)
            for nom, (tableau, posee) in self._posees.items():
                nombres = tableau.tolist()
                for rang in np.flatnonzero(posee).tolist():
                    point = liste[rang]
                    if point is self._base[rang]:
                        point = dict(point)
                        liste[rang] = point
                    point[nom] = nombres[rang]
            self._liste = liste
        return self._liste

    # ── les colonnes ────────────────────────────────────────────────────

    def _de_la_base(self, nom):
        """``(valeurs, est_float)`` de la base, ou ``None`` (valeur exotique)."""
        if nom not in self._lues:
            self._lues[nom] = _lire_colonne(self._base, nom)
        return self._lues[nom]

    def colonne(self, nom):
        """``(valeurs, est_float)`` effectifs de ``nom``, ou ``None``."""
        lue = self._de_la_base(nom)
        if lue is None:
            return None
        if nom not in self._posees:
            return lue
        tableau, posee = self._posees[nom]
        return (np.where(posee, tableau, lue[0]), posee | lue[1])

    def avec(self, nom, tableau, posee):
        """Une NOUVELLE séquence, ``nom`` posé là où ``posee`` est vrai."""
        posees = dict(self._posees)
        if nom in posees:
            ancien, ancienne = posees[nom]
            tableau = np.where(posee, tableau, ancien)
            posee = posee | ancienne
        posees[nom] = (tableau, posee)
        return PointsColonnes(self._base, posees, self._lues)


def _lire_colonne(base, nom):
    if not isinstance(base, list):
        return None
    try:
        brutes = [point.get(nom) for point in base]
    except AttributeError:
        return None
    est_float = [type(valeur) is float for valeur in brutes]
    for valeur, flottante in zip(brutes, est_float):
        if not flottante and valeur is not None:
            return None
    valeurs = np.array([valeur if flottante else 0.0
                        for valeur, flottante in zip(brutes, est_float)],
                       dtype=np.float64)
    return valeurs, np.array(est_float, dtype=bool)


def en_colonnes(points):
    if isinstance(points, PointsColonnes):
        return points
    if isinstance(points, list) and points:
        return PointsColonnes(points)
    return None


def en_liste(points):
    """Une ``list`` de dicts, quels que soient les points reçus."""
    if isinstance(points, PointsColonnes):
        return list(points._materialiser())
    return points


def mettre_a_l_echelle(points, nom, coefficient):
    """Les points dont ``nom`` est multiplié par ``coefficient``, ou ``None``.

    ``None`` : la colonne n'est pas en colonnes (valeur exotique, points qui
    ne sont pas des dicts) — l'appelant garde le calcul point par point.
    """
    sequence = en_colonnes(points)
    if sequence is None:
        return None
    lue = sequence.colonne(nom)
    if lue is None:
        return None
    valeurs, est_float = lue
    return sequence.avec(nom, valeurs * coefficient, est_float)


def energie_brute(points, nom):
    """``Σ valeurs`` de ``nom``, dans l'ordre, ou ``None`` (hors colonnes).

    ``np.cumsum`` est l'accumulation séquentielle de gauche à droite : son
    dernier terme est le ``total += valeur`` de la boucle d'avant ; ``0.0 +``
    rejoue le ``total = 0.0`` initial. JAMAIS ``np.sum`` (sommation par paires).
    """
    if not isinstance(points, PointsColonnes):
        return None
    lue = points.colonne(nom)
    if lue is None:
        return None
    valeurs, est_float = lue
    return somme_sequentielle(valeurs[est_float])


def somme_sequentielle(tableau):
    """``total = 0.0 ; total += valeur`` pour chaque valeur, dans l'ordre.

    ``np.cumsum`` accumule de gauche à droite, un terme à la fois (jamais par
    paires) ; ``0.0 +`` rejoue le zéro initial (``0.0 + -0.0`` vaut ``0.0``).
    """
    if not tableau.size:
        return 0.0
    return 0.0 + float(np.cumsum(tableau)[-1])


def valeurs(points, nom):
    """Les valeurs de ``nom`` (``None`` hors float), ou ``None`` hors colonnes."""
    if not isinstance(points, PointsColonnes):
        return None
    lue = points.colonne(nom)
    if lue is None:
        return None
    nombres, est_float = lue
    return [valeur if flottante else None
            for valeur, flottante in zip(nombres.tolist(), est_float.tolist())]


def horodatages(points, lecteur):
    """``[lecteur(point) for point in base]`` — lu une fois par base."""
    cle = ('horodatages', lecteur)
    if cle not in points._lues:
        points._lues[cle] = [lecteur(point) for point in points._base]
    return points._lues[cle]
