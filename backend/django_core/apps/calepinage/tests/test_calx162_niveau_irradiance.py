"""CALX162 — l'étape « niveau d'irradiance » lit la courbe, ou se tait.

Aucune base de données, aucun réseau : une série de quatre heures, un
contexte minimal, et la vraie chaîne (``appliquer_chaine``) — c'est ce que
la simulation verra en production.

CE QUI EST LU, ET POURQUOI JAMAIS LE TOTAL DE LA CHAÎNE
---------------------------------------------------------
Les douze champs que l'ordonnanceur publie AUTOUR de cette étape
(``kwh_avant``/``kwh_apres``, ``perte_pct``, ``source``, ``motif_omission``)
se lisent sur la cascade : eux seuls sont attribuables à CETTE étape. La
chaîne en porte vingt-quatre : dès qu'une lane voisine en livre une, elle
réduit LÉGITIMEMENT la série, et un total de sortie cesserait de prouver
quoi que ce soit d'ici. L'énergie RENDUE par l'étape se vérifie donc par un
appel DIRECT à ``etapes.niveau_irradiance.appliquer``.

Run :
    python manage.py test apps.calepinage.tests.test_calx162_niveau_irradiance
"""
from __future__ import annotations

import unittest

from django.test import override_settings

from apps.calepinage.services import etapes
from apps.calepinage.services.chaine_pertes import appliquer_chaine
from apps.calepinage.services.etapes import niveau_irradiance

ETAPE = 'niveau_irradiance'

#: Quatre heures, quatre niveaux d'éclairement : 100, 400, 800 et 1200 W/m².
#: La dernière est VOLONTAIREMENT au-delà du dernier point des courbes
#: d'essai — c'est le cas « pas d'extrapolation » de la tâche.
SERIE = {
    'pas_minutes': 60,
    'points': [
        {'heure': 7, 'gi_w_m2': 100.0, 'p_w': 500.0},
        {'heure': 10, 'gi_w_m2': 400.0, 'p_w': 2000.0},
        {'heure': 13, 'gi_w_m2': 800.0, 'p_w': 4000.0},
        {'heure': 16, 'gi_w_m2': 1200.0, 'p_w': 6000.0},
    ],
}

#: Une courbe plate : 100 % du rendement STC à tous les niveaux publiés.
COURBE_PLATE = [
    {'w_m2': 100, 'rendement_relatif_pct': 100.0},
    {'w_m2': 500, 'rendement_relatif_pct': 100.0},
    {'w_m2': 1000, 'rendement_relatif_pct': 100.0},
]

#: Une courbe décroissante vers le bas de l'échelle, comme les fiches en
#: publient : le module rend moins sous faible éclairement.
COURBE_REELLE = [
    {'w_m2': 200, 'rendement_relatif_pct': 96.0},
    {'w_m2': 600, 'rendement_relatif_pct': 99.0},
    {'w_m2': 1000, 'rendement_relatif_pct': 100.0},
]


def cascade(contexte, serie=None):
    """L'étape TELLE QUE LA CHAÎNE la publie, douze champs compris."""
    _, bloc = appliquer_chaine(serie or SERIE, contexte)
    return next(e for e in bloc['etapes'] if e['etape'] == ETAPE)


def seule(contexte, serie=None):
    """``(serie, etape)`` de CETTE étape et d'elle seule.

    Le seul endroit où l'énergie rendue lui est attribuable : la chaîne
    complète porte les autres étapes, qui la réduisent légitimement.
    """
    return niveau_irradiance.appliquer(serie or SERIE, contexte)


def contexte_avec(courbe, produit='Module PV 550 Wc'):
    return {'fiche_module': {'rendement_par_irradiance': courbe},
            'designations': {'module': produit}}


class CourbeAbsenteTest(unittest.TestCase):
    """Sans courbe publiée, l'étape se TAIT — en nommant quoi saisir."""

    def test_le_motif_nomme_le_champ_et_le_produit(self):
        etape = cascade(contexte_avec(None))
        self.assertIn('fiche_module.rendement_par_irradiance',
                      etape['motif_omission'])
        self.assertIn('Module PV 550 Wc', etape['motif_omission'])

    def test_aucun_chiffre_n_est_publie(self):
        etape = cascade(contexte_avec(None))
        for champ in ('kwh_apres', 'perte_kwh', 'perte_pct', 'source',
                      'entree', 'reference'):
            self.assertIsNone(etape[champ], champ)

    def test_une_fiche_vide_nomme_ce_module(self):
        etape = cascade({'fiche_module': {}})
        self.assertIn('ce module', etape['motif_omission'])
        self.assertIn('fiche_module.rendement_par_irradiance',
                      etape['motif_omission'])

    def test_un_contexte_sans_fiche_omet_aussi(self):
        self.assertIn('rendement_par_irradiance',
                      cascade({})['motif_omission'])

    def test_la_serie_ressort_inchangee(self):
        rendue, etape = seule(contexte_avec(None))
        self.assertNotEqual(etape['motif_omission'], '')
        self.assertEqual(etapes.energie_kwh(rendue),
                         etapes.energie_kwh(SERIE))


