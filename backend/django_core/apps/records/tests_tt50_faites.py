"""TT-50 — « Fait » s'annule (rouvrir) et les activités faites se retrouvent."""
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from .models import Activity

User = get_user_model()
URL = '/api/django/records/activities/'


def _api(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class TestRouvrirEtFaites(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='TT50 Co', slug='tt50-co')
        cls.user = User.objects.create_user(
            username='tt50_u', password='x', role_legacy='responsable',
            company=cls.company)
        autre = Company.objects.create(nom='TT50 Autre', slug='tt50-autre')
        cls.etranger = User.objects.create_user(
            username='tt50_autre', password='x', role_legacy='responsable',
            company=autre)

    def _activite(self, **kw):
        return Activity.objects.create(**{
            'company': self.company, 'summary': 'Câbles', 'personnelle': True,
            'created_by': self.user, 'assigned_to': self.user, **kw})

    def _faites(self):
        resp = _api(self.user).get(f'{URL}faites/')
        self.assertEqual(resp.status_code, 200, resp.data)
        return [a['id'] for a in resp.data['faites']]

    def test_fait_puis_rouvrir(self):
        act = self._activite()
        api = _api(self.user)
        api.post(f'{URL}{act.id}/done/', {}, format='json')
        self.assertEqual(self._faites(), [act.id])
        resp = api.post(f'{URL}{act.id}/rouvrir/')
        self.assertEqual(resp.status_code, 200, resp.data)
        act.refresh_from_db()
        self.assertEqual((act.done, act.done_at, act.done_by), (False, None, None))
        self.assertEqual(self._faites(), [])

    def test_une_autre_societe_ne_rouvre_pas(self):
        act = self._activite(done=True, done_at=timezone.now())
        resp = _api(self.etranger).post(f'{URL}{act.id}/rouvrir/')
        self.assertEqual(resp.status_code, 404)
        act.refresh_from_db()
        self.assertTrue(act.done)

    def test_sans_droit_d_ecriture_ni_fait_ni_rouvrir(self):
        lecteur = User.objects.create_user(
            username='tt50_lecteur', password='x', role_legacy='normal',
            company=self.company)
        act = self._activite(done=True, done_at=timezone.now(),
                             created_by=lecteur, assigned_to=lecteur)
        for geste in ('done', 'rouvrir'):
            resp = _api(lecteur).post(f'{URL}{act.id}/{geste}/')
            self.assertEqual(resp.status_code, 403, geste)
        act.refresh_from_db()
        self.assertTrue(act.done)

    def test_faites_depuis_lundi_et_les_miennes(self):
        maintenant = timezone.now()
        lundi = maintenant - timedelta(days=timezone.localdate().weekday())
        recente = self._activite(done=True, done_at=lundi)
        self._activite(done=True, done_at=lundi - timedelta(days=1))
        self._activite(done=True, done_at=maintenant, assigned_to=None)
        self._activite()
        self.assertEqual(self._faites(), [recente.id])
