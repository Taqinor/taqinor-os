"""Profils PVGIS journaliers — chaîne de résolution, décalage horaire, épingles.

Les valeurs ÉPINGLÉES ici viennent des relevés PVGIS 5.3 du 21/08/2026 (13
villes marocaines) et du 31/08/2026 (19 villes de plus, mêmes appels), aux URLs
citées dans ``apps/parametres/pvgis_profils.py`` ::

    https://re.jrc.ec.europa.eu/api/v5_3/PVcalc?lat={lat}&lon={lon}
        &peakpower=1&loss=14&pvtechchoice=crystSi&outputformat=json
        &angle=30&aspect=0&mountingplace=free
    https://re.jrc.ec.europa.eu/api/v5_3/DRcalc?lat={lat}&lon={lon}
        &month={1|4|7}&angle=30&aspect=0&global=1&outputformat=json

Fondateur 03/12/2026 — l'inclinaison SUPPOSÉE passe à 20° : les tables
COURANTES sont le relevé du 03/12/2026 à ``angle=20`` (``pvgis_reference_20``),
celles à 30° restent sous leur nom explicite (``*_30``) pour les devis envoyés
avant la coupure. Les épingles ci-dessous disent laquelle elles lisent.

AUCUN test ne touche le réseau : le seul point de sortie
(``_appel_pvgis``) est mocké partout où le chemin « live » est exercé.
"""
from datetime import date, datetime, timezone
from unittest import mock

from django.core.cache import cache as django_cache
from django.test import SimpleTestCase

from apps.parametres import pvgis_profils as pp


def _payload_drcalc(pic_heure_utc=11):
    """Réponse DRcalc factice : profil 24 h avec un pic à l'heure demandée."""
    profil = []
    for h in range(24):
        gi = 0.0
        if 6 <= h <= 18:
            gi = max(0.0, 1000.0 - abs(h - pic_heure_utc) * 120.0)
        profil.append({'month': 1, 'time': '%02d:00' % h, 'G(i)': gi})
    return {'outputs': {'daily_profile': profil}}


def _payload_pvcalc(valeurs):
    return {'outputs': {'monthly': {
        'fixed': [{'month': i + 1, 'E_m': v} for i, v in enumerate(valeurs)]}}}


