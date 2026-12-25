"""CAL178 — l'export DXF du calepinage (ÉCRITURE).

Le constat
==========
``ezdxf`` est déjà une dépendance du dépôt, mais elle n'y sert qu'en LECTURE
(``apps/ao/dxf.py`` : ``ezdxf.read``). Aucun code de PRODUCTION n'écrivait de
DXF — ``ezdxf.new`` n'apparaissait que dans une fixture de test. Un bureau
d'études qui demandait le plan repartait donc avec un PDF qu'il ne pouvait pas
réutiliser. Parité : HelioScope exporte son schéma en DXF.

Aucune dépendance nouvelle n'est ajoutée : c'est la MÊME bibliothèque, dans
l'autre sens.

Ce que le fichier contient
==========================
Quatre calques NOMMÉS, et rien d'autre :

* ``TOITURE``   — le contour relevé et les pans ;
* ``OBSTACLES`` — les obstacles relevés, chacun à sa position et à son emprise ;
* ``MODULES``   — un objet par module POSÉ (rectangle quand l'emprise du module
  est SOURCÉE, sinon un point : on ne dessine jamais un rectangle de taille
  plausible, il se lirait comme une emprise mesurée) ;
* ``COTES``     — les cotes d'encombrement, MESURÉES sur la géométrie projetée.

Unités : le MÈTRE (``$INSUNITS``), parce que c'est l'unité de la géométrie
stockée. Un DXF sans unité déclarée s'ouvre en pouces chez la moitié des
lecteurs, et le plan y fait alors 39 fois sa taille.

La géométrie est celle de la planche (``services.planche.geometrie_de_planche``)
— la MÊME projection, donc le DXF et le PDF ne peuvent pas diverger.

CALX310 — le calque ``CHAINES``, SOUS UN PARAMÈTRE EXPLICITE
============================================================
``_document_dxf(geometrie, chaines=…)`` ajoute un cinquième calque, ``CHAINES`` :
un objet par module AFFECTÉ, teint de la couleur de sa chaîne (celle du plan de
câblage et de l'écran), et un texte ``C<n>`` (``C<n>*`` en affectation
manuelle). Sans le paramètre, le fichier est EXACTEMENT celui de CAL178 — les
quatre calques et rien d'autre. Un module non affecté n'entre PAS sur ce
calque : il reste sur ``MODULES``, jamais teinté d'une chaîne voisine.

CALX314 — le calque ``PROVENANCE`` (non imprimable)
===================================================
``_document_dxf(geometrie, provenance=…)`` pose UN bloc de texte (MTEXT) sur un
calque ``PROVENANCE`` marqué NON IMPRIMABLE : le fichier dit d'où il vient
(base de rayonnement, version du moteur, empreintes) sans charger le tirage.
Les lignes sont celles de ``provenance_document.lignes_de_provenance`` — la
fonction PARTAGÉE avec le classeur XLSX et l'export JSON. ``exporter_dxf`` la
passe toujours ; sans le paramètre, ``document_dxf`` reste celui de CAL178.
"""
from __future__ import annotations

import math

from .feuille_surface_terrain import centres_des_tables, titre_de_surface
from .numeros_chaines import numeros_affichage

__all__ = [
    'CALQUE_TOITURE', 'CALQUE_OBSTACLES', 'CALQUE_MODULES', 'CALQUE_COTES',
    'CALQUES', 'octets_dxf', 'exporter_dxf',
    # CALX310
    'CALQUE_CHAINES',
    # CALX314
    'CALQUE_PROVENANCE',
    # ACAL1721
    'CALQUE_NUMEROS', '_modules_numerotes', 'affectation_pour_dxf',
    # Lot 69
    'CALQUE_PROVISOIRE',
]

CALQUE_TOITURE = 'TOITURE'
CALQUE_OBSTACLES = 'OBSTACLES'
CALQUE_MODULES = 'MODULES'
CALQUE_COTES = 'COTES'

#: Les quatre calques, avec leur couleur d'index AutoCAD (7 = noir/blanc selon
#: le fond, 1 = rouge, 3 = vert, 5 = bleu). Des couleurs d'INDEX et non des
#: RVB : c'est ce que tout lecteur DXF, même ancien, sait afficher.
CALQUES = (
    (CALQUE_TOITURE, 7),
    (CALQUE_OBSTACLES, 1),
    (CALQUE_MODULES, 3),
    (CALQUE_COTES, 5),
)

