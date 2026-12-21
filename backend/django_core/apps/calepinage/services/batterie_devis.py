"""ACAL2148 (D-ACAL-311) — LE bilan batterie du calepinage, servi au devis.

Un seul moteur de batterie : la simulation chronologique du calepinage
(``services/batterie.simuler_batterie``, publiée par ``etapes/batterie`` sous
``resultat['batterie']['total']``), la plus réaliste (année météo pas à pas,
rendement réparti charge/décharge, bornes de charge ET de décharge, état
initial vide). Le devis la lit ici, par une seule fonction, au lieu de refaire
son propre jour type.

Lecture PURE : rien n'est écrit, aucun statut touché ; une conception
« rapide » (ACAL1008) ne sert rien au devis.
"""


def bilan_batterie_servi(devis_id, company):
    """``resultat['batterie']['total']`` du calepinage qui porte ``devis_id``
    (même calepinage lisible que la production posée), augmenté de
    ``perime`` (la simulation servie est-elle périmée ?) ; ``None`` sans
    calepinage, sans simulation de batterie ou sans société."""
    if company is None or not devis_id:
        return None
    from ..selectors import (
        _calepinage_lisible_pour_devis, lignes_lues_une_fois, resultat_servi, variante_portant_le_devis)
    from ..selectors_devis import conception_rapide

    with lignes_lues_une_fois():
        calepinage = _calepinage_lisible_pour_devis(devis_id, company)
        if calepinage is None or conception_rapide(calepinage):
            return None
        variante = variante_portant_le_devis(calepinage, devis_id)
        resultat = resultat_servi(calepinage, variante=variante)
    if not isinstance(resultat, dict):
        return None
    total = (resultat.get('batterie') or {}).get('total')
    if not isinstance(total, dict):
        return None
    return dict(total, perime=bool(resultat.get('simulation_perimee')))
