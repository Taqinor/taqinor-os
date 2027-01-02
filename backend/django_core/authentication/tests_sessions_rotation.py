"""Tests sessions actives + rotation forcée du mot de passe (N96).

Garanties centrales (additif, opt-in) :
  • Une connexion réussie crée UNE session traçable (appareil/IP), scopée à
    l'utilisateur ET à sa société. Un utilisateur ne voit JAMAIS les sessions
    d'un autre (multi-tenant).
  • Révoquer une session la retire de la liste et blackliste son jeton de
    rafraîchissement.
  • ``must_change_password`` défaut False : aucun compte existant n'est forcé.
    Un admin peut le passer à True ; le frontend le lit dans /auth/me/. Le
    changement de mot de passe efface le drapeau et horodate
    ``password_changed_at``.

Le throttle de connexion s'appuie sur le cache : on le bascule sur un cache
local en mémoire (pas de Redis) et on le vide avant chaque test.
"""
from datetime import timedelta

import pyotp
from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import make_password
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.identity.models import TrustedDevice
from apps.parametres.models import CompanyProfile
from authentication.models import Company, UserSession
from authentication.selectors import compte_de_connexion
from authentication.tests_matrice_acces import A, MDP, _Societe

User = get_user_model()

_LOCMEM_CACHE = {
    'default': {
        'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
    }
}


