"""N64/N65 — tests de la Tarification & ROI.

Couvre : le modèle de facturation ONEE (progressif ≤150, sélectif >150 au tarif
unique de la tranche atteinte, tolérance 10 kWh décalant les bornes opératoires
à 210/310/510), la classe force motrice/agricole (séparée et moins chère), le
défaut ``surplus_injecte_compense=False`` (surplus = 0), le ROI conservateur,
le repli PVGIS hors-ligne (aucun accès réseau), et les endpoints (company posée
côté serveur, versionnement, écriture réservée à l'admin)."""
from decimal import Decimal

from django.test import SimpleTestCase, TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.parametres.models import SettingsAuditLog
from apps.parametres.models_tariff import TariffSettings
from apps.parametres import tariff as tariff_service
from apps.parametres import pvgis as pvgis_client

User = get_user_model()

GET_URL = '/api/django/parametres/tarification/'
PUT_URL = '/api/django/parametres/tarification/update/'
ROI_URL = '/api/django/parametres/tarification/roi/'
PROD_URL = '/api/django/parametres/tarification/productible/'


def _company(slug='tarif-co', nom='Tarif Co'):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def _auth(user):
    api = APIClient()
    token = str(AccessToken.for_user(user))
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
    return api


# ── Modèle & scoping société ──────────────────────────────────────────────────
class TariffSettingsModelTest(TestCase):
    def test_get_creates_one_per_company(self):
        c1, c2 = _company('c1', 'C1'), _company('c2', 'C2')
        a = TariffSettings.get(company=c1)
        b = TariffSettings.get(company=c1)
        d = TariffSettings.get(company=c2)
        self.assertEqual(a.pk, b.pk)           # singleton par société
        self.assertNotEqual(a.pk, d.pk)        # isolé par société
        self.assertEqual(a.version, 1)

    def test_surplus_compense_default_false(self):
        # Pas de net-metering par défaut : surplus non compensé.
        s = TariffSettings.get(company=_company())
        self.assertFalse(s.surplus_injecte_compense)
        self.assertEqual(s.surplus_prix_kwh_ttc, Decimal('0.0000'))

    def test_default_tiers_seeded(self):
        s = TariffSettings.get(company=_company())
        tiers = s.effective_tiers()
        # 6 paliers ; premier à 0.916272, palier ouvert à 1.622856 (2026, TVA 20%).
        self.assertEqual(tiers[0]['max_kwh'], 100)
        self.assertEqual(tiers[0]['prix_kwh_ttc'], Decimal('0.916272'))
        self.assertIsNone(tiers[-1]['max_kwh'])
        self.assertEqual(tiers[-1]['prix_kwh_ttc'], Decimal('1.622856'))


# ── Modèle de facturation ONEE ────────────────────────────────────────────────
class InclinaisonDefaut20Test(SimpleTestCase):
    """Fondateur 03/12/2026 — l'« Inclinaison par défaut » passe à 20° : défaut du
    modèle = ``pvgis_profils.PVGIS_ANGLE_DEG`` ; la migration 0149 ne déplace que
    les lignes restées à l'ancien défaut (30), et revient en arrière."""

    def test_defaut_du_modele_egal_a_l_inclinaison_supposee(self):
        from apps.parametres.pvgis_profils import PVGIS_ANGLE_DEG
        self.assertEqual(TariffSettings._meta.get_field('inclinaison_defaut_deg').default, PVGIS_ANGLE_DEG)
        self.assertEqual(PVGIS_ANGLE_DEG, 20)

    def test_migration_0149_ne_deplace_que_l_ancien_defaut_et_revient(self):
        import importlib
        from unittest import mock
        mod = importlib.import_module('apps.parametres.migrations.0149_inclinaison_defaut_20')
        for sens, de, vers in ((mod._passer_a_20, 30, 20), (mod._revenir_a_30, 20, 30)):
            Modele = mock.MagicMock()
            Modele.objects.filter.return_value.order_by.return_value.values_list.return_value \
                .iterator.return_value = iter([4, 9])
            apps = mock.MagicMock()
            apps.get_model.return_value = Modele
            sens(apps, None)
            self.assertEqual(Modele.objects.filter.call_args_list,
                             [mock.call(inclinaison_defaut_deg=de), mock.call(pk__in=[4, 9])])
            Modele.objects.filter.return_value.update.assert_called_once_with(inclinaison_defaut_deg=vers)


