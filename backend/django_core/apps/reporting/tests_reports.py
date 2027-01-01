"""T13/T14/T15 — hub Rapports (ventes, stock, service) + export xlsx."""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Lead
from apps.stock.models import Produit
from authentication.models import Company

User = get_user_model()


class ReportsBase(TestCase):
    def setUp(self):
        self.company = Company.objects.get_or_create(
            slug='rep-co', defaults={'nom': 'Rep Co'})[0]
        self.user = User.objects.create_user(
            username='rep_u', password='x', role_legacy='responsable',
            company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')


class TestSalesReport(ReportsBase):
    def test_funnel_and_xlsx(self):
        Lead.objects.create(company=self.company, nom='A', stage='NEW')
        Lead.objects.create(company=self.company, nom='B', stage='SIGNED')
        resp = self.api.get('/api/django/reporting/reports/sales/')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['total_leads'], 2)
        self.assertEqual(len(resp.data['funnel']), 6)
        self.assertIn('devis_par_statut', resp.data)
        x = self.api.get('/api/django/reporting/reports/sales/?export=xlsx')
        body = b''.join(x.streaming_content) if x.streaming else x.content
        self.assertTrue(body.startswith(b'PK'))

    def test_devis_par_statut_includes_expire_bucket(self):
        """Un devis envoyé dont la validité est dépassée tombe sous « Expiré »."""
        from datetime import date, timedelta
        from apps.crm.models import Client
        from apps.ventes.models import Devis
        client = Client.objects.create(company=self.company, nom='CliDev')
        Devis.objects.create(
            company=self.company, reference='DEV-EXP-1', client=client,
            statut=Devis.Statut.ENVOYE,
            date_validite=date.today() - timedelta(days=5))
        resp = self.api.get('/api/django/reporting/reports/sales/')
        self.assertEqual(resp.status_code, 200)
        statuts = {d['statut'] for d in resp.data['devis_par_statut']}
        self.assertIn('expire', statuts)

    def test_period_filter_limits_leads(self):
        """?from=&to= borne le funnel aux leads créés dans la fenêtre."""
        from datetime import date, timedelta
        old = Lead.objects.create(company=self.company, nom='Old', stage='NEW')
        Lead.objects.filter(pk=old.pk).update(
            date_creation=date.today() - timedelta(days=400))
        Lead.objects.create(company=self.company, nom='Recent', stage='NEW')
        today = date.today().isoformat()
        recent = (date.today() - timedelta(days=7)).isoformat()
        resp = self.api.get(
            f'/api/django/reporting/reports/sales/?from={recent}&to={today}')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['total_leads'], 1)

    def test_technicien_sans_lecture_ventes_refuse(self):
        """ADRG70 (C-ADRG-019) — les 11 rapports ventes / CRM exigent la
        lecture du module SOURCE : Technicien livré 403 partout ; Commercial
        responsable 200 partout ; Commercial 200 sauf l'export de la balance
        (refus ``reporting_export`` inchangé)."""
        from apps.crm.models import Client
        from apps.roles.models import Role
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
        Lead.objects.create(company=self.company, nom='L70', stage='NEW')
        client = Client.objects.create(company=self.company, nom='C70')
        base = '/api/django/reporting/'
        routes = ['dashboard/', 'reports/sales/', 'insights/analytics/',
                  'insights/sales-leaderboard/', f'archive/client/{client.pk}/',
                  'balance-agee/export/', 'commercial/dashboard/',
                  'commercial/win-loss-by-source/', 'pipeline/',
                  'pipeline/velocity/', 'insights/cohorts/']
        roles = dict(CANONICAL_SYSTEM_ROLES)

        def statuts(nom):
            role = Role.objects.create(company=self.company, nom=nom,
                                       permissions=list(roles[nom]))
            user = User.objects.create_user(
                username=f'adrg70-{nom}', password='x',
                company=self.company, role=role)
            # ALEC22 — l'archive client est bornée à la portée du rôle (client
            # hors portée → 404) : le client C70 est rattaché à un lead dont
            # l'utilisateur est responsable, pour que seul le droit de lecture
            # du module source (ADRG70) décide ici.
            Lead.objects.create(company=self.company, nom=f'L70-{nom}',
                                stage='NEW', client=client, owner=user)
            api = APIClient()
            api.credentials(
                HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
            return {r: api.get(base + r).status_code for r in routes}

        self.assertEqual(set(statuts('Technicien').values()), {403})
        self.assertEqual(set(statuts('Commercial responsable').values()),
                         {200})
        commercial = statuts('Commercial')
        self.assertEqual(commercial.pop('balance-agee/export/'), 403)
        self.assertEqual(set(commercial.values()), {200}, commercial)


class TestStockReport(ReportsBase):
    def test_valuation_includes_internal_buy(self):
        # AANA26 — la valorisation d'achat est réservée à can_view_buy_prices :
        # ce test la lit donc en ADMIN.
        Produit.objects.create(company=self.company, nom='P', sku='R-1',
                               prix_vente=Decimal('1000'), prix_achat=Decimal('600'),
                               quantite_stock=10)
        admin = User.objects.create_user(
            username='rep_admin', password='x', role_legacy='admin',
            company=self.company)
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(admin)}')
        resp = self.api.get('/api/django/reporting/reports/stock/')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['valorisation_vente'], '10000.00')
        self.assertEqual(resp.data['valorisation_achat'], '6000.00')

    def test_dacal165_technicien_responsable_sans_valorisation_de_vente(self):
        """D-ACAL-165 — le Technicien responsable livré (palier responsable,
        stock + exports, sans `prix_vente_voir`) : JSON sans valorisation ni
        valeur par catégorie, XLSX sans la colonne ; le bas stock reste. Le
        responsable légacy (ReportsBase) garde `valorisation_vente`."""
        from io import BytesIO

        from openpyxl import load_workbook

        from apps.roles.models import Role
        from apps.roles.permissions_registre import TECHNICIEN_RESP_PERMISSIONS
        Produit.objects.create(company=self.company, nom='Bas', sku='D165-1',
                               prix_vente=Decimal('98765.43'), quantite_stock=1, seuil_alerte=5)
        role = Role.objects.create(company=self.company, nom='Technicien responsable',
                                   permissions=list(TECHNICIEN_RESP_PERMISSIONS))
        chef = User.objects.create_user(username='rep_chef', password='x',
                                        company=self.company, role=role)
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(chef)}')
        resp = api.get('/api/django/reporting/reports/stock/')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertNotIn('valorisation_vente', resp.data)
        self.assertEqual([set(c) for c in resp.data['par_categorie']], [{'categorie__nom', 'nb'}])
        self.assertEqual([p['nom'] for p in resp.data['bas_stock']], ['Bas'])
        self.assertNotIn('98765', str(resp.data))
        xlsx = api.get('/api/django/reporting/reports/stock/?export=xlsx')
        self.assertEqual(xlsx.status_code, 200)
        feuille = load_workbook(BytesIO(xlsx.content), read_only=True).active
        lignes = [list(r) for r in feuille.iter_rows(values_only=True)]
        self.assertNotIn('Valeur vente HT', lignes[0])
        self.assertNotIn('98765', str(lignes))
        self.assertIn('valorisation_vente', self.api.get('/api/django/reporting/reports/stock/').data)
        # Ni l'ORDRE par valeur : catégories triées par nom pour lui.
        from apps.stock.models import Categorie
        for nom, prix in (('Zinc', Decimal('9000')), ('Acier', Decimal('1'))):
            Produit.objects.create(company=self.company, nom=f'P-{nom}', sku=f'D165-{nom}',
                                   prix_vente=prix, quantite_stock=1,
                                   categorie=Categorie.objects.create(company=self.company, nom=nom))
        noms = [c['categorie__nom'] for c in api.get('/api/django/reporting/reports/stock/').data['par_categorie']]
        self.assertEqual([n for n in noms if n], ['Acier', 'Zinc'])
        noms_admin = [c['categorie__nom'] for c in
                      self.api.get('/api/django/reporting/reports/stock/').data['par_categorie']]
        self.assertEqual([n for n in noms_admin if n], ['Zinc', 'Acier'])  # par valeur, inchangé

    def test_valeur_de_vente_par_profil(self):
        """La valeur de vente du stock de la société suit la règle de la tuile
        du tableau de bord (``services.lit_la_valeur_du_stock``) : lire le
        stock, voir les prix de vente ET voir toute la société. Le Commercial,
        borné à ses propres chiffres, garde le rapport sans la valeur."""
        from io import BytesIO

        from openpyxl import load_workbook

        from apps.roles.models import Role
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
        url = '/api/django/reporting/reports/stock/'
        livres = dict(CANONICAL_SYSTEM_ROLES)
        Produit.objects.create(company=self.company, nom='Bas', sku='VPP-1',
                               prix_vente=Decimal('98765.43'), quantite_stock=1, seuil_alerte=5)
        for nom, lit in (('Directeur', True), ('Commercial responsable', True), ('Admin Ventes', True),
                         ('Commercial', False), ('Technicien responsable', False)):
            with self.subTest(role=nom):
                # Les deux codes d'export en plus : le classeur suit la même règle.
                role = Role.objects.create(
                    company=self.company, nom=nom,
                    permissions=sorted({*livres[nom], 'reporting_export', 'stock_export'}))
                compte = User.objects.create_user(
                    username=f'vpp-{role.pk}', password='x', company=self.company, role=role)
                api = APIClient()
                api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(compte)}')
                resp = api.get(url)
                self.assertEqual(resp.status_code, 200, resp.data)
                self.assertEqual('valorisation_vente' in resp.data, lit)
                self.assertEqual('98765' in str(resp.data), lit)
                self.assertEqual([p['nom'] for p in resp.data['bas_stock']], ['Bas'])
                xlsx = api.get(url, {'export': 'xlsx'})
                self.assertEqual(xlsx.status_code, 200)
                lignes = list(load_workbook(BytesIO(xlsx.content), read_only=True).active
                              .iter_rows(values_only=True))
                self.assertEqual('Valeur vente HT' in lignes[0], lit)
                self.assertEqual('98765' in str(lignes), lit)

    def test_low_stock_excludes_zero_threshold(self):
        """ERR57 — un produit à seuil_alerte=0 (aucun seuil) n'est PAS signalé
        bas stock, même à 0 en stock ; un produit avec seuil renseigné l'est."""
        # seuil 0 → ignoré, même à quantité 0.
        Produit.objects.create(
            company=self.company, nom='SansSeuil', sku='Z-0',
            prix_vente=Decimal('100'), quantite_stock=0, seuil_alerte=0)
        # seuil renseigné et stock sous le seuil → signalé.
        Produit.objects.create(
            company=self.company, nom='AvecSeuil', sku='Z-1',
            prix_vente=Decimal('100'), quantite_stock=2, seuil_alerte=5)
        resp = self.api.get('/api/django/reporting/reports/stock/')
        self.assertEqual(resp.status_code, 200)
        noms = {p['nom'] for p in resp.data['bas_stock']}
        self.assertIn('AvecSeuil', noms)
        self.assertNotIn('SansSeuil', noms)


