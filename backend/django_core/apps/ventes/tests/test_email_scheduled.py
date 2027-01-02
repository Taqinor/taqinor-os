"""Tests N87 (intégration email Brevo) + N88 (capture entrante) + G9 (jobs
planifiés Celery Beat).

Garanties testées :
  - Envoi d'un document = NO-OP sans clé configurée : aucune exception, backend
    locmem/console utilisé, EmailLog consigné + note de chatter sur le devis.
  - L'endpoint facture envoyer-email passe par l'intégration et consigne.
  - La relance (relancer) envoie un email de relance via l'intégration.
  - La capture entrante rattache une réponse au bon document via une référence
    reconnaissable, sinon au client par email, et reste un no-op si rien n'est
    reconnu — sans clé vivante.
  - Le job quotidien bascule une facture impayée échue en `en_retard`, est
    idempotent, et respecte l'échéance par défaut (émission + 30 j).
  - Toute la logique de temps raisonne en Africa/Casablanca.
"""
from datetime import date, timedelta
from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core import mail
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    COMMERCIAL_PERMISSIONS, DIRECTEUR_PERMISSIONS, VIEWER_PERMISSIONS)
from apps.stock.models import Produit
from apps.ventes.inbound_email import _notify_devis_reply
from apps.ventes.models import (
    Devis, DevisActivity, EmailLog, Facture, FollowupLevel, LigneFacture,
    Paiement, RelanceLog,
)
from authentication.models import Company

User = get_user_model()

LOCMEM = 'django.core.mail.backends.locmem.EmailBackend'


def make_company(slug='email-co', nom='Email Co'):
    from authentication.models import Company
    return Company.objects.get_or_create(slug=slug, defaults={'nom': nom})[0]


