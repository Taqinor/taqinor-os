"""ACAL1726 — la planche A3 « Plan de pose » teinte chaque module par sa chaîne.

La planche peignait tous les modules posés en vert fixe, alors que l'écran, le
plan de câblage et les feuilles de pan colorent par chaîne. Ce module reprend
LA table publiée (``electrique.affectation[]``, sa couleur est
``couleur_de_chaine(numéro)`` : source unique, ``core/electrique``) via
``documents/plan_cablage._plan_de_cablage`` — jamais une seconde partition.

* un module raccordé : trait de la teinte de sa chaîne, fond de la même
  teinte éclaircie ; la légende dit « Chaîne N — n modules » ;
* un module non raccordé : teinte neutre (``COULEUR_NON_AFFECTE``), pointillé
  fin, et la légende le dit ;
* aucune chaîne publiée : la géométrie est rendue telle quelle (vert d'avant).

Aucun chiffre n'est ajouté : seulement des couleurs et le compte de modules
déjà publié par l'affectation.
"""
from __future__ import annotations

import re

from .chaines import COULEUR_NON_AFFECTE

#: Fond d'un module non raccordé, et son pointillé : distincts du gris d'un
#: module existant (``#9e9e9e`` / ``1 0.6``).
FOND_NON_RACCORDE = '#f5f5f5'
TIRETS_NON_RACCORDE = '0.5 0.5'
LIBELLE_NON_RACCORDE = 'Module non raccordé à une chaîne'

#: Part de la teinte de chaîne gardée dans le fond (le reste est du blanc).
_PART_TEINTE_FOND = 0.25


def _fond_clair(couleur):
    """``'rgb(36, 130, 214)'`` -> la même teinte mêlée de blanc."""
    composantes = [int(v) for v in re.findall(r'\d+', couleur)[:3]]
    if len(composantes) != 3:
        return FOND_NON_RACCORDE
    return 'rgb(%d, %d, %d)' % tuple(
        round(255 - (255 - v) * _PART_TEINTE_FOND) for v in composantes)


def affectation_servie(resultat):
    """La table ``electrique.affectation[]`` du résultat servi (``None`` si absente)."""
    electrique = resultat.get('electrique') if isinstance(resultat, dict) else None
    return electrique.get('affectation') if isinstance(electrique, dict) else None


def teinter_geometrie(calepinage, contenu, affectation):
    """La géométrie de planche du calepinage. Pour le plan de pose AVEC chaînes
    publiées, chaque pan porte en plus ``chaines_modules`` (parallèle à
    ``pan['modules']`` : ``(chaine | None, couleur | None)``) et la géométrie
    ``legende_chaines``. Sans chaîne publiée, ou si les modules dessinés ne se
    recoupent pas avec l'affectation : la géométrie d'avant, inchangée."""
    from .documents.plan_cablage import PlanCablageRefuse, _plan_de_cablage
    from .planche import CONTENU_POSE, PlancheRefusee, geometrie_de_planche

    roof_layout = getattr(calepinage, 'roof_layout', None)
    geometrie = geometrie_de_planche(roof_layout)
    if contenu != CONTENU_POSE or not affectation:
        return geometrie
    try:
        plan = _plan_de_cablage(roof_layout, affectation)
    except (PlanCablageRefuse, PlancheRefusee):
        return geometrie
    pans = geometrie.get('pans') or ()
    modules = plan['modules']
    if sum(len(pan['modules']) for pan in pans) != len(modules):
        return geometrie
    teintes, debut = [], 0
    for pan in pans:
        fin = debut + len(pan['modules'])
        teintes.append([(m['chaine'], m['couleur']) for m in modules[debut:fin]])
        debut = fin
    return dict(
        geometrie,
        pans=[dict(pan, chaines_modules=pan_teintes)
              for pan, pan_teintes in zip(pans, teintes)],
        legende_chaines={
            'chaines': [(e.get('chaine_affichee', e['chaine']), e['couleur'], e['modules'])
                        for e in plan['legende']],
            'non_raccordes': sum(1 for m in modules if m['chaine'] is None),
        })


def teinte_du_module(pan, rang, teinte_existant, teinte_neuve):
    """Les arguments de ``_polygone`` (``contour``, ``remplissage``, ``tirets``)
    du module ``rang`` du pan : sa teinte de chaîne si le pan est teinté (jamais
    pour un module existant), sinon le dessin d'avant (``teinte_existant`` pour un
    pan existant, ``teinte_neuve`` sinon)."""
    existant = pan.get('existant') is True
    defaut = teinte_existant if existant else teinte_neuve
    teintes = pan.get('chaines_modules')
    if existant or not teintes or rang >= len(teintes):
        contour, fond, tirets = defaut
    else:
        chaine, couleur = teintes[rang]
        if chaine is None or not couleur:
            contour, fond, tirets = COULEUR_NON_AFFECTE, FOND_NON_RACCORDE, TIRETS_NON_RACCORDE
        else:
            contour, fond, tirets = couleur, _fond_clair(couleur), ''
    return {'contour': contour, 'remplissage': fond, 'tirets': tirets}


