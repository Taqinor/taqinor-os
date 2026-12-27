"""CALX188 — le dispatch batterie branché sur la série AC réelle.

Ce qui est tenu ici :

* sur 8 760 heures, le BILAN FERME :
  ``Σ production = Σ autoconsommé + Σ export + Σ pertes batterie
  + variation de stock`` à 0,1 kWh près ;
* l'état de charge reste entre les bornes de la fiche à CHAQUE heure (0 % et
  100 % de la capacité utile ; jamais sous la réserve saisie en stratégie de
  secours) ;
* une stratégie ``peak_shaving`` SANS seuil saisi OMET le bloc en NOMMANT le
  champ, et aucune stratégie n'est supposée quand aucune n'est choisie ;
* le bloc omis laisse la série INCHANGÉE — aucune colonne à zéro.

Séries de test : une année 2021 SYNTHÉTIQUE, clairement fabriquée pour le
test et ne décrivant AUCUNE installation réelle. Test PUR : aucune base,
aucun réseau.
"""
from __future__ import annotations

import datetime
import re
import json
import unittest
from unittest import mock

from django.test import SimpleTestCase

from apps.calepinage.services import chaine_pertes
from apps.calepinage.services.etapes import autoconsommation, batterie, hors_reseau
from apps.calepinage.services.etapes import batterie as bloc
from apps.calepinage.services.etapes.champs_nommes import (a_renseigner,
                                                           avec_champ,
                                                           _nom_du_champ)
from apps.calepinage.services.groupe_appoint import LIBELLES as LIBELLES_GROUPE
from apps.calepinage.services.hors_reseau import LIBELLES_SEUILS

#: Les heures où la série de test porte de la production.
HEURES_DE_PRODUCTION = range(8, 18)

#: La puissance alternative de ces heures-là (kW) — un placeholder assumé.
P_AC_KW = 4.0

#: La consommation de chaque heure de la série de test (kWh).
CONSO_KWH = 1.0


def serie_de_test(*, annee=2021, heures=8760):
    """Une année horaire SYNTHÉTIQUE au format CALX142, côté ALTERNATIF."""
    depart = datetime.datetime(annee, 1, 1)
    points = []
    for rang in range(heures):
        moment = depart + datetime.timedelta(hours=rang)
        points.append({
            'annee': moment.year,
            'mois': moment.month,
            'jour': moment.day,
            'heure': moment.hour,
            'p_ac_kw': (P_AC_KW if moment.hour in HEURES_DE_PRODUCTION
                        else 0.0),
        })
    return {'points': points, 'pas_minutes': 60,
            'colonne_energie': 'p_ac_kw'}


def specs_de_test(*, capacite=10.0, puissance=5.0, rendement=90.0, dod=90.0,
                  packs=1):
    """La forme EXACTE que rend ``services/batterie.py::specs_batterie``."""
    def ligne(valeur):
        return {'valeur': valeur, 'source': 'fiche',
                'mention': 'Lu sur la fiche produit.'}

    return {
        'grandeurs': {
            'kwh_nominal': ligne(capacite / (dod / 100.0)),
            'kwh_usable': ligne(capacite),
            'dod_pct': ligne(dod),
            'rendement_ar_pct': ligne(rendement),
            'cycles_publies': ligne(6000.0),
            'max_charge_kw': ligne(puissance),
            'max_decharge_kw': ligne(puissance),
        },
        'nb_packs': packs,
        'capacite_utile_kwh': capacite,
        'capacite_utile_source': 'fiche',
        'puissance_charge_kw': puissance,
        'puissance_decharge_kw': puissance,
        'borne_onduleur': {'charge_kw': None, 'decharge_kw': None},
        'avertissements': [],
    }


def contexte_de_test(*, strategie='autoconso', heures=8760, **declaration):
    """Un contexte minimal : consommation importée + une banque déclarée."""
    contexte = {
        'consommation': {
            'import_intervalle': {'valeurs': [CONSO_KWH] * heures,
                                  'origine': 'Relevé SYNTHÉTIQUE de test'},
        },
        bloc.CLE_CONTEXTE: {
            'groupes': [{'groupe': 'BAT-TEST-1', 'specs': specs_de_test()}],
        },
    }
    if strategie is not None:
        contexte[bloc.CLE_CONTEXTE]['strategie'] = strategie
    contexte[bloc.CLE_CONTEXTE].update(declaration)
    return contexte


