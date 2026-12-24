"""ACAL260 — les surfaces de pose ont leur feuille dédiée sur les livrables.

Constat C-ACAL-035 (S1) : un document ``{version: 2, pin, poseSurfaces:
[{kind: 'sol', contourM, engine}], panelWatt}`` sans zone était REFUSÉ par
``geometrie_de_planche`` (« Aucune géométrie enregistrée ») — planche, plan
de pose, DXF, tableur et plan de câblage tombaient tous ; un site mixte
perdait le champ en silence. Désormais chaque surface est dessinée sur une
FEUILLE DÉDIÉE, dans le repère local du moteur (m), cotée ; le total des
modules de la planche (toit + surfaces) égale celui de ``pans_du_document``.

Essais PURS sur les vraies fonctions (aucune base, aucun mock).

Run :
    python manage.py test apps.calepinage.tests.test_acal_planche_surfaces_pose -v2
"""
import importlib
import copy
import math
from unittest import mock

from django.test import SimpleTestCase

from apps.calepinage.services.documents.plan_cablage import (
    _plan_de_cablage, _svg_de_plan_cablage,
)
from apps.calepinage.services.export_tableur import (
    FEUILLE_SURFACES, _tables_du_resultat,
)
from apps.calepinage.services.planche import (
    CONTENU_POSE, DEBUT_FEUILLE, MENTION_REPERE_LOCAL, geometrie_de_planche,
    html_de_planche, svg_de_planche, texte_de_longueur,
)
from apps.ventes.services import pans_du_document

from .acal_livrables_helpers import texte_des_lignes_svg  # T4-V1-006

SURFACE_SOL = {
    'id': 'sol-1', 'kind': 'sol', 'label': 'Champ nord',
    'contourM': [[0, 0], [20, 0], [20, 10], [0, 10]],
    'moduleWc': 550,
    'engine': {'modules': 24, 'tables': [
        {'x0': 1, 'y0': 1, 'x1': 19, 'y1': 3},
        {'x0': 1, 'y0': 5, 'x1': 19, 'y1': 7},
    ]},
}

CHAMP_SEUL = {
    'version': 2, 'pin': {'lat': 33.5731, 'lng': -7.5898},
    'poseSurfaces': [SURFACE_SOL], 'panelWatt': 550,
}

#: Un toit d'un pan, deux modules posés (centres relevés), + le champ.
SITE_MIXTE = {
    'version': 2, 'pin': {'lat': 33.5731, 'lng': -7.5898},
    'panelWatt': 550,
    'zones': [{
        'id': 'a', 'label': 'PAN-A',
        'vertices': [[-7.5898, 33.5731], [-7.5897, 33.5731],
                     [-7.5897, 33.5732], [-7.5898, 33.5732]],
        'geometry': {'origin': [-7.5898, 33.5731], 'azimuthDeg': 180,
                     'tiltDeg': 15,
                     'panels': [{'cx': 1.0, 'cy': 1.0},
                                {'cx': 3.0, 'cy': 1.0}]},
    }],
    'poseSurfaces': [SURFACE_SOL],
}


def _total_planche(geometrie):
    return (sum(len(pan['modules']) for pan in geometrie['pans'])
            + sum(surface['modules'] or 0
                  for surface in geometrie['surfaces_de_pose']))