#: DRcalc à 30° plein sud au point de la courbe « casa_atlantique » (33.573,
#: -7.59), mois 1/4/7, relevé le 03/12/2026 (parts du jour, UTC) — la propriété
#: « live au point de la table = table » (PlanSupposeTests).
FORMES_30_CASABLANCA_RELEVEES = {
    1: [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.02697, 0.07236, 0.11149, 0.13953,
        0.15099, 0.14741, 0.13606, 0.11071, 0.0762, 0.02828, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
    4: [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.00077, 0.01909, 0.04833, 0.07737, 0.10345, 0.12397,
        0.1358, 0.1348, 0.1243, 0.10388, 0.07439, 0.04183, 0.01202, 0.0, 0.0, 0.0, 0.0, 0.0],
    7: [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.00453, 0.02018, 0.046, 0.07537, 0.10125, 0.1215,
        0.13258, 0.13205, 0.12176, 0.10275, 0.07513, 0.045, 0.0183, 0.0036, 0.0, 0.0, 0.0, 0.0],
}


class TableReferenceTests(SimpleTestCase):
    """Intégrité du jeu de données committé (32 villes → 10 courbes)."""

    def test_trente_deux_villes_dix_courbes(self):
        for productibles, courbes in pp.TABLES_PAR_ANGLE.values():
            self.assertEqual(len(productibles), 32)
            self.assertEqual(len(courbes), 10)
        # Les deux plans portent EXACTEMENT les mêmes villes, groupes, points.
        self.assertEqual(set(pp.PRODUCTIBLE_MENSUEL_VILLE), set(pp.PRODUCTIBLE_MENSUEL_VILLE_30))
        self.assertEqual(set(pp.COURBES_REFERENCE), set(pp.COURBES_REFERENCE_30))
        for ville, entree in pp.PRODUCTIBLE_MENSUEL_VILLE.items():
            ancienne = pp.PRODUCTIBLE_MENSUEL_VILLE_30[ville]
            self.assertEqual((entree['courbe'], entree['lat'], entree['lon']),
                             (ancienne['courbe'], ancienne['lat'], ancienne['lon']), ville)

    def test_chaque_ville_pointe_sur_une_courbe_existante(self):
        for productibles, courbes in pp.TABLES_PAR_ANGLE.values():
            for ville, entree in productibles.items():
                self.assertIn(entree['courbe'], courbes, ville)
                self.assertEqual(len(entree['e_m']), 12, ville)
                self.assertTrue(all(v > 0 for v in entree['e_m']), ville)

    def test_somme_des_e_m_egale_le_e_y_pvgis(self):
        # Cohérence interne de la réponse PVcalc : les 12 E_m somment au E_y.
        for productibles, _courbes in pp.TABLES_PAR_ANGLE.values():
            for ville, entree in productibles.items():
                self.assertAlmostEqual(
                    sum(entree['e_m']), entree['e_y'], delta=1.0, msg=ville)

    def test_chaque_courbe_a_24_valeurs_par_saison(self):
        for _productibles, courbes in pp.TABLES_PAR_ANGLE.values():
            for cle, courbe in courbes.items():
                for saison in ('jan', 'avr', 'juil'):
                    self.assertEqual(len(courbe[saison]), 24, (cle, saison))
                    self.assertAlmostEqual(sum(courbe[saison]), 1.0, delta=0.005)

    def test_epingle_pic_janvier_casablanca(self):
        """ÉPINGLE PVGIS : part de l'énergie du jour à l'heure de pointe.

        DRcalc Casablanca (33.573, -7.59), mois 1 : le pic est à 12 h UTC et
        vaut 0,151 du total journalier à 30°, 0,153 à 20° (relevé du
        03/12/2026). Toute dérive de plus de 0,002 signale une donnée
        retouchée à la main.
        """
        for courbes, pic in ((pp.COURBES_REFERENCE_30, 0.151), (pp.COURBES_REFERENCE, 0.153)):
            forme = courbes['casa_atlantique']['jan']
            self.assertEqual(forme.index(max(forme)), 12)
            self.assertAlmostEqual(max(forme), pic, delta=0.002)

    def test_epingle_ordre_des_productibles_annuels(self):
        """ÉPINGLE PVGIS : classement E_y (PVcalc, 21/08 + 31/08/2026)."""
        attendu = [
            'dakhla', 'laayoune', 'ouarzazate', 'guelmim', 'errachidia',
            'tiznit', 'essaouira', 'agadir', 'safi', 'taroudant', 'tan tan',
            'el jadida', 'khouribga', 'marrakech', 'settat', 'taza',
            'casablanca', 'bouskoura', 'mohammedia', 'bouznika', 'oujda',
            'rabat', 'ifrane', 'fes', 'kenitra', 'meknes', 'larache',
            'tanger', 'beni mellal', 'al hoceima', 'nador', 'tetouan',
        ]
        obtenu = sorted(pp.PRODUCTIBLE_MENSUEL_VILLE_30,
                        key=lambda v: -pp.PRODUCTIBLE_MENSUEL_VILLE_30[v]['e_y'])
        self.assertEqual(obtenu, attendu)
        # Les deux extrêmes, verbatim des relevés (max Dakhla, min Tétouan) :
        # à 30° (21/08 + 31/08/2026) puis à 20° (03/12/2026).
        self.assertAlmostEqual(
            pp.PRODUCTIBLE_MENSUEL_VILLE_30['dakhla']['e_y'], 1927.71, places=2)
        self.assertAlmostEqual(
            pp.PRODUCTIBLE_MENSUEL_VILLE_30['tetouan']['e_y'], 1585.89, places=2)
        self.assertAlmostEqual(
            pp.PRODUCTIBLE_MENSUEL_VILLE['dakhla']['e_y'], 1929.96, places=2)
        self.assertAlmostEqual(
            pp.PRODUCTIBLE_MENSUEL_VILLE['tetouan']['e_y'], 1560.05, places=2)

    def test_epingle_casablanca_a_20_et_30_degres(self):
        """ÉPINGLE PVGIS (fondateur 03/12/2026) : Casablanca, PVcalc verbatim.
        À 20° l'hiver baisse et l'été monte (plan plus plat), l'année −1,7 %."""
        vingt = pp.PRODUCTIBLE_MENSUEL_VILLE['casablanca']
        trente = pp.PRODUCTIBLE_MENSUEL_VILLE_30['casablanca']
        self.assertEqual((vingt['e_y'], vingt['e_m'][0], vingt['e_m'][6]), (1689.97, 111.44, 173.48))
        self.assertEqual((trente['e_y'], trente['e_m'][0], trente['e_m'][6]), (1719.14, 123.73, 165.63))
        self.assertLess(vingt['e_m'][11], trente['e_m'][11])  # décembre
        self.assertGreater(vingt['e_m'][5], trente['e_m'][5])  # juin

    def test_saisons_couvrent_les_douze_mois_une_seule_fois(self):
        vus = []
        for saison in pp.SAISONS:
            vus.extend(pp.MOIS_PAR_SAISON[saison])
        self.assertEqual(sorted(vus), list(range(1, 13)))


class NormalisationVilleTests(SimpleTestCase):
    def test_accents_casse_et_espaces(self):
        for ecriture in ('Laâyoune', 'LAAYOUNE', '  laayoune  ', 'Layoune'):
            self.assertEqual(pp.cle_ville(ecriture), 'laayoune', ecriture)
        self.assertEqual(pp.cle_ville('El Jadida'), 'el jadida')
        self.assertEqual(pp.cle_ville('Fès'), 'fes')
        self.assertEqual(pp.cle_ville('Marrakesh'), 'marrakech')

    def test_ville_inconnue_reste_inconnue(self):
        # cle_ville reste TABLE SEULEMENT : Chefchaouen (gazetier, pas table)
        # et Tombouctou (hors Maroc) n'y sont pas — la résolution douce des
        # villes du gazetier vit dans productible_mensuel/profil_production.
        for inconnue in ('Tombouctou', 'Chefchaouen', '', None, '   '):
            self.assertIsNone(pp.cle_ville(inconnue), repr(inconnue))
            self.assertFalse(pp.ville_connue(inconnue))

    def test_villes_du_31_aout_sont_dans_la_table(self):
        # Bouznika = LA ville de l'incident du 31/08/2026 (devis auto refusé
        # alors que Rabat passait) : désormais une ville de table à part
        # entière, avec ses propres données PVGIS.
        self.assertEqual(pp.cle_ville('Bouznika'), 'bouznika')
        self.assertEqual(pp.cle_ville('Ifrane'), 'ifrane')
        # Tiret/espace : même clé (« Tan-Tan » = « Tan Tan »).
        self.assertEqual(pp.cle_ville('Tan-Tan'), 'tan tan')
        self.assertEqual(pp.cle_ville('TAN TAN'), 'tan tan')

    def test_repli_tolerant_texte_libre_avec_ville_connue(self):
        """L-QA1 FIX2 — le tunnel web range du texte libre dans Lead.ville
        (cas réel : « Hay Riad, Rabat ») : le repli trouve la ville CONNUE en
        mot entier dans le texte, GPS/égalité stricte restant prioritaires."""
        self.assertEqual(pp.cle_ville('Hay Riad, Rabat'), 'rabat')
        self.assertEqual(pp.cle_ville('Quartier Anfa, Casablanca'), 'casablanca')
        # Alias orthographique DANS le texte libre (pas seulement en exact).
        self.assertEqual(pp.cle_ville('Centre ville, Fez'), 'fes')

    def test_repli_tolerant_prefere_le_nom_multi_mots(self):
        # 'jadida' seul n'est pas une clé — seule la séquence 'el jadida'
        # doit matcher, jamais un mot isolé qui la chevaucherait.
        self.assertEqual(pp.cle_ville('Route de El Jadida'), 'el jadida')

    def test_repli_tolerant_sans_aucune_ville_connue_reste_none(self):
        # Un texte libre SANS ville de table reste None pour cle_ville —
        # jamais une ville voisine devinée à CE niveau (le gazetier, lui,
        # est exercé dans ChaineResolutionTests).
        self.assertIsNone(pp.cle_ville('Quartier Riad, Tombouctou'))
        self.assertIsNone(pp.cle_ville('Chefchaouen medina'))

    def test_orthographes_courantes_et_noms_arabes_des_villes_de_la_table(self):
        """APAR92 (D-ACAL-95, fondateur 23/11/2026) — les écritures relevées
        en production le 23/11 (« casa », « casablaca », « caaza », « kech »,
        noms en arabe) désignent des villes DE LA TABLE : reconnues. Le reste
        (pays, ville hors table, quartier rattachable à plusieurs communes)
        reste refusé — « Manque : ville »."""
        reconnues = {
            'casa': 'casablanca', 'CASA': 'casablanca', 'casablaca': 'casablanca',
            'caaza': 'casablanca', 'Aïn Sbaa': 'casablanca', 'kech': 'marrakech',
            'فاس': 'fes', 'طنجة': 'tanger', 'الدار البيضاء': 'casablanca',
            'أكادير': 'agadir', 'إفران': 'ifrane', 'آسفي': 'safi', 'مراكش': 'marrakech',
        }
        for ecriture, cle in reconnues.items():
            self.assertEqual(pp.cle_ville(ecriture), cle, ecriture)
            self.assertEqual(pp.productible_mensuel(ville=ecriture)[1], 'pvgis_ville:%s' % cle)
        for refusee in ('maroc', 'Maroc', 'harhoura', 'سيدي بنور', 'Paris', 'casanova'):
            self.assertIsNone(pp.cle_ville(refusee), refusee)
        # La table d'orthographes ne mène qu'à des villes DÉJÀ dans la table :
        # aucune ville nouvelle n'y entre.
        for ecriture, cle in pp._ORTHOGRAPHES.items():
            self.assertIn(cle, pp.PRODUCTIBLE_MENSUEL_VILLE, ecriture)

    def test_une_ville_de_la_table_passe_avant_une_orthographe_toleree(self):
        """APAR92 — deux candidats de même longueur dans la même saisie : la
        ville DE LA TABLE gagne sur l'orthographe tolérée, puis l'ordre
        alphabétique tranche — jamais l'ordre d'un ensemble, qui change d'un
        processus à l'autre (« Mohammedia, Casa » rendait Casablanca une fois
        sur deux). Le comportement d'avant APAR92 est gardé."""
        attendues = {
            'Mohammedia, Casa': 'mohammedia', 'Casa - Mohammedia': 'mohammedia',
            'Bouskoura casa': 'bouskoura', 'Casa route de Marrakech': 'marrakech',
            'kech ou casa': 'casablanca',
        }
        for ecriture, cle in attendues.items():
            self.assertEqual(pp.cle_ville(ecriture), cle, ecriture)
        # L'ordre des candidats est TOTAL : la clé de tri ne laisse aucune égalité.
        candidats = set(pp.PRODUCTIBLE_MENSUEL_VILLE) | set(pp._ORTHOGRAPHES)
        cles = [(-len(c.split()), c in pp._ORTHOGRAPHES, c) for c in candidats]
        self.assertEqual(len(set(cles)), len(cles))

    def test_relecture_m1_adresse_libre_une_seule_ville_sinon_rien(self):
        """Relecture m1 — d'une ADRESSE, une ville n'est prise que si elle
        est la SEULE nommée : « Route d'El Jadida, Casablanca » en nomme deux
        (le repli tolérant y lisait El Jadida) ; la ville du lead, elle, garde
        la résolution tolérante."""
        self.assertIsNone(pp.ancre_de_reference_adresse("Route d'El Jadida, Casablanca"))
        self.assertEqual(pp.ancre_de_reference_adresse('12 rue des Fleurs, Casablanca')['cle'],
                         'casablanca')
        self.assertEqual(pp.ancre_de_reference_adresse('Aïn Sbaa, Casablanca')['cle'],
                         'casablanca', 'deux écritures d’UNE ville comptent pour une')
        for sans_ville in ('12 rue des Fleurs', '', None):
            self.assertIsNone(pp.ancre_de_reference_adresse(sans_ville), sans_ville)
        self.assertEqual(pp.cle_ville("Route d'El Jadida, Casablanca"), 'el jadida')


class DecalageHoraireTests(SimpleTestCase):
    """Le décalage est DÉRIVÉ de la base de fuseaux, jamais figé à « +1 ».

    Ce bloc affirmait « le pic passe de 12 h à 13 h ». C'était « 12 h UTC + 1 »,
    et le « + 1 » a cessé d'être vrai le 20/09/2026 : décret n° 2.26.530 relatif
    à l'heure légale (Bulletin officiel n° 7521 du 29/06/2026), qui abroge le
    décret 2.18.855 de 2018 — le Maroc est à UTC+0 toute l'année, sans bascule
    saisonnière ni Ramadan. Les attendus se calculent donc depuis
    ``decalage_maroc_h``, exactement comme le code servi.
    """

    def test_le_decalage_du_jour_deplace_le_pic_d_autant(self):
        forme_utc = pp.COURBES_REFERENCE['casa_atlantique']['jan']
        self.assertEqual(forme_utc.index(max(forme_utc)), 12)
        locale = pp.vers_heure_locale(forme_utc)
        self.assertEqual(locale.index(max(locale)),
                         (12 + pp.decalage_maroc_h()) % 24)
        self.assertAlmostEqual(sum(locale), sum(forme_utc), places=6)

    def test_le_21_09_2026_le_decalage_marocain_est_zero(self):
        """Le fait, épinglé : le lendemain de la bascule, le Maroc est à UTC+0.
        Ce test ÉCHOUE sur une base de fuseaux antérieure à tzdata 2026c — c'est
        exactement ce qu'il garde (cf. ``core/checks_tz.py`` et le pin
        ``tzdata==2026.4`` des requirements)."""
        self.assertEqual(pp.decalage_maroc_h(date(2026, 9, 21)), 0)
        self.assertEqual(
            pp.decalage_maroc_h(
                datetime(2026, 9, 21, 12, tzinfo=timezone.utc)), 0)
        # …et la forme locale est alors la forme BRUTE.
        forme_utc = pp.COURBES_REFERENCE['casa_atlantique']['jan']
        self.assertEqual(pp.vers_heure_locale(forme_utc, 0), list(forme_utc))

    def test_la_veille_de_la_bascule_le_decalage_etait_encore_un(self):
        """Contrôle POSITIF : la base connaît la BASCULE, elle ne rend pas « 0 »
        partout. 19/09/2026 = dernier jour à UTC+1."""
        self.assertEqual(pp.decalage_maroc_h(date(2026, 9, 19)), 1)

    def test_plus_aucune_bascule_saisonniere_ni_ramadan_ensuite(self):
        for jour in (date(2027, 3, 1), date(2027, 7, 1), date(2028, 2, 11)):
            with self.subTest(jour=jour):
                self.assertEqual(pp.decalage_maroc_h(jour), 0)

    def test_un_decalage_explicite_reste_accepte(self):
        forme_utc = pp.COURBES_REFERENCE['casa_atlantique']['jan']
        self.assertEqual(pp.vers_heure_locale(forme_utc, 0), list(forme_utc))
        self.assertEqual(
            pp.vers_heure_locale(forme_utc, 1).index(
                max(pp.vers_heure_locale(forme_utc, 1))), 13)

    def test_un_type_inattendu_est_refuse_plutot_que_devine(self):
        with self.assertRaises(TypeError):
            pp.decalage_maroc_h('lundi')

    def test_forme_invalide_renvoie_none(self):
        self.assertIsNone(pp.vers_heure_locale(None))
        self.assertIsNone(pp.vers_heure_locale([0.5, 0.5]))


class MoyenneJournaliereTests(SimpleTestCase):
    def test_moyenne_des_quotidiens_pas_le_quotidien_des_moyennes(self):
        # 31 kWh en janvier (31 j) = 1,0/j ; 28 en février (28 j) = 1,0/j ;
        # 62 en décembre (31 j) = 2,0/j → moyenne d'hiver = 4/3.
        mensuel = [31.0, 28.0] + [0.0] * 9 + [62.0]
        self.assertAlmostEqual(
            pp.moyenne_journaliere_saison(mensuel, 'hiver'), 4.0 / 3.0, places=6)

    def test_serie_absente_ou_nulle_renvoie_none(self):
        self.assertIsNone(pp.moyenne_journaliere_saison([], 'hiver'))
        self.assertIsNone(pp.moyenne_journaliere_saison([1.0] * 11, 'hiver'))
        self.assertIsNone(pp.moyenne_journaliere_saison([0.0] * 12, 'hiver'))
        self.assertIsNone(pp.moyenne_journaliere_saison([1.0] * 12, 'automne'))


class ChaineResolutionTests(SimpleTestCase):
    """(a) coordonnées → live, (b) ville → référence, (c) inconnue → absent."""

    def setUp(self):
        django_cache.clear()

    def test_b_ville_connue_sert_la_courbe_de_reference(self):
        with mock.patch.object(pp, '_appel_pvgis') as reseau:
            resolu = pp.profil_production_journalier(
                saison='hiver', ville='Casablanca')
        reseau.assert_not_called()  # aucun appel réseau sans coordonnées
        forme, source = resolu
        self.assertEqual(source, 'pvgis_ville:casablanca')
        self.assertEqual(len(forme), 24)
        self.assertAlmostEqual(sum(forme), 1.0, places=4)
        self.assertEqual(forme.index(max(forme)), 12)  # stockée en UTC

    def test_b_villes_du_meme_groupe_partagent_la_courbe(self):
        casa = pp.profil_production_journalier(saison='ete', ville='Casablanca')
        rabat = pp.profil_production_journalier(saison='ete', ville='Rabat')
        self.assertEqual(casa, rabat)
        # Mais PAS le productible : le niveau reste par ville.
        self.assertNotEqual(
            pp.productible_mensuel(ville='Casablanca')[0],
            pp.productible_mensuel(ville='Rabat')[0])

    def test_c_ville_inconnue_sans_coordonnees_renvoie_none(self):
        # Hors table ET hors gazetier (Tombouctou n'est pas au Maroc) :
        # l'omission historique tient — jamais un chiffre inventé.
        self.assertIsNone(pp.profil_production_journalier(
            saison='hiver', ville='Tombouctou'))
        self.assertIsNone(pp.profil_production_journalier(saison='hiver'))
        self.assertIsNone(pp.productible_mensuel(ville='Tombouctou'))
        self.assertIsNone(pp.productible_mensuel())

    def test_c_ville_du_gazetier_sert_l_ancre_la_plus_proche(self):
        """Fondateur 31/08/2026 — une ville marocaine HORS table (Skhirat)
        n'est plus omise : le gazetier GeoNames donne sa position et la
        chaîne sert la table PVGIS de l'ancre la plus proche (Bouznika,
        ~14 km), la source nommant l'ancre et la distance. Aucun réseau."""
        with mock.patch.object(pp, '_appel_pvgis') as reseau:
            valeurs, source = pp.productible_mensuel(ville='Skhirat')
            forme, source_forme = pp.profil_production_journalier(
                saison='hiver', ville='Skhirat')
        reseau.assert_not_called()
        self.assertEqual(
            valeurs, pp.PRODUCTIBLE_MENSUEL_VILLE['bouznika']['e_m'])
        self.assertTrue(source.startswith('pvgis_ville_proche:bouznika~'),
                        source)
        self.assertTrue(source.endswith('km'), source)
        # La forme vient du groupe de l'ancre (casa_atlantique → Casablanca).
        self.assertEqual(source_forme, 'pvgis_ville_proche:casablanca')
        self.assertEqual(len(forme), 24)
        self.assertAlmostEqual(sum(forme), 1.0, places=4)

    def test_c_texte_libre_du_gazetier_resolu_aussi(self):
        # Le tunnel range du texte libre dans Lead.ville : une ville du
        # gazetier nichée dans le texte est trouvée en mot entier.
        resolu = pp.productible_mensuel(ville='Centre ville, Chefchaouen')
        self.assertIsNotNone(resolu)
        self.assertTrue(
            resolu[1].startswith('pvgis_ville_proche:'), resolu[1])

    def test_saison_inconnue_renvoie_none(self):
        self.assertIsNone(pp.profil_production_journalier(
            saison='automne', ville='Casablanca'))

    def test_a_coordonnees_declenchent_le_live(self):
        with mock.patch.object(pp, '_appel_pvgis',
                               return_value=_payload_drcalc(11)) as reseau:
            forme, source = pp.profil_production_journalier(
                saison='hiver', lat=33.5, lon=-7.6, ville='Casablanca')
        self.assertEqual(source, 'pvgis_live')
        self.assertEqual(forme.index(max(forme)), 11)
        self.assertAlmostEqual(sum(forme), 1.0, places=4)
        # L'URL appelée est bien DRcalc, mois 1, avec les paramètres figés.
        url = reseau.call_args[0][0]
        self.assertIn('/DRcalc?', url)
        self.assertIn('month=1', url)
        self.assertIn('angle=20', url)  # le plan supposé (fondateur 03/12/2026)
        self.assertIn('aspect=0', url)

    def test_a_saison_ete_demande_le_mois_7(self):
        with mock.patch.object(pp, '_appel_pvgis',
                               return_value=_payload_drcalc(12)) as reseau:
            pp.profil_production_journalier(saison='ete', lat=31.0, lon=-8.0)
        self.assertIn('month=7', reseau.call_args[0][0])

    def test_a_live_indisponible_retombe_sur_la_ville(self):
        with mock.patch.object(pp, '_appel_pvgis', return_value=None):
            forme, source = pp.profil_production_journalier(
                saison='hiver', lat=33.5, lon=-7.6, ville='Casablanca')
        self.assertEqual(source, 'pvgis_ville:casablanca')
        self.assertEqual(forme.index(max(forme)), 12)

    def test_a_live_indisponible_et_ville_inconnue_ancre_le_point(self):
        # 31/08/2026 — live en panne + ville illisible MAIS un point GPS
        # connu : l'ancre de table la plus proche du POINT sert (avant :
        # None, et le devis auto refusait un lead pourtant localisé).
        with mock.patch.object(pp, '_appel_pvgis', return_value=None):
            forme, source = pp.profil_production_journalier(
                saison='hiver', lat=33.5, lon=-7.6, ville='Tombouctou')
            valeurs, source_prod = pp.productible_mensuel(
                lat=33.5, lon=-7.6, ville='Tombouctou')
        self.assertTrue(source.startswith('pvgis_ville_proche:'), source)
        self.assertEqual(len(forme), 24)
        self.assertTrue(
            source_prod.startswith('pvgis_ville_proche:'), source_prod)
        self.assertEqual(len(valeurs), 12)

    def test_coordonnees_nulles_ignorees(self):
        # (0, 0) = coordonnée non renseignée, pas l'Atlantique.
        with mock.patch.object(pp, '_appel_pvgis') as reseau:
            resolu = pp.profil_production_journalier(
                saison='hiver', lat=0, lon=0, ville='Tanger')
        reseau.assert_not_called()
        self.assertEqual(resolu[1], 'pvgis_ville:tanger')

    def test_productible_mensuel_live(self):
        valeurs = [100.0 + i for i in range(12)]
        with mock.patch.object(pp, '_appel_pvgis',
                               return_value=_payload_pvcalc(valeurs)) as reseau:
            servi, source = pp.productible_mensuel(lat=33.5, lon=-7.6)
        self.assertEqual(servi, valeurs)
        self.assertEqual(source, 'pvgis_live')
        self.assertIn('/PVcalc?', reseau.call_args[0][0])

    def test_productible_mensuel_par_ville(self):
        valeurs, source = pp.productible_mensuel(ville='Agadir')
        self.assertEqual(source, 'pvgis_ville:agadir')
        self.assertEqual(valeurs,
                         pp.PRODUCTIBLE_MENSUEL_VILLE['agadir']['e_m'])
        # Copie : le consommateur ne peut pas muter la table de référence.
        valeurs[0] = 0.0
        self.assertNotEqual(
            pp.PRODUCTIBLE_MENSUEL_VILLE['agadir']['e_m'][0], 0.0)

    def test_reponse_pvgis_malformee_retombe_sur_la_ville(self):
        for mauvais in ({}, {'outputs': {}},
                        {'outputs': {'daily_profile': []}},
                        {'outputs': {'daily_profile': [{'time': 'x'}] * 24}}):
            with mock.patch.object(pp, '_appel_pvgis', return_value=mauvais):
                resolu = pp.profil_production_journalier(
                    saison='hiver', lat=33.5, lon=-7.6, ville='Casablanca')
            self.assertEqual(resolu[1], 'pvgis_ville:casablanca', mauvais)


class CacheTests(SimpleTestCase):
    def setUp(self):
        django_cache.clear()

    def test_second_appel_meme_point_ne_retouche_pas_le_reseau(self):
        with mock.patch.object(pp, '_appel_pvgis',
                               return_value=_payload_drcalc(11)) as reseau:
            pp.profil_production_journalier(saison='hiver', lat=33.5, lon=-7.6)
            self.assertEqual(reseau.call_count, 1)
            pp.profil_production_journalier(saison='hiver', lat=33.5, lon=-7.6)
            self.assertEqual(reseau.call_count, 1)

    def test_cache_systeme_jamais_scope_societe(self):
        from core import cache as tenant_cache
        with mock.patch.object(pp, '_appel_pvgis',
                               return_value=_payload_drcalc(11)):
            pp.profil_horaire_live(33.5, -7.6, 1)
        cle = 'pvgis:drprofil:33.500:-7.600:1:20:0'  # plan supposé 20° (clé suffixée)
        self.assertIsNotNone(tenant_cache.get(None, cle))
        self.assertIsNone(tenant_cache.get(1, cle))

    def test_coupe_circuit_evite_les_timeouts_en_cascade(self):
        """PVGIS injoignable : UN seul aller-retour, pas un par saison."""
        import urllib.error

        with mock.patch('urllib.request.urlopen',
                        side_effect=urllib.error.URLError('offline')) as urlopen:
            for saison in pp.SAISONS:
                resolu = pp.profil_production_journalier(
                    saison=saison, lat=33.5, lon=-7.6, ville='Casablanca')
                self.assertEqual(resolu[1], 'pvgis_ville:casablanca')
        self.assertEqual(urlopen.call_count, 1)

    def test_acal1197_plan_des_panneaux_dans_l_url_et_la_cle(self):
        """ACAL1197 — 15° face est : ``angle=15&aspect=-90`` et clé au plan ;
        sans plan (ou plan de référence) : URL et clé d'aujourd'hui.
        Mutant : ignorer ``aspect_deg`` dans ``_url_pvcalc`` ⇒ rouge."""
        from core import cache as tenant_cache
        with mock.patch.object(pp, '_appel_pvgis',
                               return_value=_payload_pvcalc([100.0] * 12)) as r:
            pp.productible_mensuel_live(33.5, -7.6, angle_deg=15, aspect_deg=-90)
        url = r.call_args.args[0]
        self.assertIn('angle=15&aspect=-90', url)
        self.assertIn('loss=%s' % pp.PVGIS_LOSS_PCT, url)
        self.assertIn('mountingplace=%s' % pp.PVGIS_MOUNTING, url)
        self.assertIsNotNone(tenant_cache.get(None, 'pvgis:emens:33.500:-7.600:15:-90'))
        with mock.patch.object(pp, '_appel_pvgis',
                               return_value=_payload_drcalc(11)) as r:
            pp.profil_horaire_live(33.5, -7.6, 7, angle_deg=15.0, aspect_deg=-90.0)
        self.assertIn('angle=15&aspect=-90', r.call_args.args[0])
        self.assertIsNotNone(tenant_cache.get(None, 'pvgis:drprofil:33.500:-7.600:7:15:-90'))
        # Sans plan : le plan supposé (20° depuis le 03/12/2026) ; la clé SANS
        # suffixe reste celle du plan historique 30° (les entrées posées avant).
        self.assertEqual(pp._url_pvcalc(33.5, -7.6),
                         pp._url_pvcalc(33.5, -7.6, pp.PVGIS_ANGLE_DEG, pp.PVGIS_ASPECT_DEG))
        self.assertIn('angle=20&aspect=0', pp._url_pvcalc(33.5, -7.6))
        with mock.patch.object(pp, '_appel_pvgis',
                               return_value=_payload_pvcalc([100.0] * 12)):
            pp.productible_mensuel_live(33.5, -7.6, angle_deg=30, aspect_deg=0)
        self.assertIsNotNone(tenant_cache.get(None, 'pvgis:emens:33.500:-7.600'))


class PlanSupposeTests(SimpleTestCase):
    """Fondateur 03/12/2026 — 20° supposés ; 30° pour un devis envoyé avant."""

    def setUp(self):
        django_cache.clear()

    def test_par_defaut_vingt_degres_les_tables_courantes(self):
        self.assertEqual((pp.PVGIS_ANGLE_DEG, pp.PVGIS_ANGLE_HISTORIQUE_DEG), (20, 30))
        self.assertEqual(pp.angle_suppose_deg(), 20)
        valeurs, source = pp.productible_mensuel(ville='Rabat')
        self.assertEqual((valeurs, source), (pp.PRODUCTIBLE_MENSUEL_VILLE['rabat']['e_m'], 'pvgis_ville:rabat'))
        forme, _src = pp.profil_production_journalier(saison='hiver', ville='Rabat')
        self.assertEqual(forme, pp._normaliser_forme(pp.COURBES_REFERENCE['casa_atlantique']['jan']))

    def test_trente_degres_explicite_ou_pose_sert_la_table_d_avant_a_l_octet(self):
        explicite, source = pp.productible_mensuel(ville='Agadir', angle_deg=30)
        with pp.plan_suppose(30):
            pose, _source = pp.productible_mensuel(ville='Agadir')
            forme, _src = pp.profil_production_journalier(saison='ete', ville='Agadir')
            self.assertEqual(pp.angle_suppose_deg(), 30)
        for valeurs in (explicite, pose):
            self.assertEqual(valeurs, pp.PRODUCTIBLE_MENSUEL_VILLE_30['agadir']['e_m'])
        self.assertEqual(source, 'pvgis_ville:agadir')
        self.assertEqual(forme, pp._normaliser_forme(pp.COURBES_REFERENCE_30['agadir']['juil']))
        self.assertEqual(pp.angle_suppose_deg(), 20)  # le plan posé est RETIRÉ en sortie

    def test_aucune_table_hors_des_deux_plans(self):
        # Fondateur 03/12/2026 (« Yes, add it ») — un plan sans table (inclinaison
        # de la fiche) va à PVGIS ; hors 0 < angle ≤ 90 : refusé ; plan_suppose
        # (le plan SUPPOSÉ) n'accepte toujours que 20 ou 30.
        for hors_plage in (0, -5, 95):
            with self.assertRaises(ValueError):
                pp.productible_mensuel(ville='Agadir', angle_deg=hors_plage)
        with mock.patch.object(pp, '_appel_pvgis', return_value=None):
            self.assertIsNone(pp.productible_mensuel(ville='Agadir', angle_deg=15))  # jamais la table d'un autre plan
            self.assertIsNone(pp.profil_production_journalier(saison='ete', ville='Agadir', angle_deg=15))
        with self.assertRaises(ValueError):
            with pp.plan_suppose(25):
                pass

    def test_hors_table_au_point_de_la_table_a_30_degres_redonne_la_table(self):
        """Fondateur 03/12/2026 — sans GPS, un plan sans table est demandé à PVGIS
        aux points où la table de la ville a été relevée : le productible au point
        de la ville (Bouskoura 33.449, -7.657), les formes au point de la courbe de
        son groupe (Casablanca 33.573, -7.59). PROPRIÉTÉ : à 30°, ces réponses
        (relevées le 03/12/2026) redonnent la table — productible identique,
        formes à moins de 0,0005."""
        reponses = {'PVcalc': _payload_pvcalc(pp.PRODUCTIBLE_MENSUEL_VILLE_30['bouskoura']['e_m'])}
        for mois, forme in FORMES_30_CASABLANCA_RELEVEES.items():
            reponses[mois] = {'outputs': {'daily_profile': [
                {'time': '%02d:00' % h, 'G(i)': v} for h, v in enumerate(forme)]}}

        def pvgis(url, timeout=None):
            return reponses['PVcalc'] if '/PVcalc?' in url else reponses[int(url.split('month=')[1].split('&')[0])]
        with mock.patch.object(pp, '_appel_pvgis', side_effect=pvgis) as reseau:
            valeurs, source = pp._productible_hors_table('Bouskoura', None, None, 30)
            self.assertIn('lat=33.449&lon=-7.657', reseau.call_args.args[0])
            self.assertEqual((valeurs, source), (pp.PRODUCTIBLE_MENSUEL_VILLE_30['bouskoura']['e_m'],
                                                 'pvgis_live_ville:bouskoura'))
            for saison, cle in (('hiver', 'jan'), ('mi_saison', 'avr'), ('ete', 'juil')):
                forme, source = pp._forme_hors_table(saison, 'Bouskoura', None, None, 30)
                self.assertIn('lat=33.573&lon=-7.59', reseau.call_args.args[0])
                self.assertEqual(source, 'pvgis_live_ville:casablanca')
                # La table est le MÊME relevé arrondi à 3 décimales : écart ≤ 0,0005 par heure.
                table = pp.COURBES_REFERENCE_30['casa_atlantique'][cle]
                self.assertLessEqual(round(max(abs(a - b) for a, b in zip(forme, table)), 6), 0.0005, saison)

    def test_le_live_a_vingt_degres_ne_relit_jamais_le_cache_a_trente(self):
        """Une entrée posée avant le 03/12/2026 (clé SANS suffixe = 30°) n'est
        jamais servie au plan 20° : 20° a sa propre clé, 30° garde la sienne."""
        from core import cache as tenant_cache
        tenant_cache.set(None, 'pvgis:emens:33.500:-7.600', [1.0] * 12, 60)
        with mock.patch.object(pp, '_appel_pvgis',
                               return_value=_payload_pvcalc([100.0] * 12)) as reseau:
            servi, _source = pp.productible_mensuel(lat=33.5, lon=-7.6)
            self.assertIn('angle=20&aspect=0', reseau.call_args.args[0])
            with pp.plan_suppose(30):
                historique, _source = pp.productible_mensuel(lat=33.5, lon=-7.6)
        self.assertEqual(servi, [100.0] * 12)
        self.assertEqual(historique, [1.0] * 12)
        self.assertIsNotNone(tenant_cache.get(None, 'pvgis:emens:33.500:-7.600:20:0'))


class SansReseauTests(SimpleTestCase):
    """``sans_reseau()`` : aucun appel réseau, aucun drapeau de panne, bloc borné."""

    def setUp(self):
        django_cache.clear()

    def test_le_reseau_n_est_jamais_atteint_et_le_drapeau_de_panne_reste_intact(self):
        with mock.patch.object(pp.urllib.request, 'urlopen') as urlopen:
            with pp.sans_reseau() as refus:
                self.assertIsNone(pp.profil_horaire_live(33.5, -7.6, 1))
                self.assertIsNone(pp.productible_mensuel_live(33.5, -7.6))
        urlopen.assert_not_called()
        self.assertEqual(len(refus), 2)
        self.assertIsNone(pp._cache_lire(pp.PANNE_CLE))

    def test_une_donnee_en_cache_est_rendue_normalement(self):
        pp._cache_ecrire('pvgis:emens:33.500:-7.600:20:0', [5.0] * 12)
        with pp.sans_reseau() as refus:
            self.assertEqual(pp.productible_mensuel_live(33.5, -7.6, angle_deg=20), [5.0] * 12)
        self.assertEqual(refus, [])

    def test_bloc_ferme_apres_une_exception_puis_comportement_d_origine(self):
        with self.assertRaises(RuntimeError):
            with pp.sans_reseau():
                raise RuntimeError('boum')
        self.assertIsNone(pp._RESEAU_INTERDIT.get())
        with mock.patch.object(pp.urllib.request, 'urlopen', side_effect=OSError('panne')) as urlopen:
            self.assertIsNone(pp._appel_pvgis('http://x'))
        urlopen.assert_called_once()  # hors du bloc : l'appel est tenté
        self.assertTrue(pp._cache_lire(pp.PANNE_CLE))  # et la panne posée comme avant
