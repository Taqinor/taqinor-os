"""ACAL590 — la FEUILLE A4 PAR PAN du plan de pose.

Le plan de pose A3 montre le site entier : tous les modules y sont verts et les
chaînes ne sont que des lignes de texte. L'équipe qui monte un pan à la fois
reçoit ici, après les feuilles A3 (inchangées), une page A4 paysage PAR PAN
posé : chaque module teinté de la couleur de sa chaîne (``PALETTE_CHAINES`` —
la MÊME que l'écran et le plan de câblage), son numéro, et la flèche de chaque
chaîne, du premier au dernier numéro.

RIEN n'est recalculé : la table module -> chaîne et la teinte sont LUES par
``documents/plan_cablage._plan_de_cablage`` (importé, non copié) ; le numéro
est celui de ``panels[].n`` (``production.numeros_des_modules``, via la clé
« <pan>#<n> »). Aucun « + » ni « − » : l'affectation ne connaît pas la
polarité électrique — même convention que le plan de câblage (ACAL643),
même phrase de légende (``plan_cablage.LEGENDE_SENS``). Sans chaîne publiée,
les modules restent neutres et la feuille le dit. Aucun montant.
"""
from __future__ import annotations

import math
import re
import textwrap
from html import escape

from core.calepinage.geometrie import point_dans_polygone

from .chaines import COULEUR_NON_AFFECTE
from .planche_chaines import (
    ECART_CADRE_MM, _boite_du_texte, _decalages_hors_du_cadre, _poses_de_lettre_dans_la_marge, ecarter_du_cadre,
    reporter_hors_du_cadre,
)
from .planche_mentions import (
    NOMS_D_OBSTACLES, _coins_d_obstacle, _cotes_d_obstacle, _dessin_d_obstacle, _noms_des_obstacles,
    _texte_de_degagement, annoter_degagements,
)
from .planche import (
    GRIS_PAN, GRIS_TEXTE, MENTION_NON_CHAINE, NOIR, ORANGE,
    TRAIT_COTE, TRAIT_MODULE, TRAIT_PAN, PlancheRefusee, _barre_echelle_svg, _cote_horizontale,
    _cote_verticale, _fleche_nord_svg, _n, _polygone, _transformation,
    _verifier_absence_d_argent, pied_du_calepinage, texte_de_longueur,
)

#: La feuille A4 paysage (mm) : le dessin à gauche, la colonne de légende à
#: droite, le pied en bas.
FORMAT_A4_MM = (297.0, 210.0)
#: ACAL2162 — le cadre du dessin se lit PARTOUT ``(x0, y0, x1, y1)`` ; seule ``_transformation`` attend une largeur et
#: une hauteur, calculées à son appel. Lu des deux façons, il plaçait deux traits inexistants (x = 196, y = 148).
CADRE_DESSIN_MM = (10.0, 24.0, 206.0, 172.0)
COLONNE_X_MM = 214.0

#: Les règles de page ajoutées au HTML du plan de pose (A4 paysage nommée).
STYLE_FEUILLE_PAN = ('@page pan{size:A4 landscape;margin:0;}'
                     '.feuille-pan{page:pan;page-break-before:always;}')


def _libelle_de_pan(pan):
    return pan.get('libelle') or pan.get('repere') or ''


def _plan_des_chaines(roof_layout, affectation):
    """``(modules, entrees)`` — LUS sur le plan de câblage ; sans chaîne
    publiée : les modules du document, neutres, et ``entrees`` vide."""
    from .documents.plan_cablage import (
        PlanCablageRefuse, _modules_du_plan, _plan_de_cablage,
    )
    from .planche import geometrie_de_planche

    try:
        plan = _plan_de_cablage(roof_layout, affectation)
    except PlanCablageRefuse:
        geometrie = geometrie_de_planche(roof_layout)
        return ([dict(m, chaine=None, couleur=None, rang=None)
                 for m in _modules_du_plan(roof_layout, geometrie)], [])
    return plan['modules'], plan['legende']


def _numero(module):
    return str(module['module']).rpartition('#')[2]


def _ordre_dans_la_chaine(module, rang_de_pan=0):
    """ACAL1719 (revue) — l'ordre du plan de câblage
    (``plan_cablage.cle_dans_la_chaine``) : le rang du module dans sa chaîne,
    celui du DXF ; en repli, le pan puis le numéro, un repère sans numéro
    lisible après."""
    from .documents.plan_cablage import cle_dans_la_chaine

    numero = _numero(module)
    return cle_dans_la_chaine(module, (rang_de_pan, 0, int(numero))
                              if numero.isdigit() else (rang_de_pan, 1, 0))


def _chaines_du_pan(modules_du_pan, modules, entrees, pans):
    """Par chaîne présente sur ce pan, dans l'ordre d'apparition :
    ``{chaine, couleur, modules (dans l'ordre de la chaîne), total, suite,
    bouts}``."""
    from .documents.plan_cablage import bouts_publies

    totaux = {e['chaine']: e['modules'] for e in entrees}
    ordre = {pan['repere']: rang for rang, pan in enumerate(pans)}
    noms = {pan['repere']: _libelle_de_pan(pan) for pan in pans}
    chaines = {}
    for module in modules_du_pan:
        if module['chaine'] is not None:
            chaines.setdefault(module['chaine'], []).append(module)
    sortie = []
    for chaine, lot in chaines.items():
        lot = sorted(lot, key=_ordre_dans_la_chaine)
        autres = sorted({m['pan'] for m in modules
                         if m['chaine'] == chaine
                         and m['pan'] != lot[0]['pan']},
                        key=lambda cle: ordre.get(cle, 0))
        # ACAL1719 — « + » / « − » seulement sur le pan du premier / dernier
        # module de TOUTE la chaîne (même ordre que le plan de câblage).
        tous = sorted((m for m in modules if m['chaine'] == chaine),
                      key=lambda m: _ordre_dans_la_chaine(
                          m, ordre.get(m['pan'], 0)))
        publies = bouts_publies(tous, totaux.get(chaine))
        sortie.append({
            'bouts': (tous[0] is lot[0] and publies[0],
                      tous[-1] is lot[-1] and publies[1]),
            'seul': len(tous) < 2,
            'chaine': chaine, 'chaine_affichee': lot[0].get('chaine_affichee', chaine),
            'couleur': lot[0]['couleur'], 'modules': lot,
            'total': totaux.get(chaine), 'suite': [noms.get(c, c)
                                                   for c in autres]})
    return sortie


def _etendue_du_pan(pan, modules_du_pan, zones=()):
    points = list(pan['points'])
    for zone in zones:
        points.extend(zone['points'])
    for module in modules_du_pan:
        points.extend(module['coins'] or [module['centre']])
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    return (min(xs), min(ys), max(xs), max(ys))


#: Lot 19 (ACAL590) — la flèche de chaîne (liseré de 6 traits de pan) passe par les centres : un numéro posé au
#: centre y est barré. Le numéro se décale, perpendiculairement au trace, de l'une de ces distances (mm de feuille)
#: jusqu'à dégager le liseré ; la première qui dégage est retenue.
_DECALAGES_DU_NUMERO = (0.0, 3.4, -3.4, 5.0, -5.0)
_DEMI_LISERE = 3.0 * 0.4  # TRAIT_PAN (0,4) × 6 / 2
_CORPS_NUMERO = 3.0
#: ACAL1719 — le débord (mm de feuille) du fond du numéro autour de sa boîte de texte.
_MARGE_FOND_NUMERO = 0.4


def _distance_au_segment(p, a, b):
    ax, ay = a
    dx, dy = b[0] - ax, b[1] - ay
    long2 = dx * dx + dy * dy
    t = 0.0 if long2 == 0 else max(0.0, min(1.0, ((p[0] - ax) * dx + (p[1] - ay) * dy) / long2))
    return math.hypot(p[0] - (ax + t * dx), p[1] - (ay + t * dy))


def _numero_degage(centre, segments, perp, nb_car):
    """Le centre (x, y) du numéro d'un module : au plus près du centre, hors du liseré de la flèche
    (``segments`` : les segments tirés de la flèche, sur la feuille)."""
    demi_l = 0.3 * _CORPS_NUMERO * nb_car
    demi_h = _CORPS_NUMERO / 2.0
    rayon = _DEMI_LISERE + math.hypot(demi_l, demi_h)
    for decalage in _DECALAGES_DU_NUMERO:
        x, y = centre[0] + perp[0] * decalage, centre[1] + perp[1] * decalage
        milieu = (x, y + 3.2 - demi_h)
        if all(_distance_au_segment(milieu, a, b) >= rayon for a, b in segments):
            return x, y
    return centre[0] + perp[0] * _DECALAGES_DU_NUMERO[1], centre[1] + perp[1] * _DECALAGES_DU_NUMERO[1]


def _positions_des_numeros(modules_du_pan, chaines, vers_feuille):
    """``{id(module): (x, y)}`` — le point du numéro de chaque module : son centre, décalé hors de la flèche
    de sa chaîne quand elle le traverse (une chaîne d'un module n'a pas de flèche)."""
    from .documents.plan_cablage import troncons

    positions = {}
    for chaine in chaines:
        lot = chaine['modules']
        if len(lot) < 2:
            continue
        trace = [vers_feuille(m['centre']) for m in lot]
        coupes = troncons(lot, trace)
        segments = [(trace[i], trace[j]) for c in coupes for i, j in zip(c, c[1:])]
        for coupe in coupes:
            for place, rang in enumerate(coupe):
                suivant = coupe[place + 1] if place + 1 < len(coupe) else coupe[place - 1]
                dx, dy = trace[suivant][0] - trace[rang][0], trace[suivant][1] - trace[rang][1]
                longueur = math.hypot(dx, dy) or 1.0
                positions[id(lot[rang])] = _numero_degage(
                    trace[rang], segments, (-dy / longueur, dx / longueur), len(_numero(lot[rang])))
    return positions


#: G1 (lot 96) — sous cette demi-hauteur de module (mm de feuille), un signe « + » / « − » posé au-dessus du centre
#: sort du module (plan Paysage de 72 panneaux : modules de 16 × 9 mm).
_DEMI_HAUTEUR_DU_SIGNE = 5.6


