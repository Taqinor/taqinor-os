"""Preuve que chaque réglage devis, pompage, tarif et recette agit hors Paramètres.

``EFFETS`` nomme le test qui rougit si le lecteur ignore le réglage, ``MORTS`` les réglages sans lecteur.
"""
from datetime import date
from decimal import Decimal
from types import SimpleNamespace

from django.test import TestCase

from apps.parametres.models import CompanyProfile
from apps.ventes.domain import pompage
from apps.ventes.models import Devis
from apps.ventes.tests.test_agr121_etude_pompage_preview import _Base as _BasePompage
from apps.ventes.tests.test_ciq120_devis_auto_ci import _Base as _BaseCI
from authentication.models import Company

_P = 'apps.parametres.tests_effets_devis.'
_V = 'apps.ventes.tests.'
_I = 'apps.installations.'

EFFETS = {f'CompanyProfile.{champ}': test for champ, test in {
    'payment_terms': _V + 'test_preview_v3_conditions_publiques.PreviewV3ConditionsPubliquesTests.'
                          'test_conditions_reprennent_les_pourcentages_de_la_societe',
    'quote_validity_days': 'apps.crm.tests_cad59_validite_message_pdf.LaMemeRegleTests.'
                           'test_le_repli_suit_le_reglage_societe',
    'agricole_pump_hours': _P + 'PompageTests.test_heures_de_pompage_et_salissure',
    'agricole_part_debit_forage_pct': _V + 'test_agr124_devis_auto_agricole.DevisAutoAgricoleTests.'
                                           'test_besoin_incouvrable_sous_le_plafond_du_forage_409',
    'agricole_marge_cable_descente_m': _P + 'PompageTests.test_marge_du_cable_de_descente',
    'agricole_salissure_supp_pct': _P + 'PompageTests.test_heures_de_pompage_et_salissure',
    'reperes_energie_agricole': _P + 'ReglagesLusTests.test_reperes_energie',
    'delai_visite_technique': _V + 'test_adev30_envoye_ne_suit_pas_catalogue.BaremeGeleEnvoiTests.'
                                   'test_portee_delais_changent_aussi_le_devis_envoye',
    'delai_installation': _V + 'test_adev30_envoye_ne_suit_pas_catalogue.BaremeGeleEnvoiTests.'
                               'test_portee_delais_changent_aussi_le_devis_envoye',
    'doc_prefixes': _V + 'test_settings.TestDevisSettings.test_edited_prefix_changes_reference',
    'doc_numbering': _P + 'ReglagesLusTests.test_numerotation',
    'tva_standard': _V + 'test_apar49_tva_defaut_societe.TvaDefautSocieteTests.'
                         'test_portes_sans_devise_ni_tva_prennent_la_societe',
    'tva_panneaux': _V + 'test_dc4_tva_panneaux.TestDC4TvaPanneaux.'
                         'test_panneau_fallback_uses_company_tva_panneaux',
    'onee_tarif_kwh': 'apps.monitoring.tests_apdf_tarif.TarifPortailTests.test_tarif_societe',
    'productible_kwh_kwc': _V + 'test_dc2_company_tariff.TestDC2CompanyTariff.'
                                'test_company_productible_changes_built_quote_roi',
    'prix_cible_kwc_defaut': 'frontend/src/pages/ventes/DevisGeneratorReglagesEdition.test.jsx::'
                             "prix cible d'un devis neuf : %s, le réglage société",
    'remise_max_pct': _V + 'test_settings.LecturesMoteurSansCreationTests.'
                           'test_anomalies_d_emission_seuil_de_remise',
    'discount_approval_threshold': _V + 'test_discount_guard.TestDiscountGuard.'
                                        'test_over_threshold_blocks_responsable',
    'seuil_regime_declaration_kwc': _P + 'ReglagesLusTests.test_seuils_de_regime',
    'seuil_regime_anre_kwc': _P + 'ReglagesLusTests.test_seuils_de_regime',
    'recette_pompage_ecart_max_pct': _I + 'tests_agr609_comparaison_recette.ComparaisonRecetteTests.'
                                          'test_seuil_10_sans_commentaire_400_avec_commentaire_200',
    'forfaits_ci': _P + 'ForfaitsTests.test_forfait_pose_sur_la_ligne',
    'recette_ecart_pmax_pct': _I + 'tests_ciq626_recette_ci.RecetteCITest.'
                                   'test_seuil_cinq_ecart_moins_six_defaut',
    'recette_pr_seuil_interne': _V + 'test_ciq654_seuils_recette_ventes.SeuilPrTests.'
                                     'test_seuil_societe_08_refuse',
    'recette_isolement_min_mohm': _I + 'tests_ciq625_resultat_derive.ResultatDeriveTests.'
                                       'test_isolement_juge_contre_le_seuil_societe',
    'delai_intervention_suivi_heures': 'apps.sav.tests_ciq640_contrat_om.ContratOmCiTest.'
                                       'test_delai_societe_48h_repris',
    'delai_reception_definitive_mois': _I + 'tests_ciq629_reception.ReceptionDefinitiveTests.'
                                            'test_delai_douze_mois_date_prevue',
    'entretien_minimum_mad_kwc_an': _P + 'ReglagesLusTests.test_entretien_minimum',
    'facteur_co2_reseau_g_kwh': _P + 'ReglagesLusTests.test_facteur_co2_du_devis',
    'facteur_co2_reseau_source': _P + 'ReglagesLusTests.test_facteur_co2_du_devis',
    'facteur_co2_reseau_date': _P + 'ReglagesLusTests.test_facteur_co2_du_devis',
    'garantie_production_autorisee': 'apps.monitoring.test_ciq644_sla_sans_defaut.SlaSansDefautTest.'
                                     'test_reglage_vrai_penalite_actuelle',
    'bande_prix_kwc_ci': _V + 'test_ciq118_etude_ci_preview.ContratTests.'
                              'test_bande_prix_kwc_posee_hors_bande_alerte_interne',
    'variante_pct': _V + 'test_qg9_variante_pct.VariantePctScalingTests.test_configured_pct_drives_scales',
    'devise_defaut': _V + 'test_apar49_tva_defaut_societe.TvaDefautSocieteTests.'
                          'test_portes_sans_devise_ni_tva_prennent_la_societe',
    'devis_auto_depuis_tunnel': _V + 'test_auto_pipeline.CreerDevisAutomatiqueDepuisLeadTest.'
                                     'test_reglage_coupe_la_creation',
}.items()}

