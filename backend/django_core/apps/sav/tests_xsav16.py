"""XSAV16 — Journal d'immobilisation (downtime) + disponibilité %.

Couvre :
  * chevauchement refusé (fenêtre en cours, et fenêtre close qui couvre le
    nouveau début) ;
  * disponibilité % correcte sur fixtures datées ;
  * la clôture du ticket referme automatiquement (idempotent) le downtime lié.

Run :
    docker compose exec django_core python manage.py test apps.sav.tests_xsav16 -v 2
"""
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client
from apps.installations.models import Installation
from apps.roles.models import Role
from apps.stock.models import Produit
from apps.sav.models import Equipement, Ticket
from apps.sav.services import (
    DowntimeOverlapError, disponibilite_equipement, ouvrir_downtime,
)
from apps.sav.tests_ydocf1 import MOTIFS

User = get_user_model()


def make_company(slug='sav-xsav16', nom='Sav Co XSAV16'):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class XSAV16DowntimeTest(TestCase):
    def setUp(self):
        self.company = make_company()
        self.admin = User.objects.create_user(
            username='xsav16_admin', password='x', role_legacy='admin',
            company=self.company)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='Test',
            email='xsav16-client@example.invalid')
        self.inst = Installation.objects.create(
            company=self.company, reference='CHT-XSAV16', client=self.client_obj)
        self.produit = Produit.objects.create(
            company=self.company, nom='Onduleur DT', sku='OND-DT-XSAV16',
            prix_achat=300, prix_vente=600)
        self.equip = Equipement.objects.create(
            company=self.company, produit=self.produit, installation=self.inst,
            created_by=self.admin)

    def _ticket(self):
        return Ticket.objects.create(
            company=self.company, reference=f'SAV-XSAV16-{Ticket.objects.count()}',
            client=self.client_obj, installation=self.inst,
            equipement=self.equip, type=Ticket.Type.CORRECTIF,
            created_by=self.admin)

    # ── Chevauchement refusé ─────────────────────────────────────────────────

    def test_chevauchement_fenetre_en_cours_refuse(self):
        now = timezone.now()
        ouvrir_downtime(company=self.company, equipement=self.equip, debut=now)
        with self.assertRaises(DowntimeOverlapError):
            ouvrir_downtime(
                company=self.company, equipement=self.equip,
                debut=now + timedelta(hours=1))

    def test_chevauchement_fenetre_close_refuse(self):
        base = timezone.now() - timedelta(days=10)
        dt = ouvrir_downtime(
            company=self.company, equipement=self.equip, debut=base)
        dt.clore(fin=base + timedelta(days=2))
        with self.assertRaises(DowntimeOverlapError):
            ouvrir_downtime(
                company=self.company, equipement=self.equip,
                debut=base + timedelta(days=1))

    def test_nouvelle_fenetre_apres_cloture_acceptee(self):
        base = timezone.now() - timedelta(days=10)
        dt = ouvrir_downtime(
            company=self.company, equipement=self.equip, debut=base)
        dt.clore(fin=base + timedelta(days=2))
        # Nouvelle fenêtre après la fermeture (pas de chevauchement).
        dt2 = ouvrir_downtime(
            company=self.company, equipement=self.equip,
            debut=base + timedelta(days=3))
        self.assertIsNotNone(dt2.id)

    # ── Disponibilité % ──────────────────────────────────────────────────────

    def test_disponibilite_correcte_sur_fixtures(self):
        debut_periode = timezone.now() - timedelta(days=30)
        fin_periode = timezone.now()
        # 30 jours = 720h ; downtime de 72h (3 jours) dans la période.
        dt_debut = debut_periode + timedelta(days=10)
        dt = ouvrir_downtime(
            company=self.company, equipement=self.equip, debut=dt_debut)
        dt.clore(fin=dt_debut + timedelta(hours=72))

        data = disponibilite_equipement(
            self.equip, debut_periode=debut_periode, fin_periode=fin_periode)
        self.assertAlmostEqual(data['duree_periode_heures'], 720, delta=1)
        self.assertAlmostEqual(data['duree_downtime_heures'], 72, delta=0.1)
        # dispo % = (1 - 72/720) * 100 = 90.0
        self.assertAlmostEqual(data['disponibilite_pct'], 90.0, delta=0.1)

    def test_disponibilite_100_sans_downtime(self):
        debut_periode = timezone.now() - timedelta(days=30)
        fin_periode = timezone.now()
        data = disponibilite_equipement(
            self.equip, debut_periode=debut_periode, fin_periode=fin_periode)
        self.assertEqual(data['disponibilite_pct'], 100.0)

    def test_disponibilite_installation_union(self):
        """AMON43 — deux équipements arrêtés en même temps comptent une fois."""
        from apps.sav.selectors_supervision import disponibilite_installation
        fin_periode = timezone.now()
        debut_periode = fin_periode - timedelta(days=10)
        second = Equipement.objects.create(
            company=self.company, produit=self.produit, installation=self.inst,
            created_by=self.admin)
        dt = ouvrir_downtime(company=self.company, equipement=self.equip,
                             debut=debut_periode + timedelta(days=1))
        dt.clore(fin=debut_periode + timedelta(days=3))
        dt = ouvrir_downtime(company=self.company, equipement=second,
                             debut=debut_periode + timedelta(days=2))
        dt.clore(fin=debut_periode + timedelta(days=4))
        # Union = jours 1 à 4 = 3 jours sur 10 → 70 %.
        self.assertAlmostEqual(disponibilite_installation(
            self.company, self.inst.pk, debut=debut_periode,
            fin=fin_periode), 70.0, delta=0.01)
        sans = Installation.objects.create(
            company=self.company, reference='CHT-XSAV16-B',
            client=self.client_obj)
        self.assertIsNone(disponibilite_installation(
            self.company, sans.pk, debut=debut_periode, fin=fin_periode))

    # ── Clôture ticket ferme le downtime lié ────────────────────────────────

    def test_cloture_ticket_ferme_downtime_lie(self):
        # YDOCF1 — machine d'états gardée : NOUVEAU → RESOLU direct n'est
        # plus permis, passer par `demarrer` (→ EN_COURS) d'abord.
        ticket = self._ticket()
        dt = ouvrir_downtime(
            company=self.company, equipement=self.equip,
            debut=timezone.now() - timedelta(hours=5), ticket=ticket)
        self.assertIsNone(dt.fin)

        api = auth(self.admin)
        api.post(f'/api/django/sav/tickets/{ticket.id}/demarrer/',
                 {}, format='json')
        resp = api.post(f'/api/django/sav/tickets/{ticket.id}/resoudre/',
                        MOTIFS, format='json')
        self.assertEqual(resp.status_code, 200, resp.content)
        dt.refresh_from_db()
        self.assertIsNotNone(dt.fin)

    def test_cloture_ticket_idempotente_ne_recree_pas_erreur(self):
        ticket = self._ticket()
        dt = ouvrir_downtime(
            company=self.company, equipement=self.equip,
            debut=timezone.now() - timedelta(hours=5), ticket=ticket)
        api = auth(self.admin)
        api.post(f'/api/django/sav/tickets/{ticket.id}/demarrer/',
                 {}, format='json')
        api.post(f'/api/django/sav/tickets/{ticket.id}/resoudre/',
                 MOTIFS, format='json')
        dt.refresh_from_db()
        fin_apres_premiere_cloture = dt.fin
        # Seconde transition (résolu → clôturé) -> ne doit pas planter ni
        # changer fin (le downtime est déjà clos).
        resp = api.post(f'/api/django/sav/tickets/{ticket.id}/cloturer/',
                        {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.content)
        dt.refresh_from_db()
        self.assertEqual(dt.fin, fin_apres_premiere_cloture)

    # ── API downtime sur l'équipement ────────────────────────────────────────

    def test_api_ouvre_et_liste_downtime(self):
        api = auth(self.admin)
        resp = api.post(
            f'/api/django/sav/equipements/{self.equip.id}/downtime/',
            {'motif': 'Panne onduleur'})
        self.assertEqual(resp.status_code, 201, resp.content)
        self.assertTrue(resp.data['en_cours'])

        resp = api.get(f'/api/django/sav/equipements/{self.equip.id}/downtime/')
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(len(resp.data), 1)

    def test_api_downtime_corps_invalide_400_et_formulaire_415(self):
        # api-fuzz ERR-ENF11-FUZZ-SAV (500 sur POST downtime en formulaire) :
        # un corps mal typé répond 400 nommé, un formulaire 415 (JSON seul).
        api = auth(self.admin)
        url = f'/api/django/sav/equipements/{self.equip.id}/downtime/'
        for corps in ({'debut': 'pas-une-date'}, {'ticket': 'abc'},
                      {'ticket': 0}):
            resp = api.post(url, corps, format='json')
            self.assertEqual(resp.status_code, 400, (corps, resp.content))
        resp = api.post(url, {'motif': 'x'}, format='multipart')
        self.assertEqual(resp.status_code, 415, resp.content)
        self.assertFalse(self.equip.downtimes.exists())

    def test_api_ouvre_refuse_chevauchement(self):
        api = auth(self.admin)
        resp = api.post(
            f'/api/django/sav/equipements/{self.equip.id}/downtime/',
            {'motif': 'Panne 1'})
        self.assertEqual(resp.status_code, 201, resp.content)
        resp2 = api.post(
            f'/api/django/sav/equipements/{self.equip.id}/downtime/',
            {'motif': 'Panne 2'})
        # ERR-ENF11-FUZZ-SAV : chevauchement = refus d'état, 409.
        self.assertEqual(resp2.status_code, 409, resp2.content)

    def test_api_disponibilite_endpoint(self):
        api = auth(self.admin)
        resp = api.get(
            f'/api/django/sav/equipements/{self.equip.id}/disponibilite/')
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertIn('disponibilite_pct', resp.data)

    def test_disponibilite_dates_invalides_refusees_400(self):
        # api-fuzz ERR-ENF11-FUZZ-SAV : une date illisible n'est plus ignorée
        # (période par défaut) — 400 nommé ; vide = borne par défaut.
        api = auth(self.admin)
        url = f'/api/django/sav/equipements/{self.equip.id}/disponibilite/'
        for requete in ('?fin=hier', '?debut=2026-13-45', '?debut=2026-1-1'):
            resp = api.get(url + requete)
            self.assertEqual(resp.status_code, 400, (requete, resp.content))
        self.assertEqual(api.get(url + '?debut=&fin=').status_code, 200)

    def test_disponibilite_premier_jour_du_calendrier_200(self):
        # api-fuzz-full 27/10 (ENF11) : `fin=0001-01-01` faisait déborder le
        # début par défaut (`fin − 30 j`, OverflowError → 500), même avec un
        # `debut` fourni. Deux dates valides au schéma : la période est servie.
        api = auth(self.admin)
        url = f'/api/django/sav/equipements/{self.equip.id}/disponibilite/'
        for requete in ('?debut=0001-01-01&fin=0001-01-01', '?fin=0001-01-01',
                        '?debut=0001-01-01&fin=0001-01-02',
                        '?debut=9999-12-31&fin=9999-12-31'):
            resp = api.get(url + requete)
            self.assertEqual(resp.status_code, 200, (requete, resp.content))
            self.assertIn('disponibilite_pct', resp.data)

    def test_api_downtime_nul_ticket_inconnu_et_schema_publie(self):
        # api-fuzz-full 24/10 : NUL dans ``motif`` (publié sans motif -> 400
        # sur un corps « conforme ») ; un ticket inconnu est un 404, pas un 400.
        import json
        from django.urls import include, path
        from drf_spectacular.generators import SchemaGenerator

        from apps.sav import urls as sav_urls
        api = auth(self.admin)
        url = f'/api/django/sav/equipements/{self.equip.id}/downtime/'
        resp = api.post(url, json.dumps({'motif': 'a\u0000b'}),
                        content_type='application/json')
        self.assertEqual(resp.status_code, 400, resp.content)
        resp = api.post(url, {'ticket': 2147483000}, format='json')
        self.assertEqual(resp.status_code, 404, resp.content)
        self.assertFalse(self.equip.downtimes.exists())
        schema = SchemaGenerator(patterns=[
            path('api/django/sav/', include(sav_urls)),
        ]).get_schema(request=None, public=True)
        composants = schema['components']['schemas']
        self.assertIn('u0000', json.dumps(
            composants['SavDowntimeRequeteRequest']['properties']['motif']))
        self.assertIn('u0000', json.dumps(
            composants['TicketRequest']['properties']['instructions']))

    def test_api_cloturer_downtime_corps_non_objet_et_fin_invalide_400(self):
        # api-fuzz ERR-ENF11-FUZZ-SAV (500 : corps entier -> ``int`` sans
        # ``.get``) : un corps non objet ou une ``fin`` illisible = 400.
        dt = ouvrir_downtime(
            company=self.company, equipement=self.equip,
            debut=timezone.now() - timedelta(hours=2))
        api = auth(self.admin)
        url = (f'/api/django/sav/equipements/{self.equip.id}'
               f'/downtime/{dt.id}/cloturer/')
        for corps in (-4611686018427387905, [1], {'fin': 'pas-une-date'},
                      {'fin': 12}, {'fin': '2026-13-45T00:00:00'}):
            resp = api.post(url, corps, format='json')
            self.assertEqual(resp.status_code, 400, (corps, resp.content))
        dt.refresh_from_db()
        self.assertIsNone(dt.fin)

    def test_api_cloturer_downtime_decalage_hors_postgres_200(self):
        # ENF11 (nocturne 41958593088, cp6rAe) : « +22:09 » est lu par Python
        # mais refusé par PostgreSQL (500) — l'instant est rangé en UTC.
        dt = ouvrir_downtime(
            company=self.company, equipement=self.equip,
            debut=timezone.now() - timedelta(hours=2))
        resp = auth(self.admin).post(
            f'/api/django/sav/equipements/{self.equip.id}'
            f'/downtime/{dt.id}/cloturer/',
            {'fin': '9665-07-05T10:57:55.8+22:09'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.content)
        dt.refresh_from_db()
        self.assertEqual(dt.fin.utcoffset(), timedelta(0))
        self.assertEqual((dt.fin.year, dt.fin.month, dt.fin.day, dt.fin.hour),
                         (9665, 7, 4, 12))


class SuiviEquipementParRoleTest(TestCase):
    """D7 — immobilisations et relevés : tout compte qui gère les tickets OU
    les équipements, technicien compris."""

    def setUp(self):
        self.company = make_company('sav-d7', 'Sav D7')
        client = Client.objects.create(
            company=self.company, nom='Client', prenom='D7',
            email='d7-client@example.invalid')
        inst = Installation.objects.create(
            company=self.company, reference='CHT-D7', client=client)
        produit = Produit.objects.create(
            company=self.company, nom='Pompe D7', sku='POMPE-D7',
            prix_achat=1, prix_vente=2)
        self.equip = Equipement.objects.create(
            company=self.company, produit=produit, installation=inst)
        self.base = f'/api/django/sav/equipements/{self.equip.pk}'

    def _compte(self, username, permissions, company=None):
        company = company or self.company
        return User.objects.create_user(
            username=username, password='x', company=company,
            role=Role.objects.create(
                company=company, nom=username, permissions=permissions))

    def _saisir(self, user):
        """Relevé, ouverture puis clôture d'une immobilisation : les statuts."""
        api = auth(user)
        releve = api.post(f'{self.base}/releves-compteur/',
                          {'type': 'heures', 'valeur': '12'}, format='json')
        ouvert = api.post(f'{self.base}/downtime/', {}, format='json')
        pk = ouvert.data.get('id', 0) if ouvert.status_code == 201 else 0
        clos = api.post(
            f'{self.base}/downtime/{pk}/cloturer/', {}, format='json')
        return [releve.status_code, ouvert.status_code, clos.status_code,
                api.get(f'{self.base}/releves-compteur/').status_code,
                api.get(f'{self.base}/downtime/').status_code]

    def test_technicien_et_gestionnaire_du_parc_saisissent(self):
        for nom, droits in (
                ('d7_tech', ['sav_voir', 'sav_gerer', 'equipement_voir']),
                ('d7_parc', ['equipement_voir', 'equipement_gerer'])):
            self.assertEqual(self._saisir(self._compte(nom, droits)),
                             [201, 201, 200, 200, 200], nom)

    def test_lecture_seule_et_sans_role_refuses(self):
        lecteur = self._compte('d7_lecteur', ['sav_voir', 'equipement_voir'])
        sans_role = User.objects.create_user(
            username='d7_sans_role', password='x', company=self.company,
            role_legacy='normal')
        for user in (lecteur, sans_role):
            self.assertEqual(self._saisir(user), [403] * 5, user.username)

    def test_autre_societe_introuvable(self):
        autre = make_company('sav-d7-b', 'Sav D7 B')
        tech = self._compte('d7_autre', ['sav_gerer', 'equipement_voir'], autre)
        self.assertEqual(self._saisir(tech), [404] * 5)
