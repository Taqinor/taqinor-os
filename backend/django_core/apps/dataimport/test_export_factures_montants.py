"""D-VENTES-12 (Reda, 02/01/2027, « Fix all four now ») — l'Excel de la liste des
factures porte les lignes demandées, dans l'ordre de l'écran, avec leurs montants
(``POST /imports/export/factures/``), pour un nombre de requêtes constant."""
import io
from datetime import date
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.facturation.models import Facture, Paiement
from authentication.models import Company

URL = '/api/django/imports/export/factures/'


class ExportFacturesMontantsTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Excel Co', slug='excel-co')
        self.client_obj = Client.objects.create(company=self.company, nom='Client Excel')
        user = get_user_model().objects.create_user(
            username='excel_admin', password='x', role_legacy='admin', company=self.company)
        self.api = APIClient()
        self.api.force_authenticate(user=user)
        self.n = 0

    def _facture(self, ttc='1200.60', paye=None, statut='emise', **champs):
        self.n += 1
        ttc = Decimal(ttc)
        ht = (ttc / Decimal('1.2')).quantize(Decimal('0.01'))
        facture = Facture.objects.create(
            company=self.company, client=self.client_obj, reference=f'FAC-XL-{self.n}',
            statut=statut, taux_tva=Decimal('20'), montant_ht=ht, montant_tva=ttc - ht,
            montant_ttc=ttc, **champs)
        if paye:
            Paiement.objects.create(company=self.company, facture=facture, montant=Decimal(paye),
                                    date_paiement=date(2026, 12, 1), mode='virement')
        return facture

    def _lignes(self, ids):
        from openpyxl import load_workbook
        reponse = self.api.post(URL, {'ids': ids}, format='json')
        self.assertEqual(reponse.status_code, 200)
        entetes, *lignes = load_workbook(io.BytesIO(reponse.content)).active.iter_rows(values_only=True)
        return [dict(zip(entetes, ligne)) for ligne in lignes]

    def test_lignes_demandees_ordre_de_l_ecran_et_montants(self):
        partielle = self._facture(paye='200.10', retenue_garantie_mad=Decimal('100'))
        brouillon = self._facture('600', statut='brouillon')
        annulee = self._facture('900', statut='annulee')
        self._facture('50')  # hors sélection
        lignes = self._lignes([annulee.id, partielle.id, brouillon.id])
        self.assertEqual([ligne['Référence'] for ligne in lignes],
                         [annulee.reference, partielle.reference, brouillon.reference])
        montants = ('Total HT', 'TVA', 'Total TTC', 'Payé', 'Reste à payer')
        self.assertEqual([lignes[1][m] for m in montants], [1000.5, 200.1, 1200.6, 200.1, 900.5])
        self.assertEqual([ligne['Reste à payer'] for ligne in lignes], [0, 900.5, 0])

    def test_requetes_constantes(self):
        trois = [self._facture(paye='10').id for _ in range(3)]
        quinze = trois + [self._facture(paye='10').id for _ in range(12)]
        self._lignes(trois)  # échauffement
        comptes = []
        for ids in (trois, quinze):
            with CaptureQueriesContext(connection) as ctx:
                self._lignes(ids)
            comptes.append(len(ctx.captured_queries))
        self.assertEqual(comptes[0], comptes[1])
