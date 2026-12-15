"""CALX161 — la salissure garde ses douze mois jusqu'au bout.

Aucune base, aucun réseau : une série de deux mois très inégaux, et une
saisie société en dur — c'est tout ce qu'il faut pour voir la saisonnalité
survivre (ou non) au calcul.

Run :
    python manage.py test apps.calepinage.tests.test_calx161_salissure
"""
from __future__ import annotations

import unittest

from apps.calepinage.services import etapes
from apps.calepinage.services.chaine_pertes import (
    OMISES_NON_COMPTEES, appliquer_chaine, completude_de_la_chaine,
)
from apps.calepinage.services.etapes import neige, salissure

#: Janvier pèse peu, juillet pèse gros : une salissure d'été ne coûte pas la
#: même chose qu'une salissure d'hiver.
POINTS = [
    {'annee': 2020, 'mois': 1, 'jour': 15, 'heure': 12, 'p_w': 1000.0,
     'gi_w_m2': 400.0, 'gb_i_w_m2': 300.0, 'gd_i_w_m2': 80.0,
     'gr_i_w_m2': 20.0},
    {'annee': 2020, 'mois': 7, 'jour': 15, 'heure': 12, 'p_w': 4000.0,
     'gi_w_m2': 1000.0, 'gb_i_w_m2': 850.0, 'gd_i_w_m2': 120.0,
     'gr_i_w_m2': 30.0},
]
SERIE = {'pas_minutes': 60, 'points': POINTS}

#: Douze mois non constants : sale l'été, rincé l'hiver.
ETE_SALE = [1.0, 1.0, 2.0, 3.0, 5.0, 7.0, 9.0, 9.0, 6.0, 2.0, 1.0, 1.0]
MOYENNE_PLATE = [sum(ETE_SALE) / 12.0] * 12


def contexte_de(valeur, *, source='societe'):
    return {'reglages_simulation': {
        'salissure_mensuelle_pct': {
            'valeur': valeur, 'source': source,
            'reference': 'Relevé de rinçage du site'}}}


class OmissionTest(unittest.TestCase):
    """Rien de saisi, rien d'inventé — et le champ est nommé."""

    def test_aucune_saisie_omet_l_etape_en_nommant_la_cle(self):
        rendue, etape = salissure.appliquer(SERIE, {})
        self.assertIn('salissure_mensuelle_pct', etape['motif_omission'])
        self.assertIs(rendue, SERIE)
        self.assertIsNone(etape['source'])

    def test_une_saisie_sans_source_ne_vaut_pas_saisie(self):
        contexte = {'reglages_simulation': {
            'salissure_mensuelle_pct': {'valeur': 3.0, 'source': ''}}}
        _, etape = salissure.appliquer(SERIE, contexte)
        self.assertTrue(etape['motif_omission'])

    def test_douze_valeurs_dont_une_manque_sont_refusees_en_nommant_le_mois(
            self):
        incomplete = list(ETE_SALE)
        incomplete[6] = None
        _, etape = salissure.appliquer(SERIE, contexte_de(incomplete))
        self.assertIn('juillet', etape['motif_omission'])
        self.assertIn('comblé', etape['motif_omission'])

    def test_deux_mois_manquants_sont_tous_les_deux_nommes(self):
        incomplete = list(ETE_SALE)
        incomplete[0] = None
        incomplete[11] = ''
        _, etape = salissure.appliquer(SERIE, contexte_de(incomplete))
        self.assertIn('janvier', etape['motif_omission'])
        self.assertIn('décembre', etape['motif_omission'])

    def test_onze_valeurs_sont_refusees_comme_annee_incomplete(self):
        _, etape = salissure.appliquer(SERIE, contexte_de(ETE_SALE[:11]))
        self.assertIn('12 valeurs', etape['motif_omission'])

    def test_une_valeur_hors_bornes_est_nommee_par_son_mois(self):
        hors = list(ETE_SALE)
        hors[3] = 140.0
        _, etape = salissure.appliquer(SERIE, contexte_de(hors))
        self.assertIn('avril', etape['motif_omission'])

    def test_une_serie_sans_mois_omet_l_etape_en_nommant_la_colonne(self):
        serie = {'pas_minutes': 60, 'points': [{'p_w': 1000.0}]}
        rendue, etape = salissure.appliquer(serie, contexte_de(ETE_SALE))
        self.assertIn('serie_horaire.mois', etape['motif_omission'])
        self.assertIs(rendue, serie)