class ChampSeulTest(SimpleTestCase):
    def setUp(self):
        self.geometrie = geometrie_de_planche(copy.deepcopy(CHAMP_SEUL))

    def test_champ_seul_rend_une_feuille(self):
        self.assertIsNone(self.geometrie['etendue'])
        [surface] = self.geometrie['surfaces_de_pose']
        self.assertEqual(surface['modules'], 24)
        self.assertEqual(len(surface['tables']), 2)
        svg = svg_de_planche(self.geometrie, titre='Champ')
        self.assertNotIn(DEBUT_FEUILLE, svg)  # UNE feuille, A3
        self.assertIn(MENTION_REPERE_LOCAL, texte_des_lignes_svg(svg))
        self.assertIn('Modules posés : 24', svg)
        # Cotée : l'encombrement du champ en mètres.
        self.assertIn(texte_de_longueur(20.0), svg)
        self.assertIn(texte_de_longueur(10.0), svg)
        # Le plan de pose sort lui aussi.
        self.assertIn('<svg', svg_de_planche(self.geometrie,
                                             contenu=CONTENU_POSE))

    def test_tableur_porte_la_feuille_des_surfaces(self):
        tables = {titre: (entetes, lignes) for titre, entetes, lignes
                  in _tables_du_resultat(self.geometrie, {})}
        _entetes, lignes = tables[FEUILLE_SURFACES]
        self.assertEqual(lignes[0][0], 'Champ nord')
        self.assertEqual(lignes[0][2], 24)

    def test_plan_de_cablage_ne_refuse_plus_le_champ(self):
        plan = _plan_de_cablage(copy.deepcopy(CHAMP_SEUL), [
            {'module': 'sol-1:1', 'chaine': 1, 'onduleur': 1, 'mppt': 1}])
        svg = _svg_de_plan_cablage(plan, titre='Câblage')
        self.assertIn(MENTION_REPERE_LOCAL, texte_des_lignes_svg(svg))

    def test_dxf_porte_le_calque_des_surfaces(self):
        try:
            importlib.import_module('ezdxf')
        except ImportError:  # pragma: no cover - dépend de l'environnement
            self.skipTest('ezdxf indisponible')
        from apps.calepinage.services.export_dxf import octets_dxf

        octets = octets_dxf(self.geometrie)
        self.assertIn(b'SURFACES_POSE', octets)


class SiteMixteTest(SimpleTestCase):
    def setUp(self):
        self.geometrie = geometrie_de_planche(copy.deepcopy(SITE_MIXTE))

    def test_site_mixte_total_modules(self):
        attendu = sum(pan['modules']
                      for pan in pans_du_document(copy.deepcopy(SITE_MIXTE)))
        self.assertEqual(attendu, 26)
        self.assertEqual(_total_planche(self.geometrie), attendu)

    def test_site_mixte_feuille_du_toit_puis_feuille_du_champ(self):
        svg = svg_de_planche(self.geometrie, titre='Site')
        self.assertEqual(svg.count(DEBUT_FEUILLE), 2)
        html = html_de_planche(svg)
        self.assertEqual(html.count('class="feuille"'), 2)
        self.assertIn(MENTION_REPERE_LOCAL, texte_des_lignes_svg(html))


def ombriere(**appuis):
    """ACAL580 — une ombrière 10 × 6 m, une table, ``appuis`` tels que saisis."""
    return {'version': 2, 'pin': {'lat': 33.5731, 'lng': -7.5898}, 'panelWatt': 550,
            'poseSurfaces': [{'id': 'omb-1', 'kind': 'ombriere', 'label': 'Ombrière parking',
                              'contourM': [[0, 0], [10, 0], [10, 6], [0, 6]], 'appuis': appuis,
                              'engine': {'modules': 8, 'tables': [{'x0': 1, 'y0': 1, 'x1': 9, 'y1': 5}]}}]}


