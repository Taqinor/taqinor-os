"""CALX190 — l'autoconsommation et le plafond d'injection sur la vraie série.

Ce qui est tenu ici :

* les DEUX taux ne sont jamais confondus — un cas où ils diffèrent de plus de
  20 points est vérifié (règle fondateur COUV-AUTO) ;
* un plafond d'injection SAISI SANS justification OMET le bloc en NOMMANT le
  champ (on ne bride pas la production d'un client sur un chiffre que
  personne ne peut défendre) ;
* propriété : ``autoconsommé ≤ min(Σ production, Σ consommation)``, sur
  l'année ET à chaque heure ;
* le plafond appliqué publie une étape DÉCLARÉE (six clés, ``gain: False``,
  source = la justification saisie) et aucun export ne dépasse le plafond ;
* hors réseau, ou sans courbe de charge, ou sans fuseau : bloc OMIS, chacun
  avec SON motif, série INCHANGÉE.

Série de test : une année 2021 SYNTHÉTIQUE, fabriquée pour le test et ne
décrivant AUCUNE installation réelle. Test PUR : aucune base, aucun réseau.
"""
from __future__ import annotations

import datetime

from django.test import SimpleTestCase

from apps.calepinage.services import chaine_pertes, etapes
from apps.calepinage.services.etapes import autoconsommation as bloc
from apps.calepinage.services.etapes import batterie as bloc_bat

HEURES_DE_PRODUCTION = range(8, 18)

#: Une puissance alternative de test, choisie pour que les deux taux
#: divergent franchement (placeholder assumé, aucune installation réelle).
P_AC_KW = 6.0

CONSO_KWH = 1.0

JUSTIFICATION = ('Contrat de raccordement ONEE n° SYNTHÉTIQUE-TEST, '
                 'puissance injectable.')


def serie_de_test(*, annee=2021, heures=8760, p_ac=P_AC_KW):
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
            'p_ac_kw': p_ac if moment.hour in HEURES_DE_PRODUCTION else 0.0,
        })
    return {'points': points, 'pas_minutes': 60,
            'colonne_energie': 'p_ac_kw'}


def contexte_de_test(*, heures=8760, plafond=None, justification=None):
    """Un contexte minimal : une consommation importée, un raccordement."""
    raccordement = {}
    if plafond is not None:
        raccordement[bloc.CHAMP_PLAFOND] = plafond
    if justification is not None:
        raccordement[bloc.CHAMP_JUSTIFICATION] = justification
    return {
        'consommation': {
            'import_intervalle': {'valeurs': [CONSO_KWH] * heures,
                                  'origine': 'Relevé SYNTHÉTIQUE de test'},
        },
        bloc.CLE_RACCORDEMENT: raccordement,
    }


class DeuxTauxDistinctsTest(SimpleTestCase):
    """COUV-AUTO : la couverture n'est JAMAIS le taux d'autoconsommation."""

    def test_les_deux_taux_different_de_plus_de_vingt_points(self):
        serie = serie_de_test()
        _suite, resultat = bloc.bloc_autoconsommation(serie,
                                                      contexte_de_test())

        self.assertEqual(resultat['motif_absence'], '')
        ecart = abs(resultat['taux_couverture']
                    - resultat['taux_autoconsommation'])
        self.assertGreater(ecart, 0.20)

    def test_la_definition_publiee_dit_la_regle(self):
        serie = serie_de_test(heures=48)
        _suite, resultat = bloc.bloc_autoconsommation(
            serie, contexte_de_test(heures=48))

        self.assertIn('COUV-AUTO', resultat['definition'])


class ProprieteAutoconsommeTest(SimpleTestCase):
    """``autoconsommé ≤ min(production, consommation)``, partout."""

    def test_sur_l_annee(self):
        serie = serie_de_test()
        _suite, resultat = bloc.bloc_autoconsommation(serie,
                                                      contexte_de_test())

        energie = resultat['energie']
        self.assertLessEqual(energie['autoconsomme_kwh'],
                             min(energie['production_kwh'],
                                 energie['consommation_kwh']) + 1e-6)

    def test_a_chaque_heure(self):
        serie = serie_de_test(heures=72)
        suite, resultat = bloc.bloc_autoconsommation(
            serie, contexte_de_test(heures=72))

        self.assertEqual(resultat['motif_absence'], '')
        for point in suite['points']:
            autoconsomme = point['charge_kwh'] - point['reseau_import_kwh']
            production = (point['p_ac_kw']
                          - point['reseau_export_kwh'] + 1e-9)
            self.assertLessEqual(autoconsomme, point['charge_kwh'] + 1e-9)
            self.assertLessEqual(autoconsomme, production + 1e-6)


