"""CAL172 — nord, échelle, légende et orientations sur la planche.

Essais PURS (ni base, ni WeasyPrint). La garantie qui compte est la dernière :
un pan dont l'azimut n'est pas connu n'affiche PAS « 0° ». Le zéro d'une mesure
absente est un mensonge lisible — et c'est exactement celui qu'un plan imprimé
propage jusqu'au chantier.

Run :
    python manage.py test apps.calepinage.tests.test_cal172_legende -v2
"""
import html
import re

from django.test import SimpleTestCase

# ACAL328 — la légende est un détail d'implémentation de la planche (son
# seul faux appelant, le rendu matplotlib AO, est parqué) : préfixée `_`.
from apps.calepinage.services.planche import _entrees_de_legende as entrees_de_legende
from apps.calepinage.services.planche import (
    CONTENU_IMPLANTATION, CONTENU_POSE, CONTENU_TOITURE, GRIS_MODULE, GRIS_MODULE_FOND,
    VERT_MODULE, VERT_MODULE_FOND,
    FORMAT_A3_MM, LARGEUR_BARRE_MM, MARGE_MM, geometrie_de_planche,
    _lignes_d_orientation, _longueur_de_barre, svg_de_planche,
    _texte_d_orientation,
)
from apps.calepinage.tests.test_cal171_planche import LAYOUT


class LegendeTest(SimpleTestCase):
    def test_ne_liste_que_ce_qui_est_dessine(self):
        libelles = [e[2] for e in
                    entrees_de_legende(geometrie_de_planche(LAYOUT))]
        self.assertIn('Contour relevé', libelles)
        self.assertIn('Pan de toiture', libelles)
        self.assertIn('Module posé', libelles)
        self.assertIn('Obstacle relevé', libelles)
        # Aucune zone interdite dans ce document : aucune entrée non plus.
        self.assertNotIn('Zone laissée libre (sans panneau)', libelles)
        self.assertNotIn('Obstacle à confirmer', libelles)

    def test_le_plan_de_pose_nomme_ses_modules(self):
        # R58 obs. 2 — le plan de pose DESSINE les modules (`_corps_feuille_toit`) : la légende les nomme, du même
        # tracé que le plan (trait vert, fond vert) ; le plan de toiture, qui ne les dessine pas, reste sans.
        geometrie = geometrie_de_planche(LAYOUT)
        pose = entrees_de_legende(geometrie, CONTENU_POSE)
        self.assertEqual([e[:3] for e in pose if e[2] == 'Module posé'],
                         [(VERT_MODULE, VERT_MODULE_FOND, 'Module posé')])
        implantation = entrees_de_legende(geometrie, CONTENU_IMPLANTATION)
        self.assertEqual([e for e in implantation if e[2] == 'Module posé'],
                         [e for e in pose if e[2] == 'Module posé'])
        self.assertNotIn('Module posé',
                         [e[2] for e in entrees_de_legende(geometrie, CONTENU_TOITURE)])
        svg = svg_de_planche(geometrie, contenu=CONTENU_POSE)
        self.assertIn('Module posé<', svg)

    def test_un_obstacle_non_releve_ajoute_son_entree(self):
        layout = dict(LAYOUT)
        zone = dict(LAYOUT['zones'][0])
        zone['obstacles'] = [dict(LAYOUT['zones'][0]['obstacles'][0],
                                  provenance='PLAN')]
        layout['zones'] = [zone]
        libelles = [e[2] for e in
                    entrees_de_legende(geometrie_de_planche(layout))]
        self.assertIn('Obstacle à confirmer', libelles)


class LegendeModuleExistantTest(SimpleTestCase):
    """ACAL575 - l'entree « existant » n'apparait qu'avec un pan existant,
    APRES « Module pose »."""

    def libelles(self, layout):
        return [e[2] for e in
                entrees_de_legende(geometrie_de_planche(layout))]

    def test_pas_d_entree_sans_pan_existant(self):
        self.assertFalse([libelle for libelle in self.libelles(LAYOUT)
                          if 'existant' in libelle])

    def test_l_entree_suit_module_pose(self):
        layout = dict(LAYOUT)
        neuf = dict(LAYOUT['zones'][0], id='z2', label='Pan neuf')
        layout['zones'] = [dict(LAYOUT['zones'][0], existant=True,
                                anneeMiseEnService=2019), neuf]
        libelles = self.libelles(layout)
        rang = libelles.index('Module posé')
        self.assertEqual(
            libelles[rang + 1],
            'Module existant (déjà posé) — mis en service en 2019')

    def test_un_pan_existant_seul_n_a_pas_d_entree_verte(self):
        # R58 obs. 2 — l'entrée porte la couleur RÉELLEMENT dessinée : des modules
        # existants seuls sont dessinés en gris, aucune entrée verte ne les nomme.
        layout = dict(LAYOUT)
        layout['zones'] = [dict(LAYOUT['zones'][0], existant=True)]
        for contenu in (CONTENU_IMPLANTATION, CONTENU_POSE):
            entrees = entrees_de_legende(geometrie_de_planche(layout), contenu)
            self.assertEqual([e[:3] for e in entrees if 'existant' in e[2]],
                             [(GRIS_MODULE, GRIS_MODULE_FOND, 'Module existant (déjà posé)')])
            self.assertFalse([e for e in entrees if e[0] == VERT_MODULE])