class BilanQuiFermeTest(SimpleTestCase):
    """Le test de propriété : rien ne se perd, rien ne se crée."""

    def test_le_bilan_annuel_ferme_a_un_dixieme_de_kwh(self):
        serie = serie_de_test()
        suite, resultat = bloc.bloc_batterie(serie, contexte_de_test())

        self.assertEqual(resultat['motif_absence'], '')
        energie = resultat['total']['energie']
        somme = (energie['autoconsomme_kwh'] + energie['export_kwh']
                 + energie['pertes_batterie_kwh']
                 + energie['variation_stock_kwh'])
        self.assertAlmostEqual(energie['production_kwh'], somme, delta=0.1)
        self.assertEqual(len(suite['points']), 8760)

    def test_la_production_publiee_est_celle_de_la_serie(self):
        serie = serie_de_test()
        _suite, resultat = bloc.bloc_batterie(serie, contexte_de_test())

        attendue = P_AC_KW * len(HEURES_DE_PRODUCTION) * 365
        self.assertAlmostEqual(resultat['total']['energie']['production_kwh'],
                               attendue, delta=0.1)

    def test_l_autoconsomme_ne_depasse_jamais_les_deux_totaux(self):
        serie = serie_de_test()
        _suite, resultat = bloc.bloc_batterie(serie, contexte_de_test())

        energie = resultat['total']['energie']
        self.assertLessEqual(energie['autoconsomme_kwh'],
                             energie['production_kwh'] + 0.1)
        self.assertLessEqual(energie['autoconsomme_kwh'],
                             energie['consommation_kwh'] + 0.1)


class BornesDeLaFicheTest(SimpleTestCase):
    """L'état de charge reste dans les bornes de la fiche, heure par heure."""

    def test_le_soc_reste_entre_zero_et_cent_pourcent(self):
        serie = serie_de_test()
        suite, resultat = bloc.bloc_batterie(serie, contexte_de_test())

        self.assertEqual(resultat['motif_absence'], '')
        valeurs = [point['batterie_soc_pct'] for point in suite['points']]
        self.assertEqual(len(valeurs), 8760)
        self.assertGreaterEqual(min(valeurs), 0.0)
        self.assertLessEqual(max(valeurs), 100.0)

    def test_la_reserve_de_secours_n_est_jamais_entamee(self):
        serie = serie_de_test()
        # Banque PLEINE au départ : la réserve saisie ne doit alors jamais
        # être franchie vers le bas, à aucune heure de l'année.
        contexte = contexte_de_test(strategie='backup',
                                    reserve_backup_kwh=4.0,
                                    etat_initial_kwh=10.0)
        suite, resultat = bloc.bloc_batterie(serie, contexte)

        self.assertEqual(resultat['motif_absence'], '')
        plancher = 4.0 / 10.0 * 100.0
        valeurs = [point['batterie_soc_pct'] for point in suite['points']]
        self.assertGreaterEqual(min(valeurs), plancher - 0.01)


class ColonnesPoseesTest(SimpleTestCase):
    """Les quatre colonnes du contrat CALX142, et la PURETÉ de la série."""

    def test_les_quatre_colonnes_sont_ecrites_sur_chaque_point(self):
        serie = serie_de_test(heures=48)
        contexte = contexte_de_test(heures=48)
        suite, resultat = bloc.bloc_batterie(serie, contexte)

        self.assertEqual(resultat['motif_absence'], '')
        for point in suite['points']:
            for colonne in bloc.COLONNES_POSEES:
                self.assertIn(colonne, point)

    def test_la_serie_recue_n_est_jamais_modifiee(self):
        serie = serie_de_test(heures=48)
        contexte = contexte_de_test(heures=48)
        bloc.bloc_batterie(serie, contexte)

        for point in serie['points']:
            self.assertNotIn('batterie_soc_pct', point)

    def test_la_charge_ecrite_est_celle_de_la_courbe(self):
        serie = serie_de_test(heures=48)
        suite, _resultat = bloc.bloc_batterie(serie,
                                              contexte_de_test(heures=48))

        self.assertEqual({point['charge_kwh'] for point in suite['points']},
                         {CONSO_KWH})