class SaisonnaliteTest(unittest.TestCase):
    """La saisonnalité CHANGE le résultat — c'est tout l'objet de la tâche."""

    def _energie(self, valeurs):
        rendue, etape = salissure.appliquer(SERIE, contexte_de(valeurs))
        self.assertEqual(etape['motif_omission'], '')
        return etapes.energie_kwh(rendue)

    def test_une_saisie_mensuelle_differe_de_sa_moyenne_plate(self):
        self.assertNotAlmostEqual(self._energie(ETE_SALE),
                                  self._energie(MOYENNE_PLATE), places=4)

    def test_le_mois_le_plus_lourd_pese_le_plus(self):
        # Le profil retourné a la MÊME moyenne, mais juillet — le mois
        # qui pèse le plus ici — y est moins sale : le toit produit PLUS.
        hiver_sale = list(reversed(ETE_SALE))
        self.assertGreater(self._energie(hiver_sale),
                           self._energie(ETE_SALE))

    def test_une_valeur_unique_egale_douze_valeurs_egales(self):
        self.assertEqual(self._energie(4.0), self._energie([4.0] * 12))

    def test_le_mode_de_saisie_est_dit(self):
        _, unique = salissure.appliquer(SERIE, contexte_de(4.0))
        _, douze = salissure.appliquer(SERIE, contexte_de(ETE_SALE))
        self.assertEqual(unique['entree']['mode'], 'annuelle')
        self.assertEqual(douze['entree']['mode'], 'mensuelle')

    def test_la_moyenne_annuelle_est_une_sortie_pas_une_entree(self):
        _, etape = salissure.appliquer(SERIE, contexte_de(ETE_SALE))
        self.assertAlmostEqual(etape['entree']['moyenne_pct'],
                               sum(ETE_SALE) / 12.0, places=3)
        self.assertEqual(etape['entree']['valeurs_pct'], ETE_SALE)


class ValeurDeDepartTest(unittest.TestCase):
    """ACAL1968 (D-ACAL-82) — la salissure posée par le profil de départ est dite
    « supposé », comme les autres pertes de départ ; une saisie retouchée ou du site, non."""

    def _contexte_du_profil(self, **retouche):
        from apps.calepinage.services.profil_depart import charger_profil, reference_ecrite

        ligne = next(ligne for ligne in charger_profil()['valeurs']
                     if ligne['cle'] == salissure.CLE_REGLAGE)
        saisie = {'valeur': ligne['valeur'], 'source': ligne['source'],
                  'reference': reference_ecrite(ligne), **retouche}
        return {'reglages_simulation': {salissure.CLE_REGLAGE: saisie}}

    def test_la_valeur_du_profil_est_dite_supposee(self):
        _rendue, etape = salissure.appliquer(SERIE, self._contexte_du_profil())
        self.assertIs(etape['entree']['supposee'], True)
        self.assertTrue(etape['entree']['mention'].startswith('supposé — valeur de départ'))
        self.assertIn(salissure.CLE_REGLAGE, etape['entree']['mention'])

    def test_une_valeur_retouchee_ou_du_site_n_est_pas_supposee(self):
        for contexte in (self._contexte_du_profil(valeur=4), contexte_de(ETE_SALE)):
            _rendue, etape = salissure.appliquer(SERIE, contexte)
            self.assertFalse(etape['entree'].get('supposee'))