#: CALX310 — le calque du câblage, déclaré SEULEMENT sur demande explicite
#: (``chaines=``), avec sa couleur d'index (6 = magenta) ; chaque objet y
#: porte en plus la couleur VRAIE de sa chaîne.
CALQUE_CHAINES = 'CHAINES'
COULEUR_CALQUE_CHAINES = 6

#: ACAL1003 — le calque de la consigne d'un pan compté sans (toutes) ses
#: positions, déclaré SEULEMENT quand un tel pan existe (8 = gris foncé,
#: 30 = orange) : les quatre calques d'un dessin complet ne changent pas.
CALQUE_POSITIONS = 'POSITIONS_MANQUANTES'
COULEUR_CALQUE_POSITIONS = 30

#: Hauteur du texte des cotes, en mètres (l'unité du dessin).
HAUTEUR_TEXTE_M = 0.25

#: Hauteur du repère de chaîne ``C<n>`` posé sur chaque module (m).
HAUTEUR_REPERE_CHAINE_M = 0.2

#: CALX314 — le calque de provenance, NON IMPRIMABLE (8 = gris d'index).
CALQUE_PROVENANCE = 'PROVENANCE'
COULEUR_CALQUE_PROVENANCE = 8

#: Lot 69 — le calque de la mention « provisoire » (conception en recalcul),
#: IMPRIMABLE (1 = rouge), déclaré SEULEMENT quand la mention est passée.
CALQUE_PROVISOIRE = 'PROVISOIRE'
COULEUR_CALQUE_PROVISOIRE = 1


def _sommets(points):
    """L'ensemble des sommets arrondis au dixième de millimètre (m)."""
    return frozenset((round(x, 4), round(y, 4)) for x, y in points)


