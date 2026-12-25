"""CALX85 — le contrat des obstacles NON rectangulaires du document v2.

CE QUE CE FICHIER GARDE
-----------------------
`$defs/obstacle` ne décrivait qu'un rectangle centré, et le code n'a aucune
autre forme (`apps/web/src/scripts/roofPro11/types.ts`, `obstaclesUi.ts` ne
dessine qu'un anneau rectangulaire) : une cheminée ronde et un édicule
biscornu passaient l'un comme l'autre pour des rectangles. CALX85 ouvre le
polygone et le cercle. Trois promesses sont affirmées ici :

1. **Les trois clés sont ADDITIVES.** Un obstacle SANS `forme` se relit comme
   le RECTANGLE d'aujourd'hui, byte pour byte ; l'`exemple` du schéma n'a pas
   bougé.
2. **Une forme porte sa géométrie, ou elle est REFUSÉE.** Un `polygone` sans
   `contour` d'au moins trois sommets, un `cercle` sans `rayonM` : refusés en
   nommant le champ, par la porte d'import RÉELLE
   (``services/io_layout.py::valider_document``). Aucun rayon n'est arrondi
   depuis le rectangle, aucun contour n'est fabriqué (D-CALX 7).
3. **Le dégagement par type n'est pas touché.** `CLEARANCE_BY_TYPE` (PV61)
   s'applique autour de la forme RÉELLE ; le schéma n'en porte aucune valeur.

`EXEMPLE_OBSTACLES` ci-dessous est le tableau que les lanes 3D (`apps/web`)
liront TEL QUEL : les TROIS formes, plus l'obstacle historique sans `forme`.
Ses coordonnées sont des valeurs d'EXEMPLE, dans le repère de l'exemple du
schéma.

Run :
    python manage.py test apps.calepinage.tests.test_calx85_obstacle_formes
"""
from __future__ import annotations

import copy
import json
import pathlib

from django.test import SimpleTestCase

from .test_pret_a_envoyer import _Document, _forme_du_contrat

from apps.calepinage.services.io_layout import (
    ImportLayoutRefuse, valider_document,
)
from apps.calepinage.services.planche_mentions import NOMS_D_OBSTACLES

ECHANTILLONS = (pathlib.Path(__file__).resolve().parents[1]
                / 'contract_samples')
SCHEMA = json.loads((ECHANTILLONS / 'roof_layout_v2.schema.json')
                    .read_text(encoding='utf-8'))

#: Les QUATRE états que le document sait porter depuis CALX85 : l'obstacle
#: historique (aucune `forme` — lu comme un rectangle), le rectangle
#: explicite, le polygone et le cercle.
EXEMPLE_OBSTACLES = [
    {
        'id': 'obs-1',
        'centerLng': 3.0,
        'centerLat': 2.0,
        'lengthM': 0.8,
        'widthM': 0.8,
        'type': 'cheminee',
        'heightM': 1.2,
        'provenance': 'RELEVE',
    },
    {
        'id': 'obs-2',
        'forme': 'rectangle',
        'centerLng': 5.0,
        'centerLat': 2.0,
        'lengthM': 1.2,
        'widthM': 0.6,
        'type': 'ventilation',
        'provenance': 'RELEVE',
    },
    {
        'id': 'obs-3',
        'forme': 'polygone',
        'contour': [[6.0, 3.0], [7.2, 3.0], [7.2, 4.1], [6.6, 4.6],
                    [6.0, 4.1]],
        'centerLng': 6.6,
        'centerLat': 3.8,
        'type': 'edicule',
        'provenance': 'RELEVE',
    },
    {
        'id': 'obs-4',
        'forme': 'cercle',
        'centerLng': 8.0,
        'centerLat': 1.5,
        'rayonM': 0.35,
        'type': 'cheminee',
        'provenance': 'RELEVE',
    },
]


def document_avec_formes():
    """L'exemple du schéma, augmenté du fragment de CALX85."""
    document = copy.deepcopy(SCHEMA['exemple'])
    document['zones'][0]['obstacles'] = copy.deepcopy(EXEMPLE_OBSTACLES)
    return document


