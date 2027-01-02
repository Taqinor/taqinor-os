"""NTSEC22 — Tests de la procédure break-glass auditée.

Garanties : motif obligatoire ; l'octroi élève l'accès pour la durée fixée ;
il contourne enforce-SSO ; expire/révoque automatiquement (restaure le rôle) ;
chaque usage est tracé ; scopé société ; MFA exigée côté Directeur.
"""
from datetime import timedelta
from unittest import mock

from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied

from apps.audit.models import AuditLog
from authentication.models import CustomUser
from testkit.base import TenantAPITestCase
from testkit.factories import UserFactory

from apps.identity.breakglass import grant_break_glass, revoke_expired
from apps.identity.models import BreakGlassGrant, IdentityProvider
from apps.identity.selectors import (
    is_break_glass_active, local_password_login_blocked,
)


class SoiMemeSansBaseTests(SimpleTestCase):
    """D-CHL5-73 — personne ne s'accorde l'accès d'urgence."""

    def _accorder(self, cible, par):
        with mock.patch.object(BreakGlassGrant.objects, 'create') as cree, \
                mock.patch.object(CustomUser, 'save'), \
                mock.patch('apps.identity.breakglass._audit'), \
                mock.patch('apps.identity.breakglass._notify_directeurs'):
            try:
                grant_break_glass(target=cible, motif='panne', duree_minutes=30, accorde_par=par)
            finally:
                self.octrois = cree.call_count

    def test_soi_meme_refuse_directeur_et_superutilisateur_compris(self):
        for compte in (CustomUser(pk=1, username='a', role_legacy='admin'),
                       CustomUser(pk=2, username='s', is_superuser=True)):
            with self.assertRaises(PermissionDenied) as refus:
                self._accorder(compte, CustomUser(pk=compte.pk, username=compte.username))
            self.assertEqual(refus.exception.detail['code'], 'acces_urgence_soi_meme')
            self.assertIn('demandez à un autre', str(refus.exception.detail['detail']))
            self.assertEqual(self.octrois, 0)

    def test_un_autre_ou_le_systeme_passe(self):
        for par in (CustomUser(pk=1, username='a'), None):
            self._accorder(CustomUser(pk=9, username='z'), par)
            self.assertEqual(self.octrois, 1)


