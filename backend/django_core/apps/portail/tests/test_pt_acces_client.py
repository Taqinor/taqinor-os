"""PT-05, PT-06 — ouvrir un accès portail : le message porte l'adresse de
connexion ; quand il ne part pas, le bureau le sait et peut le renvoyer.

Run :
    python manage.py test apps.portail.tests.test_pt_acces_client -v2
"""
from django.core import mail
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.portail.models import ComptePortailClient
from apps.portail.services import inviter_membre_portail, provisionner_compte_portail_client
from apps.roles.models import Role
from authentication.models import Company, CustomUser

ENVOI_REEL = {'ANYMAIL': {'SENDGRID_API_KEY': 'sg-test-key'},
              'EMAIL_BACKEND': 'django.core.mail.backends.locmem.EmailBackend'}
SANS_ENVOI = {'ANYMAIL': {}, 'EMAIL_BACKEND': 'django.core.mail.backends.console.EmailBackend'}
ADRESSE = 'https://erp.exemple.test/portail/client'


@override_settings(PUBLIC_BASE_URL='https://erp.exemple.test', **ENVOI_REEL)
class AccesClientTests(TestCase):
    def setUp(self):
        self.co = Company.objects.create(nom='Solaire Exemple', slug='pt-acces')
        role = Role.objects.create(company=self.co, nom='pt-admin', est_systeme=True,
                                   permissions=['roles_gerer', 'crm_voir'])
        self.admin = CustomUser.objects.create_user(
            username='pt-admin', password='motdepasse-test-1234', company=self.co, role=role)
        self.client_crm = Client.objects.create(
            company=self.co, nom='Bennani', email='bennani@example.invalid')
        self.compte = ComptePortailClient.objects.create(
            company=self.co, client=self.client_crm, token_acces='token-pt-acces')
        self.api = APIClient()
        self.api.force_authenticate(user=self.admin)
        mail.outbox = []

    def _post(self, action, compte=None):
        return self.api.post(
            f'/api/django/portail/comptes-portail/{(compte or self.compte).pk}/{action}/', {}, format='json')

    def test_pt05_identifiants_et_invitation_portent_l_adresse_de_connexion(self):
        r = self._post('provisionner-acces')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertIn(ADRESSE, mail.outbox[0].body)
        inviter_membre_portail(self.co, self.client_crm.pk, 'collegue@example.invalid', 'lecture',
                               base_url='https://erp.exemple.test/')
        self.assertIn(ADRESSE, mail.outbox[1].body)

    def test_pt05_sans_adresse_connue_aucun_chemin_sans_hote(self):
        with override_settings(PUBLIC_BASE_URL=''):
            provisionner_compte_portail_client(self.co, self.client_crm.pk)
        self.assertNotIn('/portail/client', mail.outbox[0].body)
