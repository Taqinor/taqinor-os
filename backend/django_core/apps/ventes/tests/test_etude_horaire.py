# -*- coding: utf-8 -*-
"""CJ2a — le moteur horaire et son barème, épinglés.

Ce module garde CINQ promesses faites au fondateur :

1. **Le barème reproduit ses vraies factures** — pas « à peu près » : la
   facture du 08/05/2026 sort au CENTIME, timbre espèces compris, et
   l'inversion MAD→kWh rend 359 / 572 / 432 kWh exactement sur les trois.
2. **L'inversion est un vrai inverse** — aller-retour exact sur toutes les
   tranches, y compris les bords du barème sélectif où la facture SAUTE.
3. **La physique est respectée** — on n'autoconsomme jamais plus que le
   minimum(production, consommation) heure par heure, et une batterie ne
   restitue jamais plus que 0,90 × ce qu'elle a chargé.
4. **Rien n'est inventé quand rien n'est connu** — sans facture, le moteur
   renvoie ``None`` et le moteur de devis garde son forfait ÉTIQUETÉ (règle Z2).
5. **Rien d'existant ne bouge SANS DÉCISION** — un devis sans bloc horaire
   calcule exactement comme avant et les chemins industriel/agricole sont
   épinglés. SEULE exception, tranchée par le fondateur (D5, 29/08/2026,
   QJR26) : le tarif T5 de ``pricing.ONEE_TRANCHES`` a été aligné sur la valeur
   prouvée par facture que ce module portait déjà (1,381704) — la divergence
   assumée est devenue une propagation, et ``test_tariff_drift_lock`` a été
   recalé en conséquence.

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \\
        -Modules "apps.ventes.tests.test_etude_horaire"
"""
import re
from datetime import date
from pathlib import Path

from django.test import SimpleTestCase

from apps.ventes import etude_horaire as EH
from apps.ventes.horaire import batterie_lignes as BL
from apps.ventes.horaire import public as HP
from apps.ventes import courbes_journalieres as CJ
from apps.ventes.horaire import base as horaire_base
from apps.ventes.horaire import conso as HC
from apps.ventes.quote_engine import bareme as B
from apps.ventes.quote_engine import pricing

#: Les trois factures RÉELLES du fondateur (SRM Casablanca-Settat, BT
#: domestique, même compteur). ``(libellé, kWh, jours, millésime, total TTC)``.
FACTURES_REELLES = (
    ('A 08/05/2026 n° 643769639', 359, 30, 2026, 592.77),
    ('B 20/12/2025', 572, 31, 2025, 1050.68),
    ('C 20/01/2026', 432, 29, 2025, 707.77),
)

#: Tolérance sur les périodes de 29 et 31 jours. La période de 30 jours sort
#: EXACTE (0,00) ; les deux autres portent un résidu MESURÉ de +0,04 / +0,05
#: MAD, convention d'arrondi du facturier que deux relevés ne suffisent pas à
#: reconstituer. On l'épingle CHIFFRÉ plutôt que de le noyer dans une
#: tolérance large : si le résidu grandit, ce test le dit.
TOLERANCE_JOURS_NON_STANDARD = 0.10


class BaremeFacturesReellesTest(SimpleTestCase):
    """Le barème face aux trois factures papier du fondateur."""

    def test_facture_a_reproduite_au_centime(self):
        """30 jours, 359 kWh : chaque LIGNE de la facture, pas juste le total."""
        f = B.facture_mad(359, jours=30, millesime=2026)
        self.assertAlmostEqual(f['energie_mad'], 496.03, places=2)
        self.assertAlmostEqual(f['location_entretien_mad'], 39.94, places=2)
        self.assertAlmostEqual(f['tppan_mad'], 56.80, places=2)
        self.assertAlmostEqual(f['total_mad'], 592.77, places=2)

    def test_timbre_especes_reproduit_mais_hors_calcul(self):
        """594,25 en espèces — vérifié, et DÉLIBÉRÉMENT hors du total."""
        total = B.facture_mad(359, jours=30, millesime=2026)['total_mad']
        self.assertAlmostEqual(
            # timbre espèces 0,25 % : frais de mode de paiement, hors barème
            total * 1.0025, 594.25, places=2)

    def test_factures_b_et_c_dans_la_tolerance_mesuree(self):
        for libelle, kwh, jours, millesime, attendu in FACTURES_REELLES[1:]:
            with self.subTest(facture=libelle):
                total = B.facture_mad(
                    kwh, jours=jours, millesime=millesime)['total_mad']
                self.assertLess(
                    abs(total - attendu), TOLERANCE_JOURS_NON_STANDARD,
                    '%s : %.2f calculé vs %.2f facturé' % (
                        libelle, total, attendu))

    def test_inversion_exacte_sur_les_trois_factures(self):
        """MAD → kWh : le back-calcul retrouve la consommation IMPRIMÉE."""
        for libelle, kwh, jours, millesime, total in FACTURES_REELLES:
            with self.subTest(facture=libelle):
                trouve = B.kwh_depuis_facture_mad(
                    total, jours=jours, millesime=millesime)['kwh_mensuel']
                self.assertLess(
                    abs(trouve - kwh), 1.0,
                    '%s : %.1f kWh déduits vs %d kWh facturés' % (
                        libelle, trouve, kwh))

    def test_tppan_progressive_proratisee(self):
        """100×0,10 + 100×0,15 + 159×0,20 = 56,80 — la ligne exacte."""
        self.assertAlmostEqual(B.tppan_mad(359, jours=30), 56.80, places=2)
        # Proratisation : à 31 jours les bornes montent, la taxe baisse.
        self.assertLess(B.tppan_mad(359, jours=31), B.tppan_mad(359, jours=30))

    def test_tppan_plafonnee_a_cent_dirhams(self):
        self.assertLessEqual(B.tppan_mad(5000, jours=30),
                             B.TPPAN_PLAFOND_MAD_MOIS)


class BaremeInversionTest(SimpleTestCase):
    """L'inversion est un VRAI inverse, bords sélectifs compris."""

    #: Bords choisis pour tomber PILE sur les marches du barème sélectif
    #: (bornes effectives 210 / 310 / 510) et de part et d'autre.
    POINTS = (30, 80, 100, 120, 150, 180, 200, 205, 209, 210, 211, 250,
              300, 309, 310, 311, 400, 500, 509, 510, 511, 600, 800, 1200)

    def test_aller_retour_exact_sur_toutes_les_tranches(self):
        for kwh in self.POINTS:
            with self.subTest(kwh=kwh):
                total = B.facture_mad(kwh)['total_mad']
                retour = B.kwh_depuis_facture_mad(total)['kwh_mensuel']
                self.assertLess(
                    abs(retour - kwh), 0.15,
                    '%d kWh → %.2f MAD → %.1f kWh' % (kwh, total, retour))

    def test_facture_monotone_croissante(self):
        """Une facture ne baisse JAMAIS quand la consommation monte — c'est ce
        qui rend la dichotomie légitime."""
        precedent = -1.0
        for kwh in range(0, 900, 7):
            total = B.facture_mad(kwh)['total_mad']
            self.assertGreaterEqual(total, precedent - 1e-9,
                                    'rupture de monotonie à %d kWh' % kwh)
            precedent = total

    def test_montant_sous_les_charges_fixes_rend_zero(self):
        """Aucune consommation ne peut produire une facture inférieure à
        l'abonnement : on rend 0, jamais un kWh négatif ou extrapolé."""
        self.assertEqual(
            B.kwh_depuis_facture_mad(5.0)['kwh_mensuel'], 0.0)

    def test_charges_fixes_s_annulent_dans_l_economie(self):
        """Le client garde son abonnement : le lui compter comme une économie
        serait un mensonge. Deux jeux de charges fixes ⇒ MÊME économie."""
        avec_defaut = B.economie_deux_factures_mad(600, 200)['economie_mad']
        avec_autre = B.economie_deux_factures_mad(
            600, 200, charges_fixes_mad=250.0)['economie_mad']
        self.assertAlmostEqual(avec_defaut, avec_autre, places=6)

    def test_tppan_ne_s_annule_pas_dans_l_economie(self):
        """Elle SUIT le kWh, donc elle doit contribuer à l'économie."""
        avec = B.economie_deux_factures_mad(600, 200, tppan=True)['economie_mad']
        sans = B.economie_deux_factures_mad(600, 200, tppan=False)['economie_mad']
        self.assertGreater(avec, sans)


class BaremeDivergencesTest(SimpleTestCase):
    """Ce que les factures corrigent est VISIBLE, et la correction a été PROPAGÉE."""

    def test_pricing_onee_tranches_alignee_sur_le_bareme(self):
        """QJR26 / décision fondateur D5 (29/08/2026) : la table du moteur de
        devis a REJOINT la valeur prouvée par la facture.

        Ce test disait l'inverse jusqu'au 29/08 (« ONEE_TRANCHES intacte » à
        1,405116, la divergence assumée). Le fondateur a tranché : il n'y a
        plus qu'UNE valeur T5 dans l'ERP, celle de bareme.TRANCHES_2026. Si
        quelqu'un les fait diverger à nouveau, ce test le force à mettre
        journal des divergences de ``bareme`` à jour EN MÊME TEMPS."""
        prix = dict((plafond, prix) for plafond, prix in pricing.ONEE_TRANCHES)
        reference = dict((c, p) for c, p in B.TRANCHES_2026)
        self.assertAlmostEqual(prix[500], 1.381704, places=6)
        self.assertAlmostEqual(prix[500], reference[500], places=9)
        self.assertAlmostEqual(prix[None], 1.622856, places=6)

    def test_t5_2026_corrigee_par_la_facture(self):
        """1,381704 = 1,15142 HT × 1,20 (facture A), pas l'extrapolation à HT
        constant qui donnait 1,17093 × 1,20."""
        prix = dict((plafond, prix) for plafond, prix in B.TRANCHES_2026)
        self.assertAlmostEqual(prix[500], 1.381704, places=6)
        self.assertAlmostEqual(1.15142 * 1.20, prix[500], places=9)

    def test_t5_ttc_constante_a_travers_le_changement_de_tva(self):
        """LE mécanisme prouvé : au passage 18 → 20 %, le TTC n'a pas bougé."""
        p2025 = dict((c, p) for c, p in B.TRANCHES_2025)[500]
        p2026 = dict((c, p) for c, p in B.TRANCHES_2026)[500]
        self.assertLess(abs(p2025 - p2026), 0.001)

    def test_conflit_t6_reste_sur_la_valeur_du_repo(self):
        """On ne tranche RIEN sans facture : T6 garde 1,622856 et le conflit
        est déclaré, pas masqué."""
        prix = dict((c, p) for c, p in B.TRANCHES_2026)
        self.assertAlmostEqual(prix[None], 1.622856, places=6)
        # AMOT47 — le tuple ``DIVERGENCES_PRICING`` (sans lecteur) est devenu
        # le journal commenté de ``bareme`` : il n'est plus un symbole.
        self.assertFalse(hasattr(B, 'DIVERGENCES_PRICING'))


class SilhouettesSourcePinTest(SimpleTestCase):
    """Les silhouettes Python et TypeScript ne peuvent pas diverger en silence.

    Le serveur est devenu PROPRIÉTAIRE des trois silhouettes (CJ2a) ; la copie
    ``apps/web/src/lib/dayProfiles.ts`` reste le miroir que CJ2b retirera. Tant
    que les deux existent, ce test les épingle l'une à l'autre.
    """

    CHEMIN_TS = ('apps', 'web', 'src', 'lib', 'dayProfiles.ts')

    def _fichier_typescript(self):
        """Remonte l'arborescence jusqu'au fichier TS, ou ``None``.

        On REMONTE au lieu de compter les niveaux : le harnais docker monte
        le code à ``/app`` (donc ``backend/django_core`` SEUL, sans
        ``apps/web``) alors que la CI et l'hôte ont le dépôt complet. Un
        ``parents[5]`` codé en dur lève ``IndexError`` dans le conteneur — un
        rouge qui n'apprend rien sur les silhouettes.
        """
        for parent in Path(__file__).resolve().parents:
            candidat = parent.joinpath(*self.CHEMIN_TS)
            if candidat.exists():
                return candidat
        return None

    def _shapes_typescript(self):
        fichier = self._fichier_typescript()
        if fichier is None:
            return None
        texte = fichier.read_text(encoding='utf-8')
        bloc = texte.split('OCCUPANCY_SHAPES', 1)[1].split('\n};', 1)[0]
        shapes = {}
        for cle in ('presence_jour', 'absence_jour', 'presence_partielle'):
            morceau = bloc.split(cle + ':', 1)[1].split('],', 1)[0]
            sans_commentaires = re.sub(r'//[^\n]*', '', morceau)
            shapes[cle] = [float(v) for v in
                           re.findall(r'\d+\.\d+', sans_commentaires)]
        return shapes

    def test_les_trois_silhouettes_sont_identiques_au_typescript(self):
        ts = self._shapes_typescript()
        if ts is None:
            # Le conteneur de test ne monte que backend/django_core : rien à
            # épingler ici. La CI, elle, a le dépôt complet et FAIT la
            # comparaison — c'est là que la garde compte.
            self.skipTest('apps/web absent de cet arbre (conteneur backend)')
        for cle, valeurs in ts.items():
            with self.subTest(occupation=cle):
                python = list(CJ.SILHOUETTES_OCCUPATION[cle])
                self.assertEqual(len(valeurs), 24)
                self.assertEqual(len(python), 24)
                self.assertEqual(python, valeurs)

    def test_chaque_silhouette_normalise_a_un(self):
        for cle in CJ.SILHOUETTES_OCCUPATION:
            with self.subTest(occupation=cle):
                forme = CJ.silhouette_occupation(cle)
                self.assertAlmostEqual(sum(forme), 1.0, places=9)

    def test_occupation_inconnue_retombe_sur_le_milieu_honnete(self):
        self.assertEqual(CJ.silhouette_occupation('n_importe_quoi'),
                         CJ.silhouette_occupation(CJ.OCCUPATION_PARTIELLE))


class FormeConsommationTest(SimpleTestCase):
    """Les couches d'équipement redistribuent, elles n'inventent pas de kWh."""

    PISCINE = {'piscine': {'kw': 1.1, 'heures': list(range(10, 18)),
                           'saisons': ['ete'], 'mode': 'redistribution',
                           'source': 'test'}}
    VE = {'ve': {'kwh_jour': 4.0, 'heures': [21, 22, 23, 0, 1, 2],
                 'saisons': None, 'mode': 'addition', 'source': 'test'}}

    def test_forme_somme_au_niveau_facture(self):
        forme = CJ.forme_consommation_kwh(20.0, CJ.OCCUPATION_PRESENCE)
        self.assertAlmostEqual(sum(forme), 20.0, places=6)

    def test_piscine_redistribue_sans_changer_le_total(self):
        """L'équipement existe déjà : sa consommation est DANS la facture."""
        forme = CJ.forme_consommation_kwh(
            20.0, CJ.OCCUPATION_PRESENCE, saison='ete', equipements=self.PISCINE)
        self.assertAlmostEqual(sum(forme), 20.0, places=6)

    def test_piscine_deplace_bien_l_energie_vers_sa_fenetre(self):
        sans = CJ.forme_consommation_kwh(20.0, CJ.OCCUPATION_PRESENCE,
                                         saison='ete')
        avec = CJ.forme_consommation_kwh(
            20.0, CJ.OCCUPATION_PRESENCE, saison='ete', equipements=self.PISCINE)
        fenetre = range(10, 18)
        self.assertGreater(sum(avec[h] for h in fenetre),
                           sum(sans[h] for h in fenetre))

    def test_piscine_inactive_hors_saison(self):
        hiver = CJ.forme_consommation_kwh(
            20.0, CJ.OCCUPATION_PRESENCE, saison='hiver',
            equipements=self.PISCINE)
        nu = CJ.forme_consommation_kwh(20.0, CJ.OCCUPATION_PRESENCE,
                                       saison='hiver')
        self.assertEqual([round(v, 9) for v in hiver],
                         [round(v, 9) for v in nu])

    def test_ve_ajoute_sans_etre_redilue(self):
        """Seule charge FUTURE : ses kWh doivent atterrir dans sa fenêtre."""
        forme = CJ.forme_consommation_kwh(
            24.0, CJ.OCCUPATION_PRESENCE, saison='ete', equipements=self.VE)
        self.assertAlmostEqual(sum(forme), 24.0, places=6)
        fenetre = self.VE['ve']['heures']
        self.assertAlmostEqual(
            sum(forme[h] for h in fenetre)
            - sum(CJ.forme_consommation_kwh(20.0, CJ.OCCUPATION_PRESENCE,
                                            saison='ete')[h] for h in fenetre),
            4.0, places=6)

    def test_niveau_nul_ne_fabrique_aucune_consommation(self):
        self.assertEqual(CJ.forme_consommation_kwh(0, CJ.OCCUPATION_PRESENCE),
                         [0.0] * 24)


class PhysiqueDuMoteurTest(SimpleTestCase):
    """Conservation d'énergie et bornes de la batterie — les invariants durs."""

    VILLE = 'Casablanca'

    def _conso(self, mad=1200):
        conso, _source, _detail = HC.profil_depuis_factures(
            facture_hiver_mad=mad)
        return conso

    def test_autoconsomme_borne_par_production_et_consommation(self):
        etude = EH.calculer_etude_horaire(
            tranches=None, charges_fixes_mad=None,
            kwc=8.0, conso_kwh_mensuelles=self._conso(), ville=self.VILLE,
            occupation=CJ.OCCUPATION_PRESENCE, batterie_kwh_utile=15.0)
        self.assertIsNotNone(etude)
        for mois in etude['mois']:
            with self.subTest(mois=mois['mois']):
                plafond = min(mois['production_kwh'], mois['consommation_kwh'])
                self.assertLessEqual(mois['autoconsomme_sans_kwh'],
                                     plafond + 1e-6)
                self.assertLessEqual(mois['autoconsomme_avec_kwh'],
                                     plafond + 1e-6)
                self.assertLessEqual(mois['autoconsomme_sans_kwh'],
                                     mois['autoconsomme_avec_kwh'] + 1e-6)

    def test_taux_bornes_a_cent_pour_cent(self):
        etude = EH.calculer_etude_horaire(
            tranches=None, charges_fixes_mad=None,
            kwc=3.0, conso_kwh_mensuelles=self._conso(4000),
            ville=self.VILLE, occupation=CJ.OCCUPATION_PRESENCE)
        for cle in ('taux_autoconso_sans', 'taux_autoconso_avec',
                    'couverture_sans', 'couverture_avec'):
            self.assertLessEqual(etude['annuel'][cle], 1.0)
            self.assertGreaterEqual(etude['annuel'][cle], 0.0)

    # ACAL1169 — les cas « base_production » du moteur vivent dans
    # ``test_dimensionnement_exemples.BaseProductionMoteurTest`` (fichier au mur).

    def test_batterie_restitue_au_plus_90_pct_de_ce_qu_elle_charge(self):
        """L'invariant physique : le rendement aller-retour ne se contourne
        pas — en RÉGIME ÉTABLI (ordre fondateur 24/08/2026 : le reliquat du
        soir sert le déficit d'avant l'aube), la conservation sur le cycle
        périodique garantit restitué ≤ 0,90 × chargé."""
        conso = [2.0] * 6 + [0.2] * 10 + [3.0] * 8
        prod = [0.0] * 7 + [1.5] * 10 + [0.0] * 7
        for capacite in (1.0, 5.0, 10.0, 50.0):
            with self.subTest(capacite=capacite):
                r = EH.simuler_batterie_jour(conso, prod, capacite)
                self.assertLessEqual(
                    r['restitue_kwh'],
                    r['charge_kwh'] * pricing.BATTERY_ROUNDTRIP + 1e-9)
                self.assertLessEqual(r['capacite_utilisee_kwh'],
                                     capacite + 1e-9)

    def test_regime_etabli_sert_le_deficit_d_avant_l_aube(self):
        """Le surplus de midi non consommé le soir survit à minuit et sert le
        creux 00h-06h : le régime établi doit restituer STRICTEMENT plus que
        l'ancien départ-à-vide sur un profil où la nuit précède le surplus."""
        # Nuit gourmande (00h-06h), midi très excédentaire, soirée modérée :
        # au départ-à-vide, le creux nocturne n'était jamais servi.
        conso = [2.0] * 6 + [0.2] * 10 + [1.0] * 8
        prod = [0.0] * 7 + [3.0] * 10 + [0.0] * 7
        r = EH.simuler_batterie_jour(conso, prod, 10.0)
        # L'ancien modèle plafonnait à la seule soirée : 8 h × 1,0 kWh = 8 kWh
        # moins la production de 17h-18h... ici le point dur : il faut servir
        # AUSSI une part du creux nocturne, donc dépasser le seul besoin du
        # soir résiduel (6,0 kWh une fois la production soustraite).
        besoin_soiree_seule = sum(max(0.0, c - p) for c, p in
                                  zip(conso[17:], prod[17:]))
        self.assertGreater(r['restitue_kwh'], besoin_soiree_seule)
        self.assertLessEqual(
            r['restitue_kwh'],
            r['charge_kwh'] * pricing.BATTERY_ROUNDTRIP + 1e-9)

    def test_batterie_absente_ne_decale_rien(self):
        r = EH.simuler_batterie_jour([1.0] * 24, [2.0] * 24, 0)
        self.assertEqual(r['restitue_kwh'], 0.0)
        self.assertEqual(r['charge_kwh'], 0.0)

    def test_production_monotone_en_puissance(self):
        """Plus de kWc ne peut JAMAIS produire moins."""
        conso = self._conso()
        precedent = -1.0
        for kwc in (2, 4, 6, 8, 12, 20):
            etude = EH.calculer_etude_horaire(
                tranches=None, charges_fixes_mad=None,
                kwc=kwc, conso_kwh_mensuelles=conso, ville=self.VILLE,
                occupation=CJ.OCCUPATION_PRESENCE)
            production = etude['annuel']['production_kwh']
            self.assertGreater(production, precedent)
            precedent = production

    def test_economie_jamais_superieure_a_la_facture(self):
        """On ne peut pas économiser plus que ce que le client paie."""
        conso = self._conso(1200)
        etude = EH.calculer_etude_horaire(
            tranches=None, charges_fixes_mad=None,
            kwc=30.0, conso_kwh_mensuelles=conso, ville=self.VILLE,
            occupation=CJ.OCCUPATION_PRESENCE, batterie_kwh_utile=40.0)
        annuel = etude['annuel']
        self.assertLess(annuel['economie_sans_mad'], annuel['facture_avant_mad'])
        self.assertLess(annuel['economie_avec_mad'], annuel['facture_avant_mad'])
        self.assertGreaterEqual(annuel['economie_avec_mad'],
                                annuel['economie_sans_mad'])

    def test_pertes_systeme_alignees_sur_le_reste_de_la_chaine(self):
        """20 % de pertes AU TOTAL (ordre fondateur) : le productible PVGIS
        étant déjà net de 14 %, seul le complément s'applique. Sans cette
        règle, ce moteur annoncerait ~7,5 % de production de plus que le reste
        de la chaîne sur la MÊME installation."""
        from apps.parametres.pvgis_profils import productible_mensuel
        brut = sum(productible_mensuel(ville=self.VILLE)[0])
        etude = EH.calculer_etude_horaire(
            tranches=None, charges_fixes_mad=None,
            kwc=1.0, conso_kwh_mensuelles=self._conso(), ville=self.VILLE,
            occupation=CJ.OCCUPATION_PRESENCE)
        self.assertAlmostEqual(
            etude['annuel']['production_kwh'],
            brut * pricing.PRODUCTION_DERATE, delta=1.0)

    def test_annee_complete_ou_rien(self):
        """Un « annuel » qui ne couvre pas douze mois serait lu comme une
        année et sous-estimerait tout."""
        etude = EH.calculer_etude_horaire(
            tranches=None, charges_fixes_mad=None,
            kwc=6.0, conso_kwh_mensuelles=self._conso(), ville=self.VILLE,
            occupation=CJ.OCCUPATION_PRESENCE)
        self.assertEqual(len(etude['mois']), 12)
        self.assertAlmostEqual(
            sum(m['production_kwh'] for m in etude['mois']),
            etude['annuel']['production_kwh'], places=1)
        self.assertAlmostEqual(
            sum(m['economie_sans_mad'] for m in etude['mois']),
            etude['annuel']['economie_sans_mad'], places=1)

    def test_saisonnalite_reelle_pas_un_coefficient(self):
        """La production d'été DOIT dépasser celle d'hiver — la saisonnalité
        vient des données PVGIS, pas d'une clé de répartition."""
        etude = EH.calculer_etude_horaire(
            tranches=None, charges_fixes_mad=None,
            kwc=6.0, conso_kwh_mensuelles=self._conso(), ville=self.VILLE,
            occupation=CJ.OCCUPATION_PRESENCE)
        self.assertGreater(etude['saisons']['ete']['production_kwh'],
                           etude['saisons']['hiver']['production_kwh'])

    def test_occupation_change_vraiment_l_autoconsommation(self):
        """À FACTURE ÉGALE, présent ≠ absent : c'est tout l'objet de CJ2a."""
        conso = self._conso()
        taux = {}
        for occupation in (CJ.OCCUPATION_PRESENCE, CJ.OCCUPATION_ABSENCE):
            etude = EH.calculer_etude_horaire(
                tranches=None, charges_fixes_mad=None,
                kwc=6.0, conso_kwh_mensuelles=conso, ville=self.VILLE,
                occupation=occupation)
            taux[occupation] = etude['annuel']['taux_autoconso_sans']
        self.assertGreater(taux[CJ.OCCUPATION_PRESENCE],
                           taux[CJ.OCCUPATION_ABSENCE],
                           'un foyer présent en journée doit autoconsommer '
                           'davantage — sinon le profil ne sert à rien')