class PlafondInjectionTest(SimpleTestCase):
    """Le plafond vient du REGISTRE, et il porte sa justification."""

    def test_sans_justification_le_bloc_est_omis_en_nommant_le_champ(self):
        serie = serie_de_test(heures=72)
        contexte = contexte_de_test(heures=72, plafond=3.0)
        suite, resultat = bloc.bloc_autoconsommation(serie, contexte)

        self.assertIsNone(resultat['energie'])
        self.assertIn('Justification du plafond', resultat['motif_absence'])
        self.assertNotIn('Champ manquant', resultat['motif_absence'])
        self.assertIs(suite, serie)

    def test_le_plafond_applique_publie_une_etape_declaree(self):
        serie = serie_de_test(heures=72)
        contexte = contexte_de_test(heures=72, plafond=3.0,
                                    justification=JUSTIFICATION)
        _suite, resultat = bloc.bloc_autoconsommation(serie, contexte)

        etape = resultat['etape_plafond']
        self.assertEqual(sorted(etape), sorted(etapes.CLES_ETAPE))
        self.assertFalse(etape['gain'])
        self.assertEqual(etape['source'], JUSTIFICATION)
        self.assertEqual(etape['motif_omission'], '')
        self.assertGreater(resultat['plafond']['energie_ecretee_kwh'], 0.0)
        self.assertEqual(resultat['plafond']['plafond_kw'], 3.0)

    def test_aucun_export_ne_depasse_le_plafond(self):
        serie = serie_de_test(heures=72)
        contexte = contexte_de_test(heures=72, plafond=3.0,
                                    justification=JUSTIFICATION)
        suite, _resultat = bloc.bloc_autoconsommation(serie, contexte)

        exports = [point['reseau_export_kwh'] for point in suite['points']]
        self.assertLessEqual(max(exports), 3.0 + 1e-6)

    def test_aucun_plafond_regle_n_ecrete_rien(self):
        serie = serie_de_test(heures=72)
        _suite, resultat = bloc.bloc_autoconsommation(
            serie, contexte_de_test(heures=72))

        self.assertIsNone(resultat['plafond'])
        self.assertIsNone(resultat['etape_plafond'])


class PlafondSoutirageTest(SimpleTestCase):
    """ACAL829 — l'import réseau face à un plafond de soutirage SAISI.

    Charge 9 kWh/h sans aucune production sur 24 h : import 9 kW à chaque pas.
    """

    @staticmethod
    def _contexte(plafond=None, justification=JUSTIFICATION):
        contexte = contexte_de_test(heures=24)
        contexte['consommation']['import_intervalle']['valeurs'] = [9.0] * 24
        if plafond is not None:
            raccordement = contexte[bloc.CLE_RACCORDEMENT]
            raccordement['plafond_soutirage_kw'] = plafond
            if justification is not None:
                raccordement['plafond_soutirage_justification'] = justification
        return contexte

    def _soutirage(self, plafond, **options):
        _suite, resultat = bloc.bloc_autoconsommation(
            serie_de_test(heures=24, p_ac=0.0),
            self._contexte(plafond, **options))
        return resultat

    def test_9_kw_face_a_6_kw_pointe_9_et_24_heures_au_dessus(self):
        # 24 pas × (9 − 6) kWh = 72 kWh au-dessus du plafond.
        soutirage = self._soutirage(6.0)['soutirage']
        self.assertEqual(soutirage, {
            'plafond_kw': 6.0, 'justification': JUSTIFICATION,
            'pointe_kw': 9.0, 'heures_au_dessus': 24,
            'energie_au_dessus_kwh': 72.0})

    def test_plafond_egal_a_la_pointe_zero_heure(self):
        # strictement au-dessus : 9 > 9 est faux (mutant « ≥ » ⇒ 24 h).
        soutirage = self._soutirage(9.0)['soutirage']
        self.assertEqual((soutirage['heures_au_dessus'],
                          soutirage['energie_au_dessus_kwh']), (0, 0.0))
        self.assertEqual(soutirage['pointe_kw'], 9.0)

    def test_non_saisi_soutirage_null_jamais_zero_heure(self):
        resultat = self._soutirage(None)
        self.assertIn('soutirage', resultat)
        self.assertIsNone(resultat['soutirage'])

    def test_sans_justification_le_bloc_est_omis_en_nommant_le_champ(self):
        resultat = self._soutirage(6.0, justification=None)
        self.assertIsNone(resultat['energie'])
        self.assertIsNone(resultat['soutirage'])
        self.assertIn('Justification du soutirage', resultat['motif_absence'])
        self.assertNotIn('Champ manquant', resultat['motif_absence'])

    def test_saisie_refus_nommes(self):
        from apps.calepinage.services.raccordement import (
            RaccordementInvalide, _saisie_publiee,
        )

        for corps, champ, etat in (
                ({'plafond_soutirage_kw': -1,
                  'plafond_soutirage_justification': 'x'},
                 'raccordement.plafond_soutirage_kw', False),
                ({'plafond_soutirage_kw': 'abc',
                  'plafond_soutirage_justification': 'x'},
                 'raccordement.plafond_soutirage_kw', False),
                ({'plafond_soutirage_kw': 6},
                 'raccordement.plafond_soutirage_justification', True)):
            with self.subTest(corps=corps):
                with self.assertRaises(RaccordementInvalide) as refus:
                    _saisie_publiee(corps)
                self.assertEqual(refus.exception.champ, champ)
                self.assertEqual(refus.exception.etat, etat)
        retenue = _saisie_publiee({'plafond_soutirage_kw': 0,
                                   'plafond_soutirage_justification': 'x'})
        self.assertEqual(retenue['plafond_soutirage_kw'], 0.0)