class BillingModelTest(TestCase):
    def setUp(self):
        self.s = TariffSettings.get(company=_company())

    def test_progressive_below_threshold(self):
        # 120 kWh ≤ 150 → progressif : 100×0.916272 + 20×1.091388.
        expected = Decimal('100') * Decimal('0.916272') \
            + Decimal('20') * Decimal('1.091388')
        bill = tariff_service.monthly_bill_residentiel(self.s, 120)
        self.assertEqual(bill, expected.quantize(Decimal('0.01')))

    def test_progressive_exactly_at_threshold(self):
        # 150 kWh (≤150) → progressif : 100×0.916272 + 50×1.091388.
        expected = Decimal('100') * Decimal('0.916272') \
            + Decimal('50') * Decimal('1.091388')
        bill = tariff_service.monthly_bill_residentiel(self.s, 150)
        self.assertEqual(bill, expected.quantize(Decimal('0.01')))

    def test_selective_whole_month_at_bracket_rate(self):
        # 250 kWh > 150 → SÉLECTIF : tout le mois au tarif de 211–310
        # (1.187388), PAS de progressivité.
        bill = tariff_service.monthly_bill_residentiel(self.s, 250)
        self.assertEqual(bill, (Decimal('250') * Decimal('1.187388'))
                         .quantize(Decimal('0.01')))

    def test_selective_is_not_progressive(self):
        # Vérifie explicitement que le sélectif n'empile PAS les tranches :
        # une facture progressive de 250 serait bien inférieure.
        selective = tariff_service.monthly_bill_residentiel(self.s, 250)
        progressive = (Decimal('100') * Decimal('0.916272')
                       + Decimal('50') * Decimal('1.091388')
                       + Decimal('60') * Decimal('1.091388')
                       + Decimal('40') * Decimal('1.187388'))
        self.assertGreater(selective, progressive.quantize(Decimal('0.01')))

    def test_tolerance_bound_at_210(self):
        # 205 kWh : sans tolérance tomberait dans 211–310 ; AVEC tolérance 10
        # la borne opératoire est 210 → reste au tarif 151–210 (1.091388).
        bill = tariff_service.monthly_bill_residentiel(self.s, 205)
        self.assertEqual(bill, (Decimal('205') * Decimal('1.091388'))
                         .quantize(Decimal('0.01')))

    def test_tolerance_bound_at_310(self):
        # 305 kWh : borne opératoire 310 → tarif 211–310 (1.187388).
        bill = tariff_service.monthly_bill_residentiel(self.s, 305)
        self.assertEqual(bill, (Decimal('305') * Decimal('1.187388'))
                         .quantize(Decimal('0.01')))

    def test_tolerance_bound_at_510(self):
        # 505 kWh : borne opératoire 510 → tarif 311–510 (1.381704, prouvé par
        # la facture SRM du 08/05/2026 — décision fondateur D5 du 29/08/2026).
        # Dérivation : 505 × 1.381704 = 697.76052 → 697.76 MAD.
        bill = tariff_service.monthly_bill_residentiel(self.s, 505)
        self.assertEqual(bill, (Decimal('505') * Decimal('1.381704'))
                         .quantize(Decimal('0.01')))
        self.assertEqual(bill, Decimal('697.76'))

    def test_above_all_bounds_top_rate(self):
        # 600 kWh > 510 → tarif du palier ouvert (1.622856).
        bill = tariff_service.monthly_bill_residentiel(self.s, 600)
        self.assertEqual(bill, (Decimal('600') * Decimal('1.622856'))
                         .quantize(Decimal('0.01')))

    def test_zero_kwh_is_zero(self):
        self.assertEqual(
            tariff_service.monthly_bill_residentiel(self.s, 0),
            Decimal('0.00'))