def _poses_serrees(modules_du_pan, vers_feuille, positions):
    """G1 — ``{id(module): pose}`` quand, à l'échelle de la feuille, un numéro (décalé hors de sa flèche ou non) ou
    un signe de bout sortirait de son module : TOUS les modules du pan sont alors écrits serrés (une seule façon
    d'écrire par feuille). ``{}`` sinon : le dessin d'avant, inchangé."""
    deborde = False
    for module in modules_du_pan:
        if not module['coins']:
            continue
        points = [vers_feuille(c) for c in module['coins']]
        x0, y0 = min(p[0] for p in points), min(p[1] for p in points)
        x1, y1 = max(p[0] for p in points), max(p[1] for p in points)
        place = positions.get(id(module)) or vers_feuille(module['centre'])
        demi_l = 0.3 * _CORPS_NUMERO * len(_numero(module)) + _MARGE_FOND_NUMERO
        deborde = deborde or (y1 - y0) / 2.0 < _DEMI_HAUTEUR_DU_SIGNE or not (
            x0 <= place[0] - demi_l and place[0] + demi_l <= x1
            and y0 <= place[1] + 3.2 - _CORPS_NUMERO - _MARGE_FOND_NUMERO and place[1] + 3.2 + _MARGE_FOND_NUMERO <= y1)
    if not deborde:
        return {}
    return {id(m): pose for m in modules_du_pan for pose in [_pose_serree(m, vers_feuille)] if pose}


def _pose_serree(module, vers_feuille):
    """G1 — où écrire le numéro d'un module pour qu'il tienne DEDANS : ``{x, y (ligne de base), corps, demi_l,
    demi_h}``, centré, corps réduit au besoin ; ``None`` sans forme."""
    if not module['coins']:
        return None
    points = [vers_feuille(c) for c in module['coins']]
    largeur = max(p[0] for p in points) - min(p[0] for p in points)
    hauteur = max(p[1] for p in points) - min(p[1] for p in points)
    jeu = _MARGE_FOND_NUMERO + 0.2
    corps = max(0.8, min(_CORPS_NUMERO, (hauteur / 2.0 - jeu) / 0.65,
                         (largeur - 2.0 * jeu) / (0.6 * len(_numero(module)))))
    centre = vers_feuille(module['centre'])
    return {'x': centre[0], 'y': centre[1] + 0.35 * corps, 'corps': corps,
            'demi_l': largeur / 2.0, 'demi_h': hauteur / 2.0}


def _signes_serres(module, pose, bouts):
    """G1 — « + » à gauche du numéro et « − » à droite quand la largeur du module le permet, sinon au-dessus de
    lui ; toujours dans le module. Même encre que ``plan_cablage.signes_de_bout``."""
    from .documents.plan_cablage import _LISERE, _NOIR

    demi_numero = 0.3 * pose['corps'] * len(_numero(module)) + _MARGE_FOND_NUMERO
    corps = min(3.6, 1.2 * pose['corps'])
    a_cote = pose['demi_l'] >= demi_numero + 0.3 + 0.6 * corps + 0.2
    if not a_cote:
        corps = max(0.8, min(corps, pose['demi_h'] - 0.65 * pose['corps'] - _MARGE_FOND_NUMERO - 0.4))
    sortie = []
    for signe, cote, imprime in (('+', -1.0, bouts[0]), ('−', 1.0, bouts[1])):
        if not imprime:
            continue
        if a_cote:
            x, y = pose['x'] + cote * (demi_numero + 0.3 + 0.3 * corps), pose['y'] - 0.35 * pose['corps'] + 0.35 * corps
        else:
            x = pose['x'] + cote * 0.35 * corps * (1.0 if all(bouts) else 0.0)
            y = pose['y'] - pose['corps'] - _MARGE_FOND_NUMERO - 0.2
        sortie.append('<text x="%s" y="%s" font-size="%s" font-weight="bold" text-anchor="middle" fill="%s" '
                      'stroke="%s" stroke-width="0.5" paint-order="stroke">%s</text>'
                      % (_n(x), _n(y), _n(corps), _NOIR, _LISERE, signe))
    return ''.join(sortie)


def _forme_du_module(module, vers_feuille):
    """La forme d'un module, teintée de sa chaîne (neutre sans chaîne)."""
    couleur = module['couleur']
    centre = vers_feuille(module['centre'])
    if module['coins'] is None:
        return ('<circle cx="%s" cy="%s" r="1.4" fill="%s" />'
                % (_n(centre[0]), _n(centre[1]),
                   couleur or COULEUR_NON_AFFECTE))
    return _polygone(module['coins'], vers_feuille,
                     contour=couleur or COULEUR_NON_AFFECTE,
                     remplissage=couleur or 'none', trait=TRAIT_MODULE)


def _numero_du_module(module, vers_feuille, position_numero=None, serree=None):
    """Le numéro d'un module. ACAL1719 — il est dessiné APRÈS les flèches de
    chaîne (``_feuille_de_pan``), sur un petit fond de la teinte du module : un
    trait de flèche qui le croise passe dessous, le numéro reste lisible.
    G1 — ``serree`` (``_pose_serree``) : centré dans un module trop petit pour le décalage."""
    couleur = module['couleur']
    place = position_numero or vers_feuille(module['centre'])
    x, base, taille = place[0], place[1] + 3.2, _CORPS_NUMERO
    if serree:
        x, base, taille = serree['x'], serree['y'], serree['corps']
    numero = _numero(module)
    fond = ''
    if couleur:
        demi_l = 0.3 * taille * len(numero) + _MARGE_FOND_NUMERO
        fond = ('<rect class="fond-numero" x="%s" y="%s" width="%s" '
                'height="%s" fill="%s" />'
                % (_n(x - demi_l),
                   _n(base - taille - _MARGE_FOND_NUMERO),
                   _n(2 * demi_l),
                   _n(taille + 2 * _MARGE_FOND_NUMERO), couleur))
    return fond + ('<text x="%s" y="%s" font-size="%s" font-weight="bold" '
                   'text-anchor="middle" fill="%s">%s</text>'
                   % (_n(x), _n(base), _n(taille),
                      '#ffffff' if couleur else GRIS_TEXTE, escape(numero)))


def _reperes_de_chaine(chaine, vers_feuille, serrees=None):
    """La flèche de la chaîne sur ce pan (``plan_cablage._fleche_de_chaine``,
    la même que le plan de câblage) : par les centres, du premier au dernier
    numéro, encre foncée, « + » et « − » aux bouts (ACAL1719) ; rien pour une
    chaîne d'un seul module. ACAL1719 (revue) — le bout d'une chaîne seul sur
    ce pan garde son signe, sans flèche."""
    from .documents.plan_cablage import _fleche_de_chaine, signes_de_bout

    lot, bouts = chaine['modules'], chaine['bouts']
    premier, dernier = ((serrees or {}).get(id(lot[0])), (serrees or {}).get(id(lot[-1]))) if lot else (None, None)
    groupe = '<g class="bout-chaine" data-chaine="%s">%%s</g>' % escape(str(chaine['chaine']), quote=True)
    if len(lot) >= 2:
        # G1 — le signe d'un bout posé sur un module serré est écrit DANS ce module, pas au-dessus de son centre.
        serres = ((_signes_serres(lot[0], premier, (bouts[0], False)) if premier else '')
                  + (_signes_serres(lot[-1], dernier, (False, bouts[1])) if dernier else ''))
        return [_fleche_de_chaine(lot, vers_feuille, (bouts[0] and not premier, bouts[1] and not dernier))] \
            + ([groupe % serres] if serres else [])
    if chaine.get('seul') or not any(bouts):
        return []
    if premier:
        return [groupe % _signes_serres(lot[0], premier, bouts)]
    point = vers_feuille(lot[0]['centre'])
    return [groupe % signes_de_bout(point, point, bouts)]


def _colonne_de_legende(chaines, sans_chaine):
    """Les lignes de la colonne de droite : ``[(couleur | None, texte)]``."""
    lignes = []
    if sans_chaine:
        lignes.append((None, MENTION_NON_CHAINE))
    for chaine in chaines:
        nombre = len(chaine['modules'])
        lignes.append((chaine['couleur'], 'Chaîne %s — %d module%s sur ce pan'
                       % (chaine.get('chaine_affichee', chaine['chaine']), nombre,
                          '' if nombre < 2 else 's')))
        if chaine['suite']:
            lignes.append((None, '   suite sur %s'
                           % ', '.join(chaine['suite'])))
    return lignes


def _legende_a4(lignes, x, y):
    morceaux = ['<text x="%s" y="%s" font-size="3.6" font-weight="bold" '
                'fill="%s">LÉGENDE</text>' % (_n(x), _n(y), NOIR)]
    y += 6.0
    for couleur, texte in lignes:
        if couleur:
            morceaux.append('<rect x="%s" y="%s" width="4" height="3" '
                            'fill="%s" />' % (_n(x), _n(y - 2.4), couleur))
        for ligne in textwrap.wrap(texte, 46, subsequent_indent='  ') or ['']:
            morceaux.append('<text x="%s" y="%s" font-size="3.2" fill="%s">'
                            '%s</text>' % (_n(x + (6.0 if couleur else 0.0)),
                                           _n(y), NOIR, escape(ligne)))
            y += 4.4
        y += 0.6
    return morceaux, y


# ── ACAL591 — les distances aux rives et les zones interdites ──────────────

MENTION_PROJECTION = ('Distances mesurées en plan, projection horizontale '
                      'du pan')
MOTIF_SANS_ORIENTATION = ('orientation du module non enregistrée : '
                          'distances non calculées')
MOTIF_SANS_DIMENSIONS = ('dimensions du module non enregistrées : '
                         'distances non calculées')
#: Les quatre sens de mesure (repère local : le nord est +y, l'est +x).
SENS_DE_MESURE = (('N', (0.0, 1.0)), ('S', (0.0, -1.0)),
                  ('E', (1.0, 0.0)), ('O', (-1.0, 0.0)))
_TOLERANCE = 1e-9
#: ACAL1712 — un sommet à moins d'1 mm d'une rive est POSÉ sur elle (le pavage
#: colle les modules au contour, à l'arrondi près) : un écart de mesure, pas une cote.
_CONTACT_M = 1e-3


def _portee_jusqu_au_contour(point, sens, contour):
    """La distance de ``point`` au contour, mesurée PARALLÈLEMENT à ``sens``
    (le premier croisement), ou ``None`` : rien n'est supposé.

    ACAL1712 — un sommet posé SUR une rive (à ``_CONTACT_M`` près) qui regarde ``sens`` (normale extérieure à
    45° au plus) donne 0 : le champ touche CETTE rive. G1 — une rive touchée qui ne la regarde pas (la rive de
    départ, ou celle que la mesure LONGE, droite à l'arrondi près) ne dit rien : elle faisait lire « Sud : 0,00 m »
    à un champ collé à l'ouest qui gardait 0,95 m au sud."""
    contour = list(contour)
    # Orientation du contour : la normale extérieure d'une arête (ex, ey) est
    # (ey, −ex) pour un contour direct, (−ey, ex) sinon.
    signe = 1.0 if sum(contour[i - 1][0] * p[1] - p[0] * contour[i - 1][1]
                       for i, p in enumerate(contour)) >= 0 else -1.0
    croisements = []
    for rang, a in enumerate(contour):
        b = contour[(rang + 1) % len(contour)]
        ex, ey = b[0] - a[0], b[1] - a[1]
        denominateur = sens[0] * ey - sens[1] * ex
        if abs(denominateur) < _TOLERANCE:
            continue
        longueur = math.hypot(ex, ey)
        regarde = signe * (ey * sens[0] - ex * sens[1]) >= longueur * math.cos(math.radians(45.0))
        if not regarde and _distance_point_segment(point, a, b) <= _CONTACT_M:
            continue
        dx, dy = a[0] - point[0], a[1] - point[1]
        t = (dx * ey - dy * ex) / denominateur
        u = (dx * sens[1] - dy * sens[0]) / denominateur
        marge = _CONTACT_M / longueur  # un coin posé à l'arrondi près reste sur sa rive
        if t >= -_CONTACT_M and -marge <= u <= 1.0 + marge:
            croisements.append(t)
    if not croisements:
        return None
    proche = min(croisements)
    return 0.0 if proche <= _CONTACT_M else proche  # un zéro POSITIF : jamais « −0,00 »


