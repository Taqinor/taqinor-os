"""
FG323 — Suivi du stock par numéro de série en entrepôt.

Couvre :
  * création d'un n° de série : société/`created_by` posés serveur ;
  * un produit/casier d'une autre société rejeté ;
  * unicité (company, produit, numero_serie) ;
  * cycle reserver (lie un chantier) / sortir ;
  * filtre par produit/statut/numero_serie ;
  * scope société + barrière de rôle.

Run :
    python manage.py test apps.installations.tests_fg323_serie_entrepot -v2
"""
import itertools
import json
from decimal import Decimal
from pathlib import Path

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client
from apps.installations.models import Installation, SerieEntrepot

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/installations'


def make_company(slug=None, nom=None):
    from authentication.models import Company
    n = next(_seq)
    company, _ = Company.objects.get_or_create(
        slug=slug or f'fg323-co-{n}', defaults={'nom': nom or f'FG323 Co {n}'})
    return company


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def make_user(company, role='responsable', username=None):
    return User.objects.create_user(
        username=username or f'fg323-{next(_seq)}', password='x',
        role_legacy=role, company=company)


def make_emplacement(company, nom='Dépôt'):
    from apps.stock.models import EmplacementStock
    return EmplacementStock.objects.create(company=company, nom=nom)


def make_produit(company, nom='Onduleur 5kW'):
    from apps.stock.models import Produit
    return Produit.objects.create(
        company=company, nom=nom, prix_vente=8000, prix_achat=0)


def make_installation(company, ref='SE1'):
    client = Client.objects.create(
        company=company, nom='Client', prenom='Test',
        email=f'se-{company.id}-{ref}@example.invalid')
    return Installation.objects.create(
        company=company, reference=ref, client=client,
        statut=Installation.Statut.RECEPTIONNE,
        type_installation='residentiel',
        puissance_installee_kwc=Decimal('6.5'))


