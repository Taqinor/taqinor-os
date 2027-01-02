"""D-VENTES-13 (Reda, 02/01/2027, « Keep both, explain ») — la liste des factures et
la balance âgée gardent chacune leur chiffre ; l'écart servi, poste par poste,
est exactement la différence entre les deux écrans, au centime.
"""
from datetime import date, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

URL = '/api/django/ventes/'


class EcartBalanceAgeeTests(TestCase):
    def setUp(self):
        from apps.crm.models import Client
        from authentication.models import Company
        self.company = Company.objects.create(nom='Écart Co', slug='ecart-co')
        self.autre = Company.objects.create(nom='Autre Co', slug='autre-ecart-co')
        self.admin = get_user_model().objects.create_user(
            username='ecart_admin', password='x', role_legacy='admin', company=self.company)
        self.api = APIClient()
        self.api.force_authenticate(user=self.admin)
        self.clients = {c: Client.objects.create(company=c, nom=f'Client {c.nom}')
                        for c in (self.company, self.autre)}
        self.n = 0

    def _facture(self, ttc, company=None, paye=None, **champs):
        from apps.facturation.models import Facture, Paiement
        company = company or self.company
        self.n += 1
        ttc = Decimal(ttc)
        champs = {'statut': 'emise', **champs}
        facture = Facture.objects.create(
            company=company, reference=f'FAC-ECART-{self.n}', client=self.clients[company],
            taux_tva=Decimal('20'), montant_ht=ttc / Decimal('1.2'), montant_tva=ttc / 6,
            montant_ttc=ttc, date_echeance=timezone.now().date() - timedelta(days=10), **champs)
        if paye:
            Paiement.objects.create(company=company, facture=facture, montant=Decimal(paye),
                                    date_paiement=date(2026, 12, 1), mode='virement')
        return facture

    def _portefeuille(self):
        jour = date(2026, 12, 20)
        self._facture('10000.33', paye='2500.10')
        self._facture('12000', retenue_garantie_mad=Decimal('1200'))
        self._facture('5000', paye='4500', retenue_garantie_mad=Decimal('500'))  # reste la retenue seule
        self._facture('24000.79', exclu_relances=True)
        self._facture('18000', contestee_le=jour)
        self._facture('3000', exclu_relances=True, contestee_le=jour)
        self._facture('7000', statut='brouillon')
        self._facture('8000', statut='annulee')
        self._facture('99999', company=self.autre)

    def test_ecart_egal_a_la_difference_des_deux_ecrans(self):
        self._portefeuille()
        ecart = {k: Decimal(v) for k, v in self.api.get(f'{URL}balance-agee/ecart/').data.items()}
        balance = sum(Decimal(c['total']) for c in self.api.get(f'{URL}balance-agee/').data)
        lignes = self.api.get(f'{URL}factures/?page_size=100').data['results']
        liste = sum(Decimal(f['montant_exigible']) for f in lignes
                    if f['statut'] not in ('brouillon', 'annulee', 'payee'))
        self.assertEqual(ecart['reste_a_payer'], liste)
        self.assertEqual(ecart['balance_agee'], balance)
        self.assertEqual(
            balance - liste,
            ecart['retenues'] - ecart['exclues_relances'] - ecart['contestees'])
        self.assertEqual(ecart['retenues'], Decimal('1200'))
        self.assertEqual(ecart['exclues_relances'], Decimal('27000.79'))
        self.assertEqual(ecart['contestees'], Decimal('18000'))

    def test_sans_facture_tout_est_a_zero(self):
        data = self.api.get(f'{URL}balance-agee/ecart/').data
        self.assertEqual({Decimal(v) for v in data.values()}, {Decimal('0')})