class ApplicationTest(unittest.TestCase):
    """L'irradiance de l'heure, et ses composantes, suivent le même facteur."""

    def setUp(self):
        self.rendue, self.etape = salissure.appliquer(
            SERIE, contexte_de(ETE_SALE))

    def test_l_irradiance_du_mois_porte_le_facteur_du_mois(self):
        janvier, juillet = self.rendue['points']
        self.assertAlmostEqual(janvier['gi_w_m2'], 400.0 * (1 - 0.01), 6)
        self.assertAlmostEqual(juillet['gi_w_m2'], 1000.0 * (1 - 0.09), 6)

    def test_les_composantes_suivent_pour_que_la_somme_reste_vraie(self):
        for point in self.rendue['points']:
            somme = (point['gb_i_w_m2'] + point['gd_i_w_m2']
                     + point['gr_i_w_m2'])
            self.assertAlmostEqual(point['gi_w_m2'], somme, places=6)

    def test_la_serie_d_entree_n_est_jamais_modifiee_sur_place(self):
        self.assertEqual(POINTS[1]['gi_w_m2'], 1000.0)
        self.assertEqual(POINTS[1]['p_w'], 4000.0)

    def test_les_colonnes_touchees_sont_publiees(self):
        self.assertEqual(self.etape['entree']['colonnes_appliquees'],
                         ['p_w', 'gi_w_m2', 'gb_i_w_m2', 'gd_i_w_m2',
                          'gr_i_w_m2'])

    def test_la_reference_cite_pvsyst_et_aurora(self):
        self.assertIn('PVsyst', self.etape['reference'])
        self.assertIn('Aurora', self.etape['reference'])

    def test_lot21_sortie_identique_a_avant_l_optimisation(self):
        # Valeurs capturées sur le code d'origine (lot 21) : égalité EXACTE,
        # y compris un mois écrit en texte (point 17) et un gr absent (11).
        from apps.calepinage.tests.test_calx147_chaine import serie_chiffree
        valeurs = [1.5, 2.25, 3.0, 2.0, 1.75, 0.5, 0.0, 4.125, 2.5, 1.0,
                   3.3, 2.7]
        rendue, etape = salissure.appliquer(
            serie_chiffree(), contexte_de(valeurs, source='note interne'))
        self.assertEqual(etape['motif_omission'], '')
        attendus = {
            5: (509.44, 8.60675, 572.1747499999999, 2241.2084957499997),
            7: (473.22941249999997, 9.108125, 581.2613625,
                2276.8007569124998),
            11: (532.2991099999999, None, 650.65483, 2548.6149691099995),
            13: (560.899275, 11.035974999999999, 684.181575, 2000.9425),
            17: (624.15355, 12.546949999999999, 758.55815, 2971.27227355),
            19: (627.0512625, 12.7226125, 760.8544125, None),
            47: (1000.6234699999999, 21.90223, 1197.4419099999998,
                 4690.379961469999)}
        for rang, attendu in attendus.items():
            point = rendue['points'][rang]
            self.assertEqual((point['gb_i_w_m2'], point['gr_i_w_m2'],
                              point['gi_w_m2'], point['p_w']), attendu)
        self.assertEqual(etapes.energie_kwh(rendue), 155.40091400385248)


class MachineriePartageeTest(unittest.TestCase):
    """`valeurs_mensuelles` est la machinerie que `neige` réemploiera."""

    def test_un_nombre_unique_devient_douze_valeurs_egales(self):
        valeurs, mode, motif = salissure.valeurs_mensuelles(
            2.5, champ='essai')
        self.assertEqual(valeurs, [2.5] * 12)
        self.assertEqual(mode, 'annuelle')
        self.assertEqual(motif, '')

    def test_une_saisie_illisible_est_refusee_en_nommant_le_champ(self):
        valeurs, _, motif = salissure.valeurs_mensuelles(
            'beaucoup', champ='simulation.neige_mensuelle_pct')
        self.assertIsNone(valeurs)
        self.assertIn('simulation.neige_mensuelle_pct', motif)


class DansLaChaineTest(unittest.TestCase):
    """L'étape passe par l'ordonnanceur sans rien lui devoir."""

    def test_l_etape_est_appliquee_et_mesuree(self):
        _, cascade = appliquer_chaine(SERIE, contexte_de(ETE_SALE))
        etape = next(e for e in cascade['etapes']
                     if e['etape'] == 'salissure')
        self.assertEqual(etape['motif_omission'], '')
        self.assertEqual(etape['kwh_avant'], 5.0)
        self.assertGreater(etape['perte_pct'], 0.0)
        self.assertLess(etape['perte_pct'], 100.0)

    def test_une_chaine_sans_reglage_omet_l_etape(self):
        _, cascade = appliquer_chaine(SERIE, {})
        etape = next(e for e in cascade['etapes']
                     if e['etape'] == 'salissure')
        self.assertTrue(etape['motif_omission'])
        self.assertIsNone(etape['perte_pct'])

    def test_le_poste_mensuel_du_calepinage_prime_et_reste_mensuel(self):
        # ACAL135 — un poste « salissure » MENSUEL saisi et sourcé prime sur
        # le réglage société (2 %) et s'applique mois par mois : janvier
        # intact, juillet −12 %.
        mensuel = [0.0] * 6 + [12.0, 12.0] + [0.0] * 4
        contexte = contexte_de(2.0)
        contexte['postes_saisis'] = [{
            'poste': 'salissure', 'pct': 2.0, 'mensuel': mensuel,
            'source': 'saisie', 'reference': 'Relevé de rinçage'}]
        sortie, cascade = appliquer_chaine(SERIE, contexte)
        janvier, juillet = sortie['points']
        self.assertAlmostEqual(janvier['p_w'], 1000.0)
        self.assertAlmostEqual(juillet['p_w'], 4000.0 * 0.88)
        etape = next(e for e in cascade['etapes']
                     if e['etape'] == 'salissure')
        self.assertEqual(etape['entree']['origine_du_reglage'], 'calepinage')
        self.assertEqual(etape['entree']['valeurs_pct'], mensuel)
        self.assertNotIn('saisie_ecartee', etape['entree'])


