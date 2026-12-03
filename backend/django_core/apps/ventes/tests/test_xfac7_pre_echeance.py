"""
XFAC7 — Rappel de courtoisie pré-échéance (J-N avant échéance).

Une facture à échéance J+5 déclenche exactement UN rappel courtois avec lien
de paiement, jamais deux, désactivable, factures payées/annulées/exclues
ignorées, tests.

Run :
    docker compose exec django_core python manage.py test \
        apps.ventes.tests.test_xfac7_pre_echeance -v 2
"""
from datetime import date, timedelta
from decimal import Decimal
from unittest.mock import patch

from django.test import TestCase
from django.utils import timezone

from apps.crm.models import Client
from apps.parametres.models_company import CompanyProfile
from apps.ventes.models import EmailLog, Facture
from apps.ventes.scheduled import pre_echeance_reminders, casablanca_today

MONTH = timezone.now().strftime('%Y%m')
MERCREDI = date(2026, 11, 11)  # AMSG88 — un mercredi (beat lundi-vendredi)


def make_company(slug='xfac7-co', nom='XFAC7 Co'):
    from authentication.models import Company
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def make_client(company, email='xfac7@example.com'):
    return Client.objects.create(
        company=company, nom='PreEcheance', prenom='Client',
        email=email, telephone='+212600000055', adresse='Casablanca',
    )