def _distances_aux_rives(pan, modules_du_pan):
    """``({'N'|'S'|'E'|'O': {distance, depart, arrivee}}, motif)``.

    Pour chaque côté : la PLUS PETITE distance, parallèle à l'axe, entre un
    sommet du rectangle rendu d'un module (``coins_du_module``, jamais un
    rectangle supposé) et le contour du pan. Un module sans emprise (pose ou
    azimut non enregistrés) : aucune distance, et le motif le dit."""
    if not modules_du_pan:
        return {}, ''
    if any(m['coins'] is None for m in modules_du_pan):
        return {}, MOTIF_SANS_ORIENTATION if pan.get('module_m') else MOTIF_SANS_DIMENSIONS
    sommets = [coin for m in modules_du_pan for coin in m['coins']]
    sortie = {}
    for cote, sens in SENS_DE_MESURE:
        meilleur = None
        for sommet in sommets:
            portee = _portee_jusqu_au_contour(sommet, sens, pan['points'])
            if portee is not None and (meilleur is None
                                       or portee < meilleur[0]):
                meilleur = (portee, sommet)
        if meilleur is not None:
            portee, sommet = meilleur
            sortie[cote] = {
                'distance': portee, 'depart': sommet,
                'arrivee': (sommet[0] + sens[0] * portee,
                            sommet[1] + sens[1] * portee)}
    return sortie, ''


def _segments_se_croisent(a, b, c, d):
    def cote(p, q, r):
        return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])

    return (cote(a, b, c) * cote(a, b, d) < 0
            and cote(c, d, a) * cote(c, d, b) < 0)


def _polygones_se_recoupent(p, q):
    """Vrai si deux polygones se recouvrent (sommet dans l'autre, ou arêtes
    qui se croisent) — l'appartenance est ``point_dans_polygone``."""
    p, q = list(p), list(q)
    if any(point_dans_polygone(x, q) for x in p) \
            or any(point_dans_polygone(x, p) for x in q):
        return True
    return any(_segments_se_croisent(p[i], p[(i + 1) % len(p)],
                                     q[j], q[(j + 1) % len(q)])
               for i in range(len(p)) for j in range(len(q)))


def _distance_point_segment(point, a, b):
    ex, ey = b[0] - a[0], b[1] - a[1]
    carre = ex * ex + ey * ey
    t = 0.0 if carre == 0 else max(0.0, min(1.0, (
        (point[0] - a[0]) * ex + (point[1] - a[1]) * ey) / carre))
    return math.hypot(point[0] - (a[0] + t * ex), point[1] - (a[1] + t * ey))


def _distance_entre_polygones(p, q):
    p, q = list(p), list(q)
    return min([_distance_point_segment(x, q[i], q[(i + 1) % len(q)])
                for x in p for i in range(len(q))]
               + [_distance_point_segment(x, p[i], p[(i + 1) % len(p)])
                  for x in q for i in range(len(p))])


def _cotes_des_zones(pan, modules_du_pan, zones):
    """Une entrée par zone interdite qui recoupe le pan : ``{repere,
    libelle, largeur_m, hauteur_m, distance_m, recouvre, points}``. La
    distance (bord de la zone au module le plus proche) et « recouvre »
    exigent l'emprise de chaque module ; sans elle : ``None`` / ``False``."""
    sortie = []
    emprises = [m['coins'] for m in modules_du_pan]
    mesurable = bool(emprises) and all(c is not None for c in emprises)
    for zone in zones or ():
        points = zone['points']
        if not _polygones_se_recoupent(pan['points'], points):
            continue
        xs, ys = [p[0] for p in points], [p[1] for p in points]
        recouvre = mesurable and any(_polygones_se_recoupent(points, c)
                                     for c in emprises)
        proche = mesurable and not recouvre
        sortie.append({
            'repere': zone['repere'], 'libelle': zone.get('libelle') or '',
            'largeur_m': max(xs) - min(xs), 'hauteur_m': max(ys) - min(ys),
            'recouvre': recouvre, 'points': points,
            'distance_m': (min(_distance_entre_polygones(points, c)
                               for c in emprises) if proche else None)})
    return sortie


#: ACAL1712 — décalage (mm de feuille) de la lettre d'une cote depuis le bout de
#: sa cote, vers l'extérieur du champ (la feuille : y croît vers le bas).
_DECALAGE_LETTRE = {'N': (-4.0, -1.5), 'S': (-4.0, 4.0), 'E': (1.5, 7.0), 'O': (-4.5, 7.0)}


#: Lot 11 — décalages (mm de feuille) essayés, dans CET ordre, pour sortir le texte d'une cote (et sa lettre)
#: d'un numéro de module : d'abord sa place, puis plus haut / plus bas, deux fois (règle fixe, pas selon le toit).
_DECALAGES_ESSAYES = (0.0, -7.0, 7.0, -14.0, 14.0)


def _boite_de_texte(x, y, corps, nombre_de_caracteres, ancre='start'):
    """La boîte (x0, y0, x1, y1) d'un texte horizontal : largeur ≈ 0,6 × corps par caractère
    (mêmes mesures que les gardes)."""
    largeur = 0.6 * corps * nombre_de_caracteres
    debut = {'start': 0.0, 'middle': -largeur / 2.0, 'end': -largeur}[ancre]
    return (x + debut, y - corps, x + debut + largeur, y)


def _boites_se_recoupent(a, b):
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]


def _numeros_de_modules(modules_du_pan, vers_feuille, positions=None, serrees=None):
    """Les boîtes des numéros de module, telles que ``_dessin_du_module`` les écrit."""
    boites = []
    for module in modules_du_pan:
        serree = (serrees or {}).get(id(module))
        if serree:
            boites.append(_boite_de_texte(serree['x'], serree['y'], serree['corps'], len(_numero(module)), 'middle'))
            continue
        centre = (positions or {}).get(id(module)) or vers_feuille(module['centre'])
        boites.append(_boite_de_texte(centre[0], centre[1] + 3.2, 3.0, len(_numero(module)), 'middle'))
    return boites


def _segment_dans_la_boite(a, b, boite):
    x0, y0, x1, y1 = boite
    if (a[0] <= x0 and b[0] <= x0) or (a[0] >= x1 and b[0] >= x1) or (a[1] <= y0 and b[1] <= y0) \
            or (a[1] >= y1 and b[1] >= y1):
        return False  # d'un seul côté de la boîte : écarté sans calcul
    if any(x0 < p[0] < x1 and y0 < p[1] < y1 for p in (a, b)):
        return True
    coins = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    return any(_segments_se_croisent(a, b, coins[i], coins[(i + 1) % 4]) for i in range(4))


def _libre(boite, boites=(), segments=(), polygones=()):
    """L68 — vrai si la boîte d'un texte ne recoupe ni une boîte, ni un segment tracé, ni un polygone (module)."""
    rectangle = [(boite[0], boite[1]), (boite[2], boite[1]), (boite[2], boite[3]), (boite[0], boite[3])]
    return not (any(_boites_se_recoupent(boite, n) for n in boites)
                or any(_segment_dans_la_boite(a, b, boite) for a, b in segments)
                or any(_polygones_se_recoupent(rectangle, p) for p in polygones
                       if _boites_se_recoupent(boite, (min(q[0] for q in p), min(q[1] for q in p),
                                                       max(q[0] for q in p), max(q[1] for q in p)))))


#: L68 — au plus 30 mm de côté : une valeur déplacée reste lisible comme celle de SA cote.
_FENETRE_LATERALE_MM = 30.0


def _poses_essayees(vx, vy, demi, segments, polygones):
    """L68 — les poses ``(cx, y)`` essayées pour la valeur d'une cote est/ouest, de la plus proche à la plus lointaine :
    ``_DECALAGES_ESSAYES`` (plus haut / plus bas), puis, à chaque hauteur, juste à côté de chaque trait ou module de la
    bande du texte, à ``_FENETRE_LATERALE_MM`` au plus (« 0,08 m » barré par le trait vertical de « 4,07 m »)."""
    poses = [(vx, vy + dy) for dy in _DECALAGES_ESSAYES]
    for dy in _DECALAGES_ESSAYES:
        y0, y1 = vy + dy - 3.2, vy + dy
        for forme in list(segments) + list(polygones):
            xs, ys = [p[0] for p in forme], [p[1] for p in forme]
            if min(ys) < y1 and y0 < max(ys):
                poses += [(cx, vy + dy) for cx in (max(xs) + demi + 0.5, min(xs) - demi - 0.5)
                          if 0.0 < abs(cx - vx) <= _FENETRE_LATERALE_MM]
    return sorted(poses, key=lambda p: math.hypot(p[0] - vx, p[1] - vy))