class OmissionsTest(SimpleTestCase):
    """Rien n'est supposé : chaque absence OMET le bloc en nommant le champ."""

    def test_peak_shaving_sans_seuil_omet_en_nommant_le_champ(self):
        serie = serie_de_test(heures=48)
        contexte = contexte_de_test(strategie='peak_shaving', heures=48)
        suite, resultat = bloc.bloc_batterie(serie, contexte)

        self.assertIsNone(resultat['total'])
        self.assertIn('Seuil d’effacement', resultat['motif_absence'])
        self.assertNotIn('seuil_effacement_kw', resultat['motif_absence'])
        self.assertIs(suite, serie)

    def test_fenetres_hors_decalage_sont_ignorees_la_batterie_reste_simulee(self):
        """ACAL1911 — des fenêtres de charge / décharge saisies avec une stratégie
        qui n'en a pas ne font plus omettre tout le bloc : ignorées, dites en clair."""
        fenetres = {'charge': [{'heures': [10, 11, 12]}],
                    'decharge': [{'heures': [18, 19, 20]}]}
        for strategie, extra, libelle in (
                ('autoconso', {}, 'Autoconsommation'),
                ('backup', {'reserve_backup_kwh': 4.0}, 'Secours (backup)')):
            with self.subTest(strategie=strategie):
                contexte = contexte_de_test(strategie=strategie, heures=48,
                                            fenetres=fenetres, **extra)
                _suite, resultat = bloc.bloc_batterie(
                    serie_de_test(heures=48), contexte)
                self.assertEqual(resultat['motif_absence'], '')
                self.assertIsNotNone(resultat['total'])
                self.assertTrue(
                    any('fenêtres' in texte and libelle in texte
                        and f'« {strategie} »' not in texte
                        for texte in resultat['avertissements']),
                    resultat['avertissements'])
        # Sans fenêtre saisie, aucun avertissement de ce genre.
        _suite, propre = bloc.bloc_batterie(
            serie_de_test(heures=48), contexte_de_test(heures=48))
        self.assertFalse(any('fenêtres' in texte
                             for texte in propre['avertissements']))

    def test_aucune_strategie_choisie_omet_le_bloc(self):
        serie = serie_de_test(heures=48)
        contexte = contexte_de_test(strategie=None, heures=48)
        _suite, resultat = bloc.bloc_batterie(serie, contexte)

        self.assertIsNone(resultat['total'])
        self.assertIn('Stratégie', resultat['motif_absence'])
        self.assertNotIn('Champ manquant', resultat['motif_absence'])

    def test_aucune_batterie_declaree_omet_le_bloc(self):
        serie = serie_de_test(heures=48)
        _suite, resultat = bloc.bloc_batterie(serie, {})

        self.assertIsNone(resultat['total'])
        self.assertIn('Aucune batterie', resultat['motif_absence'])
        self.assertNotIn('Champ manquant', resultat['motif_absence'])

    def test_sans_courbe_de_charge_le_bloc_est_omis(self):
        serie = serie_de_test(heures=48)
        contexte = contexte_de_test(heures=48)
        contexte['consommation'] = {}
        _suite, resultat = bloc.bloc_batterie(serie, contexte)

        self.assertIsNone(resultat['total'])
        self.assertTrue(resultat['motif_absence'])

    def test_sans_fuseau_le_bloc_est_omis_avec_le_motif_de_calx59(self):
        serie = serie_de_test(heures=48)
        contexte = contexte_de_test(heures=48)
        contexte[chaine_pertes.CLE_CROISEMENT_HORAIRE] = {
            'possible': False,
            'motif': chaine_pertes.MOTIF_FUSEAU_ABSENT,
            'champ': 'site.fuseau',
            'blocs_omis': list(chaine_pertes.BLOCS_HORAIRES_OMIS),
        }
        _suite, resultat = bloc.bloc_batterie(serie, contexte)

        self.assertIsNone(resultat['total'])
        self.assertEqual(resultat['motif_absence'],
                         chaine_pertes.MOTIF_FUSEAU_ABSENT)

    def test_sans_colonne_d_energie_le_bloc_est_omis(self):
        serie = serie_de_test(heures=48)
        muette = {'points': [{'annee': 2021, 'mois': 1, 'jour': 1,
                              'heure': rang % 24} for rang in range(48)],
                  'pas_minutes': 60}
        _suite, resultat = bloc.bloc_batterie(muette,
                                              contexte_de_test(heures=48))

        self.assertIsNone(resultat['total'])
        self.assertTrue(resultat['motif_absence'])
        self.assertEqual(len(serie['points']), 48)