class PlagesPlafondInjectionTest(SimpleTestCase):
    """ACAL828 — une plage horaire REMPLACE le plafond de base sur ses heures.

    Série de 24 h : 6 kW de production de 8 h à 18 h INCLUS (heure 18 comprise,
    pour qu'un ``≤ fin_h`` soit visible), charge 1 kWh : surplus 5 kWh/h.
    """

    @staticmethod
    def _serie():
        serie = serie_de_test(heures=24)
        for point in serie['points']:
            if point['heure'] == 18:
                point['p_ac_kw'] = P_AC_KW
        return serie

    @staticmethod
    def _contexte(plages, plafond=None):
        contexte = contexte_de_test(heures=24, plafond=plafond,
                                    justification=JUSTIFICATION)
        contexte[bloc.CLE_RACCORDEMENT]['plages_plafond_injection'] = plages
        return contexte

    def test_plage_16_18_a_2_kw_n_ecrete_que_les_heures_16_et_17(self):
        plage = {'debut_h': 16, 'fin_h': 18, 'plafond_kw': 2.0}
        suite, resultat = bloc.bloc_autoconsommation(
            self._serie(), self._contexte([plage]))
        exports = {point['heure']: point['reseau_export_kwh']
                   for point in suite['points']}
        self.assertEqual((exports[16], exports[17]), (2.0, 2.0))
        # 15 h et 18 h (borne exclue) ne sont pas touchées : surplus 5 kWh.
        self.assertEqual((exports[15], exports[18]), (5.0, 5.0))
        publie = resultat['plafond']
        self.assertIsNone(publie['plafond_kw'])
        self.assertEqual(publie['heures_ecretees'], 2)
        self.assertEqual(publie['plages'], [dict(
            plage, heures_ecretees=2, energie_ecretee_kwh=6.0)])

    def test_la_plage_remplace_le_plafond_de_base_sur_ses_heures(self):
        # base 4 kW : surplus 5 écrêté de 1 kWh de 8 h à 15 h (8 h) puis 18 h ;
        # plage 16-18 à 2 kW : 3 kWh écrêtés par heure sur 16 h et 17 h.
        plage = {'debut_h': 16, 'fin_h': 18, 'plafond_kw': 2.0}
        suite, resultat = bloc.bloc_autoconsommation(
            self._serie(), self._contexte([plage], plafond=4.0))
        exports = {point['heure']: point['reseau_export_kwh']
                   for point in suite['points']}
        self.assertEqual((exports[15], exports[16], exports[17], exports[18]),
                         (4.0, 2.0, 2.0, 4.0))
        self.assertEqual(resultat['plafond']['plages'][0]['heures_ecretees'],
                         2)
        self.assertEqual(resultat['plafond']['heures_ecretees'], 11)

    def test_plage_sans_depassement_publie_zero_heure(self):
        plage = {'debut_h': 2, 'fin_h': 4, 'plafond_kw': 2.0}
        _suite, resultat = bloc.bloc_autoconsommation(
            self._serie(), self._contexte([plage]))
        self.assertEqual(resultat['plafond']['plages'][0]['heures_ecretees'],
                         0)

    def test_pas_non_horaire_omet_le_bloc_en_nommant_la_resolution(self):
        serie = self._serie()
        serie['pas_minutes'] = 30
        _suite, resultat = bloc.bloc_autoconsommation(
            serie, self._contexte([{'debut_h': 16, 'fin_h': 18,
                                    'plafond_kw': 2.0}]))
        self.assertIsNone(resultat['energie'])
        self.assertIn('pas de temps de la simulation (minutes)',
                      resultat['motif_absence'])
        self.assertNotIn('resolution_minutes', resultat['motif_absence'])

    def test_validation_des_plages(self):
        from apps.calepinage.services import limites_livraison as limites

        plage = {'debut_h': 8, 'fin_h': 10, 'plafond_kw': 1.0}
        self.assertIsNone(limites.plages_saisies(None))
        self.assertEqual(limites.plages_saisies([plage]), [plage])
        cas = {
            'plus de 3 plages': [plage] * 4,
            'debut >= fin': [{'debut_h': 10, 'fin_h': 10, 'plafond_kw': 1}],
            'hors 0-24': [{'debut_h': 20, 'fin_h': 25, 'plafond_kw': 1}],
            'chevauchement': [plage, {'debut_h': 9, 'fin_h': 12,
                                      'plafond_kw': 1}],
            'plafond négatif': [{'debut_h': 1, 'fin_h': 2, 'plafond_kw': -1}],
        }
        for nom, plages in cas.items():
            with self.subTest(nom):
                with self.assertRaises(limites.PlageInvalide) as refus:
                    limites.plages_saisies(plages)
                self.assertTrue(
                    refus.exception.champ.startswith(
                        'plages_plafond_injection'))
        # deux plages contiguës ne se chevauchent pas ; 24 est admis.
        self.assertEqual(len(limites.plages_saisies(
            [plage, {'debut_h': 10, 'fin_h': 24, 'plafond_kw': 0}])), 2)

    def test_acal2062_aucun_refus_de_plage_ne_cite_un_nom_technique(self):
        # D-ACAL-228 — le message lu à l'écran dit quoi corriger en mots de
        # métier : ni « debut_h », ni « plafond_kw », ni numéro d'erreur.
        import re

        from apps.calepinage.services import limites_livraison as limites

        plage = {'debut_h': 8, 'fin_h': 10, 'plafond_kw': 1.0}
        saisies = {
            'pas une liste': {'debut_h': 8},
            'plage qui n\'est pas un objet': ['8-10'],
            'plus de 3 plages': [plage] * 4,
            'fin avant début': [{'debut_h': 10, 'fin_h': 9, 'plafond_kw': 1}],
            'plafond illisible': [{'debut_h': 1, 'fin_h': 2, 'plafond_kw': 'x'}],
            'plafond négatif': [{'debut_h': 1, 'fin_h': 2, 'plafond_kw': -1}],
            'chevauchement': [plage, {'debut_h': 9, 'fin_h': 12, 'plafond_kw': 1}],
        }
        for nom, saisie in saisies.items():
            with self.subTest(nom):
                with self.assertRaises(limites.PlageInvalide) as refus:
                    limites.plages_saisies(saisie)
                message = str(refus.exception)
                self.assertNotRegex(message, r'[a-z]+_[a-z]+|\b40[09]\b')
                self.assertRegex(message, r'plage|plafond')
        with self.assertRaises(limites.PlageInvalide) as refus:
            limites.plages_saisies(['8-10'])
        self.assertIn('une heure de début, une heure de fin et un plafond en kW',
                      str(refus.exception))
        self.assertIsNone(re.search(r'_', str(refus.exception)))

    def test_le_refus_d_une_plage_publie_son_champ_et_son_rang(self):
        # ACAL1675 — une règle liant DEUX plages (chevauchement) ne s'écrit
        # pas dans le schéma : le service la refuse en 409 (ENF11) et le corps
        # publié nomme la plage fautive par son RANG, ici 1.
        from apps.calepinage.services.raccordement import (
            RaccordementInvalide, _saisie_publiee)
        from apps.calepinage.views.raccordement import champ_du_refus

        corps = {'plages_plafond_injection': [
            {'debut_h': 8, 'fin_h': 10, 'plafond_kw': 1.0},
            {'debut_h': 9, 'fin_h': 12, 'plafond_kw': 1.0}]}
        with self.assertRaises(RaccordementInvalide) as refus:
            _saisie_publiee(corps)
        self.assertTrue(refus.exception.etat)  # 409, pas 400
        self.assertEqual(champ_du_refus(refus.exception.champ),
                         'plages_plafond_injection[1]')

    def test_acal828_plage_sans_justification_refusee_comme_le_kw(self):
        """ACAL828 — plage sans justification refusée comme le plafond kW."""
        from apps.calepinage.services.raccordement import (
            REFUS_PLAFOND_SANS_JUSTIFICATION, RaccordementInvalide,
            _saisie_publiee)
        from apps.calepinage.views.raccordement import champ_du_refus

        corps = {'plages_plafond_injection': [
            {'debut_h': 16, 'fin_h': 18, 'plafond_kw': 2.0}]}
        with self.assertRaises(RaccordementInvalide) as refus:
            _saisie_publiee(corps)
        self.assertEqual(champ_du_refus(refus.exception.champ),
                         'plafond_injection_justification')
        self.assertEqual(str(refus.exception),
                         REFUS_PLAFOND_SANS_JUSTIFICATION)

    def test_acal828_la_saisie_normalisee_garde_les_plages(self):
        """ACAL828 — Persistance : la saisie publiée garde les plages."""
        from apps.calepinage.services.raccordement import _saisie_publiee

        plage = {'debut_h': 16, 'fin_h': 18, 'plafond_kw': 2.0}
        saisie = _saisie_publiee({
            'plages_plafond_injection': [plage],
            'plafond_injection_justification': 'contrat'})
        self.assertEqual(saisie['plages_plafond_injection'], [plage])

    def test_acal828_la_plage_se_lit_a_l_heure_du_premier_point_plus_le_rang(
            self):
        """ACAL828 — heure d'une plage = heure du premier point + rang."""
        serie = self._serie()
        points = serie['points']
        serie['points'] = points[12:] + points[:12]  # la série part à 12 h
        plage = {'debut_h': 16, 'fin_h': 18, 'plafond_kw': 2.0}
        suite, resultat = bloc.bloc_autoconsommation(
            serie, self._contexte([plage]))
        exports = {point['heure']: point['reseau_export_kwh']
                   for point in suite['points']}
        self.assertEqual((exports[16], exports[17]), (2.0, 2.0))
        self.assertEqual((exports[15], exports[18]), (5.0, 5.0))
        plages = resultat['plafond']['plages']
        self.assertEqual(plages[0]['heures_ecretees'], 2)


