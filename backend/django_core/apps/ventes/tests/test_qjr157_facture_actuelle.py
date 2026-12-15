# -*- coding: utf-8 -*-
"""QJR157 — la « facture électrique actuelle » compte ce que le client paie.

``two_bills_savings`` ne modélisait que l'ÉNERGIE — ni redevance de compteur
(39,94 MAD/mois) ni TPPAN — alors que sur le chemin ``savings_model='horaire'``
la MÊME vignette est servie par ``bareme``, charges comprises : **le même
client voyait deux factures actuelles différentes selon qu'un bloc horaire
existe ou non**. Trois écarts DÉRIVÉS ici, tous vérifiés :

* 400 kWh/mois : **6 632 MAD/an** publiés (énergie seule) contre **7 891**
  réels (barème complet) ;
* profil saisonnier 700/100 kWh : **6 632** (mois moyen × 12, énergie seule)
  contre **7 366** (douze mois, énergie seule) — le défaut frère (b), la
  docstring promettait « on ne divise JAMAIS l'année avant de tarifer » et le
  code faisait exactement cela ; **8 505** une fois les charges comptées ;
* inversion de la facture SRM de référence (592,77 MAD TTC) :
  **429 kWh/mois** au lieu de **359**, soit **+19 %** — défaut frère (a).

Tests purs — aucune base, aucun réseau.
"""
from unittest import mock

from django.test import SimpleTestCase

from apps.ventes.quote_engine import bareme as B
from apps.ventes.quote_engine import pricing as P

#: Les trois profils du test de parité (le troisième est saisonnier).
PROFIL_PLAT = [400.0] * 12
PROFIL_SAISONNIER = [700.0] * 6 + [100.0] * 6
PROFIL_PETIT = [120.0] * 12


def _facture_bareme(mois_kwh):
    """La MÊME facture, calculée directement par ``bareme`` — la référence."""
    return round(sum(B.facture_mad(kwh)['total_mad'] for kwh in mois_kwh))


class PariteAvecBaremeTests(SimpleTestCase):
    """« une seule facture actuelle pour un même client » — sur trois profils."""

    def _sans(self, mois_kwh, **kwargs):
        conso = sum(mois_kwh)
        resultat = P.two_bills_savings(
            production_kwh=10000, conso_annuelle_kwh=conso,
            autoconso_ratio=0.6, utility='onee',
            repartition_mensuelle=mois_kwh, **kwargs)
        self.assertIsNotNone(resultat)
        return resultat

    def test_profil_plat(self):
        self.assertEqual(self._sans(PROFIL_PLAT)['facture_sans'],
                         _facture_bareme(PROFIL_PLAT))

    def test_profil_saisonnier(self):
        self.assertEqual(self._sans(PROFIL_SAISONNIER)['facture_sans'],
                         _facture_bareme(PROFIL_SAISONNIER))

    def test_profil_petit_consommateur(self):
        self.assertEqual(self._sans(PROFIL_PETIT)['facture_sans'],
                         _facture_bareme(PROFIL_PETIT))

    def test_les_charges_fixes_sont_bien_comptees(self):
        """Écart DÉRIVÉ face à l'ancien modèle énergie-seule, sur 400 kWh."""
        energie_seule = round(
            P._monthly_bill_from_kwh(400.0, P.ONEE_TRANCHES) * 12)
        self.assertEqual(energie_seule, 6632)
        self.assertEqual(self._sans(PROFIL_PLAT)['facture_sans'], 7891)

    def test_une_autoconsommation_totale_laisse_l_abonnement(self):
        """La facture APRÈS n'est jamais nulle : le compteur reste loué."""
        resultat = P.two_bills_savings(
            production_kwh=100000, conso_annuelle_kwh=4800,
            autoconso_ratio=1.0, utility='onee')
        self.assertEqual(resultat['facture_avec'],
                         round(B.charges_fixes_ttc() * 12))

    def test_le_reglage_societe_des_charges_fixes_est_respecte(self):
        avec_reglage = self._sans(PROFIL_PLAT, charges_fixes_mad=50.0)
        self.assertEqual(
            avec_reglage['facture_sans'],
            round(sum(B.facture_mad(k, charges_fixes_mad=50.0)['total_mad']
                      for k in PROFIL_PLAT)))


