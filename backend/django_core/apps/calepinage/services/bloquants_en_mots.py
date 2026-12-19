"""Lot 42 — un bloquant électrique dit en mots de métier, pour le refus de « Générer le devis ».

Le noyau (``core.electrique.chaines``) prononce ses bloquants pour un électricien
(« Isc cumulé », « entrée MPPT », « hors spécification ») : ce texte reste celui de la note
de calcul et du verdict électrique. Le refus servi à la personne qui génère un devis
(D-ACAL-228 : l'écran dit en clair ce qui ne va pas) le redit sans sigle, par la SEULE fonction
de phrase ``core.electrique.en_mots.redire`` (celle de l'option non proposée et du refus de la
conception), suivie du geste. Le ``code`` et le ``detail`` ne changent pas ; un libellé que cette
fonction ne sait pas lire est rendu TEL QUEL.
"""
from __future__ import annotations

from core.electrique.en_mots import redire

#: Le geste, dit après la phrase d'un courant de court-circuit qui dépasse.
GESTE_ISC = ('Réduisez le nombre de chaînes sur cette entrée ou choisissez un onduleur aux entrées '
             'plus larges.')

_GESTES = {'CH_ISC_CUMULE_HORS_SPECIFICATION': GESTE_ISC}


def en_mots(bloquant):
    """Le bloquant ``{code, libelle, detail}`` au libellé redit en mots de métier (une copie)."""
    geste = _GESTES.get((bloquant or {}).get('code'))
    libelle = str((bloquant or {}).get('libelle') or '')
    redit = redire(libelle)
    if not geste or redit == libelle:
        return bloquant
    return dict(bloquant, libelle='%s%s. %s' % (redit[:1].upper(), redit[1:], geste))
