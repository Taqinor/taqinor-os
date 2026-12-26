"""D-CHL5-77 / D-CHL5-78 (Reda, 26/12/2026) — l'accès d'urgence donne les droits
d'Administrateur, et le rôle « Directeur » ne se retire que par un Directeur,
jamais au dernier."""
from datetime import timedelta
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied
from rest_framework.test import APIClient

from apps.identity.breakglass import grant_break_glass, revoke_expired
from apps.identity.models import BreakGlassGrant
from apps.roles import services as roles_services
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    ADMIN_PERMISSIONS, COMMERCIAL_PERMISSIONS, DIRECTEUR_PERMISSIONS)
from authentication import role_tiers
from authentication.models import Company
from core.passe_outre import est_directeur

User = get_user_model()


class RetraitSansBaseTests(SimpleTestCase):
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


class RouteTests(TestCase):
    def setUp(self):
        self.societe = Company.objects.create(nom='Retrait dir', slug='retrait-directeur')
        self.roles = {nom: Role.objects.create(
            company=self.societe, nom=nom, permissions=list(codes), est_systeme=True)
            for nom, codes in (('Directeur', DIRECTEUR_PERMISSIONS), ('Administrateur', ADMIN_PERMISSIONS),
                               ('Commercial', COMMERCIAL_PERMISSIONS))}
        self.directeur = self._compte('dir', 'Directeur')
        self.admin = self._compte('adm', 'Administrateur')

    def _compte(self, nom, role):
        return User.objects.create_user(username=f'retrait_{nom}', password='Mdp-initial-123!',
                                        role=self.roles[role], company=self.societe)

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
        self.assertEqual(self._role(self.directeur, self.directeur, 'Administrateur').status_code, 403)
        second = self._compte('dir2', 'Directeur')
        self.assertEqual(self._role(second, self.directeur, 'Administrateur').status_code, 200)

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
