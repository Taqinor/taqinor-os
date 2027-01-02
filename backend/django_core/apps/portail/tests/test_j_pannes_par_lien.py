"""Question J (fondateur, 02/01/2027) — une panne signalée depuis le lien de suivi se
lit aussi dans l'espace à onglets : compteur de l'accueil et onglet SAV."""
import json

from django.test import TestCase
from rest_framework.test import APIClient

from apps.installations.models import Installation
from apps.portail.models import DemandeTicketPortail
from apps.sav import signalement_client
from apps.sav.models import Ticket
from authentication.models import CustomUser

from .test_aud525_demandes_sav_client import make_client, make_company
from .test_bur_roles import CONTRATS

P = '/api/django/portail/'


class PannesParLienTests(TestCase):
    def setUp(self):
        self.co = make_company('j-co', 'J')
        self.nadia, self.omar = make_client(self.co, 'Alaoui'), make_client(self.co, 'Tazi')
        self.chantier = Installation.objects.create(
            company=self.co, client=self.nadia, reference='CHT-J-1', statut=Installation.Statut.RECEPTIONNE)
        self.user = CustomUser.objects.create_user(
            username='j-nadia', password='x', company=self.co, portee='portail_client',
            portail_client_id=self.nadia.pk)
        self.api = APIClient()
        self.api.force_authenticate(self.user)

    def _lu(self):
        return (self.api.get(P + 'client/tableau-de-bord/').json()['tickets_ouverts'],
                self.api.get(P + 'mes-demandes-sav/').json()['pannes'])

    def test_j_la_panne_du_lien_est_comptee_et_listee_puis_sort_du_compteur_resolue(self):
        self.assertEqual(self._lu(), (0, []))
        ticket = signalement_client.signaler_panne(self.chantier, "L'onduleur ne s'allume plus")
        compte, (ligne,) = self._lu()
        self.assertEqual(compte, 1)
        contrat = json.loads((CONTRATS / 'mes_demandes_sav_liste.json').read_text(encoding='utf-8'))
        self.assertEqual(set(ligne), set(contrat['exemple']['pannes'][0]))
        self.assertEqual((ligne['reference'], ligne['suivi'], ligne['ouverte']),
                         (ticket.reference, f'/suivi/{ticket.share_token}', True))
        # Le bureau reformule la panne : le client la retrouve toujours.
        Ticket.objects.filter(pk=ticket.pk).update(description='Défaut DC', statut=Ticket.Statut.RESOLU)
        compte, (ligne,) = self._lu()
        self.assertEqual((compte, ligne['ouverte'], ligne['statut_display']), (0, False, 'Résolu'))

    def test_j_ni_la_panne_d_un_autre_ni_un_ticket_du_bureau_ni_deux_fois_la_meme(self):
        autre = Installation.objects.create(company=self.co, client=self.omar, reference='CHT-J-2')
        signalement_client.signaler_panne(autre, 'Chez Omar')
        bureau = CustomUser.objects.create_user(username='j-bureau', password='x', company=self.co)
        interne = Ticket.objects.create(
            company=self.co, client=self.nadia, installation=self.chantier, reference='SAV-J-INT',
            type=Ticket.Type.CORRECTIF, description='Relevé interne', created_by=bureau)
        signalement_client.repondre(interne, 'Merci')
        Ticket.objects.create(company=self.co, client=self.nadia, reference='SAV-J-AUTO',
                              type=Ticket.Type.CORRECTIF, description='Alerte de la supervision')
        deja = signalement_client.signaler_panne(self.chantier, 'Déjà prise en charge')
        DemandeTicketPortail.objects.create(
            company=self.co, client=self.nadia, sujet='Déjà', ticket_id=deja.pk,
            statut=DemandeTicketPortail.Statut.PRISE_EN_CHARGE)
        self.assertEqual(self._lu(), (1, []))

    def test_j_un_compte_en_lecture_seule_lit_la_panne_sans_la_page_ou_l_on_repond(self):
        from unittest import mock
        signalement_client.signaler_panne(self.chantier, 'Panne')
        with mock.patch('apps.portail.services.peut_ecrire_portail_client', return_value=False):
            _, (ligne,) = self._lu()
        self.assertIsNone(ligne['suivi'])
