"""Fondateur 05/12/2026 — la POSE des modules (portrait / paysage) sur la page client.

L'atelier écrit la pose de chaque pan dans le document (``geometry.panelOrientation``,
ACAL608) et, en pose mixte, celle de chaque module (``panels[].orient``). La liste
blanche publique (``public_views._safe_zone_geometry``) ne la republiait pas : la page la
DEVINAIT depuis les écarts entre panneaux et, sur un placement libre irrégulier, ne
trouvait aucun pas commun — elle dessinait alors tout en paysage sur un toit plat, des
modules de 2,38 m posés sur des positions de portrait (DEV-202612-0012).

Énumérations fermées : toute autre valeur est jetée, jamais republiée.
"""

POSES_PAN = ('portrait', 'landscape', 'mixed')
POSES_MODULE = ('portrait', 'landscape')


def pose_du_pan(brut):
    """``{'panelOrientation': …}`` quand l'atelier l'a écrite, sinon ``{}``."""
    pose = brut.get('panelOrientation') if isinstance(brut, dict) else None
    return {'panelOrientation': pose} if pose in POSES_PAN else {}


def pose_du_module(cellule):
    """``{'orient': …}`` d'un module de pose mixte, sinon ``{}``."""
    pose = cellule.get('orient') if isinstance(cellule, dict) else None
    return {'orient': pose} if pose in POSES_MODULE else {}
