"""F27 — ``?export=xlsx&sortie=lire|donnees`` (fichier à lire / à filtrer)."""
from datetime import date, timedelta
from decimal import Decimal
from io import BytesIO

from django.contrib.auth import get_user_model
from django.test import TestCase
from openpyxl import load_workbook
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client
from apps.reporting.export_fichier import nom_donnees
from apps.stock.models import Produit
from apps.ventes.models import Facture, LigneFacture
from authentication.models import Company

User = get_user_model()
BASE = '/api/django/reporting/'


class TestSortie(TestCase):
    def setUp(self):
        self.company = Company.objects.create(slug='f27-co', nom='F27 Co')
        self.user = User.objects.create_user(
            username='f27_resp', password='x', role_legacy='admin',
            company=self.company)
        client = Client.objects.create(
            company=self.company, nom='Débiteur', telephone='+212600000027')
        produit = Produit.objects.create(
            company=self.company, nom='Onduleur', sku='OND-F27',
            prix_vente=Decimal('5000'), quantite_stock=10,
            tva=Decimal('20.00'))
        facture = Facture.objects.create(
            company=self.company, reference='FAC-F27-0001', client=client,
            statut=Facture.Statut.EMISE, taux_tva=Decimal('20.00'),
            date_echeance=date.today() - timedelta(days=45))
        LigneFacture.objects.create(
            facture=facture, produit=produit, designation='Onduleur',
            quantite=Decimal('1'), prix_unitaire=Decimal('5000'),
            taux_tva=Decimal('20.00'))
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')

    def _classeur(self, chemin, **params):
        resp = self.api.get(BASE + chemin, params)
        self.assertEqual(resp.status_code, 200, resp.content)
        return (resp['Content-Disposition'],
                load_workbook(BytesIO(resp.content)))

    def _lignes(self, ws):
        return [list(r) for r in ws.iter_rows(values_only=True)]

    def test_balance_donnees_une_ligne_par_facture_sans_total(self):
        nom, wb = self._classeur('balance-agee/export/', sortie='donnees')
        self.assertIn(f'balance-agee-{date.today().isoformat()}_donnees.xlsx',
                      nom)
        self.assertEqual(len(wb.sheetnames), 1)
        lignes = self._lignes(wb.active)
        self.assertEqual(lignes[0][:3], ['Client', 'ICE', 'Facture'])
        self.assertEqual(len(lignes), 2)
        self.assertEqual(lignes[1][2], 'FAC-F27-0001')

    def test_lire_par_defaut_inchange(self):
        _, defaut = self._classeur('balance-agee/export/')
        _, lire = self._classeur('balance-agee/export/', sortie='lire')
        self.assertEqual(self._lignes(defaut.active), self._lignes(lire.active))
        self.assertEqual(self._lignes(lire.active)[-1][0], 'Total')
        self.assertEqual(len(lire.sheetnames), 2)

    def test_periode_dans_le_nom_et_entetes_en_ligne_1(self):
        nom, wb = self._classeur(
            'reports/sales/', export='xlsx', sortie='donnees',
            **{'from': '2026-01-01', 'to': '2026-01-31'})
        self.assertIn('rapport-ventes_2026-01-01_2026-01-31_donnees.xlsx', nom)
        self.assertEqual(self._lignes(wb.active)[0], ['Étape', 'Leads'])
        _, lire = self._classeur(
            'reports/sales/', export='xlsx', **{'from': '2026-01-01'})
        self.assertIn('Période', self._lignes(lire.active)[0][0])

    def test_plafond_dans_le_nom_pas_dans_la_feuille(self):
        from apps.parametres.models import SettingsAuditLog
        self.user.is_superuser = True
        self.user.save(update_fields=['is_superuser'])
        for i in range(3):
            SettingsAuditLog.objects.create(
                company=self.company, user=self.user, section=f's{i}')
        nom, wb = self._classeur(
            'insights/audit-log/', export='xlsx', sortie='donnees',
            type='parametres', limit=2)
        self.assertIn('_limite-2_donnees.xlsx', nom)
        self.assertIn('_type-parametres', nom)
        self.assertEqual(len(self._lignes(wb.active)), 3)
        _, lire = self._classeur(
            'insights/audit-log/', export='xlsx', type='parametres', limit=2)
        self.assertEqual(self._lignes(lire.active)[-1][0],
                         'Export limité à 2 lignes')

    def test_tableau_de_bord_donnees(self):
        nom, wb = self._classeur('dashboard/', export='xlsx', sortie='donnees')
        self.assertIn('reporting-dashboard_donnees.xlsx', nom)
        self.assertEqual(self._lignes(wb.active)[0],
                         ['Section', 'Libellé', 'Valeur', 'Détail'])

    def test_scorecard_donnees_sans_ligne_moyenne(self):
        _, wb = self._classeur(
            'insights/technicien-scorecard/', export='xlsx',
            sortie='donnees', technicien=self.user.id)
        lignes = self._lignes(wb.active)
        self.assertEqual(lignes[0][0], 'Technicien')
        self.assertEqual([r[0] for r in lignes[1:]], [self.user.username])

    def test_sortie_inconnue_400(self):
        for chemin, params in (
                ('balance-agee/export/', {}),
                ('dashboard/', {'export': 'xlsx'}),
                ('reports/stock/', {'export': 'xlsx'}),
                ('insights/analytics/', {'export': 'xlsx'}),
                (f'archive/client/{Client.objects.get().id}/',
                 {'export': 'xlsx'})):
            resp = self.api.get(BASE + chemin, {**params, 'sortie': 'autre'})
            self.assertEqual(resp.status_code, 400, chemin)

    def test_nom_donnees(self):
        self.assertEqual(
            nom_donnees('x', None, None, {'Équipe n°': 3, 'Type': ''}, 5000),
            'x_equipe-n-3_limite-5000_donnees.xlsx')