@override_settings(CACHES=_LOCMEM_CACHE)
class TestActiveSessions(TestCase):
    def setUp(self):
        cache.clear()
        self.company = Company.objects.create(nom='Sess Co', slug='sess-co')
        self.other_company = Company.objects.create(
            nom='Autre Co', slug='autre-co')
        self.user = User.objects.create_user(
            username='alice', password='motdepasse1', company=self.company)
        self.api = APIClient()

    def _login(self, user='alice', pwd='motdepasse1'):
        return self.api.post(
            '/api/django/token/',
            {'username': user, 'password': pwd}, format='json')

    def test_login_creates_session_row(self):
        """Une connexion réussie crée une ligne UserSession scopée."""
        self.assertEqual(UserSession.objects.count(), 0)
        resp = self._login()
        self.assertEqual(resp.status_code, 200, resp.data)
        sessions = UserSession.objects.filter(user=self.user)
        self.assertEqual(sessions.count(), 1)
        s = sessions.first()
        self.assertEqual(s.company_id, self.company.id)
        self.assertFalse(s.revoked)
        self.assertTrue(s.jti)

    def test_session_list_marks_current_device(self):
        """La liste renvoie la session courante marquée ``is_current``."""
        self._login()
        resp = self.api.get('/api/django/auth/sessions/')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(len(resp.data), 1)
        self.assertTrue(resp.data[0]['is_current'])
        # Le jti ne doit jamais être exposé.
        self.assertNotIn('jti', resp.data[0])

    def test_sessions_are_tenant_scoped(self):
        """Un utilisateur ne voit jamais les sessions d'un autre tenant."""
        self._login()
        # Session d'un utilisateur d'une AUTRE société.
        other = User.objects.create_user(
            username='bob', password='motdepasse2',
            company=self.other_company)
        UserSession.objects.create(
            user=other, company=self.other_company, jti='other-jti')
        resp = self.api.get('/api/django/auth/sessions/')
        self.assertEqual(len(resp.data), 1)
        self.assertNotIn(
            'other-jti',
            [UserSession.objects.get(pk=r['id']).jti for r in resp.data])

    def test_revoke_session_marks_revoked_and_hides_it(self):
        """Révoquer une session la marque ``revoked`` et la retire de la liste."""
        self._login()
        sid = UserSession.objects.get(user=self.user).id
        resp = self.api.post(
            f'/api/django/auth/sessions/{sid}/revoke/')
        self.assertEqual(resp.status_code, 200, resp.data)
        UserSession.objects.get(pk=sid)
        self.assertTrue(UserSession.objects.get(pk=sid).revoked)
        # AUD408 — révoquer SA PROPRE session courante coupe l'accès tout de
        # suite : les cookies sont effacés (le ``jti`` courant est désormais lu
        # avant le blacklistage) et le jeton d'accès déjà émis ne vaut plus rien
        # (claim de session comparé à ``UserSession.revoked``). Avant AUD408, la
        # requête suivante répondait encore 200 pendant 30 min.
        listing = self.api.get('/api/django/auth/sessions/')
        self.assertIn(listing.status_code, (401, 403))
        # Plus listée : vérifié depuis une NOUVELLE connexion.
        self._login()
        listing = self.api.get('/api/django/auth/sessions/')
        self.assertEqual(listing.status_code, 200, listing.data)
        self.assertNotIn(sid, [row['id'] for row in listing.data])

    def test_cannot_revoke_other_users_session(self):
        """Révoquer la session d'un autre utilisateur → 404 (jamais autorisé)."""
        self._login()
        other = User.objects.create_user(
            username='bob', password='motdepasse2', company=self.company)
        other_session = UserSession.objects.create(
            user=other, company=self.company, jti='bob-jti')
        resp = self.api.post(
            f'/api/django/auth/sessions/{other_session.id}/revoke/')
        self.assertEqual(resp.status_code, 404)
        other_session.refresh_from_db()
        self.assertFalse(other_session.revoked)

    def test_sessions_endpoint_requires_auth(self):
        """Non authentifié → 401/403."""
        resp = self.api.get('/api/django/auth/sessions/')
        self.assertIn(resp.status_code, (401, 403))

    def test_mes_appareils_ne_montre_que_ses_seances_encore_ouvertes(self):
        """D-PP-18 — nom lisible, l'appareil courant marqué ; ni celles d'un
        collègue, ni une séance fermée, ni un jeton arrivé à sa fin."""
        chrome = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0 '
                  'Safari/537.36')
        self.api.credentials(HTTP_USER_AGENT=chrome)
        self._login()
        collegue = User.objects.create_user(
            username='carla', password='x', company=self.company)

        def seance(user, jti, **champs):
            s = UserSession.objects.create(
                user=user, company=self.company, jti=jti,
                user_agent='Mozilla/5.0 (iPhone) Safari/604.1')
            UserSession.objects.filter(pk=s.pk).update(**champs)
        seance(self.user, 'telephone', ip_address='41.0.0.1')
        seance(self.user, 'fermee', revoked=True)
        seance(self.user, 'finie',
               created_at=timezone.now() - timedelta(days=8))
        seance(collegue, 'autre', ip_address='41.0.0.2')
        rep = self.api.get('/api/django/auth/mes-appareils/')
        self.assertEqual(rep.status_code, 200, rep.data)
        self.assertEqual(
            {(s['appareil'], s['is_current']) for s in rep.data},
            {('Chrome sur Windows', True), ('Safari sur iPhone', False)})
        self.assertEqual(len(rep.data), 2)

    def test_fermer_tous_ses_autres_appareils(self):
        """TR-65 — toutes mes séances sauf celle-ci ; jamais celles d'un collègue."""
        from apps.identity.models import TrustedDevice
        collegue = User.objects.create_user(
            username='carla', password='x', company=self.company)
        for n in range(22):
            UserSession.objects.create(user=self.user, company=self.company, jti=f'tr65-{n}')
        UserSession.objects.create(user=collegue, company=self.company, jti='tr65-autre')
        adresse = '/api/django/auth/mes-appareils/fermer-les-autres/'
        self._login()
        for jeton in ('ici', 'ailleurs'):
            TrustedDevice.objects.create(
                user=self.user, company=self.company, device_fingerprint=jeton,
                approuve_le=timezone.now(), expire_le=timezone.now() + timedelta(days=30))
        self.api.cookies['device_trust_id'] = 'ici'
        rep = self.api.post(adresse)
        self.assertEqual((rep.status_code, rep.data), (200, {'fermes': 22}))
        self.assertEqual(
            [s['is_current'] for s in self.api.get('/api/django/auth/mes-appareils/').data], [True])
        self.assertEqual(
            [d.device_fingerprint for d in TrustedDevice.objects.filter(revoque_le=None)], ['ici'])
        self.assertFalse(UserSession.objects.get(jti='tr65-autre').revoked)
        sans_cookie = APIClient()
        sans_cookie.force_authenticate(self.user)
        self.assertEqual(sans_cookie.post(adresse).status_code, 409)
        self.assertEqual(APIClient().post(adresse).status_code, 401)

    def test_ses_seances_restent_siennes_apres_un_changement_de_societe(self):
        """Passé à une autre société, on voit et on ferme encore tout."""
        self._login()
        perdu = UserSession.objects.create(
            user=self.user, company=self.company, jti='telephone-perdu')
        from apps.roles.models import Role
        from authentication.models import AppartenanceSociete
        self.user.societes_autorisees.add(self.company, self.other_company)
        AppartenanceSociete.objects.filter(
            user=self.user, company=self.other_company).update(
            role=Role.objects.create(
                company=self.other_company, nom='Commercial'))
        bascule = self.api.post(
            '/api/django/auth/switch-company/',
            {'company_id': self.other_company.pk}, format='json')
        self.assertEqual(bascule.status_code, 200, bascule.data)
        for route in ('mes-appareils', 'sessions'):
            rep = self.api.get(f'/api/django/auth/{route}/')
            self.assertEqual(rep.status_code, 200, rep.data)
            self.assertIn(perdu.pk, [s['id'] for s in rep.data])
            self.assertEqual(
                [s['is_current'] for s in rep.data].count(True), 1)
        rep = self.api.post(f'/api/django/auth/sessions/{perdu.pk}/revoke/')
        self.assertEqual(rep.status_code, 200, rep.data)
        perdu.refresh_from_db()
        self.assertTrue(perdu.revoked)


