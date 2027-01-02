"""XSAV5 — SLA en jours ouvrés + pause « en attente client ».

Couvre :
  * OFF (défaut) : sla_due_at calendaire, byte-identique à avant XSAV5 ;
  * ON : sla_due_at saute le week-end (jours ouvrés via core.calendar) ;
  * pause 3 jours → échéance effective décalée de 3 jours ;
  * idempotence des actions attente-client / reprendre ;
  * cross-tenant 404 ; migration additive (défauts OFF/0).

Run :
    docker compose exec django_core python manage.py test apps.sav.tests_xsav5 -v 2
"""
from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client
from apps.installations.models import Installation
from apps.roles.models import Role
from apps.sav.models import SavSlaSettings, Ticket
from core.conflit_etat import ConflitEtat

User = get_user_model()


def make_company(slug='sav-xsav5', nom='Sav Co XSAV5'):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class XSAV5WorkingDaysSlaTest(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = User.objects.create_user(
            username='xsav5_admin', password='x', role_legacy='admin',
            company=self.company)
        self.api = auth(self.user)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='Test',
            email='xsav5-client@example.invalid')
        self.inst = Installation.objects.create(
            company=self.company, reference='CHT-XSAV5', client=self.client_obj)

    def test_off_par_defaut_calcul_calendaire_inchange(self):
        sla = SavSlaSettings.get(self.company)
        sla.sla_breach_enabled = True
        sla.sla_resolution_days = 3
        sla.save(update_fields=['sla_breach_enabled', 'sla_resolution_days'])
        self.assertFalse(sla.sla_jours_ouvres)

        # Vendredi 2024-05-03 + 3 jours calendaires = lundi 2024-05-06.
        resp = self.api.post('/api/django/sav/tickets/', {
            'description': 'Panne signalée',
            'client': self.client_obj.id, 'installation': self.inst.id,
            'date_ouverture': '2024-05-03',
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        self.assertEqual(resp.data['sla_due_at'], '2024-05-06')

    def test_on_saute_le_weekend(self):
        sla = SavSlaSettings.get(self.company)
        sla.sla_breach_enabled = True
        sla.sla_resolution_days = 3
        sla.sla_jours_ouvres = True
        sla.save(update_fields=[
            'sla_breach_enabled', 'sla_resolution_days', 'sla_jours_ouvres'])

        # Vendredi 2024-05-03 + 3 jours OUVRÉS = mercredi 2024-05-08
        # (lun 06, mar 07, mer 08 — sam/dim sautés).
        resp = self.api.post('/api/django/sav/tickets/', {
            'description': 'Panne signalée',
            'client': self.client_obj.id, 'installation': self.inst.id,
            'date_ouverture': '2024-05-03',
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        self.assertEqual(resp.data['sla_due_at'], '2024-05-08')


class XSAV5PauseTest(TestCase):
    def setUp(self):
        self.company = make_company(slug='sav-xsav5-pause')
        self.user = User.objects.create_user(
            username='xsav5_pause_admin', password='x', role_legacy='admin',
            company=self.company)
        self.api = auth(self.user)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='Test',
            email='xsav5-pause-client@example.invalid')
        self.inst = Installation.objects.create(
            company=self.company, reference='CHT-XSAV5-P', client=self.client_obj)
        self.ticket = Ticket.objects.create(
            company=self.company, reference='SAV-XSAV5-1',
            client=self.client_obj, installation=self.inst,
            type=Ticket.Type.CORRECTIF,
            sla_due_at=date(2024, 6, 10), created_by=self.user)

    def test_pause_3_jours_decale_echeance_de_3_jours(self):
        resp = self.api.post(
            f'/api/django/sav/tickets/{self.ticket.pk}/attente-client/',
            {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertTrue(resp.data['en_attente_client'])

        self.ticket.refresh_from_db()
        today = self.ticket.attente_depuis + timedelta(days=3)
        # Reprise 3 jours plus tard (date injectée).
        self.ticket.reprendre_apres_attente(today=today)
        self.ticket.save(update_fields=[
            'en_attente_client', 'attente_depuis', 'jours_pause'])
        self.assertEqual(self.ticket.jours_pause, 3)
        self.assertEqual(
            self.ticket.sla_due_at_effectif(), date(2024, 6, 13))

    def test_idempotent_attente_deux_fois(self):
        resp1 = self.api.post(
            f'/api/django/sav/tickets/{self.ticket.pk}/attente-client/',
            {}, format='json')
        depuis1 = resp1.data['attente_depuis']
        resp2 = self.api.post(
            f'/api/django/sav/tickets/{self.ticket.pk}/attente-client/',
            {}, format='json')
        self.assertEqual(resp2.data['attente_depuis'], depuis1)

    def test_reprendre_sans_pause_active_no_op(self):
        resp = self.api.post(
            f'/api/django/sav/tickets/{self.ticket.pk}/reprendre/',
            {}, format='json')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['jours_pause'], 0)

    def test_off_sans_pause_echeance_effective_egale_brute(self):
        self.assertEqual(
            self.ticket.sla_due_at_effectif(), self.ticket.sla_due_at)

    def test_cross_tenant_404(self):
        other = make_company(slug='sav-xsav5-other', nom='Other Co')
        other_user = User.objects.create_user(
            username='xsav5_other', password='x', role_legacy='admin',
            company=other)
        other_api = auth(other_user)
        resp = other_api.post(
            f'/api/django/sav/tickets/{self.ticket.pk}/attente-client/',
            {}, format='json')
        self.assertEqual(resp.status_code, 404)

    def test_migration_defauts_off(self):
        other = make_company(slug='sav-xsav5-mig', nom='Sav Co XSAV5 Mig')
        sla = SavSlaSettings.get(other)
        self.assertFalse(sla.sla_jours_ouvres)
        t = Ticket.objects.create(
            company=other, reference='SAV-XSAV5-MIG-1',
            client=Client.objects.create(
                company=other, nom='X', prenom='Y', email='xy@example.invalid'),
            type=Ticket.Type.CORRECTIF, created_by=self.user)
        self.assertFalse(t.en_attente_client)
        self.assertEqual(t.jours_pause, 0)

    def test_pause_ignoree_dans_breach_pendant_attente(self):
        """Un ticket en pause dont l'échéance brute est aujourd'hui ne doit
        pas basculer en breach tant que la pause absorbe le retard."""
        self.ticket.statut = Ticket.Statut.EN_COURS
        self.ticket.sla_due_at = timezone.localdate() - timedelta(days=1)
        self.ticket.en_attente_client = True
        self.ticket.attente_depuis = timezone.localdate() - timedelta(days=5)
        self.ticket.save(update_fields=[
            'statut', 'sla_due_at', 'en_attente_client', 'attente_depuis'])
        self.ticket.recompute_sla_breach()
        self.assertFalse(self.ticket.sla_breach)


class D5AttenteMotifTest(TestCase):
    """D5 / XS-F3 — mise en attente avec motif et date « à revoir le ».

    Seul le motif ``client`` arrête le délai ; pièce, fabricant et retour à
    prévoir laissent le délai courir."""

    def setUp(self):
        self.company = make_company(slug='sav-xsav5-d5')
        self.user = User.objects.create_user(
            username='xsav5_d5_admin', password='x', role_legacy='admin',
            company=self.company)
        self.api = auth(self.user)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='D5',
            email='xsav5-d5@example.invalid')
        self.ticket = Ticket.objects.create(
            company=self.company, reference='SAV-XSAV5-D5',
            client=self.client_obj, type=Ticket.Type.CORRECTIF,
            statut=Ticket.Statut.EN_COURS,
            sla_due_at=date(2024, 6, 10), created_by=self.user)
        self.aujourdhui = timezone.localdate()
        self.retour = self.aujourdhui + timedelta(days=4)

    def _post(self, action, corps, api=None):
        return (api or self.api).post(
            f'/api/django/sav/tickets/{self.ticket.pk}/{action}/',
            corps, format='json')

    def _attendre(self, motif, retour=None):
        resp = self._post('attente-client', {
            'motif': motif,
            'retour_le': (retour or self.retour).isoformat()})
        self.assertEqual(resp.status_code, 200, resp.content)
        self.ticket.refresh_from_db()
        return resp

    def _reculer_attente(self, jours):
        Ticket.objects.filter(pk=self.ticket.pk).update(
            attente_depuis=self.aujourdhui - timedelta(days=jours))

    def _assert_plus_d_attente(self):
        self.ticket.refresh_from_db()
        self.assertFalse(self.ticket.en_attente_client)
        self.assertIsNone(self.ticket.attente_motif)
        self.assertIsNone(self.ticket.attente_retour_le)
        self.assertIsNone(self.ticket.attente_depuis)

    def test_motifs_internes_laissent_courir_le_delai(self):
        for motif in ('piece', 'fabricant', 'retour'):
            with self.subTest(motif=motif):
                resp = self._attendre(motif)
                self.assertEqual(resp.data['attente_motif'], motif)
                self.assertEqual(resp.data['attente_retour_le'],
                                 self.retour.isoformat())
                self.assertFalse(self.ticket.en_attente_client)
                self.assertEqual(self.ticket.attente_depuis, self.aujourdhui)
                self.assertEqual(self.ticket.sla_due_at_effectif(),
                                 date(2024, 6, 10))

    def test_motif_client_met_le_delai_en_pause(self):
        self._attendre('client')
        self.assertTrue(self.ticket.en_attente_client)
        self.assertEqual(self.ticket.attente_motif, 'client')
        self.assertEqual(self.ticket.attente_retour_le, self.retour)

    def test_appel_sans_motif_reste_une_attente_client(self):
        resp = self._post('attente-client', {})
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertTrue(resp.data['en_attente_client'])
        self.assertEqual(resp.data['attente_motif'], 'client')
        self.assertIsNone(resp.data['attente_retour_le'])

    def test_historique_porte_motif_date_et_auteur(self):
        self._attendre('fabricant')
        note = self.ticket.activites.filter(kind='note').latest('pk')
        self.assertIn('Fabricant', note.body)
        self.assertIn(self.retour.strftime('%d/%m/%Y'), note.body)
        self.assertEqual(note.user, self.user)

    def test_saisie_refusee_en_francais(self):
        hier = (self.aujourdhui - timedelta(days=1)).isoformat()
        cas = [
            ({'motif': 'piece', 'retour_le': hier}, 'retour_le', 409),
            ({'motif': 'piece'}, 'retour_le', 400),
            ({'motif': 'client'}, 'retour_le', 400),
            ({'motif': 'meteo', 'retour_le': self.retour.isoformat()}, 'motif', 400),
        ]
        for corps, champ, code in cas:
            with self.subTest(corps=corps):
                resp = self._post('attente-client', corps)
                self.assertEqual(resp.status_code, code, resp.content)
                self.assertIn(champ, resp.data)
        self.assertIn('à revoir le', str(
            self._post('attente-client', {'motif': 'piece'}).data).lower())
        self.ticket.refresh_from_db()
        self.assertIsNone(self.ticket.attente_motif)
        self.assertFalse(self.ticket.en_attente_client)

    def test_le_schema_publie_les_seuls_motifs_acceptes(self):
        """api-fuzz-pr 02/01 : un texte libre était promis, ``''`` répondait 400."""
        import re

        from django.urls import include, path
        from drf_spectacular.generators import SchemaGenerator

        from apps.sav import urls as sav_urls
        schema = SchemaGenerator(patterns=[
            path('api/django/sav/', include(sav_urls))]).get_schema(request=None, public=True)
        motif = schema['components']['schemas']['MiseEnAttenteRequeteRequest']['properties']['motif']
        for valeur in Ticket.AttenteMotif.values:
            self.assertRegex(valeur, motif['pattern'])
        for valeur in ('', 'autre', 'clients'):
            self.assertIsNone(re.search(motif['pattern'], valeur), valeur)

    def test_geste_juge_l_etat_a_jour_sous_verrou(self):
        from apps.sav import attente
        perime = Ticket.objects.get(pk=self.ticket.pk)
        Ticket.objects.filter(pk=self.ticket.pk).update(
            statut=Ticket.Statut.RESOLU)
        with CaptureQueriesContext(connection) as requetes:
            with self.assertRaises(ConflitEtat):
                attente.mettre_en_attente(perime, self.user, {
                    'motif': 'piece', 'retour_le': self.retour.isoformat()})
        self.assertTrue(any('FOR UPDATE' in q['sql']
                            for q in requetes.captured_queries))

    def test_demain_dit_le_prochain_jour_travaille(self):
        url = '/api/django/sav/jour-travaille/'
        for jour, travaille, prochain in (
                ('2027-06-04', True, '2027-06-04'),
                ('2027-06-06', False, '2027-06-07')):
            r = self.api.get(url, {'date': jour})
            self.assertEqual(r.json(), {
                'date': jour, 'travaille': travaille, 'prochain': prochain})
        self.assertEqual(self.api.get(url).json()['date'],
                         (self.aujourdhui + timedelta(days=1)).isoformat())
        self.assertEqual(self.api.get(url, {'date': '9999-12-31'}).status_code, 200)
        self.assertEqual(self.api.get(url, {'date': 'demain'}).status_code, 400)

    def test_aujourd_hui_est_accepte(self):
        self._attendre('retour', self.aujourdhui)

    def test_de_client_a_fabricant_clot_la_pause(self):
        self._attendre('client')
        self._reculer_attente(3)
        self._attendre('fabricant')
        self.assertFalse(self.ticket.en_attente_client)
        self.assertEqual(self.ticket.jours_pause, 3)
        self.assertEqual(self.ticket.attente_depuis, self.aujourdhui)

    def test_de_piece_a_client_la_pause_demarre_aujourd_hui(self):
        self._attendre('piece')
        self._reculer_attente(5)
        self._attendre('client')
        self.assertTrue(self.ticket.en_attente_client)
        self.assertEqual(self.ticket.attente_depuis, self.aujourdhui)
        self.assertEqual(self.ticket.jours_pause, 0)

    def test_reprise_d_une_attente_interne_ne_cumule_rien(self):
        self._attendre('piece')
        self._reculer_attente(5)
        resp = self._post('reprendre', {})
        self.assertEqual(resp.status_code, 200, resp.content)
        self._assert_plus_d_attente()
        self.assertEqual(self.ticket.jours_pause, 0)

    def test_reprise_d_une_attente_client_cumule_la_pause(self):
        self._attendre('client')
        self._reculer_attente(2)
        self.assertEqual(self._post('reprendre', {}).status_code, 200)
        self._assert_plus_d_attente()
        self.assertEqual(self.ticket.jours_pause, 2)

    def test_resoudre_cloturer_annuler_met_fin_a_l_attente(self):
        for statut in (Ticket.Statut.RESOLU, Ticket.Statut.CLOTURE):
            with self.subTest(statut=statut):
                Ticket.objects.filter(pk=self.ticket.pk).update(
                    statut=Ticket.Statut.EN_COURS)
                self.ticket.refresh_from_db()
                self._attendre('piece')
                self.ticket.statut = statut
                self.ticket.save(update_fields=['statut'])
                self._assert_plus_d_attente()
        Ticket.objects.filter(pk=self.ticket.pk).update(
            statut=Ticket.Statut.EN_COURS)
        self._attendre('client')
        self._reculer_attente(2)
        resp = self._post('annuler', {'motif': 'Doublon'})
        self.assertEqual(resp.status_code, 200, resp.content)
        self._assert_plus_d_attente()
        self.assertEqual(self.ticket.jours_pause, 2)

    def test_ticket_clos_409(self):
        Ticket.objects.filter(pk=self.ticket.pk).update(
            statut=Ticket.Statut.CLOTURE)
        resp = self._post('attente-client', {
            'motif': 'piece', 'retour_le': self.retour.isoformat()})
        self.assertEqual(resp.status_code, 409, resp.content)

    def test_role_sans_droit_403_et_autre_societe_404(self):
        lecteur = User.objects.create_user(
            username='xsav5_d5_lecteur', password='x', company=self.company,
            role=Role.objects.create(
                company=self.company, nom='Lecture', permissions=['sav_voir']))
        autre = User.objects.create_user(
            username='xsav5_d5_autre', password='x', role_legacy='admin',
            company=make_company(slug='sav-xsav5-d5b', nom='Autre D5'))
        corps = {'motif': 'piece', 'retour_le': self.retour.isoformat()}
        for action in ('attente-client', 'reprendre'):
            with self.subTest(action=action):
                self.assertEqual(
                    self._post(action, corps, auth(lecteur)).status_code, 403)
                self.assertEqual(
                    self._post(action, corps, auth(autre)).status_code, 404)
