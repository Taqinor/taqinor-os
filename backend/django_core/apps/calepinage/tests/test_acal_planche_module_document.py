"""ACAL263 - la planche et ses sorties cotent chaque pan avec SON module.

``modules[]`` (schema CALX82) est resolu par ``geometry.moduleId`` via
``io_layout.module_du_pan`` ; le kit moteur par puissance (``panelWatt``)
n'est plus qu'un repli quand le pan ne designe aucun modele du catalogue.
Essais purs (aucune base).
"""
import copy
import math
import re
from unittest import mock

from django.test import SimpleTestCase

from apps.calepinage.services.documents.plan_cablage import _plan_de_cablage
from apps.calepinage.services.export_dxf import _document_dxf, _modules_numerotes
from apps.calepinage.services.io_layout import module_du_pan
from apps.calepinage.services.planche import (
    VERT_MODULE_FOND, _dimensions_module, coins_du_module, geometrie_de_planche, svg_de_planche,
)
from apps.calepinage.services.planche_pan import (
    MOTIF_SANS_ORIENTATION, _cotes_des_zones, _svgs_de_pans,
)

from .acal_livrables_helpers import (
    CENTRES_AUX_MARGES, boites_de_textes, fleches, le_trait_croise_la_boite, modules_aux_marges,
    modules_dessines, pan_de_10_sur_6, texte_de_svg,
)
from .test_cal171_planche import LAYOUT
from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS

CATALOGUE = [
    {'id': 'produit-9', 'longueurMm': 2278, 'largeurMm': 1134, 'pmaxWc': 580},
    {'id': 'produit-7', 'longueurMm': 2172, 'largeurMm': 1303, 'pmaxWc': 720},
]


def layout_a_deux_pans():
    layout = copy.deepcopy(LAYOUT)
    layout['modules'] = copy.deepcopy(CATALOGUE)
    layout['zones'][0]['geometry']['moduleId'] = 'produit-9'
    second = copy.deepcopy(layout['zones'][0])
    second['id'] = 'z2'
    second['geometry']['moduleId'] = 'produit-7'
    second['geometry']['panels'] = [{'cx': 8.0, 'cy': 1.0}]
    layout['zones'].append(second)
    return layout


class ModuleDuPanTest(SimpleTestCase):
    def test_resout_le_renvoi_moduleid_dans_le_catalogue(self):
        layout = layout_a_deux_pans()
        self.assertEqual(module_du_pan(layout, layout['zones'][0])['pmaxWc'], 580)
        self.assertEqual(module_du_pan(layout, layout['zones'][1])['pmaxWc'], 720)

    def test_sans_renvoi_ou_modele_absent_rend_none(self):
        layout = layout_a_deux_pans()
        layout['zones'][0]['geometry'].pop('moduleId')
        self.assertIsNone(module_du_pan(layout, layout['zones'][0]))
        layout['zones'][1]['geometry']['moduleId'] = 'inconnu'
        self.assertIsNone(module_du_pan(layout, layout['zones'][1]))
        self.assertIsNone(module_du_pan(None, {}))


class CotesDuModuleDuPanTest(SimpleTestCase):
    def test_cotes_du_module_du_pan(self):
        geometrie = geometrie_de_planche(layout_a_deux_pans())
        pans = geometrie['pans']
        self.assertEqual(pans[0]['module_m'], (2.278, 1.134))
        self.assertEqual(pans[1]['module_m'], (2.172, 1.303))

    def test_repli_sur_le_kit_sans_catalogue(self):
        # panelWatt 720 sans modules[] : le kit declare (2,384 x 1,303).
        geometrie = geometrie_de_planche(LAYOUT)
        self.assertEqual(geometrie['pans'][0]['module_m'], (2.384, 1.303))
        self.assertEqual(_dimensions_module({'panelWatt': 720}), (2.384, 1.303))

    def test_un_pan_sans_renvoi_retombe_sur_le_kit_les_autres_gardent_leur_module(self):
        layout = layout_a_deux_pans()
        layout['zones'][0]['geometry'].pop('moduleId')
        pans = geometrie_de_planche(layout)['pans']
        self.assertEqual(pans[0]['module_m'], (2.384, 1.303))
        self.assertEqual(pans[1]['module_m'], (2.172, 1.303))

    def test_la_planche_dessine_des_rectangles_pas_des_points(self):
        geometrie = geometrie_de_planche(layout_a_deux_pans())
        svg = svg_de_planche(geometrie, titre='t', sous_titre='s', pied='p')
        self.assertIn('<polygon', svg)
        self.assertNotIn('r="0.7"', svg)

    def test_le_dxf_cote_chaque_pan_avec_son_module(self):
        document = _document_dxf(geometrie_de_planche(layout_a_deux_pans()))
        polylignes = list(document.modelspace().query(
            'LWPOLYLINE[layer=="MODULES"]'))
        largeurs = sorted(round(max(p[0] for p in e.get_points())
                                - min(p[0] for p in e.get_points()), 3)
                          for e in polylignes)
        self.assertEqual(largeurs, [2.172, 2.278, 2.278])


def _rectangle(cx, cy, demi_l, demi_h):
    """Un contour rectangulaire ``[lng, lat]`` autour d'un point en metres."""
    def geo(x, y):
        return [-7.6 + x / 92750.0, 33.5 + y / 110900.0]
    return [geo(cx - demi_l, cy - demi_h), geo(cx + demi_l, cy - demi_h),
            geo(cx + demi_l, cy + demi_h), geo(cx - demi_l, cy + demi_h)]


def _zone(rang, nombre, *, azimut, pente, pose, module_id=None, wc=715, **zone):
    """Un pan pose tel que l'atelier l'enregistre : kWc et compte du pan,
    ``moduleId`` absent quand le pan garde le module par defaut."""
    x = 20.0 * (rang - 1)
    geometrie = {
        'azimuthDeg': azimut, 'tiltDeg': pente, 'panelOrientation': pose,
        'count': nombre, 'kwc': nombre * wc / 1000.0, 'origin': [-7.6, 33.5],
        'panels': [{'n': i + 1, 'cx': x, 'cy': -6.0 + 2.5 * i} for i in range(nombre)]}
    if module_id:
        geometrie['moduleId'] = module_id
    return dict({'id': 'z%d' % rang, 'label': 'Pan %d' % rang,
                 'vertices': _rectangle(x, 1.0, 5.0, 10.0),
                 'geometry': geometrie}, **zone)


def _conception(*zones):
    contour = _rectangle(20.0, 1.0, 26.0, 11.0)
    return {'version': 2, 'outline': [[lat, lng] for lng, lat in contour],
            'panelWatt': 715,
            'modules': [{'id': 'produit-1', 'longueurMm': 2384,
                         'largeurMm': 1303, 'pmaxWc': 715}],
            'zones': list(zones)}


#: D107-13 - les geometries de l'invariant « modules dessines = modules poses ».
GEOMETRIES = {
    'un pan': _conception(
        _zone(1, 6, azimut=180.0, pente=15.0, pose='landscape', module_id='produit-1')),
    'un pan au module par defaut': _conception(
        _zone(1, 6, azimut=180.0, pente=15.0, pose='landscape', wc=720)),
    'deux pans, le second au module par defaut': _conception(
        _zone(1, 7, azimut=90.0, pente=20.0, pose='landscape', module_id='produit-1'),
        _zone(2, 5, azimut=270.0, pente=20.0, pose='portrait', wc=720)),
    'pan a 270 degres': _conception(
        _zone(1, 5, azimut=270.0, pente=20.0, pose='portrait', module_id='produit-1')),
    'toit plat': _conception(
        _zone(1, 4, azimut=180.0, pente=10.0, pose='landscape', wc=720, roofType='flat')),
}