class BreakGlassServiceTests(TestCase):
    def setUp(self):
        from testkit.factories import CompanyFactory
        self.company = CompanyFactory()
        self.target = UserFactory(company=self.company, username='ops')

    def test_un_ancien_compte_sans_role_recoit_vraiment_l_acces(self):
        """REP-3 — sans rôle, son ancien palier n'ouvre rien : l'accès d'urgence
        lui donne le rôle, et sa fin le ramène au plus petit."""
        CustomUser.objects.filter(pk=self.target.pk).update(role=None, role_legacy='admin')
        self.target.refresh_from_db()
        with mock.patch('authentication.permissions.SANS_ROLE_REFUSE', True):
            octroi = grant_break_glass(
                target=self.target, motif='panne', duree_minutes=30, accorde_par=None)
            self.target.refresh_from_db()
            self.assertEqual(self.target.role.nom, 'Administrateur')
            BreakGlassGrant.objects.filter(pk=octroi.pk).update(
                active_jusqu_a=timezone.now() - timedelta(minutes=1))
            revoke_expired()
        self.target.refresh_from_db()
        self.assertEqual(self.target.role.nom, 'Utilisateur')

    def test_grant_elevates_and_audits(self):
        before = AuditLog.objects.filter(
            action=AuditLog.Action.SECURITY_ALERT).count()
        grant = grant_break_glass(
            target=self.target, motif='incident prod', duree_minutes=30,
            accorde_par=None)
        self.target.refresh_from_db()
        self.assertEqual(self.target.role_legacy, CustomUser.ROLE_ADMIN)
        self.assertTrue(grant.est_actif)
        self.assertTrue(is_break_glass_active(self.target))
        self.assertGreater(
            AuditLog.objects.filter(
                action=AuditLog.Action.SECURITY_ALERT).count(), before)

    def test_bypasses_enforce_sso(self):
        IdentityProvider.objects.create(
            company=self.company, protocol='saml', nom='Okta',
            actif=True, enforce_sso=True)
        # Sans break-glass, le login local est bloqué.
        self.assertTrue(local_password_login_blocked(self.target))
        grant_break_glass(
            target=self.target, motif='urgence', duree_minutes=30,
            accorde_par=None)
        self.target.refresh_from_db()
        # Avec break-glass actif, le login local redevient permis.
        self.assertFalse(local_password_login_blocked(self.target))

    def test_expired_grant_auto_revoked_restores_role(self):
        self.target.role_legacy = CustomUser.ROLE_NORMAL
        self.target.save()
        grant = grant_break_glass(
            target=self.target, motif='x', duree_minutes=30, accorde_par=None)
        BreakGlassGrant.objects.filter(pk=grant.pk).update(
            active_jusqu_a=timezone.now() - timedelta(minutes=1))
        n = revoke_expired()
        self.assertEqual(n, 1)
        self.target.refresh_from_db()
        self.assertEqual(self.target.role_legacy, CustomUser.ROLE_NORMAL)
        grant.refresh_from_db()
        self.assertIsNotNone(grant.revoque_le)
        self.assertFalse(is_break_glass_active(self.target))

    def test_un_octroi_en_echec_n_arrete_pas_les_autres(self):
        """ACEL16 — un octroi qui lève n'empêche pas la révocation du suivant."""
        from apps.identity import breakglass
        autre = UserFactory(company=self.company, username='ops2')
        grants = [grant_break_glass(target=cible, motif='x', duree_minutes=30, accorde_par=None)
                  for cible in (self.target, autre)]
        BreakGlassGrant.objects.filter(pk__in=[g.pk for g in grants]).update(
            active_jusqu_a=timezone.now() - timedelta(minutes=1))
        reel = breakglass.revoke_break_glass

        def _revoke(grant):
            if grant.pk == grants[0].pk:
                raise RuntimeError('révocation impossible')
            return reel(grant)

        with mock.patch.object(breakglass, 'revoke_break_glass', side_effect=_revoke):
            n = revoke_expired()
        self.assertEqual(n, 1)
        grants[1].refresh_from_db()
        self.assertIsNotNone(grants[1].revoque_le)
        autre.refresh_from_db()
        self.assertFalse(is_break_glass_active(autre))