class GroupesTest(SimpleTestCase):
    """La banque est UNE : deux groupes ne se répartissent pas au prorata."""

    def test_deux_groupes_n_ont_pas_d_energie_restituee_separee(self):
        serie = serie_de_test(heures=48)
        contexte = contexte_de_test(heures=48)
        contexte[bloc.CLE_CONTEXTE]['groupes'].append(
            {'groupe': 'BAT-TEST-2', 'specs': specs_de_test()})
        _suite, resultat = bloc.bloc_batterie(serie, contexte)

        self.assertEqual(resultat['motif_absence'], '')
        self.assertEqual(len(resultat['groupes']), 2)
        for ligne in resultat['groupes']:
            self.assertIsNone(ligne['energie_restituee_kwh'])
            self.assertIsNone(ligne['cycles_an'])
        self.assertIn(bloc.MENTION_PLUSIEURS_GROUPES,
                      resultat['avertissements'])
        self.assertEqual(resultat['total']['capacite_utile_kwh'], 20.0)

    def test_un_seul_groupe_publie_son_energie_et_ses_cycles(self):
        serie = serie_de_test()
        _suite, resultat = bloc.bloc_batterie(serie, contexte_de_test())

        ligne = resultat['groupes'][0]
        self.assertEqual(ligne['strategie'], 'autoconso')
        self.assertEqual(ligne['profondeur_decharge_pct'], 90.0)
        self.assertEqual(ligne['source'], 'fiche')
        self.assertGreater(ligne['energie_restituee_kwh'], 0.0)
        self.assertGreater(ligne['cycles_an'], 0.0)