class XFAC7PreEcheanceTests(TestCase):
    def setUp(self):
        self.company = make_company()
        self.client_obj = make_client(self.company)
        # Anchor to the SAME "today" basis the sweep uses (casablanca_today,
        # Africa/Casablanca) — using UTC now().date() here flaked the J-5 window
        # by one day when CI ran between 23:00–24:00 UTC (Casablanca already J+1).
        today = casablanca_today()
        self.facture = Facture.objects.create(
            company=self.company, reference=f'FAC-{MONTH}-0001',
            client=self.client_obj, statut=Facture.Statut.EMISE,
            montant_ht=Decimal('4166.67'), montant_tva=Decimal('833.33'),
            montant_ttc=Decimal('5000'),
            date_echeance=today + timedelta(days=5),
        )

    def test_default_n5_triggers_exactly_one_reminder(self):
        sent = pre_echeance_reminders()
        self.assertEqual(sent, 1)
        logs = EmailLog.objects.filter(facture=self.facture)
        self.assertEqual(logs.count(), 1)
        self.assertTrue(logs.first().reference.endswith('::pre_echeance'))

    def test_sans_profil_le_rappel_part_sans_creer_le_profil(self):
        """Profil société — le balayage LIT le profil (``lire``) : une société
        sans profil reçoit le rappel au délai par défaut, sans ligne créée."""
        from unittest import mock
        CompanyProfile.objects.filter(company=self.company).delete()
        with mock.patch.object(CompanyProfile, 'lire',
                               wraps=CompanyProfile.lire) as lu:
            sent = pre_echeance_reminders()
        self.assertEqual(sent, 1)
        lu.assert_any_call(company=self.company)
        self.assertFalse(
            CompanyProfile.objects.filter(company=self.company).exists())

    def test_never_sends_twice(self):
        pre_echeance_reminders()
        sent2 = pre_echeance_reminders()
        self.assertEqual(sent2, 0)
        self.assertEqual(
            EmailLog.objects.filter(facture=self.facture).count(), 1)

    def test_disabled_when_n_is_zero(self):
        profile = CompanyProfile.get(company=self.company)
        profile.rappel_pre_echeance_jours = 0
        profile.save(update_fields=['rappel_pre_echeance_jours'])
        sent = pre_echeance_reminders()
        self.assertEqual(sent, 0)

    def test_paid_facture_ignored(self):
        self.facture.statut = Facture.Statut.PAYEE
        self.facture.save(update_fields=['statut'])
        sent = pre_echeance_reminders()
        self.assertEqual(sent, 0)

    def test_excluded_facture_ignored(self):
        self.facture.exclu_relances = True
        self.facture.save(update_fields=['exclu_relances'])
        sent = pre_echeance_reminders()
        self.assertEqual(sent, 0)

    def test_wrong_delay_window_ignored(self):
        self.facture.date_echeance = timezone.now().date() + timedelta(days=10)
        self.facture.save(update_fields=['date_echeance'])
        sent = pre_echeance_reminders()
        self.assertEqual(sent, 0)

    def test_custom_n_respected(self):
        profile = CompanyProfile.get(company=self.company)
        profile.rappel_pre_echeance_jours = 3
        profile.save(update_fields=['rappel_pre_echeance_jours'])
        # AMSG88 — horloge figée un MERCREDI : un vendredi, la fenêtre élargie
        # au week-end atteindrait J+5.
        with patch('apps.ventes.scheduled.casablanca_today',
                   return_value=MERCREDI):
            # échéance à J+5 ne correspond plus à N=3 → pas de rappel.
            self.facture.date_echeance = MERCREDI + timedelta(days=5)
            self.facture.save(update_fields=['date_echeance'])
            sent = pre_echeance_reminders()
            self.assertEqual(sent, 0)
            self.facture.date_echeance = MERCREDI + timedelta(days=3)
            self.facture.save(update_fields=['date_echeance'])
            sent = pre_echeance_reminders()
            self.assertEqual(sent, 1)

    def test_vendredi_couvre_le_week_end_et_le_lundi(self):
        """AMSG88 (C-AMSG-VER1-105) — beat lundi-vendredi, délai 1 j : le
        vendredi 13/11 rappelle les échéances du dimanche 15 et du lundi 16
        (jamais rappelées sinon), pas celle du mardi 17 ; le lundi 16 rappelle
        le mardi, sans second rappel pour dimanche ni lundi. Mutant : remettre
        la borne ``today + timedelta(days=n)`` ⇒ échec."""
        Facture.objects.filter(pk=self.facture.pk).update(
            statut=Facture.Statut.PAYEE)
        profile = CompanyProfile.get(company=self.company)
        profile.rappel_pre_echeance_jours = 1
        profile.save(update_fields=['rappel_pre_echeance_jours'])
        dimanche, lundi, mardi = (
            Facture.objects.create(
                company=self.company, reference=f'FAC-{MONTH}-08{jour}',
                client=self.client_obj, statut=Facture.Statut.EMISE,
                montant_ht=Decimal('1000'), montant_tva=Decimal('200'),
                montant_ttc=Decimal('1200'), date_echeance=date(2026, 11, jour))
            for jour in (15, 16, 17))
        with patch('apps.ventes.scheduled.casablanca_today',
                   return_value=date(2026, 11, 13)):
            self.assertEqual(pre_echeance_reminders(), 2)
        with patch('apps.ventes.scheduled.casablanca_today',
                   return_value=date(2026, 11, 16)):
            self.assertEqual(pre_echeance_reminders(), 1)
        for facture in (dimanche, lundi, mardi):
            self.assertEqual(EmailLog.objects.filter(
                facture=facture, statut=EmailLog.Statut.ENVOYE,
                reference__endswith='::pre_echeance').count(), 1)

    def test_jour_ferie_aucun_rappel_et_borne_allongee(self):
        """AMSG101 (C-AMSG-VER3-104, D-AMSG-1) — délai 1 j, mercredi 18/11
        férié de la société : le mardi 17 rappelle l'échéance du jeudi 19
        (borne allongée par le férié), le 18 rien pour elle (le témoin sans
        férié reçoit le sien), le jeudi 19 rappelle celle du vendredi 20.
        Mutants : retirer le saut du férié ⇒ 2 envois le 18 ; borne sans les
        fériés ⇒ rien le 17."""
        from apps.notifications.models import Holiday
        Facture.objects.filter(pk=self.facture.pk).update(
            statut=Facture.Statut.PAYEE)
        temoin = make_company(slug='xfac7-temoin', nom='XFAC7 Témoin')
        Holiday.objects.create(company=self.company, date=date(2026, 11, 18),
                               nom="Fête de l'Indépendance")

        def emise(company, client, jour, n):
            profile = CompanyProfile.get(company=company)
            profile.rappel_pre_echeance_jours = 1
            profile.save(update_fields=['rappel_pre_echeance_jours'])
            return Facture.objects.create(
                company=company, reference=f'FAC-{MONTH}-07{n}',
                client=client, statut=Facture.Statut.EMISE,
                montant_ht=Decimal('1000'), montant_tva=Decimal('200'),
                montant_ttc=Decimal('1200'), date_echeance=date(2026, 11, jour))
        jeudi = emise(self.company, self.client_obj, 19, 1)
        vendredi = emise(self.company, self.client_obj, 20, 2)
        f_temoin = emise(temoin, make_client(temoin, email='t@example.com'), 19, 3)

        def rappeles():
            return set(EmailLog.objects.filter(
                statut=EmailLog.Statut.ENVOYE,
                reference__endswith='::pre_echeance').values_list(
                    'facture_id', flat=True))
        tardive = None
        for jour, attendus in ((17, {jeudi.pk}),
                               (18, {jeudi.pk, f_temoin.pk}),
                               (19, {jeudi.pk, f_temoin.pk, vendredi.pk})):
            if jour == 18:  # émise le 17 au soir, due le 19 : rien le férié
                tardive = emise(self.company, self.client_obj, 19, 4)
            with self.subTest(jour=jour), patch(
                    'apps.ventes.scheduled.casablanca_today',
                    return_value=date(2026, 11, jour)):
                self.assertEqual(pre_echeance_reminders(), 1)
                self.assertEqual(rappeles(), attendus)
        self.assertNotIn(tardive.pk, rappeles())
        for facture in (jeudi, vendredi, f_temoin):
            self.assertEqual(EmailLog.objects.filter(
                facture=facture, reference__endswith='::pre_echeance').count(), 1)

    def test_echeance_dans_la_fenetre_rappelee_une_fois(self):
        """ASOC85 (C-ASOC-145) — N=5, échéance J+3 (beat raté, délai < N) :
        rappelée une fois puis jamais ; J+10 et J (échue) : jamais."""
        today = casablanca_today()
        self.facture.date_echeance = today + timedelta(days=3)
        self.facture.save(update_fields=['date_echeance'])
        self.assertEqual(pre_echeance_reminders(), 1)
        self.assertEqual(pre_echeance_reminders(), 0)
        self.assertEqual(EmailLog.objects.filter(
            facture=self.facture,
            reference__endswith='::pre_echeance').count(), 1)
        for jours in (10, 0):
            autre = Facture.objects.create(
                company=self.company, reference=f'FAC-{MONTH}-00{jours + 2}',
                client=self.client_obj, statut=Facture.Statut.EMISE,
                montant_ht=Decimal('1000'), montant_tva=Decimal('200'),
                montant_ttc=Decimal('1200'),
                date_echeance=today + timedelta(days=jours))
            self.assertEqual(pre_echeance_reminders(), 0)
            self.assertFalse(EmailLog.objects.filter(facture=autre).exists())

    def test_contestee_manuel_promesse_exclues(self):
        """AMSG32 (C-AMSG-012) — mêmes exclusions que la relance : contestée,
        client MANUEL de sa société, promesse active ⇒ aucun rappel ; seul le
        témoin part ; la contestation levée, elle part au passage suivant.
        Mutant : retirer `facture_relancable` ⇒ la contestée part."""
        from django.core import mail
        from apps.ventes.models import ParametrageRelanceClient
        today = casablanca_today()
        self.facture.date_echeance = today + timedelta(days=2)
        self.facture.save(update_fields=['date_echeance'])

        def emise(n, client, **kw):
            return Facture.objects.create(
                company=self.company, reference=f'FAC-{MONTH}-09{n}',
                client=client, statut=Facture.Statut.EMISE,
                montant_ht=Decimal('1000'), montant_tva=Decimal('200'),
                montant_ttc=Decimal('1200'),
                date_echeance=today + timedelta(days=2), **kw)
        contestee = emise(1, self.client_obj,
                          contestee_le=today - timedelta(days=1),
                          motif_contestation='Travaux non finis')
        manuel = make_client(self.company, email='manuel@example.com')
        ParametrageRelanceClient.objects.create(
            company=self.company, client=manuel,
            mode=ParametrageRelanceClient.Mode.MANUEL)
        f_manuel = emise(2, manuel)
        promesse = emise(3, self.client_obj,
                         exclu_relances_jusquau=today + timedelta(days=10))
        mail.outbox = []
        self.assertEqual(pre_echeance_reminders(), 1)
        self.assertEqual(len(mail.outbox), 1)
        self.assertFalse(EmailLog.objects.filter(
            facture__in=[contestee, f_manuel, promesse],
            reference__endswith='::pre_echeance').exists())
        Facture.objects.filter(pk=contestee.pk).update(contestee_le=None)
        self.assertEqual(pre_echeance_reminders(), 1)
        self.assertEqual(EmailLog.objects.filter(
            reference__endswith='::pre_echeance').count(), 2)
