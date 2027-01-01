"""Un « à faire » traité depuis sa fiche quitte la cloche et le push."""
import datetime

from rest_framework.test import APIClient

from apps.crm.models import Lead, LeadActivity

from .models import Notification
from .services import livrer_notifications_differees, notify
from .tests_signals import SocleRoles
from .types_evenements import EventType

BASE = '/api/django/notifications/notifications/'


class TraiteesTests(SocleRoles):
    def setUp(self):
        super().setUp()
        self.lead = Lead.objects.create(company=self.company, nom='Essai')
        Notification.objects.all().delete()

    def prevenir(self, user, event_type, link):
        return notify(user, event_type, 'T', link=link, company=self.company)

    def ouvertes(self, user):
        return set(Notification.objects.filter(
            recipient=user, terminee_le__isnull=True,
        ).values_list('event_type', flat=True))

    def activite(self, kind, user):
        return LeadActivity.objects.create(
            company=self.company, lead=self.lead, kind=kind, user=user,
            body='x')

    def test_un_appel_note_sur_la_fiche_termine_la_ligne_chez_tous(self):
        lien = f'/crm/leads?lead={self.lead.pk}'
        for user in (self.commercial, self.directeur):
            self.prevenir(user, EventType.LEAD_NON_CONTACTE, lien)
        self.prevenir(self.commercial, EventType.CHAT_MENTION, lien)
        autre = self.prevenir(
            self.commercial, EventType.LEAD_NON_CONTACTE, f'{lien}0')

        self.activite(LeadActivity.Kind.NOTE, self.directeur)
        self.assertIn(EventType.LEAD_NON_CONTACTE, self.ouvertes(self.directeur))
        self.activite(LeadActivity.Kind.APPEL, self.commercial)
        self.assertEqual(self.ouvertes(self.directeur), set())
        self.assertIn(EventType.CHAT_MENTION, self.ouvertes(self.commercial))
        autre.refresh_from_db()
        self.assertIsNone(autre.terminee_le)

    def test_une_ligne_retenue_par_la_nuit_et_traitee_ne_part_jamais(self):
        retenue = self.prevenir(
            self.commercial, EventType.LEAD_NON_CONTACTE,
            f'/crm/leads?lead={self.lead.pk}')
        heure = retenue.created_at + datetime.timedelta(hours=8)
        Notification.objects.filter(pk=retenue.pk).update(
            programmee_pour=heure)
        self.activite(LeadActivity.Kind.WHATSAPP, self.commercial)
        self.assertEqual(livrer_notifications_differees(
            now=heure + datetime.timedelta(hours=1)), 0)

    def test_une_demande_decidee_quitte_la_cloche_des_autres(self):
        from apps.automation.models import (
            ActionType, AutomationApproval, AutomationRule, TriggerType)
        regle = AutomationRule.objects.create(
            company=self.company, nom='R', requires_approval=True,
            trigger_type=TriggerType.DEVIS_ACCEPTED,
            action_type=ActionType.SEND_EMAIL)
        une, deux = (AutomationApproval.objects.create(
            company=self.company, rule=regle) for _ in range(2))
        lignes = Notification.objects.filter(
            event_type=EventType.APPROVAL_REQUESTED,
            terminee_le__isnull=True)
        self.assertEqual(
            set(lignes.values_list('dossier', flat=True)),
            {f'automation:{une.pk}', f'automation:{deux.pk}'})
        une.status = AutomationApproval.Status.APPROVED
        une.save()
        self.assertEqual(
            set(lignes.values_list('dossier', flat=True)),
            {f'automation:{deux.pk}'})

    def test_l_appareil_apprend_ce_qui_attend_encore(self):
        lien = f'/crm/leads?lead={self.lead.pk}'
        due = self.prevenir(self.commercial, EventType.CHAT_MENTION, lien)
        traitee = self.prevenir(
            self.commercial, EventType.LEAD_NON_CONTACTE, lien)
        d_un_autre = self.prevenir(
            self.directeur, EventType.CHAT_MENTION, lien)
        self.activite(LeadActivity.Kind.APPEL, self.commercial)
        api = APIClient()
        api.force_authenticate(self.commercial)
        rep = api.post(f'{BASE}encore-dues/', {
            'ids': [due.pk, traitee.pk, d_un_autre.pk]}, format='json')
        self.assertEqual(rep.data, {'ids': [due.pk]})