class DouzeMoisContreMoisMoyenTests(SimpleTestCase):
    """(b) « on ne divise JAMAIS l'année avant de tarifer » — tenu."""

    def _resultat(self, **kwargs):
        return P.two_bills_savings(
            production_kwh=10000, conso_annuelle_kwh=sum(PROFIL_SAISONNIER),
            autoconso_ratio=0.6, utility='onee', **kwargs)

    def test_un_profil_saisonnier_coute_plus_que_son_mois_moyen(self):
        mois_moyen = self._resultat()
        douze_mois = self._resultat(repartition_mensuelle=PROFIL_SAISONNIER)
        self.assertGreater(douze_mois['facture_sans'],
                           mois_moyen['facture_sans'])

    def test_l_ecart_derive_du_seul_effet_saisonnier(self):
        """Énergie seule, pour isoler (b) de l'ajout des charges : 6 632 → 7 366."""
        moyen = round(P._monthly_bill_from_kwh(
            sum(PROFIL_SAISONNIER) / 12, P.ONEE_TRANCHES) * 12)
        douze = round(sum(P._monthly_bill_from_kwh(k, P.ONEE_TRANCHES)
                          for k in PROFIL_SAISONNIER))
        self.assertEqual(moyen, 6632)
        self.assertEqual(douze, 7366)

    def test_un_profil_plat_ne_change_pas_de_methode(self):
        """Douze mois identiques ⇒ mois moyen == douze mois, par construction."""
        conso = sum(PROFIL_PLAT)
        moyen = P.two_bills_savings(10000, conso, 0.6, utility='onee')
        douze = P.two_bills_savings(10000, conso, 0.6, utility='onee',
                                    repartition_mensuelle=PROFIL_PLAT)
        self.assertEqual(moyen['facture_sans'], douze['facture_sans'])

    def test_la_repartition_accepte_des_parts_comme_des_kwh(self):
        conso = sum(PROFIL_SAISONNIER)
        parts = [k / conso for k in PROFIL_SAISONNIER]
        self.assertEqual(
            self._resultat(repartition_mensuelle=PROFIL_SAISONNIER)
            ['facture_sans'],
            self._resultat(repartition_mensuelle=parts)['facture_sans'])

    def test_une_repartition_illisible_retombe_sur_le_mois_moyen(self):
        for mauvaise in (None, [], [1.0] * 5, [0.0] * 12, ['x'] * 12):
            resultat = self._resultat(repartition_mensuelle=mauvaise)
            self.assertEqual(resultat['note_methode'], P.NOTE_MOIS_MOYEN,
                             msg=repr(mauvaise))


class NoteDeMethodeTests(SimpleTestCase):
    """« note de méthode disant le mois moyen si la répartition manque »."""

    def test_sans_repartition_la_note_dit_le_mois_moyen(self):
        note = P.two_bills_savings(
            10000, 4800, 0.6, utility='onee')['note_methode']
        self.assertEqual(note, P.NOTE_MOIS_MOYEN)
        self.assertIn('MOIS MOYEN', note)

    def test_avec_repartition_la_note_dit_les_douze_mois(self):
        note = P.two_bills_savings(
            10000, sum(PROFIL_SAISONNIER), 0.6, utility='onee',
            repartition_mensuelle=PROFIL_SAISONNIER)['note_methode']
        self.assertEqual(note, P.NOTE_DOUZE_MOIS)
        self.assertIn('MOIS PAR MOIS', note)

    def test_la_note_remonte_jusqu_au_roi(self):
        roi = P.calculate_savings_roi(
            puissance_kwc=6.0, total_sans=90000, total_avec=140000,
            utility='onee', conso_annuelle_kwh=4800)
        self.assertEqual(roi['savings_model'], 'factures')
        self.assertEqual(roi['factures_note_methode'], P.NOTE_MOIS_MOYEN)

    def test_hors_modele_factures_la_note_est_absente(self):
        roi = P.calculate_savings_roi(
            puissance_kwc=6.0, total_sans=90000, total_avec=140000,
            utility='onee')
        self.assertNotEqual(roi['savings_model'], 'factures')
        self.assertIsNone(roi['factures_note_methode'])