class PointeEtReserveServiesTest(SimpleTestCase):
    """ACAL787 — ``total`` sert la pointe (peak_shaving) et la réserve
    déduite des appareils (backup), ``null`` ailleurs."""

    SEUIL_KW = 0.5

    def test_peak_shaving_publie_pointe_et_depassements(self):
        contexte = contexte_de_test(strategie='peak_shaving',
                                    seuil_effacement_kw=self.SEUIL_KW)
        contexte[chaine_pertes.CLE_ANNEES_FENETRE] = 2
        suite, resultat = bloc.bloc_batterie(serie_de_test(), contexte)
        total = resultat['total']
        imports = [p['reseau_import_kwh'] for p in suite['points']]
        # Soutirage sans batterie : 1 kWh les 14 heures sans production.
        self.assertEqual(total['pointe_avant_kw'], CONSO_KWH)
        self.assertEqual(total['pointe_apres_kw'], round(max(imports), 3))
        nuit = 24 - len(HEURES_DE_PRODUCTION)
        self.assertEqual(total['heures_au_dessus_du_seuil'],
                         round(nuit * 365 / 2, 1))
        residuels = sum(1 for kwh in imports if kwh > self.SEUIL_KW + 1e-9)
        self.assertEqual(total['nombre_depassements_residuels'],
                         round(residuels / 2, 1))
        self.assertIsNone(total['reserve_secours'])
        self.assertNotIn('depassements_residuels', total)

    def test_backup_avec_appareils_publie_la_reserve_deduite(self):
        from apps.calepinage.services.batterie import reserve_depuis_appareils

        appareils = [{'nom': 'Réfrigérateur', 'puissance_continue_kw': 0.15,
                      'puissance_pointe_kw': 0.6, 'quantite': 1}]
        contexte = contexte_de_test(strategie='backup', heures=48,
                                    appareils=appareils, duree_secours_h=4)
        _suite, resultat = bloc.bloc_batterie(serie_de_test(heures=48),
                                              contexte)
        self.assertEqual(resultat['total']['reserve_secours'],
                         reserve_depuis_appareils(appareils, duree_h=4))
        self.assertIsNone(resultat['total']['pointe_apres_kw'])

    def test_r42_4_les_phrases_de_la_reserve_et_du_seuil_ont_la_virgule(self):
        """R42-4 — un nombre décimal d'une phrase affichée s'écrit à la
        française (« 0,15 kW »), jamais avec le point anglais."""
        appareils = [{'nom': 'Réfrigérateur', 'puissance_continue_kw': 0.15,
                      'puissance_pointe_kw': 0.6, 'quantite': 1}]
        contexte = contexte_de_test(strategie='backup', heures=48,
                                    appareils=appareils, duree_secours_h=4)
        _suite, resultat = bloc.bloc_batterie(serie_de_test(heures=48),
                                              contexte)
        phrases = ' | '.join(resultat['avertissements'])
        self.assertIn('puissance continue 0,15 kW, pointe au démarrage '
                      '0,6 kW', phrases)
        self.assertNotIn('0.15', phrases)
        self.assertNotIn('0.6 kW', phrases)
        contexte = contexte_de_test(strategie='peak_shaving', heures=48,
                                    seuil_effacement_kw=self.SEUIL_KW)
        _suite, resultat = bloc.bloc_batterie(serie_de_test(heures=48),
                                              contexte)
        texte = json.dumps(resultat, ensure_ascii=False)
        self.assertIn('seuil saisi de 0,5 kW', texte)
        self.assertNotIn('0.5 kW', texte)

    def test_acal793_faits_de_deux_jours_connus(self):
        # Deux jours : 4 kW de 8 h à 17 h, 1 kWh consommé chaque heure, une
        # banque de 10 kWh vide au départ. Elle se remplit chaque jour, et la
        # plus longue nuit (0 h-7 h, 8 pas) se termine batterie vide les deux
        # jours (14 h de nuit à 1 kWh > 10 kWh).
        suite, resultat = bloc.bloc_batterie(serie_de_test(heures=48),
                                             contexte_de_test(heures=48))
        faits = resultat['total']['faits_serie']
        self.assertEqual(faits['jours_total'], 2.0)
        self.assertEqual(faits['jours_pleine'], 2.0)
        self.assertEqual(faits['nuits_au_plancher'], 2.0)
        # Sans batterie : 20 kWh autoconsommés sur 80 kWh produits.
        self.assertEqual(faits['taux_autoconsommation_sans_batterie'], 0.25)
        # Lot 90, A6 (ACAL2024) — lu sur les flux du dispatch, aucun second bilan de la même valeur.
        with mock.patch('apps.calepinage.services.autoconsommation.bilan_autoconsommation') as bilan:
            _suite, relu = bloc.bloc_batterie(serie_de_test(heures=48), contexte_de_test(heures=48))
        bilan.assert_not_called()
        self.assertEqual(relu['total']['faits_serie'], faits)
        export = sum(p['reseau_export_kwh'] for p in suite['points'])
        self.assertAlmostEqual(faits['part_surplus_injecte'],
                               export / (80.0 - 20.0), places=3)

    def test_acal793_nuit_ou_la_batterie_ne_se_vide_pas(self):
        # Mutant « le jour entier au lieu de la nuit » : la fin du jour
        # (23 h) n'est pas la fin de la plus longue nuit (7 h).
        contexte = contexte_de_test(heures=48)
        contexte['consommation']['import_intervalle']['valeurs'] = (
            [0.1] * 48)
        _suite, resultat = bloc.bloc_batterie(serie_de_test(heures=48),
                                              contexte)
        faits = resultat['total']['faits_serie']
        # 0 h-7 h du 1er jour : batterie vide au départ ⇒ plancher ; le 2e
        # jour, 14 h × 0,1 kWh < 10 kWh ⇒ jamais vide.
        self.assertEqual(faits['nuits_au_plancher'], 1.0)

    def test_autres_strategies_null(self):
        _suite, resultat = bloc.bloc_batterie(
            serie_de_test(heures=48), contexte_de_test(heures=48))
        for cle in ('pointe_avant_kw', 'pointe_apres_kw',
                    'heures_au_dessus_du_seuil',
                    'nombre_depassements_residuels', 'reserve_secours'):
            self.assertIsNone(resultat['total'][cle], cle)