def _cote_hors_des_numeros(trace, lx, ly, milieu, demi, numeros, segments=(), polygones=(), traits=()):
    """Lot 11 — la valeur d'une cote est/ouest (centrée sur la cote, plus large qu'elle quand la marge est faible) et sa
    lettre se posent hors des numéros de module : on essaie ``_poses_essayees`` (même décalage vertical pour les deux),
    la lettre à droite puis à gauche de la valeur ; sans place libre, la pose d'origine est gardée. L68 — la valeur ne
    recoupe aucun trait tracé (``segments`` : rives, contours de zone, traits des autres cotes) ni un module
    (``polygones``) ; la lettre, aucun trait d'une autre cote (``traits``)."""
    texte = re.search(r'<text x="([^"]*)" y="([^"]*)"([^>]*)>([^<]*)</text>', trace)
    vx, vy = float(texte.group(1)), float(texte.group(2))
    nombre = len(texte.group(4))
    largeur_lettre = 0.6 * 3.2
    for cx, y in _poses_essayees(vx, vy, demi, segments, polygones):
        valeur = _boite_de_texte(cx, y, 3.2, nombre, 'middle')
        bord = FORMAT_A4_MM[0] if cx == vx else COLONNE_X_MM - 1.0  # L68 — jamais déplacée dans la légende
        if valeur[0] < 1.0 or valeur[2] > bord or valeur[1] < 4.0 - 3.2 \
                or not _libre(valeur, numeros, segments, polygones):
            continue
        premiere = lx if cx == vx else cx + demi + 1.0
        for lettre_x in (premiere, cx - (milieu - vx) - demi - 1.0 - largeur_lettre):
            lettre_x = min(max(lettre_x, 1.0), FORMAT_A4_MM[0] - 4.0)
            lettre = _boite_de_texte(lettre_x, ly + y - vy, 3.2, 1)
            cadre = lettre[1] >= 0.0 and lettre[3] <= FORMAT_A4_MM[1] and lettre[2] <= COLONNE_X_MM - 1.0
            if cadre and _libre(lettre, numeros, segments, polygones):
                if (cx, y) != (vx, vy):
                    trace = trace.replace(
                        '<text x="%s" y="%s"' % (texte.group(1), texte.group(2)),
                        '<text x="%s" y="%s"' % (texte.group(1) if cx == vx else _n(cx), _n(y)), 1)
                return trace, lettre_x, ly + y - vy
    return _valeur_hors_du_cadre(trace, lx, ly, nombre, False, numeros, segments, polygones, traits)


#: Lot 11 — pour une cote nord / sud (texte tourné) : décalages latéraux essayés, dans cet ordre.
_DECALAGES_LATERAUX = (0.0, -5.0, 5.0, -10.0, 10.0, -15.0, 15.0)


def _cote_verticale_hors_des_numeros(trace, lx, ly, numeros, segments=(), polygones=(), traits=()):
    """Lot 11 — le texte tourné d'une cote nord / sud, plus long que la cote quand la marge est faible, passait sur le
    numéro d'un module : on essaie ``_DECALAGES_LATERAUX`` (même décalage pour le texte et la lettre) ; sans place
    libre, la pose d'origine est gardée. L68 — mêmes obstacles que ``_cote_hors_des_numeros``."""
    texte = re.search(
        r'<text x="([^"]*)" y="([^"]*)"([^>]*)transform="rotate\(-90 ([^ ]*) ([^)]*)\)">([^<]*)</text>',
        trace)
    if texte is None:
        return trace, lx, ly
    vx, vy = float(texte.group(1)), float(texte.group(2))
    demi_long = 0.6 * 3.2 * len(texte.group(6)) / 2.0
    for dx in _DECALAGES_LATERAUX:
        valeur = (vx + dx - 3.2, vy - demi_long, vx + dx, vy + demi_long)
        lettre = _boite_de_texte(min(max(lx + dx, 1.0), FORMAT_A4_MM[0] - 4.0), ly, 3.2, 1)
        if valeur[0] >= 1.0 and valeur[2] <= COLONNE_X_MM - 1.0 and lettre[2] <= COLONNE_X_MM - 1.0 \
                and _libre(valeur, numeros, segments, polygones) and _libre(lettre, numeros, segments, polygones):
            if dx:
                trace = trace.replace('<text x="%s" y="%s"' % (texte.group(1), texte.group(2)),
                                      '<text x="%s" y="%s"' % (_n(vx + dx), texte.group(2)), 1)
                trace = trace.replace('rotate(-90 %s %s)' % (texte.group(4), texte.group(5)),
                                      'rotate(-90 %s %s)' % (_n(float(texte.group(4)) + dx), texte.group(5)), 1)
            return trace, lettre[0], ly
    return _valeur_hors_du_cadre(trace, lx, ly, len(texte.group(6)), True, numeros, segments, polygones, traits)


#: Lot 69 — la valeur d'une cote sans place libre dans le dessin sort du cadre (ACAL1935, décision n°5) : elle se pose
#: dans la marge libre de la feuille autour du dessin (jamais dans la colonne de légende, ni sous le titre ou le pied),
#: reliée à sa cote par un trait de rappel.
_PAS_BANDE_MM = 7.0
_HAUT_LIBRE_MM, _BAS_LIBRE_MM = 17.0, 186.0


def _poses_hors_du_cadre(nombre, tournee, etendue):
    """Les poses ``(valeur, lettre)`` (boîtes) possibles hors de l'``etendue`` du dessin ``(x0, y0, x1, y1)``."""
    longueur, lettre_l = 0.6 * 3.2 * nombre, 0.6 * 3.2
    largeur, hauteur = (3.2, longueur) if tournee else (longueur, 3.2)
    x0, y0, x1, y1 = etendue
    bord = COLONNE_X_MM - 1.0
    valeurs = []
    for decalage in (1.0, 5.2):
        for sens in ('droite', 'gauche'):
            x = x1 + decalage if sens == 'droite' else x0 - decalage - largeur
            y = y0
            while y + hauteur <= y1 + _PAS_BANDE_MM:
                valeurs.append((x, y, x + largeur, y + hauteur))
                y += _PAS_BANDE_MM
        for sens in ('haut', 'bas'):
            y = y0 - decalage - hauteur if sens == 'haut' else y1 + decalage
            x = 1.0
            while x + largeur <= bord:
                valeurs.append((x, y, x + largeur, y + hauteur))
                x += 10.0
    poses = []
    for v in valeurs:
        if v[0] < 1.0 or v[2] > bord or v[1] < _HAUT_LIBRE_MM or v[3] > _BAS_LIBRE_MM:
            continue
        for lx, ly in ((v[2] + 1.0, v[3] - 3.2), (v[0] - 1.0 - lettre_l, v[3] - 3.2),
                       (v[0], v[3] + 1.0), (v[0], v[1] - 1.0 - 3.2)):
            if 1.0 <= lx and lx + lettre_l <= bord and _HAUT_LIBRE_MM <= ly and ly + 3.2 <= _BAS_LIBRE_MM:
                poses.append((v, (lx, ly, lx + lettre_l, ly + 3.2)))
    return poses


def _valeur_hors_du_cadre(trace, lx, ly, nombre, tournee, numeros, segments, polygones, traits):
    """Lot 69 — sans place libre dans le dessin, la valeur (et sa lettre) sortent du cadre, dans la bande libre la plus
    proche, reliées à leur cote par un trait de rappel ; ``(trace, lettre_x, lettre_y)``. Aucune bande libre : la pose
    d'origine est gardée."""
    ligne = re.search(r'<line x1="([^"]*)" y1="([^"]*)" x2="([^"]*)" y2="([^"]*)"', trace)
    if ligne is None:
        return trace, lx, ly
    x1, y1, x2, y2 = (float(v) for v in ligne.groups())
    ancre = ((x1 + x2) / 2.0, (y1 + y2) / 2.0)
    meilleure = None
    sommets = [p for seg in segments for p in seg] + [p for forme in polygones for p in forme]
    etendue = (min(p[0] for p in sommets), min(p[1] for p in sommets),
               max(p[0] for p in sommets), max(p[1] for p in sommets))
    candidates = []
    for valeur, lettre in _poses_hors_du_cadre(nombre, tournee, etendue):
        bout = (min(max(ancre[0], valeur[0]), valeur[2]), min(max(ancre[1], valeur[1]), valeur[3]))
        candidates.append((math.hypot(bout[0] - ancre[0], bout[1] - ancre[1]), valeur, lettre, bout))
    for distance, valeur, lettre, bout in sorted(candidates, key=lambda c: c[0]):
        if meilleure is not None and meilleure[0][0] == 0:
            break  # un trait de rappel qui ne croise aucun module : la plus proche des poses propres
        if not (_libre(valeur, numeros, segments, polygones) and _libre(lettre, numeros, segments, polygones)):
            continue
        if any(_segment_dans_la_boite(ancre, bout, b) for b in list(numeros) + [lettre]):
            continue
        coupes = sum(1 for p in polygones
                     if any(_segments_se_croisent(ancre, bout, p[i], p[(i + 1) % len(p)]) for i in range(len(p))))
        if meilleure is None or (coupes, distance) < meilleure[0]:
            meilleure = ((coupes, distance), valeur, lettre, bout)
    if meilleure is None:
        return trace, lx, ly
    _note, valeur, lettre, bout = meilleure
    x, y = (valeur[2], (valeur[1] + valeur[3]) / 2.0) if tournee else ((valeur[0] + valeur[2]) / 2.0, valeur[3])

    def reposer(m):
        corps = re.sub(r'rotate\(-90 [^ ]* [^)]*\)', 'rotate(-90 %s %s)' % (_n(x), _n(y)), m.group(3))
        return '<text x="%s" y="%s"%s>' % (_n(x), _n(y), corps)

    trace = re.sub(r'<text x="([^"]*)" y="([^"]*)"([^>]*)>', reposer, trace, 1)
    trace += ('<line x1="%s" y1="%s" x2="%s" y2="%s"%s stroke="%s" stroke-width="%s"%s />'
              % (_n(ancre[0]), _n(ancre[1]), _n(bout[0]), _n(bout[1]), _MARQUE_RAPPEL, NOIR, _n(TRAIT_COTE),
                 _POINTILLE_RAPPEL))
    return trace, lettre[0], lettre[3]


# ACAL2162 — le trait de rappel porte une marque explicite (sans effet sur le rendu) : pointillé ou plein, il se
# retrouve sans deviner sa forme.
_MARQUE_RAPPEL = ' data-rappel="1"'
_POINTILLE_RAPPEL = ' stroke-dasharray="0.8 0.8"'
_RAPPEL = re.compile(r'<line x1="([^"]*)" y1="([^"]*)" x2="([^"]*)" y2="([^"]*)"( data-rappel="1" stroke="[^"]*"'
                     r' stroke-width="[^"]*")(?: stroke-dasharray="0\.8 0\.8")? />')
_RAPPEL_LISIBLE_MM = 4.0


def _relier_le_rappel(groupe):
    """ACAL2162 — le trait de rappel d'une cote relie, sans coupure, le trait de la cote à la boîte de sa valeur AU
    DERNIER état du groupe (la valeur a pu être écartée du cadre après la pose du trait) ; sans valeur dessinée
    (lue dans la légende des mesures), le trait n'a plus d'objet et disparaît."""
    rappel = _RAPPEL.search(groupe)
    if rappel is None:
        return groupe
    valeur = next((m for m in re.finditer(r'<text ([^>]*)>([^<]* m)</text>', groupe)), None)
    if valeur is None:
        return groupe[:rappel.start()] + groupe[rappel.end():]
    boite = _boite_du_texte(dict(re.findall(r'([\w-]+)="([^"]*)"', valeur.group(1))), valeur.group(2))
    ancre = (float(rappel.group(1)), float(rappel.group(2)))
    bout = (min(max(ancre[0], boite[0]), boite[2]), min(max(ancre[1], boite[1]), boite[3]))
    # ACAL2162 (763) — un pointillé 0,8 / 0,8 de moins de _RAPPEL_LISIBLE_MM n'est qu'un tiret : trait plein.
    pointille = _POINTILLE_RAPPEL if math.hypot(bout[0] - ancre[0], bout[1] - ancre[1]) >= _RAPPEL_LISIBLE_MM else ''
    neuf = '<line x1="%s" y1="%s" x2="%s" y2="%s"%s%s />' % (
        _n(ancre[0]), _n(ancre[1]), _n(bout[0]), _n(bout[1]), rappel.group(5), pointille)
    return groupe[:rappel.start()] + neuf + groupe[rappel.end():]