class ApresBatterieTest(SimpleTestCase):
    """La production vue au compteur est celle que CALX188 a laissée."""

    def test_la_serie_enrichie_par_la_batterie_est_relue(self):
        serie = serie_de_test(heures=240)
        contexte = contexte_de_test(heures=240)
        contexte[bloc_bat.CLE_CONTEXTE] = {
            'strategie': 'autoconso',
            'groupes': [{'groupe': 'BAT-TEST-1', 'specs': _specs()}],
        }
        apres_batterie, bloc_bat_resultat = bloc_bat.bloc_batterie(serie,
                                                                   contexte)
        self.assertEqual(bloc_bat_resultat['motif_absence'], '')

        _suite, resultat = bloc.bloc_autoconsommation(apres_batterie,
                                                      contexte)

        self.assertTrue(resultat['energie']['apres_batterie'])
        self.assertLess(resultat['energie']['production_kwh'],
                        resultat['energie']['production_brute_kwh'])

    def test_l96f2_le_bilan_sans_batterie_reste_publie_quand_une_batterie_est_simulee(self):
        """L96F-2 (D-ACAL-416) — la même installation gardait 5 814 MAD/an « sans batterie » tant qu'aucune batterie
        n'était simulée, puis 5 538 : avec une batterie, le calepinage ne publiait plus AUCUN bilan sans batterie
        et le devis retombait sur ses douze journées moyennes. Le bilan sans batterie (année et douze mois) est
        publié à côté, égal à celui de la même série simulée sans batterie ; le devis le lit."""
        from apps.calepinage.services.batterie_devis import _bilan_sans_batterie

        _suite, seul = bloc.bloc_autoconsommation(serie_de_test(), contexte_de_test())
        contexte = contexte_de_test()
        contexte[bloc_bat.CLE_CONTEXTE] = {'strategie': 'autoconso',
                                           'groupes': [{'groupe': 'BAT-TEST-1', 'specs': _specs()}]}
        apres_batterie, batterie = bloc_bat.bloc_batterie(serie_de_test(), contexte)
        _suite, resultat = bloc.bloc_autoconsommation(apres_batterie, contexte)
        self.assertTrue(resultat['energie']['apres_batterie'])

        sans = resultat['sans_batterie']
        for cle in ('consommation_kwh', 'production_kwh', 'autoconsomme_kwh', 'export_reseau_kwh',
                    'import_reseau_kwh'):
            self.assertAlmostEqual(sans['energie'][cle], seul['energie'][cle], delta=0.01, msg=cle)
        self.assertFalse(sans['energie']['apres_batterie'])
        self.assertEqual(sans['par_mois'], seul['par_mois'])
        self.assertLess(sans['energie']['autoconsomme_kwh'], resultat['energie']['autoconsomme_kwh'])
        self.assertNotIn('sans_batterie', seul)

        publie = {'batterie': batterie, 'autoconsommation': resultat, 'simulation_perimee': False}
        lu = _bilan_sans_batterie(publie)
        self.assertEqual(lu, {'perime': False, 'energie': sans['energie'], 'par_mois': sans['par_mois']})
        self.assertEqual(lu, _bilan_sans_batterie({'autoconsommation': seul, 'simulation_perimee': False})
                         | {'energie': sans['energie']})
        # Une simulation rangée AVANT cette règle n'a pas ce bilan : rien n'est inventé.
        ancien = dict(publie, autoconsommation={c: v for c, v in resultat.items() if c != 'sans_batterie'})
        self.assertIsNone(_bilan_sans_batterie(ancien))

    def test_sans_batterie_les_deux_productions_coincident(self):
        serie = serie_de_test(heures=72)
        _suite, resultat = bloc.bloc_autoconsommation(
            serie, contexte_de_test(heures=72))

        self.assertFalse(resultat['energie']['apres_batterie'])
        self.assertAlmostEqual(resultat['energie']['production_kwh'],
                               resultat['energie']['production_brute_kwh'],
                               delta=0.01)


