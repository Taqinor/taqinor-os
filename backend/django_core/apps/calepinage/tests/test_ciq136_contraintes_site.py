"""CIQ136 — contraintes de site saisies PAR PROJET (assureur, incendie),
jamais imposées par défaut.

* projet FM ⇒ lanterneau à 1,8 m DANS LE MOTEUR, règle citant DS 1-15 ;
* projet sans assureur ⇒ dégagements d'aujourd'hui au centimètre ;
* saisie sans source ⇒ 400 FR ; préréglage FM seulement pour FM ;
* migration réversible ; scoping société.
"""
import math
from importlib import import_module

from django.db import migrations
from django.test import SimpleTestCase

from apps.calepinage.models import Calepinage
from apps.calepinage.services.degagements import (
    ContraintesSiteInvalides, degagement_effectif, normaliser_contraintes_site,
)
from apps.calepinage.services.preset_fm_ds_1_15 import PRESET_FM_DS_1_15
from apps.calepinage.services.traduction import entree_depuis_layout

from .test_api_liste import BaseApiCalepinage, url_detail


def _rectangle(lon0, lat0, largeur_m, hauteur_m):
    dlon = largeur_m / ((math.pi / 180.0 * 6378137.0) * math.cos(math.radians(lat0))) / 2.0
    dlat = hauteur_m / (math.pi / 180.0 * 6378137.0) / 2.0
    return [[lon0 - dlon, lat0 - dlat], [lon0 + dlon, lat0 - dlat],
            [lon0 + dlon, lat0 + dlat], [lon0 - dlon, lat0 + dlat]]


def _document(type_obstacle):
    return {
        'version': 2, 'pin': {'lat': 33.5, 'lng': -7.6}, 'panelWatt': 720,
        'panelLengthM': 2.278, 'panelWidthM': 1.134, 'activeAreaId': 'z1',
        'zones': [{
            'id': 'z1', 'label': 'Toit', 'roofType': 'flat',
            'vertices': _rectangle(-7.6, 33.5, 40.0, 30.0),
            'obstacles': [{'id': 'obs-1', 'centerLng': -7.6,
                           'centerLat': 33.5, 'lengthM': 1.2, 'widthM': 1.2,
                           'type': type_obstacle, 'provenance': 'MESURE'}],
        }],
    }


