"""NTSEC5 — Tests du provisioning SCIM 2.0 Users.

Garanties : jeton requis (401), scope société strict (slug≠société → 404),
création scopée société, désactivation (DELETE/active=false) qui révoque les
sessions, jamais d'accès cross-tenant.
"""
from datetime import timedelta

from django.test import TestCase
from django.utils import timezone

from rest_framework.test import APIClient

from authentication.models import CustomUser, UserSession
from testkit.factories import CompanyFactory, UserFactory

from apps.identity.models import ScimToken


class ScimUsersTests(TestCase):
    def setUp(self):
        self.company = CompanyFactory()
        self.other = CompanyFactory()
        self.token_obj, self.raw = ScimToken.issue(
            company=self.company, label='okta')
        self.slug = self.company.slug
        self.base = f'/api/django/identity/scim/v2/{self.slug}/Users'

    def _client(self, raw=None):
        c = APIClient()
        c.credentials(HTTP_AUTHORIZATION=f'Bearer {raw or self.raw}')
        return c

    def test_no_token_rejected(self):
        r = APIClient().get(self.base)
        self.assertEqual(r.status_code, 401)

    def test_invalid_token_rejected(self):
        r = self._client(raw='wrong').get(self.base)
        self.assertEqual(r.status_code, 401)

    def test_inactive_token_rejected(self):
        self.token_obj.actif = False
        self.token_obj.save()
        r = self._client().get(self.base)
        self.assertEqual(r.status_code, 401)

    def test_societe_suspendue_refusee_puis_servie_a_la_reouverture(self):
        for statut, actif, attendu in (('suspendu', False, 403), ('actif', True, 200)):
            self.company.statut, self.company.actif = statut, actif
            self.company.save()
            with self.subTest(statut=statut):
                self.assertEqual(self._client().get(self.base).status_code, attendu)

    def test_slug_mismatch_is_404(self):
        base = f'/api/django/identity/scim/v2/{self.other.slug}/Users'
        r = self._client().get(base)
        self.assertEqual(r.status_code, 404)

    def test_identifiant_d_une_autre_societe_409_pas_500(self):
        UserFactory(company=self.other, username='Voisin')
        moi = UserFactory(company=self.company, username='moi')
        for nom in ('Voisin', 'voisin'):
            r = self._client().post(self.base, {'userName': nom}, format='json')
            self.assertEqual(r.status_code, 409, r.content)
            r = self._client().put(f'{self.base}/{moi.pk}', {'userName': nom}, format='json')
            self.assertEqual(r.status_code, 409, r.content)

    def test_create_user_scoped_to_token_company(self):
        r = self._client().post(self.base, {
            'userName': 'jdoe',
            'emails': [{'value': 'jdoe@corp.com', 'primary': True}],
            'name': {'givenName': 'John', 'familyName': 'Doe'},
            'active': True,
        }, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        u = CustomUser.objects.get(username='jdoe')
        self.assertEqual(u.company_id, self.company.id)
        self.assertTrue(u.is_active)
        self.assertFalse(u.has_usable_password())
        self.assertEqual(r.json()['userName'], 'jdoe')

    def test_l_annuaire_ne_change_pas_l_adresse_d_un_directeur(self):
        """D-CHL5-73 — 403 et rien n'est écrit, pas même le nom envoyé avec."""
        cible = UserFactory(company=self.company, username='dir73', email='dir73@corp.com',
                            role_legacy=CustomUser.ROLE_ADMIN)
        corps = {'emails': [{'value': 'pirate@corp.com', 'primary': True}],
                 'name': {'givenName': 'Autre', 'familyName': 'Nom'}}
        r = self._client().patch(f'{self.base}/{cible.pk}', corps, format='json')
        self.assertEqual(r.status_code, 403, r.content)
        cible.refresh_from_db()
        self.assertEqual(cible.email, 'dir73@corp.com')
        self.assertNotEqual(cible.first_name, 'Autre')

    def _sorties(self, cible):
        """Les trois voies SCIM qui désactivent un compte."""
        url, client = f'{self.base}/{cible.pk}', self._client()
        corps = {'active': False, 'name': {'givenName': 'Autre', 'familyName': 'Nom'}}
        return (('patch', lambda: client.patch(url, corps, format='json')),
                ('put', lambda: client.put(url, corps, format='json')),
                ('delete', lambda: client.delete(url)))

    def test_l_annuaire_ne_desactive_jamais_le_dernier_directeur(self):
        """D-CHL5-95 — 409, rien n'est écrit et la session reste ; un Directeur
        déjà inactif, celui d'une autre société, celui dont l'accès est terminé ou
        va finir et un compte client ne comptent pas."""
        UserFactory(company=self.company, role_legacy=CustomUser.ROLE_ADMIN, is_active=False)
        UserFactory(company=self.other, role_legacy=CustomUser.ROLE_ADMIN)
        hier, demain = (timezone.localdate() + timedelta(days=j) for j in (-1, 1))
        for reste in ({'acces_jusquau': hier}, {'acces_jusquau': demain},
                      {'portee': CustomUser.PORTEE_PORTAIL_CLIENT}):
            UserFactory(company=self.company, role_legacy=CustomUser.ROLE_ADMIN, **reste)
        for champs in ({'role_legacy': CustomUser.ROLE_ADMIN}, {'is_superuser': True}):
            cible = UserFactory(company=self.company, **champs)
            session = UserSession.objects.create(
                company=self.company, user=cible, jti=f'jti-{cible.pk}', revoked=False)
            for voie, sortir in self._sorties(cible):
                with self.subTest(voie=voie, champs=champs):
                    r = sortir()
                    self.assertEqual(r.status_code, 409, r.content)
                    self.assertEqual(r['Content-Type'], 'application/scim+json')
                    self.assertEqual(r.json()['status'], '409')
                    self.assertIn('dernier Directeur', r.json()['detail'])
                    cible.refresh_from_db()
                    session.refresh_from_db()
                    self.assertTrue(cible.is_active)
                    self.assertNotEqual(cible.first_name, 'Autre')
                    self.assertFalse(session.revoked)
            CustomUser.objects.filter(pk=cible.pk).update(is_active=False)

    def test_l_annuaire_desactive_un_directeur_s_il_en_reste_un(self):
        """D-CHL5-95 — un Directeur parti de l'entreprise perd son accès."""
        UserFactory(company=self.company, role_legacy=CustomUser.ROLE_ADMIN)
        for rang in range(3):
            cible = UserFactory(company=self.company, role_legacy=CustomUser.ROLE_ADMIN)
            voie, sortir = self._sorties(cible)[rang]
            with self.subTest(voie=voie):
                r = sortir()
                self.assertEqual(r.status_code, 204 if voie == 'delete' else 200, r.content)
                cible.refresh_from_db()
                self.assertFalse(cible.is_active)

    def test_compte_scim_recoit_le_role_utilisateur_sans_prix_achat(self):
        """APFS47 (C-APFS-044) — SCIM puis retrait de rôle posent le rôle
        « Utilisateur » de la société (jamais « aucun rôle ») : ni prix
        d'achat ni marge servis sur ``stock/produits/``."""
        from decimal import Decimal
        from apps.roles.models import Role
        from apps.roles.permissions_registre import COMMERCIAL_PERMISSIONS
        from apps.roles.services import remove_role_from_user
        from apps.stock.models import Produit
        Produit.objects.create(company=self.company, nom='Onduleur APFS47', sku='APFS47',
                               prix_achat=Decimal('500.00'), prix_vente=Decimal('900.00'))
        r = self._client().post(self.base, {'userName': 'scim47', 'active': True}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        commercial = UserFactory(company=self.company, username='com47', role=Role.objects.create(
            company=self.company, nom='Commercial', permissions=list(COMMERCIAL_PERMISSIONS)))
        self.assertTrue(remove_role_from_user(commercial, commercial.role_id))
        for user in (CustomUser.objects.get(username='scim47'), CustomUser.objects.get(pk=commercial.pk)):
            with self.subTest(user=user.username):
                self.assertEqual((user.role.nom, user.role.company_id), ('Utilisateur', self.company.id))
                api = APIClient()
                api.force_authenticate(user)
                resp = api.get('/api/django/stock/produits/')
                self.assertEqual(resp.status_code, 200, resp.content)
                rows = resp.data['results'] if isinstance(resp.data, dict) else resp.data
                ligne = next(p for p in rows if p['sku'] == 'APFS47')
                self.assertNotIn('prix_achat', ligne)
                self.assertNotIn('marge_pct', ligne)
        self.assertEqual(Role.objects.filter(company=self.company, nom='Utilisateur').count(), 1)

    def test_list_only_shows_own_company(self):
        UserFactory(company=self.company, username='mine')
        UserFactory(company=self.other, username='theirs')
        r = self._client().get(self.base)
        self.assertEqual(r.status_code, 200)
        names = {res['userName'] for res in r.json()['Resources']}
        self.assertIn('mine', names)
        self.assertNotIn('theirs', names)

    def test_filter_by_username(self):
        UserFactory(company=self.company, username='alpha')
        UserFactory(company=self.company, username='beta')
        r = self._client().get(self.base + '?filter=userName eq "alpha"')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()['totalResults'], 1)

    def test_delete_deactivates_and_revokes_sessions(self):
        u = UserFactory(company=self.company, username='togo')
        UserSession.objects.create(
            company=self.company, user=u, jti='abc', revoked=False)
        r = self._client().delete(f'{self.base}/{u.pk}')
        self.assertEqual(r.status_code, 204)
        u.refresh_from_db()
        self.assertFalse(u.is_active)
        self.assertFalse(
            UserSession.objects.filter(user=u, revoked=False).exists())

    def test_cannot_touch_other_company_user(self):
        theirs = UserFactory(company=self.other, username='theirs2')
        r = self._client().get(f'{self.base}/{theirs.pk}')
        self.assertEqual(r.status_code, 404)

    def test_patch_active_false_revokes(self):
        u = UserFactory(company=self.company, username='patchme')
        UserSession.objects.create(
            company=self.company, user=u, jti='xyz', revoked=False)
        r = self._client().patch(
            f'{self.base}/{u.pk}', {'active': False}, format='json')
        self.assertEqual(r.status_code, 200)
        u.refresh_from_db()
        self.assertFalse(u.is_active)
        self.assertFalse(
            UserSession.objects.filter(user=u, revoked=False).exists())

    def test_patch_standard_coupe_le_compte(self):
        """La désactivation telle que les annuaires l'envoient (``Operations``)."""
        formes = (
            [{'op': 'replace', 'path': 'active', 'value': False}],
            [{'op': 'Replace', 'path': 'active', 'value': 'False'}],
            [{'op': 'replace', 'value': {'active': False}}],
            [{'op': 'Add', 'path': 'title', 'value': 'Chef'},
             {'op': 'Replace', 'path': 'urn:ietf:params:scim:schemas:core:2.0:User:active',
              'value': [{'value': 'False'}]}],
        )
        for operations in formes:
            cible = UserFactory(company=self.company)
            session = UserSession.objects.create(
                company=self.company, user=cible, jti=f'op-{cible.pk}', revoked=False)
            with self.subTest(operations=operations):
                r = self._client().patch(
                    f'{self.base}/{cible.pk}', {'Operations': operations}, format='json')
                self.assertEqual((r.status_code, r.json()['active']), (200, False), r.content)
                cible.refresh_from_db()
                session.refresh_from_db()
                self.assertEqual((cible.is_active, session.revoked), (False, True))

    def test_active_en_texte_ou_illisible(self):
        """« false » en texte ne réactive pas ; ce qui n'a pas de sens est refusé."""
        cible = UserFactory(company=self.company)
        for valeur, attendu, actif in (
                ('False', 200, False), ('false', 200, False), ('True', 200, True),
                ('peut-être', 400, True), (None, 400, True)):
            r = self._client().patch(f'{self.base}/{cible.pk}', {'active': valeur}, format='json')
            cible.refresh_from_db()
            self.assertEqual((r.status_code, cible.is_active), (attendu, actif), valeur)
        for operations in ([], 'x', [1], [{'op': 'replace'}], [{'op': 'x', 'path': 'active', 'value': False}],
                           [{'op': 'remove', 'path': 'active'}]):
            r = self._client().patch(
                f'{self.base}/{cible.pk}', {'Operations': operations}, format='json')
            self.assertEqual(r.status_code, 400, operations)

    def test_patch_standard_nom_et_courriel(self):
        cible = UserFactory(company=self.company, first_name='Ali', last_name='Alaoui')
        r = self._client().patch(f'{self.base}/{cible.pk}', {'Operations': [
            {'op': 'replace', 'path': 'name.familyName', 'value': 'Idrissi'},
            {'op': 'replace', 'path': 'emails[type eq "work"].value', 'value': 'ali@exemple.ma'},
            {'op': 'replace', 'path': 'userName', 'value': 'ali.idrissi'}]}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        cible.refresh_from_db()
        self.assertEqual(
            (cible.first_name, cible.last_name, cible.email, cible.username, cible.is_active),
            ('Ali', 'Idrissi', 'ali@exemple.ma', 'ali.idrissi', True))

    def test_l_annuaire_ne_change_pas_l_identifiant_d_un_directeur(self):
        chef = UserFactory(company=self.company, username='chef-scim', role_legacy=CustomUser.ROLE_ADMIN)
        for corps in ({'userName': 'pirate'},
                      {'Operations': [{'op': 'replace', 'path': 'userName', 'value': 'pirate'}]}):
            r = self._client().patch(f'{self.base}/{chef.pk}', corps, format='json')
            self.assertEqual(r.status_code, 403, r.content)
            chef.refresh_from_db()
            self.assertEqual(chef.username, 'chef-scim')
