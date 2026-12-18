"""Lot 42 — un bloquant électrique dit en mots de métier, pour le refus de « Générer le devis ».

Le noyau (``core.electrique.chaines``) prononce ses bloquants pour un électricien
(« Isc cumulé », « entrée MPPT », « hors spécification ») : ce texte reste celui de la note
de calcul et du verdict électrique. Le refus servi à la personne qui génère un devis
(D-ACAL-228 : l'écran dit en clair ce qui ne va pas) le redit sans sigle. Le ``code`` et le
``detail`` ne changent pas ; un libellé que ce module ne sait pas lire est rendu TEL QUEL.
"""
from __future__ import annotations

import re

#: Le libellé du noyau pour ``CH_ISC_CUMULE_HORS_SPECIFICATION`` : entrée, courant cumulé, borne.
_ISC_DEPASSE = re.compile(
    r"^entrée MPPT (?P<entree>\d+) : \d+ chaîne\(s\) en parallèle → Isc cumulé (?P<valeur>.+?) > "
    r"(?P<borne>.+?) maxi admissible")

#: La phrase servie : ce qui dépasse, de combien, et quoi faire.
PHRASE_ISC_DEPASSE = (
    "Entrée n° %(entree)s de l'onduleur : le courant de court-circuit des panneaux (%(valeur)s) "
    "dépasse ce qu'accepte cette entrée (%(borne)s). Réduisez le nombre de chaînes sur cette "
    "entrée ou choisissez un onduleur aux entrées plus larges.")

_PHRASES = {'CH_ISC_CUMULE_HORS_SPECIFICATION': (_ISC_DEPASSE, PHRASE_ISC_DEPASSE)}


def en_mots(bloquant):
    """Le bloquant ``{code, libelle, detail}`` au libellé redit en mots de métier (une copie)."""
    lecture = _PHRASES.get((bloquant or {}).get('code'))
    lu = lecture[0].match(str(bloquant.get('libelle') or '')) if lecture else None
    return dict(bloquant, libelle=lecture[1] % lu.groupdict()) if lu else bloquant
