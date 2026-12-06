"""QJ20 — Appointment model + service tests.

Covers:
  - book_appointment: creates Appointment + chatter entry
  - company forced server-side (never from body)
  - dispatch_appointment_reminder: idempotent + wa.me + in-app
  - Ramadan-aware pacing: suppresses reminder in iftar window
  - send_due_appointment_reminders: only sends for upcoming appointments
  - beat task smoke test
  - company scoping: only your company's appointments visible via API
"""
from datetime import datetime, timedelta

from django.test import TestCase
from django.utils import timezone

from apps.crm.models import Appointment, Lead, LeadActivity
from apps.crm.visites_rdv import (
    book_appointment,
    dispatch_appointment_reminder,
    send_due_appointment_reminders,
)
from apps.crm import horaires
from apps.crm.cadence_visite import CLE_CONFIRMATION, CLE_DEBRIEF
from authentication.models import Company


def _make_company(slug):
    c, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': slug})
    return c


def _make_lead(company):
    # ACRM42 — un rappel n'est marqué envoyé que s'il a PRÉVENU quelqu'un :
    # le lead porte donc un responsable (le cas « personne à prévenir » vit
    # dans tests_acrm_rappels_visite).
    from django.contrib.auth import get_user_model
    owner = get_user_model().objects.create_user(
        username=f'qj20-owner-{company.slug}', password='x', company=company,
        role_legacy='responsable')
    return Lead.objects.create(company=company, nom='TestLead', stage='NEW',
                               owner=owner)


def _future(minutes=120):
    """Return a timezone-aware datetime ``minutes`` from now."""
    return timezone.now() + timedelta(minutes=minutes)


class TestBookAppointment(TestCase):
    """book_appointment service."""

    def setUp(self):
        self.co = _make_company('qj20-book')
        self.lead = _make_lead(self.co)

    def test_creates_appointment(self):
        scheduled = _future(120)
        appt = book_appointment(lead=self.lead, scheduled_at=scheduled, notes='Test')
        self.assertIsNotNone(appt.pk)
        self.assertEqual(appt.lead, self.lead)
        self.assertEqual(appt.company, self.co)
        self.assertEqual(appt.statut, Appointment.Statut.PLANIFIE)
        self.assertEqual(appt.notes, 'Test')
        self.assertFalse(appt.reminder_sent)

    def test_company_forced_from_lead(self):
        """Company must be taken from the lead, never passed separately."""
        scheduled = _future(60)
        appt = book_appointment(lead=self.lead, scheduled_at=scheduled)
        self.assertEqual(appt.company_id, self.lead.company_id)

    def test_chatter_entry_created(self):
        scheduled = _future(60)
        book_appointment(lead=self.lead, scheduled_at=scheduled)
        self.assertTrue(
            LeadActivity.objects.filter(
                lead=self.lead, kind=LeadActivity.Kind.NOTE,
            ).exists()
        )

    def test_reservation_publique_cree_la_visite_technique(self):
        """ACVI63 (D-ACVI-8) — la réservation est LA visite : créée, datée sur
        la fiche, touches du rendez-vous posées ; la 2e la déplace."""
        from apps.crm.models import BookingLink, RelanceEtape
        from apps.crm.visites_rdv import reserver_creneau_public
        from apps.visites.models import VisiteTerrain

        def reserver(jours):
            lien = BookingLink.objects.create(company=self.co, lead=self.lead)
            quand = timezone.now() + timedelta(days=jours)
            reserver_creneau_public(lien.token, scheduled_at=quand)
            return timezone.localtime(quand, horaires.CASABLANCA).date()

        jour = reserver(3)
        visite = VisiteTerrain.objects.get(lead=self.lead)
        self.assertEqual(visite.statut, VisiteTerrain.Statut.BROUILLON)
        self.assertEqual(visite.date_prevue, jour)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.visite_prevue_le, jour)
        touches = RelanceEtape.objects.filter(
            lead=self.lead, statut=RelanceEtape.Statut.A_FAIRE)
        self.assertTrue(touches.filter(cle=CLE_CONFIRMATION).exists())
        self.assertTrue(touches.filter(cle=CLE_DEBRIEF).exists())
        self.assertFalse(LeadActivity.objects.filter(
            lead=self.lead, body__startswith='Visite planifiée le').exists())

        nouveau_jour = reserver(5)
        visite = VisiteTerrain.objects.get(lead=self.lead)
        self.assertEqual(visite.date_prevue, nouveau_jour)

    def test_visite_refusee_laisse_une_note_sur_le_lead(self):
        """ERR-W33-RDV-CHATTER — le RDV existe sans visite : la fiche le dit."""
        from apps.visites.models import VisiteTerrain

        appt = book_appointment(
            lead=self.lead, scheduled_at=timezone.now() - timedelta(days=2))
        self.assertIsNotNone(appt.pk)
        self.assertFalse(VisiteTerrain.objects.filter(lead=self.lead).exists())
        self.assertTrue(LeadActivity.objects.filter(
            lead=self.lead, kind=LeadActivity.Kind.NOTE,
            body__contains='sans visite technique',
        ).exists())

    def test_responsable_desactive_visite_non_assignee_et_note(self):
        """ERR-W33-RDV-CHATTER — réservation publique, responsable désactivé :
        la visite naît sans assigné et le chatter le dit."""
        from apps.visites.models import VisiteTerrain

        self.lead.owner.is_active = False
        self.lead.owner.save(update_fields=['is_active'])
        book_appointment(lead=self.lead, scheduled_at=_future(60 * 24 * 3))
        visite = VisiteTerrain.objects.get(lead=self.lead)
        self.assertIsNone(visite.commercial_id)
        self.assertTrue(LeadActivity.objects.filter(
            lead=self.lead, kind=LeadActivity.Kind.NOTE,
            body__contains='sans assigné',
        ).exists())

    def test_responsable_actif_reste_assigne(self):
        from apps.visites.models import VisiteTerrain

        book_appointment(lead=self.lead, scheduled_at=_future(60 * 24 * 3))
        visite = VisiteTerrain.objects.get(lead=self.lead)
        self.assertEqual(visite.commercial_id, self.lead.owner_id)
        self.assertFalse(LeadActivity.objects.filter(
            lead=self.lead, body__contains='sans assigné').exists())

    def test_requires_scheduled_at(self):
        with self.assertRaises(ValueError):
            book_appointment(lead=self.lead, scheduled_at=None)


