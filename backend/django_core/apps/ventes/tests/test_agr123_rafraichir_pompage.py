# -*- coding: utf-8 -*-
"""AGR123 — le rafraîchisseur d'étude pompage : l'étude suit la pompe
FACTURÉE, à chaque écriture de ligne et à chaque copie.

Sonde C1-03 : un CV 6 saisi donnait une ligne « Pompe 7,5 CV » mais l'étude
gardait ``pompe_cv=6``, ``pompe_kw=4,41`` et un champ 1,16× la pompe réelle.

Réseau : PVGIS et TMY simulés (``profils_horaires_site`` /
``temperatures_du_site`` patchés) — aucun test ne touche le réseau.

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \\
        -Modules "apps.ventes.tests.test_agr123_rafraichir_pompage"
"""
import json
from decimal import Decimal
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from apps.parametres.models import CompanyProfile
from apps.stock.models import FicheTechnique, Produit
from apps.ventes.domain import etude_schema, pompage
from apps.ventes.domain.etudes import rafraichir_etudes_du_devis
from apps.ventes.models import Devis, LigneDevis
from apps.ventes.tests._quote_engine_common import make_client
from authentication.models import Company

User = get_user_model()

_JOUR = ([0] * 6 + [100, 300, 500, 700, 850, 950, 1000, 950, 850, 700, 500,
                    300, 100] + [0] * 5)
PROFILS = [[g * (0.7 + 0.05 * i) for g in _JOUR] for i in range(12)]
COURBE = {'debits_m3h': [0, 12, 24, 30, 36, 39],
          'hmt_m': [91, 85, 70, 60, 43, 34]}

ENTREES = {
    'mode_pompe': 'neuve', 'type_pompe': 'immergee', 'alim': 'tri',
    'besoin': {'mode': 'volume_declare', 'volume_m3_jour': 135},
    'hmt_entrees': {'saisie_m': 60},
    'localisation': {'ville': 'Taroudant', 'lat': 30.47, 'lon': -8.88},
}
#: L'étude PÉRIMÉE de la sonde C1-03 (pompe 6 CV saisie à l'écran).
PERIMEE = {'pompe_cv': 6, 'pompe_kw': 4.41, 'champ_kwc': 6.39}


