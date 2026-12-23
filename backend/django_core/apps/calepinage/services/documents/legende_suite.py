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


def feuilles_de_suite(blocs, *, titre='', sous_titre='', pied='',
                      format_mm=None, colonnes=_COLONNES, pied_morceaux=None):
    """Les corps des feuilles de suite portant ``blocs``.

    ``blocs`` : ``[(hauteur_mm, fabrique(x, y) -> svg)]``, dans l'ordre de
    lecture — un bloc n'est jamais coupé entre deux colonnes.
    """
    from ..planche import (
        FORMAT_A3_MM, GRIS_TEXTE, MARGE_MM, NOIR, _n, _pied_svg,
    )

    largeur, hauteur = format_mm or FORMAT_A3_MM
    pas = (largeur - 2 * MARGE_MM) / colonnes
    bas = hauteur - MARGE_MM - 4.0
    pages = [[]]
    colonne, y = 0, _HAUT_DES_COLONNES
    for haut, fabrique in blocs:
        if y + haut > bas and y > _HAUT_DES_COLONNES:
            colonne, y = colonne + 1, _HAUT_DES_COLONNES
            if colonne == colonnes:
                pages.append([])
                colonne = 0
        pages[-1].append(fabrique(MARGE_MM + colonne * pas, y))
        y += haut

    corps = []
    for rang, morceaux in enumerate(pages, start=1):
        entete = '%s — légende des chaînes, suite %d/%d' % (
            titre or 'Plan', rang, len(pages))
        lignes = textwrap.wrap(entete, int(largeur / 3.8))
        if sous_titre:
            lignes += textwrap.wrap(sous_titre, int(largeur / 2.6))
        feuille = [
            '<rect x="0" y="0" width="%s" height="%s" fill="#ffffff" />'
            % (_n(largeur), _n(hauteur))]
        for numero, ligne in enumerate(lignes):
            feuille.append(
                '<text x="%s" y="%s" font-size="%s" fill="%s">%s</text>'
                % (_n(MARGE_MM), _n(MARGE_MM + 5.0 + 5.0 * numero),
                   '3.4' if numero else '4.4',
                   GRIS_TEXTE if numero else NOIR, escape(ligne)))
        corps.append(feuille + morceaux + (
            [_pied_svg(pied)] if pied_morceaux is None else pied_morceaux))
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


def _ligne_de_tension(texte):
    """Le bloc d'une ligne « Chaîne N : … » du bandeau, repliée aux mots."""
    from ..planche import NOIR, _n

    lignes = textwrap.wrap(texte, 52, subsequent_indent='  ')
    return 4.4 * len(lignes), lambda x, y: ''.join(
        '<text x="%s" y="%s" font-size="3.2" fill="%s">%s</text>'
        % (_n(x), _n(y + 4.4 * rang), NOIR, escape(ligne))
        for rang, ligne in enumerate(lignes))


def _entree_de_chaine(numero, couleur, nombre):
    """Le bloc « Chaîne N — n modules » de la légende, avec sa teinte."""
    from ..planche import NOIR, _n

    texte = 'Chaîne %s — %d module%s' % (numero, nombre,
                                         '' if nombre < 2 else 's')
    return 4.6, lambda x, y: (
        '<rect x="%s" y="%s" width="4" height="3" fill="%s" />'
        '<text x="%s" y="%s" font-size="3.2" fill="%s">%s</text>'
        % (_n(x), _n(y - 2.4), couleur, _n(x + 6.0), _n(y), NOIR,
           escape(texte)))


def plan_pose_avec_suite(rendre, bandeau, *, titre, sous_titre, pied):
    """Le plan de pose : la feuille d'avant si son bandeau tient ; sinon les
    entrées de légende et les tensions PAR CHAÎNE passent sur des feuilles de
    suite. ``rendre(bandeau, **options)`` rend la feuille A3."""
    from ..planche import FORMAT_A3_MM, MARGE_MM
    from .plan_cablage import _RENVOI

    svg = rendre(bandeau)
    if bas_du_bandeau(svg) <= FORMAT_A3_MM[1] - MARGE_MM:
        return svg
    chaines = []
    tensions = [t for t in bandeau if t.startswith('Chaîne ')]
    reste = tuple(t for t in bandeau if not t.startswith('Chaîne '))
    svg = rendre((_RENVOI,) + reste, chaines_reportees=chaines)
    blocs = [_entree_de_chaine(*c) for c in chaines]
    blocs += [_ligne_de_tension(t) for t in tensions]
    if not blocs:
        return rendre(bandeau)
    return ajouter_des_feuilles(svg, feuilles_de_suite(
        blocs, titre=titre, sous_titre=sous_titre, pied=pied))
