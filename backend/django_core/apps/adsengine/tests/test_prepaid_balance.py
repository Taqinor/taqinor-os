"""PUB97 — Tests de la surveillance des fonds restants d'un compte Meta prépayé.

Prouve : le détecteur PUR (fonds bas → warning/critical ; jamais d'alarme sur un
compte post-payé, un mode de paiement inconnu ou un chiffre sans source), la
lecture du client sur des réponses Graph simulées (post-payé, prépayé avec
fonds, prépayé à fonds bas, chiffre absent), et le câblage
``check_prepaid_balance`` (alerte typée à fonds bas, résolue à runway sain, note
INFO unique de dégradation, alarme d'avant le correctif résolue par le chemin
normal).

ERR-PUB97-MONTANT-DU-PRIS-POUR-SOLDE — le champ Graph ``balance`` est le
montant DÛ (« Bill amount due ») : aucun de ces chemins ne doit plus le lire
comme de l'argent restant.
"""
import datetime
from decimal import Decimal

import httpx
from django.contrib.contenttypes.models import ContentType
from django.test import SimpleTestCase, TestCase

from authentication.models import Company

from apps.adsengine import anomaly
from apps.adsengine import meta_client as mc
from apps.adsengine.meta_client import MetaClient
from apps.adsengine.models import (
    AdCampaignMirror, EngineAlert, InsightSnapshot, MetaConnection,
)
from apps.adsengine.rules import (
    SEVERITY_CRITICAL, SEVERITY_INFO, SEVERITY_WARNING,
)
from apps.adsengine.tasks import check_prepaid_balance

PREPAY = anomaly.PAYMENT_PREPAY
CAP = anomaly.FUNDS_SOURCE_SPEND_CAP


class _FakeBalanceClient:
    def __init__(self, info):
        self._info = info

    def get_account_balance(self):
        return self._info


def _prepay(funds_left, **extra):
    """Lecture normalisée d'un compte PRÉPAYÉ à plafond de dépense."""
    info = {
        'currency': 'MAD', 'is_prepay_account': True,
        'amount_due': Decimal('17.62'), 'spend_cap': Decimal('5000.00'),
        'amount_spent': Decimal('5000.00') - Decimal(funds_left),
        'funding_type': 20, 'funding_type_name': 'STORED_BALANCE',
        'funding_display': 'Fonds prépayés',
        'funds_left': Decimal(funds_left), 'funds_left_source': CAP}
    info.update(extra)
    return info


POSTPAY = {
    'currency': 'MAD', 'is_prepay_account': False,
    # Montant dû TRÈS bas : l'ancien code y voyait « solde presque vide ».
    'amount_due': Decimal('17.62'), 'spend_cap': None,
    'amount_spent': Decimal('2500.00'),
    'funding_type': 1, 'funding_type_name': 'CREDIT_CARD',
    'funding_display': 'VISA *1234',
    'funds_left': None, 'funds_left_source': ''}

PREPAY_SANS_CHIFFRE = {
    'currency': 'MAD', 'is_prepay_account': True,
    'amount_due': Decimal('17.62'), 'spend_cap': None,
    'amount_spent': Decimal('2500.00'),
    'funding_type': 20, 'funding_type_name': 'STORED_BALANCE',
    'funding_display': 'Fonds prépayés',
    'funds_left': None, 'funds_left_source': ''}