class RepliHonneteTest(SimpleTestCase):
    """Règle Z2 : sans ancrage réel, on OMET — on n'approxime pas."""

    def test_sans_facture_le_moteur_ne_calcule_rien(self):
        conso, source, _ = HC.profil_depuis_factures()
        self.assertIsNone(conso)
        self.assertEqual(source, 'absente')

    def test_sans_consommation_le_moteur_rend_none(self):
        self.assertIsNone(EH.calculer_etude_horaire(
            tranches=None, charges_fixes_mad=None,
            kwc=6.0, conso_kwh_mensuelles=None, ville='Casablanca'))

    def test_ville_inconnue_rend_none_jamais_une_cloche_inventee(self):
        conso, _s, _d = HC.profil_depuis_factures(facture_hiver_mad=1200)
        self.assertIsNone(EH.calculer_etude_horaire(
            tranches=None, charges_fixes_mad=None,
            kwc=6.0, conso_kwh_mensuelles=conso, ville='Tombouctou'))

    def test_puissance_nulle_rend_none(self):
        conso, _s, _d = HC.profil_depuis_factures(facture_hiver_mad=1200)
        self.assertIsNone(EH.calculer_etude_horaire(
            tranches=None, charges_fixes_mad=None,
            kwc=0, conso_kwh_mensuelles=conso, ville='Casablanca'))

    def test_priorite_des_sources_de_consommation(self):
        """12 kWh saisis > 12 factures réelles > facture hiver/été."""
        _c, source, _d = HC.profil_depuis_factures(
            conso_kwh_mensuelles=[500] * 12, factures_mensuelles_mad=[900] * 12,
            facture_hiver_mad=1200)
        self.assertEqual(source, 'kwh_mensuels_saisis')
        _c, source, _d = HC.profil_depuis_factures(
            factures_mensuelles_mad=[900] * 12, facture_hiver_mad=1200)
        self.assertEqual(source, 'factures_mensuelles_reelles')
        _c, source, _d = HC.profil_depuis_factures(
            facture_hiver_mad=1200, facture_ete_mad=1600, ete_differente=True)
        self.assertEqual(source, 'facture_hiver_ete')

    def test_ete_distinct_produit_bien_douze_mois_differencies(self):
        conso, _s, _d = HC.profil_depuis_factures(
            facture_hiver_mad=800, facture_ete_mad=1600, ete_differente=True)
        self.assertEqual(len(conso), 12)
        self.assertGreater(conso[6], conso[0], 'juillet doit dépasser janvier')


class PricingInchangeTest(SimpleTestCase):
    """Le câblage n'a RIEN cassé de l'existant."""

    ARGS = (6.0, 90000.0, 130000.0)
    KWARGS = {'conso_annuelle_kwh': 7800, 'utility': 'onee',
              'battery_kwh': 10.0}

    def test_sans_bloc_horaire_le_calcul_est_celui_d_avant(self):
        roi = pricing.calculate_savings_roi(*self.ARGS, **self.KWARGS)
        self.assertEqual(roi['savings_model'], 'factures')
        self.assertEqual(len(roi['eco_s_monthly']), 12)

    def test_bloc_malforme_est_ignore(self):
        """Un bloc douteux ne remplace JAMAIS un calcul honnête."""
        for mauvais in (None, {}, {'annuel': {}}, {'annuel': {}, 'mois': []},
                        {'annuel': {'production_kwh': 0,
                                    'consommation_kwh': 0}, 'mois': []},
                        'pas un dict'):
            with self.subTest(bloc=repr(mauvais)[:40]):
                roi = pricing.calculate_savings_roi(
                    *self.ARGS, etude_horaire=mauvais, **self.KWARGS)
                self.assertNotEqual(roi['savings_model'], 'horaire')

    def test_bloc_valide_prend_la_main(self):
        conso, source, detail = HC.profil_depuis_factures(
            facture_hiver_mad=1200)
        bloc = EH.calculer_etude_horaire(
            tranches=None, charges_fixes_mad=None,
            kwc=6.0, conso_kwh_mensuelles=conso, ville='Casablanca',
            occupation=CJ.OCCUPATION_PRESENCE, batterie_kwh_utile=10.0,
            source_conso=source, detail_conso=detail)
        roi = pricing.calculate_savings_roi(
            *self.ARGS, etude_horaire=bloc, **self.KWARGS)
        self.assertEqual(roi['savings_model'], 'horaire')
        self.assertFalse(roi['savings_estimated'])
        self.assertEqual(roi['eco_s_ann'],
                         round(bloc['annuel']['economie_sans_mad']))
        self.assertEqual(roi['eco_a_ann'],
                         round(bloc['annuel']['economie_avec_mad']))
        self.assertGreaterEqual(roi['eco_a_ann'], roi['eco_s_ann'])

    def test_les_douze_mois_ne_sont_plus_une_cle_de_repartition(self):
        """Les économies mensuelles deviennent DOUZE CALCULS, pas un total
        annuel réparti par _SF."""
        conso, _s, _d = HC.profil_depuis_factures(facture_hiver_mad=1200)
        bloc = EH.calculer_etude_horaire(
            tranches=None, charges_fixes_mad=None,
            kwc=6.0, conso_kwh_mensuelles=conso, ville='Casablanca',
            occupation=CJ.OCCUPATION_PRESENCE)
        roi = pricing.calculate_savings_roi(
            *self.ARGS, etude_horaire=bloc, **self.KWARGS)
        attendu = [round(m['economie_sans_mad']) for m in bloc['mois']]
        self.assertEqual(roi['eco_s_monthly'], attendu)
        # Et ce n'est PAS la vieille clé _SF appliquée au total.
        # AMOT27 — la clé de forme vient de LA constante (poids GHI).
        ancien = pricing.repartir_mensuel(roi['eco_s_ann'])
        self.assertNotEqual(roi['eco_s_monthly'], ancien)

    def test_autoconso_forfaitaire_reste_le_repli_documente(self):
        """AUCUNE constante supprimée : le forfait survit, étiqueté."""
        self.assertEqual(pricing.AUTOCONSO_SANS, 0.60)
        self.assertEqual(pricing.AUTOCONSO_AVEC, 0.85)

    def test_bloc_perime_est_ignore(self):
        """Le devis a été repuissancé, l'étude pas rafraîchie : ses chiffres
        décrivent une AUTRE installation. Mieux vaut le repli honnête qu'un
        chiffre précis et faux."""
        conso, _s, _d = HC.profil_depuis_factures(facture_hiver_mad=1200)
        bloc = EH.calculer_etude_horaire(
            tranches=None, charges_fixes_mad=None,
            kwc=6.0, conso_kwh_mensuelles=conso, ville='Casablanca',
            occupation=CJ.OCCUPATION_PRESENCE)
        # Même puissance (à l'arrondi près) → accepté.
        roi = pricing.calculate_savings_roi(
            6.05, 90000.0, 130000.0, etude_horaire=bloc, **self.KWARGS)
        self.assertEqual(roi['savings_model'], 'horaire')
        # Puissance franchement différente → REJETÉ.
        for kwc in (3.0, 9.0, 12.0):
            with self.subTest(kwc=kwc):
                roi = pricing.calculate_savings_roi(
                    kwc, 90000.0, 130000.0, etude_horaire=bloc, **self.KWARGS)
                self.assertNotEqual(roi['savings_model'], 'horaire')

    def test_productible_rendu_decrit_la_production_rendue(self):
        """« production ÷ kWc » et « productible » ne peuvent pas se
        contredire sur la même page."""
        conso, _s, _d = HC.profil_depuis_factures(facture_hiver_mad=1200)
        bloc = EH.calculer_etude_horaire(
            tranches=None, charges_fixes_mad=None,
            kwc=6.0, conso_kwh_mensuelles=conso, ville='Casablanca',
            occupation=CJ.OCCUPATION_PRESENCE)
        roi = pricing.calculate_savings_roi(
            6.0, 90000.0, 130000.0, etude_horaire=bloc, **self.KWARGS)
        self.assertAlmostEqual(roi['productible'], roi['prod_kwh'] / 6.0,
                               places=3)

    def test_agricole_intouche_aucun_pourcentage(self):
        """Aucun taux d'autoconsommation ne doit apparaître sans conso ni
        batterie — le chemin agricole reste inchangé."""
        roi = pricing.calculate_savings_roi(6.0, 90000.0, 90000.0)
        self.assertEqual(roi['savings_model'], 'estimation')
        self.assertTrue(roi['savings_estimated'])


# ════════════════════════════════════════════════════════════════════════════
# L-GLITCH — LES IMPULSIONS D'APPAREIL (ordre fondateur du 24/08/2026)
# ════════════════════════════════════════════════════════════════════════════

#: Le lead-type de la mission : villa avec pompe de piscine ET climatisation,
#: les DEUX équipements dont la puissance est réellement connue. Ce sont les
#: réponses au script d'appel, pas des grandeurs choisies pour le test.
EQUIP_PISCINE_CLIM = {
    'piscine': True, 'piscine_pompe_kw': 1.1,
    'clim': True, 'clim_pieces': 5,
}


class RafalesDeriveesTest(SimpleTestCase):
    """La dérivation elle-même : durée = énergie ÷ puissance, plafond 30 min."""

    def test_duree_derivee_exacte_un_kwh_et_demi_a_trois_kw(self):
        """L'exemple du fondateur, au chiffre près : 1,5 kWh d'un appareil de
        3 kW font EXACTEMENT 30 minutes à 3 kW — une seule rafale, puisque
        c'est précisément le plafond."""
        rafale = EH.rafales_de_l_heure(1.5, 3.0)
        self.assertEqual(rafale['nb_rafales'], 1)
        self.assertAlmostEqual(rafale['duree_totale_min'], 30.0, places=9)
        self.assertAlmostEqual(rafale['duree_rafale_min'], 30.0, places=9)
        # La POSITION vient de la calibration (départ moyen mesuré à la minute
        # 26 de l'heure), plus du début d'heure posé en interim : la fenêtre
        # est donc décalée de 0,47 × la marge disponible (60 − 30 = 30 min).
        debut, fin = rafale['fenetres'][0]
        decalage = EH.RAFALE_POSITION_MESUREE * 30.0
        self.assertAlmostEqual(debut, decalage, places=9)
        self.assertAlmostEqual(fin, decalage + 30.0, places=9)
        # L'énergie rendue est celle qu'on a donnée : rien créé, rien perdu.
        self.assertAlmostEqual(rafale['energie_rafales_kwh'], 1.5, places=12)

    def test_trente_minutes_est_un_plafond_jamais_une_duree(self):
        """Correction fondateur : « j'ai dit JUSQU'À 30 min ». Sur dix mille
        couples énergie/puissance tirés au hasard, AUCUNE rafale ne dépasse
        trente minutes et aucune ne sort de son heure."""
        import random
        tirage = random.Random(20260824)
        plus_longue = 0.0
        for _ in range(10000):
            energie = tirage.uniform(0.001, 12.0)
            puissance = tirage.uniform(0.2, 9.0)
            rafale = EH.rafales_de_l_heure(energie, puissance)
            plus_longue = max(plus_longue, rafale['duree_rafale_min'])
            self.assertLessEqual(rafale['duree_rafale_min'],
                                 EH.RAFALE_PLAFOND_MINUTES + 1e-9)
            for debut, fin in rafale['fenetres']:
                self.assertGreaterEqual(debut, -1e-9)
                self.assertLessEqual(fin, 60.0 + 1e-9)
                self.assertLessEqual(debut, fin)
        # Le plafond est ATTEINT quelque part : sinon le test ne prouverait
        # qu'une borne jamais approchée.
        self.assertAlmostEqual(plus_longue, EH.RAFALE_PLAFOND_MINUTES,
                               places=6)

    def test_energie_qui_deborde_le_plafond_cycle_en_plusieurs_rafales(self):
        """L'exemple de la correction : une clim de 1,4 kW dont la couche pèse
        1,05 kWh dans l'heure ne tient pas un bloc de 45 minutes — elle CYCLE
        en deux rafales de 22,5 minutes, comme un compresseur."""
        rafale = EH.rafales_de_l_heure(1.05, 1.4)
        self.assertEqual(rafale['nb_rafales'], 2)
        self.assertAlmostEqual(rafale['duree_totale_min'], 45.0, places=9)
        self.assertAlmostEqual(rafale['duree_rafale_min'], 22.5, places=9)
        # Une rafale par demi-heure : elles ne se collent pas l'une à l'autre.
        # Chacune est posée à la position CALIBRÉE dans SA fenêtre de 30 min
        # (marge 30 − 22,5 = 7,5 min), donc les deux départs restent espacés
        # d'exactement une demi-heure.
        debuts = [round(d, 6) for d, _f in rafale['fenetres']]
        decalage = round(EH.RAFALE_POSITION_MESUREE * 7.5, 6)
        self.assertEqual(debuts, [decalage, round(decalage + 30.0, 6)])

    def test_aucune_puissance_aucune_impulsion(self):
        """Sans puissance (ou sans énergie), on ne concentre RIEN — jamais une
        puissance supposée pour faire tourner la machine."""
        self.assertIsNone(EH.rafales_de_l_heure(1.0, 0))
        self.assertIsNone(EH.rafales_de_l_heure(1.0, None))
        self.assertIsNone(EH.rafales_de_l_heure(0.0, 3.0))

    def test_profils_sont_des_donnees_calibrables_et_sourcees(self):
        """La position et la sous-structure des rafales sont des DONNÉES
        nommées, pas des littéraux dispersés : la calibration Deye remplacera
        ces lignes-là et rien d'autre. Aucun profil ne peut desserrer le
        plafond fondateur."""
        self.assertEqual(EH.PAS_FIN_MINUTES * EH.SOUS_PAS_PAR_HEURE, 60.0)
        self.assertGreaterEqual(EH.RAFALE_POSITION_MESUREE, 0.0)
        self.assertLessEqual(EH.RAFALE_POSITION_MESUREE, 1.0)
        # Le banc de calibration DIT sur quoi il a mesuré — et sa LIMITE : une
        # seule saison (août). Une position « mesurée » sans provenance ni
        # périmètre serait un chiffre posé de plus, pas une mesure.
        banc = EH.CALIBRATION_RAFALE_BANC
        self.assertEqual(banc['source'], EH.CALIBRATION_RAFALE_SOURCE)
        self.assertEqual(banc['jours_valides'], 39)
        self.assertEqual(banc['rafales_mesurees'], 510)
        self.assertEqual(banc['saison'], 'ete_seulement_aout')
        for cle, profil in EH.PROFILS_RAFALE.items():
            with self.subTest(couche=cle):
                self.assertLessEqual(profil['plafond_minutes'],
                                     EH.RAFALE_PLAFOND_MINUTES)
                self.assertTrue(profil.get('cycle'),
                                'le profil %s doit DIRE d\'où vient son '
                                'cycle (source réelle ou interim)' % cle)
                if profil.get('actif'):
                    self.assertTrue(
                        profil.get('puissance'),
                        'un profil actif doit citer la provenance de sa '
                        'puissance : %s' % cle)
        # Le chauffe-eau est l'exception DOCUMENTÉE et INERTE : rien n'est
        # collecté pour lui, donc rien ne sort.
        self.assertFalse(EH.PROFILS_RAFALE['chauffe_eau']['actif'])
        # Le véhicule électrique n'a AUCUNE entrée : sa couche porte une
        # énergie, jamais une puissance de chargeur.
        self.assertNotIn('ve', EH.PROFILS_RAFALE)


class ConservationEnergieGlitchTest(SimpleTestCase):
    """Le raffinement ne crée ni ne détruit un seul kWh."""

    def _jour(self, saison='ete', kwh_jour=20.0):
        equipements = CJ.composer_equipements(EQUIP_PISCINE_CLIM)
        conso, couches = CJ.forme_consommation_detaillee(
            kwh_jour, CJ.OCCUPATION_PRESENCE, saison=saison,
            equipements=equipements)
        prod = [0.0] * 6 + [1.0, 2.5, 4.0, 5.0, 5.5, 5.8,
                            5.8, 5.5, 5.0, 4.0, 2.5, 1.0] + [0.0] * 6
        return conso, prod, couches

    def test_la_chronologie_fine_porte_exactement_la_meme_energie(self):
        conso, prod, couches = self._jour()
        pas, _meta = EH.pas_fins_du_jour(conso, prod, couches)
        self.assertIsNotNone(pas, 'piscine + clim doivent produire des '
                                  'impulsions en été')
        self.assertAlmostEqual(sum(p['conso_kwh'] for p in pas),
                               sum(conso), places=9)
        self.assertAlmostEqual(sum(p['prod_kwh'] for p in pas),
                               sum(prod), places=9)
        self.assertAlmostEqual(sum(p['duree_h'] for p in pas), 24.0, places=9)

    def test_seules_les_heures_porteuses_sont_sous_decoupees(self):
        """Pas de 24 × 12 partout : une heure sans appareil déclaré reste UN
        pas d'une heure."""
        conso, prod, couches = self._jour()
        pas, meta = EH.pas_fins_du_jour(conso, prod, couches)
        porteuses = set(meta['heures_impulsion'])
        self.assertTrue(porteuses)
        for heure in range(24):
            etapes = [p for p in pas if p['heure'] == heure]
            attendu = EH.SOUS_PAS_PAR_HEURE if heure in porteuses else 1
            self.assertEqual(len(etapes), attendu, 'heure %d' % heure)
            # L'énergie de l'heure est conservée heure par heure, pas
            # seulement sur le total du jour.
            self.assertAlmostEqual(sum(e['conso_kwh'] for e in etapes),
                                   conso[heure], places=9)

    def test_la_production_reste_plate_dans_l_heure(self):
        """Le soleil varie LENTEMENT : lui inventer une sous-structure à cinq
        minutes ajouterait du bruit non mesuré. Seule la CHARGE commute."""
        conso, prod, couches = self._jour()
        pas, meta = EH.pas_fins_du_jour(conso, prod, couches)
        for heure in meta['heures_impulsion']:
            etapes = [p for p in pas if p['heure'] == heure]
            valeurs = {round(e['prod_kwh'], 12) for e in etapes}
            self.assertEqual(len(valeurs), 1, 'heure %d' % heure)

    def test_l_impulsion_depasse_vraiment_le_plat_qu_elle_remplace(self):
        """Le « glitch » du fondateur EXISTE dans la courbe : le pic de cinq
        minutes est strictement plus haut que l'heure lissée qu'il remplace."""
        conso, prod, couches = self._jour()
        pas, meta = EH.pas_fins_du_jour(conso, prod, couches)
        for heure in meta['heures_impulsion']:
            etapes = [p for p in pas if p['heure'] == heure]
            pic_kw = max(e['conso_kwh'] for e in etapes) / (1.0 / 12)
            self.assertGreater(pic_kw, conso[heure] * 1.05,
                               'heure %d : aucune pointe' % heure)