MORTS = {
    'CompanyProfile.rendement_global': "Servi par tariff_for mais aucun appelant ne lit la clé ; "
                                       "l'écran n'a plus de champ (AMOT64).",
    'CompanyProfile.recette_echantillon_iv_pct': "Aucun lecteur de production ; seulement saisi dans "
                                                 "les réglages C&I (reglagesCi.js).",
    'CompanyProfile.garantie_production_validation': "Aucun lecteur hors Paramètres : le texte ne sert "
                                                     "qu'à accepter la case garantie_production_autorisee.",
}


class PompageTests(_BasePompage):
    def _etude(self, **reglages):
        CompanyProfile.objects.filter(company=self.co).update(**reglages)
        corps = self.corps()
        corps['source'] = {**(corps.get('source') or {}), 'profondeur_calage_m': 40}
        return pompage.etudier_pompage(self.co, corps)

    def test_heures_de_pompage_et_salissure(self):
        with self.subTest('salissure'):
            propre = self._etude(agricole_salissure_supp_pct=Decimal('0'))
            sale = self._etude(agricole_salissure_supp_pct=Decimal('20'))
            self.assertNotEqual(propre['production'], sale['production'])
        with self.subTest('heures'):
            self.profils.return_value = None
            courtes = self._etude(agricole_pump_hours=Decimal('5'))
            longues = self._etude(agricole_pump_hours=Decimal('8'))
            self.assertNotEqual(courtes['production'], longues['production'])

    def test_marge_du_cable_de_descente(self):
        for marge, attendu in ((Decimal('3'), 43.0), (Decimal('12'), 52.0)):
            sortie = self._etude(agricole_marge_cable_descente_m=marge)
            cable = next(ligne for ligne in sortie['kit']['inclus'] + sortie['kit']['options']
                         if ligne['cle'] == 'cable_descente')
            self.assertEqual(cable['quantite'], attendu)