# ── Classe force motrice / agricole ───────────────────────────────────────────
class ForceMotriceTest(TestCase):
    def setUp(self):
        self.s = TariffSettings.get(company=_company())

    def test_force_motrice_uses_cheap_flat_rate(self):
        bill = tariff_service.monthly_bill_force_motrice(self.s, 1000)
        self.assertEqual(bill, (Decimal('1000') * Decimal('0.9500'))
                         .quantize(Decimal('0.01')))

    def test_force_motrice_cheaper_than_residential_high(self):
        # À forte conso, la force motrice est bien moins chère que le haut
        # barème résidentiel.
        kwh = 1000
        fm = tariff_service.monthly_bill_force_motrice(self.s, kwh)
        res = tariff_service.monthly_bill_residentiel(self.s, kwh)
        self.assertLess(fm, res)

    def test_classe_dispatch(self):
        kwh = 500
        self.assertEqual(
            tariff_service.monthly_bill(self.s, kwh, 'agricole'),
            tariff_service.monthly_bill_force_motrice(self.s, kwh))
        self.assertEqual(
            tariff_service.monthly_bill(self.s, kwh, 'residentiel'),
            tariff_service.monthly_bill_residentiel(self.s, kwh))


# ── ROI conservateur ──────────────────────────────────────────────────────────
class RoiTest(TestCase):
    def setUp(self):
        self.s = TariffSettings.get(company=_company())

    def test_roi_surplus_zero_when_not_compensated(self):
        # Surplus non compensé (défaut) → valorisation du surplus = 0.
        r = tariff_service.compute_roi(
            self.s, kwc=10, conso_mensuelle_kwh=300,
            cout_total_ttc=100000)
        self.assertEqual(r['valorisation_surplus'], Decimal('0.00'))
        self.assertEqual(r['economie_totale_annuelle'],
                         r['economie_annuelle_ttc'])

    def test_roi_uses_manual_productible_by_default(self):
        # Sans PVGIS, productible = repli manuel (1500) × kWc.
        r = tariff_service.compute_roi(
            self.s, kwc=10, conso_mensuelle_kwh=300, cout_total_ttc=100000)
        self.assertEqual(r['production_annuelle_kwh'],
                         Decimal('15000.00'))

    def test_roi_pvgis_productible_overrides(self):
        r = tariff_service.compute_roi(
            self.s, kwc=10, conso_mensuelle_kwh=300, cout_total_ttc=100000,
            productible_kwh_kwc=1800)
        self.assertEqual(r['production_annuelle_kwh'],
                         Decimal('18000.00'))

    def test_roi_surplus_valued_when_compensated(self):
        self.s.surplus_injecte_compense = True
        self.s.surplus_prix_kwh_ttc = Decimal('0.8000')
        self.s.save()
        r = tariff_service.compute_roi(
            self.s, kwc=20, conso_mensuelle_kwh=50, cout_total_ttc=100000)
        # Grosse prod, petite conso → surplus non nul → valorisé.
        self.assertGreater(r['surplus_kwh'], Decimal('0'))
        self.assertGreater(r['valorisation_surplus'], Decimal('0'))

    def test_roi_payback_none_without_economy(self):
        r = tariff_service.compute_roi(
            self.s, kwc=0, conso_mensuelle_kwh=300, cout_total_ttc=100000)
        self.assertIsNone(r['payback_annees'])


