"""D-ACAL-318 (ACAL2167) — le besoin d'un pan resté en AUTOMATIQUE ne se range jamais.

``zones[].neededPanels`` n'est une donnée que si la personne l'a choisi
(``neededAuto: false``). Tant que la taille est automatique, ce nombre se
recalcule à l'ouverture : il n'est ni enregistré, ni servi depuis un document ancien
qui le porte encore. Seul ``pose_pour_moteur._a_la_main`` le lit encore, pour un document
d'avant la marque ``poseManuelle`` : sa réponse ne change pas. Fonctions PURES : le document reçu n'est jamais modifié.

L'atelier part, à l'ouverture, du nombre de modules POSÉS sur ce pan
(:func:`document_servi`) tant qu'aucune facture n'est connue : sans ce repère il
lirait « aucun besoin » et remplirait le toit (ACAL367).
"""
from __future__ import annotations


def _besoin_automatique(zone):
    """Ce pan laisse-t-il sa taille en automatique ?"""
    return isinstance(zone, dict) and zone.get('neededAuto') is True


def _avec_zones(document, transformer):
    """``document`` dont chaque pan automatique passe par ``transformer(rang, pan)`` ; le MÊME objet sans
    pan automatique."""
    zones = document.get('zones') if isinstance(document, dict) else None
    if not isinstance(zones, list) or not any(_besoin_automatique(zone) for zone in zones):
        return document
    return {**document, 'zones': [transformer(rang, zone) if _besoin_automatique(zone) else zone
                                  for rang, zone in enumerate(zones)]}


def _sans_le_nombre(_rang, zone):
    return {cle: valeur for cle, valeur in zone.items() if cle != 'neededPanels'}


def sans_besoin_automatique(document):
    """Le document privé du nombre de panneaux de ses pans automatiques."""
    return _avec_zones(document, _sans_le_nombre)


def document_a_ranger(ancien, nouveau):
    """Le document à ENREGISTRER : jamais le besoin d'un pan automatique.

    Quand ce besoin est la seule différence avec le document déjà rangé, celui-ci garde les
    octets qu'il avait (un document ancien porte encore le nombre) : regarder un pan ne
    change ni le dossier, ni son empreinte, donc ne périme ni sa simulation ni son devis.
    """
    from .layout import empreinte_document

    nu = sans_besoin_automatique(nouveau)
    if not isinstance(ancien, dict) or not isinstance(nu, dict) or sans_besoin_automatique(ancien) is ancien:
        return nu
    if empreinte_document(sans_besoin_automatique(ancien)) != empreinte_document(nu):
        return nu
    rangees = ancien['zones']

    def comme_range(rang, zone):
        range_ = rangees[rang]
        return {**zone, 'neededPanels': range_['neededPanels']} if 'neededPanels' in range_ else zone

    return _avec_zones(nu, comme_range)


def _modules_poses(zone):
    """Le nombre de modules posés sur ce pan, 0 sans pose."""
    pose = zone.get('geometry') if isinstance(zone, dict) else None
    nombre = pose.get('count') if isinstance(pose, dict) else None
    if isinstance(nombre, bool) or not isinstance(nombre, (int, float)):
        return 0
    return max(0, int(nombre))


def document_servi(document):
    """Le document SERVI à l'atelier : un pan automatique y part du nombre de modules posés, jamais du
    nombre qu'un document ancien porte."""
    return _avec_zones(document, lambda _rang, zone: {**zone, 'neededPanels': _modules_poses(zone)})
