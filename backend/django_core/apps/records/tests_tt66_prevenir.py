"""TT-66 — créer une activité pour un collègue le prévient, avec le nom du lead."""
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Lead
from apps.notifications.models import Notification

from .models import Activity, ActivityType

User = get_user_model()
URL = '/api/django/records/activities/'


class TestPrevenirALaCreation(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='TT66 Co', slug='tt66-co')
        cls.moi, cls.collegue = (
            User.objects.create_user(
                username=n, password='x', role_legacy='admin',
                company=cls.company)
            for n in ('tt66_moi', 'tt66_collegue'))
        cls.lead = Lead.objects.create(
            company=cls.company, nom='Benali', prenom='Sara')
        cls.type = ActivityType.objects.create(company=cls.company, nom='Appel')

    def _post(self, url=URL, **corps):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.moi)}')
        resp = api.post(url, corps, format='json')
        self.assertLess(resp.status_code, 300, resp.data)
        return resp

    def _recues(self):
        return list(Notification.objects.filter(
            company=self.company, event_type='lead_assigned'
        ).values_list('recipient__username', 'title', 'body', 'link'))

    def _sur_le_lead(self, **corps):
        self._post(model='crm.lead', id=self.lead.id, summary='Rappeler',
                   **corps)

    def test_le_collegue_est_prevenu_avec_le_nom_du_lead(self):
        self._sur_le_lead(assigned_to=self.collegue.id)
        self.assertEqual(self._recues(), [(
            'tt66_collegue', 'tt66_moi vous a assigné une activité',
            'Benali Sara — Rappeler', f'/crm/leads?lead={self.lead.id}')])

    def test_pas_soi_meme_ni_a_faire_personnel(self):
        self._sur_le_lead()
        self._sur_le_lead(assigned_to=self.moi.id)
        self._post(summary='Perso', assigned_to=self.collegue.id)
        self.assertEqual(self._recues(), [])

    def test_la_suite_planifiee_a_la_cloture_previent_aussi(self):
        act = Activity.objects.create(
            company=self.company, content_object=self.lead,
            assigned_to=self.collegue, created_by=self.collegue)
        self._post(f'{URL}{act.id}/done/',
                   next={'activity_type': self.type.id, 'summary': 'Relancer'})
        self.assertEqual([r[:1] + r[2:3] for r in self._recues()],
                         [('tt66_collegue', 'Benali Sara — Relancer')])

    def test_l_enchainement_automatique_ne_sonne_pas(self):
        suivant = ActivityType.objects.create(company=self.company, nom='Devis')
        self.type.type_suivant = suivant
        self.type.mode_enchainement = ActivityType.ModeEnchainement.DECLENCHER
        self.type.save()
        act = Activity.objects.create(
            company=self.company, content_object=self.lead,
            activity_type=self.type, assigned_to=self.collegue,
            created_by=self.collegue)
        self._post(f'{URL}{act.id}/done/')
        self.assertEqual(Activity.objects.filter(activity_type=suivant).count(), 1)
        self.assertEqual(self._recues(), [])
