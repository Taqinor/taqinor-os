"""Les lieux du stock : contenu, dernier comptage, réglage d'une camionnette.

Run :
    python manage.py test apps.stock.test_lieux_comptes -v 2
"""
import itertools
import json
from decimal import Decimal
from pathlib import Path

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.installations.models import Equipe, SessionComptage
from apps.roles.models import Role
from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
from apps.stock.lieux import soldes_par_lieu
from apps.stock.models import EmplacementStock, Produit, StockEmplacement
from apps.stock.services import ensure_emplacements
from authentication.models import Company

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django'


def cles(valeur):
    if isinstance(valeur, dict):
        return {k: cles(v) for k, v in valeur.items()}
    if isinstance(valeur, list) and valeur and isinstance(valeur[0], dict):
        return [cles(valeur[0])]
    return None


class LieuxTests(TestCase):
    def setUp(self):
        n = next(_seq)
        self.company = Company.objects.create(slug=f'lieux-co-{n}', nom=f'Lieux {n}')
        self.admin = User.objects.create_user(
            username=f'lieux-{n}', password='x', role_legacy='admin', company=self.company)
        self.api = APIClient()
        self.api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.admin)}')
        self.depot = ensure_emplacements(self.company)
        self.camionnette = EmplacementStock.objects.filter(
            company=self.company, is_principal=False).first()
        self.equipe = Equipe.objects.create(company=self.company, nom='Hamza')
        self.produit = Produit.objects.create(
            company=self.company, nom='Coffret', sku=f'LIEUX-{n}',
            prix_achat=Decimal('1'), prix_vente=Decimal('2'), quantite_stock=10)
        StockEmplacement.objects.create(
            company=self.company, produit=self.produit, emplacement=self.camionnette, quantite=4)

    def _compter(self, compte):
        url = f'{BASE}/installations/sessions-comptage/'
        r = self.api.post(url, {'emplacement': self.camionnette.id}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        session = r.data['id']
        r = self.api.post(f'{url}{session}/ajouter-ligne/', {'produit': self.produit.id}, format='json')
        self.api.patch(
            f'{BASE}/installations/comptage-lignes/{r.data["id"]}/',
            {'quantite_comptee': compte}, format='json')
        self.api.post(f'{url}{session}/demarrer/')
        return session

    def test_reglage_puis_liste_conforme(self):
        r = self.api.patch(
            f'{BASE}/stock/lieux/{self.camionnette.id}/',
            {'est_camionnette': True, 'equipe': self.equipe.id}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        session = self._compter(3)
        self.api.post(f'{BASE}/installations/sessions-comptage/{session}/terminer/')
        r = self.api.get(f'{BASE}/stock/lieux/')
        self.assertEqual(r.status_code, 200, r.content)
        lieu = next(x for x in r.json()['lieux'] if x['id'] == self.camionnette.id)
        with open(Path(__file__).parent / 'contract_samples' / 'lieux_stock.json',
                  encoding='utf-8') as f:
            forme = json.load(f)['exemple']
        self.assertEqual(cles({'lieux': [lieu]}), cles(forme))
        self.assertEqual(lieu['equipe'], {'id': self.equipe.id, 'nom': 'Hamza'})
        self.assertEqual(lieu['articles'], 1)
        dernier = lieu['dernier_comptage']
        self.assertEqual((dernier['id'], dernier['ecarts']), (session, 1))
        self.assertTrue(dernier['date'] and dernier['par'])
        self.assertIsNone(lieu['comptage_en_cours'])

    def test_comptage_en_cours(self):
        session = self._compter(4)
        SessionComptage.objects.filter(pk=session).update(statut=SessionComptage.Statut.EN_COURS)
        lieux = self.api.get(f'{BASE}/stock/lieux/').json()['lieux']
        lieu = next(x for x in lieux if x['id'] == self.camionnette.id)
        self.assertEqual(lieu['comptage_en_cours']['id'], session)
        self.assertEqual(lieu['comptage_en_cours']['comptes'], 1)
        with open(Path(__file__).parent / 'contract_samples' / 'lieux_stock.json',
                  encoding='utf-8') as f:
            forme = json.load(f)['comptage_en_cours_exemple']
        self.assertEqual(cles(lieu['comptage_en_cours']), cles(forme))
        self.assertTrue(lieu['comptage_en_cours']['par'] and lieu['comptage_en_cours']['depuis'])
        self.assertIsNone(lieu['dernier_comptage'])

    def _peut_compter(self, nom, membre=False):
        """Ce que ``lieux/`` annonce au rôle livré, et ce que l'ouverture accepte."""
        role = Role.objects.create(
            company=self.company, nom=nom, est_systeme=True,
            permissions=list(dict(CANONICAL_SYSTEM_ROLES)[nom]))
        compte = User.objects.create_user(
            username=f'lieux-role-{next(_seq)}', password='x', company=self.company, role=role)
        if membre:
            self.equipe.membres.add(compte)
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(compte)}')
        annonce = {x['id']: x['peut_compter'] for x in api.get(f'{BASE}/stock/lieux/').json()['lieux']}
        accepte = {pk: api.post(f'{BASE}/installations/sessions-comptage/', {'emplacement': pk},
                                format='json').status_code == 201 for pk in annonce}
        self.assertEqual(annonce, accepte, nom)
        droits = api.get(f'{BASE}/stock/aujourdhui/').json()['droits']
        self.assertIs(droits['compter'], any(annonce.values()), nom)
        return annonce[self.depot.id], annonce[self.camionnette.id]

    def test_peut_compter_dit_ce_que_la_garde_accepte(self):
        self.api.patch(f'{BASE}/stock/lieux/{self.camionnette.id}/',
                       {'est_camionnette': True, 'equipe': self.equipe.id}, format='json')
        self.assertEqual(self._peut_compter('Magasinier'), (True, True))
        self.assertEqual(self._peut_compter('Technicien', membre=True), (False, True))
        self.assertEqual(self._peut_compter('Commercial'), (False, False))
        self.assertEqual(self._peut_compter('Technicien responsable'), (True, True))
        self.assertEqual(self._peut_compter('Utilisateur', membre=True), (False, False))

    def test_technicien_sans_camionnette_ne_compte_nulle_part(self):
        self.assertEqual(self._peut_compter('Technicien', membre=True), (False, False))

    def test_en_cours_sans_requete_par_lieu(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        def requetes():
            with CaptureQueriesContext(connection) as vues:
                self.assertEqual(self.api.get(f'{BASE}/stock/lieux/').status_code, 200)
            return len(vues)

        def ouvrir(lieu):
            SessionComptage.objects.create(
                company=self.company, reference=f'CYC-L-{next(_seq)}', emplacement=lieu,
                created_by=self.admin, statut=SessionComptage.Statut.EN_COURS)

        ouvrir(self.camionnette)
        avant = requetes()
        for n in range(5):
            ouvrir(EmplacementStock.objects.create(company=self.company, nom=f'Annexe {n}'))
        self.assertEqual(requetes(), avant)

    def test_comptage_du_depot_apres_un_depassement(self):
        """Sortie ou chargement au-delà du stock : compter 4 au dépôt y laisse 4."""
        for total, au_vehicule in ((-3, 4), (3, 10)):
            with self.subTest(total=total, au_vehicule=au_vehicule):
                Produit.objects.filter(pk=self.produit.pk).update(quantite_stock=total)
                StockEmplacement.objects.filter(produit=self.produit).update(quantite=au_vehicule)
                url = f'{BASE}/installations/sessions-comptage/'
                session = self.api.post(url, {'emplacement': self.depot.id}, format='json').data['id']
                ligne = self.api.post(
                    f'{url}{session}/ajouter-ligne/', {'produit': self.produit.id}, format='json').data['id']
                r = self.api.patch(
                    f'{BASE}/installations/comptage-lignes/{ligne}/', {'quantite_comptee': 4}, format='json')
                self.assertEqual((r.data['quantite_theorique'], r.data['ecart']),
                                 (total - au_vehicule, 4 - (total - au_vehicule)), r.data)
                self.api.post(f'{url}{session}/demarrer/')
                r = self.api.post(f'{url}{session}/terminer/')
                self.assertEqual(r.status_code, 200, r.content)
                self.produit.refresh_from_db()
                self.assertEqual(self.produit.quantite_stock, au_vehicule + 4)
                self.assertEqual(soldes_par_lieu(self.produit)[self.depot.id], 4)
                SessionComptage.objects.filter(pk=session).delete()

    def test_refus(self):
        url = f'{BASE}/stock/lieux/'
        r = self.api.patch(f'{url}{self.depot.id}/', {'est_camionnette': True}, format='json')
        self.assertEqual(r.status_code, 409, r.content)
        autre = Company.objects.create(slug=f'lieux-autre-{next(_seq)}', nom='Autre')
        etrangere = Equipe.objects.create(company=autre, nom='X')
        r = self.api.patch(f'{url}{self.camionnette.id}/', {'equipe': etrangere.id}, format='json')
        self.assertEqual(r.status_code, 400, r.content)
        ailleurs = EmplacementStock.objects.create(company=autre, nom='Ailleurs')
        r = self.api.patch(f'{url}{ailleurs.id}/', {'est_camionnette': True}, format='json')
        self.assertEqual(r.status_code, 404, r.content)