class VerdictDeLaBatterieTest(SimpleTestCase):
    """ACAL794 — un mot de verdict seulement avec les deux seuils société."""

    @staticmethod
    def _seuil(valeur):
        return {'valeur': valeur, 'source': 'societe',
                'reference': "Valeur d'essai"}

    def _bloc(self, nuits=None, jours=None, conso=None):
        contexte = contexte_de_test(heures=48)
        if conso is not None:
            contexte['consommation']['import_intervalle']['valeurs'] = (
                [conso] * 48)
        reglages = {}
        if nuits is not None:
            reglages['batterie_seuil_nuits_pct'] = self._seuil(nuits)
        if jours is not None:
            reglages['batterie_seuil_jours_pleine_pct'] = self._seuil(jours)
        contexte['reglages_simulation'] = reglages
        return bloc.bloc_batterie(serie_de_test(heures=48), contexte)[1]

    def test_sans_reglage_verdict_null_et_motif_nomme_les_deux_cles(self):
        total = self._bloc()['total']
        self.assertIsNone(total['verdict'])
        for libelle in ('Part de nuits au plancher', 'Part de jours pleine'):
            self.assertIn(libelle, total['motif_verdict'])
        self.assertNotIn('batterie_seuil', total['motif_verdict'])

    def test_un_seul_reglage_nomme_celui_qui_manque(self):
        total = self._bloc(nuits=50.0)['total']
        self.assertIsNone(total['verdict'])
        self.assertIn('Part de jours pleine', total['motif_verdict'])
        self.assertNotIn('Part de nuits au plancher', total['motif_verdict'])

    def test_les_trois_mots_suivent_les_faits_de_la_serie(self):
        # Faits (série de 2 jours, conso 0,1) : 1 nuit au plancher sur 2
        # jours = 50 %, 2 jours pleine sur 2 = 100 %.
        cas = (
            (40.0, 50.0, 'trop_petite'),   # 50 >= 40
            (80.0, 100.0, 'trop_grande'),  # 50 < 80 ; 100 <= 100
            (80.0, 50.0, 'adaptee'),       # 50 < 80 ; 100 > 50
        )
        for nuits, jours, mot in cas:
            with self.subTest(mot=mot):
                total = self._bloc(nuits, jours, conso=0.1)['total']
                faits = total['faits_serie']
                self.assertEqual(faits['nuits_au_plancher'], 1.0)
                self.assertEqual(faits['jours_pleine'], 2.0)
                self.assertEqual(total['verdict']['mot'], mot)
                self.assertEqual(total['motif_verdict'], '')
                self.assertEqual(
                    total['verdict']['seuils_utilises'],
                    {'batterie_seuil_nuits_pct': self._seuil(nuits),
                     'batterie_seuil_jours_pleine_pct': self._seuil(jours)})