class CourbePlateTest(unittest.TestCase):
    """Test de PROPRIÉTÉ : 100 % partout ⇒ exactement 0,0 % de perte."""

    def setUp(self):
        self.etape = cascade(contexte_avec(COURBE_PLATE))

    def test_l_etape_s_applique_et_nomme_sa_source(self):
        self.assertEqual(self.etape['motif_omission'], '')
        self.assertEqual(self.etape['source'], 'fiche')
        self.assertEqual(self.etape['entree'], 'rendement_par_irradiance')

    def test_la_perte_est_exactement_nulle(self):
        self.assertEqual(self.etape['perte_pct'], 0.0)
        self.assertEqual(self.etape['perte_kwh'], 0.0)
        self.assertEqual(self.etape['kwh_apres'], self.etape['kwh_avant'])

    def test_elle_ne_se_declare_pas_en_gain(self):
        self.assertFalse(self.etape['gain'])


class InterpolationTest(unittest.TestCase):
    """Entre deux points publiés, une droite — et rien d'autre."""

    def test_un_point_entre_deux_points_est_interpole(self):
        serie = {'pas_minutes': 60,
                 'points': [{'gi_w_m2': 400.0, 'p_w': 1000.0}]}
        suite, _ = seule(contexte_avec(COURBE_REELLE), serie)
        # 400 W/m² : à mi-chemin de 200 (96 %) et 600 (99 %) ⇒ 97,5 %.
        self.assertAlmostEqual(etapes.energie_kwh(suite), 0.975, places=6)

    def test_un_point_publie_rend_sa_valeur_exacte(self):
        serie = {'pas_minutes': 60,
                 'points': [{'gi_w_m2': 600.0, 'p_w': 1000.0}]}
        suite, _ = seule(contexte_avec(COURBE_REELLE), serie)
        self.assertAlmostEqual(etapes.energie_kwh(suite), 0.99, places=6)

    def test_la_serie_d_entree_n_est_jamais_modifiee_sur_place(self):
        avant = etapes.energie_kwh(SERIE)
        seule(contexte_avec(COURBE_REELLE))
        self.assertEqual(etapes.energie_kwh(SERIE), avant)


class AucuneExtrapolationTest(unittest.TestCase):
    """Au-delà du dernier point, la dernière valeur — et l'étape le DIT."""

    def test_au_dela_du_dernier_point_la_derniere_valeur_est_retenue(self):
        serie = {'pas_minutes': 60,
                 'points': [{'gi_w_m2': 5000.0, 'p_w': 1000.0}]}
        suite, _ = seule(contexte_avec(COURBE_REELLE), serie)
        # 100 % au dernier point publié (1000 W/m²) : la pente n'est PAS
        # prolongée au-delà de 100 %.
        self.assertAlmostEqual(etapes.energie_kwh(suite), 1.0, places=6)

    def test_en_deca_du_premier_point_la_premiere_valeur_est_retenue(self):
        serie = {'pas_minutes': 60,
                 'points': [{'gi_w_m2': 5.0, 'p_w': 1000.0}]}
        suite, _ = seule(contexte_avec(COURBE_REELLE), serie)
        self.assertAlmostEqual(etapes.energie_kwh(suite), 0.96, places=6)

    def test_la_reference_dit_qu_aucune_extrapolation_n_a_eu_lieu(self):
        etape = cascade(contexte_avec(COURBE_REELLE))
        self.assertIn('Aucune extrapolation', etape['reference'])

    def test_la_reference_compte_les_heures_retenues_aux_bornes(self):
        etape = cascade(contexte_avec(COURBE_REELLE))
        # SERIE : 100 W/m² sous la borne basse, 1200 W/m² au-delà de la
        # borne haute — une heure de chaque côté, nommée.
        self.assertIn('1 heure(s) sous 200 W/m²', etape['reference'])
        self.assertIn('1 heure(s) au-delà de 1000 W/m²', etape['reference'])
        self.assertIn('96 %', etape['reference'])
        self.assertIn('100 %', etape['reference'])

    def test_la_reference_cite_pvsyst_sans_en_reprendre_le_modele(self):
        etape = cascade(contexte_avec(COURBE_REELLE))
        self.assertIn('PVsyst', etape['reference'])
        self.assertIn('pvsyst.com', etape['reference'])