class PoteauxDOmbriereTest(SimpleTestCase):
    """ACAL580 — les poteaux d'ombrière repérés P1…Pn sur le plan de pose."""

    def svg(self, document):
        return svg_de_planche(geometrie_de_planche(document), contenu=CONTENU_POSE)

    def test_entraxe_deux_et_demi_treize_poteaux_reperes(self):
        svg = self.svg(ombriere(pasM=2.5, sectionM=0.2))
        self.assertIn('Poteaux : 13 (entraxe saisi 2,5 m, section 0,20 m)', texte_des_lignes_svg(svg))
        # Mutant « numéroter P0… » : P0 présent et P13 absent ⇒ échec.
        for numero in range(1, 14):
            self.assertIn('>P%d</text>' % numero, svg)
        self.assertNotIn('>P0</text>', svg)
        self.assertNotIn('>P14</text>', svg)

    def test_repere_de_poteau_lisible_et_pose_sur_son_symbole(self):
        """ACAL1718 — chaque poteau : un disque, un repère de 9 pt au moins (3,175 mm), décalé du disque
        vers l'extérieur ; mutant « remettre 7 pt / pas de disque » ⇒ échec."""
        import re

        svg = self.svg(ombriere(pasM=2.5, sectionM=0.2))
        textes = re.findall(r'<text x="([\d.-]+)" y="([\d.-]+)" font-size="([\d.]+)"[^>]*>P(\d+)</text>', svg)
        disques = re.findall(r'<circle cx="([\d.-]+)" cy="([\d.-]+)" r="1"', svg)
        self.assertEqual(len(textes), 13)
        self.assertEqual(len(disques), 13)
        for x, y, corps, _numero in textes:
            self.assertGreaterEqual(float(corps) * 72 / 25.4, 9.0)
        # le repère n'est jamais posé AU centre du disque : décalé d'au moins 1,5 mm
        for (x, y, _c, _n), (cx, cy) in zip(textes, disques):
            self.assertGreaterEqual(math.hypot(float(x) - float(cx), float(y) - float(cy)), 1.5)

    def test_treize_reperes_ne_recoupent_ni_cote_ni_trait_de_cote(self):
        """ACAL1718 — 13 poteaux : la boîte d'aucun repère « Pn » ne recoupe le texte d'une cote d'ensemble ni son
        trait de cote (P3 sur « 10,00 m », P12 / P13 coupés par le trait vertical)."""
        import html
        import re

        svg = self.svg(ombriere(pasM=2.5, sectionM=0.2))
        boites = []
        for m in re.finditer(r'<text ([^>]*)>([^<]*)</text>', svg):
            attrs = dict(re.findall(r'([\w-]+)="([^"]*)"', m.group(1)))
            texte, corps = html.unescape(m.group(2)), float(attrs.get('font-size', 3.2))
            if not (re.fullmatch(r'P\d+', texte) or texte.endswith(' m')):
                continue
            x, y, largeur = float(attrs['x']), float(attrs['y']), 0.6 * corps * len(texte)
            debut = {'start': 0.0, 'middle': -largeur / 2.0, 'end': -largeur}[attrs.get('text-anchor', 'start')]
            if 'rotate(-90' in attrs.get('transform', ''):
                boites.append((x - corps, y - debut - largeur, x, y - debut, texte))
            else:
                boites.append((x + debut, y - corps, x + debut + largeur, y, texte))
        reperes = [b for b in boites if b[4].startswith('P')]
        cotes = [b for b in boites if b[4].endswith(' m')]
        self.assertEqual(len(reperes), 13)
        self.assertGreaterEqual(len(cotes), 2)
        traits = [tuple(float(v) for v in t) for t in re.findall(
            r'<line x1="([\d.-]+)" y1="([\d.-]+)" x2="([\d.-]+)" y2="([\d.-]+)" stroke="#111111" '
            r'stroke-width="0.25"', svg)]
        self.assertGreaterEqual(len(traits), 2)
        for r in reperes:
            for c in cotes:
                self.assertFalse(r[0] < c[2] and c[0] < r[2] and r[1] < c[3] and c[1] < r[3], (r, c))
            for x1, y1, x2, y2 in traits:
                self.assertFalse(min(x1, x2) - 0.2 < r[2] and r[0] < max(x1, x2) + 0.2
                                 and min(y1, y2) - 0.2 < r[3] and r[1] < max(y1, y2) + 0.2, (r, (x1, y1, x2, y2)))

    def test_acal1718_reperes_hors_du_trait_du_contour_et_disjoints(self):
        """ACAL1718 - aucun repère Pn traversé par le trait du contour ; les 13 repères deux à deux disjoints."""
        import re

        svg = self.svg(ombriere(pasM=2.5, sectionM=0.2))
        contour = re.search(r'<polygon points="([^"]+)"[^>]*stroke-width="0.7"', svg)
        sommets = [tuple(float(v) for v in p.split(',')) for p in contour.group(1).split()]
        segments = list(zip(sommets, sommets[1:] + sommets[:1]))
        boites = []
        for x, y, corps, ancre, numero in re.findall(
                r'<text x="([\d.-]+)" y="([\d.-]+)" font-size="([\d.]+)"[^>]*text-anchor="(\w+)">P(\d+)</text>', svg):
            x, y, corps = float(x), float(y), float(corps)
            largeur = 0.6 * corps * (len(numero) + 1)
            debut = {'start': 0.0, 'middle': -largeur / 2.0, 'end': -largeur}[ancre]
            boites.append((x + debut, y - corps, x + debut + largeur, y, 'P' + numero))
        self.assertEqual(len(boites), 13)
        marge = 0.35  # demi-trait du contour
        for x0, y0, x1, y1, nom in boites:
            for (ax, ay), (bx, by) in segments:
                self.assertFalse(
                    min(ax, bx) - marge < x1 and x0 < max(ax, bx) + marge
                    and min(ay, by) - marge < y1 and y0 < max(ay, by) + marge, (nom, (ax, ay, bx, by)))
        for i, a in enumerate(boites):
            for b in boites[i + 1:]:
                self.assertFalse(a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3], (a, b))

    def test_entraxe_absent_non_decrits_sans_repere(self):
        svg = self.svg(ombriere(sectionM=0.2))
        self.assertIn('Poteaux : non décrits (entraxe des appuis non renseigné)', texte_des_lignes_svg(svg))
        self.assertNotIn('>P1</text>', svg)

    def test_un_champ_au_sol_ne_parle_pas_de_poteaux(self):
        self.assertNotIn('Poteaux :', svg_de_planche(
            geometrie_de_planche(copy.deepcopy(CHAMP_SEUL)), contenu=CONTENU_POSE))