class ContraintesMoteurTests(SimpleTestCase):
    def _obstacle(self, type_obstacle, contraintes):
        traduction = entree_depuis_layout(_document(type_obstacle),
                                          contraintes_site=contraintes)
        return traduction.document['obstacles'][0]

    def test_projet_fm_lanterneau_a_1_8_m_regle_ds_1_15(self):
        contraintes = normaliser_contraintes_site({'assureur': 'fm_global'})
        obstacle = self._obstacle('lanterneau', contraintes)
        self.assertAlmostEqual(obstacle['degagement_m'], 1.8)
        self.assertIn('DS 1-15', obstacle['regle_appliquee'])

    def test_sans_assureur_chiffres_d_aujourd_hui(self):
        for type_obstacle in ('cheminee', 'antenne', 'lanterneau'):
            avant = self._obstacle(type_obstacle, None)
            apres = self._obstacle(type_obstacle,
                                   normaliser_contraintes_site({}))
            self.assertEqual(avant['degagement_m'], apres['degagement_m'])
            self.assertEqual(avant['regle_appliquee'],
                             apres['regle_appliquee'])

    def test_ciq137_ilots_fm_ajoutent_des_allees_au_document(self):
        contraintes = normaliser_contraintes_site({'assureur': 'fm_global'})
        doc = _document('cheminee')
        doc['zones'][0]['vertices'] = _rectangle(-7.6, 33.5, 100.0, 20.0)
        traduction = entree_depuis_layout(doc, contraintes_site=contraintes)
        allees = [z for z in traduction.document['zones']
                  if 'ALLEE' in z['repere']]
        self.assertEqual(len(allees), 2)
        self.assertIn('DS 1-15', traduction.regle_ilots)
        sans = entree_depuis_layout(doc)
        self.assertEqual(sans.regle_ilots, '')
        self.assertFalse(any('ALLEE' in z['repere']
                             for z in sans.document['zones']))

    def test_acal582_chassis_2_x_10_porte_par_la_traduction(self):
        doc = _document('cheminee')
        doc['zones'][0]['chassis'] = {'rangs': 2, 'modulesParRang': 10,
                                      'jeuEntreRangsM': 0.03,
                                      'source': 'fiche fabricant'}
        kit = entree_depuis_layout(doc).kit
        self.assertEqual(kit.modules_par_pas, 20)
        self.assertAlmostEqual(kit.cote_le_long_rangee_m, 10 * 1.134)
        sans = entree_depuis_layout(_document('cheminee')).kit
        self.assertEqual(sans.modules_par_pas, 1)

    def test_acal582_deux_pans_a_chassis_differents_refuses(self):
        from apps.calepinage.services.traduction import TraductionRefusee
        doc = _document('cheminee')
        second = dict(doc['zones'][0], id='z2',
                      vertices=_rectangle(-7.5, 33.5, 20.0, 10.0),
                      obstacles=[])
        doc['zones'][0]['chassis'] = {'rangs': 2, 'modulesParRang': 10,
                                      'jeuEntreRangsM': 0.03, 'source': 'x'}
        second['chassis'] = {'rangs': 1, 'modulesParRang': 4, 'source': 'x'}
        doc['zones'].append(second)
        with self.assertRaises(TraductionRefusee) as refus:
            entree_depuis_layout(doc)
        self.assertEqual(refus.exception.champ, 'zones.1.chassis')

    def _coupures(self, traduction):
        return [z for z in traduction.document['zones']
                if '_COUPURE_' in z['repere']]

    def test_acal577_coupure_tous_les_8_modules_aux_positions_de_la_regle(self):
        # ACAL577 — formule d'ACAL586 (schéma), recalculée ici à la main.
        doc = _document('cheminee')
        doc['zones'][0]['coupuresPavage'] = {
            'tousLesNModules': 8, 'largeurCoupureM': 0.5,
            'source': 'allée de maintenance'}
        traduction = entree_depuis_layout(doc)
        c = traduction.kit.cote_le_long_rangee_m  # 1,134 m (portrait)
        n = math.ceil(0.5 / c)  # 1 colonne entière
        xs = [traduction.projection(p)[0]
              for p in doc['zones'][0]['vertices']]
        origine = min(xs) + traduction.document['parametres']['rives'][
            'laterale_m']
        coupures = self._coupures(traduction)
        self.assertGreaterEqual(len(coupures), 2)
        for k, zone in enumerate(coupures, start=1):
            self.assertEqual(zone['repere'], 'z1_COUPURE_X%d' % k)
            self.assertEqual(zone['nature'], 'INTERDITE')
            debut = min(p[0] for p in zone['sommets'])
            largeur = max(p[0] for p in zone['sommets']) - debut
            self.assertAlmostEqual(debut, origine + (k * 8 + (k - 1) * n) * c,
                                   places=2)
            self.assertAlmostEqual(largeur, n * c, places=2)
            self.assertLess(debut, max(xs))
        self.assertIn('allée de maintenance', traduction.regle_coupures)
        self.assertIn('jeu latéral', traduction.regle_coupures)

    @staticmethod
    def _doc_coupures():
        doc = _document('cheminee')
        doc['zones'][0]['coupuresPavage'] = {
            'tousLesNModules': 8, 'largeurCoupureM': 0.5,
            'source': 'allée de maintenance'}
        return doc

    def test_acal577_debuts_litteraux_partages_avec_l_atelier(self):
        """ACAL577 — pas imposé : débuts origine+9,072 / +19,278 et largeur 1,134 m."""
        doc = self._doc_coupures()
        traduction = entree_depuis_layout(doc)
        xs = [traduction.projection(p)[0]
              for p in doc['zones'][0]['vertices']]
        origine = min(xs) + traduction.document['parametres']['rives'][
            'laterale_m']
        coupures = self._coupures(traduction)
        self.assertGreaterEqual(len(coupures), 2)
        for zone, attendu in zip(coupures[:2], (9.072, 19.278)):
            debut = min(p[0] for p in zone['sommets'])
            largeur = max(p[0] for p in zone['sommets']) - debut
            self.assertAlmostEqual(debut - origine, attendu, places=2)
            self.assertAlmostEqual(largeur, 1.134, places=2)

    def test_acal577_le_compte_avec_coupures_est_inferieur_au_compte_sans(self):
        """ACAL577 — le compte serveur avec coupures ne dépasse pas (ici : sous) le compte sans."""
        from apps.calepinage.villa_service import calepiner_surface
        from core.calepinage.serialisation import EntreeCalepinage

        def compte(doc):
            traduction = entree_depuis_layout(doc)
            entree = EntreeCalepinage.depuis_dict(traduction.document)
            sortie = calepiner_surface(
                surface=entree.surfaces[0], kits=entree.kits,
                parametres=entree.parametres, obstacles=entree.obstacles,
                zones=entree.zones, politique=traduction.politique,
                repere=entree.repere)
            return sortie['resultat'].modules

        avec = compte(self._doc_coupures())
        sans = compte(_document('cheminee'))
        self.assertGreater(sans, 0)
        self.assertLess(avec, sans)

    def test_acal577_sans_cle_document_identique(self):
        sans = entree_depuis_layout(_document('cheminee'))
        self.assertEqual(self._coupures(sans), [])
        self.assertEqual(sans.regle_coupures, '')

    def test_acal577_cle_illisible_refus_nomme(self):
        from apps.calepinage.services.traduction import TraductionRefusee
        for champ, valeur in (('tousLesNModules', 0), ('largeurCoupureM', 0),
                              ('source', ' ')):
            doc = _document('cheminee')
            coupure = {'tousLesNModules': 8, 'largeurCoupureM': 0.5,
                       'source': 'allée'}
            coupure[champ] = valeur
            doc['zones'][0]['coupuresPavage'] = coupure
            with self.assertRaises(TraductionRefusee) as refus:
                entree_depuis_layout(doc)
            self.assertEqual(refus.exception.champ,
                             'zones.0.coupuresPavage.%s' % champ)

    def test_effectif_est_le_maximum(self):
        valeur, _ = degagement_effectif('cheminee', None, {
            'degagements_m': {'lanterneau': 1.8}})
        self.assertEqual(valeur, 0.50)  # le projet ne vise pas les cheminées