class GlitchSortieMoteurTest(SimpleTestCase):
    """Ce que la couche change — et ce qu'elle ne change SURTOUT pas."""

    VILLE = 'Casablanca'

    def _conso(self, mad=2500):
        conso, _source, _detail = HC.profil_depuis_factures(
            facture_hiver_mad=mad)
        return conso

    def _etude(self, **extra):
        base = dict(kwc=8.0, conso_kwh_mensuelles=self._conso(),
                    ville=self.VILLE, occupation=CJ.OCCUPATION_PRESENCE)
        base.update(extra)
        return EH.calculer_etude_horaire(**{'tranches': None, 'charges_fixes_mad': None, **base})

    #: Les clés HISTORIQUES d'un mois. Cette liste est un CONTRAT : sans
    #: équipement concentrable, la sortie du moteur ne doit pas gagner une
    #: seule clé — sinon tout le parc de devis déjà calculé change de forme.
    CLES_MOIS_HISTORIQUES = {
        'mois', 'saison', 'jours', 'production_kwh', 'consommation_kwh',
        'autoconsomme_sans_kwh', 'autoconsomme_avec_kwh', 'surplus_sans_kwh',
        'import_sans_kwh', 'economie_sans_mad', 'economie_avec_mad',
        'facture_avant_mad', 'facture_apres_sans_mad',
        'facture_apres_avec_mad', 'taux_autoconso_sans', 'taux_autoconso_avec',
        'couverture_sans', 'couverture_avec',
    }
    CLES_RACINE_HISTORIQUES = {
        'version', 'kwc', 'source_production', 'source_productible',
        'source_consommation', 'detail_consommation', 'occupation',
        'equipements_actifs', 'batterie_kwh_utile', 'mois', 'saisons',
        'annuel', 'avertissements',
    }

    def test_sans_equipement_la_sortie_est_celle_d_avant(self):
        """RÈGLE DE LA MISSION : aucun équipement déclaré ⇒ sortie
        BYTE-IDENTIQUE. Pas une clé de plus, pas un centième de différence."""
        etude = self._etude(batterie_kwh_utile=10.0)
        self.assertEqual(set(etude), self.CLES_RACINE_HISTORIQUES)
        self.assertNotIn('glitch', etude)
        for mois in etude['mois']:
            self.assertEqual(set(mois), self.CLES_MOIS_HISTORIQUES)
        for bloc in etude['saisons'].values():
            self.assertNotIn('part_glitch_sans_kwh', bloc)
            self.assertNotIn('part_glitch_avec_kwh', bloc)
        self.assertNotIn('part_glitch_sans_kwh', etude['annuel'])
        self.assertNotIn('part_glitch_avec_kwh', etude['annuel'])
        # La version du bloc historique ne bouge PAS : sa forme est inchangée.
        self.assertEqual(etude['version'], EH.ETUDE_HORAIRE_VERSION)

    def test_un_equipement_sans_puissance_ne_produit_aucune_impulsion(self):
        """« uniquement si une puissance dérivable existe, sinon rien » : le
        véhicule électrique porte des kWh et aucune puissance de chargeur, le
        chauffe-eau ne porte rien du tout."""
        equipements = CJ.composer_equipements({
            'voiture_electrique': True, 've_km_semaine': 300,
            'chauffe_eau_electrique': True,
        })
        self.assertIn('ve', equipements)
        etude = self._etude(equipements=equipements, batterie_kwh_utile=10.0)
        self.assertNotIn('glitch', etude)
        self.assertEqual(set(etude['mois'][0]), self.CLES_MOIS_HISTORIQUES)

    def test_piscine_et_clim_declarees_font_apparaitre_le_bloc(self):
        etude = self._etude(
            equipements=CJ.composer_equipements(EQUIP_PISCINE_CLIM),
            batterie_kwh_utile=10.0)
        self.assertIn('glitch', etude)
        glitch = etude['glitch']
        self.assertEqual(glitch['methode'], 'impulsions_derivees')
        self.assertEqual(sorted(glitch['couches']), ['clim', 'piscine'])
        self.assertEqual(glitch['plafond_rafale_minutes'],
                         EH.RAFALE_PLAFOND_MINUTES)
        self.assertEqual(glitch['pas_minutes'], EH.PAS_FIN_MINUTES)
        # La sortie servie CITE le banc de mesure — plus un interim posé.
        self.assertEqual(glitch['position_source'],
                         EH.CALIBRATION_RAFALE_SOURCE)
        self.assertEqual(glitch['position_rafale_fenetre'],
                         EH.RAFALE_POSITION_MESUREE)
        self.assertEqual(glitch['porte_sur'], ['sans', 'avec'])
        self.assertGreater(etude['annuel']['part_glitch_sans_kwh'], 0.0)

    def test_le_glitch_ne_fait_que_RETIRER_de_l_autoconsommation(self):
        """Le lissage horaire SURESTIME l'autoconsommation directe : la
        résolution fine ne peut donc que la faire baisser, jamais monter
        (Jensen — le minimum d'une somme dépasse la somme des minimums)."""
        etude = self._etude(
            equipements=CJ.composer_equipements(EQUIP_PISCINE_CLIM),
            batterie_kwh_utile=10.0)
        for mois in etude['mois']:
            with self.subTest(mois=mois['mois']):
                self.assertGreaterEqual(mois['part_glitch_sans_kwh'], 0.0)
                self.assertGreaterEqual(mois['part_glitch_avec_kwh'], 0.0)
                self.assertGreaterEqual(mois['part_glitch_batterie_kwh'], 0.0)
                # Ce que l'impulsion retire au « sans » part SOIT au réseau
                # (perte du « avec »), SOIT dans la batterie — jamais nulle
                # part.
                self.assertAlmostEqual(
                    mois['part_glitch_sans_kwh'],
                    mois['part_glitch_batterie_kwh']
                    + mois['part_glitch_avec_kwh'], places=1)

    def test_le_glitch_frappe_AUSSI_l_option_sans_batterie(self):
        """PRÉCISION FONDATEUR (24/08/2026) : « je ne veux pas que tu appliques
        ces glitchs que sur le avec batterie, il faudra aussi le sans
        batterie ». Les impulsions vivent dans la COURBE DE CONSOMMATION du
        jour type — la variante SANS batterie intègre contre la même courbe
        hachée, et son économie BAISSE elle aussi. C'est l'honnêteté voulue :
        le modèle lissé la surestimait."""
        etude = self._etude(
            equipements=CJ.composer_equipements(EQUIP_PISCINE_CLIM),
            batterie_kwh_utile=10.0)
        annuel = etude['annuel']
        # L'effet sur le SANS n'est pas résiduel : il est strictement positif,
        # en kWh comme en dirhams.
        self.assertGreater(annuel['part_glitch_sans_kwh'], 0.0)
        self.assertGreater(annuel['part_glitch_sans_mad'], 0.0)
        # EN kWh, il frappe le SANS au moins aussi fort que le AVEC : la
        # batterie ne peut que rattraper de l'énergie, jamais en détruire.
        # (En DIRHAMS, ce n'est PAS garanti — voir
        # ``test_la_falaise_selective_peut_inverser_le_verdict_en_dirhams``.)
        self.assertGreaterEqual(annuel['part_glitch_sans_kwh'],
                                annuel['part_glitch_avec_kwh'] - 1e-9)

        # Même chose SANS aucune batterie au devis : l'effet reste entier.
        sans_stockage = self._etude(
            equipements=CJ.composer_equipements(EQUIP_PISCINE_CLIM),
            batterie_kwh_utile=0)
        self.assertGreater(sans_stockage['annuel']['part_glitch_sans_kwh'],
                           0.0)
        self.assertGreater(sans_stockage['annuel']['part_glitch_sans_mad'],
                           0.0)

    def test_l_ecart_avec_moins_sans_grandit_avec_les_impulsions(self):
        """Rendre les pointes visibles RENFORCE l'argument batterie, et d'un
        montant exactement mesuré : l'écart « avec − sans » grandit de
        ``part_glitch_batterie_kwh``, c'est-à-dire de ce que la batterie
        rattrape vraiment. Aucun argument commercial n'est fabriqué : il est
        DÉRIVÉ."""
        etude = self._etude(
            equipements=CJ.composer_equipements(EQUIP_PISCINE_CLIM),
            batterie_kwh_utile=10.0)
        annuel = etude['annuel']
        gain_batterie = annuel['part_glitch_batterie_kwh']
        self.assertGreater(gain_batterie, 0.0)
        # L'IDENTITÉ : écart_fin − écart_lissé = part_glitch_sans −
        # part_glitch_avec = ce que la batterie rattrape.
        self.assertAlmostEqual(
            annuel['part_glitch_sans_kwh'] - annuel['part_glitch_avec_kwh'],
            gain_batterie, places=1)
        # Et la batterie reste ce qu'elle a toujours été : jamais moins bonne.
        self.assertGreaterEqual(annuel['economie_avec_mad'],
                                annuel['economie_sans_mad'] - 1e-6)

    def test_la_falaise_selective_peut_inverser_le_verdict_en_dirhams(self):
        """CE N'EST PAS UN BUG — c'est la grille SÉLECTIVE marocaine, et il
        faut que quelqu'un le sache avant de « corriger » ce comportement.

        En ÉNERGIE, la batterie rattrape toujours une part de ce que les
        impulsions retirent : ``part_glitch_sans_kwh ≥ part_glitch_avec_kwh``,
        toujours. En ARGENT, non : sur la grille sélective, redescendre sous
        une marche re-tarife TOUT le mois. Quand le résiduel de la variante
        AVEC batterie se tient JUSTE au-dessus d'une marche, les impulsions le
        poussent de l'autre côté et lui coûtent PLUS de dirhams qu'au « sans »,
        pourtant plus gourmand en kWh.

        La leçon commerciale est l'inverse d'un défaut : elle DURCIT l'argument
        de DIM2 — il faut dimensionner le stockage pour atterrir FRANCHEMENT
        sous la marche, pas la frôler, parce que les pointes d'appareil mangent
        la marge qui vous y tenait.

        LE CAS A ÉTÉ RE-CALIBRÉ LE 21/09/2026, ET VOICI POURQUOI. Il tenait sur
        14 kWc + 15 kWh, où juillet frôlait une marche. Or le phénomène est
        KNIFE-EDGE par nature (c'est tout son propos), et le passage du Maroc à
        UTC+0 le 20/09/2026 — décret n° 2.26.530 — décale la courbe de
        production d'une heure par rapport aux silhouettes de consommation, qui
        sont en heures LOCALES : le résiduel de juillet a quitté le bord de la
        marche et plus aucun mois ne s'inversait. Le moteur n'a pas bougé d'une
        ligne ; c'est le point d'observation qu'il fallait redéplacer sur le
        bord. Le cas retenu — 16 kWc + 20 kWh — a été choisi parce qu'il
        montre l'inversion SOUS LES DEUX régimes horaires (mesuré : à UTC+0,
        juin sort à ~544 kWh contre la marche des 500 et l'écart vaut ~+92 MAD ;
        à UTC+1, ce sont juillet et août, ~+30 MAD) : le test ne redeviendra
        donc pas rouge selon la base de fuseaux de la machine qui le joue.
        """
        conso, _s, _d = HC.profil_depuis_factures(
            facture_hiver_mad=2500, facture_ete_mad=4000, ete_differente=True)
        etude = EH.calculer_etude_horaire(
            tranches=None, charges_fixes_mad=None,
            kwc=16.0, conso_kwh_mensuelles=conso, ville=self.VILLE,
            occupation=CJ.OCCUPATION_PRESENCE,
            equipements=CJ.composer_equipements(EQUIP_PISCINE_CLIM),
            batterie_kwh_utile=20.0)
        mois_inverses = [
            m for m in etude['mois']
            if m['part_glitch_avec_mad'] > m['part_glitch_sans_mad'] + 0.5]
        self.assertTrue(
            mois_inverses,
            'ce cas est justement celui où la falaise inverse le verdict en '
            'dirhams : s\'il ne le fait plus, le barème ou la couche a bougé')
        for mois in mois_inverses:
            with self.subTest(mois=mois['mois']):
                # L'inversion est bien MONÉTAIRE seulement : en kWh, le
                # « avec » perd toujours moins.
                self.assertLessEqual(mois['part_glitch_avec_kwh'],
                                     mois['part_glitch_sans_kwh'] + 1e-9)
        # Et malgré tout, la batterie reste globalement gagnante.
        self.assertGreater(etude['annuel']['economie_avec_mad'],
                           etude['annuel']['economie_sans_mad'])

    def test_le_total_de_kwh_ne_bouge_pas_d_un_iota(self):
        """Un RAFFINEMENT, pas un nouveau calcul : à équipements identiques,
        la production et la consommation annuelles sont les mêmes que sans la
        couche fine (seule leur RENCONTRE change)."""
        equipements = CJ.composer_equipements(EQUIP_PISCINE_CLIM)
        etude = self._etude(equipements=equipements, batterie_kwh_utile=10.0)
        jours, _avert, _src = EH.jours_types_annee(
            kwc=8.0, conso_kwh_mensuelles=self._conso(), ville=self.VILLE,
            occupation=CJ.OCCUPATION_PRESENCE, equipements=equipements)
        conso_attendue = sum(j['conso_mois_kwh'] for j in jours)
        prod_attendue = sum(j['prod_mois_kwh'] for j in jours)
        self.assertAlmostEqual(etude['annuel']['consommation_kwh'],
                               round(conso_attendue, 2), places=1)
        self.assertAlmostEqual(etude['annuel']['production_kwh'],
                               round(prod_attendue, 2), places=1)

    def test_les_monotonies_survivent_a_la_couche_fine(self):
        """Les invariants du moteur restent vrais avec les impulsions : plus
        de kWc ⇒ plus de production, batterie ⇒ jamais moins d'économie, et
        jamais plus d'économie que la facture."""
        equipements = CJ.composer_equipements(EQUIP_PISCINE_CLIM)
        precedent = 0.0
        for kwc in (4.0, 6.0, 8.0, 12.0):
            etude = self._etude(kwc=kwc, equipements=equipements,
                                batterie_kwh_utile=10.0)
            annuel = etude['annuel']
            self.assertGreater(annuel['production_kwh'], precedent)
            precedent = annuel['production_kwh']
            self.assertGreaterEqual(annuel['economie_avec_mad'],
                                    annuel['economie_sans_mad'] - 1e-6)
            self.assertLessEqual(annuel['economie_sans_mad'],
                                 annuel['facture_avant_mad'] + 1e-6)
            self.assertLessEqual(annuel['autoconsomme_sans_kwh'],
                                 annuel['autoconsomme_avec_kwh'] + 1e-6)

    def test_le_balayage_stockage_voit_les_memes_impulsions(self):
        """SOURCE UNIQUE (DIM2) : un balayage resté à l'heure pendant que
        l'étude descend à cinq minutes recommanderait une capacité calibrée sur
        un client qui n'existe pas."""
        equipements = CJ.composer_equipements(EQUIP_PISCINE_CLIM)
        commun = dict(kwc=8.0, conso_kwh_mensuelles=self._conso(),
                      ville=self.VILLE, occupation=CJ.OCCUPATION_PRESENCE,
                      equipements=equipements)
        balayage = EH.balayer_stockage_horaire(capacites_kwh=[10.0], **commun)
        etude = EH.calculer_etude_horaire(
            batterie_kwh_utile=10.0,
            **{'tranches': None, 'charges_fixes_mad': None, **commun})
        self.assertIsNotNone(balayage)
        palier = balayage['paliers'][0]
        self.assertAlmostEqual(palier['autoconsomme_kwh'],
                               etude['annuel']['autoconsomme_avec_kwh'],
                               delta=0.5)


class BatterieDevantLaPointeTest(SimpleTestCase):
    """La batterie ne sert la pointe qu'à hauteur de ce que sa fiche PROUVE."""

    VILLE = 'Casablanca'

    def _commun(self, **extra):
        conso, _s, _d = HC.profil_depuis_factures(facture_hiver_mad=2500)
        base = dict(kwc=8.0, conso_kwh_mensuelles=conso, ville=self.VILLE,
                    occupation=CJ.OCCUPATION_PRESENCE,
                    equipements=CJ.composer_equipements(EQUIP_PISCINE_CLIM),
                    batterie_kwh_utile=10.0)
        base.update(extra)
        return base

    def test_sans_puissance_publiee_la_pointe_n_est_pas_servie(self):
        """RÈGLE CONSERVATRICE DU FONDATEUR, et la PREUVE qu'elle mord.

        Aucune fiche du catalogue ne publie de puissance de DÉCHARGE (le modèle
        porte ``bat_max_charge_kw``, une puissance de CHARGE) : le moteur refuse
        donc de créditer le stockage d'une performance que rien ne prouve. Sur
        un jour de juillet réel, une décharge non bornée ferait restituer près
        du double — ces kWh-là, on ne les annonce pas.

        NUANCE HONNÊTE : la batterie ne récupère pas RIEN pour autant. Elle ne
        SUIT PAS la pointe, mais l'autoconsommation directe ayant baissé, il
        reste plus de surplus à CHARGER dans la journée — et ce surplus-là, elle
        le rend le soir. La reprise est donc réelle mais MINORITAIRE : l'essentiel
        du dépassement part bien au réseau."""
        etude = EH.calculer_etude_horaire(**{'tranches': None, 'charges_fixes_mad': None, **self._commun()})
        glitch = etude['glitch']
        self.assertIsNone(glitch['batterie_puissance_decharge_kw'])
        self.assertEqual(glitch['batterie_puissance_decharge_source'],
                         'aucune_publiee_regle_conservatrice')
        annuel = etude['annuel']
        self.assertGreater(annuel['part_glitch_avec_kwh'],
                           annuel['part_glitch_batterie_kwh'],
                           'la pointe doit majoritairement tirer du réseau')

        # La borne MORD : sur le jour type de juillet, laisser la batterie
        # suivre la pointe lui ferait restituer strictement plus.
        commun = self._commun()
        jours, _avert, _src = EH.jours_types_annee(
            kwc=commun['kwc'],
            conso_kwh_mensuelles=commun['conso_kwh_mensuelles'],
            ville=commun['ville'], occupation=commun['occupation'],
            equipements=commun['equipements'])
        juillet = [j for j in jours if j['mois'] == 7][0]
        self.assertIsNotNone(juillet['pas_fins'])
        conservatrice = EH.simuler_batterie_pas_fins(juillet['pas_fins'], 10.0)
        sans_borne = EH.simuler_batterie_pas_fins(
            juillet['pas_fins'], 10.0, puissance_decharge_kw=1e6)
        self.assertLess(conservatrice['restitue_kwh'],
                        sans_borne['restitue_kwh'] * 0.75,
                        'la règle conservatrice doit vraiment retenir la '
                        'batterie, pas être un no-op décoratif')

    def test_une_puissance_publiee_borne_vraiment_la_decharge(self):
        """Le jour où une fiche publiera sa décharge, le moteur s'en sert — et
        une banque plus « lente » restitue strictement moins, jamais plus que
        sa puissance × la durée des heures déficitaires."""
        conso = [0.4] * 6 + [0.3] * 6 + [0.3] * 6 + [3.0] * 6
        prod = [0.0] * 7 + [1.5, 3.0, 4.0, 4.5, 4.5,
                            4.5, 4.0, 3.0, 1.5] + [0.0] * 8
        pas = [{'heure': h, 'duree_h': 1.0, 'conso_kwh': conso[h],
                'prod_kwh': prod[h],
                'plafond_decharge_kw': max(0.0, conso[h] - prod[h])}
               for h in range(24)]
        libre = EH.simuler_batterie_pas_fins(pas, 12.0)
        bride = EH.simuler_batterie_pas_fins(pas, 12.0,
                                             puissance_decharge_kw=0.5)
        self.assertLess(bride['restitue_kwh'], libre['restitue_kwh'])
        heures_deficit = sum(1 for h in range(24) if conso[h] > prod[h])
        self.assertLessEqual(bride['restitue_kwh'],
                             0.5 * heures_deficit + 1e-9)
        # Monotone : plus lente encore ⇒ restitue encore moins.
        plus_lente = EH.simuler_batterie_pas_fins(
            pas, 12.0, puissance_decharge_kw=0.2)
        self.assertLess(plus_lente['restitue_kwh'], bride['restitue_kwh'])

    def test_sur_un_jour_sans_impulsion_la_fine_egale_l_horaire(self):
        """La borne conservatrice est NON CONTRAIGNANTE au pas horaire : c'est
        ce qui garantit que rien ne bouge sans équipement déclaré."""
        conso = [0.5] * 6 + [1.2] * 10 + [2.4] * 8
        prod = [0.0] * 6 + [0.5, 1.5, 3.0, 4.0, 4.5, 4.8,
                            4.8, 4.5, 4.0, 3.0, 1.5, 0.5] + [0.0] * 6
        pas = [{'heure': h, 'duree_h': 1.0, 'conso_kwh': conso[h],
                'prod_kwh': prod[h],
                'plafond_decharge_kw': max(0.0, conso[h] - prod[h])}
               for h in range(24)]
        for capacite in (0.0, 5.0, 10.0, 30.0):
            with self.subTest(capacite=capacite):
                horaire = EH.simuler_batterie_jour(conso, prod, capacite)
                fine = EH.simuler_batterie_pas_fins(pas, capacite)
                for cle in ('restitue_kwh', 'charge_kwh',
                            'capacite_utilisee_kwh'):
                    self.assertAlmostEqual(fine[cle], horaire[cle], places=9)
        # Et l'autoconsommation directe aussi.
        self.assertAlmostEqual(
            EH.recouvrement_pas_fins(pas),
            sum(min(conso[h], prod[h]) for h in range(24)), places=9)

    def test_le_rendement_aller_retour_tient_toujours(self):
        """Même à cinq minutes : restitué ≤ 0,90 × chargé."""
        etude = EH.calculer_etude_horaire(**{
            'tranches': None, 'charges_fixes_mad': None,
            **self._commun(kwc=12.0)})
        for mois in etude['mois']:
            self.assertLessEqual(mois['autoconsomme_avec_kwh'],
                                 min(mois['production_kwh'],
                                     mois['consommation_kwh']) + 1e-6)