class TestServiceReport(ReportsBase):
    def test_structure(self):
        resp = self.api.get('/api/django/reporting/reports/service/')
        self.assertEqual(resp.status_code, 200)
        for key in ('chantiers_par_statut', 'tickets_ouverts', 'tickets_resolus',
                    'garanties_expirantes_90j'):
            self.assertIn(key, resp.data)

    def test_export_xlsx_statuts_en_francais(self):
        """Excel « lire » et « données » : le libellé du modèle, jamais le code."""
        import io

        from openpyxl import load_workbook

        from apps.crm.models import Client
        from apps.installations.models import Installation

        client = Client.objects.create(company=self.company, nom='CliService')
        chantier = Installation.objects.create(
            company=self.company, reference='CH-SRV-1', client=client,
            statut='materiel_commande')
        libelle = chantier.get_statut_display()
        self.assertNotEqual(libelle, chantier.statut)
        for sortie in ('lire', 'donnees'):
            resp = self.api.get(
                '/api/django/reporting/reports/service/'
                f'?export=xlsx&sortie={sortie}')
            feuille = load_workbook(io.BytesIO(resp.content)).active
            cellules = [c.value for ligne in feuille.iter_rows() for c in ligne]
            self.assertIn(libelle, cellules, sortie)
            self.assertNotIn(chantier.statut, cellules, sortie)
        # Le JSON garde le code (liens de forage).
        resp = self.api.get('/api/django/reporting/reports/service/')
        self.assertEqual(resp.data['chantiers_par_statut'][0]['statut'],
                         'materiel_commande')