def _document_dxf(geometrie, *, chaines=None, provenance=None, modules=None,
                  mention=None):
    """``geometrie_de_planche(...)`` -> un document ``ezdxf`` prêt à écrire.

    L'import d'``ezdxf`` est FONCTION-LOCAL : la bibliothèque n'a aucune raison
    d'être chargée au démarrage de Django pour une sortie qu'on demande
    rarement.

    CALX310 — ``chaines`` (les ``modules`` de
    ``services.documents.plan_cablage.plan_de_cablage`` : ``{module, centre,
    chaine, couleur, manuel}``) ajoute le calque ``CHAINES``. ``None`` (le
    défaut) : aucun calque de plus.

    CALX314 — ``provenance`` (les lignes ``(libellé, valeur)`` de
    ``provenance_document.lignes_de_provenance``) ajoute le calque
    ``PROVENANCE``, non imprimable. ``None`` (le défaut) : aucun calque de plus.

    ACAL1721 — ``modules`` (``[{module, pan, numero, chaine, centre, coins}]``,
    voir ``_modules_numerotes``) ajoute le calque ``NUMEROS`` : un bloc
    ``MODULE_POSE`` par module, attributs ``PAN``, ``N``, ``CHAINE``.

    Lot 69 — ``mention`` (un texte, ex. « Provisoire — conception en
    recalcul ») ajoute le calque ``PROVISOIRE``, imprimable, au-dessus du
    dessin. ``None`` (le défaut) : aucun calque de plus.
    """
    import ezdxf
    from ezdxf import units

    from apps.calepinage.services.planche import coins_du_module

    document = ezdxf.new(setup=True)
    # L'unité du DESSIN est celle de la géométrie stockée : le mètre. Sans
    # cette déclaration, la moitié des lecteurs ouvre le fichier en pouces.
    document.units = units.M
    document.header['$INSUNITS'] = units.M
    for nom, couleur in CALQUES:
        document.layers.add(name=nom, color=couleur)
    espace = document.modelspace()

    contour = geometrie.get('contour') or ()
    # ACAL604 — un anneau de pan dont les sommets (arrondis au dixième de
    # millimètre) sont ceux d'un anneau déjà écrit n'est pas réécrit.
    anneaux = set()
    if len(contour) >= 3:
        anneaux.add(_sommets(contour))
        espace.add_lwpolyline(contour, close=True,
                              dxfattribs={'layer': CALQUE_TOITURE})
    for pan in geometrie.get('pans') or ():
        if len(pan['points']) >= 3 and _sommets(pan['points']) not in anneaux:
            anneaux.add(_sommets(pan['points']))
            espace.add_lwpolyline(pan['points'], close=True,
                                  dxfattribs={'layer': CALQUE_TOITURE})
    for zone in geometrie.get('zones_interdites') or ():
        if len(zone['points']) >= 3:
            espace.add_lwpolyline(zone['points'], close=True,
                                  dxfattribs={'layer': CALQUE_OBSTACLES})

    for obstacle in geometrie.get('obstacles') or ():
        coins = [(obstacle['x'], obstacle['y']),
                 (obstacle['x'] + obstacle['largeur'], obstacle['y']),
                 (obstacle['x'] + obstacle['largeur'],
                  obstacle['y'] + obstacle['hauteur']),
                 (obstacle['x'], obstacle['y'] + obstacle['hauteur'])]
        espace.add_lwpolyline(coins, close=True,
                              dxfattribs={'layer': CALQUE_OBSTACLES})

    # UN objet par module POSÉ — c'est le compte que le calque doit porter.
    module_m = geometrie.get('module_m')
    for pan in geometrie.get('pans') or ():
        # ACAL263 — chaque pan porte les cotes de SON module.
        # ACAL601/604 — l'emprise VRAIE du module (pose et azimut du pan) ;
        # sans elle, le module reste un POINT, jamais une emprise devinée.
        if 'module_m' not in pan:
            pan = dict(pan, module_m=module_m)
        for centre in pan['modules']:
            coins = coins_du_module(pan, centre)
            if coins is None:
                espace.add_point(
                    (centre[0], centre[1]),
                    dxfattribs={'layer': CALQUE_MODULES})
            else:
                espace.add_lwpolyline(
                    list(coins), close=True,
                    dxfattribs={'layer': CALQUE_MODULES})

    _consignes_de_positions(document, espace, geometrie)
    _coter(espace, geometrie.get('etendue'), geometrie.get('etendue_toit'))
    _surfaces_de_pose(document, espace, geometrie)
    if chaines is not None:
        _calque_chaines(document, espace, chaines)
    if modules is not None:
        _calque_numeros(document, espace, modules)
    if provenance is not None:
        _calque_provenance(document, espace, provenance,
                           geometrie.get('etendue'))
    if mention:
        _calque_provisoire(document, espace, mention, geometrie.get('etendue'))
    return document


def _calque_provisoire(document, espace, mention, etendue):
    """Lot 69 — la mention, en un bloc de texte au-dessus du dessin, sur un
    calque IMPRIMÉ : le tirage dit lui aussi que le plan est provisoire."""
    document.layers.add(name=CALQUE_PROVISOIRE,
                        color=COULEUR_CALQUE_PROVISOIRE)
    if etendue:
        x0, y0, x1, y1 = etendue
        decalage = max((x1 - x0), (y1 - y0)) * 0.04 + 0.5
        position = (x0, y1 + decalage)
    else:
        position = (0.0, 0.0)
    espace.add_mtext(mention, dxfattribs={
        'layer': CALQUE_PROVISOIRE, 'char_height': HAUTEUR_TEXTE_M * 2,
    }).set_location(position)


#: ACAL260 — le calque des SURFACES DE POSE (champ au sol, ombrière…), posé
#: seulement quand le document en porte une : sinon le DXF d'aujourd'hui.
CALQUE_SURFACES = 'SURFACES_POSE'
COULEUR_CALQUE_SURFACES = 30

#: Écart (m) entre deux dessins juxtaposés (toit, puis chaque surface).
ECART_SURFACES_M = 5.0


