"""D-CHL5-71 — le rôle « Directeur » ne se donne que par un Directeur.

Reda, 25/12/2026 : un Administrateur ne donne ce rôle ni à un collègue ni à
lui-même, par aucun chemin (compte, inscription, fonction, annuaire externe)."""
from types import SimpleNamespace

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.exceptions import PermissionDenied
from rest_framework.test import APIClient

from apps.roles.models import Poste, Role
from apps.roles.permissions_registre import (
    ADMIN_PERMISSIONS, COMMERCIAL_PERMISSIONS, DIRECTEUR_PERMISSIONS)
from authentication.models import Company
from core import passe_outre

User = get_user_model()
MDP = 'Tr3s-Solide-Mdp-2026!'


class ReglePureTests(SimpleTestCase):
    def setUp(self):
        self.societe = Company(pk=1, nom='A')
        self.r_dir, self.r_adm, self.r_com = (
            Role(pk=pk, nom=nom, company=self.societe, permissions=list(codes))
            for pk, nom, codes in ((1, 'Directeur', DIRECTEUR_PERMISSIONS),
                                   (2, 'Administrateur', ADMIN_PERMISSIONS),
                                   (3, 'Commercial', COMMERCIAL_PERMISSIONS)))
        self.directeur = User(pk=1, username='d', company=self.societe, role=self.r_dir)
        self.admin = User(pk=2, username='a', company=self.societe, role=self.r_adm)

    def test_qui_peut_donner_quoi(self):
        refuse = passe_outre.attribution_refusee
        self.assertTrue(refuse(self.admin, self.r_dir))
        self.assertTrue(refuse(None, self.r_dir))
        self.assertFalse(refuse(self.directeur, self.r_dir))
        self.assertFalse(refuse(self.admin, self.r_adm))
        self.assertFalse(refuse(self.admin, None))
        # Le rôle déjà porté est renvoyé tel quel par l'écran : rien n'est donné.
        self.assertFalse(refuse(self.admin, self.r_dir, self.r_dir.pk))

    def test_un_role_personnalise_qui_porte_le_droit_compte_aussi(self):
        copie = Role(pk=9, nom='Associé', permissions=[passe_outre.CODE_DROIT])
        self.assertTrue(passe_outre.attribution_refusee(self.admin, copie))

    def _serialiseur(self, classe, acteur, instance=None):
        return classe(instance=instance, context={'request': SimpleNamespace(user=acteur)})

    def test_fiche_du_compte(self):
        from authentication.serializers import UserSerializer
        for cible in (None, self.admin):
            with self.assertRaises(PermissionDenied) as refus:
                self._serialiseur(UserSerializer, self.admin, cible).validate_role(self.r_dir)
            self.assertEqual(refus.exception.detail['code'], 'role_directeur')
        self.assertIs(self._serialiseur(
            UserSerializer, self.directeur).validate_role(self.r_dir), self.r_dir)
        self.assertIs(self._serialiseur(
            UserSerializer, self.admin, self.directeur).validate_role(self.r_dir), self.r_dir)

    def test_inscription_d_un_collegue(self):
        from authentication.serializers import RegisterSerializer
        ecran = RegisterSerializer(context={
            'request': SimpleNamespace(user=self.admin), 'role': self.r_dir})
        with self.assertRaises(PermissionDenied):
            ecran.validate({'username': 'n', 'password': MDP})

    def test_role_par_defaut_d_une_fonction(self):
        from apps.roles.serializers_organisation import PosteSerializer
        with self.assertRaises(PermissionDenied):
            self._serialiseur(PosteSerializer, self.admin).validate({'role': self.r_dir})
        deja = Poste(pk=1, intitule='Direction', role=self.r_dir)
        self._serialiseur(PosteSerializer, self.admin, deja).validate({'role': self.r_dir})
        self._serialiseur(PosteSerializer, self.directeur).validate({'role': self.r_dir})


class RoutesTests(TestCase):
    def setUp(self):
        self.societe = Company.objects.create(nom='Attribution', slug='attribution-dir')
        self.r_dir, self.r_adm, self.r_com = (
            Role.objects.create(company=self.societe, nom=nom, est_systeme=True,
                                permissions=list(codes))
            for nom, codes in (('Directeur', DIRECTEUR_PERMISSIONS),
                               ('Administrateur', ADMIN_PERMISSIONS),
                               ('Commercial', COMMERCIAL_PERMISSIONS)))
        self.directeur = self._compte('attr_dir', self.r_dir, 'admin')
        self.admin = self._compte('attr_adm', self.r_adm, 'admin')
        self.cible = self._compte('attr_cible', self.r_com, 'normal')

    def _compte(self, nom, role, palier, **champs):
        return User.objects.create_user(
            username=nom, password=MDP, company=self.societe, role=role,
            role_legacy=palier, **champs)

    def _api(self, compte):
        api = APIClient()
        api.force_authenticate(compte)
        return api

    def _refus(self, reponse):
        self.assertEqual(reponse.status_code, 403, reponse.content)
        self.assertEqual(reponse.json()['code'], 'role_directeur')
        self.assertEqual(reponse.json()['detail'], passe_outre.REFUS_ATTRIBUTION)

    def test_administrateur_refuse_partout(self):
        api = self._api(self.admin)
        for compte in (self.cible, self.admin):
            avant = compte.role_id
            self._refus(api.patch(f'/api/django/users/{compte.pk}/',
                                  {'role': self.r_dir.pk}, format='json'))
            compte.refresh_from_db()
            self.assertEqual(compte.role_id, avant)
        for route in ('users', 'register'):
            self._refus(api.post(f'/api/django/{route}/', {
                'username': f'attr_{route}', 'password': MDP, 'email': f'{route}@example.com',
                'role': self.r_dir.pk}, format='json'))
            self.assertFalse(User.objects.filter(username=f'attr_{route}').exists())

    def test_administrateur_refuse_par_une_fonction(self):
        api = self._api(self.admin)
        poste = Poste.objects.create(company=self.societe, intitule='Vente', role=self.r_com)
        User.objects.filter(pk=self.cible.pk).update(fonction=poste)
        self._refus(api.patch(f'/api/django/roles/postes/{poste.pk}/',
                              {'role': self.r_dir.pk}, format='json'))
        self.cible.refresh_from_db()
        self.assertEqual(self.cible.role_id, self.r_com.pk)
        direction = Poste.objects.create(
            company=self.societe, intitule='Direction', role=self.r_dir)
        self._refus(api.patch(f'/api/django/users/{self.cible.pk}/',
                              {'fonction': direction.pk}, format='json'))

    def test_annuaire_externe_refuse(self):
        from apps.roles.services import apply_role_to_user
        self.assertFalse(apply_role_to_user(self.cible, self.r_dir.pk))
        self.cible.refresh_from_db()
        self.assertEqual(self.cible.role_id, self.r_com.pk)

    def test_ce_qui_reste_permis(self):
        r = self._api(self.directeur).patch(
            f'/api/django/users/{self.cible.pk}/', {'role': self.r_dir.pk}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        # L'écran renvoie toujours le rôle : corriger un autre champ passe.
        r = self._api(self.admin).patch(
            f'/api/django/users/{self.cible.pk}/',
            {'role': self.r_dir.pk, 'first_name': 'Exemple'}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        autre = self._compte('attr_autre', self.r_com, 'normal')
        r = self._api(self.admin).patch(
            f'/api/django/users/{autre.pk}/', {'role': self.r_adm.pk}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
