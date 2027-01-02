"""TCH10 — récurrence pure : les 26 cas datés B1-B26 de reference/regles.md §2
(unittest pur, sans base, sans horloge ; fériés injectés 18/11/2026 et 01/01/2027).
"""
import unittest
from datetime import date, datetime, timedelta

from apps.taches.moteur.recurrence import (
    RegleRecurrencePure as Regle, est_routine, libelle_regle,
    n_ieme_jour_du_mois, premiere_occurrence, prochaine_occurrence)

FERIES = {date(2026, 11, 18), date(2027, 1, 1)}
LUN, MAR, MER, JEU, VEN, SAM, DIM = range(7)


def est_ouvre(d):
    """Lundi-vendredi hors fériés injectés."""
    return d.weekday() < 5 and d not in FERIES


def masque(*jours):
    return ''.join('1' if i in jours else '0' for i in range(7))


def suivante(regle, occurrence, fait):
    """Occurrence suivante quand `occurrence` est faite (ou sautée) le `fait`."""
    return prochaine_occurrence(
        regle, occurrence, fait, datetime(fait.year, fait.month, fait.day, 12, 0),
        est_ouvre)


class CasDatesCalendrierTests(unittest.TestCase):
    """B1-B13 et B18-B25 : mode calendrier."""

    def hebdo_lundi(self, **kw):
        return Regle('hebdo', date(2026, 11, 17), jours_semaine=masque(LUN), **kw)

    def test_B1_creation_hebdo_lundi(self):
        self.assertEqual(premiere_occurrence(self.hebdo_lundi()), date(2026, 11, 23))

    def test_B2_hebdo_fait_le_jour(self):
        self.assertEqual(
            suivante(self.hebdo_lundi(), date(2026, 11, 23), date(2026, 11, 23)),
            date(2026, 11, 30))

    def test_B3_hebdo_en_avance(self):
        self.assertEqual(
            suivante(self.hebdo_lundi(), date(2026, 11, 23), date(2026, 11, 21)),
            date(2026, 11, 30))

    def test_B4_hebdo_en_retard_sans_pile(self):
        self.assertEqual(
            suivante(self.hebdo_lundi(), date(2026, 11, 23), date(2026, 12, 2)),
            date(2026, 12, 7))

    def test_B5_hebdo_sautee(self):
        self.assertEqual(
            suivante(self.hebdo_lundi(), date(2026, 11, 23), date(2026, 11, 17)),
            date(2026, 11, 30))

    def test_B6_mensuel_31_creation(self):
        regle = Regle('mensuel', date(2026, 11, 17), jour_du_mois=31)
        self.assertEqual(premiere_occurrence(regle), date(2026, 11, 30))

    def test_B7_mensuel_31_janvier_vers_fevrier(self):
        regle = Regle('mensuel', date(2026, 11, 17), jour_du_mois=31)
        self.assertEqual(
            suivante(regle, date(2027, 1, 31), date(2027, 1, 31)), date(2027, 2, 28))

    def test_B8_mensuel_31_fevrier_vers_mars(self):
        regle = Regle('mensuel', date(2026, 11, 17), jour_du_mois=31)
        self.assertEqual(
            suivante(regle, date(2027, 2, 28), date(2027, 2, 28)), date(2027, 3, 31))

    def test_B9_chaque_fin_de_mois(self):
        regle = Regle('mensuel', date(2026, 11, 17), jour_du_mois=-1)
        self.assertEqual(
            suivante(regle, date(2026, 11, 30), date(2026, 11, 30)), date(2026, 12, 31))

    def test_B10_jours_ouvres_ferie_18_11(self):
        regle = Regle('jours_ouvres', date(2026, 11, 17))
        self.assertEqual(
            suivante(regle, date(2026, 11, 17), date(2026, 11, 17)), date(2026, 11, 19))

    def test_B11_jours_ouvres_vendredi_vers_lundi(self):
        regle = Regle('jours_ouvres', date(2026, 11, 17))
        self.assertEqual(
            suivante(regle, date(2026, 11, 20), date(2026, 11, 20)), date(2026, 11, 23))

    def test_B12_jours_ouvres_ferie_1_janvier(self):
        regle = Regle('jours_ouvres', date(2026, 11, 17))
        self.assertEqual(
            suivante(regle, date(2026, 12, 31), date(2026, 12, 31)), date(2027, 1, 4))

    def test_B26_jours_ouvres_tous_les_2(self):
        regle = Regle('jours_ouvres', date(2026, 11, 23), intervalle=2)
        occurrence = premiere_occurrence(regle)
        self.assertEqual(occurrence, date(2026, 11, 23))
        for attendu in (date(2026, 11, 25), date(2026, 11, 27), date(2026, 12, 1)):
            occurrence = suivante(regle, occurrence, occurrence)
            self.assertEqual(occurrence, attendu)

    def test_B13_quotidien_tous_les_2_jours(self):
        regle = Regle('quotidien', date(2026, 11, 17), intervalle=2)
        self.assertEqual(
            suivante(regle, date(2026, 11, 17), date(2026, 11, 18)), date(2026, 11, 19))

    def test_B18_hebdo_2_semaines_lun_jeu_creation(self):
        regle = Regle('hebdo', date(2026, 11, 17), intervalle=2,
                      jours_semaine=masque(LUN, JEU))
        self.assertEqual(premiere_occurrence(regle), date(2026, 11, 19))

    def test_B19_hebdo_2_semaines_jeudi_vers_lundi(self):
        regle = Regle('hebdo', date(2026, 11, 17), intervalle=2,
                      jours_semaine=masque(LUN, JEU))
        self.assertEqual(
            suivante(regle, date(2026, 11, 19), date(2026, 11, 19)), date(2026, 11, 30))

    def test_B20_hebdo_2_semaines_lundi_vers_jeudi(self):
        regle = Regle('hebdo', date(2026, 11, 17), intervalle=2,
                      jours_semaine=masque(LUN, JEU))
        self.assertEqual(
            suivante(regle, date(2026, 11, 30), date(2026, 11, 30)), date(2026, 12, 3))

    def test_B21_annuel_29_fevrier(self):
        regle = Regle('annuel', date(2028, 2, 29))
        self.assertEqual(
            suivante(regle, date(2028, 2, 29), date(2028, 2, 29)), date(2029, 2, 28))

    def test_B22_date_fin_serie_close(self):
        regle = self.hebdo_lundi(date_fin=date(2026, 11, 25))
        self.assertIsNone(suivante(regle, date(2026, 11, 23), date(2026, 11, 23)))

    def test_B23_premier_vendredi_du_mois_creation(self):
        regle = Regle('mensuel', date(2026, 11, 17), jours_semaine=masque(VEN),
                      rang_dans_mois=1)
        self.assertEqual(premiere_occurrence(regle), date(2026, 12, 4))

    def test_B24_premier_vendredi_ferie_ignore(self):
        regle = Regle('mensuel', date(2026, 11, 17), jours_semaine=masque(VEN),
                      rang_dans_mois=1)
        self.assertEqual(
            suivante(regle, date(2026, 12, 4), date(2026, 12, 4)), date(2027, 1, 1))

    def test_B25_dernier_vendredi_du_mois_creation(self):
        regle = Regle('mensuel', date(2026, 11, 17), jours_semaine=masque(VEN),
                      rang_dans_mois=-1)
        self.assertEqual(premiere_occurrence(regle), date(2026, 11, 27))


