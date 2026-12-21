"""ACAL764 — UNE seule écriture de la période d'années d'une série météo.

Une année seule s'écrit « 2021 » (jamais « 2021-2021 ») ; plusieurs années
s'écrivent « 2021-2022 ». La provenance de la série et la ligne de couverture
du contrôle de qualité passent toutes deux par cette fonction : la même série
ne se lit plus « 2021-2022 » ici et « sur 2021 » là.
"""
from __future__ import annotations

__all__ = ['periode_annees']


def periode_annees(annees):
    """``'2021'`` / ``'2021-2022'`` depuis une liste d'années, ou ``None`` sans année.

    Seules la plus petite et la plus grande comptent ; des années non entières
    sont ignorées (jamais une période inventée).
    """
    valides = sorted({a for a in (annees or ()) if isinstance(a, int) and not isinstance(a, bool)})
    if not valides:
        return None
    premiere, derniere = valides[0], valides[-1]
    return str(premiere) if premiere == derniere else '%d-%d' % (premiere, derniere)