class InversionFactureTotaleTests(SimpleTestCase):
    """(a) Inverser un TOTAL avec le modèle énergie-seule surestime de +19 %."""

    #: La facture SRM de référence du dépôt : 592,77 MAD TTC ⇒ 359 kWh.
    FACTURE_TTC = 592.77
    KWH_PROUVES = 359.0

    def test_le_mode_facture_totale_retrouve_les_kwh_prouves(self):
        sortie = P.kwh_from_bill(self.FACTURE_TTC, utility='onee',
                                 facture_totale=True)
        self.assertAlmostEqual(sortie['kwh_mensuel'], self.KWH_PROUVES,
                               places=1)
        self.assertFalse(sortie['estimation'])

    def test_le_mode_energie_seule_surestime_d_environ_19_pct(self):
        """Régression NOMMÉE : c'est ce que l'écran envoie aujourd'hui."""
        energie = P.kwh_from_bill(self.FACTURE_TTC, utility='onee')
        self.assertAlmostEqual(energie['kwh_mensuel'], 429.0, places=1)
        surestimation = energie['kwh_mensuel'] / self.KWH_PROUVES - 1.0
        self.assertGreater(surestimation, 0.18)
        self.assertLess(surestimation, 0.20)

    def test_le_defaut_reste_l_inverse_exact_du_bareme_energie(self):
        """Le miroir JS et la garde d'aller-retour ne bougent pas d'un octet."""
        for kwh in (80.0, 140.0, 300.0, 600.0):
            facture = P._monthly_bill_from_kwh(kwh, P.ONEE_TRANCHES)
            self.assertAlmostEqual(
                P.kwh_from_bill(facture, utility='onee')['kwh_mensuel'],
                kwh, places=1, msg=str(kwh))

    def test_une_facture_hors_plage_ne_fabrique_pas_de_kwh(self):
        sortie = P.kwh_from_bill(1e9, utility='onee', facture_totale=True)
        self.assertEqual(sortie['kwh_mensuel'], 0.0)
        self.assertTrue(sortie['estimation'])

    def test_une_facture_vide_reste_une_estimation(self):
        for vide in (0, None, -5):
            sortie = P.kwh_from_bill(vide, utility='onee', facture_totale=True)
            self.assertTrue(sortie['estimation'], msg=repr(vide))


class ExempleAligneCouvertureTests(SimpleTestCase):
    """RPDF16 — l'exemple de la page 3 reprend les montants de la couverture
    quand l'écart n'est qu'un arrondi (devis 1344 : 35 999 / 36 000)."""

    def test_arrondi_aligne_sur_la_couverture_economie_inchangee(self):
        from apps.ventes.quote_engine.residential.trust import _exemple_aligne_couverture
        ex = ('Facture actuelle ≈ 35 999 MAD/an → avec solaire ≈ 9 664 MAD/an'
              ' → économie ≈ 26 335 MAD/an')
        d = {'annual_before': 36000, 'annual_after': 9665}
        self.assertEqual(
            _exemple_aligne_couverture(d, ex),
            'Facture actuelle ≈ 36 000 MAD/an → avec solaire ≈ 9 665 MAD/an'
            ' → économie ≈ 26 335 MAD/an')
        # Écart réel (pas un arrondi) ou couverture absente : texte intact.
        self.assertEqual(_exemple_aligne_couverture(
            {'annual_before': 40000, 'annual_after': 9665}, ex), ex)
        self.assertEqual(_exemple_aligne_couverture({}, ex), ex)


