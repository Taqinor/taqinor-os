"""CAL172 — nord, échelle, légende et orientations sur la planche.

Essais PURS (ni base, ni WeasyPrint). La garantie qui compte est la dernière :
un pan dont l'azimut n'est pas connu n'affiche PAS « 0° ». Le zéro d'une mesure
absente est un mensonge lisible — et c'est exactement celui qu'un plan imprimé
propage jusqu'au chantier.

Run :
    python manage.py test apps.calepinage.tests.test_cal172_legende -v2
"""
from django.test import SimpleTestCase

# ACAL328 — la légende est un détail d'implémentation de la planche (son
# seul faux appelant, le rendu matplotlib AO, est parqué) : préfixée `_`.
from apps.calepinage.services.planche import _entrees_de_legende as entrees_de_legende
from apps.calepinage.services.planche import (
    CONTENU_IMPLANTATION, CONTENU_POSE, CONTENU_TOITURE, VERT_MODULE, VERT_MODULE_FOND,
    LARGEUR_BARRE_MM, geometrie_de_planche,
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
        self.assertNotIn('Zone interdite ou réservée', libelles)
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
        layout['zones'] = [dict(LAYOUT['zones'][0], existant=True,
                                anneeMiseEnService=2019)]
        libelles = self.libelles(layout)
        rang = libelles.index('Module posé')
        self.assertEqual(
            libelles[rang + 1],
            'Module existant (déjà posé) — mis en service en 2019')


class OrientationTest(SimpleTestCase):
    def test_les_deux_mesures_connues_sont_ecrites(self):
        pan = geometrie_de_planche(LAYOUT)['pans'][0]
        self.assertEqual(_texte_d_orientation(pan),
                         'Pan Sud — azimut 180° · inclinaison 15°')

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