def validateur():
    """Le validateur 2020-12 — `jsonschema` importé en FONCTION-LOCALE."""
    from jsonschema import Draft202012Validator

    return Draft202012Validator(SCHEMA)


def erreurs(document):
    return [(list(erreur.absolute_path), erreur.message)
            for erreur in validateur().iter_errors(document)]


class CleAdditiveTest(SimpleTestCase):
    """`forme`, `contour` et `rayonM` sont OPTIONNELLES."""

    def test_le_schema_reste_bien_forme(self):
        from jsonschema import Draft202012Validator

        Draft202012Validator.check_schema(SCHEMA)

    def test_l_exemple_du_schema_ne_porte_aucune_forme(self):
        """La preuve que le document historique n'a pas été réécrit."""
        for zone in SCHEMA['exemple'].get('zones', []):
            for obstacle in zone.get('obstacles', []):
                self.assertNotIn('forme', obstacle)
                self.assertNotIn('contour', obstacle)
                self.assertNotIn('rayonM', obstacle)

    def test_un_obstacle_sans_forme_reste_lu_comme_un_rectangle(self):
        """Le cas d'aujourd'hui : aucune clé de forme, aucun refus."""
        self.assertEqual(erreurs(SCHEMA['exemple']), [])
        valider_document(copy.deepcopy(SCHEMA['exemple']))
        historique = EXEMPLE_OBSTACLES[0]
        self.assertNotIn('forme', historique)
        for cle in ('centerLng', 'centerLat', 'lengthM', 'widthM'):
            self.assertIn(cle, historique)

    def test_un_document_avec_les_trois_formes_est_valide(self):
        self.assertEqual(erreurs(document_avec_formes()), [])

    def test_obs_types_neufs_passent_la_porte_et_sont_nommes(self):
        for nom, libelle in (('fenetre_toit', 'Fenêtre de toit'),
                             ('chauffe_eau_solaire', 'Chauffe-eau solaire')):
            document = document_avec_formes()
            document['zones'][0]['obstacles'][0]['type'] = nom
            self.assertEqual(erreurs(document), [])
            valider_document(document)
            self.assertEqual(NOMS_D_OBSTACLES[nom], libelle)

    def test_retirer_les_cles_rend_le_document_de_depart(self):
        """Définition opérationnelle d'« additif » : rien d'autre ne change."""
        document = document_avec_formes()
        document['zones'][0]['obstacles'] = copy.deepcopy(
            SCHEMA['exemple']['zones'][0]['obstacles'])
        self.assertEqual(document, SCHEMA['exemple'])


class LesTroisFormesTest(SimpleTestCase):
    """L'énumération est FERMÉE, et l'exemple les exerce toutes."""

    def setUp(self):
        self.obstacle = SCHEMA['$defs']['obstacle']

    def test_l_enumeration_est_fermee(self):
        self.assertEqual(self.obstacle['properties']['forme']['enum'],
                         ['rectangle', 'polygone', 'cercle'])

    def test_l_exemple_exerce_les_trois_formes(self):
        formes = {obstacle['forme'] for obstacle in EXEMPLE_OBSTACLES
                  if 'forme' in obstacle}
        self.assertEqual(formes, {'rectangle', 'polygone', 'cercle'})

    def test_l_exemple_garde_l_obstacle_historique(self):
        sans_forme = [obstacle for obstacle in EXEMPLE_OBSTACLES
                      if 'forme' not in obstacle]
        self.assertTrue(
            sans_forme,
            "Sans un obstacle SANS `forme`, l'exemple ne prouverait pas que "
            'le rectangle implicite survit.')

    def test_aucun_degagement_ni_dimension_par_defaut(self):
        for nom in ('forme', 'contour', 'rayonM'):
            sous_schema = self.obstacle['properties'][nom]
            for interdit in ('default', 'examples'):
                self.assertNotIn(
                    interdit, sous_schema,
                    f'`{nom}` porte « {interdit} » : le schéma livrerait une '
                    f'géométrie que personne n’a relevée.')
        self.assertNotIn('dégagement', json.dumps(self.obstacle).lower())

    def test_un_polygone_exige_trois_sommets_dans_sa_definition(self):
        self.assertEqual(self.obstacle['properties']['contour']['minItems'], 3)


