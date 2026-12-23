"""Lot 69 — les obstacles relevés sur le toit (``ReleveTerrain.obstacles``).

Forme figée par ``contract_samples/calepinage_releve.json`` : une liste
additive, chaque entrée portant les MÊMES clés. Une cote facultative non
relevée reste ``None`` (jamais devinée) ; une distance à 0 dit « au bord ».
Rien ici n'écrit le dessin : le dessinateur pose l'obstacle lui-même.
"""
from __future__ import annotations

from .valeurs import PREMIER_NUMERO, nombre_fini

__all__ = ['NOTE_MAX', 'OBSTACLES_MAX', 'TYPES_OBSTACLE',
           'obstacles_du_document']

TYPES_OBSTACLE = ('cheminee', 'lanterneau', 'antenne', 'climatiseur', 'autre')
#: Borne d'une saisie sur le toit (notre choix, pas une règle de métier) :
#: au-delà, la fiche n'est plus lisible sur un téléphone.
OBSTACLES_MAX = 30
#: Longueur d'une note de chantier, en caractères (notre choix) : une phrase
#: ou deux, jamais un rapport.
NOTE_MAX = 200

#: (clé, nom à l'écran, borne haute en mètres, obligatoire, strictement > 0).
_COTES = (
    ('largeur_m', 'Largeur', 50, True, True),
    ('longueur_m', 'Longueur', 50, True, True),
    ('hauteur_m', 'Hauteur', 20, False, True),
    ('distance_gauche_m', 'Distance au bord gauche', 200, False, False),
    ('distance_bas_m', 'Distance au bord bas', 200, False, False),
)


def obstacles_du_document(brut, *, erreur):
    """La liste NORMALISÉE des obstacles saisis, ou un refus nommé.

    Args:
        brut: la valeur reçue (``None`` = aucun obstacle).
        erreur: l'exception métier, appelée ``erreur(message, champ=…)``.
    """
    if brut is None:
        return []
    if not isinstance(brut, list):
        raise erreur('Les obstacles attendus sont une liste.',
                     champ='obstacles')
    if len(brut) > OBSTACLES_MAX:
        raise erreur(f'{OBSTACLES_MAX} obstacles au plus par relevé.',
                     champ='obstacles', document_libre=True)
    propres = []
    for rang, saisie in enumerate(brut):
        champ = f'obstacles[{rang}]'
        nom = f'Obstacle {rang + PREMIER_NUMERO}'
        if not isinstance(saisie, dict):
            raise erreur(f'{nom} : saisie illisible.', champ=champ)
        genre = saisie.get('type')
        if genre not in TYPES_OBSTACLE:
            raise erreur(f'{nom} : choisissez le type dans la liste.',
                         champ=f'{champ}.type')
        obstacle = {'type': genre}
        for cle, libelle, maxi, obligatoire, strict in _COTES:
            obstacle[cle] = nombre_fini(
                saisie.get(cle), f'{champ}.{cle}',
                libelle=f'{nom} : {libelle} (m)', mini=0, maxi=maxi,
                mini_exclu=strict, obligatoire=obligatoire, erreur=erreur)
        note = str(saisie.get('note') or '').strip()
        if len(note) > NOTE_MAX:
            raise erreur(f'{nom} : note de {NOTE_MAX} caractères au plus.',
                         champ=f'{champ}.note')
        obstacle['note'] = note
        propres.append(obstacle)
    return propres