class TestSerieEntrepot(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.api = auth(self.user)
        self.emp = make_emplacement(self.company)
        self.produit = make_produit(self.company)

    def test_create_sets_company_server_side(self):
        resp = self.api.post(f'{BASE}/series-entrepot/', {
            'produit': self.produit.id, 'numero_serie': 'SN-001',
            'emplacement': self.emp.id, 'company': 999,
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        s = SerieEntrepot.objects.get(id=resp.data['id'])
        self.assertEqual(s.company_id, self.company.id)
        self.assertEqual(s.created_by_id, self.user.id)
        self.assertEqual(s.statut, SerieEntrepot.Statut.EN_STOCK)

    def test_produit_other_company_rejected(self):
        other = make_company()
        p_other = make_produit(other)
        resp = self.api.post(f'{BASE}/series-entrepot/', {
            'produit': p_other.id, 'numero_serie': 'X',
        }, format='json')
        # CI #997 api-fuzz : id d'une autre société = id inconnu → 404 (même
        # réponse), plus un 400 pour une requête conforme au schéma.
        self.assertEqual(resp.status_code, 404, resp.content)
        resp = self.api.post(f'{BASE}/series-entrepot/', {
            'produit': self.produit.id, 'numero_serie': 'X', 'bin': 99999999,
        }, format='json')
        self.assertEqual(resp.status_code, 404, resp.content)

    def test_unique_serial_per_product(self):
        SerieEntrepot.objects.create(
            company=self.company, produit=self.produit, numero_serie='SN-DUP')
        resp = self.api.post(f'{BASE}/series-entrepot/', {
            'produit': self.produit.id, 'numero_serie': 'SN-DUP',
        }, format='json')
        # ENF2 : doublon par société → 409 unique_conflict.
        self.assertEqual(resp.status_code, 409, resp.content)

    def test_cycle_reserver_sortir(self):
        s = SerieEntrepot.objects.create(
            company=self.company, produit=self.produit, numero_serie='SN-9')
        inst = make_installation(self.company)
        r1 = self.api.post(
            f'{BASE}/series-entrepot/{s.id}/reserver/',
            {'installation': inst.id}, format='json')
        self.assertEqual(r1.status_code, 200, r1.content)
        s.refresh_from_db()
        self.assertEqual(s.statut, SerieEntrepot.Statut.RESERVE)
        self.assertEqual(s.installation_id, inst.id)
        r2 = self.api.post(
            f'{BASE}/series-entrepot/{s.id}/sortir/', {}, format='json')
        self.assertEqual(r2.status_code, 200, r2.content)
        s.refresh_from_db()
        self.assertEqual(s.statut, SerieEntrepot.Statut.SORTI)

    def test_filter_by_statut(self):
        SerieEntrepot.objects.create(
            company=self.company, produit=self.produit, numero_serie='A',
            statut=SerieEntrepot.Statut.EN_STOCK)
        SerieEntrepot.objects.create(
            company=self.company, produit=self.produit, numero_serie='B',
            statut=SerieEntrepot.Statut.SORTI)
        resp = self.api.get(f'{BASE}/series-entrepot/?statut=sorti')
        results = resp.data.get('results', resp.data)
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]['numero_serie'], 'B')

    def _serie(self, numero, **champs):
        return SerieEntrepot.objects.create(
            company=self.company, produit=self.produit, numero_serie=numero, **champs)

    def test_filtre_illisible_refuse(self):
        for filtre in ('produit=abc', 'emplacement=null', 'statut=perdu'):
            r = self.api.get(f'{BASE}/series-entrepot/?{filtre}')
            self.assertEqual(r.status_code, 400, filtre)
        self.assertEqual(self.api.get(f'{BASE}/series-entrepot/?statut=').status_code, 200)

    def test_noms_du_chantier_et_de_l_emplacement(self):
        chemin = Path(__file__).parent / 'contract_samples' / 'series_d_un_article.json'
        modele = json.loads(chemin.read_text(encoding='utf-8'))['exemple']['results'][0]
        nomme = make_installation(self.company, 'NOM1')
        sans_client = Installation.objects.create(
            company=self.company, reference='NOM2')
        self._serie('N1', installation=nomme, emplacement=self.emp)
        self._serie('N2', installation=sans_client)
        self._serie('N3')
        resp = self.api.get(f'{BASE}/series-entrepot/?produit={self.produit.id}')
        lignes = {r['numero_serie']: r for r in resp.data['results']}
        self.assertEqual(list(lignes['N1']), list(modele))
        self.assertEqual(
            [(lignes[n]['installation_nom'], lignes[n]['emplacement_nom'])
             for n in ('N1', 'N2', 'N3')],
            [('Test Client', 'Dépôt'), ('NOM2', None), (None, None)])
        self.assertNotIn('prix', json.dumps(resp.json()))

    def test_pas_de_requete_par_ligne(self):
        def requetes():
            with CaptureQueriesContext(connection) as ctx:
                self.api.get(f'{BASE}/series-entrepot/')
            return len(ctx)
        self._serie('Q0', installation=make_installation(self.company, 'Q0'),
                    emplacement=self.emp)
        une = requetes()
        for n in range(1, 4):
            self._serie(f'Q{n}', installation=make_installation(self.company, f'Q{n}'),
                        emplacement=self.emp)
        self.assertEqual(requetes(), une)


class TestScopingAndRoles(TestCase):
    def setUp(self):
        self.company = make_company()
        self.other = make_company()
        self.produit = make_produit(self.company)

    def test_commercial_cannot_write(self):
        api = auth(make_user(self.company, role='commercial'))
        resp = api.post(f'{BASE}/series-entrepot/', {
            'produit': self.produit.id, 'numero_serie': 'NO',
        }, format='json')
        self.assertEqual(resp.status_code, 403, resp.content)

    def test_other_company_cannot_see(self):
        SerieEntrepot.objects.create(
            company=self.company, produit=self.produit, numero_serie='Z')
        api = auth(make_user(self.other))
        resp = api.get(f'{BASE}/series-entrepot/')
        results = resp.data.get('results', resp.data)
        self.assertEqual(len(results), 0)


class TestChantierDesAutres(TestCase):
    """ASTK348 — hors du magasin, le registre des numéros ne nomme que les
    chantiers du lecteur (la règle de la frise d'un numéro)."""

    def setUp(self):
        self.company = make_company()
        self.produit = make_produit(self.company)
        self.hamza, self.karim = self._compte('Technicien'), self._compte('Technicien')
        self.sien = make_installation(self.company, 'SIEN')
        self.sien.technicien_responsable = self.hamza
        self.sien.save(update_fields=['technicien_responsable'])
        for numero, chantier in (('A1', self.sien), ('B2', make_installation(self.company, 'AUTRE')), ('C3', None)):
            SerieEntrepot.objects.create(
                company=self.company, produit=self.produit, numero_serie=numero, installation=chantier,
                statut=SerieEntrepot.Statut.RESERVE if chantier else SerieEntrepot.Statut.EN_STOCK)

    def _compte(self, role):
        from apps.roles.models import Role
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
        fiche, _ = Role.objects.get_or_create(
            company=self.company, nom=role, est_systeme=True,
            defaults={'permissions': list(dict(CANONICAL_SYSTEM_ROLES)[role])})
        return User.objects.create_user(
            username=f'fg323-{next(_seq)}', password='x', company=self.company, role=fiche)

    def _lus(self, compte):
        resp = auth(compte).get(f'{BASE}/series-entrepot/?produit={self.produit.id}')
        self.assertEqual(resp.status_code, 200, resp.content)
        return {r['numero_serie']: (r['statut'], r['installation'], r['installation_nom'])
                for r in resp.data['results']}

    def test_le_technicien_ne_lit_que_son_chantier(self):
        lus = self._lus(self.hamza)
        self.assertEqual(lus['A1'], ('reserve', self.sien.id, 'Test Client'))
        self.assertEqual(lus['B2'], ('reserve', None, None))
        self.assertEqual(lus['C3'], ('en_stock', None, None))
        self.assertEqual({n: v[1] for n, v in self._lus(self.karim).items()}, {'A1': None, 'B2': None, 'C3': None})

    def test_une_seule_ligne_suit_la_meme_regle(self):
        for numero, attendu in (('A1', self.sien.id), ('B2', None)):
            pk = SerieEntrepot.objects.get(company=self.company, numero_serie=numero).pk
            resp = auth(self.hamza).get(f'{BASE}/series-entrepot/{pk}/')
            self.assertEqual((resp.data['installation'], bool(resp.data['installation_nom'])), (attendu, bool(attendu)))

    def test_le_magasinier_lit_tous_les_chantiers(self):
        lus = self._lus(self._compte('Magasinier'))
        self.assertEqual([lus[n][2] for n in ('A1', 'B2')], ['Test Client'] * 2)
