"""YSERV12 — Canal de résolution (à distance / sur site) + taux d'évitement.

Couvre :
  * proposition automatique correcte (sur_site si intervention terminée liée
    existe, sinon à_distance) à la transition RESOLU ;
  * jamais requis rétroactivement (anciens tickets NULL tolérés) ;
  * jamais écrasé si posé explicitement ;
  * KPI taux_resolution_a_distance exact sur fixtures (global + par
    technicien), aucune division par zéro.

Run :
    docker compose exec django_core python manage.py test apps.sav.tests_yserv12 -v 2
"""
from datetime import date

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.roles.models import Role
from apps.crm.models import Client
from apps.installations.models import Installation, Intervention
from apps.sav.models import Ticket
from apps.sav.selectors import taux_resolution_a_distance
from apps.sav.tests_ydocf1 import MOTIFS

User = get_user_model()


def make_company(slug='sav-yserv12', nom='Sav Co YSERV12'):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class YSERV12CanalResolutionTest(TestCase):
    def setUp(self):
        self.company = make_company()
        self.admin = User.objects.create_user(
            username='yserv12_admin', password='x', role_legacy='admin',
            company=self.company)
        self.tech = User.objects.create_user(
            username='yserv12_tech', password='x', role_legacy='employe',
            company=self.company)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='YSERV12',
            email='yserv12-client@example.invalid')
        self.inst = Installation.objects.create(
            company=self.company, reference='CHT-YSERV12', client=self.client_obj)

    def _ticket(self, ref, statut=Ticket.Statut.EN_COURS, technicien=None):
        return Ticket.objects.create(
            company=self.company, reference=ref, client=self.client_obj,
            installation=self.inst, statut=statut,
            technicien_responsable=technicien, created_by=self.admin)

    def test_proposition_a_distance_sans_intervention(self):
        ticket = self._ticket('SAV-YSERV12-1')
        self.assertEqual(
            ticket.canal_resolution_propose(), Ticket.CanalResolution.A_DISTANCE)

    def test_proposition_sur_site_avec_intervention_terminee(self):
        ticket = self._ticket('SAV-YSERV12-2')
        Intervention.objects.create(
            company=self.company, installation=self.inst, ticket=ticket,
            type_intervention=Intervention.Type.DEPANNAGE,
            statut=Intervention.Statut.TERMINEE, created_by=self.admin)
        self.assertEqual(
            ticket.canal_resolution_propose(), Ticket.CanalResolution.SUR_SITE)

    def test_transition_resolu_applique_proposition(self):
        # YDOCF1 — la transition passe par l'action guardée `resoudre`.
        ticket = self._ticket('SAV-YSERV12-3')
        api = auth(self.admin)
        resp = api.post(
            f'/api/django/sav/tickets/{ticket.pk}/resoudre/', MOTIFS, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        ticket.refresh_from_db()
        # Ni visite terminée ni choix dit : « à distance » n'est pas deviné
        # (ce canal décide de ce que le client lit et paie).
        self.assertIsNone(ticket.canal_resolution)
        ticket = self._ticket('SAV-YSERV12-3B')
        Intervention.objects.create(
            company=self.company, installation=self.inst, ticket=ticket,
            type_intervention=Intervention.Type.DEPANNAGE,
            statut=Intervention.Statut.TERMINEE, created_by=self.admin)
        api.post(f'/api/django/sav/tickets/{ticket.pk}/resoudre/', MOTIFS,
                 format='json')
        ticket.refresh_from_db()
        self.assertEqual(
            ticket.canal_resolution, Ticket.CanalResolution.SUR_SITE)

    def test_jamais_ecrase_si_pose_explicitement(self):
        ticket = self._ticket('SAV-YSERV12-4')
        api = auth(self.admin)
        resp = api.post(f'/api/django/sav/tickets/{ticket.pk}/resoudre/', {
            'canal_resolution': 'sur_site', **MOTIFS,
        }, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        ticket.refresh_from_db()
        self.assertEqual(ticket.canal_resolution, Ticket.CanalResolution.SUR_SITE)

    def test_ancien_ticket_null_tolere(self):
        ticket = self._ticket('SAV-YSERV12-5', statut=Ticket.Statut.RESOLU)
        self.assertIsNone(ticket.canal_resolution)

    def test_kpi_exact_sur_fixtures(self):
        t1 = self._ticket(
            'SAV-YSERV12-K1', statut=Ticket.Statut.RESOLU, technicien=self.tech)
        t1.canal_resolution = Ticket.CanalResolution.A_DISTANCE
        t1.date_resolution = date(2026, 3, 1)
        t1.save(update_fields=['canal_resolution', 'date_resolution'])
        t2 = self._ticket(
            'SAV-YSERV12-K2', statut=Ticket.Statut.CLOTURE, technicien=self.tech)
        t2.canal_resolution = Ticket.CanalResolution.SUR_SITE
        t2.date_resolution = date(2026, 3, 2)
        t2.save(update_fields=['canal_resolution', 'date_resolution'])
        # Ticket sans canal renseigné (ancien) : exclu du dénominateur.
        self._ticket('SAV-YSERV12-K3', statut=Ticket.Statut.RESOLU)

        result = taux_resolution_a_distance(
            self.company, date_debut=date(2026, 1, 1),
            date_fin=date(2026, 12, 31), group_by_technicien=True)
        self.assertEqual(result['global']['resolus'], 2)
        self.assertEqual(result['global']['a_distance'], 1)
        self.assertEqual(result['global']['taux_pct'], 50.0)

    def test_kpi_aucune_division_par_zero(self):
        result = taux_resolution_a_distance(self.company)
        self.assertEqual(result['global']['resolus'], 0)
        self.assertIsNone(result['global']['taux_pct'])


class D21RegleADistanceTest(TestCase):
    """D21 / XS-F24 — « Réglé à distance » dès « Nouveau » : un seul geste."""

    setUp = YSERV12CanalResolutionTest.setUp
    _ticket = YSERV12CanalResolutionTest._ticket

    def _url(self, ticket):
        return f'/api/django/sav/tickets/{ticket.pk}/regler-a-distance/'

    def _sans_droit(self, slug='sav-yserv12', nom='d21_lecteur'):
        role = Role.objects.create(
            company=self.company, nom=f'{nom}-role', permissions=['sav_voir'])
        return User.objects.create_user(
            username=nom, password='x', company=self.company, role=role)

    def test_depuis_nouveau_deux_etapes_au_chatter_sans_intervention(self):
        for statut, libelle in ((Ticket.Statut.NOUVEAU, 'Nouveau'),
                                (Ticket.Statut.PLANIFIE, 'Planifié')):
            ticket = self._ticket(f'SAV-D21-{statut}', statut=statut)
            resp = auth(self.admin).post(self._url(ticket), MOTIFS, format='json')
            self.assertEqual(resp.status_code, 200, resp.data)
            ticket.refresh_from_db()
            self.assertEqual(ticket.statut, Ticket.Statut.RESOLU)
            self.assertEqual(ticket.canal_resolution, 'a_distance')
            self.assertIsNotNone(ticket.date_resolution)
            lignes = list(ticket.activites.filter(field='statut')
                          .order_by('pk'))
            self.assertEqual(
                [(a.old_value, a.new_value) for a in lignes],
                [(libelle, 'En cours'), ('En cours', 'Résolu')])
            self.assertEqual({a.user_id for a in lignes}, {self.admin.pk})
            self.assertTrue(all(a.created_at for a in lignes))
            self.assertEqual(ticket.interventions.count(), 0)

    def test_page_publique_sans_etape_intervention(self):
        ticket = self._ticket('SAV-D21-9', statut=Ticket.Statut.PLANIFIE)
        Ticket.objects.filter(pk=ticket.pk).update(
            date_tournee=date(2026, 12, 1))
        auth(self.admin).post(self._url(ticket), MOTIFS, format='json')
        ticket.refresh_from_db()
        url = f'/api/django/public/sav/ticket/{ticket.ensure_share_token()}/'
        resp = APIClient().get(url)
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(
            [(e['cle'], e['etat']) for e in resp.data['etapes']],
            [('recue', 'fait'), ('prise_en_charge', 'fait'),
             ('resolu', 'fait')])

    def test_page_publique_garde_la_visite_reelle(self):
        """Un ancien ticket marqué « à distance » par défaut, mais visité."""
        ticket = self._ticket('SAV-D21-11', statut=Ticket.Statut.RESOLU)
        Ticket.objects.filter(pk=ticket.pk).update(
            canal_resolution='a_distance')
        Intervention.objects.create(
            company=self.company, installation=self.inst, ticket=ticket,
            type_intervention=Intervention.Type.DEPANNAGE,
            statut=Intervention.Statut.SUR_SITE, created_by=self.admin)
        url = f'/api/django/public/sav/ticket/{ticket.ensure_share_token()}/'

        def etapes():
            return [e['cle'] for e in APIClient().get(url).data['etapes']]

        def taux():
            return taux_resolution_a_distance(
                self.company)['global']['a_distance']
        self.assertIn('intervention', etapes())
        self.assertEqual(taux(), 0)
        # Visite annulée, ou seulement prévue : personne ne s'est déplacé.
        for champs in ({'annulee': True},
                       {'annulee': False, 'statut': 'a_preparer'}):
            ticket.interventions.update(**champs)
            self.assertNotIn('intervention', etapes(), champs)
            self.assertEqual(taux(), 1, champs)

    def test_second_envoi_ne_resout_pas_deux_fois(self):
        ticket = self._ticket('SAV-D21-2', statut=Ticket.Statut.NOUVEAU)
        api = auth(self.admin)
        api.post(self._url(ticket), MOTIFS, format='json')
        resp = api.post(self._url(ticket), MOTIFS, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(ticket.activites.filter(field='statut').count(), 2)

    def test_reparation_sur_site_toujours_refusee_depuis_nouveau(self):
        ticket = self._ticket('SAV-D21-3', statut=Ticket.Statut.NOUVEAU)
        resp = auth(self.admin).post(
            f'/api/django/sav/tickets/{ticket.pk}/resoudre/',
            {'canal_resolution': 'sur_site'}, format='json')
        self.assertEqual(resp.status_code, 409, resp.data)
        # Dit quoi faire, sans code technique.
        self.assertIn('démarrez-le', str(resp.data))
        self.assertIn('« À distance »', str(resp.data))
        self.assertNotIn('→', str(resp.data))
        ticket.refresh_from_db()
        self.assertEqual(ticket.statut, Ticket.Statut.NOUVEAU)

    def test_reouvert_le_canal_repart_de_zero(self):
        ticket = self._ticket('SAV-D21-10', statut=Ticket.Statut.NOUVEAU)
        api = auth(self.admin)
        api.post(self._url(ticket), MOTIFS, format='json')
        base = f'/api/django/sav/tickets/{ticket.pk}/'
        resp = api.post(base + 'reouvrir/', {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        ticket.refresh_from_db()
        self.assertIsNone(ticket.canal_resolution)
        # Seconde résolution : jamais comptée « à distance » sans le dire.
        for geste in ('demarrer', 'resoudre'):
            resp = api.post(f'{base}{geste}/', MOTIFS, format='json')
            self.assertEqual(resp.status_code, 200, resp.data)
        ticket.refresh_from_db()
        self.assertEqual(ticket.statut, Ticket.Statut.RESOLU)
        self.assertIsNone(ticket.canal_resolution)

    def test_ticket_annule_ou_deja_resolu_sur_site_refuse(self):
        annule = self._ticket('SAV-D21-4', statut=Ticket.Statut.NOUVEAU)
        annule.annule = True
        annule.save(update_fields=['annule'])
        sur_site = self._ticket('SAV-D21-5', statut=Ticket.Statut.RESOLU)
        for ticket in (annule, sur_site):
            avant = ticket.statut
            resp = auth(self.admin).post(self._url(ticket), MOTIFS, format='json')
            self.assertEqual(resp.status_code, 409, resp.data)
            ticket.refresh_from_db()
            self.assertEqual(ticket.statut, avant)

    def test_droits_et_autre_societe(self):
        ticket = self._ticket('SAV-D21-6', statut=Ticket.Statut.NOUVEAU)
        resp = auth(self._sans_droit()).post(
            self._url(ticket), MOTIFS, format='json')
        self.assertEqual(resp.status_code, 403)
        autre = make_company('sav-d21-autre', 'Autre D21')
        etranger = User.objects.create_user(
            username='d21_etranger', password='x', role_legacy='admin',
            company=autre)
        resp = auth(etranger).post(self._url(ticket), MOTIFS, format='json')
        self.assertEqual(resp.status_code, 404)
        ticket.refresh_from_db()
        self.assertEqual(ticket.statut, Ticket.Statut.NOUVEAU)

    def test_compte_a_part_dans_la_portee(self):
        api = auth(self.admin)
        url = '/api/django/sav/tickets/regles-a-distance/'
        self.assertEqual(api.get(url).data, {'regles_a_distance': 0})
        ticket = self._ticket('SAV-D21-7', statut=Ticket.Statut.NOUVEAU)
        api.post(self._url(ticket), MOTIFS, format='json')
        self._ticket('SAV-D21-8', statut=Ticket.Statut.RESOLU)
        self.assertEqual(api.get(url).data, {'regles_a_distance': 1})
        autre = make_company('sav-d21-autre', 'Autre D21')
        etranger = User.objects.create_user(
            username='d21_etranger2', password='x', role_legacy='admin',
            company=autre)
        self.assertEqual(
            auth(etranger).get(url).data, {'regles_a_distance': 0})
