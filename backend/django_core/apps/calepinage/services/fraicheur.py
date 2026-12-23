"""R104-3 — LA fraîcheur d'une simulation, dite par une seule fonction et avec un seul vocabulaire.

Deux lectures la servent sous la même clé, ``production_nature`` :

* ``GET resultat/`` (:func:`avec_nature`) recompose les entrées du dossier et juge l'empreinte ENTIÈRE à
  l'instant : ``simulation_a_jour`` ou ``simulation_perimee`` ;
* la LISTE (``lecture_liste.production_servie``) ne recompose rien : ``simulation_perimee`` quand ce qui est
  rangé contredit la simulation (ou que la dernière ouverture du dossier l'a dite périmée), sinon
  ``simulation_non_verifiee``. Elle ne dit jamais « à jour ».

``None`` : aucune simulation. Calcul pur, aucune lecture en base.
"""
from __future__ import annotations

__all__ = ['NATURE_SIMULATION_A_JOUR', 'NATURE_SIMULATION_NON_VERIFIEE', 'NATURE_SIMULATION_PERIMEE',
           'avec_nature', 'nature_de_la_simulation']

NATURE_SIMULATION_A_JOUR = 'simulation_a_jour'
NATURE_SIMULATION_NON_VERIFIEE = 'simulation_non_verifiee'
NATURE_SIMULATION_PERIMEE = 'simulation_perimee'


def nature_de_la_simulation(*, energie, contredite, jugee=False):
    """La nature de la simulation rangée.

    Args:
        energie: elle publie une énergie (P50 annuel, ou énergie d'une période partielle).
        contredite: une simulation existe et ne décrit plus le dossier. L'emporte sur ``energie`` : une
            batterie du devis changée laisse les chiffres servis, la simulation est périmée quand même.
        jugee: l'empreinte entière vient d'être comparée (``GET resultat/`` seulement).
    """
    if contredite:
        return NATURE_SIMULATION_PERIMEE
    if not energie:
        return None
    return NATURE_SIMULATION_A_JOUR if jugee else NATURE_SIMULATION_NON_VERIFIEE


def avec_nature(servi):
    """``servi`` (``electrique.resultat_calepinage``) et sa ``production_nature``. Posée pour la réponse de
    ``GET resultat/`` seule : dans le résultat lui-même, elle changerait l'empreinte des documents déjà remis
    (``empreinte_livrable`` y lit toutes les clés)."""
    return dict(servi, production_nature=nature_de_la_simulation(
        energie=bool(servi.get('simule')), contredite=bool(servi.get('simulation_perimee')), jugee=True))
