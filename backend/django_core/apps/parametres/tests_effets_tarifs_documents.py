"""Chaque réglage (tarifs, documents, référentiels) : la preuve qu'il agit, ou qu'il est mort.

EFFETS nomme le test qui rougit si le lecteur ignore le réglage ; MORTS dit pourquoi aucun n'existe.
"""
import datetime
from decimal import Decimal
from unittest import mock
from urllib.parse import parse_qs, urlparse

from django.test import TestCase

from apps.crm.models import Lead
from apps.parametres.models_documents import DocumentTemplates
from apps.parametres.models_tariff import TariffSettings
from apps.parametres.models_units import UniteMesure
from apps.parametres.pvgis import fetch_productible
from apps.parametres.selectors import realisation_pour_lead
from apps.parametres.tariff import kwh_depuis_facture, monthly_bill
from apps.parametres.tests_realisations import _realisation, _societe
from apps.stock.serializers import ProduitSerializer
from apps.ventes.economie import reglages_economiques
from apps.ventes.economie_ci import reglages_economie_ci
from apps.ventes.etude import run_bankable_study
from apps.ventes.tests import test_ciq231_sensibilites as ciq231
from apps.ventes.tests import test_pv72_full_chain as pv72
from apps.ventes.tests import test_quote_engine_documents as docs
from apps.ventes.tests._quote_engine_common import (
    make_client, make_company, make_devis, make_produit, make_user,
)

N = 'apps.parametres.tests_effets_tarifs_documents.'
V = 'apps.ventes.tests.'
T = 'apps.parametres.tests_tariff.PvgisFallbackTest.'
Q = V + 'test_quote_engine_documents.TestDocLiteralTemplates.'
R = V + 'test_agr206_economie_pompage_branchee.PorteeReglagesPompageTests.'
G = V + 'test_gammes_marques.'
C = V + 'test_composition_source_unique.'
P = 'apps.reporting.tests_insights.TestCommissions.'
S = 'apps.parametres.tests_realisations.'
J = 'apps.crm.tests_j4_preuve.AvecRealisationTests.'
VT = 'frontend/src/features/parametres/useStatutConfig.test.jsx::'
I18N = 'frontend/src/i18n/overrides.test.jsx::charge les surcharges au montage (fetch réussi)'
ORDRE = VT + "ordre : le tri par statut suit l'ordre réglé (chantier et SAV)"
LIBELLE = VT + '%s'

