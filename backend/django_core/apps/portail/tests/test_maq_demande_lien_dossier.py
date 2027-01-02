"""MAQ-1 — un lien « Votre dossier » mort a une sortie : le client demande un nouveau
lien en un appui ; le bureau le voit en tête, le refait, et la demande se ferme."""
from datetime import timedelta

from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.notifications.models import Notification
from apps.portail.demande_dossier import RESUME_TACHE
from apps.portail.models import LienDossierClient
from apps.portail.tests.test_ntprt11_mes_factures import make_client, make_company
from apps.records.models import Activity
from authentication.models import CustomUser

PAGE = '/api/django/public/portail/dossier/{}/'


class DemandeLienDossierTests(TestCase):
    def setUp(self):
        cache.clear()
        self.company = make_company('maq1-co', 'MAQ1')
        self.client_a = make_client(self.company, 'Alpha')
        self.chef = CustomUser.objects.create_user(
            username='maq1-chef', password='x', company=self.company, role_legacy='admin')
        self.bureau = APIClient()
        self.bureau.force_authenticate(self.chef)
        self.public = APIClient()
        self.url_bureau = f'/api/django/portail/clients/{self.client_a.pk}/lien-dossier/'
        self.token = self._ouvrir()

    def _ouvrir(self):
        r = self.bureau.post(self.url_bureau)
        self.assertEqual(r.status_code, 201, r.content)
        return r.json()['url'].rsplit('/', 1)[1]

    def _expirer(self):
        LienDossierClient.objects.update(expire_le=timezone.now() - timedelta(minutes=1))

    def _demander(self, token=None):
        r = self.public.post(PAGE.format(token or self.token) + 'nouveau-lien/')
        self.assertEqual(r.status_code, 200, r.content)
        return r.json()

    def _lignes(self):
        return self.bureau.get('/api/django/portail/liens-envoyes/').json()

    def test_un_lien_expire_redemande_puis_refait(self):
        self._expirer()
        self.assertEqual(self.public.get(PAGE.format(self.token)).status_code, 404)
        self.assertEqual(self._lignes(), [])
        self._demander()
        self._demander()
        tache = Activity.objects.get(summary=RESUME_TACHE)
        self.assertEqual((tache.assigned_to, tache.object_id), (self.chef, self.client_a.pk))
        avis = Notification.objects.get(event_type='portail_demande_client')
        self.assertIn('nouveau lien demandé', avis.title)
        self.assertTrue(avis.link.endswith('?onglet=liens-envoyes'))
        ligne, = self._lignes()
        self.assertEqual((ligne['type'], ligne['ouvert']), ('dossier', False))
        self.assertEqual(ligne['demande_le'], timezone.localdate().isoformat())

        neuf = self._ouvrir()
        self.assertNotEqual(neuf, self.token)
        tache.refresh_from_db()
        self.assertTrue(tache.done)
        ligne, = self._lignes()
        self.assertEqual((ligne['ouvert'], ligne['demande_le']), (True, None))
        self.assertEqual(self.public.get(PAGE.format(neuf)).status_code, 200)
        self.assertEqual(self.public.get(PAGE.format(self.token)).status_code, 404)

    def test_la_reponse_ne_dit_jamais_si_le_dossier_existe(self):
        vivant = self._demander()
        self.assertEqual(self._demander('inconnu'), vivant)
        self.assertFalse(Activity.objects.filter(summary=RESUME_TACHE).exists())
        self._expirer()
        self.assertEqual(self._demander(), vivant)
        self.assertEqual(Activity.objects.filter(summary=RESUME_TACHE).count(), 1)

    def test_un_client_anonymise_ne_cree_rien(self):
        self._expirer()
        type(self.client_a).objects.filter(pk=self.client_a.pk).update(is_anonymized=True)
        self._demander()
        self.assertFalse(Activity.objects.filter(summary=RESUME_TACHE).exists())
