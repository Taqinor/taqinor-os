"""ASEC3, TR-27 — personne ne tape le mot de passe d'un autre.

``POST /users/<id>/reinitialiser-mot-de-passe/`` envoie un lien à l'adresse du
compte (décidé le 02/01/2027). Le PATCH/PUT générique refuse ``password`` (400
``password_via_reinitialisation``) ; la création sans mot de passe rend 400 (et
non plus un 500).
"""
import re
from datetime import timedelta
from io import StringIO
from unittest import mock

from django.contrib.auth import get_user_model
from django.core import mail
from django.core.cache import cache
from django.test import RequestFactory, SimpleTestCase, TestCase, override_settings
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
from authentication import lien_mot_de_passe, password_policy, services
from authentication.models import Company, LienMotDePasse, UserSession
from authentication.services import exiger_courriel
from authentication.session_policy import SESSION_CLAIM
from authentication.tasks import envoyer_lien_mot_de_passe_task

User = get_user_model()

_URL = '/api/django/users/{}/reinitialiser-mot-de-passe/'


class DirecteurSansBaseTests(SimpleTestCase):
    """D-CHL5-73 — le mot de passe et l'adresse d'un Directeur ne changent que
    par un Directeur, ou par lui-même."""

    def setUp(self):
        ailleurs = mock.patch('authentication.role_tiers.dirige_une_autre_societe', return_value=False)
        ailleurs.start()
        self.addCleanup(ailleurs.stop)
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
        with self._suspendu(suspendu):
            return services.exiger_reinitialisation(acteur, cible)

    def test_mot_de_passe_refus_d_un_administrateur(self):
        for cible in (self.directeur, self.proprietaire):
            with self.assertRaises(PermissionDenied) as refus:
                self._reinitialiser(self.admin, cible)
            self.assertEqual(refus.exception.detail['code'], 'role_directeur')
            self.assertIn('demandez à un autre Directeur', str(refus.exception.detail['detail']))

    def test_directeur_suspendu_par_un_acces_d_urgence(self):
        with self.assertRaises(PermissionDenied):
            self._reinitialiser(self.admin, self.commercial, suspendu=True)
        self._reinitialiser(self.commercial, self.commercial, suspendu=True)

    def test_les_autres_gestes_restent(self):
        for acteur, cible in ((self.directeur, self.second), (self.proprietaire, self.directeur),
                              (self.directeur, self.admin), (self.admin, self.commercial),
                              (self.admin, self.admin)):
            self._reinitialiser(acteur, cible)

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


@override_settings(ANYMAIL={'SENDINBLUE_API_KEY': 'cle-de-test'},
                   PUBLIC_BASE_URL='https://erp.exemple.ma')
