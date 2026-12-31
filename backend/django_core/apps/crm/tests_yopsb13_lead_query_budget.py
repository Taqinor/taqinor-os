"""YOPSB13 — budget de requêtes sur GET /api/django/crm/leads/ (liste).

Couvre : le nombre de requêtes SQL exécutées par la liste des leads ne doit
PAS grandir avec le nombre de lignes (O(1), pas O(n)) — peuple 10 puis 25
leads (avec owner + client + devis liés, exactement ce que LeadSerializer
touche via owner_nom/owner_poste/owner_avatar/client_nom/devis) et vérifie
que le compte de requêtes ne bouge pas. Casser volontairement le
select_related/prefetch_related de LeadViewSet (apps/crm/views.py) fait
échouer ce test — c'est le contrat de la garde N+1 (YOPSB13)."""
import datetime
import json
from pathlib import Path

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client, Lead
from apps.crm.stages import STAGES
from core.dates import aujourd_hui_local
from core.test_utils import AssertQueryBudgetMixin

User = get_user_model()
LEADS_URL = '/api/django/crm/leads/'


def _api(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class LeadListQueryBudgetTests(AssertQueryBudgetMixin, TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Budget SARL')
        self.owner = User.objects.create_user(
            username='budget_owner', password='x', role_legacy='admin',
            company=self.company)
        self.api = _api(self.owner)
        # Pré-chauffe le cache ContentType : LeadViewSet.list() appelle
        # ContentType.objects.get_for_model(Lead) (next_activity_map), mis en
        # cache PROCESS-WIDE au 1er appel. Sans ça, le tout premier GET-avec-
        # leads porte cette requête unique (11) alors que le 2e ne l'a plus
        # (10), simulant une croissance. On mesure ainsi le régime permanent
        # (la vraie garde N+1), pas ce coût de cache unique.
        from django.contrib.contenttypes.models import ContentType
        ContentType.objects.get_for_model(Lead)

    def _seed_leads(self, count, start=0):
        for i in range(start, start + count):
            client = Client.objects.create(
                company=self.company, nom=f'Client{i}', prenom='Test')
            lead = Lead.objects.create(
                company=self.company, nom=f'Lead{i}', owner=self.owner,
                client=client)
            # get_devis() itère obj.devis.order_by(...) — au moins un devis
            # par lead pour exercer réellement le prefetch_related('devis').
            # `start` décale la référence : le 2e appel (croissance 10→25) ne
            # doit PAS réutiliser BUDGET-0000..0009 (collision unique company+ref).
            from apps.ventes.models import Devis
            Devis.objects.create(
                company=self.company, lead=lead, client=client,
                created_by=self.owner, reference=f'BUDGET-{i:04d}')

    def test_query_count_does_not_grow_with_row_count(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        self._seed_leads(10)
        with CaptureQueriesContext(connection) as ctx_10:
            resp = self.api.get(LEADS_URL)
        self.assertEqual(resp.status_code, 200)
        count_at_10 = len(ctx_10.captured_queries)

        self._seed_leads(15, start=10)  # total 25
        with CaptureQueriesContext(connection) as ctx_25:
            resp = self.api.get(LEADS_URL)
        self.assertEqual(resp.status_code, 200)
        count_at_25 = len(ctx_25.captured_queries)

        self.assertEqual(
            count_at_10, count_at_25,
            'Le nombre de requêtes a grandi avec le nombre de lignes '
            '(N+1) — vérifier select_related/prefetch_related sur '
            'LeadViewSet.queryset (owner, client, devis).')

    def test_query_count_stays_within_fixed_budget(self):
        """Plafond absolu (pas seulement « ne grandit pas ») — attrape aussi
        un N+1 introduit dès la toute première ligne."""
        self._seed_leads(10)
        with self.assertMaxQueries(15):
            resp = self.api.get(LEADS_URL)
        self.assertEqual(resp.status_code, 200)


class _BaseCompteurs(TestCase):
    """Des leads mélangés : étapes, archivés, perdus, opposés, sans
    responsable, rappels passés / du jour / à venir, deux sociétés."""

    URL = '/api/django/crm/leads/compteurs/'

    def setUp(self):
        from apps.roles.models import Role
        from apps.roles.permissions_registre import COMMERCIAL_PERMISSIONS

        self.company = Company.objects.create(
            nom='Compteurs SARL', slug='l5f022')
        self.autre = Company.objects.create(
            nom='Voisine SARL', slug='l5f022-autre')
        role = Role.objects.create(
            company=self.company, nom='Commercial',
            permissions=list(COMMERCIAL_PERMISSIONS))
        self.commercial, self.collegue = [
            User.objects.create_user(
                username=nom, password='x', company=self.company, role=role)
            for nom in ('l5f022-com', 'l5f022-collegue')]
        self.direction = User.objects.create_user(
            username='l5f022-dir', password='x', role_legacy='admin',
            company=self.company)

    def _semer(self, nombre, company=None, debut=0):
        # Loin du jour (30 jours) : le seuil de « en retard » (jours ouvrés)
        # ne peut pas déplacer une ligne d'un week-end à l'autre.
        aujourdhui = aujourd_hui_local()
        rappels = (None, aujourdhui - datetime.timedelta(days=30), aujourdhui,
                   aujourdhui + datetime.timedelta(days=30))
        etapes = STAGES[:-1]  # la dernière reste vide : elle doit rendre 0
        for i in range(debut, debut + nombre):
            lead = Lead.objects.create(
                company=company or self.company, nom=f'Prospect {i}')
            Lead.objects.filter(pk=lead.pk).update(
                owner=(self.commercial, self.collegue, None)[i % 3],
                stage=etapes[i % len(etapes)],
                is_archived=i % 7 == 0,
                perdu=i % 5 == 0,
                ne_plus_contacter=i % 11 == 0,
                relance_date=rappels[(i // 2) % 4],
                canal=(Lead.Canal.META_ADS, Lead.Canal.REFERENCE)[(i // 3) % 2],
                type_installation=(
                    Lead.TypeInstallation.RESIDENTIEL,
                    Lead.TypeInstallation.AGRICOLE)[(i // 4) % 2],
                ville=('Casablanca', 'Rabat')[(i // 5) % 2])

    def _lire(self, user, **params):
        resp = _api(user).get(self.URL, params)
        self.assertEqual(resp.status_code, 200, getattr(resp, 'data', resp))
        return resp.data

    def _attendu(self, garder=lambda lead: True, archived=None):
        """Le même compte, fait en Python sur les mêmes leads."""
        aujourdhui = aujourd_hui_local()
        leads = [x for x in Lead.objects.filter(company=self.company)
                 if garder(x)]
        liste = [x for x in leads
                 if archived == 'all'
                 or x.is_archived == (archived == 'only')]
        vivants = [x for x in liste if not x.is_archived]
        return {
            'total': len(liste),
            'par_etape': {
                etape: sum(x.stage == etape for x in liste)
                for etape in STAGES},
            'archives': sum(x.is_archived for x in leads),
            'perdus': sum(x.perdu for x in liste),
            'opposes': sum(x.ne_plus_contacter for x in liste),
            'sans_responsable': sum(x.owner_id is None for x in liste),
            'en_retard': sum(
                x.relance_date is not None and x.relance_date < aujourdhui
                for x in vivants),
            'aujourdhui': sum(x.relance_date == aujourdhui for x in vivants),
        }


class LeadCompteursTests(_BaseCompteurs):
    """L5F-022 — ``GET crm/leads/compteurs/``."""

    def setUp(self):
        super().setUp()
        self._semer(60)
        self._semer(9, company=self.autre, debut=100)

    def test_chaque_nombre_egale_le_compte_en_python(self):
        attendu = self._attendu()
        recu = self._lire(self.direction)
        self.assertEqual(recu, attendu)
        # Le jeu de données exerce vraiment chaque nombre.
        for cle in attendu:
            self.assertTrue(attendu[cle], cle)
        self.assertEqual(list(recu['par_etape']), list(STAGES))
        self.assertEqual(recu['par_etape'][STAGES[-1]], 0)

    def test_un_commercial_ne_compte_que_les_siens(self):
        attendu = self._attendu(lambda x: x.owner_id == self.commercial.pk)
        self.assertEqual(self._lire(self.commercial), attendu)
        self.assertEqual(attendu['sans_responsable'], 0)
        self.assertLess(attendu['total'], self._attendu()['total'])

    def test_sans_droit_de_lecture_crm_refuse(self):
        from apps.roles.models import Role
        role = Role.objects.create(
            company=self.company, nom='Sans CRM', permissions=[])
        inconnu = User.objects.create_user(
            username='l5f022-rien', password='x', company=self.company,
            role=role)
        self.assertEqual(_api(inconnu).get(self.URL).status_code, 403)


class LeadCompteursBudgetTests(AssertQueryBudgetMixin, _BaseCompteurs):
    """L5F-023 — même nombre de requêtes avec 5 et 60 leads, et la réponse a
    la forme de l'exemple rangé dans ``contract_samples``."""

    def _mesurer(self, user):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        self._lire(user)  # pré-chauffe les caches de processus
        with CaptureQueriesContext(connection) as ctx:
            self._lire(user)
        return len(ctx.captured_queries)

    def test_meme_nombre_de_requetes_a_5_et_60_leads(self):
        for user in (self.direction, self.commercial):
            with self.subTest(user=user.username):
                Lead.objects.all().delete()
                self._semer(5)
                a_5 = self._mesurer(user)
                self._semer(55, debut=5)
                self.assertEqual(self._mesurer(user), a_5)
                with self.assertMaxQueries(a_5):
                    self._lire(user)

    def test_forme_de_l_exemple_de_contrat(self):
        chemin = (Path(__file__).parent / 'contract_samples'
                  / 'lead_compteurs.json')
        contrat = json.loads(chemin.read_text(encoding='utf-8'))
        self._semer(5)
        recu = self._lire(self.direction)
        for nom in ('exemple', 'exemple_vide'):
            with self.subTest(exemple=nom):
                self.assertEqual(list(contrat[nom]), list(recu))
                self.assertEqual(
                    list(contrat[nom]['par_etape']), list(STAGES))


class LeadCompteursFiltresTests(_BaseCompteurs):
    """L5F-024 — les filtres de la liste qui ont un sens côté serveur."""

    def setUp(self):
        super().setUp()
        self._semer(60)
        self._semer(9, company=self.autre, debut=100)

    def test_chaque_filtre_egale_le_compte_en_python(self):
        cas = (
            ({'ville': 'casablanca'}, lambda x: x.ville == 'Casablanca'),
            ({'owner': self.commercial.pk},
             lambda x: x.owner_id == self.commercial.pk),
            ({'canal': Lead.Canal.META_ADS},
             lambda x: x.canal == Lead.Canal.META_ADS),
            ({'type_installation': Lead.TypeInstallation.AGRICOLE},
             lambda x: x.type_installation == Lead.TypeInstallation.AGRICOLE),
            ({'ville': 'Rabat', 'owner': self.collegue.pk},
             lambda x: (x.ville, x.owner_id) == ('Rabat', self.collegue.pk)),
        )
        for params, garder in cas:
            with self.subTest(**params):
                recu = self._lire(self.direction, **params)
                self.assertEqual(recu, self._attendu(garder))
                self.assertEqual(
                    sum(recu['par_etape'].values()), recu['total'])
                self.assertLess(recu['total'], self._attendu()['total'])

    def test_archives(self):
        for valeur in ('all', 'only'):
            with self.subTest(archived=valeur):
                self.assertEqual(
                    self._lire(self.direction, archived=valeur),
                    self._attendu(archived=valeur))

    def test_le_filtre_ne_sort_pas_de_la_portee(self):
        recu = self._lire(self.commercial, owner=self.collegue.pk)
        self.assertEqual(recu['total'], 0)
        self.assertEqual(recu['archives'], 0)

    def test_responsable_illisible_refuse_en_nommant_le_champ(self):
        resp = _api(self.direction).get(self.URL, {'owner': 'abc'})
        self.assertEqual(resp.status_code, 400)
        self.assertIn('owner', str(resp.data))


class LeadCompteursPorteeEtBornesTests(_BaseCompteurs):
    """L5F-299 — même portée que la liste pour chaque rôle, et paramètres
    entiers bornés (400 nommant le champ, jamais un nombre faux)."""

    def setUp(self):
        super().setUp()
        self._semer(30)
        self._semer(9, company=self.autre, debut=100)

    def test_total_egale_la_liste_pour_chaque_role(self):
        for user in (self.direction, self.commercial, self.collegue):
            for archived in ('', 'all', 'only'):
                with self.subTest(user=user.username, archived=archived):
                    liste = _api(user).get(
                        LEADS_URL, {'archived': archived, 'page_size': 200})
                    self.assertEqual(liste.status_code, 200)
                    self.assertEqual(
                        self._lire(user, archived=archived)['total'],
                        liste.data['count'])

    def test_entier_hors_bornes_refuse_en_nommant_le_champ(self):
        for nom in ('owner', 'entite'):
            for valeur in ('0', '-1', str(2 ** 63), '9' * 5000, 'abc', '2.5'):
                with self.subTest(nom=nom, valeur=valeur[:25]):
                    resp = _api(self.direction).get(self.URL, {nom: valeur})
                    self.assertEqual(resp.status_code, 400)
                    self.assertIn(nom, str(resp.data))

    def test_parametre_repete_refuse(self):
        for nom in ('owner', 'entite', 'canal', 'type_installation', 'ville',
                    'archived', 'stage', 'source'):
            with self.subTest(nom=nom):
                resp = _api(self.direction).get(
                    f'{self.URL}?{nom}=1&{nom}=2')
                self.assertEqual(resp.status_code, 400)
                self.assertIn(nom, str(resp.data))

    def test_valeur_vide_et_pagination_sans_effet(self):
        """La route n'est pas paginée : ``page`` / ``limit`` ne sont pas ses
        paramètres, ils ne changent aucun nombre (``page=0`` du fuzz)."""
        attendu = self._lire(self.direction)
        for params in ({'owner': '', 'entite': ''}, {'page': 0},
                       {'limit': 0}, {'page': -1}, {'limit': 'abc'}):
            with self.subTest(**params):
                self.assertEqual(
                    self._lire(self.direction, **params), attendu)

    def test_mode_strict_page_zero_refuse_et_parametres_declares_acceptes(self):
        """En mode strict (``API_QUERY_PARAMS_STRICT``, posé par le job de
        fuzz), la garde de ``core`` refuse ``page=0`` en le nommant ; les huit
        paramètres déclarés restent acceptés."""
        with override_settings(API_QUERY_PARAMS_STRICT=True):
            for nom in ('page', 'limit'):
                with self.subTest(refuse=nom):
                    resp = _api(self.direction).get(self.URL, {nom: 0})
                    self.assertEqual(resp.status_code, 400)
                    self.assertIn(nom, resp.data['error']['fields'])
            self._lire(
                self.direction, owner=self.commercial.pk, entite='',
                canal=Lead.Canal.META_ADS, ville='Rabat', stage=STAGES[0],
                type_installation=Lead.TypeInstallation.AGRICOLE,
                source='x', archived='all')
            vide = _api(self.direction).get(self.URL, {'archived': ''})
            self.assertEqual(vide.status_code, 400)
            self.assertIn('archived', vide.data['error']['fields'])