def _surfaces_de_pose(document, espace, geometrie):
    """ACAL260 — chaque surface de pose dessinée dans SON repère local (le
    moteur), JUXTAPOSÉE à droite du toit (jamais superposée : un champ n'est
    pas géoréférencé), cotée, avec ses tables et son libellé."""
    from apps.calepinage.services.planche import LIBELLE_GENRE_SURFACE

    surfaces = geometrie.get('surfaces_de_pose') or ()
    if not surfaces:
        return
    document.layers.add(name=CALQUE_SURFACES, color=COULEUR_CALQUE_SURFACES)
    attributs = {'layer': CALQUE_SURFACES}
    etendue_toit = geometrie.get('etendue')
    curseur_x = (etendue_toit[2] + ECART_SURFACES_M) if etendue_toit else 0.0
    base_y = etendue_toit[1] if etendue_toit else 0.0
    for surface in surfaces:
        sx0, sy0, sx1, sy1 = surface['etendue']
        dx, dy = curseur_x - sx0, base_y - sy0

        def place(point, dx=dx, dy=dy):
            return (point[0] + dx, point[1] + dy)

        if len(surface['contour']) >= 3:
            espace.add_lwpolyline([place(p) for p in surface['contour']],
                                  close=True, dxfattribs=attributs)
        # Lot 25 — les coins DANS le repère du contour (planche, une source).
        for coins in surface['coins_tables']:
            espace.add_lwpolyline(
                [place(coin) for coin in coins], close=True,
                dxfattribs=attributs)
        # P99-09 — chaque table porte le même repère que sur le plan de pose.
        for repere, centre in centres_des_tables(surface['coins_tables']):
            espace.add_text(repere, height=HAUTEUR_TEXTE_M, dxfattribs=attributs).set_placement(
                place(centre))
        modules = surface['modules']
        espace.add_text(
            '%s — %s module(s)' % (
                titre_de_surface(surface['libelle'],
                                 LIBELLE_GENRE_SURFACE.get(surface['kind'], surface['kind'])),
                modules if modules is not None else 'non publié'),
            height=HAUTEUR_TEXTE_M, dxfattribs=attributs).set_placement(
                place((sx0, sy1 + HAUTEUR_TEXTE_M * 2.0)))
        _coter(espace, (sx0 + dx, sy0 + dy, sx1 + dx, sy1 + dy))
        curseur_x += (sx1 - sx0) + ECART_SURFACES_M


def _calque_provenance(document, espace, lignes, etendue):
    """CALX314 — UN bloc de texte, sous le dessin, sur un calque NON imprimé.

    Chaque ligne est « libellé : valeur » (``provenance_document
    .texte_de_ligne``) ; le bloc est posé sous les cotes d'encombrement pour
    ne recouvrir aucun objet du plan.
    """
    from .provenance_document import texte_de_ligne

    calque = document.layers.add(name=CALQUE_PROVENANCE,
                                 color=COULEUR_CALQUE_PROVENANCE)
    calque.dxf.plot = 0  # non imprimable : il documente, il ne se tire pas
    if etendue:
        x0, y0, x1, y1 = etendue
        decalage = max((x1 - x0), (y1 - y0)) * 0.04 + 0.5
        position = (x0, y0 - decalage * 3.0)
    else:
        position = (0.0, 0.0)
    texte = '\n'.join(texte_de_ligne(ligne) for ligne in lignes)
    espace.add_mtext(texte, dxfattribs={
        'layer': CALQUE_PROVENANCE, 'char_height': HAUTEUR_TEXTE_M,
    }).set_location(position)


#: ACAL674 — le bloc d'un module et ses attributs, un INSERT par module
#: affecté : un CAO filtre et compte les modules par chaîne.
BLOC_MODULE = 'MODULE'
ATTRIBUTS_MODULE = ('CHAINE', 'MPPT', 'ONDULEUR', 'N')

#: ACAL1721 — le plan de POSE : numéro (``panels[].n``), pan, chaîne.
BLOC_MODULE_POSE = 'MODULE_POSE'
ATTRIBUTS_MODULE_POSE = ('PAN', 'N', 'CHAINE')
CALQUE_NUMEROS = 'NUMEROS'
COULEUR_CALQUE_NUMEROS = 2