# ════════════════════════════════════════════════════════════════════════════
# L-DECH — LA PUISSANCE DE DÉCHARGE : PAR PACK, × QUANTITÉ, ET BORNÉE PAR LE
# PORT BATTERIE DE L'ONDULEUR
# ════════════════════════════════════════════════════════════════════════════

class BorneDechargeDesPacksTest(SimpleTestCase):
    """La pointe servie est bornée — par les packs, par le port, par les deux.

    Fonctions PURES : aucun ORM, aucune fiche en base. Les valeurs employées
    sont celles que ``seed_catalogue`` seede depuis les datasheets (Dyness
    DL5.0C / Powerbox Pro : 100 A × 51,2 V = 5,12 kW ; port Deye SUN-5K :
    120 A × 51,2 V = 6,14 kW), mais ce qui est épinglé ici est le COMPORTEMENT
    du moteur face à une borne, pas le catalogue.
    """

    #: Un jour où la pointe du soir vaut 6 kW — le cas nommé par le fondateur.
    POINTE_KW = 6.0
    HEURES_POINTE = 4

    def _pas_pointe(self, pointe_kw=None, prod_kw=6.0):
        """24 h à pas HORAIRE : production le jour, pointe franche le soir.

        Un pas d'une heure fait coïncider kW et kWh, si bien que les kWh
        servis se lisent directement en puissance — c'est ce qui permet
        d'épingler « 5,12 kW servis, 0,88 kW au réseau » sans arithmétique
        cachée.

        ``prod_kw`` se remonte quand la pointe testée est plus haute : ces
        tests épinglent une borne de PUISSANCE, il faut donc que l'ÉNERGIE
        stockée ne soit jamais le facteur limitant — sinon le manque à l'appel
        mesurerait la taille de la banque et non le débit de la fiche.
        """
        pointe = self.POINTE_KW if pointe_kw is None else pointe_kw
        conso = [0.2] * 24
        prod = [0.0] * 24
        for heure in range(9, 16):
            prod[heure] = prod_kw
        for heure in range(19, 19 + self.HEURES_POINTE):
            conso[heure] = pointe
        return [{'heure': h, 'duree_h': 1.0, 'conso_kwh': conso[h],
                 'prod_kwh': prod[h],
                 'plafond_decharge_kw': max(0.0, conso[h] - prod[h])}
                for h in range(24)]

    @staticmethod
    def _besoin(pas):
        return sum(max(0.0, p['conso_kwh'] - p['prod_kwh']) for p in pas)

    def test_pointe_six_kw_servie_a_hauteur_de_la_fiche(self):
        """LE CAS DU FONDATEUR : pointe 6 kW, décharge fichée 5,12 kW ⇒ 5,12
        servis par la batterie et 0,88 kW qui partent au réseau, heure après
        heure. Un kW de plus serait une performance que la datasheet ne
        publie pas."""
        pas = self._pas_pointe()
        resultat = EH.simuler_batterie_pas_fins(
            pas, 40.0, puissance_decharge_kw=5.12)
        # Ce qui MANQUE à l'appel est exactement le dépassement de la borne :
        # 0,88 kW × 4 heures de pointe, et rien d'autre.
        self.assertAlmostEqual(
            self._besoin(pas) - resultat['restitue_kwh'],
            self.HEURES_POINTE * (self.POINTE_KW - 5.12), places=6)

    def test_deux_packs_servent_deux_fois_la_decharge_unitaire(self):
        """« n'oublie pas de considérer le cas avec deux batteries où c'est
        100 A par batterie » : deux Dyness 10 kWh servent 10,24 kW, pas 5,12.
        La pointe de 6 kW est alors intégralement couverte."""
        pas = self._pas_pointe()
        un = EH.simuler_batterie_pas_fins(pas, 40.0,
                                          puissance_decharge_kw=5.12)
        deux = EH.simuler_batterie_pas_fins(pas, 40.0,
                                            puissance_decharge_kw=2 * 5.12)
        self.assertGreater(deux['restitue_kwh'], un['restitue_kwh'])
        # Avec 10,24 kW disponibles, plus rien de la pointe ne part au réseau.
        self.assertAlmostEqual(deux['restitue_kwh'], self._besoin(pas),
                               places=6)

    def test_composition_mixte_additionne_deux_fiches_differentes(self):
        """Un 10 kWh + un 5 kWh : la borne est la SOMME des deux fiches, pas
        la plus petite (l'ancienne lecture prenait le min) et pas deux fois la
        plus grande."""
        pas = self._pas_pointe(pointe_kw=12.0, prod_kw=12.0)
        dix = 5.12          # Powerbox Pro 10,24 kWh — 100 A × 51,2 V
        cinq = 5.12         # DL5.0C 4,8 kWh — 100 A × 51,2 V aussi
        mixte = EH.simuler_batterie_pas_fins(
            pas, 80.0, puissance_decharge_kw=dix + cinq)
        plus_petite = EH.simuler_batterie_pas_fins(
            pas, 80.0, puissance_decharge_kw=min(dix, cinq))
        self.assertGreater(mixte['restitue_kwh'], plus_petite['restitue_kwh'])
        self.assertAlmostEqual(
            self._besoin(pas) - mixte['restitue_kwh'],
            self.HEURES_POINTE * (12.0 - (dix + cinq)), places=6)

    def test_quantite_un_est_inchangee(self):
        """Épingle anti-régression : à quantité 1, la borne est EXACTEMENT la
        valeur de fiche — la somme sur les lignes ne multiplie rien quand il
        n'y a qu'un seul pack."""
        pas = self._pas_pointe()
        self.assertEqual(
            EH.simuler_batterie_pas_fins(
                pas, 40.0, puissance_decharge_kw=5.12)['restitue_kwh'],
            EH.simuler_batterie_pas_fins(
                pas, 40.0, puissance_decharge_kw=1 * 5.12)['restitue_kwh'])

    def test_le_port_de_l_onduleur_borne_sous_les_packs(self):
        """Deux packs à 5,12 kW derrière un port de 3,3 kW ne servent que
        3,3 kW : le chemin batterie vaut MIN(packs, port)."""
        pas = self._pas_pointe()
        resultat = EH.simuler_batterie_pas_fins(
            pas, 40.0, puissance_decharge_kw=2 * 5.12,
            puissance_decharge_onduleur_kw=3.3)
        self.assertAlmostEqual(
            self._besoin(pas) - resultat['restitue_kwh'],
            self.HEURES_POINTE * (self.POINTE_KW - 3.3), places=6)
        # Strictement moins que sans le port : la borne MORD.
        sans_port = EH.simuler_batterie_pas_fins(
            pas, 40.0, puissance_decharge_kw=2 * 5.12)
        self.assertLess(resultat['restitue_kwh'], sans_port['restitue_kwh'])

    def test_port_onduleur_nul_laisse_la_seule_borne_des_packs(self):
        """PIN : fiche onduleur non renseignée ⇒ SEULE la borne des packs
        s'applique, au kWh près. Un champ vide ne borne rien."""
        pas = self._pas_pointe()
        attendu = EH.simuler_batterie_pas_fins(
            pas, 40.0, puissance_decharge_kw=5.12)
        for vide in (None, 0, 0.0):
            with self.subTest(port=vide):
                obtenu = EH.simuler_batterie_pas_fins(
                    pas, 40.0, puissance_decharge_kw=5.12,
                    puissance_decharge_onduleur_kw=vide)
                self.assertAlmostEqual(obtenu['restitue_kwh'],
                                       attendu['restitue_kwh'], places=12)

    def test_le_port_borne_meme_sous_la_regle_conservatrice(self):
        """Ne pas connaître un goulot n'efface pas l'autre : sans décharge de
        pack publiée, la règle conservatrice s'applique ET le port continue de
        border."""
        pas = self._pas_pointe()
        conservatrice = EH.simuler_batterie_pas_fins(pas, 40.0)
        avec_port = EH.simuler_batterie_pas_fins(
            pas, 40.0, puissance_decharge_onduleur_kw=1.0)
        self.assertLess(avec_port['restitue_kwh'],
                        conservatrice['restitue_kwh'])

    def test_aucune_borne_publiee_garde_la_regle_conservatrice(self):
        """PIN de non-régression : champs NULL partout ⇒ comportement
        strictement identique à celui d'avant L-DECH."""
        pas = self._pas_pointe()
        self.assertEqual(
            EH.simuler_batterie_pas_fins(pas, 40.0)['restitue_kwh'],
            EH.simuler_batterie_pas_fins(
                pas, 40.0, puissance_decharge_kw=None,
                puissance_decharge_onduleur_kw=None,
                puissance_charge_kw=None)['restitue_kwh'])


class _LigneFactice:
    """Une ligne de devis/composition réduite à ce que le lecteur regarde."""

    def __init__(self, designation, quantite, specs):
        self.designation = designation
        self.quantite = quantite
        self.produit = object()
        self.specs = specs


class LectureDesPuissancesDeLaCompositionTest(SimpleTestCase):
    """``puissances_batterie_des_lignes`` — LA source unique, et son
    arithmétique : Σ (fiche × quantité), puis min(packs, port).

    Les fiches sont simulées : ce qui est épinglé ici est la LECTURE, pas le
    catalogue (celui-ci est épinglé dans ``apps.stock.tests``).
    """

    BAT_10 = {'max_decharge_kw': 5.12, 'max_charge_kw': 5.12}
    BAT_5 = {'max_decharge_kw': 5.12, 'max_charge_kw': 3.84}
    OND_5M = {'bat_max_decharge_kw': 6.14, 'bat_max_charge_kw': 6.14}

    def _lire(self, *lignes):
        from unittest import mock
        table = {ligne.produit: ligne.specs for ligne in lignes}
        with mock.patch('apps.stock.selectors.specs_for_produit',
                        side_effect=lambda p: table.get(p, {})):
            return BL.puissances_batterie_des_lignes(list(lignes))

    def test_un_seul_pack_rend_sa_valeur_de_fiche(self):
        resultat = self._lire(
            _LigneFactice('Batterie Dyness 10 kWh', 1, self.BAT_10))
        self.assertAlmostEqual(resultat['packs_decharge_kw'], 5.12)
        self.assertAlmostEqual(resultat['decharge_kw'], 5.12)
        self.assertEqual(resultat['decharge_source'], 'fiche:max_decharge_kw')

    def test_deux_packs_sur_UNE_ligne_additionnent_la_quantite(self):
        """« avec deux batteries c'est 100 A par batterie » — la quantité de
        la ligne multiplie, elle ne se contente pas de compter pour un."""
        resultat = self._lire(
            _LigneFactice('Batterie Dyness 10 kWh', 2, self.BAT_10))
        self.assertAlmostEqual(resultat['packs_decharge_kw'], 2 * 5.12)

    def test_composition_mixte_somme_deux_fiches_differentes(self):
        """Un 10 kWh + un 5 kWh : chaque unité à SA valeur de fiche. L'ancienne
        lecture prenait le MIN — elle aurait rendu 3,84 kW en charge au lieu
        de 8,96."""
        resultat = self._lire(
            _LigneFactice('Batterie Dyness 10 kWh', 1, self.BAT_10),
            _LigneFactice('Batterie Dyness 5 kWh', 1, self.BAT_5))
        self.assertAlmostEqual(resultat['packs_decharge_kw'], 5.12 + 5.12)
        self.assertAlmostEqual(resultat['packs_charge_kw'], 5.12 + 3.84)

    def test_le_port_de_l_onduleur_est_lu_et_borne_le_minimum(self):
        """Deux packs (10,24 kW) derrière un port de 6,14 kW ⇒ la borne servie
        est 6,14, et la sortie DIT que c'est le port qui a mordu."""
        resultat = self._lire(
            _LigneFactice('Batterie Dyness 10 kWh', 2, self.BAT_10),
            _LigneFactice('Onduleur Hybride Deye 5 kW', 1, self.OND_5M))
        self.assertAlmostEqual(resultat['packs_decharge_kw'], 10.24)
        self.assertAlmostEqual(resultat['ond_decharge_kw'], 6.14)
        self.assertAlmostEqual(resultat['decharge_kw'], 6.14)
        self.assertEqual(resultat['decharge_source'],
                         'fiche:ond_bat_max_decharge_kw')

    def test_deux_onduleurs_offrent_deux_ports(self):
        """La quantité compte des DEUX côtés : deux onduleurs, deux ports."""
        resultat = self._lire(
            _LigneFactice('Batterie Dyness 10 kWh', 4, self.BAT_10),
            _LigneFactice('Onduleur Hybride Deye 5 kW', 2, self.OND_5M))
        self.assertAlmostEqual(resultat['ond_decharge_kw'], 2 * 6.14)
        self.assertAlmostEqual(resultat['decharge_kw'], 2 * 6.14)

    def test_une_fiche_muette_compte_pour_zero_jamais_pour_une_supposition(self):
        """Un pack dont la fiche ne publie rien n'apporte AUCUN kW prouvé —
        on ne lui prête pas la valeur de son voisin."""
        resultat = self._lire(
            _LigneFactice('Batterie Dyness 10 kWh', 1, self.BAT_10),
            _LigneFactice('Batterie exotique sans fiche', 3, {}))
        self.assertAlmostEqual(resultat['packs_decharge_kw'], 5.12)

    def test_aucune_fiche_du_tout_garde_la_regle_conservatrice(self):
        resultat = self._lire(
            _LigneFactice('Batterie exotique sans fiche', 2, {}))
        self.assertIsNone(resultat['decharge_kw'])
        self.assertIsNone(resultat['packs_decharge_kw'])
        self.assertEqual(resultat['decharge_source'],
                         'aucune_publiee_regle_conservatrice')

    def test_les_lignes_hors_sujet_sont_ignorees(self):
        """Un panneau ou une structure ne porte aucune puissance de batterie —
        et un onduleur RÉSEAU, dont la fiche est muette, n'en porte pas non
        plus."""
        resultat = self._lire(
            _LigneFactice('Panneau 710 Wc', 20,
                          {'pmax_wc': 710, 'max_decharge_kw': 99}),
            _LigneFactice('Onduleur Réseau Huawei 100 kW', 1, {}),
            _LigneFactice('Batterie Dyness 10 kWh', 1, self.BAT_10))
        self.assertAlmostEqual(resultat['packs_decharge_kw'], 5.12)
        self.assertIsNone(resultat['ond_decharge_kw'])

    def test_les_roles_de_composition_priment_sur_les_libelles(self):
        """Le balayage DIM2 passe les rôles rendus par
        ``composition_residentielle`` : ils doivent sélectionner les mêmes
        lignes que le classifieur de libellés."""
        lignes = [_LigneFactice('un nom qui ne dit rien', 2, self.BAT_10),
                  _LigneFactice('un autre nom muet', 1, self.OND_5M)]
        from unittest import mock
        table = {ligne.produit: ligne.specs for ligne in lignes}
        with mock.patch('apps.stock.selectors.specs_for_produit',
                        side_effect=lambda p: table.get(p, {})):
            resultat = BL.puissances_batterie_des_lignes(
                lignes, roles=['batterie', 'onduleur_hybride'])
        self.assertAlmostEqual(resultat['packs_decharge_kw'], 2 * 5.12)
        self.assertAlmostEqual(resultat['ond_decharge_kw'], 6.14)

    def test_quantite_nulle_n_apporte_rien(self):
        resultat = self._lire(
            _LigneFactice('Batterie Dyness 10 kWh', 0, self.BAT_10))
        self.assertIsNone(resultat['packs_decharge_kw'])


class BorneChargeDuCheminBatterieTest(SimpleTestCase):
    """« un surplus de 8 kW ne charge pas plus vite que le port ne l'admet »."""

    HEURES_SURPLUS = 6

    def _profil_surplus(self):
        """24 h à FORT surplus diurne : 8 kW nets pendant six heures."""
        conso = [0.2] * 24
        prod = [0.0] * 24
        for heure in range(9, 9 + self.HEURES_SURPLUS):
            prod[heure] = 8.2        # 8,0 kW nets une fois la conso servie
        for heure in range(19, 23):
            conso[heure] = 3.0
        return conso, prod

    def _pas_surplus(self):
        conso, prod = self._profil_surplus()
        return [{'heure': h, 'duree_h': 1.0, 'conso_kwh': conso[h],
                 'prod_kwh': prod[h],
                 'plafond_decharge_kw': max(0.0, conso[h] - prod[h])}
                for h in range(24)]

    def test_le_surplus_horaire_est_borne_par_la_puissance_de_charge(self):
        """8 kW de surplus derrière un port de 2 kW ⇒ l'énergie chargée du pas
        est bornée à 2 kWh, pas 8."""
        pas = self._pas_surplus()
        libre = EH.simuler_batterie_pas_fins(pas, 40.0)
        bride = EH.simuler_batterie_pas_fins(pas, 40.0,
                                             puissance_charge_kw=2.0)
        self.assertLess(bride['charge_kwh'], libre['charge_kwh'])
        self.assertLessEqual(bride['charge_kwh'],
                             2.0 * self.HEURES_SURPLUS + 1e-9)
        # Monotone : plus étroit encore ⇒ charge encore moins.
        plus_etroit = EH.simuler_batterie_pas_fins(pas, 40.0,
                                                   puissance_charge_kw=1.0)
        self.assertLess(plus_etroit['charge_kwh'], bride['charge_kwh'])

    def test_l_invariant_rendement_tient_sous_la_borne_de_charge(self):
        """restitué ≤ 0,90 × chargé — la borne de charge ne le casse pas."""
        pas = self._pas_surplus()
        for borne in (None, 8.0, 5.12, 2.0, 1.0, 0.4):
            with self.subTest(charge_kw=borne):
                resultat = EH.simuler_batterie_pas_fins(
                    pas, 40.0, puissance_charge_kw=borne)
                self.assertLessEqual(
                    resultat['restitue_kwh'],
                    pricing.BATTERY_ROUNDTRIP * resultat['charge_kwh'] + 1e-9)

    def test_la_borne_de_charge_vaut_aussi_au_pas_horaire(self):
        """Le remplissage est un flux soutenu, pas une pointe : il se borne
        aussi dans le simulateur HORAIRE, celui qui sert les devis sans
        équipement déclaré."""
        conso, prod = self._profil_surplus()
        libre = EH.simuler_batterie_jour(conso, prod, 40.0)
        bride = EH.simuler_batterie_jour(conso, prod, 40.0,
                                         puissance_charge_kw=2.0)
        self.assertLess(bride['charge_kwh'], libre['charge_kwh'])
        self.assertLessEqual(bride['charge_kwh'],
                             2.0 * self.HEURES_SURPLUS + 1e-9)

    def test_charge_non_publiee_ne_borne_rien(self):
        """PIN : sans puissance de charge publiée, le simulateur horaire rend
        EXACTEMENT ce qu'il rendait avant L-DECH."""
        conso = [1.0] * 24
        prod = [0.0] * 8 + [4.0] * 8 + [0.0] * 8
        attendu = EH.simuler_batterie_jour(conso, prod, 10.0)
        for vide in (None, 0, 0.0):
            with self.subTest(charge=vide):
                obtenu = EH.simuler_batterie_jour(conso, prod, 10.0,
                                                  puissance_charge_kw=vide)
                for cle in ('restitue_kwh', 'charge_kwh',
                            'capacite_utilisee_kwh'):
                    self.assertAlmostEqual(obtenu[cle], attendu[cle],
                                           places=12)


