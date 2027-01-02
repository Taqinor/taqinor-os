"""XSAV9 — Affectation automatique des tickets (round-robin / équilibrage).

Couvre :
  * OFF par défaut → aucun technicien affecté automatiquement (inchangé) ;
  * ON, sans technicien fourni → le technicien le MOINS chargé est choisi ;
  * répartition équilibrée démontrée sur plusieurs créations successives ;
  * un technicien explicitement fourni n'est jamais écrasé ;
  * migration additive (défaut False).

Run :
    docker compose exec django_core python manage.py test apps.sav.tests_xsav9 -v 2
"""
import hashlib
import hmac
import json
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client
from apps.installations.models import Installation
from apps.roles.models import Role
from apps.sav import maintenance
from apps.sav import services as sav_services
from apps.sav.models import (
    CategorieEquipement, ContratMaintenance, Equipement, SavSlaSettings, Ticket,
)
from apps.sav.services import assign_technicien_auto
from apps.stock.models import Produit
from core.email_intake import InboundMessage

User = get_user_model()


def make_company(slug='sav-xsav9', nom='Sav Co XSAV9'):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class XSAV9AffectationAutoTest(TestCase):
    def setUp(self):
        self.company = make_company()
        self.admin = User.objects.create_user(
            username='xsav9_admin', password='x', role_legacy='admin',
            company=self.company)
        self.api = auth(self.admin)
        self.tech_a = User.objects.create_user(
            username='xsav9_tech_a', password='x', role_legacy='normal',
            company=self.company)
        self.tech_b = User.objects.create_user(
            username='xsav9_tech_b', password='x', role_legacy='normal',
            company=self.company)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='Test',
            email='xsav9-client@example.invalid')
        self.inst = Installation.objects.create(
            company=self.company, reference='CHT-XSAV9', client=self.client_obj)

        # Les deux techniciens participent au pool (déjà assignés une fois).
        Ticket.objects.create(
            company=self.company, reference='SAV-XSAV9-SEED-A',
            client=self.client_obj, installation=self.inst,
            type=Ticket.Type.CORRECTIF, statut=Ticket.Statut.CLOTURE,
            technicien_responsable=self.tech_a, created_by=self.admin)
        Ticket.objects.create(
            company=self.company, reference='SAV-XSAV9-SEED-B',
            client=self.client_obj, installation=self.inst,
            type=Ticket.Type.CORRECTIF, statut=Ticket.Statut.CLOTURE,
            technicien_responsable=self.tech_b, created_by=self.admin)

    def test_off_par_defaut_aucune_affectation(self):
        sla = SavSlaSettings.get(self.company)
        self.assertFalse(sla.affectation_auto_sav)
        resp = self.api.post('/api/django/sav/tickets/', {
            'description': 'Panne signalée',
            'client': self.client_obj.id, 'installation': self.inst.id,
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        self.assertIsNone(resp.data['technicien_responsable'])

    def test_on_affecte_le_technicien_le_moins_charge(self):
        sla = SavSlaSettings.get(self.company)
        sla.affectation_auto_sav = True
        sla.save(update_fields=['affectation_auto_sav'])

        # tech_a a un ticket OUVERT en plus → tech_b est moins chargé.
        Ticket.objects.create(
            company=self.company, reference='SAV-XSAV9-OPEN-A',
            client=self.client_obj, installation=self.inst,
            type=Ticket.Type.CORRECTIF, statut=Ticket.Statut.NOUVEAU,
            technicien_responsable=self.tech_a, created_by=self.admin)

        resp = self.api.post('/api/django/sav/tickets/', {
            'client': self.client_obj.id, 'installation': self.inst.id,
            # ASAV23 — distinct du ticket OPEN-A (sinon doublon 409).
            'description': 'Nouvelle panne XSAV9',
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        self.assertEqual(resp.data['technicien_responsable'], self.tech_b.id)

    def test_on_ne_remplace_pas_un_technicien_explicite(self):
        sla = SavSlaSettings.get(self.company)
        sla.affectation_auto_sav = True
        sla.save(update_fields=['affectation_auto_sav'])

        resp = self.api.post('/api/django/sav/tickets/', {
            'description': 'Panne signalée',
            'client': self.client_obj.id, 'installation': self.inst.id,
            'technicien_responsable': self.tech_a.id,
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        self.assertEqual(resp.data['technicien_responsable'], self.tech_a.id)

    def test_repartition_equilibree_sur_plusieurs_creations(self):
        sla = SavSlaSettings.get(self.company)
        sla.affectation_auto_sav = True
        sla.save(update_fields=['affectation_auto_sav'])

        chosen = []
        for i in range(4):
            # ASAV23 — quatre demandes DISTINCTES (une description chacune) :
            # quatre envois identiques en < 60 s seraient un double clic (409).
            resp = self.api.post('/api/django/sav/tickets/', {
                'client': self.client_obj.id, 'installation': self.inst.id,
                'description': f'Demande {i + 1}',
            }, format='json')
            self.assertEqual(resp.status_code, 201, resp.content)
            chosen.append(resp.data['technicien_responsable'])
        # Chaque technicien reçoit exactement 2 des 4 nouveaux tickets
        # (équilibrage strict : le moins chargé est toujours repris).
        self.assertEqual(chosen.count(self.tech_a.id), 2)
        self.assertEqual(chosen.count(self.tech_b.id), 2)

    def test_migration_defaut_off(self):
        other = make_company(slug='sav-xsav9-other', nom='Sav Co XSAV9 Other')
        sla = SavSlaSettings.get(other)
        self.assertFalse(sla.affectation_auto_sav)

    def test_aucun_candidat_renvoie_none(self):
        empty_company = make_company(slug='sav-xsav9-empty', nom='Sav Co XSAV9 Empty')
        result = assign_technicien_auto(company=empty_company)
        self.assertIsNone(result)


class D16ToutesLesPortesTest(TestCase):
    """D16 — une demande CLIENT est affectée quelle que soit la porte ; un
    ticket né d'une alarme, d'une supervision, d'une visite de contrat, d'un
    chantier ou d'une automatisation ne l'est jamais."""

    def setUp(self):
        cache.clear()
        self.company = make_company('sav-d16', 'Sav Co D16')
        self.admin = User.objects.create_user(
            username='d16_admin', password='x', role_legacy='admin',
            company=self.company)
        self.tech = User.objects.create_user(
            username='d16_tech', password='x', role_legacy='normal',
            company=self.company)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='D16',
            email='d16@example.invalid', telephone='0600112233')
        self.inst = Installation.objects.create(
            company=self.company, reference='CHT-D16', client=self.client_obj)
        Ticket.objects.create(
            company=self.company, reference='SAV-D16-SEED',
            client=self.client_obj, type=Ticket.Type.CORRECTIF,
            statut=Ticket.Statut.CLOTURE, technicien_responsable=self.tech)
        self.reglage = SavSlaSettings.get(self.company)
        self.reglage.affectation_auto_sav = True
        self.reglage.save(update_fields=['affectation_auto_sav'])

    def _affecte(self, ticket):
        ticket.refresh_from_db()
        self.assertEqual(ticket.technicien_responsable_id, self.tech.id)

    def _libre(self, ticket):
        ticket.refresh_from_db()
        self.assertIsNone(ticket.technicien_responsable_id)

    # ── Portes d'une demande client ─────────────────────────────────────
    def _porte_bureau(self, **extra):
        resp = auth(self.admin).post('/api/django/sav/tickets/', {
            'description': 'Demande au bureau', 'client': self.client_obj.id,
            **extra}, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        return Ticket.objects.get(pk=resp.data['id'])

    def _porte_qr(self):
        produit = Produit.objects.create(
            company=self.company, nom='Onduleur', sku='OND-D16',
            prix_achat=0, prix_vente=100)
        equip = Equipement.objects.create(
            company=self.company, produit=produit, installation=self.inst)
        url = ('/api/django/public/sav/equipement/'
               f'{equip.ensure_public_token()}/signaler/')
        resp = APIClient().post(url, {'description': 'Panne QR'},
                                format='multipart')
        self.assertEqual(resp.status_code, 201, resp.content)
        return Ticket.objects.get(equipement=equip)

    def _message(self, to='sav@example.invalid'):
        return InboundMessage(
            message_id='<d16@example.invalid>', subject='Panne',
            from_email='d16@example.invalid', from_name='Client',
            body='Rien ne démarre.', raw_headers={'To': to})

    def _porte_email(self):
        return sav_services.handler_ticket_entrant(
            self._message(), self.company)

    def _porte_alias(self):
        CategorieEquipement.objects.create(
            company=self.company, nom='Onduleurs',
            alias_email='onduleurs@example.invalid')
        return sav_services.creer_ticket_depuis_email_alias(
            self._message('onduleurs@example.invalid'), self.company)

    def _porte_whatsapp_bsp(self):
        return sav_services.router_whatsapp_entrant_vers_ticket(
            company=self.company, expediteur='212600112233',
            texte='Pompe arrêtée')[1]

    def _porte_whatsapp_sav(self):
        corps = json.dumps({'entry': [{'changes': [{'value': {
            'metadata': {'phone_number_id': 'NUM-D16'},
            'messages': [{'id': 'wamid.d16', 'from': '212600112233',
                          'text': {'body': 'En panne'}}]}}]}]}).encode()
        signature = 'sha256=' + hmac.new(
            b'secret-d16', corps, hashlib.sha256).hexdigest()
        with override_settings(
                WHATSAPP_BUSINESS_API_KEY='cle-d16',
                SAV_WHATSAPP_APP_SECRET='secret-d16',
                SAV_WHATSAPP_NUMEROS={'NUM-D16': self.company.pk}):
            resp = self.client.post(
                '/api/django/sav/webhooks/whatsapp-inbound/', data=corps,
                content_type='application/json',
                HTTP_X_HUB_SIGNATURE_256=signature)
        self.assertEqual(resp.status_code, 200, resp.content)
        return Ticket.objects.get(
            company=self.company, canal_ouverture='whatsapp')

    def test_saisie_au_bureau(self):
        self._affecte(self._porte_bureau())

    def test_saisie_au_bureau_d_un_appel(self):
        self._affecte(self._porte_bureau(canal_ouverture='telephone'))

    def test_qr(self):
        self._affecte(self._porte_qr())

    def test_email(self):
        self._affecte(self._porte_email())

    def test_alias_email(self):
        self._affecte(self._porte_alias())

    def test_whatsapp_bsp(self):
        self._affecte(self._porte_whatsapp_bsp())

    def test_whatsapp_sav(self):
        self._affecte(self._porte_whatsapp_sav())

    def test_reglage_eteint_aucune_porte_n_affecte(self):
        self.reglage.affectation_auto_sav = False
        self.reglage.save(update_fields=['affectation_auto_sav'])
        self._libre(self._porte_bureau())
        self._libre(self._porte_qr())
        self._libre(self._porte_email())

    def test_role_sans_droit_d_ecriture_403(self):
        role = Role.objects.create(
            company=self.company, nom='D16 lecture', permissions=['sav_voir'])
        lecteur = User.objects.create_user(
            username='d16_lecteur', password='x', company=self.company,
            role=role)
        resp = auth(lecteur).post('/api/django/sav/tickets/', {
            'description': 'x', 'client': self.client_obj.id}, format='json')
        self.assertEqual(resp.status_code, 403, resp.content)

    # ── Tickets nés d'un système : jamais affectés ──────────────────────
    def test_supervision_et_preventif(self):
        self._libre(sav_services.creer_ticket_preventif(
            company=self.company, client=self.client_obj,
            installation=self.inst, description='Alarme supervision'))

    def test_chantier_et_automatisation(self):
        self._libre(sav_services.create_corrective_ticket(
            company=self.company, client=self.client_obj,
            installation=self.inst, description='Réserve de chantier',
            created_by=None))

    def test_projet(self):
        self._libre(sav_services.create_ticket_from_projet_tache(
            company=self.company, client=self.client_obj,
            description='Tâche de projet'))

    def test_visite_de_contrat(self):
        ContratMaintenance.objects.create(
            company=self.company, installation=self.inst,
            client=self.client_obj, periodicite='mensuel',
            date_debut=timezone.localdate() - timedelta(days=90))
        self.assertGreaterEqual(
            maintenance.generer_visites_dues(self.company, self.admin), 1)
        self._libre(Ticket.objects.get(
            company=self.company, type=Ticket.Type.PREVENTIF))