class ForfaitsTests(_BaseCI):

    def test_forfait_pose_sur_la_ligne(self):
        prix = []
        for fixe in ('500', '5000'):
            profil = CompanyProfile.objects.get(company=self.co)
            profil.forfaits_ci['etudes_ingenierie']['fixe_ht'] = fixe
            profil.save()
            devis = self._auto(self._lead(conso_mensuelle_kwh=Decimal('6000')))
            prix.append(devis.lignes.get(produit__role_ci='etudes_ingenierie').prix_unitaire)
        self.assertEqual(prix[1] - prix[0], Decimal('4500'))


class ReglagesLusTests(TestCase):
    def setUp(self):
        self.co = Company.objects.create(slug='effets-devis', nom='Effets devis')
        CompanyProfile.objects.get_or_create(company=self.co)

    def _regler(self, **valeurs):
        CompanyProfile.objects.filter(company=self.co).update(**valeurs)

    def test_reperes_energie(self):
        from apps.ventes.economie_pompage import reperes_pompage
        for valeur in ('11', '14'):
            self._regler(reperes_energie_agricole={'gasoil_litre': {'valeur': valeur, 'source': 'essai'}})
            self.assertEqual(reperes_pompage(self.co)['gasoil_litre']['valeur'], valeur)

    def test_numerotation(self):
        from apps.ventes.utils.company_settings import create_numbered
        for largeur, reset, periode in ((3, 'yearly', f'{date.today():%Y}'), (6, 'none', '')):
            self._regler(doc_numbering={'devis': {'padding': largeur, 'reset': reset}})
            reference = create_numbered(Devis, self.co, 'devis', lambda ref: ref)
            morceaux = [m for m in ('DEV', periode, '1'.zfill(largeur)) if m]
            self.assertEqual(reference, '-'.join(morceaux))

    def test_seuils_de_regime(self):
        from apps.installations.regime import suggest_for_company
        rendus = []
        for declaration, anre in ((50, 100), (5, 100), (5, 6)):
            self._regler(seuil_regime_declaration_kwc=declaration, seuil_regime_anre_kwc=anre)
            rendus.append(suggest_for_company(Decimal('7.2'), self.co))
        self.assertEqual(len(set(rendus)), 3, rendus)

    def test_entretien_minimum(self):
        from apps.ventes.economie_ci import reglages_economie_ci
        for montant in (80, 150):
            self._regler(entretien_minimum_mad_kwc_an=montant)
            self.assertEqual(reglages_economie_ci(self.co)['entretien_minimum']['mad_kwc_an'], montant)
        self._regler(entretien_minimum_mad_kwc_an=None)
        self.assertNotIn('entretien_minimum', reglages_economie_ci(self.co))

    def test_facteur_co2_du_devis(self):
        from apps.ventes.quote_engine.reglages_societe import facteur_co2_societe
        devis = SimpleNamespace(company=self.co)
        for g_kwh, source, jour in ((630, 'essai A', date(2025, 1, 2)), (700, 'essai B', date(2026, 3, 4))):
            self._regler(facteur_co2_reseau_g_kwh=g_kwh, facteur_co2_reseau_source=source,
                         facteur_co2_reseau_date=jour)
            self.assertEqual(facteur_co2_societe(devis),
                             {'g_kwh': g_kwh, 'source': source, 'date': jour.isoformat()})