def entrees_de_legende(geometrie, teinte_neuve, au_centre, libelle_sans_pose):
    """Les entrées de légende des modules neufs ``(contour, fond, libelle[, tirets])`` :
    le vert d'avant (``teinte_neuve``, « Module posé » ou ``libelle_sans_pose``) sans
    chaînes publiées ; sinon une entrée par chaîne, les modules non raccordés, et le
    vert encore si des modules sont figurés par leur centre (``au_centre``)."""
    legende = geometrie.get('legende_chaines')
    neuf = (*teinte_neuve, libelle_sans_pose if au_centre else 'Module posé')
    if not legende:
        return [neuf]
    entrees = []
    for chaine, couleur, nombre in legende['chaines']:
        entrees.append((couleur, _fond_clair(couleur), 'Chaîne %s — %d module%s'
                        % (chaine, nombre, '' if nombre < 2 else 's')))
    if legende['non_raccordes']:
        entrees.append((COULEUR_NON_AFFECTE, FOND_NON_RACCORDE,
                        '%s — %d' % (LIBELLE_NON_RACCORDE, legende['non_raccordes']),
                        TIRETS_NON_RACCORDE))
    return entrees + [neuf] if au_centre else entrees


#: Lot 69 (D6) — l'écart minimal, en mm, entre un texte de cote (valeur ou lettre d'orientation) et le cadre du dessin.
ECART_CADRE_MM = 3.0


def _boite_du_texte(attrs, texte):
    """La boîte ``(x0, y0, x1, y1)`` d'un ``<text>`` : largeur ≈ 0,6 × le corps par caractère, ancre et rotation de −90°
    comprises."""
    corps = float(attrs.get('font-size', 3.2))
    x, y = float(attrs['x']), float(attrs['y'])
    largeur = 0.6 * corps * len(texte)
    debut = {'start': 0.0, 'middle': -largeur / 2.0, 'end': -largeur}[attrs.get('text-anchor', 'start')]
    if 'rotate(-90' in attrs.get('transform', ''):
        return (x - corps, y - debut - largeur, x, y - debut)
    return (x + debut, y - corps, x + debut + largeur, y)


def _decalages_hors_du_cadre(boite, cadre, ecart):
    """Les décalages ``(dx, dy)`` qui mettent ``boite`` à ``ecart`` mm au moins de chaque trait du ``cadre``, le plus
    court d'abord : le texte s'écarte du côté de son centre, puis de l'autre. ``[]`` quand il est déjà à l'écart."""
    x0, y0, x1, y1 = boite
    fx0, fy0, fx1, fy1 = cadre
    par_axe = {0: [0.0], 1: [0.0]}
    verticaux = y1 > fy0 - ecart and y0 < fy1 + ecart  # à la hauteur des traits verticaux
    horizontaux = x1 > fx0 - ecart and x0 < fx1 + ecart  # à l'aplomb des traits horizontaux
    for axe, actif, bords, (b0, b1) in ((0, verticaux, (fx0, fx1), (x0, x1)), (1, horizontaux, (fy0, fy1), (y0, y1))):
        for bord in bords if actif else ():
            if b0 < bord + ecart and b1 > bord - ecart:
                sorties = sorted((bord - ecart - b1, bord + ecart - b0), key=abs)
                if (b0 + b1) / 2.0 >= bord:
                    sorties = sorted(sorties, key=lambda v: -v)
                par_axe[axe] = sorties
    options = [(dx, dy) for dx in par_axe[0] for dy in par_axe[1] if dx or dy]
    return sorted(options, key=lambda d: abs(d[0]) + abs(d[1]))


def _se_recoupent(a, b):
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]


