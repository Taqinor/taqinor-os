"""CAL150 — couverture = part AUTOCONSOMMÉE, jamais production ÷ consommation.

Ce que ces tests tiennent :

* le test ÉCHOUE si une sortie du module expose un taux calculé comme
  production ÷ consommation (cas construit exprès : production = 2 ×
  consommation, et pourtant couverture < 100 %) ;
* sans courbe horaire, AUCUN taux n'est publié (pas de forfait) ;
* aucun ratio forfaitaire d'autoconsommation n'existe dans le module (test de
  surface sur les sources).

Tests PURS : aucune base, aucun réseau.
"""
from __future__ import annotations

import ast
import pathlib
import unittest

from apps.calepinage.services.autoconsommation import (
    MOTIF_SANS_COURBE, BilanInvalide, bilan_autoconsommation,
)
from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS

RACINE_MODULE = pathlib.Path(__file__).resolve().parent.parent

#: Une journée : consommation à plat, production en cloche diurne.
CONSO_PLATE = [1.0] * 24
PROD_CLOCHE = ([0.0] * 6 + [1.0, 2.0, 3.0, 4.0, 5.0, 6.0]
               + [6.0, 5.0, 4.0, 3.0, 2.0, 1.0] + [0.0] * 6)


class CouvAutoTest(unittest.TestCase):

    def test_la_couverture_n_est_PAS_production_sur_consommation(self):
        """Production BIEN SUPÉRIEURE à la consommation, couverture < 100 %."""
        bilan = bilan_autoconsommation(CONSO_PLATE, PROD_CLOCHE)
        ratio_interdit = bilan['production_kwh'] / bilan['consommation_kwh']
        # Le cas qui piège : le ratio interdit dépasse 1 (il se lirait
        # « 175 % des besoins couverts »)…
        self.assertGreater(ratio_interdit, 1.0)
        # …alors que la couverture RÉELLE, elle, reste sous 100 %.
        self.assertLess(bilan['taux_couverture'], 1.0)
        self.assertNotEqual(bilan['taux_couverture'], ratio_interdit)

    def test_la_couverture_est_l_autoconsomme_sur_la_consommation(self):
        bilan = bilan_autoconsommation(CONSO_PLATE, PROD_CLOCHE)
        self.assertAlmostEqual(
            bilan['taux_couverture'],
            round(bilan['autoconsomme_kwh'] / bilan['consommation_kwh'], 4),
            places=4)

    def test_le_taux_d_autoconsommation_est_l_autoconsomme_sur_la_production(self):
        bilan = bilan_autoconsommation(CONSO_PLATE, PROD_CLOCHE)
        self.assertAlmostEqual(
            bilan['taux_autoconsommation'],
            round(bilan['autoconsomme_kwh'] / bilan['production_kwh'], 4),
            places=4)

    def test_un_champ_geant_ne_couvre_jamais_plus_de_100_pour_cent(self):
        enorme = [valeur * 50 for valeur in PROD_CLOCHE]
        bilan = bilan_autoconsommation(CONSO_PLATE, enorme)
        self.assertLessEqual(bilan['taux_couverture'], 1.0)

    def test_les_totaux_se_referment(self):
        bilan = bilan_autoconsommation(CONSO_PLATE, PROD_CLOCHE)
        self.assertAlmostEqual(
            bilan['autoconsomme_kwh'] + bilan['import_reseau_kwh'],
            bilan['consommation_kwh'], places=3)
        self.assertAlmostEqual(
            bilan['autoconsomme_kwh'] + bilan['surplus_kwh'],
            bilan['production_kwh'], places=3)

    def test_la_definition_publiee_dit_la_regle(self):
        bilan = bilan_autoconsommation(CONSO_PLATE, PROD_CLOCHE)
        self.assertIn('COUV-AUTO', bilan['definition'])


class SansCourbeTest(unittest.TestCase):

    def test_sans_courbe_aucun_taux_n_est_publie(self):
        for charge, production in ((None, PROD_CLOCHE),
                                   (CONSO_PLATE, None),
                                   ([], []), (None, None)):
            with self.subTest(charge=bool(charge), prod=bool(production)):
                bilan = bilan_autoconsommation(charge, production)
                self.assertFalse(bilan['publiable'])
                self.assertIsNone(bilan['taux_couverture'])
                self.assertIsNone(bilan['taux_autoconsommation'])
                self.assertEqual(bilan['motif'], MOTIF_SANS_COURBE)

    def test_deux_periodes_differentes_sont_refusees(self):
        with self.assertRaises(BilanInvalide) as refus:
            bilan_autoconsommation(CONSO_PLATE, PROD_CLOCHE * 12)
        self.assertIn('même période', str(refus.exception))

    def test_une_heure_illisible_nomme_son_rang(self):
        mauvaise = list(CONSO_PLATE)
        mauvaise[5] = 'beaucoup'
        with self.assertRaises(BilanInvalide) as refus:
            bilan_autoconsommation(mauvaise, PROD_CLOCHE)
        self.assertEqual(refus.exception.champ, 'consommation[5]')