class ModulesDessinesEgalentLaPoseTest(SimpleTestCase):
    """D107-13 - 7 panneaux dessines sur 12 : le pan sans ``moduleId`` (module
    par defaut de l'atelier) perdait ses cotes des qu'un AUTRE pan choisissait
    un module, et ses panneaux tombaient a des points."""

    def _pour_chaque(self):
        for nom, layout in GEOMETRIES.items():
            pose = sum(len(z['geometry']['panels']) for z in layout['zones'])
            yield nom, copy.deepcopy(layout), pose

    def test_la_planche_dessine_tous_les_modules(self):
        for nom, layout, pose in self._pour_chaque():
            with self.subTest(nom):
                svg = svg_de_planche(geometrie_de_planche(layout))
                self.assertEqual(svg.count('fill="%s"' % VERT_MODULE_FOND), pose + 1)  # + le carre de legende
                self.assertNotIn('r="0.7"', svg)

    def test_les_feuilles_de_pan_dessinent_tous_les_modules(self):
        for nom, layout, pose in self._pour_chaque():
            with self.subTest(nom):
                affectation = [
                    {'module': '%s#%d' % (z['id'], p['n']), 'pan': z['id'], 'chaine': rang,
                     'onduleur': 1, 'mppt': rang, 'source': 'auto'}
                    for rang, z in enumerate(layout['zones'], start=1) for p in z['geometry']['panels']]
                feuilles = ''.join(_svgs_de_pans(layout, affectation))
                self.assertNotIn('<circle cx', feuilles)
                self.assertNotIn(MOTIF_SANS_ORIENTATION, feuilles)
                plan = _plan_de_cablage(layout, affectation)
                self.assertEqual(sum(1 for m in plan['modules'] if m['coins']), pose)

    def test_le_dxf_porte_un_rectangle_par_module(self):
        for nom, layout, pose in self._pour_chaque():
            with self.subTest(nom):
                espace = _document_dxf(geometrie_de_planche(layout)).modelspace()
                self.assertEqual(len(espace.query('LWPOLYLINE[layer=="MODULES"]')), pose)
                self.assertEqual(len(espace.query('POINT[layer=="MODULES"]')), 0)

    def test_la_puissance_du_pan_prime_sur_celle_du_module_majoritaire(self):
        # panelWatt = 625 (module d'un autre pan) : le pan pose en 720 Wc garde ses cotes.
        layout = _conception(_zone(1, 5, azimut=270.0, pente=20.0, pose='portrait', wc=720))
        layout['panelWatt'] = 625
        self.assertEqual(geometrie_de_planche(layout)['pans'][0]['module_m'], (2.384, 1.303))

    def test_dimensions_inconnues_dites_telles_quelles(self):
        layout = _conception(_zone(1, 5, azimut=270.0, pente=20.0, pose='portrait', wc=611))
        layout['panelWatt'] = 611
        geometrie = geometrie_de_planche(layout)
        self.assertIsNone(geometrie['pans'][0]['module_m'])
        svg = ' '.join(svg_de_planche(geometrie).split())
        self.assertIn('dimensions', svg)
        feuille = _svgs_de_pans(layout, [])[0]
        self.assertIn('dimensions', feuille)
        self.assertNotIn('orientation du module non', feuille)


class ModuleTourneALaMainTest(SimpleTestCase):
    """``panels[].angleDeg`` : le module est dessiné À SON ANGLE, dans le sens
    de l'atelier (``freeLayout.ts::panelCornersUV`` : de l'axe de rangée vers
    l'aval), et les cotes aux bords sont prises sur cette emprise."""

    def _layout(self, angle, pose='landscape'):
        zone = _zone(1, 3, azimut=180.0, pente=15.0, pose=pose, module_id='produit-1')
        zone['geometry']['panels'][1].update(cx=3.8, angleDeg=angle)
        return _conception(zone)

    def _emprise(self, angle):
        """Le pan et les coins du module tourné, relatifs à son centre (Est, Nord)."""
        pan = geometrie_de_planche(self._layout(angle))['pans'][0]
        cx, cy = pan['modules'][1]
        return pan, [(x - cx, y - cy) for x, y in coins_du_module(pan, (cx, cy))]

    def _texte(self, feuille):
        return ' '.join(re.sub(r'<[^>]*>', ' ', feuille).split())  # les phrases sont repliées

    def test_un_quart_de_tour_echange_les_cotes(self):
        # Tourné DANS LE PAN : le petit côté passe le long de la rangée (vraie
        # longueur), le grand dans la pente, raccourci par cos(15°).
        long = 2.384 * math.cos(math.radians(15.0))
        for angle in (90.0, 270.0, -90.0):
            with self.subTest(angle):
                _, coins = self._emprise(angle)
                self.assertAlmostEqual(max(x for x, _ in coins), 1.303 / 2, places=6)
                self.assertAlmostEqual(max(y for _, y in coins), long / 2, places=6)

    def test_a_30_degres_le_sens_est_celui_de_l_atelier(self):
        # Pan plein sud : la rangée va vers l'Est, l'aval vers le Sud. L'atelier
        # tourne de la rangée vers l'aval : le bout EST du grand côté DESCEND.
        # Le grand côté est tourné dans le pan (15°), puis vu du dessus.
        _, coins = self._emprise(30.0)
        (x0, y0), (x1, y1) = coins[0], coins[1]
        self.assertAlmostEqual(x1 - x0, 2.384 * math.cos(math.radians(30.0)), places=6)
        self.assertAlmostEqual(y1 - y0, -2.384 * math.sin(math.radians(30.0))
                               * math.cos(math.radians(15.0)), places=6)

    #: Lot 69 (C1) — pan plein sud à 30°, module 1,134 × 2,278 m en portrait :
    #: coins (Est, Nord) calculés à la main, rotation dans le pan PUIS
    #: projection (cos 30° sur l'axe de pente). Même table, en (u, v = -Nord),
    #: dans ``apps/web/tests/freeLayout.test.ts`` (parité serveur / atelier).
    COINS_PAN_30 = {
        0.0: ((-0.567000, 0.986403), (0.567000, 0.986403),
              (0.567000, -0.986403), (-0.567000, -0.986403)),
        90.0: ((1.139000, 0.491036), (1.139000, -0.491036),
               (-1.139000, -0.491036), (-1.139000, 0.491036)),
        37.0: ((0.232641, 1.083289), (1.138294, 0.492263),
               (-0.232641, -1.083289), (-1.138294, -0.492263)),
    }

    def _coins_au_pan(self, angle, pente):
        pan = {'module_m': (2.278, 1.134), 'azimut_deg': 180.0, 'pente_deg': pente,
               'orientation_modules': 'portrait', 'angles_des_modules': {}}
        if angle:
            pan['angles_des_modules'][(0.0, 0.0)] = angle
        return coins_du_module(pan, (0.0, 0.0))

    def test_un_module_tourne_sur_un_pan_incline_l_est_dans_le_pan(self):
        for angle, attendus in self.COINS_PAN_30.items():
            for coin, attendu in zip(self._coins_au_pan(angle, 30.0), attendus):
                with self.subTest(angle=angle, attendu=attendu):
                    self.assertAlmostEqual(coin[0], attendu[0], delta=0.001)
                    self.assertAlmostEqual(coin[1], attendu[1], delta=0.001)

    def test_sur_un_pan_plat_la_rotation_est_celle_du_plan(self):
        attendus = ((0.232641, 1.250875), (1.138294, 0.568417),
                    (-0.232641, -1.250875), (-1.138294, -0.568417))
        for coin, attendu in zip(self._coins_au_pan(37.0, 0.0), attendus):
            self.assertAlmostEqual(coin[0], attendu[0], delta=0.001)
            self.assertAlmostEqual(coin[1], attendu[1], delta=0.001)

    def test_le_bloc_dxf_d_un_module_tourne_epouse_son_contour(self):
        # Tourné de 37° sur un pan incliné, le module vu du dessus n'est plus un
        # rectangle : le bloc inséré doit suivre les MÊMES coins que le contour.
        layout = self._layout(37.0)
        geometrie = geometrie_de_planche(layout)
        espace = _document_dxf(geometrie, modules=_modules_numerotes(layout, geometrie)).modelspace()
        contours = [[(p[0], p[1]) for p in e.get_points()]
                    for e in espace.query('LWPOLYLINE[layer=="MODULES"]')]
        inserts = [e for e in espace.query('INSERT') if e.dxf.name.startswith('MODULE')]
        self.assertEqual((len(contours), len(inserts)), (3, 3))
        for insert in inserts:
            (bloc,) = [e for e in insert.virtual_entities() if e.dxftype() == 'LWPOLYLINE']
            sommets = [(p[0], p[1]) for p in bloc.get_points()]
            ecart = min(max(min(math.dist(s, c) for c in contour) for s in sommets)
                        for contour in contours)
            self.assertLess(ecart, 0.001)

    def test_un_module_tourne_est_dessine_et_cote(self):
        for angle in (90.0, 30.0):
            with self.subTest(angle):
                geometrie = geometrie_de_planche(self._layout(angle))
                feuille = self._texte(_svgs_de_pans(self._layout(angle), [])[0])
                self.assertNotIn(MOTIF_SANS_ORIENTATION, feuille)
                self.assertNotIn('orientation non enregistr', feuille)
                svg = svg_de_planche(geometrie, titre='t')
                self.assertNotIn('orientation non enregistr', self._texte(svg))
                self.assertNotIn('r="0.7"', svg)
                espace = _document_dxf(geometrie).modelspace()
                self.assertEqual(len(espace.query('LWPOLYLINE[layer=="MODULES"]')), 3)
                self.assertEqual(len(espace.query('POINT[layer=="MODULES"]')), 0)
        # Quart de tour : 5 - 3,8 - 1,303/2 = 0,55 m (droit : 0,01 m).
        self.assertIn('Est : 0,55 m', self._texte(_svgs_de_pans(self._layout(90.0), [])[0]))

    def test_la_zone_interdite_ne_recouvre_que_l_emprise_tournee(self):
        pan, _ = self._emprise(90.0)
        cx, cy = pan['modules'][1]
        modules = [{'coins': coins_du_module(pan, c)} for c in pan['modules']]
        for dx, dy, recouvre in ((0.9, 0.0, False), (0.0, 0.9, True)):
            with self.subTest(recouvre=recouvre):
                x, y = cx + dx, cy + dy
                zone = {'repere': 'Z', 'points': [(x - .1, y - .1), (x + .1, y - .1),
                                                  (x + .1, y + .1), (x - .1, y + .1)]}
                self.assertIs(_cotes_des_zones(pan, modules, [zone])[0]['recouvre'], recouvre)

    def test_sans_pose_ecrite_un_module_tourne_reste_un_centre(self):
        layout = self._layout(90.0, pose=None)
        pan = geometrie_de_planche(layout)['pans'][0]
        self.assertIsNone(coins_du_module(pan, pan['modules'][1]))
        self.assertIn(MOTIF_SANS_ORIENTATION, self._texte(_svgs_de_pans(layout, [])[0]))

    def test_un_demi_tour_garde_l_emprise_et_les_cotes(self):
        for angle in (0, 180.0, -180.0):
            with self.subTest(angle):
                feuille = _svgs_de_pans(self._layout(angle), [])[0]
                self.assertNotIn(MOTIF_SANS_ORIENTATION, feuille)
                self.assertIn('Est : ', feuille)


