# -*- coding: utf-8 -*-
"""ACAL285 — la teinte de chaque chaîne et de chaque entrée MPPT, SERVIE.

``electrique.affectation[]`` porte ``couleur_chaine`` et ``couleur_mppt``
(source unique ``services/chaines.py::PALETTE_CHAINES``), la couleur d'une chaîne étant liée à son
NUMÉRO (``couleur_de_chaine``) et non à l'ordre des modules (S3), recalculées après l'affectation manuelle ; le plan de
câblage garde EXACTEMENT ses teintes. Conception réelle (service), aucun mock.
"""
from __future__ import annotations

import copy
import unittest

from apps.calepinage.services.chaines import (
    COULEUR_NON_AFFECTE, PALETTE_CHAINES, affectation, concevoir_par_pan,
    normaliser_affectation_imposee,
)
from apps.calepinage.services.documents.plan_cablage import (
    _plan_de_cablage, _svg_de_plan_cablage,
)
from apps.calepinage.services.electrique import TemperaturesSite

from .test_calx310_plan_cablage import AFFECTATION, LAYOUT as LAYOUT_PLAN

#: Deux pans, un onduleur à 2 MPPT : trois chaînes réparties sur deux MPPT,
#: et la réserve d'appoint d'un pan reste non affectée.
LAYOUT = {'zones': [
    {'id': 'a', 'label': 'PAN-A', 'result': {'count': 17},
     'facingAzimuthDeg': 180.0, 'pitchDeg': 15.0},
    {'id': 'b', 'label': 'PAN-B', 'result': {'count': 8},
     'facingAzimuthDeg': 90.0, 'pitchDeg': 15.0},
]}
MODULE = {'vmp_v': 41.4, 'voc_v': 49.3, 'isc_a': 18.59, 'imp_a': 17.59,
          'pmax_wc': 710.0}
ONDULEUR = {'n_mppt': 2, 'mppt_v_min': 120.0, 'mppt_v_max': 500.0,
            'v_max_abs': 600.0, 'i_max_mppt_a': 40.0, 'ac_kw': 15.0,
            'phases': 3}


def _conception():
    temperatures = TemperaturesSite(froid_c=-5.0, chaud_c=70.0,
                                    source='saisie', detail='saisie')
    return concevoir_par_pan(LAYOUT, module_specs=MODULE,
                             onduleur_specs=ONDULEUR,
                             temperatures=temperatures, phases=3)


def _premieres(lignes, cle, couleur):
    vus = {}
    for ligne in lignes:
        if ligne[cle] is not None and ligne[cle] not in vus:
            vus[ligne[cle]] = ligne[couleur]
    return vus


class AffectationCouleurs(unittest.TestCase):

    def test_s3_la_couleur_d_une_chaine_suit_son_numero_pas_l_ordre_des_modules(self):
        from apps.calepinage.services.chaines import _colorer
        avant = _colorer([{'chaine': 1, 'mppt': 1}, {'chaine': 2, 'mppt': 1}, {'chaine': 3, 'mppt': 2}])
        # Recâblage manuel : la chaîne 3 apparaît d'abord dans la table.
        apres = _colorer([{'chaine': 3, 'mppt': 2}, {'chaine': 1, 'mppt': 1}, {'chaine': 2, 'mppt': 1}])

        def teinte(lignes):
            return {ligne['chaine']: ligne['couleur_chaine'] for ligne in lignes}
        self.assertEqual(teinte(avant), teinte(apres))
        self.assertEqual(teinte(apres), {1: PALETTE_CHAINES[0], 2: PALETTE_CHAINES[1], 3: PALETTE_CHAINES[2]})

    def test_lignes_portent_couleur_chaine_par_numero_et_couleur_mppt_par_premiere_apparition(self):
        lignes = affectation(_conception())
        self.assertGreaterEqual(len({ligne['chaine'] for ligne in lignes
                                     if ligne['chaine'] is not None}), 2)
        par_chaine = _premieres(lignes, 'chaine', 'couleur_chaine')
        self.assertEqual(list(par_chaine.values()),
                         list(PALETTE_CHAINES[:len(par_chaine)]))
        par_mppt = _premieres(lignes, 'mppt', 'couleur_mppt')
        self.assertEqual(list(par_mppt.values()),
                         list(PALETTE_CHAINES[:len(par_mppt)]))
        for ligne in lignes:
            self.assertTrue(ligne['couleur_chaine'].startswith('rgb('))
            self.assertTrue(ligne['couleur_mppt'].startswith('rgb('))

    def test_module_non_affecte_est_gris(self):
        lignes = affectation(_conception())
        libres = [ligne for ligne in lignes if ligne['chaine'] is None]
        self.assertTrue(libres, 'aucun module de réserve dans le cas')
        for ligne in libres:
            self.assertEqual(ligne['couleur_chaine'], COULEUR_NON_AFFECTE)
            self.assertEqual(ligne['couleur_mppt'], COULEUR_NON_AFFECTE)

    def test_affectation_manuelle_recolore(self):
        conception = _conception()
        auto = affectation(conception)
        libre = next(ligne for ligne in auto if ligne['chaine'] is None)
        imposee = normaliser_affectation_imposee([
            {'module': libre['module'], 'chaine': 99, 'mppt': 2,
             'onduleur': 1}])
        manuelle = affectation(conception, imposee=imposee)
        ligne = next(item for item in manuelle
                     if item['module'] == libre['module'])
        self.assertIn(ligne['couleur_chaine'], PALETTE_CHAINES)
        self.assertNotEqual(ligne['couleur_chaine'], COULEUR_NON_AFFECTE)

    def test_les_tensions_servies_portent_la_couleur_de_leur_chaine(self):
        # ELEC-AFFECTATION — l'aperçu d'une proposition teinte avec ces valeurs.
        from apps.calepinage.services.tensions_chaines import tensions_par_chaine

        self.assertEqual(len(set(PALETTE_CHAINES)), len(PALETTE_CHAINES))
        lignes = tensions_par_chaine(_conception())
        self.assertGreaterEqual(len(lignes), 2)
        self.assertEqual([ligne['couleur'] for ligne in lignes],
                         list(PALETTE_CHAINES[:len(lignes)]))
        for ligne in lignes:
            self.assertIn(ligne['couleur_mppt'], PALETTE_CHAINES)

    def test_le_seuil_manque_est_dit_demarrage_ou_bas_de_plage(self):
        # ELEC-AFFECTATION — 177 V dépasse le démarrage (160 V) mais pas le bas
        # de plage MPPT (200 V) : non conforme, et ce n'est pas le démarrage.
        from types import SimpleNamespace

        from apps.calepinage.services.tensions_chaines import _ligne

        onduleur = SimpleNamespace(v_max_abs=600.0, mppt_v_min=200.0,
                                   v_demarrage_v=160.0,
                                   tension_demarrage_v=160.0)
        modules = [{'pan': 'A', 'mppt': 1, 'source': 'automatique',
                    'couleur_chaine': PALETTE_CHAINES[0],
                    'couleur_mppt': PALETTE_CHAINES[0]}] * 10
        for vmp, demarre, conforme in ((17.7, True, False),
                                       (15.0, False, False),
                                       (21.0, True, True)):
            ligne = _ligne(1, modules, {'A': (40.0, vmp, 10.0)}, onduleur,
                           None)
            self.assertEqual(
                (ligne['demarrage_conforme'], ligne['vmp_chaud_conforme'],
                 ligne['mppt_min_v'], ligne['demarrage_v']),
                (demarre, conforme, 200.0, 160.0), vmp)

    def test_svg_plan_cablage_inchange(self):
        sans = copy.deepcopy(AFFECTATION)
        avec = copy.deepcopy(AFFECTATION)
        for ligne in avec:
            ligne['couleur_chaine'] = 'rgb(1, 2, 3)'
            ligne['couleur_mppt'] = 'rgb(4, 5, 6)'
        self.assertEqual(
            _svg_de_plan_cablage(_plan_de_cablage(LAYOUT_PLAN, sans)),
            _svg_de_plan_cablage(_plan_de_cablage(LAYOUT_PLAN, avec)))
        self.assertIn(PALETTE_CHAINES[0],
                      _svg_de_plan_cablage(_plan_de_cablage(LAYOUT_PLAN, sans)))


