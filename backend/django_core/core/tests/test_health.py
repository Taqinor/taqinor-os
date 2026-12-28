"""Tests FG397 — page d'état / santé système.

Couvre :
  * check_services renvoie au moins db + cache, db ``ok`` en test ;
  * overall_status agrège (db down → global down) ;
  * l'endpoint status renvoie global/services/incidents (auth requise) ;
  * incidents bornés à la société.
  * YOPSB7 — saturation des connexions Postgres (degraded au-delà de 80 %).
"""
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework import status
from rest_framework.test import APIRequestFactory, force_authenticate

from authentication.models import Company
from core import health
from core.models import BackupRun
from core.views import SystemStatusViewSet

User = get_user_model()


class HealthTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='ACME')
        cls.other = Company.objects.create(nom='Autre')
        cls.user = User.objects.create_user(
            username='hl_user', password='x', role_legacy='normal',
            company=cls.company)
        cls.factory = APIRequestFactory()

    def test_check_services_db_ok(self):
        services = health.check_services()
        names = {s['name'] for s in services}
        self.assertIn('database', names)
        self.assertIn('cache', names)
        db = next(s for s in services if s['name'] == 'database')
        self.assertEqual(db['status'], health.STATUS_OK)

    def test_overall_status_down_when_db_down(self):
        services = [
            {'name': 'database', 'status': health.STATUS_DOWN, 'detail': 'x'},
            {'name': 'cache', 'status': health.STATUS_OK, 'detail': ''},
        ]
        self.assertEqual(health.overall_status(services), health.STATUS_DOWN)

    def test_overall_status_ok(self):
        services = [
            {'name': 'database', 'status': health.STATUS_OK, 'detail': ''},
            {'name': 'cache', 'status': health.STATUS_OK, 'detail': ''},
            {'name': 'broker', 'status': health.STATUS_UNKNOWN, 'detail': ''},
        ]
        self.assertEqual(health.overall_status(services), health.STATUS_OK)

    def test_status_endpoint_requires_auth(self):
        req = self.factory.get('/status/')
        resp = SystemStatusViewSet.as_view({'get': 'list'})(req)
        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_status_endpoint_shape(self):
        req = self.factory.get('/status/')
        force_authenticate(req, user=self.user)
        resp = SystemStatusViewSet.as_view({'get': 'list'})(req)
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertIn('global', resp.data)
        self.assertIn('services', resp.data)
        self.assertIn('incidents', resp.data)

    def test_incidents_scoped_to_company(self):
        BackupRun.objects.create(
            company=self.other, kind=BackupRun.KIND_RESTORE,
            statut=BackupRun.STATUT_NON_CONFIGURE,
            detail={'message': 'autre société'})
        incidents = health.recent_incidents(company=self.company)
        self.assertEqual(incidents, [])

    def test_db_check_ok_when_connections_far_from_saturation(self):
        fake = {'active': 10, 'max': 100, 'ratio': 0.1, 'saturated': False}
        with mock.patch.object(
                health, '_check_db_connections', return_value=fake):
            result = health._check_db()
        self.assertEqual(result['status'], health.STATUS_OK)

    def test_db_check_degraded_when_connections_saturated(self):
        fake = {'active': 85, 'max': 100, 'ratio': 0.85, 'saturated': True}
        with mock.patch.object(
                health, '_check_db_connections', return_value=fake):
            result = health._check_db()
        self.assertEqual(result['status'], health.STATUS_DEGRADED)
        self.assertIn('85', result['detail'])

    def test_db_check_connections_best_effort_none_stays_ok(self):
        """Une erreur sur la sonde de connexions (best-effort) ne doit jamais
        faire échouer _check_db (déjà validé par le SELECT 1)."""
        with mock.patch.object(
                health, '_check_db_connections', return_value=None):
            result = health._check_db()
        self.assertEqual(result['status'], health.STATUS_OK)

    def test_overall_status_degraded_when_only_db_degraded(self):
        services = [
            {'name': 'database', 'status': health.STATUS_DEGRADED,
             'detail': 'saturation'},
            {'name': 'cache', 'status': health.STATUS_OK, 'detail': ''},
        ]
        self.assertEqual(health.overall_status(services),
                         health.STATUS_DEGRADED)