class CasDatesApresFaitTests(unittest.TestCase):
    """B14-B17 : mode après avoir fait."""

    def apres_fait(self, frequence, intervalle, **kw):
        return Regle(frequence, date(2026, 11, 17), intervalle=intervalle,
                     mode='apres_fait', **kw)

    def test_B14_quotidien_3_jours(self):
        regle = self.apres_fait('quotidien', 3)
        self.assertEqual(
            suivante(regle, None, date(2026, 11, 20)), date(2026, 11, 23))

    def test_B15_mensuel_3_mois(self):
        regle = self.apres_fait('mensuel', 3)
        self.assertEqual(
            suivante(regle, None, date(2027, 1, 20)), date(2027, 4, 20))

    def test_B16_mensuel_1_mois_borne_a_fin_de_mois(self):
        regle = self.apres_fait('mensuel', 1)
        self.assertEqual(
            suivante(regle, None, date(2027, 1, 31)), date(2027, 2, 28))

    def test_B17_2_jours_ouvres(self):
        regle = self.apres_fait('jours_ouvres', 2)
        self.assertEqual(
            suivante(regle, None, date(2026, 11, 17)), date(2026, 11, 20))


class ComplementsTests(unittest.TestCase):
    """Garde-fous hors table : le moteur reste pur et déterministe."""

    def test_le_decalage_mensuel_apres_fait_s_enchaine(self):
        regle = Regle('mensuel', date(2026, 11, 17), intervalle=1, mode='apres_fait')
        premier = suivante(regle, None, date(2027, 1, 31))
        self.assertEqual(premier, date(2027, 2, 28))
        self.assertEqual(suivante(regle, None, premier), date(2027, 3, 28))

    def test_premiere_occurrence_apres_fait_est_la_date_de_debut(self):
        regle = Regle('mensuel', date(2026, 11, 17), intervalle=3, mode='apres_fait')
        self.assertEqual(premiere_occurrence(regle), date(2026, 11, 17))

    def test_regle_arretee_ne_donne_plus_rien(self):
        regle = Regle('quotidien', date(2026, 11, 17), actif=False)
        self.assertIsNone(suivante(regle, date(2026, 11, 17), date(2026, 11, 17)))

    def test_hebdo_apres_fait_masque_a_partir_de_fait_plus_7n_moins_6(self):
        regle = Regle('hebdo', date(2026, 11, 17), jours_semaine=masque(LUN),
                      mode='apres_fait')
        # fait mar 17/11 : premier lundi >= 18/11 = 23/11
        self.assertEqual(
            suivante(regle, None, date(2026, 11, 17)), date(2026, 11, 23))

    def test_n_ieme_jour_du_mois(self):
        self.assertEqual(n_ieme_jour_du_mois(2026, 11, VEN, 1), date(2026, 11, 6))
        self.assertEqual(n_ieme_jour_du_mois(2026, 11, VEN, 4), date(2026, 11, 27))
        self.assertEqual(n_ieme_jour_du_mois(2026, 11, VEN, -1), date(2026, 11, 27))
        self.assertEqual(n_ieme_jour_du_mois(2026, 11, LUN, -1), date(2026, 11, 30))

    def test_annuel_retour_au_29_fevrier_en_annee_bissextile(self):
        regle = Regle('annuel', date(2028, 2, 29))
        self.assertEqual(
            suivante(regle, date(2031, 2, 28), date(2031, 2, 28)), date(2032, 2, 29))

    def test_est_routine(self):
        self.assertTrue(est_routine(Regle('quotidien', date(2026, 11, 17))))
        self.assertTrue(est_routine(Regle('jours_ouvres', date(2026, 11, 17))))
        self.assertFalse(est_routine(Regle('quotidien', date(2026, 11, 17), intervalle=2)))
        self.assertFalse(est_routine(Regle('hebdo', date(2026, 11, 17))))

    def test_libelles(self):
        d = date(2026, 11, 17)
        cas = [
            (Regle('quotidien', d), 'chaque jour'),
            (Regle('quotidien', d, intervalle=2), 'tous les 2 jours'),
            (Regle('jours_ouvres', d), 'chaque jour travaillé'),
            (Regle('hebdo', d, jours_semaine=masque(LUN)), 'chaque lundi'),
            (Regle('hebdo', d, jours_semaine=masque(LUN, JEU)), 'chaque lundi et jeudi'),
            (Regle('hebdo', d, intervalle=2, jours_semaine=masque(LUN)),
             'toutes les 2 semaines le lundi'),
            (Regle('mensuel', d, jour_du_mois=5), 'chaque mois le 5'),
            (Regle('mensuel', d, jour_du_mois=-1), 'chaque fin de mois'),
            (Regle('mensuel', d, jours_semaine=masque(VEN), rang_dans_mois=1),
             'chaque premier vendredi du mois'),
            (Regle('mensuel', d, jours_semaine=masque(VEN), rang_dans_mois=-1),
             'chaque dernier vendredi du mois'),
            (Regle('mensuel', d, intervalle=3), 'tous les 3 mois'),
            (Regle('annuel', date(2026, 3, 5)), 'chaque année le 05/03'),
            (Regle('quotidien', d, intervalle=3, mode='apres_fait'),
             'tous les 3 jours après fait'),
            (Regle('hebdo', d, jours_semaine=masque(LUN), date_fin=date(2026, 12, 31)),
             "chaque lundi jusqu'au 31/12/2026"),
            (Regle('hebdo', d, jours_semaine=masque(LUN), fin_apres=5), 'chaque lundi, 5 fois'),
        ]
        for regle, attendu in cas:
            with self.subTest(attendu=attendu):
                self.assertEqual(libelle_regle(regle), attendu)


