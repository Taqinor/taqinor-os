"""D-ACAL-169 (rejeu 2) — LE module qu'un pan NEUF pose d'office, décidé par UNE règle, côté serveur.

Avant, l'atelier choisissait lui-même : tantôt le module de la puissance de la conception (``poserDepart``), tantôt le
premier de la liste (un pan ajouté, le compte cible) ; selon le lead, un calepinage partait du 710 W et l'autre du
715 W. La règle est désormais ici, et servie (``module_de_depart`` de ``modules-disponibles``) :

1. le module de la conception du lead, quand il est sélectionnable (``conception``) ;
2. sinon le panneau par défaut de la société, quand il est sélectionnable (``defaut``) ;
3. sinon le premier sélectionnable de la liste (``catalogue`` : la règle d'avant, favoris en tête).

Aucun module sélectionnable : ``None``. Un pan qui cite déjà un ``moduleId`` (calepinage enregistré) n'est jamais
réécrit : la règle ne vaut que pour un pan neuf. Lecture PURE des entrées déjà construites : aucune base.
"""
from __future__ import annotations

__all__ = ['entree_de_depart', 'module_de_depart']


def entree_de_depart(entrees, du_devis):
    """``(entrée, origine)`` du module de départ parmi ``entrees`` (dans l'ordre servi), ou ``(None, None)``."""
    choisissables = [entree for entree in entrees if entree['selectionnable']]
    for origine, retenue in (
            ('conception', lambda e: du_devis is not None and str(e['module']['produitId']) == str(du_devis)),
            ('defaut', lambda e: bool(e.get('par_defaut'))),
            ('catalogue', lambda e: True)):
        entree = next((e for e in choisissables if retenue(e)), None)
        if entree is not None:
            return entree, origine
    return None, None


def module_de_depart(entree, origine, explication=None):
    """La valeur servie sous ``module_de_depart`` : ``{produitId, origine, explication}``, ou ``None``."""
    if entree is None:
        return None
    return {'produitId': entree['module']['produitId'], 'origine': origine, 'explication': explication}
