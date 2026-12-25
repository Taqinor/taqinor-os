"""Mentions écrites de la planche « Plan de pose » (voisin de ``planche.py``).

Les versants d'une pose est-ouest (R92-14), lus comme le devis et mis en mots,
l'orientation d'un pan, et la date d'émission du pied de planche (R92-10).
"""
from __future__ import annotations

import math
from xml.sax.saxutils import escape

from core.calepinage.geometrie import point_dans_polygone
from core.calepinage.pans_poses import lire_pans, orientation_du_pan

from .valeurs import nombre

#: R92-14 — les huit points cardinaux, en mots, depuis le nord (sens horaire).
_POINTS_CARDINAUX = ('Nord', 'Nord-Est', 'Est', 'Sud-Est', 'Sud', 'Sud-Ouest',
                     'Ouest', 'Nord-Ouest')


def _versants_est_ouest(roof_layout, zone):
    """R92-14 — les versants d'une pose est-ouest, lus comme le devis.

    ``[{'nom', 'modules', 'kwc'}]``. Le compte et les kWc viennent des faces
    DÉCLARÉES sur les panneaux (``orientation_du_pan``) et du kWc du pan
    (``lire_pans``). Sans face déclarée, ``modules`` et ``kwc`` valent ``None``
    (aucun partage supposé n'est imprimé).
    """
    faces = orientation_du_pan(zone).get('faces') or ()
    if not faces:
        return []
    seul = dict(roof_layout, zones=[zone], poseSurfaces=[])
    lus = lire_pans(seul)
    kwc = lus[0]['kwc'] if lus else None
    versants = []
    for face in faces:
        connu = not face['hypothese']
        versants.append({
            'nom': _POINTS_CARDINAUX[int((face['azimut_deg'] + 22.5) // 45) % 8],
            'modules': face['modules'] if connu else None,
            'kwc': kwc * face['part'] if connu and kwc else None,
        })
    return versants


def _texte_d_un_versant(versant):
    """« versant Est : 8 panneaux, 4,4 kWc » — les absences OMISES."""
    chiffres = []
    if versant.get('modules'):
        chiffres.append('%d panneau%s' % (versant['modules'],
                                          'x' if versant['modules'] > 1 else ''))
    if versant.get('kwc'):
        chiffres.append('%s kWc' % ('%.2f' % versant['kwc'])
                        .rstrip('0').rstrip('.').replace('.', ','))
    if not chiffres:
        return 'versant %s' % versant['nom']
    return 'versant %s : %s' % (versant['nom'], ', '.join(chiffres))


def _degres(valeur):
    """« 180° » / « 15,5° » — jamais un entier forcé sur une mesure décimale."""
    nombre = float(valeur)
    if abs(nombre - round(nombre)) < 0.05:
        return '%d°' % int(round(nombre))
    return ('%.1f' % nombre).replace('.', ',') + '°'


def _texte_d_orientation(pan):
    """« Pan Sud — azimut 180° · inclinaison 15° », les absences OMISES.

    Un pan dont l'azimut n'est pas connu n'affiche PAS « 0° » : il n'affiche
    pas d'azimut. Le zéro d'une mesure absente est un mensonge lisible.
    """
    mentions = [_texte_d_un_versant(v) for v in pan.get('versants') or ()]
    if not mentions and pan.get('azimut_deg') is not None:
        mentions.append('azimut %s' % _degres(pan['azimut_deg']))
    if pan.get('pente_deg') is not None:
        mentions.append('inclinaison %s' % _degres(pan['pente_deg']))
    if not mentions:
        return ''
    nom = pan.get('libelle') or pan.get('repere') or ''
    return '%s — %s' % (nom, ' · '.join(mentions)) if nom \
        else ' · '.join(mentions)


#: P96-12 — le nom d'un obstacle sur un plan : les libellés de l'atelier (``OBSTACLE_TYPES``).
#: Sans type, type inconnu ou « autre » : « Obstacle ».
NOMS_D_OBSTACLES = {
    'cheminee': 'Cheminée', 'ventilation': 'Ventilation / VMC',
    'chien_assis': 'Chien-assis / lucarne', 'edicule': 'Édicule / local technique',
    'antenne': 'Antenne / parabole', 'lanterneau': 'Lanterneau', 'exutoire': 'Exutoire de fumée',
    'climatiseur': 'Climatiseur / groupe de clim', 'citerne': 'Citerne / réservoir',
    'garde_corps': 'Garde-corps', 'joint_dilatation': 'Joint de dilatation',
    'fenetre_toit': 'Fenêtre de toit', 'chauffe_eau_solaire': 'Chauffe-eau solaire',
}


def _cotes_d_obstacle(obstacle):
    """Les cotes ENREGISTRÉES : diamètre d'un rond, sinon les deux côtés ; la hauteur seulement si elle est connue."""
    from .planche import texte_de_longueur

    if obstacle.get('rayon_m'):
        cotes = 'Ø %s' % texte_de_longueur(2 * obstacle['rayon_m'])
    else:
        cotes = '%s × %s' % (texte_de_longueur(obstacle['largeur']), texte_de_longueur(obstacle['hauteur']))
    if (obstacle.get('hauteur_m') or 0) > 0:
        cotes += ' · haut. %s' % texte_de_longueur(obstacle['hauteur_m'])
    return cotes


def annoter_degagements(calepinage, geometrie):
    """G2 — pose sur chaque obstacle le dégagement de la règle du calcul (``traduction._degagement`` : le sien, sinon
    celui du type ou de la société, relevé par la provenance et les contraintes du site). Rien n'est recalculé ici ;
    une provenance illisible ne donne aucun chiffre. Sans calepinage, rien n'est posé."""
    if calepinage is None:
        return geometrie
    from ..selectors import parametres_de_societe
    from .traduction import TraductionRefusee, _degagement, _provenance

    section = parametres_de_societe(getattr(calepinage, 'company', None)).get('degagements')
    contraintes = getattr(calepinage, 'contraintes_site', None)
    for obstacle in geometrie.get('obstacles') or ():
        saisie = obstacle.get('saisie') or {}
        try:
            provenance = _provenance(saisie, 'obstacle')
        except TraductionRefusee:
            continue
        obstacle['degagement_m'] = _degagement(saisie, provenance, section, contraintes)[0]
    return geometrie


def _texte_de_degagement(obstacle):
    """« dégagement 0,50 m », ou ``''`` quand aucun n'est posé sur l'obstacle."""
    from .planche import texte_de_longueur

    valeur = obstacle.get('degagement_m') or 0
    return 'dégagement %s' % texte_de_longueur(valeur) if valeur > 0 else ''


def _contour_decale(forme, distance):
    """Le pourtour à ``distance`` d'une forme RENTRANTE, creux compris : les côtés décalés et les arcs des coins
    saillants, échantillonnés, sans les points tombés plus près de la forme (l'intérieur des creux)."""
    from .planche_pan import _distance_au_segment

    if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(forme, forme[1:] + forme[:1])) < 0:
        forme = forme[::-1]
    aretes = list(zip(forme, forme[1:] + forme[:1]))
    normales = [math.atan2(a[0] - b[0], b[1] - a[1]) for a, b in aretes]
    points = []
    for rang, ((ax, ay), (bx, by)) in enumerate(aretes):
        angle = normales[rang]
        points += [(ax + (bx - ax) * k / 48.0 + distance * math.cos(angle),
                    ay + (by - ay) * k / 48.0 + distance * math.sin(angle)) for k in range(49)]
        tour = (normales[(rang + 1) % len(aretes)] - angle) % (2 * math.pi)
        if tour < math.pi:
            pas = max(1, math.ceil(tour * _SOMMETS_D_UN_DISQUE / (2 * math.pi)))
            points += [(bx + distance * math.cos(angle + tour * k / pas),
                        by + distance * math.sin(angle + tour * k / pas)) for k in range(1, pas)]
    return tuple(p for p in points if not point_dans_polygone(p, forme)
                 and min(_distance_au_segment(p, a, b) for a, b in aretes) >= distance * (1 - 1e-6))


def _coins_de_degagement(obstacle):
    """Le pourtour à ``degagement_m`` de la forme réelle (coins arrondis : la distance mesurée par la pose), ou ``()``.
    Une forme rentrante suit ses creux : son enveloppe mentirait."""
    distance = obstacle.get('degagement_m') or 0
    if distance <= 0:
        return ()
    forme = _coins_d_obstacle(obstacle)
    if len(_enveloppe(forme)) != len(set(forme)):
        return _contour_decale(tuple(forme), distance)
    angles = [2 * math.pi * i / _SOMMETS_D_UN_DISQUE for i in range(_SOMMETS_D_UN_DISQUE)]
    return _enveloppe([(x + distance * math.cos(a), y + distance * math.sin(a)) for x, y in forme for a in angles])


def _enveloppe(points):
    """L'enveloppe convexe (chaîne monotone), sans les points alignés."""
    tries = sorted(set(points))

    def chaine(suite):
        sortie = []
        for c in suite:
            while len(sortie) > 1:
                a, b = sortie[-2], sortie[-1]
                if (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 1e-9:
                    break
                sortie.pop()
            sortie.append(c)
        return sortie[:-1]

    return tuple(chaine(tries) + chaine(tries[::-1]))


def _contour_d_obstacle(obstacle, local):
    """Les sommets enregistrés d'un obstacle polygonal, en mètres ; ``None`` sans contour d'au moins trois sommets."""
    contour = obstacle.get('contour') if obstacle.get('forme') == 'polygone' else None
    if not isinstance(contour, (list, tuple)):
        return None
    sommets = [local(float(p[1]), float(p[0])) for p in contour if isinstance(p, (list, tuple)) and len(p) >= 2]
    return tuple(sommets) if len(sommets) >= 3 else None


#: Sommets qui suivent un disque pour les cotes et les évitements (multiple de 4 : les extrêmes N, S, E, O y sont).
_SOMMETS_D_UN_DISQUE = 48


def _coins_d_obstacle(obstacle):
    """Le pourtour de la forme RÉELLE : contour du polygone, disque du rond, sinon le rectangle."""
    if obstacle.get('contour_m'):
        return obstacle['contour_m']
    x, y = obstacle['x'], obstacle['y']
    x1, y1 = x + obstacle['largeur'], y + obstacle['hauteur']
    rayon = obstacle.get('rayon_m')
    if rayon:
        cx, cy = (x + x1) / 2.0, (y + y1) / 2.0
        angles = (2 * math.pi * i / _SOMMETS_D_UN_DISQUE for i in range(_SOMMETS_D_UN_DISQUE))
        return tuple((cx + rayon * math.cos(a), cy + rayon * math.sin(a)) for a in angles)
    return ((x, y), (x1, y), (x1, y1), (x, y1))


def _dessin_d_obstacle(obstacle, vers_feuille, **style):
    """La forme d'un obstacle sur la feuille, la même sur les deux plans : ``<circle>`` pour un rond, sinon le polygone
    de ``_coins_d_obstacle``. ``style`` : celui de ``_polygone`` (contour, remplissage, tirets). G2 — précédée du
    pointillé de son dégagement quand il est posé sur l'obstacle."""
    from .planche import NOIR, TRAIT_COTE, _n, _polygone

    degagement = _polygone(_coins_de_degagement(obstacle), vers_feuille, contour=NOIR, trait=TRAIT_COTE,
                           tirets='1.2 0.8').replace('<polygon ', '<polygon class="degagement" ', 1)
    trace = _polygone(_coins_d_obstacle(obstacle), vers_feuille, **style)
    rayon = obstacle.get('rayon_m')
    if not rayon or obstacle.get('contour_m'):
        return degagement + trace.replace('<polygon ', '<polygon class="obstacle" ', 1)
    cx, cy = obstacle['x'] + obstacle['largeur'] / 2.0, obstacle['y'] + obstacle['hauteur'] / 2.0
    x, y = vers_feuille((cx, cy))
    r = math.dist((x, y), vers_feuille((cx + rayon, cy)))
    return degagement + '<circle class="obstacle" cx="%s" cy="%s" r="%s"%s' % (
        _n(x), _n(y), _n(r), trace[trace.index(' fill='):])


def _modules_sur_la_feuille(geometrie, vers_feuille, coins_du_module):
    """Le pourtour de chaque module sur la feuille (son seul centre quand l'emprise n'est pas connue)."""
    modules = []
    for pan in geometrie['pans']:
        pan = pan if 'module_m' in pan else dict(pan, module_m=geometrie.get('module_m'))
        for centre in pan['modules']:
            coins = coins_du_module(pan, centre)
            # Sans emprise, le centre n'est projeté qu'une fois : ses 4 « coins » sont le même point.
            modules.append([vers_feuille(c) for c in coins] if coins else [vers_feuille(centre)] * 4)
    return modules


def place_de_la_fleche(cadre, modules):
    """G3 — le coin ``(x, y)`` de la flèche du nord : en haut à droite du cadre, et quand un module y est dessiné,
    en bas à droite, dans la bande que le tracé laisse à l'échelle."""
    from .planche_pan import _libre

    x, haut = cadre[0] + cadre[2] - 6.0, cadre[1] + 2.0
    if _libre((x - 2.0, haut, x + 2.0, haut + 17.0), polygones=modules):
        return x, haut
    return x, cadre[1] + cadre[3] - 15.5


def _boite_englobante(points):
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    return (min(xs), min(ys), max(xs), max(ys))


def _places_d_un_libelle(cadre, demi, lignes=2, bords=()):
    """Les places essayées, dans l'ordre : dessous, dessus, à droite, à gauche, plus loin, puis en glissant."""
    x0, y0, x1, y1 = cadre
    x, y = (x0 + x1) / 2.0, (y0 + y1) / 2.0
    dessus = 2.9 * lignes - 1.9  # la DERNIÈRE ligne reste au-dessus de l'obstacle
    for ecart in (0.0, 6.0, 12.0):
        yield x, y1 + 2.8 + ecart
        yield x, y0 - dessus - ecart
        yield x1 + 1.0 + demi + ecart, y - 0.5
        yield x0 - 1.0 - demi - ecart, y - 0.5
    # P3 — puis les mêmes côtés en glissant le long de l'obstacle, tant que le libellé le borde encore.
    for rang in (y1 + 2.8, y0 - dessus):  # au ras des voisins (``bords``) : le jeu peut n'être que de 0,2 mm
        cales = {v for e in bords if e[1] < rang + 2.9 * lignes - 2.3 and e[3] > rang - 2.6
                 for v in (e[0] - demi - 0.05, e[2] + demi + 0.05) if abs(v - x) <= demi + (x1 - x0) / 2.0}
        for cale in sorted(cales, key=lambda v: (abs(v - x), v)):
            yield cale, rang
    for dy in (-4.0, 4.0, -8.0, 8.0):
        yield x1 + 1.0 + demi, y - 0.5 + dy
        yield x0 - 1.0 - demi, y - 0.5 + dy


def _noms_des_obstacles(obstacles, vers_feuille, modules=(), reserves=()):
    """PLAN-LIBELLES — ``(textes, boites)`` : le nom puis les cotes de chaque obstacle (les deux plans), sans
    recouvrir un autre libellé, un obstacle ni un module. Aucune place libre : sous l'obstacle."""
    from .planche_pan import _libre

    # G2 — un nom se pose hors du pointillé de dégagement, pas seulement hors de l'obstacle.
    formes = [[vers_feuille(c) for c in _coins_de_degagement(o) or _coins_d_obstacle(o)] for o in obstacles]
    bords = [_boite_englobante(p) for p in formes + list(modules)]
    boites, textes = [], []
    for obstacle, forme in zip(obstacles, formes):
        lignes = [NOMS_D_OBSTACLES.get(obstacle.get('type'), 'Obstacle'), _cotes_d_obstacle(obstacle)]
        lignes += [texte for texte in (_texte_de_degagement(obstacle),) if texte]
        demi = 0.3 * 2.6 * max(len(ligne) for ligne in lignes)

        def boite(place):
            return (place[0] - demi, place[1] - 2.6, place[0] + demi, place[1] + 2.9 * len(lignes) - 2.3)

        places = list(_places_d_un_libelle(_boite_englobante(forme), demi, len(lignes), bords))
        x, y = next((p for p in places
                     if _libre(boite(p), boites + list(reserves), (), formes + list(modules))), places[0])
        boites.append(boite((x, y)))
        textes.append(''.join('<text x="%.2f" y="%.2f" font-size="2.6" text-anchor="middle" fill="#000000">%s</text>'
                              % (x, y + 2.9 * rang, texte) for rang, texte in enumerate(lignes)))
    return textes, boites


def _cases(cadre, pas=10.0):
    """Les cases de la grille (pas en mm) que touche le cadre ``(x0, y0, x1, y1)``."""
    return [(colonne, ligne) for colonne in range(int(cadre[0] // pas), int(cadre[2] // pas) + 1)
            for ligne in range(int(cadre[1] // pas), int(cadre[3] // pas) + 1)]


def _noms_des_pans(geometrie, vers_feuille, coins_du_module):
    """P102-17 — sur un toit à plusieurs pans, le nom de chaque pan, écrit dans son contour là où il ne recouvre aucun
    module (à défaut juste au-dessus ou au-dessous). Un seul pan : ``''``."""
    from .planche_pan import _boites_se_recoupent, _libre

    pans = geometrie.get('pans') or []
    if len(pans) < 2:
        return ''
    modules = _modules_sur_la_feuille(geometrie, vers_feuille, coins_du_module)
    # Une grille de 10 mm range les modules : un essai ne relit que ceux de ses cases, jamais les 2 000.
    grille, emprises = {}, []
    for rang, coins in enumerate(modules):
        xs, ys = zip(*coins)
        emprises.append((min(xs), min(ys), max(xs), max(ys)))
        for case in _cases(emprises[rang]):
            grille.setdefault(case, []).append(rang)

    def voisins(cadre):
        # Un par un, et seulement ceux qui le recoupent : l'essai s'arrête au premier module rencontré.
        return (modules[r] for case in _cases(cadre) for r in grille.get(case, ())
                if _boites_se_recoupent(cadre, emprises[r]))

    textes, poses = [], []
    for pan in pans:
        nom = str(pan.get('libelle') or pan.get('repere') or '')
        points = [vers_feuille(p) for p in pan['points']]
        if not nom or len(points) < 3:
            continue
        xs, ys = [p[0] for p in points], [p[1] for p in points]
        cx, cy = sum(xs) / len(xs), sum(ys) / len(ys)
        demi = 0.6 * 3.5 * len(nom) / 2.0

        def boite(centre):
            return (centre[0] - demi, centre[1] - 2.8, centre[0] + demi, centre[1] + 0.8)

        dedans = [(x, y) for x in (min(xs) + i * (max(xs) - min(xs)) / 12.0 for i in range(1, 12))
                  for y in (min(ys) + j * (max(ys) - min(ys)) / 12.0 for j in range(1, 12))
                  if point_dans_polygone((x, y), points)]
        essais = sorted(dedans + [(cx, cy)], key=lambda p: (p[0] - cx) ** 2 + (p[1] - cy) ** 2)
        essais += [(cx, min(ys) - 1.5), (cx, max(ys) + 4.0)]
        x, y = next((e for e in essais if _libre(boite(e), poses, (), voisins(boite(e)))), (cx, min(ys) - 1.5))
        poses.append(boite((x, y)))
        textes.append('<text class="nom-de-pan" x="%.2f" y="%.2f" font-size="3.5" font-weight="bold" '
                      'text-anchor="middle" fill="#000000">%s</text>' % (x, y, escape(nom)))
    return '<g class="noms-de-pans">%s</g>' % ''.join(textes) if textes else ''


def _paginer(feuilles, pages_de_pan):
    """P102-16 — « n / N » en bas à droite de chaque page d'un document de plusieurs pages (les feuilles A3, puis les
    feuilles A4 de pan). Une seule page : rien ne change."""
    from .planche import FORMAT_A3_MM, GRIS_TEXTE, MARGE_MM, _n

    a3 = feuilles.count('<div class="feuille">') or 1
    total = a3 + pages_de_pan.count('<div class="feuille-pan">')
    morceaux = (feuilles + pages_de_pan).split('</svg>')
    if total < 2 or len(morceaux) != total + 1:
        return feuilles, pages_de_pan
    for rang in range(total):
        largeur, hauteur = FORMAT_A3_MM if rang < a3 else (297.0, 210.0)
        morceaux[rang] += ('<text x="%s" y="%s" font-size="3" text-anchor="end" fill="%s">%d / %d</text>\n'
                           % (_n(largeur - MARGE_MM), _n(hauteur - 3.5), GRIS_TEXTE, rang + 1, total))
    coupe = len('</svg>'.join(morceaux[:a3])) if pages_de_pan else None
    html = '</svg>'.join(morceaux)
    if coupe is None:
        return html, ''
    coupe += len('</svg>') + (len('</div>') if feuilles.count('<div class="feuille">') else 0)
    return html[:coupe], html[coupe:]


def _pages_de_feuilles(svg):
    """Chaque feuille d'un SVG empilé devient un ``<svg>`` A3 autonome, dans
    sa propre ``div.feuille`` (une page)."""
    import re

    from .planche import DEBUT_FEUILLE, FIN_FEUILLE, FORMAT_A3_MM, _n

    largeur, hauteur = FORMAT_A3_MM
    ouverture = ('<svg xmlns="http://www.w3.org/2000/svg" version="1.1" '
                 'width="%smm" height="%smm" viewBox="0 0 %s %s">'
                 % (_n(largeur), _n(hauteur), _n(largeur), _n(hauteur)))
    motif = re.compile(re.escape(DEBUT_FEUILLE) + r'\n<svg [^>]*>\n(.*?)\n'
                       r'</svg>\n' + re.escape(FIN_FEUILLE), re.DOTALL)
    return ''.join('<div class="feuille">%s\n%s\n</svg></div>'
                   % (ouverture, corps) for corps in motif.findall(svg))


def _par_chaine(electrique):
    """P96-04 — les modules par chaîne : le nombre publié, sinon la répartition
    lue sur l'affectation (« 6 et 5 »), sinon ``None``."""
    electrique = electrique if isinstance(electrique, dict) else {}
    publie = (electrique.get('chainage') or {}).get('modules_par_chaine')
    if publie is not None:
        return publie
    comptes = {}
    for ligne in electrique.get('affectation') or ():
        if ligne.get('chaine') is not None:
            cle = (ligne.get('onduleur'), ligne['chaine'])
            comptes[cle] = comptes.get(cle, 0) + 1
    longueurs = [str(n) for n in sorted(set(comptes.values()), reverse=True)]
    if not longueurs:
        return None
    return ' et '.join(filter(None, (', '.join(longueurs[:-1]), longueurs[-1])))


def _chainage_lu(electrique):
    """Le chaînage publié, sa ligne « Modules par chaîne » toujours dite
    (« non relevé » à défaut) ; ``{}`` quand rien n'est publié."""
    chainage = (electrique or {}).get('chainage') or {}
    if not chainage:
        return {}
    lu = _par_chaine(electrique)
    return dict(chainage, modules_par_chaine='non relevé' if lu is None else lu)


def _date_du_pied(moment=None):
    """R92-10 — la date d'émission, seule ligne technique d'un plan remis.

    L'empreinte de la conception et la version du moteur sont INTERNES (base,
    écrans d'administration) : aucun plan remis ne les imprime.
    """
    if moment is None:
        from django.utils import timezone

        moment = timezone.localtime(timezone.now())
    return 'Émis le %s' % moment.strftime('%d/%m/%Y')


#: ACAL601 — la légende d'un module dont l'orientation n'est pas enregistrée.
LIBELLE_MODULE_SANS_POSE = (
    'Module posé — orientation non enregistrée (figuré par son centre) ; '
    'ouvrir et enregistrer le calepinage')

#: D107-13 — la légende d'un module dont les dimensions ne sont pas connues.
LIBELLE_MODULE_SANS_DIMENSIONS = (
    'Module posé — dimensions non enregistrées (figuré par son centre) ; '
    'choisir le panneau de ce pan et enregistrer le calepinage')

#: L'identifiant du module par défaut de l'atelier (``moduleSelect.ts``).
_MODULE_PAR_DEFAUT = 'atelier-defaut'


def puissance_du_pan(zone):
    """D107-13 — la puissance (Wc) d'un module d'un pan resté sur le module par
    défaut de l'atelier, ou ``None``.

    Un tel pan n'a pas de ``geometry.moduleId`` : l'atelier l'enregistre avec
    SON kWc et SON compte, alors que ``panelWatt`` (racine) est la puissance du
    module MAJORITAIRE du document, donc souvent celle d'un autre pan. Un pan
    qui désigne un module ne répond pas : ses cotes sont celles du catalogue."""
    geometrie = zone.get('geometry') if isinstance(zone, dict) else None
    if not isinstance(geometrie, dict) or geometrie.get('moduleId') not in (None, '', _MODULE_PAR_DEFAUT):
        return None
    kwc, compte = nombre(geometrie.get('kwc')), nombre(geometrie.get('count'))
    if not kwc or not compte or kwc <= 0 or compte <= 0:
        return None
    return kwc * 1000.0 / compte


def legende_au_centre(pans, coins_du_module):
    """``(au_centre, libelle)`` : un module au moins est figuré par son centre,
    et ce qui lui manque (ses dimensions, sinon sa pose, son azimut ou sa pente)."""
    au_centre = [pan for pan in pans
                 if any(coins_du_module(pan, centre) is None for centre in pan['modules'])]
    sans_cotes = any(pan.get('module_m') is None for pan in au_centre)
    return bool(au_centre), LIBELLE_MODULE_SANS_DIMENSIONS if sans_cotes else LIBELLE_MODULE_SANS_POSE