def jours_de(debut, combien=1200):
    return [debut + timedelta(days=i) for i in range(combien)]


def serie(regle, combien):
    """Les `combien` premières dates, chacune faite le jour même."""
    dates = [premiere_occurrence(regle, est_ouvre)]
    while len(dates) < combien and dates[-1] is not None:
        dates.append(suivante(regle, dates[-1], dates[-1]))
    return [d for d in dates if d is not None]


class ChaqueRegleContreLeCalendrierTests(unittest.TestCase):
    """Chaque règle déroulée, contre une lecture INDÉPENDANTE du calendrier (jour par jour, sans le moteur)."""

    DEBUT = date(2026, 11, 17)  # un mardi

    def verifier(self, regle, tombe, combien=25):
        attendues = [d for d in jours_de(regle.date_debut) if tombe(d)][:combien]
        obtenues = serie(regle, combien)[:len(attendues)]
        self.assertGreater(len(attendues), 5)
        self.assertEqual(obtenues, attendues)

    def test_chaque_jour_feries_compris(self):
        self.verifier(Regle('quotidien', self.DEBUT), lambda d: True, 60)

    def test_tous_les_n_jours(self):
        for n in (2, 3, 10):
            with self.subTest(n=n):
                self.verifier(Regle('quotidien', self.DEBUT, intervalle=n),
                              lambda d, n=n: (d - self.DEBUT).days % n == 0)

    def test_chaque_jour_travaille_saute_week_ends_et_feries(self):
        self.verifier(Regle('jours_ouvres', self.DEBUT), lambda d: d.weekday() < 5 and d not in FERIES, 60)

    def test_des_jours_choisis_de_la_semaine(self):
        for jours in ((LUN,), (LUN, JEU), (MAR, VEN, SAM), tuple(range(7))):
            with self.subTest(jours=jours):
                self.verifier(Regle('hebdo', self.DEBUT, jours_semaine=masque(*jours)),
                              lambda d, jours=jours: d.weekday() in jours, 40)

    def test_une_semaine_sur_deux_ou_trois_des_jours_choisis(self):
        lundi = date(2026, 11, 16)
        for n in (2, 3):
            with self.subTest(n=n):
                self.verifier(Regle('hebdo', self.DEBUT, intervalle=n, jours_semaine=masque(LUN, JEU)),
                              lambda d, n=n: d.weekday() in (LUN, JEU) and (d - lundi).days // 7 % n == 0)

    def test_chaque_mois_a_une_date(self):
        for quantieme in (1, 15, 29, 30, 31):
            with self.subTest(quantieme=quantieme):
                self.verifier(
                    Regle('mensuel', self.DEBUT, jour_du_mois=quantieme),
                    lambda d, q=quantieme: d.day == q or (d.day < q and (d + timedelta(days=1)).day == 1))

    def test_chaque_fin_de_mois(self):
        self.verifier(Regle('mensuel', self.DEBUT, jour_du_mois=-1), lambda d: (d + timedelta(days=1)).day == 1)

    def test_chaque_mois_a_un_jour_de_semaine(self):
        for rang in (1, 2, 3, 4):
            for jour in (LUN, VEN, DIM):
                with self.subTest(rang=rang, jour=jour):
                    self.verifier(Regle('mensuel', self.DEBUT, jours_semaine=masque(jour), rang_dans_mois=rang),
                                  lambda d, r=rang, j=jour: d.weekday() == j and (d.day - 1) // 7 == r - 1)

    def test_chaque_mois_le_dernier_jour_de_semaine(self):
        for jour in range(7):
            with self.subTest(jour=jour):
                self.verifier(Regle('mensuel', self.DEBUT, jours_semaine=masque(jour), rang_dans_mois=-1),
                              lambda d, j=jour: d.weekday() == j and (d + timedelta(days=7)).month != d.month)

    def test_tous_les_trois_mois(self):
        self.verifier(Regle('mensuel', self.DEBUT, intervalle=3, jour_du_mois=17),
                      lambda d: d.day == 17 and d.month in (2, 5, 8, 11))

    def test_chaque_annee(self):
        self.assertEqual(serie(Regle('annuel', self.DEBUT), 4), [date(a, 11, 17) for a in range(2026, 2030)])

    def test_un_ferie_ne_deplace_que_les_jours_travailles(self):
        # mercredi 18/11/2026 est férié : « chaque mercredi » et « chaque mois le 18 » y tombent quand même
        for regle in (Regle('hebdo', self.DEBUT, jours_semaine=masque(MER)),
                      Regle('mensuel', self.DEBUT, jour_du_mois=18), Regle('quotidien', date(2026, 11, 18))):
            with self.subTest(frequence=regle.frequence):
                self.assertEqual(premiere_occurrence(regle, est_ouvre), date(2026, 11, 18))
        self.assertEqual(premiere_occurrence(Regle('jours_ouvres', date(2026, 11, 18)), est_ouvre),
                         date(2026, 11, 19))

    def test_la_serie_s_arrete_a_sa_date_de_fin_comprise(self):
        regles = {
            'quotidien': Regle('quotidien', self.DEBUT, date_fin=date(2026, 11, 20)),
            'jours_ouvres': Regle('jours_ouvres', self.DEBUT, date_fin=date(2026, 11, 20)),
            'hebdo': Regle('hebdo', self.DEBUT, jours_semaine=masque(MAR, VEN), date_fin=date(2026, 11, 27)),
            'mensuel': Regle('mensuel', self.DEBUT, jour_du_mois=17, date_fin=date(2027, 1, 17)),
            'annuel': Regle('annuel', self.DEBUT, date_fin=date(2027, 11, 16)),
        }
        attendues = {
            'quotidien': [date(2026, 11, j) for j in (17, 18, 19, 20)],
            'jours_ouvres': [date(2026, 11, j) for j in (17, 19, 20)],
            'hebdo': [date(2026, 11, j) for j in (17, 20, 24, 27)],
            'mensuel': [date(2026, 11, 17), date(2026, 12, 17), date(2027, 1, 17)],
            'annuel': [self.DEBUT],
        }
        self.assertEqual({nom: serie(r, 50) for nom, r in regles.items()}, attendues)


if __name__ == '__main__':
    unittest.main()
