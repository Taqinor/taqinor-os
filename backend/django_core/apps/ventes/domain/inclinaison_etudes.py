"""L'inclinaison supposée des études C&I et agricoles : celle RANGÉE dans leur production.

Revue indépendante du 03/12/2026 (constat 2), même invariant que le résidentiel
(``inclinaison_residentielle``) : l'angle d'un devis est celui RANGÉ avec sa
production (``inclinaison_supposee_deg``, posé par ``moteur_ci.production.
bloc_production_ci`` et par ``pompage._production_du_champ``) ; une production
rangée SANS lui a été calculée avant ce changement : 30°. Seul un calcul sans
production rangée suit la règle du jour (``regles_calcul.angle_suppose_du_devis`` :
brouillon ou envoyé depuis la coupure 20°, envoyé avant 30°) — puis range l'angle
qu'il a pris.

* C&I : tout ce qui se calcule À CÔTÉ d'une ``production_figee`` (contenance du
  toit plat, phrases et alertes de la production, série rasante) prend l'angle
  de cette production figée.
* Agricole : le rendu (``economie_pompage``) et le calepinage de pompage suivent
  l'angle de l'étude de pompage rangée ; un RE-calcul d'un brouillon prend la
  règle du jour (l'étude rangée change alors d'angle avec lui).
"""

CLE_ANGLE = 'inclinaison_supposee_deg'


def _angle_range(production):
    """L'angle rangé d'une production (30° s'il manque), ``None`` sans production."""
    if not isinstance(production, dict) or not production:
        return None
    from apps.parametres.pvgis_profils import PVGIS_ANGLE_HISTORIQUE_DEG
    return production.get(CLE_ANGLE, PVGIS_ANGLE_HISTORIQUE_DEG)


def _params(devis):
    return getattr(devis, 'etude_params', None) or {}


def angle_de_l_etude_ci(devis):
    """C&I : l'angle de la ``production_figee`` du devis, sinon de la production
    de son étude rangée, sinon la règle du jour."""
    from .regles_calcul import angle_suppose_du_devis
    params = _params(devis)
    for production in (params.get('production_figee'), (params.get('etude_ci') or {}).get('production')):
        angle = _angle_range(production)
        if angle is not None:
            return angle
    return angle_suppose_du_devis(devis)


def angle_de_l_etude_pompage(devis, *, recalcul=False):
    """Agricole : l'angle de l'étude de pompage rangée (``etude_params['production']``),
    sinon la règle du jour. ``recalcul`` : un brouillon recalculé prend la règle du
    jour ; un devis sorti du brouillon garde l'angle rangé."""
    from .inclinaison_residentielle import a_quitte_le_brouillon
    from .regles_calcul import angle_suppose_du_devis
    if recalcul and not a_quitte_le_brouillon(devis):
        return angle_suppose_du_devis(devis)
    angle = _angle_range(_params(devis).get('production'))
    return angle_suppose_du_devis(devis) if angle is None else angle


def plan_de_l_etude_ci(devis):
    """``pvgis_profils.plan_suppose`` à :func:`angle_de_l_etude_ci`."""
    from apps.parametres.pvgis_profils import plan_suppose
    return plan_suppose(angle_de_l_etude_ci(devis))


def plan_de_l_etude_pompage(devis, *, recalcul=False):
    """``pvgis_profils.plan_suppose`` à :func:`angle_de_l_etude_pompage`."""
    from apps.parametres.pvgis_profils import plan_suppose
    return plan_suppose(angle_de_l_etude_pompage(devis, recalcul=recalcul))