class RefusNommeLeChampTest(SimpleTestCase):
    """C'est la porte d'import RÉELLE qui refuse, et elle nomme le champ."""

    def _refus(self, document):
        with self.assertRaises(ImportLayoutRefuse) as capture:
            valider_document(document)
        return capture.exception

    def test_le_document_de_l_exemple_passe_la_porte(self):
        valider_document(document_avec_formes())

    def test_un_polygone_sans_contour_nomme_la_cle_contour(self):
        document = document_avec_formes()
        del document['zones'][0]['obstacles'][2]['contour']
        refus = self._refus(document)
        self.assertEqual(refus.champ, 'zones.0.obstacles.2')
        self.assertIn('contour', str(refus))

    def test_un_polygone_a_deux_sommets_nomme_la_cle_contour(self):
        document = document_avec_formes()
        document['zones'][0]['obstacles'][2]['contour'] = [[6.0, 3.0],
                                                           [7.2, 3.0]]
        refus = self._refus(document)
        self.assertIn('contour', refus.champ)

    def test_un_cercle_sans_rayon_nomme_la_cle_rayon(self):
        document = document_avec_formes()
        del document['zones'][0]['obstacles'][3]['rayonM']
        refus = self._refus(document)
        self.assertEqual(refus.champ, 'zones.0.obstacles.3')
        # ACAL2062 (rejeu 15, restes) : la clé manquante dite en mots, jamais son nom technique.
        self.assertIn('il manque rayon (m)', str(refus),
                      "Aucun rayon n'est arrondi depuis le rectangle : le "
                      'message doit nommer la clé manquante.')

    def test_un_rayon_a_zero_nomme_le_champ(self):
        document = document_avec_formes()
        document['zones'][0]['obstacles'][3]['rayonM'] = 0
        refus = self._refus(document)
        self.assertIn('rayonM', refus.champ)

    def test_une_forme_inconnue_nomme_le_champ_forme(self):
        document = document_avec_formes()
        document['zones'][0]['obstacles'][1]['forme'] = 'ellipse'
        refus = self._refus(document)
        self.assertEqual(refus.champ, 'zones.0.obstacles.1.forme')
        self.assertIn('ellipse', str(refus))

    def test_un_rectangle_explicite_n_exige_ni_contour_ni_rayon(self):
        document = document_avec_formes()
        rectangle = document['zones'][0]['obstacles'][1]
        self.assertNotIn('contour', rectangle)
        self.assertNotIn('rayonM', rectangle)
        valider_document(document)

    def test_un_sommet_a_trois_nombres_est_refuse(self):
        document = document_avec_formes()
        document['zones'][0]['obstacles'][2]['contour'][0] = [6.0, 3.0, 1.0]
        refus = self._refus(document)
        self.assertIn('contour', refus.champ)


#: Un pan carré d'environ 9 m × 11 m (sommets [lng, lat]).
PAN_A = [[-7.5900, 33.5700], [-7.5899, 33.5700], [-7.5899, 33.5701],
         [-7.5900, 33.5701]]


