"""Lot 42 (S3-2, S3-3) — une phrase du noyau électrique redite en mots de métier, au moment de servir.

Le noyau (``chaines.py``, ``onduleurs.py``) prononce ses bloquants pour un électricien : « entrée
MPPT 1 : 2 chaîne(s) en parallèle → Isc cumulé 18,6 A > 18,0 A maxi admissible… ». Ce texte reste
celui de la note de calcul et du verdict électrique. Les phrases servies à la personne qui vend (le
refus d'une conception, l'option non proposée, le refus de « Générer le devis ») le redisent sans
sigle, par CETTE seule fonction — appliquée à la LECTURE, donc aussi aux refus rangés avant elle
(dont les mots en capitales d'avant le lot 42). Un texte que ce module ne sait pas lire est rendu
tel quel.
"""
from __future__ import annotations

import re

#: La phrase du noyau pour un courant de court-circuit cumulé au-dessus de l'entrée, où qu'elle soit
#: dans le texte et quelle que soit sa casse rangée ; sa fin (conseil de l'électricien) est facultative.
_ISC_DEPASSE = re.compile(
    r"entrée MPPT (?P<entree>\d+)(?: de l'onduleur (?P<onduleur>\d+))? : \d+ chaîne\(s\) en parallèle → Isc cumulé "
    r"(?P<valeur>[^>]+?) > (?P<borne>.+?) maxi admissible"
    r"(?: en court-circuit sur l'entrée MPPT \d+(?: de l'onduleur \d+)?)?(?: \(fiche constructeur\))?"
    r"(?: — configuration hors spécification)?"
    r"(?:, réduire le nombre de chaînes sur cette entrée ou prendre un onduleur à entrées plus larges)?",
    re.IGNORECASE)

#: Ce qui dépasse, et de combien — sans sigle, à mettre au milieu d'une phrase.
COURANT_DEPASSE = ("le courant de court-circuit des panneaux (%(valeur)s) dépasse ce qu'accepte "
                   "l'entrée n° %(entree)s de cet onduleur (%(borne)s)")
#: Lot 50 — plusieurs onduleurs : l'entrée et l'onduleur SAISIS, jamais un numéro global.
COURANT_DEPASSE_ONDULEUR = COURANT_DEPASSE.replace("de cet onduleur", "de l'onduleur n° %(onduleur)s")

#: Les mots que d'anciens textes rangés crient en capitales.
_CAPITALES = (('INCOMPATIBLE', 'incompatible'), ('HORS SPÉCIFICATION', 'hors spécification'))


def redire(texte):
    """``texte`` redit en mots de métier : la phrase du courant de court-circuit, la casse normale."""
    if not isinstance(texte, str) or not texte:
        return texte
    for crie, dit in _CAPITALES:
        texte = texte.replace(crie, dit)
    return _ISC_DEPASSE.sub(lambda lu: (COURANT_DEPASSE_ONDULEUR if lu.group('onduleur') else COURANT_DEPASSE)
                            % lu.groupdict(), texte)
