"""Le métré de câble solaire DC d'un devis existant : la règle de la composition
(60 m par paire d'entrées MPPT utilisée), relue sur les lignes réellement vendues.

La resynchronisation comptait 60 m par palier de 5 kWc pendant que la composition
comptait par paires : un panneau retiré puis remis ne rendait pas le même total.
"""
from .catalogue import (
    _is_hybrid_inverter, _is_offgrid_inverter, _is_panel, _is_reseau_inverter, metre_cable_dc,
    metre_cable_dc_par_paires)


def _metre(lignes, nb, kwc):
    """Le métré de ``nb`` panneaux avec les onduleurs portés par ``lignes``."""
    from .composition_residentielle import _paires_mppt
    from .lignes import _classe_ligne

    panneaux = [li for li in lignes if _classe_ligne(li, _is_panel)]
    panneau = max(panneaux, key=lambda li: li.quantite or 0).produit if panneaux else None
    vendus = [(li.produit, int(li.quantite or 1)) for li in lignes if li.produit is not None and any(
        _classe_ligne(li, famille) for famille in (_is_reseau_inverter, _is_hybrid_inverter, _is_offgrid_inverter))]
    return metre_cable_dc_par_paires(_paires_mppt(1, True, nb, kwc, panneau, vendus))


def metres_dc_du_devis(devis, *, kwc, paliers, nb, nb_avec=None):
    """``[(variante, mètres)]`` : ce que chaque ligne de câble DC doit porter.

    ``variante`` vaut ``None`` (toutes les lignes) sauf quand les deux options ont
    leur propre champ (``nb_avec``) : chacune a alors son métré, et une ligne
    commune prend le plus grand des deux. Un devis aux règles d'avant le
    27/10/2026, ou déjà envoyé, garde le compte par palier."""
    from .lignes import VARIANTE_AVEC, VARIANTE_SANS, _lignes_produit
    from .regles_calcul import REGLES_CORRIGEES_2710, regles_au_moins

    if devis.statut != 'brouillon' or not regles_au_moins(devis, REGLES_CORRIGEES_2710):
        return [(None, metre_cable_dc(paliers))]
    lignes = _lignes_produit(devis)
    if nb_avec is None:
        return [(None, _metre(lignes, nb, kwc))]
    metres = []
    for option, compte in ((VARIANTE_SANS, nb), (VARIANTE_AVEC, nb_avec)):
        if compte > 0:
            siennes = [li for li in lignes if (li.variante or '') in ('', option)]
            metres.append((option, _metre(siennes, compte, kwc * compte / nb if nb else kwc)))
    return [*metres, ('', max(m for _option, m in metres))] if metres else []
