# -*- coding: utf-8 -*-
"""CIQ118 — aperçu serveur ``POST /ventes/etude-ci/preview/`` : un
orchestrateur ventes (``domain/etude_ci.etudier_ci``), le noyau ``moteur_ci``,
AUCUNE écriture.

Réseau : PVGIS est TOUJOURS simulé (``etude_ci.lire_production`` patché sur
la table vendorisée de Casablanca) — aucun test ne touche le réseau.

Appelants de ``etudier_ci`` (grep) : ``apps/ventes/etude_ci_view.py`` (cette
tâche) ; CIQ119 (rafraîchisseur) et CIQ120 (devis automatique) s'y branchent.

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \\
        -Modules "apps.ventes.tests.test_ciq118_etude_ci_preview"
"""
import json
import math
from decimal import Decimal
from pathlib import Path
from unittest import mock

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import SimpleTestCase, TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.calepinage.models import ProfilTypeConsommation
from apps.crm.models import Client, Lead
from apps.parametres import pvgis_profils as pp
from apps.parametres.models import CompanyProfile
from apps.parametres.pvgis_profils import (
    SAISONS,
    productible_mensuel,
    profil_production_journalier,
    vers_heure_locale,
)
from apps.stock.models import FicheTechnique, Produit
from apps.ventes import tarif_ci
from apps.ventes.domain import etude_ci
from apps.ventes.domain.estimation_puissance_ci import (
    FEUILLE_ESTIMEE, MOTIF_SOUS_RESERVE, estimer_consommation)
from apps.ventes.domain.suppositions_ci import (
    CODE_ETE_SUPPOSE, MESSAGE_FACTURE_ETE_NON_LUE, alerte_facture_ete_non_lue,
    alertes_pour_la_commerciale)
from apps.ventes.horaire.base import MOIS_ETE_FACTURE
from apps.ventes.horaire.conso import serie_mad_mensuelle
from apps.ventes.management.commands.acal_dryrun_ete_ci import (
    ALERTE_SEULE, MOIS_ETE, _lecture_seule,
)
from apps.ventes.models import Devis, LigneDevis
from apps.ventes.moteur_ci.charge import heures_ouverture_par_mois
from apps.ventes.moteur_ci.production import (
    CLE_POSE_RASANTE,
    SOURCE_ANGLE_POSE_RASANTE,
    plan_de_production,
    source_angle_toit_plat,
)
from authentication.models import Company
from core.electrique.cables import SECTIONS_MM2_CI

User = get_user_model()

CONTRAT = json.loads(
    (Path(__file__).resolve().parent.parent / 'contract_samples'
     / 'etude_ci_preview.json').read_text(encoding='utf-8'))
URL = '/api/django/ventes/etude-ci/preview/'
#: ADEV122 — le fournisseur d'année type du calepinage (lu par le sélecteur
#: ``calepinage.selectors_devis.froid_dimensionnement_au_point``).
_FOURNISSEUR_TMY = 'apps.calepinage.services.electrique._fournisseur_temperatures'


#: D-ACAL-103 (T4-X6-013, 87cf062aa) — une option « avec » n'est composée que sur une
#: combinaison d'hybrides câblable (``moteur_ci.batterie._cablable``) : les évaluations
#: simulées d'une option COMPOSÉE en portent une, comme celles du vrai dimensionnement.
HYBRIDE_CABLABLE = [{'produit': 1, 'nom': 'Hybride 30 kW', 'kw_ac': 30, 'quantite': 1}]


def _production_casablanca(_site=None, toit=None):
    formes = {}
    for saison in SAISONS:
        resolu = profil_production_journalier(saison=saison, ville='Casablanca')
        if resolu:
            formes[saison] = vers_heure_locale(resolu[0])
    mensuel, source = productible_mensuel(ville='Casablanca')
    return mensuel, formes, source


def _cles(obj):
    if isinstance(obj, dict):
        for k, v in obj.items():
            yield k
            yield from _cles(v)
    elif isinstance(obj, list):
        for v in obj:
            yield from _cles(v)