class TestDispatchReminder(TestCase):
    """dispatch_appointment_reminder service."""

    def setUp(self):
        self.co = _make_company('qj20-remind')
        self.lead = _make_lead(self.co)

    def _make_appt(self, minutes=30):
        return book_appointment(
            lead=self.lead, scheduled_at=_future(minutes))

    def test_reminder_sent_sets_flag(self):
        appt = self._make_appt()
        result = dispatch_appointment_reminder(appt)
        self.assertTrue(result)
        appt.refresh_from_db()
        self.assertTrue(appt.reminder_sent)

    def test_le_technicien_de_la_visite_recoit_le_rappel(self):
        """Finale L5 (D6) — le technicien de la visite en attente, qui n'est
        pas le responsable du lead, reçoit le rappel avec le lien de SA
        visite ; le responsable garde le sien."""
        from django.contrib.auth import get_user_model
        from apps.notifications.models import Notification
        from apps.visites.models import VisiteTerrain
        technicien = get_user_model().objects.create_user(
            username='qj20-technicien', password='x', company=self.co,
            role_legacy='normal')
        appt = self._make_appt()
        visite = VisiteTerrain.objects.create(
            company=self.co, lead=self.lead, commercial=technicien,
            date_prevue=timezone.localdate() + timedelta(days=1))
        self.assertTrue(dispatch_appointment_reminder(appt))
        recu = Notification.objects.get(
            recipient=technicien, title__startswith='Rappel visite')
        self.assertEqual(recu.link, f'/visites/{visite.pk}')
        self.assertTrue(Notification.objects.filter(
            recipient=self.lead.owner, title__startswith='Rappel visite',
            link=f'/crm/leads/{self.lead.pk}').exists())

    def test_idempotent_already_sent(self):
        appt = self._make_appt()
        appt.reminder_sent = True
        appt.save(update_fields=['reminder_sent'])
        result = dispatch_appointment_reminder(appt)
        self.assertTrue(result)  # returns True (already sent)

    def test_ramadan_iftar_window_suppresses(self):
        """When pacing flag is on and current time is in iftar window, defer."""
        appt = self._make_appt()

        # Patch _ramadan_pacing_enabled and _is_ramadan_iftar_window.
        from apps.crm import visites_rdv
        orig_pacing = visites_rdv._ramadan_pacing_enabled
        orig_window = visites_rdv._is_ramadan_iftar_window
        visites_rdv._ramadan_pacing_enabled = lambda co: True
        visites_rdv._is_ramadan_iftar_window = lambda dt: True
        try:
            result = dispatch_appointment_reminder(appt)
        finally:
            visites_rdv._ramadan_pacing_enabled = orig_pacing
            visites_rdv._is_ramadan_iftar_window = orig_window

        self.assertFalse(result)
        appt.refresh_from_db()
        self.assertFalse(appt.reminder_sent)  # NOT marked sent

    def test_ramadan_pacing_off_sends_normally(self):
        """When pacing flag is off, even during iftar window the reminder goes."""
        appt = self._make_appt()

        from apps.crm import visites_rdv
        orig_pacing = visites_rdv._ramadan_pacing_enabled
        visites_rdv._ramadan_pacing_enabled = lambda co: False
        try:
            result = dispatch_appointment_reminder(appt)
        finally:
            visites_rdv._ramadan_pacing_enabled = orig_pacing

        self.assertTrue(result)
        appt.refresh_from_db()
        self.assertTrue(appt.reminder_sent)

    def test_aucun_numero_ni_lien_client_au_journal(self):
        """AMSG17 — le rappel ne fabrique plus de brouillon wa.me client et
        n'écrit ni le numéro ni le texte du client au journal ; la notification
        interne au responsable reste."""
        from apps.notifications.models import Notification

        self.lead.telephone = '+212661234567'
        self.lead.save(update_fields=['telephone'])
        appt = self._make_appt(minutes=45)
        with self.assertLogs('apps.crm.visites_rdv', level='DEBUG') as journal:
            self.assertTrue(dispatch_appointment_reminder(appt))
        texte = ' | '.join(journal.output)
        for interdit in ('661234567', 'wa.me'):
            self.assertNotIn(interdit, texte)
        self.assertTrue(Notification.objects.filter(
            recipient=self.lead.owner,
            title__startswith='Rappel visite').exists())
        appt.refresh_from_db()
        self.assertTrue(appt.reminder_sent)