def _inserer_module(document, espace, module, blocs, attributs, *,
                    balises=ATTRIBUTS_MODULE, valeurs=None,
                    prefixe=BLOC_MODULE):
    """Insère le bloc ``MODULE`` au centre du module, tourné comme lui, avec
    CHAINE / MPPT / ONDULEUR (l'affectation publiée) et N (le numéro dans
    SA chaîne), sur le calque et dans la couleur de la chaîne
    (``attributs``). Un module sans emprise (``coins`` absent) n'est pas
    inséré ; une valeur non publiée reste VIDE, jamais devinée."""
    coins = module.get('coins')
    if coins is None:
        return
    (ax, ay), (bx, by), (cx_, cy_) = coins[0], coins[1], coins[2]
    largeur = math.hypot(bx - ax, by - ay)
    profondeur = math.hypot(cx_ - bx, cy_ - by)
    centre = (sum(c[0] for c in coins) / 4.0, sum(c[1] for c in coins) / 4.0)
    demi_l, demi_p = largeur / 2.0, profondeur / 2.0
    contour = [(-demi_l, -demi_p), (demi_l, -demi_p), (demi_l, demi_p), (-demi_l, demi_p)]
    # Lot 69 — tourné sur un pan incliné, le module vu du dessus n'est plus un rectangle : le bloc
    # porte alors ses VRAIS coins, dans le repère de son premier côté (celui de la rotation).
    if abs((bx - ax) * (cx_ - bx) + (by - ay) * (cy_ - by)) > 1e-6 * largeur * profondeur:
        cos, sin = (bx - ax) / largeur, (by - ay) / largeur
        contour = [((x - centre[0]) * cos + (y - centre[1]) * sin,
                    (y - centre[1]) * cos - (x - centre[0]) * sin) for x, y in coins]
        demi_p = max(abs(y) for _, y in contour)
    cle = tuple((round(x, 4), round(y, 4)) for x, y in contour)
    if cle not in blocs:
        nom = prefixe if not blocs else '%s_%d' % (prefixe, len(blocs) + 1)
        bloc = document.blocks.new(name=nom)
        bloc.add_lwpolyline(contour, close=True)
        for rang, balise in enumerate(balises):
            bloc.add_attdef(
                balise, (0.0, -demi_p - HAUTEUR_REPERE_CHAINE_M * (rang + 1)),
                dxfattribs={'height': HAUTEUR_REPERE_CHAINE_M, 'flags': 1})
        blocs[cle] = nom
    insert = espace.add_blockref(
        blocs[cle], centre, dxfattribs=dict(
            attributs,
            rotation=math.degrees(math.atan2(by - ay, bx - ax))))
    if valeurs is None:
        valeurs = dict(zip(ATTRIBUTS_MODULE, (
            _chaine_ecrite(module), module.get('mppt'),
            module.get('onduleur'), module.get('rang'))))
    insert.add_auto_attribs({
        balise: '' if valeurs.get(balise) is None else str(valeurs[balise])
        for balise in balises})


def _chaine_ecrite(module):
    """La chaîne que le calque ``NUMEROS`` écrit pour ``module`` (attribut ``CHAINE`` ou texte
    « C<chaîne> »), ``None`` quand il n'en écrit aucune. LA seule règle : l'écriture du calque et
    l'indicateur ``dxf_porte_les_chaines`` de la liste des sorties la lisent ici toutes les deux."""
    chaine = module.get('chaine')
    return None if chaine in (None, '') else module.get('chaine_affichee', chaine)  # D-ACAL-315


def _inserer_point_module(document, espace, centre, blocs, attributs,
                          valeurs):
    """Lot 69 (ACAL1721) — un module SANS emprise sourcée (pas de pose
    déclarée, de cotes, d'azimut ou de pente : ``coins_du_module``) est
    aussi un bloc ``MODULE_POSE`` avec ``PAN``, ``N`` et ``CHAINE`` : un CAO
    compte et filtre alors TOUS les modules. Le bloc n'est qu'un point au
    centre (l'emprise n'est jamais devinée) ; ses attributs sont ceux du
    bloc dessiné, vides quand la valeur n'est pas publiée."""
    cle = ('point',)
    if cle not in blocs:
        nom = (BLOC_MODULE_POSE if not blocs
               else '%s_%d' % (BLOC_MODULE_POSE, len(blocs) + 1))
        bloc = document.blocks.new(name=nom)
        bloc.add_point((0.0, 0.0))
        for rang, balise in enumerate(ATTRIBUTS_MODULE_POSE):
            bloc.add_attdef(
                balise, (0.0, -HAUTEUR_REPERE_CHAINE_M * (rang + 1)),
                dxfattribs={'height': HAUTEUR_REPERE_CHAINE_M, 'flags': 1})
        blocs[cle] = nom
    insert = espace.add_blockref(blocs[cle], (centre[0], centre[1]),
                                 dxfattribs=dict(attributs))
    insert.add_auto_attribs({
        balise: '' if valeurs.get(balise) is None else str(valeurs[balise])
        for balise in ATTRIBUTS_MODULE_POSE})


