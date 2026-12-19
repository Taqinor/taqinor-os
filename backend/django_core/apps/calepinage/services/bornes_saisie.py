"""Lot 50 (rejeu 18) — les bornes de SAISIE de la pente d'un pan.

Une pente de pan s'écrit par quatre voies : ``POST layout/``, ``POST
layout/section/``, le brouillon d'atelier et l'import. Toutes passent ici, et la
borne n'est PAS recodée : c'est celle que le moteur accepte
(``core.calepinage.types.INCLINAISON_MAX_DEG``, 0° inclus à 90° exclu). En
pourcentage de pente, la même borne s'écrit « positif ou nul » (90° serait un
pourcentage infini).

Le refus est en clair et nomme le pan et le champ (D-ACAL-228) ; il ne vise
qu'une valeur NOUVELLE (absente ou différente dans le document déjà stocké,
pour la même zone) : un document déjà enregistré n'est jamais rendu
inenregistrable par un autre geste. ``ancien=None`` ⇒ tout est contrôlé
(import).
"""
from __future__ import annotations

import copy
import math

from core.calepinage.types import INCLINAISON_MAX_DEG

__all__ = ['pente_hors_bornes', 'pente_hors_bornes_section']


def _nombre(valeur):
    if isinstance(valeur, bool) or not isinstance(valeur, (int, float)):
        return None  # pas un nombre : le schéma du document s'en charge
    return float(valeur)


def _ecrit(valeur):
    """Un nombre à la française : 200, 89,9, -5."""
    if math.isfinite(valeur) and valeur == int(valeur):
        return str(int(valeur))
    return f'{valeur:.4g}'.replace('.', ',')


def _zones(document):
    zones = document.get('zones') if isinstance(document, dict) else None
    return [z for z in zones if isinstance(z, dict)] if isinstance(zones, list) else []


def _valeurs_de_pente(zone):
    """(chemin relatif, valeur, unité) des champs de pente d'une zone."""
    source = zone.get('pitchSource') if isinstance(zone.get('pitchSource'), dict) else {}
    return (('pitchDeg', zone.get('pitchDeg'), '°'),
            ('pitchSource.degres', source.get('degres'), '°'),
            ('pitchSource.pourcentage', source.get('pourcentage'), '%'))


def _message(zone, valeur, unite):
    pan = zone.get('label') or zone.get('id')
    if unite == '%':
        return (f'La pente du pan « {pan} » en pourcentage ne peut pas être '
                f'négative : {_ecrit(valeur)} % n’est pas possible.')
    return (f'La pente du pan « {pan} » doit être comprise entre 0 et '
            f'{_ecrit(INCLINAISON_MAX_DEG)}° ({_ecrit(INCLINAISON_MAX_DEG)}° exclu) : '
            f'{_ecrit(valeur)}° n’est pas possible.')


def _dans_les_bornes(valeur, unite):
    if unite == '%':
        return math.isfinite(valeur) and valeur >= 0.0
    return 0.0 <= valeur < INCLINAISON_MAX_DEG


def pente_hors_bornes(nouveau, ancien=None, *, refus=None):
    """``(chemin, message)`` de la première pente NOUVELLE hors bornes, sinon ``None``.

    ``refus`` (une classe d'exception ``(message, champ=...)``) : levée au lieu de rendre.
    """
    anciennes = {}
    if ancien is not None:
        for zone in _zones(ancien):
            anciennes[str(zone.get('id'))] = dict(
                (champ, valeur) for champ, valeur, _ in _valeurs_de_pente(zone))
    for index, zone in enumerate(_zones(nouveau)):
        avant = anciennes.get(str(zone.get('id')), {})
        for champ, brute, unite in _valeurs_de_pente(zone):
            valeur = _nombre(brute)
            if valeur is None or _dans_les_bornes(valeur, unite):
                continue
            if ancien is not None and avant.get(champ) == brute:
                continue  # déjà stockée telle quelle : pas un geste de cette écriture
            chemin, message = f'zones.{index}.{champ}', _message(zone, valeur, unite)
            if refus is not None:
                raise refus(message, champ=chemin)
            return chemin, message
    return None


def pente_hors_bornes_section(ancien, cle, zone_id, champs, *, refus=None):
    """Même contrôle pour ``layout/section`` (``cle == 'zones'``) : les ``champs``
    sont fusionnés dans une COPIE du document stocké, puis comparés à lui."""
    if cle != 'zones' or not isinstance(champs, dict) or not isinstance(ancien, dict):
        return None
    nouveau = copy.deepcopy(ancien)
    for zone in _zones(nouveau):
        if zone_id not in (None, '') and str(zone.get('id')) == str(zone_id):
            zone.update(champs)
    return pente_hors_bornes(nouveau, ancien, refus=refus)