class _Base(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.co = Company.objects.get_or_create(
            slug='agr123-co', defaults={'nom': 'AGR123 Co'})[0]
        profil, _ = CompanyProfile.objects.get_or_create(company=cls.co)
        CompanyProfile.objects.filter(pk=profil.pk).update(
            agricole_pump_hours=Decimal('7'))
        cls.pompe = cls._produit(
            'Pompe immergée OSP 30/8 7,5 CV 380V', role_pompage='pompe',
            type_pompe='immergee', alimentation='tri',
            pompe_kw=Decimal('5.5'), pompe_cv=Decimal('7.5'), tension_v=380,
            courbe_pompe=COURBE)
        cls.variateur = cls._produit(
            'VARIATEUR VEICHI SI23 5.5KW 380V',
            role_pompage='variateur_pompage', alimentation='tri',
            pompe_kw=Decimal('5.5'), tension_v=380)
        FicheTechnique.objects.create(
            company=cls.co, produit=cls.variateur,
            type_fiche='variateur_pompage', ond_mppt_v_min=Decimal('250'),
            ond_mppt_v_max=Decimal('750'), ond_v_max_abs=Decimal('800'),
            ond_i_max_mppt_a=Decimal('20'), ond_phases=3,
            var_v_sortie_v=Decimal('380'))
        cls.panneau = cls._produit('Panneau 710W')
        FicheTechnique.objects.create(
            company=cls.co, produit=cls.panneau, type_fiche='module',
            pmax_wc=Decimal('710'), vmp_v=Decimal('40'), voc_v=Decimal('48'),
            isc_a=Decimal('18'), imp_a=Decimal('17'))
        cls.client_obj = make_client(cls.co)

    @classmethod
    def _produit(cls, nom, **kw):
        kw.setdefault('prix_vente', Decimal('1000'))
        kw.setdefault('prix_achat', Decimal('600'))
        return Produit.objects.create(company=cls.co, nom=nom, **kw)

    def setUp(self):
        self.user = User.objects.create_user(
            username='agr123_user', password='x', role_legacy='responsable',
            company=self.co)
        for cible, valeur in (('profils_horaires_site', PROFILS),
                              ('temperatures_du_site', None)):
            patcher = mock.patch.object(pompage, cible, return_value=valeur)
            patcher.start()
            self.addCleanup(patcher.stop)

    def devis(self, *, mode='agricole', etude=None, panneaux=10,
              reference='DEV-AGR123-0010'):
        devis = Devis.objects.create(
            company=self.co, reference=reference, client=self.client_obj,
            statut='brouillon', taux_tva=Decimal('20.00'),
            remise_globale=Decimal('0'), created_by=self.user,
            mode_installation=mode,
            etude_params=dict(ENTREES, **PERIMEE) if etude is None else etude)
        for ordre, (produit, qte) in enumerate((
                (self.pompe, 1), (self.variateur, 1),
                (self.panneau, panneaux))):
            LigneDevis.objects.create(
                devis=devis, produit=produit, designation=produit.nom,
                quantite=Decimal(qte), prix_unitaire=Decimal('1000'),
                remise=Decimal('0'), ordre=ordre)
        return devis


class EtudeSuitLaPompeFactureeTests(_Base):

    def test_etude_deja_calculee_relue_jamais_recalculee(self):
        """AGQ24 (C-AGQ-023) — une étude passée au rafraîchisseur (devis
        automatique) est RELUE : aucun second appel au moteur."""
        devis = self.devis()
        sortie = pompage.etudier_pompage(self.co, dict(ENTREES), devis=devis)
        with mock.patch.object(pompage, 'etudier_pompage') as espion:
            derivees = pompage.rafraichir_etude_pompage_devis(
                devis, sortie=sortie)
        espion.assert_not_called()
        self.assertEqual(derivees['pompe_kw'], 5.5)

    def test_cv_de_plaque_servi_jamais_le_cv_derive(self):
        """AGQ29 (C-AGQ-027) — OSP 30/8 : plaque 10 CV / 7,5 kW ⇒ l'étude
        sert 10 CV, jamais 7,5 ÷ 0,7355 = 10,2."""
        Produit.objects.filter(pk=self.pompe.pk).update(
            pompe_kw=Decimal('7.5'), pompe_cv=Decimal('10'))
        devis = self.devis()
        pompage.rafraichir_etude_pompage_devis(devis)
        devis.refresh_from_db()
        self.assertEqual(devis.etude_params['pompe_kw'], 7.5)
        self.assertEqual(devis.etude_params['pompe_cv'], 10)

    def test_la_pompe_facturee_remplace_l_etude_perimee(self):
        """ROUGE AVANT : l'étude gardait 6 CV / 4,41 kW / 6,39 kWc."""
        devis = self.devis()
        pompage.rafraichir_etude_pompage_devis(devis)
        devis.refresh_from_db()
        etude = devis.etude_params
        self.assertEqual(etude['pompe_kw'], 5.5)
        self.assertEqual(etude['pompe_cv'], 7.5)
        self.assertEqual(etude['champ_kwc'], 7.1)
        self.assertEqual(etude['champ']['nb_panneaux'], 10)
        self.assertEqual(etude['champ']['ratio'], round(7.1 / 5.5, 2))
        self.assertEqual(etude['hmt_m'], 60)
        self.assertEqual(etude['debit_hmt_m3h'], 30.0)
        # Les ENTRÉES ne sont jamais réécrites.
        for cle, valeur in ENTREES.items():
            self.assertEqual(etude[cle], valeur)

    def test_c_est_la_cinquieme_etude_de_l_orchestrateur(self):
        devis = self.devis()
        resultat = rafraichir_etudes_du_devis(devis)
        self.assertIn('etude_pompage', resultat)
        devis.refresh_from_db()
        self.assertEqual(devis.etude_params['pompe_kw'], 5.5)

    def test_second_appel_sans_changement_zero_ecriture(self):
        devis = self.devis()
        pompage.rafraichir_etude_pompage_devis(devis)
        devis.refresh_from_db()
        avant = (dict(devis.etude_params), devis.updated_at)
        with mock.patch.object(etude_schema, 'ecrire') as ecrire, \
                mock.patch.object(pompage, 'etudier_pompage') as moteur:
            pompage.rafraichir_etude_pompage_devis(devis)
        ecrire.assert_not_called()
        moteur.assert_not_called()
        devis.refresh_from_db()
        self.assertEqual((devis.etude_params, devis.updated_at), avant)

    def test_ligne_pompe_supprimee_derivees_omises(self):
        devis = self.devis()
        pompage.rafraichir_etude_pompage_devis(devis)
        devis.lignes.filter(produit=self.pompe).delete()
        devis.refresh_from_db()
        pompage.rafraichir_etude_pompage_devis(devis)
        devis.refresh_from_db()
        etude = devis.etude_params
        for cle in ('pompe_kw', 'pompe_cv', 'debit_hmt_m3h', 'm3_jour',
                    'heures_pompage', 'champ_kwc', 'production'):
            with self.subTest(cle=cle):
                self.assertNotIn(cle, etude)

    def test_statut_et_lignes_intouches(self):
        devis = self.devis()
        lignes = list(devis.lignes.values_list('id', 'quantite',
                                               'prix_unitaire'))
        pompage.rafraichir_etude_pompage_devis(devis)
        devis.refresh_from_db()
        self.assertEqual(devis.statut, 'brouillon')
        self.assertEqual(list(devis.lignes.values_list(
            'id', 'quantite', 'prix_unitaire')), lignes)


class LigneDevisViewSetTests(_Base):

    def test_modifier_une_ligne_fait_suivre_l_etude(self):
        devis = self.devis()
        pompage.rafraichir_etude_pompage_devis(devis)
        api = APIClient()
        api.force_authenticate(user=self.user)
        ligne = devis.lignes.get(produit=self.panneau)
        rep = api.patch('/api/django/ventes/devis-lignes/%s/' % ligne.id,
                        {'quantite': '12'}, format='json')
        self.assertEqual(rep.status_code, 200, rep.content[:400])
        devis.refresh_from_db()
        self.assertEqual(devis.etude_params['champ_kwc'], 8.52)
        self.assertEqual(devis.etude_params['champ']['nb_panneaux'], 12)


class AutreMarcheInchangeTests(_Base):

    def test_devis_residentiel_strictement_inchange(self):
        etude = {'scenario': 'Sans batterie', 'pompe_kw': 4.41}
        devis = self.devis(mode='residentiel', etude=dict(etude),
                           reference='DEV-AGR123-0020')
        avant = devis.updated_at
        with mock.patch.object(pompage, 'etudier_pompage') as moteur:
            self.assertIsNone(pompage.rafraichir_etude_pompage_devis(devis))
        moteur.assert_not_called()
        devis.refresh_from_db()
        self.assertEqual(devis.etude_params, etude)
        self.assertEqual(devis.updated_at, avant)


class ArticlesMultiplesTests(_Base):
    """AGM7 — plusieurs pompes, variateurs ou modèles de panneaux : l'étude ne
    mélange plus (premier modèle × quantité totale), elle omet et le dit."""

    DERIVEES_CHAMP = ('champ_kwc', 'champ', 'm3_jour', 'production',
                      'heures_pompage')

    def _ligne(self, devis, produit, quantite, ordre):
        return LigneDevis.objects.create(
            devis=devis, produit=produit, designation=produit.nom,
            quantite=Decimal(quantite), prix_unitaire=Decimal('1000'),
            remise=Decimal('0'), ordre=ordre)

    def _rafraichi(self, devis):
        pompage.rafraichir_etude_pompage_devis(devis, force=True)
        devis.refresh_from_db()
        return devis.etude_params

    def _codes(self, etude):
        return [a['code'] for a in etude.get('alertes_pompage') or ()]

    def test_deux_modeles_de_panneaux_champ_omis_et_dit(self):
        devis = self.devis()
        self.assertEqual(self._rafraichi(devis)['champ_kwc'], 7.1)
        autre = self._produit('Panneau 600W')
        FicheTechnique.objects.create(
            company=self.co, produit=autre, type_fiche='module',
            pmax_wc=Decimal('600'), vmp_v=Decimal('40'), voc_v=Decimal('48'),
            isc_a=Decimal('18'), imp_a=Decimal('17'))
        self._ligne(devis, autre, 4, 10)
        etude = self._rafraichi(devis)
        self.assertIn('panneaux_modeles_multiples', self._codes(etude))
        for cle in self.DERIVEES_CHAMP:
            with self.subTest(cle=cle):
                self.assertNotIn(cle, etude)
        # La pompe, elle, reste décrite.
        self.assertEqual(etude['pompe_kw'], 5.5)

    def test_deux_lignes_du_meme_panneau_restent_additionnees(self):
        devis = self.devis(panneaux=6)
        self._ligne(devis, self.panneau, 4, 10)
        etude = self._rafraichi(devis)
        self.assertNotIn('panneaux_modeles_multiples', self._codes(etude))
        self.assertEqual(etude['champ']['nb_panneaux'], 10)
        self.assertEqual(etude['champ_kwc'], 7.1)

    def test_deux_lignes_pompe_pompe_et_production_omises(self):
        devis = self.devis()
        self.assertEqual(self._rafraichi(devis)['pompe_kw'], 5.5)
        self._ligne(devis, self.pompe, 1, 10)
        etude = self._rafraichi(devis)
        self.assertIn('pompes_multiples', self._codes(etude))
        for cle in ('pompe_kw', 'pompe_cv', 'debit_hmt_m3h') \
                + self.DERIVEES_CHAMP:
            with self.subTest(cle=cle):
                self.assertNotIn(cle, etude)

    def test_pompe_quantite_deux_pompe_et_production_omises(self):
        devis = self.devis()
        self._rafraichi(devis)
        devis.lignes.filter(produit=self.pompe).update(quantite=Decimal(2))
        etude = self._rafraichi(devis)
        self.assertIn('pompes_multiples', self._codes(etude))
        self.assertNotIn('pompe_kw', etude)
        self.assertNotIn('m3_jour', etude)

    def test_deux_variateurs_alerte_et_chaines_non_evaluees(self):
        devis = self.devis()
        self._ligne(devis, self.variateur, 1, 10)
        etude = self._rafraichi(devis)
        self.assertIn('variateurs_multiples', self._codes(etude))
        self.assertFalse(etude['champ']['chaines']['verifiable'])
        self.assertEqual(etude['champ']['chaines']['motif'],
                         'plusieurs variateurs facturés')


_CONTRAT_POSE = json.loads(
    (Path(__file__).resolve().parents[2] / 'calepinage' / 'contract_samples'
     / 'calepinage_productible_pose.json').read_text(encoding='utf-8'))


class PlanPosePompageTests(SimpleTestCase):
    """ACAL1199 — le plan des panneaux d'un devis agricole (doublures, contrat
    ACAL996). Mutant : relire le vivant d'un envoyé ⇒ ``assert_not_called``
    rouge."""

    def _devis(self, **champs):
        return SimpleNamespace(**dict(dict(
            pk=7, company=None, regles_calcul=15, statut='brouillon',
            mode_installation='agricole', etude_params={}), **champs))

    def _diag(self, devis, servi=None, kwc=71.0):
        from apps.ventes.domain.pompage_pose import diagnostic_plan_pose_pompage
        servi = _CONTRAT_POSE['exemple'] if servi is None else servi
        with mock.patch('apps.calepinage.selectors_devis.productible_pose_servi',
                        return_value=servi) as lu:
            return diagnostic_plan_pose_pompage(devis, kwc=kwc), lu

    def test_brouillon_niveau_15_frais_rend_ses_pans(self):
        (plan, motif), lu = self._diag(self._devis())
        self.assertEqual(motif, '')
        self.assertEqual(plan['source'], 'pose_calepinage')
        self.assertEqual([(p['pan'], p['azimut_deg']) for p in plan['pans']],
                         [('PAN-E', 90.0), ('PAN-O', 270.0)])
        self.assertEqual(set(plan['pans'][0]),
                         {'pan', 'kwc', 'inclinaison_deg', 'azimut_deg'})
        self.assertEqual(lu.call_args.kwargs['tolerance_kwc_ratio'], 0.02)

    def test_perime_none_et_motif_servi(self):
        (plan, motif), _lu = self._diag(self._devis(),
                                        servi=_CONTRAT_POSE['exemple_perime'])
        self.assertIsNone(plan)
        self.assertEqual(motif, _CONTRAT_POSE['exemple_perime']['motif'])

    def test_envoye_relit_le_plan_range(self):
        range_ = {'source': 'pose_calepinage', 'pans': [
            {'pan': 'A', 'kwc': 3.0, 'inclinaison_deg': 10.0, 'azimut_deg': 180.0}]}
        devis = self._devis(statut='envoye',
                            etude_params={'pvgis_fige': {'plan': range_}})
        (plan, _m), lu = self._diag(devis)
        self.assertEqual(plan, range_)
        lu.assert_not_called()
        (plan, _m), _lu = self._diag(self._devis(statut='envoye'))
        self.assertIsNone(plan)

    def test_autres_cas_none_et_motif(self):
        for devis, attendu in (
                (self._devis(regles_calcul=14), 'règles d’avant le 21/11'),
                (self._devis(mode_installation='residentiel'), 'marché non agricole')):
            (plan, motif), lu = self._diag(devis)
            self.assertEqual((plan, motif), (None, attendu))
            lu.assert_not_called()
        (plan, motif), _lu = self._diag(self._devis(), kwc=80.0)
        self.assertEqual((plan, motif),
                         (None, 'lignes du devis différentes du calepinage'))
        sans_azimut = dict(_CONTRAT_POSE['exemple'], pans=[
            {'pan': 'X', 'kwc': 71.0, 'inclinaison_deg': 15.0, 'azimut_deg': None}])
        self.assertIsNone(self._diag(self._devis(), servi=sans_azimut)[0][0])
        with mock.patch('apps.calepinage.selectors_devis.productible_pose_servi',
                        return_value=None):
            from apps.ventes.domain.pompage_pose import plan_pose_pompage
            self.assertIsNone(plan_pose_pompage(self._devis(), kwc=71.0))


class PlanDuCalculTests(SimpleTestCase):
    """ACAL1201 — le plan publié par le calcul d'eau (forme ACAL1198)."""

    PLAN = {'source': 'pose_calepinage', 'pans': [
        {'pan': 'E', 'kwc': 3.55, 'inclinaison_deg': 15.0, 'azimut_deg': 90.0}]}

    def _plan(self, *, mode='neuve', diag=None, pose=PROFILS, site=PROFILS):
        from apps.ventes.domain import pompage_pose as pp
        with mock.patch.object(pp, 'diagnostic_plan_pose_pompage',
                               return_value=diag or (self.PLAN, '')), \
                mock.patch.object(pp, 'profils_horaires_pose', return_value=pose):
            return pp.plan_du_calcul(SimpleNamespace(pk=1), facture=None,
                                     mode_pompe=mode, profils_site=site,
                                     coordonnees={'lat': 30.47, 'lon': -8.88})

    def test_pose_servie(self):
        plan, profils = self._plan()
        self.assertEqual(plan, {'source': 'pose_calepinage',
                                'pans': self.PLAN['pans'],
                                'plan_reference': None, 'motif': None})
        self.assertIs(profils, PROFILS)

    def test_site_et_repli_avec_motif(self):
        from apps.parametres.pvgis_profils import PVGIS_ANGLE_DEG, PVGIS_ASPECT_DEG
        plan, profils = self._plan(mode='existante')
        self.assertEqual((plan['source'], plan['motif'], profils),
                         ('site_reference', 'pompe existante : débit déclaré', None))
        self.assertEqual(plan['plan_reference'],
                         {'inclinaison_deg': PVGIS_ANGLE_DEG,
                          'aspect_deg': PVGIS_ASPECT_DEG})
        plan, _p = self._plan(diag=(None, 'règles d’avant le 21/11'))
        self.assertEqual(plan['motif'], 'règles d’avant le 21/11')
        plan, _p = self._plan(pose=None)
        self.assertEqual(plan['motif'],
                         'ensoleillement indisponible au plan des panneaux')
        plan, profils = self._plan(site=None)
        self.assertEqual((plan['source'], profils), ('repli', None))


class PoseReellePompageTests(_Base):
    """ACAL1201 — le m³/jour d'un brouillon agricole de NIVEAU 15 suit le
    plan servi par le calepinage ; l'envoyé garde le sien ; ≤ 14 à l'octet.
    Mutants : profils de la pose passés à ``_besoin`` ⇒ besoin différent ⇒
    rouge ; plan vivant relu sur un envoyé ⇒ ``assert_not_called`` rouge."""

    #: Profils de la pose : 30 % d'irradiance de plus que ceux du site.
    POSE = [[g * 1.3 for g in jour] for jour in PROFILS]

    def _servi(self, azimut=90.0):
        return dict(_CONTRAT_POSE['exemple'], kwc_simule=7.1, pans=[
            {'pan': 'E', 'kwc': 7.1, 'inclinaison_deg': 15.0,
             'azimut_deg': azimut, 'specific_yield_kwh_kwc': 1400.0}])

    def _rafraichir(self, devis, servi):
        with mock.patch('apps.calepinage.selectors_devis.productible_pose_servi',
                        return_value=servi) as lu, \
                mock.patch('apps.ventes.domain.pompage_pose.profils_horaires_pose',
                           return_value=self.POSE):
            pompage.rafraichir_etude_pompage_devis(devis)
        devis.refresh_from_db()
        return devis.etude_params, lu

    def _devis(self, niveau, reference):
        devis = self.devis(reference=reference)
        Devis.objects.filter(pk=devis.pk).update(regles_calcul=niveau)
        devis.refresh_from_db()
        return devis

    def test_niveau_15_m3_jour_de_la_pose_besoin_inchange(self):
        site, _lu = self._rafraichir(self._devis(14, 'DEV-AGR123-1514'),
                                     self._servi())
        pose, _lu = self._rafraichir(self._devis(15, 'DEV-AGR123-1515'),
                                     self._servi())
        self.assertGreater(pose['m3_jour'], site['m3_jour'])
        self.assertEqual(pose['besoin_mensuel'], site['besoin_mensuel'])
        plan = pose['production']['plan_irradiation']
        self.assertEqual((plan['source'], plan['plan_reference'], plan['motif']),
                         ('pose_calepinage', None, None))
        self.assertEqual(pose['production']['source_irradiation'], 'pvgis')
        self.assertEqual(pose['pvgis_fige']['plan']['pans'][0]['azimut_deg'], 90.0)
        # Niveau 14 : ni plan publié aux dérivées, ni plan figé.
        self.assertNotIn('plan_irradiation', site['production'])
        self.assertNotIn('plan', site['pvgis_fige'] or {})

    def test_acal1201_besoin_et_conceptions_gardent_les_profils_du_site(self):
        """ACAL1201 : `_besoin` et les deux `_conception` reçoivent les profils du site, jamais ceux de la pose."""
        # Profils de la pose de FORME différente (décalés de 3 h) : l'invariance
        # des heures de pic par un facteur ne peut pas masquer un mélange.
        pose = [jour[3:] + jour[:3] for jour in PROFILS]
        self.assertNotEqual(pose, PROFILS)
        devis = self._devis(15, 'DEV-AGR123-1518')
        with mock.patch('apps.calepinage.selectors_devis.productible_pose_servi',
                        return_value=self._servi()), \
                mock.patch('apps.ventes.domain.pompage_pose.profils_horaires_pose',
                           return_value=pose), \
                mock.patch.object(pompage, '_besoin', wraps=pompage._besoin) as besoin, \
                mock.patch.object(pompage, '_conception', wraps=pompage._conception) as conception:
            pompage.rafraichir_etude_pompage_devis(devis)
        devis.refresh_from_db()
        plan = devis.etude_params['production']['plan_irradiation']
        self.assertEqual(plan['source'], 'pose_calepinage')   # la pose a bien été servie
        self.assertTrue(besoin.call_args_list)
        self.assertGreaterEqual(len(conception.call_args_list), 2)
        for appel in besoin.call_args_list + conception.call_args_list:
            self.assertEqual(appel.kwargs['profils'], PROFILS)

    def test_envoye_garde_son_m3_jour_apres_re_simulation(self):
        devis = self._devis(15, 'DEV-AGR123-1516')
        avant, _lu = self._rafraichir(devis, self._servi())
        Devis.objects.filter(pk=devis.pk).update(statut='envoye')
        devis.refresh_from_db()
        with mock.patch('apps.calepinage.selectors_devis.productible_pose_servi',
                        return_value=self._servi(azimut=270.0)) as vivant, \
                mock.patch('apps.ventes.domain.pompage_pose.profils_horaires_pose',
                           return_value=self.POSE):
            pompage.rafraichir_etude_pompage_devis(devis, force=True)
        vivant.assert_not_called()
        devis.refresh_from_db()
        self.assertEqual(devis.etude_params['m3_jour'], avant['m3_jour'])
        self.assertEqual(devis.etude_params['pvgis_fige']['plan'],
                         avant['pvgis_fige']['plan'])

    def test_niveau_14_derivees_et_empreinte_identiques(self):
        devis = self._devis(14, 'DEV-AGR123-1517')
        etude, lu = self._rafraichir(devis, self._servi())
        lu.assert_not_called()
        facture = pompage.facture_du_devis(devis, pompage.lire_catalogue(self.co))
        self.assertEqual(pompage._empreinte(etude, facture, None),
                         pompage._empreinte(etude, facture, None, None))
        self.assertNotIn('plan_irradiation', etude['production'])

    @staticmethod
    def _toiture(*pans):
        return {'pans': [{'nb_panneaux': nb, 'inclinaison_deg': pente, 'azimut_deg': azimut}
                         for nb, pente, azimut in pans]}

    def _dessine(self, devis, *pans):
        """Range les pans dessinés au devis et le rafraîchit : aucune simulation, PVGIS simulé par pan."""
        Devis.objects.filter(pk=devis.pk).update(
            etude_params=dict(devis.etude_params, toiture=self._toiture(*pans)))
        devis.refresh_from_db()
        with self._pvgis():
            pompage.rafraichir_etude_pompage_devis(devis)
        devis.refresh_from_db()
        return devis.etude_params

    @staticmethod
    def _pvgis():
        def profils(_lat, _lon, pan):  # moins d'eau quand la pente s'éloigne de 20° ou l'orientation du sud
            part = 1 - abs(pan['inclinaison_deg'] - 20) / 100 - abs(pan['azimut_deg'] - 180) / 1000
            return [[g * part for g in jour] for jour in PROFILS]
        return mock.patch('apps.ventes.domain.pompage_pose._profils_du_pan', side_effect=profils)

    def test_d_acal_386_le_brouillon_suit_ses_pans_dessines(self):
        """Lot 90, D-ACAL-386 — deux inclinaisons, deux m³/jour ; sans pans (ou au plan de référence) le site."""
        from apps.ventes.selectors_calepinage import production_annoncee_du_devis
        devis = self._devis(15, 'DEV-AGR123-1520')
        pompage.rafraichir_etude_pompage_devis(devis)
        devis.refresh_from_db()
        site = devis.etude_params
        self.assertEqual(site['production']['plan_irradiation']['source'], 'site_reference')
        a_35 = self._dessine(devis, (10, 35.0, 180.0))
        plan = a_35['production']['plan_irradiation']
        self.assertEqual((plan['source'], plan['estimee'], plan['plan_reference']), ('pose_calepinage', True, None))
        self.assertEqual([(p['inclinaison_deg'], p['azimut_deg'], p['kwc']) for p in plan['pans']],
                         [(35.0, 180.0, 7.1)])
        self.assertIs(production_annoncee_du_devis(devis.pk, self.co)['servie'], False)  # estimée, pas simulée
        a_45 = self._dessine(devis, (10, 45.0, 180.0))
        self.assertGreater(site['m3_jour'], a_35['m3_jour'])
        self.assertGreater(a_35['m3_jour'], a_45['m3_jour'])
        self.assertEqual(a_45['besoin_mensuel'], site['besoin_mensuel'])
        est_ouest = self._dessine(devis, (5, 20.0, 90.0), (5, 20.0, 270.0))['production']['plan_irradiation']['pans']
        self.assertEqual([(p['azimut_deg'], p['part'], p['kwc']) for p in est_ouest],
                         [(90.0, 0.5, 3.55), (270.0, 0.5, 3.55)])
        self.assertEqual(self._dessine(devis, (10, 20.0, 180.0))['m3_jour'], site['m3_jour'])

    def _avec_fiche(self, reference, pente):
        """Un brouillon de pompage dont la fiche du lead porte ``pente``."""
        from apps.crm.models import Lead
        lead = Lead.objects.create(company=self.co, nom='Forage deux pentes', inclinaison_deg=pente)
        devis = self._devis(15, reference)
        Devis.objects.filter(pk=devis.pk).update(lead=lead)
        devis.refresh_from_db()
        return devis

    def test_d_acal_390_chaque_pan_dessine_garde_sa_pente(self):
        """Lot 91, D-ACAL-390 (fondateur, 27/12) — pans à 10° et 45°, fiche à 25° : l'eau se calcule à 10° et 45°.
        Un pan dessiné sans pente saisie prend celle de la fiche ; sans pan, rien ne change."""
        devis = self._avec_fiche('DEV-AGR123-1525', 25)
        deux = ((5, 10.0, 90.0), (5, 45.0, 270.0))
        etude = self._dessine(devis, *deux)
        self.assertEqual(sorted((p['inclinaison_deg'], p['azimut_deg'])
                                for p in etude['production']['plan_irradiation']['pans']),
                         [(10.0, 90.0), (45.0, 270.0)])
        a_20 = self._dessine(devis, (5, 20.0, 90.0), (5, 20.0, 270.0))
        self.assertLess(etude['m3_jour'], a_20['m3_jour'])
        sans_pente = self._dessine(devis, (5, None, 90.0), (5, 45.0, 270.0))
        self.assertEqual(sorted(p['inclinaison_deg'] for p in sans_pente['production']['plan_irradiation']['pans']),
                         [25.0, 45.0])
        self.assertEqual(self._dessine(devis)['production']['plan_irradiation']['source'], 'site_reference')

    def test_d_acal_394_sans_pan_dessine_la_fiche_ne_change_pas_l_eau(self):
        """D-ACAL-394 (fondateur, 27/12) — aucun pan dessiné : plein sud à 20°, quelle que soit la pente de la fiche."""
        lus = [self._dessine(self._avec_fiche('DEV-AGR123-92%d' % rang, pente))
               for rang, pente in enumerate((None, 20, 45))]
        for lu in lus:
            plan = lu['production']['plan_irradiation']
            self.assertEqual((plan['pans'], plan['plan_reference']), ([], {'inclinaison_deg': 20, 'aspect_deg': 0}))
            self.assertEqual(lu['m3_jour'], lus[0]['m3_jour'])
        self.assertTrue(lus[0]['m3_jour'])

    def test_d_acal_390_la_fiche_garde_la_priorite_hors_du_pompage(self):
        """D-ACAL-325 ne bouge pas : résidentiel, commercial et industriel prennent la pente de la fiche ; un champ
        au sol garde la sienne sur tous les marchés."""
        from apps.ventes.domain import pose_dessinee
        devis = self._avec_fiche('DEV-AGR123-1527', 20)
        devis.etude_params = dict(devis.etude_params or {}, toiture=self._toiture((5, 10.0, 90.0), (5, 45.0, 270.0)))
        devis.mode_installation = 'residentiel'
        self.assertEqual([p['angle_deg'] for p in pose_dessinee.plans_residentiels(devis)[0]], [20.0, 20.0])
        for marche in ('commercial', 'industriel'):
            devis.mode_installation = marche
            plan = pose_dessinee.plan_dessine_ci(devis, {'pente_deg': 20})
            self.assertEqual([p['angle_deg'] for p in plan['plans']], [20.0, 20.0], marche)
        au_sol = [{'poids': 5, 'toit': False, 'pente_deg': 30.0, 'aspect_deg': 0.0}]
        for du_pan in (False, True):
            lu = pose_dessinee.plans_de_la_pose(au_sol, pente_fiche=20, angle_suppose=15, pente_du_pan_d_abord=du_pan)
            self.assertEqual([p['angle_deg'] for p in lu], [30.0])

    def test_d_acal_390_un_devis_envoye_garde_son_eau_meme_revenu_au_brouillon(self):
        """Le plan rangé à l'envoi sert, forme d'avant comprise (pans à la pente de la fiche) ; rouge avant au retour
        au brouillon : l'eau repassait au plan de référence du site."""
        from django.utils import timezone
        devis = self._avec_fiche('DEV-AGR123-1526', 20)
        envoye = self._dessine(devis, (5, 20.0, 90.0), (5, 20.0, 270.0))['m3_jour']
        Devis.objects.filter(pk=devis.pk).update(etude_params=dict(
            devis.etude_params, toiture=self._toiture((5, 10.0, 90.0), (5, 45.0, 270.0))))
        for statut in ('envoye', 'brouillon'):
            Devis.objects.filter(pk=devis.pk).update(statut=statut, date_envoi=timezone.now())
            devis.refresh_from_db()
            with self._pvgis():
                pompage.rafraichir_etude_pompage_devis(devis, force=True)
            devis.refresh_from_db()
            self.assertEqual(devis.etude_params['m3_jour'], envoye, statut)
            self.assertEqual(len(devis.etude_params['production']['plan_irradiation']['pans']), 2)

    def test_d_acal_386_ecran_et_deux_pdf_disent_le_meme_volume(self):
        from apps.ventes.quote_engine import generate_devis_premium as moteur
        from apps.ventes.quote_engine.builder import build_quote_data
        devis = self._avec_fiche('DEV-AGR123-1521', 20)  # D-ACAL-390 : le pan à 45° garde sa pente
        api = APIClient()
        api.force_authenticate(self.user)

        def ecran():
            with self._pvgis():
                reponse = api.post('/api/django/ventes/etude-pompage/preview/', {'devis': devis.pk}, format='json')
            self.assertEqual(reponse.status_code, 200, reponse.content)
            return reponse.data
        self._dessine(devis, (10, 45.0, 180.0))
        # L'écran étudie le champ qu'il recommande : le devis facture ce champ-là.
        devis.lignes.filter(produit=self.panneau).update(quantite=ecran()['champ']['nb_panneaux'])
        m3 = self._dessine(devis, (10, 45.0, 180.0))['m3_jour']
        lu = ecran()
        self.assertEqual(lu['production']['m3_jour_mois'][lu['conception']['mois_critique'] - 1], m3)
        self.assertEqual(lu['production']['plan_irradiation']['source'], 'pose_calepinage')
        with self._pvgis():
            pages = [moteur.render_html_for(build_quote_data(devis, {'pdf_mode': mode}))
                     for mode in ('full', 'onepage')]
        for html in pages:
            self.assertRegex(html, r'\b%s (m³|m&#179;)' % moteur.fnum(m3))

    def test_lot91_n2_l_ecran_d_un_devis_ouvert_decrit_ses_lignes(self):
        """Lot 91, N2 (L90I-2) — devis passé à 12 panneaux : l'écran d'édition étudiait encore le champ dessiné (20) et
        montrait 74,9 m³/jour quand les deux PDF disaient 36,5. Les tailles et le kit restent la proposition."""
        from apps.ventes.quote_engine import generate_devis_premium as moteur
        from apps.ventes.quote_engine.builder import build_quote_data
        devis = self._avec_fiche('DEV-AGR123-9102', 20)
        devis.lignes.filter(produit=self.panneau).update(quantite=12)
        api = APIClient()
        api.force_authenticate(self.user)
        corps = {'champ': {'nb_panneaux_pose': 20}, 'taille': 'recommandee'}
        with self._pvgis():
            pompage.rafraichir_etude_pompage_devis(devis, force=True)
            devis.refresh_from_db()
            lu = api.post('/api/django/ventes/etude-pompage/preview/', {**corps, 'devis': devis.pk}, format='json').data
            nu = api.post('/api/django/ventes/etude-pompage/preview/', {'devis': devis.pk}, format='json').data
            pages = [moteur.render_html_for(build_quote_data(devis, {'pdf_mode': mode}))
                     for mode in ('full', 'onepage')]
        m3 = devis.etude_params['m3_jour']
        # Lot 92 : ouvert par « ?edit= », l'écran n'envoie aucun nombre de panneaux ; il lit les mêmes lignes.
        self.assertEqual((nu['champ'], nu['production']), (lu['champ'], lu['production']))
        self.assertEqual(lu['champ']['nb_panneaux'], 12)
        self.assertEqual(lu['production']['m3_jour_mois'][lu['conception']['mois_critique'] - 1], m3)
        self.assertEqual(lu['couverture_pct_mois'], devis.etude_params['couverture_pct_mois'])
        for html in pages:
            self.assertRegex(html, r'\b%s (m³|m&#179;)' % moteur.fnum(m3))
        panneaux = [li['quantite'] for li in lu['kit']['inclus'] if li['cle'] == 'panneaux']
        self.assertEqual(panneaux, [20])

    def test_d_acal_386_ni_envoye_ni_sans_courbe(self):
        """Un devis envoyé (ou renvoyé au brouillon) garde son eau ; sans courbe ni débit déclaré, aucun m³/jour."""
        from django.utils import timezone
        devis = self._devis(15, 'DEV-AGR123-1522')
        pompage.rafraichir_etude_pompage_devis(devis)
        devis.refresh_from_db()
        avant = devis.etude_params['m3_jour']
        for statut in ('envoye', 'brouillon'):
            Devis.objects.filter(pk=devis.pk).update(statut=statut, date_envoi=timezone.now())
            devis.refresh_from_db()
            self.assertEqual(self._dessine(devis, (10, 45.0, 180.0))['m3_jour'], avant, statut)
        sans_courbe = self._devis(15, 'DEV-AGR123-1523')
        Produit.objects.filter(pk=self.pompe.pk).update(courbe_pompe=None)
        self.assertIsNone(self._dessine(sans_courbe, (10, 45.0, 180.0)).get('m3_jour'))


class NettoyageHorsDuChampTests(_Base):
    def test_lot90_a70_un_nettoyage_ne_compte_pas_dans_le_champ_facture(self):
        """Lot 90, A62 et A70 — « Nettoyage des panneaux » × 2 n'agrandit pas le champ d'un pompage ; un devis parti
        avant la règle garde le compte qu'il a imprimé."""
        from django.utils import timezone
        devis = self.devis(reference='DEV-AGR123-1524')
        LigneDevis.objects.create(devis=devis, produit=self._produit('Nettoyage des panneaux'), quantite=2,
                                  designation='Nettoyage des panneaux', prix_unitaire=Decimal('350'), ordre=9)

        def compte():
            lu = pompage.facture_du_devis(Devis.objects.get(pk=devis.pk), pompage.lire_catalogue(self.co))
            return lu['nb_panneaux'], lu['modeles_panneaux']
        self.assertEqual(compte(), (10, 1))
        Devis.objects.filter(pk=devis.pk).update(statut='envoye', date_envoi=timezone.now())
        with mock.patch('apps.ventes.selectors_deploiement.instant_prestation_jamais_panneau', return_value=None):
            self.assertEqual(compte(), (12, 2))


class DevisAgricoleSuitLaPoseTests(_Base):
    """P99-15 — des panneaux ajoutés ou retirés dans l'atelier : le brouillon le dit, puis les
    lignes du champ suivent au geste « Mettre à jour le devis »."""

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.structure = cls._produit('Structure au sol', role_pompage='structure_sol')
        cls.coffret_2 = cls._produit('Coffret DC 2 strings', role_pompage='protection_dc',
                                     prix_vente=Decimal('800'))
        cls.coffret_1 = cls._produit('Coffret DC 1 string', role_pompage='protection_dc',
                                     prix_vente=Decimal('500'))

    def _devis_22(self, *, structures=22, **champs):
        devis = self.devis(panneaux=22)
        for ordre, (produit, qte) in enumerate(
                ((self.structure, structures), (self.coffret_2, 1)), start=3):
            LigneDevis.objects.create(
                devis=devis, produit=produit, designation=produit.nom, quantite=Decimal(qte),
                prix_unitaire=produit.prix_vente, remise=Decimal('0'), ordre=ordre)
        if champs:
            Devis.objects.filter(pk=devis.pk).update(**champs)
            devis.refresh_from_db()
        return devis

    @staticmethod
    def _pose(panneaux):
        return {'panelWatt': 710,
                'result': {'panels': panneaux, 'kwc': round(panneaux * 0.71, 2)}}

    def _quantites(self, devis):
        return {ligne.produit_id: int(ligne.quantite) for ligne in devis.lignes.all()}

    def test_l_ecart_est_dit_avec_les_deux_nombres(self):
        from apps.ventes.domain.concordance_calepinage import ecart_de_chiffres
        devis = self._devis_22()
        pose = SimpleNamespace(roof_layout=self._pose(17))
        self.assertEqual(ecart_de_chiffres(devis, pose),
                         "22 panneaux au devis, 17 posés dans l'atelier.")
        self.assertIsNone(ecart_de_chiffres(devis, SimpleNamespace(roof_layout=self._pose(22))))
        devis.statut = 'envoye'
        self.assertIsNone(ecart_de_chiffres(devis, pose))

    def test_les_lignes_du_champ_suivent_la_pose(self):
        from apps.ventes.domain.resynchronisation import sync_devis_from_layout
        devis = self._devis_22()
        rendu = sync_devis_from_layout(devis, self._pose(14), self.user)
        quantites = self._quantites(devis)
        self.assertEqual((rendu['panneaux'], quantites[self.panneau.pk],
                          quantites[self.structure.pk]), (14, 14, 14))
        # 14 panneaux tiennent en une chaîne : le coffret suit ; pompe et variateur ne bougent pas.
        self.assertIn(self.coffret_1.pk, quantites)
        self.assertNotIn(self.coffret_2.pk, quantites)
        self.assertEqual((quantites[self.pompe.pk], quantites[self.variateur.pk]), (1, 1))
        devis.refresh_from_db()
        self.assertEqual(devis.statut, 'brouillon')
        self.assertAlmostEqual(float(devis.etude_params['puissance_kwc']), 9.94, places=2)
        self.assertTrue(sync_devis_from_layout(devis, self._pose(14), self.user)['inchange'])

    def test_une_quantite_changee_a_la_main_reste_et_est_dite(self):
        from apps.ventes.domain.resynchronisation import sync_devis_from_layout
        devis = self._devis_22(structures=30)
        rendu = sync_devis_from_layout(devis, self._pose(14), self.user)
        self.assertEqual(self._quantites(devis)[self.structure.pk], 30)
        self.assertTrue(any('Structure au sol' in a for a in rendu['avertissements']))

    def test_panneaux_verrouilles_le_devis_reste_en_ecart(self):
        from apps.ventes.domain.resynchronisation import sync_devis_from_layout
        devis = self._devis_22(layout_hash='ancienne')
        devis.lignes.filter(produit=self.panneau).update(quantite_manuelle=True)
        rendu = sync_devis_from_layout(devis, self._pose(14), self.user)
        devis.refresh_from_db()
        self.assertEqual((rendu['panneaux'], devis.layout_hash), (22, 'ancienne'))
        self.assertTrue(rendu['avertissements'])

    def test_aucun_panneau_dessine_n_ecrit_rien(self):
        from apps.ventes.domain.resynchronisation import SyncLayoutError, sync_devis_from_layout
        devis = self._devis_22()
        with self.assertRaises(SyncLayoutError):
            sync_devis_from_layout(devis, self._pose(0), self.user)
        self.assertEqual(self._quantites(devis)[self.panneau.pk], 22)

    def test_un_devis_envoye_garde_ses_lignes(self):
        from apps.ventes.domain.resynchronisation import SyncLayoutError, sync_devis_from_layout
        devis = self._devis_22(statut='envoye')
        with self.assertRaises(SyncLayoutError):
            sync_devis_from_layout(devis, self._pose(14), self.user)
        self.assertEqual(self._quantites(devis)[self.panneau.pk], 22)


class VariateurSupprimeTests(_Base):
    """P99-16 — la ligne variateur supprimée : l'étude le dit et ne vérifie plus aucune chaîne."""

    def test_sans_variateur_aucune_chaine_verifiee(self):
        phrase = "Ce devis n'a plus de variateur : les chaînes ne peuvent pas être vérifiées."
        facture = {'pompe': {'nom': 'P', 'pompe_kw': 5.5}, 'nb_pompes': 1, 'variateur': None,
                   'nb_variateurs': 0, 'nb_panneaux': 15, 'modeles_panneaux': 1,
                   'panneau': {'pmax_wc': 710, 'voc_v': 48.7, 'vmp_v': 40.8, 'isc_a': 18.5,
                               'imp_a': 17.4, 'coef_voc_pct_c': -0.25}}
        for mode in ('neuve', 'existante'):
            with self.subTest(mode=mode):
                _p, _kw, variateur, champ, alertes = pompage._systeme_facture(
                    facture, mode_pompe=mode, hmt_m=80, serie=None, plaque_kw=5.5,
                    debit_declare=None, commun={}, pompe_actuelle={'kw': 5.5},
                    puissance_actuelle={'kw': 5.5, 'cv': 7.5})
                self.assertIsNone(variateur['nom'])
                self.assertIn(phrase, [a['message'] for a in alertes])
                self.assertFalse(((champ or {}).get('chaines') or {}).get('verifiable'))
