"""ODX6 — ``/auth/me/`` expose la liste des modules DÉSACTIVÉS de la société.

Le frontend lit ce champ au bootstrap pour masquer la navigation des modules
désactivés et bloquer leurs routes. Invariants testés :
  - défaut (aucun ``ModuleToggle``) → seule la fonction livrée éteinte
    (« Prise en main ») ; tous les modules restent actifs ;
  - un module désactivé apparaît dans la liste ;
  - un module ré-activé (toggle ``actif=True``) n'apparaît pas ;
  - ISOLEMENT multi-tenant : le toggle de la société A ne fuit pas dans le
    ``/auth/me/`` d'un utilisateur de la société B.
"""
from unittest import mock

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.roles.models import Role
from apps.roles.permissions_registre import ALL_PERMISSIONS
from core.models import ModuleToggle

User = get_user_model()


class MeModulesDesactivesTest(TestCase):
    def setUp(self):
        self.company_a = Company.objects.create(nom='Alpha', slug='alpha')
        self.company_b = Company.objects.create(nom='Beta', slug='beta')
        self.role_a = Role.objects.create(
            company=self.company_a, nom='Administrateur',
            permissions=ALL_PERMISSIONS, est_systeme=True)
        self.role_b = Role.objects.create(
            company=self.company_b, nom='Administrateur',
            permissions=ALL_PERMISSIONS, est_systeme=True)
        self.user_a = User.objects.create_user(
            username='a', password='x', role=self.role_a,
            role_legacy='admin', company=self.company_a)
        self.user_b = User.objects.create_user(
            username='b', password='x', role=self.role_b,
            role_legacy='admin', company=self.company_b)

    def _me(self, user):
        api = APIClient()
        token = str(AccessToken.for_user(user))
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
        return api.get('/api/django/auth/me/')

    def test_defaut_seule_la_fonction_livree_eteinte(self):
        resp = self._me(self.user_a)
        self.assertEqual(resp.status_code, 200)
        self.assertIn('modules_desactives', resp.data)
        self.assertEqual(list(resp.data['modules_desactives']),
                         ['prise_en_main'])

    def test_module_desactive_apparait(self):
        ModuleToggle.objects.create(
            company=self.company_a, module='flotte', actif=False)
        resp = self._me(self.user_a)
        self.assertEqual(resp.status_code, 200)
        self.assertIn('flotte', resp.data['modules_desactives'])

    def test_module_reactive_absent(self):
        ModuleToggle.objects.create(
            company=self.company_a, module='flotte', actif=True)
        resp = self._me(self.user_a)
        self.assertEqual(resp.status_code, 200)
        self.assertNotIn('flotte', resp.data['modules_desactives'])

    def test_isolement_multi_tenant(self):
        # Société A désactive « flotte » ; l'utilisateur de la société B ne
        # doit RIEN voir de ce toggle.
        ModuleToggle.objects.create(
            company=self.company_a, module='flotte', actif=False)
        resp_b = self._me(self.user_b)
        self.assertEqual(resp_b.status_code, 200)
        self.assertEqual(list(resp_b.data['modules_desactives']),
                         ['prise_en_main'])
        # A, elle, le voit bien.
        resp_a = self._me(self.user_a)
        self.assertIn('flotte', resp_a.data['modules_desactives'])


#: Les clés de ``/auth/me/`` AVANT L5F-291, dans l'ordre servi.
CLES_AVANT_L5F291 = [
    'id', 'username', 'email', 'first_name', 'last_name', 'role',
    'role_nom', 'role_legacy', 'menu_tier', 'permissions',
    'modules_desactives', 'poste', 'phone_number', 'fonction',
    'fonction_intitule', 'departement_id', 'departement_nom', 'avatar_key',
    'avatar_url', 'supervisor', 'supervisor_nom', 'mobile_home_route',
    'langue_interface', 'calendrier_hegirien', 'societes_operables',
    'active_company_id', 'is_active', 'is_superuser', 'is_protected',
    'must_change_password', 'password_changed_at', 'date_joined',
    'last_login', 'company_id', 'company_nom', 'company_est_demo',
    'company_mode_presentation_actif', 'company_essai_expire',
    'company_date_creation', 'company_tours_actifs', 'portee',
    'portail_client_id', 'portail_fournisseur_id', 'portail_partenaire_id',
    'mobile_home_route_suggeree', 'accompagne',
]