def ecarter_du_cadre(trace, cadre, libre, ecart=ECART_CADRE_MM):
    """Lot 69 (D6) — chaque ``<text>`` de ``trace`` (une cote, ou une lettre d'orientation) est poussé hors de la bande
    de ``ecart`` mm de part et d'autre du ``cadre`` ``(x0, y0, x1, y1)`` : ni la lettre « O » ni « 2,66 m » ne
    reposent plus sur le trait. ``libre(boite)`` dit si une boîte ne recoupe ni module, ni numéro, ni trait ; un texte
    qui ne trouve aucune pose libre garde la sienne. Seule la position change, jamais la valeur écrite."""
    textes = list(re.finditer(r'<text ([^>]*)>([^<]*)</text>', trace))
    boites = [_boite_du_texte(dict(re.findall(r'([\w-]+)="([^"]*)"', m.group(1))), m.group(2)) for m in textes]
    remplacements = {}
    for rang, m in enumerate(textes):
        autres = [b for i, b in enumerate(boites) if i != rang]
        for dx, dy in _decalages_hors_du_cadre(boites[rang], cadre, ecart):
            neuve = (boites[rang][0] + dx, boites[rang][1] + dy, boites[rang][2] + dx, boites[rang][3] + dy)
            if libre(neuve) and not any(_se_recoupent(neuve, b) for b in autres):
                boites[rang] = neuve
                corps = re.sub(r'\bx="([^"]*)"', lambda v: 'x="%s"' % round(float(v.group(1)) + dx, 3), m.group(1), 1)
                corps = re.sub(r'\by="([^"]*)"', lambda v: 'y="%s"' % round(float(v.group(1)) + dy, 3), corps, 1)
                corps = re.sub(r'rotate\(-90 ([^ ]*) ([^)]*)\)',
                               lambda v: 'rotate(-90 %s %s)' % (round(float(v.group(1)) + dx, 3),
                                                                round(float(v.group(2)) + dy, 3)), corps, 1)
                remplacements[m.start()] = (m.end(), '<text %s>%s</text>' % (corps, m.group(2)))
                break
    for debut in sorted(remplacements, reverse=True):
        fin, neuf = remplacements[debut]
        trace = trace[:debut] + neuf + trace[fin:]
    return trace


def _croise_le_cadre(boite, cadre):
    """Vrai si ``boite`` recoupe un des quatre traits du ``cadre`` (elle touche le cadre sans être tout entière dedans
    ni tout entière dehors)."""
    if not _se_recoupent(boite, cadre):
        return False
    return not (boite[0] > cadre[0] and boite[2] < cadre[2] and boite[1] > cadre[1] and boite[3] < cadre[3])


def _poses_de_lettre_dans_la_marge(boite, cote, cadre, ecart):
    """Les boîtes de la lettre ``cote`` posées HORS du cadre, dans la marge de la feuille du même côté, la plus proche
    de la position d'origine d'abord (glissement le long du côté par pas de 4 mm)."""
    largeur, hauteur = boite[2] - boite[0], boite[3] - boite[1]
    for pas in (0.0, 4.0, -4.0, 8.0, -8.0, 12.0, -12.0, 16.0, -16.0, 24.0, -24.0):
        if cote in 'EO':
            x = cadre[2] + ecart if cote == 'E' else cadre[0] - ecart - largeur
            y = min(max(boite[1] + pas, cadre[1]), cadre[3] - hauteur)
        else:
            y = cadre[1] - ecart - hauteur if cote == 'N' else cadre[3] + ecart
            x = min(max(boite[0] + pas, cadre[0]), cadre[2] - largeur)
        yield (x, y, x + largeur, y + hauteur)


def reporter_hors_du_cadre(trace, cadre, cote, libre, ecart=ECART_CADRE_MM):
    """Lot 69 (D6) — ce que ``ecarter_du_cadre`` n'a pu écarter : un texte qui recoupe encore un trait du ``cadre``.
    La lettre d'orientation passe HORS du cadre, dans la marge de la feuille du même côté ; la valeur d'une cote sans
    place n'est pas dessinée sur le trait : elle reste lue dans la légende des mesures (« N : 0,50 m »). Seule la
    position change, jamais la valeur écrite ailleurs."""
    textes = list(re.finditer(r'<text ([^>]*)>([^<]*)</text>', trace))
    for m in reversed(textes):
        attrs = dict(re.findall(r'([\w-]+)="([^"]*)"', m.group(1)))
        boite = _boite_du_texte(attrs, m.group(2))
        if not _croise_le_cadre(boite, cadre):
            continue
        neuf = ''
        if m.group(2) == cote and len(m.group(2)) == 1:
            pose = next((p for p in _poses_de_lettre_dans_la_marge(boite, cote, cadre, ecart) if libre(p)), None)
            if pose is None:
                pose = next(_poses_de_lettre_dans_la_marge(boite, cote, cadre, ecart))
            corps = re.sub(r'\bx="([^"]*)"', 'x="%s"' % round(pose[0], 3), m.group(1), 1)
            corps = re.sub(r'\by="([^"]*)"', 'y="%s"' % round(pose[3], 3), corps, 1)
            neuf = '<text %s>%s</text>' % (corps, m.group(2))
        trace = trace[:m.start()] + neuf + trace[m.end():]
    return trace