@override_settings(CACHES=_LOCMEM_CACHE)
class TestForcedRotation(TestCase):
    def setUp(self):
        cache.clear()
        self.company = Company.objects.create(nom='Rot Co', slug='rot-co')
        self.user = User.objects.create_user(
            username='carol', password='ancienMotDePasse1',
            company=self.company)
        self.api = APIClient()

    def _login(self, pwd='ancienMotDePasse1'):
        return self.api.post(
            '/api/django/token/',
            {'username': 'carol', 'password': pwd}, format='json')

    def test_default_must_change_password_is_false(self):
        """Aucun compte n'est forcé par défaut (pas de verrouillage)."""
        self.assertFalse(self.user.must_change_password)
        self.assertIsNone(self.user.password_changed_at)

    def test_me_exposes_must_change_password(self):
        """/auth/me/ expose ``must_change_password`` pour le frontend."""
        self._login()
        resp = self.api.get('/api/django/auth/me/')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertIn('must_change_password', resp.data)
        self.assertFalse(resp.data['must_change_password'])

    def test_drapeau_bloque_toute_route_hors_liste_blanche(self):
        """APFS3 — un compte au mot de passe à changer reçoit 403
        ``mot_de_passe_a_changer`` partout (lecture ET écriture) sauf
        /auth/me/, /auth/logout/, /auth/change-password/ ; 200 après."""
        from apps.crm.models import Lead
        from authentication.permissions import CODE_MOT_DE_PASSE_A_CHANGER

        # Un rôle qui LIT les leads (comme WrefRechercheClientRefTests) : le
        # 403 d'après le changement ne peut alors venir que du drapeau.
        self.user.must_change_password = True
        self.user.role_legacy = 'responsable'
        self.user.save(update_fields=['must_change_password', 'role_legacy'])
        self.assertEqual(self._login().status_code, 200)
        for methode, corps in (('get', None), ('post', {'nom': 'Bloqué'})):
            with self.subTest(methode=methode):
                resp = getattr(self.api, methode)(
                    '/api/django/crm/leads/', corps, format='json')
                self.assertEqual(resp.status_code, 403, resp.data)
                self.assertEqual(resp.data.get('code'),
                                 CODE_MOT_DE_PASSE_A_CHANGER, resp.data)
        self.assertFalse(Lead.objects.filter(nom='Bloqué').exists())
        self.assertEqual(self.api.get('/api/django/auth/me/').status_code, 200)
        resp = self.api.post('/api/django/auth/change-password/', {
            'current_password': 'ancienMotDePasse1',
            'new_password': 'nouveauMotDePasse2',
        }, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        resp = self.api.get('/api/django/crm/leads/')
        self.assertEqual(resp.status_code, 200, resp.data)

    def test_change_password_clears_flag_and_stamps(self):
        """Le changement efface le drapeau et horodate password_changed_at."""
        self.user.must_change_password = True
        self.user.save(update_fields=['must_change_password'])
        self._login()
        resp = self.api.post('/api/django/auth/change-password/', {
            'current_password': 'ancienMotDePasse1',
            'new_password': 'nouveauMotDePasse2',
        }, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.user.refresh_from_db()
        self.assertFalse(self.user.must_change_password)
        self.assertIsNotNone(self.user.password_changed_at)
        self.assertTrue(self.user.check_password('nouveauMotDePasse2'))

    def test_change_password_rejects_wrong_current(self):
        """Mauvais mot de passe actuel → 400, aucun changement."""
        self._login()
        resp = self.api.post('/api/django/auth/change-password/', {
            'current_password': 'faux',
            'new_password': 'nouveauMotDePasse2',
        }, format='json')
        self.assertEqual(resp.status_code, 400)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('ancienMotDePasse1'))

    # ── VX242 : le changement de mot de passe révoque les AUTRES sessions ──
    def test_change_password_revokes_other_sessions_but_not_current(self):
        """2 connexions actives ; on change le mot de passe depuis la 1re
        (cookies encore posés par ce client) : la 2e session doit être
        blacklistée/révoquée, la session courante doit rester active."""
        self._login()
        current_session = UserSession.objects.get(user=self.user)
        # Simule une 2e session active (autre appareil) sans passer par ce
        # client (qui écraserait les cookies de la session courante).
        other_session = UserSession.objects.create(
            user=self.user, company=self.company, jti='other-device-jti')

        resp = self.api.post('/api/django/auth/change-password/', {
            'current_password': 'ancienMotDePasse1',
            'new_password': 'nouveauMotDePasse2',
        }, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data.get('sessions_revoked'), 1)

        other_session.refresh_from_db()
        self.assertTrue(other_session.revoked)
        current_session.refresh_from_db()
        self.assertFalse(current_session.revoked)

    def test_change_password_blacklists_other_session_refresh_token(self):
        """La révocation blackliste aussi le jeton de rafraîchissement (pas
        seulement le flag `revoked`) : réutiliser ROTATE_REFRESH_TOKENS doit
        être bloqué. On vérifie via BlacklistedToken sur un OutstandingToken
        réel émis pour ce jti."""
        from django.utils import timezone
        from rest_framework_simplejwt.token_blacklist.models import (
            OutstandingToken, BlacklistedToken,
        )
        self._login()
        outstanding = OutstandingToken.objects.create(
            user=self.user, jti='blacklist-me-jti',
            token='fake-token-value',
            created_at=timezone.now(), expires_at=timezone.now(),
        )
        UserSession.objects.create(
            user=self.user, company=self.company, jti='blacklist-me-jti')

        resp = self.api.post('/api/django/auth/change-password/', {
            'current_password': 'ancienMotDePasse1',
            'new_password': 'nouveauMotDePasse2',
        }, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertTrue(
            BlacklistedToken.objects.filter(token=outstanding).exists())

    def test_change_password_no_other_sessions_reports_zero(self):
        """Une seule session active (la courante) : sessions_revoked=0, aucun
        message additionnel n'est nécessaire."""
        self._login()
        resp = self.api.post('/api/django/auth/change-password/', {
            'current_password': 'ancienMotDePasse1',
            'new_password': 'nouveauMotDePasse2',
        }, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data.get('sessions_revoked'), 0)

    def test_admin_can_force_rotation_via_user_endpoint(self):
        """Un admin peut poser must_change_password sur un compte de sa société."""
        from apps.roles.models import Role
        admin_role = Role.objects.create(
            company=self.company, nom='Directeur',
            permissions=['users_voir', 'roles_gerer'], est_systeme=True)
        admin = User.objects.create_user(
            username='admin', password='adminpass1',
            company=self.company, role=admin_role, role_legacy='admin')
        self.api.force_authenticate(user=admin)
        resp = self.api.patch(
            f'/api/django/users/{self.user.id}/',
            {'must_change_password': True}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.user.refresh_from_db()
        self.assertTrue(self.user.must_change_password)


class RelectureConnexionTests(_Societe):
    """Ce que deux relectures adverses ont ouvert, refermé : chaque essai est la
    requête qui passait."""

    def _jeton(self, nom, api=None, **corps):
        api = api or APIClient()
        corps = {'username': nom, 'password': MDP, **corps}
        return api, api.post(f'{A}token/', corps, format='json')

    def _double(self, compte):
        compte.totp_secret, compte.totp_enabled, compte.totp_dernier_pas = pyotp.random_base32(), True, None
        compte.save()
        return pyotp.TOTP(compte.totp_secret)

    def _retenir_permis(self, societe=None):
        CompanyProfile.objects.update_or_create(
            company=societe or self.co, defaults={'allow_device_trust': True, 'lockout_max_attempts': 3})
        cache.clear()

    def test_deux_identifiants_qui_ne_different_que_par_la_casse(self):
        self._retenir_permis(self.ailleurs)
        self._retenir_permis()
        code = self._double(self.cible)
        jumeau = self._compte('CIBLE', ['crm_voir'], company=self.ailleurs)
        code_jumeau = self._double(jumeau)
        # Verrou : les bonnes connexions du jumeau n'effacent pas les échecs.
        api, r = self._jeton('CIBLE', otp=code_jumeau.now(), trust_device=True)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(TrustedDevice.objects.filter(user=jumeau).count(), 1)
        self.assertFalse(UserSession.objects.filter(user=self.cible).exclude(jti='cible-tel').exists())
        # L'appareil du jumeau ne dispense pas la cible de son code.
        self.assertEqual(self._jeton('cible', api=api)[1].data.get('otp_required'), True)
        self.assertEqual(self._jeton('cible', otp=code.now())[1].status_code, 200)
        for _ in range(3):
            self._jeton('cible', password='faux')
            User.objects.filter(pk=jumeau.pk).update(totp_dernier_pas=None)
            self._jeton('CIBLE', otp=code_jumeau.now())
        User.objects.filter(pk=self.cible.pk).update(totp_dernier_pas=None)
        self.assertEqual(self._jeton('cible', otp=code.now())[1].status_code, 401)
        # Ses séances se ferment bien avec lui.
        UserSession.objects.filter(user=jumeau).update(revoked=False)
        self.assertEqual(compte_de_connexion('CIBLE'), jumeau)
        self.assertEqual(compte_de_connexion('cible'), self.cible)
        self.assertEqual(compte_de_connexion('Patron'), self.patron)
        self.assertIsNone(compte_de_connexion('  '))

    def test_un_appareil_ne_se_retient_qu_apres_un_code(self):
        self._retenir_permis()
        TrustedDevice.objects.all().delete()
        api, r = self._jeton('patron', trust_device=True)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(TrustedDevice.objects.count(), 0)
        totp = self._double(self.patron)
        api, r = self._jeton('patron', api=api, otp=totp.now(), trust_device=True)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(TrustedDevice.objects.count(), 1)
        # Revenir par l'appareil retenu ne prolonge pas la confiance.
        self.assertEqual(self._jeton('patron', api=api, trust_device=True)[1].status_code, 200)
        self.assertEqual(TrustedDevice.objects.count(), 1)
        # Retirer puis remettre la double vérification : le code est redemandé.
        self.assertEqual(api.post(
            f'{A}auth/2fa/disable/', {'password': MDP}, format='json').status_code, 200)
        self.assertFalse(TrustedDevice.objects.filter(revoque_le__isnull=True).exists())
        self.patron.refresh_from_db()
        self._double(self.patron)
        self.assertEqual(self._jeton('patron', api=api)[1].status_code, 401)

    def test_activer_redemande_le_code_partout(self):
        secret = self.client_du_patron().post(f'{A}auth/2fa/setup/').data['secret']
        TrustedDevice.objects.create(
            user=self.patron, company=self.co, device_fingerprint='avant',
            approuve_le=timezone.now(), expire_le=timezone.now() + timedelta(days=30))
        r = self.client_du_patron().post(
            f'{A}auth/2fa/enable/', {'code': pyotp.TOTP(secret).now()}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertFalse(self.patron.trusted_devices.filter(revoque_le__isnull=True).exists())

    def client_du_patron(self):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.patron)}')
        return api

    def test_un_code_de_secours_ne_sert_qu_une_fois(self):
        """Deux connexions qui ont lu la même liste avant d'écrire."""
        self._double(self.patron)
        User.objects.filter(pk=self.patron.pk).update(
            totp_recovery_codes=[make_password('AAAA2222'), make_password('BBBB3333')])
        un, deux, trois = (User.objects.get(pk=self.patron.pk) for _ in range(3))
        self.assertTrue(un.verify_totp('AAAA2222'))
        self.assertFalse(deux.verify_totp('AAAA2222'))
        self.assertTrue(trois.verify_totp('BBBB3333'))
        self.patron.refresh_from_db()
        self.assertEqual(self.patron.totp_recovery_codes, [])

    def test_basculer_de_societe_continue_la_seance(self):
        CompanyProfile.objects.update_or_create(company=self.co, defaults={'session_absolute_hours': 8})
        api = self._entrer(self.patron)
        debut = timezone.now() - timedelta(hours=7, minutes=50)
        UserSession.objects.filter(user=self.patron).update(created_at=debut, last_mfa_at=debut)
        r = api.post(f'{A}auth/switch-company/', {'company_id': self.co.pk}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        seance = UserSession.objects.get(user=self.patron, revoked=False)
        self.assertEqual((seance.created_at, seance.last_mfa_at), (debut, debut))
        self.assertEqual(api.get(f'{A}auth/me/').status_code, 200)
        UserSession.objects.filter(pk=seance.pk).update(created_at=debut - timedelta(hours=1))
        self.assertEqual(api.post(f'{A}auth/token/refresh/').status_code, 401)

    def test_la_limite_d_envoi_suit_la_recherche_du_compte(self):
        from authentication.lien_mot_de_passe import reserver_envoi
        self.assertTrue(reserver_envoi('cible')[0])
        for ecriture in ('CIBLE', ' Cible ', 'c\u0131ble'):
            self.assertFalse(reserver_envoi(ecriture)[0], ecriture)

    def test_un_identifiant_neuf_ne_double_pas_un_autre_a_la_casse_pres(self):
        """Toutes sociétés confondues ; un ancien doublon garde ses autres gestes."""
        from authentication.views_console_create import _username_libre
        self._compte('Ailleurs1', company=self.ailleurs)
        api = self.client_du_patron()
        corps = {'username': 'AILLEURS1', 'password': 'Panneaux-du-toit-2028', 'role': self.libre.pk}
        for r in (api.post(f'{A}register/', corps, format='json'),
                  api.post(f'{A}users/', corps, format='json'),
                  api.patch(f'{A}users/{self.cible.pk}/', {'username': 'ailleurs1'}, format='json')):
            self.assertEqual(r.status_code, 409, r.data)
        self.assertFalse(User.objects.filter(username__in=['AILLEURS1', 'ailleurs1']).exists())
        ancien = self._compte('CIBLE')
        for corps in ({'first_name': 'Nadia'}, {'username': 'CIBLE', 'first_name': 'Nadia'}):
            r = api.patch(f'{A}users/{ancien.pk}/', corps, format='json')
            self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(_username_libre('ailleurs1@x.ma', ''), 'ailleurs1-1')