class TestPeriodComparison(ReportsBase):
    """FG92 — comparaison MoM/YoY sur sales_report et dashboard."""

    def _debut_mois(self):
        from datetime import date
        return date.today().replace(day=1).isoformat()

    def _create_old_lead(self, nom='OldLead'):
        from datetime import date, timedelta
        lead = Lead.objects.create(company=self.company, nom=nom, stage='NEW')
        # Décale la création dans le mois précédent pour la comparaison MoM.
        prev_date = (date.today().replace(day=1) - timedelta(days=1)).replace(day=1)
        Lead.objects.filter(pk=lead.pk).update(date_creation=prev_date)
        return lead

    def test_compare_prev_sales_report(self):
        """?compare=prev retourne un bloc comparison avec current/previous/delta_pct."""
        Lead.objects.create(company=self.company, nom='CurrLead', stage='NEW')
        self._create_old_lead()
        resp = self.api.get(
            f'/api/django/reporting/reports/sales/?compare=prev&from={self._debut_mois()}')
        self.assertEqual(resp.status_code, 200)
        c = resp.data.get('comparison')
        self.assertIsNotNone(c, 'comparison manquante')
        self.assertEqual(c['period'], 'prev')
        self.assertIn('total_leads', c)
        self.assertIn('current', c['total_leads'])
        self.assertIn('previous', c['total_leads'])
        self.assertIn('delta_pct', c['total_leads'])

    def test_compare_yoy_sales_report(self):
        """?compare=yoy compare avec le même mois il y a un an."""
        Lead.objects.create(company=self.company, nom='ThisYear', stage='NEW')
        resp = self.api.get(
            f'/api/django/reporting/reports/sales/?compare=yoy&from={self._debut_mois()}')
        self.assertEqual(resp.status_code, 200)
        c = resp.data.get('comparison')
        self.assertIsNotNone(c)
        self.assertEqual(c['period'], 'yoy')

    def test_no_compare_returns_null(self):
        """Sans ?compare, comparison est None."""
        resp = self.api.get('/api/django/reporting/reports/sales/')
        self.assertEqual(resp.status_code, 200)
        self.assertIsNone(resp.data.get('comparison'))

    def test_compare_sans_from_pas_de_comparaison(self):
        """Sans période demandée, la valeur courante porte sur tout l'historique :
        aucune fenêtre précédente ne lui est comparable, donc ``comparison`` est None."""
        Lead.objects.create(company=self.company, nom='CurrLead', stage='NEW')
        for url in ('dashboard/', 'reports/sales/'):
            for query in ('compare=prev', 'compare=yoy', 'compare=prev&to=2026-03-10'):
                resp = self.api.get(f'/api/django/reporting/{url}?{query}')
                self.assertEqual(resp.status_code, 200)
                self.assertIsNone(resp.data['comparison'], f'{url}?{query}')

    def test_compare_dashboard_from_seul_fenetre_de_meme_longueur(self):
        """``from`` sans ``to`` : la fenêtre précédente a la longueur de from→aujourd'hui."""
        from datetime import date, timedelta
        debut = date.today() - timedelta(days=44)
        c = self.api.get(
            f'/api/django/reporting/dashboard/?compare=prev&from={debut}').data['comparison']
        self.assertEqual(c['prev_start'], (debut - timedelta(days=45)).isoformat())
        self.assertEqual(c['prev_end'], (debut - timedelta(days=1)).isoformat())

    def test_compare_prev_dashboard(self):
        """?compare=prev sur le dashboard retourne un bloc comparison."""
        resp = self.api.get(
            f'/api/django/reporting/dashboard/?compare=prev&from={self._debut_mois()}')
        self.assertEqual(resp.status_code, 200)
        c = resp.data.get('comparison')
        self.assertIsNotNone(c)
        self.assertIn('ca_paye', c)
        self.assertIn('nb_leads', c)

    def test_compare_dashboard_ignore_les_leads_archives(self):
        """ASUP50 — la comparaison du tableau de bord compte comme le rapport
        commercial : les leads archivés n'entrent dans aucune des deux périodes."""
        from datetime import date
        jours = {'courante': date(2026, 3, 5), 'precedente': date(2026, 2, 25)}  # bornes 01-10/03
        for periode, n, archives in (('courante', 3, 1), ('precedente', 2, 1)):
            for i in range(n):
                lead = Lead.objects.create(
                    company=self.company, nom=f'{periode}-{i}', stage='NEW', is_archived=i < archives)
                Lead.objects.filter(pk=lead.pk).update(date_creation=jours[periode])
        bornes = '?compare=prev&from=2026-03-01&to=2026-03-10'
        c = self.api.get(f'/api/django/reporting/dashboard/{bornes}').data['comparison']
        self.assertEqual((c['nb_leads']['current'], c['nb_leads']['previous']), (2, 1))
        rapport = self.api.get(f'/api/django/reporting/reports/sales/{bornes}').data['comparison']
        self.assertEqual(rapport['total_leads'], c['nb_leads'])