class LowBalanceDetectorTests(TestCase):
    def test_warning_below_threshold(self):
        det = anomaly.detect_low_balance(
            200.0, 50.0, min_days_runway=5.0, payment_mode=PREPAY, source=CAP)
        self.assertTrue(det.fired)
        self.assertEqual(det.severity, SEVERITY_WARNING)
        self.assertEqual(det.computed['days_runway'], 4.0)
        self.assertEqual(det.computed['funds_left'], 200.0)
        self.assertEqual(det.computed['funds_left_source'], CAP)
        self.assertEqual(det.computed['payment_mode'], PREPAY)
        self.assertNotIn('balance', det.computed)
        # Le message dit ce que le chiffre mesure, jamais « solde ».
        self.assertIn('plafond de dépense', det.message_fr)
        self.assertNotIn('olde', det.message_fr)

    def test_critical_below_half_threshold(self):
        det = anomaly.detect_low_balance(
            50.0, 50.0, min_days_runway=5.0, payment_mode=PREPAY, source=CAP)
        self.assertTrue(det.fired)
        self.assertEqual(det.severity, SEVERITY_CRITICAL)
        self.assertNotIn('olde', det.message_fr)

    def test_healthy_balance_not_fired(self):
        det = anomaly.detect_low_balance(
            1000.0, 50.0, min_days_runway=5.0, payment_mode=PREPAY, source=CAP)
        self.assertFalse(det.fired)
        self.assertFalse(det.insufficient_data)

    def test_missing_field_degrades(self):
        det = anomaly.detect_low_balance(
            None, 50.0, payment_mode=PREPAY, funding_display='Fonds prépayés')
        self.assertFalse(det.fired)
        self.assertTrue(det.insufficient_data)
        self.assertIsNone(det.computed['funds_left'])
        # Le libellé Meta du moyen de paiement est cité tel quel.
        self.assertIn('« Fonds prépayés »', det.message_fr)
        self.assertNotIn('olde', det.message_fr)

    def test_no_spend_no_alarm(self):
        det = anomaly.detect_low_balance(
            10.0, 0.0, payment_mode=PREPAY, source=CAP)
        self.assertFalse(det.fired)
        self.assertTrue(det.insufficient_data)

    def test_postpay_never_fires_even_with_a_low_figure(self):
        det = anomaly.detect_low_balance(
            1.0, 50.0, payment_mode=anomaly.PAYMENT_POSTPAY, source=CAP)
        self.assertFalse(det.fired)
        self.assertTrue(det.insufficient_data)
        self.assertEqual(det.severity, SEVERITY_INFO)
        self.assertIsNone(det.computed['funds_left'])
        self.assertIn('post-paiement', det.message_fr)

    def test_unknown_payment_mode_never_fires(self):
        # Mode par défaut = inconnu : un chiffre seul ne suffit pas.
        det = anomaly.detect_low_balance(1.0, 50.0, source=CAP)
        self.assertFalse(det.fired)
        self.assertTrue(det.insufficient_data)
        self.assertEqual(det.computed['payment_mode'], anomaly.PAYMENT_UNKNOWN)

    def test_figure_without_source_never_fires(self):
        det = anomaly.detect_low_balance(1.0, 50.0, payment_mode=PREPAY)
        self.assertFalse(det.fired)
        self.assertTrue(det.insufficient_data)


class MinorToMajorTests(TestCase):
    def test_cents_to_major(self):
        self.assertEqual(MetaClient._minor_to_major('12345'), Decimal('123.45'))

    def test_missing_is_none(self):
        self.assertIsNone(MetaClient._minor_to_major(None))
        self.assertIsNone(MetaClient._minor_to_major(''))
        self.assertIsNone(MetaClient._minor_to_major('abc'))


def _graph_client(handler):
    return MetaClient(
        access_token='tok-bal', ad_account_id='act_1',
        http_client=httpx.Client(transport=httpx.MockTransport(handler)),
        max_retries=0, backoff_base=0)


def _graph_account(payload, seen=None):
    """Réponse Graph simulée du nœud de compte (montants en unités mineures)."""
    def handler(request):
        if seen is not None:
            seen.append(request.url.params.get('fields', ''))
        return httpx.Response(200, json=payload)
    return _graph_client(handler)


