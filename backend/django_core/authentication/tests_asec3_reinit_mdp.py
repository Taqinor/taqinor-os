"""ASEC3 — le mot de passe d'un compte se réinitialise par une action dédiée.

``POST /users/<id>/reinitialiser-mot-de-passe/`` : politique de mot de passe,
révocation de toutes les sessions de la cible, rotation forcée, journal (jamais
la valeur). Le PATCH/PUT générique refuse ``password`` (400
``password_via_reinitialisation``) ; la création sans mot de passe rend 400 (et
non plus un 500).
"""
from datetime import timedelta
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.identity.models import BreakGlassGrant
from apps.parametres.models import SettingsAuditLog
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    ADMIN_PERMISSIONS,
    COMMERCIAL_PERMISSIONS,
    DIRECTEUR_PERMISSIONS,
)
from authentication import services
from authentication.models import Company, UserSession
from authentication.role_tiers import exiger_courriel
from authentication.session_policy import SESSION_CLAIM

User = get_user_model()

_URL = '/api/django/users/{}/reinitialiser-mot-de-passe/'


class DirecteurSansBaseTests(SimpleTestCase):
    """D-CHL5-73 — le mot de passe et l'adresse d'un Directeur ne changent que
    par un Directeur, ou par lui-même."""

    def setUp(self):
        societe = Company(pk=1, nom='A')

        def compte(pk, codes, **kw):
            role = Role(pk=pk, nom=str(pk), company=societe, permissions=list(codes)) if codes else None
            return User(pk=pk, username=str(pk), email=f'{pk}@x.ma', company=societe, role=role, **kw)
        self.directeur = compte(1, DIRECTEUR_PERMISSIONS)
        self.second = compte(2, DIRECTEUR_PERMISSIONS)
        self.admin = compte(3, ADMIN_PERMISSIONS)
        self.commercial = compte(4, COMMERCIAL_PERMISSIONS)
        self.proprietaire = compte(5, None, role_legacy='admin')

    def _suspendu(self, suspendu):
        return mock.patch('apps.identity.selectors.retrouvera_role_directeur', return_value=suspendu)

    def _reinitialiser(self, acteur, cible, suspendu=False):
        """Le mot de passe s'arrête à la politique : rien n'est écrit."""
        with self._suspendu(suspendu), mock.patch(
                'authentication.password_policy.validate_new_password', return_value=['politique']):
            return services.reinitialiser_mot_de_passe(acteur, cible, '')

    def test_mot_de_passe_refus_d_un_administrateur(self):
        for cible in (self.directeur, self.proprietaire):
            with self.assertRaises(PermissionDenied) as refus:
                self._reinitialiser(self.admin, cible)
            self.assertEqual(refus.exception.detail['code'], 'role_directeur')
            self.assertIn('demandez à un autre Directeur', str(refus.exception.detail['detail']))

    def test_directeur_suspendu_par_un_acces_d_urgence(self):
        with self.assertRaises(PermissionDenied):
            self._reinitialiser(self.admin, self.commercial, suspendu=True)
        self.assertEqual(self._reinitialiser(self.commercial, self.commercial, suspendu=True), ['politique'])

    def test_les_autres_gestes_restent(self):
        for acteur, cible in ((self.directeur, self.second), (self.proprietaire, self.directeur),
                              (self.directeur, self.admin), (self.admin, self.commercial),
                              (self.admin, self.admin)):
            self.assertEqual(self._reinitialiser(acteur, cible), ['politique'])

    def test_adresse_d_un_directeur(self):
        with self._suspendu(False):
            for acteur in (self.admin, None):  # None : annuaire externe
                with self.assertRaises(PermissionDenied) as refus:
                    exiger_courriel(acteur, self.directeur, 'pirate@x.ma')
                self.assertEqual(refus.exception.detail['code'], 'role_directeur')
                exiger_courriel(acteur, self.directeur, self.directeur.email)
                exiger_courriel(acteur, self.commercial, 'neuf@x.ma')
            exiger_courriel(self.second, self.directeur, 'neuf@x.ma')
            exiger_courriel(self.directeur, self.directeur, 'neuf@x.ma')


class ReinitialisationMotDePasseTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='ASEC3 Co', slug='asec3-co')
        self.r_dir = Role.objects.create(
            company=self.company, nom='Directeur',
            permissions=list(DIRECTEUR_PERMISSIONS), est_systeme=True)
        self.r_com = Role.objects.create(
            company=self.company, nom='Commercial',
            permissions=list(COMMERCIAL_PERMISSIONS), est_systeme=True)
        self.directeur = User.objects.create_user(
            username='asec3_dir', password='Dir-mdp-123!', role=self.r_dir,
            company=self.company)
        self.cible = User.objects.create_user(
            username='asec3_com', password='Ancien-mdp-123!', role=self.r_com,
            company=self.company)
        self.api = APIClient()
        self.api.force_authenticate(self.directeur)

    def test_corps_non_objet_400(self):
        # api-fuzz-full 41773314544 : `-1.5` en corps levait AttributeError (500).
        r = self.api.post(_URL.format(self.cible.pk), -1.5, format='json')
        self.assertEqual(r.status_code, 400, r.data)

    def _session_active(self, user):
        refresh = RefreshToken.for_user(user)
        UserSession.objects.create(
            company=self.company, user=user, jti=refresh['jti'])
        access = refresh.access_token
        access[SESSION_CLAIM] = refresh['jti']
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {access}')
        return api

    def test_action_dediee_applique_politique(self):
        resp = self.api.post(
            _URL.format(self.cible.id), {'password': 'a'}, format='json')
        self.assertEqual(resp.status_code, 400, resp.data)
        self.assertIn('password', resp.data)
        self.cible.refresh_from_db()
        self.assertTrue(self.cible.check_password('Ancien-mdp-123!'))

        resp = self.api.post(
            _URL.format(self.cible.id), {'password': 'Nouveau-mdp-456!'},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.cible.refresh_from_db()
        self.assertTrue(self.cible.check_password('Nouveau-mdp-456!'))
        self.assertTrue(self.cible.must_change_password)

    def test_cible_avertie_par_notification_securite(self):
        """AMSG82 — réinitialisation réussie : 1 notification SECURITY_CHANGE à
        la cible, sans le mot de passe ; refus de politique : aucune."""
        from apps.notifications.models import Notification
        from apps.notifications.types_evenements import EventType

        def avertissements():
            return Notification.objects.filter(recipient=self.cible, event_type=EventType.SECURITY_CHANGE)
        resp = self.api.post(_URL.format(self.cible.id), {'password': 'a'}, format='json')
        self.assertEqual(resp.status_code, 400, resp.data)
        self.assertEqual(avertissements().count(), 0)
        with self.captureOnCommitCallbacks(execute=True):
            resp = self.api.post(_URL.format(self.cible.id), {'password': 'Nouveau-mdp-456!'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        avis = avertissements().get()
        self.assertEqual(avis.company_id, self.company.id)
        self.assertNotIn('Nouveau-mdp-456!', avis.title + avis.body)
        self.assertFalse(Notification.objects.filter(
            recipient=self.directeur, event_type=EventType.SECURITY_CHANGE).exists())

    def test_action_dediee_revoque_sessions_cible(self):
        api_cible = self._session_active(self.cible)
        self.assertEqual(api_cible.get('/api/django/auth/me/').status_code, 200)
        resp = self.api.post(
            _URL.format(self.cible.id), {'password': 'Nouveau-mdp-456!'},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertFalse(
            UserSession.objects.filter(user=self.cible, revoked=False).exists())
        self.assertEqual(api_cible.get('/api/django/auth/me/').status_code, 401)

    def test_action_dediee_journalise(self):
        resp = self.api.post(
            _URL.format(self.cible.id), {'password': 'Nouveau-mdp-456!'},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        lignes = SettingsAuditLog.objects.filter(
            company=self.company, section='utilisateurs',
            field=f'user:{self.cible.username}:mot_de_passe')
        self.assertEqual(lignes.count(), 1)
        ligne = lignes.get()
        self.assertEqual(ligne.user_id, self.directeur.id)
        self.assertNotIn('Nouveau-mdp-456!', ligne.new_value)
        self.assertNotIn('Nouveau-mdp-456!', ligne.old_value)
        # Une relecture ne duplique rien.
        self.api.get(f'/api/django/users/{self.cible.id}/')
        self.assertEqual(lignes.count(), 1)

    def test_forme_400_politique_409(self):
        # ENF11 : forme publiée (< 8 car., tout numérique) = 400 ; refus de
        # politique que le schéma ne dit pas (trop courant) = 409.
        for mdp, attendu in (('a', 400), ('12345678901', 400),
                             ('password123', 409)):
            resp = self.api.post(
                _URL.format(self.cible.id), {'password': mdp}, format='json')
            self.assertEqual(resp.status_code, attendu, (mdp, resp.data))
            self.assertIn('password', resp.data)

    def test_password_non_texte_400(self):
        # api-fuzz-pr 30/10 : `{"password": [null, null]}` atteignait
        # `password.lower()` des validateurs Django (AttributeError, 500).
        for mdp in ([None, None], {'a': 1}, 12345678):
            resp = self.api.post(
                _URL.format(self.cible.id), {'password': mdp}, format='json')
            self.assertEqual(resp.status_code, 400, (mdp, resp.data))
            self.assertIn('password', resp.data)
        self.cible.refresh_from_db()
        self.assertTrue(self.cible.check_password('Ancien-mdp-123!'))

    def test_password_refuse_dans_patch(self):
        for methode in ('patch', 'put'):
            with self.subTest(methode=methode):
                corps = {'password': 'Nouveau-mdp-456!'}
                if methode == 'put':
                    corps['username'] = self.cible.username
                resp = getattr(self.api, methode)(
                    f'/api/django/users/{self.cible.id}/', corps, format='json')
                self.assertEqual(resp.status_code, 400, resp.data)
                self.assertEqual(
                    resp.data.get('code'), 'password_via_reinitialisation')
                self.cible.refresh_from_db()
                self.assertTrue(self.cible.check_password('Ancien-mdp-123!'))

    def test_creation_sans_mdp_400(self):
        resp = self.api.post(
            '/api/django/users/', {'username': 'sans_mdp'}, format='json')
        self.assertEqual(resp.status_code, 400, resp.data)
        self.assertIn('password', resp.data)
        self.assertFalse(User.objects.filter(username='sans_mdp').exists())

        resp = self.api.post(
            '/api/django/users/', {'username': 'mdp_faible', 'password': 'a'},
            format='json')
        # CI #1001 fuzz : corps conforme, politique de la société en conflit
        # -> 409 (comme ``register/``), plus un 400.
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertIn('password', resp.data)
        self.assertFalse(User.objects.filter(username='mdp_faible').exists())

    def test_rang_inferieur_ne_reinitialise_pas_un_directeur(self):
        api = APIClient()
        api.force_authenticate(self.cible)
        resp = api.post(
            _URL.format(self.directeur.id), {'password': 'Nouveau-mdp-456!'},
            format='json')
        self.assertEqual(resp.status_code, 403)
        self.directeur.refresh_from_db()
        self.assertTrue(self.directeur.check_password('Dir-mdp-123!'))

    def _administrateur(self):
        role = Role.objects.create(company=self.company, nom='Administrateur',
                                   permissions=list(ADMIN_PERMISSIONS), est_systeme=True)
        api = APIClient()
        api.force_authenticate(User.objects.create_user(
            username='asec3_adm', password='Adm-mdp-123!', role=role, company=self.company))
        return api

    def test_administrateur_refuse_sur_un_directeur(self):
        """D-CHL5-73 — prendre le mot de passe du Directeur prenait ses droits."""
        api, corps = self._administrateur(), {'password': 'Nouveau-mdp-456!'}
        resp = api.post(_URL.format(self.directeur.id), corps, format='json')
        self.assertEqual(resp.status_code, 403, resp.data)
        self.assertEqual(resp.data['code'], 'role_directeur')
        self.directeur.refresh_from_db()
        self.assertTrue(self.directeur.check_password('Dir-mdp-123!'))
        self.assertEqual(api.post(_URL.format(self.cible.id), corps, format='json').status_code, 200)

    def test_directeur_retrograde_pendant_un_acces_d_urgence(self):
        """D-CHL5-73 — protégé tant que la révocation peut lui rendre son rôle."""
        api, corps = self._administrateur(), {'password': 'Nouveau-mdp-456!'}
        octroi = BreakGlassGrant.objects.create(
            company=self.company, user=self.directeur, motif='x', role_id_avant=str(self.r_dir.pk),
            active_jusqu_a=timezone.now() - timedelta(minutes=1))
        User.objects.filter(pk=self.directeur.pk).update(role=self.r_com)
        self.assertEqual(api.post(_URL.format(self.directeur.id), corps, format='json').status_code, 403)
        octroi.revoque_le = timezone.now()
        octroi.save(update_fields=['revoque_le'])
        self.assertEqual(api.post(_URL.format(self.directeur.id), corps, format='json').status_code, 200)

    def test_corps_publie_de_modification_sans_password(self):
        """CI #997 api-fuzz : le corps PUT/PATCH du schéma ne promet pas un
        champ que la vue refuse (400 ``password_via_reinitialisation``)."""
        from authentication.serializers import (
            UserModificationSerializer, UserSerializer)
        self.assertIn('password', UserSerializer().fields)
        self.assertNotIn('password', UserModificationSerializer().fields)

    def test_corps_publie_minlength_8_et_motif_non_numerique(self):
        """ENF11 : le champ déclaré porte ``min_length=8`` (publié ``minLength``)
        et le motif « pas entièrement numérique » (publié ``pattern``)."""
        from authentication.corps_requetes import MotDePasseReinit
        champ = MotDePasseReinit()
        self.assertEqual(champ.min_length, 8)
        champ.run_validation('abcdefg1')
        for mauvais in (':', '1234567890'):
            with self.assertRaises(Exception):
                champ.run_validation(mauvais)
