"""D-ACAL-315 « sans trou » — le numéro de panneau AFFICHÉ (un seul endroit le décide côté serveur).

Le numéro stocké (``panels[].n``, clé ``<pan>#<n>``) reste l'IDENTIFIANT : affectation, ombrage,
cheminement et enregistrements ne changent pas. Tout lecteur, écran ou document, AFFICHE le rang du
panneau parmi les panneaux posés de SON pan, dans l'ordre des numéros stockés (l'ordre de lecture),
compté à partir du « premier numéro » saisi (1 à défaut) : N panneaux = N numéros qui se suivent.

SAUF sur un pan CÂBLÉ, ou tant que la table d'affectation n'est pas lue (``None``) : l'invariant
ACAL1720 / D-ACAL-361 (« un numéro engagé désigne une place pour toujours ») garde le numéro stocké.

Jumeau atelier : ``roofPro11/numerotation.ts::modulesAffiches`` (même document d'essai,
``tests/fixtures/numeros_affiches.json``).
"""
from __future__ import annotations

from .production import cle_de_module, cle_de_pan, numeros_des_modules

__all__ = ['pans_cables', 'rangs_affiches', 'depart_du_pan', 'numeros_affiches',
           'numeros_des_pans', 'numeroter_modules', 'numero_de_ligne']


def pans_cables(table):
    """Les pans dont une chaîne référence au moins un module ; ``None`` = table non lue.
    Jumeau : ``numerotation.ts::pansCablesDesModules``."""
    if table is None:
        return None
    return {str(ligne.get('module')).rpartition('#')[0] for ligne in table
            if isinstance(ligne, dict) and ligne.get('chaine') is not None}


def rangs_affiches(numeros, depart=1, garder=False):
    """``{numéro stocké: numéro affiché}`` des panneaux posés d'UN pan
    (``garder`` : pan câblé ou table non lue, le numéro stocké reste)."""
    if garder:
        return {numero: numero for numero in numeros}
    return {numero: depart + rang
            for rang, numero in enumerate(sorted(set(numeros)))}


def depart_du_pan(zone):
    """``geometry.numerotation.depart`` saisi sur ce pan, sinon 1."""
    geometrie = zone.get('geometry') if isinstance(zone, dict) else None
    convention = (geometrie.get('numerotation')
                  if isinstance(geometrie, dict) else None)
    depart = convention.get('depart') if isinstance(convention, dict) else None
    if isinstance(depart, bool) or not isinstance(depart, int) or depart < 1:
        return 1
    return depart


def _affiches_du_pan(cle_pan, modules, numeros, depart, cables):
    stockes = [numeros[rang - 1] if numeros else rang
               for rang in range(1, modules + 1)]
    return {cle_de_module(cle_pan, rang, numeros): affiche
            for rang, affiche in enumerate(
                map(rangs_affiches(stockes, depart, cables is None or cle_pan in cables).get,
                    stockes), start=1)}


def numeros_affiches(layout, table=None):
    """``{clé de module: numéro affiché}`` de tous les pans DESSINÉS du document."""
    zones = layout.get('zones') if isinstance(layout, dict) else None
    affiches, cables = {}, pans_cables(table)
    for rang, zone in enumerate(zones if isinstance(zones, list) else [], start=1):
        geometrie = zone.get('geometry') if isinstance(zone, dict) else None
        panneaux = (geometrie.get('panels')
                    if isinstance(geometrie, dict) else None)
        if isinstance(panneaux, list):
            affiches.update(_affiches_du_pan(
                cle_de_pan(zone, rang), len(panneaux),
                numeros_des_modules(geometrie), depart_du_pan(zone), cables))
    return affiches


def numeros_des_pans(pans, table=None):
    """``{clé de module: numéro affiché}`` des pans d'une conception (``PanPose``)."""
    affiches, cables = {}, pans_cables(table)
    for pan in pans or ():
        affiches.update(_affiches_du_pan(
            pan.cle_stable, pan.modules, pan.numeros, getattr(pan, 'depart', 1), cables))
    return affiches


def numeroter_modules(table, pans):
    """Pose ``numero_affiche`` sur chaque ligne de la table module → chaîne."""
    affiches = numeros_des_pans(pans, table)
    for ligne in table:
        ligne['numero_affiche'] = affiches.get(ligne['module'])
    return table


def numero_de_ligne(ligne):
    """Le numéro à ÉCRIRE pour une ligne de la table : ``numero_affiche`` ;
    sur une ligne qui n'en porte pas (résultat rangé avant), celui de la clé."""
    if ligne.get('numero_affiche') is not None:
        return ligne['numero_affiche']
    reste = str(ligne.get('module') or '').rpartition('#')[2]
    return int(reste) if reste.isdigit() else None
