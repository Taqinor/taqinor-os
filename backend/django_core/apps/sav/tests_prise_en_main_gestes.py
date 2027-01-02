"""PEM14 — le geste « traiter un ticket » : seul l'auteur de la résolution."""
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client
from apps.sav.models import Ticket
from apps.sav.prise_en_main import GESTES
from apps.sav.services import emettre_ticket_resolu
from authentication.models import Company
from core.events import ticket_resolu
from apps.sav.tests_ydocf1 import MOTIFS

User = get_user_model()


class GesteTicketTests(TestCase):

    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='pem14-co', defaults={'nom': 'PEM14 Co'})
        self.moi = User.objects.create_user(
            username='pem14_moi', password='x', role_legacy='admin',
            company=self.company)
        client = Client.objects.create(company=self.company, nom='Client')
        self.ticket = Ticket.objects.create(
            company=self.company, client=client, reference='SAV-PEM14',
            statut=Ticket.Statut.EN_COURS, technicien_responsable=self.moi)
        self.preuves = []

        def recevoir(sender, **kwargs):
            self.preuves.append(GESTES[0].lire(**kwargs))

        ticket_resolu.connect(recevoir, weak=False, dispatch_uid='pem14')
        self.addCleanup(ticket_resolu.disconnect, dispatch_uid='pem14')

    def test_resolu_par_soi(self):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.moi)}')
        reponse = api.post(
            f'/api/django/sav/tickets/{self.ticket.pk}/resoudre/', MOTIFS, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(len(self.preuves), 1)
        auteur, le, texte = self.preuves[0]
        self.assertEqual(auteur, self.moi)
        self.assertIsNotNone(le)
        self.assertIn('SAV-PEM14', texte)

    def test_automatique_ignore(self):
        self.ticket.statut = Ticket.Statut.RESOLU
        emettre_ticket_resolu(
            self.ticket, company=self.company, user=None,
            ancien_statut=Ticket.Statut.EN_COURS)
        self.assertEqual(self.preuves, [None])
