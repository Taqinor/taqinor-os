"""TT-50 — « Fait » s'annule (rouvrir) et les activités faites se retrouvent."""
import threading
from datetime import date, timedelta
from unittest import mock

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase, TransactionTestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from .models import Activity, ActivityType
from .serializers import ActivitySerializer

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

    def test_l_historique_du_lead_dit_laquelle_et_par_qui(self):
        from django.contrib.contenttypes.models import ContentType

        from apps.crm.models import Lead, LeadActivity
        lead = Lead.objects.create(company=self.company, nom='Bouazza', owner=self.user)
        User.objects.filter(pk=self.user.pk).update(first_name='Karim', last_name='Tahiri')
        act = self._activite(
            personnelle=False, summary='Mesurer le toit', object_id=lead.pk,
            content_type=ContentType.objects.get_for_model(Lead),
            activity_type=ActivityType.objects.create(company=self.company, nom='À faire'))
        resp = _api(User.objects.get(pk=self.user.pk)).post(f'{URL}{act.id}/done/', {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertTrue(LeadActivity.objects.filter(
            lead=lead, body='Activité « À faire : Mesurer le toit » faite par Karim Tahiri').exists())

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


class DeuxPersonnesTests(TestCase):
    """CONC — Karim ferme, l'écran de Nora est resté ouvert : rien d'écrasé en
    silence, et elle est prévenue."""

    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='Conc Co', slug='conc-co')
        cls.karim = User.objects.create_user(
            username='conc_karim', first_name='Karim', password='x',
            role_legacy='responsable', company=cls.company)
        cls.nora = User.objects.create_user(
            username='conc_nora', password='x', role_legacy='responsable',
            company=cls.company)
        cls.type = ActivityType.objects.create(company=cls.company, nom='Appel')

    def setUp(self):
        self.act = Activity.objects.create(
            company=self.company, summary='Rappeler', activity_type=self.type,
            due_date=date(2030, 1, 10), assigned_to=self.karim,
            created_by=self.nora)
        self.url = f'{URL}{self.act.id}/'

    def _ferme(self):
        resp = _api(self.karim).post(f'{self.url}done/', {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.act.refresh_from_db()
        heure = timezone.localtime(self.act.done_at).strftime('%H:%M')
        return f'Déjà faite par Karim à {heure}.'

    def test_reporter_ou_modifier_apres_fait_est_refuse(self):
        phrase = self._ferme()
        api = _api(self.nora)
        for corps in ({'due_date': '2030-02-01'}, {'summary': 'Autre'},
                      {'assigned_to': self.nora.id}):
            resp = api.patch(self.url, corps, format='json')
            self.assertEqual(resp.status_code, 409, (corps, resp.data))
            self.assertEqual(resp.data['detail'], phrase)
        resp = api.post(f'{self.url}snooze/',
                        {'snoozed_until': '2030-03-01'}, format='json')
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertEqual(resp.data['detail'], phrase)
        self.act.refresh_from_db()
        self.assertEqual(
            (self.act.done, self.act.due_date, self.act.summary,
             self.act.assigned_to_id, self.act.snoozed_until),
            (True, date(2030, 1, 10), 'Rappeler', self.karim.id, None))

    def test_fait_deux_fois_le_dit_sans_rien_dupliquer(self):
        phrase = self._ferme()
        avant = (self.act.done_at, self.act.done_by_id)
        api = _api(self.nora)
        resp = api.post(f'{self.url}done/', {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data.get('message'), phrase)
        resp = api.post(f'{self.url}done/', {'next': {
            'activity_type': self.type.id}}, format='json')
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertEqual(resp.data['detail'], phrase)
        self.act.refresh_from_db()
        self.assertEqual((self.act.done_at, self.act.done_by_id), avant)
        self.assertEqual(Activity.objects.filter(
            company=self.company, activity_type=self.type).count(), 1)

    def test_date_deja_deplacee_ailleurs_est_refusee(self):
        api = _api(self.nora)
        _api(self.karim).patch(
            self.url, {'due_date': '2030-01-20'}, format='json')
        resp = api.patch(self.url, {
            'due_date': '2030-02-01', 'echeance_attendue': '2030-01-10'},
            format='json')
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertEqual(
            resp.data['detail'], 'Déjà reportée au 20/01/2030 sur un autre écran.')
        self.act.refresh_from_db()
        self.assertEqual(self.act.due_date, date(2030, 1, 20))
        resp = api.patch(self.url, {
            'due_date': '2030-02-01', 'echeance_attendue': '2030-01-20'},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.data)

    def test_plus_tard_qui_remplace_un_autre_report_le_dit(self):
        _api(self.karim).post(f'{self.url}snooze/',
                              {'snoozed_until': '2030-03-01'}, format='json')
        resp = _api(self.nora).post(
            f'{self.url}snooze/', {'snoozed_until': '2030-04-01'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(
            resp.data.get('message'), 'Remplace le report au 01/03/2030.')

    def test_fait_apres_report_garde_la_date_et_apres_suppression_404(self):
        _api(self.karim).patch(
            self.url, {'due_date': '2030-01-20'}, format='json')
        self._ferme()
        self.assertEqual(self.act.due_date, date(2030, 1, 20))
        self.assertEqual(
            _api(self.karim).delete(self.url).status_code, 204)
        api = _api(self.nora)
        for methode, fin in (('post', 'done/'), ('post', 'snooze/'),
                             ('patch', ''), ('delete', '')):
            resp = getattr(api, methode)(self.url + fin, {}, format='json')
            self.assertEqual(resp.status_code, 404, (methode, fin))


class DeuxConnexionsActiviteTests(TransactionTestCase):
    def test_fait_pendant_un_report_ne_rouvre_rien(self):
        company = Company.objects.create(nom='Conc2 Co', slug='conc2-co')
        user = User.objects.create_user(
            username='conc2', password='x', role_legacy='responsable',
            company=company)
        act = Activity.objects.create(
            company=company, summary='Rappeler', assigned_to=user,
            created_by=user, due_date=date(2030, 1, 10))
        fait, statuts = threading.Event(), {}
        enregistrer = ActivitySerializer.update

        def update_lent(serialiseur, instance, donnees):
            # Le report a lu la ligne ; « Fait » part pendant qu'il écrit.
            autre.start()
            fait.wait(timeout=1)
            return enregistrer(serialiseur, instance, donnees)

        def fermer():
            try:
                statuts['fait'] = _api(user).post(
                    f'{URL}{act.id}/done/', {}, format='json').status_code
            finally:
                fait.set()
                connection.close()

        autre = threading.Thread(target=fermer)
        with mock.patch.object(ActivitySerializer, 'update', update_lent):
            statuts['report'] = _api(user).patch(
                f'{URL}{act.id}/', {'due_date': '2030-02-01'},
                format='json').status_code
        autre.join(timeout=30)
        act.refresh_from_db()
        self.assertEqual(statuts, {'report': 200, 'fait': 200})
        self.assertEqual((act.done, act.due_date), (True, date(2030, 2, 1)))
