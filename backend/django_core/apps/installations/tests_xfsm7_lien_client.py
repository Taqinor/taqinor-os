"""
XFSM7 — Lien public « technicien en route » (suivi de visite).

Couvre :
  * la génération lazy/idempotente du jeton via l'action ``lien-client`` ;
  * la page publique (sans login) renvoie statut, technicien, fenêtre XFSM5 ;
  * aucune donnée interne (coûts) ne fuite dans le payload ;
  * un token invalide/expiré renvoie 404 ;
  * l'ETA n'est calculée QUE si le statut est « En route » et qu'une position
    de départ + le GPS du chantier sont connus.

Run :
    python manage.py test apps.installations.tests_xfsm7_lien_client -v2
"""
import itertools
from datetime import date, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client, Lead
from apps.ventes.models import Devis
from apps.installations.models import Intervention
from apps.installations.services import create_installation_from_devis

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/installations'
PUBLIC_BASE = '/api/django/public/installations'


def make_company(slug=None, nom=None):
    from authentication.models import Company
    n = next(_seq)
    company, _ = Company.objects.get_or_create(
        slug=slug or f'xfsm7-co-{n}', defaults={'nom': nom or f'XFSM7 Co {n}'})
    return company


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def make_user(company, role='responsable', username=None):
    return User.objects.create_user(
        username=username or f'xfsm7-{next(_seq)}', password='x',
        role_legacy=role, company=company)


def make_chantier(company, user):
    n = next(_seq)
    client = Client.objects.create(
        company=company, nom='Site', prenom='Client',
        email=f'xfsm7-{company.id}-{n}@example.invalid')
    lead = Lead.objects.create(
        company=company, nom='Site', prenom='Client', stage='SIGNED',
        type_installation='residentiel')
    devis = Devis.objects.create(
        company=company, reference=f'DEV-XFSM7-{company.id}-{n}', client=client,
        lead=lead, statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20'),
        mode_installation='residentiel')
    inst, _ = create_installation_from_devis(devis, user, company)
    inst.gps_lat = Decimal('33.573110')
    inst.gps_lng = Decimal('-7.589843')
    inst.save(update_fields=['gps_lat', 'gps_lng'])
    return inst