class NormalisationTests(SimpleTestCase):
    def test_vide_par_defaut(self):
        self.assertEqual(normaliser_contraintes_site(None), {})
        self.assertEqual(normaliser_contraintes_site({'assureur': 'aucun'}),
                         {})

    def test_preset_seulement_pour_fm(self):
        fm = normaliser_contraintes_site({'assureur': 'fm_global'})
        self.assertEqual(fm['degagements_m'],
                         PRESET_FM_DS_1_15['degagements_m'])
        self.assertIn('§2.1.1.4', fm['source']['reference'])
        apsad = normaliser_contraintes_site({'assureur': 'apsad'})
        self.assertEqual(apsad['degagements_m'], {})
        self.assertIsNone(apsad['ilot_max_m'])

    def test_valeur_sans_source_refusee(self):
        with self.assertRaises(ContraintesSiteInvalides):
            normaliser_contraintes_site({
                'assureur': 'apsad', 'degagements_m': {'lanterneau': 1.0}})

    def test_caractere_nul_refuse_en_400_nomme(self):
        # api-fuzz-full 24/10 : un NUL (clé ou texte) est refusé par PostgreSQL
        # dans un JSONB -> refus nommé ici, jamais un 500.
        for valeur in (
                {'regles': {'a\x00b': 'x'}}, {'regles': {'a': 'x\x00'}},
                {'assureur': 'autre', 'degagements_m': {'rive': 1.0},
                 'source': {'document': 'd\x00'}}):
            with self.assertRaises(ContraintesSiteInvalides):
                normaliser_contraintes_site(valeur)
        # api-fuzz-full 25/10 — dans une CLÉ (inexprimable en OpenAPI 3.0) : 409.
        from apps.calepinage.services.degagements import CleInterdite
        with self.assertRaises(CleInterdite):
            normaliser_contraintes_site({'regles': {'a\x00b': 'x'}})

    def test_nombre_hors_flottant_refuse_sans_exception(self):
        with self.assertRaises(ContraintesSiteInvalides):
            normaliser_contraintes_site({
                'assureur': 'autre', 'allee_ilot_m': 10 ** 400,
                'source': {'document': 'd'}})

    def test_migration_reversible(self):
        module = import_module(
            'apps.calepinage.migrations.0021_ciq136_contraintes_site')
        ops = module.Migration.operations
        self.assertEqual(len(ops), 1)
        self.assertIsInstance(ops[0], migrations.AddField)
        self.assertTrue(ops[0].reversible)


