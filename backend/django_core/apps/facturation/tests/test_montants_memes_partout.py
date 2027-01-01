"""L5 Ventes lot 9 (V-F-05) — le total, le payé et le reste d'une facture sont
les MÊMES partout où ils s'affichent : liste, fiche (détail), liste des
encaissements, et « Toute la vente ». Une seule source, les propriétés de
``Facture`` ; endpoints réels, aucun mock.

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \\
        -Modules "apps.facturation.tests.test_montants_memes_partout"
"""
from datetime import date
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

BASE = '/api/django/ventes'
MONTANTS = ('total_ttc', 'montant_paye', 'montant_du')
NON_COMPTES = ('rejete', 'annule_saisie')
ECHEANCIER = [
    {'type': 'acompte', 'libelle': 'Acompte', 'pct_or_montant': 30},
    {'type': 'solde', 'pct_or_montant': 70},
]


class MontantsMemesPartoutTests(TestCase):
    def setUp(self):
        from apps.crm.models import Client
        from authentication.models import Company
        self.company = Company.objects.create(
            nom='Montants Co', slug='montants-memes-partout')
        self.user = get_user_model().objects.create_user(
            username='montants_admin', password='x', role_legacy='admin',
            company=self.company)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Squalli', prenom='Hind',
            email='montants@example.invalid')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')

    def _lire(self, chemin):
        reponse = self.api.get(f'{BASE}{chemin}')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        data = reponse.json()
        if isinstance(data, dict) and 'results' in data:
            return data['results']
        return data

    def _facture(self, reference, statut):
        from apps.ventes.models import Facture
        return Facture.objects.create(
            company=self.company, reference=reference, client=self.client_obj,
            statut=statut, taux_tva=Decimal('20'), montant_ht=Decimal('10000'),
            montant_tva=Decimal('2000'), montant_ttc=Decimal('12000'))

    def _paiement(self, facture, montant, statut='encaisse'):
        from apps.ventes.models import Paiement
        return Paiement.objects.create(
            company=self.company, facture=facture, client=self.client_obj,
            montant=Decimal(montant), date_paiement=date(2026, 12, 5),
            mode=Paiement.Mode.VIREMENT, statut=statut)

    def _verifier(self, facture, ligne, encaissements):
        """Liste == fiche, et payé == somme des encaissements qui comptent."""
        fiche = self._lire(f'/factures/{facture.pk}/')
        for cle in MONTANTS:
            self.assertEqual(ligne[cle], fiche[cle], f'{facture} {cle}')
        recus = [Decimal(p['montant']) for p in encaissements
                 if p['facture'] == facture.pk
                 and p['statut'] not in NON_COMPTES]
        self.assertEqual(Decimal(ligne['montant_paye']),
                         sum(recus, Decimal('0')), facture.reference)
        return fiche

    def test_liste_fiche_et_encaissements(self):
        partielle = self._facture('FAC-MMP-0001', 'emise')
        self._paiement(partielle, '3000.55')
        self._paiement(partielle, '1000')
        self._paiement(partielle, '2000', 'rejete')
        self._paiement(partielle, '500', 'annule_saisie')
        soldee = self._facture('FAC-MMP-0002', 'payee')
        self._paiement(soldee, '12000')
        retard = self._facture('FAC-MMP-0003', 'en_retard')
        lignes = {f['id']: f for f in self._lire('/factures/?page_size=100')}
        encaissements = self._lire('/paiements/?page_size=200')
        self.assertEqual(len(encaissements), 5)
        for facture in (partielle, soldee, retard):
            self._verifier(facture, lignes[facture.pk], encaissements)
        self.assertEqual(
            [lignes[partielle.pk][cle] for cle in MONTANTS],
            ['12000.00', '4000.55', '7999.45'])
        # Le reste additionné à l'écran est celui que le serveur agrège.
        ouvertes = lignes[partielle.pk], lignes[retard.pk]
        self.assertEqual(
            Decimal(self._lire('/factures/kpis/')['total_du']),
            sum(Decimal(f['montant_du']) for f in ouvertes))

    def test_toute_la_vente_dit_les_memes_montants(self):
        from apps.ventes.models import Facture
        from apps.ventes.tests.test_echeancier_somme_total import (
            creer_devis_388)
        from apps.ventes.utils.echeancier import creer_facture_tranche
        devis = creer_devis_388(self.company, self.user, self.client_obj,
                                'DEV-MMP-0388', ECHEANCIER)
        acompte = creer_facture_tranche(devis, self.user, self.company, None)
        Facture.objects.filter(pk=acompte.pk).update(statut='emise')
        self._paiement(acompte, '4700')
        self._paiement(acompte, '900', 'rejete')
        ligne = next(f for f in self._lire('/factures/?page_size=100')
                     if f['id'] == acompte.pk)
        fiche = self._verifier(acompte, ligne, self._lire('/paiements/'))
        vente = fiche['situation_vente']
        self.assertEqual(Decimal(vente['emis_ttc']),
                         Decimal(ligne['total_ttc']))
        self.assertEqual(Decimal(vente['paye_ttc']),
                         Decimal(ligne['montant_paye']))
        self.assertEqual(
            [(f['id'], f['total_ttc'], f['montant_paye'])
             for f in vente['factures']],
            [(acompte.pk, ligne['total_ttc'], ligne['montant_paye'])])