def _specs(*, capacite=10.0, puissance=5.0, rendement=90.0, dod=90.0):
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
        'nb_packs': 1,
        'capacite_utile_kwh': capacite,
        'capacite_utile_source': 'fiche',
        'puissance_charge_kw': puissance,
        'puissance_decharge_kw': puissance,
        'borne_onduleur': {'charge_kw': None, 'decharge_kw': None},
        'avertissements': [],
    }


class OmissionsTest(SimpleTestCase):
    """Chaque absence OMET le bloc avec SON motif, série inchangée."""

    def test_sans_courbe_de_charge_le_bloc_est_omis(self):
        serie = serie_de_test(heures=72)
        contexte = contexte_de_test(heures=72)
        contexte['consommation'] = {}
        suite, resultat = bloc.bloc_autoconsommation(serie, contexte)

        self.assertIsNone(resultat['energie'])
        self.assertTrue(resultat['motif_absence'])
        self.assertIs(suite, serie)

    def test_hors_reseau_le_bloc_est_omis(self):
        serie = serie_de_test(heures=72)
        contexte = contexte_de_test(heures=72)
        contexte[bloc.CLE_HORS_RESEAU] = {'actif': True}
        _suite, resultat = bloc.bloc_autoconsommation(serie, contexte)

        self.assertIsNone(resultat['energie'])
        self.assertEqual(resultat['motif_absence'], bloc.MOTIF_HORS_RESEAU)

    def test_sans_fuseau_le_bloc_est_omis_avec_le_motif_de_calx59(self):
        serie = serie_de_test(heures=72)
        contexte = contexte_de_test(heures=72)
        contexte[chaine_pertes.CLE_CROISEMENT_HORAIRE] = {
            'possible': False,
            'motif': chaine_pertes.MOTIF_FUSEAU_ABSENT,
            'champ': 'site.fuseau',
            'blocs_omis': list(chaine_pertes.BLOCS_HORAIRES_OMIS),
        }
        _suite, resultat = bloc.bloc_autoconsommation(serie, contexte)

        self.assertEqual(resultat['motif_absence'],
                         chaine_pertes.MOTIF_FUSEAU_ABSENT)

    def test_sans_colonne_d_energie_le_bloc_est_omis(self):
        muette = {'points': [{'annee': 2021, 'mois': 1, 'jour': 1,
                              'heure': rang % 24} for rang in range(72)],
                  'pas_minutes': 60}
        _suite, resultat = bloc.bloc_autoconsommation(
            muette, contexte_de_test(heures=72))

        self.assertIsNone(resultat['energie'])
        self.assertTrue(resultat['motif_absence'])