def _valeur_dans_la_marge(reporte, groupe, cote, textes, segments, polygones):
    """ACAL2162 — la valeur que ``reporter_hors_du_cadre`` a retirée de ``groupe`` (elle recoupait le cadre) se pose
    dans la marge de la feuille, du côté de sa cote d'abord, reliée à elle par un trait de rappel. Ces marges pleines,
    elle garde sa place et ``_valeurs_reliees_a_leur_cote`` lui en trouve une libre : une cote ne sort jamais sans sa
    valeur."""
    valeur = re.search(r'<text ([^>]*)>([^<]* m)</text>', groupe)
    ligne = re.search(r'<line x1="([^"]*)" y1="([^"]*)" x2="([^"]*)" y2="([^"]*)"', reporte)
    if valeur is None or ligne is None or valeur.group(2) in reporte:
        return reporte
    attrs = dict(re.findall(r'([\w-]+)="([^"]*)"', valeur.group(1)))
    boite = _boite_du_texte(attrs, valeur.group(2))
    x1, y1, x2, y2 = (float(v) for v in ligne.groups())
    ancre = ((x1 + x2) / 2.0, (y1 + y2) / 2.0)
    deja = list(textes) + _boites_des_textes(reporte)
    trouvee = None
    for cote_essaye in [cote] + [c for c in 'NSEO' if c != cote]:
        for pose in _poses_de_lettre_dans_la_marge(boite, cote_essaye, CADRE_DESSIN_MM, ECART_CADRE_MM):
            bout = _bout_du_rappel(ancre, pose)
            if not (1.0 <= pose[0] and pose[2] <= COLONNE_X_MM - 1.0 and 0.0 <= pose[1] and pose[3] <= FORMAT_A4_MM[1]
                    and _libre(pose, deja, segments, polygones)):
                continue
            if any(_segment_dans_la_boite(ancre, bout, b) for b in deja):
                continue
            trouvee = pose
            break
        if trouvee:
            break
    trouvee = trouvee or boite
    bout = _bout_du_rappel(ancre, trouvee)
    x, y = trouvee[0] + float(attrs['x']) - boite[0], trouvee[1] + float(attrs['y']) - boite[1]
    corps = re.sub(r'\bx="[^"]*"', 'x="%s"' % _n(x), valeur.group(1), 1)
    corps = re.sub(r'\by="[^"]*"', 'y="%s"' % _n(y), corps, 1)
    corps = re.sub(r'rotate\(-90 [^)]*\)', 'rotate(-90 %s %s)' % (_n(x), _n(y)), corps)
    rappel = '' if 'data-rappel="1"' in reporte else (
        '<line x1="%s" y1="%s" x2="%s" y2="%s"%s stroke="%s" stroke-width="%s" />'
        % (_n(ancre[0]), _n(ancre[1]), _n(bout[0]), _n(bout[1]), _MARQUE_RAPPEL, NOIR, _n(TRAIT_COTE)))
    return reporte.replace('</g>', '%s<text %s>%s</text></g>' % (rappel, corps, valeur.group(2)))


def _bout_du_rappel(ancre, boite):
    """Le point de ``boite`` le plus proche de ``ancre`` : là où finit le trait de rappel."""
    return (min(max(ancre[0], boite[0]), boite[2]), min(max(ancre[1], boite[1]), boite[3]))


_PAS_FEUILLE_MM = 2.0


#: ACAL2162 — jusqu'à cet écart, la valeur se lit sur sa cote sans trait de rappel : 0,8 mm (est/ouest) ou 1,2 mm
#: (nord/sud) à sa place normale ; à 4 mm, une autre valeur (3,2 mm de haut) tiendrait entre la valeur et sa cote.
_ECART_SANS_RAPPEL_MM = 4.0
#: Le blanc (mm) gardé autour d'un texte reposé : ni trait, ni module, ni autre texte ne le touche.
_BLANC_MM = 0.5
#: Le prix, en mm de rappel, de ce qui gêne la lecture : un texte de cote mal posé (sur un trait, un module, un autre
#: texte), un texte barré par le rappel, le trait d'une autre cote coupé, un module traversé, une valeur plus près
#: d'une autre cote que de la sienne.
_PRIX_RECOUVERT, _PRIX_TEXTE_BARRE, _PRIX_COTE_COUPEE, _PRIX_MODULE, _PRIX_DOUTE = 2000.0, 400.0, 40.0, 15.0, 10.0


def _ecart_au_trait(boite, trait):
    """La distance (mm) d'une boîte au trait d'une cote, horizontal ou vertical (longueur nulle comprise)."""
    (ax, ay), (bx, by) = trait
    return math.hypot(max(boite[0] - max(ax, bx), min(ax, bx) - boite[2], 0.0),
                      max(boite[1] - max(ay, by), min(ay, by) - boite[3], 0.0))


def _lignes_de_cote(groupe):
    """Tous les traits d'une cote, le sien d'abord (longueur nulle comprise), puis son rappel."""
    return [((float(a), float(b)), (float(c), float(d))) for a, b, c, d in re.findall(
        r'<line x1="([^"]*)" y1="([^"]*)" x2="([^"]*)" y2="([^"]*)"', groupe)]


def _prix_de_la_pose(valeur, scene, relie=False):
    """``(prix, bout)`` d'une valeur posée en ``valeur`` : ``bout`` est la fin du trait de rappel, ``None`` quand la
    valeur se lit sans lui (au plus ``_ECART_SANS_RAPPEL_MM`` de sa cote, et aucune autre cote plus proche).
    ``relie`` : la valeur a déjà son rappel."""
    ecart = _ecart_au_trait(valeur, scene['trait'])
    doute = any(_ecart_au_trait(valeur, t) < ecart + 0.05 for t in scene['voisins'])
    if ecart <= _ECART_SANS_RAPPEL_MM and not doute and not relie:
        return ecart, None
    ancre = scene['ancre']
    bout = _bout_du_rappel(ancre, valeur)
    autour = (min(ancre[0], bout[0]), min(ancre[1], bout[1]), max(ancre[0], bout[0]), max(ancre[1], bout[1]))
    barres = sum(1 for b in scene['textes'] if _segment_dans_la_boite(ancre, bout, b))
    coupees = sum(1 for a, b in scene['traits'] if _segments_se_croisent(ancre, bout, a, b))
    traverses = sum(1 for p, emprise in scene['modules'] if _boites_se_recoupent(autour, emprise) and any(
        _segments_se_croisent(ancre, bout, p[i], p[(i + 1) % len(p)]) for i in range(len(p))))
    return (math.dist(ancre, bout) + _PRIX_TEXTE_BARRE * barres + _PRIX_COTE_COUPEE * coupees
            + _PRIX_MODULE * traverses + _PRIX_DOUTE * doute), bout