EFFETS = {
    'TariffSettings.surplus_injecte_compense':
        V + 'test_pv72_full_chain.TestPV72FullChain.'
        'test_surplus_compensation_toggle_wires_through_to_net_metering',
    'TariffSettings.tou_heures': N + 'EtudeBancableReglagesTests.test_grille_horaire',
    'TariffSettings.tou_source': N + 'EtudeBancableReglagesTests.test_grille_horaire',
    'TariffSettings.tou_date_source': N + 'EtudeBancableReglagesTests.test_grille_horaire',
    'TariffSettings.indexation_source': N + 'EtudeBancableReglagesTests.test_indexation',
    'TariffSettings.tou_tarifs': N + 'EtudeBancableReglagesTests.test_grille_horaire',
    'TariffSettings.indexation_tarif_pct_an': N + 'EtudeBancableReglagesTests.test_indexation',
    'TariffSettings.selective_threshold_kwh': N + 'EtudeBancableReglagesTests.test_seuil_selectif',
    'TariffSettings.azimut_defaut_deg': N + 'PvgisTests.test_azimut_envoye_a_pvgis',
    'TariffSettings.pvgis_actif': N + 'PvgisTests.test_pvgis_coupe_aucun_appel',
    'TariffSettings.inclinaison_defaut_deg':
        V + 'test_pv73_pvgis_cache.InclinaisonParDefautDuDevisTests.test_defaut_societe_suit_le_plan_du_devis',
    'TariffSettings.productible_manuel_kwh_kwc': T + 'test_manual_fallback_respects_edited_value',
    'TariffSettings.residential_tiers':
        'apps.calepinage.tests.test_acal_consommation_proposee.ProposerTest.test_lead_factures_bareme_societe',
    'TariffSettings.redevance_compteur_mad_mois': N + 'BaremeReglagesTests.test_redevance',
    'TariffSettings.force_motrice_prix_kwh_ttc': N + 'BaremeReglagesTests.test_force_motrice',
    'TariffSettings.charges_pompage_solaire': R + 'test_portee_charges_changent_aussi_le_devis_envoye',
    'TariffSettings.regle_fda_pompage': R + 'test_portee_aide_fda_change_aussi_le_devis_envoye',
    'TariffSettings.mention_credit_bail_autorisee':
        V + 'test_ciq210_branchement.PorteeReglagesCiTests.test_portee_credit_bail_change_aussi_le_devis_envoye',
    'TariffSettings.sensibilites_ci': N + 'SensibilitesTests.test_scenarios_saisis_servis',
    'DocumentTemplates.validite_badge_p1': Q + 'test_editing_templates_changes_rendered_html',
    'DocumentTemplates.cgv_titre': Q + 'test_editing_templates_changes_rendered_html',
    'DocumentTemplates.cgv_bullets': Q + 'test_editing_templates_changes_rendered_html',
    'DocumentTemplates.garantie_titre': Q + 'test_editing_templates_changes_rendered_html',
    'DocumentTemplates.bpa_titre': Q + 'test_editing_templates_changes_rendered_html',
    'DocumentTemplates.acceptance_stamp': Q + 'test_acceptance_stamp_label_is_editable',
    'DocumentTemplates.bpa_mention': V + 'test_ciq311_conditions_ci.ConditionsCi.test_textes_bpa_edites_imprimes',
    'DocumentTemplates.garantie_detail': N + 'TextesDocumentsTests.test_detail_des_garanties',
    'DocumentTemplates.validite_onepage': N + 'TextesDocumentsTests.test_validite_du_format_une_page',
    'DocumentTemplates.cgv_par_mode':
        V + 'test_ciq218_cgv_ci.GelVarianteTest.test_industriel_gele_sa_variante_puis_moteur_la_sert',
    'UniteMesure.actif': N + 'UniteActiveTests.test_unite_desactivee_disparait_du_libelle',
    'Realisation.actif': S + 'SelecteurTests.test_une_realisation_inactive_est_ignoree',
    'Realisation.segment': S + 'SegmentPreuveTests.test_c_lead_residentiel_jamais_l_agricole_meme_dans_sa_ville',
    'Realisation.puissance_kwc': S + 'SelecteurTests.test_le_repli_prefere_la_puissance_la_plus_proche_du_devis',
    'Realisation.mise_en_service': N + 'RealisationRecenteTests.test_la_plus_recente_meme_saisie_en_premier',
    'Realisation.url_page': J + 'test_le_mois_la_ville_et_le_lien_sont_remplis',
    'Realisation.lien_video': J + 'test_avec_video_le_lien_est_propose_a_cote_du_texte',
    'StatutConfig.libelle': LIBELLE % "chantiers : « Clôturé » renommé « Livré » dans Paramètres › Statuts s'affiche",
    'StatutConfig.libelle[sav]': LIBELLE % "tickets SAV : « Résolu » renommé « Clos » s'affiche (liste + filtre)",
    'StatutConfig.ordre': ORDRE,
    'TranslationOverride.locale': 'frontend/src/i18n/overrides.test.jsx::n’applique la surcharge qu’à la locale visée',
    'TranslationOverride.key': I18N,
    'TranslationOverride.value': I18N,
    'ParametresGammes.deux_gammes':
        G + 'MarquePrefereeGagneTests.test_les_deux_gammes_ont_chacune_leur_propre_marque',
    'ParametresGammes.nom_premium':
        G + 'RenommageLibelleTests.test_renommer_premium_en_luxe_ne_deplace_pas_les_cles_json',
    'ParametresGammes.marques':
        G + 'MarquePrefereeGagneTests.test_la_marque_preferee_gagne_meme_moins_chere_pas_premiere',
    'ParametresGammes.ordre_lignes':
        C + 'LesReglesMigreesViventCoteServeur.test_pvord_l_ordre_par_defaut_de_la_societe_est_applique',
    'PlanCommission.taux_pct': P + 'test_dedicated_plan_overrides_company_mode',
    'PlanCommission.owner': P + 'test_dedicated_plan_overrides_company_mode',
    'PlanCommission.montant_par_kwc': P + 'test_plan_par_kwc_base',
    'PlanCommission.base': P + 'test_plan_par_kwc_base',
    'PlanCommission.actif': P + 'test_inactive_plan_ignored_falls_back_to_mode',
}