class ParMoisTest(SimpleTestCase):
    """ACAL445 — le découpage mensuel de l'autoconsommation est servi."""

    COLONNES = ('mois', 'consommation_kwh', 'production_kwh',
                'autoconsomme_kwh', 'import_reseau_kwh', 'export_reseau_kwh')

    def test_la_somme_des_mois_egale_l_annuel(self):
        _suite, resultat = bloc.bloc_autoconsommation(serie_de_test(),
                                                      contexte_de_test())
        par_mois = resultat['par_mois']
        energie = resultat['energie']

        self.assertEqual([ligne['mois'] for ligne in par_mois],
                         list(range(1, 13)))
        for ligne in par_mois:
            self.assertEqual(sorted(ligne), sorted(self.COLONNES))
        for colonne in ('consommation_kwh', 'production_kwh',
                        'autoconsomme_kwh', 'import_reseau_kwh',
                        'export_reseau_kwh'):
            self.assertAlmostEqual(
                sum(ligne[colonne] for ligne in par_mois),
                energie[colonne], delta=0.02)
        # Janvier = 31 jours x 24 h x 1 kWh (la consommation est plate).
        self.assertAlmostEqual(par_mois[0]['consommation_kwh'], 744.0,
                               delta=0.01)
        self.assertAlmostEqual(par_mois[1]['consommation_kwh'], 672.0,
                               delta=0.01)

    def test_un_mois_sans_point_vaut_null_jamais_zero(self):
        _suite, resultat = bloc.bloc_autoconsommation(
            serie_de_test(heures=48), contexte_de_test(heures=48))
        par_mois = resultat['par_mois']

        self.assertEqual(len(par_mois), 12)
        self.assertIsNotNone(par_mois[0]['consommation_kwh'])
        for ligne in par_mois[1:]:
            for colonne in self.COLONNES[1:]:
                self.assertIsNone(ligne[colonne])

    def test_bloc_omis_la_cle_est_presente_et_nulle(self):
        contexte = contexte_de_test(heures=72)
        contexte[bloc.CLE_HORS_RESEAU] = {'actif': True}
        _suite, resultat = bloc.bloc_autoconsommation(
            serie_de_test(heures=72), contexte)

        self.assertIn('par_mois', resultat)
        self.assertIsNone(resultat['par_mois'])


class AnneeMoyenneHeuresTest(SimpleTestCase):
    """ACAL1604 — en météo pluriannuelle, les comptes d'heures publiés sont
    ceux d'une année MOYENNE (≤ 8 760 h), comme les énergies.

    Cas chiffré à la main (série de test) : 6 kW de 8 h à 18 h, 1 kWh/h de
    charge ⇒ 10 heures par jour sans import, soit 3 650 h sur 2021 ; plafond
    3 kW ⇒ ces 10 heures sont écrêtées (surplus 5 kWh) : 3 650 h/an.
    """

    @staticmethod
    def _deux_ans():
        return {'points': serie_de_test(annee=2021)['points']
                + serie_de_test(annee=2022)['points'],
                'pas_minutes': 60, 'colonne_energie': 'p_ac_kw'}

    def test_deux_annees_identiques_heures_sans_import_d_une_annee(self):
        contexte = contexte_de_test(heures=17520, plafond=3.0,
                                    justification=JUSTIFICATION)
        contexte[chaine_pertes.CLE_ANNEES_FENETRE] = 2
        _suite, resultat = bloc.bloc_autoconsommation(self._deux_ans(),
                                                      contexte)

        self.assertEqual(resultat['heures_sans_import'], 3650)
        self.assertEqual(resultat['plafond']['heures_ecretees'], 3650)

    def test_acal1960_le_motif_du_plafond_nomme_les_heures_par_an(self):
        contexte = contexte_de_test(heures=17520, plafond=3.0,
                                    justification=JUSTIFICATION)
        contexte[chaine_pertes.CLE_ANNEES_FENETRE] = 2
        _suite, resultat = bloc.bloc_autoconsommation(self._deux_ans(),
                                                      contexte)
        motif = resultat['plafond']['motif']
        # Le champ servi dit 3 650 h/an ; le texte ne dit pas 7 300 (la fenêtre).
        self.assertEqual(resultat['plafond']['heures_ecretees'], 3650)
        self.assertIn('(3650 heure(s) écrêtée(s) par an)', motif)
        self.assertNotIn('7300', motif)

    def test_plages_de_plafond_heures_annuelles(self):
        contexte = contexte_de_test(heures=17520, justification=JUSTIFICATION)
        contexte[bloc.CLE_RACCORDEMENT]['plages_plafond_injection'] = [
            {'debut_h': 16, 'fin_h': 18, 'plafond_kw': 2.0}]
        contexte[chaine_pertes.CLE_ANNEES_FENETRE] = 2
        _suite, resultat = bloc.bloc_autoconsommation(self._deux_ans(),
                                                      contexte)
        # 2 heures (16 h, 17 h) × 365 jours = 730 h/an.
        self.assertEqual(resultat['plafond']['plages'][0]['heures_ecretees'],
                         730)
        self.assertEqual(resultat['plafond']['heures_ecretees'], 730)

    def test_en_annee_type_le_compte_reste_entier(self):
        _suite, resultat = bloc.bloc_autoconsommation(serie_de_test(),
                                                      contexte_de_test())
        self.assertEqual(resultat['heures_sans_import'], 3650)
        self.assertIsInstance(resultat['heures_sans_import'], int)

    def test_autonomie_de_la_batterie_ramene_les_heures(self):
        imports, charge = [0.0, 1.0, 0.0, 1.0], [1.0] * 4
        self.assertEqual(bloc_bat.autonomie(imports, charge)
                         ['heures_sans_import'], 2)
        self.assertEqual(bloc_bat.autonomie(imports, charge, annees=2)
                         ['heures_sans_import'], 1)

    def test_hors_reseau_heures_defaillantes_annuelles(self):
        from apps.calepinage.services.etapes import hors_reseau as bloc_hr
        from apps.calepinage.tests import test_calx191_hors_reseau as hr

        deux_ans = {'points': hr.serie_de_test(heures=720)['points']
                    + hr.serie_de_test(annee=2022, heures=720)['points'],
                    'pas_minutes': 60, 'colonne_energie': 'p_ac_kw'}
        somme = bloc_hr.bloc_hors_reseau(
            deux_ans, hr.contexte_de_test(heures=1440, jours=0.25))[1]
        contexte = hr.contexte_de_test(heures=1440, jours=0.25)
        contexte[chaine_pertes.CLE_ANNEES_FENETRE] = 2
        deux = bloc_hr.bloc_hors_reseau(deux_ans, contexte)[1]

        # Même simulation, publiée à l'année moyenne : la moitié exacte.
        self.assertGreater(somme['heures_defaillantes'], 200)
        self.assertEqual(deux['heures_defaillantes'],
                         round(somme['heures_defaillantes'] / 2, 3))
        for mois_s, mois_2 in zip(somme['par_mois'], deux['par_mois']):
            self.assertEqual(mois_2['heures_defaillantes'],
                             round(mois_s['heures_defaillantes'] / 2, 3))