def _meilleure_pose(taille, scene, prix):
    """La pose ``(valeur, lettre, bout)`` la moins chère de la feuille, si elle coûte moins que ``prix`` ; sinon
    ``None``. Toute place retenue est LIBRE (ni texte, ni trait, ni module, à l'écart du cadre), la lettre contre sa
    valeur. Les places s'essaient de la plus proche de la cote à la plus lointaine : la distance est un prix plancher,
    la recherche s'arrête quand elle atteint le meilleur prix trouvé."""
    largeur, hauteur = taille
    bord, lettre_l, meilleure = COLONNE_X_MM - 1.0, 0.6 * 3.2, None
    (ax, ay), (bx, by) = scene['trait']  # horizontal ou vertical : l'écart se calcule axe par axe

    def pas(debut, fin, cote, bas, haut):
        """Les ``(écart au trait, début)`` d'un axe, au pas de la feuille, à moins de ``prix`` du trait."""
        essais = [debut + _PAS_FEUILLE_MM * i for i in range(int((fin - debut - cote) // _PAS_FEUILLE_MM) + 1)]
        ecarts = [(max(v - haut, bas - v - cote, 0.0), v) for v in essais]
        return [e for e in ecarts if e[0] < prix]

    colonnes = pas(1.0, bord, largeur, min(ax, bx), max(ax, bx))
    rangees = pas(_HAUT_LIBRE_MM, _BAS_LIBRE_MM, hauteur, min(ay, by), max(ay, by))
    poses = [(math.hypot(ex, ey), x, y) for ex, x in colonnes for ey, y in rangees]

    def libre(boite):
        large = (boite[0] - _BLANC_MM, boite[1] - _BLANC_MM, boite[2] + _BLANC_MM, boite[3] + _BLANC_MM)
        return (1.0 <= boite[0] and boite[2] <= bord and _HAUT_LIBRE_MM <= boite[1] and boite[3] <= _BAS_LIBRE_MM
                and not _decalages_hors_du_cadre(boite, CADRE_DESSIN_MM, ECART_CADRE_MM)
                and _libre(large, scene['textes'], scene['obstacles'],
                           [p for p, emprise in scene['modules'] if _boites_se_recoupent(large, emprise)]))

    for distance, x, y in sorted(poses):
        if distance >= prix:
            break
        v = (x, y, x + largeur, y + hauteur)
        cout, bout = _prix_de_la_pose(v, scene) if libre(v) else (prix, None)
        if cout >= prix:
            continue
        for lx, ly in ((v[2] + 1.0, v[3] - 3.2), (v[0] - 1.0 - lettre_l, v[3] - 3.2),
                       (v[0], v[3] + 1.0), (v[0], v[1] - 1.0 - 3.2)):
            lettre = (lx, ly, lx + lettre_l, ly + 3.2)
            if libre(lettre) and not (bout and _segment_dans_la_boite(scene['ancre'], bout, lettre)):
                prix, meilleure = cout, (v, lettre, bout)
                break
    return meilleure


def _groupe_repose(groupe, textes, pose, ancre):
    """Le groupe d'une cote redessiné : ``textes`` (valeur, lettre) aux boîtes de ``pose``, et son trait de rappel."""
    valeur, lettre, bout = pose
    for m, boite in sorted(zip(textes, (valeur, lettre)), key=lambda t: -t[0].start()):
        attrs = dict(re.findall(r'([\w-]+)="([^"]*)"', m.group(1)))
        avant = _boite_du_texte(attrs, m.group(2))
        x, y = _n(float(attrs['x']) + boite[0] - avant[0]), _n(float(attrs['y']) + boite[1] - avant[1])
        corps = re.sub(r'\bx="[^"]*"', 'x="%s"' % x, m.group(1), 1)
        corps = re.sub(r'\by="[^"]*"', 'y="%s"' % y, corps, 1)
        corps = re.sub(r'rotate\(-90 [^)]*\)', 'rotate(-90 %s %s)' % (x, y), corps)
        groupe = '%s<text %s>%s</text>%s' % (groupe[:m.start()], corps, m.group(2), groupe[m.end():])
    groupe = _RAPPEL.sub('', groupe)
    if bout is None:
        return groupe
    rappel = '<line x1="%s" y1="%s" x2="%s" y2="%s"%s stroke="%s" stroke-width="%s" />' % (
        _n(ancre[0]), _n(ancre[1]), _n(bout[0]), _n(bout[1]), _MARQUE_RAPPEL, NOIR, _n(TRAIT_COTE))
    return _relier_le_rappel(groupe.replace('</g>', rappel + '</g>'))


def _textes_et_boites(groupe):
    """Les ``(texte trouvé, boîte)`` d'un groupe SVG, dans l'ordre d'écriture."""
    return [(m, _boite_du_texte(dict(re.findall(r'([\w-]+)="([^"]*)"', m.group(1))), m.group(2)))
            for m in re.finditer(r'<text ([^>]*)>([^<]*)</text>', groupe)]


def _valeurs_reliees_a_leur_cote(groupes, des_zones, numeros, fixes, modules):
    """ACAL2162 (3e passe) — toutes les cotes posées, chaque valeur se lit sur SA cote : contre elle, ou reliée à elle
    par un trait de rappel, quel que soit le chemin qui l'a déplacée. Une valeur éloignée, ou plus près d'une autre
    cote que de la sienne, prend la place libre la moins chère de la feuille (``_meilleure_pose``) ; une valeur bien
    placée ne bouge pas. Deux passages : le second voit les rappels tracés par le premier."""
    groupes = dict(groupes)
    emprises = [(p, (min(q[0] for q in p), min(q[1] for q in p), max(q[0] for q in p), max(q[1] for q in p)))
                for p in modules]
    for cote in list(groupes) * 2:
        groupe = groupes[cote]
        textes = sorted(_textes_et_boites(groupe), key=lambda t: len(t[0].group(2)) == 1)  # la valeur, puis la lettre
        autres = [g for c, g in groupes.items() if c != cote]
        lus = [(_lignes_de_cote(g), _textes_et_boites(g)) for g in autres + des_zones]
        trait = _lignes_de_cote(groupe)[0]
        traits = [t for lignes, _t in lus for t in lignes]
        scene = {
            'trait': trait, 'ancre': ((trait[0][0] + trait[1][0]) / 2.0, (trait[0][1] + trait[1][1]) / 2.0),
            # une autre cote de MÊME valeur ne fait pas lire une fausse distance
            'voisins': [lignes[0] for lignes, t in lus if lignes and textes[0][0].group(2) not in [
                m.group(2) for m, _b in t]],
            'textes': list(numeros) + [b for _l, t in lus for _m, b in t], 'traits': traits,
            'obstacles': list(fixes) + traits + [trait], 'modules': emprises}
        valeur, lettre = textes[0][1], textes[1][1]
        relie = _MARQUE_RAPPEL in groupe
        prix, bout = _prix_de_la_pose(valeur, scene, relie)
        prix += _PRIX_TEXTE_BARRE * bool(bout and _segment_dans_la_boite(scene['ancre'], bout, lettre))
        prix += _PRIX_RECOUVERT * sum(1 for b, reste in ((valeur, [lettre]), (lettre, [])) if not _libre(
            b, scene['textes'] + reste, scene['obstacles'], modules)
            or _decalages_hors_du_cadre(b, CADRE_DESSIN_MM, 0.0))
        pose = _meilleure_pose((valeur[2] - valeur[0], valeur[3] - valeur[1]), scene, prix)
        if pose or (bout and not relie):
            groupes[cote] = _groupe_repose(groupe, [m for m, _b in textes], pose or (valeur, lettre, bout),
                                           scene['ancre'])
    return list(groupes.values())


def _valeur_courte_dans_le_contour(trace, cote, a, b, demi):
    """ACAL1935 — une cote plus courte que son texte (``2 × demi`` mm) ne centre plus sa valeur sur son segment : le
    trait de rive (au bout ``b``) la traversait. La valeur se pose contre la rive, DEHORS quand elle et sa lettre
    tiennent dans le cadre (dedans, elle passait sur un module et sous la flèche de chaîne : « ,12 m »), sinon du
    côté du dessin ; ``(trace, centre)`` rend son nouveau centre."""
    horizontal = cote in 'EO'
    axe = 0 if horizontal else 1
    if abs(a[axe] - b[axe]) >= 2.0 * demi:
        return trace, (a[axe] + b[axe]) / 2.0
    milieu_cadre = (CADRE_DESSIN_MM[axe] + CADRE_DESSIN_MM[axe + 2]) / 2.0
    sens = 1.0 if milieu_cadre >= b[axe] else -1.0
    if CADRE_DESSIN_MM[axe] <= b[axe] - sens * (2.0 * demi + 2.0 + 3.2) <= CADRE_DESSIN_MM[axe + 2]:
        sens = -sens
    centre = b[axe] + sens * (demi + 1.0)
    texte = re.search(r'<text x="([^"]*)" y="([^"]*)"', trace)
    if horizontal:
        nouveau = '<text x="%s" y="%s"' % (_n(centre), texte.group(2))
    else:
        nouveau = '<text x="%s" y="%s"' % (texte.group(1), _n(centre))
        trace = re.sub(r'rotate\(-90 ([^ ]*) [^)]*\)',
                       lambda m: 'rotate(-90 %s %s)' % (m.group(1), _n(centre)), trace, 1)
    return trace.replace(texte.group(0), nouveau, 1), centre


def _boites_des_textes(trace):
    """Les boîtes des textes d'une cote (valeur centrée ; tournée de −90° pour une cote nord / sud)."""
    boites = []
    for m in re.finditer(r'<text x="([^"]*)" y="([^"]*)"([^>]*)>([^<]*)</text>', trace):
        x, y, long = float(m.group(1)), float(m.group(2)), 0.6 * 3.2 * len(m.group(4))
        boites.append((x - 3.2, y - long / 2.0, x, y + long / 2.0) if 'rotate(-90' in m.group(3)
                      else (x - long / 2.0, y - 3.2, x + long / 2.0, y))
    return boites


def _traits_de_cote(trace):
    """L68 — les segments ``((x1, y1), (x2, y2))`` des lignes d'une cote ; une ligne de longueur nulle n'en a pas."""
    segments = []
    for m in re.finditer(r'<line x1="([^"]*)" y1="([^"]*)" x2="([^"]*)" y2="([^"]*)"', trace):
        x1, y1, x2, y2 = (float(v) for v in m.groups())
        if (x1, y1) != (x2, y2):
            segments.append(((x1, y1), (x2, y2)))
    return segments


def _cotes_dessinees(distances, zones, vers_feuille, numeros=(), rives=(), modules=()):
    """Les cotes de rive (lettre + valeur) et les cotes d'emprise des zones. ``numeros`` : les boîtes des numéros de
    module, que ni la valeur d'une cote est/ouest ni sa lettre ne recouvrent ; ``rives`` : les rives du pan
    (segments) ; ``modules`` : les polygones des modules (feuille). L68 — une valeur ne recoupe aucun trait tracé."""
    contours = []
    for zone in zones:
        coins = [vers_feuille(p) for p in zone['points']]
        contours += list(zip(coins, coins[1:] + coins[:1]))
    return _cotes_sur_la_feuille(distances, zones, vers_feuille, numeros, list(rives) + contours, list(modules))


def _cotes_sur_la_feuille(distances, zones, vers_feuille, numeros, fixes, modules):
    """Le corps de ``_cotes_dessinees`` : ``fixes`` (rives et contours de zone) et ``modules`` sont des obstacles
    pour les valeurs."""
    morceaux, des_zones = {}, []
    for zone in zones:
        xs = [p[0] for p in zone['points']]
        ys = [p[1] for p in zone['points']]
        des_zones += [_polygone(zone['points'], vers_feuille, contour=ORANGE, tirets='1.5 1'),
                      _cote_horizontale(min(xs), max(xs), min(ys), vers_feuille, couleur=ORANGE),
                      _cote_verticale(min(ys), max(ys), min(xs), vers_feuille, couleur=ORANGE)]
    # ACAL1935 — les boîtes des textes déjà posés (cotes des zones, puis valeurs et lettres de rive) : des obstacles
    # pour la cote suivante (la lettre « S » recoupait le « m » de « 1,49 m », cote d'une zone collée aux rives).
    posees = [b for trace in des_zones for b in _boites_des_textes(trace)]
    # L68 — les traits de toutes les cotes (posés avant tout texte, jamais déplacés) : la valeur d'une cote ne se pose
    # pas sur le trait d'une AUTRE (« 0,08 m » barré par le trait vertical de « 4,07 m »).
    traces = {cote: (_cote_horizontale(m['depart'][0], m['arrivee'][0], m['depart'][1], vers_feuille) if cote in 'EO'
                     else _cote_verticale(m['depart'][1], m['arrivee'][1], m['depart'][0], vers_feuille))
              for cote, m in distances.items()}
    traits = {cote: _traits_de_cote(trace) for cote, trace in traces.items()}
    traits[None] = [b for trace in des_zones for b in _traits_de_cote(trace)]
    for cote, mesure in distances.items():
        (x0, y0), (x1, y1) = mesure['depart'], mesure['arrivee']
        trace = traces[cote]
        autres = [t for autre, segments in traits.items() if autre != cote for t in segments]
        # ACAL1712 — la lettre se pose au bout de SA cote (côté rive), décalée
        # vers l'extérieur, et reste dans la feuille : quatre cotes nulles au même
        # sommet ne s'empilent plus au coin haut-gauche (x = −2 mesuré).
        bout = vers_feuille((x1, y1))
        dx, dy = _DECALAGE_LETTRE[cote]
        lx, ly = bout[0] + dx, bout[1] + dy
        # ACAL1935 — la lettre se pose HORS de la boîte du texte de la cote (largeur ≈ 0,6 × corps par
        # caractère) : une cote courte n'a plus sa valeur sous la lettre E / O, ni sa lettre N / S sur la valeur.
        a, b = vers_feuille((x0, y0)), vers_feuille((x1, y1))
        demi = 0.6 * 3.2 * len(texte_de_longueur(abs((x1 - x0) if cote in 'EO' else (y1 - y0)))) / 2.0
        trace, centre_valeur = _valeur_courte_dans_le_contour(trace, cote, a, b, demi)
        if cote in 'EO':
            milieu = centre_valeur
            # Les deux lettres E et O se posent À DROITE de leur valeur : le bord gauche de la feuille est
            # déjà pris par les cotes verticales tournées.
            lx = max(lx, milieu + demi + 1.0) if dx >= 0 else milieu + demi + 1.0
            if cote == 'O' and milieu < b[0]:  # ACAL1935 — valeur posée dehors : la lettre aussi, à sa gauche
                lx = milieu - demi - 1.0 - 0.6 * 3.2
            # Lot 11 — la lettre ne passe jamais dans la colonne de légende : si, à droite de la valeur, elle
            # dépasse le cadre du dessin, elle se pose À GAUCHE de la valeur (règle fixe, pas selon le toit).
            largeur_lettre = 0.6 * 3.2
            if lx + largeur_lettre > CADRE_DESSIN_MM[2]:
                lx = milieu - demi - 1.0 - largeur_lettre
        else:
            milieu = centre_valeur
            ly = min(ly, milieu - demi - 1.0) if dy < 0 else max(ly, milieu + demi + 1.0 + 3.2)
        lx = min(max(lx, 1.0), FORMAT_A4_MM[0] - 4.0)
        ly = min(max(ly, 4.0), FORMAT_A4_MM[1] - 1.0)
        obstacles = list(numeros) + posees
        if cote in 'EO':
            trace, lx, ly = _cote_hors_des_numeros(trace, lx, ly, milieu, demi, obstacles, fixes + autres, modules,
                                                   autres)
        else:
            trace, lx, ly = _cote_verticale_hors_des_numeros(trace, lx, ly, obstacles, fixes + autres, modules, autres)
        traits[cote] = _traits_de_cote(trace)  # Lot 69 — y compris le trait de rappel d'une valeur sortie du cadre
        groupe = ecarter_du_cadre(
            '<g data-cote="%s">%s<text x="%s" y="%s" font-size="3.2" font-weight="bold" fill="%s">%s'
            '</text></g>' % (cote, trace, _n(lx), _n(ly), NOIR, cote), CADRE_DESSIN_MM,
            lambda boite: 1.0 <= boite[0] and boite[2] <= COLONNE_X_MM - 1.0 and 0.0 <= boite[1]
            and boite[3] <= FORMAT_A4_MM[1] and _libre(boite, obstacles, fixes + autres, modules))
        # Lot 69 (D6) — sans place libre à la taille normale : la lettre passe dans la marge de la feuille ; ACAL2162,
        # la valeur aussi, avec son trait de rappel (lue dans la seule légende quand la marge est pleine elle aussi).
        posees += [b for b in _boites_des_textes(trace)] + [_boite_de_texte(lx, ly, 3.2, 1)]
        reporte = reporter_hors_du_cadre(
            groupe, CADRE_DESSIN_MM, cote,
            lambda boite: 1.0 <= boite[0] and boite[2] <= COLONNE_X_MM - 1.0 and 0.0 <= boite[1]
            and boite[3] <= FORMAT_A4_MM[1])
        morceau = _relier_le_rappel(_valeur_dans_la_marge(
            reporte, groupe, cote, obstacles, fixes + autres + traits[cote], modules))
        # P102-22 — ET là où ils FINISSENT (après l'écartement du cadre) : la cote suivante s'écrivait sur la valeur
        # que le cadre avait fait descendre.
        posees += [_boite_du_texte(dict(re.findall(r'([\w-]+)="([^"]*)"', m.group(1))), m.group(2))
                   for m in re.finditer(r'<text ([^>]*)>([^<]*)</text>', morceau)]
        morceaux[cote] = morceau
    return _valeurs_reliees_a_leur_cote(morceaux, des_zones, numeros, fixes, modules) + des_zones


#: ACAL2172 — la légende écrit le sens en toutes lettres ; le dessin garde la lettre.
SENS_EN_TOUTES_LETTRES = {'N': 'Nord', 'S': 'Sud', 'E': 'Est', 'O': 'Ouest'}


def _lignes_de_mesures(distances, motif, zones):
    lignes = [(None, MENTION_PROJECTION)]
    if motif:
        lignes.append((None, motif))
    lignes += [(None, '%s : %s' % (SENS_EN_TOUTES_LETTRES.get(cote, cote), texte_de_longueur(m['distance'])))
               for cote, m in distances.items()]
    for zone in zones:
        # P97-03 — ni le nom d'atelier ni « interdite » sur la feuille remise.
        texte = 'Zone laissée libre : %s × %s' % (
            texte_de_longueur(zone['largeur_m']),
            texte_de_longueur(zone['hauteur_m']))
        if zone['recouvre']:
            texte += ' — recouvre un module'
        elif zone['distance_m'] is not None:
            texte += ' — à %s du module le plus proche' % texte_de_longueur(
                zone['distance_m'])
        lignes.append((None, texte))
    return lignes


#: P102-20 — au-delà, la colonne A4 déborderait : le reste est compté, pas tu.
_OBSTACLES_COTES_MAXI = 5


def _cotes_des_obstacles(pan, obstacles):
    """P102-20 — chaque obstacle du pan : son emprise et ses distances aux
    bords, mesurées comme celles des modules (``_distances_aux_rives``)."""
    lignes = []
    for obstacle in obstacles[:_OBSTACLES_COTES_MAXI]:
        distances, _motif = _distances_aux_rives(
            pan, [{'coins': _coins_d_obstacle(obstacle)}])
        texte = '%s %s' % (NOMS_D_OBSTACLES.get(obstacle.get('type'), 'Obstacle'),
                           _cotes_d_obstacle(obstacle))
        if obstacle.get('provenance') not in ('RELEVE', 'MESURE', ''):
            texte += ', à confirmer'
        if not all(point_dans_polygone(coin, pan['points'])
                   for coin in _coins_d_obstacle(obstacle)):
            # Un coin de son emprise hors du pan : le rayon tiré vers une rive toucherait
            # la rive d'en face, et la feuille imprimerait une fausse cote. L'emprise est un
            # rectangle : un obstacle rond peut y être sans dépasser, d'où « au ras ».
            texte += ' ; au ras du bord du pan ou au-delà, non coté'
        elif distances:
            texte += ' ; aux bords : ' + ', '.join(
                '%s %s' % (cote, texte_de_longueur(m['distance']))
                for cote, m in distances.items())
        lignes.append((None, ' ; '.join(t for t in (texte, _texte_de_degagement(obstacle)) if t)))
    reste = len(obstacles) - _OBSTACLES_COTES_MAXI
    if reste > 0:
        lignes.append((None, 'Autres obstacles non cotés ici : %d' % reste))
    return lignes


NOTE_ARRONDI_PAR_PAN = ("Arrondi par pan : la somme peut dépasser la "
                        "commande du projet")


def _encart_fixation(lignes_du_pan):
    """ACAL592 — l'encart « Fixation de ce pan » : ``[(None, texte)]``, ou
    ``[]`` (sans nomenclature, la feuille ne dit rien de plus). Une quantité
    ``None`` imprime son ``manquant``, jamais un 0."""
    from .fixation import UNITE_A_L_UNITE, _fr

    if not lignes_du_pan:
        return []
    sortie = [(None, 'Fixation de ce pan')]
    for ligne in lignes_du_pan:
        if ligne['quantite'] is None:
            sortie.append((None, '%s : %s' % (ligne['composant'],
                                              ligne['manquant'])))
        else:
            sortie.append((None, '%s : %s %s' % (
                ligne['composant'], _fr(ligne['quantite']), ligne['unite'])))
    if any(str(ligne['unite']).strip().lower() == UNITE_A_L_UNITE
           for ligne in lignes_du_pan):
        sortie.append((None, NOTE_ARRONDI_PAR_PAN))
    return sortie


# ── ACAL1065 — les repères de chantier saisis, sur la feuille de leur pan ──

MENTION_REPERES = ("Repères saisis par l'équipe d'étude — rayon saisi, "
                   "non calculé")
#: Par type de repère : (nom en clair, forme du symbole).
SYMBOLES_DE_REPERE = {
    'ancre_antichute': ('ancre antichute', 'triangle'),
    'acces': ('accès', 'carré'),
    'passage_cable': ('passage de câble', 'losange'),
    'autre': ('autre repère', 'rond'),
}


def _reperes_locaux(roof_layout):
    """Les repères de chantier du document, en mètres dans le repère de la
    planche ; ``rayon_m`` vaut ``None`` quand il n'est pas saisi."""
    from .planche import _projection

    projection = _projection(roof_layout)
    brut = (roof_layout or {}).get('reperesChantier')
    sortie = []
    for repere in brut if projection and isinstance(brut, list) else ():
        point = repere.get('point') if isinstance(repere, dict) else None
        if not (isinstance(point, (list, tuple)) and len(point) == 2):
            continue
        rayon = repere.get('rayonM')
        sortie.append({
            'type': repere.get('type') if repere.get('type')
            in SYMBOLES_DE_REPERE else 'autre',
            'texte': str(repere.get('texte') or '').strip(),
            'rayon_m': float(rayon) if isinstance(rayon, (int, float))
            and not isinstance(rayon, bool) and rayon > 0 else None,
            'point': projection.vers_local(point[1], point[0])})
    return sortie


def _etendue_avec_reperes(etendue, reperes):
    """L'étendue de la feuille, élargie pour que chaque cercle saisi tienne."""
    x0, y0, x1, y1 = etendue
    for repere in reperes:
        x, y = repere['point']
        marge = repere['rayon_m'] or 0.0
        x0, y0 = min(x0, x - marge), min(y0, y - marge)
        x1, y1 = max(x1, x + marge), max(y1, y + marge)
    return (x0, y0, x1, y1)


def _symbole_de_repere(forme, x, y):
    demi = 1.6
    if forme == 'triangle':
        coins = ((x, y - demi), (x + demi, y + demi), (x - demi, y + demi))
    elif forme == 'carré':
        coins = ((x - demi, y - demi), (x + demi, y - demi),
                 (x + demi, y + demi), (x - demi, y + demi))
    elif forme == 'losange':
        coins = ((x, y - demi), (x + demi, y), (x, y + demi), (x - demi, y))
    else:
        return ('<circle cx="%s" cy="%s" r="%s" fill="%s" stroke="%s" '
                'stroke-width="0.3" />' % (_n(x), _n(y), _n(demi), ORANGE,
                                           NOIR))
    return ('<polygon points="%s" fill="%s" stroke="%s" stroke-width="0.3" />'
            % (' '.join('%s,%s' % (_n(a), _n(b)) for a, b in coins),
               ORANGE, NOIR))


def _reperes_de_chantier(reperes, vers_feuille, echelle):
    """Le symbole, le texte et le cercle de chaque repère de cette feuille.

    Le rayon se dessine avec ``echelle`` : la MÊME transformation que les
    modules. Sans rayon saisi, aucun cercle (jamais un rayon par défaut)."""
    morceaux = []
    for repere in reperes:
        x, y = vers_feuille(repere['point'])
        if repere['rayon_m']:
            morceaux.append(
                '<circle cx="%s" cy="%s" r="%s" fill="none" stroke="%s" '
                'stroke-width="0.3" stroke-dasharray="1.5 1" />'
                % (_n(x), _n(y), _n(repere['rayon_m'] * echelle), ORANGE))
        morceaux.append(_symbole_de_repere(
            SYMBOLES_DE_REPERE[repere['type']][1], x, y))
        for rang, ligne in enumerate(textwrap.wrap(repere['texte'], 40)):
            morceaux.append(
                '<text x="%s" y="%s" font-size="3" fill="%s">%s</text>'
                % (_n(x + 3.0), _n(y + 1.0 + 3.4 * rang), NOIR, escape(ligne)))
    return morceaux


def _legende_des_reperes(reperes, hors_pan):
    """``[(None, texte)]`` : la mention, un symbole par type présent, et les
    repères hors de tout pan (sur la dernière feuille seulement)."""
    if not (reperes or hors_pan):
        return []
    lignes = [(None, MENTION_REPERES)]
    for type_ in SYMBOLES_DE_REPERE:
        if any(r['type'] == type_ for r in list(reperes) + list(hors_pan)):
            nom, forme = SYMBOLES_DE_REPERE[type_]
            lignes.append((None, '%s : %s' % (forme.capitalize(), nom)))
    for repere in hors_pan:
        lignes.append((None, 'Repère hors pan : %s' % (
            repere['texte'] or SYMBOLES_DE_REPERE[repere['type']][0])))
    return lignes


def _repartition_des_reperes(reperes, pans):
    """``({pan: [repères]}, hors_pan)`` — un repère va sur le pan (garni) qui
    le contient ; sinon il est « hors pan »."""
    par_pan, hors_pan = {}, []
    for repere in reperes:
        for pan in pans:
            if pan['modules'] and point_dans_polygone(repere['point'],
                                                      pan['points']):
                par_pan.setdefault(pan['repere'], []).append(repere)
                break
        else:
            hors_pan.append(repere)
    return par_pan, hors_pan


def _pied_a4(texte):
    lignes = str(texte or '').split('\n')
    return [('<text x="%s" y="%s" font-size="3" fill="%s">%s</text>'
             % (_n(10.0), _n(FORMAT_A4_MM[1] - 4.0 - 3.6 * rang),
                GRIS_TEXTE, escape(ligne)))
            for rang, ligne in enumerate(lignes) if texte]


def _obstacle_du_pan(obstacle, pan, pans):
    """D-ACAL-317 — le pan qui contient son centre ; centre hors de tout pan : le pan qui l'a déclaré."""
    centre = (obstacle['x'] + obstacle['largeur'] / 2.0, obstacle['y'] + obstacle['hauteur'] / 2.0)
    contenants = [p['repere'] for p in pans if point_dans_polygone(centre, p['points'])]
    return pan['repere'] in (contenants or [obstacle.get('pan')])


def _feuille_de_pan(pan, modules, entrees, pans, pied, zones=(),
                    fixation=None, reperes=(), hors_pan=(), obstacles=()):
    """Le SVG A4 d'UN pan posé."""
    from .documents.plan_cablage import LEGENDE_SENS

    modules_du_pan = [m for m in modules if m['pan'] == pan['repere']]
    chaines = _chaines_du_pan(modules_du_pan, modules, entrees, pans)
    cotes_de_zones = _cotes_des_zones(pan, modules_du_pan, zones)
    distances, motif = _distances_aux_rives(pan, modules_du_pan)
    vers_feuille, echelle = _transformation(
        _etendue_avec_reperes(
            _etendue_du_pan(pan, modules_du_pan, cotes_de_zones), reperes),
        CADRE_DESSIN_MM[:2] + (CADRE_DESSIN_MM[2] - CADRE_DESSIN_MM[0], CADRE_DESSIN_MM[3] - CADRE_DESSIN_MM[1]))
    nom = _libelle_de_pan(pan)
    titre = '%s — plan de pose' % (
        nom if nom.lower().startswith('pan') else 'Pan %s' % nom)
    corps = [
        '<title>%s</title>' % escape(titre),
        '<rect x="0" y="0" width="%s" height="%s" fill="#ffffff" />'
        % (_n(FORMAT_A4_MM[0]), _n(FORMAT_A4_MM[1])),
        '<text x="10" y="14" font-size="6" font-weight="bold" fill="%s">%s'
        '</text>' % (NOIR, escape(titre)),
        _polygone(pan['points'], vers_feuille, contour=NOIR,
                  remplissage=GRIS_PAN, trait=TRAIT_PAN),
    ]
    # P96-12 — les obstacles du pan, dessinés et nommés comme sur l'A3.
    obstacles_du_pan = [o for o in obstacles if _obstacle_du_pan(o, pan, pans)]
    for obstacle in obstacles_du_pan:
        corps.append(_dessin_d_obstacle(obstacle, vers_feuille,
                                        contour=NOIR, remplissage='#ffffff'))
    positions = _positions_des_numeros(modules_du_pan, chaines, vers_feuille)
    serrees = _poses_serrees(modules_du_pan, vers_feuille, positions)  # G1
    corps += [_forme_du_module(m, vers_feuille) for m in modules_du_pan]
    contour = [vers_feuille(p) for p in pan['points']]
    # ACAL2162 — le titre de la page est une zone réservée : aucune valeur ni lettre de cote n'y est posée.
    reserve = [_boite_de_texte(10.0, 14.0, 6.0, len(titre) + 2)]
    noms, boites_des_noms = _noms_des_obstacles(
        obstacles_du_pan, vers_feuille, [[vers_feuille(c) for c in m['coins']] for m in modules_du_pan if m['coins']],
        reserve)
    corps += noms  # après les modules : jamais recouverts
    reserve += boites_des_noms  # aucune valeur de cote sur un nom d'obstacle
    corps += _cotes_dessinees(distances, cotes_de_zones, vers_feuille,
                              _numeros_de_modules(modules_du_pan, vers_feuille, positions, serrees) + reserve,
                              list(zip(contour, contour[1:] + contour[:1])),
                              [[vers_feuille(c) for c in m['coins']] for m in modules_du_pan if m['coins']]
                              + [[vers_feuille(c) for c in _coins_d_obstacle(o)] for o in obstacles_du_pan])
    for chaine in chaines:
        corps += _reperes_de_chaine(chaine, vers_feuille, serrees)
    # ACAL1719 — les numéros APRÈS les flèches (et leur fond) : aucune flèche, la leur ou celle d'une autre chaîne,
    # ne peut cacher un numéro de module.
    corps += [_numero_du_module(m, vers_feuille, positions.get(id(m)), serrees.get(id(m))) for m in modules_du_pan]
    corps += _reperes_de_chantier(reperes, vers_feuille, echelle)
    lignes = _colonne_de_legende(chaines, not entrees)
    if any(len(chaine['modules']) > 1
           or (not chaine.get('seul') and any(chaine['bouts']))
           for chaine in chaines):
        lignes.append((None, LEGENDE_SENS))
    lignes += _lignes_de_mesures(distances, motif, cotes_de_zones)
    lignes += _cotes_des_obstacles(pan, obstacles_du_pan)
    # P96-17/25 — les repères sont stables (panneau n°N) : une suite à trous,
    # ou répétée d'un pan à l'autre, est annoncée.
    numeros = sorted(_numero(m) for m in modules_du_pan)
    if numeros and (numeros != sorted(str(i + 1) for i in range(len(numeros)))
                    or sum(1 for p in pans if p['modules']) > 1):
        lignes.append((None, '%d panneau%s ; repères propres à ce pan'
                       % (len(numeros), 'x' if len(numeros) > 1 else '')))
    lignes += _encart_fixation(fixation)
    lignes += _legende_des_reperes(reperes, hors_pan)
    _verifier_absence_d_argent('\n'.join(t for _c, t in lignes))
    legende, _y = _legende_a4(lignes, COLONNE_X_MM, 28.0)
    corps += legende
    corps.append(_fleche_nord_svg(FORMAT_A4_MM[0] - 16.0, 150.0))
    corps.append(_barre_echelle_svg(COLONNE_X_MM, 182.0, echelle))
    corps += _pied_a4(pied)
    largeur, hauteur = FORMAT_A4_MM
    return ('<svg xmlns="http://www.w3.org/2000/svg" version="1.1" '
            'width="%smm" height="%smm" viewBox="0 0 %s %s">%s</svg>'
            % (_n(largeur), _n(hauteur), _n(largeur), _n(hauteur),
               '\n'.join(corps)))


def _svgs_de_pans(roof_layout, affectation, *, pied='', fixation=None, calepinage=None):
    """Les SVG A4, un par pan qui porte un module (liste vide sinon)."""
    from .planche import geometrie_de_planche

    try:
        geometrie = annoter_degagements(calepinage, geometrie_de_planche(roof_layout))
    except PlancheRefusee:
        return []
    pans = geometrie.get('pans') or []
    if not any(pan['modules'] for pan in pans):
        return []
    modules, entrees = _plan_des_chaines(roof_layout, affectation)
    garnis = [pan for pan in pans if pan['modules']]
    par_pan, hors_pan = _repartition_des_reperes(
        _reperes_locaux(roof_layout), pans)
    return [_feuille_de_pan(pan, modules, entrees, pans, pied,
                            geometrie.get('zones_interdites') or (),
                            (fixation or {}).get(pan['repere']),
                            par_pan.get(pan['repere'], ()),
                            hors_pan if pan is garnis[-1] else (),
                            geometrie.get('obstacles') or ())
            for pan in garnis]


def feuilles_de_pans(calepinage, *, moment=None):
    """``(style, pages)`` à passer à ``html_de_planche`` : les règles de page
    A4 et les feuilles de pan, ``('', '')`` quand aucun pan ne porte de
    module. L'affectation est celle du résultat SERVI, jamais recalculée."""
    from .. import selectors

    servi = selectors.resultat_servi(calepinage)
    electrique = (servi or {}).get('electrique') \
        if isinstance(servi, dict) else None
    affectation = list((electrique or {}).get('affectation') or [])
    from .fixation import fixation_par_pan

    pied = pied_du_calepinage(calepinage, moment=moment)
    svgs = _svgs_de_pans(getattr(calepinage, 'roof_layout', None),
                         affectation, pied=pied,
                         fixation=fixation_par_pan(calepinage), calepinage=calepinage)
    if not svgs:
        return '', ''
    return STYLE_FEUILLE_PAN, ''.join(
        '<div class="feuille-pan">%s</div>' % svg for svg in svgs)