class TestLienClientToken(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.api = auth(self.user)
        self.inst = make_chantier(self.company, self.user)
        self.interv = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='pose', created_by=self.user, technicien=self.user,
            fenetre_debut='08:00', fenetre_fin='10:00',
            date_prevue=date.today())

    def test_lien_client_action_generates_token(self):
        resp = self.api.get(f'{BASE}/interventions/{self.interv.id}/lien-client/')
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertTrue(resp.data['token'])
        self.interv.refresh_from_db()
        self.assertEqual(self.interv.lien_client_token, resp.data['token'])

    def test_lien_client_action_idempotent(self):
        resp1 = self.api.get(f'{BASE}/interventions/{self.interv.id}/lien-client/')
        resp2 = self.api.get(f'{BASE}/interventions/{self.interv.id}/lien-client/')
        self.assertEqual(resp1.data['token'], resp2.data['token'])

    def test_lien_client_refuse_a_un_client_oppose(self):
        """Client opposé au contact : 409, aucun lien fabriqué, une ligne au
        fil ; opposition levée : le lien est rendu, et la page qu'il ouvre
        lui-même reste lisible s'il s'oppose ensuite."""
        url = f'{BASE}/interventions/{self.interv.id}/lien-client/'
        lead = Lead.objects.filter(pk=self.inst.lead_id)
        lead.update(ne_plus_contacter=True)
        resp = self.api.get(url)
        self.assertEqual(resp.status_code, 409, resp.content)
        self.assertEqual(dict(resp.data), {
            'detail': 'Ce client a demandé à ne plus être contacté.',
            'code': 'client_oppose'})
        self.interv.refresh_from_db()
        self.assertFalse(self.interv.lien_client_token)
        self.assertEqual(self.inst.activites.filter(
            body__contains='non envoyé : client opposé au contact').count(), 1)
        lead.update(ne_plus_contacter=False)
        resp = self.api.get(url)
        self.assertEqual(resp.status_code, 200, resp.content)
        lead.update(ne_plus_contacter=True)
        pub = APIClient().get(f"{PUBLIC_BASE}/intervention/{resp.data['token']}/")
        self.assertEqual(pub.status_code, 200, pub.content)

    def test_public_page_no_login(self):
        token = self.interv.ensure_lien_client_token()
        pub = APIClient()
        resp = pub.get(f'{PUBLIC_BASE}/intervention/{token}/')
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(resp.data['statut'], Intervention.Statut.A_PREPARER)
        self.assertEqual(resp.data['fenetre_debut'], '08:00:00')
        self.assertIn('technicien_nom', resp.data)
        # Aucune donnée interne (coûts) — payload restreint aux clés attendues.
        self.assertNotIn('prix', resp.data)
        self.assertNotIn('cout', resp.data)

    def test_public_page_unknown_token_404(self):
        pub = APIClient()
        resp = pub.get(f'{PUBLIC_BASE}/intervention/does-not-exist/')
        self.assertEqual(resp.status_code, 404)

    def test_eta_absent_without_en_route(self):
        token = self.interv.ensure_lien_client_token()
        self.interv.depart_gps_lat = Decimal('33.589886')
        self.interv.depart_gps_lng = Decimal('-7.603869')
        self.interv.save(update_fields=['depart_gps_lat', 'depart_gps_lng'])
        pub = APIClient()
        resp = pub.get(f'{PUBLIC_BASE}/intervention/{token}/')
        self.assertIsNone(resp.data['eta_minutes'])

    def test_eta_present_when_en_route_with_gps(self):
        token = self.interv.ensure_lien_client_token()
        self.interv.statut = Intervention.Statut.EN_ROUTE
        self.interv.depart_gps_lat = Decimal('33.589886')
        self.interv.depart_gps_lng = Decimal('-7.603869')
        self.interv.save(
            update_fields=['statut', 'depart_gps_lat', 'depart_gps_lng'])
        pub = APIClient()
        resp = pub.get(f'{PUBLIC_BASE}/intervention/{token}/')
        self.assertIsNotNone(resp.data['distance_km'])
        self.assertIsNotNone(resp.data['eta_minutes'])
        self.assertGreater(resp.data['eta_minutes'], 0)

    def test_expired_link_returns_404(self):
        token = self.interv.ensure_lien_client_token()
        self.interv.date_prevue = date.today() - timedelta(days=5)
        self.interv.save(update_fields=['date_prevue'])
        pub = APIClient()
        # PC5-01 — chantier pas encore réceptionné : le lien reste servi.
        self.assertEqual(pub.get(f'{PUBLIC_BASE}/intervention/{token}/').status_code, 200)
        type(self.inst).objects.filter(pk=self.inst.pk).update(
            statut='cloture', date_cloture=date.today() - timedelta(days=5))
        resp = pub.get(f'{PUBLIC_BASE}/intervention/{token}/')
        self.assertEqual(resp.status_code, 404)

    def test_page_en_route_noindex_no_store(self):
        """APUB36 — la page « en route » (200 comme 404) n'est jamais indexée
        ni gardée en cache partagé."""
        token = self.interv.ensure_lien_client_token()
        pub = APIClient()
        for chemin, code in ((token, 200), ('inconnu', 404)):
            rep = pub.get(f'{PUBLIC_BASE}/intervention/{chemin}/')
            self.assertEqual(rep.status_code, code, chemin)
            self.assertEqual(rep['X-Robots-Tag'], 'noindex, nofollow, noarchive')
            self.assertEqual(rep['Cache-Control'], 'private, no-store')

    def test_sans_date_prevue_expire_a_la_cloture(self):
        """APUB35 — sans ``date_prevue``, le lien « en route » est servi avant
        la clôture puis rend 404 une fois l'intervention Terminée / Validée."""
        sans_date = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='controle', created_by=self.user,
            technicien=self.user, date_prevue=None)
        token = sans_date.ensure_lien_client_token()
        pub = APIClient()
        resp = pub.get(f'{PUBLIC_BASE}/intervention/{token}/')
        self.assertEqual(resp.status_code, 200, resp.content)
        for statut in (Intervention.Statut.TERMINEE, Intervention.Statut.VALIDEE):
            Intervention.objects.filter(pk=sans_date.pk).update(statut=statut)
            resp = pub.get(f'{PUBLIC_BASE}/intervention/{token}/')
            self.assertEqual(resp.status_code, 404, statut)
            self.assertEqual(resp.data['detail'], 'Lien invalide ou expiré.')
        # Une POSE sans date garde la page du client jusqu'au dossier complet, un
        # jour de grâce compris. Mutant : l'éteindre à « Terminée » ⇒ échec.
        Intervention.objects.filter(pk=sans_date.pk).update(type_intervention='pose')
        chantier = type(self.inst).objects.filter(pk=self.inst.pk)
        Intervention.objects.filter(pk=self.interv.pk).update(
            date_prevue=date.today() - timedelta(days=9))
        for champs, code in (
                ({'statut': 'installe'}, 200),
                ({'statut': 'receptionne', 'date_reception': date.today() - timedelta(days=2)}, 200),
                ({'statut': 'cloture', 'date_cloture': date.today()}, 200),
                ({'date_cloture': date.today() - timedelta(days=2)}, 404)):
            chantier.update(**champs)
            resp = pub.get(f'{PUBLIC_BASE}/intervention/{token}/')
            self.assertEqual(resp.status_code, code, champs)
        chantier.update(statut='installe', date_reception=None, date_cloture=None)
        # Une intervention DATÉE garde la règle « lendemain de la date prévue ».
        Intervention.objects.filter(pk=self.interv.pk).update(
            statut=Intervention.Statut.TERMINEE)
        token_date = self.interv.ensure_lien_client_token()
        resp = pub.get(f'{PUBLIC_BASE}/intervention/{token_date}/')
        self.assertEqual(resp.status_code, 200, resp.content)