class ReinitialisationMotDePasseTests(TestCase):
    def setUp(self):
        cache.clear()
        self.company = Company.objects.create(nom='ASEC3 Co', slug='asec3-co')
        self.r_dir = Role.objects.create(
            company=self.company, nom='Directeur',
            permissions=list(DIRECTEUR_PERMISSIONS), est_systeme=True)
        self.r_com = Role.objects.create(
            company=self.company, nom='Commercial',
            permissions=list(COMMERCIAL_PERMISSIONS), est_systeme=True)
        self.directeur = User.objects.create_user(
            username='asec3_dir', password='Dir-mdp-123!', role=self.r_dir, email='dir@x.ma',
            company=self.company)
        self.cible = User.objects.create_user(
            username='asec3_com', password='Ancien-mdp-123!', role=self.r_com, email='com@x.ma',
            company=self.company)
        self.api = APIClient()
        self.api.force_authenticate(self.directeur)

    def _session_active(self, user):
        refresh = RefreshToken.for_user(user)
        UserSession.objects.create(
            company=self.company, user=user, jti=refresh['jti'])
        access = refresh.access_token
        access[SESSION_CLAIM] = refresh['jti']
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {access}')
        return api

    def _envoyer(self, cible=None, api=None, corps=None):
        return (api or self.api).post(_URL.format((cible or self.cible).pk), corps, format='json')

    def test_un_gerant_envoie_un_lien_et_ne_tape_rien(self):
        """TR-27 — le lien part à l'adresse du compte ; le gérant ne le voit pas ;
        le mot de passe actuel sert jusqu'au choix, qui ferme les séances."""
        api_cible = self._session_active(self.cible)
        resp = self._envoyer()
        self.assertEqual((resp.status_code, resp.data), (200, {'envoye_a': 'com@x.ma'}))
        courriel = mail.outbox[-1]
        self.assertEqual(courriel.to, ['com@x.ma'])
        self.assertIn('asec3_dir vous envoie ce lien', courriel.body)
        jeton = re.search(r'/nouveau-mot-de-passe#(\S+)', courriel.body).group(1)
        self.cible.refresh_from_db()
        self.assertTrue(self.cible.check_password('Ancien-mdp-123!'))
        self.assertEqual(api_cible.get('/api/django/auth/me/').status_code, 200)
        ligne = SettingsAuditLog.objects.get(field='user:asec3_com:lien_mot_de_passe')
        self.assertEqual((ligne.user_id, ligne.new_value), (self.directeur.pk, 'com@x.ma'))
        self.assertFalse(SettingsAuditLog.objects.filter(new_value__contains=jeton).exists())
        self.assertEqual(APIClient().post(f'{_OUBLI}choisir/', {
            'jeton': jeton, 'mot_de_passe': 'Nouveau-mdp-456!'}, format='json').status_code, 200)
        self.cible.refresh_from_db()
        self.assertTrue(self.cible.check_password('Nouveau-mdp-456!'))
        self.assertEqual(api_cible.get('/api/django/auth/me/').status_code, 401)

    def test_un_mot_de_passe_tape_est_refuse(self):
        for valeur in ('Nouveau-mdp-456!', '', None, [None], {'a': 1}):
            with self.subTest(valeur=valeur):
                resp = self._envoyer(corps={'password': valeur})
                self.assertEqual(resp.status_code, 400, resp.data)
                self.assertIn('envoyez-lui un lien', str(resp.data['password']))
        self.assertEqual(mail.outbox, [])
        self.cible.refresh_from_db()
        self.assertTrue(self.cible.check_password('Ancien-mdp-123!'))

    def test_le_lien_qui_ne_peut_pas_partir_dit_pourquoi(self):
        def compte(**champs):
            User.objects.filter(pk=self.cible.pk).update(**champs)
        for champs, code in (({'email': ''}, 'sans_adresse'),
                             ({'email': 'com@x.ma', 'is_active': False}, 'lien_sans_objet')):
            with self.subTest(code=code):
                compte(**champs)
                resp = self._envoyer()
                self.assertEqual((resp.status_code, resp.data['code']), (409, code))
        compte(is_active=True)
        with override_settings(ANYMAIL={}), mock.patch.dict('os.environ', {}, clear=False):
            resp = self._envoyer()
            self.assertEqual((resp.status_code, resp.data['code']), (409, 'courriel_non_regle'))
        with mock.patch('django.core.mail.send_mail', side_effect=OSError('panne')):
            self.assertEqual(self._envoyer().status_code, 503)
        self.assertEqual(mail.outbox, [])
        self.assertFalse(SettingsAuditLog.objects.filter(field__endswith=':lien_mot_de_passe').exists())

    def test_deux_liens_de_suite_attendent(self):
        """La pause du gérant ne se compte pas avec celle de la personne."""
        self.assertEqual(self._envoyer().status_code, 200)
        self.assertEqual(self._envoyer().status_code, 429)
        self.assertEqual(self._envoyer(self.directeur).status_code, 200)
        self.assertTrue(lien_mot_de_passe.reserver_envoi('asec3_com')[0])
        self.assertEqual(len(mail.outbox), 2)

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
        resp = self._envoyer(self.directeur, api)
        self.assertEqual(resp.status_code, 403)
        self.directeur.refresh_from_db()
        self.assertTrue(self.directeur.check_password('Dir-mdp-123!'))

    def _administrateur(self):
        role = Role.objects.create(company=self.company, nom='Administrateur',
                                   permissions=list(ADMIN_PERMISSIONS), est_systeme=True)
        api = APIClient()
        api.force_authenticate(User.objects.create_user(
            username='asec3_adm', password='Adm-mdp-123!', role=role, company=self.company,
            email='adm@x.ma'))
        return api

    def test_administrateur_refuse_sur_un_directeur(self):
        """D-CHL5-73 — prendre le mot de passe du Directeur prenait ses droits."""
        api = self._administrateur()
        resp = self._envoyer(self.directeur, api)
        self.assertEqual(resp.status_code, 403, resp.data)
        self.assertEqual(resp.data['code'], 'role_directeur')
        self.directeur.refresh_from_db()
        self.assertTrue(self.directeur.check_password('Dir-mdp-123!'))
        self.assertEqual(self._envoyer(self.cible, api).status_code, 200)

    def test_directeur_retrograde_pendant_un_acces_d_urgence(self):
        """D-CHL5-73 — protégé tant que la révocation peut lui rendre son rôle."""
        api = self._administrateur()
        octroi = BreakGlassGrant.objects.create(
            company=self.company, user=self.directeur, motif='x', role_id_avant=str(self.r_dir.pk),
            active_jusqu_a=timezone.now() - timedelta(minutes=1))
        User.objects.filter(pk=self.directeur.pk).update(role=self.r_com)
        self.assertEqual(self._envoyer(self.directeur, api).status_code, 403)
        octroi.revoque_le = timezone.now()
        octroi.save(update_fields=['revoque_le'])
        self.assertEqual(self._envoyer(self.directeur, api).status_code, 200)

    def test_corps_publie_de_modification_sans_password(self):
        """CI #997 api-fuzz : le corps PUT/PATCH du schéma ne promet pas un
        champ que la vue refuse (400 ``password_via_reinitialisation``)."""
        from authentication.serializers import (
            UserModificationSerializer, UserSerializer)
        self.assertIn('password', UserSerializer().fields)
        self.assertNotIn('password', UserModificationSerializer().fields)


