"""ASEC2 — la gestion des comptes est bornée au RANG de la cible.

Les trois paliers « responsable » (Commercial responsable, Technicien
responsable, Admin RH) reçoivent 403 ``rang_cible`` sur un Directeur protégé
ou un second propriétaire, et ne s'attribuent pas un rôle plus large que le
leur (403 ``role_plus_large``). Chaque refus laisse la cible strictement
inchangée (relecture en base). Un Directeur agissant sur un palier inférieur
garde le comportement 200 d'origine.

D-CHL5-89 (ASEC97, Reda, 26/12/2026) — l'accès d'urgence donne les droits
d'Administrateur, et le rôle « Directeur » ne se retire que par un Directeur,
jamais au dernier (``RetraitDirecteur…Tests``).

D-CHL5-95 (Reda, 27/12/2026) — le super-administrateur compte toujours pour un
Directeur ; un compte de Directeur ne sort (désactivé, supprimé) que par un
Directeur, et le dernier Directeur actif jamais (``SortieDirecteur…Tests``).
"""
from datetime import timedelta
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied
from rest_framework.test import APIClient

from apps.identity import selectors
from apps.identity.breakglass import grant_break_glass, revoke_expired
from apps.identity.models import BreakGlassGrant
from apps.roles import services as roles_services
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    ADMIN_PERMISSIONS,
    ADMIN_RH_PERMISSIONS,
    COMMERCIAL_PERMISSIONS,
    COMMERCIAL_RESP_PERMISSIONS,
    DIRECTEUR_PERMISSIONS,
    TECHNICIEN_RESP_PERMISSIONS,
)
from authentication import role_tiers, services
from authentication.models import Company
from authentication.serializers import RegisterSerializer, UserSerializer
from core.conflit_etat import ConflitEtat
from core.passe_outre import est_directeur

User = get_user_model()

_PNG = b'\x89PNG\r\n\x1a\n' + b'\x00' * 40


class RangCibleTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='ASEC2 Co', slug='asec2-co')

        def role(nom, perms):
            return Role.objects.create(
                company=self.company, nom=nom, permissions=list(perms),
                est_systeme=True)

        self.r_dir = role('Directeur', DIRECTEUR_PERMISSIONS)
        self.r_adm = role('Administrateur', ADMIN_PERMISSIONS)
        self.r_cresp = role('Commercial responsable', COMMERCIAL_RESP_PERMISSIONS)
        self.r_tresp = role('Technicien responsable', TECHNICIEN_RESP_PERMISSIONS)
        self.r_rh = role('Admin RH', ADMIN_RH_PERMISSIONS)
        self.r_com = role('Commercial', COMMERCIAL_PERMISSIONS)

        def user(name, r, **kw):
            return User.objects.create_user(
                username=name, password='Ancien-mdp-123', email=f'{name}@x.ma',
                company=self.company, role=r, **kw)

        self.directeur = user('asec2_dir', self.r_dir, is_protected=True)
        self.second = user('asec2_adm', self.r_adm)
        self.cresp = user('asec2_cresp', self.r_cresp)
        self.tresp = user('asec2_tresp', self.r_tresp)
        self.rh = user('asec2_rh', self.r_rh)
        self.commercial = user('asec2_com', self.r_com)
        self.responsables = [self.cresp, self.tresp, self.rh]

    def _api(self, u):
        api = APIClient()
        api.force_authenticate(u)
        return api

    def _etat(self, u):
        u = User.objects.get(pk=u.pk)
        return (u.check_password('Ancien-mdp-123'), u.is_active, u.email,
                u.role_id, u.avatar_key, u.must_change_password)

    def _assert_refus(self, resp, code='rang_cible'):
        self.assertEqual(resp.status_code, 403, getattr(resp, 'data', None))
        self.assertEqual(resp.data.get('code'), code, resp.data)

    def test_responsable_refuse_sur_directeur_protege(self):
        gestes = [
            {'password': 'Nouveau-mdp-456!'},
            {'email': 'pirate@x.ma'},
            {'is_active': False},
            {'role': self.r_com.id},
            {'must_change_password': True},
        ]
        avant = self._etat(self.directeur)
        for acteur in self.responsables:
            api = self._api(acteur)
            for corps in gestes:
                with self.subTest(acteur=acteur.username, corps=corps):
                    resp = api.patch(
                        f'/api/django/users/{self.directeur.id}/', corps,
                        format='json')
                    self.assertEqual(resp.status_code, 403, resp.data)
                    self.assertEqual(self._etat(self.directeur), avant)
            with self.subTest(acteur=acteur.username, geste='avatar'):
                resp = api.post(
                    f'/api/django/users/{self.directeur.id}/avatar/',
                    {'file': SimpleUploadedFile('a.png', _PNG, 'image/png')},
                    format='multipart')
                self._assert_refus(resp)
                self.assertEqual(self._etat(self.directeur), avant)

    def test_administrateur_ne_change_pas_l_adresse_d_un_directeur(self):
        """D-CHL5-73 — même un Directeur non protégé ; l'adresse inchangée
        renvoyée avec un autre champ passe, un autre Directeur la change."""
        cible = User.objects.create_user(
            username='asec2_dir2', password='Ancien-mdp-123', email='dir2@x.ma',
            company=self.company, role=self.r_dir)
        url = f'/api/django/users/{cible.id}/'
        api = self._api(self.second)
        self._assert_refus(api.patch(url, {'email': 'pirate@x.ma'}, format='json'), 'role_directeur')
        cible.refresh_from_db()
        self.assertEqual(cible.email, 'dir2@x.ma')
        resp = api.patch(url, {'email': 'dir2@x.ma', 'poste': 'Gérant'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        resp = self._api(self.directeur).patch(url, {'email': 'neuf@x.ma'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)

    def test_responsable_refuse_sur_second_proprietaire(self):
        avant = self._etat(self.second)
        for acteur in self.responsables:
            api = self._api(acteur)
            with self.subTest(acteur=acteur.username, geste='email'):
                resp = api.patch(
                    f'/api/django/users/{self.second.id}/',
                    {'email': 'pirate@x.ma'}, format='json')
                self._assert_refus(resp)
            with self.subTest(acteur=acteur.username, geste='DELETE'):
                resp = api.delete(f'/api/django/users/{self.second.id}/')
                self._assert_refus(resp)
            self.assertEqual(self._etat(self.second), avant)
            self.assertTrue(User.objects.filter(pk=self.second.pk).exists())

    def test_role_plus_large_auto_attribue_refuse(self):
        large = Role.objects.create(
            company=self.company, nom='Perso large',
            permissions=list(COMMERCIAL_RESP_PERMISSIONS) + ['paie_gerer'])
        resp = self._api(self.cresp).patch(
            f'/api/django/users/{self.cresp.id}/', {'role': large.id},
            format='json')
        self._assert_refus(resp, code='role_plus_large')
        self.cresp.refresh_from_db()
        self.assertEqual(self.cresp.role_id, self.r_cresp.id)

    def test_responsable_sur_palier_inferieur_reste_200(self):
        resp = self._api(self.cresp).patch(
            f'/api/django/users/{self.commercial.id}/', {'poste': 'Vendeur'},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.data)

    def test_admin_sur_palier_inferieur_200(self):
        api = self._api(self.directeur)
        resp = api.patch(
            f'/api/django/users/{self.cresp.id}/',
            {'email': 'nouveau@x.ma', 'must_change_password': True},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.cresp.refresh_from_db()
        self.assertEqual(self.cresp.email, 'nouveau@x.ma')
        resp = api.patch(
            f'/api/django/users/{self.commercial.id}/', {'role': self.r_cresp.id},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.data)

    def test_cible_aux_codes_plus_larges_refusee(self):
        """ASEC66 — un Technicien responsable (même palier) ne gère pas un
        Commercial responsable dont le rôle porte des codes qu'il n'a pas :
        403 ``role_plus_large`` aux 4 portes, cible relue inchangée."""
        avant = self._etat(self.cresp)
        api = self._api(self.tresp)
        base = f'/api/django/users/{self.cresp.id}/'
        portes = [
            ('reinit', lambda: api.post(
                base + 'reinitialiser-mot-de-passe/',
                {'password': 'Qz7#wLp2!vR9-mK4@tH6'}, format='json')),
            ('email', lambda: api.patch(
                base, {'email': 'pirate@x.ma'}, format='json')),
            ('avatar', lambda: api.post(
                base + 'avatar/',
                {'file': SimpleUploadedFile('a.png', _PNG, 'image/png')},
                format='multipart')),
            ('DELETE', lambda: api.delete(base)),
        ]
        for nom, appel in portes:
            with self.subTest(porte=nom):
                self._assert_refus(appel(), code='role_plus_large')
                self.assertEqual(self._etat(self.cresp), avant)
        self.assertTrue(User.objects.filter(pk=self.cresp.pk).exists())
        # Rang inférieur aussi : l'Admin RH ne gère pas un Commercial (+33).
        self._assert_refus(self._api(self.rh).patch(
            f'/api/django/users/{self.commercial.id}/', {'poste': 'X'},
            format='json'), code='role_plus_large')
        # Inclus ⇒ 200 : Commercial resp → Commercial, Directeur → Commercial
        # responsable, soi-même.
        for acteur, cible in ((self.cresp, self.commercial),
                              (self.directeur, self.cresp),
                              (self.tresp, self.tresp)):
            with self.subTest(acteur=acteur.username, cible=cible.username):
                resp = self._api(acteur).patch(
                    f'/api/django/users/{cible.id}/', {'poste': 'Vendeur'},
                    format='json')
                self.assertEqual(resp.status_code, 200, resp.data)


class _ComptesSansBase(SimpleTestCase):
    def setUp(self):
        self.societe = Company(pk=1, nom='A')

        def role(pk, codes):
            return Role(pk=pk, nom=str(pk), company=self.societe, permissions=list(codes))

        def compte(pk, r, **kw):
            return User(pk=pk, username=str(pk), company=self.societe, role=r, **kw)
        self.r_dir, self.r_admin, self.r_com = (
            role(1, DIRECTEUR_PERMISSIONS), role(2, ADMIN_PERMISSIONS), role(3, COMMERCIAL_PERMISSIONS))
        self.directeur, self.second = compte(1, self.r_dir), compte(2, self.r_dir)
        self.admin, self.commercial = compte(3, self.r_admin), compte(4, self.r_com)
        self.proprietaire = compte(5, None, role_legacy='admin')


class RetraitDirecteurSansBaseTests(_ComptesSansBase):
    def _refus(self, acteur, cible, apres, reste=True):
        with mock.patch.object(role_tiers, '_reste_un_directeur', return_value=reste):
            return role_tiers.refus_retrait_directeur(acteur, cible, apres)

    def test_un_administrateur_ou_un_automate_ne_retrograde_pas_un_directeur(self):
        for acteur in (self.admin, None):
            for cible in (self.directeur, self.proprietaire):
                self.assertEqual(self._refus(acteur, cible, self.r_admin), role_tiers.REFUS_RETRAIT_DIRECTEUR)
        self.assertEqual(self._refus(self.admin, self.directeur, None), role_tiers.REFUS_RETRAIT_DIRECTEUR)

    def test_le_directeur_retrograde_sauf_le_dernier(self):
        self.assertIsNone(self._refus(self.second, self.directeur, self.r_admin))
        for acteur in (self.second, self.directeur):
            self.assertEqual(self._refus(acteur, self.directeur, self.r_admin, reste=False),
                             role_tiers.REFUS_DERNIER_DIRECTEUR)

    def test_les_autres_gestes_restent(self):
        self.assertIsNone(self._refus(self.admin, self.commercial, self.r_admin, reste=False))
        self.assertIsNone(self._refus(self.admin, self.directeur, self.r_dir, reste=False))
        self.assertIsNone(self._refus(self.admin, self.proprietaire, None, reste=False))

    def test_refus_403_avec_son_code(self):
        with self.assertRaises(PermissionDenied) as refus:
            role_tiers.exiger_retrait_directeur(self.admin, self.directeur, self.r_admin)
        self.assertEqual(refus.exception.detail['code'], 'retrait_directeur')

    def test_le_role_par_defaut_d_une_fonction_laisse_le_directeur(self):
        self.assertFalse(roles_services.role_par_defaut_applicable(self.directeur, self.r_admin))

    def _octroyer(self, cible):
        with mock.patch.object(BreakGlassGrant.objects, 'create'), mock.patch.object(User, 'save') as ecrit, \
                mock.patch('apps.identity.breakglass.role_administrateur', return_value=self.r_admin, create=True), \
                mock.patch('apps.identity.breakglass._audit'), \
                mock.patch('apps.identity.breakglass._notify_directeurs'):
            grant_break_glass(target=cible, motif='panne', duree_minutes=30, accorde_par=self.admin)
        return ecrit.called

    def test_l_acces_d_urgence_ne_fait_jamais_un_directeur(self):
        self.assertTrue(self._octroyer(self.commercial))
        self.assertFalse(est_directeur(self.commercial))
        self.assertTrue(self.commercial.is_admin_role)

    def test_un_directeur_depanne_garde_son_role(self):
        for cible in (self.directeur, self.proprietaire):
            self.assertFalse(self._octroyer(cible))
            self.assertTrue(est_directeur(cible))


class SortieDirecteurSansBaseTests(_ComptesSansBase):
    """D-CHL5-95 — qui désactive ou supprime qui, sans base."""

    def setUp(self):
        super().setUp()
        self.superadmin = User(pk=6, username='6', company=self.societe,
                               role=self.r_admin, is_superuser=True)
        self._poser(role_tiers, '_reste_un_directeur', True)
        self._poser(User, 'est_dernier_proprietaire', False)
        self._poser(selectors, 'retrouvera_role_directeur', False)

    def _poser(self, cible, nom, valeur):
        faux = mock.patch.object(cible, nom, return_value=valeur)
        faux.start()
        self.addCleanup(faux.stop)

    def _refuse(self, classe, code, geste, *args, **kwargs):
        with self.assertRaises(classe) as refus:
            geste(*args, **kwargs)
        self.assertEqual(refus.exception.detail['code'], code)
        return refus.exception

    def test_le_super_administrateur_est_toujours_un_directeur(self):
        self.assertTrue(est_directeur(self.superadmin))
        self.assertFalse(est_directeur(self.admin))
        self.assertFalse(est_directeur(self.commercial))

    def test_qui_fait_sortir_un_directeur(self):
        cibles = (self.directeur, self.proprietaire, self.superadmin)
        for cible in cibles:
            for acteur in (self.admin, self.commercial, None):
                refus = self._refuse(PermissionDenied, 'role_directeur',
                                     services.exiger_sortie_directeur, acteur, cible)
                self.assertEqual(refus.status_code, 403)
                self.assertEqual(refus.detail['detail'], services.REFUS_SORTIE_DIRECTEUR)
            for acteur in (self.second, self.superadmin):
                services.exiger_sortie_directeur(acteur, cible)
        services.exiger_sortie_directeur(self.admin, self.commercial)

    def test_le_dernier_directeur_ne_sort_par_personne(self):
        self._poser(role_tiers, '_reste_un_directeur', False)
        for acteur in (self.directeur, self.second, self.superadmin):
            refus = self._refuse(ConflitEtat, 'dernier_directeur',
                                 services.exiger_sortie_directeur, acteur, self.directeur)
            self.assertEqual(refus.status_code, 409)
            self.assertIn('donnez', str(refus.detail['detail']).lower())
        # Déjà inactif : il ne compte plus, le supprimer ne retire personne.
        self.directeur.is_active = False
        services.exiger_sortie_directeur(self.second, self.directeur)
        services.exiger_sortie_directeur(self.second, self.commercial)

    def test_le_dernier_directeur_ne_se_retrograde_pas(self):
        self._poser(role_tiers, '_reste_un_directeur', False)
        self._refuse(ConflitEtat, 'dernier_directeur', services.exiger_compte_conserve,
                     self.superadmin, self.directeur, desactive=False, role_apres=self.r_admin)
        self._refuse(PermissionDenied, 'retrait_directeur', services.exiger_compte_conserve,
                     self.admin, self.directeur, desactive=False, role_apres=self.r_admin)

    def test_la_fiche_refuse_sur_la_valeur_lue(self):
        def lire(acteur, cible, valeur):
            return UserSerializer(instance=cible, context={
                'request': SimpleNamespace(user=acteur)}).validate_is_active(valeur)
        self._refuse(PermissionDenied, 'role_directeur', lire, self.admin, self.directeur, False)
        self.assertFalse(lire(self.second, self.directeur, False))
        self.assertFalse(lire(self.admin, self.commercial, False))
        self.assertTrue(lire(self.admin, self.directeur, True))
        self.directeur.is_active = False  # déjà inactif : rien à garder, il se réactive
        self.assertFalse(lire(self.admin, self.directeur, False))
        self.assertTrue(lire(self.admin, self.directeur, True))

    def test_is_superuser_ne_s_ecrit_par_aucun_corps(self):
        self.assertTrue(UserSerializer().fields['is_superuser'].read_only)
        self.assertTrue(UserSerializer().fields['is_protected'].read_only)
        for champ in ('is_superuser', 'is_staff', 'is_protected', 'role_legacy', 'company'):
            self.assertNotIn(champ, RegisterSerializer().fields)
        self.assertNotIn('is_staff', UserSerializer().fields)

    def test_dormants_le_dernier_directeur_reste(self):
        def lister(comptes, reste):
            with mock.patch.object(role_tiers, 'directeurs_actifs') as actifs:
                actifs.return_value.exclude.return_value.exists.return_value = reste
                return role_tiers.sans_le_dernier_directeur(1, comptes)
        self.directeur.derniere_activite = None
        self.second.derniere_activite = timezone.now()
        comptes = [self.directeur, self.commercial, self.second]
        self.assertEqual(lister(comptes, True), (comptes, None))
        self.assertEqual(lister(comptes, False), ([self.directeur, self.commercial], self.second))
        self.assertEqual(lister([self.commercial], False), ([self.commercial], None))


class RetraitDirecteurRouteTests(TestCase):
    def setUp(self):
        self.societe = Company.objects.create(nom='Retrait dir', slug='retrait-directeur')
        self.roles = {nom: Role.objects.create(
            company=self.societe, nom=nom, permissions=list(codes), est_systeme=True)
            for nom, codes in (('Directeur', DIRECTEUR_PERMISSIONS), ('Administrateur', ADMIN_PERMISSIONS),
                               ('Commercial', COMMERCIAL_PERMISSIONS))}
        self.directeur = self._compte('dir', 'Directeur')
        self.admin = self._compte('adm', 'Administrateur')

    def _compte(self, nom, role, **champs):
        return User.objects.create_user(username=f'retrait_{nom}', password='Mdp-initial-123!',
                                        role=self.roles[role], company=self.societe, **champs)

    def _role(self, acteur, cible, role):
        api = APIClient()
        api.force_authenticate(acteur)
        return api.patch(f'/api/django/users/{cible.pk}/', {'role': self.roles[role].pk}, format='json')

    def test_retrait_par_un_administrateur_refuse(self):
        reponse = self._role(self.admin, self.directeur, 'Administrateur')
        self.assertEqual(reponse.status_code, 403, reponse.data)
        self.directeur.refresh_from_db()
        self.assertTrue(est_directeur(self.directeur))

    def test_le_dernier_directeur_reste(self):
        reponse = self._role(self.directeur, self.directeur, 'Administrateur')
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertEqual(reponse.data['code'], 'dernier_directeur')
        self.assertEqual(reponse.data['detail'], role_tiers.REFUS_DERNIER_DIRECTEUR)
        second = self._compte('dir2', 'Directeur')
        self.assertEqual(self._role(second, self.directeur, 'Administrateur').status_code, 200)

    def _api(self, acteur):
        api = APIClient()
        api.force_authenticate(acteur)
        return api

    def _sortir(self, acteur, cible, supprimer=False):
        api, url = self._api(acteur), f'/api/django/users/{cible.pk}/'
        return api.delete(url) if supprimer else api.patch(url, {'is_active': False}, format='json')

    def test_desactiver_ou_supprimer_un_directeur(self):
        self._compte('dir2', 'Directeur')
        for acteur in (self.admin, self._compte('com', 'Commercial')):
            for supprimer in (False, True):
                with self.subTest(acteur=acteur.username, supprimer=supprimer):
                    reponse = self._sortir(acteur, self.directeur, supprimer)
                    self.assertEqual(reponse.status_code, 403, reponse.data)
                    if acteur == self.admin:
                        self.assertEqual(reponse.data['code'], 'role_directeur')
                    self.assertTrue(User.objects.get(pk=self.directeur.pk).is_active)
        superadmin = self._compte('su', 'Administrateur', is_superuser=True)
        self.assertEqual(self._sortir(superadmin, self.directeur).status_code, 200)
        self.assertFalse(User.objects.get(pk=self.directeur.pk).is_active)

    def test_un_administrateur_ne_change_pas_l_identifiant_d_un_directeur(self):
        """D-CHL5-95 — ni celui d'un super-administrateur ; l'identifiant
        renvoyé tel quel passe, un autre Directeur le change."""
        def renommer(acteur, cible, nom, **autres):
            return self._api(acteur).patch(
                f'/api/django/users/{cible.pk}/', {'username': nom, **autres}, format='json')
        second = self._compte('dir2', 'Directeur')
        for cible in (self.directeur, self._compte('su', 'Commercial', is_superuser=True)):
            with self.subTest(cible=cible.username):
                reponse = renommer(self.admin, cible, 'pirate', poste='Pirate')
                self.assertEqual(reponse.status_code, 403, reponse.data)
                self.assertEqual(reponse.data['code'], 'role_directeur')
                self.assertEqual(reponse.data['detail'], services.REFUS_IDENTIFIANT_DIRECTEUR)
                en_base = User.objects.get(pk=cible.pk)
                self.assertEqual(en_base.username, cible.username)
                self.assertNotEqual(en_base.poste, 'Pirate')
        permis = ((self.admin, self.directeur, self.directeur.username),
                  (second, self.directeur, 'dir_renomme'),
                  (self.admin, self._compte('com', 'Commercial'), 'com_renomme'))
        for acteur, cible, nom in permis:
            with self.subTest(acteur=acteur.username, nom=nom):
                reponse = renommer(acteur, cible, nom, poste='Gérant')
                self.assertEqual(reponse.status_code, 200, reponse.data)
                self.assertEqual(User.objects.get(pk=cible.pk).username, nom)

    def test_un_administrateur_ne_desactive_pas_un_super_administrateur(self):
        superadmin = self._compte('su', 'Commercial', is_superuser=True)
        for supprimer in (False, True):
            reponse = self._sortir(self.admin, superadmin, supprimer)
            self.assertEqual(reponse.status_code, 403, reponse.data)
        self.assertTrue(User.objects.get(pk=superadmin.pk).is_active)

    def test_le_dernier_directeur_actif_ne_se_desactive_pas(self):
        endormi = self._compte('dir2', 'Directeur')
        User.objects.filter(pk=endormi.pk).update(is_active=False)
        reponse = self._sortir(self.directeur, self.directeur)
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertEqual(reponse.data['code'], 'dernier_directeur')
        self.assertTrue(User.objects.get(pk=self.directeur.pk).is_active)
        # Un super-administrateur de la société compte : le Directeur peut partir,
        # mais c'est l'autre qui le désactive (D-PP-5), jamais lui-même.
        superadmin = self._compte('su', 'Administrateur', is_superuser=True)
        reponse = self._sortir(self.directeur, self.directeur)
        self.assertEqual(reponse.status_code, 403, reponse.data)
        self.assertEqual(reponse.data['code'], 'propre_compte')
        self.assertEqual(self._sortir(superadmin, self.directeur).status_code, 200)

    def test_personne_ne_desactive_son_propre_compte(self):
        """TR-01 (D-PP-5) — refusé pour tous les rôles, avec la raison ; le
        Directeur désactive toujours n'importe qui d'autre."""
        self.roles['Commercial responsable'] = Role.objects.create(
            company=self.societe, nom='Commercial responsable', est_systeme=True,
            permissions=[*COMMERCIAL_PERMISSIONS, 'users_voir', 'users_gerer'])
        second = self._compte('dir2', 'Directeur')
        responsable = self._compte('resp', 'Commercial responsable')
        superadmin = self._compte('su', 'Administrateur', is_superuser=True)
        for compte in (self.directeur, self.admin, responsable, superadmin):
            with self.subTest(compte=compte.username):
                reponse = self._sortir(compte, compte)
                self.assertEqual(reponse.status_code, 403, reponse.data)
                self.assertEqual(reponse.data['code'], 'propre_compte')
                self.assertEqual(reponse.data['detail'], services.REFUS_PROPRE_COMPTE)
                self.assertTrue(User.objects.get(pk=compte.pk).is_active)
        commercial = self._compte('com', 'Commercial')
        self.assertEqual(self._sortir(commercial, commercial).status_code, 403)
        self.assertTrue(User.objects.get(pk=commercial.pk).is_active)
        for cible in (self.admin, responsable, commercial, second):
            with self.subTest(cible=cible.username):
                self.assertEqual(self._sortir(self.directeur, cible).status_code, 200)

    def test_l_administration_django_verrouille_son_propre_compte(self):
        """TR-01 — même interdit dans /admin/ : « actif » n'y est pas modifiable
        sur sa propre fiche, il le reste sur celle d'un autre."""
        from django.contrib import admin
        from django.test import RequestFactory
        requete = RequestFactory().get('/admin/')
        requete.user = self._compte('su', 'Administrateur', is_superuser=True)
        ecran = admin.site._registry[User]
        self.assertIn('is_active', ecran.get_readonly_fields(requete, requete.user))
        self.assertNotIn('is_active', ecran.get_readonly_fields(requete, self.admin))

    def _dernier_directeur_et_deux_acteurs(self):
        """Seuls deux Directeurs ne comptent pas : sans société, ou à l'accès daté."""
        sans_societe = User.objects.create_user(
            username='plateforme', password='Mdp-initial-123!', is_superuser=True)
        date = self._compte('date', 'Directeur',
                            acces_jusquau=timezone.localdate() + timedelta(days=5))
        return sans_societe, date

    def test_le_dernier_directeur_ne_se_supprime_pas(self):
        for acteur in self._dernier_directeur_et_deux_acteurs():
            with self.subTest(acteur=acteur.username):
                reponse = self._sortir(acteur, self.directeur, supprimer=True)
                self.assertEqual(reponse.status_code, 409, reponse.data)
                self.assertEqual(reponse.data['code'], 'dernier_directeur')
        self._compte('dir2', 'Directeur')
        self.assertEqual(self._sortir(acteur, self.directeur, supprimer=True).status_code, 204)

    def test_la_revue_des_acces_garde_le_dernier_directeur(self):
        from apps.accessreview.models import AccessReviewCampaign, AccessReviewItem
        _, date = self._dernier_directeur_et_deux_acteurs()
        campagne = AccessReviewCampaign.objects.create(company=self.societe, nom='Revue')
        constat = AccessReviewItem.objects.create(
            company=self.societe, campagne=campagne, user=self.directeur,
            role_snapshot={'role_id': self.directeur.role_id})

        def revoquer():
            return self._api(date).post(
                f'/api/django/accessreview/campaigns/{campagne.pk}/attester/',
                {'item': constat.pk, 'decision': 'revoque'}, format='json')
        reponse = revoquer()
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertEqual(reponse.data['code'], 'dernier_directeur')
        self.directeur.refresh_from_db()
        constat.refresh_from_db()
        self.assertTrue(est_directeur(self.directeur))
        self.assertEqual(constat.decision, 'en_attente')
        self._compte('dir2', 'Directeur')
        self.assertEqual(revoquer().status_code, 200)
        self.directeur.refresh_from_db()
        self.assertFalse(est_directeur(self.directeur))

    def test_l_administration_django_garde_le_dernier_directeur(self):
        """Le vrai formulaire de /admin/, rempli comme le navigateur l'envoie."""
        from django.contrib import admin
        from django.forms.models import model_to_dict
        from django.test import RequestFactory
        ailleurs = Company.objects.create(nom='Ailleurs', slug='retrait-admin')
        requete = RequestFactory().post('/admin/')
        requete.user, _ = self._dernier_directeur_et_deux_acteurs()
        ecran = admin.site._registry[User]

        def erreurs(compte, **champs):
            compte = User.objects.get(pk=compte.pk)
            formulaire = ecran.get_form(requete, compte, change=True)
            donnees = {c: v for c, v in model_to_dict(compte).items()
                       if c in formulaire.base_fields and v is not None}
            donnees.update(date_joined_0='2026-01-01', date_joined_1='10:00:00', **champs)
            donnees = {c: v for c, v in donnees.items() if v is not False}
            return formulaire(donnees, instance=compte).errors.as_text()
        sorties = ({'is_active': False}, {'role': self.roles['Commercial'].pk},
                   {'role': self.roles['Administrateur'].pk}, {'role': '', 'role_legacy': 'normal'},
                   {'company': ailleurs.pk, 'role': ''})  # TR-49 : le rôle ne suit pas
        for champs in sorties:
            with self.subTest(champs=champs):
                self.assertIn('dernier Directeur', erreurs(self.directeur, **champs))
        self.assertEqual(erreurs(self.directeur, first_name='Nadia'), '')
        self.assertEqual(erreurs(self.admin, is_active=False), '')
        self._compte('dir2', 'Directeur')
        for champs in sorties:
            with self.subTest(champs=champs, second=True):
                self.assertEqual(erreurs(self.directeur, **champs), '')

    def test_une_autre_societe_reste_introuvable(self):
        ailleurs = Company.objects.create(nom='Ailleurs', slug='retrait-ailleurs')
        for nom, champs in (('dir_b', {'role_legacy': 'admin'}), ('su_b', {'is_superuser': True})):
            acteur = User.objects.create_user(
                username=nom, password='Mdp-initial-123!', company=ailleurs, **champs)
            for supprimer in (False, True):
                with self.subTest(acteur=nom, supprimer=supprimer):
                    self.assertEqual(self._sortir(acteur, self.directeur, supprimer).status_code, 404)
        self.assertTrue(User.objects.get(pk=self.directeur.pk).is_active)

    def test_l_annuaire_externe_ne_retire_pas_le_role(self):
        self.assertFalse(roles_services.remove_role_from_user(self.directeur, self.directeur.role_id))
        self.assertFalse(roles_services.apply_role_to_user(self.directeur, self.roles['Commercial'].pk))

    def _expirer(self, octroi):
        BreakGlassGrant.objects.filter(pk=octroi.pk).update(active_jusqu_a=timezone.now() - timedelta(minutes=1))
        self.assertEqual(revoke_expired(), 1)

    def test_urgence_administrateur_puis_role_rendu(self):
        cible = self._compte('com', 'Commercial')
        octroi = grant_break_glass(target=cible, motif='x', duree_minutes=30, accorde_par=self.admin)
        cible.refresh_from_db()
        self.assertEqual(cible.role, self.roles['Administrateur'])
        self._expirer(octroi)
        cible.refresh_from_db()
        self.assertEqual(cible.role, self.roles['Commercial'])

    def test_role_d_avant_supprime_l_acces_finit_quand_meme(self):
        seul = Role.objects.create(company=self.societe, nom='Seul', permissions=[])
        cible = self._compte('seul', 'Commercial')
        User.objects.filter(pk=cible.pk).update(role=seul)
        cible.refresh_from_db()
        octroi = grant_break_glass(target=cible, motif='x', duree_minutes=30, accorde_par=self.admin)
        seul.delete()
        self._expirer(octroi)
        cible.refresh_from_db()
        self.assertEqual(cible.role.nom, 'Utilisateur')

    def test_role_change_pendant_l_acces_reste(self):
        second = self._compte('dir2', 'Directeur')
        octroi = grant_break_glass(target=self.directeur, motif='x', duree_minutes=30, accorde_par=second)
        self.assertEqual(self._role(second, self.directeur, 'Commercial').status_code, 200)
        self._expirer(octroi)
        self.directeur.refresh_from_db()
        self.assertEqual(self.directeur.role, self.roles['Commercial'])