class ContraintesApiTests(BaseApiCalepinage):
    def setUp(self):
        super().setUp()
        self.cal = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Usine')

    def test_saisie_sans_source_400_fr(self):
        r = self.api.patch(url_detail(self.cal.pk), {'contraintes_site': {
            'assureur': 'autre', 'degagements_m': {'rive': 1.0}}},
            format='json')
        self.assertEqual(r.status_code, 400)
        self.assertIn('contraintes_site', r.data)
        self.assertIn('source', str(r.data['contraintes_site']))

    def test_null_vaut_aucune_contrainte(self):
        # api-fuzz #956 : null = {} (normalisé), jamais un 400.
        r = self.api.patch(url_detail(self.cal.pk), {
            'contraintes_site': None}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.cal.refresh_from_db()
        self.assertEqual(self.cal.contraintes_site, {})

    def test_fm_charge_le_preset_et_detail_l_expose(self):
        r = self.api.patch(url_detail(self.cal.pk), {
            'contraintes_site': {'assureur': 'fm_global'}}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        detail = self.api.get(url_detail(self.cal.pk)).data
        self.assertEqual(detail['contraintes_site']['degagements_m'][
            'lanterneau'], 1.8)

    def test_scoping_societe(self):
        r = self.api_autre.patch(url_detail(self.cal.pk), {
            'contraintes_site': {'assureur': 'fm_global'}}, format='json')
        self.assertEqual(r.status_code, 404)
        self.cal.refresh_from_db()
        self.assertEqual(self.cal.contraintes_site, {})

    def test_corps_publie_ferme_et_relecture_du_detail_acceptee(self):
        # api-fuzz-full 24/10 : le schéma de requête annonce l'objet fermé de
        # ``normaliser_contraintes_site`` (clé inconnue = hors schéma) ; ce que
        # le détail sert (préréglage FM, ``null`` compris) se renvoie tel quel.
        from django.urls import include, path
        from drf_spectacular.generators import SchemaGenerator

        from apps.calepinage import urls as cal_urls
        schema = SchemaGenerator(patterns=[
            path('api/django/calepinage/', include(cal_urls)),
        ]).get_schema(request=None, public=True)
        champ = schema['components']['schemas']['PatchedCalepinageRequest'][
            'properties']['contraintes_site']
        self.assertIs(champ['additionalProperties'], False)
        self.assertIn('degagements_m', champ['properties'])
        self.assertIn('anyOf', champ)
        r = self.api.patch(url_detail(self.cal.pk), {
            'contraintes_site': {'assureur': 'fm_global'}}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        servi = self.api.get(url_detail(self.cal.pk)).data['contraintes_site']
        r = self.api.patch(url_detail(self.cal.pk), {'contraintes_site': servi},
                           format='json')
        self.assertEqual(r.status_code, 200, r.data)
        r = self.api.patch(url_detail(self.cal.pk), {'contraintes_site': {
            'assureur': 'apsad', 'ilot_max_m': None, 'allee_ilot_m': None,
            'source': {'document': '', 'date': None, 'reference': ''}}},
            format='json')
        self.assertEqual(r.status_code, 200, r.data)
        r = self.api.patch(url_detail(self.cal.pk), {'contraintes_site': {
            'inconnue': 1}}, format='json')
        self.assertEqual(r.status_code, 400, r.data)