class BreakGlassEndpointTests(TenantAPITestCase):
    URL = '/api/django/identity/break-glass/'

    def _admin_with_mfa(self):
        admin = UserFactory(
            company=self.company, username='director',
            role_legacy=CustomUser.ROLE_ADMIN)
        admin.totp_enabled = True
        admin.save()
        return admin

    def test_motif_required(self):
        admin = self._admin_with_mfa()
        target = UserFactory(company=self.company, username='t')
        r = self.client_as(user=admin).post(
            self.URL, {'user_id': target.id, 'motif': ''}, format='json')
        self.assertEqual(r.status_code, 400)

    def test_mfa_required(self):
        # Directeur SANS 2FA → 403.
        admin = UserFactory(
            company=self.company, username='nomfa',
            role_legacy=CustomUser.ROLE_ADMIN)
        target = UserFactory(company=self.company, username='t2')
        r = self.client_as(user=admin).post(
            self.URL, {'user_id': target.id, 'motif': 'urgence'},
            format='json')
        self.assertEqual(r.status_code, 403)
        # Dit où l'activer, sans terme anglais.
        self.assertIn('« Mon compte »', r.json()['detail'])

    def test_grant_success(self):
        admin = self._admin_with_mfa()
        target = UserFactory(company=self.company, username='t3')
        r = self.client_as(user=admin).post(
            self.URL, {'user_id': target.id, 'motif': 'urgence',
                       'duree_minutes': 30}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        target.refresh_from_db()
        self.assertEqual(target.role_legacy, CustomUser.ROLE_ADMIN)

    def test_la_liste_se_lit_en_entier_page_par_page(self):
        """Au-delà de 100, les plus anciens accès n'étaient plus lisibles."""
        admin = self._admin_with_mfa()
        for n in range(3):
            BreakGlassGrant.objects.create(
                company=self.company, user=admin, motif=f'panne {n}',
                active_jusqu_a=timezone.now(), revoque_le=timezone.now())
        pages = [self.client_as(user=admin).get(
            self.URL, {'page': n, 'page_size': 2}).json() for n in (1, 2)]
        self.assertEqual(
            [g['motif'] for p in pages for g in p['results']], ['panne 2', 'panne 1', 'panne 0'])
        self.assertEqual((pages[0]['count'], pages[1]['next']), (3, None))

    def test_soi_meme_403_et_rien_n_est_eleve(self):
        admin = self._admin_with_mfa()
        r = self.client_as(user=admin).post(
            self.URL, {'user_id': admin.id, 'motif': 'panne'}, format='json')
        self.assertEqual(r.status_code, 403, r.content)
        self.assertEqual(r.json()['code'], 'acces_urgence_soi_meme')
        self.assertFalse(BreakGlassGrant.objects.filter(user=admin).exists())

    def test_enf11_corps_mal_forme_400_pas_500(self):
        """ENF11 — motif liste / durée hors bornes / corps non objet = 400."""
        admin = self._admin_with_mfa()
        target = UserFactory(company=self.company, username='t4')
        api = self.client_as(user=admin)
        for corps in ({'user_id': target.id, 'motif': [None, None]},
                      {'user_id': target.id, 'motif': 'x', 'duree_minutes': 0},
                      {'user_id': 'abc', 'motif': 'x'}, [1]):
            r = api.post(self.URL, corps, format='json')
            self.assertEqual(r.status_code, 400, (corps, r.content))

    def test_non_admin_forbidden(self):
        r = self.client_as().get(self.URL)
        self.assertEqual(r.status_code, 403)

    def test_cannot_grant_cross_tenant(self):
        admin = self._admin_with_mfa()
        foreign = UserFactory(company=self.other_company, username='foreign')
        r = self.client_as(user=admin).post(
            self.URL, {'user_id': foreign.id, 'motif': 'urgence'},
            format='json')
        self.assertEqual(r.status_code, 400)


class AccesUrgenceBorneTests(TestCase):
    """L'accès d'urgence finit à l'heure, et rien de ce qu'il a permis ne lui survit."""

    def setUp(self):
        from rest_framework.test import APIClient
        from rest_framework_simplejwt.tokens import AccessToken

        from authentication.views import _create_system_roles
        from testkit.factories import CompanyFactory
        self.company = CompanyFactory()
        self.roles = _create_system_roles(self.company)
        self.cible = UserFactory(company=self.company, role=self.roles['Commercial'], role_legacy='normal')
        self.complice = UserFactory(company=self.company, role=self.roles['Commercial'], role_legacy='normal')
        self.octroi = grant_break_glass(
            target=self.cible, motif='panne', duree_minutes=30, accorde_par=None)
        self.api = APIClient()
        self.api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.cible)}')

    def test_fin_appliquee_a_la_premiere_requete(self):
        self.assertEqual(self.api.get('/api/django/users/').status_code, 200)
        BreakGlassGrant.objects.update(active_jusqu_a=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.api.get('/api/django/users/').status_code, 403)
        self.cible.refresh_from_db()
        self.octroi.refresh_from_db()
        self.assertEqual(self.cible.role, self.roles['Commercial'])
        self.assertIsNotNone(self.octroi.revoque_le)
        self.assertEqual(revoke_expired(), 0)  # une seule fois

    def _arreter(self, acteur, octroi=None):
        from rest_framework.test import APIClient
        api = APIClient()
        api.force_authenticate(acteur)
        return api.post(
            f'/api/django/identity/break-glass/{(octroi or self.octroi).pk}/arreter/')

    def test_arrete_avant_l_heure(self):
        """Décision du 02/01/2027 — l'effet vaut dès la requête suivante, et
        l'historique dit qui l'a arrêté ; une seule fois."""
        from apps.parametres.models import SettingsAuditLog
        chef = UserFactory(company=self.company, role=self.roles['Directeur'],
                           role_legacy='admin', totp_enabled=True)
        self.assertEqual(self.api.get('/api/django/users/').status_code, 200)
        r = self._arreter(chef)
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(self.api.get('/api/django/users/').status_code, 403)
        self.cible.refresh_from_db()
        self.assertEqual((self.cible.role, self.cible.role_legacy), (self.roles['Commercial'], 'normal'))
        ligne = SettingsAuditLog.objects.get(
            field=f'user:{self.cible.username}:acces_urgence', field_label="Accès d'urgence terminé")
        self.assertEqual((ligne.user, ligne.new_value), (chef, "arrêté avant l'heure"))
        r = self._arreter(chef)
        self.assertEqual((r.status_code, r.json()['code']), (409, 'acces_urgence_termine'))

    def test_arreter_memes_gardes_que_donner(self):
        from testkit.factories import CompanyFactory
        sans_code = UserFactory(company=self.company, role=self.roles['Directeur'], role_legacy='admin')
        ailleurs = UserFactory(company=CompanyFactory(), role_legacy='admin', totp_enabled=True)
        for acteur, attendu in ((self.complice, 403), (sans_code, 403), (ailleurs, 404)):
            self.assertEqual(self._arreter(acteur).status_code, attendu, acteur.username)
        self.octroi.refresh_from_db()
        self.assertIsNone(self.octroi.revoque_le)

    def test_fin_impossible_a_appliquer_ferme_la_porte(self):
        BreakGlassGrant.objects.update(active_jusqu_a=timezone.now() - timedelta(seconds=1))
        with mock.patch('apps.identity.breakglass.revoke_break_glass', side_effect=RuntimeError):
            self.assertEqual(self.api.get('/api/django/users/').status_code, 401)

    def test_rien_ne_survit_a_l_acces(self):
        admin = self.roles['Administrateur']
        essais = (
            ('post', 'roles/', {'nom': 'Copie', 'permissions': admin.permissions}),
            ('patch', f'users/{self.cible.pk}/', {'role': admin.pk}),
            ('patch', f'users/{self.complice.pk}/', {'role': admin.pk}),
            ('post', 'users/', {'username': 'neuf', 'password': 'Sup3rSecret!49', 'role': admin.pk}),
            ('post', 'register/', {'username': 'neuf', 'password': 'Sup3rSecret!49', 'role': admin.pk}),
            ('post', 'users/inviter/', {'email': 'neuf@exemple.ma', 'role': admin.pk}),
            ('post', 'roles/postes/', {'intitule': 'Chef', 'role': admin.pk}),
            ('post', 'publicapi/keys/', {'label': 'k', 'scopes': ['read:leads']}),
        )
        for methode, chemin, corps in essais:
            with self.subTest(chemin=chemin, corps=corps):
                r = getattr(self.api, methode)(f'/api/django/{chemin}', corps, format='json')
                if (chemin, corps) == (f'users/{self.cible.pk}/', {'role': admin.pk}):
                    self.assertEqual(r.status_code, 200)  # rôle déjà porté : rien ne change
                    continue
                self.assertEqual(r.status_code, 403, r.content)
        self.assertFalse(CustomUser.objects.filter(username='neuf').exists())
        # Réparer reste possible : un rôle qui ne dépasse pas le sien d'avant.
        r = self.api.patch(f'/api/django/users/{self.complice.pk}/',
                           {'role': self.roles['Commercial'].pk}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(self.api.get('/api/django/publicapi/keys/').status_code, 200)
        BreakGlassGrant.objects.update(active_jusqu_a=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.api.get('/api/django/users/').status_code, 403)

    def test_un_directeur_depanne_garde_ses_gestes(self):
        """Il avait déjà ces droits : rien ne lui est refusé pendant l'accès."""
        from apps.identity.selectors import permissions_avant_urgence
        chef = UserFactory(company=self.company, role=self.roles['Directeur'], role_legacy='admin')
        grant_break_glass(target=chef, motif='panne', duree_minutes=30, accorde_par=None)
        self.assertIsNone(permissions_avant_urgence(chef))
        self.assertIsNone(permissions_avant_urgence(self.complice))
        self.assertEqual(permissions_avant_urgence(self.cible), self.roles['Commercial'].permissions)
