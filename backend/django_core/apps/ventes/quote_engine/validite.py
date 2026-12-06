"""Lot 22 — la règle de la pastille de validité, UNE source pour les deux
couvertures (``residential.cover`` et ``ci.couverture``) : chacune garde son
libellé ; seule la décision « date seule » vit ici. Rendu seul — aucun calcul,
aucun statut touché (règle #4)."""
from __future__ import annotations


def date_seule(d):
    """ERR-CADV83-COUVERTURES — la réserve « prix révisable au-delà » ; un devis
    sous le niveau 11 garde la pastille qu'il a reçue. Lot 22 (fondateur
    06/12/2026) : devis accepté (``validite_prix_convenu``, posé par le
    builder), le prix est convenu — la date seule."""
    return bool(d.get("regles_validite_historique") or d.get("validite_prix_convenu"))
