"""ACAL1726 — la planche A3 « Plan de pose » teinte chaque module par sa chaîne.

La planche peignait tous les modules posés en vert fixe, alors que l'écran, le
plan de câblage et les feuilles de pan colorent par chaîne. Ce module reprend
LA table publiée (``electrique.affectation[]``, sa couleur est
``couleur_de_chaine(numéro)`` : source unique, ``core/electrique``) via
``documents/plan_cablage._plan_de_cablage`` — jamais une seconde partition.

* un module raccordé : trait de la teinte de sa chaîne, fond de la même
  teinte éclaircie ; la légende dit « Chaîne N — n modules » ;
* un module non raccordé : teinte neutre (``COULEUR_NON_AFFECTE``), pointillé
  fin, et la légende le dit ;
* aucune chaîne publiée : la géométrie est rendue telle quelle (vert d'avant).

Aucun chiffre n'est ajouté : seulement des couleurs et le compte de modules
déjà publié par l'affectation.
"""
from __future__ import annotations

import re

from .chaines import COULEUR_NON_AFFECTE

#: Fond d'un module non raccordé, et son pointillé : distincts du gris d'un
#: module existant (``#9e9e9e`` / ``1 0.6``).
FOND_NON_RACCORDE = '#f5f5f5'
TIRETS_NON_RACCORDE = '0.5 0.5'
LIBELLE_NON_RACCORDE = 'Module non raccordé à une chaîne'

#: Part de la teinte de chaîne gardée dans le fond (le reste est du blanc).
_PART_TEINTE_FOND = 0.25


def _fond_clair(couleur):
    """``'rgb(36, 130, 214)'`` -> la même teinte mêlée de blanc."""
    composantes = [int(v) for v in re.findall(r'\d+', couleur)[:3]]
    if len(composantes) != 3:
        return FOND_NON_RACCORDE
    return 'rgb(%d, %d, %d)' % tuple(
        round(255 - (255 - v) * _PART_TEINTE_FOND) for v in composantes)


def teinter_geometrie(geometrie, roof_layout, affectation):
    """La géométrie portant, par pan, ``chaines_modules`` (parallèle à
    ``pan['modules']`` : ``(chaine | None, couleur | None)``) et, au niveau
    de la géométrie, ``legende_chaines``. Sans chaîne publiée, ou si les
    modules dessinés ne se recoupent pas avec l'affectation : ``geometrie``
    elle-même, inchangée."""
    from .documents.plan_cablage import PlanCablageRefuse, _plan_de_cablage
    from .planche import PlancheRefusee

    try:
        plan = _plan_de_cablage(roof_layout, affectation)
    except (PlanCablageRefuse, PlancheRefusee):
        return geometrie
    pans = geometrie.get('pans') or ()
    modules = plan['modules']
    if sum(len(pan['modules']) for pan in pans) != len(modules):
        return geometrie
    teintes, debut = [], 0
    for pan in pans:
        fin = debut + len(pan['modules'])
        teintes.append([(m['chaine'], m['couleur']) for m in modules[debut:fin]])
        debut = fin
    return dict(
        geometrie,
        pans=[dict(pan, chaines_modules=pan_teintes)
              for pan, pan_teintes in zip(pans, teintes)],
        legende_chaines={
            'chaines': [(e['chaine'], e['couleur'], e['modules'])
                        for e in plan['legende']],
            'non_raccordes': sum(1 for m in modules if m['chaine'] is None),
        })


def teinte_du_module(pan, rang):
    """``(contour, fond, tirets)`` du module ``rang`` du pan, ou ``None`` quand
    le pan n'est pas teinté (le dessin d'avant s'applique)."""
    teintes = pan.get('chaines_modules')
    if not teintes or rang >= len(teintes):
        return None
    chaine, couleur = teintes[rang]
    if chaine is None or not couleur:
        return COULEUR_NON_AFFECTE, FOND_NON_RACCORDE, TIRETS_NON_RACCORDE
    return couleur, _fond_clair(couleur), ''


def entrees_de_legende(legende):
    """Les entrées de légende ``(contour, fond, libelle[, tirets])``."""
    entrees = []
    for chaine, couleur, nombre in legende['chaines']:
        entrees.append((couleur, _fond_clair(couleur), 'Chaîne %s — %d module%s'
                        % (chaine, nombre, '' if nombre < 2 else 's')))
    if legende['non_raccordes']:
        entrees.append((COULEUR_NON_AFFECTE, FOND_NON_RACCORDE,
                        '%s — %d' % (LIBELLE_NON_RACCORDE,
                                     legende['non_raccordes']),
                        TIRETS_NON_RACCORDE))
    return entrees
