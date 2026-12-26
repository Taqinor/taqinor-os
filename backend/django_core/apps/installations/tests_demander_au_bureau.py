"""« Demander au bureau » : un envoi, tout ou rien, rejouable.

Run :
    python manage.py test apps.installations.tests_demander_au_bureau
"""
import itertools
import json
from pathlib import Path
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.installations import services
from apps.installations.models import DemandeAchat, Installation
from apps.roles import permissions_registre as reg
from apps.roles.models import Role

User = get_user_model()
_seq = itertools.count(1)
URL = '/api/django/installations/demandes-achat/demander/'


def cles(valeur):
    if isinstance(valeur, dict):
        return {k: cles(v) for k, v in valeur.items()}
    if isinstance(valeur, list):
        return [cles(valeur[0])] if valeur else []
    return None


class TestDemanderAuBureau(TestCase):
    def setUp(self):
        from apps.crm.models import Client
        from apps.stock.models import Produit
        from authentication.models import Company
        self.company = Company.objects.create(slug='dab-co', nom='Demande Co')
        self.autre = Company.objects.create(slug='dab-autre', nom='Autre Co')
        self.tech = self._compte('Technicien', reg.TECHNICIEN_PERMISSIONS)
        self.magasin = self._compte('Magasinier', reg.MAGASINIER_PERMISSIONS)
        self.produit = Produit.objects.create(
            company=self.company, nom='Coffret AC 63 A', prix_vente=100,
            prix_achat=60, quantite_stock=4)
        client = Client.objects.create(company=self.company, nom='Fassi', prenom='Riad')
        self.sien = self._chantier(client, technicien_responsable=self.tech)
        self.autre_chantier = self._chantier(client)

    def _compte(self, nom, droits):
        role = Role.objects.create(
            company=self.company, nom=f'{nom} dab', permissions=list(droits))
        return User.objects.create_user(
            username=f'dab-{next(_seq)}', password='x', company=self.company, role=role)

    def _chantier(self, client, **champs):
        return Installation.objects.create(
            company=self.company, client=client, reference=f'CHT-DAB-{next(_seq)}', **champs)

    def _envoyer(self, corps, user=None, cle=None):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user or self.tech)}')
        entetes = {'HTTP_IDEMPOTENCY_KEY': cle} if cle else {}
        return api.post(URL, corps, format='json', **entetes)

    def _corps(self, **champs):
        return {'installation': self.sien.id,
                'lignes': [{'produit': self.produit.id, 'quantite': 1}], **champs}

    def test_un_envoi_cree_remplit_et_soumet(self):
        r = self._envoyer(self._corps(company=self.autre.id))
        self.assertEqual(r.status_code, 201, r.content)
        demande = DemandeAchat.objects.get(pk=r.data['id'])
        self.assertEqual(
            (demande.company, demande.created_by, demande.statut, demande.fournisseur_suggere),
            (self.company, self.tech, 'soumise', None))
        self.assertTrue(demande.reference.startswith('DA-'))
        self.assertEqual(r.data['statut_libelle'], 'Envoyée au bureau')
        chemin = Path(__file__).parent / 'contract_samples' / 'demander_au_bureau.json'
        forme = json.loads(chemin.read_text(encoding='utf-8'))['exemple']
        self.assertEqual(cles(r.json()), cles(forme))

    def test_rejeu_sous_la_meme_cle(self):
        un = self._envoyer(self._corps(texte='Du ruban'), cle='cle-1')
        deux = self._envoyer(self._corps(texte='Du ruban'), cle='cle-1')
        self.assertEqual((un.status_code, deux.status_code), (201, 201), deux.content)
        self.assertEqual(un.json(), deux.json())
        self.assertEqual(un.json()['texte'], 'Du ruban')
        self.assertEqual(DemandeAchat.objects.count(), 1)
        self.assertEqual(self._envoyer(self._corps(), cle='cle-1').status_code, 409)

    def test_un_refus_n_est_pas_memorise_et_rien_ne_reste(self):
        refus = services.BudgetAchatError('Budget dépassé.')
        with mock.patch.object(services, 'controler_budget_demande_achat', side_effect=refus):
            r = self._envoyer(self._corps(), cle='cle-2')
        self.assertEqual(r.status_code, 400, r.content)
        self.assertEqual(DemandeAchat.objects.count(), 0)
        r = self._envoyer(self._corps(), cle='cle-2')
        self.assertEqual(r.status_code, 201, r.content)

    def test_portee_du_technicien_et_du_magasin(self):
        for corps in (self._corps(installation=self.autre_chantier.id),
                      self._corps(installation=None)):
            self.assertEqual(self._envoyer(corps).status_code, 403, corps)
        lecteur = self._compte('Viewer', reg.VIEWER_PERMISSIONS)
        self.assertEqual(self._envoyer(self._corps(), user=lecteur).status_code, 403)
        self.assertEqual(DemandeAchat.objects.count(), 0)
        r = self._envoyer(self._corps(installation=None), user=self.magasin)
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual((r.data['installation_id'], r.data['chantier']), (None, None))

    def test_corps_refuses(self):
        from apps.stock.models import Produit
        etranger = Produit.objects.create(
            company=self.autre, nom='Ailleurs', prix_vente=1, quantite_stock=0)
        for champ, corps in (
                ('lignes', self._corps(lignes=[{'produit': etranger.id, 'quantite': 1}])),
                ('lignes', self._corps(lignes=[{'produit': self.produit.id, 'quantite': 0}])),
                ('installation', self._corps(installation=999999))):
            r = self._envoyer(corps)
            self.assertEqual(r.status_code, 400, r.content)
            self.assertIn(champ, json.dumps(r.json()))
        # Corps lisible mais vide : une règle d'ensemble, donc 409.
        self.assertEqual(self._envoyer(self._corps(lignes=[])).status_code, 409)
        self.assertEqual(DemandeAchat.objects.count(), 0)