class _Base(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.co = Company.objects.get_or_create(
            slug='ciq118-co', defaults={'nom': 'CIQ118 Co'})[0]
        cls.autre = Company.objects.get_or_create(
            slug='ciq118-autre', defaults={'nom': 'CIQ118 Autre'})[0]
        cls.panneau = cls._produit(cls.co, 'Panneau 710W', prix_vente=Decimal('1272.73'))
        FicheTechnique.objects.create(
            company=cls.co, produit=cls.panneau, type_fiche='module',
            pmax_wc=Decimal('710'), vmp_v=Decimal('40'), voc_v=Decimal('48'),
            isc_a=Decimal('18'), imp_a=Decimal('17'))
        cls.onduleur = cls._onduleur(cls.co, 'Onduleur réseau Huawei 50kW Triphasé', 50)
        # ADEV79 (D-ACI-6=a) — coffret DC, disjoncteur AC et pose sont des
        # rôles de TAILLE : sans prix, aucune taille. Tarifés pour le test.
        cls._produit(cls.co, 'Coffret DC C&I', role_ci='coffret_dc', prix_vente=Decimal('1500'))
        disjoncteur = cls._produit(cls.co, 'Disjoncteur AC 80 A 4P', role_ci='protection_ac',
                                   prix_vente=Decimal('900'))
        FicheTechnique.objects.create(
            company=cls.co, produit=disjoncteur, type_fiche='protection',
            prot_type='disjoncteur', prot_cote='ac', prot_calibre_a=80, prot_poles=4)
        # Fondateur 26/10/2026 — devis préliminaire jamais vide : câbles et
        # structure (toit plat lesté par défaut) chiffrés d'office, tarifés ici.
        cls._produit(cls.co, 'Câble solaire 6 mm² (au mètre)', role_ci='cable_dc',
                     prix_vente=Decimal('11'))
        cls._produit(cls.co, 'Structure toit plat lestée', role_ci='structure_ci',
                     type_pose='toit_plat_leste', prix_vente=Decimal('450'))
        # D-SOC-1 (17/11/2026) — 2 socles par panneau sur ce toit (sans rôle C&I).
        cls._produit(cls.co, 'Socles', prix_vente=Decimal('67'))
        for section in SECTIONS_MM2_CI:
            cable = cls._produit(cls.co, 'Câble AC cuivre 5×%g mm² (au mètre)' % section,
                                 role_ci='cable_ac',
                                 prix_vente=Decimal(str(round(10 * section + 30, 2))))
            FicheTechnique.objects.create(
                company=cls.co, produit=cable, type_fiche='cable', cable_cote='ac',
                cable_section_mm2=float(section), cable_ame='cu')
        CompanyProfile.objects.update_or_create(company=cls.co, defaults={'forfaits_ci': {
            cle: {'fixe_ht': '500', 'par_kwc_ht': '50', 'source': 'grille CIQ118 de test'}
            for cle in ('pose_structure', 'pose_modules')}})
        # CORC6 — chaque prestation réglée a son article (rôle = clé du forfait).
        for cle in ('pose_structure', 'pose_modules'):
            cls._produit(cls.co, 'Prestation %s' % cle, role_ci=cle, prix_vente=Decimal('0'))
        # Un onduleur d'une AUTRE société, moins cher : jamais lu.
        cls.onduleur_etranger = cls._onduleur(
            cls.autre, 'Onduleur réseau étranger 50kW Triphasé', 50,
            prix=Decimal('100'))

    @staticmethod
    def _produit(company, nom, **kw):
        kw.setdefault('prix_vente', Decimal('1000'))
        kw.setdefault('prix_achat', Decimal('600'))
        return Produit.objects.create(company=company, nom=nom, **kw)

    @classmethod
    def _onduleur(cls, company, nom, kw, prix=Decimal('45833.33')):
        produit = cls._produit(company, nom, prix_vente=prix,
                               role_devis='onduleur_reseau', garantie='10 ans constructeur')
        FicheTechnique.objects.create(
            company=company, produit=produit, type_fiche='onduleur',
            ond_ac_kw=Decimal(kw), ond_phases=3, ond_n_mppt=4,
            ond_mppt_v_min=Decimal('200'), ond_mppt_v_max=Decimal('1000'),
            ond_v_max_abs=Decimal('1100'), ond_i_max_mppt_a=Decimal('30'),
            ond_rendement_euro_pct=Decimal('98.4'))
        return produit

    def setUp(self):
        self.user = User.objects.create_user(
            username='ciq118_user', password='x', role_legacy='responsable',
            company=self.co)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        patcher = mock.patch.object(etude_ci, 'lire_production',
                                    side_effect=_production_casablanca)
        self.production = patcher.start()
        self.addCleanup(patcher.stop)
        # ADEV122 — l'année type du lieu (froid des chaînes) : jamais le réseau.
        patcher = mock.patch(_FOURNISSEUR_TMY, return_value=None)
        self.annee_type = patcher.start()
        self.addCleanup(patcher.stop)

    def corps(self, **extra):
        corps = json.loads(json.dumps(CONTRAT['corps']))
        corps['lead'] = None
        corps['tarif'] = {'contrat': 'bt_patente'}
        corps['site'] = {'ville': 'Casablanca', 'lat': None, 'lon': None}
        # Longueurs non déclarées : câbles « à confirmer à la visite », la
        # taille reste calculable sur le catalogue minimal du test.
        corps['contraintes'] = {'revente_choisie': False, 'nb_points_raccordement': 1,
                                'longueur_dc_m': None, 'longueur_ac_m': None,
                                'besoin_cellule_mt': False}
        corps['toit'] = {'type_pose': None, 'surface_utile_m2': None}
        corps.update(extra)
        return corps

    def post(self, corps):
        rep = self.api.post(URL, corps, format='json')
        self.assertEqual(rep.status_code, 200, rep.content[:500])
        return rep.json()

    def _lead(self, **kw):
        kw.setdefault('type_installation', 'commercial')
        kw.setdefault('ville', 'Casablanca')
        return Lead.objects.create(company=self.co, nom='Pro CIQ118', **kw)


class ContratTests(_Base):
    def test_corps_tableau_400(self):
        # CI #997 — un corps hors schéma (``[null, null]``) répondait 200
        # (calcul « omis ») : 400.
        rep = self.api.post(URL, [None, None], format='json')
        self.assertEqual(rep.status_code, 400, rep.content)

    def test_reponse_conforme_au_contrat(self):
        data = self.post(self.corps())
        exemple = CONTRAT['exemple']
        self.assertEqual(set(data), set(exemple))
        self.assertEqual(set(data['bilan']), set(exemple['bilan']))
        self.assertEqual(set(data['taille']), set(exemple['taille']))
        self.assertEqual(set(data['profil_charge']), set(exemple['profil_charge']))
        self.assertEqual(set(data['production']), set(exemple['production']))
        self.assertEqual(set(data['composition']), set(exemple['composition']))
        self.assertEqual(set(data['regime_8221_suggere']),
                         set(exemple['regime_8221_suggere']))
        for alerte in data['alertes']:
            self.assertEqual(set(alerte), set(exemple['alertes'][0]))
        for entree in data['entrees_resolues'].values():
            self.assertEqual(set(entree), {'valeur', 'provenance'})
            self.assertEqual(set(entree['provenance']), {'origine', 'detail', 'date'})
        self.assertIsNotNone(data['taille']['retenue_kwc'])

    # ── CORC1 — l'aperçu dit si le devis automatique passera ────────────────

    def test_devis_auto_dit_le_refus_du_bouton_prix_a_renseigner(self):
        # Le catalogue de test ne règle que 2 prestations sur 8 : le bouton
        # refuserait (« Prix à renseigner ») — l'aperçu le dit AVANT le clic.
        data = self.post(self.corps(phases='tri'))
        self.assertFalse(data['devis_auto']['possible'])
        self.assertEqual(data['devis_auto']['champ'], 'composition')
        self.assertTrue(data['devis_auto']['message'].startswith('Prix à renseigner'))
        self.assertIsNone(data['option_avec'])  # aucun hybride au catalogue de test

    def test_devis_auto_refuse_nomme_le_champ_du_lead(self):
        # ADEV125 (D-ACAL-92) — sans contrat : BT supposé, dit (provenance
        # « estimation ») ; le refus ne porte plus sur le contrat.
        data = self.post(self.corps(tarif=None))
        self.assertEqual(data['entrees_resolues']['tarif_declare']['provenance']['origine'],
                         'estimation')
        self.assertNotEqual(data['devis_auto']['champ'], 'contrat_electricite')
        self.assertIn('contrat_electricite', {a['champ_lead'] for a in data['alertes']})
        # Un contrat DÉCLARÉ sans grille professionnelle (domestique) : refus nommé.
        data = self.post(self.corps(tarif={'contrat': 'bt_domestique'}))
        self.assertFalse(data['devis_auto']['possible'])
        self.assertEqual(data['devis_auto']['champ'], 'contrat_electricite')
        self.assertTrue(data['devis_auto']['message'].startswith('Demandez au client'))

    # ── ADEV82 — bande interne DH/kWc lue ───────────────────────────────────

    def test_bande_prix_kwc_posee_hors_bande_alerte_interne(self):
        CompanyProfile.objects.filter(company=self.co).update(bande_prix_kwc_ci={
            'min_ht': 1, 'max_ht': 2, 'source': 'bande de test'})
        data = self.post(self.corps())
        alerte = next(a for a in data['alertes'] if a['code'] == 'PRIX_KWC_HORS_BANDE')
        self.assertTrue(alerte['interne'])
        self.assertNotEqual(alerte['niveau'], 'bloquant')

    def test_bande_prix_kwc_vide_aucune_alerte(self):
        CompanyProfile.objects.filter(company=self.co).update(bande_prix_kwc_ci=None)
        data = self.post(self.corps())
        self.assertNotIn('PRIX_KWC_HORS_BANDE', [a['code'] for a in data['alertes']])

    def test_aucune_cle_prix_achat_ni_marge(self):
        data = self.post(self.corps())
        cles = set(_cles(data))
        self.assertNotIn('prix_achat', cles)
        self.assertNotIn('marge', cles)

    def test_produit_dune_autre_societe_jamais_lu(self):
        catalogue = etude_ci.lire_catalogue_ci(self.co)
        ids = {o['produit'] for o in catalogue['onduleurs']}
        self.assertIn(self.onduleur.id, ids)
        self.assertNotIn(self.onduleur_etranger.id, ids)
        data = self.post(self.corps())
        self.assertNotIn('étranger', json.dumps(data, ensure_ascii=False))

    def test_longueur_dc_declaree_fiches_completes_cable_dc_quantifie(self):
        # ADEV87 — module et onduleurs à fiches complètes : les chaînes se
        # calculent, le câble DC = 2 × Σ chaînes × distance DÉCLARÉE (D-CMP-2), au prix
        # catalogue. Le câble DC du catalogue de base (_Base) est retiré : seul
        # celui-ci doit être retenu.
        Produit.objects.filter(company=self.co, role_ci='cable_dc').delete()
        cable = self._produit(self.co, 'Câble solaire Nexans H1Z2Z2-K 6 mm² (au mètre)',
                              role_devis='cable_dc', prix_vente=Decimal('12'))
        corps = self.corps()
        corps['contraintes']['longueur_dc_m'] = 30
        data = self.post(corps)
        self.assertNotIn('OND_CHAINES_A_VERIFIER', [a['code'] for a in data['alertes']])
        chaines = data['composition']['onduleurs']['chaines']
        self.assertTrue(chaines)
        ligne = next(lg for lg in data['composition']['lignes'] if lg['role'] == 'cable_dc')
        self.assertEqual(ligne['produit'], cable.id)
        self.assertGreater(ligne['quantite'], 0)
        self.assertEqual(ligne['quantite'],
                         2 * sum(c['nb_chaines'] for c in chaines) * 30)
        self.assertTrue(ligne['prix_connu'])

    def test_pvgis_indisponible_etude_null_et_avertissement(self):
        self.production.side_effect = None
        self.production.return_value = None
        data = self.post(self.corps())
        self.assertIsNone(data['production'])
        self.assertIsNone(data['taille'])
        self.assertIsNone(data['bilan'])
        self.assertIn('production_indisponible', [a['code'] for a in data['alertes']])

    def test_aucune_ecriture(self):
        lead = self._lead(conso_mensuelle_kwh=Decimal('4000'),
                          categorie_commerciale='bureau')
        with CaptureQueriesContext(connection) as requetes:
            etude_ci.etudier_ci(self.co, self.corps(), lead=lead)
        ecritures = [q['sql'] for q in requetes.captured_queries
                     if q['sql'].lstrip().upper().startswith(('INSERT', 'UPDATE', 'DELETE'))]
        self.assertEqual(ecritures, [])


class LeadTests(_Base):
    def _corps_lead(self, lead):
        corps = self.corps()
        for cle in ('consommation', 'rythme', 'tension', 'phases', 'site'):
            corps.pop(cle, None)
        corps['lead'] = lead.id
        return corps

    def test_kwh_saisis_priment_sur_la_facture_dhiver(self):
        lead = self._lead(conso_mensuelle_kwh=Decimal('4000'),
                          facture_hiver=Decimal('5000'), categorie_commerciale='bureau')
        data = self.post(self._corps_lead(lead))
        self.assertEqual(data['entrees_resolues']['kwh_mensuel_declare']['valeur'], 4000)
        self.assertAlmostEqual(
            sum(m['consommation_kwh'] for m in data['bilan']['par_mois']), 48000, delta=12)
        conso = sum(j['nb_jours'] * sum(j['charge_kwh'])
                    for j in data['profil_charge']['jours_types'])
        self.assertAlmostEqual(conso, 48000, delta=1)

    def test_kwh_annuel_contredisant_la_facture_bloque_aussi(self):
        # ADEV100 (L3) — le générateur pré-rempli envoie le kWh en ANNUEL :
        # la décision du 30/09 (kWh ≠ facture > 2× ⇒ bloquant) vaut aussi.
        lead = self._lead(facture_hiver=Decimal('5000'), categorie_commerciale='bureau',
                          tension_raccordement='bt', contrat_electricite='bt_patente')
        corps = self._corps_lead(lead)
        corps['consommation'] = {'kwh_annuel': 480000}
        data = self.post(corps)
        codes = {a['code']: a for a in data['alertes']}
        self.assertIn('kwh_incoherent_factures', codes)
        self.assertEqual(codes['kwh_incoherent_factures']['niveau'], 'bloquant')

    def test_kwh_annuel_tape_prime_sur_le_kwh_du_lead(self):
        # ADEV106 (C-ADEV-VER-002) — corps > devis > lead entre feuilles de
        # consommation : le kWh corrigé au générateur n'est plus ignoré.
        lead = self._lead(conso_mensuelle_kwh=Decimal('4000'), categorie_commerciale='bureau')
        corps = self._corps_lead(lead)
        corps['consommation'] = {'kwh_mensuels': None, 'kwh_annuel': 96000}
        data = self.post(corps)
        self.assertEqual(data['entrees_resolues']['kwh_annuel']['provenance']['origine'], 'saisie')
        self.assertAlmostEqual(
            sum(m['consommation_kwh'] for m in data['bilan']['par_mois']), 96000, delta=24)
        res = etude_ci.resoudre_entrees(corps, lead=lead)
        self.assertEqual(etude_ci._consommation(res, {}, [], [])[1], 'kwh_annuel')
        # Sans consommation au corps : le lead reste retenu (4 000 × 12).
        res = etude_ci.resoudre_entrees(self._corps_lead(lead), lead=lead)
        conso, feuille = etude_ci._consommation(res, {}, [], [])
        self.assertEqual((feuille, sum(conso)), ('kwh_mensuel_declare', 48000))

    def test_lead_kwh_seulement_meme_taille_aperçu_et_moteur(self):
        lead = self._lead(conso_mensuelle_kwh=Decimal('6000'), categorie_commerciale='bureau')
        corps = self._corps_lead(lead)
        data = self.post(corps)
        direct = etude_ci.etudier_ci(
            self.co, {k: v for k, v in corps.items() if k != 'lead'}, lead=lead)
        self.assertIsNotNone(data['taille']['retenue_kwc'])
        self.assertEqual(data['taille']['retenue_kwc'], direct['taille']['retenue_kwc'])
        self.assertEqual(data['niveau_donnees'], 'estimation')
        self.assertTrue(data['sous_reserve_visite']['valeur'])

    # ── ADEV77 (D-ACI-1=b) — relevé partiel : jamais un masque, une estimation ─

    def test_releve_un_mois_et_kwh_declare_les_deux_resolus_taille_calculee(self):
        lead = self._lead(conso_mensuelle_kwh=Decimal('3870'), categorie_commerciale='bureau',
                          releve_conso={'mois': [{'mois': '2026-08', 'kwh': '3870.00'}]})
        data = self.post(self._corps_lead(lead))
        self.assertIn('kwh_mensuel_declare', data['entrees_resolues'])
        self.assertIn('releve_kwh', data['entrees_resolues'])
        self.assertIsNotNone(data['taille']['retenue_kwc'])

    def test_releve_trois_mois_seul_moyenne_fois_douze_estimation(self):
        mois = [{'mois': '2026-06', 'kwh': '3000'}, {'mois': '2026-07', 'kwh': '4000'},
                {'mois': '2026-08', 'kwh': '5000'}]
        lead = self._lead(categorie_commerciale='bureau', releve_conso={'mois': mois})
        data = self.post(self._corps_lead(lead))
        self.assertAlmostEqual(
            sum(m['consommation_kwh'] for m in data['bilan']['par_mois']), 4000 * 12, delta=12)
        hypothese = next(h for h in data['hypotheses'] if h['cle'] == 'consommation')
        self.assertEqual(hypothese['statut'], 'estimation')
        self.assertEqual(hypothese['source'], 'relevé partiel (3 mois)')

    def test_zero_kwh_declare_la_facture_est_lue(self):
        lead = self._lead(conso_mensuelle_kwh=Decimal('0.00'), facture_hiver=Decimal('3500'),
                          categorie_commerciale='bureau', tension_raccordement='bt',
                          contrat_electricite='bt_patente')
        etude = etude_ci.etudier_ci(self.co, {'mode': 'commercial'}, lead=lead)
        self.assertNotIn('consommation_absente', [a['code'] for a in etude['alertes']])
        self.assertIn('facture_hiver_mad', etude['entrees_resolues'])

    def test_t4_u2_021_site_mt_avec_facture_dit_la_vraie_raison(self):
        """T4-U2-021 — MT avec une facture de 150 000 MAD/mois, sans kWh : la
        facture ne dimensionne pas un site MT ; l'alerte le dit (même code)."""
        def message(**kw):
            lead = self._lead(type_installation='industriel', categorie_commerciale=None, **kw)
            etude = etude_ci.etudier_ci(self.co, {'mode': 'industriel'}, lead=lead)
            return next(a['message'] for a in etude['alertes'] if a['code'] == 'consommation_absente')

        self.assertEqual(message(tension_raccordement='mt', facture_hiver=Decimal('150000')),
                         'Site en moyenne tension : la facture en MAD ne suffit pas, il faut les kWh '
                         'des relevés ou la visite. Aucune taille calculée.')
        self.assertEqual(message(tension_raccordement='mt'),
                         'Consommation non déclarée : aucune taille calculée.')

    def test_couverture_du_lead_pose_declaree_fondateur_2610(self):
        # Fondateur 26/10/2026 — terrasse béton = pose lestée ; tôle et
        # fibrociment = bac acier ; « autre » reste non déclarée.
        attendu = {'terrasse_beton': 'toit_plat_leste', 'tole_metal': 'bac_acier',
                   'fibrociment': 'bac_acier', 'bac_acier': 'bac_acier',
                   'tuiles': 'toiture_inclinee', 'autre': None}
        for toit, pose in attendu.items():
            lead = self._lead(conso_mensuelle_kwh=Decimal('6000'),
                              categorie_commerciale='bureau', type_toiture=toit)
            etude = etude_ci.etudier_ci(self.co, {'mode': 'commercial'}, lead=lead)
            resolue = etude['entrees_resolues'].get('type_pose') or {}
            self.assertEqual(resolue.get('valeur'), pose, toit)

    def test_type_de_surface_du_lead_ombriere_terrain_fondateur_2610(self):
        # Fondateur 26/10/2026 — ombrière / terrain : leur pose prime sur la
        # couverture ; une toiture garde la pose de sa couverture.
        attendu = {'ombriere': 'ombriere', 'terrain': 'sol', 'toiture': 'bac_acier'}
        for surface, pose in attendu.items():
            lead = self._lead(conso_mensuelle_kwh=Decimal('6000'),
                              categorie_commerciale='bureau', type_toiture='tole_metal',
                              type_surface=surface)
            etude = etude_ci.etudier_ci(self.co, {'mode': 'commercial'}, lead=lead)
            self.assertEqual(etude['entrees_resolues']['type_pose']['valeur'], pose, surface)
            self.assertNotIn('_type_surface', etude['entrees_resolues'])

    def test_pente_et_orientation_du_lead_si_les_panneaux_suivent_le_toit(self):
        # Fondateur 26/10/2026 — bac acier : la pente / l'orientation du toit
        # sont celles des panneaux ; toit plat lesté : jamais (tables inclinées).
        lead = self._lead(conso_mensuelle_kwh=Decimal('6000'), categorie_commerciale='bureau',
                          type_toiture='bac_acier', inclinaison_deg=Decimal('15'),
                          orientation='est')
        resolues = etude_ci.etudier_ci(self.co, {'mode': 'commercial'}, lead=lead)['entrees_resolues']
        self.assertEqual(resolues['pente_deg']['valeur'], 15)
        self.assertEqual(resolues['azimut_deg']['valeur'], -90)
        self.assertNotIn('_pente_toit', resolues)
        Lead.objects.filter(pk=lead.pk).update(type_toiture='terrasse_beton')
        lead.refresh_from_db()
        resolues = etude_ci.etudier_ci(self.co, {'mode': 'commercial'}, lead=lead)['entrees_resolues']
        self.assertNotIn('pente_deg', resolues)
        self.assertNotIn('azimut_deg', resolues)

    def test_lead_dune_autre_societe_ignore(self):
        lead = Lead.objects.create(company=self.autre, nom='Étranger',
                                   type_installation='commercial',
                                   conso_mensuelle_kwh=Decimal('9999'))
        data = self.post(dict(self.corps(), lead=lead.id))
        self.assertNotIn('kwh_mensuel_declare', data['entrees_resolues'])

    def test_profil_societe_commercial_lu_par_la_facade(self):
        ProfilTypeConsommation.objects.create(
            company=self.co, cle='bureau', libelle='Bureau relevé',
            famille='commercial', provenance='relevé de compteur 2025',
            courbe={'annuel': [0] * 8 + [10] * 10 + [0] * 6})
        lead = self._lead(conso_mensuelle_kwh=Decimal('6000'), categorie_commerciale='bureau')
        data = self.post(self._corps_lead(lead))
        self.assertEqual(data['profil_charge']['methode'], 'archetype')
        self.assertEqual(data['profil_charge']['archetype']['cle'], 'bureau')
        self.assertEqual(data['profil_charge']['archetype']['source'],
                         'relevé de compteur 2025')

    def test_feuille_retenue_persistee(self):
        # AMOT104 (C-AMOT-VER-004) — la feuille que le moteur RETIENT est
        # servie par l'aperçu ET persistée dans le bloc stocké (dérivée).
        factures = [{'mois': '2026-%02d' % m, 'montant_ttc': None, 'kwh': 5000}
                    for m in range(1, 13)]
        annee = etude_ci._aujourdhui().year - 1
        registres = [{'pointe_kwh': 1800, 'pleines_kwh': 9000, 'creuses_kwh': 3200}] * 12
        cas = {
            'kwh_annuel': dict(consommation={
                'kwh_mensuels': None, 'kwh_annuel': 60000, 'factures_mad': factures}),
            'courbe_mesuree': dict(consommation={}, courbe_mesuree={
                'pas_minutes': 60, 'points': [5.0] * 8760, 'debut': '%d-01-01' % annee,
                'source': 'export', 'date': '2026-09-30'}),
            'registres_mt': dict(consommation={'kwh_mensuels': None, 'registres_mt': registres},
                                 mode='industriel', tension='mt',
                                 tarif={'contrat': 'mt_general'}, taille_explicite_kwc=50),
        }
        for attendue, extra in cas.items():
            data = self.post(self.corps(**extra))
            self.assertEqual(data['feuille_consommation_retenue'], attendue, attendue)
            direct = etude_ci.etudier_ci(self.co, self.corps(**extra))
            stocke = etude_ci.bloc_etude_ci_stocke(direct)
            self.assertEqual(stocke['feuille_consommation_retenue'], attendue, attendue)
        sans = self.post(self.corps(consommation={}))
        self.assertIsNone(sans['feuille_consommation_retenue'])


class BornePoseParDefautAdev90(_Base):
    """ADEV90 (D-ACI-13=a) — une surface déclarée SANS mode de pose borne la
    taille avec une pose ESTIMÉE (terrasse → lestée, sinon surimposition),
    dite « pose estimée, à confirmer au calepinage » ; plus d'alerte « non
    bornée » quand une surface est déclarée."""

    def _bornes(self, **toit):
        # La contenance d'une surface déclarée se calcule sur les COTES du
        # module (fiche technique) : le module 710 W du catalogue de test les reçoit.
        FicheTechnique.objects.filter(pmax_wc=Decimal('710')).update(
            longueur_mm=2384, largeur_mm=1303)
        corps = self.corps()
        corps['toit'] = dict({'type_pose': None, 'surface_utile_m2': 200}, **toit)
        return self.post(corps)

    def test_surface_sans_pose_bornee_en_pose_chiffree(self):
        # CORC5 — ni couverture ni pente : la borne suit la pose que la
        # composition CHIFFRE (toit plat lesté, fondateur 26/10/2026) ; la
        # latitude vient de la ville (gazetier) faute de GPS déclaré.
        rep = self._bornes()
        toit = rep['taille']['bornes']['toit']
        self.assertIsNotNone(toit['kwc'])
        self.assertIn('pose estimée « toit_plat_leste »', toit['source'])

    def test_pente_du_lead_sans_pose_panneaux_suivent_le_toit(self):
        # Critique Fable : la pente du LEAD (feuille privée ``_pente_toit``)
        # compte aussi — elle est recopiée quand la pose ESTIMÉE suit le toit.
        res = etude_ci._Resolution()
        res.poser('_pente_toit', 20, etude_ci._provenance('lead', 'client'))
        self.assertEqual(etude_ci._pose_estimee(res), 'toiture_inclinee')
        vide = etude_ci._Resolution()
        self.assertEqual(etude_ci._pose_estimee(vide), 'toit_plat_leste')

    def test_pente_declaree_sans_pose_panneaux_suivent_le_toit(self):
        rep = self._bornes(pente_deg=15)
        self.assertIn('pose estimée « toiture_inclinee »',
                      rep['taille']['bornes']['toit']['source'])
        self.assertNotIn('contenance_toit_inconnue', [a['code'] for a in rep['alertes']])

    def test_pose_declaree_inchangee(self):
        rep = self._bornes(type_pose='toit_plat_leste')
        toit = rep['taille']['bornes']['toit']
        self.assertNotIn('pose estimée', toit['source'])


# ── AMOT99 (D-ACI-18=a) — autoconsommation sur les 8 760 h de l'année type ──

def _serie_annee_type():
    """8 760 h kWh/kWc (heure GMT, 1er janvier 0 h) : un jour sur deux couvert
    (× 0,2) — exactement ce qu'une journée moyenne lisserait."""
    serie = []
    for jour in range(365):
        nuage = 1.0 if jour % 2 == 0 else 0.2
        serie.extend(round(0.9 * nuage * max(0.0, math.sin(math.pi * (h - 6) / 12)), 4)
                     for h in range(24))
    return {'kwh_kwc': serie, 'annees': [2014 + m % 10 for m in range(12)]}


SERIE = _serie_annee_type()


def _lecture_avec_serie(_site=None, toit=None):
    """``lire_production`` avec la série horaire (jamais le réseau)."""
    return (*_production_casablanca(), dict(SERIE, plan=plan_de_production(toit)))


def _autoconso_par_heure(jours_types, serie, kwc):
    """Σ_jours types (nb ÷ jours du mois) × Σ_jours réels Σ_h min(charge, kwc·prod)
    — la définition, à la main, sur les 8 760 h."""
    jours_du_mois = {}
    for jt in jours_types:
        jours_du_mois[jt['mois']] = jours_du_mois.get(jt['mois'], 0) + jt['nb_jours']
    debuts = [0]
    for jours in pp.JOURS_PAR_MOIS:
        debuts.append(debuts[-1] + 24 * jours)
    total = 0.0
    for jt in jours_types:
        m = jt['mois']
        heures = serie[debuts[m - 1]:debuts[m]]
        croise = sum(min(jt['charge_kwh'][i % 24], kwc * p) for i, p in enumerate(heures))
        total += croise * jt['nb_jours'] / jours_du_mois[m]
    return total


class Serie8760Amot99(_Base):
    SITE_GPS = {'ville': 'Casablanca', 'lat': 33.57, 'lon': -7.59}

    def setUp(self):
        super().setUp()
        self.production.side_effect = _lecture_avec_serie

    def _etude(self, **toit):
        corps = self.corps(site=dict(self.SITE_GPS), taille_explicite_kwc=100)
        corps['toit'] = dict({'type_pose': None, 'surface_utile_m2': None}, **toit)
        return self.post(corps)

    def test_bilan_somme_des_8760_heures_orientation_declaree_lue(self):
        data = self._etude(pente_deg=10, azimut_deg=-90)
        production, bilan = data['production'], data['bilan']
        self.assertEqual(production['methode_autoconso'], 'horaire_8760')
        self.assertEqual((production['inclinaison_deg'], production['azimut_deg']), (10, -90))
        toit = self.production.call_args.kwargs['toit']
        self.assertEqual((toit['pente_deg'], toit['azimut_deg']), (10, -90))
        # Pose non déclarée MAIS pente déclarée : CORC5 ⇒ les panneaux suivent
        # le toit (surimposition) ⇒ montage PVGIS « building ».
        self.assertEqual(plan_de_production(toit)['montage'], 'building')
        serie = production['serie_horaire']['kwh_kwc']
        self.assertEqual(len(serie), 8760)
        kwc = data['taille']['retenue_kwc']
        self.assertAlmostEqual(bilan['production_kwh'], sum(serie) * kwc, delta=1)
        self.assertAlmostEqual(bilan['autoconso_kwh'] + bilan['surplus_kwh'],
                               bilan['production_kwh'], delta=1)
        cellules = sum(h['nb_jours'] * (sum(h['autoconso_kwh']) + sum(h['surplus_kwh']))
                       for h in bilan['horaire'])
        self.assertAlmostEqual(cellules, bilan['production_kwh'], delta=bilan['production_kwh'] * 1e-3)
        jours_types = data['profil_charge']['jours_types']
        attendu = _autoconso_par_heure(jours_types, serie, kwc)
        self.assertAlmostEqual(bilan['autoconso_kwh'], attendu, delta=1)
        # Test-du-test : revenir à la journée moyenne donnerait un autre chiffre.
        moyennes = {j['mois']: j['production_kwh_kwc'] for j in production['jours_types']}
        journee_moyenne = sum(jt['nb_jours'] * sum(min(c, kwc * p) for c, p in zip(
            jt['charge_kwh'], moyennes[jt['mois']])) for jt in jours_types)
        self.assertGreater(abs(journee_moyenne - attendu), 0.01 * attendu)
        hyp = {h['cle']: h for h in data['hypotheses']}
        self.assertEqual(hyp['methode_autoconsommation']['valeur'], 'horaire_8760')
        self.assertEqual(hyp['inclinaison_deg']['source'], 'toit déclaré')
        self.assertNotIn('orientation_non_prise_en_compte', [a['code'] for a in data['alertes']])
        self.assertEqual(data['methode'], etude_ci.METHODE_8760)

    def test_sans_serie_horaire_repli_journees_moyennes_dit(self):
        self.production.side_effect = _production_casablanca
        data = self._etude(pente_deg=10, azimut_deg=-90)
        self.assertEqual(data['production']['methode_autoconso'], 'journees_moyennes')
        self.assertIsNone(data['production']['serie_horaire'])
        hyp = {h['cle']: h for h in data['hypotheses']}
        self.assertEqual(hyp['methode_autoconsommation']['valeur'], 'journees_moyennes')
        self.assertEqual(hyp['methode_autoconsommation']['statut'], 'estimation')
        self.assertIn('orientation_non_prise_en_compte', [a['code'] for a in data['alertes']])
        self.assertEqual(data['methode'], etude_ci.METHODE)

    def test_production_figee_dun_devis_envoye_rendu_inchange(self):
        # Règle « devis envoyés : nouveaux rendus seulement » : une production
        # figée AVANT la série (sans ses clés) garde ses journées moyennes.
        self.production.side_effect = _production_casablanca
        corps = self.corps(site=dict(self.SITE_GPS), taille_explicite_kwc=100)
        reference = etude_ci.etudier_ci(self.co, corps)
        figee = {k: v for k, v in reference['production'].items()
                 if k not in ('methode_autoconso', 'serie_horaire')}
        self.production.reset_mock()
        self.production.side_effect = _lecture_avec_serie
        rejeu = etude_ci.etudier_ci(self.co, corps, production_figee=figee)
        self.production.assert_not_called()
        self.assertEqual(rejeu['bilan'], reference['bilan'])
        self.assertEqual(rejeu['methode'], etude_ci.METHODE)


class FroidDuSiteAdev122(_Base):
    """ADEV122 (D-ACAL-80, fondateur 23/11/2026) — le devis C&I borne ses
    chaînes au froid de l'année type du lieu (la règle du calepinage), le dit
    en hypothèse ; sans année type : −5 °C, dit « supposé »."""

    SITE_GPS = {'ville': 'Casablanca', 'lat': 33.57, 'lon': -7.59}

    def setUp(self):
        super().setUp()
        # Classe Voc 49,5 V, β(Voc) −0,25 %/°C (fiche publiée) : 20 modules
        # au plus par chaîne à −5 °C sous 1 100 V, 21 à +4,18 °C.
        FicheTechnique.objects.filter(company=self.co, pmax_wc=Decimal('710')).update(
            voc_v=Decimal('49.5'), temp_coeff_voc_pct_c=Decimal('-0.25'))

    def _materiel_dc_1500(self, company):
        """Le catalogue porte un sectionneur et un parafoudre DC 1500 V : la chaîne va jusqu'à la borne de
        l'onduleur. Sans eux, le matériel courant (1000 V) la borne à 18 modules (f7f9ee12dd)."""
        for organe in ('interrupteur', 'parafoudre'):
            FicheTechnique.objects.create(
                company=company, produit=self._produit(company, '%s DC 1500 V' % organe.capitalize()),
                type_fiche='protection', prot_type=organe, prot_cote='dc', prot_tension_v=1500)

    def _etude(self, annee_type):
        self.annee_type.return_value = annee_type
        # 42 modules de 710 Wc : deux chaînes de 21 ou trois de 14.
        corps = self.corps(site=dict(self.SITE_GPS), taille_explicite_kwc=29.82)
        corps['contraintes']['longueur_dc_m'] = 30
        etude = etude_ci.etudier_ci(self.co, corps)
        froid = [h for h in etude['hypotheses'] if h['cle'] == 'temperature_froid_c']
        chaines = etude['composition']['onduleurs']['chaines'] or []
        longueurs = [e['longueur'] for c in chaines for e in c['entrees']]
        return froid, longueurs, sum(c['nb_chaines'] for c in chaines)

    def test_froid_de_l_annee_type_borne_les_chaines_et_se_dit(self):
        def douce(lat, lon):  # Casablanca, relevé du tour 2 : +4,18 °C
            self.assertEqual((lat, lon), (33.57, -7.59))
            return {'temperature_min_c': 4.18, 'temperature_max_c': 38.0, 'base': 'PVGIS-SARAH3'}

        self._materiel_dc_1500(self.co)
        froid, longueurs, nb_chaines = self._etude(douce)
        self.assertEqual([(h['valeur'], h['statut']) for h in froid], [(4.18, 'source')])
        self.assertIn("minimum de l'année type du lieu", froid[0]['source'])  # la source dite en mots
        self.assertNotIn('D-ACAL', froid[0]['source'])
        repli, longueurs_repli, nb_chaines_repli = self._etude(None)
        self.assertEqual([(h['valeur'], h['statut']) for h in repli], [(-5.0, 'estimation')])
        self.assertIn('supposé', repli[0]['source'])
        # Mutant « le devis garde −5 °C » : des chaînes plus courtes, plus nombreuses.
        self.assertTrue(longueurs and longueurs_repli)
        self.assertGreater(max(longueurs), max(longueurs_repli))
        self.assertLess(nb_chaines, nb_chaines_repli)

    def test_materiel_dc_du_catalogue_de_la_societe_borne_les_chaines(self):
        """La conception C&I lit la même borne que l'étude électrique : 1000 V (matériel courant), ou la tension du
        matériel du catalogue de LA société — jamais celui d'une autre."""
        def casa(lat, lon):
            return {'temperature_min_c': 4.18, 'temperature_max_c': 38.0, 'base': 'PVGIS-SARAH3'}

        self._materiel_dc_1500(self.autre)
        _froid, longueurs, nb_chaines = self._etude(casa)
        self.assertEqual((set(longueurs), nb_chaines), ({14}, 3))
        self._materiel_dc_1500(self.co)
        _froid, longueurs, nb_chaines = self._etude(casa)
        self.assertEqual((set(longueurs), nb_chaines), ({21}, 2))


class AnneeTypePvgisAmot99(TestCase):
    """``pvgis_profils.serie_horaire_annee_type`` — le réseau est simulé."""

    @staticmethod
    def _reponse():
        import datetime
        heures = []
        for annee, watts in ((2014, 500.0), (2015, 1000.0), (2016, 600.0)):
            t = datetime.datetime(annee, 1, 1)
            while t.year == annee:
                heures.append({'time': t.strftime('%Y%m%d:%H10'), 'P': watts})
                t += datetime.timedelta(hours=1)
        return {'outputs': {'hourly': heures}}

    def test_mois_representatif_et_plan_declare_dans_lappel(self):
        with mock.patch.object(pp, '_cache_lire', return_value=None), \
                mock.patch.object(pp, '_cache_ecrire'), \
                mock.patch.object(pp, '_appel_pvgis', return_value=self._reponse()) as reseau:
            serie = pp.serie_horaire_annee_type(33.57, -7.59, angle_deg=10, aspect_deg=-90,
                                                montage='building')
        # Moyenne de chaque mois = 700 W : l'année la plus proche est 2016 (600 W),
        # son 29 février écarté — 8 760 h exactement.
        self.assertEqual(serie['annees'], [2016] * 12)
        self.assertEqual(len(serie['kwh_kwc']), 8760)
        self.assertEqual(set(serie['kwh_kwc']), {0.6})
        url = reseau.call_args.args[0]
        for attendu in ('/seriescalc?', 'pvcalculation=1', 'angle=10', 'aspect=-90',
                        'mountingplace=building', 'loss=14'):
            self.assertIn(attendu, url)
        self.assertEqual(reseau.call_args.kwargs['timeout'], pp.SERIE_TIMEOUT_S)

    def test_pvgis_injoignable_none(self):
        with mock.patch.object(pp, '_cache_lire', return_value=None), \
                mock.patch.object(pp, '_appel_pvgis', return_value=None):
            self.assertIsNone(pp.serie_horaire_annee_type(
                33.57, -7.59, angle_deg=30, aspect_deg=0, montage='free'))
        self.assertIsNone(pp.serie_horaire_annee_type(
            None, None, angle_deg=30, aspect_deg=0, montage='free'))

    def test_un_seul_telechargement_par_cle_a_la_fois(self):
        """CAD177 (nocturne 41188540195) — deux aperçus simultanés sur un cache
        froid : le second ATTEND la série que le premier télécharge (aucun
        second ``seriescalc``) et reçoit EXACTEMENT la même série."""
        from django.core.cache import cache
        cle = 'pvgis:serie8760:%.3f:%.3f:%g:%g:%s' % (33.57, -7.59, 30, 0, 'free')
        serie = {'kwh_kwc': [0.5] * 8760, 'annees': [2016] * 12}
        lus = []

        def lire(c):
            lus.append(c)
            return serie if c == cle and len(lus) > 1 else None
        cache.add(pp._cle_verrou_serie(cle), 1, 60)   # téléchargement « en vol » ailleurs
        try:
            with mock.patch.object(pp, '_cache_lire', side_effect=lire), \
                    mock.patch('time.sleep'), \
                    mock.patch.object(pp, '_appel_pvgis') as reseau:
                obtenue = pp.serie_horaire_annee_type(33.57, -7.59, angle_deg=30, aspect_deg=0,
                                                      montage='free')
        finally:
            cache.delete(pp._cle_verrou_serie(cle))
        reseau.assert_not_called()
        self.assertEqual(obtenue, serie)

    def test_verrou_libere_apres_telechargement(self):
        from django.core.cache import cache
        cle = 'pvgis:serie8760:%.3f:%.3f:%g:%g:%s' % (33.57, -7.59, 30, 0, 'free')
        with mock.patch.object(pp, '_cache_lire', return_value=None), \
                mock.patch.object(pp, '_cache_ecrire'), \
                mock.patch.object(pp, '_appel_pvgis', return_value=self._reponse()) as reseau:
            pp.serie_horaire_annee_type(33.57, -7.59, angle_deg=30, aspect_deg=0, montage='free')
        self.assertEqual(reseau.call_count, 1)
        self.assertIsNone(cache.get(pp._cle_verrou_serie(cle)))


class SerieAuPointDeLaVilleCorc12(TestCase):
    """CORC12 (27/10/2026, constat CMP) — un lead sans GPS (ville seule) :
    la série horaire 8 760 h se calcule au point de sa ville au gazetier,
    jamais un repli silencieux sur les journées moyennes ; ville inconnue ⇒
    aucune position devinée."""

    def _lire(self, ville):
        from apps.parametres import pvgis_profils
        from apps.ventes import etude_horaire
        with mock.patch.object(etude_horaire, '_formes_production_par_saison',
                               return_value=({'ete': [1]}, 'test')), \
                mock.patch.object(pvgis_profils, 'productible_mensuel',
                                  return_value=([100] * 12, 'PVGIS test')), \
                mock.patch.object(pvgis_profils, 'serie_horaire_annee_type',
                                  return_value={'kwh_kwc': [0.1] * 8760}) as serie:
            lecture = etude_ci.lire_production({'ville': ville, 'lat': None, 'lon': None})
        return lecture, serie

    def test_ville_connue_serie_au_point_de_la_ville(self):
        from apps.parametres.villes_maroc import coordonnees_ville
        lecture, serie = self._lire('Casablanca')
        self.assertIsNotNone(lecture[3])
        lat, lon = serie.call_args.args[:2]
        self.assertEqual((lat, lon), tuple(coordonnees_ville('Casablanca'))[:2])

    def test_ville_inconnue_aucune_serie(self):
        lecture, serie = self._lire('Zorglubville')
        self.assertIsNone(lecture[3])
        serie.assert_not_called()


class PoseRasanteR1(_Base):
    """R1 (fondateur 28/10/2026) — l'orchestrateur sert les DEUX contenances
    d'un toit plat sans pente déclarée (même service de calepinage : 30°,
    puis pose rasante 10° jointive), lit la série PVGIS rasante au premier
    palier qui ne tient pas à 30° et sert le bloc production de l'inclinaison
    retenue ; une pente déclarée ou une production figée ne bascule jamais."""

    SITE_GPS = {'ville': 'Casablanca', 'lat': 33.57, 'lon': -7.59}

    def setUp(self):
        super().setUp()
        FicheTechnique.objects.filter(pmax_wc=Decimal('710')).update(
            longueur_mm=2384, largeur_mm=1303)
        self.production.side_effect = _lecture_avec_serie

    def _corps(self, **toit):
        corps = self.corps(site=dict(self.SITE_GPS))
        corps['toit'] = dict({'type_pose': 'toit_plat_leste', 'surface_utile_m2': 200}, **toit)
        return corps

    @staticmethod
    def _hyp(data, cle):
        return next((h for h in data['hypotheses'] if h['cle'] == cle), None)

    def test_a_boulangerie_lead_1637_pose_rasante_jamais_20(self):
        # 200 m² déclarés, toit plat lesté sans pente, 120 MWh/an, 6 h-22 h,
        # BT patenté. Avant R1 : 20,02 kWc par la seule borne 30° (21,3 kWc).
        corps = self._corps()
        corps['categorie_commerciale'] = 'boulangerie'
        corps['consommation'] = {'kwh_mensuels': [10000] * 12, 'kwh_annuel': None,
                                 'factures_mad': []}
        corps['rythme'] = dict(corps['rythme'], plages={'ouvre': [[6, 22]]},
                               jours_ouverts=[True] * 7, categorie_commerciale='boulangerie',
                               reponses_categorie={},
                               talon={'kw': None, 'part_pct': None, 'inconnu': True})
        data = self.post(corps)
        toit = data['taille']['bornes']['toit']
        # Fondateur 03/12/2026 : la contenance « défaut toit plat » est à 20°
        # (40 modules de 710 Wc, ``contenance_surface_declaree`` ; 30 à 30°).
        self.assertAlmostEqual(toit['kwc_30'], 28.4, places=2)
        self.assertAlmostEqual(toit['kwc_10'], 35.5, places=2)
        self.assertEqual((toit['kwc'], toit['surface_m2']), (toit['kwc_10'], 200))
        self.assertIn('28/10/2026', toit['source_10'])
        self.assertGreater(data['taille']['retenue_kwc'], toit['kwc_30'])
        self.assertEqual(self._hyp(data, 'inclinaison_retenue_deg')['valeur'], 10)
        # Le bloc production servi est celui de la rasante (série au plan 10°).
        self.assertEqual(data['production']['inclinaison_deg'], 10)
        self.assertEqual(data['production']['inclinaison_source'], SOURCE_ANGLE_POSE_RASANTE)
        self.assertEqual(self._hyp(data, 'inclinaison_deg')['valeur'], 10)
        self.assertEqual(self._hyp(data, 'inclinaison_deg')['source'], SOURCE_ANGLE_POSE_RASANTE)
        # Deux lectures PVGIS : la série 30°, puis la rasante (marqueur, même pose).
        self.assertEqual(self.production.call_count, 2)
        toit_r = self.production.call_args.kwargs['toit']
        self.assertTrue(toit_r[CLE_POSE_RASANTE])
        self.assertEqual((toit_r['type_pose'], toit_r['pente_deg']), ('toit_plat_leste', None))
        # Même la rasante ne loge pas la taille économique : le devis le dit.
        self.assertEqual(data['taille']['raison_arret'], 'toit')
        self.assertEqual(self._hyp(data, 'taille_limitee_toit')['source'],
                         'taille limitée par le toit : 200 m² déclarés → 35.5 kWc en pose rasante')
        # P3 — les deux clés vivent dans ``taille`` (contrat), lues par le générateur.
        self.assertEqual(data['taille']['inclinaison_retenue_deg'], 10)
        self.assertEqual(data['taille']['taille_limitee_toit'], self._hyp(data, 'taille_limitee_toit')['source'])

    def test_b_taille_qui_tient_a_30_garde_30_et_sa_production(self):
        # Petite consommation : la taille économique tient à 30° → 30° gardé,
        # bloc production servi = la série 30° (le balayage a pu REGARDER des
        # paliers au-delà de 21,3 kWc — lus en rasante — sans les retenir).
        corps = self._corps()
        corps['consommation'] = {'kwh_mensuels': [1500] * 12, 'kwh_annuel': None,
                                 'factures_mad': []}
        data = self.post(corps)
        toit = data['taille']['bornes']['toit']
        self.assertLessEqual(data['taille']['retenue_kwc'], toit['kwc_30'])
        # Fondateur 03/12/2026 — le défaut toit plat est l'inclinaison supposée : 20°.
        self.assertEqual(self._hyp(data, 'inclinaison_retenue_deg')['valeur'], 20)
        self.assertEqual(data['production']['inclinaison_deg'], 20)
        self.assertEqual(data['production']['inclinaison_source'], source_angle_toit_plat(20.0))
        self.assertEqual(self._hyp(data, 'inclinaison_deg')['source'], source_angle_toit_plat(20.0))
        self.assertEqual(self.production.call_args_list[0].kwargs['toit'].get(CLE_POSE_RASANTE), None)
        self.assertIsNone(self._hyp(data, 'taille_limitee_toit'))
        self.assertEqual((data['taille']['inclinaison_retenue_deg'], data['taille']['taille_limitee_toit']),
                         (20, None))  # étude NEUVE : le défaut toit plat est 20° (03/12/2026)

    def test_d_pente_declaree_aucune_bascule(self):
        data = self.post(self._corps(pente_deg=15))
        toit = data['taille']['bornes']['toit']
        self.assertNotIn('kwc_10', toit)
        self.assertIsNone(self._hyp(data, 'inclinaison_retenue_deg'))
        self.assertEqual((data['taille']['inclinaison_retenue_deg'], data['taille']['taille_limitee_toit']),
                         (None, None))
        self.assertEqual(self.production.call_count, 1)
        self.assertEqual(data['production']['inclinaison_deg'], 15)

    def test_production_figee_jamais_rebasculee(self):
        # CIQ119 — le rafraîchisseur relit la production FIGÉE du devis en
        # « taille donnée » : aucune lecture PVGIS, aucune bascule, jamais
        # redimensionné.
        corps = self._corps()
        data = self.post(corps)
        self.production.reset_mock()
        etude = etude_ci.etudier_ci(
            self.co, dict(corps, taille_explicite_kwc=20),
            production_figee=data['production'], source_production_figee='PVGIS test')
        self.production.assert_not_called()
        self.assertEqual(etude['taille']['raison_arret'], 'taille_explicite')
        self.assertEqual(etude['production']['inclinaison_deg'], data['production']['inclinaison_deg'])
        self.assertEqual(etude['production']['kwh_kwc_mensuel'], data['production']['kwh_kwc_mensuel'])


# ── Fondateur 24/11/2026 — consommation estimée par la puissance maximale ─────

#: Lead « Karim Hasnaoui » : 1×8, ouvert du lundi au samedi de 8 h à 18 h.
RYTHME_HASNAOUI = {'jours_ouverts': [True] * 6 + [False], 'plages': {'ouvre': [[8, 18]]},
                   'equipes': '1x8'}


def _resolution(**feuilles):
    res = etude_ci._Resolution()
    for feuille, valeur in feuilles.items():
        res.poser(feuille, valeur, {'origine': 'lead', 'detail': 'client', 'date': None})
    return res


class EstimationPuissanceMaxTests(SimpleTestCase):
    """kWh du mois = kVA max × cos φ × charge moyenne × heures d'ouverture du
    mois — en DERNIER recours, toujours dit."""

    ANNEE = 2025

    def _estimer(self, res):
        alertes, hypotheses = [], []
        kwh, feuille = estimer_consommation(res, self.ANNEE, alertes, hypotheses)
        return kwh, feuille, alertes, hypotheses

    def test_hasnaoui_environ_44_000_kwh_formule_mois_par_mois(self):
        heures, manquants = heures_ouverture_par_mois(RYTHME_HASNAOUI, annee_reference=self.ANNEE)
        self.assertEqual(manquants, [])
        self.assertEqual(heures[0], 270.0)  # janvier 2025 : 27 jours ouverts × 10 h
        kwh, feuille, alertes, hypotheses = self._estimer(
            _resolution(_puissance_max_kva=380, **RYTHME_HASNAOUI))
        self.assertEqual(feuille, FEUILLE_ESTIMEE)
        self.assertEqual(len(kwh), 12)
        for mois, h in enumerate(heures):
            self.assertAlmostEqual(kwh[mois], 380 * 0.9 * 0.5 * h, places=6)
        self.assertTrue(43000 <= sum(kwh) / 12 <= 46000, sum(kwh) / 12)
        alerte = next(a for a in alertes if a['code'] == 'consommation_estimee_puissance')
        self.assertTrue(alerte['interne'])
        self.assertNotEqual(alerte['niveau'], 'bloquant')
        for morceau in ('380 kVA', 'cos φ 0,90 (supposé)', 'charge moyenne 50 % (supposée)',
                        'environ 44 600 kWh/mois', 'Demandez la facture'):
            self.assertIn(morceau, alerte['message'])
        hypothese = next(h for h in hypotheses if h['cle'] == 'consommation')
        self.assertEqual(hypothese['statut'], 'estimation')
        self.assertTrue(hypothese['source'].startswith('puissance maximale'))

    def test_charge_et_cos_phi_declares_servent(self):
        heures, _ = heures_ouverture_par_mois(RYTHME_HASNAOUI, annee_reference=self.ANNEE)
        kwh, _feuille, alertes, _h = self._estimer(_resolution(
            _puissance_max_kva=380, _charge_moyenne_pct=40, _cos_phi=0.95, **RYTHME_HASNAOUI))
        for mois, h in enumerate(heures):
            self.assertAlmostEqual(kwh[mois], 380 * 0.95 * 0.4 * h, places=6)
        message = alertes[0]['message']
        self.assertIn('cos φ 0,95 (déclaré)', message)
        self.assertIn('charge moyenne 40 % (déclarée)', message)

    def test_un_kwh_declare_gagne_aucune_estimation(self):
        res = _resolution(_puissance_max_kva=380, kwh_mensuels=[1000] * 12, **RYTHME_HASNAOUI)
        alertes, hypotheses = [], []
        conso, feuille, _r, _m = etude_ci._consommation_retenue(res, {}, alertes, hypotheses)
        self.assertEqual((feuille, sum(conso)), ('kwh_mensuels', 12000))
        self.assertEqual(alertes, [])
        self.assertEqual(hypotheses, [])
        # Une facture en MAD non convertie est une donnée réelle : rien estimé.
        self.assertEqual(estimer_consommation(
            _resolution(_puissance_max_kva=380, **RYTHME_HASNAOUI), self.ANNEE,
            [{'code': 'conversion_mad_impossible'}], []), (None, None))

    def test_sans_rythme_aucune_estimation_et_le_refus_nomme_ce_qui_manque(self):
        for rythme, code, champ in (
                ({}, 'estimation_puissance_sans_jours', 'jours_ouverture'),
                ({'jours_ouverts': [True] * 6 + [False]}, 'estimation_puissance_sans_heures',
                 'heure_debut')):
            kwh, feuille, alertes, hypotheses = self._estimer(
                _resolution(_puissance_max_kva=380, **rythme))
            self.assertEqual((kwh, feuille, hypotheses), (None, None, []), code)
            self.assertEqual([a['code'] for a in alertes], [code])
            refus = etude_ci.refus_devis_auto_ci({'alertes': alertes + [
                {'code': 'consommation_absente', 'niveau': 'bloquant'}]})
            self.assertEqual(refus[1], champ)
        # Sans puissance maximale : rien, et rien n'est dit.
        self.assertEqual(self._estimer(_resolution(**RYTHME_HASNAOUI)), (None, None, [], []))

    def test_la_supposition_porte_son_champ_lead_et_la_reserve_de_visite(self):
        res = _resolution(_puissance_max_kva=380, **RYTHME_HASNAOUI)
        _kwh, _f, alertes, hypotheses = self._estimer(res)
        dites = alertes_pour_la_commerciale({'alertes': alertes, 'hypotheses': hypotheses})
        self.assertEqual([(a['code'], a['champ_lead']) for a in dites],
                         [('consommation_estimee_puissance', 'conso_mensuelle_kwh')])
        reserve = etude_ci._sous_reserve_visite(res, None, 'estimation')
        self.assertTrue(reserve['valeur'])
        self.assertIn(MOTIF_SOUS_RESERVE, reserve['motif'])
        self.assertNotIn('profil horaire non déclaré', reserve['motif'])


#: ACAL1230 — le devis C&I du test : entrées rangées SANS consommation (la
#: facture d'hiver du lead est donc la feuille retenue).
ENTREES_SANS_CONSO = {
    'mode': 'commercial', 'tension': 'bt', 'phases': 'tri',
    'site': {'ville': 'Casablanca', 'lat': None, 'lon': None},
    'tarif_declare': {'contrat': 'bt_patente'},
}


class EteDeLaFicheDciq28(_Base):
    """ACAL1230 (D-CIQ-28, fondateur 15/12/2026, « prendre_ete ») — la facture
    d'été déclarée vaut sur les mois d'été par la MÊME table et la MÊME règle
    que le résidentiel (``horaire.conso.serie_mad_mensuelle``). Nouveaux devis
    seulement : une étude déjà rangée (ou un devis envoyé) garde ses chiffres."""

    COMMUN = dict(facture_hiver=Decimal('5000'), categorie_commerciale='hotel',
                  tension_raccordement='bt', contrat_electricite='bt_patente')

    def _lead_ci(self, **kw):
        return self._lead(**dict(self.COMMUN, **kw))

    def _apercu(self, **kw):
        return self.post(LeadTests._corps_lead(self, self._lead_ci(**kw)))

    @staticmethod
    def _conso(data):
        return [m['consommation_kwh'] for m in data['bilan']['par_mois']]

    def _serie(self, lead):
        res = etude_ci.resoudre_entrees(LeadTests._corps_lead(self, lead), lead=lead)
        td = res.valeur('tarif_declare')
        tarif = tarif_ci.tarif_applicable(td, tension=res.valeur('tension'),
                                          **tarif_ci.regles_du(None))
        hypotheses = []
        conso, feuille = etude_ci._consommation(res, tarif, [], hypotheses)
        self.assertEqual(feuille, 'facture_hiver_mad')
        return conso, tarif, td, hypotheses

    def _devis(self, lead, statut='brouillon', ref='DEV-ACAL1230-01'):
        client = Client.objects.create(company=self.co, nom='Hôtel %s' % ref)
        devis = Devis.objects.create(
            company=self.co, reference=ref, client=client, lead=lead, statut=statut,
            taux_tva=Decimal('20'), mode_installation='commercial',
            etude_params=json.loads(json.dumps(ENTREES_SANS_CONSO)))
        LigneDevis.objects.create(
            devis=devis, produit=self.panneau, designation='Panneau 710W',
            quantite=Decimal('70'), prix_unitaire=Decimal('1272.73'), remise=Decimal('0'))
        LigneDevis.objects.create(
            devis=devis, produit=self.onduleur, designation='Onduleur 50 kW',
            quantite=Decimal('1'), prix_unitaire=Decimal('45833.33'), remise=Decimal('0'))
        return devis

    @staticmethod
    def _rendu(devis):
        from apps.ventes.quote_engine.builder import build_quote_data
        return json.loads(json.dumps(build_quote_data(Devis.objects.get(pk=devis.pk), {}),
                                     sort_keys=True, default=str))

    # (1) même table, même règle que le résidentiel
    def test_ete_declare_applique_aux_mois_d_ete_de_la_table_residentielle(self):
        avec = self._apercu(facture_ete=Decimal('7000'), ete_differente=True)
        sans = self._apercu()
        differents = {m for m, (a, b) in enumerate(zip(self._conso(avec), self._conso(sans)), 1)
                      if a != b}
        self.assertEqual(differents, {i + 1 for i in MOIS_ETE_FACTURE})
        self.assertTrue(all(self._conso(avec)[i] > self._conso(sans)[i] for i in MOIS_ETE_FACTURE))
        self.assertNotIn('facture_ete_non_lue', [a['code'] for a in avec['alertes']])
        conso, tarif, td, hypotheses = self._serie(self._lead_ci(
            facture_ete=Decimal('7000'), ete_differente=True))
        attendu = [etude_ci._kwh_depuis_mad(mad, tarif, td)
                   for mad in serie_mad_mensuelle(Decimal('5000'), Decimal('7000'), True)]
        self.assertEqual(conso, attendu)
        source = next(h['source'] for h in hypotheses if h['cle'] == 'consommation')
        self.assertTrue(source.startswith('factures MAD converties au tarif commerce et industrie'))
        self.assertIn(etude_ci.SOURCE_ETE_LUE, source)
        # La table est LUE, jamais recopiée : la changer change les mois C&I.
        with mock.patch('apps.ventes.horaire.conso.MOIS_ETE_FACTURE', frozenset({0, 11})):
            autre, _t, _td, _h = self._serie(self._lead_ci(
                facture_ete=Decimal('7000'), ete_differente=True))
        hiver = etude_ci._kwh_depuis_mad(5000.0, tarif, td)
        self.assertEqual([m for m, v in enumerate(autre) if v != hiver], [0, 11])

    # (2) case cochée sans montant : été = hiver, supposition dite en clair
    def test_ete_coche_sans_montant_suppose_egal_hiver_et_dit(self):
        coche = self._apercu(ete_differente=True)
        sans = self._apercu()
        self.assertEqual(coche['bilan']['par_mois'], sans['bilan']['par_mois'])
        alerte = next(a for a in coche['alertes'] if a['code'] == CODE_ETE_SUPPOSE)
        self.assertEqual(alerte['champ_lead'], 'facture_ete')
        self.assertEqual(alerte['message'],
                         "Facture d'été supposée égale à celle d'hiver (« Été différent » coché "
                         "sans montant) : renseignez « Facture été » sur la fiche.")
        self.assertTrue(alerte['interne'])
        self.assertNotIn('facture_ete_non_lue', [a['code'] for a in coche['alertes']])
        self.assertNotIn(CODE_ETE_SUPPOSE, [a['code'] for a in sans['alertes']])

    # (3) case non cochée : rien ne change
    def test_ete_non_coche_rien_ne_change(self):
        non_coche = self._apercu(facture_ete=Decimal('7000'), ete_differente=False)
        sans = self._apercu()
        self.assertEqual(non_coche['bilan'], sans['bilan'])
        self.assertEqual([a['code'] for a in non_coche['alertes']],
                         [a['code'] for a in sans['alertes']])
        self.assertEqual(non_coche['hypotheses'], sans['hypotheses'])

    # (4) étude déjà rangée : chiffres et rendu identiques
    def test_etude_rangee_garde_son_rendu_champ_par_champ(self):
        # Devis envoyé, étude rangée sur la règle d'avant (été déclaré, non lu) :
        # le rendu ``build_quote_data`` est identique après un recalcul forcé.
        devis = self._devis(self._lead_ci(facture_ete=Decimal('7000'), ete_differente=True),
                            statut='envoye', ref='DEV-ACAL1230-06')
        etude_ci.rafraichir_etude_ci_devis(devis)
        rangee = Devis.objects.get(pk=devis.pk).etude_params['etude_ci']
        self.assertEqual(rangee['feuille_consommation_retenue'], 'facture_hiver_mad')
        self.assertNotIn(etude_ci.SOURCE_ETE_LUE, json.dumps(rangee['hypotheses'], ensure_ascii=False))
        avant = self._rendu(devis)
        etude_ci.rafraichir_etude_ci_devis(Devis.objects.get(pk=devis.pk), force=True)
        self.assertEqual(Devis.objects.get(pk=devis.pk).etude_params['etude_ci'], rangee)
        apres = self._rendu(devis)
        self.assertEqual(set(apres), set(avant))
        for cle in avant:
            self.assertEqual(apres[cle], avant[cle], cle)

    def test_brouillon_range_avant_l_ete_prend_l_ete_au_recalcul(self):
        # D-CIQ-28 (fondateur) : la facture d'été sert aux NOUVEAUX devis ; un
        # BROUILLON recalculé la lit, même si son étude était déjà rangée (sur
        # l'hiver seul, ou par le code d'avant). C'est le STATUT qui décide.
        lead = self._lead_ci()
        devis = self._devis(lead)
        etude_ci.rafraichir_etude_ci_devis(devis)
        rangee = Devis.objects.get(pk=devis.pk).etude_params['etude_ci']
        self.assertIsNotNone(rangee['bilan'])
        Lead.objects.filter(pk=lead.pk).update(facture_ete=Decimal('7000'), ete_differente=True)
        etude_ci.rafraichir_etude_ci_devis(Devis.objects.get(pk=devis.pk), force=True)
        apres = Devis.objects.get(pk=devis.pk).etude_params['etude_ci']
        avant_mois = [m['consommation_kwh'] for m in rangee['bilan']['par_mois']]
        apres_mois = [m['consommation_kwh'] for m in apres['bilan']['par_mois']]
        self.assertEqual({i for i, (a, b) in enumerate(zip(avant_mois, apres_mois)) if a != b},
                         set(MOIS_ETE_FACTURE))
        self.assertTrue(all(apres_mois[i] > avant_mois[i] for i in MOIS_ETE_FACTURE))
        self.assertIn(etude_ci.SOURCE_ETE_LUE, json.dumps(apres['hypotheses'], ensure_ascii=False))
        self.assertNotIn('facture_ete_non_lue', [a['code'] for a in apres['alertes']])

    def test_brouillon_range_avec_l_ete_puis_envoye_ne_bouge_plus(self):
        # Un brouillon rangé sous D-CIQ-28 puis ENVOYÉ garde son étude (chiffres,
        # alertes, hypothèses) au recalcul forcé, y compris quand l'été déclaré égale l'hiver
        # (aucune alerte « Facture d'été non prise en compte » à tort).
        for i, ete in enumerate((Decimal('7000'), Decimal('5000')), 7):
            devis = self._devis(self._lead_ci(facture_ete=ete, ete_differente=True),
                                ref='DEV-ACAL1230-%02d' % i)
            etude_ci.rafraichir_etude_ci_devis(devis)
            rangee = Devis.objects.get(pk=devis.pk).etude_params['etude_ci']
            self.assertNotIn('facture_ete_non_lue', [a['code'] for a in rangee['alertes']], ete)
            Devis.objects.filter(pk=devis.pk).update(statut='envoye')
            etude_ci.rafraichir_etude_ci_devis(Devis.objects.get(pk=devis.pk), force=True)
            apres = Devis.objects.get(pk=devis.pk).etude_params['etude_ci']
            # Seule l'hypothèse ``base_production`` d'ACAL1195 (servie aux
            # brouillons seulement, sans lien avec l'été) peut partir à l'envoi.
            for bloc in (rangee, apres):
                bloc['hypotheses'] = [h for h in bloc['hypotheses']
                                      if h.get('cle') != 'base_production']
            self.assertEqual(apres, rangee, ete)

    def test_acal1230_tout_statut_sorti_du_brouillon_garde_la_regle_de_son_etude(self):
        # ACAL1230 — accepté, refusé, expiré comme envoyé : sans étude rangée sous
        # D-CIQ-28 l'été n'est pas lu ; avec la trace, il l'est ; un brouillon toujours.
        from types import SimpleNamespace
        tracee = {'etude_ci': {'hypotheses': [
            {'cle': 'consommation', 'source': 'facture ; ' + etude_ci.SOURCE_ETE_LUE}]}}
        self.assertTrue(etude_ci._trace_ete(tracee['etude_ci']))
        for statut in ('envoye', 'accepte', 'refuse', 'expire'):
            for params in ({}, {'etude_ci': {'hypotheses': []}}):
                self.assertFalse(etude_ci.ete_de_la_fiche_lu(
                    SimpleNamespace(statut=statut, etude_params=params)), (statut, params))
            self.assertTrue(etude_ci.ete_de_la_fiche_lu(
                SimpleNamespace(statut=statut, etude_params=tracee)), statut)
        self.assertTrue(etude_ci.ete_de_la_fiche_lu(
            SimpleNamespace(statut='brouillon', etude_params={})))

    def test_envoye_revise_la_v_plus_1_brouillon_prend_l_ete(self):
        # Révision d'un envoyé rangé sur l'hiver : la V+1 est un nouveau
        # brouillon ⇒ elle lit l'été ; la V1 envoyée ne bouge pas.
        from apps.ventes.domain.revision import reviser_devis
        v1 = self._devis(self._lead_ci(facture_ete=Decimal('7000'), ete_differente=True),
                         statut='envoye', ref='DEV-ACAL1230-09')
        etude_ci.rafraichir_etude_ci_devis(v1)
        rangee_v1 = Devis.objects.get(pk=v1.pk).etude_params['etude_ci']
        alerte = next(a for a in rangee_v1['alertes'] if a['code'] == 'facture_ete_non_lue')
        self.assertEqual(alerte['message'], MESSAGE_FACTURE_ETE_NON_LUE)
        v2 = reviser_devis(Devis.objects.get(pk=v1.pk))
        self.assertEqual(v2.statut, 'brouillon')
        etude_ci.rafraichir_etude_ci_devis(Devis.objects.get(pk=v2.pk), force=True)
        bloc_v2 = Devis.objects.get(pk=v2.pk).etude_params['etude_ci']
        self.assertNotEqual(bloc_v2['bilan'], rangee_v1['bilan'])
        self.assertNotIn('facture_ete_non_lue', [a['code'] for a in bloc_v2['alertes']])
        self.assertEqual(Devis.objects.get(pk=v1.pk).etude_params['etude_ci'], rangee_v1)

    # (5) la commande à blanc : quels devis changeraient, rangés par statut
    def _dryrun(self, *args):
        from io import StringIO
        from django.core.management import call_command
        buf = StringIO()
        with CaptureQueriesContext(connection) as requetes:
            call_command('acal_dryrun_ete_ci', *args, stdout=buf)
        return buf.getvalue(), [q['sql'] for q in requetes.captured_queries]

    def test_dryrun_liste_par_statut_sans_montant_ni_nom_et_n_ecrit_rien(self):
        ete = dict(facture_ete=Decimal('7000'), ete_differente=True)
        # Brouillon rangé sur l'hiver, PUIS l'été saisi : changerait.
        lead = self._lead_ci()
        brouillon = self._devis(lead, ref='DEV-ACAL1230-10')
        etude_ci.rafraichir_etude_ci_devis(brouillon)
        Lead.objects.filter(pk=lead.pk).update(**ete)
        # Envoyé rangé sous la règle d'avant : listé pour information.
        envoye = self._devis(self._lead_ci(**ete), statut='envoye', ref='DEV-ACAL1230-11')
        coche = self._devis(self._lead_ci(ete_differente=True), statut='accepte',
                            ref='DEV-ACAL1230-12')
        # Brouillon rangé sous D-CIQ-28, lead sans été, devis sans étude : non listés.
        deja = self._devis(self._lead_ci(**ete), ref='DEV-ACAL1230-13')
        sans_ete = self._devis(self._lead_ci(), statut='envoye', ref='DEV-ACAL1230-14')
        for devis in (envoye, coche, deja, sans_ete):
            etude_ci.rafraichir_etude_ci_devis(devis)
        nu = self._devis(self._lead_ci(**ete), ref='DEV-ACAL1230-15')
        avant = list(Devis.objects.order_by('pk').values())
        sortie, requetes = self._dryrun('--company', str(self.co.pk))
        self.assertEqual(list(Devis.objects.order_by('pk').values()), avant)
        self.assertTrue(requetes)
        self.assertTrue(all(q.lstrip().upper().startswith('SELECT') for q in requetes), requetes)
        lignes = sortie.splitlines()
        self.assertIn('brouillon — 1 devis — changerait au prochain recalcul de l\'étude', lignes)
        self.assertIn('devis %d | société %d | %s' % (brouillon.pk, self.co.pk, MOIS_ETE), lignes)
        self.assertIn('envoye — 1 devis — ne bouge pas (règle d\'avant gardée), listé pour '
                      'information', lignes)
        self.assertIn('devis %d | société %d | %s' % (envoye.pk, self.co.pk, MOIS_ETE), lignes)
        self.assertIn('devis %d | société %d | %s' % (coche.pk, self.co.pk, ALERTE_SEULE), lignes)
        for absent in (deja, sans_ete, nu):
            self.assertNotIn('devis %d |' % absent.pk, sortie)
        self.assertIn('Sans étude rangée (non évaluables sans calcul) : brouillon 1.', lignes)
        self.assertIn('1 brouillon(s) changerai(en)t ; 2 devis émis ne bouge(nt) pas.', lignes)
        for interdit in ('7000', '5000', 'Hôtel', 'DEV-ACAL1230'):
            self.assertNotIn(interdit, sortie)
        # --company : une autre société ne voit rien de celle-ci.
        autre = Company.objects.create(slug='acal1230-autre', nom='Autre')
        sortie_autre, _r = self._dryrun('--company', str(autre.pk))
        self.assertNotIn('devis %d |' % brouillon.pk, sortie_autre)
        self.assertIn('0 brouillon(s) changerai(en)t ; 0 devis émis ne bouge(nt) pas.', sortie_autre)

    def test_dryrun_refuse_toute_requete_autre_qu_un_select(self):
        from django.core.management.base import CommandError
        appels = []
        with self.assertRaisesMessage(CommandError, 'écriture refusée'):
            _lecture_seule(lambda *a: appels.append(a), 'UPDATE ventes_devis SET statut = %s',
                           ['brouillon'], False, {})
        _lecture_seule(lambda *a: appels.append(a), ' select 1', [], False, {})
        self.assertEqual(len(appels), 1)
        with mock.patch('apps.ventes.management.commands.acal_dryrun_ete_ci.releve',
                        side_effect=lambda _c: (Devis.objects.filter(pk=0).update(statut='x'), {})):
            with self.assertRaisesMessage(CommandError, 'écriture refusée'):
                self._dryrun()

    def test_devis_envoye_sans_etude_rangee_reste_sur_l_hiver(self):
        hiver = self._devis(self._lead_ci(), statut='envoye', ref='DEV-ACAL1230-02')
        ete = self._devis(self._lead_ci(facture_ete=Decimal('7000'), ete_differente=True),
                          statut='envoye', ref='DEV-ACAL1230-03')
        for devis in (hiver, ete):
            etude_ci.rafraichir_etude_ci_devis(devis)
        bloc_hiver = Devis.objects.get(pk=hiver.pk).etude_params['etude_ci']
        bloc_ete = Devis.objects.get(pk=ete.pk).etude_params['etude_ci']
        self.assertEqual(bloc_ete['bilan'], bloc_hiver['bilan'])
        self.assertIn('facture_ete_non_lue', [a['code'] for a in bloc_ete['alertes']])

    def test_nouveau_brouillon_prend_l_ete_et_le_garde_au_recalcul(self):
        hiver = self._devis(self._lead_ci(), ref='DEV-ACAL1230-04')
        ete = self._devis(self._lead_ci(facture_ete=Decimal('7000'), ete_differente=True),
                          ref='DEV-ACAL1230-05')
        for devis in (hiver, ete):
            etude_ci.rafraichir_etude_ci_devis(devis)
        bloc_ete = Devis.objects.get(pk=ete.pk).etude_params['etude_ci']
        self.assertNotEqual(bloc_ete['bilan'],
                            Devis.objects.get(pk=hiver.pk).etude_params['etude_ci']['bilan'])
        self.assertNotIn('facture_ete_non_lue', [a['code'] for a in bloc_ete['alertes']])
        avant = self._rendu(ete)
        etude_ci.rafraichir_etude_ci_devis(Devis.objects.get(pk=ete.pk), force=True)
        self.assertEqual(Devis.objects.get(pk=ete.pk).etude_params['etude_ci']['bilan'],
                         bloc_ete['bilan'])
        self.assertEqual(self._rendu(ete), avant)


class FactureEteNonLueAcal1227(SimpleTestCase):
    """ACAL1227 — l'été déclaré n'entre pas dans la consommation C&I : DIT."""

    def test_ete_different_sur_la_feuille_d_hiver_dit_avec_facture_ete(self):
        from types import SimpleNamespace
        lead = SimpleNamespace(ete_differente=True, facture_ete=Decimal('1400'))
        alertes = alerte_facture_ete_non_lue(lead, 'facture_hiver_mad')
        dites = alertes_pour_la_commerciale({'alertes': alertes, 'hypotheses': []})
        self.assertEqual([(a['champ_lead'], a['message'], a['interne']) for a in dites],
                         [('facture_ete', "Facture d'été non prise en compte : la consommation "
                                          "répète la facture d'hiver sur 12 mois", True)])
        for lead_, feuille in ((lead, 'kwh_mensuel_declare'), (None, 'facture_hiver_mad'),
                               (SimpleNamespace(ete_differente=False, facture_ete=Decimal('1400')),
                                'facture_hiver_mad'),
                               (SimpleNamespace(ete_differente=True, facture_ete=None),
                                'facture_hiver_mad')):
            self.assertEqual(alerte_facture_ete_non_lue(lead_, feuille), [], feuille)


class EstimationPuissanceMaxLeadTests(_Base):
    """Le lead Hasnaoui (aucune consommation, 380 kVA) jusqu'à l'étude."""

    def test_lead_puissance_max_seule_etude_estimee_et_dite(self):
        lead = self._lead(type_installation='industriel', tension_raccordement='mt',
                          tension_source='facture', contrat_electricite='mt_general',
                          regime_equipes='1x8', jours_ouverture=[1, 2, 3, 4, 5, 6],
                          heure_debut=8, heure_fin=18, puissance_max_appelee_kva=Decimal('380'))
        etude = etude_ci.etudier_ci(self.co, {'mode': 'industriel'}, lead=lead)
        self.assertEqual(etude['feuille_consommation_retenue'], FEUILLE_ESTIMEE)
        self.assertEqual(etude['niveau_donnees'], 'estimation')
        self.assertIn(MOTIF_SOUS_RESERVE, etude['sous_reserve_visite']['motif'])
        self.assertNotIn('consommation_absente', [a['code'] for a in etude['alertes']])
        self.assertIn('consommation_estimee_puissance', [a['code'] for a in etude['alertes']])
        # Les feuilles du lead restent privées : jamais dans les entrées résolues.
        self.assertFalse([c for c in etude['entrees_resolues'] if 'puissance_max' in c])
        heures, _ = heures_ouverture_par_mois(
            RYTHME_HASNAOUI, annee_reference=etude_ci._aujourdhui().year - 1)
        attendu = sum(380 * 0.9 * 0.5 * h for h in heures)
        conso = sum(j['nb_jours'] * sum(j['charge_kwh'])
                    for j in etude['profil_charge']['jours_types'])
        self.assertAlmostEqual(conso, attendu, delta=1)
        refus = etude_ci.refus_devis_auto_ci(etude)
        self.assertNotEqual((refus or (None, None))[1], 'conso_mensuelle_kwh')
        # Un kWh déclaré au lead remplace l'estimation, qui n'est plus dite.
        Lead.objects.filter(pk=lead.pk).update(conso_mensuelle_kwh=Decimal('20000'))
        lead.refresh_from_db()
        etude = etude_ci.etudier_ci(self.co, {'mode': 'industriel'}, lead=lead)
        self.assertEqual(etude['feuille_consommation_retenue'], 'kwh_mensuel_declare')
        self.assertNotIn('consommation_estimee_puissance', [a['code'] for a in etude['alertes']])


class EcranEditionSurLesLignesTests(TestCase):
    """T4-X6-007 / 008 — l'aperçu de l'écran d'édition (corps ``lignes``) d'un devis C&I
    « Les deux » : une économie, un retour, une taille, un investissement par option, ceux du
    PDF. Fabriques du devis automatique à deux options (CIQ120), empruntées à l'appel
    (jamais importées au niveau du module : le chargeur rejouerait leurs tests)."""

    @staticmethod
    def _ci120():
        from apps.ventes.tests import test_ciq120_devis_auto_ci as ci
        return ci

    @classmethod
    def setUpTestData(cls):
        ci = cls._ci120()
        ci._Base.setUpTestData.__func__(cls)
        ci._semer_batterie(cls)

    def setUp(self):
        self._ci120()._Base.setUp(self)

    def _lead(self, **kw):
        return self._ci120()._Base._lead(self, **kw)

    def _devis_les_deux(self):
        ci = self._ci120()
        return ci._Base._auto(self, ci.OptionBatterieCITests._boulangerie(self))

    def _ecran(self, corps, chemin):
        """Un appel de l'écran (aperçu C&I / économie C&I) au tarif de la grille de test."""
        from apps.ventes import tarif_ci
        api = APIClient()
        api.force_authenticate(self.user)
        with mock.patch.object(tarif_ci, 'tarif_applicable', side_effect=self._ci120()._tarif_grille):
            reponse = api.post('/api/django/ventes/%s/preview/' % chemin, corps, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        return reponse.json()

    def _servi_a_l_ecran(self, devis, saisie=None):
        """Ce que l'écran d'édition sert : l'aperçu C&I sur les LIGNES du devis (+ la saisie
        tapée), puis l'économie de l'option sans batterie sur SES lignes seules, comme l'écran
        les envoie (``lignesEconomieCi`` ⇄ ``filter_lines_for_option``)."""
        from apps.ventes.utils.options import SANS_BATTERIE, filter_lines_for_option
        lignes = [{'produit': li.produit_id, 'designation': li.designation, 'quantite': str(li.quantite),
                   'prix_unitaire': str(li.prix_unitaire), 'remise': str(li.remise or 0),
                   'taux_tva': str(li.taux_tva), 'variante': li.variante or '', 'optionnelle': li.optionnelle,
                   'type_ligne': li.type_ligne} for li in devis.lignes.order_by('ordre', 'pk')]
        apercu = self._ecran(dict(saisie or {}, mode=devis.mode_installation, devis=devis.pk,
                                  lead=devis.lead_id, lignes=lignes), 'etude-ci')
        sans = [{'produit': li.produit_id, 'quantite': float(li.quantite), 'taux_tva': float(li.taux_tva),
                 'optionnelle': li.optionnelle, 'designation': li.designation,
                 'totaux': {'ht': float(li.total_ht),
                            'ttc': float(li.total_ht * (1 + li.taux_tva_effectif / 100))}}
                for li in filter_lines_for_option(
                    list(devis.lignes.select_related('produit')), SANS_BATTERIE, devis)]
        return apercu, self._ecran({'sortie_etude_ci': apercu, 'saisies': {}, 'lignes': sans}, 'economie-ci')

    def _une_valeur_par_option(self, devis, apercu, eco):
        """Ce que le PDF imprime (``build_quote_data`` : ``chiffres_cles`` de l'offre réseau,
        ``valeur_option_avec`` + ``etude_ci.option_avec``) = ce que l'écran sert."""
        from apps.ventes import tarif_ci
        from apps.ventes.models import Devis
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.quote_engine.ci.mentions import valeur_option_avec
        from apps.ventes.quote_engine.ci.synthese import chiffres_cles, synthese_ci
        with mock.patch.object(tarif_ci, 'tarif_applicable', side_effect=self._ci120()._tarif_grille):
            data = build_quote_data(Devis.objects.get(pk=devis.pk))
        cles, avec_imprime = chiffres_cles(synthese_ci(data)), valeur_option_avec(data)
        avec_range, avec = data['etude']['etude_ci']['option_avec'], apercu['option_avec']
        self.assertEqual(
            {'kwc': avec['kwc'], 'economie': avec['economie_annuelle_mad'], 'retour': avec['retour_simple_ans'],
             'investissement': avec['cout_vente_ht']},
            {'kwc': avec_range['kwc'], 'economie': avec_imprime['economie_annuelle_mad'],
             'retour': avec_imprime['retour_simple_ans'], 'investissement': avec_range['cout_vente_ht']})
        # T4-X6-007 — le retour au dixième SERVI à l'écran est celui du PDF (même fonction).
        self.assertEqual((eco['economie_annee1']['total_mad'], eco['indicateurs']['retour_dixieme_ans']),
                         (cles['economie_annuelle_mad'], cles['payback_ans']))

    def test_x6_008_ecran_sur_les_lignes_egal_au_pdf(self):
        """Mutant « aperçu du moteur libre » : la taille, la batterie et le prix du moteur."""
        devis = self._devis_les_deux()
        apercu, eco = self._servi_a_l_ecran(devis)
        self._une_valeur_par_option(devis, apercu, eco)

    def test_x6_008_consommation_tapee_decrit_le_systeme_des_lignes(self):
        """Douze mois tapés : le système que les LIGNES vendent (même taille par option, même
        banque), jamais l'optimum du moteur pour cette consommation."""
        devis = self._devis_les_deux()
        range_ = devis.etude_params['etude_ci']
        consommation = {'kwh_mensuels': [15000] + [12000] * 11}
        apercu, _eco = self._servi_a_l_ecran(devis, {'consommation': consommation})
        self.assertEqual(apercu['taille']['raison_arret'], 'taille_explicite')
        systeme = (lambda e: (e['taille']['retenue_kwc'], e['option_avec']['kwc'],
                              e['option_avec']['batterie']['nom'], e['option_avec']['batterie']['quantite']))
        self.assertEqual(systeme(apercu), systeme(range_))
        self.assertEqual(apercu['entrees_resolues']['kwh_mensuels']['valeur'], consommation['kwh_mensuels'])

    def test_x6_009_factures_tapees_passent_devant_les_kwh_ranges(self):
        """T4-X6-009 — 12 mois en kWh ENREGISTRÉS sur le devis, puis 12 factures en MAD tapées
        (l'écran envoie le bloc ``consommation`` entier, kWh vides : celui que l'enregistrement
        rangera) : l'aperçu retient les factures, jamais les kWh rangés « origine devis »."""
        from apps.ventes import tarif_ci
        from apps.ventes.models import Devis
        devis = self._devis_les_deux()
        api = APIClient()
        api.force_authenticate(self.user)
        with mock.patch.object(tarif_ci, 'tarif_applicable', side_effect=self._ci120()._tarif_grille):
            reponse = api.patch('/api/django/ventes/devis/%d/etude-params/' % devis.pk,
                                {'consommation': {'kwh_mensuels': [2600] + [2000] * 11}}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        Lead.objects.filter(pk=devis.lead_id).update(conso_mensuelle_kwh=None)
        devis = Devis.objects.get(pk=devis.pk)
        factures = [{'mois': '2025-%02d' % m, 'montant_ttc': 4200 if m == 7 else 3000, 'kwh': None}
                    for m in range(1, 13)]
        consommation = {'kwh_mensuels': None, 'kwh_annuel': None, 'factures_mad': factures, 'registres_mt': None}
        apercu, _eco = self._servi_a_l_ecran(devis, {'consommation': consommation})
        self.assertEqual(apercu['feuille_consommation_retenue'], 'factures_mad')
        self.assertIsNone((apercu['entrees_resolues'].get('kwh_mensuels') or {}).get('valeur'))

    def test_acal1213_apercu_d_un_devis_existant_sous_ses_regles(self):
        """ACAL1213 — un devis industriel rangé sous les règles d'origine (niveau 2) : l'écran
        envoie ``devis`` avec ses lignes ; l'aperçu sert le retour que l'API et le PDF servent
        pour CE devis, jamais celui des règles courantes (4 contre 3,6 avant)."""
        from apps.ventes import tarif_ci
        from apps.ventes.domain.regles_calcul import REGLES_CORRIGEES
        from apps.ventes.economie_ci import economie_ci_pour_devis
        from apps.ventes.models import Devis
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.quote_engine.ci.synthese import chiffres_cles, synthese_ci
        lead = self._lead(conso_mensuelle_kwh=Decimal('6000'), type_installation='industriel',
                          categorie_commerciale=None, jours_ouverture=list(range(1, 8)), heure_debut=7,
                          heure_fin=21, surface_toiture_m2=Decimal('200'))
        devis = self._ci120()._Base._auto(self, lead)
        Devis.objects.filter(pk=devis.pk).update(regles_calcul=REGLES_CORRIGEES, statut='envoye')
        devis = Devis.objects.get(pk=devis.pk)
        apercu, _eco = self._servi_a_l_ecran(devis)
        lignes = [{'produit': li.produit_id, 'quantite': float(li.quantite), 'taux_tva': float(li.taux_tva),
                   'optionnelle': li.optionnelle,
                   'totaux': {'ht': float(li.total_ht), 'ttc': float(li.total_ht * (1 + li.taux_tva / 100))}}
                  for li in devis.lignes.all()]
        eco = self._ecran({'sortie_etude_ci': apercu, 'saisies': {}, 'lignes': lignes,
                           'remise_globale': 0, 'devis': devis.pk}, 'economie-ci')
        with mock.patch.object(tarif_ci, 'tarif_applicable', side_effect=self._ci120()._tarif_grille):
            servi = economie_ci_pour_devis(devis, devis.company)['indicateurs']['retour_dixieme_ans']
            imprime = chiffres_cles(synthese_ci(build_quote_data(devis)))['payback_ans']
        self.assertEqual((eco['indicateurs']['retour_dixieme_ans'], servi), (imprime, imprime))


class ModuleRetenuPanneauParDefautTests(SimpleTestCase):
    """D-ACAL-169 — le module de l'étude C&I : le panneau par défaut d'abord s'il passe
    l'acceptation du moteur (Pmax publiée ET prix), sinon la règle d'aujourd'hui (Pmax publiée,
    tarifé, plus haute Pmax, plus petit id) et la phrase dans les alertes. Sans fiche lue
    (base) : fiches et chaînes simulées."""

    SPECS = {1: {'pmax_wc': 720}, 42: {'pmax_wc': 715}, 5: {}}

    def _objets(self, prix_defaut='1500'):
        from types import SimpleNamespace

        def produit(pk, nom, prix):
            return SimpleNamespace(pk=pk, id=pk, nom=nom, prix_vente=Decimal(prix) if prix else None,
                                   role_devis='panneau', tva=None, paliers_prix_vente=[])
        return {1: produit(1, 'Panneau 720W', '1600'), 42: produit(42, 'Panneau Longi 715W', prix_defaut),
                5: produit(5, 'Panneau 600W', '900')}

    def _module(self, panneau_defaut, objets=None):
        from apps.ventes.domain.etude_ci_module import module_ci_retenu
        alertes = []
        with mock.patch('apps.stock.selectors.specs_for_produit', side_effect=lambda p: self.SPECS[p.pk]), \
                mock.patch('apps.calepinage.services.chaines.specs_module', return_value=(None, [])):
            module, _spec = module_ci_retenu(objets or self._objets(), panneau_defaut=panneau_defaut,
                                             alertes=alertes)
        return module, alertes

    def _auto(self, produit_id=42):
        from apps.ventes.domain.panneau_defaut import PanneauAuto
        return PanneauAuto(produit_id=produit_id, watt=715, nom='Panneau Longi 715W', source='designe')

    def test_sans_defaut_la_plus_haute_pmax_et_rien_n_est_dit(self):
        module, alertes = self._module(None)
        self.assertEqual((module['produit'], alertes), (1, []))

    def test_le_defaut_accepte_passe_devant(self):
        module, alertes = self._module(self._auto())
        self.assertEqual((module['produit'], module['pmax_wc'], alertes), (42, 715.0, []))

    def test_le_defaut_sans_prix_ou_sans_pmax_regle_d_aujourd_hui_dite(self):
        for objets, auto in ((self._objets(prix_defaut=None), self._auto()), (None, self._auto(produit_id=5))):
            with self.subTest(auto=auto.produit_id):
                module, alertes = self._module(auto, objets)
                self.assertEqual(module['produit'], 1)
                self.assertEqual([a['code'] for a in alertes], ['panneau_par_defaut'])
                self.assertIn("l'étude C&I", alertes[0]['message'])