_TARIF = 'Paramètres > Tarification : '
_SANS_APPEL = 'lu par %s, que personne n’appelle.'
MORTS = {
    **{f'TariffSettings.{c}': _TARIF + _SANS_APPEL % 'tariff.facture_mensuelle'
       for c in ('structure_tarif', 'pays_tarif', 'prix_unique_kwh', 'poste_haut', 'poste_bas',
                 'prix_incluent_taxes', 'taxes', 'charge_minimale_mad_jour')},
    **{f'TariffSettings.{c}': _TARIF + _SANS_APPEL % 'tariff.mecanisme_depuis_reglages'
       for c in ('mecanisme_compensation', 'report_periode', 'plafond_annuel_kwh', 'ratio_compensation')},
    **{f'TariffSettings.{c}': _TARIF + _SANS_APPEL % 'tariff.fiscalite_depuis_reglages'
       for c in ('taux_imposition_pct', 'amortissement_mode', 'amortissement_duree_ans',
                 'amortissement_coefficient')},
    **{f'TariffSettings.{c}': _TARIF + 'lu seulement par POST tarification/roi/, qu’aucun écran n’appelle.'
       for c in ('autoconsommation_pct_defaut', 'surplus_prix_kwh_ttc')},
    'TariffSettings.pertes_systeme_pct': _TARIF + 'aucun lecteur.',
    'TariffSettings.tolerance_kwh': _TARIF + 'retirée puis rajoutée aux bornes, aucune facture ne change.',
    'DocumentTemplates.garantie_perf_label': 'Paramètres > Documents : aucun rendu ne le lit.',
    'TauxTVA.taux': 'Paramètres > Référentiels : taux_pour_code n’a aucun appelant.',
    'TauxTVA.actif': 'Paramètres > Référentiels : aucun lecteur hors de l’écran.',
    **{f'ConditionPaiement.{c}': 'Paramètres > Référentiels : seul le libellé est lu.'
       for c in ('actif', 'delai_jours', 'fin_de_mois', 'escompte_pct')},
    'Realisation.lien_suivi': 'Paramètres > Réalisations : enregistré et journalisé, jamais lu.',
    'StatutConfig.actif': 'Paramètres > Statuts : ni les écrans chantier ni SAV ne lisent la visibilité.',
    **{f'StatutConfig.{c}[bon_commande]': 'Paramètres > Statuts : aucun écran n’applique ce domaine.'
       for c in ('libelle', 'ordre', 'actif')},
    **{f'ApprovalPolicy.{c}': 'requires_approval n’a aucun appelant ; ni route ni écran.'
       for c in ('action_type', 'seuil', 'approver_tier', 'enabled', 'note')},
    'PlanCommission.paliers': 'Plans de commission : taux_effectif n’a aucun appelant.',
    'ParametresGammes.nom_essentielle':
        'Gammes et marques : tout libellé inconnu retombe déjà sur l’Essentielle.',
    'ParametresPos.*': 'aucune référence hors modèle et migrations : ni écran ni lecteur.',
    'BoutiquePos.*': 'aucune référence hors modèle et migrations : ni écran ni lecteur.',
}