class MarqueurDemarrageTests(TestCase):
    """BPQ2 - marqueur de demarrage (liste Redis bornee ``erp:demarrages``)."""

    def _faux_redis(self):
        client = mock.MagicMock()
        stock = []
        client.lpush.side_effect = lambda k, v: stock.insert(0, v)
        client.lindex.side_effect = lambda k, i: stock[i] if stock else None
        client.stock = stock
        return client

    def test_enregistre_horodatage_et_sha_liste_bornee_a_50(self):
        import json
        client = self._faux_redis()
        with mock.patch.object(health, '_client_demarrages',
                               return_value=client), \
                mock.patch.dict('os.environ', {'DEPLOYED_SHA': 'abc123'}):
            self.assertTrue(health.enregistrer_demarrage())
        client.ltrim.assert_called_once_with('erp:demarrages', 0, 49)
        entree = json.loads(client.stock[0])
        self.assertEqual(entree['sha'], 'abc123')
        self.assertIn('ts', entree)

    def test_dernier_demarrage_relu(self):
        client = self._faux_redis()
        with mock.patch.object(health, '_client_demarrages',
                               return_value=client), \
                mock.patch.dict('os.environ', {'DEPLOYED_SHA': 'abc123'}):
            health.enregistrer_demarrage()
            self.assertEqual(health.dernier_demarrage()['sha'], 'abc123')

    def test_redis_injoignable_jamais_bloquant(self):
        with mock.patch.object(health, '_client_demarrages',
                               side_effect=OSError('redis down')):
            self.assertFalse(health.enregistrer_demarrage())
            self.assertIsNone(health.dernier_demarrage())

    def test_health_ready_expose_dernier_demarrage(self):
        from core.views import health_ready
        req = APIRequestFactory().get('/api/django/core/health/ready/')
        entree = {'ts': 1.0, 'sha': 'abc123'}
        with mock.patch.object(health, 'dernier_demarrage',
                               return_value=entree):
            resp = health_ready(req)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['dernier_demarrage'], entree)

    def test_dernier_tri_problemes_relu_et_cle_alignee(self):
        # BPQ6 : la cle est celle que pose le resume (pincee cote reporting).
        client = mock.Mock()
        client.get.return_value = '2026-11-04T07:07:00+01:00'
        with mock.patch.object(health, '_client_demarrages',
                               return_value=client):
            self.assertEqual(health.dernier_tri_problemes(),
                             '2026-11-04T07:07:00+01:00')
        client.get.assert_called_once_with('erp:dernier_tri_problemes')
        with mock.patch.object(health, '_client_demarrages',
                               side_effect=OSError('redis down')):
            self.assertIsNone(health.dernier_tri_problemes())

    def test_health_ready_expose_dernier_tri_problemes(self):
        from core.views import health_ready
        req = APIRequestFactory().get('/api/django/core/health/ready/')
        with mock.patch.object(health, 'dernier_demarrage',
                               return_value=None), \
                mock.patch.object(health, 'dernier_tri_problemes',
                                  return_value='2026-11-04T07:07:00+01:00'):
            resp = health_ready(req)
        self.assertEqual(resp.data['dernier_tri_problemes'],
                         '2026-11-04T07:07:00+01:00')

    def test_marqueur_seulement_pour_un_processus_qui_sert(self):
        # Incident 18/11/2026 : les ``python -c`` du deploy (sonde interne,
        # prechauffage) poussaient un marqueur et masquaient celui de gunicorn.
        servent = (
            ['/usr/local/bin/gunicorn', 'erp_agentique.wsgi:application', '--preload'],
            ['/usr/local/lib/python3.12/site-packages/gunicorn/__main__.py'],
            ['/usr/local/bin/celery', '-A', 'erp_agentique', 'worker', '-l', 'info'],
            ['/usr/local/bin/celery', '-A', 'erp_agentique', 'beat'],
            ['manage.py', 'runserver', '0.0.0.0:8000'],
        )
        ne_servent_pas = (
            ['-c'], ['-'], [''], [],
            ['manage.py', 'migrate', '--noinput'], ['manage.py', 'test'],
            ['manage.py', 'shell'], ['/usr/local/bin/pytest'],
            ['/usr/local/bin/celery', '-A', 'erp_agentique', 'inspect', 'ping'],
        )
        for argv in servent:
            self.assertTrue(health.est_processus_serveur(argv), argv)
        for argv in ne_servent_pas:
            self.assertFalse(health.est_processus_serveur(argv), argv)


