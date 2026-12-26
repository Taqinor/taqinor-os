"""La valeur du stock de la société n'est servie qu'à qui a le droit de la lire.

Constat : ``GET reporting/dashboard/`` servait ``valeur_stock`` de toute la
société au Commercial, dont la portée est limitée à ses propres chiffres.

Run :
    python manage.py test apps.reporting.tests_valeur_stock_par_profil
"""
import io
from decimal import Decimal
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from openpyxl import load_workbook
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.reporting.services import lit_la_valeur_du_stock
from apps.roles.models import Role
from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
from apps.stock.models import Produit
from authentication.models import Company

User = get_user_model()
URL = '/api/django/reporting/dashboard/'
ROLES = dict(CANONICAL_SYSTEM_ROLES)

#: Rôle livré -> lit-il la valeur du stock de la société ?
ATTENDU = {
    'Directeur': True,
    'Commercial responsable': True,
    'Admin Ventes': True,
    'Commercial': False,          # borné à ses propres chiffres
    'Commercial terrain': False,  # aucun code du stock
    'Technicien': False,          # pas les prix de vente
    'Technicien responsable': False,
    'Admin RH': False,
}


class RegleParProfilTests(SimpleTestCase):
    """La règle seule, sur les codes des rôles livrés, sans base."""

    def _compte(self, codes, **champs):
        valeurs = dict(
            pk=1, is_authenticated=True, is_superuser=False,
            is_admin_role='roles_gerer' in codes, role_id=1,
            role=SimpleNamespace(permissions=list(codes)),
            can_view_sale_prices='prix_vente_voir' in codes)
        return SimpleNamespace(**{**valeurs, **champs})

    def _lit(self, user):
        with mock.patch('core.scoping.subtree_user_ids', return_value={1}):
            return lit_la_valeur_du_stock(user)

    def test_chaque_role_livre(self):
        for nom, attendu in ATTENDU.items():
            with self.subTest(role=nom):
                self.assertIs(self._lit(self._compte(ROLES[nom])), attendu)

    def test_un_droit_manquant_suffit_a_refuser(self):
        self.assertTrue(self._lit(self._compte(['stock_voir', 'prix_vente_voir'])))
        self.assertFalse(self._lit(self._compte(['stock_voir'])))
        self.assertFalse(self._lit(self._compte(['prix_vente_voir'])))
        self.assertFalse(self._lit(self._compte(
            ['stock_voir', 'prix_vente_voir', 'records_scope_soi'])))

    def test_compte_herite_sans_role_fin_inchange(self):
        self.assertTrue(self._lit(self._compte(
            [], role_id=None, role=None, can_view_sale_prices=True)))


class DashboardParProfilTests(TestCase):
    """La réponse servie (JSON et classeur) à chaque profil admis sur la route."""

    def setUp(self):
        self.company = Company.objects.create(nom='Valeur stock Co', slug='valeur-stock-co')
        Produit.objects.create(
            company=self.company, nom='Panneau', sku='PAN-VS',
            prix_vente=Decimal('200'), quantite_stock=10)

    def _api(self, nom, codes):
        role = Role.objects.create(company=self.company, nom=nom, permissions=list(codes))
        user = User.objects.create_user(
            username=f'vs-{nom}', password='x', company=self.company, role=role)
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def test_json_par_profil(self):
        for nom, valeur in (('Directeur', 2000.0), ('Commercial responsable', 2000.0),
                            ('Admin Ventes', 2000.0), ('Commercial', None)):
            with self.subTest(role=nom):
                rep = self._api(nom, ROLES[nom]).get(URL)
                self.assertEqual(rep.status_code, 200, rep.data)
                self.assertEqual(rep.data['kpis']['valeur_stock'], valeur)

    def test_technicien_refuse_sur_la_route(self):
        self.assertEqual(self._api('Technicien', ROLES['Technicien']).get(URL).status_code, 403)

    def test_classeur_sans_la_ligne_pour_un_compte_borne(self):
        """Un Commercial à qui on accorde l'export n'y retrouve pas la valeur."""
        for nom, codes, presente in (
                ('Commercial exportateur', [*ROLES['Commercial'], 'reporting_export'], False),
                ('Directeur', ROLES['Directeur'], True)):
            with self.subTest(role=nom):
                rep = self._api(nom, codes).get(URL, {'export': 'xlsx'})
                self.assertEqual(rep.status_code, 200)
                corps = b''.join(rep.streaming_content) if rep.streaming else rep.content
                libelles = [ligne[1] for ligne in load_workbook(
                    io.BytesIO(corps)).active.iter_rows(values_only=True)]
                self.assertIn('Clients actifs', libelles)
                self.assertEqual('Valeur du stock (DH)' in libelles, presente)