#: ACAL463 — douze pertes de neige : janvier 4 %, février 2 %, le reste 0 %.
NEIGE = [4.0, 2.0] + [0.0] * 10


def contexte_neige(valeur, *, source='societe'):
    return {'reglages_simulation': {
        'neige_mensuelle_pct': {
            'valeur': valeur, 'source': source,
            'reference': 'Relevé de couverture neigeuse du site'}}}


class NeigeTest(unittest.TestCase):
    """ACAL463 — la neige est CALCULÉE mois par mois, ou omise en le disant."""

    def test_une_heure_de_janvier_a_1000_ressort_a_960(self):
        serie = {'pas_minutes': 60, 'points': [
            {'annee': 2020, 'mois': 1, 'jour': 15, 'heure': 12,
             'p_w': 1000.0, 'gi_w_m2': 1000.0},
            {'annee': 2020, 'mois': 7, 'jour': 15, 'heure': 12,
             'p_w': 1000.0, 'gi_w_m2': 1000.0}]}
        sortie, cascade = appliquer_chaine(serie, contexte_neige(NEIGE))
        etape = next(e for e in cascade['etapes'] if e['etape'] == 'neige')

        self.assertEqual(etape['motif_omission'], '')
        janvier, juillet = sortie['points']
        self.assertAlmostEqual(janvier['gi_w_m2'], 960.0, 6)
        self.assertAlmostEqual(janvier['p_w'], 960.0, 6)
        self.assertAlmostEqual(juillet['gi_w_m2'], 1000.0, 6)
        self.assertEqual(etape['entree']['mode'], 'mensuelle')
        self.assertEqual(etape['entree']['valeurs_pct'], NEIGE)
        self.assertAlmostEqual(etape['entree']['moyenne_pct'], 0.5, 3)
        self.assertEqual(etape['source'], 'societe')

    def test_une_valeur_unique_est_dite_annuelle(self):
        _, etape = neige.appliquer(SERIE, contexte_neige(1.0))

        self.assertEqual(etape['entree']['mode'], 'annuelle')

    def test_sans_saisie_ou_sans_source_l_etape_est_omise_en_nommant_la_cle(
            self):
        for contexte in ({}, contexte_neige(NEIGE, source='')):
            with self.subTest(contexte=contexte):
                rendue, etape = neige.appliquer(SERIE, contexte)
                self.assertIs(rendue, SERIE)
                self.assertIn('simulation.neige_mensuelle_pct',
                              etape['motif_omission'])

    def test_onze_valeurs_et_un_mois_vide_sont_refuses_en_le_nommant(self):
        _, onze = neige.appliquer(SERIE, contexte_neige(NEIGE[:11]))
        incomplete = list(NEIGE)
        incomplete[2] = None
        _, vide = neige.appliquer(SERIE, contexte_neige(incomplete))

        self.assertIn('12 valeurs', onze['motif_omission'])
        self.assertIn('mars', vide['motif_omission'])
        self.assertIn('de la neige', vide['motif_omission'])
        self.assertNotIn('salissure', vide['motif_omission'])

    def test_une_neige_non_saisie_ne_compte_pas_comme_perte_non_renseignee(
            self):
        _, cascade = appliquer_chaine(SERIE, {})

        self.assertIn('neige', cascade['etapes_omises'])
        self.assertIn('neige', OMISES_NON_COMPTEES)
        sans_neige = dict(cascade, etapes=[
            e for e in cascade['etapes'] if e['etape'] != 'neige'],
            etapes_omises=[nom for nom in cascade['etapes_omises']
                           if nom != 'neige'])

        # Le compte « pertes non renseignées » est identique avec ou sans
        # la ligne neige : comportement d'aujourd'hui conservé.
        self.assertEqual(completude_de_la_chaine(cascade),
                         completude_de_la_chaine(sans_neige))