#: ACAL1655 — les sigles admis dans un motif servi (jamais une majuscule
#: d'insistance) : un mot de trois lettres ou plus tout en majuscules qui n'est
#: pas dans cette liste fait échouer le test.
SIGLES_ADMIS = {'PVGIS', 'MPPT', 'LID', 'STC', 'IAM', 'NOCT', 'PVC', 'MAD', 'TVA', 'KWH'}


def _insistances(texte):
    import re
    return [m for m in re.findall(r'\b[A-ZÀ-Ý]{3,}\b', texte) if m not in SIGLES_ADMIS]


class MotifSansCourbeAcal1655Test(SimpleTestCase):
    """ACAL1655 (F5) — sans consommation, la carte dit quoi faire."""

    def test_acal1655_sans_consommation_une_phrase_courte_qui_dit_quoi_faire(self):
        serie = serie_de_test(heures=48)
        _suite, resultat = bloc.bloc_autoconsommation(serie, {})
        motif = resultat['motif_absence']
        self.assertEqual(
            motif,
            "L'autoconsommation n'est pas calculée : saisissez la "
            "consommation, ou relancez la simulation si elle l'est déjà.")
        self.assertEqual(_insistances(motif), [], motif)
        self.assertLessEqual(len(motif), 130, motif)


class MemeValeurDesDeuxCotesTest(SimpleTestCase):
    """ACAL2147 / ACAL2148 (D-ACAL-310, 311, 324) — vingt dossiers RÉSIDENTIELS fabriqués (de 4 à 60 panneaux,
    cinq puissances de module, un sur deux avec batterie) : chaque valeur que le calepinage publie et que le devis
    relit est la même des deux côtés, avec les VRAIS calculs (blocs du calepinage, contrat du productible, étude
    horaire, barème)."""

    MODULES_WC = (550, 585, 620, 710, 715)
    #: Écart admis : des sommes de valeurs rangées (0,15 kWh relevé sur l'énergie soutirée d'une année), et un taux
    #: rangé à quatre décimales.
    KWH, TAUX = 0.25, 0.0001

    def _dossier(self, rang):
        import math
        import random

        alea = random.Random(rang)
        nombre, watt = alea.randint(4, 60), self.MODULES_WC[rang % 5]
        kwc = nombre * watt / 1000
        serie = serie_de_test()
        rendement, jour_kwh = alea.uniform(1.0, 1.35), kwc * alea.uniform(1.5, 6.0)
        charge = []
        for point in serie['points']:
            heure, mois = point['heure'], point['mois']
            soleil = max(0.0, math.sin(math.pi * (heure - 6) / 13)) if 6 < heure < 19 else 0.0
            point['p_ac_kw'] = kwc * 0.55 * rendement * soleil * (1 - 0.25 * math.cos(math.pi * mois / 6))
            charge.append(jour_kwh * (1.8 if heure >= 18 else 0.75) / 24 * (1 + 0.2 * math.cos(math.pi * mois / 6)))
        contexte = {'consommation': {'import_intervalle': {'valeurs': charge, 'origine': 'SYNTHÉTIQUE'}},
                    bloc.CLE_RACCORDEMENT: {}}
        utile = round(kwc * alea.uniform(0.8, 2.0), 2) if rang % 2 else 0
        batterie = None
        if utile:
            from .test_calx188_batterie import specs_de_test
            contexte[bloc_bat.CLE_CONTEXTE] = {'strategie': 'autoconso', 'groupes': [
                {'groupe': 'BAT-1', 'specs': specs_de_test(capacite=utile, puissance=utile / 2)}]}
            serie, batterie = bloc_bat.bloc_batterie(serie, contexte)
        _suite, publie = bloc.bloc_autoconsommation(serie, contexte)
        mensuel = [sum(p['p_ac_kw'] for p in serie['points'] if p['mois'] == m) for m in range(1, 13)]
        production = {'total': {'kwc': round(kwc, 3), 'p50_kwh': round(sum(mensuel), 1), 'complete': True},
                      'mensuel': [{'mois': m, 'p50_kwh': round(v, 1)} for m, v in enumerate(mensuel, start=1)]}
        return {'nombre': nombre, 'watt': watt, 'kwc': kwc, 'utile': utile, 'production': production,
                'publie': publie, 'batterie': batterie}

    def _etude_du_devis(self, dossier):
        """Le bloc horaire que range un devis RÉSIDENTIEL de ces panneaux, par les fonctions du devis."""
        from types import SimpleNamespace

        from apps.calepinage.selectors_devis import contrat_depuis_servi
        from apps.ventes import courbes_journalieres, etude_horaire
        from apps.ventes.horaire import batterie_servie, bilan_sans_batterie, productible_pose
        from apps.ventes.quote_engine.lignes_classement import kwc_lu_des_panneaux

        ligne = SimpleNamespace(quantite=dossier['nombre'], produit=None,
                                designation='Panneau Jinko %dW' % dossier['watt'])
        kwc = kwc_lu_des_panneaux([ligne])
        self.assertEqual(kwc, round(dossier['production']['total']['kwc'], 2))
        servi = contrat_depuis_servi({'simule': True, 'production': dossier['production']},
                                     dossier['production']['total']['kwc'], tolerance_kwc_ratio=0.02)
        base, motif = productible_pose._base_au_kwc_du_devis(
            SimpleNamespace(mode_installation='residentiel'), servi, kwc)
        self.assertEqual(motif, '')
        etude = etude_horaire.calculer_etude_horaire(
            tranches=None, charges_fixes_mad=None, kwc=kwc, ville='Casablanca',
            conso_kwh_mensuelles=[m['consommation_kwh'] for m in dossier['publie']['par_mois']],
            occupation=courbes_journalieres.OCCUPATION_PRESENCE, batterie_kwh_utile=dossier['utile'] or None,
            base_production=base)
        if dossier['utile']:
            bilan, motif = batterie_servie.bilan_depuis_servi(
                dict(dossier['batterie']['total'], perime=False, autoconsommation=dossier['publie']),
                capacite_utile_kwh=dossier['utile'], mois_devis=etude['mois'])
            aligner, suffixe = batterie_servie.aligner_bloc, 'avec'
        else:
            bilan, motif = bilan_sans_batterie.bilan_sans_depuis_servi(
                dict(dossier['publie'], perime=False), mois_devis=etude['mois'])
            aligner, suffixe = bilan_sans_batterie.aligner_bloc_sans, 'sans'
        self.assertEqual(motif, '')
        aligne, motif = aligner(etude, bilan, tranches=None, charges_fixes_mad=None)
        self.assertEqual(motif, '')
        return aligne, bilan, suffixe

    def test_vingt_dossiers_chaque_valeur_est_la_meme_au_calepinage_et_au_devis(self):
        from apps.ventes.quote_engine import bareme

        for rang in range(20):
            dossier = self._dossier(rang)
            with self.subTest(rang=rang, panneaux=dossier['nombre'], watt=dossier['watt'], batterie=dossier['utile']):
                etude, bilan, suffixe = self._etude_du_devis(dossier)
                annuel, publie, energie = etude['annuel'], dossier['publie'], dossier['publie']['energie']
                kwh = {'production': (dossier['production']['total']['p50_kwh'], annuel['production_kwh']),
                       'consommation': (energie['consommation_kwh'], annuel['consommation_kwh']),
                       'autoconsommé': (energie['autoconsomme_kwh'], annuel['autoconsomme_%s_kwh' % suffixe]),
                       'injecté': (energie['export_reseau_kwh'], bilan['injection_kwh_an']),
                       'soutiré': (energie['import_reseau_kwh'], bilan['soutirage_kwh_an'])}
                for mois, ligne, rangee in zip(dossier['production']['mensuel'], publie['par_mois'], etude['mois']):
                    kwh['production du mois %d' % mois['mois']] = mois['p50_kwh'], rangee['production_kwh']
                    kwh['autoconsommé du mois %d' % mois['mois']] = (
                        ligne['autoconsomme_kwh'], rangee['autoconsomme_%s_kwh' % suffixe])
                taux = {'autoconsommation': (publie['taux_autoconsommation'], annuel['taux_autoconso_' + suffixe]),
                        'couverture': (publie['taux_couverture'], annuel['couverture_' + suffixe])}
                # Le calepinage ne publie aucun dirham : l'économie du devis est celle de SES énergies au barème.
                argent = {'économies': (sum(bareme.economie_deux_factures_mad(
                    m['consommation_kwh'], m['import_reseau_kwh'], jours=r['jours'], tranches=None,
                    charges_fixes_mad=None)['economie_mad'] for m, r in zip(publie['par_mois'], etude['mois'])),
                    annuel['economie_%s_mad' % suffixe])}
                for lus, admis in ((kwh, self.KWH), (taux, self.TAUX), (argent, 0.5)):
                    ecarts = {nom: (a, b) for nom, (a, b) in lus.items() if abs(a - b) > admis + 1e-9}
                    self.assertEqual(ecarts, {})