# ── Lot 25 (D-ACAL-264) — champ au sol TRACÉ : le repère des tables ─────────
#
# L'écran tourne le contour tracé (repère est/nord de la carte) dans le repère
# des rangées AVANT d'appeler le moteur ; ``engine.tables`` y reste, ``contourM``
# reste l'original. ``engine.repereTables = "rangees"`` le dit : les lecteurs
# serveur ramènent alors chaque table (position ET orientation) dans le repère
# du contour. Sans marqueur, le dessin d'avant, à l'octet près.

#: Le champ d'essai : 40 × 10 m tracé, repère de la carte (est, nord).
CONTOUR_TRACE = [[0.0, 0.0], [40.0, 0.0], [40.0, 10.0], [0.0, 10.0]]

#: Les azimuts d'essai : plein sud, est, ouest, sud-est.
AZIMUTS_TRACE = (180, 90, 270, 135)


def _vers_rangees_oracle(x, y, az):
    """L'ORACLE du test : la formule de ``versRepereRangees`` recopiée de
    ``numerotation.ts`` (jamais la fonction serveur qu'il s'agit d'éprouver)."""
    a = math.atan2(math.sin(math.radians(az)), -math.cos(math.radians(az)))
    return (x * math.cos(a) + y * math.sin(a), -x * math.sin(a) + y * math.cos(a))


