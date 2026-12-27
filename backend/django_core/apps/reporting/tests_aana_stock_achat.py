"""AANA26 (C-AANA-017) — ``valorisation_achat`` du rapport stock n'est servie
qu'à ``can_view_buy_prices``.

Scénario R6 : le Commercial livré, dont le rôle ne porte PAS ``prix_achat_voir``.
Avant le correctif : 200 avec ``valorisation_achat='300.00'``.

Données RÉELLES en base, vraie propriété ``can_view_buy_prices`` (aucun mock).
Retirer la condition rougit ce test.
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.roles.models import Role
from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
from apps.stock.models import Produit
from authentication.models import Company

User = get_user_model()

URL = '/api/django/reporting/reports/stock/'


def _api(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class TestValorisationAchatGatee(TestCase):
    def setUp(self):
        self.company = Company.objects.get_or_create(
            slug='aana26-co', defaults={'nom': 'AANA26 Co'})[0]
        Produit.objects.create(
            company=self.company, nom='Panneau', sku='AANA26-P',
            prix_vente=Decimal('150'), prix_achat=Decimal('100'),
            quantite_stock=3)

    def test_valorisation_achat_gatee(self):
        # ATST12 — le Commercial LIVRÉ (registre), sans ``prix_achat_voir``.
        # Borné à ses propres chiffres, il ne lit pas non plus la valeur de
        # vente du stock de la société (services.lit_la_valeur_du_stock).
        role = Role.objects.create(
            company=self.company, nom='Commercial',
            permissions=dict(CANONICAL_SYSTEM_ROLES)['Commercial'])
        commercial = User.objects.create_user(
            username='aana26_resp', password='x', company=self.company,
            role=role)
        self.assertFalse(commercial.can_view_buy_prices)

        resp = _api(commercial).get(URL)
        self.assertEqual(resp.status_code, 200)
        self.assertNotIn('valorisation_achat', resp.data)
        self.assertNotIn('valorisation_vente', resp.data)

    def test_portee_societe_sans_prix_achat_lit_la_seule_valeur_de_vente(self):
        # Le rapport relève du module ``reporting`` (``IsResponsableOrAdmin``)
        # ET lit le module ``stock`` (``lecture_source``) : il faut les deux.
        role = Role.objects.create(
            company=self.company, nom='Lecteur du stock',
            permissions=['reporting_voir', 'stock_voir', 'stock_modifier',
                         'prix_vente_voir'])
        lecteur = User.objects.create_user(
            username='aana26_lecteur', password='x', company=self.company,
            role=role)
        resp = _api(lecteur).get(URL)
        self.assertEqual(resp.status_code, 200)
        self.assertNotIn('valorisation_achat', resp.data)
        self.assertEqual(resp.data['valorisation_vente'], '450.00')

    def test_admin_voit_valorisation_achat(self):
        admin = User.objects.create_user(
            username='aana26_admin', password='x', role_legacy='admin',
            company=self.company)
        resp = _api(admin).get(URL)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['valorisation_achat'], '300.00')

    def test_bas_stock_suit_ne_plus_prevenir_et_ignore_les_prestations(self):
        """Le rapport et le tableau de bord lisent la règle du Stock."""
        from apps.stock.models_gestes import ProfilArticle

        def article(nom, sku):
            return Produit.objects.create(
                company=self.company, nom=nom, sku=sku, prix_vente=Decimal('10'),
                quantite_stock=1, seuil_alerte=5)

        article('Rail', 'AANA26-R')
        muet = article('Vis muette', 'AANA26-M')
        ProfilArticle.objects.create(company=self.company, produit=muet, sans_seuil=True)
        article('Installation', 'AANA26-I')
        admin = User.objects.create_user(
            username='aana26_bas', password='x', role_legacy='admin',
            company=self.company)
        rapport = _api(admin).get(URL)
        self.assertEqual([a['nom'] for a in rapport.data['bas_stock']], ['Rail'])
        bord = _api(admin).get('/api/django/reporting/dashboard/')
        self.assertEqual([a['nom'] for a in bord.data['stock_alerte']], ['Rail'])
