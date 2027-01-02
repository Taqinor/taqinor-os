"""XFSM15 — Suivi des récidives (callbacks / retour sur panne).

Couvre :
  * un ticket ouvert sur un chantier ayant une intervention TERMINÉE/VALIDÉE
    récente (< fenêtre paramétrable, défaut 30 j) est marqué récidive avec le
    lien d'origine + motif, et devient non-facturable par défaut ;
  * hors fenêtre (ou aucune intervention), aucune suggestion (comportement
    actuel inchangé) ;
  * un ticket récidive est exclu de XFSM1 (`generer-facture` → 403) sauf
    override responsable/admin explicite.

Run :
    docker compose exec django_core python manage.py test apps.sav.tests_xfsm15 -v 2
"""
from datetime import date, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client
from apps.installations.models import Installation, Intervention
from apps.sav.models import PieceConsommee, SavSlaSettings, Ticket
from apps.sav.services import suggerer_recidive
from apps.sav.tests_asav2_decision_facturation import (
    A_PAYER, trancher)
from apps.stock.models import Produit

User = get_user_model()


def make_company(slug='sav-xfsm15', nom='Sav Co XFSM15'):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class XFSM15RecidiveTest(TestCase):
    def setUp(self):
        self.company = make_company()
        self.admin = User.objects.create_user(
            username='xfsm15_admin', password='x', role_legacy='admin',
            company=self.company)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='Test',
            email='xfsm15-client@example.invalid')
        self.inst = Installation.objects.create(
            company=self.company, reference='CHT-XFSM15', client=self.client_obj)

    def _intervention(self, date_realisee, statut=Intervention.Statut.TERMINEE,
                      type_intervention=Intervention.Type.DEPANNAGE):
        return Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention=type_intervention,
            statut=statut, date_realisee=date_realisee)

    # ── D15 — seuls le dépannage et l'entretien font une récidive ───────
    def _suggestion(self):
        return suggerer_recidive(
            company=self.company, installation_id=self.inst.id)[0]

    def test_une_pose_ne_fait_pas_une_recidive(self):
        for jours, genre in ((3, 'pose'), (2, 'raccordement'),
                             (1, 'mise_en_service')):
            self._intervention(date.today() - timedelta(days=jours),
                               type_intervention=genre)
        self.assertIsNone(self._suggestion())

    def test_controle_compte(self):
        controle = self._intervention(
            date.today() - timedelta(days=4), type_intervention='controle')
        self.assertEqual(self._suggestion(), controle.id)

    def test_pose_apres_depannage_garde_le_depannage(self):
        depannage = self._intervention(date.today() - timedelta(days=30))
        self._intervention(date.today() - timedelta(days=2),
                           type_intervention='pose')
        self.assertEqual(self._suggestion(), depannage.id)

    def test_la_fenetre_ne_glisse_pas_en_remontant(self):
        self._intervention(date.today() - timedelta(days=31))
        self._intervention(date.today() - timedelta(days=2),
                           type_intervention='pose')
        self.assertIsNone(self._suggestion())

    def test_ticket_marque_recidive_dans_la_fenetre(self):
        self._intervention(date.today() - timedelta(days=10))
        api = auth(self.admin)
        resp = api.post('/api/django/sav/tickets/', {
            'description': 'Panne signalée',
            'client': self.client_obj.id, 'installation': self.inst.id,
            'type': Ticket.Type.CORRECTIF,
        })
        self.assertEqual(resp.status_code, 201, resp.content)
        ticket = Ticket.objects.get(pk=resp.data['id'])
        self.assertTrue(ticket.est_recidive)
        self.assertIsNotNone(ticket.intervention_origine_id)
        self.assertTrue(ticket.motif_recidive)
        self.assertTrue(ticket.non_facturable)

    def test_hors_fenetre_aucune_suggestion(self):
        self._intervention(date.today() - timedelta(days=60))
        api = auth(self.admin)
        resp = api.post('/api/django/sav/tickets/', {
            'description': 'Panne signalée',
            'client': self.client_obj.id, 'installation': self.inst.id,
            'type': Ticket.Type.CORRECTIF,
        })
        self.assertEqual(resp.status_code, 201, resp.content)
        ticket = Ticket.objects.get(pk=resp.data['id'])
        self.assertFalse(ticket.est_recidive)
        self.assertIsNone(ticket.intervention_origine_id)
        self.assertFalse(ticket.non_facturable)

    def test_intervention_non_terminee_ignoree(self):
        Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention=Intervention.Type.DEPANNAGE,
            statut=Intervention.Statut.SUR_SITE,
            date_realisee=date.today() - timedelta(days=5))
        api = auth(self.admin)
        resp = api.post('/api/django/sav/tickets/', {
            'description': 'Panne signalée',
            'client': self.client_obj.id, 'installation': self.inst.id,
            'type': Ticket.Type.CORRECTIF,
        })
        ticket = Ticket.objects.get(pk=resp.data['id'])
        self.assertFalse(ticket.est_recidive)

    def test_fenetre_configurable_a_zero_desactive(self):
        sla = SavSlaSettings.get(self.company)
        sla.recidive_fenetre_jours = 0
        sla.save(update_fields=['recidive_fenetre_jours'])
        self._intervention(date.today() - timedelta(days=1))
        api = auth(self.admin)
        resp = api.post('/api/django/sav/tickets/', {
            'description': 'Panne signalée',
            'client': self.client_obj.id, 'installation': self.inst.id,
            'type': Ticket.Type.CORRECTIF,
        })
        ticket = Ticket.objects.get(pk=resp.data['id'])
        self.assertFalse(ticket.est_recidive)

    def test_recidive_exclue_de_facturation_sauf_override(self):
        self._intervention(date.today() - timedelta(days=5))
        api = auth(self.admin)
        resp = api.post('/api/django/sav/tickets/', {
            'description': 'Panne signalée',
            'client': self.client_obj.id, 'installation': self.inst.id,
            'type': Ticket.Type.CORRECTIF,
        })
        ticket_id = resp.data['id']
        ticket = Ticket.objects.get(pk=ticket_id)
        ticket.heures_main_oeuvre = Decimal('1')
        ticket.save(update_fields=['heures_main_oeuvre'])
        piece = Produit.objects.create(
            company=self.company, nom='Pièce X', sku='PX-XFSM15',
            prix_achat=Decimal('5'), prix_vente=Decimal('50'))
        PieceConsommee.objects.create(
            company=self.company, ticket=ticket, produit=piece,
            quantite=Decimal('1'), created_by=self.admin)
        trancher(ticket, **A_PAYER)

        resp = api.post(
            f'/api/django/sav/tickets/{ticket_id}/generer-facture/')
        self.assertEqual(resp.status_code, 403, resp.content)

        resp = api.post(
            f'/api/django/sav/tickets/{ticket_id}/generer-facture/',
            {'override': True})
        self.assertEqual(resp.status_code, 201, resp.content)

    def test_qr_public_et_escalade_marquent_recidive(self):
        """ACSV51 : toute porte d'INSERT d'un ticket correctif marque la
        récidive ; la facturation sans override est refusée (403)."""
        from apps.sav.models import AlarmeOnduleur, Equipement
        self._intervention(date.today() - timedelta(days=10))
        produit = Produit.objects.create(
            company=self.company, nom='Onduleur ACSV51', sku='OND-ACSV51',
            prix_achat=100, prix_vente=200)
        equip = Equipement.objects.create(
            company=self.company, produit=produit, installation=self.inst,
            created_by=self.admin)
        api = auth(self.admin)
        resp = APIClient().post(
            f'/api/django/public/sav/equipement/{equip.ensure_public_token()}'
            '/signaler/', {'description': 'La pompe ne démarre plus.'})
        self.assertEqual(resp.status_code, 201, resp.content)
        alarme = AlarmeOnduleur.objects.create(
            company=self.company, equipement=equip, code='E07',
            gravite=AlarmeOnduleur.Gravite.CRITIQUE, libelle='Défaut')
        resp_esc = api.post(
            f'/api/django/sav/alarmes-onduleur/{alarme.pk}/escalader/', {},
            format='json')
        self.assertEqual(resp_esc.status_code, 200, resp_esc.data)
        alarme.refresh_from_db()
        for ticket in (Ticket.objects.get(reference=resp.data['reference']),
                       Ticket.objects.get(pk=alarme.ticket_id)):
            self.assertTrue(ticket.est_recidive)
            self.assertTrue(ticket.non_facturable)
            self.assertIsNotNone(ticket.intervention_origine_id)
            trancher(ticket, self.admin, **A_PAYER)
            self.assertEqual(api.post(
                f'/api/django/sav/tickets/{ticket.pk}/facturer/').status_code,
                403)
