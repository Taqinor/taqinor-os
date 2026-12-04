"""Blocs ADDITIFS de la page client tirés du calepinage servi (clés absentes sans donnée).

- ``visionneuse_soleil`` (D-ACAL-132, lot 6) : contrat ``visionneuse_soleil.json``.
- ``onduleur_ecretage`` (fondateur 04/12/2026, D3) : écrêtage de l'onduleur VENDU par
  option, servi avec le bloc d'économies (même case que ``offres_tailles``) ;
  contrat ``onduleur_ecretage.json``.

Regroupés ici pour que ``public_views.proposal_data`` (fonction-mur, C20) ne grossisse pas.
"""
from __future__ import annotations

from .payload_onduleur import onduleur_ecretage_public
from .visionneuse_soleil import visionneuse_soleil_publique


def poser_blocs_calepinage(payload, devis, data, roof_layout, niveau, economies_servies):
    """Pose les deux clés sur ``payload`` quand elles ont une valeur ; ne rend rien."""
    if (soleil := visionneuse_soleil_publique(devis, roof_layout, niveau)) is not None:
        payload['visionneuse_soleil'] = soleil
    if economies_servies and (ecretage := onduleur_ecretage_public(devis, data)) is not None:
        payload['onduleur_ecretage'] = ecretage
