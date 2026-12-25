# -*- coding: utf-8 -*-
"""ACAL139 — un pan est-ouest est simulé en DEUX jambes (face E, face O),
réparties selon les modules posés de chaque face.

Constat C-ACAL-081. Avant : un seul appel PVGIS à l'aspect −90 pour tout le
pan (la face ouest simulée comme si elle regardait l'est) et un seul groupe
électrique. Désormais ``pvgis_serie.jambes_du_pan`` rend les deux faces et
leur part du kWc ; la simulation simule chaque jambe à SON aspect et
rejoint les deux en UN pan au rapport ; l'électrique forme deux groupes.

Chaîne RÉELLE (``simuler_calepinage``), météo REJOUÉE par un client qui
répond une série DISTINCTE par aspect (est le matin, ouest l'après-midi) —
aucun mock de la chaîne.

Run :
    python manage.py test apps.calepinage.tests.test_acal_est_ouest_deux_jambes
"""
from __future__ import annotations

import copy
import unittest

from django.test import SimpleTestCase

from apps.calepinage.services.chaines import (
    affectation, concevoir_par_pan, _groupes_electriques,
)
from apps.calepinage.services.electrique import (
    TemperaturesSite, resultat_calepinage,
)
from apps.calepinage.services.etapes.inter_rangees import _parts_est_ouest
from apps.calepinage.services.pvgis_serie import jambes_du_pan
from apps.calepinage.services.simulation import (
    SimulationRefusee, simuler_calepinage,
)
from apps.calepinage.tests.test_acal_multi_pans import (
    _ClientParOrientation, _materiel,
)
from apps.calepinage.tests.test_calx5_simulation import REGLAGES, _Calepinage
from .acal_livrables_helpers import (
    PivotSansBase, calepinage_simule_reel, patch_materiel,
)
from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS

#: 12 modules face E puis 8 face W, intercalés comme l'atelier les pose.
FACES = ['E', 'W'] * 8 + ['E'] * 4


def _zone_est_ouest(faces=FACES, azimut=90.0):
    panneaux = [{'cx': 1.2 * rang, 'cy': 0.0, 'n': rang + 1}
                for rang in range(len(FACES))]
    if faces is not None:
        for panneau, face in zip(panneaux, faces):
            panneau['face'] = face
    # Comme l'exemple du contrat (zone « Pan Est-Ouest libre ») : le TOIT
    # porte son azimut et sa pente, les TABLES les leurs (geometry).
    return {'id': 'eo', 'label': 'PAN-EO', 'roofType': 'flat',
            'facingAzimuthDeg': azimut, 'pitchDeg': 10.0,
            'geometry': {'family': 'eastwest', 'azimuthDeg': azimut,
                         'tiltDeg': 10.0, 'count': len(panneaux),
                         'panels': panneaux}}


def _zone(label, modules, azimut):
    return {'id': label.lower(), 'label': label,
            'geometry': {'count': modules, 'azimuthDeg': azimut,
                         'tiltDeg': 10.0, 'family': 'surimposition'}}


def _layout(*zones):
    return {'version': 2, 'pin': {'lat': 33.5731, 'lng': -7.5898},
            'zones': list(zones)}


def _simuler(layout):
    client = _ClientParOrientation()
    rendu = simuler_calepinage(
        _Calepinage(layout=copy.deepcopy(layout)), client=client,
        materiel=_materiel(30.0), reglages=REGLAGES, enregistrer=False)
    return rendu['blocs'], client