class TestSendDueReminders(TestCase):
    """send_due_appointment_reminders filters correctly."""

    def setUp(self):
        self.co = _make_company('qj20-due')
        self.lead = _make_lead(self.co)

    def test_only_upcoming_in_window(self):
        """Only appointments in the next APPOINTMENT_REMINDER_MINUTES minutes are sent.

        AVIS43 — un rendez-vous par LEAD : depuis AVIS5 (D-VIS-2) la visite
        en attente est la seule source du rendez-vous, et un second
        ``book_appointment`` sur le MÊME lead DÉPLACE ce rendez-vous au lieu
        d'en créer un autre (« aucun second rendez-vous »). Trois rendez-vous
        simultanés = trois leads."""
        def _autre_lead(nom):
            return Lead.objects.create(company=self.co, nom=nom, stage='NEW',
                                       owner=self.lead.owner)

        # Within window (30 min from now).
        appt_due = book_appointment(
            lead=self.lead,
            scheduled_at=timezone.now() + timedelta(minutes=30))
        # Too far away (3 hours from now).
        book_appointment(
            lead=_autre_lead('TestLead loin'),
            scheduled_at=timezone.now() + timedelta(hours=3))
        # Past (already gone).
        past_appt = book_appointment(
            lead=_autre_lead('TestLead passé'),
            scheduled_at=timezone.now() - timedelta(hours=1))
        self.assertEqual(
            Appointment.objects.filter(company=self.co).count(), 3)

        sent = send_due_appointment_reminders()

        # Only the due one should have been sent.
        self.assertEqual(sent, 1)
        appt_due.refresh_from_db()
        self.assertTrue(appt_due.reminder_sent)

        past_appt.refresh_from_db()
        self.assertFalse(past_appt.reminder_sent)  # past, not sent

    def test_annule_not_sent(self):
        appt = book_appointment(
            lead=self.lead,
            scheduled_at=timezone.now() + timedelta(minutes=10))
        appt.statut = Appointment.Statut.ANNULE
        appt.save(update_fields=['statut'])

        sent = send_due_appointment_reminders()
        self.assertEqual(sent, 0)

    def test_effectue_not_sent(self):
        appt = book_appointment(
            lead=self.lead,
            scheduled_at=timezone.now() + timedelta(minutes=10))
        appt.statut = Appointment.Statut.EFFECTUE
        appt.save(update_fields=['statut'])

        sent = send_due_appointment_reminders()
        self.assertEqual(sent, 0)

    def test_already_sent_not_resent(self):
        appt = book_appointment(
            lead=self.lead,
            scheduled_at=timezone.now() + timedelta(minutes=10))
        appt.reminder_sent = True
        appt.save(update_fields=['reminder_sent'])

        sent = send_due_appointment_reminders()
        self.assertEqual(sent, 0)

    def test_lead_archive_perdu_ou_supprime_non_rappele(self):
        """ASUP46 — aucun rappel pour le rendez-vous d'un lead archivé, perdu
        ou supprimé ; le témoin (lead actif) est rappelé."""
        from apps.notifications.models import Notification

        morts = []
        for etat in ({'is_archived': True}, {'perdu': True}, {'is_deleted': True}):
            lead = Lead.objects.create(
                company=self.co, nom='Mort', stage='NEW',
                owner=self.lead.owner, **etat)
            morts.append(Appointment.objects.create(
                company=self.co, lead=lead,
                scheduled_at=timezone.now() + timedelta(minutes=20)))
        temoin = Appointment.objects.create(
            company=self.co, lead=self.lead,
            scheduled_at=timezone.now() + timedelta(minutes=20))

        self.assertEqual(send_due_appointment_reminders(), 1)
        temoin.refresh_from_db()
        self.assertTrue(temoin.reminder_sent)
        for appt in morts:
            appt.refresh_from_db()
            self.assertFalse(appt.reminder_sent)
            self.assertFalse(Notification.objects.filter(
                body__contains=f'(RDV #{appt.pk})').exists())