class CoupuresRejoueesTest(SimpleTestCase):
    """ACAL797 — le réseau coupé, rejoué sur chaque jour de la série.

    Références calculées ICI à la main : 3 kWh/h pendant 4 h = 12 kWh ; une
    banque de 10 kWh pleine, rendement 100 % ⇒ elle restitue 10 ; à 81 %
    (racine 0,9 par sens) ⇒ 10 × 0,9 = 9.
    """

    COUPURES = {'nombre_par_an': 12, 'duree_h': 4, 'heure_debut': 0}

    @staticmethod
    def _flux(heures=48, conso=3.0, prod=0.0, etat=10.0):
        return [{'conso': conso, 'prod': prod, 'etat': etat}
                for _ in range(heures)]

    @staticmethod
    def _banque(rendement=100.0, decharge=10.0):
        return {'capacite_utile_kwh': 10.0, 'puissance_charge_kw': 10.0,
                'puissance_decharge_kw': decharge,
                'rendement_ar_pct': rendement}

    def _rejouer(self, flux, banque, strategie='backup', coupures=None):
        from apps.calepinage.services.secours import rejouer_coupures

        return rejouer_coupures(
            flux, coupures=coupures or self.COUPURES, strategie=strategie,
            parametres=banque, etat_initial=10.0, heure_de_depart=0,
            pas_heures=1.0)

    def test_batterie_pleine_charge_constante_sans_production(self):
        bloc_, motif = self._rejouer(self._flux(), self._banque())
        self.assertEqual(motif, '')
        # Chaque jour : 12 kWh demandés − 10 kWh restitués = 2 kWh.
        self.assertEqual(bloc_['jours_testes'], 2)
        self.assertEqual(
            bloc_['energie_non_fournie_par_coupure_moyenne_kwh'], 2.0)
        self.assertEqual(bloc_['energie_non_fournie_par_coupure_pire_kwh'],
                         2.0)
        self.assertEqual(bloc_['energie_non_fournie_kwh'], 24.0)  # 12 × 2
        self.assertIn('Attendu par an', bloc_['mention'])

    def test_le_rendement_reduit_ce_que_la_batterie_restitue(self):
        bloc_, _ = self._rejouer(self._flux(), self._banque(rendement=81.0))
        self.assertEqual(
            bloc_['energie_non_fournie_par_coupure_moyenne_kwh'], 3.0)

    def test_la_puissance_de_decharge_borne_la_restitution(self):
        # 1 kW par heure pendant 4 h = 4 kWh restitués ; 12 − 4 = 8.
        bloc_, _ = self._rejouer(self._flux(), self._banque(decharge=1.0))
        self.assertEqual(
            bloc_['energie_non_fournie_par_coupure_moyenne_kwh'], 8.0)

    def test_le_solaire_sert_d_abord_et_recharge_le_surplus(self):
        # 1er jour : 4 kW de production pour 3 kW de charge ⇒ rien de non
        # fourni, le surplus ne dépasse pas la capacité (banque pleine).
        bloc_, _ = self._rejouer(self._flux(prod=4.0), self._banque())
        self.assertEqual(bloc_['energie_non_fournie_kwh'], 0.0)

    def test_etat_de_depart_lu_sur_le_dispatch(self):
        flux = self._flux(etat=4.0)  # banque à 4 kWh à l'heure de début
        bloc_, _ = self._rejouer(flux, self._banque(), coupures=dict(
            self.COUPURES, heure_debut=1))  # jamais le tout premier pas
        self.assertEqual(
            bloc_['energie_non_fournie_par_coupure_moyenne_kwh'], 8.0)

    def test_sans_coupures_hors_backup_ou_duree_trop_longue(self):
        from apps.calepinage.services.secours import rejouer_coupures

        for kwargs, attendu in (
                (dict(coupures=None), 'Aucune coupure déclarée'),
                (dict(strategie='autoconso'), 'backup'),
                (dict(coupures=dict(self.COUPURES, duree_h=100)),
                 'la durée des coupures'),
                (dict(pas_heures=0.5), 'non horaire')):
            with self.subTest(attendu=attendu):
                params = dict(
                    coupures=self.COUPURES, strategie='backup',
                    parametres=self._banque(), etat_initial=10.0,
                    heure_de_depart=0, pas_heures=1.0)
                params.update(kwargs)
                bloc_, motif = rejouer_coupures(self._flux(), **params)
                self.assertIsNone(bloc_)
                self.assertIn(attendu, motif)

    def test_le_motif_non_horaire_ne_porte_pas_le_jargon_omis(self):
        from apps.calepinage.services.secours import rejouer_coupures

        _, motif = rejouer_coupures(
            self._flux(), coupures=self.COUPURES, strategie='backup',
            parametres=self._banque(), etat_initial=10.0, heure_de_depart=0,
            pas_heures=0.5)
        self.assertIn('non horaire', motif)
        self.assertNotRegex(motif, r'(?i)\bomise?s?\b')

    def test_le_bloc_publie_secours_coupures(self):
        contexte = contexte_de_test(strategie='backup', heures=48,
                                    reserve_backup_kwh=2.0,
                                    coupures=dict(self.COUPURES,
                                                  heure_debut=18))
        _suite, resultat = bloc.bloc_batterie(serie_de_test(heures=48),
                                              contexte)
        secours = resultat['total']['secours']
        self.assertEqual(secours['motif_coupures'], '')
        publie = secours['coupures']
        self.assertEqual(publie['nombre_par_an'], 12)
        self.assertEqual(publie['jours_testes'], 2)
        self.assertEqual(
            publie['energie_non_fournie_kwh'],
            round(12 * publie['energie_non_fournie_par_coupure_moyenne_kwh'],
                  3))
        # Sans coupures déclarées : null + motif.
        _suite, sans = bloc.bloc_batterie(
            serie_de_test(heures=48),
            contexte_de_test(strategie='backup', heures=48,
                             reserve_backup_kwh=2.0))
        self.assertIsNone(sans['total']['secours']['coupures'])
        self.assertTrue(sans['total']['secours']['motif_coupures'])


# --- LOT22 (refus en clair) : les blocs omis nomment le champ comme l'écran.

