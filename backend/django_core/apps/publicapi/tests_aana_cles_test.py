"""AANA36 — l'admin gère aussi les clés ``test`` (bac à sable de SA société).

Constat C-AANA-012 : une clé ``environnement='test'`` est émise sur la
société-jumelle du bac à sable (NTAPI26/27) ; l'écran de gestion filtrait
sur la seule société réelle, donc ``keys/<id>/revoke/`` répondait 404 et la
clé restait active. Désormais la liste, la révocation, la rotation et la
suppression couvrent le bac à sable de la société de l'utilisateur — jamais
celui d'une autre société.

Vraies vues de gestion (JWT), vraie authentification par clé, vraie base.

Run :
    python manage.py test apps.publicapi.tests_aana_cles_test -v2
"""
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from .constants import ENV_TEST
from .models import ApiKey, OAuthClient
from .portees import SCOPE_READ_LEADS

User = get_user_model()

URL_CLES = '/api/django/publicapi/keys/'


def _session(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def _cle_api(brute):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Api-Key {brute}')
    return api


class ClesTestGereesTest(TestCase):
    def setUp(self):
        self.co, _ = Company.objects.get_or_create(
            slug='aana36-a', defaults={'nom': 'AANA36 A'})
        self.autre, _ = Company.objects.get_or_create(
            slug='aana36-b', defaults={'nom': 'AANA36 B'})
        self.admin = User.objects.create_user(
            username='aana36-admin', password='x', company=self.co,
            role_legacy='admin')
        self.admin_b = User.objects.create_user(
            username='aana36-admin-b', password='x', company=self.autre,
            role_legacy='admin')

    def _creer_cle_test(self, admin):
        resp = _session(admin).post(URL_CLES, {
            'label': 'clé de test', 'scopes': [SCOPE_READ_LEADS],
            'environnement': ENV_TEST}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        return resp.data['id'], resp.data['key']

    def test_revocation_cle_test(self):
        cle_id, brute = self._creer_cle_test(self.admin)
        self.assertEqual(
            _cle_api(brute).get('/api/public/v1/leads/').status_code, 200)

        resp = _session(self.admin).post(f'{URL_CLES}{cle_id}/revoke/')
        self.assertEqual(resp.status_code, 200)
        self.assertFalse(ApiKey.objects.get(pk=cle_id).enabled)
        refus = _cle_api(brute).get('/api/public/v1/leads/')
        self.assertIn(refus.status_code, (401, 403))

    def test_la_cle_test_est_listee(self):
        cle_id, _brute = self._creer_cle_test(self.admin)
        resp = _session(self.admin).get(URL_CLES)
        self.assertEqual(resp.status_code, 200)
        lignes = resp.data['results'] if isinstance(resp.data, dict) \
            and 'results' in resp.data else resp.data
        self.assertIn(cle_id, [ligne['id'] for ligne in lignes])

    def test_rotation_et_suppression_cle_test(self):
        cle_id, _brute = self._creer_cle_test(self.admin)
        rotation = _session(self.admin).post(f'{URL_CLES}{cle_id}/rotate/')
        self.assertEqual(rotation.status_code, 201)
        suppression = _session(self.admin).delete(f'{URL_CLES}{cle_id}/')
        self.assertEqual(suppression.status_code, 204)
        self.assertFalse(ApiKey.objects.filter(pk=cle_id).exists())

    def test_bac_a_sable_d_une_autre_societe_404(self):
        cle_b, brute_b = self._creer_cle_test(self.admin_b)
        session = _session(self.admin)
        self.assertEqual(
            session.post(f'{URL_CLES}{cle_b}/revoke/').status_code, 404)
        self.assertEqual(session.delete(f'{URL_CLES}{cle_b}/').status_code, 404)
        self.assertTrue(ApiKey.objects.get(pk=cle_b).enabled)
        lignes = session.get(URL_CLES).data
        lignes = lignes['results'] if isinstance(lignes, dict) \
            and 'results' in lignes else lignes
        self.assertNotIn(cle_b, [ligne['id'] for ligne in lignes])


class CleDUnCompteDesactiveTest(TestCase):
    """TR-07 — la clé créée par un compte désactivé ne répond plus.

    Une clé appartient à la société, mais c'est la personne qui l'a créée qui
    en connaît le texte (il n'est montré qu'une fois, à elle). Mesuré avant la
    correction : l'appel répondait 200 après la désactivation du compte."""

    def setUp(self):
        self.co = Company.objects.create(slug='tr07', nom='TR07')
        self.admin = User.objects.create_user(
            username='tr07-admin', password='x', company=self.co,
            role_legacy='admin')
        self.parti = User.objects.create_user(
            username='tr07-parti', password='x', company=self.co,
            role_legacy='admin')

    def _desactiver(self):
        resp = _session(self.admin).patch(
            f'/api/django/users/{self.parti.pk}/', {'is_active': False},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.content)

    def _cle(self, auteur):
        return ApiKey.issue(company=self.co, label='x', created_by=auteur,
                            scopes=[SCOPE_READ_LEADS])

    def test_la_cle_dans_l_en_tete_est_refusee(self):
        _, brute = self._cle(self.parti)
        _, autre = self._cle(self.admin)
        self.assertEqual(
            _cle_api(brute).get('/api/public/v1/leads/').status_code, 200)
        self._desactiver()
        self.assertEqual(
            _cle_api(brute).get('/api/public/v1/leads/').status_code, 401)
        # Les clés des autres, et celles sans auteur connu, continuent.
        _, sans_auteur = self._cle(None)
        for toujours_bonne in (autre, sans_auteur):
            self.assertEqual(_cle_api(toujours_bonne).get(
                '/api/public/v1/leads/').status_code, 200)

    def test_la_cle_dans_l_adresse_est_refusee(self):
        cle, brute = self._cle(self.parti)
        url = f'/api/public/v1/exports/leads.csv?token={brute}'
        self.assertEqual(APIClient().get(url).status_code, 200)
        self._desactiver()
        self.assertEqual(APIClient().get(url).status_code, 401)

    def test_l_acces_oauth_est_refuse_meme_avec_un_jeton_deja_emis(self):
        client, client_id, secret = OAuthClient.issue(
            company=self.co, label='x', scopes=[SCOPE_READ_LEADS],
            created_by=self.parti)
        corps = {'grant_type': 'client_credentials', 'client_id': client_id,
                 'client_secret': secret}
        resp = APIClient().post('/api/public/v1/oauth/token/', corps,
                                format='json')
        self.assertEqual(resp.status_code, 200, resp.content)
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {resp.json()["access_token"]}')
        self.assertEqual(api.get('/api/public/v1/leads/').status_code, 200)
        self._desactiver()
        self.assertEqual(api.get('/api/public/v1/leads/').status_code, 401)
        self.assertEqual(APIClient().post(
            '/api/public/v1/oauth/token/', corps, format='json').status_code,
            401)

    def test_la_fin_d_acces_de_l_auteur_coupe_sa_cle(self):
        """TR-76 — le dernier jour passé vaut désactivation, ici aussi."""
        _, brute = self._cle(self.parti)
        url = f'/api/public/v1/exports/leads.csv?token={brute}'
        _, client_id, secret = OAuthClient.issue(
            company=self.co, label='x', scopes=[SCOPE_READ_LEADS], created_by=self.parti)
        oauth = APIClient()
        oauth.credentials(HTTP_AUTHORIZATION='Bearer ' + APIClient().post(
            '/api/public/v1/oauth/token/',
            {'grant_type': 'client_credentials', 'client_id': client_id,
             'client_secret': secret}, format='json').json()['access_token'])
        hier = timezone.localdate() - timedelta(days=1)
        for fin, attendu in ((timezone.localdate(), 200), (hier, 401)):
            User.objects.filter(pk=self.parti.pk).update(acces_jusquau=fin)
            with self.subTest(attendu=attendu):
                self.assertEqual(_cle_api(brute).get(
                    '/api/public/v1/leads/').status_code, attendu)
                self.assertEqual(APIClient().get(url).status_code, attendu)
                self.assertEqual(oauth.get(
                    '/api/public/v1/leads/').status_code, attendu)

    def test_un_role_reduit_ou_un_mot_de_passe_change_laisse_la_cle(self):
        """La clé est celle de la société : elle garde les portées de sa
        création, jamais plus ; un administrateur la révoque à la main."""
        _, brute = self._cle(self.parti)
        self.parti.role_legacy = 'normal'
        self.parti.set_password('Toiture-solaire-2028')
        self.parti.save()
        self.assertEqual(
            _cle_api(brute).get('/api/public/v1/leads/').status_code, 200)
        self.assertIn(
            _session(self.parti).get(URL_CLES).status_code, (401, 403))

    def _statut(self, statut):
        self.co.statut, self.co.actif = statut, statut == Company.STATUT_ACTIF
        self.co.save()

    def test_une_societe_suspendue_ferme_la_cle_et_la_rouvre_avec_elle(self):
        _, brute = self._cle(self.admin)
        appels = {
            'en-tête': lambda: _cle_api(brute).get('/api/public/v1/leads/'),
            'adresse': lambda: APIClient().get(
                f'/api/public/v1/exports/leads.csv?token={brute}'),
        }
        for statut, attendu in ((Company.STATUT_SUSPENDU, 401), (Company.STATUT_ACTIF, 200)):
            self._statut(statut)
            for chemin, appel in appels.items():
                with self.subTest(statut=statut, chemin=chemin):
                    self.assertEqual(appel().status_code, attendu)

    def test_une_societe_suspendue_ferme_l_acces_oauth(self):
        _, client_id, secret = OAuthClient.issue(
            company=self.co, label='x', scopes=[SCOPE_READ_LEADS], created_by=self.admin)
        corps = {'grant_type': 'client_credentials', 'client_id': client_id,
                 'client_secret': secret}

        def jeton():
            return APIClient().post('/api/public/v1/oauth/token/', corps, format='json')
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {jeton().json()["access_token"]}')
        self._statut(Company.STATUT_SUSPENDU)
        self.assertEqual(api.get('/api/public/v1/leads/').status_code, 401)
        self.assertEqual(jeton().status_code, 401)

    def test_la_liste_des_cles_dit_laquelle_ne_repond_plus(self):
        morte, _ = self._cle(self.parti)
        vivante, _ = self._cle(self.admin)
        self._desactiver()
        resp = _session(self.admin).get(URL_CLES)
        lignes = resp.data['results'] if 'results' in resp.data else resp.data
        etat = {ligne['id']: ligne['auteur_desactive'] for ligne in lignes}
        self.assertEqual(etat, {morte.pk: True, vivante.pk: False})
