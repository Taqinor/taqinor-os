"""Le métré de câble solaire DC d'un devis existant : la règle de la composition
(60 m par paire d'entrées MPPT utilisée), relue sur les lignes réellement vendues.

La resynchronisation comptait 60 m par palier de 5 kWc pendant que la composition
comptait par paires : un panneau retiré puis remis ne rendait pas le même total.

La longueur de liaison DC du calepinage lié (tracée ou saisie à l'étape Électrique)
remplace les 30 m par sens de cette règle ; sans elle, la règle de départ reste.
"""
from decimal import Decimal

from .catalogue import (
    _est_au_metre, _is_cable_dc, _is_hybrid_inverter, _is_offgrid_inverter, _is_panel, _is_reseau_inverter,
    metre_cable_dc, metre_cable_dc_par_paires)


def _suit_les_paires(devis):
    """Un brouillon aux règles du 27/10/2026 ou plus récentes ; un devis envoyé, accepté ou né avant garde
    ce qu'il porte."""
    from .regles_calcul import REGLES_CORRIGEES_2710, regles_au_moins

    return devis.statut == 'brouillon' and regles_au_moins(devis, REGLES_CORRIGEES_2710)


def longueur_dc_du_calepinage(devis, layout=None):
    """La longueur de liaison DC (aller simple, en mètres) que retient le calepinage lié, quel que soit le
    statut du devis ; ``None`` sans longueur ou sans calepinage."""
    from apps.ventes.conception.porte_calepinage import longueurs_de_cable_du_devis

    return (longueurs_de_cable_du_devis(devis, layout) or {}).get('dc_m')


def liaison_dc_du_devis(devis, layout=None):
    """``{'dc_m': float | None}`` : la longueur de liaison DC (aller simple) du calepinage lié ; ``None``
    quand ce devis n'a pas à la suivre (:func:`_suit_les_paires`) ou n'a pas de calepinage lié."""
    if not _suit_les_paires(devis):
        return None
    from apps.ventes.conception.porte_calepinage import longueurs_de_cable_du_devis

    longueurs = longueurs_de_cable_du_devis(devis, layout)
    return None if longueurs is None else {'dc_m': longueurs.get('dc_m')}


def cable_dc_a_porter(devis, lignes, liaison, *, kwc, nb, nb_avec=None):
    """Vrai quand la longueur du calepinage changerait un métré de câble DC du devis (ligne vendue au mètre,
    quantité non tapée par le vendeur) : le même choix de ligne que la resynchronisation."""
    from .lignes import _classe_ligne

    if not (liaison and liaison['dc_m'] and nb > 0 and kwc and kwc > 0):
        return False
    cables = [li for li in lignes if li.produit is not None and not getattr(li, 'quantite_manuelle', False)
              and _classe_ligne(li, lambda nom: _is_cable_dc(nom) and _est_au_metre(nom))]
    for variante, metres in metres_dc_du_devis(devis, kwc=kwc, paliers=1, nb=nb, nb_avec=nb_avec,
                                               longueur_m=liaison['dc_m']):
        siens = [Decimal(str(li.quantite or 0)) for li in cables
                 if variante is None or (li.variante or '') == variante]
        if siens and max(siens) != metres:
            return True
    return False


def pose_pour_le_kit(devis, pose, presentes):
    """La pose lue par la complétion du kit, SANS sa longueur DC quand le devis porte déjà son câble ou n'a pas
    à la suivre : la complétion ne réécrit pas une ligne, elle n'a rien à en dire."""
    if pose and 'longueur_dc_m' in pose and ('cable_dc' in presentes or not _suit_les_paires(devis)):
        return {cle: valeur for cle, valeur in pose.items() if cle != 'longueur_dc_m'}
    return pose


def _metre(lignes, nb, kwc, longueur_m=None):
    """Le métré de ``nb`` panneaux avec les onduleurs portés par ``lignes``."""
    from .composition_residentielle import _paires_mppt
    from .lignes import _classe_ligne

    panneaux = [li for li in lignes if _classe_ligne(li, _is_panel)]
    panneau = max(panneaux, key=lambda li: li.quantite or 0).produit if panneaux else None
    vendus = [(li.produit, int(li.quantite or 1)) for li in lignes if li.produit is not None and any(
        _classe_ligne(li, famille) for famille in (_is_reseau_inverter, _is_hybrid_inverter, _is_offgrid_inverter))]
    return metre_cable_dc_par_paires(_paires_mppt(1, True, nb, kwc, panneau, vendus), longueur_m)


def metres_dc_du_devis(devis, *, kwc, paliers, nb, nb_avec=None, longueur_m=None):
    """``[(variante, mètres)]`` : ce que chaque ligne de câble DC doit porter.

    ``variante`` vaut ``None`` (toutes les lignes) sauf quand les deux options ont
    leur propre champ (``nb_avec``) : chacune a alors son métré, et une ligne
    commune prend le plus grand des deux. Un devis aux règles d'avant le
    27/10/2026, ou déjà envoyé, garde le compte par palier. ``longueur_m`` : la
    liaison DC du calepinage (:func:`liaison_dc_du_devis`), sinon 30 m par sens."""
    from .lignes import VARIANTE_AVEC, VARIANTE_SANS, _lignes_produit

    if not _suit_les_paires(devis):
        return [(None, metre_cable_dc(paliers))]
    lignes = _lignes_produit(devis)
    if nb_avec is None:
        return [(None, _metre(lignes, nb, kwc, longueur_m))]
    metres = []
    for option, compte in ((VARIANTE_SANS, nb), (VARIANTE_AVEC, nb_avec)):
        if compte > 0:
            siennes = [li for li in lignes if (li.variante or '') in ('', option)]
            metres.append((option, _metre(siennes, compte, kwc * compte / nb if nb else kwc, longueur_m)))
    return [*metres, ('', max(m for _option, m in metres))] if metres else []