class AccountBalanceReadTests(SimpleTestCase):
    """``get_account_balance`` sur des réponses Graph simulées (les quatre cas)."""

    def test_postpay_account_has_no_funds_left(self):
        seen = []
        info = _graph_account({
            'id': 'act_1', 'currency': 'MAD', 'is_prepay_account': False,
            'balance': '1762', 'spend_cap': '500000', 'amount_spent': '499000',
            'funding_source_details': {
                'id': '9', 'display_string': 'VISA *1234', 'type': 1}},
            seen).get_account_balance()
        self.assertIn('is_prepay_account', seen[0].split(','))
        self.assertIs(info['is_prepay_account'], False)
        # ``balance`` Graph = montant DÛ : exposé sous son vrai nom, et jamais
        # sous une clé ``balance``.
        self.assertEqual(info['amount_due'], Decimal('17.62'))
        self.assertNotIn('balance', info)
        # Post-payé : aucun chiffre d'argent restant, même avec un plafond.
        self.assertIsNone(info['funds_left'])
        self.assertEqual(info['funds_left_source'], '')
        self.assertEqual(info['funding_type_name'], 'CREDIT_CARD')

    def test_prepay_account_with_funds(self):
        info = _graph_account({
            'currency': 'MAD', 'is_prepay_account': True, 'balance': '1762',
            'spend_cap': '500000', 'amount_spent': '100000',
            'funding_source_details': {
                'id': '9', 'display_string': 'Fonds prépayés', 'type': 20},
        }).get_account_balance()
        self.assertIs(info['is_prepay_account'], True)
        self.assertEqual(info['funds_left'], Decimal('4000.00'))
        self.assertEqual(info['funds_left_source'], CAP)
        self.assertEqual(info['funding_type'], 20)
        self.assertEqual(info['funding_type_name'], 'STORED_BALANCE')
        self.assertEqual(info['funding_display'], 'Fonds prépayés')

    def test_prepay_account_with_low_funds(self):
        info = _graph_account({
            'currency': 'MAD', 'is_prepay_account': True, 'balance': '250000',
            'spend_cap': '500000', 'amount_spent': '490000',
        }).get_account_balance()
        # Le montant dû (2 500) n'entre pas dans le chiffre : plafond − dépensé.
        self.assertEqual(info['funds_left'], Decimal('100.00'))
        self.assertEqual(info['amount_due'], Decimal('2500.00'))

    def test_prepay_account_over_its_cap_is_zero_not_negative(self):
        info = _graph_account({
            'currency': 'MAD', 'is_prepay_account': 'true',
            'spend_cap': '500000', 'amount_spent': '500900',
        }).get_account_balance()
        self.assertEqual(info['funds_left'], Decimal('0.00'))

    def test_figure_absent(self):
        # Prépayé SANS plafond (0 = « no spending-cap ») : aucun chiffre.
        sans_plafond = _graph_account({
            'currency': 'MAD', 'is_prepay_account': True, 'balance': '1762',
            'spend_cap': '0', 'amount_spent': '250000',
        }).get_account_balance()
        self.assertIsNone(sans_plafond['funds_left'])
        self.assertEqual(sans_plafond['funds_left_source'], '')
        # Prépayé à plafond mais ``amount_spent`` absent : aucun chiffre.
        sans_depense = _graph_account({
            'currency': 'MAD', 'is_prepay_account': True,
            'spend_cap': '500000'}).get_account_balance()
        self.assertIsNone(sans_depense['funds_left'])
        # Mode de paiement non communiqué : jamais supposé prépayé.
        sans_mode = _graph_account({
            'currency': 'MAD', 'balance': '1762', 'spend_cap': '500000',
            'amount_spent': '490000'}).get_account_balance()
        self.assertIsNone(sans_mode['is_prepay_account'])
        self.assertIsNone(sans_mode['funds_left'])

    def test_refused_prepay_field_falls_back_to_unknown_mode(self):
        seen = []

        def handler(request):
            fields = request.url.params.get('fields', '')
            seen.append(fields)
            if 'is_prepay_account' in fields.split(','):
                return httpx.Response(400, json={'error': {
                    'code': 100, 'message': 'Tried accessing nonexisting field'}})
            return httpx.Response(200, json={
                'currency': 'MAD', 'balance': '1762', 'spend_cap': '500000',
                'amount_spent': '490000'})

        info = _graph_client(handler).get_account_balance()
        self.assertEqual(len(seen), 2)
        self.assertNotIn('is_prepay_account', seen[1].split(','))
        self.assertIsNone(info['is_prepay_account'])
        self.assertIsNone(info['funds_left'])
        self.assertEqual(info['amount_due'], Decimal('17.62'))

    def test_auth_failure_is_not_masked_by_the_fallback(self):
        seen = []

        def handler(request):
            seen.append(request.url.params.get('fields', ''))
            return httpx.Response(400, json={'error': {
                'code': 190, 'message': 'Session expirée'}})

        with self.assertRaises(mc.MetaAuthError):
            _graph_client(handler).get_account_balance()
        self.assertEqual(len(seen), 1)


class CheckPrepaidBalanceTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Bal Co', slug='bal-co')
        self.conn = MetaConnection.objects.create(
            company=self.company, enabled=True,
            credentials={'access_token': 't'}, ad_account_id='act_1',
            currency='MAD')
        self.camp = AdCampaignMirror.objects.create(
            company=self.company, meta_id='c1', name='Camp', status='PAUSED')
        self.ct = ContentType.objects.get_for_model(AdCampaignMirror)

    def _spend(self, days_ago, amount):
        day = datetime.date.today() - datetime.timedelta(days=days_ago)
        InsightSnapshot.objects.create(
            company=self.company, content_type=self.ct, object_id=self.camp.pk,
            date=day, spend=Decimal(amount))

    def _spend_100_per_day(self):
        for d in range(1, 4):
            self._spend(d, '100.00')  # ~100 MAD/j

    def _check(self, info):
        return check_prepaid_balance(
            self.company, self.conn, _FakeBalanceClient(info))

    def _open(self):
        return EngineAlert.objects.filter(
            company=self.company, entity_key='prepaid_balance', resolved=False)

    def _old_alarm(self):
        """L'alarme telle qu'elle est ouverte AVANT le correctif : le montant dû
        (17,62) pris pour un solde."""
        return EngineAlert.objects.create(
            company=self.company, alert_type=EngineAlert.Type.ANOMALIE,
            severity=SEVERITY_CRITICAL, entity_key='prepaid_balance',
            message=('Solde prépayé Meta ≈ 17.62 MAD : couvre 0.2 j de dépense '
                     "(~100 MAD/j). La diffusion va s'arrêter — recharger le "
                     'compte.'),
            detail={'kind': anomaly.KIND_LOW_BALANCE, 'balance': 17.62,
                    'avg_daily_spend': 100.0, 'days_runway': 0.2,
                    'min_days_runway': 5.0, 'currency': 'MAD',
                    'has_balance_field': True})

    # ── Prépayé à fonds bas ──────────────────────────────────────────────
    def test_low_balance_emits_alert(self):
        self._spend_100_per_day()
        alert = self._check(_prepay('150.00'))
        self.assertIsNotNone(alert)
        self.assertEqual(alert.entity_key, 'prepaid_balance')
        self.assertFalse(alert.resolved)
        self.assertEqual(alert.severity, SEVERITY_CRITICAL)
        self.assertEqual(alert.detail['kind'], anomaly.KIND_LOW_BALANCE)
        # Le détail garde le mode de paiement et la source du chiffre.
        self.assertEqual(alert.detail['payment_mode'], PREPAY)
        self.assertIs(alert.detail['is_prepay_account'], True)
        self.assertEqual(alert.detail['funds_left_source'], CAP)
        self.assertEqual(alert.detail['funds_left'], 150.0)
        self.assertEqual(alert.detail['days_runway'], 1.5)
        self.assertEqual(alert.detail['amount_due'], 17.62)
        self.assertEqual(alert.detail['funding_type_name'], 'STORED_BALANCE')
        self.assertNotIn('balance', alert.detail)
        self.assertNotIn('olde', alert.message)
        self.assertIn('150', alert.message)

    def test_no_double_alert_on_persistent_low(self):
        self._spend_100_per_day()
        self._check(_prepay('120.00'))
        self._check(_prepay('120.00'))
        self.assertEqual(EngineAlert.objects.filter(
            entity_key='prepaid_balance').count(), 1)

    def test_open_alarm_stays_when_spend_stops(self):
        # Fonds bas → alarme ; puis plus aucune dépense (diffusion arrêtée).
        self._spend_100_per_day()
        alarm = self._check(_prepay('120.00'))
        InsightSnapshot.objects.all().delete()
        self.assertEqual(self._check(_prepay('120.00')).pk, alarm.pk)
        self.assertEqual(self._open().get().severity, SEVERITY_CRITICAL)

    # ── Prépayé avec des fonds ───────────────────────────────────────────
    def test_prepay_with_funds_raises_nothing(self):
        self._spend_100_per_day()
        self.assertIsNone(self._check(_prepay('4000.00')))
        self.assertEqual(EngineAlert.objects.filter(
            entity_key='prepaid_balance').count(), 0)

    def test_healthy_balance_resolves_open_alert(self):
        self._spend_100_per_day()
        # d'abord bas → alerte ouverte
        self._check(_prepay('120.00'))
        self.assertEqual(self._open().count(), 1)
        # puis sain → résolue
        self._check(_prepay('4000.00'))
        self.assertEqual(self._open().count(), 0)

    # ── Post-payé ────────────────────────────────────────────────────────
    def test_postpay_account_never_alarms(self):
        self._spend_100_per_day()
        alert = self._check(POSTPAY)
        self.assertEqual(alert.severity, SEVERITY_INFO)
        self.assertEqual(alert.detail['payment_mode'], anomaly.PAYMENT_POSTPAY)
        self.assertIs(alert.detail['is_prepay_account'], False)
        self.assertIsNone(alert.detail['funds_left'])
        self.assertEqual(alert.detail['funds_left_source'], '')
        self.assertEqual(alert.detail['amount_due'], 17.62)
        self.assertNotIn('days_runway', alert.detail)
        self.assertIn('post-paiement', alert.message)
        # Le libellé du moyen de paiement d'un compte post-payé n'est pas gardé.
        self.assertEqual(alert.detail['funding_display'], '')
        self.assertNotIn('VISA', alert.message)

    def test_postpay_account_ignores_a_claimed_figure(self):
        # Un chiffre d'argent restant n'est retenu que pour un compte prépayé.
        self._spend_100_per_day()
        alert = self._check(dict(
            POSTPAY, funds_left=Decimal('1.00'), funds_left_source=CAP))
        self.assertEqual(alert.severity, SEVERITY_INFO)
        self.assertIsNone(alert.detail['funds_left'])

    def test_bill_amount_due_alone_never_alarms(self):
        # Forme d'AVANT le correctif : le montant dû servi sous ``balance``.
        self._spend_100_per_day()
        alert = self._check({'balance': Decimal('17.62'), 'currency': 'MAD',
                             'has_balance_field': True})
        self.assertEqual(alert.severity, SEVERITY_INFO)
        self.assertEqual(alert.detail['payment_mode'], anomaly.PAYMENT_UNKNOWN)
        self.assertIsNone(alert.detail['funds_left'])
        self.assertEqual(self._open().count(), 1)

    # ── Chiffre absent ───────────────────────────────────────────────────
    def test_missing_field_info_alert(self):
        self._spend_100_per_day()
        alert = self._check(PREPAY_SANS_CHIFFRE)
        self.assertIsNotNone(alert)
        self.assertEqual(alert.severity, 'info')
        self.assertEqual(alert.detail['payment_mode'], PREPAY)
        self.assertIsNone(alert.detail['funds_left'])
        self.assertEqual(alert.detail['funds_left_source'], '')
        self.assertEqual(alert.detail['funding_display'], 'Fonds prépayés')
        self.assertIn('« Fonds prépayés »', alert.message)

    def test_info_degradation_is_posted_once_and_kept_current(self):
        self._spend_100_per_day()
        first = self._check(PREPAY_SANS_CHIFFRE)
        second = self._check(dict(
            PREPAY_SANS_CHIFFRE, amount_due=Decimal('23.97')))
        self.assertEqual(first.pk, second.pk)
        self.assertEqual(EngineAlert.objects.filter(
            entity_key='prepaid_balance').count(), 1)
        self.assertEqual(self._open().get().detail['amount_due'], 23.97)

    def test_info_note_becomes_the_alarm_when_funds_get_low(self):
        self._spend_100_per_day()
        note = self._check(PREPAY_SANS_CHIFFRE)
        alarm = self._check(_prepay('120.00'))
        self.assertEqual(note.pk, alarm.pk)
        self.assertEqual(self._open().get().severity, SEVERITY_CRITICAL)

    # ── L'alarme ouverte avant le correctif se ferme par le chemin normal ──
    def test_old_alarm_closes_on_a_postpay_account(self):
        self._spend_100_per_day()
        old = self._old_alarm()
        note = self._check(POSTPAY)
        old.refresh_from_db()
        self.assertTrue(old.resolved)
        self.assertEqual(old.detail['payment_mode'], anomaly.PAYMENT_POSTPAY)
        self.assertNotEqual(note.pk, old.pk)
        self.assertEqual(self._open().get().severity, SEVERITY_INFO)

    def test_old_alarm_closes_when_no_figure_exists(self):
        self._spend_100_per_day()
        old = self._old_alarm()
        self._check(PREPAY_SANS_CHIFFRE)
        old.refresh_from_db()
        self.assertTrue(old.resolved)
        self.assertEqual(self._open().get().severity, SEVERITY_INFO)

    def test_old_alarm_closes_on_a_prepay_account_with_funds(self):
        self._spend_100_per_day()
        old = self._old_alarm()
        self.assertIsNone(self._check(_prepay('4000.00')))
        old.refresh_from_db()
        self.assertTrue(old.resolved)
        self.assertEqual(self._open().count(), 0)

    def test_old_alarm_closes_even_without_current_spend(self):
        # Aucune dépense sur 7 j : seule une alarme posée sur de l'argent
        # restant survit à ce cas — pas celle posée sur le montant dû.
        old = self._old_alarm()
        self._check(_prepay('120.00'))
        old.refresh_from_db()
        self.assertTrue(old.resolved)
        self.assertEqual(self._open().get().severity, SEVERITY_INFO)

    def test_old_alarm_is_rewritten_when_funds_are_really_low(self):
        # Prépayé, plafond presque atteint : l'alarme continue, mais sur le
        # bon chiffre et avec le bon message.
        self._spend_100_per_day()
        old = self._old_alarm()
        alarm = self._check(_prepay('120.00'))
        self.assertEqual(alarm.pk, old.pk)
        self.assertFalse(alarm.resolved)
        self.assertEqual(alarm.detail['funds_left'], 120.0)
        self.assertNotIn('balance', alarm.detail)
        self.assertNotIn('olde', alarm.message)