class IrradianceIllisibleTest(unittest.TestCase):
    """Sans irradiance dans la série, la courbe ne se lit nulle part."""

    def test_aucune_irradiance_omet_l_etape_en_nommant_la_colonne(self):
        serie = {'pas_minutes': 60, 'points': [{'p_w': 1000.0}]}
        _, bloc = appliquer_chaine(serie, contexte_avec(COURBE_REELLE))
        etape = next(e for e in bloc['etapes'] if e['etape'] == ETAPE)
        self.assertIn('gi_w_m2', etape['motif_omission'])
        self.assertIsNone(etape['perte_pct'])

    def test_une_heure_sans_irradiance_ressort_inchangee_et_comptee(self):
        serie = {'pas_minutes': 60,
                 'points': [{'gi_w_m2': 1000.0, 'p_w': 1000.0},
                            {'p_w': 1000.0}]}
        suite, etape = seule(contexte_avec(COURBE_REELLE), serie)
        self.assertAlmostEqual(etapes.energie_kwh(suite), 2.0, places=6)
        self.assertIn('1 heure(s) sans irradiance lisible',
                      etape['reference'])
        self.assertIn('1 heure(s) sans irradiance lisible',
                      cascade(contexte_avec(COURBE_REELLE),
                              serie)['reference'])

    def test_aucune_colonne_d_energie_omet_l_etape(self):
        serie = {'pas_minutes': 60, 'points': [{'gi_w_m2': 900.0}]}
        _, bloc = appliquer_chaine(serie, contexte_avec(COURBE_REELLE))
        etape = next(e for e in bloc['etapes'] if e['etape'] == ETAPE)
        self.assertIn('aucune colonne d\'énergie lisible', etape['motif_omission'])


class CourbeIllisibleTest(unittest.TestCase):
    """Une courbe qu'on ne sait pas lire n'est jamais rafistolée."""

    def test_un_point_sans_ses_deux_cles_nomme_son_rang(self):
        courbe = [{'w_m2': 200, 'rendement_relatif_pct': 96.0},
                  {'w_m2': 600}]
        etape = cascade(contexte_avec(courbe))
        self.assertIn('rang 1', etape['motif_omission'])
        self.assertIn('point illisible', etape['motif_omission'])

    def test_une_abscisse_non_croissante_nomme_son_rang(self):
        courbe = [{'w_m2': 600, 'rendement_relatif_pct': 99.0},
                  {'w_m2': 200, 'rendement_relatif_pct': 96.0}]
        etape = cascade(contexte_avec(courbe))
        self.assertIn('rang 1', etape['motif_omission'])
        self.assertIn('croissante', etape['motif_omission'])

    def test_une_courbe_vide_se_lit_comme_une_courbe_absente(self):
        self.assertIn('ne donne pas le rendement',
                      cascade(contexte_avec([]))['motif_omission'])


class LectureDeLaFicheTest(unittest.TestCase):
    """La fiche se lit sous le nom que ``specs_for_produit`` publie."""

    def test_un_dict_de_specs_est_lu(self):
        self.assertEqual(
            niveau_irradiance._courbe_publiee(
                {'rendement_par_irradiance': COURBE_PLATE}),
            COURBE_PLATE)

    def test_un_objet_porteur_est_lu_aussi(self):
        class _Fiche:
            rendement_par_irradiance = COURBE_PLATE

        self.assertEqual(niveau_irradiance._courbe_publiee(_Fiche()),
                         COURBE_PLATE)

    def test_le_champ_lu_est_celui_que_calx60_publie(self):
        self.assertEqual(niveau_irradiance.CHAMP_COURBE,
                         'rendement_par_irradiance')


#: ACAL1655 — les sigles admis dans un motif servi (jamais une majuscule
#: d'insistance) : un mot de trois lettres ou plus tout en majuscules qui n'est
#: pas dans cette liste fait échouer le test.
SIGLES_ADMIS = {'PVGIS', 'MPPT', 'LID', 'STC', 'IAM', 'NOCT', 'PVC', 'MAD', 'TVA', 'KWH'}


