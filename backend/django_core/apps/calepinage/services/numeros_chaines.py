"""D-ACAL-315 « sans trou » — le numéro de chaîne AFFICHÉ (un seul endroit le décide).

Le numéro servi (``chaine``) reste l'IDENTIFIANT : clés, couleurs, saisies et
enregistrements ne changent pas. Tout lecteur, écran ou document, AFFICHE
``chaine_affichee`` : le rang 1..n du numéro dans l'ordre des numéros servis
(chaînes 1, 2, 4 ⇒ affichées 1, 2, 3).

Le rang se calcule sur la table ENTIÈRE, jamais sur un sous-ensemble (un pan,
une entrée MPPT) : sinon la même chaîne porterait deux numéros.
"""
from __future__ import annotations

__all__ = ['numeros_affichage', 'numeroter']


def numeros_affichage(table):
    """``{n° de chaîne: n° affiché}`` de la table module → chaîne ENTIÈRE."""
    servis = sorted({ligne['chaine'] for ligne in table or ()
                     if isinstance(ligne, dict) and ligne.get('chaine') is not None})
    return {numero: rang for rang, numero in enumerate(servis, 1)}


def numeroter(table):
    """Pose ``chaine_affichee`` sur chaque ligne de la table (``None`` sans chaîne)."""
    rangs = numeros_affichage(table)
    for ligne in table:
        ligne['chaine_affichee'] = rangs.get(ligne['chaine'])
    return table
