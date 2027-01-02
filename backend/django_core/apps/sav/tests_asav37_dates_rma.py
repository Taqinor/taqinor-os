"""ASAV37 — `date_envoi_fournisseur` et `date_resolution` d'une réclamation
garantie sont posées par le serveur à la transition de statut (lecture seule).

Run :
    python manage.py test apps.sav.tests_asav37_dates_rma -v2
"""
from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client
from apps.sav.dossier_fabricant import tickets_dossiers_a_traiter
from apps.sav.models import (
    Equipement, SavSlaSettings, Ticket, WarrantyClaim,
)
from apps.stock.models import Produit

User = get_user_model()
BASE = '/api/django/sav/warranty-claims'
DOSSIERS = '/api/django/sav/dossiers-fabricant/'
MARQUES = '/api/django/sav/marques-du-parc/'


class DatesRmaTests(TestCase):

    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='asav37-co', defaults={'nom': 'ASAV37 Co'})
        self.user = User.objects.create_user(
            username='asav37_admin', password='x', role_legacy='admin',
            company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        produit = Produit.objects.create(
            company=self.company, nom='Onduleur', sku='OND-ASAV37',
            prix_achat=0, prix_vente=100)
        self.equip = Equipement.objects.create(
            company=self.company, produit=produit)

    def _claim(self, **kw):
        return WarrantyClaim.objects.create(
            company=self.company, equipement=self.equip, created_by=self.user,
            **kw)

    def _patch(self, claim, corps):
        r = self.api.patch(f'{BASE}/{claim.pk}/', corps, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        claim.refresh_from_db()
        return claim

    def test_edition_garde_date_resolution(self):
        claim = self._claim(statut='resolu', date_resolution=date(2026, 9, 1))
        self._patch(claim, {'statut': 'resolu', 'rma_ref': 'RMA-2',
                            'date_resolution': '2026-10-08'})
        self.assertEqual(claim.date_resolution, date(2026, 9, 1))
        self.assertEqual(claim.rma_ref, 'RMA-2')

    def test_envoi_pose_date(self):
        claim = self._claim(statut='ouvert')
        self._patch(claim, {'statut': 'envoye'})
        self.assertEqual(claim.date_envoi_fournisseur, timezone.localdate())
        self.assertIsNone(claim.date_resolution)
        self._patch(claim, {'statut': 'refuse'})
        self.assertEqual(claim.date_resolution, timezone.localdate())

    def test_sortie_de_resolu_vide_date_resolution(self):
        for depart in ('resolu', 'refuse'):
            claim = self._claim(
                statut=depart, date_resolution=date(2026, 9, 1))
            self._patch(claim, {'statut': 'envoye'})
            self.assertIsNone(claim.date_resolution)

    def test_dates_lecture_seule(self):
        claim = self._claim(statut='ouvert')
        self._patch(claim, {'rma_ref': 'X', 'date_envoi_fournisseur':
                            '2020-01-01', 'date_resolution': '2020-01-02'})
        self.assertIsNone(claim.date_envoi_fournisseur)
        self.assertIsNone(claim.date_resolution)


class DossierFabricantTests(TestCase):
    """XS-F10 / D4 — retour au fabricant : étapes, pièces, délais par marque."""

    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='d4-co', defaults={'nom': 'D4 Co'})
        self.autre, _ = Company.objects.get_or_create(
            slug='d4-autre', defaults={'nom': 'D4 Autre'})
        self.admin = User.objects.create_user(
            username='d4_admin', password='x', role_legacy='admin',
            company=self.company)
        self.simple = User.objects.create_user(
            username='d4_simple', password='x', role_legacy='normal',
            company=self.company)
        self.intrus = User.objects.create_user(
            username='d4_intrus', password='x', role_legacy='admin',
            company=self.autre)
        produit = Produit.objects.create(
            company=self.company, nom='Onduleur', sku='OND-D4', marque='Déyé',
            prix_achat=0, prix_vente=100)
        self.equip = Equipement.objects.create(
            company=self.company, produit=produit)
        client = Client.objects.create(company=self.company, nom='D4')
        self.ticket = Ticket.objects.create(
            company=self.company, client=client, reference='SAV-D4-1',
            date_ouverture=timezone.localdate() - timedelta(days=10))
        self.claim = WarrantyClaim.objects.create(
            company=self.company, equipement=self.equip, ticket=self.ticket)

    def _api(self, user):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def _dossier(self):
        r = self._api(self.admin).get(
            f'{DOSSIERS}?reclamation={self.claim.pk}')
        self.assertEqual(r.status_code, 200, r.content)
        return r.json()[0]

    def _post(self, geste, corps, user=None):
        return self._api(user or self.admin).post(
            f'{BASE}/{self.claim.pk}/{geste}/', corps, format='json')

    def _reglage(self, valeur):
        reglages = SavSlaSettings.get(self.company)
        reglages.delais_garantie_marques = valeur
        reglages.save()

    def test_etapes_et_pieces_manquantes(self):
        d = self._dossier()
        self.assertEqual(
            [e['libelle'] for e in d['etapes']],
            ['Préparé', 'Envoyé', 'Accord reçu', 'Pièce reçue',
             'Ancienne pièce renvoyée', 'Clos'])
        self.assertEqual([e['fait'] for e in d['etapes']],
                         [True] + [False] * 5)
        self.assertTrue(d['incomplet'].startswith('Incomplet : il manque'))
        self.assertIn('le numéro de série', d['incomplet'])
        self.assertEqual(d['qui_agit'], 'nous')
        self.assertEqual(d['rappel'],
                         'Accord du fabricant avant de remplacer.')
        self.equip.numero_serie = 'SN-1'
        self.equip.save()
        r = self._post('pieces', {'facture': True, 'photos': True,
                                  'code_erreur': 'F24'})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()['incomplet'], '')
        self.assertEqual(r.json()['pieces'][0]['valeur'], 'SN-1')

    def test_reglage_vide_aucune_date(self):
        d = self._dossier()
        for echeance in d['echeances']:
            self.assertIsNone(echeance['date'])
            self.assertEqual(echeance['texte'],
                             'Délai à régler avec votre distributeur')
        self.assertEqual(
            tickets_dossiers_a_traiter(Ticket.objects.all(), self.company),
            set())

    def test_delais_par_marque_sans_casse_ni_accents(self):
        self._reglage({'DEYE': {'declarer_jours': 5, 'renvoyer_jours': 3}})
        jour = timezone.localdate()
        declarer = self._dossier()['echeances'][0]
        self.assertEqual(declarer['date'], str(jour - timedelta(days=5)))
        self.assertTrue(declarer['en_retard'])
        self.assertEqual(
            tickets_dossiers_a_traiter(Ticket.objects.all(), self.company),
            {self.ticket.pk})
        self.assertEqual(
            tickets_dossiers_a_traiter(Ticket.objects.all(), self.autre),
            set())
        WarrantyClaim.objects.filter(pk=self.claim.pk).update(
            statut='envoye', date_envoi_fournisseur=jour)
        d = self._dossier()
        # Envoyé : plus d'échéance « déclarer ».
        self.assertEqual([e['cle'] for e in d['echeances']], ['renvoyer'])
        self.assertIsNone(d['echeances'][0]['date'])
        self.assertEqual(d['qui_agit'], 'fabricant')
        r = self._post('etape', {'etape': 'accord'})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()['echeances'][0]['date'],
                         str(jour + timedelta(days=3)))
        r = self._post('etape', {'etape': 'renvoyee'})
        self.assertEqual(r.json()['echeances'], [])

    def test_renvoi_a_faire_c_est_a_nous(self):
        jour = timezone.localdate()
        WarrantyClaim.objects.filter(pk=self.claim.pk).update(
            statut='envoye', date_envoi_fournisseur=jour - timedelta(days=9),
            accord_recu_le=jour - timedelta(days=8))
        # Aucun délai réglé : on attend la pièce du fabricant.
        self.assertEqual(self._dossier()['qui_agit'], 'fabricant')
        self._reglage({'Déyé': {'renvoyer_jours': 3}})
        d = self._dossier()
        self.assertTrue(d['echeances'][0]['en_retard'])
        self.assertEqual(d['qui_agit'], 'nous')

    def test_relance_arrivee(self):
        jour = timezone.localdate()
        r = self._post('relance', {'date': str(jour + timedelta(days=2))})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(
            tickets_dossiers_a_traiter(Ticket.objects.all(), self.company),
            set())
        self._post('relance', {'date': str(jour)})
        self.assertEqual(
            tickets_dossiers_a_traiter(Ticket.objects.all(), self.company),
            {self.ticket.pk})
        # La vue du matin « action requise » le montre aussi.
        liste = self._api(self.admin).get(
            '/api/django/sav/tickets/?vue=action_requise').json()
        self.assertEqual([t['id'] for t in liste.get('results', liste)],
                         [self.ticket.pk])
        self._post('relance', {'date': ''})
        self.assertIsNone(self._dossier()['relance_le'])

    def test_corps_liste_refuse(self):
        for geste in ('etape', 'pieces', 'relance'):
            self.assertEqual(self._post(geste, []).status_code, 400, geste)

    def test_ordre_et_dates_refuses(self):
        self.assertEqual(
            self._post('etape', {'etape': 'accord'}).status_code, 409)
        WarrantyClaim.objects.filter(pk=self.claim.pk).update(
            statut='envoye', date_envoi_fournisseur=timezone.localdate())
        self.assertEqual(
            self._post('etape', {'etape': 'piece'}).status_code, 409)
        for date_ko, code in (
                (str(timezone.localdate() + timedelta(days=1)), 409),
                ('2020-01-01', 409), ('demain', 400)):
            r = self._post('etape', {'etape': 'accord', 'date': date_ko})
            self.assertEqual(r.status_code, code, date_ko)
        self.claim.refresh_from_db()
        self.assertIsNone(self.claim.accord_recu_le)

    def test_droits_et_societe(self):
        for geste, corps in (('etape', {'etape': 'accord'}),
                             ('pieces', {'facture': True}),
                             ('relance', {'date': ''})):
            self.assertEqual(
                self._post(geste, corps, self.simple).status_code, 403)
            self.assertEqual(
                self._post(geste, corps, self.intrus).status_code, 404)
        r = self._api(self.intrus).get(f'{DOSSIERS}?reclamation={self.claim.pk}')
        self.assertEqual(r.json(), [])
        r = self._api(self.admin).get(MARQUES)
        self.assertEqual(r.json(), ['Déyé'])
        self.assertEqual(self._api(self.intrus).get(MARQUES).json(), [])

    def test_reglage_valide_strictement(self):
        url = '/api/django/sav/sla-settings/'
        api = self._api(self.admin)
        r = api.post(url, {'delais_garantie_marques': {
            'Déyé': {'declarer_jours': 30, 'renvoyer_jours': None}}},
            format='json')
        self.assertIn(r.status_code, (200, 201), r.content)
        self.assertEqual(
            SavSlaSettings.get(self.company).delais_garantie_marques,
            {'Déyé': {'declarer_jours': 30, 'renvoyer_jours': None}})
        for ko in ([], {'': {}}, {'X': {'declarer_jours': 0}},
                   {'X': {'declarer_jours': 3651}},
                   {'X': {'declarer_jours': '30'}},
                   {'X': {'declarer_jours': True}}, {'X': {'autre': 1}}):
            r = api.post(url, {'delais_garantie_marques': ko}, format='json')
            # Seul le nom vide échappe au schéma publié : 409 (ENF11).
            self.assertEqual(r.status_code, 409 if ko == {'': {}} else 400, ko)
