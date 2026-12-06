"""Lot 22 — les réglages météo NOMMÉS comme l'écran des réglages.

Le registre des clés (``parametres_cles``) est la source unique : les phrases de refus
de ``chaine_pertes`` disent ces noms, jamais la clé brute (la clé reste le ``champ`` du
corps de refus, que le lien lit). Module séparé pour ne pas grossir ``chaine_pertes``.
"""
from __future__ import annotations

from apps.calepinage.services import parametres_cles as _cles

__all__ = ['NOM_REGLAGE_MODE_METEO', 'NOM_REGLAGE_FENETRE_ANNEES', 'NOMS_MODES_METEO']

#: Source : registre ``parametres_cles.registre`` (section simulation), qui rend
#: ``{clé: (libellé, unité, référence)}`` — l'indice ``[0]`` est le LIBELLÉ
#: d'écran de la clé, pas un nombre métier (déplacé de ``chaine_pertes``).
NOM_REGLAGE_MODE_METEO = _cles.registre(_cles.SECTION_SIMULATION)['mode_meteo'][0]
NOM_REGLAGE_FENETRE_ANNEES = _cles.registre(_cles.SECTION_SIMULATION)['fenetre_annees'][0]
NOMS_MODES_METEO = _cles.libelles_de_cle(_cles.SECTION_SIMULATION, 'mode_meteo')