class ChampsNommesTest(unittest.TestCase):

    def test_les_seuils_et_le_groupe_prennent_les_libelles_du_serveur(self):
        for cle, libelle in LIBELLES_SEUILS.items():
            self.assertEqual(_nom_du_champ(f'seuils.{cle}'), libelle)
            self.assertEqual(_nom_du_champ(f'hors_reseau.seuils.{cle}'), libelle)
        for cle, libelle in LIBELLES_GROUPE.items():
            self.assertEqual(_nom_du_champ(f'hors_reseau.groupe.{cle}'), libelle)

    def test_les_champs_de_l_ecran_batterie(self):
        self.assertEqual(_nom_du_champ('batterie.reserve_backup_kwh'), 'Réserve de secours')
        self.assertEqual(_nom_du_champ('batterie.strategie'), 'Stratégie')
        self.assertEqual(_nom_du_champ('hors_reseau.jours_autonomie'), 'Jours d’autonomie')
        self.assertEqual(_nom_du_champ('batterie.appareils[1].quantite'), 'Quantité de l’appareil 2')
        self.assertEqual(_nom_du_champ('batterie.fenetres.charge[0]'), 'La 1re fenêtre de charge')
        self.assertEqual(_nom_du_champ('parametres.tou_heures'), 'Tranche de chaque heure')

    def test_les_noms_sont_ceux_des_champs_ou_l_on_saisit_la_valeur(self):
        # Écran « fiche produit » (ProduitForm.jsx) : « Capacité utilisable (kWh) » et
        # « Profondeur de décharge — plage utile (%) » (le nom s'écrit sans l'unité).
        self.assertEqual(_nom_du_champ('batterie.capacite_utile_kwh'), 'Capacité utilisable')
        self.assertEqual(_nom_du_champ('hors_reseau.dod_pct'), 'Profondeur de décharge — plage utile')
        # Écran « Secours » (SecoursBatterie.jsx, FenetresBatterie.jsx).
        self.assertEqual(_nom_du_champ('batterie.appareils'), 'Appareils à tenir pendant une coupure')
        self.assertEqual(_nom_du_champ('batterie.part_effacable_pct'),
                         'Part de la consommation qu’on accepte d’effacer')

    def test_le_rendement_aller_retour_n_a_pas_de_champ_de_saisie(self):
        # Aucun écran ne le saisit (ni la fiche produit ni l'atelier) : on ne lui invente pas de nom.
        self.assertEqual(_nom_du_champ('batterie.rendement_ar_pct'), '')

    def test_un_champ_sans_nom_d_ecran_n_est_jamais_cite_par_sa_cle(self):
        for chemin in ('serie.colonne_energie', 'seuils', 'production', 'batterie.groupes', ''):
            self.assertEqual(_nom_du_champ(chemin), '', chemin)
            self.assertEqual(a_renseigner(chemin), '', chemin)
            self.assertEqual(avec_champ(' Motif. ', chemin), 'Motif.', chemin)

    def test_le_motif_suivi_du_nom_ne_porte_ni_cle_ni_chemin(self):
        texte = avec_champ('Un motif.', 'seuils.veille_pct')
        self.assertEqual(texte, f'Un motif. À renseigner : {LIBELLES_SEUILS["veille_pct"]}.')
        self.assertNotIn('Champ manquant', texte)
        self.assertIsNone(re.search(r'[a-z]+_[a-z_]+|\w+\.\w+', texte.replace('Un motif.', '')))


# --- LOT22 (refus en clair) : un bloc qui n'est pas calculé le dit en français.
_OMIS = re.compile(r'\bomise?s?\b', re.IGNORECASE)
_CLES = ('« batterie »', '« hors_reseau »', '« autoconsommation »')
_CODE = re.compile(r'\bCAL[X]?\d+\b')


class MotifsDeBlocsTest(unittest.TestCase):
    def test_aucun_motif_ne_dit_omis_ni_ne_cite_une_cle_de_bloc(self):
        for module in (batterie, hors_reseau, autoconsommation):
            for nom in dir(module):
                valeur = getattr(module, nom)
                if not nom.startswith('MOTIF_') or not isinstance(valeur, str):
                    continue
                with self.subTest(module=module.__name__, motif=nom):
                    self.assertIsNone(_OMIS.search(valeur), valeur)
                    self.assertIsNone(_CODE.search(valeur), valeur)
                    for cle in _CLES:
                        self.assertNotIn(cle, valeur)