# ── ROI « deux factures » — le modèle MARGINAL doit être super-linéaire ───────
class RoiTwoBillsMarginalModelTest(TestCase):
    """N64 — ``compute_roi`` valorise l'économie via facture SANS − facture
    AVEC solaire (mois par mois), PAS autoconsommée × prix moyen (l'ancien
    calcul flat). Ces deux tests pincent l'effet SUPER-LINÉAIRE du barème
    ONEE sélectif : redescendre sous une marche re-tarife TOUT le mois
    restant, pas seulement les kWh effacés."""

    def setUp(self):
        self.s = TariffSettings.get(company=_company())

    def test_top_of_high_month_beats_bottom_tranche_price(self):
        # Conso 700 kWh/mois → SÉLECTIF, palier ouvert (>510, 1.622856
        # MAD/kWh). On autoconsomme 50 kWh/mois (kwc=1, productible=600
        # kWh/kWc/an → prod annuelle 600 = 50/mois à 100 % d'autoconso :
        # AUCUN franchissement de marche, 700-50=650 reste >510).
        #
        # facture_sans = 700 × 1.622856 = 1135.9992 → 1136.00 (arrondi cent).
        # facture_avec = 650 × 1.622856 = 1054.8564 → 1054.86.
        # économie/mois = 1136.00 − 1054.86 = 81.14 → économie/an = 973.68.
        #
        # Même SANS franchir de marche, le prix marginal utilisé est celui du
        # palier ATTEINT (1.622856), très au-dessus du prix du bas de barème
        # (0.916272) : l'économie annuelle doit largement dépasser
        # autoconsommée_annuelle(600) × prix_bas_de_barème = 549.7632 MAD —
        # la valorisation n'est jamais celle du premier kWh, mais celle du
        # kWh RÉELLEMENT évité en haut de facture.
        r = tariff_service.compute_roi(
            self.s, kwc=1, conso_mensuelle_kwh=700, cout_total_ttc=50000,
            autoconsommation_pct=100, productible_kwh_kwc=600)
        self.assertEqual(r['production_annuelle_kwh'], Decimal('600.00'))
        self.assertEqual(r['autoconsommee_kwh'], Decimal('600.00'))
        self.assertEqual(r['surplus_kwh'], Decimal('0.00'))
        self.assertEqual(r['economie_annuelle_ttc'], Decimal('973.68'))
        bottom_tranche_estimate = Decimal('600') * Decimal('0.916272')
        self.assertGreater(
            r['economie_annuelle_ttc'], bottom_tranche_estimate)

    def test_dropping_below_selective_threshold_reprices_whole_month(self):
        # Conso 200 kWh/mois → SÉLECTIF, tranche 151-210 (1.091388 MAD/kWh,
        # tout le mois à ce tarif unique). On autoconsomme 100 kWh/mois
        # (kwc=1, productible=1200 kWh/kWc/an → prod annuelle 1200 = 100/mois
        # à 100 % d'autoconso) : le résiduel 200-100=100 kWh repasse SOUS le
        # seuil sélectif (150) → PROGRESSIF, entièrement dans le 1er palier
        # (0-100, 0.916272).
        #
        # facture_sans = 200 × 1.091388 = 218.2776 → 218.28.
        # facture_avec = 100 × 0.916272 = 91.6272 → 91.63.
        # économie/mois = 218.28 − 91.63 = 126.65 → économie/an = 1519.80.
        #
        # Comparaison à l'estimation NAÏVE « même tranche » (les 100 kWh
        # effacés valorisés au prix de LEUR tranche d'origine 1.091388, sans
        # tenir compte du fait que TOUT le mois retombe à un tarif plus bas) :
        # 1200 × 1.091388 = 1309.6656 MAD. L'économie réelle (1519.80) est
        # SUPÉRIEURE : c'est l'effet « saut sélectif » — tout le mois
        # restant, pas seulement les kWh effacés, change de tarif.
        r = tariff_service.compute_roi(
            self.s, kwc=1, conso_mensuelle_kwh=200, cout_total_ttc=20000,
            autoconsommation_pct=100, productible_kwh_kwc=1200)
        self.assertEqual(r['production_annuelle_kwh'], Decimal('1200.00'))
        self.assertEqual(r['autoconsommee_kwh'], Decimal('1200.00'))
        self.assertEqual(r['surplus_kwh'], Decimal('0.00'))
        self.assertEqual(r['economie_annuelle_ttc'], Decimal('1519.80'))
        same_tranche_naive_estimate = Decimal('1200') * Decimal('1.091388')
        self.assertGreater(
            r['economie_annuelle_ttc'], same_tranche_naive_estimate)


