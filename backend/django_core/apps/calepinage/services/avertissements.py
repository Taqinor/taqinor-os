"""ACAL1540 — les avertissements du dossier électrique servis UNE fois.

Extrait de ``electrique.py`` (fichier mur, budget nul) sans changement de corps.
"""


def _avertissements_uniques(messages):
    """ACAL1540 — chaque avertissement servi UNE fois, dans l'ordre : sans
    norme, câbles, protections et terre omettent pour la MÊME raison."""
    vus, uniques = set(), []
    for message in messages:
        cle = message if isinstance(message, str) else id(message)
        if cle not in vus:
            vus.add(cle)
            uniques.append(message)
    return uniques