def _insistances(texte):
    import re
    return [m for m in re.findall(r'\b[A-ZÀ-Ý]{3,}\b', texte) if m not in SIGLES_ADMIS]


class MotifServiAcal1655Test(unittest.TestCase):
    """ACAL1655 — sans courbe publiée, le motif servi dit quoi compléter."""

    def test_acal1655_motif_sans_courbe_court_et_dit_ou_completer(self):
        from apps.calepinage.services.rapport.champs_lisibles import motif_lisible
        etape = cascade(contexte_avec(None))
        servi = motif_lisible(etape['motif_omission'])
        self.assertEqual(_insistances(servi), [], servi)
        self.assertLessEqual(len(servi), 200, servi)
        self.assertIn('complétez la fiche du module', servi)
        self.assertIn('Module PV 550 Wc', servi)
        self.assertIn('fiche_module.rendement_par_irradiance',
                      etape['motif_omission'])


# ── ACAL464 — le second chemin : le modèle à une diode De Soto ajusté sur la fiche ──

#: ACAL464 — la fiche COMPLÈTE d'un module du dépôt : ET SOLAR ET-M772BH550GL, lue sur
#: ``apps/stock/contract_samples/pvsyst/ET-M772BH550GL.PAN`` (fichier constructeur réel, CALX339) :
#: Vmp 41,96 V, Imp 13,110 A, Voc 49,90 V, Isc 14,000 A, NCelS 72, muISC 7,28 mA/°C et
#: muVocSpec −128,0 mV/°C convertis comme l'import (ACAL658/CALX356) : ÷ (Isc ou Voc × 10).
FICHE_COMPLETE = {
    'vmp_v': 41.96, 'imp_a': 13.11, 'voc_v': 49.90, 'isc_a': 14.0,
    'temp_coeff_isc_pct_c': 7.28 / (14.0 * 10), 'temp_coeff_voc_pct_c': -128.0 / (49.90 * 10),
    'cellules_serie': 72,
}
UNE_DIODE_ALLUMEE = {niveau_irradiance.REGLAGE_UNE_DIODE: True}


def _rendement_pvlib(fiche, irradiance):
    """La référence : pvlib appelé ICI, fit_desoto → calcparams_desoto → singlediode, 25 °C."""
    from pvlib import pvsystem
    from pvlib.ivtools.sdm import fit_desoto
    p, _ = fit_desoto(
        v_mp=fiche['vmp_v'], i_mp=fiche['imp_a'], v_oc=fiche['voc_v'], i_sc=fiche['isc_a'],
        alpha_sc=fiche['temp_coeff_isc_pct_c'] / 100 * fiche['isc_a'],
        beta_voc=fiche['temp_coeff_voc_pct_c'] / 100 * fiche['voc_v'],
        cells_in_series=fiche['cellules_serie'], root_kwargs={'method': 'lm'})

    def p_mp(g):
        return float(pvsystem.singlediode(*pvsystem.calcparams_desoto(
            g, 25.0, p['alpha_sc'], p['a_ref'], p['I_L_ref'], p['I_o_ref'], p['R_sh_ref'],
            p['R_s']))['p_mp'])
    return (p_mp(irradiance) / irradiance) / (p_mp(1000.0) / 1000.0) * 100.0


def _contexte_une_diode(fiche, courbe=None):
    return {'fiche_module': dict(fiche, rendement_par_irradiance=courbe),
            'designations': {'module': 'ET-M772BH550GL'}}


SERIE_200 = {'pas_minutes': 60, 'points': [{'heure': 9, 'gi_w_m2': 200.0, 'p_w': 1000.0}]}


