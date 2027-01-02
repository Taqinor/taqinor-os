"""PT-44, PT-45 — l'écran « Liens envoyés » : ce que le client a reçu, s'il l'a
ouvert, ce qu'il redemande ; le bureau coupe, et l'ancien lien ne montre rien."""
import json
import pathlib

from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.installations.models import Installation, Intervention, OuvertureLienSuivi
from apps.portail.tests.test_ntprt11_mes_factures import make_client, make_company
from authentication.models import CustomUser

CONTRAT = json.loads((pathlib.Path(__file__).parents[1] / 'contract_samples'
                      / 'liens_envoyes.json').read_text(encoding='utf-8'))
URL = '/api/django/portail/liens-envoyes/'


class LiensEnvoyesTests(TestCase):
    def setUp(self):
        cache.clear()
        self.company = make_company('pt44-co', 'PT44')
        self.client_a = make_client(self.company, 'Alpha')
        self.bureau = self._compte('pt44-chef', self.company, 'admin')
        self.public = APIClient()
        self.pose = self._pose(self.client_a, 'CHT-44-1')

    def _compte(self, nom, company, role):
        api = APIClient()
        api.force_authenticate(CustomUser.objects.create_user(
            username=nom, password='x', company=company, role_legacy=role))
        return api

    def _pose(self, client, reference, **chantier):
        inst = Installation.objects.create(
            company=client.company, client=client, reference=reference, site_ville='Tanger', **chantier)
        pose = Intervention.objects.create(
            company=client.company, installation=inst,
            type_intervention=Intervention.Type.POSE, date_prevue=timezone.localdate())
        pose.ensure_lien_client_token()
        return pose

    def _page(self, pose):
        return f'/api/django/public/installations/intervention/{pose.lien_client_token}/'

    def _lignes(self, api=None):
        r = (api or self.bureau).get(URL)
        self.assertEqual(r.status_code, 200, r.content)
        for ligne in r.json():
            self.assertEqual(set(ligne), set(CONTRAT['exemple']))
        return r.json()

    def test_l_ouverture_est_notee_premiere_et_derniere(self):
        ligne, = self._lignes()
        self.assertEqual((ligne['ouvert'], ligne['premiere_ouverture']), (True, None))
        for _ in range(2):
            self.assertEqual(self.public.get(self._page(self.pose)).status_code, 200)
        vu = OuvertureLienSuivi.objects.get()
        self.assertEqual(vu.company, self.company)
        self.assertLess(vu.premiere, vu.derniere)
        ligne, = self._lignes()
        self.assertTrue(ligne['premiere_ouverture'] and ligne['derniere_ouverture'])
        # L'adresse du lien n'est jamais dans la liste.
        self.assertNotIn(self.pose.lien_client_token, json.dumps(ligne))

    def test_couper_ferme_la_page_et_le_lien_suivant_est_neuf(self):
        page = self._page(self.pose)
        self.public.get(page)
        r = self.bureau.delete(f'{URL}suivi/{self.pose.pk}/')
        self.assertEqual(r.status_code, 204, r.content)
        self.assertEqual(self.public.get(page).status_code, 404)
        ligne, = self._lignes()  # question V : coupé, il reste à l'écran avec qui et quand
        self.assertFalse(ligne['ouvert'])
        self.assertTrue(ligne['coupe']['par'] and ligne['coupe']['le'])
        self.assertEqual(self.bureau.delete(f'{URL}suivi/{self.pose.pk}/').status_code, 404)
        self.pose.refresh_from_db()
        self.pose.ensure_lien_client_token()
        self.assertNotEqual(self._page(self.pose), page)
        self.assertIsNone(self._lignes()[0]['premiere_ouverture'])

    def test_un_lien_ferme_ne_figure_que_s_il_est_redemande_et_en_tete(self):
        mort = self._pose(make_client(self.company, 'Zeta'), 'CHT-44-2', annule=True)
        self.assertEqual(len(self._lignes()), 1)
        self.public.post(f'{self._page(mort)}nouveau-lien/')
        lignes = self._lignes()
        self.assertEqual([x['objet'] for x in lignes], ['CHT-44-2', 'CHT-44-1'])
        self.assertEqual((lignes[0]['ouvert'], lignes[0]['annule'], lignes[0]['demande_le']),
                         (False, True, timezone.localdate().isoformat()))

    def test_le_lien_dossier_y_figure_avec_son_ouverture(self):
        r = self.bureau.post(f'/api/django/portail/clients/{self.client_a.pk}/lien-dossier/')
        self.public.get('/api/django/public/portail/dossier/' + r.json()['url'].rsplit('/', 1)[1] + '/')
        dossier = next(x for x in self._lignes() if x['type'] == 'dossier')
        self.assertTrue(dossier['premiere_ouverture'] and dossier['expire_le'])

    def test_une_autre_societe_et_un_simple_compte_n_y_ont_pas_droit(self):
        ailleurs = self._compte('pt44-autre', make_company('pt44-b', 'PT44B'), 'admin')
        self.assertEqual(self._lignes(ailleurs), [])
        self.assertEqual(ailleurs.delete(f'{URL}suivi/{self.pose.pk}/').status_code, 404)
        simple = self._compte('pt44-simple', self.company, 'normal')
        self.assertEqual(simple.get(URL).status_code, 403)
        self.assertEqual(simple.delete(f'{URL}suivi/{self.pose.pk}/').status_code, 403)

    def test_le_nombre_de_requetes_ne_suit_pas_le_nombre_de_liens(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        def requetes():
            with CaptureQueriesContext(connection, ) as lues:
                self._lignes()
            return len(lues)
        self._lignes()
        avant = requetes()
        for n in range(5):
            self._pose(self.client_a, f'CHT-44-9{n}', statut='cloture')
        self.assertEqual(requetes(), avant)