def _calque_numeros(document, espace, modules):
    """ACAL1721 — un bloc ``MODULE_POSE`` par module dessiné : ``PAN``, ``N``
    (le numéro STABLE du document), ``CHAINE`` (vide si non affecté, jamais
    devinée). Un module sans emprise sourcée porte un texte « N<n> <pan> »,
    suivi de « C<chaîne> » quand l'affectation lui en donne une (L66R-G1-01 :
    la carte promet la chaîne sur cette même affectation)."""
    document.layers.add(name=CALQUE_NUMEROS, color=COULEUR_CALQUE_NUMEROS)
    blocs = {}
    attributs = {'layer': CALQUE_NUMEROS}
    for module in modules:
        valeurs = {'PAN': module.get('pan'), 'N': module.get('numero'),
                   'CHAINE': _chaine_ecrite(module)}
        if module.get('coins') is None:
            centre = module['centre']
            chaine = valeurs['CHAINE']
            espace.add_text(
                'N%s %s' % (valeurs['N'], valeurs['PAN'])
                + ('' if chaine is None else ' C%s' % chaine),
                height=HAUTEUR_REPERE_CHAINE_M,
                dxfattribs=attributs).set_placement((centre[0], centre[1]))
            _inserer_point_module(document, espace, centre, blocs, attributs,
                                  valeurs)
            continue
        _inserer_module(document, espace, module, blocs, attributs,
                        balises=ATTRIBUTS_MODULE_POSE, valeurs=valeurs,
                        prefixe=BLOC_MODULE_POSE)


def _calque_chaines(document, espace, chaines):
    """CALX310 — un objet TEINT et un repère ``C<n>`` par module AFFECTÉ.

    Rien n'est recalculé : la chaîne et sa couleur viennent du plan de câblage,
    qui les a LUES dans l'affectation publiée.
    """
    from ezdxf import colors

    from .documents.plan_cablage import rgb_de

    document.layers.add(name=CALQUE_CHAINES, color=COULEUR_CALQUE_CHAINES)
    blocs = {}
    for module in chaines:
        if not isinstance(module, dict) or module.get('chaine') is None:
            continue
        attributs = {'layer': CALQUE_CHAINES}
        if module.get('couleur'):
            attributs['true_color'] = colors.rgb2int(
                rgb_de(module['couleur']))
        centre = module['centre']
        # ACAL605 — l'emprise VRAIE du module (``coins_du_module``, posée par
        # le plan de câblage) ; sans elle, un point.
        if module.get('coins') is None:
            espace.add_point((centre[0], centre[1]), dxfattribs=attributs)
        else:
            espace.add_lwpolyline(list(module['coins']), close=True,
                                  dxfattribs=attributs)
        _inserer_module(document, espace, module, blocs, attributs)
        repere = 'C%s%s' % (_chaine_ecrite(module), '*' if module.get('manuel')
                            else '')
        espace.add_text(repere, height=HAUTEUR_REPERE_CHAINE_M,
                        dxfattribs=dict(attributs)).set_placement(
                            (centre[0], centre[1]))


def _coter(espace, etendue, etendue_toit=None):
    """Les cotes d'encombrement : une ligne et son texte, en MÈTRES.

    Des lignes cotées plutôt que des entités ``DIMENSION`` : une DIMENSION doit
    être RENDUE par le lecteur avec un style, et un style absent la fait
    disparaître chez certains. Une ligne et un texte s'affichent partout.

    ACAL603 — ``etendue_toit`` (contour et pans seuls) donne la VALEUR des
    deux cotes ; les lignes restent posées au bas et à gauche de ``etendue``
    (le dessin entier). Absente : les cotes mesurent ``etendue``.
    """
    from apps.calepinage.services.planche import texte_de_longueur

    if not etendue:
        return
    x0, y0, x1, y1 = etendue
    tx0, ty0, tx1, ty1 = etendue_toit or etendue
    decalage = max((x1 - x0), (y1 - y0)) * 0.04 + 0.5
    attributs = {'layer': CALQUE_COTES}

    espace.add_line((tx0, y0 - decalage), (tx1, y0 - decalage),
                    dxfattribs=attributs)
    espace.add_text(
        texte_de_longueur(tx1 - tx0), height=HAUTEUR_TEXTE_M,
        dxfattribs=attributs).set_placement(
            ((tx0 + tx1) / 2.0, y0 - decalage * 1.6))

    espace.add_line((x0 - decalage, ty0), (x0 - decalage, ty1),
                    dxfattribs=attributs)
    espace.add_text(
        texte_de_longueur(ty1 - ty0), height=HAUTEUR_TEXTE_M,
        dxfattribs=attributs).set_placement(
            (x0 - decalage * 1.6, (ty0 + ty1) / 2.0))