# ── PVGIS — repli hors-ligne (jamais de réseau dans les tests) ────────────────
class PvgisFallbackTest(TestCase):
    def setUp(self):
        self.s = TariffSettings.get(company=_company())

    def test_fallback_when_pvgis_disabled(self):
        # PVGIS désactivé → repli manuel, sans aucun appel réseau.
        self.s.pvgis_actif = False
        self.s.save()
        res = pvgis_client.fetch_productible(self.s, 33.5, -7.6)
        self.assertEqual(res['source'], 'manual')
        self.assertEqual(res['productible_kwh_kwc'], 1500.0)

    def test_fallback_on_invalid_coords(self):
        res = pvgis_client.fetch_productible(self.s, None, None)
        self.assertEqual(res['source'], 'manual')
        self.assertIn('GPS', res['reason'])

    def test_fallback_on_network_error_offline(self):
        # Forcer l'indisponibilité réseau : on remplace l'URL par une adresse
        # injoignable + timeout court → repli manuel, JAMAIS d'exception.
        original = pvgis_client.PVGIS_BASE
        try:
            pvgis_client.PVGIS_BASE = 'http://127.0.0.1:1/PVcalc'
            res = pvgis_client.fetch_productible(self.s, 33.5, -7.6)
        finally:
            pvgis_client.PVGIS_BASE = original
        self.assertEqual(res['source'], 'manual')
        self.assertEqual(res['productible_kwh_kwc'], 1500.0)
        self.assertIsNotNone(res['reason'])

    def test_manual_fallback_respects_edited_value(self):
        self.s.pvgis_actif = False
        self.s.productible_manuel_kwh_kwc = Decimal('1700.0')
        self.s.save()
        res = pvgis_client.fetch_productible(self.s, 33.5, -7.6)
        self.assertEqual(res['productible_kwh_kwc'], 1700.0)


