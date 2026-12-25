"""D-CHL5-73 — un Administrateur n'obtient plus les pouvoirs du Directeur en
réinitialisant son mot de passe (Reda, 25/12/2026)."""
from datetime import timedelta
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied
from rest_framework.test import APIClient

from apps.identity.models import BreakGlassGrant
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    ADMIN_PERMISSIONS, COMMERCIAL_PERMISSIONS, DIRECTEUR_PERMISSIONS)
from authentication import services
from authentication.models import Company

User = get_user_model()
ANCIEN, NOUVEAU = 'Ancien-mdp-123!', 'Nouveau-mdp-456!'


class RegleSansBaseTests(SimpleTestCase):
    def setUp(self):
        societe = Company(pk=1, nom='A')

        def compte(pk, codes, **kw):
            role = Role(pk=pk, nom=str(pk), company=societe, permissions=list(codes)) if codes else None
            return User(pk=pk, username=str(pk), company=societe, role=role, **kw)
        self.directeur = compte(1, DIRECTEUR_PERMISSIONS)
        self.second = compte(2, DIRECTEUR_PERMISSIONS)
        self.admin = compte(3, ADMIN_PERMISSIONS)
        self.commercial = compte(4, COMMERCIAL_PERMISSIONS)
        self.proprietaire = compte(5, None, role_legacy='admin')

    def _reinitialiser(self, acteur, cible, suspendu=False):
        """Le mot de passe vide s'arrête à la politique : rien n'est écrit."""
        with mock.patch('apps.identity.selectors.retrouvera_role_directeur', return_value=suspendu, create=True), \
                mock.patch('authentication.password_policy.validate_new_password', return_value=['politique']):
            return services.reinitialiser_mot_de_passe(acteur, cible, '')

    def test_refus_d_un_administrateur(self):
        for cible in (self.directeur, self.proprietaire):
            with self.assertRaises(PermissionDenied) as refus:
                self._reinitialiser(self.admin, cible)
            self.assertEqual(refus.exception.detail['code'], 'role_directeur')
            self.assertIn('demandez à un autre Directeur', str(refus.exception.detail['detail']))

    def test_directeur_suspendu_par_un_acces_d_urgence(self):
        with self.assertRaises(PermissionDenied):
            self._reinitialiser(self.admin, self.commercial, suspendu=True)

    def test_les_autres_gestes_restent(self):
        for acteur, cible in ((self.directeur, self.second), (self.proprietaire, self.directeur),
                              (self.directeur, self.admin), (self.admin, self.commercial),
                              (self.admin, self.admin)):
            self.assertEqual(self._reinitialiser(acteur, cible), ['politique'])


class RouteTests(TestCase):
    def setUp(self):
        self.societe = Company.objects.create(nom='Mdp dir', slug='mdp-directeur')

        def compte(nom, codes):
            role = Role.objects.create(company=self.societe, nom=nom, permissions=list(codes), est_systeme=True)
            return User.objects.create_user(username=f'mdp_{nom}', password=ANCIEN, role=role, company=self.societe)
        self.directeur = compte('Directeur', DIRECTEUR_PERMISSIONS)
        self.admin = compte('Administrateur', ADMIN_PERMISSIONS)
        self.commercial = compte('Commercial', COMMERCIAL_PERMISSIONS)

    def _reinitialiser(self, acteur, cible):
        api = APIClient()
        api.force_authenticate(acteur)
        return api.post(f'/api/django/users/{cible.pk}/reinitialiser-mot-de-passe/',
                        {'password': NOUVEAU}, format='json')

    def test_administrateur_refuse_sur_un_directeur(self):
        reponse = self._reinitialiser(self.admin, self.directeur)
        self.assertEqual(reponse.status_code, 403, reponse.data)
        self.assertEqual(reponse.data['code'], 'role_directeur')
        self.directeur.refresh_from_db()
        self.assertTrue(self.directeur.check_password(ANCIEN))
        self.assertEqual(self._reinitialiser(self.admin, self.commercial).status_code, 200)

    def test_directeur_retrograde_pendant_un_acces_d_urgence(self):
        role_utilisateur = Role.objects.create(company=self.societe, nom='Utilisateur', permissions=[])
        octroi = BreakGlassGrant.objects.create(
            company=self.societe, user=self.directeur, motif='x',
            role_id_avant=str(self.directeur.role_id),
            active_jusqu_a=timezone.now() - timedelta(minutes=1))
        User.objects.filter(pk=self.directeur.pk).update(role=role_utilisateur)
        self.directeur.refresh_from_db()
        self.assertEqual(self._reinitialiser(self.admin, self.directeur).status_code, 403)
        octroi.revoque_le = timezone.now()
        octroi.save(update_fields=['revoque_le'])
        self.assertEqual(self._reinitialiser(self.admin, self.directeur).status_code, 200)
