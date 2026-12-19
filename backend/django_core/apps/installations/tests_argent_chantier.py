"""ACHT1002 — ``GET chantiers/{id}/argent/`` : vendu, encaissé, reste et
prochaine échéance pour qui voit les ventes ; ``cout`` au seul Directeur qui
voit les prix d'achat ; refus en clair au technicien ; 404 hors société.

Run :
    python manage.py test apps.installations.tests_argent_chantier -v2
"""
import itertools
import json
from decimal import Decimal
from pathlib import Path

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client, Lead
from apps.installations.models import Installation
from apps.installations.services import create_installation_from_devis
from apps.roles.models import Role
from apps.stock.models import Produit
from apps.ventes.models import Devis

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/installations/chantiers/'
CONTRAT = json.loads((Path(__file__).resolve().parent / 'contract_samples'
                      / 'chantier_argent.json').read_text(encoding='utf-8'))


def _auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def _company():
    from authentication.models import Company
    n = next(_seq)
    return Company.objects.create(slug=f'acht1002-{n}', nom=f'ACHT1002 {n}')


class ArgentChantierTests(TestCase):
    def setUp(self):
        self.company = _company()
        call_command('init_roles', verbosity=0)
        self.directeur = self._user('Directeur')
        self.admin = self._user('Administrateur')
        self.commercial = self._user('Commercial')
        self.technicien = self._user('Technicien')
        n = next(_seq)
        client = Client.objects.create(
            company=self.company, nom='Bennani', prenom='Youssef',
            email=f'acht1002-{n}@example.invalid')
        lead = Lead.objects.create(
            company=self.company, nom='Bennani', prenom='Youssef', stage='SIGNED')
        devis = Devis.objects.create(
            company=self.company, reference=f'DEV-1002-{n}', client=client,
            lead=lead, statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20'),
            created_by=self.commercial)
        self.inst, _ = create_installation_from_devis(devis, self.directeur, self.company)
        produit = Produit.objects.create(
            company=self.company, nom='Panneau', sku=f'PAN-1002-{n}',
            prix_vente=Decimal('1500'), prix_achat=Decimal('1000'), quantite_stock=0)
        Installation.objects.filter(pk=self.inst.pk).update(
            technicien_responsable=self.technicien,
            bom=[{'produit_id': produit.id, 'designation': 'Panneau', 'quantite': 3}])
        self.inst.refresh_from_db()

    def _user(self, nom):
        return User.objects.create_user(
            username=f'acht1002-{next(_seq)}', password='x', company=self.company,
            role=Role.objects.get(company=self.company, nom=nom))

    def _argent(self, user, inst=None):
        return _auth(user).get(f'{BASE}{(inst or self.inst).id}/argent/')

    def test_directeur_voit_le_cout(self):
        r = self._argent(self.directeur)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(set(r.data), set(CONTRAT['exemple']))
        self.assertEqual(set(r.data['cout']), set(CONTRAT['exemple']['cout']))
        self.assertEqual(r.data['cout']['prevu'], '3000.00')
        self.assertIsNone(r.data['cout']['depense'])  # aucune consommation validée
        self.assertIsInstance(r.data['vendu_ttc'], str)

    def test_directeur_sans_prix_achat_voir_sans_cout(self):
        role = self.directeur.role
        role.permissions = [p for p in role.permissions if p != 'prix_achat_voir']
        role.save(update_fields=['permissions'])
        r = self._argent(User.objects.get(pk=self.directeur.pk))
        self.assertEqual(r.status_code, 200, r.data)
        self.assertNotIn('cout', r.data)

    def test_administrateur_sans_cout(self):
        r = self._argent(self.admin)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(set(r.data), set(CONTRAT['exemple_sans_cout_pour_non_directeur']))
        self.assertNotIn('cout', r.data)

    def test_commercial_sans_cout(self):
        r = self._argent(self.commercial)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(set(r.data), set(CONTRAT['exemple_sans_cout_pour_non_directeur']))
        self.assertNotIn('cout', r.data)

    def test_technicien_refus_en_clair(self):
        r = self._argent(self.technicien)
        self.assertEqual(r.status_code, 403)
        self.assertEqual(r.data['detail'], CONTRAT['exemple_technicien_refus']['detail'])
        self.assertNotIn('vendu_ttc', r.data)

    def test_autre_societe_404(self):
        autre = _company()
        call_command('init_roles', verbosity=0)
        intrus = User.objects.create_user(
            username=f'acht1002-x-{next(_seq)}', password='x', company=autre,
            role=Role.objects.get(company=autre, nom='Directeur'))
        self.assertEqual(self._argent(intrus).status_code, 404)

    def test_sans_devis_toutes_les_valeurs_null(self):
        Installation.objects.filter(pk=self.inst.pk).update(devis=None)
        r = self._argent(self.admin)
        self.assertEqual(r.status_code, 200, r.data)
        attendu = CONTRAT['exemple_sans_devis']
        self.assertEqual(set(r.data), set(attendu))
        for cle in ('vendu_ttc', 'encaisse_ttc', 'reste_ttc', 'prochaine_echeance'):
            self.assertIsNone(r.data[cle])