class CibleDeCouvertureTest(unittest.TestCase):
    """ACAL835 — le plus petit N dont la couverture COUV-AUTO atteint la cible.

    Charge plate 1 kW, production 2 kW pour 10 modules : N modules produisent
    0,2 × N kW, donc couvrent 20 % × N (jusqu'à 100 % à 5 modules)."""

    CHARGE = [1.0] * 24
    PRODUCTION = [2.0] * 24

    def _cherche(self, cible, n0=10):
        from apps.calepinage.services.cible_couverture import (
            plus_petit_nombre_pour_couverture)

        return plus_petit_nombre_pour_couverture(
            self.CHARGE, self.PRODUCTION, n0, cible)

    def test_plus_petit_n_a_70_pour_cent(self):
        trouve = self._cherche(70)
        self.assertEqual(trouve['nombre_modules'], 4)  # 3 → 60 %, 4 → 80 %
        self.assertEqual(trouve['couverture_pct'], 80.0)
        self.assertIs(trouve['atteint'], True)
        self.assertEqual(trouve['maximum']['nombre_modules'], 10)

    def test_une_cible_exactement_atteinte_ne_monte_pas_d_un_cran(self):
        self.assertEqual(self._cherche(60)['nombre_modules'], 3)
        self.assertEqual(self._cherche(100)['nombre_modules'], 5)

    def test_cible_inatteignable_dit_le_maximum_sans_depasser_le_pose(self):
        from apps.calepinage.services.cible_couverture import (
            plus_petit_nombre_pour_couverture)

        # Les 3 modules posés produisent 0,6 kW à plat : 60 % au plus.
        trouve = plus_petit_nombre_pour_couverture(
            self.CHARGE, [0.6] * 24, 3, 70)
        self.assertIs(trouve['atteint'], False)
        self.assertIsNone(trouve['nombre_modules'])
        self.assertEqual(trouve['couverture_pct'], 60.0)
        self.assertEqual(trouve['maximum'],
                         {'nombre_modules': 3, 'couverture_pct': 60.0})

    def test_la_couverture_servie_est_celle_du_bilan_horaire(self):
        from apps.calepinage.services.cible_couverture import (
            plus_petit_nombre_pour_couverture)

        # Production en cloche : N0 = 4, la couverture n'est PAS prod ÷ conso.
        trouve = plus_petit_nombre_pour_couverture(
            CONSO_PLATE, PROD_CLOCHE, 4, 30)
        bilan = bilan_autoconsommation(
            CONSO_PLATE, [p * trouve['nombre_modules'] / 4
                          for p in PROD_CLOCHE])
        self.assertEqual(trouve['couverture_pct'],
                         round(100 * bilan['taux_couverture'], 2))
        self.assertGreaterEqual(trouve['couverture_pct'], 30)

    def _serie(self, **colonnes):
        points = [dict({'p_ac_kw': 2.0, 'charge_kwh': 1.0}, **colonnes)
                  for _ in range(24)]
        return {'pas_minutes': 60, 'tronquee': False, 'points': points}

    def test_le_socle_stocke_est_lu_ou_refuse_en_nommant_le_champ(self):
        from apps.calepinage.services.balayage import BalayageInvalide
        from apps.calepinage.services.cible_couverture import lire_socle

        frais = {'simule': True, 'simulation_perimee': False}
        charge, production = lire_socle(frais, self._serie(), 10)
        self.assertEqual((charge[0], production[0], len(charge)), (1.0, 2.0, 24))
        refus = {
            'simulation': [(dict(frais, simule=False), self._serie(), 10),
                           (dict(frais, simulation_perimee=True,
                                 motif='périmée'), self._serie(), 10),
                           (frais, dict(self._serie(), tronquee=True), 10)],
            'pose': [(frais, self._serie(), 0)],
            'electrique.batterie': [(frais, self._serie(
                batterie_soc_pct=50.0), 10)],
            'consommation': [(frais, self._serie(charge_kwh=None), 10)],
            'production': [(frais, self._serie(p_ac_kw=None), 10)],
        }
        for champ, cas in refus.items():
            for servi, serie, n0 in cas:
                with self.assertRaises(BalayageInvalide) as erreur:
                    lire_socle(servi, serie, n0)
                self.assertEqual(erreur.exception.champ, champ)
                self.assertFalse(erreur.exception.forme)

    def test_acal1917_la_couverture_a_une_taille_est_celle_du_balayage(self):
        """ACAL1917 — LA part couverte à une taille (cartes « Couvrir la facture » et « Le plus de
        panneaux ») : production rangée ramenée au prorata des kWc, bilan COUV-AUTO. 5 kWc posés
        produisent 2 kW à plat : 2 kWc produisent 0,8 kW et couvrent 80 % (= 4 modules sur 10)."""
        from apps.calepinage.services.cible_couverture import _couverture_du_socle

        frais = {'simule': True, 'simulation_perimee': False}
        mesures = {'modules': 10, 'kwc': 5.0}
        servi = _couverture_du_socle(frais, self._serie(), mesures, 2.0)
        self.assertEqual(servi, {'valeur': 80.0, 'unite': '%', 'etat': 'servi', 'motif': ''})
        self.assertEqual(servi['valeur'], self._cherche(70)['couverture_pct'])
        # Au-delà de la pose, la même règle ; jamais plus de 100 %.
        self.assertEqual(_couverture_du_socle(frais, self._serie(), mesures, 10.0)['valeur'], 100.0)

    def test_acal1917_sans_socle_la_part_est_omise_avec_sa_raison(self):
        from apps.calepinage.services.cible_couverture import (
            MOTIF_KWC_POSE_INCONNU, MOTIF_KWC_VISE_INCONNU, _couverture_du_socle)

        frais = {'simule': True, 'simulation_perimee': False}
        mesures = {'modules': 10, 'kwc': 5.0}
        cas = [((dict(frais, simule=False), self._serie(), mesures, 2.0),
                'Aucune simulation à jour : lancez la simulation.'),
               ((frais, self._serie(batterie_soc_pct=50.0), mesures, 2.0),
                "La batterie déplace l'énergie : la couverture visée n'est pas cherchée avec elle."),
               ((frais, self._serie(), {'modules': 10, 'kwc': None}, 2.0), MOTIF_KWC_POSE_INCONNU)]
        cas += [((frais, self._serie(), mesures, kwc), MOTIF_KWC_VISE_INCONNU)
                for kwc in (None, 0, -1.0, True, float('nan'))]
        for arguments, motif in cas:
            with self.subTest(arguments=arguments[2:]):
                self.assertEqual(_couverture_du_socle(*arguments),
                                 {'valeur': None, 'unite': '%', 'etat': 'omis', 'motif': motif})

    def test_acal1917_part_non_calculee_ou_sans_conso_horaire_la_carte_est_omise(self):
        """Relecture p2 (B5) — la part d'une carte n'est servie que du bilan horaire rangé
        (``charge_kwh`` sur chaque point, écrit par la seule autoconsommation calculée). Part non
        calculée par la simulation, ou consommation non horaire (agricole / pompage sans courbe) :
        ``omis`` avec le motif de la simulation, même si le bloc relit des taux de la conception
        (T4-X7-002 ne sert jamais une carte)."""
        from apps.calepinage.services.cible_couverture import _couverture_du_socle

        frais = {'simule': True, 'simulation_perimee': False}
        mesures = {'modules': 10, 'kwc': 5.0}
        sans_charge = {'pas_minutes': 60, 'tronquee': False, 'points': [{'p_ac_kw': 2.0} for _ in range(24)]}
        non_calculee = {'taux_couverture': None, 'motif_absence': 'Motif servi par la simulation.'}
        cas = [(dict(frais, autoconsommation=non_calculee), sans_charge, 'Motif servi par la simulation.'),
               (dict(frais, autoconsommation=non_calculee), self._serie(charge_kwh=None),
                'Motif servi par la simulation.'),
               (frais, sans_charge, 'Aucune consommation horaire.'),
               (dict(frais, autoconsommation={'taux_couverture': 0.63, 'motif_absence': ''}), sans_charge,
                'Aucune consommation horaire.')]
        for servi, serie, motif in cas:
            for kwc in (2.0, 5.0, 8.0):
                with self.subTest(autoconsommation=servi.get('autoconsommation'), kwc=kwc):
                    self.assertEqual(_couverture_du_socle(servi, serie, mesures, kwc),
                                     {'valeur': None, 'unite': '%', 'etat': 'omis', 'motif': motif})

    def test_acal1917_la_couverture_lit_la_simulation_stockee(self):
        from types import SimpleNamespace
        from unittest import mock

        from apps.calepinage import selectors
        from apps.calepinage.services.cible_couverture import couverture_a_la_taille

        calepinage = SimpleNamespace(resultat={'serie_horaire': self._serie()})
        with mock.patch.object(selectors, 'resultat_servi',
                               return_value={'simule': True, 'simulation_perimee': False}), \
                mock.patch.object(selectors, 'mesures_du_calepinage',
                                  return_value={'modules': 10, 'kwc': 5.0}):
            self.assertEqual(couverture_a_la_taille(calepinage, 3.0)['valeur'], 100.0)
            self.assertEqual(couverture_a_la_taille(calepinage, 1.0)['valeur'], 40.0)

    def test_r101_part_serie_au_jour_la_part_de_la_pose_est_lue_sans_recalcul(self):
        """R101-PART — fenêtre météo de plusieurs années : la série rangée ne garde que le total de
        chaque jour, le bilan horaire ne se relit pas. À la taille POSÉE, la carte lit la part que la
        simulation a calculée sur l'heure (celle de Résultats, une seule source) ; jamais un taux de
        la conception (Relecture p2 B5) ; à une autre taille, une phrase claire qui dit quoi faire."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.calepinage import selectors
        from apps.calepinage.services.cible_couverture import (
            MOTIF_SERIE_AU_JOUR_AUTRE_TAILLE, couverture_a_la_taille)

        energie = {'autoconsomme_kwh': 400.0, 'production_kwh': 800.0, 'consommation_kwh': 1000.0,
                   'apres_batterie': False}
        pose = {'taux_couverture': 0.4123, 'taux_source': 'pose', 'energie': energie, 'motif_absence': ''}
        conception = dict(pose, taux_couverture=0.7, taux_source='conception')

        def part(autoconsommation, kwc, serie=None):
            servi = {'simule': True, 'simulation_perimee': False, 'autoconsommation': autoconsommation}
            calepinage = SimpleNamespace(resultat={'serie_horaire': serie or dict(self._serie(), tronquee=True)})
            with mock.patch.object(selectors, 'resultat_servi', return_value=servi), \
                    mock.patch.object(selectors, 'mesures_du_calepinage',
                                      return_value={'modules': 10, 'kwc': 5.0}):
                return couverture_a_la_taille(calepinage, kwc)

        servie = {'unite': '%', 'etat': 'servi', 'motif': ''}
        self.assertEqual(part(pose, 5.0), dict(servie, valeur=41.23))
        self.assertEqual(part(pose, 5.004), dict(servie, valeur=41.23))
        self.assertEqual(part(dict(pose, taux_source='autre_installation'), 5.0), dict(servie, valeur=41.23))
        # Bloc qui sert la conception : la part PROPRE de la pose, relue sur ses énergies.
        self.assertEqual(part(conception, 5.0), dict(servie, valeur=40.0))

        omis = {'valeur': None, 'unite': '%', 'etat': 'omis'}
        self.assertEqual(part(pose, 3.0), dict(omis, motif=MOTIF_SERIE_AU_JOUR_AUTRE_TAILLE))
        for attendu in ('plusieurs années', 'taille posée', 'Résultats', 'une année',
                        'Réglages simulation', 'relancez la simulation'):
            self.assertIn(attendu, MOTIF_SERIE_AU_JOUR_AUTRE_TAILLE)
        batterie = "La batterie déplace l'énergie : la couverture visée n'est pas cherchée avec elle."
        avec_batterie = dict(self._serie(batterie_soc_pct=50.0), tronquee=True)
        self.assertEqual(part(pose, 5.0, avec_batterie), dict(omis, motif=batterie))
        self.assertEqual(part(dict(pose, energie=dict(energie, apres_batterie=True)), 5.0),
                         dict(omis, motif=batterie))
        self.assertEqual(part({'taux_couverture': None, 'motif_absence': 'Motif servi.'}, 5.0),
                         dict(omis, motif='Motif servi.'))
        self.assertEqual(part(None, 5.0), dict(omis, motif='Aucune consommation horaire.'))

    def test_lot69_un_pan_sans_module_lit_la_puissance_de_la_pose_simulee(self):
        """R104-2 — des panneaux posés sur un pan qui ne désigne aucun module : la carte dit la part de la
        pose que la simulation a jugée, jamais « puissance de la pose inconnue ». Une autre pose : inconnue."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.calepinage import selectors
        from apps.calepinage.services.cible_couverture import MOTIF_KWC_POSE_INCONNU, couverture_a_la_taille

        document = {'schema_version': 2, 'zones': [{'id': 'z1', 'vertices': [[0, 0], [10, 0], [10, 6]],
                                                    'geometry': {'count': 10, 'panels': [{}] * 10}}]}
        calepinage = SimpleNamespace(resultat={'serie_horaire': self._serie()}, roof_layout=document)

        def part(pose):
            servi = {'simule': True, 'simulation_perimee': False, 'pose': pose}
            with mock.patch.object(selectors, 'resultat_servi', return_value=servi):
                return couverture_a_la_taille(calepinage, 1.0)

        self.assertEqual(part({'total_modules': 10, 'kwc': 5.0}),
                         {'valeur': 40.0, 'unite': '%', 'etat': 'servi', 'motif': ''})
        for autre in (None, {'total_modules': 8, 'kwc': 4.0}, {'total_modules': 10, 'kwc': None}):
            with self.subTest(pose=autre):
                self.assertEqual(part(autre)['motif'], MOTIF_KWC_POSE_INCONNU)

    def test_acal835_balayer_objectif_lit_la_simulation_stockee(self):
        from types import SimpleNamespace
        from unittest import mock

        from apps.calepinage import selectors
        from apps.calepinage.services import balayage

        calepinage = SimpleNamespace(resultat={'serie_horaire': self._serie()})
        corps = {'objectif': {'critere': 'couverture', 'cible_pct': 70}}
        etapes = []
        servi = {'simule': True, 'simulation_perimee': False}
        with mock.patch.object(selectors, 'resultat_servi', return_value=servi), \
                mock.patch.object(selectors, 'mesures_du_calepinage',
                                  return_value={'modules': 10}):
            resultat = balayage.balayer_objectif(
                calepinage, corps, progression=etapes.append)
        # Charge 1 kW, production 2 kW pour 10 modules : 4 modules couvrent 80 %.
        self.assertEqual(resultat['nombre_modules'], 4)
        self.assertEqual(resultat['couverture_pct'], 80.0)
        self.assertIs(resultat['atteint'], True)
        self.assertEqual(resultat['objectif'], corps['objectif'])
        self.assertIs(resultat['complete'], True)
        self.assertEqual(resultat['etat'], 'done')
        self.assertEqual(etapes, [95])

    def test_acal835_le_resultat_a_la_forme_du_contrat_et_dit_l_hypothese(self):
        """C2 : le résultat sert EXACTEMENT les clés du contrat, l'hypothèse
        dite mot pour mot, le maximum = les N0 posés, rien d'omis."""
        import json
        from types import SimpleNamespace
        from unittest import mock

        from apps.calepinage import selectors
        from apps.calepinage.services import balayage
        from apps.calepinage.services.cible_couverture import MENTION_HYPOTHESE

        contrat = json.loads(
            (RACINE_MODULE / 'contract_samples' / 'calepinage_balayage.json'
             ).read_text(encoding='utf-8'))['exemple_resultat_objectif']
        calepinage = SimpleNamespace(resultat={'serie_horaire': self._serie()})
        corps = {'objectif': {'critere': 'couverture', 'cible_pct': 70}}
        with mock.patch.object(selectors, 'resultat_servi',
                               return_value={'simule': True,
                                             'simulation_perimee': False}), \
                mock.patch.object(selectors, 'mesures_du_calepinage',
                                  return_value={'modules': 10}):
            resultat = balayage.balayer_objectif(calepinage, corps)
        self.assertEqual(set(resultat), set(contrat))
        self.assertEqual(set(resultat['maximum']), set(contrat['maximum']))
        self.assertEqual(resultat['hypothese'], MENTION_HYPOTHESE)
        self.assertEqual(resultat['hypothese'], contrat['hypothese'])
        self.assertEqual(resultat['socle_manquant'], [])
        self.assertEqual(resultat['maximum']['nombre_modules'], 10)

    def test_acal2024_le_plus_petit_nombre_se_lit_dans_la_simulation_rangee(self):
        """G6 (ACAL2024) — la dernière clause, de bout en bout, météo FIXÉE (PVGIS bouchonné) : une VRAIE
        simulation est rangée, puis l'objectif de couverture rend le plus petit nombre dont la part, relue
        ici heure par heure dans la série rangée, atteint la cible ; aucun appel météo ni calcul de plus.
        Mutants : chercher dans une autre série, ou rendre N + 1 ⇒ échec."""
        import copy
        from unittest import mock

        from apps.calepinage.services import balayage, simulation
        from . import acal_livrables_helpers as aides

        meteo = aides._ClientRejoue()
        une_annee = [p for p in meteo.reponse['points'] if p['annee'] == 2020]
        meteo.reponse['points'] = meteo.reponse['serie_horaire']['points'] = une_annee
        meteo.reponse['annees'] = meteo.reponse['meteo']['annees'] = [2020]
        meteo.reponse['meteo']['fenetre_annees'] = '2020-2020'
        document = dict(copy.deepcopy(aides.LAYOUT_SIMULABLE), consumption={
            'courbe24': [0.5] * 8 + [3.0] * 10 + [1.0] * 6, 'methode': 'courbe', 'source': {'origine': 'essai'}})
        reglages = copy.deepcopy(aides.REGLAGES)
        reglages['simulation']['fenetre_annees']['valeur'] = [2020, 2020]
        societe = dict(aides._PARAMETRES_REELS(None) or {}, imagerie={'fuseau': 'Africa/Casablanca'})
        with mock.patch.dict(aides.REGLAGES, reglages), \
                mock.patch.object(aides, '_PARAMETRES_REELS', return_value=societe), \
                mock.patch.object(aides, '_ClientRejoue', return_value=meteo):
            calepinage = aides.calepinage_simule_reel(document)
            demandes = len(meteo.demandes)
            self.assertTrue(demandes)  # la simulation a bien lu la météo fixée
            points = calepinage.resultat['serie_horaire']['points']
            self.assertEqual(len(points), 48)

            def part(nombre):  # l'oracle : min(consommé, produit) heure par heure, relu dans la série rangée
                return 100 * sum(min(p['charge_kwh'], p['p_w'] / 1000 * nombre / 12) for p in points) / sum(
                    p['charge_kwh'] for p in points)

            self.assertGreater(part(12), 25)
            with aides.patch_materiel(), mock.patch.object(
                    simulation, 'simuler_calepinage', side_effect=AssertionError('aucune simulation de plus')):
                for cible in (5, 15, 25):
                    with self.subTest(cible=cible):
                        trouve = balayage.balayer_objectif(
                            calepinage, {'objectif': {'critere': 'couverture', 'cible_pct': cible}})
                        attendu = next(n for n in range(1, 13) if part(n) >= cible)
                        self.assertEqual(trouve['nombre_modules'], attendu)
                        self.assertAlmostEqual(trouve['couverture_pct'], part(attendu), delta=0.01)
            self.assertEqual(len(meteo.demandes), demandes)

    def test_acal1628_serie_au_jour_dit_le_reglage_et_le_geste(self):
        from apps.calepinage.services.balayage import BalayageInvalide
        from apps.calepinage.services.cible_couverture import lire_socle

        frais = {'simule': True, 'simulation_perimee': False}
        with self.assertRaises(BalayageInvalide) as erreur:
            lire_socle(frais, dict(self._serie(), tronquee=True), 10)
        motif = str(erreur.exception)
        self.assertIn('fenêtre météo', motif)
        self.assertIn('une année', motif)
        self.assertIn('Réglages simulation', motif)
        self.assertIn('dimensionner par objectif', motif)
        self.assertEqual(erreur.exception.champ, 'simulation')

    def test_la_forme_de_l_objectif_est_refusee_en_400(self):
        from apps.calepinage.services.balayage import (
            BalayageInvalide, valider_objectif)

        for objectif in ({'critere': 'autoconsommation', 'cible_pct': 70},
                         {'critere': 'couverture', 'cible_pct': 0},
                         {'critere': 'couverture', 'cible_pct': 100.5},
                         {'critere': 'couverture', 'cible_pct': '70'},
                         {'critere': 'couverture'}, 'couverture'):
            with self.assertRaises(BalayageInvalide) as erreur:
                valider_objectif(None, {'objectif': objectif})
            self.assertTrue(erreur.exception.forme)
            self.assertTrue(erreur.exception.champ.startswith('objectif'))


