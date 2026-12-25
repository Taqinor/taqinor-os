"""ACAL263 - la planche et ses sorties cotent chaque pan avec SON module.

``modules[]`` (schema CALX82) est resolu par ``geometry.moduleId`` via
``io_layout.module_du_pan`` ; le kit moteur par puissance (``panelWatt``)
n'est plus qu'un repli quand le pan ne designe aucun modele du catalogue.
Essais purs (aucune base).
"""
import copy
import math
import re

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

from .test_cal171_planche import LAYOUT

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