class DeuxJambesTest(SimpleTestCase):

    def test_deux_appels_pvgis_par_face(self):
        blocs, client = _simuler(_layout(_zone_est_ouest()))
        aspects = sorted({demande['aspect_deg'] for demande in client.demandes})
        # Deux jambes (-90, +90) + la requete horizontale d'ACAL706 (0).
        self.assertEqual(aspects, [-90.0, 0.0, 90.0])
        # UN pan au rapport (les jambes sont internes).
        self.assertEqual(len(blocs['production']['par_pan']), 1)
        # Le profil horaire porte les DEUX faces : la crête du matin (est,
        # 60 %) ET celle de l'après-midi (ouest, 40 %). Une seule jambe à
        # l'aspect −90 (avant) donnait 16 h ≈ 22 % de 10 h ; deux jambes
        # 60/40 en donnent ≈ 77 %.
        serie = blocs['serie_horaire']
        self.assertIn('p_w', serie['colonnes'])
        par_heure = {}
        for point in serie['points']:
            par_heure[point['heure']] = (par_heure.get(point['heure'], 0.0)
                                         + (point.get('p_w') or 0.0))
        self.assertGreater(par_heure[10], par_heure[16])
        self.assertGreater(par_heure[16] / par_heure[10], 0.6)

    def test_parts_selon_les_faces_posees(self):
        jambes = jambes_du_pan({'azimut_deg': 90.0, 'modules': 20,
                                'geometry': _zone_est_ouest()['geometry']})
        self.assertEqual([(j['face'], j['azimut_face_deg'], j['modules'])
                          for j in jambes],
                         [('E', 90.0, 12), ('W', 270.0, 8)])
        self.assertAlmostEqual(jambes[0]['part'], 0.6)
        self.assertAlmostEqual(jambes[1]['part'], 0.4)
        self.assertFalse(any(j['hypothese'] for j in jambes))
        # La MÊME lecture sert l'ombre des rangées.
        self.assertEqual(_parts_est_ouest(
            {'geometry': _zone_est_ouest()['geometry']}), (0.6, 0.4, False))

        # La production du pan = celle de deux pans séparés de 12 (est) et
        # 8 (ouest) modules : la somme des deux jambes.
        eo, _ = _simuler(_layout(_zone_est_ouest()))
        separes, _ = _simuler(_layout(_zone('EST', 12, 90.0),
                                      _zone('OUEST', 8, 270.0)))
        p50_eo = eo['production']['total']['p50_kwh']
        p50_separes = separes['production']['total']['p50_kwh']
        self.assertAlmostEqual(p50_eo, p50_separes, delta=p50_separes * 0.005)

    def test_repli_moitie_avec_avertissement(self):
        geometrie = _zone_est_ouest(faces=None)['geometry']
        jambes = jambes_du_pan({'azimut_deg': 90.0, 'modules': 20,
                                'geometry': geometrie})
        self.assertEqual([j['part'] for j in jambes], [0.5, 0.5])
        self.assertTrue(all(j['hypothese'] for j in jambes))
        blocs, client = _simuler(_layout(_zone_est_ouest(faces=None)))
        self.assertTrue(any('répartition est/ouest supposée' in texte
                            for texte in blocs.get('avertissements') or ()))
        self.assertEqual(sorted({d['aspect_deg'] for d in client.demandes}),
                         [-90.0, 0.0, 90.0])  # + horizontale (ACAL706)

    def test_un_pan_sud_reste_une_seule_jambe(self):
        jambes = jambes_du_pan({'azimut_deg': 180.0, 'modules': 12,
                                'geometry': {'family': 'surimposition'}})
        self.assertEqual(len(jambes), 1)
        self.assertEqual(jambes[0]['part'], 1.0)


MODULE = {'vmp_v': 41.4, 'voc_v': 49.3, 'isc_a': 18.59, 'imp_a': 17.59,
          'pmax_wc': 710.0}
ONDULEUR = {'n_mppt': 2, 'mppt_v_min': 120.0, 'mppt_v_max': 500.0,
            'v_max_abs': 600.0, 'i_max_mppt_a': 40.0, 'ac_kw': 15.0,
            'phases': 3}


class DeuxGroupesElectriquesTest(unittest.TestCase):

    def test_deux_groupes_electriques(self):
        layout = _layout(_zone_est_ouest())
        groupes = _groupes_electriques(layout)
        self.assertEqual([(g.label, g.nb_modules, g.azimut_deg)
                          for g in groupes],
                         [('PAN-EO', 12, 90.0), ('PAN-EO', 8, 270.0)])

        temperatures = TemperaturesSite(froid_c=-5.0, chaud_c=70.0,
                                        source='saisie', detail='saisie')
        conception = concevoir_par_pan(
            layout, module_specs=MODULE, onduleur_specs=ONDULEUR,
            temperatures=temperatures, phases=3)
        self.assertEqual(len(conception.repartitions), 2)
        lignes = affectation(conception)
        self.assertEqual(len(lignes), 20)
        # Aucune chaîne ne mélange un module de l'est et un de l'ouest.
        faces_par_chaine = {}
        for ligne in lignes:
            if ligne['chaine'] is None:
                continue
            rang = int(ligne['module'].rsplit('#', 1)[1])
            faces_par_chaine.setdefault(ligne['chaine'], set()).add(
                FACES[rang - 1])
        self.assertTrue(faces_par_chaine)
        for faces in faces_par_chaine.values():
            self.assertEqual(len(faces), 1, faces_par_chaine)
        self.assertEqual({next(iter(f)) for f in faces_par_chaine.values()},
                         {'E', 'W'})