class SurfaceAucunForfaitTest(unittest.TestCase):
    """Aucun ratio d'autoconsommation forfaitaire dans le module."""

    #: Les noms des ratios forfaitaires de l'écran devis. Ils n'ont RIEN à
    #: faire ici : le module calcule, il ne recopie pas un pourcentage.
    NOMS_INTERDITS = ('AUTOCONSO_SANS', 'AUTOCONSO_AVEC',
                      'TAUX_AUTOCONSO_DEFAUT')

    def test_aucun_ratio_forfaitaire_n_est_employe(self):
        fautifs = []
        for chemin in RACINE_MODULE.rglob('*.py'):
            if 'tests' in chemin.parts or 'migrations' in chemin.parts:
                continue
            arbre = ast.parse(chemin.read_text(encoding='utf-8'),
                              filename=str(chemin))
            identifiants = set()
            for noeud in ast.walk(arbre):
                if isinstance(noeud, ast.Name):
                    identifiants.add(noeud.id)
                elif isinstance(noeud, ast.Attribute):
                    identifiants.add(noeud.attr)
                elif isinstance(noeud, ast.alias):
                    identifiants.add(noeud.name.split('.')[-1])
            for nom in self.NOMS_INTERDITS:
                if nom in identifiants:
                    fautifs.append(f'{chemin.name} : {nom}')
        self.assertEqual(fautifs, [], '; '.join(fautifs))

    def test_le_croisement_vient_du_moteur_unique(self):
        """Une seconde arithmétique d'autoconsommation finirait par diverger."""
        from apps.calepinage.services import autoconsommation

        self.assertIs(
            autoconsommation.hourly_self_consumption.__module__.endswith(
                'solar_design'), True)


