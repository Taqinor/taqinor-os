"""QX49 — Payload proposition mode-complet.

Le payload public expose mode_installation, categorie_commerciale et un bloc KPI
par mode (pompage : pompe_cv/kw, hmt, débit, m³/jour, heures, champ kWc —
AGR301 : ni bassin « ×2 » ni drapeau FDA ;
industriel/commercial : autoconso/couverture/économies/payback + injection 82-21
si calculée). Whitelist STRICTE — jamais prix_achat/marge (RULE #4).

Run:
    docker compose exec django_core python manage.py test \
        apps.ventes.tests.test_qx49_proposal_payload -v 2
"""
import json
import re
import uuid
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import Client as DjangoClient, SimpleTestCase, TestCase

from apps.crm.models import Client
from apps.stock.models import Produit
from apps.ventes.models import Devis, LigneDevis, ShareLink
from apps.ventes.public.payload_economie import _mode_kpis

User = get_user_model()


class TestModeKpisPure(SimpleTestCase):
    def test_agricole_kpis(self):
        data = {
            'mode_installation': 'agricole',
            'puissance_kwc': 9.24,
            'etude': {
                'pompe_cv': '7.5', 'pompe_kw': 5.5, 'hmt_m': 60,
                'debit_hmt_m3h': 16, 'm3_jour': 112, 'champ_kwc': 9.24,
                'irrigation_method': 'goutte', 'crop': 'agrumes',
                'region': 'souss-massa', 'surface_ha': 2,
            },
        }
        k = _mode_kpis(data)
        self.assertEqual(k['pompe_cv'], 7.5)
        self.assertEqual(k['hmt_m'], 60)
        self.assertEqual(k['m3_jour'], 112)
        self.assertEqual(k['champ_kwc'], 9.24)
        # AGR301 — ni verdict FDA propre au client (Q22 / D-AGR-6) ni bassin
        # « ×2 » non sourcé, même en goutte-à-goutte avec culture et surface.
        self.assertNotIn('fda_eligible', k)
        self.assertNotIn('bassin_m3', k)

    def test_agricole_liste_blanche_exacte_avec_heures_de_pompage(self):
        """AGR301 — la liste blanche agricole = les sept dérivées v1 du
        contrat ``proposal_data.json`` › ``exemple_agricole.mode_kpis`` ;
        ``heures_pompage`` est servi (le m³/jour en dépend)."""
        data = {'mode_installation': 'agricole',
                'etude': {'pompe_cv': '10', 'pompe_kw': 7.5, 'hmt_m': '60',
                          'debit_hmt_m3h': 30, 'm3_jour': 210,
                          'heures_pompage': 7, 'champ_kwc': 10.65,
                          'irrigation_method': 'goutte', 'crop': 'agrumes',
                          'surface_ha': 2, 'region': 'souss-massa'}}
        k = _mode_kpis(data)
        self.assertEqual(set(k), {'pompe_cv', 'pompe_kw', 'hmt_m',
                                  'debit_hmt_m3h', 'm3_jour',
                                  'heures_pompage', 'champ_kwc'})
        self.assertEqual(k['heures_pompage'], 7)
        from pathlib import Path
        contrat = json.loads(
            (Path(__file__).resolve().parents[1] / 'contract_samples'
             / 'proposal_data.json').read_text(encoding='utf-8'))
        self.assertEqual(set(k),
                         set(contrat['exemple_agricole']['mode_kpis']))

    def test_mode_kpis_n_importe_plus_agronomy(self):
        import inspect
        from apps.ventes.public import payload_economie
        self.assertNotIn('agronomy', inspect.getsource(payload_economie._mode_kpis))

    def test_industriel_kpis(self):
        """CIQ129 — plus aucune clé d'étude écran v1 lue : sans étude du
        moteur C&I, toutes les valeurs sont nulles (jamais l'étude JS)."""
        data = {'mode_installation': 'industriel',
                'etude': {'taux_autoconso': 88, 'taux_couverture': 67.7,
                          'economies_annuelles': 420000, 'payback': 3.1}}
        k = _mode_kpis(data)
        self.assertEqual(set(k.values()), {None})

    def test_commercial_kpis_with_injection(self):
        """CIQ129 — l'injection est la revente CALCULÉE du moteur C&I
        (``economie_ci.revente``), projetée par ``synthese_ci``."""
        from apps.ventes.quote_engine.industriel import sample_data
        eco = sample_data.economie_ci()
        data = {'mode_installation': 'commercial',
                'etude': {'injection_kwh_an': 1, 'injection_dh_an': 1},
                'economie_ci': eco}
        k = _mode_kpis(data)
        self.assertEqual(k['injection_dh_an'],
                         eco['revente']['valeur_mad_an'])
        self.assertEqual(k['injection_kwh_an'], eco['revente']['kwh_an'])

    def test_residentiel_returns_none(self):
        self.assertIsNone(_mode_kpis({'mode_installation': 'residentiel', 'etude': {}}))
        self.assertIsNone(_mode_kpis({'mode_installation': '', 'etude': {}}))

    def test_no_buy_price_in_kpis(self):
        data = {'mode_installation': 'industriel',
                'etude': {'taux_autoconso': 88, 'prix_achat': 999, 'marge': 50}}
        blob = json.dumps(_mode_kpis(data))
        self.assertNotIn('prix_achat', blob)
        self.assertNotIn('marge', blob)
        self.assertNotIn('999', blob)