class UneDiodeTest(unittest.TestCase):
    """ACAL464 — sans courbe publiée, fiche complète, interrupteur allumé : De Soto à 25 °C."""

    def test_acal464_rendement_a_200_egale_singlediode_de_pvlib(self):
        with override_settings(**UNE_DIODE_ALLUMEE):
            rendue, etape = seule(_contexte_une_diode(FICHE_COMPLETE), SERIE_200)
        self.assertEqual(etape['motif_omission'], '')
        attendu = 1000.0 * _rendement_pvlib(FICHE_COMPLETE, 200.0) / 100.0
        self.assertAlmostEqual(rendue['points'][0]['p_w'], attendu, places=9)
        self.assertLess(attendu, 1000.0)

    def test_acal464_la_sortie_dit_le_calcul_et_publie_la_courbe_deduite(self):
        with override_settings(**UNE_DIODE_ALLUMEE):
            etape = cascade(_contexte_une_diode(FICHE_COMPLETE))
        entree = etape['entree']
        self.assertEqual(entree['calcul'], niveau_irradiance.CALCUL_UNE_DIODE)
        self.assertIn('De Soto', etape['reference'])
        point = next(p for p in entree['courbe_deduite'] if p['w_m2'] == 200)
        self.assertAlmostEqual(point['rendement_relatif_pct'],
                               _rendement_pvlib(FICHE_COMPLETE, 200.0), places=3)
        self.assertIn('ET-M772BH550GL', entree['mention'])

    def test_acal464_la_forme_servie_est_celle_du_contrat(self):
        import json
        import pathlib
        echantillon = json.loads((pathlib.Path(__file__).resolve().parents[1] / 'contract_samples'
                                  / 'calepinage_pertes_cascade.json').read_text(encoding='utf-8'))
        servie = echantillon['exemple_niveau_irradiance_une_diode']['cascade']['etapes'][0]
        with override_settings(**UNE_DIODE_ALLUMEE):
            etape = cascade(_contexte_une_diode(FICHE_COMPLETE))
        self.assertEqual(set(etape), set(servie))
        self.assertEqual(set(etape['entree']), set(servie['entree']))
        self.assertEqual(servie['entree']['calcul'], etape['entree']['calcul'])

    def test_acal464_un_gain_net_se_declare_gain(self):
        # Vers 700 W/m², le rendement De Soto de ce module dépasse celui du STC : la chaîne
        # refuse une étape qui rend plus qu'elle ne reçoit sans se déclarer gain.
        serie = {'pas_minutes': 60, 'points': [{'heure': 12, 'gi_w_m2': 700.0, 'p_w': 1000.0}]}
        with override_settings(**UNE_DIODE_ALLUMEE):
            etape = cascade(_contexte_une_diode(FICHE_COMPLETE), serie)
        self.assertTrue(etape['gain'])
        self.assertLess(etape['perte_pct'], 0)
        with override_settings(**UNE_DIODE_ALLUMEE):
            self.assertFalse(cascade(_contexte_une_diode(FICHE_COMPLETE))['gain'])

    def test_acal464_fiche_incomplete_nomme_chaque_champ_manquant(self):
        fiche = {k: v for k, v in FICHE_COMPLETE.items()
                 if k not in ('cellules_serie', 'temp_coeff_isc_pct_c')}
        with override_settings(**UNE_DIODE_ALLUMEE):
            rendue, etape = seule(_contexte_une_diode(fiche))
        for champ in ('fiche_module.cellules_serie', 'fiche_module.temp_coeff_isc_pct_c'):
            self.assertIn(champ, etape['motif_omission'])
        self.assertNotIn('fiche_module.vmp_v', etape['motif_omission'])
        self.assertEqual(rendue, SERIE)

    def test_acal464_une_courbe_publiee_garde_la_priorite(self):
        contexte = _contexte_une_diode(FICHE_COMPLETE, COURBE_REELLE)
        eteint = seule(contexte)
        with override_settings(**UNE_DIODE_ALLUMEE):
            allume = seule(contexte)
        self.assertEqual(allume, eteint)
        self.assertEqual(allume[1]['entree'], 'rendement_par_irradiance')

    def test_acal464_interrupteur_eteint_par_defaut_rien_ne_change(self):
        self.assertFalse(niveau_irradiance._une_diode_active())
        rendue, etape = seule(_contexte_une_diode(FICHE_COMPLETE))
        self.assertEqual(rendue, SERIE)
        self.assertEqual(etape, seule(contexte_avec(None, produit='ET-M772BH550GL'))[1])

    def test_acal464_le_chemin_retenu_n_est_dit_que_pour_une_fiche_complete(self):
        incomplete = dict(FICHE_COMPLETE, cellules_serie=None)
        with override_settings(**UNE_DIODE_ALLUMEE):
            self.assertTrue(niveau_irradiance.une_diode_retenue(FICHE_COMPLETE))
            self.assertFalse(niveau_irradiance.une_diode_retenue(incomplete))
            self.assertFalse(niveau_irradiance.une_diode_retenue(
                dict(FICHE_COMPLETE, rendement_par_irradiance=COURBE_REELLE)))
        self.assertFalse(niveau_irradiance.une_diode_retenue(FICHE_COMPLETE))


if __name__ == '__main__':
    unittest.main()