class EstimationConsoMensuelleTests(SimpleTestCase):
    """L-BACK T4 (24/08/2026) — décomposition mensuelle base/ajouts/total,
    contrat public ``estimation_conso``."""

    CONSO_12 = [400.0] * 12

    def test_aucun_equipement_renvoie_none(self):
        self.assertIsNone(HP.estimation_conso_mensuelle(self.CONSO_12, {}))
        self.assertIsNone(HP.estimation_conso_mensuelle(self.CONSO_12, None))

    def test_serie_invalide_renvoie_none(self):
        equip = {'piscine': {'kw': 1.5, 'heures': list(range(10, 18)),
                             'saisons': ['ete'], 'mode': 'redistribution'}}
        self.assertIsNone(HP.estimation_conso_mensuelle([100.0] * 11, equip))
        self.assertIsNone(HP.estimation_conso_mensuelle([], equip))

    def test_piscine_redistribution_retire_de_la_base_ete_seulement(self):
        equip = {'piscine': {'kw': 1.5, 'heures': list(range(10, 18)),
                             'saisons': ['ete'], 'mode': 'redistribution'}}
        bloc = HP.estimation_conso_mensuelle(self.CONSO_12, equip)
        self.assertIsNotNone(bloc)
        self.assertEqual(len(bloc['base_mensuelle']), 12)
        self.assertEqual(len(bloc['totale_mensuelle']), 12)
        self.assertIn('piscine', bloc['ajouts'])
        # SAISONS['ete'] = juin/juillet/août/septembre (voir SAISONS ci-dessous
        # dans pvgis_profils) — seuls ces mois portent un ajout piscine.
        mois_ete = [i for i, v in enumerate(bloc['ajouts']['piscine']) if v > 0]
        self.assertTrue(mois_ete)
        for i in mois_ete:
            with self.subTest(mois=i + 1):
                # base = conso - ajout (redistribution : rien n'est ajouté au
                # total réel, seulement retiré de la « base » affichée).
                self.assertAlmostEqual(
                    bloc['base_mensuelle'][i] + bloc['ajouts']['piscine'][i],
                    self.CONSO_12[i], places=2)
                self.assertAlmostEqual(
                    bloc['totale_mensuelle'][i], self.CONSO_12[i], places=2)
        for i in range(12):
            if i not in mois_ete:
                self.assertEqual(bloc['ajouts']['piscine'][i], 0.0)
                self.assertAlmostEqual(bloc['totale_mensuelle'][i],
                                       self.CONSO_12[i], places=2)

    def test_ve_addition_grossit_le_total_toutes_saisons(self):
        equip = {'ve': {'kwh_jour': 4.0, 'heures': [21, 22, 23],
                        'saisons': None, 'mode': 'addition'}}
        bloc = HP.estimation_conso_mensuelle(self.CONSO_12, equip)
        self.assertIsNotNone(bloc)
        self.assertEqual(bloc['base_mensuelle'], [400.0] * 12)
        for i in range(12):
            with self.subTest(mois=i + 1):
                self.assertGreater(bloc['ajouts']['ve'][i], 0.0)
                self.assertAlmostEqual(
                    bloc['totale_mensuelle'][i],
                    bloc['base_mensuelle'][i] + bloc['ajouts']['ve'][i],
                    places=2)

    def test_couche_sans_grandeur_reelle_ne_produit_aucun_ajout(self):
        equip = {'piscine': {'kw': 0, 'heures': [], 'saisons': ['ete'],
                             'mode': 'redistribution'}}
        self.assertIsNone(HP.estimation_conso_mensuelle(self.CONSO_12, equip))


class EstimationConsoRenormaliseeTests(SimpleTestCase):
    """QJR16 (29/08/2026) — l'énergie PUBLIÉE est celle que le moteur PLACE.

    ``estimation_conso_mensuelle`` publiait l'énergie BRUTE des équipements
    (``kW × heures × jours``) alors que le composeur de forme pose les bosses
    PUIS RENORMALISE la journée au niveau facture : la couche y pèse
    ``brute × conso ÷ (conso + brutes)``. Sur un client aux équipements
    lourds, ``totale_mensuelle`` dépassait donc sa consommation réelle — ce que
    la docstring de la fonction garantit impossible — et l'écrêtage
    ``max(0, …)`` de la base masquait le dépassement au lieu de l'empêcher.

    QJR207 — cette expression du facteur ne vaut que SANS véhicule électrique
    (le cas des fixtures ci-dessous, inchangées) : le composeur retire d'abord
    la charge VE du niveau. Le cas VE + redistribution est épinglé par
    ``EstimationConsoFacteurCompositeurTests``.
    """

    #: Consommation MODESTE face à des équipements lourds : c'est exactement le
    #: cas où la brute dépassait la facture (clim seule = 1,4 kW × 8 h × 31 j
    #: = 347,2 kWh en juillet, pour 300 kWh consommés).
    CONSO_MODESTE = [300.0] * 12

    CLIM = {'clim': {'kw': 1.4, 'heures': list(range(13, 21)),
                     'saisons': ['ete'], 'mode': 'redistribution'}}

    def test_le_total_ne_depasse_JAMAIS_la_consommation_reelle(self):
        """ROUGE avant QJR16 : juillet sortait à 347,2 kWh pour 300 consommés
        (base écrêtée à zéro, ajout brut publié par-dessus)."""
        bloc = HP.estimation_conso_mensuelle(self.CONSO_MODESTE, self.CLIM)
        self.assertIsNotNone(bloc)
        for index, conso in enumerate(self.CONSO_MODESTE):
            self.assertLessEqual(
                bloc['totale_mensuelle'][index], conso + 0.02,
                'mois %d : le total publié dépasse la consommation réelle'
                % (index + 1))

    def test_la_base_n_est_plus_ecretee_a_zero(self):
        """L'écrêtage silencieux était le SYMPTÔME : une base à zéro disait
        « ce client ne consomme QUE sa clim », ce qui est faux."""
        bloc = HP.estimation_conso_mensuelle(self.CONSO_MODESTE, self.CLIM)
        mois_ete = [i for i, v in enumerate(bloc['ajouts']['clim']) if v > 0]
        self.assertTrue(mois_ete)
        for index in mois_ete:
            self.assertGreater(bloc['base_mensuelle'][index], 0.0,
                               'mois %d' % (index + 1))

    def test_l_ajout_publie_egale_ce_que_le_composeur_place(self):
        """LA propriété du correctif : même facteur des deux côtés. On compare
        l'ajout mensuel publié à l'énergie que
        ``forme_consommation_detaillee`` place RÉELLEMENT dans la journée du
        même mois, multipliée par le nombre de jours."""
        bloc = HP.estimation_conso_mensuelle(self.CONSO_MODESTE, self.CLIM)
        for index, conso_mois in enumerate(self.CONSO_MODESTE):
            jours = EH.JOURS_PAR_MOIS[index]
            saison = horaire_base.saison_du_mois(index + 1)
            # CAD173 (Q12) — le MOIS est passé au composeur, comme le fait
            # `jours_types_annee` : clim et piscine suivent l'été de la
            # FACTURE (mai→octobre). Sans lui, les deux côtés compareraient
            # deux découpages différents.
            _forme, couches = CJ.forme_consommation_detaillee(
                conso_mois / jours, CJ.OCCUPATION_PRESENCE, saison=saison,
                equipements=self.CLIM, mois=index + 1)
            place = sum(couches.get('clim', {}).get('heures_kwh')
                        or [0.0]) * jours
            self.assertAlmostEqual(
                bloc['ajouts']['clim'][index], place, delta=0.05,
                msg='mois %d' % (index + 1))

    def test_le_facteur_est_bien_celui_de_la_renormalisation(self):
        """Juillet, dérivation complète : brute 1,4 × 8 × 31 = 347,2 kWh,
        facteur 300 ÷ (300 + 347,2) = 0,4635352, ajout 160,94 kWh, base
        139,06 kWh — et 160,94 + 139,06 = 300,00 kWh."""
        bloc = HP.estimation_conso_mensuelle(self.CONSO_MODESTE, self.CLIM)
        juillet = 6
        self.assertAlmostEqual(bloc['ajouts']['clim'][juillet], 160.94,
                               delta=0.02)
        self.assertAlmostEqual(bloc['base_mensuelle'][juillet], 139.06,
                               delta=0.02)
        self.assertAlmostEqual(bloc['totale_mensuelle'][juillet], 300.0,
                               delta=0.02)

    def test_sans_bosse_le_calcul_est_celui_d_avant_a_l_octet(self):
        """Non-régression : sans couche de redistribution active, le facteur
        vaut 1,0 et la base reste la consommation brute."""
        equip = {'ve': {'kwh_jour': 4.0, 'heures': [21, 22, 23],
                        'saisons': None, 'mode': 'addition'}}
        bloc = HP.estimation_conso_mensuelle(self.CONSO_MODESTE, equip)
        self.assertEqual(bloc['base_mensuelle'], list(self.CONSO_MODESTE))

    def test_le_ve_reste_le_seul_ajout_qui_depasse_la_facture(self):
        equip = dict(self.CLIM)
        equip['ve'] = {'kwh_jour': 4.0, 'heures': [21, 22, 23],
                       'saisons': None, 'mode': 'addition'}
        bloc = HP.estimation_conso_mensuelle(self.CONSO_MODESTE, equip)
        for index, conso in enumerate(self.CONSO_MODESTE):
            attendu = conso + bloc['ajouts']['ve'][index]
            self.assertAlmostEqual(bloc['totale_mensuelle'][index], attendu,
                                   delta=0.02, msg='mois %d' % (index + 1))

    def test_les_fixtures_existantes_restent_bornees_par_leur_facture(self):
        """``totale_mensuelle <= conso`` sur les couches déjà épinglées
        ailleurs dans ce module (piscine + clim, grandeurs réelles)."""
        equip = CJ.composer_equipements({
            'piscine': True, 'piscine_pompe_kw': 1.1,
            'clim': True, 'clim_pieces': 5,
        })
        for conso in ([400.0] * 12, [300.0] * 12, [1200.0] * 12):
            bloc = HP.estimation_conso_mensuelle(conso, equip)
            self.assertIsNotNone(bloc)
            for index, valeur in enumerate(conso):
                self.assertLessEqual(bloc['totale_mensuelle'][index],
                                     valeur + 0.02,
                                     'conso %s, mois %d' % (valeur, index + 1))


class EstimationConsoFacteurCompositeurTests(SimpleTestCase):
    """QJR207 (31/08/2026) — LE FACTEUR DU COMPOSITEUR, PAS UN JUMEAU.

    QJR16 avait aligné la publication sur la renormalisation du composeur, mais
    avec une SECONDE écriture du facteur : ``conso ÷ (conso + brutes)``. Le
    composeur, lui, retire D'ABORD l'énergie du véhicule électrique du niveau
    (``base = conso − VE`` — la seule couche d'ADDITION, ajoutée APRÈS la
    renormalisation et jamais rediluée) puis renormalise sur ``base``. Dès
    qu'une couche VE coexiste avec une couche de redistribution, les deux
    expressions divergent et le kWh par couche PUBLIÉ au client dépasse celui
    que le moteur PLACE dans la journée.

    Mesuré sur le profil ci-dessous AVANT le correctif (sonde hors DB) :
    juillet 219,93 kWh publiés pour 200,76 kWh réellement placés (+19,17),
    655,24 contre 599,17 sur l'année (+56,07) — des kWh montrés au client que
    la courbe ne contient pas.
    """

    #: 600 kWh/mois (≈ 19,4 kWh/jour) : un foyer qui déclare une clim ET une
    #: recharge de véhicule électrique — le cas exact où les deux facteurs
    #: divergent.
    CONSO = [600.0] * 12

    CLIM = {'clim': {'kw': 1.4, 'heures': list(range(13, 21)),
                     'saisons': ['ete'], 'mode': 'redistribution'}}
    VE = {'ve': {'kwh_jour': 4.0, 'heures': [21, 22, 23, 0, 1, 2],
                 'saisons': None, 'mode': 'addition'}}

    def _equipements(self, avec_ve=True):
        equip = dict(self.CLIM)
        if avec_ve:
            equip.update(self.VE)
        return equip

    def _place_par_le_composeur(self, equip, index, cle='clim'):
        """L'énergie mensuelle que ``forme_consommation_detaillee`` place
        RÉELLEMENT dans la couche ``cle`` — la seule référence qui compte."""
        jours = EH.JOURS_PAR_MOIS[index]
        saison = horaire_base.saison_du_mois(index + 1)
        # CAD173 (Q12) — même porte que `jours_types_annee` : le MOIS décide.
        _forme, couches = CJ.forme_consommation_detaillee(
            self.CONSO[index] / jours, CJ.OCCUPATION_PRESENCE, saison=saison,
            equipements=equip, mois=index + 1)
        return sum(couches.get(cle, {}).get('heures_kwh') or [0.0]) * jours

    def test_avec_ve_l_ajout_publie_egale_ce_que_le_composeur_place(self):
        """ROUGE avant QJR207 : la somme publiée dépassait l'énergie placée."""
        equip = self._equipements()
        bloc = HP.estimation_conso_mensuelle(self.CONSO, equip)
        self.assertIsNotNone(bloc)
        publie_total = place_total = 0.0
        for index in range(12):
            place = self._place_par_le_composeur(equip, index)
            publie = bloc['ajouts']['clim'][index]
            publie_total += publie
            place_total += place
            self.assertAlmostEqual(
                publie, place, delta=0.05,
                msg='mois %d : %.2f kWh publiés pour %.2f kWh placés'
                    % (index + 1, publie, place))
        self.assertAlmostEqual(publie_total, place_total, delta=0.05)

    def test_sans_ve_le_calcul_reste_celui_d_avant(self):
        """Non-régression : sans couche d'addition, ``base == conso`` et le
        facteur ne bouge pas d'un centième."""
        equip = self._equipements(avec_ve=False)
        bloc = HP.estimation_conso_mensuelle(self.CONSO, equip)
        for index in range(12):
            self.assertAlmostEqual(
                bloc['ajouts']['clim'][index],
                self._place_par_le_composeur(equip, index),
                delta=0.05, msg='mois %d' % (index + 1))

    def test_le_contrat_public_du_total_est_preserve(self):
        """``totale_mensuelle`` reste la facture + la SEULE charge VE : le
        correctif déplace la frontière base/couche, jamais le total."""
        bloc = HP.estimation_conso_mensuelle(self.CONSO, self._equipements())
        for index, conso in enumerate(self.CONSO):
            self.assertAlmostEqual(
                bloc['totale_mensuelle'][index],
                conso + bloc['ajouts']['ve'][index],
                delta=0.02, msg='mois %d' % (index + 1))
            self.assertGreaterEqual(bloc['base_mensuelle'][index], 0.0)

    def test_le_facteur_n_a_qu_une_seule_definition(self):
        """La publication IMPORTE le facteur du composeur — elle n'en tient
        pas une copie (c'est la copie qui avait divergé)."""
        self.assertIs(HP.renormalisation_redistribution,
                      CJ.renormalisation_redistribution)


class JoursTypesPublicsTests(SimpleTestCase):
    """L-BACK T4 — les 4 mois publics (contrat ``jours_types``), Casablanca
    (table de référence PVGIS, aucun accès réseau)."""

    VILLE = 'Casablanca'

    def _conso(self, mad=1200):
        conso, _source, _detail = HC.profil_depuis_factures(
            facture_hiver_mad=mad)
        return conso

    def test_quatre_mois_avec_les_six_cles_du_contrat(self):
        bloc = HP.jours_types_publics(
            kwc=6.0, conso_kwh_mensuelles=self._conso(), ville=self.VILLE,
            occupation=CJ.OCCUPATION_PRESENCE)
        self.assertIsNotNone(bloc)
        self.assertEqual(set(bloc), {'1', '4', '7', '11'})
        for numero, mois in bloc.items():
            with self.subTest(mois=numero):
                self.assertEqual(len(mois['prod_kw']), 24)
                self.assertEqual(len(mois['conso_kw']), 24)
                for cle in ('conso_jour_kwh', 'prod_jour_kwh',
                            'autoconsomme_kwh', 'surplus_kwh'):
                    self.assertIsInstance(mois[cle], float)
                # Conservation : autoconsommé ≤ min(prod, conso) du jour.
                self.assertLessEqual(
                    mois['autoconsomme_kwh'],
                    min(mois['prod_jour_kwh'], mois['conso_jour_kwh']) + 1e-6)

    def test_sans_puissance_renvoie_none(self):
        self.assertIsNone(HP.jours_types_publics(
            kwc=0, conso_kwh_mensuelles=self._conso(), ville=self.VILLE))

    def test_sans_localisation_renvoie_none(self):
        self.assertIsNone(HP.jours_types_publics(
            kwc=6.0, conso_kwh_mensuelles=self._conso(), ville=None))

    def test_sans_consommation_renvoie_none(self):
        self.assertIsNone(HP.jours_types_publics(
            kwc=6.0, conso_kwh_mensuelles=[], ville=self.VILLE))


class JourReferenceExpliciteTests(SimpleTestCase):
    """QJR45 — ``jour_reference`` est un PARAMÈTRE du moteur, plus l'horloge.

    La fenêtre Ramadan dépend de la date : sans paramètre, le MÊME devis rendait
    des économies différentes selon le moment du recalcul, et rien ne disait
    quelle date avait servi. Ces tests tiennent les trois promesses : la date
    change le résultat, elle change l'empreinte des entrées, et passer
    « aujourd'hui » ne change RIEN par rapport à l'ancien comportement.
    """

    VILLE = 'Casablanca'
    CONSO = [420.0] * 12
    #: Deux dates dont les Ramadans tombent sur des MOIS différents (table
    #: ``ramadan.RAMADAN_PLAGES`` : 2027 = 8 fév → 8 mars, 2028 = 28 jan →
    #: 25 fév). Aucune n'est inventée : elles sont lues sur la table.
    JOUR_A = date(2027, 1, 5)
    JOUR_B = date(2028, 1, 5)

    def _etude(self, jour_reference):
        return EH.calculer_etude_horaire(
            tranches=None, charges_fixes_mad=None,
            kwc=5.0, conso_kwh_mensuelles=self.CONSO, ville=self.VILLE,
            occupation=CJ.OCCUPATION_PRESENCE,
            jour_reference=jour_reference)

    def test_deux_jours_de_reference_donnent_deux_resultats(self):
        a = self._etude(self.JOUR_A)
        b = self._etude(self.JOUR_B)
        self.assertIsNotNone(a)
        self.assertIsNotNone(b)
        mois_a = {m['mois']: m['economie_sans_mad'] for m in a['mois']}
        mois_b = {m['mois']: m['economie_sans_mad'] for m in b['mois']}
        self.assertNotEqual(mois_a, mois_b)

    def test_deux_jours_de_reference_donnent_deux_empreintes(self):
        from apps.ventes.domain.entrees import (
            EntreesMoteur, empreinte_entrees)
        base = dict(conso_kwh_mensuelles=self.CONSO, ville=self.VILLE,
                    occupation=CJ.OCCUPATION_PRESENCE)
        a = empreinte_entrees(EntreesMoteur(jour_reference=self.JOUR_A,
                                            **base))
        b = empreinte_entrees(EntreesMoteur(jour_reference=self.JOUR_B,
                                            **base))
        self.assertNotEqual(a, b)
        self.assertEqual(
            a, empreinte_entrees(EntreesMoteur(jour_reference=self.JOUR_A,
                                               **base)))

    def test_passer_aujourd_hui_ne_change_rien(self):
        """Golden : le défaut historique (``timezone.localdate()`` posé au fond
        de ``jours_types_annee``) et la date passée explicitement donnent le
        MÊME bloc, au centime."""
        from django.utils import timezone

        implicite = self._etude(None)
        explicite = self._etude(timezone.localdate())
        self.assertEqual(implicite, explicite)

    def test_le_balayage_du_stockage_lit_la_meme_date(self):
        """Le mini-balayage DIM2 et l'étude doivent voir le MÊME Ramadan :
        deux dates dans un même tableau compareraient deux clients."""
        a = EH.balayer_stockage_horaire(
            kwc=5.0, conso_kwh_mensuelles=self.CONSO, capacites_kwh=[5.0],
            ville=self.VILLE, occupation=CJ.OCCUPATION_PRESENCE,
            jour_reference=self.JOUR_A)
        b = EH.balayer_stockage_horaire(
            kwc=5.0, conso_kwh_mensuelles=self.CONSO, capacites_kwh=[5.0],
            ville=self.VILLE, occupation=CJ.OCCUPATION_PRESENCE,
            jour_reference=self.JOUR_B)
        self.assertIsNotNone(a)
        self.assertIsNotNone(b)
        self.assertNotEqual(a['paliers'], b['paliers'])


