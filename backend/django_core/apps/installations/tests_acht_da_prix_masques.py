"""ACHT16 (C-ACHT-015) — estimations d'achat d'une demande d'achat masquées
sans `prix_achat_voir` (option a d'ACHT90) ; la saisie de `prix_estime`
reste acceptée.

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.installations.tests_acht_da_prix_masques"
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from apps.crm.models import Client
from apps.installations.models import (
    DemandeAchat, DemandeAchatLigne, Installation)
from apps.roles.models import Role
from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
from apps.stock.models import Fournisseur

User = get_user_model()
BASE = '/api/django/installations'


def _api(user):
    api = APIClient()
    api.credentials(
        HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class DaPrixMasquesTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='ACHT16', slug='acht16-co')
        perms = list(dict(CANONICAL_SYSTEM_ROLES)['Administrateur'])
        role_admin = Role.objects.create(
            company=self.company, nom='Administrateur', permissions=perms)
        role_resp = Role.objects.create(
            company=self.company, nom='Responsable achats',
            permissions=[p for p in perms if p != 'prix_achat_voir'])
        self.admin = User.objects.create_user(
            username='admin-acht16', password='x', company=self.company,
            role=role_admin)
        self.resp = User.objects.create_user(
            username='resp-acht16', password='x', company=self.company,
            role=role_resp)
        self.assertTrue(self.admin.can_view_buy_prices)
        self.assertFalse(self.resp.can_view_buy_prices)
        self.da = DemandeAchat.objects.create(
            company=self.company, reference='DA-ACHT16-1', objet='Test',
            created_by=self.admin)
        DemandeAchatLigne.objects.create(
            demande=self.da, designation='Onduleur', quantite=Decimal('2'),
            prix_estime=Decimal('820'))

    def test_responsable_sans_droit(self):
        api = _api(self.resp)
        r = api.get(f'{BASE}/demandes-achat/{self.da.id}/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertNotIn('montant_estime', r.data)
        for ligne in r.data['lignes']:
            self.assertNotIn('prix_estime', ligne)
            self.assertNotIn('total_estime', ligne)
        r = api.get(f'{BASE}/demandes-achat-lignes/?demande={self.da.id}')
        self.assertEqual(r.status_code, 200, r.data)
        lignes = r.data['results'] if isinstance(r.data, dict) else r.data
        self.assertTrue(lignes)
        for ligne in lignes:
            self.assertNotIn('prix_estime', ligne)
            self.assertNotIn('total_estime', ligne)

    def test_admin_voit(self):
        r = _api(self.admin).get(f'{BASE}/demandes-achat/{self.da.id}/')
        self.assertEqual(Decimal(str(r.data['montant_estime'])),
                         Decimal('1640'))
        self.assertEqual(Decimal(str(r.data['lignes'][0]['prix_estime'])),
                         Decimal('820'))

    def test_saisie_ecriture_seule(self):
        r = _api(self.resp).post(f'{BASE}/demandes-achat-lignes/', {
            'demande': self.da.id, 'designation': 'Câble',
            'quantite': '3', 'prix_estime': '50'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertNotIn('prix_estime', r.data)
        ligne = DemandeAchatLigne.objects.get(pk=r.data['id'])
        self.assertEqual(ligne.prix_estime, Decimal('50'))


class DaDuTechnicienTests(TestCase):
    """Le technicien lit ses demandes et celles de ses chantiers, sans
    fournisseur suggéré ni prix ; les achats et le magasin lisent tout."""

    def setUp(self):
        self.company = Company.objects.create(nom='DA tech', slug='da-tech')
        roles = dict(CANONICAL_SYSTEM_ROLES)
        self.users = {}
        for nom in ('Directeur', 'Magasinier', 'Technicien'):
            role = Role.objects.create(
                company=self.company, nom=nom, permissions=list(roles[nom]))
            self.users[nom] = User.objects.create_user(
                username=f'da-{nom}', password='x', company=self.company,
                role=role)
        self.tech = self.users['Technicien']
        fournisseur = Fournisseur.objects.create(
            company=self.company, nom='Grossiste')
        client = Client.objects.create(company=self.company, nom='Client')
        chantier = Installation.objects.create(
            company=self.company, client=client, reference='CH-DA-1',
            technicien_responsable=self.tech)
        self.das = {}
        for i, (cle, auteur, ch) in enumerate((
                ('mienne', self.tech, None),
                ('chantier', self.users['Directeur'], chantier),
                ('autre', self.users['Directeur'], None))):
            da = DemandeAchat.objects.create(
                company=self.company, reference=f'DA-T-{i}', objet=cle,
                created_by=auteur, chantier=ch,
                fournisseur_suggere=fournisseur)
            DemandeAchatLigne.objects.create(
                demande=da, designation=cle, quantite=Decimal('1'),
                prix_estime=Decimal('100'))
            self.das[cle] = da

    def _liste(self, user, route):
        r = _api(user).get(f'{BASE}/{route}/')
        self.assertEqual(r.status_code, 200, r.data)
        return r.data['results'] if isinstance(r.data, dict) else r.data

    def test_le_technicien_lit_les_siennes_sans_fournisseur_ni_prix(self):
        demandes = self._liste(self.tech, 'demandes-achat')
        self.assertEqual({d['objet'] for d in demandes}, {'mienne', 'chantier'})
        lignes = self._liste(self.tech, 'demandes-achat-lignes')
        self.assertEqual(
            {x['designation'] for x in lignes}, {'mienne', 'chantier'})
        for objet in demandes + lignes + demandes[0]['lignes']:
            for cle in ('fournisseur_suggere', 'prix_estime', 'total_estime',
                        'montant_estime'):
                self.assertNotIn(cle, objet)
        api = _api(self.tech)
        autre = self.das['autre']
        self.assertEqual(
            api.get(f'{BASE}/demandes-achat/{autre.id}/').status_code, 404)
        ligne = autre.lignes.get()
        self.assertEqual(api.get(
            f'{BASE}/demandes-achat-lignes/{ligne.id}/').status_code, 404)

    def test_les_achats_et_le_magasin_lisent_tout(self):
        for nom in ('Directeur', 'Magasinier'):
            demandes = self._liste(self.users[nom], 'demandes-achat')
            self.assertEqual(len(demandes), 3, nom)
            self.assertTrue(all(d['fournisseur_suggere'] for d in demandes))
            self.assertEqual(
                len(self._liste(self.users[nom], 'demandes-achat-lignes')), 3)