class CalepinageDeLeadTest(unittest.TestCase):
    """ACAL2024 (D-ACAL-97) — un calepinage DE LEAD lit autoconsommation et couverture sur la
    conception rangée ; sans lead, il garde son bilan propre."""

    CONCEPTION = {'etat': 'complet', 'marche': 'residentiel', 'option_retenue': 'avec', 'version': 3,
                  'valeurs': {'sans': {'autoconsommation': {'valeur': 0.9}, 'couverture': {'valeur': 0.2}},
                              'avec': {'autoconsommation': {'valeur': 0.42}, 'couverture': {'valeur': 0.61},
                                       'nb_panneaux': {'valeur': 6}}}}

    def _lire(self, calepinage, conception):
        from unittest import mock

        from apps.calepinage.services import devis_retenu
        from apps.calepinage.services.etapes import autoconsommation as etape

        with mock.patch.object(devis_retenu, 'conception_du_calepinage', return_value=conception) as lu:
            return etape.taux_de_la_conception(calepinage), lu

    def test_le_lead_lit_l_option_retenue_de_la_conception(self):
        import types

        taux, lu = self._lire(types.SimpleNamespace(lead_id=7), self.CONCEPTION)
        self.assertEqual(taux, {'taux_autoconsommation': 0.42, 'taux_couverture': 0.61,
                                'version': 3, 'panneaux': 6, 'kwc': None, 'batterie': True,
                                'marche': 'residentiel'})
        lu.assert_called_once()

    def test_lot94_le_bilan_propre_n_a_que_deux_appelants(self):
        """R1 (ACAL2024) — dans tout le backend Django, ``bilan_autoconsommation`` n'est appelé que par l'étape de la
        simulation et par la cible de couverture : ni le verdict de batterie, ni un second lecteur."""
        import ast
        from pathlib import Path

        racine, appelants = Path(__file__).resolve().parents[3], set()
        for fichier in racine.rglob('*.py'):
            if 'tests' in fichier.relative_to(racine).parts:
                continue
            texte = fichier.read_text(encoding='utf-8')
            if 'bilan_autoconsommation' in texte and any(
                    isinstance(n, ast.Call) and 'bilan_autoconsommation' in (getattr(n.func, 'id', ''),
                                                                             getattr(n.func, 'attr', ''))
                    for n in ast.walk(ast.parse(texte))):
                appelants.add(fichier.relative_to(racine).as_posix())
        self.assertEqual(appelants, {'apps/calepinage/services/cible_couverture.py',
                                     'apps/calepinage/services/etapes/autoconsommation.py'})

    def test_sans_lead_ou_sans_conception_complete_rien_n_est_lu(self):
        import types

        taux, lu = self._lire(types.SimpleNamespace(lead_id=None), self.CONCEPTION)
        self.assertIsNone(taux)
        lu.assert_not_called()
        for conception in (None, dict(self.CONCEPTION, etat='refus'), dict(self.CONCEPTION, marche='agricole')):
            self.assertIsNone(self._lire(types.SimpleNamespace(lead_id=7), conception)[0])

    def test_sans_batterie_le_bloc_publie_les_taux_de_la_simulation_et_le_dit(self):
        """D-ACAL-324 — sans batterie, la simulation heure par heure fait foi (avant : les taux des douze
        journées moyennes de la conception, ACAL2024) ; un marché professionnel garde ACAL2024."""
        from apps.calepinage.services.etapes import autoconsommation as etape
        from apps.calepinage.tests.test_calx190_autoconsommation import contexte_de_test, serie_de_test

        _serie, propre = etape.bloc_autoconsommation(serie_de_test(), contexte_de_test())
        contexte = dict(contexte_de_test(), **{etape.CLE_TAUX_CONCEPTION: {
            'taux_autoconsommation': 0.42, 'taux_couverture': 0.61, 'version': 3, 'panneaux': 6}})
        _serie, lu = etape.bloc_autoconsommation(serie_de_test(), contexte)
        self.assertNotEqual(propre['taux_couverture'], 0.61)
        self.assertEqual((lu['taux_autoconsommation'], lu['taux_couverture']),
                         (propre['taux_autoconsommation'], propre['taux_couverture']))
        self.assertIn('simulation heure par heure', lu['definition'])
        self.assertIn('la fiche du lead et le devis', lu['definition'])
        self.assertEqual(lu['energie'], propre['energie'])  # les énergies restent celles de la pose
        self.assertEqual(propre['definition'], etape.DEFINITION_TAUX)
        self.assertEqual((propre['taux_source'], lu['taux_source']), ('pose', 'pose'))
        contexte[etape.CLE_TAUX_CONCEPTION]['marche'] = 'commercial'
        _serie, pro = etape.bloc_autoconsommation(serie_de_test(), contexte)
        self.assertEqual((pro['taux_autoconsommation'], pro['taux_couverture'], pro['taux_source']),
                         (0.42, 0.61, 'conception'))

    def test_avec_batterie_les_taux_restent_ceux_de_la_conception_et_le_disent(self):
        """ACAL2024 tient avec batterie : D-ACAL-324 ne touche que les dossiers sans batterie."""
        from apps.calepinage.services.etapes import autoconsommation as etape

        conception = {'taux_autoconsommation': 0.42, 'taux_couverture': 0.61, 'version': 3,
                      'panneaux': 6, 'kwc': 3.55, 'batterie': True, 'marche': 'residentiel'}
        lu = etape._taux_publies((0.5, 0.7), conception, 3.55, True)
        self.assertEqual((lu['taux_autoconsommation'], lu['taux_couverture'], lu['taux_source']),
                         (0.42, 0.61, 'conception'))
        self.assertIn('conception du lead (version 3, 6 panneaux)', lu['definition'])

    def _bloc_de_lead(self, conception, kwc_pose=None):
        from apps.calepinage.services.etapes import autoconsommation as etape
        from apps.calepinage.tests.test_calx190_autoconsommation import contexte_de_test, serie_de_test

        contexte = dict(contexte_de_test(), **{etape.CLE_TAUX_CONCEPTION: conception})
        if kwc_pose is not None:
            contexte['plans_poses'] = [{'kwc': kwc_pose - 1.0}, {'kwc': 1.0}]
        return etape.bloc_autoconsommation(serie_de_test(), contexte)[1]

    def test_t4_x7_002_conception_avec_batterie_pose_sans_les_taux_de_la_pose(self):
        """T4-X7-002 — conception « avec batterie » (76 %), pose simulée sans batterie : le bloc ne
        publie pas 76 % à côté d'énergies qui en font 47 % ; il publie les taux de SES énergies."""
        from apps.calepinage.services.etapes import autoconsommation as etape
        from apps.calepinage.tests.test_calx190_autoconsommation import contexte_de_test, serie_de_test

        _serie, propre = etape.bloc_autoconsommation(serie_de_test(), contexte_de_test())
        lu = self._bloc_de_lead({'taux_autoconsommation': 0.42, 'taux_couverture': 0.7654, 'version': 3,
                                 'panneaux': 7, 'kwc': None, 'batterie': True})
        self.assertEqual((lu['taux_autoconsommation'], lu['taux_couverture']),
                         (propre['taux_autoconsommation'], propre['taux_couverture']))
        self.assertNotEqual(lu['taux_couverture'], 0.7654)
        energie = lu['energie']
        self.assertAlmostEqual(lu['taux_couverture'],
                               energie['autoconsomme_kwh'] / energie['consommation_kwh'], places=3)
        self.assertEqual(lu['taux_source'], 'autre_installation')
        self.assertIn('(version 3, 7 panneaux, avec batterie) décrit une autre installation', lu['definition'])

    def test_t4_x7_002_conception_d_une_autre_puissance_les_taux_de_la_pose(self):
        lu = self._bloc_de_lead({'taux_autoconsommation': 0.42, 'taux_couverture': 0.61, 'version': 3,
                                 'panneaux': 7, 'kwc': 3.85, 'batterie': False}, kwc_pose=3.55)
        self.assertNotEqual(lu['taux_couverture'], 0.61)
        self.assertEqual(lu['taux_source'], 'autre_installation')
        self.assertIn('7 panneaux, 3,85 kWc)', lu['definition'])

    def test_t4_x7_002_meme_installation_sans_batterie_les_taux_de_la_simulation(self):
        """Même puissance, aucune batterie des deux côtés : la simulation fait foi (D-ACAL-324 ; avant,
        les taux de la conception), et ses taux sont ceux des énergies publiées à côté."""
        lu = self._bloc_de_lead({'taux_autoconsommation': 0.42, 'taux_couverture': 0.61, 'version': 3,
                                 'panneaux': 7, 'kwc': 3.55, 'batterie': False}, kwc_pose=3.55)
        energie = lu['energie']
        self.assertEqual(lu['taux_source'], 'pose')
        self.assertNotEqual(lu['taux_couverture'], 0.61)
        self.assertAlmostEqual(lu['taux_couverture'],
                               energie['autoconsomme_kwh'] / energie['consommation_kwh'], places=3)
        self.assertNotIn('conception du lead', lu['definition'])

    def test_t4_x7_002_aucun_taux_de_conception_pose_et_jamais_autre_installation(self):
        """Revue du 25/11 — sans taux de conception (pas de lead, conception incomplète au moment de
        la simulation, agricole, taux absent : ``CLE_TAUX_CONCEPTION`` vaut ``None``) le bloc garde
        son bilan propre, ``taux_source: 'pose'`` — JAMAIS le signal d'un écart réel."""
        from apps.calepinage.services.etapes import autoconsommation as etape
        from apps.calepinage.tests.test_calx190_autoconsommation import contexte_de_test, serie_de_test

        for contexte in (contexte_de_test(), dict(contexte_de_test(), **{etape.CLE_TAUX_CONCEPTION: None})):
            contexte['plans_poses'] = [{'kwc': 3.55}]
            _serie, bloc = etape.bloc_autoconsommation(serie_de_test(), contexte)
            self.assertEqual(bloc['taux_source'], 'pose')
            self.assertEqual(bloc['definition'], etape.DEFINITION_TAUX)

    def test_r95_le_bloc_servi_relit_la_conception_d_aujourd_hui(self):
        """R95 n° 2 — la conception du lead est recalculée APRÈS la simulation (version 3 à
        5,68 kWc, puis version 5 à la puissance de la pose) : l'empreinte de simulation ne la
        compte pas, le résultat reste « à jour ». « Pourquoi ce chiffre ? » ne nomme plus la
        version 3 : le bloc SERVI relit la conception courante, celle que lit le chiffrage du lead
        (``chiffrer_conception`` → ``conception_ou_calcul``). Appelant de production :
        ``electrique.resultat_calepinage``, juste après ``_simulation_servie``."""
        import copy

        from apps.calepinage.services.etapes import autoconsommation as etape

        ancienne = {'taux_autoconsommation': 0.42, 'taux_couverture': 0.61, 'version': 3,
                    'panneaux': 8, 'kwc': 5.68, 'batterie': False}
        courante = {'taux_autoconsommation': 0.38, 'taux_couverture': 0.66, 'version': 5,
                    'panneaux': 16, 'kwc': 11.36, 'batterie': False}
        range_ = self._bloc_de_lead(ancienne, kwc_pose=11.36)
        self.assertEqual(range_['taux_source'], 'autre_installation')

        # D-ACAL-324 — la conception du jour décrit cette pose sans batterie : la simulation fait foi.
        servi = etape.relire_les_taux_a_la_conception(copy.deepcopy(range_), courante, 11.36)
        self.assertEqual((servi['taux_source'], servi['taux_autoconsommation'], servi['taux_couverture']),
                         ('pose', range_['taux_autoconsommation'], range_['taux_couverture']))
        self.assertEqual(servi['definition'], etape.DEFINITION_TAUX_SIMULATION)
        self.assertNotIn('version 3', servi['definition'])
        self.assertEqual(servi['energie'], range_['energie'])  # les énergies restent celles de la pose

        # Un bloc rangé AVANT la décision porte les taux de la conception : ceux de ses énergies sont servis.
        ancien = dict(copy.deepcopy(range_), taux_source='conception', taux_autoconsommation=0.42,
                      taux_couverture=0.61)
        relu = etape.relire_les_taux_a_la_conception(ancien, courante, 11.36)
        self.assertEqual(relu['taux_source'], 'pose')
        self.assertAlmostEqual(relu['taux_couverture'], range_['taux_couverture'], places=3)
        self.assertAlmostEqual(relu['taux_autoconsommation'], range_['taux_autoconsommation'], places=3)

        # Sens inverse : rangé « pose », la conception change de puissance — les taux redeviennent
        # ceux des énergies publiées (jamais les anciens taux de la conception).
        meme = dict(ancienne, kwc=11.36)
        range_ = self._bloc_de_lead(meme, kwc_pose=11.36)
        servi = etape.relire_les_taux_a_la_conception(copy.deepcopy(range_), dict(courante, kwc=9.0), 11.36)
        energie = servi['energie']
        self.assertEqual(servi['taux_source'], 'autre_installation')
        self.assertAlmostEqual(servi['taux_couverture'],
                               energie['autoconsomme_kwh'] / energie['consommation_kwh'], places=3)
        self.assertAlmostEqual(servi['taux_autoconsommation'],
                               energie['autoconsomme_kwh'] / energie['production_kwh'], places=3)
        self.assertIn('(version 5, 16 panneaux, 9,00 kWc) décrit une autre installation', servi['definition'])

        # Conception inchangée : le bloc servi est le bloc rangé, au caractère près.
        self.assertEqual(etape.relire_les_taux_a_la_conception(copy.deepcopy(range_), meme, 11.36), range_)

    def _servi_par_resultat_calepinage(self, range_, courante):
        """Le bloc ``autoconsommation`` que sert ``electrique.resultat_calepinage`` (appelant de
        production) quand ``range_`` est déposé dans une simulation À JOUR et que la conception
        COURANTE du lead vaut ``courante``."""
        from unittest import mock

        from apps.calepinage.services.electrique import resultat_calepinage
        from apps.calepinage.services.etapes import autoconsommation as etape
        from apps.calepinage.tests.test_calx70_resultat_sert_la_simulation import (
            LAYOUT, MATERIEL, _Calepinage, _document_simule, _empreinte_du_document)

        depose = _document_simule(_empreinte_du_document(LAYOUT))
        depose['autoconsommation'] = range_
        with mock.patch.object(etape, 'taux_de_la_conception', return_value=courante):
            servi = resultat_calepinage(_Calepinage(LAYOUT, resultat=depose), materiel=MATERIEL)
        self.assertFalse(servi['simulation_perimee'])
        return servi['autoconsommation']

    def test_r95_reprise_le_service_relit_la_conception_d_aujourd_hui(self):
        """R95 n° 2 par l'appelant de production : ``resultat_calepinage`` relit la conception COURANTE
        (version 5) à côté d'un bloc rangé sur la version 3 d'une autre puissance. D-ACAL-324 : sans
        batterie, il sert les taux de la simulation (avant : ceux de la conception). Mutant : retirer
        l'appel à ``relire_les_taux_a_la_conception`` ⇒ le bloc rangé est servi, échec."""
        from apps.calepinage.services.etapes import autoconsommation as etape

        ancienne = {'taux_autoconsommation': 0.42, 'taux_couverture': 0.61, 'version': 3,
                    'panneaux': 8, 'kwc': 5.68, 'batterie': False}
        courante = {'taux_autoconsommation': 0.38, 'taux_couverture': 0.66, 'version': 5,
                    'panneaux': 16, 'kwc': None, 'batterie': False}
        range_ = self._bloc_de_lead(ancienne, kwc_pose=11.36)
        self.assertEqual(range_['taux_source'], 'autre_installation')
        servi = self._servi_par_resultat_calepinage(range_, courante)
        self.assertEqual((servi['taux_source'], servi['taux_autoconsommation'], servi['taux_couverture']),
                         ('pose', range_['taux_autoconsommation'], range_['taux_couverture']))
        self.assertEqual(servi['definition'], etape.DEFINITION_TAUX_SIMULATION)

    def test_r95_reprise_une_autre_consommation_sert_la_part_du_jour_et_le_dit(self):
        """ACAL2083, décision du lot 26 voie (a) — la source unique de la part est la conception DU
        JOUR du lead. La simulation d'un lead lit la consommation de la conception
        (``document_avec_conso_de_la_conception``), l'empreinte ne la compte pas et NE la compte
        toujours pas (aucune simulation périmée par un recalcul de la conception). Conception
        recalculée (version 3 → 5) : ``resultat_calepinage`` sert la part de la version 5, celle
        que lit le chiffrage du lead (une seule part), et la définition dit que les ÉNERGIES datent
        de la version 3 — sans injonction : « à relancer » se décide sur l'empreinte, qui périme alors la
        simulation (ce bloc, sans empreinte, ne se compare pas). (Avant la décision, ce test figeait
        l'inverse : le bloc de la version simulée, 53 % servis à côté d'un chiffrage à 55 %.)
        Mutants : rétablir le ``return`` de la garde ⇒ taux de la version 3, échec ; ne plus
        ajouter la note ⇒ échec.
        D-ACAL-324 — sans batterie, cette règle ne reste que pour un résultat ANCIEN, sans l'empreinte
        de la consommation lue ; avec elle, la simulation à jour fait foi, sans note."""
        import copy

        from apps.calepinage.services.etapes import autoconsommation as etape
        from apps.calepinage.tests.test_calx190_autoconsommation import contexte_de_test, serie_de_test

        ancienne = {'taux_autoconsommation': 0.42, 'taux_couverture': 0.61, 'version': 3,
                    'panneaux': 8, 'kwc': 5.68, 'batterie': False}
        contexte = dict(contexte_de_test(), **{etape.CLE_TAUX_CONCEPTION: ancienne})
        contexte['consommation'] = dict(contexte['consommation'],
                                        source={'origine': 'conception', 'version': 3})
        contexte['plans_poses'] = [{'kwc': 11.36}]
        _serie, range_ = etape.bloc_autoconsommation(serie_de_test(), contexte)
        self.assertEqual(range_[etape.CLE_CONSO_SIMULEE], {'version': 3})

        courante = {'taux_autoconsommation': 0.38, 'taux_couverture': 0.66, 'version': 5,
                    'panneaux': 16, 'kwc': None, 'batterie': False}
        servi = self._servi_par_resultat_calepinage(range_, courante)
        self.assertEqual((servi['taux_source'], servi['taux_autoconsommation'], servi['taux_couverture']),
                         ('conception', 0.38, 0.66))
        self.assertEqual(servi['energie'], range_['energie'])  # les énergies restent celles simulées
        self.assertIn('conception du lead (version 5, 16 panneaux)', servi['definition'])
        self.assertIn('consommation de la conception du lead version 3', servi['definition'])
        self.assertIn("aujourd'hui en version 5", servi['definition'])
        self.assertNotIn('relancer la simulation', servi['definition'])
        self.assertNotIn('taux simulés', servi['definition'])  # les taux servis ne sont pas ceux de la v3
        # Relu deux fois (copie déjà relue) : une seule note, mêmes taux.
        note = etape.NOTE_CONSO_D_UNE_AUTRE_VERSION.format(simulee=3, courante=5)
        relu = etape.relire_les_taux_a_la_conception(copy.deepcopy(servi), courante, 11.36)
        self.assertEqual(relu['definition'].count(note), 1)
        self.assertEqual(relu['taux_couverture'], 0.66)

        # Même version, ou empreinte de la consommation lue : la simulation fait foi (aucune note).
        avec_empreinte = dict(range_, **{etape.CLE_CONSO_SIMULEE: {'version': 3, 'empreinte': 'a' * 64}})
        for bloc, conception in ((range_, dict(courante, version=3)), (avec_empreinte, courante)):
            servi = self._servi_par_resultat_calepinage(copy.deepcopy(bloc), conception)
            self.assertEqual((servi['taux_source'], servi['taux_couverture']), ('pose', range_['taux_couverture']))
            self.assertNotIn("aujourd'hui en version", servi['definition'])

    def test_acal2083_une_conception_recalculee_une_seule_part_celle_du_chiffrage(self):
        """ACAL2083 — MESURE des deux parts d'une même conception de lead, puis parité. Les deux
        nombres et leur source :
        - 53 % : ``etapes/autoconsommation.py::_publier`` range ``taux_couverture`` lu par
          ``taux_de_la_conception`` À LA SIMULATION (conception version 3) ; la tuile « De la
          consommation » des Résultats le lit dans ``GET resultat/``.
        - 55 % : ``ventes/domain/chiffrage_conception.py::_depuis_conception`` (``couverture_pct``)
          relit la conception DU JOUR (version 5) ; la carte de l'atelier le lit.
        Piste « l'empreinte n'inclut pas le taux » : CONFIRMÉE (la conception recalculée laisse la
        simulation à jour, ``simulation_perimee`` False) ; correctif retenu à la lecture (lot 26,
        voie (a)), l'empreinte ne change pas. Mutant : ``relire_les_taux_a_la_conception`` rend le
        bloc rangé ⇒ 0,53 servi à côté de 55,3, échec. Mêmes nombres que l'écran
        (``EtapeResultats.test.jsx``, ACAL2083).
        D-ACAL-324 — sans batterie, la simulation range désormais SES taux ; la parité ci-dessous reste
        celle d'un résultat ancien (sans l'empreinte de la consommation lue)."""
        import types

        from apps.calepinage.services.etapes import autoconsommation as etape
        from apps.calepinage.tests.test_calx190_autoconsommation import contexte_de_test, serie_de_test
        from apps.ventes.domain.chiffrage_conception import _depuis_conception

        def conception(version, couverture):
            return {'etat': 'complet', 'marche': 'residentiel', 'option_retenue': 'sans', 'version': version,
                    'entrees_utilisees': {'facture_hiver': 900},
                    'valeurs': {'sans': {'autoconsommation': {'valeur': 0.38}, 'couverture': {'valeur': couverture},
                                         'nb_panneaux': {'valeur': 16}}}}

        lead = types.SimpleNamespace(lead_id=7)
        v3, v5 = conception(3, 0.53), conception(5, 0.553)
        contexte = dict(contexte_de_test(), **{etape.CLE_TAUX_CONCEPTION: self._lire(lead, v3)[0]})
        contexte['consommation'] = dict(contexte['consommation'], source={'origine': 'conception', 'version': 3})
        contexte['plans_poses'] = [{'kwc': 11.36}]
        _serie, range_ = etape.bloc_autoconsommation(serie_de_test(), contexte)
        self.assertEqual(range_['taux_source'], 'pose')  # D-ACAL-324 : jamais le 53 % de la conception
        self.assertNotEqual(range_['taux_couverture'], 0.53)
        chiffrage = _depuis_conception(v5, 'residentiel')['couverture_pct']
        self.assertEqual(chiffrage['valeur'], 55.3)  # le 55 %, celui de la carte

        servi = self._servi_par_resultat_calepinage(range_, self._lire(lead, v5)[0])  # simulation toujours à jour
        self.assertEqual((servi['taux_source'], round(servi['taux_couverture'] * 100, 1)), ('conception', 55.3))
        self.assertEqual(round(servi['taux_couverture'] * 100, 1), chiffrage['valeur'])  # une seule part
        self.assertIn('conception du lead (version 5, 16 panneaux)', servi['definition'])
        self.assertEqual(servi['energie'], range_['energie'])

        # Empreinte de la consommation rangée : la simulation à jour fait foi, sa part reste.
        range_[etape.CLE_CONSO_SIMULEE]['empreinte'] = 'a' * 64
        servi = self._servi_par_resultat_calepinage(range_, self._lire(lead, v5)[0])
        self.assertEqual((servi['taux_source'], servi['taux_couverture']), ('pose', range_['taux_couverture']))

    def test_acal2083_la_note_et_l_etat_servi_suivent_la_meme_empreinte(self):
        """Une seule vérité entre le rapport et l'écran. Conception recalculée (version 3 → 5) à
        consommation ÉGALE : la simulation reste servie et le bloc ne parle ni de relancer ni d'une
        autre version. Consommation différente : la simulation est périmée (l'écran le dit et propose le
        calcul), pour le calepinage comme pour sa VARIANTE, qui lit le lead de son calepinage."""
        import copy
        import types
        from unittest import mock

        from apps.calepinage.services.electrique import _simulation_servie
        from apps.calepinage.services.etapes import autoconsommation as etape
        from apps.calepinage.tests.test_calx190_autoconsommation import contexte_de_test, serie_de_test

        def conception(version):
            return {'taux_autoconsommation': 0.38, 'taux_couverture': 0.66, 'version': version,
                    'panneaux': 16, 'kwc': None, 'batterie': False}

        contexte = dict(contexte_de_test(), **{etape.CLE_TAUX_CONCEPTION: conception(3)})
        contexte['consommation'] = dict(contexte['consommation'],
                                        source={'origine': 'conception', 'version': 3, 'empreinte': 'a' * 64})
        _serie, range_ = etape.bloc_autoconsommation(serie_de_test(), contexte)
        # D-ACAL-324 — sans batterie, les taux servis sont ceux de la simulation ; avec batterie, ceux de
        # la conception du jour. Dans les deux cas, ni autre version ni relance dans la définition.
        avec = copy.deepcopy(range_)
        avec['energie']['apres_batterie'] = True
        servi_avec = self._servi_par_resultat_calepinage(avec, dict(conception(5), batterie=True))
        self.assertEqual((servi_avec['taux_source'], servi_avec['taux_couverture']), ('conception', 0.66))
        self.assertIn('conception du lead (version 5, 16 panneaux)', servi_avec['definition'])
        servi = self._servi_par_resultat_calepinage(copy.deepcopy(range_), conception(5))
        self.assertEqual((servi['taux_source'], servi['taux_couverture']), ('pose', range_['taux_couverture']))
        for lu in (servi_avec, servi):
            self.assertNotIn("aujourd'hui en version", lu['definition'])
            self.assertNotIn('relancer la simulation', lu['definition'])

        pivot = types.SimpleNamespace(lead_id=7, roof_layout={},
                                      resultat={'simulation': {'hash_entree': 'h'}, 'autoconsommation': range_})
        variante = types.SimpleNamespace(calepinage=pivot, roof_layout={}, resultat=pivot.resultat)

        def lue(empreinte):
            return {'consumption': {'source': {'origine': 'conception', 'version': 5, 'empreinte': empreinte}}}

        for porteur in (pivot, variante):
            with mock.patch('apps.calepinage.services.consommation.document_avec_conso_de_la_conception',
                            return_value=lue('a' * 64)):
                blocs, perimee, motif, _le = _simulation_servie(porteur, 'h')
            self.assertEqual((perimee, motif), (False, ''))
            self.assertIsNotNone(blocs['autoconsommation'])
            with mock.patch('apps.calepinage.services.consommation.document_avec_conso_de_la_conception',
                            return_value=lue('b' * 64)):
                blocs, perimee, motif, _le = _simulation_servie(porteur, 'h')
            self.assertTrue(perimee)
            self.assertIn('la consommation de la conception du lead a changé', motif)
            self.assertIsNone(blocs['autoconsommation'])  # rien à imprimer à côté du motif

    def test_acal2024_simulation_sans_consommation_le_service_lit_les_taux_de_la_conception(self):
        """ACAL2024 — simulation à jour faite SANS consommation (bloc omis), conception du lead complète
        à la puissance de la pose : l'atelier sert SES deux taux (avant : « non calculée »). Les énergies
        restent absentes et le motif reste servi ; une autre puissance ou une batterie : rien."""
        from unittest import mock

        from apps.calepinage.services.electrique import resultat_calepinage
        from apps.calepinage.services.etapes import autoconsommation as etape
        from apps.calepinage.services.rapport.autoconsommation import taux_du_rapport
        from apps.calepinage.tests.test_calx190_autoconsommation import contexte_de_test, serie_de_test
        from apps.calepinage.tests.test_calx70_resultat_sert_la_simulation import (
            LAYOUT, MATERIEL, _Calepinage, _document_simule, _empreinte_du_document)

        contexte = dict(contexte_de_test(), consommation=None)
        _serie, omis = etape.bloc_autoconsommation(serie_de_test(), contexte)
        self.assertIsNone(omis['taux_couverture'])
        depose = dict(_document_simule(_empreinte_du_document(LAYOUT)), consommation=None)
        depose['autoconsommation'] = omis
        porteur = _Calepinage(LAYOUT, resultat=depose)
        pans = resultat_calepinage(porteur, materiel=MATERIEL)['pose']['pans']
        kwc = etape.kwc_des_pans_poses(pans)
        self.assertIsNotNone(kwc)
        conception = {'taux_autoconsommation': 0.7748, 'taux_couverture': 0.6397, 'version': 4,
                      'panneaux': 8, 'kwc': kwc, 'batterie': False, 'marche': 'residentiel'}

        def servir(lue):
            with mock.patch.object(etape, 'taux_de_la_conception', return_value=lue):
                return resultat_calepinage(porteur, materiel=MATERIEL)

        servi = servir(conception)
        bloc = servi['autoconsommation']
        self.assertEqual((bloc['taux_source'], bloc['taux_autoconsommation'], bloc['taux_couverture']),
                         ('conception', 0.7748, 0.6397))
        self.assertIsNone(bloc['energie'])
        self.assertEqual(bloc['motif_absence'], omis['motif_absence'])
        self.assertIn('conception du lead (version 4, 8 panneaux)', bloc['definition'])
        self.assertNotIn('pose simulée', bloc['definition'])
        # Le rapport ne change pas : aucun taux de la conception, le motif seul.
        self.assertIsNone(taux_du_rapport(servi)['autoconsommation']['taux_couverture'])
        for autre in (dict(conception, kwc=kwc + 1.0), dict(conception, batterie=True),
                      dict(conception, kwc=None), None):
            self.assertIsNone(servir(autre)['autoconsommation']['taux_couverture'])

    def test_r95_reprise_sans_conso_de_conception_le_bloc_ne_change_pas_de_forme(self):
        """Consommation importée, saisie, ou calepinage sans lead : aucune clé ajoutée."""
        from apps.calepinage.services.etapes import autoconsommation as etape
        from apps.calepinage.tests.test_calx190_autoconsommation import contexte_de_test, serie_de_test

        for source in (None, {'origine': 'lead'}, {'origine': 'atelier'}):
            contexte = contexte_de_test()
            if source is not None:
                contexte['consommation'] = dict(contexte['consommation'], source=source)
            _serie, bloc = etape.bloc_autoconsommation(serie_de_test(), contexte)
            self.assertNotIn(etape.CLE_CONSO_SIMULEE, bloc)


if __name__ == '__main__':  # pragma: no cover
    unittest.main()