def _make_company(slug):
    from authentication.models import Company
    c, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': slug})
    return c


class TestProposalPayloadModes(TestCase):
    def setUp(self):
        self.company = _make_company('qx49-ep')
        self.user = User.objects.create_user(
            username='qx49', password='x', role_legacy='responsable',
            company=self.company)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Atlas', prenom='Com',
            email='c_qx49@ex.com', telephone='+212600000049')

    def _devis(self, ref, mode, etude):
        devis = Devis.objects.create(
            company=self.company, reference=ref, client=self.client_obj,
            statut='envoye', taux_tva=Decimal('20.00'),
            remise_globale=Decimal('0'), created_by=self.user,
            mode_installation=mode, etude_params=etude)
        for desig, qty, pu in [('Onduleur réseau 8kW', '1', '14000'),
                               ('Panneau mono 550W', '10', '1400')]:
            p = Produit.objects.create(
                company=self.company, nom=desig, sku=f'{ref[-6:]}-{desig[:8]}',
                prix_vente=Decimal(pu), prix_achat=Decimal('9999'),
                quantite_stock=50)
            LigneDevis.objects.create(
                devis=devis, produit=p, designation=desig,
                quantite=Decimal(qty), prix_unitaire=Decimal(pu),
                remise=Decimal('0'))
        return devis

    def _payload(self, devis):
        token = str(uuid.uuid4())
        ShareLink.objects.create(company=self.company, devis=devis, token=token)
        return DjangoClient().get(f'/api/django/public/proposal/{token}/data/')

    def test_commercial_payload_has_mode_and_category(self):
        devis = self._devis('DEV-QX49-COM', 'commercial', {
            'categorie_commerciale': 'hotel', 'taux_autoconso': 78,
            'taux_couverture': 59, 'economies_annuelles': 165000, 'payback': 3.4})
        resp = self._payload(devis)
        self.assertEqual(resp.status_code, 200)
        p = resp.json()
        self.assertEqual(p['mode_installation'], 'commercial')
        self.assertEqual(p['categorie_commerciale'], 'hotel')
        self.assertIsNotNone(p['mode_kpis'])
        # CIQ306 — ``mode_kpis`` C&I v2 est PROJETÉ de ``synthese_ci`` : le
        # taux d'une étude JS persistée (78) n'est plus lu ; sans sortie du
        # moteur C&I, il n'y a rien d'honnête à montrer.
        self.assertIsNone(p['mode_kpis']['taux_autoconso'])
        # RULE #4 — jamais de prix d'achat / marge dans tout le payload
        # 29/10/2026 (#1146) — les empreintes sha256 du payload (``empreinte_contenu``,
        # hex de 64 caractères qui dépend de la date du jour) peuvent contenir
        # « 9999 » par hasard : on les neutralise avant de chercher le prix d'achat.
        # 28/12/2026 — même hasard pour le jeton d'un lien ``/proposition/…``
        # (``secrets.token_urlsafe(32)``, 43 caractères) : tout jeton d'au moins
        # 40 caractères est neutralisé ; un prix d'achat n'en fait jamais autant.
        blob = re.sub(r'[0-9a-f]{64}', '<sha256>', json.dumps(p))
        blob = re.sub(r'[A-Za-z0-9_-]{40,}', '<jeton>', blob)
        self.assertNotIn('prix_achat', blob)
        self.assertNotIn('9999', blob)

    def test_industriel_payload_kpis(self):
        devis = self._devis('DEV-QX49-IND', 'industriel', {
            'taux_autoconso': 88, 'taux_couverture': 67,
            'economies_annuelles': 420000, 'payback': 3.1})
        p = self._payload(devis).json()
        self.assertEqual(p['mode_installation'], 'industriel')
        self.assertIsNone(p['categorie_commerciale'])
        # CIQ300 — le payback JS persisté (3,1) n'est plus republié.
        self.assertIsNone(p['mode_kpis']['payback'])
        self.assertIsNone(p['mode_kpis']['economies_annuelles'])
        self.assertIsNone(p['mode_kpis']['taux_autoconso'])  # CIQ306

    def test_agricole_payload_reel_sans_bassin_ni_fda_avec_heures(self):
        """AGR301 — vérifié en RÉEL via le client Django : un devis agricole
        en goutte-à-goutte, avec culture et surface, ne sert ni ``bassin_m3``
        ni ``fda_eligible`` et porte ``heures_pompage``."""
        devis = self._devis('DEV-QX49-AGR', 'agricole', {
            'pompe_cv': '10', 'pompe_kw': 7.5, 'hmt_m': '60',
            'debit_hmt_m3h': 30, 'm3_jour': 210, 'heures_pompage': 7,
            'champ_kwc': 10.65, 'irrigation_method': 'goutte',
            'crop': 'agrumes', 'surface_ha': 2, 'region': 'souss-massa'})
        resp = self._payload(devis)
        self.assertEqual(resp.status_code, 200)
        kpis = resp.json()['mode_kpis']
        self.assertNotIn('bassin_m3', kpis)
        self.assertNotIn('fda_eligible', kpis)
        self.assertEqual(kpis['heures_pompage'], 7)
        self.assertEqual(kpis['m3_jour'], 210)
        blob = json.dumps(resp.json())
        self.assertNotIn('fda_eligible', blob)
        self.assertNotIn('bassin_m3', blob)