class CotesDeRiveSansChevauchementTest(SimpleTestCase):
    """ACAL1935 — sur la page d'un pan, ni une cote de rive ni sa lettre N/E/S/O n'en recoupe une autre, et
    aucun texte ne sort de la feuille (x ≥ 0) : « 0,00 m » tourné coupé à x = −1,8, « 0,82 m » sur le E."""

    def feuille(self, centres, pose='portrait'):
        from apps.calepinage.services.planche_pan import _feuille_de_pan

        pan = pan_de_10_sur_6(pose)
        modules = [dict(m, pan='z1', chaine=None, couleur=None, rang=None, module='z1#%d' % (i + 1))
                   for i, m in enumerate(modules_aux_marges(pan, centres))]
        return _feuille_de_pan(pan, modules, [], [pan], '', [])

    def verifier(self, svg):
        groupes = re.findall(r'<g data-cote="\w">.*?</g>', svg)
        boites = [b for g in groupes for b in boites_de_textes(g)]
        # Lot 69 D6 : quatre lettres toujours ; une valeur sans place est reportée dans la légende des mesures.
        self.assertEqual(len([b for b in boites if len(b[4]) == 1]), 4)
        self.assertGreaterEqual(len(boites), 4)
        for x0, y0, x1, y1, texte in boites_de_textes(svg):
            self.assertGreaterEqual(x0, 0.0, texte)
            self.assertGreaterEqual(y0, 0.0, texte)
        for i, a in enumerate(boites):
            for b in boites[i + 1:]:
                recoupe = a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]
                self.assertFalse(recoupe, (a, b))

    def test_champ_au_contact_des_rives(self):
        self.verifier(self.feuille([(0.55, 5.15), (1.65, 5.15)]))

    def test_champ_aux_marges_ordinaires(self):
        self.verifier(self.feuille(CENTRES_AUX_MARGES))

    def test_acal1935_cote_verticale_au_cadre_gauche_reste_dans_la_feuille(self):
        """ACAL1935 — une cote verticale posée au bord gauche de la feuille garde son texte en x ≥ 0."""
        from apps.calepinage.services.planche import _cote_verticale

        trace = _cote_verticale(0.0, 1.0, 0.0, lambda p: (10.0 + p[0], 30.0 + p[1]))
        boites = boites_de_textes(trace)
        self.assertEqual(len(boites), 1)
        self.assertGreaterEqual(min(b[0] for b in boites), 0.0)

    def test_acal1935_zone_contre_la_rive_ouest_aucun_texte_hors_de_la_feuille(self):
        """ACAL1935 — par la feuille réelle : un pan large (14,8 × 6,5 m) dont une zone interdite longe la rive
        ouest met la cote d'emprise de la zone au bord gauche ; son texte tourné reste dans la feuille (x ≥ 0)."""
        from apps.calepinage.services.planche_pan import _feuille_de_pan

        pan = dict(pan_de_10_sur_6('portrait'),
                   points=[(0.0, 0.0), (14.8, 0.0), (14.8, 6.5), (0.0, 6.5)])
        modules = [dict(m, pan='z1', chaine=None, couleur=None, rang=None, module='z1#%d' % (i + 1))
                   for i, m in enumerate(modules_aux_marges(pan, [(7.0, 3.0), (9.0, 3.0)]))]
        zone = {'repere': 'Z1', 'libelle': 'Acrotère', 'nature': '',
                'points': [(0.0, 0.0), (1.5, 0.0), (1.5, 6.5), (0.0, 6.5)]}
        svg = _feuille_de_pan(pan, modules, [], [pan], '', [zone])
        self.assertIn('6,50 m', texte_de_svg(svg))
        for x0, y0, _x1, _y1, texte in boites_de_textes(svg):
            self.assertGreaterEqual(x0, 0.0, texte)
            self.assertGreaterEqual(y0, 0.0, texte)

    def test_aucune_cote_ni_lettre_sur_la_legende_ou_la_rose(self):
        """Lot 11 — un champ collé à l'est du dessin : la lettre E de la cote
        ne passe pas dans la colonne de légende (x ≥ 214) où elle recouvrait
        « S : 1,67 m » ; aucune cote ni lettre N/E/S/O ne recoupe un texte
        hors du dessin (légende, rose des vents, pied)."""
        svg = self.feuille([(4.56, 2.22), (1.15, 4.74), (9.13, 4.97)], 'landscape')
        cotes = [b for g in re.findall(r'<g data-cote="\w">.*?</g>', svg)
                 for b in boites_de_textes(g)]
        for a in cotes:
            for b in boites_de_textes(svg):
                if b in cotes or b[4].isdigit():
                    continue
                self.assertFalse(a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3], (a, b))

    def test_forme_reelle_ecarts_0_0_011_179_aucune_cote_n_en_recoupe_une_autre_ni_une_rive(self):
        """ACAL1935 — écarts nord 0, ouest 0, est 0,11 m, sud 1,79 m : les valeurs de cote ne se recoupent pas
        aux coins et aucun trait de rive ne traverse la boîte d'une valeur."""
        svg = self.feuille([(0.55, 0.85), (9.34, 3.36)])
        groupes = re.findall(r'<g data-cote="\w">.*?</g>', svg)
        boites = [b for g in groupes for b in boites_de_textes(g)]
        self.assertEqual(len([b for b in boites if len(b[4]) == 1]), 4)  # lot 69 D6 : les valeurs sans place : légende
        for i, a in enumerate(boites):
            for b in boites[i + 1:]:
                self.assertFalse(a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3], (a, b))
        points = [tuple(float(v) for v in p.split(',')) for p in
                  re.search(r'<polygon points="([^"]*)"', svg).group(1).split()]
        rives = list(zip(points, points[1:] + points[:1]))
        for x0, y0, x1, y1, texte in boites:
            if not texte.endswith(' m'):
                continue
            for (ax, ay), (bx, by) in rives:
                if ax == bx:
                    traverse = x0 < ax < x1 and min(ay, by) < y1 and y0 < max(ay, by)
                else:
                    traverse = y0 < ay < y1 and min(ax, bx) < x1 and x0 < max(ax, bx)
                self.assertFalse(traverse, ((x0, y0, x1, y1, texte), (ax, ay), (bx, by)))

    def feuille_cotee(self, points, centres, zones=(), chaines=False):
        """Un pan de contour ``points`` (m), modules portrait aux ``centres``, une chaîne par les modules si
        ``chaines``, et les zones interdites ``zones``."""
        from apps.calepinage.services.planche_pan import _feuille_de_pan

        pan = dict(pan_de_10_sur_6('portrait'), points=points)
        modules = [dict(m, pan='z1', chaine=1 if chaines else None, couleur='#2e9e5b' if chaines else None,
                        rang=None, module='z1#%d' % (i + 1))
                   for i, m in enumerate(modules_aux_marges(pan, centres))]
        entrees = [{'chaine': 1, 'modules': len(modules)}] if chaines else []
        return _feuille_de_pan(pan, modules, entrees, [pan], '', list(zones))

    def test_acal1935_pan_etroit_cote_courte_hors_des_modules_et_de_la_fleche(self):
        """ACAL1935 (revue) — pan étroit, marge est 0,12 m : « 0,12 m » se posait en travers du module 1 et la
        flèche de chaîne, dessinée après, passait sur son « 0 » (on lisait « ,12 m »). Aucune valeur ni lettre
        de cote de rive ne recoupe un module ni le liseré d'une flèche ; tout reste dans la feuille."""
        svg = self.feuille_cotee([(0.0, 0.0), (1.22, 0.0), (1.22, 6.0), (0.0, 6.0)],
                                 [(0.55, 0.95), (0.55, 2.65), (0.55, 4.35)], chaines=True)
        self.assertIn('>0,12 m</text>', svg)
        cotes = [b for g in re.findall(r'<g data-cote="\w">.*?</g>', svg) for b in boites_de_textes(g)]
        self.assertEqual(len(cotes), 8)
        modules = []
        for polygone in modules_dessines(svg):
            points = [tuple(float(v) for v in p.split(',')) for p in
                      re.search(r'points="([^"]+)"', polygone).group(1).split()]
            modules.append((min(p[0] for p in points), min(p[1] for p in points),
                            max(p[0] for p in points), max(p[1] for p in points)))
        traits = [tuple(tuple(float(v) for v in p.split(',')) for p in trace.split()) for trace in fleches(svg)]
        self.assertEqual(len(modules), 3)
        self.assertEqual(len(traits), 1)
        for x0, y0, x1, y1, texte in cotes:
            self.assertGreaterEqual(x0, 0.0, texte)
            for m in modules:
                self.assertFalse(x0 < m[2] and m[0] < x1 and y0 < m[3] and m[1] < y1, (texte, (x0, y0, x1, y1), m))
            for trace in traits:
                for a, b in zip(trace, trace[1:]):
                    self.assertFalse(le_trait_croise_la_boite(a, b, (x0, y0, x1, y1), 1.2), (texte, a, b))

    def test_acal1935_lettre_s_hors_de_la_cote_d_une_zone_collee_aux_rives(self):
        """ACAL1935 (revue) — modules collés au nord, zones interdites collées aux rives ouest et est : la lettre
        « S » recoupait le « m » de la cote de zone « 1,49 m ». Aucune valeur ni lettre de cote de rive ne
        recoupe un autre texte de la feuille (cote de zone, numéro, légende)."""
        zones = [{'repere': 'Z%d' % k, 'libelle': 'Acrotère', 'nature': '',
                  'points': [(x, 0.0), (x + 1.49, 0.0), (x + 1.49, 6.46), (x, 6.46)]}
                 for k, x in ((1, 0.0), (2, 13.31))]
        svg = self.feuille_cotee([(0.0, 0.0), (14.8, 0.0), (14.8, 6.46), (0.0, 6.46)],
                                 [(0.63, 5.61), (1.75, 5.61), (13.05, 5.61), (14.17, 5.61)], zones)
        self.assertEqual(svg.count('>1,49 m</text>'), 2)
        cotes = [b for g in re.findall(r'<g data-cote="\w">.*?</g>', svg) for b in boites_de_textes(g)]
        self.assertEqual(len(cotes), 8)
        for a in cotes:
            self.assertGreaterEqual(a[0], 0.0, a[4])
            for b in boites_de_textes(svg):
                if b not in cotes:
                    self.assertFalse(a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3], (a, b))

    def test_acal1935_valeur_hors_du_trait_d_une_autre_cote_pan_rive_zero_grille(self):
        """ACAL1935 (revue L66) — pan « Rive zero grille » (données de revue, repère local) : quatre modules
        collés au nord, zones contre les rives ouest et est ; la valeur « 0,08 m » se posait EN TRAVERS du trait
        vertical de la cote « 4,07 m » (lisible mais barrée). Aucune valeur de cote ne recoupe le trait d'une
        AUTRE cote (de rive ou de zone), ni une autre valeur."""
        from apps.calepinage.services.planche_pan import _feuille_de_pan

        largeur, hauteur, y, zone = 14.759602944451279, 6.456530466319119, 5.265530466319118, 1.4852430635526543
        pan = {'repere': 'z1', 'libelle': 'Rive zero grille', 'module_m': (2.384, 1.303), 'azimut_deg': 180.0,
               'pente_deg': 0.0, 'orientation_modules': 'portrait', 'orientations_par_module': {}, 'modules': [],
               'points': [(0.0, 0.0), (largeur, 0.0), (largeur, hauteur), (0.0, hauteur)]}
        modules = [dict(m, pan='z1', chaine=None, couleur=None, rang=None, module='z1#%d' % (i + 1))
                   for i, m in enumerate(modules_aux_marges(
                       pan, [(0.572, y), (1.772, y), (14.18761146966923, y), (12.98761146966923, y)]))]
        zones = [{'repere': 'zx-%d' % k, 'libelle': '', 'nature': '',
                  'points': [(x, 0.0), (x + zone, 0.0), (x + zone, hauteur), (x, hauteur)]}
                 for k, x in ((1, 0.0), (2, largeur - zone))]
        svg = _feuille_de_pan(pan, modules, [], [pan], '', zones)
        self.assertIn('>4,07 m</text>', svg)
        self.assertIn(svg.count('>0,08 m</text>'), (1, 2))  # lot 69 D6 : une valeur sans place va dans la légende
        self.verifier_valeurs_hors_des_traits(svg)

    def test_acal1935_valeur_deplacee_jamais_en_travers_d_une_rive_pan_etroit(self):
        """ACAL1935 (revue L66) — pan étroit « P3B2-Est » (données de revue, repère local, 1,42 × 10,60 m, modules
        paysage) : la valeur « 0,00 m » barrée par le trait de la cote sud ne passe pas, pour l'éviter, en travers de
        la rive ouest du pan."""
        from apps.calepinage.services.planche_pan import _feuille_de_pan

        largeur, hauteur = 1.4229991780673323, 10.599999999329622
        pan = {'repere': 'z1', 'libelle': 'P3B2-Est', 'module_m': (2.384, 1.303), 'azimut_deg': 90.0,
               'pente_deg': 0.0, 'orientation_modules': 'landscape', 'orientations_par_module': {}, 'modules': [],
               'points': [(0.0, 0.0), (largeur, 0.0), (largeur, hauteur), (0.0, hauteur)]}
        centres = [(0.6515157966288712, y + 0.099999999664812) for y in (1.6, 4.0, 6.4, 8.8)]
        modules = [dict(m, pan='z1', chaine=None, couleur=None, rang=None, module='z1#%d' % (i + 1))
                   for i, m in enumerate(modules_aux_marges(pan, centres))]
        svg = _feuille_de_pan(pan, modules, [], [pan], '', [])
        self.assertIn('>0,00 m</text>', svg)
        self.verifier_valeurs_hors_des_traits(svg)

    def verifier_valeurs_hors_des_traits(self, svg):
        """Aucune valeur de cote de rive ne recoupe le trait d'une AUTRE cote (de rive ou de zone), une rive du pan,
        le contour (tirets orange) d'une zone interdite, un module, ni une autre valeur."""
        groupes = re.findall(r'<g data-cote="\w">.*?</g>', svg)
        self.assertEqual(len(groupes), 4)
        motif = r'<line x1="([^"]*)" y1="([^"]*)" x2="([^"]*)" y2="([^"]*)"'
        lignes = [((float(a), float(b)), (float(c), float(d))) for a, b, c, d in re.findall(motif, svg)]
        points = [tuple(float(v) for v in p.split(',')) for p in
                  re.search(r'<polygon points="([^"]*)"', svg).group(1).split()]
        rives = list(zip(points, points[1:] + points[:1]))
        for contour in re.findall(r'<polygon points="([^"]*)" fill="none" stroke="#ef6c00"', svg):
            coins = [tuple(float(v) for v in p.split(',')) for p in contour.split()]
            rives += list(zip(coins, coins[1:] + coins[:1]))
        modules = []
        for polygone in modules_dessines(svg):
            coins = [tuple(float(v) for v in p.split(',')) for p in
                     re.search(r'points="([^"]+)"', polygone).group(1).split()]
            modules.append((min(p[0] for p in coins), min(p[1] for p in coins),
                            max(p[0] for p in coins), max(p[1] for p in coins)))
        self.assertTrue(modules)
        valeurs = []
        for groupe in groupes:
            propres = [((float(a), float(b)), (float(c), float(d))) for a, b, c, d in re.findall(motif, groupe)]
            for boite in boites_de_textes(groupe):
                if not boite[4].endswith(' m'):
                    continue
                valeurs.append(boite)
                for a, b in [ligne for ligne in lignes if ligne not in propres] + rives:
                    self.assertFalse(le_trait_croise_la_boite(a, b, boite[:4], 0.0), (boite, a, b))
                for m in modules:
                    self.assertFalse(boite[0] < m[2] and m[0] < boite[2] and boite[1] < m[3] and m[1] < boite[3],
                                     (boite, m))
        self.assertGreaterEqual(len(valeurs), 3)  # lot 69 D6 : une valeur sans place est lue dans la légende
        for i, a in enumerate(valeurs):
            for b in valeurs[i + 1:]:
                self.assertFalse(a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3], (a, b))

    def pan_plein(self, rng, azimut=180.0):
        """Lot 69 — un pan de taille tirée dont les modules (grille) touchent les rives : ``(svg, modules)``."""
        pose = rng.choice(['portrait', 'landscape'])
        demi = (0.55, 0.85) if pose == 'portrait' else (0.85, 0.55)
        largeur, hauteur = round(rng.uniform(1.3, 16), 2), round(rng.uniform(3, 12), 2)
        colonnes = min(max(1, int(largeur // (2 * demi[0]))), rng.randint(1, 6))
        rangees = min(max(1, int(hauteur // (2 * demi[1]))), rng.randint(1, 5))
        ox = rng.choice([0, 0, largeur - colonnes * 2 * demi[0]])
        oy = rng.choice([0, 0, hauteur - rangees * 2 * demi[1]])
        return self.pan_grille(pose, largeur, hauteur, colonnes, rangees, ox, oy, azimut)

    def pan_grille(self, pose, largeur, hauteur, colonnes, rangees, ox, oy, azimut):
        """ACAL2162 — le pan rectangulaire et sa grille de modules donnés, sans tirage : ``(svg, modules)``."""
        from apps.calepinage.services.planche_pan import _feuille_de_pan

        demi = (0.55, 0.85) if pose == 'portrait' else (0.85, 0.55)
        pan = dict(pan_de_10_sur_6(pose), azimut_deg=azimut,
                   points=[(0, 0), (largeur, 0), (largeur, hauteur), (0, hauteur)])
        centres = [(round(ox + demi[0] * (2 * i + 1), 3), round(oy + demi[1] * (2 * j + 1), 3))
                   for i in range(colonnes) for j in range(rangees)]
        modules = [dict(m, pan='z1', chaine=None, couleur=None, rang=None, module='z1#%d' % (i + 1))
                   for i, m in enumerate(modules_aux_marges(pan, centres))]
        return _feuille_de_pan(pan, modules, [], [pan], '', []), len(modules)

    def problemes_de_cotes(self, svg):
        """Lot 69 — les (genre, texte) de cote (valeur ou lettre) qui recoupent un module, un trait (rive, autre cote),
        un autre texte, qui sortent de la feuille ou entrent dans la colonne de la légende. Boîtes mesurées."""
        from apps.calepinage.services.planche_pan import COLONNE_X_MM, FORMAT_A4_MM

        motif = r'<line x1="([^"]*)" y1="([^"]*)" x2="([^"]*)" y2="([^"]*)"'
        lignes = [((float(a), float(b)), (float(c), float(d))) for a, b, c, d in re.findall(motif, svg)]
        points = [tuple(float(v) for v in p.split(',')) for p in
                  re.search(r'<polygon points="([^"]*)"', svg).group(1).split()]
        rives = list(zip(points, points[1:] + points[:1]))
        modules = []
        for polygone in modules_dessines(svg):
            coins = [tuple(float(v) for v in p.split(',')) for p in
                     re.search(r'points="([^"]+)"', polygone).group(1).split()]
            modules.append((min(p[0] for p in coins), min(p[1] for p in coins),
                            max(p[0] for p in coins), max(p[1] for p in coins)))
        problemes, toutes = [], []
        for groupe in re.findall(r'<g data-cote="\w">.*?</g>', svg):
            propres = [((float(a), float(b)), (float(c), float(d))) for a, b, c, d in re.findall(motif, groupe)]
            for boite in boites_de_textes(groupe):
                toutes.append(boite)
                if boite[0] < 0 or boite[1] < 0 or boite[3] > FORMAT_A4_MM[1]:
                    problemes.append(('hors de la feuille', boite[4]))
                if boite[2] > COLONNE_X_MM:
                    problemes.append(('dans la colonne de la légende', boite[4]))
                if any(boite[0] < m[2] and m[0] < boite[2] and boite[1] < m[3] and m[1] < boite[3] for m in modules):
                    problemes.append(('sur un module', boite[4]))
                if any(le_trait_croise_la_boite(a, b, boite[:4], 0.0)
                       for a, b in [ligne for ligne in lignes if ligne not in propres] + rives):
                    problemes.append(('sur un trait', boite[4]))
        for i, a in enumerate(toutes):
            for b in toutes[i + 1:]:
                if a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]:
                    problemes.append(('sur un autre texte', a[4] + ' / ' + b[4]))
        return problemes

    def test_lot69_pans_pleins_aucune_valeur_ni_lettre_sur_un_module_un_trait_ou_la_legende(self):
        """Lot 69 (ACAL1935, décision n°5) — pans dont les modules touchent les rives (grilles tirées, graine 7) :
        quand aucune place libre n'existe dans le dessin, la valeur sort du cadre avec un trait de rappel ; ni
        une valeur ni une lettre ne recoupe un module, un trait ou un autre texte, ni n'entre dans la colonne de
        la légende. Les calepinages 73, 84, 201 et 210 ne sont pas reconstruits ici (données absentes du dépôt)."""
        import random

        rng = random.Random(7)
        restes, avec_rappel = [], 0
        for k in range(40):
            svg, _nombre = self.pan_plein(rng)
            avec_rappel += 'data-rappel="1"' in svg
            reste = self.problemes_de_cotes(svg)
            if reste:
                restes.append((k, reste))
        self.assertEqual(restes, [])
        self.assertGreater(avec_rappel, 0)

    def test_lot69_d6_pan_plein_aucune_lettre_ni_cote_sur_le_trait_du_cadre_quatre_orientations(self):
        """Lot 69 D6 — géométrie pure sur pan réel : pour quatre orientations de pan, aucune boîte de lettre (N, E, S,
        O) ni de valeur de cote ne recoupe un trait du cadre du dessin (les modules : voir le test des pans pleins)."""
        import random

        from apps.calepinage.services.planche_pan import CADRE_DESSIN_MM

        x0, y0, x1, y1 = CADRE_DESSIN_MM
        traits = [((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0))]
        fautes = []
        for azimut in (0.0, 90.0, 180.0, 270.0):
            rng = random.Random(7)
            for k in range(50):  # ACAL2162 : le pan 45 (azimut 0) écrivait « 0,00 m » sur le trait gauche
                svg, _nombre = self.pan_plein(rng, azimut)
                for groupe in re.findall(r'<g data-cote="\w">.*?</g>', svg):
                    for boite in boites_de_textes(groupe):
                        if any(le_trait_croise_la_boite(a, b, boite[:4], 0.0) for a, b in traits):
                            fautes.append((azimut, k, boite[4], boite[:4]))
        self.assertEqual(fautes, [])

    def test_lot69_la_valeur_sortie_du_cadre_garde_son_trait_de_rappel_et_sa_cote(self):
        """Lot 69 — la valeur posée hors du dessin reste dans le groupe de SA cote et le trait de rappel part du
        trait de cette cote."""
        import random

        rng = random.Random(7)
        for _ in range(40):
            svg, _nombre = self.pan_plein(rng)
            for groupe in re.findall(r'<g data-cote="\w">.*?</g>', svg):
                if 'data-rappel="1"' not in groupe:
                    continue
                lignes = re.findall(r'<line [^>]*>', groupe)
                self.assertEqual(len(lignes), 2, groupe)
                return
        self.fail('aucun trait de rappel produit')

    def test_lot70_acal2162_cote_sortie_du_cadre_ni_sur_le_titre_ni_sur_la_rose_et_rappel_continu(self):
        """ACAL2162 — pour quatre orientations (les quatre cotes), aucune boîte de lettre ou de valeur ne recoupe le
        titre de la page ni la rose des vents ; le trait de rappel va, sans coupure, du trait de la cote au bord de
        la boîte de sa valeur (écart de 0,6 mm au plus). Le rappel se trouve par sa marque ``data-rappel`` : pointillé
        (4 mm et plus) ou plein (plus court), les deux formes sont couvertes."""
        import random

        titre = next(b for b in boites_de_textes(self.pan_plein(random.Random(7))[0]) if b[4].endswith('plan de pose'))
        rose = (270.0, 148.0, 290.0, 168.0)  # la flèche (x = 281, y = 150 à 162) et sa lettre N
        fautes, rappels, formes = [], 0, set()
        for azimut in (0.0, 90.0, 180.0, 270.0):
            rng = random.Random(7)
            for k in range(40):
                svg, _nombre = self.pan_plein(rng, azimut)
                for groupe in re.findall(r'<g data-cote="\w">.*?</g>', svg):
                    boites = boites_de_textes(groupe)
                    for boite in boites:
                        for nom, zone in (('titre', titre[:4]), ('rose', rose)):
                            if boite[0] < zone[2] and zone[0] < boite[2] and boite[1] < zone[3] and zone[1] < boite[3]:
                                fautes.append((azimut, k, nom, boite[4]))
                    rappel = re.findall(r'<line ([^>]*data-rappel="1"[^>]*)>', groupe)
                    if not rappel:
                        continue
                    rappels += 1
                    formes.add('stroke-dasharray' in rappel[0])
                    a = {n: float(v) for n, v in re.findall(r'([xy]\d)="([^"]*)"', rappel[0])}
                    longueur = math.hypot(a['x2'] - a['x1'], a['y2'] - a['y1'])
                    if (longueur < 4.0) == ('stroke-dasharray' in rappel[0]):  # < 4 mm plein, pointillé >= 4 mm
                        fautes.append((azimut, k, 'rappel de %.2f mm, forme contraire' % longueur, rappel[0]))
                    valeur = next((b for b in boites if b[4].endswith(' m')), None)
                    if valeur is None:
                        fautes.append((azimut, k, 'rappel sans valeur', groupe))
                        continue
                    fin = (a['x2'], a['y2'])
                    ecart = math.hypot(max(valeur[0] - fin[0], 0.0, fin[0] - valeur[2]),
                                       max(valeur[1] - fin[1], 0.0, fin[1] - valeur[3]))
                    if ecart > 0.6:
                        fautes.append((azimut, k, 'rappel coupé de %.1f mm' % ecart, valeur[4]))
        self.assertEqual(fautes, [])
        self.assertEqual(formes, {True, False})

    def test_lot72_acal2162_un_rappel_court_est_un_trait_plein_jusqu_a_sa_valeur(self):
        """ACAL2162 (763, « 0,50 m ») — un rappel pointillé (0,8 / 0,8) de moins de 4 mm n'est qu'un tiret, illisible :
        un rappel court est tracé en trait plein, du trait de sa cote jusqu'à la boîte de sa valeur. Cas fixe, sans
        tirage : pan de 3,04 × 6,76 m plein sud, 2 × 2 modules portrait au coin, rappel de la cote sud ≈ 1 mm."""
        svg, _nombre = self.pan_grille('portrait', 3.04, 6.76, 2, 2, 0, 0, 180.0)
        groupe = re.search(r'<g data-cote="\w">(?:(?!</g>).)*data-rappel="1".*?</g>', svg).group(0)
        rappel = re.findall(r'<line ([^>]*data-rappel="1"[^>]*)>', groupe)
        self.assertEqual(len(rappel), 1, groupe)
        a = {n: float(v) for n, v in re.findall(r'([xy]\d)="([^"]*)"', rappel[0])}
        self.assertLess(math.hypot(a['x2'] - a['x1'], a['y2'] - a['y1']), 4.0, rappel[0])
        self.assertNotIn('stroke-dasharray', rappel[0])
        valeur = next(b for b in boites_de_textes(groupe) if b[4].endswith(' m'))
        self.assertTrue(valeur[0] - 0.01 <= a['x2'] <= valeur[2] + 0.01
                        and valeur[1] - 0.01 <= a['y2'] <= valeur[3] + 0.01, (a, valeur))

    def pan_oriente(self, pose, azimut, colonnes, rangees, marges):
        """ACAL2162 — un pan réaliste : le pan et sa grille de modules tournés ENSEMBLE (aucun module hors du pan),
        ``marges`` = retraits (u début, u fin, v début, v fin) en mètres."""
        from apps.calepinage.services.planche_pan import _feuille_de_pan

        du, dv = (0.55, 0.85) if pose == 'portrait' else (0.85, 0.55)
        largeur, hauteur = colonnes * 2 * du + marges[0] + marges[1], rangees * 2 * dv + marges[2] + marges[3]
        angle = math.radians(azimut - 180.0)

        def tourne(u, v):
            return (u * math.cos(angle) + v * math.sin(angle), -u * math.sin(angle) + v * math.cos(angle))

        pan = dict(pan_de_10_sur_6(pose), azimut_deg=azimut,
                   points=[tourne(*p) for p in ((0, 0), (largeur, 0), (largeur, hauteur), (0, hauteur))])
        centres = [tourne(marges[0] + du * (2 * i + 1), marges[2] + dv * (2 * j + 1))
                   for i in range(colonnes) for j in range(rangees)]
        modules = [dict(m, pan='z1', chaine=None, couleur=None, rang=None, module='z1#%d' % (i + 1))
                   for i, m in enumerate(modules_aux_marges(pan, centres))]
        return _feuille_de_pan(pan, modules, [], [pan], '', [])

    def cotes_sans_valeur_vraie(self, svg):
        """ACAL2162 — les cotes du dessin sans valeur, ou dont la valeur n'est pas celle de la légende."""
        from apps.calepinage.services.planche_pan import SENS_EN_TOUTES_LETTRES

        legende, fautes = texte_de_svg(svg), []
        groupes = re.findall(r'<g data-cote="(\w)">(.*?)</g>', svg)
        # Autant de cotes dessinées que de distances écrites à la légende : aucune cote n'est retirée.
        ecrites = [s for s in SENS_EN_TOUTES_LETTRES.values() if '%s : ' % s in legende]
        self.assertEqual(sorted(SENS_EN_TOUTES_LETTRES[c] for c, _g in groupes), sorted(ecrites))
        for cote, groupe in groupes:
            valeurs = [b[4] for b in boites_de_textes(groupe) if b[4].endswith(' m')]
            if len(valeurs) != 1 or '%s : %s' % (SENS_EN_TOUTES_LETTRES[cote], valeurs[0]) not in legende:
                fautes.append((cote, valeurs, groupe))
        return fautes

    def test_acal2162_aucune_valeur_de_cote_n_est_retiree_du_dessin(self):
        """ACAL2162 — marge pleine ou non, chaque cote garde sa valeur (la vraie) sur le dessin. Pans pleins tirés,
        six graines, quatre orientations ; puis le pan réaliste dont la cote est (0,50 m) n'avait aucune place."""
        import random

        perdues = []
        for graine in (1, 2, 3, 4, 5, 7):
            for azimut in (0.0, 90.0, 180.0, 270.0):
                rng = random.Random(graine)
                for k in range(160):
                    svg, _nombre = self.pan_plein(rng, azimut)
                    perdues += [(graine, azimut, k) + f for f in self.cotes_sans_valeur_vraie(svg)]
        svg = self.pan_oriente('portrait', 0.0, 6, 3, (0.5, 1.0, 0.5, 0.5))
        perdues += [('réaliste',) + f for f in self.cotes_sans_valeur_vraie(svg)]
        self.assertEqual(len(perdues), 0, perdues[:2])

    def test_acal2162_toute_valeur_posee_en_marge_a_son_trait_de_rappel(self):
        """ACAL2162 — chaque fois que la valeur d'une cote est posée en marge (l'une ou l'autre des deux poses), le
        trait de rappel est là (il finit sur la boîte de cette valeur : voir ``lecture_des_cotes``)."""
        import random

        from apps.calepinage.services import planche_pan

        posees = []

        def espion(nom):
            vraie = getattr(planche_pan, nom)

            def joue(*args):
                sortie = vraie(*args)
                trace = sortie if isinstance(sortie, str) else sortie[0]
                if trace != args[0]:
                    posees.append((nom, trace))
                return sortie

            return mock.patch.object(planche_pan, nom, joue)

        with espion('_valeur_dans_la_marge'), espion('_valeur_hors_du_cadre'):
            for graine in (3, 7):
                rng = random.Random(graine)
                for _ in range(100):
                    self.pan_plein(rng, 90.0)
            svg = self.pan_oriente('portrait', 0.0, 6, 3, (0.5, 1.0, 0.5, 0.5))
        self.assertEqual({nom for nom, _trace in posees}, {'_valeur_dans_la_marge', '_valeur_hors_du_cadre'})
        self.assertEqual([p for p in posees if p[1].count('data-rappel="1"') != 1], [])
        # Le pan réaliste : « 0,50 m » (est) fuyait en marge devant un trait de cadre inexistant (x = 196). Le cadre lu
        # d'une seule façon, elle est revenue à sa place normale, contre sa cote : plus rien à relier.
        _cote, valeur, ecart, _voisin, rappel = next(c for c in self.lecture_des_cotes(svg) if c[0] == 'E')
        self.assertEqual((valeur, round(ecart, 1), rappel), ('0,50 m', 0.8, None))

    def pans_realistes(self, graines, nombre, azimuts=(0.0, 90.0, 180.0, 270.0)):
        """ACAL2162 — ``(repère, svg)`` : ``nombre`` pans réalistes par graine (1 à 10 colonnes, 1 à 5 rangées, retraits
        de 0 à 3 m, pan et modules tournés ensemble)."""
        import random

        for graine in graines:
            rng = random.Random(graine)
            for k in range(nombre):
                marges = [rng.choice([0, 0.2, 0.3, 0.5, 1.0, round(rng.uniform(0, 3), 2)]) for _ in range(4)]
                yield (graine, k), self.pan_oriente(rng.choice(['portrait', 'landscape']), rng.choice(azimuts),
                                                    rng.randint(1, 10), rng.randint(1, 5), marges)

    def lecture_des_cotes(self, svg):
        """ACAL2162 — par cote : ``(cote, valeur, ecart, voisin, rappel)`` en mm de feuille. ``ecart`` : de la boîte de
        la valeur au trait de SA cote ; ``voisin`` : au trait le plus proche d'une AUTRE cote qui porte une autre
        valeur ; ``rappel`` : ``(longueur, trou au départ, trou à l'arrivée)`` ou ``None``."""
        def ecart(boite, trait):
            (ax, ay), (bx, by) = trait  # trait horizontal ou vertical : deux rectangles
            return math.hypot(max(boite[0] - max(ax, bx), min(ax, bx) - boite[2], 0.0),
                              max(boite[1] - max(ay, by), min(ay, by) - boite[3], 0.0))

        lues = {}
        for cote, groupe in re.findall(r'<g data-cote="(\w)">(.*?)</g>', svg):
            traits = [((float(a), float(b)), (float(c), float(d)), 'data-rappel' in reste) for a, b, c, d, reste in
                      re.findall(r'<line x1="([^"]*)" y1="([^"]*)" x2="([^"]*)" y2="([^"]*)"([^>]*)>', groupe)]
            lues[cote] = (next(b for b in boites_de_textes(groupe) if b[4].endswith(' m')),
                          next(t[:2] for t in traits if not t[2]), next((t[:2] for t in traits if t[2]), None))
        sortie = []
        for cote, (valeur, trait, rappel) in lues.items():
            voisins = [ecart(valeur, t) for c, (v, t, _r) in lues.items() if c != cote and v[4] != valeur[4]]
            relie = rappel and (math.dist(*rappel), ecart(rappel[0] + rappel[0], trait),
                                ecart(valeur, (rappel[1], rappel[1])))
            sortie.append((cote, valeur[4], ecart(valeur, trait), min(voisins, default=math.inf), relie))
        return sortie

    def test_acal2162_une_valeur_loin_de_sa_cote_a_toujours_son_trait_de_rappel(self):
        """ACAL2162 (3e passe) — une valeur à plus de 4 mm du trait de sa cote (0,8 à 1,2 mm à sa place normale ; à
        4 mm, une autre valeur de 3,2 mm de haut tiendrait entre les deux) lui est reliée, de la cote à la valeur, quel
        que soit le chemin qui l'a déplacée. Quatre graines, huit azimuts. Avant : 1 686 cotes sur 6 000 sans lien."""
        fautes, deplacees = [], 0
        for repere, svg in self.pans_realistes((1, 2, 3, 7), 60, (0., 90., 180., 270., 135., 225., 160., 200.)):
            for cote, valeur, ecart, _voisin, rappel in self.lecture_des_cotes(svg):
                deplacees += ecart > 4.0
                if (ecart > 4.0 and rappel is None) or (rappel and max(rappel[1:]) > 0.05):
                    fautes.append((repere, cote, valeur, round(ecart, 1), rappel))
        self.assertGreater(deplacees, 50)
        self.assertEqual(len(fautes), 0, fautes[:3])

    def test_acal2162_aucune_valeur_ne_se_lit_sur_la_cote_voisine(self):
        """ACAL2162 (3e passe) — sans trait de rappel, une valeur n'est jamais plus près du trait d'une AUTRE cote (qui
        porte une autre valeur) que du sien : le client lisait une fausse distance. Cas mesuré (graine 1, pan 93) : le
        « 0,50 m » du Sud écrit contre la rive ouest, à côté de la cote Ouest « 0,00 m » ; puis quatre graines."""
        mesure = self.pan_oriente('landscape', 180.0, 9, 4, (0, 0.5, 0.5, 1.84))
        fautes = []
        for repere, svg in [('pan 93', mesure)] + list(self.pans_realistes(
                (1, 2, 3, 7), 60, (0., 90., 180., 270., 135., 225., 160., 200.))):
            fautes += [(repere, cote, valeur, round(ecart, 1), round(voisin, 1))
                       for cote, valeur, ecart, voisin, rappel in self.lecture_des_cotes(svg)
                       if rappel is None and voisin < ecart]
        self.assertEqual(len(fautes), 0, fautes[:3])

    def test_acal2162_la_place_choisie_est_libre_et_la_plus_proche(self):
        """ACAL2162 (3e passe) — sur des pans réalistes, ni valeur ni lettre sur un module, un trait, un autre texte ou
        la légende ; aucun rappel ne traverse un texte ; et la place choisie est une place PROCHE : la moitié des
        rappels font moins de 15 mm, et moins d'un sur cent dépasse 100 mm."""
        fautes, longueurs = [], []
        for repere, svg in self.pans_realistes((1, 2, 3, 7), 60):
            fautes += [(repere, p) for p in self.problemes_de_cotes(svg)]
            textes = boites_de_textes(svg)
            for a, b, c, d in re.findall(r'<line x1="([^"]*)" y1="([^"]*)" x2="([^"]*)" y2="([^"]*)" data-rappel', svg):
                fautes += [(repere, 'rappel sur', t[4]) for t in textes
                           if le_trait_croise_la_boite((float(a), float(b)), (float(c), float(d)), t[:4], -0.01)]
            longueurs += [r[4][0] for r in self.lecture_des_cotes(svg) if r[4]]
        self.assertEqual(len(fautes), 0, fautes[:3])
        longueurs.sort()
        self.assertLess(longueurs[len(longueurs) // 2], 15.0)
        self.assertLess(sum(1 for v in longueurs if v > 100.0) * 100, len(longueurs))

    def test_acal2162_le_cadre_du_dessin_est_celui_que_le_dessin_occupe(self):
        """ACAL2162 (3e passe) — ``CADRE_DESSIN_MM`` se lit d'une seule façon, ``(x0, y0, x1, y1)`` : un pan large
        touche ses bords gauche et droit, un pan haut ses bords haut et bas. Lu aussi comme (x, y, largeur, hauteur), il
        faisait fuir les cotes devant deux traits inexistants (x = 196 et y = 148)."""
        from apps.calepinage.services.planche_pan import CADRE_DESSIN_MM

        for axe, colonnes, rangees in ((0, 10, 1), (1, 1, 5)):
            svg = self.pan_oriente('portrait', 180.0, colonnes, rangees, (0.5, 0.5, 0.5, 0.5))
            contour = [float(p.split(',')[axe]) for p in re.search(r'<polygon points="([^"]*)"', svg).group(1).split()]
            self.assertAlmostEqual(min(contour), CADRE_DESSIN_MM[axe], places=2)
            self.assertAlmostEqual(max(contour), CADRE_DESSIN_MM[axe + 2], places=2)

    def test_lot69_aucune_cote_ni_lettre_dans_la_colonne_de_la_legende(self):
        """Lot 69 — ACAL1935 : une cote sur un pan qui remplit la largeur du dessin (valeur et lettre poussées vers
        l'est) ne passe jamais dans la colonne de la légende (x ≥ 214 mm), même sortie du cadre."""
        import random

        rng = random.Random(11)
        for _ in range(25):
            svg, _nombre = self.pan_plein(rng)
            for groupe in re.findall(r'<g data-cote="\w">.*?</g>', svg):
                for x0, _y0, x1, _y1, texte in boites_de_textes(groupe):
                    self.assertLessEqual(x1, 214.0, texte)

    def test_lot69_un_texte_sur_le_trait_du_cadre_s_ecarte_d_au_moins_3_mm(self):
        """Lot 69 — D6 : la lettre « O » posée sur le trait gauche du cadre, et « 2,66 m » collé au trait droit, sont
        poussées à 3 mm au moins du cadre ; la valeur écrite ne change pas ; sans pose libre le texte reste en place."""
        from apps.calepinage.services.planche_chaines import ecarter_du_cadre

        cadre = (10.0, 24.0, 196.0, 148.0)
        trace = ('<text x="9.5" y="60" font-size="3.2">O</text>'
                 '<text x="190" y="80" font-size="3.2" text-anchor="middle">2,66 m</text>')
        sortie = ecarter_du_cadre(trace, cadre, lambda boite: True)
        boites = boites_de_textes(sortie)
        self.assertEqual([b[4] for b in boites], ['O', '2,66 m'])
        lettre, valeur = boites
        self.assertTrue(lettre[2] <= 10.0 - 3.0 + 1e-6 or lettre[0] >= 10.0 + 3.0, lettre)
        self.assertTrue(valeur[0] >= 196.0 + 3.0 or valeur[2] <= 196.0 - 3.0 + 1e-6, valeur)
        self.assertEqual(ecarter_du_cadre(trace, cadre, lambda boite: False), trace)

    def feuille_large(self, largeur, hauteur, pose, centres):
        """Un grand pan (échelle de feuille réduite) : mêmes modules que ``feuille``,
        pan de ``largeur`` × ``hauteur`` m."""
        from apps.calepinage.services.planche_pan import _feuille_de_pan

        pan = pan_de_10_sur_6(pose)
        pan['points'] = [(0.0, 0.0), (largeur, 0.0), (largeur, hauteur), (0.0, hauteur)]
        modules = [dict(m, pan='z1', chaine=None, couleur=None, rang=None, module='z1#%d' % (i + 1))
                   for i, m in enumerate(modules_aux_marges(pan, centres))]
        return _feuille_de_pan(pan, modules, [], [pan], '', [])

    def recouvrements_de_numeros(self, svg):
        """Les (texte de cote, numéro) dont les boîtes se recoupent."""
        cotes = [b for g in re.findall(r'<g data-cote="\w">.*?</g>', svg) for b in boites_de_textes(g)]
        numeros = [b for b in boites_de_textes(svg) if b not in cotes and b[4].isdigit()]
        return [(a[4], n[4]) for a in cotes for n in numeros
                if a[0] < n[2] and n[0] < a[2] and a[1] < n[3] and n[1] < a[3]]

    def test_lettre_o_et_valeur_ne_recouvrent_pas_un_numero_de_module(self):
        """Lot 11 — grand pan (40 m), module à 5 cm de la rive ouest : la valeur « 0,05 m » (plus large que la cote)
        et la lettre O passaient sur le numéro « 1 » du module."""
        svg = self.feuille_large(40.0, 6.0, 'portrait', [(0.6, 3.0)])
        self.assertEqual(self.recouvrements_de_numeros(svg), [])

    def test_balayage_de_300_toits_sans_cote_sur_un_numero(self):
        """Lot 11 — balayage déterministe (graine 2026) : grands pans, modules près des rives."""
        import random

        rng = random.Random(2026)
        restes = []
        for k in range(300):
            pose = rng.choice(['portrait', 'landscape'])
            demi = (0.55, 0.85) if pose == 'portrait' else (0.85, 0.55)
            largeur, hauteur = round(rng.uniform(8, 45), 1), round(rng.uniform(4, 15), 1)
            centres = []
            for _ in range(rng.randint(1, 4)):
                cx = round(rng.choice([demi[0] + rng.uniform(0, 0.4), rng.uniform(demi[0], largeur - demi[0])]), 2)
                cy = round(rng.uniform(demi[1], hauteur - demi[1]), 2)
                if all(abs(cx - o[0]) >= 2 * demi[0] + 0.02 or abs(cy - o[1]) >= 2 * demi[1] + 0.02 for o in centres):
                    centres.append((cx, cy))
            reste = self.recouvrements_de_numeros(self.feuille_large(largeur, hauteur, pose, centres))
            if reste:
                restes.append((k, reste))
        self.assertEqual(restes, [])
