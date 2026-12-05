"""Tests FG368 — gestion des jobs planifiés (Celery Beat).

Couvre :
  * normalisation d'un ``beat_schedule`` patché (forme + description cadence) ;
  * garde planning vide / absent → ``[]`` ;
  * dégradation propre quand django-celery-beat n'est pas installé ;
  * liste blanche d'exécution (``known_task_names`` / refus tâche inconnue) ;
  * ``run_job`` appelle bien ``send_task`` (mocké) et renvoie l'id ;
  * ``run_job`` ne plante pas si le broker est injoignable → ``RuntimeError`` ;
  * endpoint : gate admin (403 non-admin), liste (admin), run mocké,
    run d'une tâche inconnue (404), run broker-down (503).

Le découplage est respecté : la cible des tests n'importe AUCUNE app domaine —
seulement ``core.jobs`` / ``core.views`` (infra Celery uniquement).
"""
from unittest import mock

from celery.schedules import crontab
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIRequestFactory, force_authenticate

from authentication.models import Company
from core import jobs as jobs_infra
from core.views import ScheduledJobViewSet

User = get_user_model()

_FAKE_SCHEDULE = {
    'notifications-daily-digest': {
        'task': 'notifications.daily_digest',
        'schedule': crontab(hour=7, minute=30),
    },
    'crm-appointment-reminders': {
        'task': 'crm.appointment_reminders',
        'schedule': crontab(minute='*/15'),
    },
}


def _patch_schedule(schedule):
    """Patche ``current_app.conf.beat_schedule`` ET neutralise la lecture DB
    (django-celery-beat absent → ``_from_periodic_tasks`` renvoie []).
    """
    return mock.patch.object(
        jobs_infra, '_raw_beat_schedule', return_value=schedule,
    )


class ListJobsUnitTests(TestCase):
    def test_normalized_shape_from_patched_schedule(self):
        with _patch_schedule(_FAKE_SCHEDULE):
            jobs = jobs_infra.list_jobs()
        self.assertEqual(len(jobs), 2)
        # Trié par nom : crm-… avant notifications-…
        first = jobs[0]
        self.assertEqual(
            set(first.keys()),
            {'name', 'task', 'schedule', 'enabled', 'source', 'last_run'},
        )
        self.assertEqual(first['name'], 'crm-appointment-reminders')
        self.assertEqual(first['task'], 'crm.appointment_reminders')
        self.assertTrue(first['enabled'])
        self.assertEqual(first['source'], 'beat_schedule')
        self.assertIsNone(first['last_run'])
        # La cadence est rendue de façon lisible (non vide).
        self.assertTrue(first['schedule'])

    def test_empty_schedule_returns_empty(self):
        with _patch_schedule({}):
            self.assertEqual(jobs_infra.list_jobs(), [])

    def test_missing_schedule_returns_empty(self):
        with _patch_schedule(None):
            self.assertEqual(jobs_infra.list_jobs(), [])

    def test_malformed_entries_are_skipped(self):
        bad = {'x': 'not-a-dict', 'y': {'task': 'a.b', 'schedule': None}}
        with _patch_schedule(bad):
            jobs = jobs_infra.list_jobs()
        self.assertEqual(len(jobs), 1)
        self.assertEqual(jobs[0]['task'], 'a.b')

    def test_degrades_without_django_celery_beat(self):
        # django-celery-beat n'est pas une dépendance : la lecture DB doit
        # rendre [] sans erreur, donc list_jobs == beat_schedule seul.
        with _patch_schedule(_FAKE_SCHEDULE):
            self.assertEqual(jobs_infra._from_periodic_tasks(), [])
            self.assertEqual(len(jobs_infra.list_jobs()), 2)


class RunJobUnitTests(TestCase):
    def test_known_task_names_whitelist(self):
        with _patch_schedule(_FAKE_SCHEDULE):
            names = jobs_infra.known_task_names()
        self.assertIn('notifications.daily_digest', names)
        self.assertIn('crm.appointment_reminders', names)

    def test_run_unknown_task_raises_value_error(self):
        with _patch_schedule(_FAKE_SCHEDULE):
            with self.assertRaises(ValueError):
                jobs_infra.run_job('not.a.scheduled.task')

    def test_run_calls_send_task_and_returns_id(self):
        fake_result = mock.Mock(id='abc-123')
        with _patch_schedule(_FAKE_SCHEDULE):
            with mock.patch.object(
                jobs_infra.current_app, 'send_task', return_value=fake_result,
            ) as send:
                task_id = jobs_infra.run_job('notifications.daily_digest')
        send.assert_called_once_with('notifications.daily_digest')
        self.assertEqual(task_id, 'abc-123')

    def test_run_broker_down_raises_runtime_error_not_crash(self):
        with _patch_schedule(_FAKE_SCHEDULE):
            with mock.patch.object(
                jobs_infra.current_app, 'send_task',
                side_effect=OSError('broker unreachable'),
            ):
                with self.assertRaises(RuntimeError):
                    jobs_infra.run_job('notifications.daily_digest')


class ScheduledJobEndpointTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='Taqinor Test')
        cls.admin = User.objects.create_user(
            username='fg368_admin', password='x', role_legacy='admin',
            company=cls.company)
        cls.normal = User.objects.create_user(
            username='fg368_user', password='x', role_legacy='normal',
            company=cls.company)
        cls.factory = APIRequestFactory()

    def _list(self, user):
        view = ScheduledJobViewSet.as_view({'get': 'list'})
        req = self.factory.get('/jobs/')
        force_authenticate(req, user=user)
        return view(req)

    def _run(self, user, body):
        view = ScheduledJobViewSet.as_view({'post': 'run'})
        req = self.factory.post('/jobs/run/', body, format='json')
        force_authenticate(req, user=user)
        return view(req)

    def test_list_forbidden_for_non_admin(self):
        resp = self._list(self.normal)
        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)

    def test_list_ok_for_admin(self):
        with _patch_schedule(_FAKE_SCHEDULE):
            resp = self._list(self.admin)
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resp.data), 2)
        self.assertEqual(
            set(resp.data[0].keys()),
            {'name', 'task', 'schedule', 'enabled', 'source', 'last_run'},
        )

    def test_run_forbidden_for_non_admin(self):
        resp = self._run(self.normal, {'task': 'notifications.daily_digest'})
        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)

    def test_run_requires_task_field(self):
        with _patch_schedule(_FAKE_SCHEDULE):
            resp = self._run(self.admin, {})
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_run_unknown_task_is_404(self):
        # ERR-ENF11-FUZZ-CORE — une tâche hors planification est une ressource
        # introuvable (404 documenté) : le schéma publie `task` en texte libre,
        # un 400 refusait une requête conforme.
        with _patch_schedule(_FAKE_SCHEDULE):
            resp = self._run(self.admin, {'task': 'nope.nope'})
        self.assertEqual(resp.status_code, status.HTTP_404_NOT_FOUND)

    def test_run_task_non_texte_400_jamais_500(self):
        with _patch_schedule(_FAKE_SCHEDULE):
            resp = self._run(self.admin, {'task': [None, None]})
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_run_calls_send_task_mocked(self):
        fake_result = mock.Mock(id='zzz-999')
        with _patch_schedule(_FAKE_SCHEDULE):
            with mock.patch.object(
                jobs_infra.current_app, 'send_task', return_value=fake_result,
            ) as send:
                resp = self._run(
                    self.admin, {'task': 'notifications.daily_digest'})
        self.assertEqual(resp.status_code, status.HTTP_202_ACCEPTED)
        self.assertEqual(resp.data['task_id'], 'zzz-999')
        send.assert_called_once_with('notifications.daily_digest')

    def test_run_broker_down_is_503_not_500(self):
        with _patch_schedule(_FAKE_SCHEDULE):
            with mock.patch.object(
                jobs_infra.current_app, 'send_task',
                side_effect=OSError('broker unreachable'),
            ):
                resp = self._run(
                    self.admin, {'task': 'notifications.daily_digest'})
        self.assertEqual(
            resp.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)


class BackgroundJobStatusFuiteTests(TestCase):
    """ACAL1247 — ``core/jobs-status/`` ne sert ni la clé de cache interne d'un
    job (« …:job:… », qui nomme la cible) ni le motif d'échec d'un job portant
    une cible métier ; un export ordinaire garde clé et message."""

    @classmethod
    def setUpTestData(cls):
        from core.models import BackgroundJob

        cls.company = Company.objects.create(nom='Taqinor Jobs Status')
        cls.user = User.objects.create_user(
            username='acal1247_jobs', password='x', role_legacy='normal',
            company=cls.company)
        cls.factory = APIRequestFactory()
        cls.job_cible = BackgroundJob.objects.create(
            company=cls.company, user=cls.user, kind='calepinage',
            statut=BackgroundJob.STATUT_FAILED,
            result_file_key='calepinage:job:41:calepinage:977',
            message_erreur='Toiture « Villa Secrète » : surface nulle')
        cls.job_sans_cible = BackgroundJob.objects.create(
            company=cls.company, user=cls.user, kind='calepinage',
            statut=BackgroundJob.STATUT_DONE,
            result_file_key='calepinage:job:42')
        cls.job_export = BackgroundJob.objects.create(
            company=cls.company, user=cls.user, kind='export_mouvements',
            statut=BackgroundJob.STATUT_FAILED,
            result_file_key='exports/%s/43.xlsx' % cls.company.pk,
            message_erreur='Export des mouvements impossible : disque plein')

    def _get(self, action, **kwargs):
        from core.views import BackgroundJobViewSet

        view = BackgroundJobViewSet.as_view({'get': action})
        req = self.factory.get('/core/jobs-status/')
        force_authenticate(req, user=self.user)
        resp = view(req, **kwargs)
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        return resp.data

    def test_cle_interne_jamais_servie(self):
        for job in (self.job_cible, self.job_sans_cible):
            data = self._get('retrieve', pk=job.pk)
            self.assertEqual(data['result_file_key'], '')
        donnees = self._get('list')
        lignes = donnees.get('results', donnees) if isinstance(donnees, dict) else donnees
        self.assertEqual(len(lignes), 3)
        self.assertFalse(any(':job:' in (ligne['result_file_key'] or '')
                             for ligne in lignes))

    def test_motif_job_a_cible_neutre(self):
        data = self._get('retrieve', pk=self.job_cible.pk)
        self.assertEqual(data['message_erreur'], 'Le calcul a échoué.')
        self.assertNotIn('Villa', str(data))
        self.assertNotIn('calepinage:977', str(data))

    def test_export_ordinaire_inchange(self):
        data = self._get('retrieve', pk=self.job_export.pk)
        self.assertEqual(data['result_file_key'],
                         'exports/%s/43.xlsx' % self.company.pk)
        self.assertEqual(data['message_erreur'],
                         'Export des mouvements impossible : disque plein')
