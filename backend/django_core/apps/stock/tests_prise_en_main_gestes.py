"""PEM15 — le geste « faire un mouvement de stock » : seul l'auteur, et jamais
un mouvement né d'un chantier."""
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.stock.models import Produit
from apps.stock.prise_en_main import GESTES
from apps.stock.services import record_stock_movement
from authentication.models import Company

User = get_user_model()


class GesteMouvementTests(TestCase):

    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='pem15-co', defaults={'nom': 'PEM15 Co'})
        self.moi, self.collegue = [
            User.objects.create_user(
                username=nom, password='x', role_legacy='admin',
                company=self.company)
            for nom in ('pem15_moi', 'pem15_collegue')]
        self.produit = Produit.objects.create(
            company=self.company, nom='Câble PEM15', sku='PEM15',
            prix_vente=10, quantite_stock=20)

    def _saisir(self, user):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        reponse = api.post('/api/django/stock/mouvements/', {
            'produit': self.produit.pk, 'type_mouvement': 'entree',
            'quantite': 1}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)

    def test_auteur_seul(self):
        lire = GESTES[0].lire
        self._saisir(self.collegue)
        self.assertIsNone(lire(self.moi))
        self._saisir(self.moi)
        auteur, le, texte = lire(self.moi)
        self.assertEqual(auteur, self.moi)
        self.assertIn('Câble PEM15', texte)
        self.assertIsNone(lire(self.moi, depuis=le.replace(year=le.year + 1)))

    def test_mouvement_de_chantier_ignore(self):
        record_stock_movement(
            company=self.company, produit=self.produit,
            type_mouvement='sortie', quantite=1, quantite_avant=20,
            quantite_apres=19, reference='CHT-PEM15',
            note='Consommation chantier CHT-PEM15', created_by=self.moi)
        self.assertIsNone(GESTES[0].lire(self.moi))