@override_settings(EMAIL_BACKEND=LOCMEM)
class TestEmailService(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = User.objects.create_user(
            username='emresp', password='x', role_legacy='responsable',
            company=self.company)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Acheteur', email='acheteur@example.ma',
            telephone='+212600000001')
        self.produit = Produit.objects.create(
            company=self.company, nom='Onduleur', sku='OND-E',
            prix_vente=Decimal('5000'), quantite_stock=10, tva=Decimal('20.00'))
        self.devis = Devis.objects.create(
            company=self.company, reference='DEV-EM-0001',
            client=self.client_obj, statut=Devis.Statut.ENVOYE,
            taux_tva=Decimal('20.00'))
        self.facture = Facture.objects.create(
            company=self.company, reference='FAC-EM-0001',
            client=self.client_obj, statut=Facture.Statut.EMISE,
            taux_tva=Decimal('20.00'),
            date_echeance=date.today() - timedelta(days=10))
        LigneFacture.objects.create(
            facture=self.facture, produit=self.produit, designation='Onduleur',
            quantite=Decimal('1'), prix_unitaire=Decimal('5000'),
            taux_tva=Decimal('20.00'))

    def test_send_document_no_key_is_noop_but_logged(self):
        """Sans clé configurée (backend locmem), l'envoi ne lève pas, consigne
        l'EmailLog et ajoute une note au chatter du devis."""
        from apps.ventes.email_service import send_document_email
        log = send_document_email(self.devis, user=self.user)
        self.assertEqual(log.statut, EmailLog.Statut.ENVOYE)
        self.assertEqual(log.direction, EmailLog.Direction.SORTANT)
        self.assertEqual(log.to_email, 'acheteur@example.ma')
        self.assertEqual(log.devis_id, self.devis.id)
        self.assertEqual(log.company_id, self.company.id)
        # Le backend locmem a « reçu » le message (no-op réseau).
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn('DEV-EM-0001', mail.outbox[0].subject)
        # Note de chatter posée sur le devis.
        self.assertTrue(DevisActivity.objects.filter(
            devis=self.devis, kind=DevisActivity.Kind.NOTE).exists())

    def test_send_document_without_email_is_echec_no_crash(self):
        self.client_obj.email = ''
        self.client_obj.save(update_fields=['email'])
        from apps.ventes.email_service import send_document_email
        log = send_document_email(self.facture, user=self.user)
        self.assertEqual(log.statut, EmailLog.Statut.ECHEC)
        self.assertEqual(len(mail.outbox), 0)

    def test_is_email_configured_false_on_console_and_locmem(self):
        from apps.ventes import email_service
        # locmem (test) et console (défaut) ne comptent pas comme « configuré ».
        self.assertFalse(email_service.is_email_configured())

    @override_settings(
        EMAIL_BACKEND='anymail.backends.sendinblue.EmailBackend',
        ANYMAIL={'SENDINBLUE_API_KEY': 'brevo-key'})
    def test_is_email_configured_true_with_brevo_key(self):
        from apps.ventes import email_service
        self.assertTrue(email_service.is_email_configured())

    def test_facture_envoyer_email_endpoint_routes_through_integration(self):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        resp = api.post(
            f'/api/django/ventes/factures/{self.facture.id}/envoyer-email/',
            {}, format='json')
        self.assertEqual(resp.status_code, 202, resp.data)
        self.assertTrue(EmailLog.objects.filter(
            facture=self.facture,
            direction=EmailLog.Direction.SORTANT).exists())

    def test_relancer_sends_relance_email(self):
        # AUD129 — l'envoi est désormais un OPT-IN explicite : `envoyer_email`
        # absent ne doit RIEN envoyer (cf. test_aud129_relance_consigner).
        FollowupLevel.objects.create(
            company=self.company, ordre=1, nom='Rappel', delai_jours=7,
            message='Merci de régulariser.')
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        resp = api.post(
            f'/api/django/ventes/factures/{self.facture.id}/relancer/',
            {'niveau': 1, 'note': 'rappel', 'envoyer_email': True},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertTrue(RelanceLog.objects.filter(facture=self.facture).exists())
        self.assertTrue(EmailLog.objects.filter(
            facture=self.facture,
            direction=EmailLog.Direction.SORTANT).exists())
        self.assertEqual(len(mail.outbox), 1)

    def test_emails_thread_endpoint(self):
        from apps.ventes.email_service import send_document_email
        send_document_email(self.facture, user=self.user)
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        resp = api.get(
            f'/api/django/ventes/factures/{self.facture.id}/emails/')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(len(resp.data), 1)


class TestInboundEmail(TestCase):
    def setUp(self):
        self.company = make_company()
        self.client_obj = Client.objects.create(
            company=self.company, nom='Répondeur', email='client@example.ma')
        self.facture = Facture.objects.create(
            company=self.company, reference='FAC-IN-0007',
            client=self.client_obj, statut=Facture.Statut.EMISE,
            taux_tva=Decimal('20.00'))

    def test_extract_reference(self):
        from apps.ventes.inbound_email import extract_reference
        self.assertEqual(
            extract_reference('Re: votre FAC-IN-0007 reçue'), 'FAC-IN-0007')
        self.assertEqual(extract_reference('rien ici'), '')

    def test_capture_attaches_to_document_by_reference(self):
        from apps.ventes.inbound_email import capture_inbound_email
        log = capture_inbound_email(
            from_email='client@example.ma',
            subject='Re: FAC-IN-0007', body='Merci, bien reçue.',
            company=self.company)
        self.assertIsNotNone(log)
        self.assertEqual(log.facture_id, self.facture.id)
        self.assertEqual(log.client_id, self.client_obj.id)
        self.assertEqual(log.direction, EmailLog.Direction.ENTRANT)
        self.assertEqual(log.statut, EmailLog.Statut.RECU)

    def test_capture_falls_back_to_client_email(self):
        from apps.ventes.inbound_email import capture_inbound_email
        log = capture_inbound_email(
            from_email='client@example.ma', subject='Bonjour',
            body='Sans référence', company=self.company)
        self.assertIsNotNone(log)
        self.assertIsNone(log.facture_id)
        self.assertEqual(log.client_id, self.client_obj.id)

    def test_capture_noop_when_nothing_recognized(self):
        from apps.ventes.inbound_email import capture_inbound_email
        log = capture_inbound_email(
            from_email='inconnu@nowhere.test', subject='?', body='?',
            company=self.company)
        self.assertIsNone(log)
        self.assertEqual(EmailLog.objects.count(), 0)

    def test_inbound_not_configured_by_default(self):
        from apps.ventes import inbound_email
        self.assertFalse(inbound_email.is_inbound_configured())


@override_settings(EMAIL_BACKEND=LOCMEM)
class TestScheduledJobs(TestCase):
    def setUp(self):
        self.company = make_company()
        self.client_obj = Client.objects.create(
            company=self.company, nom='Débiteur', email='deb@example.ma')
        self.produit = Produit.objects.create(
            company=self.company, nom='Panneau', sku='PAN-S',
            prix_vente=Decimal('1000'), quantite_stock=10, tva=Decimal('20.00'))

    def _facture(self, ref, echeance, statut=Facture.Statut.EMISE):
        f = Facture.objects.create(
            company=self.company, reference=ref, client=self.client_obj,
            statut=statut, taux_tva=Decimal('20.00'), date_echeance=echeance)
        LigneFacture.objects.create(
            facture=f, produit=self.produit, designation='Panneau',
            quantite=Decimal('1'), prix_unitaire=Decimal('1000'),
            taux_tva=Decimal('20.00'))
        return f

    def test_overdue_job_flips_unpaid_overdue_facture(self):
        from apps.ventes.scheduled import check_overdue_factures
        f = self._facture('FAC-OV-0001', date.today() - timedelta(days=5))
        n = check_overdue_factures()
        self.assertEqual(n, 1)
        f.refresh_from_db()
        self.assertEqual(f.statut, Facture.Statut.EN_RETARD)

    def test_aucun_envoi_client_planifie_le_week_end(self):
        """AMSG43 (C-AMSG-032) — 1er niveau tombant un dimanche (échéance
        01/03/2026 + 7 j = dim. 08/03) ⇒ lundi 09/03 ; les trois beats de
        messages client ne courent que du lundi au vendredi. Mutant : retirer
        `prochain_jour_ouvre` d'`amorcer_cadence` ⇒ dimanche posé."""
        from apps.ventes.models import FollowupLevel
        from apps.ventes.scheduled import check_overdue_factures
        from erp_agentique.celery import app
        FollowupLevel.objects.create(
            company=self.company, ordre=1, nom='Rappel', delai_jours=7)
        f = self._facture('FAC-WE-0001', date(2026, 3, 1))
        self.assertEqual(check_overdue_factures(), 1)
        f.refresh_from_db()
        self.assertEqual(f.prochaine_relance, date(2026, 3, 9))
        beats = app.conf.beat_schedule
        semaine = {1, 2, 3, 4, 5}  # crontab : 0 = dimanche
        for cle in ('ventes-relance-reminders', 'ventes-pre-echeance-reminders',
                    'ventes-releve-mensuel-reminders'):
            self.assertEqual(beats[cle]['schedule'].day_of_week, semaine, cle)
        self.assertEqual(
            beats['ventes-releve-mensuel-reminders']['schedule'].day_of_month,
            set(range(1, 8)))  # AMSG107 — réaligné (1-7)

    def test_releve_premier_jour_ouvre_toujours_dans_le_beat(self):
        """AMSG107 — pour chaque mois de 2026 à 2031, avec les fériés fixes du
        1er janvier et du 1er mai, le premier jour ouvré tombe dans le
        `day_of_month` et le `day_of_week` du beat du relevé mensuel (le
        01/01/2027, vendredi férié, part le lundi 04/01). Mutant : rétablir
        `day_of_month='1-3'` ⇒ échec."""
        from apps.notifications.calendar_utils import prochain_jour_ouvre
        from apps.notifications.models import Holiday
        from erp_agentique.celery import app
        for mois, nom in ((1, 'Nouvel an'), (5, 'Fête du travail')):
            Holiday.objects.create(
                company=self.company, date=date(2026, mois, 1), nom=nom,
                recurrent_annuel=True)
        plan = app.conf.beat_schedule['ventes-releve-mensuel-reminders']['schedule']
        for annee in range(2026, 2032):
            for mois in range(1, 13):
                jour = prochain_jour_ouvre(date(annee, mois, 1), self.company)
                self.assertIn(jour.day, plan.day_of_month, jour)
                self.assertIn((jour.weekday() + 1) % 7, plan.day_of_week, jour)

    def test_envois_facturation_programmes_a_8h30(self):
        """AMSG44 (C-AMSG-032, D-AMSG-1 = fenetre_commerciale) — relances,
        rappels avant échéance et relevés mensuels partent à 08:30 heure de
        Casablanca, comme les messages commerciaux ; jours inchangés (AMSG43).
        Mutant : remettre `crontab(hour=7, minute=0)` ⇒ échec."""
        from erp_agentique.celery import app
        self.assertEqual(app.conf.timezone, 'Africa/Casablanca')
        self.assertFalse(app.conf.enable_utc)
        beats = app.conf.beat_schedule
        for cle in ('ventes-relance-reminders', 'ventes-pre-echeance-reminders',
                    'ventes-releve-mensuel-reminders'):
            self.assertEqual(beats[cle]['schedule'].hour, {8}, cle)
            self.assertEqual(beats[cle]['schedule'].minute, {30}, cle)
            self.assertEqual(
                beats[cle]['schedule'].day_of_week, {1, 2, 3, 4, 5}, cle)

    def test_overdue_job_is_idempotent(self):
        from apps.ventes.scheduled import check_overdue_factures
        self._facture('FAC-OV-0002', date.today() - timedelta(days=5))
        self.assertEqual(check_overdue_factures(), 1)
        # Deuxième passage : déjà en retard → 0 nouvelle bascule.
        self.assertEqual(check_overdue_factures(), 0)

    def test_overdue_job_ignores_paid_facture(self):
        from apps.ventes.scheduled import check_overdue_factures
        f = self._facture('FAC-OV-0003', date.today() - timedelta(days=5))
        Paiement.objects.create(
            company=self.company, facture=f, montant=Decimal('1200'),
            date_paiement=date.today())
        self.assertEqual(check_overdue_factures(), 0)
        f.refresh_from_db()
        self.assertEqual(f.statut, Facture.Statut.EMISE)

    def test_facture_soldee_pendant_le_passage_reste_soldee(self):
        """ACEL68 (C-ACEL-010) — un encaissement total committé entre la
        sélection et l'écriture (course injectée sur `_echeance_effective`)
        laisse la facture hors « en retard » ; une promesse tenue pendant le
        passage de 07:00 n'est pas écrite « rompue ». Mutant : retirer la
        relecture sous verrou ⇒ échec."""
        from unittest.mock import patch
        from apps.ventes import scheduled
        from apps.ventes.models import PromessePaiement
        f = self._facture('FAC-ACEL68-1', date.today() - timedelta(days=5))
        vrai = scheduled._echeance_effective
        payee = []

        def _course(facture, today):
            if not payee:
                payee.append(Paiement.objects.create(
                    company=self.company, facture=f, montant=Decimal('1200'),
                    date_paiement=date.today()))
            return vrai(facture, today)
        statut_avant = Facture.objects.get(pk=f.pk).statut
        with patch.object(scheduled, '_echeance_effective', _course):
            self.assertEqual(scheduled.check_overdue_factures(), 0)
        f.refresh_from_db()
        self.assertNotEqual(f.statut, Facture.Statut.EN_RETARD)
        self.assertEqual(f.statut, statut_avant)
        self.assertEqual(scheduled.check_overdue_factures(), 0)

        g = self._facture('FAC-ACEL68-2', date.today() - timedelta(days=5))
        promesse = PromessePaiement.objects.create(
            company=self.company, facture=g, montant_promis=Decimal('1200'),
            date_promise=date.today() - timedelta(days=1),
            statut=PromessePaiement.Statut.EN_COURS)
        vraie_honoree = scheduled._promesse_honoree
        tenue = []

        def _course_promesse(prom, facture):
            if not tenue:
                tenue.append(Paiement.objects.create(
                    company=self.company, facture=g, montant=Decimal('1200'),
                    date_paiement=date.today()))
            return vraie_honoree(prom, facture)
        with patch.object(scheduled, '_promesse_honoree', _course_promesse):
            self.assertEqual(
                scheduled._check_promesses_expirees(date.today()), 0)
        promesse.refresh_from_db()
        self.assertEqual(promesse.statut, PromessePaiement.Statut.TENUE)

    def test_overdue_default_echeance_is_issue_plus_30_days(self):
        """Sans date_echeance, l'échéance par défaut = émission + 30 j.

        date_emission est auto_now_add (= aujourd'hui) → l'échéance par défaut
        est dans le futur → la facture ne doit PAS basculer."""
        from apps.ventes.scheduled import check_overdue_factures
        f = self._facture('FAC-OV-0004', None)
        self.assertEqual(check_overdue_factures(), 0)
        f.refresh_from_db()
        self.assertEqual(f.statut, Facture.Statut.EMISE)
        # En forçant l'émission à il y a 31 jours, la facture devient échue.
        Facture.objects.filter(pk=f.pk).update(
            date_emission=date.today() - timedelta(days=31))
        self.assertEqual(check_overdue_factures(), 1)
        f.refresh_from_db()
        self.assertEqual(f.statut, Facture.Statut.EN_RETARD)

    def test_relance_reminders_sends_and_consumes_date(self):
        from apps.ventes.scheduled import relance_reminders
        FollowupLevel.objects.create(
            company=self.company, ordre=1, nom='Rappel', delai_jours=7,
            message='Merci de régler.')
        f = self._facture('FAC-RM-0001', date.today() - timedelta(days=20))
        Facture.objects.filter(pk=f.pk).update(
            prochaine_relance=date.today() - timedelta(days=1))
        n = relance_reminders()
        self.assertEqual(n, 1)
        f.refresh_from_db()
        self.assertIsNone(f.prochaine_relance)
        self.assertTrue(RelanceLog.objects.filter(facture=f).exists())
        self.assertEqual(len(mail.outbox), 1)
        # Idempotence : la date consommée → pas de second envoi.
        self.assertEqual(relance_reminders(), 0)

    def test_beats_recouvrement_requetes_constantes(self):
        """AARG43 (C-AARG-046) — les trois beats de recouvrement préchargent
        tout ce que lit `montant_exigible` : les lectures des notes de débit,
        retenues et affectations ne grandissent plus avec le nombre de
        factures (2 puis 5)."""
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        from apps.ventes.scheduled import (
            check_overdue_factures, pre_echeance_reminders, relance_reminders,
        )
        tables = ('ventes_notedebit', 'ventes_retenuesubie',
                  'ventes_affectationpaiement')
        FollowupLevel.objects.create(
            company=self.company, ordre=1, nom='Rappel', delai_jours=7,
            message='Merci de régler.')
        n_ref = [0]

        def _lectures(beat, nb, statut, echeance, relance=None):
            # Les factures du tour précédent sortent des trois beats.
            Facture.objects.filter(company=self.company).update(
                statut=Facture.Statut.ANNULEE)
            for _ in range(nb):
                n_ref[0] += 1
                f = self._facture(f'FAC-AARG43-{n_ref[0]:04d}', echeance,
                                  statut=statut)
                if relance:
                    Facture.objects.filter(pk=f.pk).update(
                        prochaine_relance=relance)
            # AARG58 : le rendu du PDF joint n'est pas ce que ce test borne.
            from unittest.mock import patch
            with patch('apps.ventes.email_service._document_pdf',
                       return_value=(b'%PDF', 'x.pdf')),                     CaptureQueriesContext(connection) as ctx:
                beat()
            return sum(1 for q in ctx.captured_queries
                       if any(t in q['sql'] for t in tables))

        passe = date.today() - timedelta(days=20)
        cas = (
            (check_overdue_factures, Facture.Statut.EMISE, passe, None),
            (relance_reminders, Facture.Statut.EN_RETARD, passe,
             date.today() - timedelta(days=1)),
            (pre_echeance_reminders, Facture.Statut.EMISE,
             date.today() + timedelta(days=40), None),
        )
        for beat, statut, echeance, relance in cas:
            with self.subTest(beat=beat.__name__):
                self.assertEqual(
                    _lectures(beat, 2, statut, echeance, relance),
                    _lectures(beat, 5, statut, echeance, relance))

    def test_casablanca_today_is_a_date(self):
        from apps.ventes.scheduled import casablanca_today, CASABLANCA_TZ
        self.assertEqual(CASABLANCA_TZ, 'Africa/Casablanca')
        self.assertIsInstance(casablanca_today(), date)

    @override_settings(DEVIS_NUDGE_DAYS=[2, 5, 10], CACHES={'default': {
        'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}})
    def test_relance_devis_vendeur_inactif_va_au_responsable_actif(self):
        """ASOC90 (C-ASOC-001) — relance J+2 et engagement d'un devis d'un
        vendeur inactif : au responsable actif du lead, jamais à l'inactif ;
        lead sans responsable actif ⇒ managers en in-app, 0 e-mail."""
        from unittest.mock import patch

        from django.utils import timezone
        from apps.crm.models import Lead
        from apps.notifications.models import Notification
        from apps.ventes.models import DevisNudgeLog
        from apps.ventes.scheduled import engagement_followup_engine
        from apps.ventes.services import send_devis_followup_nudges
        inactif = User.objects.create_user(
            username='asoc90_a', password='x', company=self.company,
            email='a-asoc90@example.ma', is_active=False)
        actif = User.objects.create_user(
            username='asoc90_b', password='x', company=self.company,
            email='b-asoc90@example.ma', role_legacy='commercial')
        manager = User.objects.create_user(
            username='asoc90_m', password='x', company=self.company,
            email='m-asoc90@example.ma', role_legacy='admin')

        def _devis(ref, owner):
            return Devis.objects.create(
                company=self.company, reference=ref, client=self.client_obj,
                lead=Lead.objects.create(
                    company=self.company, nom=f'Lead {ref}', owner=owner),
                statut=Devis.Statut.ENVOYE, taux_tva=Decimal('20'),
                created_by=inactif,
                date_envoi=timezone.now() - timedelta(days=2))

        devis = _devis('DEV-ASOC90-1', actif)
        mail.outbox = []
        with patch('apps.ventes.email_service.is_email_configured',
                   return_value=True):
            send_devis_followup_nudges()
        self.assertEqual([m.to for m in mail.outbox], [[actif.email]])
        self.assertEqual(DevisNudgeLog.objects.filter(devis=devis).count(), 1)
        engagement_followup_engine()
        relances = Notification.objects.filter(event_type='devis_nudge_due')
        self.assertTrue(relances.filter(recipient=actif).exists())
        self.assertFalse(relances.filter(recipient=inactif).exists())
        # Lead sans responsable actif ⇒ managers en in-app, aucun e-mail.
        _devis('DEV-ASOC90-2', None)
        mail.outbox = []
        relances.delete()
        with patch('apps.ventes.email_service.is_email_configured',
                   return_value=True):
            send_devis_followup_nudges()
        self.assertEqual(mail.outbox, [])
        self.assertEqual(list(relances.values_list('recipient', flat=True)),
                         [manager.pk])


@override_settings(EMAIL_BACKEND='django.core.mail.backends.console.EmailBackend')
class TestQW8EmailConfigBugfix(TestCase):
    """QW8 — is_email_configured() checked a key (ANYMAIL['BREVO_API_KEY'])
    that settings/base.py NEVER sets (the env var BREVO_API_KEY is stored
    under ANYMAIL['SENDINBLUE_API_KEY']). Even with EMAIL_BACKEND left on
    console (the actual default), a real Brevo key must be detected as
    configured."""

    @override_settings(ANYMAIL={'SENDINBLUE_API_KEY': 'real-brevo-key', 'SENDGRID_API_KEY': ''})
    def test_sendinblue_key_on_console_backend_is_not_configured(self):
        """ADEP34 — la clé Brevo est bien LUE (sous SENDINBLUE_API_KEY, QW8),
        mais sur le backend console rien ne part : « non configuré »."""
        from apps.ventes import email_service
        self.assertFalse(email_service.is_email_configured())

    @override_settings(
        ANYMAIL={'SENDINBLUE_API_KEY': 'real-brevo-key', 'SENDGRID_API_KEY': ''},
        EMAIL_BACKEND='anymail.backends.sendinblue.EmailBackend')
    def test_sendinblue_key_detected_on_sending_backend(self):
        from apps.ventes import email_service
        self.assertTrue(email_service.is_email_configured())

    @override_settings(
        ANYMAIL={'SENDINBLUE_API_KEY': '', 'SENDGRID_API_KEY': 'sg-key'},
        EMAIL_BACKEND='anymail.backends.sendgrid.EmailBackend')
    def test_sendgrid_key_also_detected(self):
        from apps.ventes import email_service
        self.assertTrue(email_service.is_email_configured())

    @override_settings(ANYMAIL={'SENDINBLUE_API_KEY': '', 'SENDGRID_API_KEY': ''})
    def test_no_key_stays_unconfigured_on_console(self):
        from apps.ventes import email_service
        self.assertFalse(email_service.is_email_configured())


class TestQW8CallbackEmailDefaultOn(TestCase):
    """QW8 — a phone_ok callback fires an outbound email when configured
    (email channel defaults ON for lead_callback_requested, unlike the
    generic notification default of email=False)."""

    def setUp(self):
        self.company = make_company(slug='qw8-callback-co', nom='QW8 Callback Co')
        from apps.roles.models import Role
        role = Role.objects.create(
            company=self.company, nom='Commercial QW8', permissions=['crm_voir'])
        self.owner = User.objects.create_user(
            username='qw8_owner', password='x', company=self.company,
            role=role, email='owner@example.com')

    @override_settings(
        EMAIL_BACKEND=LOCMEM,
        ANYMAIL={'SENDINBLUE_API_KEY': 'real-brevo-key', 'SENDGRID_API_KEY': ''})
    def test_configured_prod_fires_callback_email(self):
        from apps.crm.models import Lead
        from apps.crm.services import notify_lead_callback_requested

        lead = Lead.objects.create(
            company=self.company, nom='Prospect QW8', telephone='+212600998877',
            owner=self.owner, contact_preference=Lead.ContactPreference.PHONE_OK)
        with self.captureOnCommitCallbacks(execute=True):  # APAR18
            notify_lead_callback_requested(lead)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn('owner@example.com', mail.outbox[0].to)

    @override_settings(EMAIL_BACKEND=LOCMEM, ANYMAIL={'SENDINBLUE_API_KEY': '', 'SENDGRID_API_KEY': ''})
    def test_unconfigured_never_sends_but_never_crashes(self):
        from apps.crm.models import Lead
        from apps.crm.services import notify_lead_callback_requested

        lead = Lead.objects.create(
            company=self.company, nom='Prospect QW8b', telephone='+212600998866',
            owner=self.owner, contact_preference=Lead.ContactPreference.PHONE_OK)
        with self.captureOnCommitCallbacks(execute=True):  # APAR18
            notify_lead_callback_requested(lead)
        self.assertEqual(len(mail.outbox), 0)

    @override_settings(
        EMAIL_BACKEND=LOCMEM,
        ANYMAIL={'SENDINBLUE_API_KEY': 'real-brevo-key', 'SENDGRID_API_KEY': ''})
    def test_lead_new_ouvre_aussi_l_email_depuis_mry3(self):
        # QW8 n'ouvrait le canal email par défaut QUE pour le rappel. MRY3
        # (2026-09, décision fondateur) l'ouvre AUSSI pour `lead_new` :
        # l'arrivée d'un lead est l'événement le plus périssable du CRM, elle
        # ne doit pas rester une simple ligne in-app. Le défaut GÉNÉRIQUE, lui,
        # reste email=False — c'est ce que garde le test suivant.
        from apps.crm.models import Lead
        from apps.crm.services import notify_new_lead

        lead = Lead.objects.create(
            company=self.company, nom='Prospect générique',
            telephone='+212600998855', owner=self.owner)
        with self.captureOnCommitCallbacks(execute=True):  # APAR18
            notify_new_lead(lead)
        self.assertEqual(len(mail.outbox), 1)

    def test_le_defaut_generique_reste_email_off(self):
        """Seuls les événements de `EVENT_DEFAULT_OVERRIDES` ouvrent l'email —
        la liste n'est jamais devenue un défaut global."""
        from apps.notifications.services import (
            DEFAULT_PREFS, EVENT_DEFAULT_OVERRIDES, default_prefs_for,
        )
        self.assertFalse(DEFAULT_PREFS['email'])
        self.assertFalse(default_prefs_for('stock_low')['email'])
        self.assertIn('lead_new', EVENT_DEFAULT_OVERRIDES)


# Liste des devis : l'adresse e-mail du client ne sort que pour un rôle qui peut lire la
# fiche client ; les autres reçoivent ``client_a_email``. Réponses HTTP réelles : liste,
# détail, « Envoyer par email » et historique.
ADRESSE = 'client.secret@exemple.ma'
URL = '/api/django/ventes/devis/'
VENTES = ['ventes_voir', 'ventes_modifier']
#: (nom du rôle, droits, l'adresse est-elle lisible ?)
ROLES = (
    ('Directeur', DIRECTEUR_PERMISSIONS, True),
    ('Commercial', COMMERCIAL_PERMISSIONS, True),
    ('Lecture seule', VIEWER_PERMISSIONS, True),
    ('Ventes et fiches clients', VENTES + ['crm_voir', 'client_pii_voir'], True),
    ('SAV et fiches clients', VENTES + ['sav_voir', 'client_pii_voir'], True),
    ('Ventes sans fiches clients', VENTES + ['client_pii_voir'], False),
    ('Ventes, fiches sans coordonnées', VENTES + ['crm_voir'], False),
    ('Ventes seules', VENTES, False),
)


class EmailClientParRoleTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Adresse par rôle SARL')
        self.client_avec = Client.objects.create(
            company=self.company, nom='Avec', prenom='Adresse', email=ADRESSE)
        self.client_sans = Client.objects.create(company=self.company, nom='Sans', prenom='Adresse')
        self.avec, self.sans = (
            Devis.objects.create(company=self.company, client=c, reference=f'DEV-MAIL-{i}')
            for i, c in enumerate((self.client_avec, self.client_sans)))

    def _api(self, nom, droits):
        role = Role.objects.create(company=self.company, nom=nom, permissions=list(droits))
        api = APIClient()
        user = User.objects.create_user(
            username=f'mail_{role.pk}', password='x', company=self.company, role=role,
            role_legacy='responsable')
        # Certains rôles ne voient que leurs devis : ceux du test sont les leurs.
        Devis.objects.filter(company=self.company).update(created_by=user)
        api.force_authenticate(user)
        return api

    def _liste(self, api):
        reponse = api.get(URL)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        return reponse, {ligne['id']: ligne for ligne in reponse.json()['results']}

    def test_liste_et_detail_par_role(self):
        for nom, droits, lisible in ROLES:
            with self.subTest(role=nom):
                api = self._api(nom, droits)
                reponse, lignes = self._liste(api)
                detail = api.get(f'{URL}{self.avec.pk}/')
                self.assertEqual(detail.status_code, 200, detail.content)
                for corps in (lignes[self.avec.pk], detail.json()):
                    self.assertEqual(corps['client_email'], ADRESSE if lisible else None)
                    self.assertIs(corps['client_a_email'], True)
                self.assertIs(lignes[self.sans.pk]['client_a_email'], False)
                for brut in (reponse, detail):
                    self.assertEqual(ADRESSE in brut.content.decode(), lisible)

    def test_compte_sans_role_fin_garde_l_adresse(self):
        api = APIClient()
        api.force_authenticate(User.objects.create_user(
            username='mail_ancien', password='x', company=self.company, role_legacy='responsable'))
        self.assertEqual(self._liste(api)[1][self.avec.pk]['client_email'], ADRESSE)

    def test_envoyer_sans_voir_l_adresse_part_au_client_et_ne_la_dit_pas(self):
        for nom, droits, lisible in (ROLES[3], ROLES[-1]):
            with self.subTest(role=nom), patch(
                    'apps.ventes.views.devis_envoi._envoi_atomique', return_value='devis.pdf') as envoi:
                reponse = self._api(nom, droits).post(
                    f'{URL}{self.avec.pk}/envoyer-email/', {}, format='json')
                self.assertEqual(reponse.status_code, 200, reponse.content)
                self.assertEqual(envoi.call_args.args[2], ADRESSE)
                self.assertEqual(ADRESSE in reponse.content.decode(), lisible)

    def test_historique_par_role_apres_un_envoi_reel(self):
        """La note est écrite par l'envoi lui-même ; seule sa lecture change, jamais la ligne en base."""
        for nom, droits, lisible in ROLES:
            with self.subTest(role=nom):
                DevisActivity.objects.filter(devis=self.avec).delete()
                # Un autre envoie : la lecture seule lit l'historique, elle n'envoie pas.
                envoyeur = self._api(f'Envoyeur pour {nom}', DIRECTEUR_PERMISSIONS)
                with patch('apps.ventes.views.devis_envoi._envoi_atomique', return_value='devis.pdf'):
                    envoi = envoyeur.post(f'{URL}{self.avec.pk}/envoyer-email/', {}, format='json')
                self.assertEqual(envoi.status_code, 200, envoi.content)
                _notify_devis_reply(self.avec, ADRESSE, 'Votre offre')
                en_base = list(self.avec.activites.values_list('body', flat=True))
                reponse = self._api(nom, droits).get(f'{URL}{self.avec.pk}/historique/')
                self.assertEqual(reponse.status_code, 200, reponse.content)
                servis = [ligne['body'] for ligne in reponse.json()]
                envoye = next(b for b in servis if b.startswith('Email du devis'))
                recue = next(b for b in servis if b.startswith('Réponse email'))
                if lisible:
                    self.assertEqual(envoye, f'Email du devis DEV-MAIL-0 — envoyé (à {ADRESSE}).')
                    self.assertEqual(recue, f'Réponse email reçue de {ADRESSE} : « Votre offre »')
                else:
                    self.assertEqual(envoye, 'Email du devis DEV-MAIL-0 — envoyé (adresse masquée).')
                    self.assertEqual(recue, 'Réponse email reçue (adresse masquée) : « Votre offre »')
                    self.assertNotIn(ADRESSE, reponse.content.decode())
                self.assertEqual(
                    list(self.avec.activites.values_list('body', flat=True)), en_base)
                self.assertTrue(all(ADRESSE in b for b in en_base if 'mail' in b))

    def test_historique_autres_notes_et_echec_d_envoi(self):
        """Une note tapée à la main ne perd que l'adresse du client ; un échec d'envoi se lit toujours."""
        for corps in (f"Email du devis DEV-MAIL-0 — échec d'envoi (à {ADRESSE}).",
                      f'Le client écrit depuis {ADRESSE.upper()} (à rappeler lundi).',
                      'Remise accordée (à valider).'):
            DevisActivity.objects.create(
                company=self.company, devis=self.avec, kind=DevisActivity.Kind.NOTE, body=corps)
        reponse = self._api(*ROLES[-1][:2]).get(f'{URL}{self.avec.pk}/historique/')
        self.assertCountEqual([ligne['body'] for ligne in reponse.json()], [
            "Email du devis DEV-MAIL-0 — échec d'envoi (adresse masquée).",
            'Le client écrit depuis (adresse masquée) (à rappeler lundi).',
            'Remise accordée (à valider).'])