class JourReferenceTousLesAppelantsTests(SimpleTestCase):
    """QJR164 — le ``jour_reference`` de QJR45 atteint TOUS les appelants.

    L'audit QJR79 a montré que la dépendance à l'horloge touche aussi la chaîne
    d'AUTOCONSOMMATION par la courbe de charge, pas seulement la production :
    tout ce qui rejoue les douze jours types via :func:`jours_types_annee`
    dépend de la fenêtre Ramadan, donc d'une DATE. Deux appelants la
    transmettaient déjà (l'étude complète, le balayage du stockage) ; les deux
    surfaces PUBLIQUES — ``jours_types`` et ``couverture_batterie``, toutes deux
    servies au client — retombaient sur l'horloge du serveur au moment du rendu.

    Les quatre sont vérifiés ici, un test par appelant, plus la garde
    structurelle : le module ne contient qu'UN SEUL appel d'horloge, au fond de
    ``jours_types_annee``.
    """

    VILLE = 'Casablanca'
    CONSO = [420.0] * 12
    #: Mêmes dates que ``JourReferenceExpliciteTests`` — lues sur la table
    #: ``ramadan.RAMADAN_PLAGES`` (2027 : 8 fév → 8 mars ; 2028 : 28 jan →
    #: 25 fév), jamais inventées : leurs Ramadans tombent sur des mois
    #: différents, donc les jours types de janvier/février diffèrent.
    JOUR_A = date(2027, 1, 5)
    JOUR_B = date(2028, 1, 5)

    # ── 1. jours_types_publics (sortie CLIENT : payload ``jours_types``) ────

    def _jours_types(self, jour_reference):
        return HP.jours_types_publics(
            kwc=6.0, conso_kwh_mensuelles=self.CONSO, ville=self.VILLE,
            occupation=CJ.OCCUPATION_PRESENCE,
            jour_reference=jour_reference)

    def test_jours_types_publics_recoit_la_date(self):
        a = self._jours_types(self.JOUR_A)
        b = self._jours_types(self.JOUR_B)
        self.assertIsNotNone(a)
        self.assertIsNotNone(b)
        self.assertNotEqual(a, b)

    def test_jours_types_publics_sans_date_garde_l_ancien_comportement(self):
        from django.utils import timezone
        self.assertEqual(self._jours_types(None),
                         self._jours_types(timezone.localdate()))

    # ── 2. calculer_etude_horaire (l'étude complète) ────────────────────────

    def test_etude_complete_recoit_la_date(self):
        def _etude(jour):
            return EH.calculer_etude_horaire(
                tranches=None, charges_fixes_mad=None,
                kwc=5.0, conso_kwh_mensuelles=self.CONSO, ville=self.VILLE,
                occupation=CJ.OCCUPATION_PRESENCE, jour_reference=jour)
        a, b = _etude(self.JOUR_A), _etude(self.JOUR_B)
        self.assertIsNotNone(a)
        self.assertIsNotNone(b)
        self.assertNotEqual([m['economie_sans_mad'] for m in a['mois']],
                            [m['economie_sans_mad'] for m in b['mois']])

    # ── 3. balayer_stockage_horaire (le balayage du stockage, DIM2) ─────────

    def test_balayage_du_stockage_recoit_la_date(self):
        def _balayage(jour):
            return EH.balayer_stockage_horaire(
                kwc=5.0, conso_kwh_mensuelles=self.CONSO, capacites_kwh=[5.0],
                ville=self.VILLE, occupation=CJ.OCCUPATION_PRESENCE,
                jour_reference=jour)
        a, b = _balayage(self.JOUR_A), _balayage(self.JOUR_B)
        self.assertIsNotNone(a)
        self.assertIsNotNone(b)
        self.assertNotEqual(a['paliers'], b['paliers'])

    # ── 4. couverture_batterie_publique (sortie CLIENT : curseur N packs) ───

    def _couverture(self, jour_reference):
        return HP.couverture_batterie_publique(
            kwc=8.5, conso_kwh_mensuelles=[900.0] * 12,
            capacite_utile_pack_kwh=4.6, nb_packs_max=2,
            ville=self.VILLE, jour_reference=jour_reference)

    def test_couverture_batterie_publique_recoit_la_date(self):
        a = self._couverture(self.JOUR_A)
        b = self._couverture(self.JOUR_B)
        self.assertIsNotNone(a)
        self.assertIsNotNone(b)
        self.assertNotEqual(a, b)

    def test_couverture_batterie_sans_date_garde_l_ancien_comportement(self):
        from django.utils import timezone
        self.assertEqual(self._couverture(None),
                         self._couverture(timezone.localdate()))

    # ── La garde structurelle : UN SEUL appel d'horloge dans le module ──────

    def test_un_seul_appel_d_horloge_dans_le_module(self):
        """Aucun nouvel appel d'horloge : la date entre par le paramètre.

        Un second ``localdate()`` ailleurs dans le module rendrait le
        ``jour_reference`` du pipeline partiellement inopérant — un appelant
        lirait la date passée, un autre celle du serveur, et les deux moitiés
        du même tableau décriraient deux jours différents.
        """
        import ast

        from apps.ventes.tests.split_golden import fichiers_du_groupe

        # SPL242 — ``etude_horaire.py`` est découpé en ``horaire/*.py`` : la
        # garde lit le GROUPE (jamais vide), total inchangé.
        arbres = [ast.parse(chemin.read_text(encoding='utf-8')) for chemin
                  in fichiers_du_groupe('etude_horaire.py', 'horaire/*.py')]
        horloge = {'localdate', 'now', 'today', 'localtime'}
        appels = [
            '%s.%s' % (getattr(noeud.func.value, 'id', '?'),
                       noeud.func.attr)
            for arbre in arbres for noeud in ast.walk(arbre)
            if isinstance(noeud, ast.Call)
            and isinstance(noeud.func, ast.Attribute)
            and noeud.func.attr in horloge
        ]
        self.assertEqual(len(appels), 1,
                         "appels d'horloge trouvés : %r" % (appels,))
        self.assertEqual(appels[0], 'timezone.localdate')

    def test_les_quatre_appelants_transmettent_le_parametre(self):
        """Garde de source : aucun appel à ``jours_types_annee`` n'oublie la date."""
        import ast

        from apps.ventes.tests.split_golden import fichiers_du_groupe

        # SPL242 — même groupe que ci-dessus, total inchangé (4).
        arbres = [ast.parse(chemin.read_text(encoding='utf-8')) for chemin
                  in fichiers_du_groupe('etude_horaire.py', 'horaire/*.py')]
        sites = [
            noeud for arbre in arbres for noeud in ast.walk(arbre)
            if isinstance(noeud, ast.Call)
            and isinstance(noeud.func, ast.Name)
            and noeud.func.id == 'jours_types_annee'
        ]
        self.assertEqual(len(sites), 4, '%d sites trouvés' % len(sites))
        for site in sites:
            self.assertIn(
                'jour_reference', [kw.arg for kw in site.keywords],
                'appel ligne %d sans jour_reference' % site.lineno)

    # ── QJR406 — LE TROU DE CE TEST : il n'exerçait que le PARAMÈTRE ─────────

    def test_les_deux_vues_publiques_transmettent_la_date_du_devis(self):
        """QJR406 (S3-F2) — on exerce désormais L'APPELANT, pas la signature.

        Tout ce qui précède prouve que les deux fonctions publiques SAVENT
        recevoir une date. Rien ne prouvait que les deux VUES la leur
        donnaient : elles ne le faisaient pas, et les deux surfaces CLIENT
        retombaient sur l'horloge du serveur. Deux devis de dates
        DIFFÉRENTES doivent rendre des sorties différentes — c'est le
        chemin de production, bout en bout.

        (Le détail des deux surfaces vit dans
        ``test_qjr406_jour_reference_appelants`` ; ici on ferme le trou de
        CE test, celui qui a laissé passer la régression.)
        """
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.public import payload_horaire

        profil = (6.0, self.CONSO, self.VILLE, None, None,
                  CJ.OCCUPATION_PRESENCE, None)
        with mock.patch.object(payload_horaire, '_profil_horaire_pour_devis',
                               return_value=profil):
            a = payload_horaire._jours_types_publique(
                SimpleNamespace(date_creation=self.JOUR_A, overrides={}))
            b = payload_horaire._jours_types_publique(
                SimpleNamespace(date_creation=self.JOUR_B, overrides={}))
        self.assertIsNotNone(a)
        self.assertIsNotNone(b)
        self.assertNotEqual(a, b)


