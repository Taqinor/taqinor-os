"""P99-08 / P99-09 — ce qu'une équipe de pose lit sur la feuille d'un champ au sol.

Les réglages SAISIS de la surface (orientation, inclinaison, module) et le pas
entre rangées que le moteur a publié, en mots de terrain ; et le repère ``Tn``
de chaque table, le même sur le PDF et sur le DXF. Rien n'est calculé ni
supposé : une valeur absente ne s'imprime pas.

Module pur (aucun modèle, aucune I/O).
"""
from __future__ import annotations

from .layout import layout_decrit_une_geometrie
from .valeurs import nombre

_POINTS_CARDINAUX = (
    'nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest',
    'nord-ouest')


def _fr(valeur, decimales=None):
    texte = ('%g' % valeur) if decimales is None else '%.*f' % (decimales, valeur)
    return texte.replace('.', ',')


def reglages_de_terrain(surface):
    """Les lignes de la légende d'une surface de pose BRUTE (``poseSurfaces[]``)."""
    lignes = []
    azimut = nombre(surface.get('rowAzimuthDeg'))
    if azimut is not None:
        point = _POINTS_CARDINAUX[int((azimut % 360 + 22.5) // 45) % 8]
        # « vers l'est » ; un azimut saisi 540 ou −180 s'imprime dans 0-360.
        article = "l'" if point in ('est', 'ouest') else 'le '
        lignes.append('Modules tournés vers %s%s (%s°)' % (article, point, _fr(azimut % 360)))
    inclinaison = nombre(surface.get('tiltDeg'))
    if inclinaison is not None:
        lignes.append('Inclinaison des tables : %s°' % _fr(inclinaison))
    moteur = surface.get('engine')
    pas = nombre(moteur.get('rowPitchM')) if isinstance(moteur, dict) else None
    if pas is not None and pas > 0:
        lignes.append('Pas entre rangées : %s m' % _fr(pas, 2))
    grand = nombre(surface.get('moduleLongM'))
    petit = nombre(surface.get('moduleCourtM'))
    if grand and petit:
        puissance = nombre(surface.get('moduleWc'))
        lignes.append('Module : %s × %s m%s' % (
            _fr(grand, 3), _fr(petit, 3),
            ' — %s Wc' % _fr(puissance) if puissance else ''))
    return lignes


def genre_sans_toit(layout):
    """``'sol'`` / ``'ombriere'`` d'une conception qui n'a AUCUN pan de toit
    (seulement des surfaces de pose sur châssis), ``None`` sinon : les textes
    qui disent « toit » le disent alors juste."""
    if not isinstance(layout, dict) or layout_decrit_une_geometrie(layout):
        return None
    genres = [s.get('kind') or 'sol' for s in layout.get('poseSurfaces') or ()
              if isinstance(s, dict)]
    if not genres:
        return None
    return 'ombriere' if all(g == 'ombriere' for g in genres) else 'sol'


def centres_des_tables(coins_tables):
    """``[(repère, (x, y))]`` : ``T1``, ``T2``… au centre de chaque table."""
    return [('T%d' % numero,
             (sum(p[0] for p in coins) / len(coins),
              sum(p[1] for p in coins) / len(coins)))
            for numero, coins in enumerate(coins_tables, start=1) if coins]


def titre_de_surface(libelle, genre):
    """« Champ au sol » seul quand le libellé EST déjà le genre."""
    if str(libelle).strip().lower() == genre:
        return str(libelle).strip()
    return '%s (%s)' % (libelle, genre)