class UneSeuleEconomieAvecBatterieTests(SimpleTestCase):
    """ACAL1218 (D-AMOT-9 = economie_annuelle, fondateur 26/11/2026) — UNE
    économie « avec batterie » par PDF résidentiel : les cartes des pages 1-2
    impriment 11 204, la page 4 imprimait 11 205 (15 000 − 3 795, deux
    arrondis indépendants du moteur). Nouveaux rendus seulement : la facture
    « avec solaire » de l'exemple dérive de l'économie des cartes ; un devis
    envoyé avant la coupure garde l'exemple qu'il a reçu."""

    ROI = {'facture_sans': 15000, 'facture_avec_a': 3795, 'facture_avec_s': 6000,
           'eco_a_ann': 11204, 'eco_s_ann': 9000}

    def _methode(self, modele, unique):
        from apps.ventes.quote_engine.etude_restitution import restituer_etude
        sortie = restituer_etude(
            _client_city='Casablanca', _co_productible=None, _corrige=True, _utility='onee',
            etude={}, puissance_kwc=5, roi=dict(self.ROI), savings_model=modele,
            savings_model_avec=modele, savings_model_sans=modele, scenario='Avec batterie',
            _economie_unique=unique)
        return sortie[-1]

    def test_avec_batterie_une_seule_economie(self):
        for modele in ('horaire', 'factures'):
            neuf = self._methode(modele, True)
            self.assertEqual(neuf['economie'], 11204, modele)
            self.assertEqual(neuf['facture_avec_solaire'], 15000 - 11204, modele)
            self.assertEqual(neuf['exemple'], 'Facture actuelle ≈ 15 000 MAD/an → avec solaire '
                             '≈ 3 796 MAD/an → économie ≈ 11 204 MAD/an', modele)
            # Rendu d'hier (devis envoyé avant la coupure) : octet pour octet.
            hier = self._methode(modele, False)
            self.assertEqual((hier['economie'], hier['facture_avec_solaire']), (11205, 3795), modele)

    def test_acal1218_brouillon_rendu_deux_fois_meme_rendu(self):
        """ACAL1218 Persistance — un brouillon « avec batterie » rendu deux fois imprime les mêmes chiffres."""
        for modele in ('horaire', 'factures'):
            premier = self._methode(modele, True)
            second = self._methode(modele, True)
            self.assertEqual(premier, second, modele)
            self.assertEqual(second['economie'], 11204, modele)
            self.assertEqual(second['facture_avec_solaire'], 15000 - 11204, modele)

    def test_le_predicat_suit_la_coupure_du_lot_8(self):
        from datetime import datetime, time, timedelta, timezone
        from types import SimpleNamespace

        from apps.ventes.domain.regles_calcul import COUPURE_PDF_2611, REGLES_POSE_REELLE_2111
        from apps.ventes.quote_engine.etude_restitution import economie_unique_ouverte
        coupure = datetime.combine(datetime(*COUPURE_PDF_2611), time(9), tzinfo=timezone.utc)
        avant = coupure - timedelta(days=3)

        def devis(mode='residentiel', **champs):
            return SimpleNamespace(**dict({'regles_calcul': 14, 'date_creation': avant,
                                           'mode_installation': mode}, **champs))
        self.assertTrue(economie_unique_ouverte(devis(statut='brouillon', date_envoi=None)))
        self.assertTrue(economie_unique_ouverte(devis(statut='envoye', date_envoi=coupure)))
        # D-ACAL-194 (05/12/2026) — coupure retirée : envoyé avant NON signé : ouvert ;
        # SIGNÉ électroniquement avant : il garde l'exemple signé.
        self.assertTrue(economie_unique_ouverte(devis(statut='envoye', date_envoi=avant)))
        self.assertFalse(economie_unique_ouverte(devis(statut='envoye', date_envoi=avant, signature=object())))
        self.assertFalse(economie_unique_ouverte(devis('commercial', statut='brouillon', date_envoi=None)))
        self.assertFalse(economie_unique_ouverte(devis('industriel', statut='brouillon', date_envoi=None)))
        self.assertTrue(economie_unique_ouverte(devis(regles_calcul=REGLES_POSE_REELLE_2111,
                                                      statut='envoye', date_envoi=avant)))

    def test_bascule_15_un_envoye_au_14_garde_l_economie_unique(self):
        """Bascule 15 (lot 12) — le seuil d'``economie_unique_ouverte`` est le
        niveau qui l'a introduite (14, ACAL1218 2bf504e9a), pas le niveau
        courant : un devis ENVOYÉ au 14 après la coupure du 26/11 garde
        l'exemple qu'il a reçu, le courant fût-il passé à 15."""
        from datetime import datetime, time, timedelta, timezone
        from types import SimpleNamespace

        from apps.ventes.domain import regles_calcul as RC
        from apps.ventes.quote_engine.etude_restitution import economie_unique_ouverte
        coupure = datetime.combine(datetime(*RC.COUPURE_PDF_2611), time(9), tzinfo=timezone.utc)
        envoye = SimpleNamespace(regles_calcul=14, statut='envoye', date_envoi=coupure + timedelta(days=1),
                                 date_creation=coupure - timedelta(days=3), mode_installation='residentiel')
        ancien = SimpleNamespace(regles_calcul=13, statut='brouillon', date_envoi=None,
                                 date_creation=coupure, mode_installation='residentiel')
        for courant in (RC.REGLES_SENSIBILITES_1911, RC.REGLES_POSE_REELLE_2111):
            with mock.patch.object(RC, 'REGLES_COURANTES', courant):
                self.assertTrue(economie_unique_ouverte(envoye), courant)
                self.assertFalse(economie_unique_ouverte(ancien), courant)

    def test_la_page_1_dit_la_meme_economie(self):
        from apps.ventes.quote_engine.residential import sample_data
        from apps.ventes.quote_engine.residential.renderer import synthese_economies
        data = sample_data.build('deux')
        eco_m = [665] * 11 + [673]
        data.update({'factures_mensuelles': [831] * 12, 'factures_mensuelles_exactes': [831.4] * 12,
                     'eco_a_monthly': eco_m, 'eco_a_ann': 7987, 'recommended': 'Avec batterie'})
        hier = synthese_economies(data)
        self.assertEqual(hier['annual_before'] - hier['annual_after'], 7988)
        neuf = synthese_economies({**data, 'phrases_pdf_2611': True})
        self.assertEqual(neuf['annual_before'] - neuf['annual_after'], 7987)

    def test_un_brouillon_a_des_regles_anciennes_garde_ses_chiffres(self):
        """Doctrine du golden des règles d'origine : aucun chiffre ne change
        sous les règles courantes — un brouillon au niveau 1 garde sa facture
        « avec solaire » (page 4) et son « avant → après » (page 1) ; au niveau
        courant, ils dérivent de l'économie des cartes."""
        from types import SimpleNamespace

        from apps.ventes.domain.regles_calcul import (
            REGLES_COURANTES, REGLES_ORIGINE, REGLES_POSE_REELLE_2111)
        from apps.ventes.quote_engine.etude_restitution import economie_unique_ouverte
        from apps.ventes.quote_engine.residential import sample_data
        from apps.ventes.quote_engine.residential.renderer import synthese_economies
        # Le drapeau historique lu par la page 1 est celui du niveau courant.
        self.assertEqual(REGLES_COURANTES, REGLES_POSE_REELLE_2111)  # bascule 15 (lot 12)
        brouillon = dict(statut='brouillon', date_envoi=None, date_creation=None,
                         mode_installation='residentiel')
        ancien = SimpleNamespace(regles_calcul=REGLES_ORIGINE, **brouillon)
        courant = SimpleNamespace(regles_calcul=REGLES_COURANTES, **brouillon)
        self.assertFalse(economie_unique_ouverte(ancien))
        self.assertTrue(economie_unique_ouverte(courant))
        self.assertEqual(self._methode('horaire', economie_unique_ouverte(ancien))['facture_avec_solaire'], 3795)
        self.assertEqual(self._methode('horaire', economie_unique_ouverte(courant))['facture_avec_solaire'], 3796)
        data = sample_data.build('deux')
        data.update({'factures_mensuelles': [831] * 12, 'factures_mensuelles_exactes': [831.4] * 12,
                     'eco_a_monthly': [665] * 11 + [673], 'eco_a_ann': 7987, 'recommended': 'Avec batterie',
                     'phrases_pdf_2611': True})
        vieux = synthese_economies({**data, 'regles_sensibilites_historique': True})
        self.assertEqual(vieux['annual_before'] - vieux['annual_after'], 7988)
        self.assertEqual(synthese_economies(data)['annual_before'] - synthese_economies(data)['annual_after'], 7987)