class OrientationTest(SimpleTestCase):
    def test_les_deux_mesures_connues_sont_ecrites(self):
        pan = geometrie_de_planche(LAYOUT)['pans'][0]
        self.assertEqual(_texte_d_orientation(pan),
                         'Pan Sud — azimut 180° · inclinaison 15°')

    def test_r92_14_un_pan_est_ouest_s_ecrit_par_versant(self):
        panneaux = [{'cx': 1.2 * rang, 'cy': 0.0, 'n': rang + 1,
                     'face': 'E' if rang < 3 else 'W'} for rang in range(5)]
        layout = {'outline': LAYOUT['outline'], 'panelWatt': 550,
                  'zones': [{'id': 'eo', 'label': 'Pan EO',
                             'vertices': LAYOUT['zones'][0]['vertices'],
                             'geometry': {'family': 'eastwest',
                                          'azimuthDeg': 90.0, 'tiltDeg': 10.0,
                                          'count': 5, 'panels': panneaux}}]}
        texte = _texte_d_orientation(
            geometrie_de_planche(layout)['pans'][0])
        self.assertEqual(
            texte, 'Pan EO — versant Est : 3 panneaux, 1,65 kWc · '
                   'versant Ouest : 2 panneaux, 1,1 kWc · inclinaison 10°')

    def test_p1_les_deux_versants_se_lisent_en_entier_dans_la_feuille(self):
        """P1 (relecture du PDF) — la ligne « versant Est … · versant Ouest … » sortait du bord droit de la feuille :
        sur les trois plans, chaque texte du bandeau finit avant la marge et les deux versants se relisent entiers."""
        panneaux = [{'cx': 1.2 * rang, 'cy': 0.0, 'n': rang + 1, 'face': 'E' if rang < 10 else 'W'}
                    for rang in range(20)]
        layout = {'outline': LAYOUT['outline'], 'panelWatt': 720,
                  'zones': [{'id': 'eo', 'label': 'Pan EO', 'vertices': LAYOUT['zones'][0]['vertices'],
                             'geometry': {'family': 'eastwest', 'azimuthDeg': 90.0, 'tiltDeg': 10.0,
                                          'count': 20, 'panels': panneaux}}]}
        for contenu in (CONTENU_IMPLANTATION, CONTENU_POSE, CONTENU_TOITURE):
            svg = svg_de_planche(geometrie_de_planche(layout), titre='Plan', contenu=contenu)
            textes = re.findall(r'<text x="([^"]*)" y="[^"]*" font-size="([^"]*)" fill="[^"]*">([^<]*)</text>', svg)
            textes = [(x, corps, html.unescape(texte)) for x, corps, texte in textes]
            lus = ' '.join(texte for _x, _corps, texte in textes)
            for attendu in ('versant Est : 10 panneaux, 7,2 kWc', 'versant Ouest : 10 panneaux, 7,2 kWc',
                            'inclinaison 10°'):
                self.assertIn(attendu, lus, contenu)
            for x, corps, texte in textes:
                self.assertLessEqual(float(x) + 0.6 * float(corps) * len(texte), FORMAT_A3_MM[0] - MARGE_MM,
                                     (contenu, texte))

    def test_un_pan_sans_azimut_n_affiche_jamais_zero_degre(self):
        layout = {'outline': LAYOUT['outline'],
                  'zones': [{'id': 'z1', 'label': 'Pan sans relevé',
                             'vertices': LAYOUT['zones'][0]['vertices']}]}
        geometrie = geometrie_de_planche(layout)
        self.assertEqual(_texte_d_orientation(geometrie['pans'][0]), '')
        self.assertEqual(_lignes_d_orientation(geometrie), ())
        svg = svg_de_planche(geometrie, titre='Sans relevé')
        self.assertNotIn('azimut', svg)
        self.assertNotIn('0°', svg)

    def test_une_seule_mesure_connue_n_invente_pas_l_autre(self):
        layout = {'outline': LAYOUT['outline'],
                  'zones': [{'id': 'z1', 'label': 'Pan',
                             'pitchDeg': 12.5,
                             'vertices': LAYOUT['zones'][0]['vertices']}]}
        pan = geometrie_de_planche(layout)['pans'][0]
        self.assertEqual(_texte_d_orientation(pan), 'Pan — inclinaison 12,5°')


class BarreEchelleTest(SimpleTestCase):
    def test_la_barre_porte_une_longueur_ronde_qui_tient(self):
        metres, millimetres = _longueur_de_barre(4.0)
        self.assertIn(metres, (1.0, 2.0, 5.0, 10.0))
        self.assertLessEqual(millimetres, LARGEUR_BARRE_MM)

    def test_un_terrain_immense_garde_une_barre_bornee(self):
        metres, millimetres = _longueur_de_barre(0.05)
        self.assertLessEqual(millimetres, LARGEUR_BARRE_MM)
        self.assertGreater(metres, 0.0)


class PlancheCompleteTest(SimpleTestCase):
    def setUp(self):
        self.svg = svg_de_planche(geometrie_de_planche(LAYOUT),
                                  titre='Toiture atelier')

    def test_le_nord_et_l_echelle_sont_sur_la_planche(self):
        self.assertIn('>N</text>', self.svg)
        self.assertIn('LÉGENDE', self.svg)
        self.assertIn('ORIENTATION DES PANS', self.svg)

    def test_la_barre_graphique_reste_la_reference(self):
        # CAL194 a ajouté une échelle NOMMÉE (le pack réglementaire l'exige),
        # mais elle ne REMPLACE pas la barre : « 1/200 » devient faux dès la
        # première photocopie A3 -> A4. La barre est donc toujours là, et la
        # fraction porte sa condition de validité.
        self.assertIn('<rect x="14" y="', self.svg)  # la barre d'échelle
        # L'apostrophe est échappée dans le SVG (`&#x27;`) : on cherche donc
        # le texte tel qu'il est RÉELLEMENT écrit dans le document.
        self.assertIn('barre d&#x27;échelle', self.svg)
        self.assertIn('non réduit', self.svg)