_OUBLI = '/api/django/auth/mot-de-passe-oublie/'
_ENVOI_REEL = {'SENDINBLUE_API_KEY': 'cle-de-test'}


_TACHE = 'authentication.tasks.envoyer_lien_mot_de_passe_task.delay'


@override_settings(ANYMAIL=_ENVOI_REEL, PUBLIC_BASE_URL='https://erp.exemple.ma')
class AdresseChangeeTests(TestCase):
    """REP-4 (décidé le 02/01/2027) — une adresse changée par un autre qu'un
    Directeur : l'ancienne est prévenue, aucun lien avant 24 heures."""

    OUBLI = '/api/django/auth/mot-de-passe-oublie/'

    def setUp(self):
        cache.clear()
        file = mock.patch(_TACHE, side_effect=envoyer_lien_mot_de_passe_task)
        file.start()
        self.addCleanup(file.stop)
        self.co = Company.objects.create(nom='REP4', slug='rep4')

        def compte(nom, codes, **champs):
            role = Role.objects.create(company=self.co, nom=nom, permissions=list(codes), est_systeme=True)
            return User.objects.create_user(username=f'rep4_{nom}', password='Ancien-mdp-123!', role=role,
                                            company=self.co, email=f'{nom.lower()}@x.ma', **champs)
        self.directeur = compte('Directeur', DIRECTEUR_PERMISSIONS)
        self.admin = compte('Administrateur', ADMIN_PERMISSIONS, first_name='Nadia')
        self.cible = compte('Commercial', COMMERCIAL_PERMISSIONS)

    def _api(self, acteur):
        api = APIClient()
        api.force_authenticate(acteur)
        return api

    def _changer(self, acteur, adresse='neuve@y.ma', cible=None):
        with self.captureOnCommitCallbacks(execute=True):
            resp = self._api(acteur).patch(
                f'/api/django/users/{(cible or self.cible).pk}/', {'email': adresse}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.cible.refresh_from_db()

    def _lien(self, acteur):
        cache.clear()  # la limite d'envois a ses propres essais
        return self._api(acteur).post(_URL.format(self.cible.pk))

    def _oubli(self, identifiant='rep4_Commercial'):
        cache.clear()
        mail.outbox.clear()
        resp = APIClient().post(self.OUBLI, {'identifiant': identifiant}, format='json')
        return resp, [m for m in mail.outbox if '/nouveau-mot-de-passe#' in m.body]

    def _plus_tard(self, **duree):
        plus_tard = timezone.now() + timedelta(**duree)
        return mock.patch('authentication.adresse_courriel.timezone.now', return_value=plus_tard)

    def _journal(self, champ):
        return SettingsAuditLog.objects.filter(
            field=f'user:rep4_Commercial:{champ}').order_by('pk').last()

    def test_l_ancienne_adresse_est_prevenue_sans_la_nouvelle(self):
        self._changer(self.admin)
        a_l_ancienne = [m for m in mail.outbox if m.to == ['commercial@x.ma']]
        self.assertEqual(len(a_l_ancienne), 1)
        texte = a_l_ancienne[0].subject + a_l_ancienne[0].body
        self.assertIn('Nadia', texte)
        self.assertNotIn('neuve', texte)
        self.assertNotIn('y.ma', texte)
        ligne = self._journal('courriel')
        self.assertEqual((ligne.user, ligne.old_value, ligne.new_value),
                         (self.admin, 'commercial@x.ma', 'neuve@y.ma'))
        self.assertEqual(self._journal('courriel_avertissement').new_value, 'prévenue')
        avis = self.cible.notifications.latest('pk') if hasattr(self.cible, 'notifications') else None
        if avis is not None:
            self.assertNotIn('neuve', avis.body)

    def test_l_identifiant_change_avec_l_adresse_ne_la_revele_pas(self):
        with self.captureOnCommitCallbacks(execute=True):
            resp = self._api(self.admin).patch(f'/api/django/users/{self.cible.pk}/', {
                'email': 'neuve@y.ma', 'username': 'neuve@y.ma'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        a_l_ancienne = [m for m in mail.outbox if m.to == ['commercial@x.ma']]
        self.assertEqual(len(a_l_ancienne), 1)
        self.assertNotIn('neuve', a_l_ancienne[0].subject + a_l_ancienne[0].body)

    def test_celui_qui_change_la_sienne_n_y_lit_pas_la_nouvelle(self):
        User.objects.filter(pk=self.admin.pk).update(
            email='avant@x.ma', username='neuf@x.ma', first_name='', last_name='')
        self.admin.refresh_from_db()
        with self.captureOnCommitCallbacks(execute=True):
            resp = self._api(self.admin).patch(
                f'/api/django/users/{self.admin.pk}/', {'email': 'neuf@x.ma'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        (courriel,) = [m for m in mail.outbox if m.to == ['avant@x.ma']]
        self.assertNotIn('neuf', courriel.body)

    def test_un_avertissement_qui_ne_part_pas_est_ecrit(self):
        with mock.patch('authentication.lien_mot_de_passe.courriel_possible', return_value=False):
            self._changer(self.admin)
        self.assertIn('non prévenue', self._journal('courriel_avertissement').new_value)
        self.assertEqual(self._lien(self.admin).data['code'], 'adresse_recente')

    def test_le_lien_attend_24_heures_par_les_deux_chemins(self):
        self._changer(self.admin)
        for duree, attend in (({'minutes': 1}, True), ({'hours': 23, 'minutes': 59}, True),
                              ({'hours': 24, 'minutes': 1}, False)):
            with self.subTest(duree=duree), self._plus_tard(**duree):
                resp = self._lien(self.admin)
                self.assertEqual(resp.status_code, 409 if attend else 200, resp.data)
                if attend:
                    self.assertEqual(resp.data['code'], 'adresse_recente')
                for identifiant in ('rep4_Commercial', 'neuve@y.ma'):
                    resp, liens = self._oubli(identifiant)
                    self.assertEqual((resp.status_code, len(liens)), (200, 0 if attend else 1))

    def test_la_demande_publique_ne_dit_pas_l_attente(self):
        self._changer(self.admin)
        pendant, _ = self._oubli()
        inconnu, _ = self._oubli('personne-ici')
        self.assertEqual((pendant.status_code, pendant.data), (inconnu.status_code, inconnu.data))

    def test_un_second_changement_ou_un_retour_repart_pour_24_heures(self):
        self._changer(self.admin)
        with self._plus_tard(hours=20):
            self._changer(self.admin, 'autre@y.ma')
        with self._plus_tard(hours=30):
            self.assertEqual(self._lien(self.admin).status_code, 409)
        self._changer(self.admin, 'commercial@x.ma')
        self.assertEqual(self._lien(self.admin).status_code, 409)

    def test_un_lien_deja_parti_ne_sert_pas_pendant_l_attente(self):
        jeton = lien_mot_de_passe.creer_lien(self.cible)
        self._changer(self.admin)
        self._changer(self.admin, 'commercial@x.ma')
        self.assertEqual(lien_mot_de_passe.etat_du_lien(jeton)[0], 'expire')

    def test_un_directeur_n_attend_pas(self):
        self._changer(self.directeur)
        self.assertEqual([m for m in mail.outbox if m.to == ['commercial@x.ma']], [])
        self.assertEqual(self._lien(self.admin).status_code, 200)
        # Changée par un Administrateur : le Directeur envoie sans attendre, et c'est écrit.
        self._changer(self.admin, 'encore@y.ma')
        self.assertEqual(self._lien(self.directeur).status_code, 200)
        self.assertEqual(self._journal('courriel_attente').user, self.directeur)
        jeton = re.search(r'/nouveau-mot-de-passe#(\S+)', mail.outbox[-1].body).group(1)
        self.assertEqual(lien_mot_de_passe.etat_du_lien(jeton)[0], 'valide')

    def test_le_directeur_ne_leve_que_l_attente_de_l_adresse_servie(self):
        """Une autre adresse posée pendant l'envoi garde ses 24 heures."""
        self._changer(self.admin)
        envoyer = lien_mot_de_passe._envoyer

        def entre_deux(*args, **plus):
            self._changer(self.admin, 'troisieme@y.ma')
            return envoyer(*args, **plus)
        with mock.patch.object(lien_mot_de_passe, '_envoyer', entre_deux):
            self._lien(self.directeur)
        self.cible.refresh_from_db()
        self.assertEqual(self.cible.email, 'troisieme@y.ma')
        self.assertIsNotNone(self.cible.liens_a_partir_de)
        self.assertEqual(self._lien(self.admin).status_code, 409)

    def test_une_adresse_renvoyee_telle_quelle_ne_change_rien(self):
        self._changer(self.admin, 'commercial@x.ma')
        self.assertIsNone(self.cible.liens_a_partir_de)
        self.assertEqual(mail.outbox, [])

    def test_une_premiere_adresse_attend_aussi(self):
        User.objects.filter(pk=self.cible.pk).update(email='')
        self._changer(self.admin)
        self.assertEqual(self._lien(self.admin).status_code, 409)

    def test_sa_propre_adresse_attend_aussi(self):
        self._changer(self.admin, 'nadia@y.ma', cible=self.admin)
        self.admin.refresh_from_db()
        self.assertIsNotNone(self.admin.liens_a_partir_de)

    def test_une_invitation_jamais_ouverte_n_attend_pas(self):
        User.objects.filter(pk=self.cible.pk).update(password='!')
        self.cible.refresh_from_db()
        lien_mot_de_passe.creer_lien(self.cible, LienMotDePasse.INVITATION)
        self._changer(self.admin)
        self.assertIsNone(self.cible.liens_a_partir_de)
        self.assertEqual(mail.outbox, [])


@override_settings(ANYMAIL=_ENVOI_REEL, PUBLIC_BASE_URL='https://erp.exemple.ma')
class MotDePasseOublieTests(TestCase):
    """TR-15 / TR-16 / TR-17 — lien à usage unique, sans jamais révéler un
    compte. La file d'envoi est jouée sur place."""

    NOUVEAU = 'Toiture-solaire-2027'

    def setUp(self):
        cache.clear()
        file = mock.patch(_TACHE, side_effect=envoyer_lien_mot_de_passe_task)
        file.start()
        self.addCleanup(file.stop)
        self.co = Company.objects.create(slug='tr15', nom='TR15')
        self.role = Role.objects.create(
            company=self.co, nom='Commercial',
            permissions=list(COMMERCIAL_PERMISSIONS))
        self.salma = User.objects.create_user(
            username='salma', email='salma@taqinor.ma', password='Ancien-123',
            company=self.co, role=self.role)
        self.api = APIClient()

    def _demander(self, identifiant='salma'):
        return self.api.post(_OUBLI, {'identifiant': identifiant}, format='json')

    def _jeton(self, rang=-1):
        return re.search(r'/nouveau-mot-de-passe#(\S+)', mail.outbox[rang].body).group(1)

    def _choisir(self, jeton, mot_de_passe=NOUVEAU):
        return self.api.post(f'{_OUBLI}choisir/', {
            'jeton': jeton, 'mot_de_passe': mot_de_passe}, format='json')

    def _etat(self, jeton):
        return self.api.post(f'{_OUBLI}lien/', {'jeton': jeton}, format='json').data

    def _connexion(self, mot_de_passe):
        return self.api.post('/api/django/token/', {
            'username': 'salma', 'password': mot_de_passe}, format='json')

    # ── La demande ───────────────────────────────────────────────────────
    def test_meme_reponse_que_le_compte_existe_ou_non(self):
        User.objects.create_user(username='sans-adresse', password='x', company=self.co)
        User.objects.create_user(username='parti', email='p@taqinor.ma', password='x',
                                 company=self.co, is_active=False)
        corps = []
        for identifiant in ('salma', 'personne', 'sans-adresse', 'parti'):
            resp = self._demander(identifiant)
            self.assertEqual(resp.status_code, 200, resp.content)
            corps.append(resp.data)
        self.assertEqual(corps, [corps[0]] * 4)
        self.assertEqual([m.to for m in mail.outbox], [['salma@taqinor.ma']])

    def test_une_majuscule_de_trop_ne_bloque_personne(self):
        self._demander('Salma')
        self.assertEqual([m.to for m in mail.outbox], [['salma@taqinor.ma']])
        self.assertIn('Votre identifiant : salma', mail.outbox[0].body)

    def test_l_adresse_d_un_seul_compte_suffit(self):
        """Décision du 02/01/2027 — l'adresse vaut l'identifiant quand un seul
        compte la porte ; la réponse ne dit jamais ce qu'il en est."""
        User.objects.create_user(username='a1', email='deux@taqinor.ma', password='x', company=self.co)
        # Le second compte de l'adresse : désactivé et d'une autre société, il compte aussi.
        User.objects.create_user(username='a2', email='Deux@taqinor.ma', password='x', is_active=False,
                                 company=Company.objects.create(slug='tr15-b', nom='B'))
        reponses = [self._demander(saisi).data for saisi in (
            'Salma@Taqinor.ma', 'deux@taqinor.ma', 'personne@taqinor.ma')]
        self.assertEqual(reponses, [reponses[0]] * 3)
        self.assertEqual([m.to for m in mail.outbox], [['salma@taqinor.ma']])
        self.assertIn('Votre identifiant : salma', mail.outbox[0].body)

    def test_un_identifiant_passe_avant_une_adresse(self):
        User.objects.create_user(username='salma@taqinor.ma', email='autre@taqinor.ma',
                                 password='x', company=self.co)
        self._demander('salma@taqinor.ma')
        self.assertEqual([m.to for m in mail.outbox], [['autre@taqinor.ma']])

    def test_rien_du_compte_n_est_lu_dans_la_requete_publique(self):
        # Le temps de réponse ne doit pas distinguer un compte réel.
        for saisi in ('salma', 'salma@taqinor.ma', 'personne@taqinor.ma'):
            with mock.patch(_TACHE) as file, self.assertNumQueries(0):
                self._demander(saisi)
            file.assert_called_once_with(saisi, 'https://erp.exemple.ma')

    def test_un_directeur_recoit_son_lien_a_sa_seule_adresse(self):
        """Décision du 02/01/2027 — et un Administrateur ne détourne pas ce lien :
        l'adresse d'un Directeur ne change que par un Directeur."""
        def compte(nom, droits):
            return User.objects.create_user(
                username=nom, email=f'{nom}@taqinor.ma', password='x', company=self.co,
                role=Role.objects.create(company=self.co, nom=nom, permissions=list(droits)))
        directeur, admin = compte('dir', DIRECTEUR_PERMISSIONS), compte('adm', ADMIN_PERMISSIONS)
        api = APIClient()
        api.force_authenticate(admin)
        resp = api.patch(f'/api/django/users/{directeur.pk}/', {'email': 'adm@taqinor.ma'}, format='json')
        self.assertEqual((resp.status_code, resp.data['code']), (403, 'role_directeur'))
        self._demander('dir')
        self.assertEqual([m.to for m in mail.outbox], [['dir@taqinor.ma']])
        self.assertEqual(self._choisir(self._jeton()).status_code, 200)
        directeur.refresh_from_db()
        self.assertTrue(directeur.check_password(self.NOUVEAU))

    def test_le_lien_part_de_l_adresse_publique_jamais_de_l_hote_envoye(self):
        self.api.post(_OUBLI, {'identifiant': 'salma'}, format='json', HTTP_HOST='testserver')
        self.assertIn('https://erp.exemple.ma/nouveau-mot-de-passe#', mail.outbox[0].body)
        requete = RequestFactory().get('/', HTTP_HOST='pirate.ma')
        with override_settings(PUBLIC_BASE_URL='', ALLOWED_HOSTS=['*']):
            self.assertEqual(lien_mot_de_passe.base_des_liens(requete), '')

    def test_la_base_ne_garde_pas_le_jeton(self):
        self._demander()
        self.assertNotIn(self._jeton(), str(LienMotDePasse.objects.values().get()))

    def test_l_ancienne_version_cree_encore_un_lien_pendant_un_deploiement(self):
        """La base remplit seule les colonnes ajoutées par la migration 0038 :
        l'ancienne version écrit un lien sans les connaître."""
        from django.db import connection
        with connection.cursor() as cur:
            table = LienMotDePasse._meta.db_table  # nom de table du modèle, jamais une saisie
            cur.execute(
                f'INSERT INTO {table} (company_id, user_id, token_hash, cree_le, expire_le) '  # nosec B608
                'VALUES (%s, %s, %s, now(), now())', [self.salma.company_id, self.salma.pk, 'x' * 64])
        lien = LienMotDePasse.objects.get(token_hash='x' * 64)
        self.assertEqual((lien.nature, lien.adresse, lien.role_id), (LienMotDePasse.OUBLI, '', None))

    def test_sans_envoi_configure_aucun_lien_en_production(self):
        with override_settings(ANYMAIL={}), \
                self.assertLogs('authentication.lien_mot_de_passe', 'ERROR') as journal:
            self.assertEqual(self._demander().status_code, 200)
        self.assertNotIn('salma', ''.join(journal.output))
        self.assertEqual(LienMotDePasse.objects.count(), 0)

    def test_le_lien_s_affiche_dans_la_console_d_un_poste_de_travail(self):
        sortie = StringIO()
        with override_settings(
                ANYMAIL={}, DEBUG=True,
                EMAIL_BACKEND='core.email_backends.EnveloppeEmailBackend',
                EMAIL_BACKEND_REEL='django.core.mail.backends.console.EmailBackend',
                EMAIL_DESTINATAIRES_AUTORISES=['salma@taqinor.ma']), \
                mock.patch('sys.stdout', sortie):
            self._demander()
        self.assertIn('/nouveau-mot-de-passe#', sortie.getvalue())

    def test_file_d_envoi_en_panne_dite_a_tout_le_monde(self):
        with mock.patch(_TACHE, side_effect=OSError), \
                self.assertLogs('authentication.views_mot_de_passe_oublie', 'ERROR'):
            self.assertEqual(self._demander('personne').status_code, 503)

    # ── Le lien ouvert ───────────────────────────────────────────────────
    def test_trop_court_une_seule_phrase_avec_la_vraie_longueur(self):
        from apps.parametres.models import CompanyProfile
        from authentication.password_policy import validate_new_password
        self.assertEqual(
            validate_new_password('Toiture-27', self.co),
            ['Le mot de passe doit comporter au moins 12 caractères.'])
        profil, _ = CompanyProfile.objects.get_or_create(company=self.co)
        profil.password_min_length = 14
        profil.save()
        self.assertEqual(
            validate_new_password('Toiture-27-a', self.co),
            ['Le mot de passe doit comporter au moins 14 caractères.'])

    def test_douze_caracteres_pour_l_equipe_au_prochain_changement(self):
        """Décision du 02/01/2027 — aucun signe imposé ; un mot de passe déjà posé
        sert toujours ; un client, un fournisseur ou un partenaire garde 8."""
        from authentication.password_policy import validate_new_password
        self.assertEqual(self._connexion('Ancien-123').status_code, 200)
        self.assertEqual(validate_new_password('toituresolaire', self.co, user=self.salma), [])
        self.assertTrue(validate_new_password('toiturebleu', self.co, user=self.salma))
        client = User(username='cli', company=self.co, portee=User.PORTEE_PORTAIL_CLIENT)
        self.assertEqual(validate_new_password('toiture-9', self.co, user=client), [])
        self._demander()
        jeton = self._jeton()
        self.assertEqual(self._etat(jeton)['longueur_minimale'], 12)
        self.assertEqual(self._choisir(jeton, 'Toiture-9').status_code, 400)
        self.assertEqual(self._choisir(jeton, 'toituresolaire').status_code, 200)

    def test_admin_django_suit_la_meme_longueur(self):
        from authentication.admin import CompteMotDePasseForm
        for valeur, accepte in (('toiturebleu', False), ('toituresolaire', True)):
            form = CompteMotDePasseForm(self.salma, {
                'password1': valeur, 'password2': valeur, 'usable_password': 'true'})
            self.assertIs(form.is_valid(), accepte, form.errors)

    def test_le_lien_change_le_mot_de_passe_une_seule_fois(self):
        seance = UserSession.objects.create(
            company=self.co, user=self.salma, jti='vieux-telephone')
        self._demander()
        jeton = self._jeton()
        self.assertEqual(self._etat(jeton), {'etat': 'valide', 'identifiant': 'salma', 'invitation': False,
                                             'longueur_minimale': 12})
        self.assertEqual(self._choisir(jeton).status_code, 200)

        self.assertEqual(self._connexion('Ancien-123').status_code, 401)
        self.assertEqual(self._connexion(self.NOUVEAU).status_code, 200)
        seance.refresh_from_db()
        self.assertTrue(seance.revoked)
        self.assertTrue(SettingsAuditLog.objects.filter(
            field='user:salma:mot_de_passe', user=self.salma).exists())

        encore = self._choisir(jeton, 'Autre-toiture-2028')
        self.assertEqual((encore.status_code, encore.data['code']), (404, 'lien_utilise'))
        self.assertEqual(self._connexion(self.NOUVEAU).status_code, 200)

    def test_un_mot_de_passe_refuse_laisse_le_lien_utilisable(self):
        self._demander()
        refus = self._choisir(self._jeton(), '123')
        self.assertEqual(refus.status_code, 400)
        self.assertTrue(refus.data['mot_de_passe'])
        self.assertEqual(self._choisir(self._jeton()).status_code, 200)

    def test_un_lien_expire_dit_pourquoi_et_pour_quel_compte(self):
        # TR-17 — l'écran renvoie un lien sans rien retaper.
        self._demander()
        LienMotDePasse.objects.update(expire_le=timezone.now())
        self.assertEqual(self._etat(self._jeton()),
                         {'etat': 'expire', 'identifiant': 'salma', 'invitation': False,
                          'longueur_minimale': 12})
        refus = self._choisir(self._jeton())
        self.assertEqual((refus.status_code, refus.data['code']), (404, 'lien_expire'))
        self.assertEqual(refus.data['detail'], 'Ce lien a expiré.')

    def test_un_mot_de_passe_change_entre_temps_ferme_le_lien(self):
        self._demander()
        User.objects.filter(pk=self.salma.pk).update(password_changed_at=timezone.now())
        self.assertEqual(self._etat(self._jeton())['etat'], 'expire')

    def test_un_lien_inconnu_ou_d_un_compte_desactive_ne_dit_rien(self):
        self._demander()
        User.objects.filter(pk=self.salma.pk).update(is_active=False)
        for jeton in ('n-importe-quoi', self._jeton()):
            self.assertEqual(self._etat(jeton), {'etat': 'inconnu', 'identifiant': '', 'invitation': False,
                                                 'longueur_minimale': 0})
            self.assertEqual(self._choisir(jeton).status_code, 404)

    def test_la_double_verification_reste_demandee(self):
        self.salma.totp_enabled = True
        self.salma.save()
        self._demander()
        self._choisir(self._jeton())
        resp = self._connexion(self.NOUVEAU)
        self.assertEqual(resp.status_code, 401)
        self.assertTrue(resp.data['otp_required'])

    def test_le_verrou_de_connexion_tombe(self):
        for _ in range(10):
            password_policy.register_failed_login(self.salma, '127.0.0.1')
        self.assertTrue(password_policy.is_locked(self.salma, '127.0.0.1'))
        self._demander()
        self._choisir(self._jeton())
        self.assertFalse(password_policy.is_locked(self.salma, '127.0.0.1'))

    # ── TR-16 — la limite ────────────────────────────────────────────────
    def test_une_demande_trop_rapide_n_envoie_rien_et_dit_l_attente(self):
        for identifiant in ('salma', 'personne'):
            premiere, seconde = self._demander(identifiant), self._demander(identifiant)
            self.assertEqual((premiere.data['accepte'], premiere.data['renvoyer_dans_s']), (True, 60))
            self.assertEqual(seconde.status_code, 200)
            self.assertEqual(seconde.data['detail'], premiere.data['detail'])
            self.assertFalse(seconde.data['accepte'])
            self.assertTrue(1 <= seconde.data['renvoyer_dans_s'] <= 60)
        self.assertEqual(len(mail.outbox), 1)

    def test_au_plus_trois_envois_par_heure(self):
        with mock.patch.object(lien_mot_de_passe, 'PAUSE_SECONDES', 0):
            reponses = [self._demander().data for _ in range(5)]
        self.assertEqual([r['accepte'] for r in reponses], [True, True, True, False, False])
        self.assertGreater(reponses[-1]['renvoyer_dans_s'], 3000)
        self.assertEqual(len(mail.outbox), 3)