class RoutesChargeesAuDemarrageTests(SimpleTestCase):
    """Incident 18/11/2026 — ``erp_agentique/wsgi.py::charger_routes``."""

    def test_routes_chargees_au_demarrage_du_serveur_web(self):
        # Incident 18/11/2026 : routes importees au demarrage (memoire du maitre
        # gunicorn --preload) ; un code incoherent fait echouer le demarrage,
        # plus chaque requete d'un worker ne apres le changement des fichiers.
        from erp_agentique import wsgi
        self.assertTrue(wsgi.charger_routes().url_patterns)
        casse = mock.Mock()
        type(casse).url_patterns = mock.PropertyMock(
            side_effect=ImportError("cannot import name 'x' from 'apps.ventes'"))
        with mock.patch('django.urls.get_resolver', return_value=casse), \
                self.assertRaises(ImportError):
            wsgi.charger_routes()

    def test_lot93_la_memoire_du_maitre_reste_partagee(self):
        """Les moteurs PDF chargés avant le fork, puis tout sorti des visites du ramasse-miettes."""
        import gc
        import sys

        from erp_agentique import wsgi
        self.addCleanup(gc.unfreeze)
        gc.unfreeze()
        wsgi.partager_la_memoire()
        self.assertGreater(gc.get_freeze_count(), 100_000)
        for module in wsgi.MOTEURS_PDF:
            self.assertIn(module, sys.modules)


class StorageDiskCheckTests(TestCase):
    """ADCG94 — la sonde ``storage`` mesure le disque qui porte les données."""

    GIO = 2 ** 30

    def _usage(self, pct):
        from collections import namedtuple
        usage = namedtuple('usage', 'total used free')
        return usage(100 * self.GIO, pct * self.GIO, (100 - pct) * self.GIO)

    def _storage(self, pct, env=None):
        with mock.patch.object(health.shutil, 'disk_usage', return_value=self._usage(pct)), \
                mock.patch.dict('os.environ', env or {}):
            return health._check_storage()

    def test_degraded_au_dela_du_seuil(self):
        sonde = self._storage(85)
        self.assertEqual(sonde['status'], health.STATUS_DEGRADED)
        self.assertIn('disque : 85 % utilisé, 15 Gio libres', sonde['detail'])
        services = [{'name': 'database', 'status': health.STATUS_OK, 'detail': ''}, sonde]
        self.assertEqual(health.overall_status(services), health.STATUS_DEGRADED)

    def test_ok_sous_le_seuil(self):
        self.assertEqual(self._storage(50)['status'], health.STATUS_OK)

    def test_unknown_si_mesure_impossible(self):
        with mock.patch.object(health.shutil, 'disk_usage', side_effect=OSError('statvfs')):
            self.assertEqual(health._check_storage()['status'], health.STATUS_UNKNOWN)

    def test_seuil_par_env(self):
        self.assertEqual(self._storage(85, {'DISK_USAGE_DEGRADED_RATIO': '0.9'})['status'],
                         health.STATUS_OK)
        self.assertEqual(self._storage(50, {'DISK_USAGE_DEGRADED_RATIO': '0.4'})['status'],
                         health.STATUS_DEGRADED)

    def test_composants_publics_degrades_au_tick(self):
        from importlib import import_module

        from django.apps import apps as django_apps
        taches = import_module('apps.statuspage.tasks')
        ComponentStatus = django_apps.get_model('statuspage', 'ComponentStatus')
        ComponentStatusLog = django_apps.get_model('statuspage', 'ComponentStatusLog')
        with mock.patch.object(health.shutil, 'disk_usage', return_value=self._usage(85)):
            taches.rafraichir_composants()
        for nom in ('Stockage documents', 'PDF-devis'):
            statut = ComponentStatus.objects.filter(nom=nom, company__isnull=True).values_list(
                'statut', flat=True).get()
            self.assertEqual(statut, ComponentStatus.Statut.DEGRADED, nom)
        self.assertTrue(ComponentStatusLog.objects.filter(
            composant='Stockage documents', nouveau_statut=ComponentStatus.Statut.DEGRADED).exists())