class NumerosSansTrou(unittest.TestCase):
    """D-ACAL-315 (« sans trou ») : chaînes 1, 2, 4 servies, affichées 1, 2, 3, partout le même."""

    def setUp(self):
        self.conception = _conception()
        # Deux chaînes automatiques (1 et 2) ; la réserve devient la chaîne 4.
        brutes = [{'module': ligne['module'], 'chaine': 4, 'mppt': 2, 'onduleur': 1}
                  for ligne in affectation(self.conception) if ligne['chaine'] is None]
        self.donnees = {'affectation_manuelle': brutes}
        self.table = affectation(self.conception, imposee=normaliser_affectation_imposee(brutes))

    def test_table_identifiant_inchange_numero_sans_trou(self):
        couples = {(li['chaine'], li['chaine_affichee']) for li in self.table if li['chaine'] is not None}
        self.assertEqual(couples, {(1, 1), (2, 2), (4, 3)})
        libres = [li for li in affectation(self.conception) if li['chaine'] is None]
        self.assertTrue(libres and all(li['chaine_affichee'] is None for li in libres))

    def test_schema_unifilaire_et_legende(self):
        from core.electrique.schema_electrique import chaines_colorees
        from apps.calepinage.services.sld import _chaines_de_l_affectation, _couleurs_des_chaines
        schema = chaines_colorees(_chaines_de_l_affectation(self.conception, self.donnees))
        self.assertEqual([c['numero'] for c in schema], [1, 2, 3])
        libelles = _couleurs_des_chaines(self.conception, self.donnees)
        self.assertEqual([nom for nom, _ in libelles], ['Chaîne 1', 'Chaîne 2', 'Chaîne 3'])

    def test_tensions_fiche_de_pose_et_valeurs_attendues_disent_le_meme_numero(self):
        from apps.calepinage.selectors_chantier import _libelle_de_chaine
        from apps.calepinage.services.tensions_chaines import _chaines_du_cablage
        from apps.calepinage.services.valeurs_attendues import valeurs_attendues
        quatrieme = [li for li in self.table if li['chaine'] == 4]
        self.assertTrue(_libelle_de_chaine(4, quatrieme).startswith('Chaîne 3 :'))
        lignes, _ = valeurs_attendues(self.table, MODULE)
        self.assertEqual([(li['chaine'], li['chaine_affichee']) for li in lignes], [(1, 1), (2, 2), (4, 3)])
        reperes = [c.repere for c in _chaines_du_cablage(self.conception, self.table)]
        self.assertEqual(sorted(reperes), ['CH1', 'CH2', 'CH3'])

    def test_plan_de_cablage_imprime_le_numero_sans_trou(self):
        table = [dict(li, chaine=4 if li['chaine'] == 2 else li['chaine']) for li in AFFECTATION]
        svg = _svg_de_plan_cablage(_plan_de_cablage(LAYOUT_PLAN, table))
        self.assertIn('Chaîne 2 —', svg)
        self.assertNotIn('Chaîne 4', svg)
        self.assertIn('data-chaine="4"', svg)