# Traces : dites à l'écran ou tenues par le serveur, elles ne changent aucun chiffre.
TRACES = {
    'TariffSettings.version': 'compteur du serveur, une unité par enregistrement.',
    'DocumentTemplates.version': 'compteur du serveur, une unité par enregistrement.',
    'TariffSettings.fiscalite_source': "d'où vient le taux d'imposition ; exigée avec lui.",
    'TariffSettings.mention_credit_bail_source': "d'où vient la mention du crédit-bail.",
}


@mock.patch('apps.ventes.weather_feed.fetch_irradiance_tmy', side_effect=pv72._fake_tmy)
@mock.patch('apps.parametres.pvgis.fetch_productible', side_effect=pv72._fake_productible)
class EtudeBancableReglagesTests(TestCase):
    def setUp(self):
        self.company = make_company()
        lead = Lead.objects.create(company=self.company, nom='Lead effets',
                                   conso_mensuelle_kwh=Decimal('600'))
        self.devis = make_devis(
            self.company, make_user(self.company), make_client(self.company),
            [('Panneau mono 450W', '20', '1500'), ('Onduleur hybride', '1', '12000')])
        self.devis.lead = lead
        self.devis.mode_installation = 'residentiel'
        self.devis.save()

    def _regler(self, **valeurs):
        reglage = TariffSettings.get(company=self.company)
        for champ, valeur in valeurs.items():
            setattr(reglage, champ, valeur)
        reglage.save()

    def _etude(self):
        return run_bankable_study(self.devis, zones=[
            {'label': 'Sud', 'lat': 33.57, 'lon': -7.59, 'tilt': 30, 'azimuth': 0, 'kwc': 10.0}])

    def test_grille_horaire(self, _prod, _tmy):
        plate = ['pleine'] * 24
        soir = ['pleine'] * 18 + ['pointe'] * 6
        self._regler(surplus_injecte_compense=True, tou_source='Distributeur',
                     tou_date_source=datetime.date(2026, 1, 1))
        economies = []
        for heures, tarifs in ((plate, {'pleine': 1, 'pointe': 3}),
                               (soir, {'pleine': 1, 'pointe': 3}),
                               (soir, {'pleine': 2, 'pointe': 3})):
            self._regler(tou_heures=heures, tou_tarifs=tarifs)
            economies.append(self._etude()['net_metering']['annual_savings_mad'])
        self.assertGreater(economies[0], 0)
        self.assertNotEqual(economies[1], economies[0])
        self.assertGreater(economies[2], economies[1])
        # Une grille sans source, ou sans la date de sa source, ne sert pas.
        for trou in ({'tou_source': ''}, {'tou_source': 'Distributeur', 'tou_date_source': None}):
            self._regler(tou_date_source=datetime.date(2026, 1, 1))
            self._regler(**trou)
            self.assertNotEqual(
                (self._etude()['net_metering'] or {}).get('annual_savings_mad'), economies[2])

    def test_seuil_selectif(self, _prod, _tmy):
        projections = []
        for seuil in (150, 1000):
            self._regler(selective_threshold_kwh=seuil)
            projections.append(self._etude()['projection_25y'])
        self.assertNotEqual(projections[0], projections[1])

    def test_indexation(self, _prod, _tmy):
        lus, projections = [], []
        for pct in (Decimal('0'), Decimal('5')):
            self._regler(indexation_tarif_pct_an=pct, indexation_source='ANRE')
            lus.append(reglages_economiques(self.company)['indexation_pct']['valeur'])
            projections.append(self._etude()['projection_25y'])
        self.assertEqual(lus, [0, 5])
        self._regler(indexation_source='')
        self.assertNotEqual(reglages_economiques(self.company)['indexation_pct']['valeur'], 5)
        self.assertNotEqual(projections[0], projections[1])


class PvgisTests(TestCase):
    def test_pvgis_coupe_aucun_appel(self):
        reglage = TariffSettings.get(company=make_company())
        for actif in (True, False):
            reglage.pvgis_actif = actif
            with mock.patch('urllib.request.urlopen', side_effect=OSError) as ouvrir:
                fetch_productible(reglage, 33.5, -7.6)
            self.assertEqual(ouvrir.called, actif)

    def test_azimut_envoye_a_pvgis(self):
        reglage = TariffSettings.get(company=make_company())
        for azimut in (0, 45):
            reglage.azimut_defaut_deg = azimut
            with mock.patch('urllib.request.urlopen', side_effect=OSError) as ouvrir:
                fetch_productible(reglage, 33.5, -7.6)
            url = ouvrir.call_args.args[0].full_url
            self.assertEqual(float(parse_qs(urlparse(url).query)['aspect'][0]), azimut)