def _consignes_de_positions(document, espace, geometrie):
    """ACAL1003 — un pan qui compte N modules sans (toutes) leurs positions
    dessine moins de N modules : le DXF porte, sur le pan, la MÊME consigne
    que la planche de l'atelier (compte, ce qui manque, marche à suivre).
    Aucune position n'est inventée ; un pan posé n'ajoute rien."""
    pans = [pan for pan in geometrie.get('pans') or ()
            if pan.get('consigne_positions')]
    if not pans:
        return
    document.layers.add(name=CALQUE_POSITIONS, color=COULEUR_CALQUE_POSITIONS)
    etendue = geometrie.get('etendue') or (0.0, 0.0, 0.0, 0.0)
    for pan in pans:
        points = [p for p in pan.get('points') or () if len(p) >= 2]
        if points:
            gauche = min(p[0] for p in points)
            haut = max(p[1] for p in points)
            largeur = max(p[0] for p in points) - gauche
        else:
            gauche, haut, largeur = etendue[0], etendue[3], 0.0
        attributs = {'layer': CALQUE_POSITIONS, 'char_height': HAUTEUR_TEXTE_M}
        if largeur > 0:
            attributs['width'] = largeur
        espace.add_mtext(pan['consigne_positions'],
                         dxfattribs=attributs).set_location((gauche, haut))


def octets_dxf(geometrie, *, chaines=None, provenance=None, modules=None,
               mention=None):
    """Le DXF en OCTETS (utf-8) — aucun fichier n'est écrit sur le disque.

    ``chaines`` : voir ``document_dxf`` (CALX310, calque ``CHAINES``) ;
    ``provenance`` : voir ``document_dxf`` (CALX314, calque ``PROVENANCE``) ;
    ``mention`` : voir ``document_dxf`` (lot 69, calque ``PROVISOIRE``).
    """
    import io

    tampon = io.StringIO()
    _document_dxf(geometrie, chaines=chaines, provenance=provenance,
                  modules=modules, mention=mention).write(tampon)
    return tampon.getvalue().encode('utf-8')


def _modules_numerotes(roof_layout, geometrie, affectation=None):
    """ACAL1721 — les modules dessinés avec leur ``numero``, leur ``pan`` et
    leur ``chaine``, depuis la MÊME source que l'écran et le schéma : la clé
    ``<pan>#<n>`` de ``plan_cablage._modules_du_plan`` (``panels[].n``) et la
    table d'affectation PUBLIÉE. Sans affectation (ou module non affecté) :
    ``chaine`` vaut ``None`` — jamais une chaîne inventée."""
    from .documents.plan_cablage import _modules_du_plan

    # Le nom IMPRIMÉ du pan (``planche`` : ``libelle``), celui que l'équipe lit ;
    # sans nom, le repère du pan.
    noms = {pan.get('repere'): pan.get('libelle')
            for pan in geometrie.get('pans') or ()}
    table = {ligne['module']: ligne.get('chaine')
             for ligne in (affectation or ())
             if isinstance(ligne, dict)
             and isinstance(ligne.get('module'), str)}
    modules = []
    affiches = numeros_affichage([{'chaine': chaine} for chaine in table.values()])
    for module in _modules_du_plan(roof_layout, geometrie):
        try:
            numero = int(module['module'].rsplit('#', 1)[1])
        except (IndexError, ValueError):
            numero = None
        modules.append(dict(module, numero=numero,
                            pan=noms.get(module['pan']) or module['pan'],
                            chaine=table.get(module['module']),
                            chaine_affichee=affiches.get(table.get(module['module']))))
    return modules