class TestPDFExport(ReportsBase):
    """FG95 — ?export=pdf rend un PDF branded sans prix d'achat."""

    def _patch_weasyprint(self):
        """Remplace WeasyPrint par un stub retournant un PDF minimal valide."""
        import unittest.mock as mock
        # Stub PDF minimal (en-tête PDF).
        stub_pdf = b'%PDF-1.4 fake'

        patcher = mock.patch(
            'weasyprint.HTML',
            return_value=mock.MagicMock(write_pdf=mock.MagicMock(return_value=stub_pdf)),
        )
        return patcher

    def test_sales_export_pdf_returns_pdf_content_type(self):
        """?export=pdf sur le rapport ventes retourne application/pdf."""
        with self._patch_weasyprint():
            resp = self.api.get('/api/django/reporting/reports/sales/?export=pdf')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp['Content-Type'], 'application/pdf')
        self.assertIn('rapport-ventes.pdf', resp['Content-Disposition'])

    def test_stock_export_pdf_returns_pdf_content_type(self):
        """?export=pdf sur le rapport stock retourne application/pdf."""
        with self._patch_weasyprint():
            resp = self.api.get('/api/django/reporting/reports/stock/?export=pdf')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp['Content-Type'], 'application/pdf')

    def test_service_export_pdf_returns_pdf_content_type(self):
        """?export=pdf sur le rapport service retourne application/pdf."""
        with self._patch_weasyprint():
            resp = self.api.get('/api/django/reporting/reports/service/?export=pdf')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp['Content-Type'], 'application/pdf')

    def test_stock_pdf_does_not_contain_buy_price(self):
        """Le HTML généré pour le rapport stock n'expose jamais le prix d'achat."""
        from decimal import Decimal
        from apps.stock.models import Produit
        import unittest.mock as mock

        Produit.objects.create(
            company=self.company, nom='PanneauTest', sku='FG95-T',
            prix_vente=Decimal('5000'), prix_achat=Decimal('3000'),
            quantite_stock=2)

        captured_html = {}

        class FakeHTML:
            def __init__(self, string=None, **kw):
                captured_html['html'] = string

            def write_pdf(self, target=None):
                data = b'%PDF-1.4 fake'
                if target is not None:
                    target.write(data)
                    return None
                return data

        with mock.patch('weasyprint.HTML', FakeHTML):
            resp = self.api.get('/api/django/reporting/reports/stock/?export=pdf')

        self.assertEqual(resp.status_code, 200)
        html = captured_html.get('html', '')
        # prix_achat (3000) ne doit jamais apparaître dans la sortie PDF
        self.assertNotIn('3000', html,
                         'Le prix d\'achat est apparu dans le HTML du PDF stock')