class BaremeReglagesTests(TestCase):
    def setUp(self):
        self.company = make_company()
        self.reglage = TariffSettings.get(company=self.company)

    def _lire(self, champ, valeur, lire):
        setattr(self.reglage, champ, valeur)
        self.reglage.save()
        return lire()

    def test_redevance(self):
        a, b = (self._lire('redevance_compteur_mad_mois', Decimal(v),
                           lambda: kwh_depuis_facture(self.reglage, 500, classe='residentiel')['kwh'])
                for v in (0, 100))
        self.assertGreater(a, b)

    def test_force_motrice(self):
        a, b = (self._lire('force_motrice_prix_kwh_ttc', Decimal(v),
                           lambda: monthly_bill(self.reglage, 100, 'agricole'))
                for v in (1, 2))
        self.assertEqual((a, b), (100, 200))


class SensibilitesTests(TestCase):
    def test_scenarios_saisis_servis(self):
        company = make_company()
        reglage = TariffSettings.get(company=company)
        for scenarios in (ciq231.SCENARIOS_P90[:1], ciq231.SCENARIOS_P90):
            reglage.sensibilites_ci = scenarios
            reglage.save()
            bloc = ciq231._bloc(ciq231._apercu_profil('usine'),
                                reglages_economie_ci(company)['sensibilites_ci'])
            self.assertEqual([s['cle'] for s in bloc['sensibilites']], [s['cle'] for s in scenarios])


class RealisationRecenteTests(TestCase):
    def test_la_plus_recente_meme_saisie_en_premier(self):
        company = _societe('effets-real')
        recente = _realisation(company, 'Casablanca', mise_en_service=datetime.date(2026, 7, 1))
        _realisation(company, 'Casablanca', mise_en_service=datetime.date(2025, 3, 1))
        lead = Lead.objects.create(company=company, nom='Benali', ville='Casablanca')
        self.assertEqual(realisation_pour_lead(lead), recente)


class TextesDocumentsTests(TestCase):
    FULL_LINES = docs.TestDocLiteralTemplates.FULL_LINES
    setUp = docs.TestDocLiteralTemplates.setUp
    _render = docs.TestDocLiteralTemplates._render

    def _textes(self, **valeurs):
        textes = DocumentTemplates.get(company=self.company)
        for champ, valeur in valeurs.items():
            setattr(textes, champ, valeur)
        textes.save()

    def test_detail_des_garanties(self):
        for detail in ('Détail garanti A', 'Détail garanti B'):
            self._textes(garantie_detail=detail)
            self.assertIn(detail, self._render())

    def test_validite_du_format_une_page(self):
        # La ligne ne sort que si aucune puce CGV ne porte déjà la date.
        self._textes(cgv_bullets=['Puce sans date'])
        for ligne in ('Validité maison A', 'Validité maison B'):
            self._textes(validite_onepage=ligne)
            self.assertIn(ligne, self._render({'pdf_mode': 'onepage'}))


class UniteActiveTests(TestCase):
    def test_unite_desactivee_disparait_du_libelle(self):
        company = make_company()
        unite = UniteMesure.objects.create(company=company, code='m', libelle='Mètre linéaire')
        produit = make_produit(company, 'Câble', 'CAB-1', '10')
        produit.unite_stock = 'm'
        produit.save()
        for actif, attendu in ((True, 'Mètre linéaire'), (False, 'm')):
            UniteMesure.objects.filter(pk=unite.pk).update(actif=actif)
            produit.refresh_from_db()
            self.assertEqual(ProduitSerializer(produit).data['unite_stock_display'], attendu)