# ── Endpoints ─────────────────────────────────────────────────────────────────
class TariffApiTest(TestCase):
    def setUp(self):
        self.company = _company()
        self.admin = User.objects.create_user(
            username='tarif_admin', password='x',
            role_legacy='admin', company=self.company)
        self.api = _auth(self.admin)

    def test_get_returns_defaults(self):
        r = self.api.get(GET_URL)
        self.assertEqual(r.status_code, 200)
        self.assertFalse(r.data['surplus_injecte_compense'])
        self.assertEqual(r.data['version'], 1)
        self.assertNotIn('company', r.data)   # company jamais exposée

    def test_update_persists_and_bumps_version(self):
        r = self.api.patch(
            PUT_URL, {'tolerance_kwh': 15}, format='json')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['tolerance_kwh'], 15)
        self.assertEqual(r.data['version'], 2)
        s = TariffSettings.get(company=self.company)
        self.assertEqual(s.tolerance_kwh, 15)

    def test_update_no_change_keeps_version(self):
        self.api.patch(PUT_URL, {'tolerance_kwh': 12}, format='json')
        r = self.api.patch(PUT_URL, {'tolerance_kwh': 12}, format='json')
        self.assertEqual(r.data['version'], 2)

    def test_update_writes_audit_log(self):
        self.api.patch(
            PUT_URL, {'surplus_injecte_compense': True}, format='json')
        logs = SettingsAuditLog.objects.filter(
            company=self.company, section='tarification',
            field='surplus_injecte_compense')
        self.assertEqual(logs.count(), 1)

    def test_company_forced_server_side(self):
        other = _company('other', 'Other')
        r = self.api.patch(
            PUT_URL, {'tolerance_kwh': 20, 'company': other.id},
            format='json')
        self.assertEqual(r.status_code, 200)
        s = TariffSettings.get(company=self.company)
        self.assertEqual(s.tolerance_kwh, 20)
        self.assertEqual(s.company_id, self.company.id)

    def test_invalid_tiers_rejected(self):
        # ENF11 — ``residential_tiers`` est libre au schéma : sa forme est une
        # règle métier (409), pas un défaut de type (400).
        r = self.api.patch(
            PUT_URL, {'residential_tiers': 'pas-une-liste'}, format='json')
        self.assertEqual(r.status_code, 409)

    def test_regle_metier_409_et_defaut_de_forme_400(self):
        # ENF11 (api-fuzz) — une source obligatoire dès qu'un taux est saisi est
        # une règle métier sur un corps conforme au schéma : 409, le champ
        # nommé. Mêlée à un défaut de FORME (entier illisible), c'est un 400.
        r = self.api.patch(
            PUT_URL, {'indexation_tarif_pct_an': '4'}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('indexation_source', r.data['detail'])
        # Les refus restent rangés PAR CHAMP à la racine (lus par l'écran).
        self.assertIn('indexation_source', r.data)
        self.assertEqual(
            TariffSettings.get(company=self.company).version, 1)
        r = self.api.patch(PUT_URL, {
            'residential_tiers': 'pas-une-liste', 'tolerance_kwh': 'x'},
            format='json')
        self.assertEqual(r.status_code, 400, r.data)

    def test_types_stricts_texte_booleen_decimal(self):
        # ENF11 — un nombre pour un texte, un entier pour un booléen ou une
        # chaîne hors motif pour un décimal : 400 ; un décimal est accepté en
        # chaîne OU en nombre JSON.
        for corps in ({'tou_source': 5}, {'pvgis_actif': 1},
                      {'surplus_prix_kwh_ttc': '+1'},
                      {'surplus_prix_kwh_ttc': True}):
            r = self.api.patch(PUT_URL, corps, format='json')
            self.assertEqual(r.status_code, 400, (corps, r.data))
        for valeur in (0.5, '0.5'):
            r = self.api.patch(
                PUT_URL, {'surplus_prix_kwh_ttc': valeur}, format='json')
            self.assertEqual(r.status_code, 200, (valeur, r.data))

    def test_negative_tier_price_rejected(self):
        # ORDRE FONDATEUR (19/08/2026) — validation « 6 prix positifs ».
        r = self.api.patch(PUT_URL, {'residential_tiers': [
            {'max_kwh': 100, 'prix_kwh_ttc': '-1.0000'},
            {'max_kwh': None, 'prix_kwh_ttc': '2.0000'},
        ]}, format='json')
        self.assertEqual(r.status_code, 409)

    def test_default_tiers_are_six_positive_2026_prices(self):
        # Le barème par défaut (aucune surcharge) porte SIX paliers, tous à
        # un prix strictement positif — les valeurs 2026 (TVA 20 %).
        r = self.api.get(GET_URL)
        self.assertEqual(r.status_code, 200)
        s = TariffSettings.get(company=self.company)
        tiers = s.effective_tiers()
        self.assertEqual(len(tiers), 6)
        for t in tiers:
            self.assertGreater(t['prix_kwh_ttc'], Decimal('0'))
        self.assertEqual(tiers[-1]['prix_kwh_ttc'], Decimal('1.622856'))

    def test_custom_tiers_persist_and_drive_calc(self):
        r = self.api.patch(PUT_URL, {'residential_tiers': [
            {'max_kwh': 100, 'prix_kwh_ttc': '1.0000'},
            {'max_kwh': None, 'prix_kwh_ttc': '2.0000'},
        ]}, format='json')
        self.assertEqual(r.status_code, 200)
        s = TariffSettings.get(company=self.company)
        # 80 kWh ≤ seuil → progressif : 80 × 1.0 = 80.
        self.assertEqual(
            tariff_service.monthly_bill_residentiel(s, 80),
            Decimal('80.00'))

    def test_compute_roi_endpoint(self):
        r = self.api.post(ROI_URL, {
            'kwc': 10, 'conso_mensuelle_kwh': 300, 'cout_total_ttc': 100000,
        }, format='json')
        self.assertEqual(r.status_code, 200)
        self.assertIn('economie_totale_annuelle', r.data)
        self.assertIn('facture_mensuelle_ttc', r.data)
        # Surplus non compensé → valorisation 0.
        self.assertEqual(r.data['valorisation_surplus'], '0.00')

    def test_compute_roi_corps_hors_schema_400_jamais_500(self):
        # ENF11 (api-fuzz, 500 + « acceptée ») — nombres JSON réels bornés ;
        # chaîne, objet, entier > 1e308 ou démesure : 400, jamais 200 muet / 500.
        for corps in ({'kwc': '10'}, {'kwc': 10 ** 400}, {'kwc': 4.4e77},
                      {'cout_total_ttc': 2e12}, {'classe': 5},
                      {'productible_kwh_kwc': {}}, [1, 2]):
            with self.subTest(corps=corps):
                r = self.api.post(ROI_URL, corps, format='json')
                self.assertEqual(r.status_code, 400, r.data)
        r = self.api.post(ROI_URL, {
            'kwc': 5, 'conso_mensuelle_kwh': 200, 'autoconsommation_pct': None,
            'productible_kwh_kwc': None}, format='json')
        self.assertEqual(r.status_code, 200, r.data)

    def test_productible_endpoint_offline_fallback(self):
        # Endpoint ne dépend pas du réseau : avec PVGIS désactivé → manual.
        self.api.patch(PUT_URL, {'pvgis_actif': False}, format='json')
        r = self.api.get(PROD_URL, {'lat': 33.5, 'lon': -7.6})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['source'], 'manual')

    def test_productible_parametre_illisible_400_pas_500(self):
        # ENF11 : ``tilt=abc`` levait ``int()`` (500) ; les nombres déclarés
        # au schéma sont lus strictement, le repli « sans coordonnées » reste.
        self.api.patch(PUT_URL, {'pvgis_actif': False}, format='json')
        for param in ('lat', 'lon', 'peakpower', 'tilt', 'azimuth'):
            for valeur in ('abc', 'nan'):
                r = self.api.get(PROD_URL, {param: valeur})
                self.assertEqual(r.status_code, 400, (param, valeur, r.data))
        # api-fuzz full 24/10 : répété (``?lat=x&lat=``) ou vide = hors schéma.
        for requete in ('lat=%10&lat=', 'lat=', 'tilt=30&tilt=31'):
            r = self.api.get(f'{PROD_URL}?{requete}')
            self.assertEqual(r.status_code, 400, (requete, r.data))
        r = self.api.get(PROD_URL, {'tilt': '30', 'azimuth': '0'})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['source'], 'manual')

    def test_non_admin_cannot_update(self):
        limited = User.objects.create_user(
            username='tarif_limited', password='x',
            role_legacy='commercial', company=self.company)
        api = _auth(limited)
        r = api.patch(PUT_URL, {'tolerance_kwh': 99}, format='json')
        self.assertIn(r.status_code, (401, 403))

    def test_non_admin_can_read_and_compute(self):
        limited = User.objects.create_user(
            username='tarif_reader', password='x',
            role_legacy='commercial', company=self.company)
        api = _auth(limited)
        self.assertEqual(api.get(GET_URL).status_code, 200)
        r = api.post(ROI_URL, {
            'kwc': 5, 'conso_mensuelle_kwh': 200, 'cout_total_ttc': 50000,
        }, format='json')
        self.assertEqual(r.status_code, 200)