def _dans_polygone(point, polygone, tolerance):
    """Le point est dedans, ou à ``tolerance`` au plus du bord."""
    x, y = point
    dedans = False
    for rang, (ax, ay) in enumerate(polygone):
        bx, by = polygone[(rang + 1) % len(polygone)]
        if (ay > y) != (by > y) and x < ax + (y - ay) * (bx - ax) / (by - ay):
            dedans = not dedans
        dx, dy = bx - ax, by - ay
        t = max(0.0, min(1.0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
        if math.hypot(x - (ax + t * dx), y - (ay + t * dy)) <= tolerance:
            return True
    return dedans


def _tables_dans(contour, largeur=4.0, profondeur=2.0, marge=0.05):
    """Des tables axis-alignées DANS ``contour`` (le repère du moteur), sans
    recouvrement, bornes arrondies au millimètre comme le moteur les publie."""
    xs, ys = [p[0] for p in contour], [p[1] for p in contour]
    tables = []
    y = min(ys)
    while y + profondeur <= max(ys):
        x = min(xs)
        while x + largeur <= max(xs):
            t = tuple(round(v, 3) for v in (x, y, x + largeur, y + profondeur))
            coins = ((t[0], t[1]), (t[2], t[1]), (t[2], t[3]), (t[0], t[3]))
            libre = all(t[2] <= u[0] or u[2] <= t[0] or t[3] <= u[1] or u[3] <= t[1] for u in tables)
            if libre and all(_dans_polygone(c, contour, -1.0) and _distance_au_bord(c, contour) >= marge
                             for c in coins):
                tables.append(t)
            x += 0.5
        y += 0.5
    return tables


def _distance_au_bord(point, polygone):
    x, y = point
    meilleure = math.inf
    for rang, (ax, ay) in enumerate(polygone):
        bx, by = polygone[(rang + 1) % len(polygone)]
        dx, dy = bx - ax, by - ay
        t = max(0.0, min(1.0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
        meilleure = min(meilleure, math.hypot(x - (ax + t * dx), y - (ay + t * dy)))
    return meilleure


def champ_trace(az, *, marqueur=True, azimut_saisi=True):
    """Le document d'un champ au sol TRACÉ 40 × 10 m dont les tables ont été
    posées comme le fait l'écran : sur le contour TOURNÉ (identité plein sud)."""
    pleine_sud = az % 360 == 180
    tourne = CONTOUR_TRACE if pleine_sud else [_vers_rangees_oracle(x, y, az) for x, y in CONTOUR_TRACE]
    tables = _tables_dans(tourne)
    engine = {'modules': 4 * len(tables), 'rowPitchM': 3.0,
              'tables': [{'x0': t[0], 'y0': t[1], 'x1': t[2], 'y1': t[3]} for t in tables]}
    if marqueur:
        engine['repereTables'] = 'rangees'
    surface = {'id': 'sol-trace', 'kind': 'sol', 'label': 'Champ tracé', 'tiltDeg': 25, 'moduleWc': 550,
               'contourM': [list(p) for p in CONTOUR_TRACE],
               'vertices': [[-7.5898, 33.5731], [-7.5894, 33.5731], [-7.5894, 33.5732], [-7.5898, 33.5732]],
               'engine': engine}
    if azimut_saisi:
        surface['rowAzimuthDeg'] = az
    return {'version': 2, 'pin': {'lat': 33.5731, 'lng': -7.5898}, 'poseSurfaces': [surface], 'panelWatt': 550}


def _polygones_svg(svg):
    """``(contour, [tables])`` d'une feuille de surface, en mm de papier."""
    import re

    contour, tables = None, []
    for points, style in re.findall(r'<polygon points="([^"]*)" ([^/]*)/>', svg):
        sommets = [tuple(float(v) for v in p.split(',')) for p in points.split()]
        if 'stroke="#2e7d32"' in style:
            tables.append(sommets)
        elif 'fill="#f4f4f4"' in style and contour is None:
            contour = sommets
    return contour, tables


def _polylignes_dxf(octets):
    """Les LWPOLYLINE du calque SURFACES_POSE : ``(contour, [tables])`` — le
    contour est la plus grande (les tables sont DEDANS)."""
    import io

    import ezdxf

    document = ezdxf.read(io.StringIO(octets.decode('utf-8')))
    polys = [[(round(p[0], 9), round(p[1], 9)) for p in e.get_points('xy')]
             for e in document.modelspace().query('LWPOLYLINE[layer=="SURFACES_POSE"]')]

    def aire(p):
        return abs(sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1]
                       for i in range(len(p)))) / 2.0

    contour = max(polys, key=aire)
    return contour, [p for p in polys if p is not contour]


def _empreinte_sorties(document):
    """SHA-256 des sorties d'une surface (SVG implantation + plan de pose,
    LWPOLYLINE du DXF au nm, ligne du tableur) — l'« ancien dessin »."""
    import hashlib

    from apps.calepinage.services.export_dxf import octets_dxf

    geometrie = geometrie_de_planche(copy.deepcopy(document))
    lignes = {titre: lignes for titre, _e, lignes in _tables_du_resultat(geometrie, {})}[FEUILLE_SURFACES]
    contour, tables = _polylignes_dxf(octets_dxf(geometrie))
    morceaux = (svg_de_planche(geometrie, titre='Champ'), svg_de_planche(geometrie, contenu=CONTENU_POSE),
                repr((contour, tables)), repr(lignes))
    return hashlib.sha256('\n§\n'.join(morceaux).encode('utf-8')).hexdigest()


#: Les sorties produites par le code d'AVANT le lot 25 (planche.py, export_dxf.py,
#: export_tableur.py de dd5d4f37) pour ``champ_trace(az, marqueur=False)`` —
#: figées AVANT le correctif ; un document sans marqueur ne doit pas en bouger.
# Refigées après 3197f33c69 (« moteur » retiré de deux mentions) : aucun autre octet ne change.
# Refigées après ca80dd0c3b et b6e1cf7c0e : seuls des textes de la planche changent (repères « Tn », réglages de pose,
# mention du nord) ; tracés, polylignes du DXF et ligne du tableur identiques. Valeurs de la version de numpy épinglée
# (1.26) : numpy 2 écrit « np.float64(…) » dans le ``repr`` des points du DXF, donc une autre empreinte sur ce poste.
# 90 et 270 refigées : la légende écrit « vers l'est » / « vers l'ouest » (seul changement).
EMPREINTES_AVANT_LOT25 = {
    180: '235abb19f8206220bc89f9d60cef8d6c8d15c6c02e4e3f8bfd18366ea406d022',
    90: '21b3fe24dfb6b2a62a5538097fa0993cde644246ecac83c7051952e7967a0fde',
    270: 'f21068bf1f0543692312a4cc4dfb538b5e0b51abfdb22e250f915bfb759d641e',
    135: '3052b9e7c90e6469117523f9297dc9c7638a08c222bbb1dbbd1c1a79fcf15f9d',
}


class ChampTraceRepereTablesTest(SimpleTestCase):
    """D-ACAL-264 — chaque coin de chaque table tombe DANS le contour tracé."""

    TOLERANCE_M = 1e-3

    def _coins_attendus_dedans(self, coins_par_table, contour, tolerance):
        self.assertTrue(coins_par_table)
        for coins in coins_par_table:
            self.assertEqual(len(coins), 4)
            for coin in coins:
                self.assertTrue(_dans_polygone(coin, contour, tolerance), (coin, contour))

    def test_geometrie_coins_des_tables_dans_le_contour(self):
        for az in AZIMUTS_TRACE:
            with self.subTest(azimut=az):
                [surface] = geometrie_de_planche(champ_trace(az))['surfaces_de_pose']
                self.assertEqual(len(surface['coins_tables']), len(surface['tables']))
                self._coins_attendus_dedans(surface['coins_tables'], surface['contour'], self.TOLERANCE_M)
                # L'encombrement est celui du contour (les tables sont dedans).
                for obtenu, attendu in zip(surface['etendue'], (0.0, 0.0, 40.0, 10.0)):
                    self.assertAlmostEqual(obtenu, attendu, places=6)

    def test_svg_feuille_de_surface_tables_dans_le_contour(self):
        for az in AZIMUTS_TRACE:
            for contenu in ('implantation', CONTENU_POSE):
                with self.subTest(azimut=az, contenu=contenu):
                    svg = svg_de_planche(geometrie_de_planche(champ_trace(az)), contenu=contenu)
                    contour, tables = _polygones_svg(svg)
                    # 1 mm de terrain ≈ quelques centièmes de mm de papier ; les
                    # sommets SVG sont écrits au millième de mm (``_n``).
                    self._coins_attendus_dedans(tables, contour, 0.002)

    def test_dxf_tables_dans_le_contour(self):
        from apps.calepinage.services.export_dxf import octets_dxf

        for az in AZIMUTS_TRACE:
            with self.subTest(azimut=az):
                contour, tables = _polylignes_dxf(octets_dxf(geometrie_de_planche(champ_trace(az))))
                self.assertEqual(len(contour), 4)
                self._coins_attendus_dedans(tables, contour, self.TOLERANCE_M)

    def test_tableur_encombrement_du_contour(self):
        for az in AZIMUTS_TRACE:
            with self.subTest(azimut=az):
                geometrie = geometrie_de_planche(champ_trace(az))
                lignes = {titre: lignes for titre, _e, lignes in _tables_du_resultat(geometrie, {})}[FEUILLE_SURFACES]
                self.assertEqual((lignes[0][4], lignes[0][5]), (40.0, 10.0))
                self.assertEqual(lignes[0][3], len(champ_trace(az)['poseSurfaces'][0]['engine']['tables']))

    def test_sans_marqueur_ancien_dessin_au_bit_pres(self):
        """Tout document existant (aucun marqueur) : les sorties d'AVANT le lot 25, au bit près, telles que le
        client les reçoit ; la ligne « à recalculer » n'est que sur la pièce de l'atelier (``interne``)."""
        self.assertEqual(_empreinte_sorties(champ_trace(180, marqueur=False)), EMPREINTES_AVANT_LOT25[180])
        for az in AZIMUTS_TRACE:
            with self.subTest(azimut=az):
                self.assertEqual(_empreinte_sorties(champ_trace(az, marqueur=False)), EMPREINTES_AVANT_LOT25[az])

    def test_plan_dit_a_recalculer_sur_un_ancien_champ(self):
        """Le plan d'un ancien champ tracé (sans marqueur, non plein sud) le DIT, au texte de l'écran ; le dessin
        (contour, tables, cotes) ne bouge pas et le plan est toujours rendu."""
        from apps.calepinage.services.repere_tables import PHRASE_A_RECALCULER

        def texte(svg):
            import re
            from html import unescape
            return ' '.join(unescape(t) for t in re.findall(r'<text[^>]*>([^<]*)</text>', svg))

        def sans_textes(svg):
            return [ligne for ligne in svg.split('\n') if not ligne.startswith('<text')]

        for az in (90, 270, 135):
            for contenu in ('implantation', CONTENU_POSE):
                with self.subTest(azimut=az, contenu=contenu):
                    ancien = champ_trace(az, marqueur=False)
                    svg = svg_de_planche(geometrie_de_planche(ancien), contenu=contenu, interne=True)
                    self.assertIn(PHRASE_A_RECALCULER, texte(svg))
                    # Le PDF du client (``interne`` faux) ne porte jamais cette consigne au concepteur.
                    muet = svg_de_planche(geometrie_de_planche(ancien), contenu=contenu)
                    self.assertNotIn('recalculez-le', texte(muet))
                    self.assertEqual(sans_textes(svg), sans_textes(muet))
                    # Aucun texte d'avant n'est déplacé ni retiré : la phrase s'AJOUTE.
                    self.assertLessEqual(set(muet.split('\n')), set(svg.split('\n')))
        silencieux = [champ_trace(180, marqueur=False), champ_trace(90), champ_trace(180),
                      champ_trace(90, marqueur=False, azimut_saisi=False), CHAMP_SEUL]
        for document in silencieux:
            svg = svg_de_planche(geometrie_de_planche(copy.deepcopy(document)), interne=True)
            self.assertNotIn('recalculez-le', texte(svg))

    def test_phrase_a_recalculer_une_seule_source(self):
        """La phrase du plan est celle de l'écran (`numerotation.ts`, lue par l'atelier et le mode terrain)."""
        import pathlib
        import re

        from apps.calepinage.services.repere_tables import PHRASE_A_RECALCULER

        racine = pathlib.Path(__file__).resolve().parents[5]
        source = racine / 'apps' / 'web' / 'src' / 'scripts' / 'roofPro11' / 'numerotation.ts'
        if not source.exists():  # pragma: no cover - image sans le site (backend seul)
            self.skipTest('apps/web absent de cet environnement')
        trouve = re.search(r"export const PHRASE_CHAMP_A_RECALCULER =\s*'([^']*)';", source.read_text(encoding='utf-8'))
        self.assertIsNotNone(trouve)
        self.assertEqual(trouve.group(1), PHRASE_A_RECALCULER)

    def test_plein_sud_ou_azimut_absent_identite_au_bit_pres(self):
        """Plein sud (180, 540, −180) ou azimut non saisi : le marqueur ne tourne rien."""
        from apps.calepinage.services import planche

        avant = EMPREINTES_AVANT_LOT25[180]
        self.assertEqual(_empreinte_sorties(champ_trace(180)), avant)
        # P99-08 : la légende écrit l'azimut saisi, ramené dans 0-360 (540 et −180 s'impriment « 180° »).
        for az in (540, -180):
            document = champ_trace(180)
            document['poseSurfaces'][0]['rowAzimuthDeg'] = az
            self.assertEqual(_empreinte_sorties(document), avant, az)
        # Azimut absent : aucune ligne. Hors cette seule ligne, prise au plein sud, les sorties de 180.
        plein_sud = planche.reglages_de_terrain(champ_trace(180)['poseSurfaces'][0])
        with mock.patch.object(planche, 'reglages_de_terrain', return_value=plein_sud):
            self.assertEqual(_empreinte_sorties(champ_trace(180, azimut_saisi=False)), avant)

    def test_reglages_de_terrain_en_francais_et_dans_0_360(self):
        from apps.calepinage.services.planche import reglages_de_terrain

        for saisi, dit in ((90, "vers l'est (90°)"), (270, "vers l'ouest (270°)"),
                           (540, 'vers le sud (180°)'), (-180, 'vers le sud (180°)')):
            self.assertEqual(reglages_de_terrain({'rowAzimuthDeg': saisi}), ['Modules tournés ' + dit])

    def test_marqueur_seule_valeur_exacte(self):
        """Une autre valeur que ``"rangees"`` ne tourne rien (le marqueur seul fait foi)."""
        from apps.calepinage.services import planche

        for valeur in ('Rangees', 'carte', True, 1):
            document = champ_trace(90, marqueur=False)
            document['poseSurfaces'][0]['engine']['repereTables'] = valeur
            # Un tel champ reste « à recalculer » : hors cette seule ligne du plan, les sorties d'avant.
            with mock.patch.object(planche, 'est_a_recalculer', return_value=False):
                self.assertEqual(_empreinte_sorties(document), EMPREINTES_AVANT_LOT25[90], valeur)


class RepereTablesFonctionCommuneTest(SimpleTestCase):
    """La fonction commune : retour vers le repère du contour, ancien champ à recalculer."""

    def test_retour_carte(self):
        from apps.calepinage.services.repere_tables import retour_carte

        self.assertIsNone(retour_carte(champ_trace(180)['poseSurfaces'][0]))
        self.assertIsNone(retour_carte(champ_trace(90, marqueur=False)['poseSurfaces'][0]))
        self.assertIsNone(retour_carte(champ_trace(90, azimut_saisi=False)['poseSurfaces'][0]))
        for az in (90, 270, 135):
            vers_carte = retour_carte(champ_trace(az)['poseSurfaces'][0])
            for x, y in CONTOUR_TRACE:
                rx, ry = vers_carte(_vers_rangees_oracle(x, y, az))
                self.assertAlmostEqual(rx, x, places=9)
                self.assertAlmostEqual(ry, y, places=9)

    def test_est_a_recalculer(self):
        from apps.calepinage.services.repere_tables import est_a_recalculer

        self.assertTrue(est_a_recalculer(champ_trace(90, marqueur=False)['poseSurfaces'][0]))
        self.assertFalse(est_a_recalculer(champ_trace(90)['poseSurfaces'][0]))
        self.assertFalse(est_a_recalculer(champ_trace(180, marqueur=False)['poseSurfaces'][0]))
        self.assertFalse(est_a_recalculer(champ_trace(90, marqueur=False, azimut_saisi=False)['poseSurfaces'][0]))
        non_trace = champ_trace(90, marqueur=False)['poseSurfaces'][0]
        non_trace.pop('vertices')
        self.assertFalse(est_a_recalculer(non_trace))
        ombriere_ = dict(champ_trace(90, marqueur=False)['poseSurfaces'][0], kind='ombriere')
        self.assertFalse(est_a_recalculer(ombriere_))
        sans_tables = champ_trace(90, marqueur=False)['poseSurfaces'][0]
        sans_tables['engine']['tables'] = []
        self.assertFalse(est_a_recalculer(sans_tables))