class ObstacleHorsPanTest(SimpleTestCase):
    """ACAL863 — dedans ou dehors, aucune distance écrite."""

    def _controle(self, *obstacles, vertices=PAN_A):
        from apps.calepinage.services.pret_a_envoyer import (
            controle_obstacle_hors_pan,
        )

        zone = {'id': 'a', 'label': 'A', 'vertices': vertices,
                'obstacles': list(obstacles)}
        controle = controle_obstacle_hors_pan(_Document([zone]))
        _forme_du_contrat(self, [controle])
        return controle

    def test_rectangle_dont_un_coin_depasse(self):
        # Centre DEDANS (1 m du bord nord), 4 m nord-sud : le coin sort.
        # Mutant « le seul centre » ⇒ ok, échec.
        cheminee = {'type': 'cheminee', 'centerLat': 33.57009,
                    'centerLng': -7.58995, 'lengthM': 4.0, 'widthM': 1.0}
        controle = self._controle(cheminee)
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertEqual(controle['valeur_texte'],
                         'Cheminée / souche dépasse du pan A')
        # ACAL1971 — le geste nomme l'obstacle et le pan.
        self.assertEqual(controle['geste'],
                         "Sélectionnez l'obstacle « Cheminée / souche » "
                         'et ramenez-le dans le pan A')
        self.assertNotRegex(controle['valeur_texte'], r'\d')

    def test_pan_deja_nomme_pan_aucun_mot_double(self):
        # T4-B4-012 — « dépasse du pan Pan Sud » : un pan dont le nom dit
        # déjà « Pan » n'est pas re-préfixé.
        from apps.calepinage.services.pret_a_envoyer import (
            controle_obstacle_hors_pan,
        )

        cheminee = {'type': 'cheminee', 'centerLat': 33.57009,
                    'centerLng': -7.58995, 'lengthM': 4.0, 'widthM': 1.0}
        zone = {'id': 'a', 'label': 'Pan Sud', 'vertices': PAN_A,
                'obstacles': [cheminee]}
        controle = controle_obstacle_hors_pan(_Document([zone]))
        self.assertEqual(controle['valeur_texte'],
                         'Cheminée / souche dépasse du pan Sud')

    def test_document_ancien_l_obstacle_est_juge_au_pan_de_son_centre(self):
        """Rangé au pan A, centré dans le pan B : c'est B qui le juge et qui est nommé, sans réécrire le
        document. Un pan verrouillé ne reçoit rien ; centre hors de tout pan : le pan le plus proche."""
        import copy

        from apps.calepinage.services.pret_a_envoyer import (
            controle_obstacle_hors_pan,
        )

        pan_b = [[lng + 0.0002, lat] for lng, lat in PAN_A]
        # (est du pan B, nord-sud m, B verrouillé, texte attendu ou None quand tout va bien).
        cas = ((-7.58975, 2.0, False, None),
               (-7.58975, 40.0, False, 'Cheminée / souche dépasse du pan B'),
               (-7.58975, 2.0, True, 'Cheminée / souche dépasse du pan A'),
               (-7.58982, 2.0, False, 'Cheminée / souche dépasse du pan B'),
               (-7.58988, 2.0, False, 'Cheminée / souche dépasse du pan A'))
        for lng, nord_sud, verrouille, attendu in cas:
            with self.subTest(lng=lng, nord_sud=nord_sud, verrouille=verrouille):
                document = _Document([
                    {'id': 'a', 'label': 'A', 'vertices': PAN_A, 'obstacles': [
                        {'id': 'o1', 'type': 'cheminee', 'centerLat': 33.57005,
                         'centerLng': lng, 'lengthM': nord_sud, 'widthM': 1.0}]},
                    {'id': 'b', 'label': 'B', 'vertices': pan_b, 'verrouille': verrouille}])
                avant = copy.deepcopy(document.roof_layout)
                controle = controle_obstacle_hors_pan(document)
                self.assertEqual(controle['etat'], 'a_regler' if attendu else 'ok')
                if attendu:
                    self.assertEqual(controle['valeur_texte'], attendu)
                    self.assertIn('dans le %s' % attendu[-5:], controle['geste'])
                    self.assertEqual(controle['cible']['champ'], 'o1')
                self.assertEqual(document.roof_layout, avant)

    def test_polygone_a_cheval_sur_la_rive(self):
        lucarne = {'type': 'chien_assis', 'forme': 'polygone', 'contour': [
            [-7.59002, 33.57003], [-7.58998, 33.57003],
            [-7.58998, 33.57006]]}
        controle = self._controle(lucarne)
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertIn('lucarne dépasse du pan A', controle['valeur_texte'])

    def test_cible_porte_l_id_stable_de_l_obstacle_fautif(self):
        # ACAL1971 — `cible.champ` = `id` de l'obstacle (jamais son rang) ; le
        # PREMIER fautif, même placé après un obstacle correct. Mutant : champ
        # vide ou rang « 1 » => echec.
        dedans = {'id': 'obs-ok', 'type': 'ventilation', 'centerLat': 33.57005,
                  'centerLng': -7.58995, 'lengthM': 2.0, 'widthM': 2.0}
        cheminee = {'id': 'obs-cheminee', 'type': 'cheminee',
                    'centerLat': 33.57009, 'centerLng': -7.58995,
                    'lengthM': 4.0, 'widthM': 1.0}
        controle = self._controle(dedans, cheminee)
        self.assertEqual(controle['cible'], {
            'etape': 'toit', 'onglet': 'pente', 'champ': 'obs-cheminee'})
        # Sans `id` : champ vide ; la constante partagee n'est pas mutee.
        sans_id = {k: v for k, v in cheminee.items() if k != 'id'}
        self.assertEqual(self._controle(sans_id)['cible']['champ'], '')
        from apps.calepinage.services.pret_a_envoyer import CIBLE_OBSTACLES
        self.assertEqual(CIBLE_OBSTACLES['champ'], '')
        # Tout est dans le pan : aucun obstacle vise.
        self.assertEqual(self._controle(dedans)['cible']['champ'], '')

    def test_obstacle_dans_le_pan_ok(self):
        dedans = {'type': 'ventilation', 'centerLat': 33.57005,
                  'centerLng': -7.58995, 'lengthM': 2.0, 'widthM': 2.0}
        disque = {'type': 'antenne', 'forme': 'cercle', 'rayonM': 1.0,
                  'centerLat': 33.57005, 'centerLng': -7.58995}
        self.assertEqual(self._controle(dedans, disque)['etat'], 'ok')

    def test_acal863_disque_qui_depasse_a_regler_sans_chiffre(self):
        """ACAL863 : un disque dont le pourtour sort du pan est « a_regler », sans aucun chiffre."""
        disque = {'type': 'antenne', 'forme': 'cercle', 'rayonM': 2.0,
                  'centerLat': 33.57009, 'centerLng': -7.58995}
        controle = self._controle(disque)
        self.assertEqual(controle['etat'], 'a_regler')
        self.assertTrue(controle['valeur_texte'].endswith('dépasse du pan A'))
        self.assertNotRegex(controle['valeur_texte'], r'\d')

    def test_contour_absent_info(self):
        dedans = {'type': 'ventilation', 'centerLat': 33.57005,
                  'centerLng': -7.58995, 'lengthM': 2.0, 'widthM': 2.0}
        self.assertEqual(self._controle(dedans, vertices=[])['etat'], 'info')
        sans_dimension = {'centerLat': 33.57005, 'centerLng': -7.58995}
        self.assertEqual(self._controle(sans_dimension)['etat'], 'info')