# ── Sélecteur cross-app : le moteur de devis (ventes) lit la surcharge ────────
class ResidentialTranchesForSelectorTest(TestCase):
    """ORDRE FONDATEUR (19/08/2026) — ``residential_tranches_for`` est le point
    d'entrée unique par lequel ``apps.ventes.quote_engine.builder`` lit le
    barème ONEE réglé par une société : ``None`` sans société / sans surcharge
    (le moteur garde ses défauts 2026), sinon les paliers convertis en bornes
    NOMINALES + tolérance (format attendu par ``pricing.TrancheTable``)."""

    def test_none_without_company(self):
        from apps.parametres.selectors import residential_tranches_for
        self.assertIsNone(residential_tranches_for(None))

    def test_none_when_nothing_edited(self):
        from apps.parametres.selectors import residential_tranches_for
        company = _company('rtf-default')
        TariffSettings.get(company=company)  # matérialise le singleton, vierge
        self.assertIsNone(residential_tranches_for(company))

    def test_pairs_converted_to_nominal_bounds_when_edited(self):
        from apps.parametres.selectors import residential_tranches_for
        company = _company('rtf-custom')
        ts = TariffSettings.get(company=company)
        ts.residential_tiers = [
            {'max_kwh': 100, 'prix_kwh_ttc': '1.0000'},
            {'max_kwh': 150, 'prix_kwh_ttc': '1.2000'},
            {'max_kwh': 210, 'prix_kwh_ttc': '1.2000'},
            {'max_kwh': 310, 'prix_kwh_ttc': '1.4000'},
            {'max_kwh': 510, 'prix_kwh_ttc': '1.6000'},
            {'max_kwh': None, 'prix_kwh_ttc': '9.0000'},
        ]
        ts.save()
        out = residential_tranches_for(company)
        self.assertIsNotNone(out)
        # Bornes EFFECTIVES (210/310/510) reconverties en NOMINALES (200/300/500)
        # — la tolérance ne décale QUE les paliers au-delà du seuil sélectif.
        self.assertEqual(
            [c for c, _ in out['pairs']], [100, 150, 200, 300, 500, None])
        self.assertEqual(out['pairs'][-1][1], 9.0)
        self.assertEqual(out['selective_threshold'], 150)
        self.assertEqual(out['boundary_tolerance'], 10)