class BilanSansBatterieUniqueTest(SimpleTestCase):
    """D-ACAL-324 — dossier SANS batterie : la simulation heure par heure du calepinage fait foi.
    Taux, énergie, surplus, soutirage, économies et factures bougent ensemble (barème réel)."""

    JOURS = (31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31)
    PRODS = (350.0,) * 4 + (900.0,) * 6 + (350.0,) * 2
    DIRECTS = (150.0,) * 4 + (220.0,) * 6 + (150.0,) * 2
    CONSO = 400.0
    PATCH_SERVI = 'apps.ventes.selectors_calepinage.bilan_sans_batterie_du_calepinage'
    INTERDIT = AssertionError('un devis sorti du brouillon ne relit jamais le calepinage')

    @classmethod
    def _cas(cls):
        """``(bloc des douze journées moyennes, bilan servi par le calepinage)``."""
        from apps.ventes.etude_horaire import _bloc_vide, _cumuler, _finaliser
        mois, par_mois = [], []
        annuel, saisons = _bloc_vide(), {'ete': _bloc_vide(), 'hiver': _bloc_vide()}
        for i, (j, prod, direct) in enumerate(zip(cls.JOURS, cls.PRODS, cls.DIRECTS)):
            par_mois.append({'mois': i + 1, 'consommation_kwh': cls.CONSO, 'production_kwh': prod,
                             'autoconsomme_kwh': direct, 'import_reseau_kwh': cls.CONSO - direct,
                             'export_reseau_kwh': prod - direct})
            auto = direct * 1.1  # la journée moyenne en compte plus
            f = B.economie_deux_factures_mad(cls.CONSO, cls.CONSO - auto, jours=j)
            cumul = dict(_bloc_vide(), production_kwh=prod, consommation_kwh=cls.CONSO, autoconsomme_sans_kwh=auto,
                         autoconsomme_avec_kwh=auto, surplus_sans_kwh=prod - auto, import_sans_kwh=cls.CONSO - auto,
                         economie_sans_mad=f['economie_mad'], economie_avec_mad=f['economie_mad'],
                         facture_avant_mad=f['facture_avant_mad'], facture_apres_sans_mad=f['facture_apres_mad'],
                         facture_apres_avec_mad=f['facture_apres_mad'])
            saison = 'ete' if 4 <= i <= 9 else 'hiver'
            _cumuler(annuel, cumul)
            _cumuler(saisons[saison], cumul)
            mois.append(dict(_finaliser(cumul), mois=i + 1, saison=saison, jours=j))
        bloc = {'batterie_kwh_utile': None, 'mois': mois, 'annuel': _finaliser(annuel),
                'saisons': {s: _finaliser(c) for s, c in saisons.items()}}
        servi = {'perime': False, 'par_mois': par_mois,
                 'energie': {'production_kwh': sum(cls.PRODS), 'consommation_kwh': cls.CONSO * 12,
                             'autoconsomme_kwh': sum(cls.DIRECTS)}}
        return bloc, servi

    @staticmethod
    def _devis(statut, bloc, **params):
        from types import SimpleNamespace
        return SimpleNamespace(pk=7, statut=statut, mode_installation='residentiel', company=None,
                               etude_params=dict(etude_horaire=bloc, **params))

    def _tarifs(self):
        from unittest import mock
        return mock.patch('apps.ventes.horaire.bilan_sans_batterie._tarifs', return_value=(None, None))

    def _verifier_aligne(self, aligne, bloc):
        """Taux, énergie, économies et factures sont ceux de la simulation, tous ensemble."""
        annuel, avant = aligne['annuel'], bloc['annuel']
        directs = sum(self.DIRECTS)
        self.assertAlmostEqual(annuel['autoconsomme_sans_kwh'], directs, delta=0.1)
        self.assertAlmostEqual(annuel['surplus_sans_kwh'], sum(self.PRODS) - directs, delta=0.1)
        self.assertAlmostEqual(annuel['import_sans_kwh'], self.CONSO * 12 - directs, delta=0.1)
        self.assertAlmostEqual(annuel['taux_autoconso_sans'], directs / sum(self.PRODS), places=3)
        self.assertAlmostEqual(annuel['couverture_sans'], directs / (self.CONSO * 12), places=3)
        eco = [B.economie_deux_factures_mad(self.CONSO, self.CONSO - d, jours=j)
               for d, j in zip(self.DIRECTS, self.JOURS)]
        self.assertAlmostEqual(annuel['economie_sans_mad'], sum(e['economie_mad'] for e in eco), delta=0.12)
        self.assertAlmostEqual(annuel['facture_apres_sans_mad'], sum(e['facture_apres_mad'] for e in eco), delta=0.12)
        self.assertLess(annuel['economie_sans_mad'], avant['economie_sans_mad'])
        self.assertEqual(annuel['production_kwh'], avant['production_kwh'])
        for cle in ('autoconsomme_%s_kwh', 'economie_%s_mad', 'taux_autoconso_%s', 'couverture_%s'):
            self.assertEqual(annuel[cle % 'avec'], annuel[cle % 'sans'])  # sans batterie : le miroir suit
        for cle in ('autoconsomme_sans_kwh', 'economie_sans_mad'):
            self.assertAlmostEqual(sum(m[cle] for m in aligne['mois']), annuel[cle], delta=0.1)
            self.assertAlmostEqual(sum(s[cle] for s in aligne['saisons'].values()), annuel[cle], delta=0.1)

    def test_brouillon_et_conception_lisent_la_simulation_taux_et_argent_ensemble(self):
        """Mutant : n'aligner que les taux ⇒ énergie ou économies de la journée moyenne, échec."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.horaire import bilan_sans_batterie as S
        bloc, servi = self._cas()
        intact = repr(bloc)
        with mock.patch(self.PATCH_SERVI, return_value=servi), self._tarifs():
            brouillon = self._devis('brouillon', bloc)
            self.assertFalse(S.bilan_sans_a_jour(brouillon, bloc))  # jamais lu : à refaire
            aligne = S.bilan_sans_unique(brouillon, bloc)
            self._verifier_aligne(aligne, bloc)
            self.assertEqual(repr(bloc), intact)
            brouillon.etude_params = {'etude_horaire': aligne}
            self.assertTrue(S.bilan_sans_a_jour(brouillon, aligne))
            self.assertIsNone(S.refus_sans_a_regler(brouillon))
        # La conception du lead : devis en mémoire, bilan posé par le moteur, aucun devis lu.
        memoire = SimpleNamespace(pk=None, mode_installation='residentiel', company=None, etude_params={},
                                  **{S.ATTRIBUT_BILAN: servi})
        with mock.patch(self.PATCH_SERVI, side_effect=AssertionError('aucun devis')), self._tarifs():
            self._verifier_aligne(S.bilan_sans_unique(memoire, bloc), bloc)

    def test_sans_simulation_a_jour_la_journee_moyenne_reste_et_c_est_dit(self):
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.coherence.registre import REGISTRE, charger_regles
        from apps.ventes.horaire import bilan_sans_batterie as S
        bloc, servi = self._cas()
        with mock.patch(self.PATCH_SERVI, return_value=dict(servi, perime=True)), self._tarifs():
            refuse = S.bilan_sans_unique(self._devis('brouillon', bloc), bloc)
        self.assertEqual((refuse['annuel'], refuse['mois']), (bloc['annuel'], bloc['mois']))
        self.assertIn('périmée', refuse[S.CLE_REFUS_SANS]['motif'])
        charger_regles()
        regle = REGISTRE['CAL_BATTERIE_NON_LUE']
        ligne, = regle.check(regle, self._devis('brouillon', refuse), None)
        self.assertIn('douze journées moyennes', ligne.message)
        self.assertEqual(regle.check(regle, self._devis('envoye', refuse), None), [])
        # La fiche du lead le dit aussi ; une étude alignée ne suppose plus rien.
        lead = SimpleNamespace(marche='residentiel', pose_a_produire={}, etude_params={'etude_horaire': refuse})
        supposition, = S.supposition_journee_moyenne(lead)
        self.assertIn('périmée', supposition['message'])
        with mock.patch(self.PATCH_SERVI, return_value=servi), self._tarifs():
            lead.etude_params = {'etude_horaire': S.bilan_sans_unique(self._devis('brouillon', bloc), bloc)}
        self.assertEqual(S.supposition_journee_moyenne(lead), [])
        # Aucun bilan servi : rien à lire, le bloc est rendu tel quel.
        with mock.patch(self.PATCH_SERVI, return_value=None), self._tarifs():
            self.assertIs(S.bilan_sans_unique(self._devis('brouillon', bloc), bloc), bloc)
        # Autre production, autre consommation, mois impossible : refusés avec leur motif.
        for attendu, total in (
                ('production', dict(servi, energie=dict(servi['energie'], production_kwh=sum(self.PRODS) * 1.05))),
                ('consommation du mois 1', dict(servi, par_mois=[
                    dict(servi['par_mois'][0], consommation_kwh=480.0), *servi['par_mois'][1:]])),
                ('physiquement impossible', dict(servi, par_mois=[
                    dict(servi['par_mois'][0], autoconsomme_kwh=390.0), *servi['par_mois'][1:]]))):
            with self.subTest(motif=attendu):
                bilan, motif = S.bilan_sans_depuis_servi(total, mois_devis=bloc['mois'])
                self.assertIsNone(bilan)
                self.assertIn(attendu, motif)

    def test_devis_envoye_ou_accepte_aucun_chiffre_ne_bouge(self):
        """Hors brouillon, le calepinage n'est JAMAIS relu : sans bilan rangé, le bloc est rendu à
        l'identique ; avec, c'est le bilan rangé à l'envoi. Mutant : lire le calepinage vivant ⇒ échec."""
        from unittest import mock

        from apps.ventes.domain.etudes import CLES_DERIVEES_NON_COPIEES
        from apps.ventes.horaire import bilan_sans_batterie as S
        bloc, servi = self._cas()
        with mock.patch(self.PATCH_SERVI, return_value=servi), self._tarifs():
            brouillon = self._devis('brouillon', bloc)
            brouillon.etude_params = {'etude_horaire': S.bilan_sans_unique(brouillon, bloc)}
            range_ = S.bilan_sans_a_ranger_a_l_envoi(brouillon)
        self.assertEqual(range_['par_mois'], brouillon.etude_params['etude_horaire'][S.CLE_BLOC_SANS]['par_mois'])
        with mock.patch(self.PATCH_SERVI, return_value=dict(servi, perime=True)):
            self.assertIsNone(S.bilan_sans_a_ranger_a_l_envoi(brouillon))  # le calepinage a bougé : rien rangé
        intact = repr(bloc)
        with mock.patch(self.PATCH_SERVI, side_effect=self.INTERDIT) as lu, self._tarifs():
            for statut in ('envoye', 'accepte'):
                with self.subTest(statut=statut):
                    devis = self._devis(statut, bloc)
                    self.assertTrue(S.bilan_sans_a_jour(devis, bloc))
                    self.assertIs(S.bilan_sans_unique(devis, bloc), bloc)
                    self.assertEqual(repr(bloc), intact)
                    fige = self._devis(statut, bloc, **{S.CLE_SANS_ENVOI: range_})
                    self._verifier_aligne(S.bilan_sans_unique(fige, bloc), bloc)
            lu.assert_not_called()
        self.assertIn(S.CLE_SANS_ENVOI, CLES_DERIVEES_NON_COPIEES)

    def test_hors_champ_rien_ne_change(self):
        from unittest import mock

        from apps.ventes.horaire import bilan_sans_batterie as S
        bloc, _ = self._cas()
        with mock.patch(self.PATCH_SERVI, side_effect=self.INTERDIT) as lu, self._tarifs():
            avec = dict(bloc, batterie_kwh_utile=4.6)
            self.assertIs(S.bilan_sans_unique(self._devis('brouillon', avec), avec), avec)
            pro = self._devis('brouillon', bloc)
            pro.mode_installation = 'commercial'
            self.assertIs(S.bilan_sans_unique(pro, bloc), bloc)
            lu.assert_not_called()

    def test_conception_relue_une_seule_fois_apres_une_simulation(self):
        """La relance suit la simulation quand l'étude ne l'a pas lue, jamais une seconde fois."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.conception import receivers as R
        from apps.ventes.horaire import bilan_sans_batterie as S
        bloc, servi = self._cas()
        with mock.patch(self.PATCH_SERVI, return_value=servi), self._tarifs():
            aligne = S.bilan_sans_unique(self._devis('brouillon', bloc), bloc)

        def a_suivre(etude, lu=servi, marche='residentiel'):
            with mock.patch('apps.ventes.selectors_calepinage.bilan_sans_batterie_de_la_pose', return_value=lu):
                return R._bilan_a_suivre(SimpleNamespace(marche=marche, blocs={'etude_horaire': etude}), None, 5)
        self.assertTrue(a_suivre(bloc))
        self.assertFalse(a_suivre(aligne))
        self.assertFalse(a_suivre(bloc, lu=None))
        self.assertFalse(a_suivre(bloc, lu=dict(servi, perime=True)))
        self.assertFalse(a_suivre(bloc, marche='commercial'))
        self.assertFalse(a_suivre(dict(bloc, batterie_kwh_utile=4.6)))

    def test_commande_liste_les_brouillons_sans_batterie_sans_rien_ecrire(self):
        """Lue sous ``lecture_de_liste`` (aucune relance en file) ; mutant : retirer le bloc ⇒ échec."""
        from io import StringIO
        from types import SimpleNamespace
        from unittest import mock

        from django.core.management import call_command

        from apps.calepinage.services import devis_retenu
        from apps.ventes.horaire import bilan_sans_batterie as S
        bloc, servi = self._cas()
        intact, en_liste, sortie = repr(bloc), [], StringIO()
        devis = self._devis('brouillon', bloc)
        devis.reference, devis.company_id = 'DEV-TEST-3', 4
        devis.save = mock.Mock(side_effect=AssertionError('la commande n’écrit rien'))
        jamais = SimpleNamespace(**dict(vars(devis), pk=8, reference='DEV-TEST-4'))

        def lire(devis_id, company):
            en_liste.append(devis_retenu._EN_LISTE.get())
            return servi if devis_id == 7 else None
        with mock.patch(self.PATCH_SERVI, side_effect=lire), self._tarifs(), \
                mock.patch('apps.ventes.management.commands.lister_devis_batterie_unique.devis_a_lister',
                           return_value=[devis, jamais]):
            attendu = S.comparaison_sans_du_devis(devis)
            en_liste.clear()
            call_command('lister_devis_batterie_unique', stdout=sortie)
        texte = sortie.getvalue()
        self.assertEqual(en_liste, [True, True])
        self.assertLess(attendu['ecart_mad'], 0)
        self.assertIn(f"société 4 · DEV-TEST-3 sans batterie : autoconso {attendu['autoconso_avant'] * 100:.1f} % → "
                      f"{attendu['autoconso_apres'] * 100:.1f} %", texte)
        self.assertIn(f"économies {attendu['economie_avant_mad']:.0f} MAD/an → "
                      f"{attendu['economie_apres_mad']:.0f} MAD/an", texte)
        self.assertNotIn('DEV-TEST-4', texte)  # aucune simulation : rien ne change
        self.assertIn('1 brouillons sans batterie avec une simulation listés', texte)
        self.assertEqual(repr(bloc), intact)
        devis.save.assert_not_called()


class BatterieCalculUniqueTest(SimpleTestCase):
    """ACAL2148 (D-ACAL-311), reprise lot 69 — UN calcul de batterie : l'option « avec »
    de l'étude du devis lit le BILAN ENTIER du calepinage, mois par mois. Trois cas
    du vérificateur (été saturé, hiver court, batterie surdimensionnée), chacun un
    calepinage physiquement cohérent et un moteur de devis qui dit autre chose ;
    économies issues du barème réel (aucun chiffre inventé)."""

    RENDEMENT = 0.9
    JOURS = (31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31)
    #: (production, consommation, autoconsommation directe) par mois, capacité utile.
    CAS = {
        'ete_sature': ((350.0,) * 4 + (900.0,) * 6 + (350.0,) * 2, (400.0,) * 12,
                       (150.0,) * 4 + (220.0,) * 6 + (150.0,) * 2, 9.0),
        'hiver_court': ((250.0,) * 3 + (700.0,) * 6 + (250.0,) * 3, (500.0,) * 12,
                        (180.0,) * 3 + (260.0,) * 6 + (180.0,) * 3, 9.0),
        'surdimensionnee': ((600.0,) * 12, (400.0,) * 12, (200.0,) * 12, 30.0),
    }
    PATCH_SERVI = 'apps.ventes.selectors_calepinage.bilan_batterie_du_calepinage'

    @classmethod
    def _cas(cls, nom):
        """``(bloc du moteur du devis, bilan servi par le calepinage, capacité)``."""
        from apps.ventes.etude_horaire import _bloc_vide, _cumuler, _finaliser
        prods, consos, directs, capacite = cls.CAS[nom]
        r = cls.RENDEMENT
        mois, annuel, saisons = [], _bloc_vide(), {'ete': _bloc_vide(), 'hiver': _bloc_vide()}
        par_mois, tot = [], dict.fromkeys(('stocke', 'restitue', 'export', 'import', 'auto'), 0.0)
        for i, (j, prod, conso, direct) in enumerate(zip(cls.JOURS, prods, consos, directs)):
            # Calepinage : la batterie charge le surplus, rend au plus sa capacité par jour et le besoin restant.
            restitue = min((prod - direct) * r, capacite * j, conso - direct)
            stocke = restitue / r
            export, imp = prod - direct - stocke, conso - direct - restitue
            par_mois.append({'mois': i + 1, 'consommation_kwh': conso, 'production_kwh': prod - (stocke - restitue),
                             'autoconsomme_kwh': direct + restitue, 'import_reseau_kwh': imp,
                             'export_reseau_kwh': export})
            for cle, val in (('stocke', stocke), ('restitue', restitue), ('export', export), ('import', imp),
                             ('auto', direct + restitue)):
                tot[cle] += val
            # Moteur du devis (jour type) : une autre autoconsommation, avec et sans batterie.
            sans = min(direct * 1.1, conso)
            avec = min(conso, sans + min((prod - sans) * r, capacite * j))
            f_sans = B.economie_deux_factures_mad(conso, conso - sans, jours=j)
            f_avec = B.economie_deux_factures_mad(conso, conso - avec, jours=j)
            cumul = dict(_bloc_vide(), production_kwh=prod, consommation_kwh=conso, autoconsomme_sans_kwh=sans,
                         autoconsomme_avec_kwh=avec, surplus_sans_kwh=prod - sans, import_sans_kwh=conso - sans,
                         economie_sans_mad=f_sans['economie_mad'], economie_avec_mad=f_avec['economie_mad'],
                         facture_avant_mad=f_sans['facture_avant_mad'],
                         facture_apres_sans_mad=f_sans['facture_apres_mad'],
                         facture_apres_avec_mad=f_avec['facture_apres_mad'])
            saison = 'ete' if 4 <= i <= 9 else 'hiver'
            _cumuler(annuel, cumul)
            _cumuler(saisons[saison], cumul)
            mois.append(dict(_finaliser(cumul), mois=i + 1, saison=saison, jours=j))
        bloc = {'batterie_kwh_utile': capacite, 'mois': mois, 'annuel': _finaliser(annuel),
                'saisons': {s: _finaliser(c) for s, c in saisons.items()}}
        servi = {'strategie': 'autoconso', 'capacite_utile_kwh': capacite, 'perime': False,
                 'energie_restituee_kwh': tot['restitue'], 'energie_stockee_kwh': tot['stocke'],
                 'energie': {'production_kwh': sum(prods), 'consommation_kwh': sum(consos),
                             'autoconsomme_kwh': tot['auto'], 'export_kwh': tot['export'],
                             'import_reseau_kwh': tot['import'],
                             'pertes_batterie_kwh': tot['stocke'] - tot['restitue'], 'variation_stock_kwh': 0.0,
                             'ecretage_recupere_kwh': 0.0, 'charge_reseau_kwh': 0.0},
                 'autoconsommation': {'energie': {'apres_batterie': True}, 'par_mois': par_mois}}
        return bloc, servi, capacite

    def _bilan(self, servi, bloc, capacite=None):
        from apps.ventes.horaire.batterie_servie import bilan_depuis_servi
        return bilan_depuis_servi(servi, capacite_utile_kwh=capacite or bloc['batterie_kwh_utile'],
                                  mois_devis=bloc['mois'])

    def test_trois_cas_le_devis_lit_le_bilan_entier_du_calepinage(self):
        from apps.ventes.horaire.batterie_servie import CLE_BLOC, aligner_bloc
        for nom in self.CAS:
            with self.subTest(cas=nom):
                bloc, servi, capacite = self._cas(nom)
                intact = repr(bloc)
                bilan, motif = self._bilan(servi, bloc)
                self.assertEqual(motif, '')
                aligne, motif = aligner_bloc(bloc, bilan, tranches=None, charges_fixes_mad=None)
                self.assertEqual(motif, '')
                self.assertEqual(repr(bloc), intact)  # l'entrée n'est jamais modifiée
                energie = servi['energie']
                # Année du devis = année du calepinage, au kWh.
                self.assertAlmostEqual(aligne['annuel']['autoconsomme_avec_kwh'], energie['autoconsomme_kwh'],
                                       delta=1.0)
                trace = aligne[CLE_BLOC]
                # Autoconsommé + injecté (+ pertes et variation de la batterie) = production.
                self.assertAlmostEqual(trace['autoconsomme_kwh_an'] + trace['injection_kwh_an']
                                       + trace['pertes_kwh_an'] + trace['variation_stock_kwh_an'],
                                       trace['production_kwh'], delta=1.0)
                # Énergie restituée ≤ énergie chargée × rendement.
                self.assertLessEqual(trace['restitue_kwh_an'], trace['stocke_kwh_an'] * self.RENDEMENT + 0.1)
                self.assertAlmostEqual(trace['direct_kwh_an'], sum(self.CAS[nom][2]), delta=0.2)
                for m, b in zip(aligne['mois'], servi['autoconsommation']['par_mois']):
                    self.assertAlmostEqual(m['autoconsomme_avec_kwh'], b['autoconsomme_kwh'], delta=0.01)
                    self.assertLessEqual(m['autoconsomme_avec_kwh'], m['consommation_kwh'])
                    self.assertLessEqual(m['autoconsomme_avec_kwh'] + b['export_reseau_kwh'],
                                         m['production_kwh'] + 0.01)
                    self.assertLessEqual(m['taux_autoconso_avec'], 1.0)
                    self.assertLessEqual(m['couverture_avec'], 1.0)
                    self.assertGreaterEqual(m['autoconsomme_avec_kwh'], 0.0)
                attendu = sum(B.economie_deux_factures_mad(
                    m['consommation_kwh'], m['consommation_kwh'] - b['autoconsomme_kwh'],
                    jours=m["jours"])["economie_mad"]
                    for m, b in zip(bloc["mois"], servi["autoconsommation"]["par_mois"]))
                self.assertAlmostEqual(aligne['annuel']['economie_avec_mad'], attendu, delta=0.12)
                self.assertEqual(aligne['annuel']['economie_sans_mad'], bloc['annuel']['economie_sans_mad'])
                self.assertEqual(aligne['annuel']['autoconsomme_sans_kwh'], bloc['annuel']['autoconsomme_sans_kwh'])

    def test_r1_lot69_une_seule_definition_du_taux_autoconsommation(self):
        """R1 (lot 69) — sur les trois cas : la carte du devis (bloc aligné) divise par la
        production livrée du calepinage, les tailles comparées et les autres profils (moteur)
        par la production livrée du moteur — autoconsommé ÷ (autoconsommé + injecté), la
        même formule. Économies, couverture et production restent ceux du moteur."""
        from apps.ventes.horaire.batterie_servie import aligner_bloc, taux_au_compteur
        r = self.RENDEMENT
        for nom in self.CAS:
            with self.subTest(cas=nom):
                bloc, servi, _ = self._cas(nom)
                prods, consos, directs, capacite = self.CAS[nom]
                auto = injecte = 0.0
                for j, prod, conso, direct in zip(self.JOURS, prods, consos, directs):
                    sans = min(direct * 1.1, conso)
                    avec = min(conso, sans + min((prod - sans) * r, capacite * j))
                    auto, injecte = auto + avec, injecte + (prod - sans) - (avec - sans) / r
                annuel = bloc['annuel']
                intact = repr(annuel)
                compare = taux_au_compteur(annuel, r)
                self.assertEqual(repr(annuel), intact)
                self.assertAlmostEqual(compare['taux_autoconso_avec'], auto / (auto + injecte), places=3)
                self.assertGreater(compare['taux_autoconso_avec'], annuel['taux_autoconso_avec'])
                for cle in ('production_kwh', 'couverture_avec', 'taux_autoconso_sans',
                            'economie_avec_mad', 'economie_sans_mad'):
                    self.assertEqual(compare[cle], annuel[cle])
                bilan, _ = self._bilan(servi, bloc)
                aligne, _ = aligner_bloc(bloc, bilan, tranches=None, charges_fixes_mad=None)
                par_mois = servi['autoconsommation']['par_mois']
                a = sum(m['autoconsomme_kwh'] for m in par_mois)
                self.assertAlmostEqual(aligne['annuel']['taux_autoconso_avec'],
                                       a / (a + sum(m['export_reseau_kwh'] for m in par_mois)), places=3)
                # Déjà au compteur : rendu tel quel (le profil réel n'est jamais recalculé).
                self.assertIs(taux_au_compteur(aligne['annuel'], r), aligne['annuel'])

    def test_un_bilan_impossible_ou_different_est_refuse_avec_son_motif(self):
        import copy

        from apps.ventes.horaire.batterie_servie import aligner_bloc
        bloc, servi, capacite = self._cas('ete_sature')

        def muter(chemin, valeur):
            neuf = copy.deepcopy(servi)
            cible = neuf
            for cle in chemin[:-1]:
                cible = cible[cle]
            cible[chemin[-1]] = valeur(cible[chemin[-1]]) if callable(valeur) else valeur
            return neuf
        refus = {
            'périmée': muter(('perime',), True),
            'stratégie': muter(('strategie',), 'peak_shaving'),
            'réseau': muter(('energie', 'charge_reseau_kwh'), 40.0),
            'capacité': muter(('capacite_utile_kwh',), 12.0),
            'mensuel': muter(('autoconsommation', 'energie', 'apres_batterie'), False),
            'mois 1 manque': muter(('autoconsommation', 'par_mois', 0, 'autoconsomme_kwh'), None),
            'production': muter(('energie', 'production_kwh'), lambda v: v * 1.02),
            'consommation du mois 7': muter(('autoconsommation', 'par_mois', 6, 'consommation_kwh'), 450.0),
            'physiquement impossible': muter(('autoconsommation', 'par_mois', 6, 'autoconsomme_kwh'),
                                             lambda v: v + 50.0),
            'ne se referme pas': muter(('energie_restituee_kwh',), lambda v: v * 2),
        }
        for attendu, total in refus.items():
            with self.subTest(motif=attendu):
                bilan, motif = self._bilan(total, bloc)
                self.assertIsNone(bilan)
                self.assertIn(attendu, motif)
        self.assertIsNone(self._bilan(None, bloc)[0])
        # Avec batterie, moins que le devis sans batterie : pricing plancherait (troisième chiffre).
        bilan = self._bilan(servi, bloc)[0]
        moins = dict(bilan, par_mois=[dict(m, autoconsomme_kwh=0.0) for m in bilan['par_mois']])
        aligne, motif = aligner_bloc(bloc, moins, tranches=None, charges_fixes_mad=None)
        self.assertIsNone(aligne)
        self.assertIn('moins que l’étude sans batterie', motif)
        # Double contrôle : un mois dont le barème ne se rejoue pas ⇒ aucun alignement.
        bloc['mois'][3]['economie_avec_mad'] += 50
        self.assertIsNone(aligner_bloc(bloc, bilan, tranches=None, charges_fixes_mad=None)[0])

    def test_repli_jamais_muet_motif_juste_et_ligne_a_regler(self):
        """C1 (lot 69) — consommation du devis à −0,2 % / −0,4 % : le motif dit que les deux
        consommations diffèrent (valeurs et où corriger) ; batterie à 0 kWh : elle n'a rien
        restitué. Le motif rangé d'un brouillon devient une ligne à régler ; jamais pour un envoyé."""
        from types import SimpleNamespace

        from apps.ventes.coherence.registre import REGISTRE, charger_regles
        from apps.ventes.horaire import batterie_servie as BS
        bloc, servi, _ = self._cas('ete_sature')
        conso_b = servi['energie']['consommation_kwh']
        for facteur in (0.998, 0.996):
            with self.subTest(facteur=facteur):
                moins = dict(bloc, mois=[dict(m, consommation_kwh=m['consommation_kwh'] * facteur)
                                         for m in bloc['mois']])
                bilan, motif = self._bilan(servi, moins)
                self.assertIsNone(bilan)
                self.assertIn(f'la consommation du devis ({conso_b * facteur:.0f} kWh/an) et celle du '
                              f'calepinage ({conso_b:.0f} kWh/an) diffèrent', motif)
                self.assertIn('reprendre au calepinage les mêmes factures que le devis', motif)
        bilan, motif = self._bilan(dict(servi, energie_restituee_kwh=0.0), bloc)
        self.assertIsNone(bilan)
        self.assertIn('n’a rien restitué sur l’année', motif)
        self.assertNotIn('ne se referme pas', motif)
        charger_regles()
        regle = REGISTRE['CAL_BATTERIE_NON_LUE']
        refuse = dict(bloc, **{BS.CLE_REFUS: {'motif': motif, 'empreinte': 'x'}})
        brouillon = SimpleNamespace(pk=3, statut='brouillon', etude_params={'etude_horaire': refuse})
        self.assertEqual(BS.refus_a_regler(brouillon)['cause'],
                         f'le devis n’a pas pu lire la batterie du calepinage : {motif}')
        ligne, = regle.check(regle, brouillon, None)
        self.assertIn('n’a rien restitué', ligne.message)
        self.assertIn(BS.GESTE_REFUS, ligne.message)
        for statut in ('envoye', 'accepte'):
            self.assertEqual(regle.check(regle, SimpleNamespace(pk=3, statut=statut, etude_params={
                'etude_horaire': refuse}), None), [])
        lu = SimpleNamespace(pk=3, statut='brouillon', etude_params={'etude_horaire': bloc})
        self.assertIsNone(BS.refus_a_regler(lu))

    def test_portes_brouillon_vivant_envoye_range_signe_fige(self):
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.domain.etudes import CLES_DERIVEES_NON_COPIEES
        from apps.ventes.horaire import batterie_servie as BS
        bloc, servi, _ = self._cas('hiver_court')
        auto_b = servi['energie']['autoconsomme_kwh']
        interdit = AssertionError('un devis sorti du brouillon ne relit jamais le calepinage')

        def devis(statut, **params):
            return SimpleNamespace(pk=7, statut=statut, mode_installation='residentiel', company=None,
                                   etude_params=dict(etude_horaire=bloc, **params))
        with mock.patch(self.PATCH_SERVI, side_effect=interdit), \
                mock.patch.object(BS, '_tarifs', return_value=(None, None)):
            # Envoyé avant le lot (aucun bilan rangé) : rendu identique à l'octet.
            avant = repr(bloc)
            self.assertIs(BS.batterie_unique(devis('envoye'), bloc), bloc)
            self.assertEqual(repr(bloc), avant)
            # Bilan rangé d'un ancien format (sans ses mois) : jamais lu.
            self.assertIs(BS.batterie_unique(devis('accepte', batterie_servie_envoi={'restitue_kwh_an': 600.0}),
                                             bloc), bloc)
            range_ = self._bilan(servi, bloc)[0]
            signe = BS.batterie_unique(devis('accepte', batterie_servie_envoi=range_), bloc)
            self.assertAlmostEqual(signe['annuel']['autoconsomme_avec_kwh'], auto_b, delta=1.0)
        brouillon = devis('brouillon')
        with mock.patch(self.PATCH_SERVI, return_value=servi), \
                mock.patch.object(BS, '_tarifs', return_value=(None, None)):
            aligne = BS.batterie_unique(brouillon, bloc)
            self.assertAlmostEqual(aligne['annuel']['autoconsomme_avec_kwh'], auto_b, delta=1.0)
            self.assertEqual(aligne[BS.CLE_BLOC]['empreinte'], BS.empreinte_servi(servi))
            brouillon.etude_params = {'etude_horaire': aligne}
            self.assertTrue(BS.batterie_servie_a_jour(brouillon, aligne))
            range_envoi = BS.bilan_a_ranger_a_l_envoi(brouillon)
            self.assertEqual(range_envoi['par_mois'], aligne[BS.CLE_BLOC]['par_mois'])
        bouge = dict(servi, energie_restituee_kwh=servi['energie_restituee_kwh'] - 5)
        with mock.patch(self.PATCH_SERVI, return_value=bouge):
            # Le calepinage a bougé : le bloc est périmé et rien n'est rangé à l'envoi.
            self.assertFalse(BS.batterie_servie_a_jour(brouillon, aligne))
            self.assertIsNone(BS.bilan_a_ranger_a_l_envoi(brouillon))
        with mock.patch(self.PATCH_SERVI, return_value=dict(servi, perime=True)), \
                mock.patch.object(BS, '_tarifs', return_value=(None, None)):
            # Refus d'un brouillon : le motif est gardé, l'étude garde son moteur.
            refuse = BS.batterie_unique(devis('brouillon'), bloc)
            self.assertIn('périmée', refuse[BS.CLE_REFUS]['motif'])
            self.assertEqual(refuse['annuel'], bloc['annuel'])
            self.assertIn('périmée', BS.motif_refus(SimpleNamespace(etude_params={'etude_horaire': refuse})))
        # Une copie (V2, duplication) ne reprend jamais le bilan rangé à l'envoi.
        self.assertIn(BS.CLE_BATTERIE_ENVOI, CLES_DERIVEES_NON_COPIEES)

    def test_commande_de_controle_lecture_seule(self):
        from io import StringIO
        from types import SimpleNamespace
        from unittest import mock

        from django.core.management import call_command

        from apps.ventes.horaire import batterie_servie as BS

        def interdit(*a, **k):
            raise AssertionError('la commande n’écrit rien')
        bloc, servi, _ = self._cas('ete_sature')
        devis = SimpleNamespace(pk=9, reference='DEV-TEST-1', statut='brouillon', mode_installation='residentiel',
                                company=SimpleNamespace(pk=4, nom='Société test'), company_id=4,
                                etude_params={'etude_horaire': bloc}, save=interdit)
        sans_reglage = SimpleNamespace(pk=10, reference='DEV-TEST-2', statut='brouillon',
                                       mode_installation='residentiel', company=None,
                                       etude_params={'etude_horaire': bloc}, save=interdit)
        apres = BS.aligner_bloc(bloc, self._bilan(servi, bloc)[0], tranches=None, charges_fixes_mad=None)[0]
        ecart_pt = abs(apres['annuel']['taux_autoconso_avec'] - bloc['annuel']['taux_autoconso_avec']) * 100
        ecart_mad = apres['annuel']['economie_avec_mad'] - bloc['annuel']['economie_avec_mad']
        sortie = StringIO()
        commande = 'apps.ventes.management.commands.lister_devis_batterie_unique'
        # R1 (lot 69) — les cartes Éco / Max : taux du moteur (avant) → au compteur (après).
        cartes = [('Éco', 0.50, 0.55), ('Max', 0.40, 0.47)]
        with mock.patch(f'{commande}.devis_a_lister', return_value=[devis, sans_reglage]), \
                mock.patch(f'{commande}.taux_des_cartes_comparees',
                           side_effect=lambda d: cartes if d.pk == 9 else []), \
                mock.patch(self.PATCH_SERVI, return_value=servi), \
                mock.patch.object(BS, '_tarifs', side_effect=lambda d, **k: (None, None) if d.pk == 9 else None):
            call_command('lister_devis_batterie_unique', stdout=sortie)
        texte = sortie.getvalue()
        self.assertIn(f'écart {ecart_pt:.2f} pt, {ecart_mad:+.0f} MAD/an', texte)
        self.assertIn(f"économies {bloc['annuel']['economie_avec_mad']:.0f} MAD/an", texte)
        self.assertIn('DEV-TEST-2', texte)
        self.assertIn('rien n’est créé', texte)
        # C6 (lot 69) : la société et les chiffres de l'option sans batterie sont listés.
        self.assertIn('société 4 (Société test) · DEV-TEST-1 autoconso avec batterie', texte)
        self.assertIn(f"autoconso sans batterie {bloc['annuel']['taux_autoconso_sans'] * 100:.1f} %", texte)
        self.assertIn(f"(sans batterie {bloc['annuel']['economie_sans_mad']:.0f} MAD/an)", texte)
        self.assertTrue(texte.strip().splitlines()[-1].startswith('Plus grand écart : '))
        self.assertIn('cartes Éco 50.0 % → 55.0 %, Max 40.0 % → 47.0 %', texte)
        self.assertEqual(texte.strip().splitlines()[-1],
                         f'Plus grand écart : {ecart_pt:.2f} pt (DEV-TEST-1) ; {ecart_mad:+.0f} MAD/an (DEV-TEST-1)'
                         ' ; cartes Éco / Max 7.00 pt (DEV-TEST-1, Max).')
        self.assertNotIn(BS.CLE_BLOC, devis.etude_params['etude_horaire'])

    def test_commande_r1_cartes_eco_max_lecture_seule(self):
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes import offres_tailles as ot
        from apps.ventes.horaire import batterie_servie as BS
        from apps.ventes.management.commands.lister_devis_batterie_unique import taux_des_cartes_comparees

        devis = SimpleNamespace(pk=9, reference='DEV-TEST-1', company=SimpleNamespace(pk=4))

        def moteur(contexte, nb, config=None, *, avec_servable=True, sortie_profonde=None):
            sortie_profonde['etude'] = {'annuel': {'taux_autoconso_avec': nb / 100}}
            return {}
        with mock.patch.object(BS, '_tarifs', return_value=None), \
                mock.patch.object(ot, '_contexte') as contexte:
            # Société sans réglage tarifaire : rien n'est calculé (le moteur en créerait un).
            self.assertEqual(taux_des_cartes_comparees(devis), [])
            contexte.assert_not_called()
        with mock.patch.object(BS, '_tarifs', return_value=(None, None)), \
                mock.patch.object(ot, '_contexte', return_value=object()), \
                mock.patch.object(ot, '_compter_panneaux_du_devis', return_value=10), \
                mock.patch.object(ot, '_champs_des_tailles', return_value={'eco': 8, 'recommande': 10, 'max': 14}), \
                mock.patch.object(ot, 'lire_config_stockee', return_value={'max': {'config': {'nb_panneaux': 16}}}), \
                mock.patch('apps.ventes.domain.composition_imposee.cles_tailles_servies',
                           return_value=('recommande', 'eco', 'max')), \
                mock.patch.object(ot, '_carte_moteur', side_effect=moteur), \
                mock.patch.object(ot, '_annuel_au_compteur', side_effect=lambda c, e: {
                    'taux_autoconso_avec': e['annuel']['taux_autoconso_avec'] + 0.1}):
            cartes = taux_des_cartes_comparees(devis)
        # La configuration stockée de Max (16 panneaux) l'emporte sur le champ dérivé.
        self.assertEqual([(t, round(a, 2), round(b, 2)) for t, a, b in cartes],
                         [('Éco', 0.08, 0.18), ('Max', 0.16, 0.26)])
        with mock.patch.object(BS, '_tarifs', side_effect=RuntimeError('illisible')):
            self.assertEqual(taux_des_cartes_comparees(devis), [])

    def test_bloc_perime_quand_le_bilan_du_calepinage_bouge(self):
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.domain.etudes import _bloc_horaire_deja_a_jour
        from apps.ventes.horaire import batterie_servie as BS
        bloc, servi, _ = self._cas('surdimensionnee')
        brouillon = SimpleNamespace(pk=11, statut='brouillon', mode_installation='residentiel', company=None,
                                    etude_params={})
        with mock.patch(self.PATCH_SERVI, return_value=servi), \
                mock.patch.object(BS, '_tarifs', return_value=(None, None)):
            aligne = dict(BS.batterie_unique(brouillon, bloc), kwc=6.0, _empreinte_entrees='E')
        brouillon.etude_params = {'etude_horaire': aligne}
        with mock.patch('apps.ventes.domain.entrees.empreinte_entrees_du_devis', return_value='E'), \
                mock.patch('apps.ventes.horaire.batterie_lignes.capacite_batterie_du_devis', return_value=30.0):
            with mock.patch(self.PATCH_SERVI, return_value=servi):
                self.assertTrue(_bloc_horaire_deja_a_jour(brouillon, 6.0))
            with mock.patch(self.PATCH_SERVI, return_value=dict(servi, perime=True)):
                self.assertFalse(_bloc_horaire_deja_a_jour(brouillon, 6.0))
            # Un brouillon d'avant la reprise (ni trace ni refus) : recalculé une fois.
            brouillon.etude_params = {'etude_horaire': dict(bloc, kwc=6.0, _empreinte_entrees='E')}
            with mock.patch(self.PATCH_SERVI, return_value=servi):
                self.assertFalse(_bloc_horaire_deja_a_jour(brouillon, 6.0))

    def test_simulation_du_calepinage_rafraichit_les_brouillons_seulement(self):
        """C2 (lot 69) : une simulation rangée passe par le bus ; seul le brouillon lié
        recalcule son étude, l'envoyé et le signé ne sont jamais touchés, la société filtre."""
        import contextlib
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes import receivers
        from apps.ventes.domain import etudes
        from core.events import calepinage_simule
        parc = {1: SimpleNamespace(pk=1, statut='brouillon', etude_params={}),
                2: SimpleNamespace(pk=2, statut='envoye', etude_params={}),
                3: SimpleNamespace(pk=3, statut='accepte', etude_params={})}
        lus = []

        def lu(devis_id, company_id):
            lus.append((devis_id, company_id))
            return parc.get(devis_id) if company_id == 7 else None
        with mock.patch('apps.calepinage.selectors_devis.devis_ids_du_calepinage', return_value=[1, 2, 3]), \
                mock.patch('django.db.transaction.on_commit', side_effect=lambda f, *a, **k: f()), \
                mock.patch('django.db.transaction.atomic', side_effect=lambda *a, **k: contextlib.nullcontext()), \
                mock.patch.object(etudes, '_devis_lu', side_effect=lu), \
                mock.patch.object(etudes, '_devis_verrouille', side_effect=lambda i, c: parc.get(i)), \
                mock.patch.object(etudes, '_blocs_a_ranger', return_value=({'kwc': 6.0}, None)) as calcul, \
                mock.patch.object(etudes, '_ranger_blocs_horaires') as ranger, \
                mock.patch('apps.ventes.domain.ecretage_onduleur.mettre_en_file'):
            receivers._sur_calepinage_simule_batterie(None, calepinage=object(), company_id=7)
            self.assertEqual([c.args[0] for c in calcul.call_args_list], [parc[1]])
            self.assertEqual([c.args[0] for c in ranger.call_args_list], [parc[1]])
            self.assertEqual(lus, [(1, 7), (2, 7), (3, 7)])
            # Une autre société ne voit aucun devis ; une erreur ne remonte jamais.
            ranger.reset_mock()
            self.assertEqual(etudes.rafraichir_batterie_des_brouillons([1], 8), [])
            ranger.assert_not_called()
            calcul.side_effect = RuntimeError('panne')
            self.assertEqual(etudes.rafraichir_batterie_des_brouillons([1], 7), [])
            ranger.assert_not_called()
        abonnes = [r[1]() for r in calepinage_simule.receivers]
        self.assertIn(receivers._sur_calepinage_simule_batterie, abonnes)

    def test_r3_lot69_simulation_de_variante_brouillon_seul(self):
        """R3 (lot 69) : l'annonce d'une VARIANTE (expéditeur = la variante, pivot en
        ``calepinage``) passe par le même bus ; seul le brouillon est relu, l'envoyé et le
        signé ne sont jamais touchés."""
        import contextlib
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.domain import etudes
        from core.events import calepinage_simule

        class _Variante:
            pass
        parc = {1: SimpleNamespace(pk=1, statut='brouillon', etude_params={}),
                2: SimpleNamespace(pk=2, statut='envoye', etude_params={}),
                3: SimpleNamespace(pk=3, statut='accepte', etude_params={})}
        with mock.patch('apps.calepinage.selectors_devis.devis_ids_du_calepinage', return_value=[1, 2, 3]), \
                mock.patch('django.db.transaction.on_commit', side_effect=lambda f, *a, **k: f()), \
                mock.patch('django.db.transaction.atomic', side_effect=lambda *a, **k: contextlib.nullcontext()), \
                mock.patch.object(etudes, '_devis_lu', side_effect=lambda i, c: parc.get(i)), \
                mock.patch.object(etudes, '_devis_verrouille', side_effect=lambda i, c: parc.get(i)), \
                mock.patch.object(etudes, '_blocs_a_ranger', return_value=({'kwc': 6.0}, None)), \
                mock.patch.object(etudes, '_ranger_blocs_horaires') as ranger, \
                mock.patch('apps.ventes.domain.ecretage_onduleur.mettre_en_file'):
            calepinage_simule.send(sender=_Variante, calepinage=SimpleNamespace(pk=3), company_id=7)
        self.assertEqual([c.args[0] for c in ranger.call_args_list], [parc[1]])

    def test_verrou_lot69_calcul_hors_verrou_puis_reverification(self):
        """D-ACAL-311 (verrou) : le recalcul (PVGIS possible) se fait AVANT le verrou du devis ;
        sous le verrou, statut et étude rangée sont revérifiés. Passé à « envoyé » entre le calcul
        et l'écriture → rien écrit ; étude changée entre-temps → rien écrit ; sinon une écriture."""
        import contextlib
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.domain import etudes
        lu = SimpleNamespace(pk=1, statut='brouillon', etude_params={'etude_horaire': {'kwc': 6.0, 'v': 1}})
        ordre = []

        def calcul(devis):
            ordre.append('calcul')
            return ({'kwc': 6.0, 'v': 2}, None)

        def cas(verrouille):
            def prendre(devis_id, company_id):
                ordre.append('verrou')
                return verrouille
            ordre.clear()
            with mock.patch('django.db.transaction.atomic', side_effect=lambda *a, **k: contextlib.nullcontext()), \
                    mock.patch.object(etudes, '_devis_lu', return_value=lu), \
                    mock.patch.object(etudes, '_devis_verrouille', side_effect=prendre), \
                    mock.patch.object(etudes, '_blocs_a_ranger', side_effect=calcul), \
                    mock.patch('apps.ventes.domain.etude_schema.ecrire') as ecrire, \
                    mock.patch.object(etudes, 'suivre_ligne_inclinaison'):
                vus = etudes.rafraichir_batterie_des_brouillons([1], 7)
            return vus, ecrire
        # Envoyé entre le calcul et l'écriture : rien écrit.
        vus, ecrire = cas(SimpleNamespace(pk=1, statut='envoye', etude_params=dict(lu.etude_params)))
        self.assertEqual((vus, ecrire.call_count), ([], 0))
        self.assertEqual(ordre, ['calcul', 'verrou'])
        # Étude rangée changée entre-temps (vendeur, autre simulation) : rien écrit.
        vus, ecrire = cas(SimpleNamespace(pk=1, statut='brouillon',
                                          etude_params={'etude_horaire': {'kwc': 7.0, 'v': 9}}))
        self.assertEqual((vus, ecrire.call_count), ([], 0))
        # Cas nominal : une seule écriture, sur le devis verrouillé, avec le bloc calculé.
        frais = SimpleNamespace(pk=1, statut='brouillon', etude_params=dict(lu.etude_params))
        vus, ecrire = cas(frais)
        self.assertEqual(vus, [1])
        self.assertEqual(ecrire.call_count, 1)
        self.assertIs(ecrire.call_args.args[0], frais)
        self.assertEqual(ecrire.call_args.kwargs['etude_horaire'], {'kwc': 6.0, 'v': 2})
        self.assertEqual(ordre, ['calcul', 'verrou'])

    def test_taux_d_autoconsommation_avec_egal_a_celui_du_calepinage(self):
        """C3 (lot 69) : le taux « avec » du devis = autoconsommé ÷ production LIVRÉE au compteur
        (autoconsommé + injecté), la définition du calepinage — à 0,01 point sur les trois cas
        (rapport : 58,40 / 78,21 / 66,67 % contre 60,33 / 81,08 / 69,23 %)."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.horaire import batterie_servie as BS
        for nom in ('ete_sature', 'hiver_court', 'surdimensionnee'):
            with self.subTest(nom):
                bloc, servi, _ = self._cas(nom)
                devis = SimpleNamespace(pk=21, statut='brouillon', mode_installation='residentiel', company=None,
                                        etude_params={})
                with mock.patch(self.PATCH_SERVI, return_value=servi), \
                        mock.patch.object(BS, '_tarifs', return_value=(None, None)):
                    aligne = BS.batterie_unique(devis, bloc)
                lignes = servi['autoconsommation']['par_mois']
                auto = sum(m['autoconsomme_kwh'] for m in lignes)
                livree = auto + sum(m['export_reseau_kwh'] for m in lignes)
                self.assertAlmostEqual(aligne['annuel']['taux_autoconso_avec'] * 100, auto / livree * 100,
                                       delta=0.01)
                for m, ligne in zip(aligne['mois'], lignes):
                    livree_mois = ligne['autoconsomme_kwh'] + ligne['export_reseau_kwh']
                    self.assertAlmostEqual(m['taux_autoconso_avec'], ligne['autoconsomme_kwh'] / livree_mois,
                                           delta=0.0001)

    def test_page_client_taille_du_devis_lue_au_calepinage_autres_tailles_au_moteur(self):
        """K1 (lot 69) : à la taille du devis, le curseur et le palier retenu lisent le bilan
        du calepinage ; les autres tailles restent servies (sélecteur gardé), sans recalage."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.horaire import batterie_servie as BS
        from apps.ventes.public import payload_batterie as P
        bloc, servi, _ = self._cas('ete_sature')
        brouillon = SimpleNamespace(pk=12, statut='brouillon', mode_installation='residentiel', company=None,
                                    etude_params={})
        with mock.patch(self.PATCH_SERVI, return_value=servi), \
                mock.patch.object(BS, '_tarifs', return_value=(None, None)):
            aligne = BS.batterie_unique(brouillon, bloc)
        bilan = aligne[BS.CLE_BLOC]
        devis = SimpleNamespace(etude_params={'etude_horaire': aligne})
        dimensionnement = {'recommandation_avec': {'remplissage': {'moyen': 0.8}}}
        # Chiffres du jour type À LA TAILLE DU DEVIS : omis.
        self.assertIsNone(P._batterie_regime_publique(dimensionnement, aligne))
        self.assertFalse(P._remplissage_batterie_publiable(dimensionnement, devis))
        jour = {'1': {'direct_kwh': [0.0] * 24, 'batterie_kwh': [0.0] * 24, 'reseau_kwh': [1.0] * 24,
                      'couverture_pct': 0.0}}
        crans = [{'nb_packs': n, 'capacite_kwh': 4.5 * n, 'couverture_pct': 40.0 + n, 'direct_annuel_kwh': 1.0,
                  'batterie_annuel_kwh': 2.0, 'reseau_annuel_kwh': 3.0, 'se_remplit_tous_les_jours': True,
                  'jours_types': jour} for n in (0, 1, 2, 3)]
        sortie = P._cran_du_calepinage(devis, {'pas': crans, 'nb_packs_max': 3}, 2)
        self.assertEqual([p['nb_packs'] for p in sortie['pas']], [0, 1, 2, 3])
        autres = [p for p in sortie['pas'] if p['nb_packs'] != 2]
        self.assertEqual(autres, [c for c in crans if c['nb_packs'] != 2])  # rien recalé
        cran = sortie['pas'][2]
        self.assertEqual(cran['source'], 'calepinage')
        self.assertEqual(cran['jours_types'], {})
        self.assertAlmostEqual(cran['couverture_pct'],
                               100 * bilan['autoconsomme_kwh_an'] / bilan['consommation_kwh'], delta=0.05)
        self.assertAlmostEqual(
            cran['autoconsommation_pct'],
            100 * bilan['autoconsomme_kwh_an'] / (bilan['autoconsomme_kwh_an'] + bilan['injection_kwh_an']),
            delta=0.05)
        self.assertEqual(cran['batterie_annuel_kwh'], bilan['restitue_kwh_an'])
        # R4 (lot 69) : l'année injecte → le bilan ne prouve rien (inconnu, jamais « oui ») ;
        # la batterie stocke et l'année n'injecte rien → elle ne se remplit pas tous les jours.
        self.assertGreater(bilan['injection_kwh_an'], 1)
        self.assertIsNone(cran['se_remplit_tous_les_jours'])
        self.assertIs(P._remplit_selon_le_bilan(dict(bilan, injection_kwh_an=0.0)), False)
        self.assertIsNone(P._remplit_selon_le_bilan(dict(bilan, injection_kwh_an=0.0, stocke_kwh_an=0.0)))
        self.assertIsNone(P._remplit_selon_le_bilan({}))
        self.assertAlmostEqual(cran['jour_moyen_kwh']['batterie'], bilan['restitue_kwh_an'] / 365, delta=0.05)
        # Bilan illisible : le cran du devis est retiré, jamais complété par le jour type.
        casse = dict(aligne, **{BS.CLE_BLOC: dict(bilan, restitue_kwh_an=None)})
        vide = P._cran_du_calepinage(SimpleNamespace(etude_params={'etude_horaire': casse}), {'pas': crans}, 2)
        self.assertEqual([p['nb_packs'] for p in vide['pas']], [0, 1, 3])
        # Étude du jour type : la couverture passe telle quelle.
        self.assertIs(P._cran_du_calepinage(SimpleNamespace(etude_params={'etude_horaire': bloc}),
                                            sortie, 2), sortie)
        # Sélecteur de paliers : gardé ; le retenu porte l'économie de l'étude, payback omis.
        paliers = [{'capacite_kwh': 9.0, 'retenu': True, 'economies_annuelles': 1.0, 'payback_annees': 4.0},
                   {'capacite_kwh': 18.0, 'retenu': False, 'economies_annuelles': 2.0, 'payback_annees': 6.0}]
        servis = P._palier_retenu_du_calepinage(devis, paliers)
        self.assertEqual(servis[0]['economies_annuelles'], round(aligne['annuel']['economie_avec_mad'], 2))
        self.assertIsNone(servis[0]['payback_annees'])
        self.assertEqual(servis[1], paliers[1])

    def test_cablage_reel_de_blocs_au_plan(self):
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.conception.etudes_lignes import _blocs_au_plan
        from apps.ventes.horaire import batterie_servie as BS
        bloc, servi, capacite = self._cas('hiver_court')
        brouillon = SimpleNamespace(pk=13, statut='brouillon', mode_installation='residentiel', company=None,
                                    etude_params={})
        with mock.patch('apps.ventes.domain.entrees.entrees_depuis_devis', return_value=None), \
                mock.patch('apps.ventes.domain.inclinaison_residentielle.series_du_plan', return_value=None), \
                mock.patch('apps.ventes.etude_horaire.etude_horaire_pour_devis', return_value=bloc), \
                mock.patch(self.PATCH_SERVI, return_value=servi), \
                mock.patch.object(BS, '_tarifs', return_value=(None, None)):
            principal, sans = _blocs_au_plan(brouillon, {'angle_deg': 30, 'source': 'fiche'}, kwc=6.0,
                                             batterie_kwh_utile=capacite, kwc_sans=None)
        self.assertIsNone(sans)
        self.assertAlmostEqual(principal['annuel']['autoconsomme_avec_kwh'], servi['energie']['autoconsomme_kwh'],
                               delta=1.0)
        self.assertEqual(principal[BS.CLE_BLOC]['empreinte'], BS.empreinte_servi(servi))
        self.assertEqual(principal['inclinaison_deg'], 30)

    def test_rangement_a_l_envoi_frais_ou_recalcule(self):
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.domain import envoi
        from apps.ventes.horaire import batterie_servie as BS
        bloc, servi, _ = self._cas('ete_sature')
        with mock.patch(self.PATCH_SERVI, return_value=servi), \
                mock.patch.object(BS, '_tarifs', return_value=(None, None)):
            aligne = BS.batterie_unique(SimpleNamespace(pk=14, statut='brouillon', mode_installation='residentiel',
                                                        company=None, etude_params={}), bloc)

        def envoyer(servi_au_moment):
            devis = SimpleNamespace(pk=14, statut='brouillon', mode_installation='residentiel', company=None,
                                    etude_params={'etude_horaire': aligne}, save=lambda **k: None)
            ecrire, rafraichir = mock.Mock(), mock.Mock()
            noms = ('refresh_marge_snapshot', 'figer_clauses_devis', 'figer_baremes_forfaits', 'figer_reglages_rendu')
            fige = dict.fromkeys(noms, mock.DEFAULT)
            with mock.patch('apps.ventes.domain.tarification.exiger_approbation_remise'), \
                    mock.patch('apps.ventes.electrical_service.synchroniser_batterie_avant_gel'), \
                    mock.patch('apps.ventes.horaire.productible_pose.base_a_ranger_a_l_envoi', return_value=None), \
                    mock.patch('apps.ventes.domain.etude_schema.ecrire', ecrire), \
                    mock.patch('apps.ventes.domain.etudes.rafraichir_etude_horaire_devis', rafraichir), \
                    mock.patch('apps.ventes.conceptions_options.figer_conceptions_des_options'), \
                    mock.patch.multiple(envoi, **fige), mock.patch(self.PATCH_SERVI, return_value=servi_au_moment):
                envoi.geler_document_engage(devis, None)
            ranges = [c.kwargs[BS.CLE_BATTERIE_ENVOI] for c in ecrire.call_args_list
                      if BS.CLE_BATTERIE_ENVOI in c.kwargs]
            return ranges, rafraichir
        ranges, rafraichir = envoyer(servi)
        rafraichir.assert_not_called()
        self.assertEqual(ranges[0]['par_mois'], aligne[BS.CLE_BLOC]['par_mois'])
        self.assertEqual(ranges[0]['empreinte'], BS.empreinte_servi(servi))
        # Calepinage modifié depuis : l'étude est recalculée et le bilan périmé n'est pas rangé.
        ranges, rafraichir = envoyer(dict(servi, energie_stockee_kwh=servi['energie_stockee_kwh'] + 3))
        rafraichir.assert_called_once()
        self.assertEqual(rafraichir.call_args.kwargs, {'force': True})
        self.assertEqual(ranges, [])