class PansSuperposesTest(SimpleTestCase):
    """P102-01 — deux tracés au même endroit bloquent l'envoi. Contours et aires du jumeau de l'atelier
    (``roofPro11/zones.test.ts``, « pans superposés »)."""

    @staticmethod
    def _contour(*points):
        from core.calepinage.geo import deprojeteur_local

        vers_degres = deprojeteur_local((-7.6, 33.5))
        return [list(vers_degres(point)) for point in points]

    def _rect(self, x, y, largeur, hauteur):
        return self._contour((x, y), (x + largeur, y), (x + largeur, y + hauteur), (x, y + hauteur))

    def _controle(self, zones, surfaces=(), buildings=None):
        from apps.calepinage.services.pret_a_envoyer import controle_pans_superposes

        document = _Document([dict(zone, id=zone['label']) for zone in zones])
        document.roof_layout['poseSurfaces'] = list(surfaces)
        document.roof_layout['buildings'] = buildings
        avant = copy.deepcopy(document.roof_layout)
        controle = controle_pans_superposes(document)
        _forme_du_contrat(self, [controle])
        self.assertEqual(document.roof_layout, avant)
        return controle

    def test_aire_commune_et_contours_qui_se_touchent(self):
        from core.calepinage.recouvrement import aire_commune_m2

        en_l = self._contour((0, 0), (10, 0), (10, 4), (4, 4), (4, 10), (0, 10))
        carre = self._rect(0, 0, 10, 10)
        for a, b, attendue in (
                (carre, self._rect(6, 5, 10, 10), 20), (carre[::-1], self._rect(6, 5, 10, 10), 20),
                (carre, self._rect(2, 2, 3, 3), 9), (en_l, self._rect(3, 3, 7, 7), 13), (en_l, en_l, 64),
                (carre, self._rect(10, 0, 10, 10), 0), (carre, self._rect(10, 10, 5, 5), 0),
                (en_l, self._rect(4, 4, 6, 6), 0), (carre, self._rect(9.95, 0, 10, 10), 0),
                (carre, self._rect(9.8, 0, 10, 10), 2)):
            with self.subTest(b=b, attendue=attendue):
                self.assertAlmostEqual(aire_commune_m2(a, b), attendue, places=1)

    def test_un_creux_pose_sur_une_diagonale_ne_fausse_pas_la_decoupe(self):
        """Toit en L dont le creux tombe exactement sur une diagonale : la découpe rendait 14,82 m² de trop."""
        from core.calepinage import recouvrement

        en_l = [(0, 8), (-8, 8), (-8, -8), (0, -8), (0, 0), (8, 0), (8, 8)]
        for sens in (en_l, en_l[::-1]):
            for depart in range(len(sens)):
                contour = sens[depart:] + sens[:depart]
                with self.subTest(contour=contour):
                    triangles = recouvrement._trianguler(contour)
                    self.assertAlmostEqual(sum(recouvrement._aire_signee(t) for t in triangles), 192.0, places=9)

    def test_le_creux_sur_la_diagonale_tient_aussi_en_coordonnees_gps_et_tourne(self):
        """Après projection, le sommet du creux sort à peine négatif de la diagonale : sans tolérance, un L tourné
        de 3° « recouvrait » de 6,3 m² le pan logé dans son creux (alerte bloquante fausse)."""
        import math

        from core.calepinage import recouvrement

        en_l = [(0, 8), (-8, 8), (-8, -8), (0, -8), (0, 0), (8, 0), (8, 8)]
        voisin = [(1, -7), (7, -7), (7, -1), (1, -1)]

        def gps(points, degres):
            a = math.radians(degres)
            return [[-7.6 + (x * math.cos(a) - y * math.sin(a)) / (111320 * math.cos(math.radians(33.5))),
                     33.5 + (x * math.sin(a) + y * math.cos(a)) / 110540] for x, y in points]
        faux = [(depart, degres) for depart in range(len(en_l)) for degres in range(0, 360, 3)
                if recouvrement.aire_commune_m2(gps(en_l[depart:] + en_l[:depart], degres), gps(voisin, degres)) > 0]
        self.assertEqual(faux, [])

    def test_deux_pans_superposes_bloquent_et_sont_nommes(self):
        controle = self._controle([{'label': 'A', 'vertices': self._rect(0, 0, 10, 10)},
                                   {'label': 'B', 'vertices': self._rect(6, 5, 10, 10)}])
        self.assertEqual(controle['etat'], 'bloquant')
        self.assertEqual(controle['valeur_texte'], 'Le pan B recouvre le pan A sur 20,0 m²')
        self.assertEqual(controle['geste'], 'Corrigez le contour du pan B ou du pan A')

    def test_six_geometries_seules_les_vraies_superpositions_bloquent(self):
        """Jumeau écran : « six géométries » de ``panStats.test.ts`` (mêmes contours, mêmes réponses)."""
        pan = self._rect(0, 0, 10, 4)
        for nom, autre, attendu in (
                ('moitié du pan', self._rect(5, 0, 10, 4), 'bloquant'),
                ('petit pan posé dedans', self._rect(2, 1, 1, 1), 'bloquant'),
                ('arête commune à 5 cm près', self._rect(0, 3.95, 10, 4), 'ok'),
                ('arête commune à 9 cm près', self._rect(0, 3.91, 10, 4), 'ok'),
                ('au-delà de la tolérance', self._rect(0, 3.8, 10, 4), 'bloquant'),
                ('pans disjoints', self._rect(0, 9, 10, 4), 'ok')):
            with self.subTest(nom=nom):
                self.assertEqual(self._controle([{'label': 'A', 'vertices': pan},
                                                 {'label': 'B', 'vertices': autre}])['etat'], attendu)

    def test_un_trait_epais_ne_cache_pas_un_vrai_recouvrement(self):
        """Vingt mètres d'arête commune à 5 cm près, plus un décroché de 1 m² qui mord vraiment."""
        haut = self._contour((0, 3.95), (20, 3.95), (20, 8), (0, 8))
        mord = self._contour((0, 3.95), (9, 3.95), (9, 3), (10, 3), (10, 3.95), (20, 3.95), (20, 8), (0, 8))
        for autre, attendu in ((haut, 'ok'), (mord, 'bloquant')):
            self.assertEqual(self._controle([{'label': 'A', 'vertices': self._rect(0, 0, 20, 4)},
                                             {'label': 'B', 'vertices': autre}])['etat'], attendu)

    def test_un_etage_au_dessus_d_un_toit_bas_ne_bloque_pas(self):
        """Le niveau est la hauteur SAISIE (avec sa provenance) du bâtiment de chaque pan ; sans elle, on bloque."""
        haut = {'id': 'haut', 'hauteurM': 6.2, 'source': 'mesurée'}
        bas = {'id': 'bas', 'hauteurM': 3.1, 'source': 'plan'}
        for nom, batiments, attendu in (
                ('deux niveaux', [bas, haut], 'ok'),
                ('même hauteur', [bas, dict(haut, hauteurM=3.1)], 'bloquant'),
                ('écart trop petit pour un niveau', [bas, dict(haut, hauteurM=3.6)], 'bloquant'),
                ('hauteur sans provenance', [bas, dict(haut, source='')], 'bloquant'),
                ('hauteur absente', [bas, {'id': 'haut'}], 'bloquant'),
                ('bâtiments absents', None, 'bloquant')):
            with self.subTest(nom=nom):
                controle = self._controle([
                    {'label': 'A', 'buildingId': 'bas', 'vertices': self._rect(0, 0, 10, 10)},
                    {'label': 'B', 'buildingId': 'haut', 'vertices': self._rect(3, 3, 4, 4)}], buildings=batiments)
                self.assertEqual(controle['etat'], attendu)
        # Un pan qui ne nomme aucun bâtiment lit celui de la convention de l'atelier (« bat-sans-id »).
        controle = self._controle([{'label': 'A', 'vertices': self._rect(0, 0, 10, 10)},
                                   {'label': 'B', 'buildingId': 'haut', 'vertices': self._rect(3, 3, 4, 4)}],
                                  buildings=[dict(bas, id='bat-sans-id'), haut])
        self.assertEqual(controle['etat'], 'ok')

    def test_faitage_partage_ok(self):
        controle = self._controle([{'label': 'A', 'vertices': self._rect(0, 0, 10, 10)},
                                   {'label': 'B', 'vertices': self._rect(0, 10, 10, 10)}])
        self.assertEqual(controle['etat'], 'ok')

    def test_champs_au_sol_meme_regle_ombriere_exclue(self):
        pan = {'label': 'A', 'vertices': self._rect(0, 0, 10, 10)}

        def surface(nom, x, kind='sol'):
            return {'kind': kind, 'id': nom, 'label': nom, 'vertices': self._rect(x, 0, 10, 10)}
        self.assertEqual(self._controle([pan], [surface('Nord', 5)])['valeur_texte'],
                         'Le champ au sol Nord recouvre le pan A sur 50,0 m²')
        self.assertEqual(self._controle([], [surface('Nord', 50), surface('Sud', 55)])['etat'], 'bloquant')
        self.assertEqual(self._controle([pan], [surface('Abri', 5, 'ombriere')])['etat'], 'ok')
        sans_contour = {'kind': 'sol', 'id': 'S', 'label': 'S'}
        self.assertEqual(self._controle([pan], [sans_contour])['etat'], 'info')
