"""N2 — « Ouvrir l'accès » : deux demandes à la fois, ou refaites, donnent UN accès et UN e-mail."""
from threading import Barrier, Thread

from django.core import mail
from django.db import connection
from django.test import TransactionTestCase, override_settings
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.portail.models import ComptePortailClient
from apps.portail.tests.test_pt_acces_client import ENVOI_REEL
from apps.roles.models import Role
from authentication.models import Company, CustomUser

URL = '/api/django/portail/comptes-portail/ouvrir-acces/'


@override_settings(PUBLIC_BASE_URL='https://erp.exemple.test', **ENVOI_REEL)
class OuvrirUneFoisTests(TransactionTestCase):
    def setUp(self):
        self.co = Company.objects.create(nom='Solaire N2', slug='n2-acces')
        role = Role.objects.create(company=self.co, nom='n2-admin', est_systeme=True,
                                   permissions=['roles_gerer', 'crm_voir'])
        self.admin = CustomUser.objects.create_user(
            username='n2-admin', password='motdepasse-test-1234', company=self.co, role=role)
        mail.outbox = []

    def _demander(self, client_id):
        api = APIClient()
        api.force_authenticate(user=CustomUser.objects.get(pk=self.admin.pk))
        return api.post(URL, {'client': client_id}, format='json')

    def _ensemble(self, client, combien=2):
        depart, reponses = Barrier(combien), []

        def demander():
            try:
                depart.wait(10)
                reponses.append(self._demander(client.pk))
            finally:
                connection.close()
        fils = [Thread(target=demander) for _ in range(combien)]
        for fil in fils:
            fil.start()
        for fil in fils:
            fil.join(60)
        return reponses

    def _un_seul_acces(self, client):
        self.assertEqual(ComptePortailClient.objects.filter(client=client).count(), 1)
        self.assertEqual(CustomUser.objects.filter(portail_client_id=client.pk).count(), 1)
        self.assertEqual(len(mail.outbox), 1)

    def test_deux_demandes_a_la_fois_un_acces_et_un_email(self):
        for nom, ligne_deja_la in (('sans ligne', False), ('ligne « Pas encore ouvert »', True)):
            with self.subTest(nom):
                mail.outbox = []
                client = Client.objects.create(
                    company=self.co, nom='Tazi', email=f'n2-{int(ligne_deja_la)}@example.invalid')
                if ligne_deja_la:
                    ComptePortailClient.objects.create(company=self.co, client=client, token_acces='n2-jeton')
                reponses = self._ensemble(client)
                self.assertEqual([r.status_code for r in reponses], [200, 200])
                self.assertEqual(sorted(r.data['cree'] for r in reponses), [False, True])
                self.assertEqual(len({(r.data['username'], r.data['compte_id']) for r in reponses}), 1)
                self._un_seul_acces(client)
                # Refaite plus tard (page rechargée) : le même accès, sans second e-mail.
                self.assertEqual(self._demander(client.pk).data['cree'], False)
                self._un_seul_acces(client)

    def test_refus_ne_laisse_aucune_ligne(self):
        sans_email = Client.objects.create(company=self.co, nom='Sans adresse')
        ailleurs = Client.objects.create(
            company=Company.objects.create(nom='Autre', slug='n2-autre'), nom='X', email='x@example.invalid')
        self.assertEqual([self._demander(c).status_code for c in (sans_email.pk, ailleurs.pk, 'abc')], [409, 404, 400])
        self.assertFalse(ComptePortailClient.objects.exists())