class TestAppointmentCompanyScoping(TestCase):
    """Company FK is always taken from the lead (multi-tenant guard)."""

    def test_company_from_lead(self):
        co1 = _make_company('qj20-scope1')
        co2 = _make_company('qj20-scope2')
        lead1 = _make_lead(co1)
        lead2 = _make_lead(co2)

        book_appointment(lead=lead1, scheduled_at=_future())
        book_appointment(lead=lead2, scheduled_at=_future())

        self.assertEqual(Appointment.objects.filter(company=co1).count(), 1)
        self.assertEqual(Appointment.objects.filter(company=co2).count(), 1)


class TestRamadanHelpers(TestCase):
    """Unit tests for the Ramadan-aware helpers."""

    def test_iftar_window_detected(self):
        """A datetime at 19:00 Casablanca should be in the iftar window."""
        from apps.crm.visites_rdv import _is_ramadan_iftar_window
        # 19:00 Casablanca = 19:00 UTC (Morocco = UTC+0 or UTC+1 — use UTC naive
        # and rely on the implementation's ZoneInfo lookup). Create an aware UTC
        # dt that maps to 19:30 Casablanca (Morocco is UTC+0 in winter).
        import zoneinfo
        tz = zoneinfo.ZoneInfo('Africa/Casablanca')
        dt = datetime(2025, 1, 15, 19, 30, tzinfo=tz)  # 19:30 local
        self.assertTrue(_is_ramadan_iftar_window(dt))

    def test_morning_not_iftar_window(self):
        from apps.crm.visites_rdv import _is_ramadan_iftar_window
        import zoneinfo
        tz = zoneinfo.ZoneInfo('Africa/Casablanca')
        dt = datetime(2025, 1, 15, 9, 0, tzinfo=tz)  # 09:00 local
        self.assertFalse(_is_ramadan_iftar_window(dt))

    def test_pacing_disabled_by_default(self):
        """Without CompanyProfile.ramadan_pacing field, pacing is False."""
        from apps.crm.visites_rdv import _ramadan_pacing_enabled
        co = _make_company('qj20-ramadan')
        # Should not raise; returns False when field absent.
        result = _ramadan_pacing_enabled(co)
        self.assertFalse(result)


class TestQJ20BeatTask(TestCase):
    """Beat task smoke test."""

    def setUp(self):
        self.co = _make_company('qj20-beat')
        self.lead = _make_lead(self.co)

    def test_beat_task_returns_count(self):
        from apps.ventes.scheduled import appointment_reminders
        result = appointment_reminders()
        self.assertIsInstance(result, int)