def affectation_pour_dxf(calepinage):
    """ACAL1721 — la table d'affectation PUBLIÉE, ou ``()`` quand sa lecture
    est refusée : le plan de pose sort TOUJOURS, chaîne vide (jamais devinée).

    Refus tolérés : ceux de la vue ``resultat/`` (``_REFUS_DE_LECTURE``,
    données enregistrées invalides) et ``RapportRefuse`` du pare-feu de
    montants — le DXF ne lit que ``module`` et ``chaine`` de la table, aucune
    grandeur de coût n'y entre : ce refus ne protège rien ici.

    L66R-G1-02 (lot 67) — ``()`` aussi tant que la conception est EN RECALCUL
    (``equipements.conception_en_recalcul``) : ses chaînes vont changer sans geste,
    le DXF n'en porte donc aucune plutôt qu'une qui basculera."""
    from ..views.electrique import _REFUS_DE_LECTURE
    from .documents.plan_cablage import (
        PlanCablageRefuse, _affectation_publiee_du_calepinage,
    )
    from .equipements import conception_en_recalcul
    from .rapport.contrat import RapportRefuse

    if conception_en_recalcul(calepinage):
        return ()
    try:
        return _affectation_publiee_du_calepinage(calepinage)
    except (PlanCablageRefuse, RapportRefuse, *_REFUS_DE_LECTURE):
        return ()


def exporter_dxf(calepinage, *, affectation=None):
    """Le DXF d'un ``Calepinage``. Lève ``PlancheRefusee`` sans conception.

    La géométrie est celle de la planche : le DXF et le PDF ne peuvent pas
    diverger, parce qu'il n'y a qu'une seule projection. CALX314 — le calque
    ``PROVENANCE`` (non imprimable) porte les lignes de la fonction PARTAGÉE
    ``provenance_document.lignes_de_provenance``. ACAL1721 — le calque
    ``NUMEROS`` porte, par module, son numéro, son pan et sa chaîne
    (``affectation`` : la table publiée, ``None`` = aucune chaîne connue).
    Lot 69 — tant que la conception est en recalcul (la seule source,
    ``equipements.conception_en_recalcul``), le calque ``PROVISOIRE`` le dit.
    """
    from .equipements import MENTION_EN_RECALCUL, conception_en_recalcul
    from .provenance_document import (
        lignes_de_provenance, sans_les_internes)

    geometrie, modules = _geometrie_et_modules(calepinage, affectation)
    return octets_dxf(
        geometrie,
        provenance=sans_les_internes(lignes_de_provenance(calepinage)),
        modules=modules,
        mention=MENTION_EN_RECALCUL if conception_en_recalcul(calepinage) else None)


def _geometrie_et_modules(calepinage, affectation):
    """La géométrie de la planche et les modules numérotés (chaîne comprise) que le DXF
    dessine : UNE seule lecture, partagée par l'export et par l'indicateur de la liste
    des sorties (:func:`dxf_porte_les_chaines`). Lève ``PlancheRefusee`` sans conception."""
    from .planche import geometrie_de_planche

    roof_layout = getattr(calepinage, 'roof_layout', None)
    geometrie = geometrie_de_planche(roof_layout)
    return geometrie, _modules_numerotes(roof_layout, geometrie, affectation)


def dxf_porte_les_chaines(calepinage, affectation=None):
    """Vrai quand le DXF qu'``exporter_dxf`` produit pour ce calepinage porte au moins une
    chaîne (calque ``NUMEROS`` : attribut ``CHAINE`` ou texte « C<chaîne> » d'un module sans
    emprise). Faux sans conception lisible, sans affectation publiée, ou tant que la
    conception est en recalcul. Même lecture que l'export, aucune copie de la condition.

    ``affectation`` : la table publiée ; ``None`` la lit comme le fait la vue d'export."""
    from .planche import PlancheRefusee

    if affectation is None:
        affectation = affectation_pour_dxf(calepinage)
    try:
        _geometrie, modules = _geometrie_et_modules(calepinage, affectation)
    except PlancheRefusee:
        return False
    return any(_chaine_ecrite(m) is not None for m in modules)