class MePagesEquipeTest(TestCase):
    """L5F-291 — ``/auth/me/`` dit si « Cockpit d'équipe » et « Attribution
    des leads » ont un contenu pour ce compte : ajout PUR, deux requêtes de
    plus au maximum. La règle est prouvée côté CRM (``TestPagesEquipeVisibles``)."""

    NOUVELLES = ['cockpit_equipe_visible', 'attribution_leads_visible']

    def setUp(self):
        from apps.crm.models import EquipeCommerciale
        from apps.roles.models import Departement
        self.company = Company.objects.create(nom='Gamma', slug='gamma')
        crm = ['crm_voir', 'crm_modifier']
        self.comptes = {
            'admin': self._compte('admin', ['roles_gerer', *crm]),
            'chef': self._compte('chef', crm),
            'tete': self._compte('tete', crm),
            'preneur': self._compte('preneur', crm),
            'membre': self._compte('membre', crm),
            'seul': self._compte('seul', crm),
            'chef_archive': self._compte('chef_archive', crm),
            'sans_crm': self._compte('sans_crm', ['users_voir']),
            'sans_societe': self._compte('sans_societe', crm, company=None),
            'racine': self._compte('racine', crm, is_superuser=True),
        }
        dep = Departement.objects.create(
            company=self.company, nom='Commercial',
            responsable=self.comptes['tete'])
        equipe = EquipeCommerciale.objects.create(
            company=self.company, nom='Nord', departement=dep,
            responsable=self.comptes['chef'])
        equipe.membres.set([self.comptes['membre']])
        libre = EquipeCommerciale.objects.create(
            company=self.company, nom='Libre', file_a_prendre=True)
        libre.membres.set([self.comptes['preneur']])
        EquipeCommerciale.objects.create(
            company=self.company, nom='Close', actif=False,
            responsable=self.comptes['chef_archive'])

    def _compte(self, nom, perms, company='gamma', **champs):
        role = Role.objects.create(
            company=self.company, nom=f'Rôle {nom}', permissions=perms)
        return User.objects.create_user(
            username=f'pages-{nom}', password='x', role=role,
            company=self.company if company == 'gamma' else company, **champs)

    def _me(self, user):
        """(corps, nombre de requêtes) de ``/auth/me/``."""
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        with CaptureQueriesContext(connection) as requetes:
            resp = api.get('/api/django/auth/me/')
        self.assertEqual(resp.status_code, 200, resp.content)
        return resp.json(), len(requetes)

    def _me_sans_la_regle(self, user):
        faux = dict.fromkeys(self.NOUVELLES, False)
        with mock.patch('apps.crm.selectors.pages_equipe_visibles',
                        return_value=faux):
            return self._me(user)

    def test_valeurs_servies(self):
        attendu = {'admin': [True, True], 'chef': [True, True],
                   'tete': [True, True], 'preneur': [False, True],
                   'racine': [True, True]}
        for nom, user in self.comptes.items():
            with self.subTest(nom):
                corps, _ = self._me(user)
                self.assertEqual([corps[c] for c in self.NOUVELLES],
                                 attendu.get(nom, [False, False]))

    def test_regle_en_panne_ne_bloque_pas_le_profil(self):
        """Si le CRM lève, ``/auth/me/`` répond quand même : deux ``False``."""
        with mock.patch('apps.crm.selectors.pages_equipe_visibles',
                        side_effect=RuntimeError('panne')):
            with self.assertLogs('authentication.serializers', 'ERROR'):
                corps, _ = self._me(self.comptes['admin'])
        self.assertEqual([corps[c] for c in self.NOUVELLES], [False, False])

    def test_ajout_pur(self):
        for nom, user in self.comptes.items():
            with self.subTest(nom):
                corps, _ = self._me(user)
                self.assertEqual(list(corps), CLES_AVANT_L5F291 + self.NOUVELLES)
                temoin, _ = self._me_sans_la_regle(user)
                for cle in CLES_AVANT_L5F291:
                    self.assertEqual(corps[cle], temoin[cle], cle)

    def test_deux_requetes_de_plus_au_maximum(self):
        self._me(self.comptes['admin'])  # caches de processus chauds
        for nom, user in self.comptes.items():
            with self.subTest(nom):
                _, avant = self._me_sans_la_regle(user)
                _, apres = self._me(user)
                self.assertLessEqual(apres - avant, 2, (avant, apres))

    def test_cles_absentes_de_la_liste_equipe(self):
        from authentication.serializers import UserSerializer
        for cle in self.NOUVELLES:
            self.assertNotIn(cle, UserSerializer.Meta.fields)