class InclinaisonEtNettoyageTest(unittest.TestCase):
    """ACAL743 — fréquence de nettoyage publiée, avertissement sous le seuil
    d'autonettoyage SAISI ; le pourcentage de salissure ne change jamais."""

    def _contexte(self, inclinaison, seuil=10.0, **pan):
        contexte = contexte_de(ETE_SALE)
        reglages = contexte['reglages_simulation']
        reglages['nettoyages_par_an'] = {'valeur': 4, 'source': 'societe'}
        if seuil is not None:
            reglages['inclinaison_autonettoyage_deg'] = {
                'valeur': seuil, 'source': 'societe'}
        contexte['plan'] = dict({'inclinaison_deg': inclinaison}, **pan)
        return contexte

    def _entree(self, contexte):
        _serie, etape = salissure.appliquer(SERIE, contexte)
        return etape['entree']

    def test_pan_a_5_sous_un_seuil_de_10(self):
        entree = self._entree(self._contexte(5.0))
        self.assertEqual(entree['nettoyages_par_an'], 4)
        self.assertEqual(entree['source_nettoyages'], 'societe')
        self.assertEqual(
            entree['avertissement_inclinaison'],
            "Pan à 5° : sous l'inclinaison de 10° à partir de laquelle la "
            'pluie lave les panneaux (réglage de la société). La poussière '
            'peut y rester.')

    def test_pan_designe_par_son_nom_dans_plans(self):
        contexte = self._contexte(5.0)
        pan = dict(contexte.pop('plan'), cle='Toit sud')
        contexte.update(plan='Toit sud', plans=[pan, {'cle': 'Autre',
                                                      'inclinaison_deg': 30}])
        self.assertTrue(self._entree(contexte)['avertissement_inclinaison'])

    def test_aucun_avertissement_au_dessus_sans_seuil_ou_sans_pente(self):
        reference = self._entree(self._contexte(5.0))['moyenne_pct']
        for contexte in (self._contexte(15.0), self._contexte(10.0),
                         self._contexte(5.0, seuil=None)):
            entree = self._entree(contexte)
            self.assertEqual(entree['avertissement_inclinaison'], '')
            self.assertEqual(entree['moyenne_pct'], reference)
        sans_pente = self._contexte(5.0)
        sans_pente['plan'] = {}
        self.assertEqual(self._entree(sans_pente)['avertissement_inclinaison'],
                         '')


#: ACAL1655 — les sigles admis dans un motif servi (jamais une majuscule
#: d'insistance) : un mot de trois lettres ou plus tout en majuscules qui n'est
#: pas dans cette liste fait échouer le test.
SIGLES_ADMIS = {'PVGIS', 'MPPT', 'LID', 'STC', 'IAM', 'NOCT', 'PVC', 'MAD', 'TVA', 'KWH'}


def _insistances(texte):
    import re
    return [m for m in re.findall(r'\b[A-ZÀ-Ý]{3,}\b', texte) if m not in SIGLES_ADMIS]


class MotifNeigeServiAcal1655Test(unittest.TestCase):
    """ACAL1655 — sans mois de neige, le motif SERVI est une phrase courte."""

    def test_acal1655_motif_neige_sans_mois_servi_en_une_phrase_courte(self):
        from apps.calepinage.services.rapport.champs_lisibles import motif_lisible
        _, etape = neige.appliquer({}, {})
        servi = motif_lisible(etape['motif_omission'])
        self.assertEqual(_insistances(servi), [], servi)
        self.assertLessEqual(len(servi), 220, servi)
        self.assertIn('renseignez les douze mois', servi)
        self.assertNotIn('cascade', servi)
        # le champ nommé reste le même : le lien « Renseigner » le relit
        self.assertIn('neige_mensuelle_pct', etape['motif_omission'])


if __name__ == '__main__':
    unittest.main()