class TestExportsFideles(ReportsBase):
    """F8 — montants en nombres, période dans le nom et en tête du fichier."""

    def _feuille(self, url):
        from io import BytesIO
        from openpyxl import load_workbook
        resp = self.api.get(url)
        self.assertEqual(resp.status_code, 200, resp.content)
        return resp, load_workbook(BytesIO(resp.content)).active

    def test_periode_dans_le_nom_et_en_tete(self):
        resp, ws = self._feuille(
            '/api/django/reporting/reports/sales/'
            '?export=xlsx&from=2026-01-01&to=2026-01-31')
        self.assertIn('rapport-ventes_2026-01-01_2026-01-31.xlsx',
                      resp['Content-Disposition'])
        self.assertEqual(ws['A1'].value, 'Période : du 01/01/2026 au 31/01/2026')
        self.assertEqual(ws['A2'].value, 'Étape')

    def test_valeur_du_stock_en_nombre(self):
        Produit.objects.create(
            company=self.company, nom='Panneau', sku='F8-P',
            prix_vente=Decimal('1500'), quantite_stock=2)
        resp, ws = self._feuille(
            '/api/django/reporting/reports/stock/?export=xlsx')
        self.assertIn('"rapport-stock.xlsx"', resp['Content-Disposition'])
        self.assertEqual(ws['C2'].value, 3000)
        self.assertEqual(ws['C2'].data_type, 'n')

    def test_periode_recue_en_texte_et_entete_neutralise(self):
        # Les rapports terrain et SLA passent la période en texte ISO
        # (``date_param``) : le nom et l'en-tête se construisent sans erreur.
        from io import BytesIO
        from openpyxl import load_workbook
        from .export_fichier import entete_filtres, nom_periode, octets_xlsx
        self.assertEqual(nom_periode('r', '2026-12-01', '2026-12-31'),
                         'r_2026-12-01_2026-12-31.xlsx')
        self.assertEqual(entete_filtres('2026-12-01', None),
                         ['Période : depuis le 01/12/2026'])
        self.assertEqual(nom_periode('r', 'illisible', None), 'r.xlsx')
        # Un titre de colonne venu d'une donnée ne devient jamais une formule.
        ws = load_workbook(BytesIO(octets_xlsx(['=1+1'], [[1]]))).active
        self.assertEqual(ws['A1'].value, "'=1+1")
        self.assertEqual(ws['A1'].data_type, 's')
