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
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.roles.models import Role
from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS, SCOPE_SELF, SCOPE_TEAM
from apps.roles.services import role_du_palier
from authentication.models import Company

from .constants import ENV_TEST
from .models import ApiKey, OAuthClient
from .plafond import portees_actives
from .portees import SCOPE_READ_DEVIS, SCOPE_READ_LEADS, SCOPE_READ_LICENCE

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
            role=role_du_palier(self.co, 'admin'), role_legacy='admin')
        self.admin_b = User.objects.create_user(
            username='aana36-admin-b', password='x', company=self.autre,
            role=role_du_palier(self.autre, 'admin'), role_legacy='admin')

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
            role=role_du_palier(self.co, 'admin'), role_legacy='admin')
        self.parti = User.objects.create_user(
            username='tr07-parti', password='x', company=self.co,
            role=role_du_palier(self.co, 'admin'), role_legacy='admin')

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

    def _role(self, nom, droits, **champs):
        return Role.objects.create(company=self.co, nom=nom, permissions=droits, **champs)

    def _ouvre(self, brute, portee):
        return _cle_api(brute).get(f'/api/public/v1/{portee}/').status_code

    def test_un_mot_de_passe_change_laisse_la_cle(self):
        _, brute = self._cle(self.parti)
        self.parti.set_password('Toiture-solaire-2028')
        self.parti.save()
        self.assertEqual(self._ouvre(brute, 'leads'), 200)

    def test_rep1_un_role_reduit_reduit_la_cle(self):
        """Décidé le 02/01/2027 : jamais plus que le rôle ACTUEL de l'auteur."""
        cle, brute = ApiKey.issue(company=self.co, label='x', created_by=self.parti,
                                  scopes=[SCOPE_READ_LEADS, SCOPE_READ_DEVIS])
        url = f'/api/public/v1/exports/leads.csv?token={brute}'
        gestion = ['users_voir', 'integrations_gerer', 'client_pii_voir', 'prix_vente_voir']
        for nom, droits, leads, devis in (
                ('entier', gestion + ['crm_voir', 'ventes_voir'], 200, 200),
                ('sans devis', gestion + ['crm_voir'], 200, 403),
                ('sans clients', gestion + ['ventes_voir'], 403, 200),
                ('sans coordonnées', ['users_voir', 'integrations_gerer', 'prix_vente_voir',
                                      'crm_voir', 'ventes_voir'], 403, 200),
                ('sans prix', ['users_voir', 'integrations_gerer', 'client_pii_voir',
                               'crm_voir', 'ventes_voir'], 200, 403),
                ('ses dossiers', gestion + ['crm_voir', 'ventes_voir', SCOPE_SELF], 403, 403),
                ('son équipe', gestion + ['crm_voir', 'ventes_voir', SCOPE_TEAM], 403, 403),
                ('sans intégrations', ['users_voir', 'crm_voir', 'ventes_voir'], 403, 403),
                ('hors gestion', ['integrations_gerer', 'crm_voir', 'ventes_voir'], 403, 403),
                ('rendu', gestion + ['crm_voir', 'ventes_voir'], 200, 200)):
            with self.subTest(role=nom):
                self.parti.role = self._role(nom, droits)
                self.parti.save()
                self.assertEqual(
                    (self._ouvre(brute, 'leads'), self._ouvre(brute, 'devis')), (leads, devis))
                self.assertEqual(APIClient().get(url).status_code, leads)
                lue = next(c for c in _session(self.admin).get(URL_CLES).data['results']
                           if c['id'] == cle.pk)
                self.assertEqual(lue['portees_coupees'], [
                    p for p, code in ((SCOPE_READ_LEADS, leads), (SCOPE_READ_DEVIS, devis))
                    if code == 403])
        cle.refresh_from_db()  # rien n'est retiré de la clé elle-même
        self.assertEqual(cle.scopes, [SCOPE_READ_LEADS, SCOPE_READ_DEVIS])

    def test_rep1_la_creation_refuse_ce_que_la_cle_n_ouvrirait_pas(self):
        droits = ['users_voir', 'integrations_gerer', 'client_pii_voir', 'crm_voir', 'stock_voir']
        for nom, plus, attendu in (('tout voir', [], 201), ('ses dossiers', [SCOPE_SELF], 400)):
            with self.subTest(role=nom):
                self.parti.role = self._role(nom, droits + plus)
                self.parti.save()
                resp = _session(self.parti).post(
                    URL_CLES, {'label': nom, 'scopes': [SCOPE_READ_LEADS]}, format='json')
                self.assertEqual(resp.status_code, attendu, resp.data)
                # L'abonnement webhook du même évènement suit la même règle.
                with mock.patch('apps.publicapi.serializers.validate_webhook_target_url',
                                side_effect=lambda url: url):
                    resp = _session(self.parti).post('/api/django/publicapi/webhooks/', {
                        'target_url': 'https://exemple.ma/recevoir', 'label': nom,
                        'events': ['lead.created']}, format='json')
                self.assertEqual(resp.status_code, attendu, resp.data)

    def test_rep1_un_abonnement_webhook_suit_le_role(self):
        """Décidé le 02/01/2027 — abonnements déjà créés compris, et jusqu'à un
        envoi déjà en file quand le rôle se réduit."""
        from .delivery import _send, _webhooks_abonnes
        from .models import Webhook
        base = ['users_voir', 'integrations_gerer', 'client_pii_voir', 'prix_vente_voir']
        hook = Webhook.objects.create(
            company=self.co, created_by=self.parti, label='compta', secret='s',
            target_url='https://exemple.ma/recevoir', events=['lead.created', 'facture.paid'])

        def etat(compte=None):
            lus = [bool(_webhooks_abonnes(self.co.pk, e)) for e in hook.events]
            with mock.patch('apps.publicapi.delivery.validate_webhook_target_url'), \
                    mock.patch('apps.publicapi.delivery.httpx.post') as envoi:
                envoi.return_value.status_code = 200
                recharge = Webhook.objects.get(pk=hook.pk)
                envoyes = [_send(recharge, e, {})[0] == 'success' for e in hook.events]
                self.assertEqual(_send(recharge, 'devis.accepted', {})[0], 'blocked')  # non abonné
                self.assertEqual(_send(recharge, 'webhook.test', {})[0], 'success')  # l'essai, sans donnée
            self.assertEqual(lus, envoyes)
            return envoyes

        for nom, droits, attendu in (
                ('tout', base + ['crm_voir', 'ventes_voir'], [True, True]),
                ('sans ventes', base + ['crm_voir'], [True, False]),
                ('ses dossiers', base + ['crm_voir', 'ventes_voir', SCOPE_SELF], [False, False]),
                ('sans intégrations', ['users_voir', 'crm_voir', 'ventes_voir'], [False, False]),
                ('tout rendu', base + ['crm_voir', 'ventes_voir'], [True, True])):
            with self.subTest(role=nom):
                User.objects.filter(pk=self.parti.pk).update(role=self._role(f'hook {nom}', droits))
                self.assertEqual(etat(), attendu)
        User.objects.filter(pk=self.parti.pk).update(is_active=False)
        self.assertEqual(etat(), [False, False])
        User.objects.filter(pk=self.parti.pk).update(is_active=True, role=None)
        self.assertEqual(etat(), [False, False])
        ligne = next(w for w in _session(self.admin).get(
            '/api/django/publicapi/webhooks/').data['results'] if w['id'] == hook.pk)
        self.assertEqual(ligne['evenements_coupes'], hook.events)
        directeur = User.objects.create_user(
            username='tr07-dir-hook', password='x', company=self.co,
            role=self._role('Directeur', DIRECTEUR_PERMISSIONS, est_systeme=True))
        Webhook.objects.filter(pk=hook.pk).update(created_by=directeur)
        self.assertEqual(etat(), [True, True])  # celui d'un Directeur

    def test_rep1_l_abonnement_d_un_autre_ne_se_detourne_pas(self):
        """Qui n'a pas le droit de lire l'évènement ne change ni sa destination,
        ni son secret, ni son arrêt ; il le renomme ou le coupe."""
        from .models import Webhook, WebhookDelivery
        hook = Webhook.objects.create(
            company=self.co, created_by=self.admin, label='site', secret='s',
            target_url='https://exemple.ma/recevoir', events=['lead.created'])
        livree = WebhookDelivery.objects.create(
            company=self.co, webhook=hook, event='lead.created', payload={'telephone': '0600'}, status='success')
        simple = _session(User.objects.create_user(
            username='tr07-simple', password='x', company=self.co, role_legacy='responsable',
            role=self._role('Intégrations seules', ['users_voir', 'integrations_gerer'])))
        url = f'/api/django/publicapi/webhooks/{hook.pk}/'
        corps = {'label': 'x', 'target_url': 'https://ailleurs.ma/x', 'enabled': True}
        with mock.patch('apps.publicapi.serializers.validate_webhook_target_url', side_effect=lambda v: v), \
                mock.patch('apps.publicapi.delivery._send', return_value=('success', 200, '')) as envoi:
            for geste, adresse, donnees in (
                    ('patch', '', {'target_url': corps['target_url']}), ('put', '', corps),
                    ('patch', '', {'filtres': {'lead.created': {'id__gte': 1}}}),
                    ('post', 'rotate_secret/', {}), ('post', 'reactiver/', {}),
                    ('post', f'deliveries/{livree.pk}/replay/', {})):
                with self.subTest(geste=geste, adresse=adresse, donnees=list(donnees)):
                    self.assertEqual(getattr(simple, geste)(
                        url + adresse, donnees, format='json').status_code, 400)
            self.assertFalse(envoi.called)
            for donnees, attendu in (({'label': 'renommé'}, 200), ({'enabled': False}, 200), ({'enabled': True}, 400)):
                self.assertEqual(simple.patch(url, donnees, format='json').status_code, attendu, donnees)
            for archive in ('', '?archive=1'):
                self.assertNotIn('0600', simple.get(f'{url}deliveries/{archive}').content.decode())
                self.assertIn('0600', _session(self.admin).get(f'{url}deliveries/{archive}').content.decode())
            self.assertEqual(_session(self.admin).patch(
                url, {'target_url': corps['target_url']}, format='json').status_code, 200)

    def test_rep1_un_role_dont_on_retire_un_droit(self):
        """Le rôle de l'auteur change, pas son compte : même effet aussitôt."""
        role = self._role('tr', ['users_voir', 'integrations_gerer', 'crm_voir', 'client_pii_voir'])
        self.parti.role = role
        self.parti.save()
        _, brute = self._cle(self.parti)
        self.assertEqual(self._ouvre(brute, 'leads'), 200)
        role.permissions = ['users_voir', 'integrations_gerer']
        role.save()
        self.assertEqual(self._ouvre(brute, 'leads'), 403)

    def test_rep1_sans_role_la_cle_n_ouvre_rien(self):
        _, brute = ApiKey.issue(company=self.co, label='x', created_by=self.parti,
                                scopes=[SCOPE_READ_LEADS, SCOPE_READ_LICENCE])
        self.parti.role = None  # l'ancien palier « admin » reste posé : il ne vaut rien ici
        self.parti.save()
        self.assertEqual(
            (self._ouvre(brute, 'leads'), self._ouvre(brute, 'licence/statut')), (403, 403))

    def test_rep1_la_cle_d_un_directeur_ne_change_pas(self):
        from .portees import ALL_SCOPES
        directeur = User.objects.create_user(
            username='tr07-dir', password='x', company=self.co,
            role=self._role('Directeur', DIRECTEUR_PERMISSIONS, est_systeme=True))
        plateforme = User.objects.create_user(
            username='tr07-super', password='x', company=self.co, is_superuser=True)
        for auteur in (directeur, plateforme):
            with self.subTest(auteur=auteur.username):
                cle, brute = ApiKey.issue(
                    company=self.co, label='x', created_by=auteur, scopes=ALL_SCOPES)
                self.assertEqual(portees_actives(cle), ALL_SCOPES)
                self.assertEqual(self._ouvre(brute, 'leads'), 200)

    def test_rep1_un_export_deja_fait_ne_se_lit_plus(self):
        from .models import BulkJob
        cle, brute = self._cle(self.parti)
        job = BulkJob.objects.create(
            company=self.co, api_key=cle, entite='leads', type=BulkJob.TYPE_EXPORT)
        self.assertEqual(self._ouvre(brute, f'jobs/{job.pk}'), 200)
        self.parti.role = self._role('sans', ['users_voir', 'integrations_gerer'])
        self.parti.save()
        self.assertEqual(self._ouvre(brute, f'jobs/{job.pk}'), 404)

    def test_rep1_l_acces_oauth_suit_le_role(self):
        _, client_id, secret = OAuthClient.issue(
            company=self.co, label='x', scopes=[SCOPE_READ_LEADS], created_by=self.parti)
        jeton = APIClient().post('/api/public/v1/oauth/token/', {
            'grant_type': 'client_credentials', 'client_id': client_id,
            'client_secret': secret}, format='json').json()['access_token']
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {jeton}')
        self.assertEqual(api.get('/api/public/v1/leads/').status_code, 200)
        self.parti.role = self._role('sans', ['users_voir', 'integrations_gerer'])
        self.parti.save()
        self.assertEqual(api.get('/api/public/v1/leads/').status_code, 403)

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
