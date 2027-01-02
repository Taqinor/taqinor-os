"""ASEC10 / D-ASEC-4 — ``users_gerer`` appliqué côté serveur.

Un rôle de palier responsable SANS ``users_gerer`` reçoit 403
``droit_manquant`` sur toute écriture ``/users/`` (création, modification,
suppression) ; AVEC le code, la garde de rang d'ASEC2 s'applique ensuite ; la
lecture reste ouverte ; un non-administrateur ne retire pas ``roles_gerer``
d'un rôle administrateur personnalisé.
"""
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.roles.models import Role
from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
from authentication.models import Company

User = get_user_model()


class UsersGererTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='ASEC10', slug='asec10-co')
        self.r_dir = Role.objects.create(
            company=self.company, nom='Directeur', est_systeme=True,
            permissions=list(DIRECTEUR_PERMISSIONS))
        self.r_sans = Role.objects.create(
            company=self.company, nom='Chef sans comptes',
            permissions=['users_voir', 'crm_voir', 'crm_creer'])
        self.r_avec = Role.objects.create(
            company=self.company, nom='Chef avec comptes',
            permissions=['users_voir', 'users_gerer', 'crm_voir', 'crm_creer'])
        self.r_base = Role.objects.create(
            company=self.company, nom='Vendeur', permissions=['crm_voir'])
        self.directeur = User.objects.create_user(
            username='asec10_dir', password='x', company=self.company,
            role=self.r_dir, is_protected=True)
        self.sans = User.objects.create_user(
            username='asec10_sans', password='x', company=self.company,
            role=self.r_sans)
        self.avec = User.objects.create_user(
            username='asec10_avec', password='x', company=self.company,
            role=self.r_avec)
        self.cible = User.objects.create_user(
            username='asec10_cible', password='x', email='c@x.ma',
            company=self.company, role=self.r_base)

    def _api(self, u):
        api = APIClient()
        api.force_authenticate(u)
        return api

    def _refus(self, resp):
        self.assertEqual(resp.status_code, 403, getattr(resp, 'data', None))
        self.assertEqual(resp.data.get('code'), 'droit_manquant', resp.data)

    def test_sans_code_ecriture_refusee(self):
        api = self._api(self.sans)
        self._refus(api.post(
            '/api/django/users/',
            {'username': 'asec10_new', 'password': 'Nouveau-mdp-456!'},
            format='json'))
        self.assertFalse(User.objects.filter(username='asec10_new').exists())
        self._refus(api.patch(
            f'/api/django/users/{self.cible.id}/', {'email': 'p@x.ma'},
            format='json'))
        self._refus(api.delete(f'/api/django/users/{self.cible.id}/'))
        cible = User.objects.get(pk=self.cible.pk)
        self.assertEqual(cible.email, 'c@x.ma')
        self.assertTrue(cible.is_active)

    def test_avec_code_garde_de_rang_appliquee(self):
        api = self._api(self.avec)
        resp = api.patch(
            f'/api/django/users/{self.cible.id}/', {'poste': 'Vendeur'},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        resp = api.patch(
            f'/api/django/users/{self.directeur.id}/', {'email': 'p@x.ma'},
            format='json')
        self.assertEqual(resp.status_code, 403, resp.data)
        self.assertEqual(resp.data.get('code'), 'rang_cible')

    def test_lecture_inchangee(self):
        api = self._api(self.sans)
        self.assertEqual(api.get('/api/django/users/').status_code, 200)
        self.assertEqual(
            api.get(f'/api/django/users/{self.cible.id}/').status_code, 200)

    def test_non_admin_ne_retire_pas_roles_gerer(self):
        admin_perso = Role.objects.create(
            company=self.company, nom='Admin maison',
            permissions=['roles_gerer', 'users_voir', 'users_gerer'])
        resp = self._api(self.avec).patch(
            f'/api/django/roles/{admin_perso.id}/',
            {'permissions': ['users_voir', 'users_gerer']}, format='json')
        self.assertEqual(resp.status_code, 400, resp.data)
        admin_perso.refresh_from_db()
        self.assertIn('roles_gerer', admin_perso.permissions)

    def test_motif_du_changement_de_role_au_journal(self):
        """TR-73 — le motif s'écrit au journal, seulement si le rôle change."""
        from apps.parametres.models import SettingsAuditLog
        api, url = self._api(self.directeur), f'/api/django/users/{self.cible.id}/'
        corps = {'role': self.r_sans.id, 'motif_role': 'Remplace une collègue'}
        for _ in range(2):  # le second envoi ne change pas le rôle
            r = api.patch(url, corps, format='json')
            self.assertEqual(r.status_code, 200, r.data)
            self.assertNotIn('motif_role', r.data)
        self.assertEqual(SettingsAuditLog.objects.filter(
            company=self.company, new_value='Remplace une collègue').count(), 1)

    def test_fin_d_acces(self):
        """TR-76 — passé le dernier jour, ni connexion ni séance ouverte."""
        from datetime import timedelta
        from django.core.cache import cache
        from django.utils import timezone
        jour = timezone.localdate()
        api, url = self._api(self.directeur), f'/api/django/users/{self.cible.id}/'

        def connexion():
            cache.clear()
            client = APIClient()
            return client, client.post('/api/django/token/', {
                'username': 'asec10_cible', 'password': 'x'}, format='json').status_code

        self.assertEqual(api.patch(url, {'acces_jusquau': jour}, format='json').status_code, 200)
        seance, code = connexion()
        self.assertEqual(code, 200)  # le dernier jour est compris
        self.assertEqual(seance.get('/api/django/auth/me/').status_code, 200)
        r = api.patch(url, {'acces_jusquau': jour - timedelta(days=1)}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(seance.get('/api/django/auth/me/').status_code, 401)
        self.assertEqual(seance.post('/api/django/token/refresh/').status_code, 401)
        self.assertEqual(connexion()[1], 401)
        self.assertEqual(api.patch(url, {'acces_jusquau': None}, format='json').status_code, 200)
        self.assertEqual(connexion()[1], 200)

    def test_fin_d_acces_gardee(self):
        """TR-76, D-PP-5 — ni sur soi, ni sur un Directeur sans en être un, et
        il reste un administrateur sans date de fin."""
        from datetime import date
        fin = {'acces_jusquau': '2099-01-31'}

        def poser(acteur, cible, corps=fin):
            return self._api(acteur).patch(
                f'/api/django/users/{cible.id}/', corps, format='json')

        autre = User.objects.create_user(
            username='asec10_dir2', password='x', company=self.company, role=self.r_dir)
        self.assertEqual(poser(autre, autre).status_code, 403)
        self.assertEqual(poser(self.avec, autre).status_code, 403)
        self.assertEqual(poser(self.directeur, autre).status_code, 200)
        autre.refresh_from_db()
        self.assertEqual(autre.acces_jusquau, date(2099, 1, 31))
        # Une date posée ne se retire pas par la personne elle-même.
        self.assertEqual(poser(autre, autre, {'acces_jusquau': None}).status_code, 403)
        User.objects.filter(pk=self.directeur.pk).update(is_protected=False)
        self.assertEqual(poser(autre, self.directeur).status_code, 403)


class AdminVentesSansUsersGererTests(TestCase):
    """ASEC10-revue — décision fondateur « retirer à Admin Ventes » : le rôle
    système Admin Ventes (semé par ``init_roles``) ne porte pas
    ``users_gerer`` et reçoit 403 ``droit_manquant`` sur toute écriture
    ``/users/`` ; la lecture reste ouverte ; la migration d'alignement ne lui
    rend pas le code."""

    def setUp(self):
        from django.core.management import call_command
        self.company = Company.objects.create(
            nom='ASEC10 AV', slug='asec10-av-co')
        call_command('init_roles', verbosity=0)
        role = Role.objects.get(company=self.company, nom='Admin Ventes')
        self.assertNotIn('users_gerer', role.permissions)
        self.av = User.objects.create_user(
            username='asec10_av', password='x', company=self.company,
            role=role, role_legacy='responsable')
        self.cible = User.objects.create_user(
            username='asec10_av_cible', password='x', email='c@av.ma',
            company=self.company)
        self.api = APIClient()
        self.api.force_authenticate(self.av)

    def _refus(self, resp):
        self.assertEqual(resp.status_code, 403, getattr(resp, 'data', None))
        self.assertEqual(resp.data.get('code'), 'droit_manquant', resp.data)

    def test_admin_ventes_ecriture_comptes_refusee(self):
        self._refus(self.api.post(
            '/api/django/users/',
            {'username': 'asec10_av_new', 'password': 'Nouveau-mdp-456!'},
            format='json'))
        self.assertFalse(
            User.objects.filter(username='asec10_av_new').exists())
        self._refus(self.api.patch(
            f'/api/django/users/{self.cible.id}/', {'email': 'p@av.ma'},
            format='json'))
        self._refus(self.api.delete(f'/api/django/users/{self.cible.id}/'))

    def test_admin_ventes_lecture_comptes_ok(self):
        self.assertEqual(self.api.get('/api/django/users/').status_code, 200)

    def test_migration_alignement_ne_rend_pas_le_code(self):
        import importlib
        mig = importlib.import_module(
            'apps.roles.migrations.0008_asec10_users_gerer_alignement')
        self.assertNotIn('Admin Ventes', mig.ROLES)


@override_settings(ANYMAIL={'SENDINBLUE_API_KEY': 'cle-de-test'},
                   PUBLIC_BASE_URL='https://erp.exemple.ma')
class InvitationTests(TestCase):
    """TR-23 à TR-25 — une adresse et un rôle, puis un lien ; jamais un mot de
    passe choisi par un autre."""

    URL = '/api/django/users/'
    OUBLI = '/api/django/auth/mot-de-passe-oublie/'
    NOUVEAU = 'Toiture-solaire-2027'

    def setUp(self):
        from django.core.cache import cache
        cache.clear()
        self.company = Company.objects.create(nom='TR23', slug='tr23-co')

        def role(nom, codes):
            return Role.objects.create(company=self.company, nom=nom, permissions=list(codes))
        self.vendeur = role('Vendeur', ['crm_voir'])
        self.chef = role('Chef', ['users_voir', 'users_gerer', 'crm_voir'])
        self.large = role('Large', ['crm_voir', 'compta_valider'])
        self.r_dir = role('Directeur', DIRECTEUR_PERMISSIONS)
        self.directeur = self._api('tr23_dir', self.r_dir)
        self.gerant = self._api('tr23_chef', self.chef)
        self.public = APIClient()

    def _api(self, nom, role, company=None):
        api = APIClient()
        api.force_authenticate(User.objects.create_user(
            username=nom, password='x', company=company or self.company, role=role,
            role_legacy='responsable'))
        return api

    def _inviter(self, api=None, email='salma.b@x.ma', role=None, **plus):
        return (api or self.gerant).post(f'{self.URL}inviter/', {
            'email': email, 'role': (role or self.vendeur).pk, **plus}, format='json')

    def _invitee(self):
        return User.objects.get(pk=self._inviter().data['compte']['id'])

    def _jeton(self, rang=-1):
        import re
        from django.core import mail
        return re.search(r'/nouveau-mot-de-passe#(\S+)', mail.outbox[rang].body).group(1)

    def _lien(self, cible, api=None):
        return (api or self.gerant).post(f'{self.URL}{cible.pk}/invitation/lien/')

    def _etat(self, jeton):
        return self.public.post(f'{self.OUBLI}lien/', {'jeton': jeton}, format='json').data['etat']

    def _choisir(self, jeton):
        return self.public.post(f'{self.OUBLI}choisir/', {
            'jeton': jeton, 'mot_de_passe': self.NOUVEAU}, format='json')

    def _connexion(self, nom):
        return self.public.post('/api/django/token/', {
            'username': nom, 'password': self.NOUVEAU}, format='json').status_code

    def test_inviter_puis_choisir_son_mot_de_passe(self):
        resp = self._inviter()
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertTrue(resp.data['courriel_parti'])
        compte = resp.data['compte']
        self.assertEqual((compte['username'], compte['role']), ('salma.b', self.vendeur.pk))
        self.assertFalse(compte['invitation']['expiree'])
        cible = User.objects.get(pk=compte['id'])
        self.assertEqual(cible.company_id, self.company.pk)
        self.assertFalse(cible.has_usable_password())
        self.assertNotIn(self._jeton(), str(resp.data))
        etat = self.public.post(
            f'{self.OUBLI}lien/', {'jeton': self._jeton()}, format='json').data
        self.assertEqual(etat, {'etat': 'valide', 'identifiant': 'salma.b', 'invitation': True,
                                'longueur_minimale': 12})
        self.assertEqual(self._choisir(self._jeton()).status_code, 200)
        self.assertEqual(self._connexion('salma.b'), 200)
        self.assertEqual(self._etat(self._jeton()), 'utilise')
        self.assertIsNone(self.gerant.get(f'{self.URL}{cible.pk}/').data['invitation'])

    def test_nouvel_utilisateur_sans_adresse_recoit_un_lien_a_copier(self):
        """Le formulaire complet passe par l'invitation : aucun mot de passe tapé."""
        chef = User.objects.get(username='tr23_chef')
        resp = self._inviter(
            email='', username='karim', phone_number='0600000000', supervisor=chef.pk)
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertFalse(resp.data['courriel_parti'])
        cible = User.objects.get(username='karim')
        self.assertEqual((cible.phone_number, cible.supervisor_id), ('0600000000', chef.pk))
        self.assertFalse(cible.has_usable_password())
        lien = self._lien(cible).data['lien']
        self.assertEqual(self._choisir(lien.split('#')[1]).status_code, 200)
        self.assertEqual(self._connexion('karim'), 200)

    def test_ni_adresse_ni_identifiant_ou_identifiant_pris(self):
        resp = self._inviter(email='')
        self.assertEqual(resp.status_code, 400, resp.data)
        self.assertIn('email', resp.data)
        resp = self._inviter(username='TR23_chef')
        self.assertEqual((resp.status_code, resp.data['detail']), (409, "Ce nom d'utilisateur est déjà pris."))

    def test_le_lien_dure_sept_jours(self):
        from datetime import timedelta
        from unittest import mock
        from django.utils import timezone
        self._inviter()
        for jours, etat in ((6, 'valide'), (8, 'expire')):
            with self.subTest(jours=jours), mock.patch(
                    'authentication.lien_mot_de_passe.timezone.now',
                    return_value=timezone.now() + timedelta(days=jours)):
                self.assertEqual(self._etat(self._jeton()), etat)

    def test_sans_envoi_regle_le_compte_attend_et_le_lien_se_copie(self):
        from unittest import mock
        from django.core import mail
        with mock.patch('authentication.lien_mot_de_passe.courriel_possible', return_value=False):
            resp = self._inviter()
        self.assertEqual((resp.status_code, resp.data['courriel_parti']), (201, False))
        self.assertEqual(mail.outbox, [])
        cible = User.objects.get(pk=resp.data['compte']['id'])
        lien = self._lien(cible).data['lien']
        self.assertEqual(self._choisir(lien.split('#')[1]).status_code, 200)
        self.assertEqual(self._choisir(lien.split('#')[1]).status_code, 404)

    def test_renvoyer_remplace_l_ancien_lien_copier_le_garde(self):
        cible = self._invitee()
        copie = self._lien(cible).data['lien'].split('#')[1]
        self.assertEqual((self._etat(self._jeton()), self._etat(copie)), ('valide', 'valide'))
        resp = self.gerant.post(f'{self.URL}{cible.pk}/invitation/')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(
            [self._etat(j) for j in (self._jeton(0), copie, self._jeton())],
            ['expire', 'expire', 'valide'])
        # Le premier lien utilisé ferme les autres.
        autre = self._lien(cible).data['lien'].split('#')[1]
        self.assertEqual(self._choisir(self._jeton()).status_code, 200)
        self.assertEqual(self._etat(autre), 'expire')

    def test_le_lien_ne_suit_ni_un_autre_role_ni_une_autre_adresse(self):
        """Le gérant qui a copié un lien n'obtient pas le rôle plus fort donné
        ensuite par un Directeur ; l'ancienne adresse n'ouvre plus rien."""
        for champ, valeur in (('role', self.r_dir.pk), ('email', 'autre@x.ma')):
            with self.subTest(champ=champ):
                User.objects.filter(username__startswith='salma').delete()
                cible = self._invitee()
                jeton = self._lien(cible).data['lien'].split('#')[1]
                resp = self.directeur.patch(
                    f'{self.URL}{cible.pk}/', {champ: valeur}, format='json')
                self.assertEqual(resp.status_code, 200, resp.data)
                self.assertEqual(self._choisir(jeton).status_code, 404)

    def test_desactiver_ferme_l_invitation_pour_de_bon(self):
        cible = self._invitee()
        for actif in (False, True):
            self.gerant.patch(f'{self.URL}{cible.pk}/', {'is_active': actif}, format='json')
        self.assertEqual(self._etat(self._jeton()), 'expire')

    def test_annuler_retire_le_compte_jamais_ouvert(self):
        cible = self._invitee()
        url = f'{self.URL}{cible.pk}/invitation/'
        self.assertEqual(self.gerant.delete(url).status_code, 204)
        self.assertFalse(User.objects.filter(pk=cible.pk).exists())
        self.assertEqual(self._etat(self._jeton()), 'inconnu')
        # Une personne déjà entrée n'est plus une invitation.
        cible = self._invitee()
        self._choisir(self._jeton())
        for appel in (self.gerant.delete, self.gerant.post):
            resp = appel(f'{self.URL}{cible.pk}/invitation/')
            self.assertEqual((resp.status_code, resp.data['code']), (409, 'invitation_absente'))
        self.assertTrue(User.objects.filter(pk=cible.pk).exists())

    def test_gardes_de_droit_de_rang_et_de_societe(self):
        sans = self._api('tr23_sans', self.vendeur)
        self.assertEqual(self._inviter(sans).status_code, 403)
        self.assertEqual(self._inviter(role=self.large).data['code'], 'role_plus_large')
        self.assertIn(self._inviter(role=self.r_dir).status_code, (400, 403))
        self.assertEqual(User.objects.filter(email='salma.b@x.ma').count(), 0)
        # Un Directeur invite un Directeur ; un gérant ne touche pas à ce lien.
        resp = self._inviter(self.directeur, role=self.r_dir)
        self.assertEqual(resp.status_code, 201, resp.data)
        associe = User.objects.get(pk=resp.data['compte']['id'])
        self.assertEqual(self._lien(associe).status_code, 403)
        self.assertEqual(self.gerant.delete(
            f'{self.URL}{associe.pk}/invitation/').status_code, 403)
        self.assertEqual(self._choisir(self._jeton()).status_code, 200)
        # Une autre société ne voit rien.
        autre = Company.objects.create(nom='TR23 B', slug='tr23-b')
        r_autre = Role.objects.create(
            company=autre, nom='Directeur', permissions=list(DIRECTEUR_PERMISSIONS))
        cible = User.objects.get(pk=self._inviter(email='nour@x.ma').data['compte']['id'])
        dehors = self._api('tr23_dehors', r_autre, autre)
        self.assertEqual(self._lien(cible, dehors).status_code, 404)
        self.assertEqual(self._inviter(dehors, email='z@x.ma').status_code, 400)

    def test_corps_refuse(self):
        self._inviter()
        resp = self._inviter(email='SALMA.B@x.ma')
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertIn('salma.b', str(resp.data))
        self.assertEqual(self._inviter(email='pas-une-adresse').status_code, 400)
        self.assertEqual(self.gerant.post(
            f'{self.URL}inviter/', {'email': 'a@x.ma'}, format='json').status_code, 400)
        # Même début d'adresse ailleurs : un autre identifiant, rien n'est écrasé.
        self.assertEqual(
            self._inviter(email='salma.b@y.ma').data['compte']['username'], 'salma.b2')

    def test_le_journal_garde_les_gestes_jamais_le_jeton(self):
        from apps.parametres.models import SettingsAuditLog
        cible = self._invitee()
        copie = self._lien(cible).data['lien'].split('#')[1]
        self._choisir(copie)
        lignes = SettingsAuditLog.objects.filter(field='user:salma.b:invitation')
        self.assertEqual(
            set(lignes.values_list('field_label', flat=True)),
            {'Personne invitée', "Lien d'invitation copié", 'Invitation acceptée'})
        self.assertNotIn(copie, str(list(lignes.values())))


class GestesUrgentsTests(TestCase):
    """TR-36, TR-37 — débloquer un compte, fermer tous ses appareils."""

    URL = '/api/django/users/'
    MDP = 'Toiture-solaire-2027'

    def setUp(self):
        from django.core.cache import cache
        cache.clear()
        self.company = Company.objects.create(nom='TR36', slug='tr36-co')
        self.chef = self._compte('tr36_chef', ['users_voir', 'users_gerer', 'crm_voir'])
        self.cible = self._compte('tr36_cible', ['crm_voir'])
        self.sans = self._compte('tr36_sans', ['users_voir', 'crm_voir'])
        self.directeur = self._compte('tr36_dir', DIRECTEUR_PERMISSIONS, nom='Directeur')
        self.gerant = self._api(self.chef)

    def _compte(self, username, codes, nom=None, company=None):
        company = company or self.company
        role = Role.objects.create(
            company=company, nom=nom or username, permissions=list(codes))
        return User.objects.create_user(
            username=username, password=self.MDP, company=company, role=role,
            role_legacy='responsable')

    def _api(self, compte):
        api = APIClient()
        api.force_authenticate(compte)
        return api

    def _connexion(self, mdp, ip='10.0.0.1', api=None):
        return (api or APIClient()).post(
            '/api/django/token/', {'username': 'tr36_cible', 'password': mdp},
            format='json', HTTP_X_FORWARDED_FOR=ip, REMOTE_ADDR=ip).status_code

    def _geste(self, cible, geste, api=None):
        return (api or self.gerant).post(f'{self.URL}{cible.pk}/{geste}/')

    def _bloque(self):
        return self.gerant.get(f'{self.URL}{self.cible.pk}/').data['bloque_jusqua']

    def _journal(self, champ):
        from apps.parametres.models import SettingsAuditLog
        return SettingsAuditLog.objects.filter(
            company=self.company, user=self.chef, field=f'user:tr36_cible:{champ}').count()

    @override_settings(LOGIN_PLANCHER_ECHECS=3)
    def test_un_compte_bloque_se_voit_et_se_debloque(self):
        from datetime import timedelta
        from unittest import mock
        from django.utils import timezone
        debut = timezone.now()
        self.assertIsNone(self._bloque())
        with mock.patch('authentication.throttles.LoginRateThrottle.allow_request',
                        return_value=True):
            for _ in range(3):
                self.assertEqual(self._connexion('faux'), 401)
            self.assertEqual(self._connexion(self.MDP), 401)
            fin = self._bloque()
            self.assertGreater(fin, debut + timedelta(minutes=10))
            # Le verrou de la société (compte entier) se montre de la même façon.
            User.objects.filter(pk=self.cible.pk).update(
                locked_until=timezone.now() + timedelta(hours=2))
            self.assertGreater(self._bloque(), fin)
            resp = self._geste(self.cible, 'debloquer')
            self.assertEqual((resp.status_code, resp.data['bloque_jusqua']), (200, None))
            self.assertIsNone(self._bloque())
            self.assertEqual(self._connexion(self.MDP), 200)
        self.assertEqual(self._journal('verrou'), 1)

    def test_fermer_tous_les_appareils(self):
        appareils = [APIClient(), APIClient()]
        for appareil in appareils:
            self.assertEqual(self._connexion(self.MDP, api=appareil), 200)
            self.assertEqual(appareil.get('/api/django/auth/me/').status_code, 200)
        resp = self._geste(self.cible, 'fermer-appareils')
        self.assertEqual((resp.status_code, resp.data), (200, {'fermes': 2}))
        for appareil in appareils:
            self.assertEqual(appareil.get('/api/django/auth/me/').status_code, 401)
        self.assertEqual(self._connexion(self.MDP), 200)  # le compte reste ouvert
        self.assertEqual(self._journal('appareils'), 1)

    def test_changer_de_role_previent_la_personne(self):
        from apps.notifications.models import Notification
        role = Role.objects.create(company=self.company, nom='Magasin', permissions=['stock_voir'])
        ancien = self.cible.role.nom
        for _ in range(2):  # le même rôle renvoyé ne prévient pas deux fois
            resp = self._api(self.directeur).patch(
                f'/api/django/users/{self.cible.pk}/', {'role': role.pk}, format='json')
            self.assertEqual(resp.status_code, 200, resp.data)
        recu = Notification.objects.get(recipient=self.cible, title='Votre rôle a changé')
        self.assertIn(f'« Magasin » (avant : « {ancien} »)', recu.body)
        self.assertEqual(recu.link, '/mon-compte')

    def test_qui_ouvre_un_droit(self):
        """TR-59 — les administrateurs actifs de SA société, sauf soi."""
        autre = Company.objects.create(nom='TR59 B', slug='tr59-b')
        self._compte('tr59_dehors', ['roles_gerer'], company=autre)
        adresse = '/api/django/auth/qui-ouvre/'
        resp = self._api(self.sans).get(adresse)
        self.assertEqual((resp.status_code, resp.data), (200, [
            {'nom': self.directeur.get_full_name() or self.directeur.username,
             'role': self.directeur.role.nom}]))
        self.assertEqual(self._api(self.directeur).get(adresse).data, [])
        self.assertEqual(APIClient().get(adresse).status_code, 401)
        portail = self._compte('tr59_portail', ['portail_client_acces'])
        portail.portee = 'portail_client'
        self.assertEqual(self._api(portail).get(adresse).status_code, 403)

    def test_demander_un_acces(self):
        """TR-60 — une ligne chez l'administrateur, aucun droit donné, une seule
        demande ouverte par page ; terminée ou rôle changé, on peut redemander."""
        from apps.notifications.models import Notification
        from apps.notifications.traitees import terminer
        adresse, corps = '/api/django/auth/demander-acces/', {'page': '/ventes/devis', 'droit': 'ventes_voir'}
        api = self._api(self.sans)
        droits = list(self.sans.role.permissions)

        def demande(**plus):
            resp = api.post(adresse, {**corps, **plus}, format='json')
            self.assertEqual(resp.status_code, 200, resp.content)
            return resp.data['deja']
        recues = Notification.objects.filter(dossier__startswith=f'acces:{self.sans.pk}:')
        self.assertEqual([demande(), demande(), demande(page='/paie')], [False, True, False])
        self.assertEqual({n.recipient_id for n in recues}, {self.directeur.pk})
        self.assertEqual(recues.count(), 2)
        self.assertFalse(demande(page='/admin/roles', droit=''))
        self.assertTrue(recues.filter(title__endswith="demande l'accès à Rôles").exists())
        ligne = recues.get(body__contains='/ventes/devis')
        self.assertIn("demande l'accès à", ligne.title)
        self.assertEqual(ligne.link, f'/admin/users?compte={self.sans.pk}')
        self.sans.role.refresh_from_db()
        self.assertEqual(self.sans.role.permissions, droits)
        terminer(recues.filter(pk=ligne.pk))
        self.assertEqual([demande(), demande()], [False, True])
        role = Role.objects.create(company=self.company, nom='Autre poste', permissions=['stock_voir'])
        self.assertEqual(self._api(self.directeur).patch(
            f'/api/django/users/{self.sans.pk}/', {'role': role.pk}, format='json').status_code, 200)
        self.assertFalse(recues.filter(terminee_le__isnull=True).exists())
        self.sans.refresh_from_db()
        for refuse, code in (({'page': 'https://ailleurs.ma'}, 400), ({'page': '/a?b=<i>'}, 400), ({}, 400),
                             ({'page': '/stock', 'droit': 'stock_voir'}, 409)):
            self.assertEqual(self._api(self.sans).post(adresse, refuse, format='json').status_code, code, refuse)
        self.assertEqual(APIClient().post(adresse, corps, format='json').status_code, 401)

    def test_telephone_perdu(self):
        """TR-68 — retirée, tracée, la personne prévenue ; jamais pour soi."""
        from apps.notifications.models import Notification
        geste = 'retirer-double-verification'
        for compte in (self.cible, self.chef):
            compte.totp_enabled, compte.totp_secret = True, 'JBSWY3DPEHPK3PXP'
            compte.totp_recovery_codes = ['empreinte']
            compte.save()
        rep = self._geste(self.cible, geste)
        self.assertEqual((rep.status_code, rep.data['totp_enabled']), (200, False))
        self.cible.refresh_from_db()
        self.assertEqual((self.cible.totp_secret, self.cible.totp_recovery_codes), (None, []))
        self.assertEqual(self._journal('double_verification'), 1)
        prevenus = Notification.objects.filter(
            recipient=self.cible, title='Votre double vérification a été retirée')
        self.assertEqual(prevenus.count(), 1)
        self.assertEqual(self._geste(self.cible, geste).status_code, 200)
        self.assertEqual((self._journal('double_verification'), prevenus.count()), (1, 1))
        self.assertEqual(self._geste(self.chef, geste).status_code, 403)
        self.chef.refresh_from_db()
        self.assertTrue(self.chef.totp_enabled)

    def test_un_administrateur_debloque_un_directeur_et_rien_d_autre(self):
        """Décidé le 02/01/2027 — même protégé, dernier ou super-administrateur :
        il débloque ; rôle, mot de passe, adresse, identifiant, séances et
        fermeture restent à un Directeur."""
        from datetime import timedelta
        from django.utils import timezone
        from apps.roles.permissions_registre import ADMIN_PERMISSIONS
        api = self._api(self._compte('tr36_admin', ADMIN_PERMISSIONS, nom='Administrateur'))
        fiche = f'{self.URL}{self.directeur.pk}/'
        colonnes = ('password', 'email', 'username', 'role_id', 'is_active', 'acces_jusquau', 'totp_enabled')
        for etat in ({}, {'is_protected': True}, {'is_protected': False, 'is_superuser': True}):
            User.objects.filter(pk=self.directeur.pk).update(
                locked_until=timezone.now() + timedelta(hours=2), **etat)
            avant = User.objects.filter(pk=self.directeur.pk).values(*colonnes).get()
            with self.subTest(etat=etat):
                rep = self._geste(self.directeur, 'debloquer', api)
                self.assertEqual((rep.status_code, rep.data['bloque_jusqua']), (200, None))
                for geste in ('fermer-appareils', 'retirer-double-verification', 'reinitialiser-mot-de-passe'):
                    self.assertEqual(api.post(f'{fiche}{geste}/').status_code, 403, geste)
                for champs in ({'role': self.cible.role_id}, {'email': 'pirate@x.ma'}, {'username': 'pirate'},
                               {'is_active': False}, {'acces_jusquau': '2099-01-31'}):
                    self.assertEqual(api.patch(fiche, champs, format='json').status_code, 403, champs)
                self.assertEqual(api.delete(fiche).status_code, 403)
                self.assertEqual(User.objects.filter(pk=self.directeur.pk).values(*colonnes).get(), avant)

    def test_debloquer_un_directeur_reste_ferme_a_un_simple_gerant(self):
        gerant = self._compte('tr36_gerant', ['users_voir', 'users_gerer'])
        self.assertEqual(self._geste(self.directeur, 'debloquer', self._api(gerant)).status_code, 403)

    def test_gardes_des_gestes_urgents(self):
        autre = Company.objects.create(nom='TR36 B', slug='tr36-b')
        dehors = self._compte('tr36_dehors', ['crm_voir'], company=autre)
        for geste in ('debloquer', 'fermer-appareils', 'retirer-double-verification'):
            with self.subTest(geste=geste):
                self.assertEqual(self._geste(self.cible, geste, self._api(self.sans)).status_code, 403)
                self.assertEqual(self._geste(dehors, geste).status_code, 404)
                self.assertEqual(self._geste(self.directeur, geste).status_code, 403)
                self.assertEqual(self._geste(self.cible, geste, APIClient()).status_code, 401)
