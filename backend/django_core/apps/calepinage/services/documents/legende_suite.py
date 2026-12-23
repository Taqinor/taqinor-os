"""La légende d'un plan qui ne tient plus sur sa feuille : FEUILLES DE SUITE.

Le bandeau latéral d'une planche A3 est étroit : sur une grande toiture, la
liste des chaînes le dépasse et sort de la page. Quand elle ne tient plus, elle
est reportée sur une ou plusieurs feuilles A3 de suite, en colonnes. Rien
n'est tronqué ni rétréci : les blocs gardent leur corps, une feuille de plus
s'ajoute. Mise en page seule : aucune grandeur n'est calculée ici.
"""
from __future__ import annotations

import re
import textwrap
from html import escape

#: Colonnes d'une feuille de suite et ordonnée de leur première ligne (mm).
_COLONNES = 4
_HAUT_DES_COLONNES = 30.0


def bas_du_bandeau(svg):
    """La ligne de base la plus basse écrite dans le bandeau latéral de la
    PREMIÈRE feuille de ``svg`` (``0`` si le bandeau est vide)."""
    from ..planche import (
        FIN_FEUILLE, FORMAT_A3_MM, LARGEUR_BANDEAU_MM, MARGE_MM,
    )

    bord = FORMAT_A3_MM[0] - MARGE_MM - LARGEUR_BANDEAU_MM
    premiere = svg.split(FIN_FEUILLE)[0]
    return max((float(y) for x, y in re.findall(
        r'<text x="([-\d.]+)" y="([-\d.]+)"', premiere)
        if float(x) >= bord), default=0.0)


def feuilles_de_suite(blocs, *, titre='', sous_titre='', pied=''):
    """Les corps des feuilles de suite portant ``blocs``.

    ``blocs`` : ``[(hauteur_mm, fabrique(x, y) -> svg)]``, dans l'ordre de
    lecture — un bloc n'est jamais coupé entre deux colonnes.
    """
    from ..planche import (
        FORMAT_A3_MM, GRIS_TEXTE, MARGE_MM, NOIR, _n, _pied_svg,
    )

    largeur, hauteur = FORMAT_A3_MM
    pas = (largeur - 2 * MARGE_MM) / _COLONNES
    bas = hauteur - MARGE_MM - 4.0
    pages = [[]]
    colonne, y = 0, _HAUT_DES_COLONNES
    for haut, fabrique in blocs:
        if y + haut > bas and y > _HAUT_DES_COLONNES:
            colonne, y = colonne + 1, _HAUT_DES_COLONNES
            if colonne == _COLONNES:
                pages.append([])
                colonne = 0
        pages[-1].append(fabrique(MARGE_MM + colonne * pas, y))
        y += haut

    corps = []
    for rang, morceaux in enumerate(pages, start=1):
        entete = '%s — légende des chaînes, suite %d/%d' % (
            titre or 'Plan', rang, len(pages))
        lignes = textwrap.wrap(entete, 110)
        if sous_titre:
            lignes += textwrap.wrap(sous_titre, 160)
        feuille = [
            '<rect x="0" y="0" width="%s" height="%s" fill="#ffffff" />'
            % (_n(largeur), _n(hauteur))]
        for numero, ligne in enumerate(lignes):
            feuille.append(
                '<text x="%s" y="%s" font-size="%s" fill="%s">%s</text>'
                % (_n(MARGE_MM), _n(MARGE_MM + 5.0 + 5.0 * numero),
                   '3.4' if numero else '4.4',
                   GRIS_TEXTE if numero else NOIR, escape(ligne)))
        corps.append(feuille + morceaux + [_pied_svg(pied)])
    return corps


def ajouter_des_feuilles(svg, corps):
    """``svg`` (une feuille, ou un empilement) suivi des feuilles ``corps``."""
    from ..planche import DEBUT_FEUILLE, FIN_FEUILLE, _svg_empile

    if DEBUT_FEUILLE in svg:
        motif = (re.escape(DEBUT_FEUILLE) + r'\n<svg [^>]*>\n'
                 + r'(.*?)\n</svg>\n' + re.escape(FIN_FEUILLE))
    else:
        motif = r'<svg [^>]*>\n(.*)\n</svg>\s*\Z'
    existants = [[c] for c in re.findall(motif, svg, re.DOTALL)]
    return _svg_empile(existants + list(corps))
