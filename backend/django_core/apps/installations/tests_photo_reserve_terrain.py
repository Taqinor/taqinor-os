"""La photo d'étiquette d'un numéro : la frise la montre à qui gère le magasin,
qui l'ouvre même sur un chantier où il n'intervient pas. Cette adresse ne sert
que la photo d'étiquette, et jamais hors de la société ou de la portée."""
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.installations.models import ComponentSerial, Installation, Intervention, Reserve
from apps.records.models import Attachment
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    MAGASINIER_PERMISSIONS, TECHNICIEN_PERMISSIONS,
)
from apps.stock.models import Produit
from authentication.models import Company

User = get_user_model()
BASE = '/api/django/installations'
FRISE = '/api/django/stock/series/frise/'


def _compte(company, nom, codes):
    role = Role.objects.create(company=company, nom=f'r-{nom}', permissions=list(codes))
    return User.objects.create_user(
        username=nom, password='x', company=company, role=role, role_legacy='normal')


def _navigateur(user):
    """Comme l'image de l'écran : le seul cookie de session, aucun en-tête."""
    api = APIClient()
    api.cookies['access_token'] = str(AccessToken.for_user(user))
    return api


class PhotoEtiquetteAuMagasinTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='plaque-co', slug='plaque-co')
        self.magasinier = _compte(self.company, 'plaque-magasin', MAGASINIER_PERMISSIONS)
        produit = Produit.objects.create(
            company=self.company, nom='Onduleur', sku='PLQ-OND',
            prix_vente=Decimal('10'), prix_achat=Decimal('5'))
        chantier = Installation.objects.create(company=self.company, reference='CH-PLQ-1')
        self.intervention = Intervention.objects.create(company=self.company, installation=chantier)
        self.releve = ComponentSerial.objects.create(
            company=self.company, intervention=self.intervention, produit=produit,
            numero_serie='PLQ-0001', plaque_attachment=self._piece('plaque.jpg'))
        Reserve.objects.create(
            company=self.company, intervention=self.intervention, description='Goulotte',
            photo=self._piece('goulotte.jpg'))
        self.sans_photo = ComponentSerial.objects.create(
            company=self.company, intervention=self.intervention, produit=produit,
            numero_serie='PLQ-0002')
        self.serials = f'{BASE}/interventions/{self.intervention.pk}/serials'
        self.url = f'{self.serials}/{self.releve.pk}/plaque/fichier/'

    def _piece(self, nom):
        return Attachment.objects.create(
            company=self.company, content_type=ContentType.objects.get_for_model(Intervention),
            object_id=self.intervention.pk, file_key=f'test/{nom}', filename=nom,
            size=3, mime='image/jpeg')

    def _ouvrir(self, user, url):
        lu = mock.patch('apps.records.storage.fetch_attachment', return_value=(b'img', None))
        with lu:
            return _navigateur(user).get(url)

    def test_le_magasin_ouvre_la_photo_d_etiquette(self):
        frise = _navigateur(self.magasinier).get(FRISE, {'numero': 'PLQ-0001'})
        self.assertEqual(frise.status_code, 200, frise.content)
        servie = frise.json()['appareil']['photo_etiquette']
        self.assertEqual(servie, {'url': self.url})
        r = self._ouvrir(self.magasinier, servie['url'])
        self.assertEqual(r.status_code, 200, getattr(r, 'data', r))
        self.assertEqual((r.content, r['Content-Type']), (b'img', 'image/jpeg'))
        # La seule photo de plaque : un relevé sans photo ne sert rien d'autre.
        sans = f'{self.serials}/{self.sans_photo.pk}/plaque/fichier/'
        self.assertEqual(self._ouvrir(self.magasinier, sans).status_code, 404)

    def test_une_autre_equipe_ou_une_autre_societe_n_ouvre_pas(self):
        technicien = _compte(self.company, 'plaque-tech', TECHNICIEN_PERMISSIONS)
        ailleurs = Company.objects.create(nom='plaque-autre', slug='plaque-autre')
        voisin = _compte(ailleurs, 'plaque-voisin', MAGASINIER_PERMISSIONS)
        for user in (technicien, voisin):
            self.assertEqual(self._ouvrir(user, self.url).status_code, 404, user.username)

    def test_qui_ne_lit_que_l_etat_reste_refuse(self):
        etat = _compte(self.company, 'plaque-etat', ['ventes_voir', 'stock_magasin'])
        self.assertEqual(self._ouvrir(etat, self.url).status_code, 403)