class ResumeDevisEstOuestTest(SimpleTestCase):
    """ACAL911 — le résumé du devis d'un est-ouest 15° sur un toit 22° Sud :
    deux faces 15° à 90° et 270°, jamais « 22° Sud »."""

    def _zone(self):
        zone = _zone_est_ouest()
        zone.update(pitchDeg=22.0, facingAzimuthDeg=180.0)
        zone['geometry']['tiltDeg'] = 15.0
        return zone

    def test_deux_faces_15_degres_dans_les_pans_du_devis(self):
        from apps.ventes.services import extract_roof_config, orientation_du_pan

        faces = orientation_du_pan(self._zone())['faces']
        self.assertEqual([(f['face'], f['azimut_deg'], f['inclinaison_deg'], f['part'])
                          for f in faces], [('E', 90.0, 15.0, 0.6), ('W', 270.0, 15.0, 0.4)])
        cfg = extract_roof_config(_layout(self._zone()))
        self.assertEqual(cfg['nb_pans'], 1)
        self.assertEqual([(p['label'], p['nb_panneaux'], p['azimut_deg'], p['inclinaison_deg'])
                          for p in cfg['pans']],
                         [('PAN-EO — face est', 12, 90.0, 15.0),
                          ('PAN-EO — face ouest', 8, 270.0, 15.0)])
        self.assertNotIn(22.0, [p['inclinaison_deg'] for p in cfg['pans']])
        self.assertEqual(cfg['nb_panneaux'], 20)

    def test_jambes_lisent_le_meme_compte(self):
        zone = self._zone()
        jambes = jambes_du_pan({'azimut_deg': 180.0, 'inclinaison_deg': 22.0,
                                'modules': 20, 'geometry': zone['geometry']})
        self.assertEqual([(j['face'], j['modules'], j['azimut_face_deg'], j['inclinaison_deg'])
                          for j in jambes], [('E', 12, 90.0, 15.0), ('W', 8, 270.0, 15.0)])

    def test_acal911_kwc_par_face_dans_les_pans_du_devis(self):
        from apps.ventes.services import extract_roof_config

        zone = self._zone()
        zone['geometry']['kwc'] = 10.0
        cfg = extract_roof_config(_layout(zone))
        self.assertEqual([p['kwc'] for p in cfg['pans']], [6.0, 4.0])
        self.assertEqual(cfg['kwc'], 10.0)


class ToitPlatProductionServieTest(SimpleTestCase):
    """TOIT-PLAT — signalement « la production affiche — » sur un toit plat :
    ce que ``resultat_calepinage`` sert, à plat sans châssis, châssis sud et
    est-ouest. « — » n'est dû qu'à un dossier jamais simulé (ou refusé, en
    nommant le pan et l'étape)."""

    #: (famille, inclinaison des modules, azimut des modules)
    POSES = (('flush', 0.0, 180.0), ('south', 15.0, 180.0),
             ('eastwest', 10.0, 90.0))

    def _dossier(self, famille, inclinaison, azimut):
        zone = _zone_est_ouest()
        zone.update(facingAzimuthDeg=azimut, pitchDeg=22.0)
        zone['geometry'].update(family=famille, tiltDeg=inclinaison,
                                azimuthDeg=azimut)
        if azimut is None:
            del zone['facingAzimuthDeg'], zone['geometry']['azimuthDeg']
        return _layout(zone)

    def test_simule_chaque_pose_a_plat_sert_sa_production(self):
        for pose in self.POSES:
            with self.subTest(pose=pose[0]):
                pivot = calepinage_simule_reel(self._dossier(*pose))
                with patch_materiel():
                    rendu = resultat_calepinage(pivot)
                production = rendu['production']
                self.assertIs(rendu['simule'], True)
                self.assertGreater(production['total']['p50_kwh'], 0)
                [pan] = production['par_pan']
                self.assertGreater(pan['p50_kwh'], 0)
                self.assertGreater(pan['specific_yield_kwh_kwc'], 0)

    def test_jamais_simule_aucune_production(self):
        with patch_materiel():
            rendu = resultat_calepinage(
                PivotSansBase(self._dossier(*self.POSES[0])))
        self.assertIs(rendu['simule'], False)
        self.assertIsNone(rendu['production']['total']['p50_kwh'])

    def test_orientation_absente_refusee_en_nommant_pan_et_etape(self):
        with self.assertRaises(SimulationRefusee) as refus:
            calepinage_simule_reel(self._dossier('flush', 0.0, None))
        self.assertEqual(refus.exception.champ, 'plans.orientation')
        self.assertIn('PAN-EO', str(refus.exception))
        self.assertIn('étape Toit', str(refus.exception))
