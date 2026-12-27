"""N97 — tests de l'export configurable & sauvegarde (CSV/XLSX/JSON + ZIP).

Couvre : le périmètre société (on n'exporte que SA société), l'absence absolue
du prix d'achat dans CSV/XLSX/JSON et le ZIP, les trois formats, le bundle de
sauvegarde, et le verrou de permission (admin uniquement).

Distinct du module d'import : ne touche pas ``tests.py`` (import) ni son code.
"""
import io
import json
import zipfile
from datetime import date
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from openpyxl import load_workbook
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client
from apps.stock.models import Produit
from authentication.models import Company

from . import exporters
from .export_registry import REGISTRY

User = get_user_model()

SECRET_BUY_PRICE = Decimal('1234.56')


class ExportBase(TestCase):
    def setUp(self):
        self.company = Company.objects.get_or_create(
            slug='exp-co', defaults={'nom': 'Export Co'})[0]
        self.other = Company.objects.get_or_create(
            slug='exp-other', defaults={'nom': 'Other Co'})[0]
        self.admin = User.objects.create_user(
            username='exp_admin', password='x', role_legacy='admin',
            company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.admin)}')

    def _auth(self, user):
        c = APIClient()
        c.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return c

    def _body(self, resp):
        if getattr(resp, 'streaming', False):
            return b''.join(resp.streaming_content)
        return resp.content


class TestObjectsList(ExportBase):
    def test_catalogue_lists_objects_and_formats(self):
        resp = self.api.get('/api/django/imports/export-objects/')
        self.assertEqual(resp.status_code, 200, resp.data)
        keys = {o['key'] for o in resp.data['objects']}
        self.assertIn('clients', keys)
        self.assertIn('produits', keys)
        self.assertIn('devis', keys)
        fmt_keys = {f['key'] for f in resp.data['formats']}
        self.assertEqual(fmt_keys, {'csv', 'xlsx', 'json'})


class TestFormatStrict(ExportBase):
    """ENF11 — un format FOURNI mais inconnu est refusé (400) par la
    sauvegarde ; l'export d'UN objet garde son repli CSV documenté pour une
    chaîne inconnue (``TestFormats``) mais refuse un type faux ; le corps
    multipart est refusé (415)."""

    def test_format_invalide_400(self):
        for url, corps in (
                ('/api/django/imports/export-object/',
                 {'object': 'clients', 'format': 12}),
                # ENF11 (api-fuzz) : `format: null` est un type faux, pas une absence.
                ('/api/django/imports/export-object/',
                 {'object': 'clients', 'format': None}),
                ('/api/django/imports/sauvegarde/', {'format': None}),
                ('/api/django/imports/sauvegarde/', {'format': 'pdf'})):
            resp = self.api.post(url, corps, format='json')
            self.assertEqual(resp.status_code, 400, (url, resp.content))

    def test_format_blanc_retombe_sur_le_defaut(self):
        # Déclaré `allow_blank` : un format blanc est « inconnu » donc csv.
        resp = self.api.post(
            '/api/django/imports/export-object/',
            {'object': 'clients', 'format': ''}, format='json')
        self.assertEqual(resp.status_code, 200)

    def test_format_absent_utilise_le_defaut(self):
        resp = self.api.post(
            '/api/django/imports/export-object/', {'object': 'clients'},
            format='json')
        self.assertEqual(resp.status_code, 200)


class TestCompanyScoping(ExportBase):
    def test_export_only_own_company_rows(self):
        Client.objects.create(company=self.company, nom='Mien')
        Client.objects.create(company=self.other, nom='Autre')
        resp = self.api.post('/api/django/imports/export-object/',
                             {'object': 'clients', 'format': 'csv'},
                             format='json')
        self.assertEqual(resp.status_code, 200)
        text = self._body(resp).decode('utf-8')
        self.assertIn('Mien', text)
        self.assertNotIn('Autre', text)

    def test_registry_queryset_excludes_other_company(self):
        Produit.objects.create(company=self.company, nom='P-mien', prix_vente=10)
        Produit.objects.create(company=self.other, nom='P-autre', prix_vente=10)
        spec = REGISTRY['produits']
        noms = {r[spec.header().index('nom')] for r in spec.rows(self.company)}
        self.assertEqual(noms, {'P-mien'})


class TestNoPrixAchat(ExportBase):
    def setUp(self):
        super().setUp()
        # Produit avec un prix d'achat secret qui ne doit JAMAIS sortir.
        self.prod = Produit.objects.create(
            company=self.company, nom='Panneau Secret', prix_vente=Decimal('999'),
            prix_achat=SECRET_BUY_PRICE)

    def _export(self, fmt):
        resp = self.api.post('/api/django/imports/export-object/',
                             {'object': 'produits', 'format': fmt},
                             format='json')
        self.assertEqual(resp.status_code, 200, fmt)
        return self._body(resp)

    def test_header_never_contains_prix_achat(self):
        self.assertNotIn('prix_achat', REGISTRY['produits'].header())

    def test_prix_achat_absent_from_csv(self):
        body = self._export('csv').decode('utf-8')
        self.assertIn('Panneau Secret', body)  # produit bien exporté
        self.assertNotIn('prix_achat', body)
        self.assertNotIn(str(SECRET_BUY_PRICE), body)

    def test_prix_achat_absent_from_json(self):
        body = self._export('json').decode('utf-8')
        payload = json.loads(body)
        self.assertNotIn('prix_achat', payload['columns'])
        for rec in payload['records']:
            self.assertNotIn('prix_achat', rec)
        self.assertNotIn(str(SECRET_BUY_PRICE), body)

    def test_prix_achat_absent_from_xlsx(self):
        body = self._export('xlsx')
        from openpyxl import load_workbook
        wb = load_workbook(io.BytesIO(body), read_only=True)
        ws = wb.active
        for row in ws.iter_rows(values_only=True):
            for cell in row:
                if cell is None:
                    continue
                self.assertNotIn('prix_achat', str(cell))
                self.assertNotEqual(str(cell), str(SECRET_BUY_PRICE))
                self.assertNotEqual(str(cell), str(float(SECRET_BUY_PRICE)))

    def test_prix_achat_absent_from_zip(self):
        resp = self.api.post('/api/django/imports/sauvegarde/',
                             {'objects': ['produits'], 'format': 'csv'},
                             format='json')
        self.assertEqual(resp.status_code, 200)
        zf = zipfile.ZipFile(io.BytesIO(self._body(resp)))
        for name in zf.namelist():
            blob = zf.read(name)
            self.assertNotIn(b'prix_achat', blob)
            self.assertNotIn(str(SECRET_BUY_PRICE).encode(), blob)


class TestInterventionPublicTokensExcluded(ExportBase):
    """AUD314 — Intervention.lien_client_token/lien_rapport_token sont des
    jetons publics permanents (accès sans login à un compte-rendu signé) :
    l'export N97 « sauvegarde » ne doit jamais les livrer en clair."""

    def setUp(self):
        super().setUp()
        from apps.installations.models import Installation, Intervention
        client = Client.objects.create(company=self.company, nom='Site')
        inst = Installation.objects.create(
            company=self.company, reference='CHT-AUD314-1', client=client)
        self.interv = Intervention.objects.create(
            company=self.company, installation=inst, type_intervention='pose',
            lien_client_token='secret-lien-client-aud314',
            lien_rapport_token='secret-lien-rapport-aud314')

    def test_header_excludes_public_tokens(self):
        header = REGISTRY['interventions'].header()
        self.assertNotIn('lien_client_token', header)
        self.assertNotIn('lien_rapport_token', header)

    def test_tokens_absent_from_rows(self):
        spec = REGISTRY['interventions']
        for row in spec.rows(self.company):
            row_str = [str(v) for v in row]
            self.assertNotIn('secret-lien-client-aud314', row_str)
            self.assertNotIn('secret-lien-rapport-aud314', row_str)


class TestFormats(ExportBase):
    def setUp(self):
        super().setUp()
        Client.objects.create(company=self.company, nom='ClientA')

    def test_csv(self):
        resp = self.api.post('/api/django/imports/export-object/',
                             {'object': 'clients', 'format': 'csv'},
                             format='json')
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp['Content-Type'].startswith('text/csv'))
        self.assertIn('attachment', resp['Content-Disposition'])
        self.assertIn('ClientA', self._body(resp).decode('utf-8'))

    def test_xlsx(self):
        resp = self.api.post('/api/django/imports/export-object/',
                             {'object': 'clients', 'format': 'xlsx'},
                             format='json')
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(self._body(resp).startswith(b'PK'))  # zip-based xlsx

    def test_json(self):
        resp = self.api.post('/api/django/imports/export-object/',
                             {'object': 'clients', 'format': 'json'},
                             format='json')
        self.assertEqual(resp.status_code, 200)
        payload = json.loads(self._body(resp).decode('utf-8'))
        self.assertEqual(payload['object'], 'clients')
        self.assertEqual(payload['count'], 1)
        self.assertEqual(payload['records'][0]['nom'], 'ClientA')

    def test_unknown_object_400(self):
        resp = self.api.post('/api/django/imports/export-object/',
                             {'object': 'bogus', 'format': 'csv'},
                             format='json')
        self.assertEqual(resp.status_code, 400)

    def test_unknown_format_falls_back_to_csv(self):
        resp = self.api.post('/api/django/imports/export-object/',
                             {'object': 'clients', 'format': 'pdf'},
                             format='json')
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp['Content-Type'].startswith('text/csv'))


class TestSauvegardeBundle(ExportBase):
    def test_zip_bundle_contains_one_file_per_object_plus_manifest(self):
        Client.objects.create(company=self.company, nom='C1')
        Produit.objects.create(company=self.company, nom='P1', prix_vente=5)
        resp = self.api.post('/api/django/imports/sauvegarde/',
                             {'objects': ['clients', 'produits'],
                              'format': 'csv'}, format='json')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp['Content-Type'], 'application/zip')
        self.assertIn('.zip', resp['Content-Disposition'])
        zf = zipfile.ZipFile(io.BytesIO(self._body(resp)))
        names = zf.namelist()
        self.assertIn('MANIFEST.txt', names)
        data_files = [n for n in names if n != 'MANIFEST.txt']
        self.assertEqual(len(data_files), 2)
        self.assertTrue(any(n.startswith('clients_') for n in data_files))
        self.assertTrue(any(n.startswith('produits_') for n in data_files))

    def test_zip_bundle_default_is_all_objects(self):
        resp = self.api.post('/api/django/imports/sauvegarde/', {},
                             format='json')
        self.assertEqual(resp.status_code, 200)
        zf = zipfile.ZipFile(io.BytesIO(self._body(resp)))
        data_files = [n for n in zf.namelist() if n != 'MANIFEST.txt']
        self.assertEqual(len(data_files), len(REGISTRY))

    def test_build_backup_zip_helper_scopes_to_company(self):
        Client.objects.create(company=self.company, nom='Inclus')
        Client.objects.create(company=self.other, nom='Exclu')
        specs = [REGISTRY['clients']]
        data = exporters.build_backup_zip(specs, self.company, 'csv')
        zf = zipfile.ZipFile(io.BytesIO(data))
        blob = b''.join(zf.read(n) for n in zf.namelist())
        self.assertIn(b'Inclus', blob)
        self.assertNotIn(b'Exclu', blob)


class TestPermissionGating(ExportBase):
    def test_non_admin_blocked(self):
        plain = User.objects.create_user(
            username='exp_plain', password='x', role_legacy='normal',
            company=self.company)
        client = self._auth(plain)
        for url in ('/api/django/imports/export-objects/',):
            self.assertEqual(client.get(url).status_code, 403, url)
        post_urls = (
            ('/api/django/imports/export-object/',
             {'object': 'clients', 'format': 'csv'}),
            ('/api/django/imports/sauvegarde/', {}),
        )
        for url, body in post_urls:
            self.assertEqual(
                client.post(url, body, format='json').status_code, 403, url)

    def test_anonymous_blocked(self):
        anon = APIClient()
        self.assertEqual(
            anon.get('/api/django/imports/export-objects/').status_code, 401)

    def test_responsable_blocked(self):
        # Le palier Responsable n'est PAS admin : pas d'export/sauvegarde.
        resp_user = User.objects.create_user(
            username='exp_resp', password='x', role_legacy='responsable',
            company=self.company)
        client = self._auth(resp_user)
        self.assertEqual(
            client.get('/api/django/imports/export-objects/').status_code, 403)


class TestManagementCommand(ExportBase):
    def test_command_writes_one_file_per_object(self):
        import tempfile
        from django.core.management import call_command

        Client.objects.create(company=self.company, nom='CLI Client')
        with tempfile.TemporaryDirectory() as out:
            call_command('export_company_data', company_slug='exp-co',
                         out_dir=out, objects='clients', format='csv')
            import os
            files = os.listdir(out)
            self.assertEqual(len(files), 1)
            self.assertTrue(files[0].startswith('clients_'))
            with open(os.path.join(out, files[0]), encoding='utf-8') as fh:
                self.assertIn('CLI Client', fh.read())

    def test_command_zip_excludes_prix_achat(self):
        import os
        import tempfile
        from django.core.management import call_command

        Produit.objects.create(
            company=self.company, nom='Pompe', prix_vente=Decimal('500'),
            prix_achat=SECRET_BUY_PRICE)
        with tempfile.TemporaryDirectory() as out:
            call_command('export_company_data', company_slug='exp-co',
                         out_dir=out, objects='produits', format='csv',
                         zip=True)
            files = [f for f in os.listdir(out) if f.endswith('.zip')]
            self.assertEqual(len(files), 1)
            zf = zipfile.ZipFile(os.path.join(out, files[0]))
            blob = b''.join(zf.read(n) for n in zf.namelist())
            self.assertNotIn(b'prix_achat', blob)
            self.assertNotIn(str(SECRET_BUY_PRICE).encode(), blob)

    def test_command_requires_out_dir(self):
        from django.core.management import call_command
        from django.core.management.base import CommandError

        with self.assertRaises(CommandError):
            call_command('export_company_data', company_slug='exp-co')


class TestCorpsPublies(ExportBase):
    """CI #1000 fuzz — export-object / sauvegarde valident le corps par le
    serializer PUBLIÉ : un corps non objet ou un `object` de type faux répondait
    500 ; une clé vide / inconnue dans `objects` était écartée en silence."""

    def test_export_object_corps_invalide_400_jamais_500(self):
        for corps in ([None, None], {'object': [None, None], 'format': ''},
                      {'object': 5}, {'object': ' clients '}, {}):
            resp = self.api.post(
                '/api/django/imports/export-object/', corps, format='json')
            self.assertEqual(resp.status_code, 400, (corps, resp.content))

    def test_sauvegarde_cles_inconnues_ou_vides_400(self):
        for corps in ({'objects': ['']}, {'objects': ['clients', 'bogus']},
                      {'objects': 'clients'}, {'objects': [None]}, [1]):
            resp = self.api.post(
                '/api/django/imports/sauvegarde/', corps, format='json')
            self.assertEqual(resp.status_code, 400, (corps, resp.content))
        ok = self.api.post('/api/django/imports/sauvegarde/',
                           {'objects': ['clients'], 'format': 'json'},
                           format='json')
        self.assertEqual(ok.status_code, 200)


class TestExportChantiersDateDePose(ExportBase):
    def test_pose_prevue_dit_la_date_de_pose(self):
        """Échouerait sans la correction : la colonne « Pose prévue » recopiait
        ``date_pose_prevue``, estampille comprise."""
        from apps.installations.models import Installation, Intervention
        from .exports_view import _chantiers_rows

        colonne, pose = date(2027, 3, 20), date(2027, 3, 9)
        inst = Installation.objects.create(
            company=self.company, reference='CH-EXP-IV',
            date_pose_prevue=colonne)
        Intervention.objects.create(
            company=self.company, installation=inst,
            type_intervention='pose', date_prevue=pose)
        Installation.objects.create(
            company=self.company, reference='CH-EXP-EST',
            date_pose_prevue=colonne,
            custom_data={'date_pose_estampillee': str(colonne)})
        _nom, _entetes, lignes, _titre = _chantiers_rows(self.admin, [])
        self.assertEqual({li[0]: li[3] for li in lignes},
                         {'CH-EXP-IV': pose.isoformat(), 'CH-EXP-EST': ''})


class TestExportSansExemple(ExportBase):
    """PEM26 — aucune entrée du registre (donc ni la sauvegarde ZIP) ne sort
    une ligne qui remonte à la fiche, au client ou au devis d'exemple."""

    def _chaine(self, exemple):
        """Un objet de chaque entrée liée, rattaché comme l'est un vrai."""
        from django.apps import apps as django_apps

        def creer(modele, **champs):
            modele = django_apps.get_model(modele)
            champs.setdefault('company', self.company)
            noms = {f.name for f in modele._meta.concrete_fields}
            objet = modele(**{k: v for k, v in champs.items() if k in noms})
            modele._base_manager.bulk_create([objet])
            return objet

        rang = 'EXEMPLE-9' if exemple else 'DEV-9'
        client = creer('crm.Client', nom=rang, exemple=exemple)
        lead = creer('crm.Lead', nom=rang, exemple=exemple, client=client)
        devis = creer('ventes.Devis', reference=rang, client=client, lead=lead)
        creer('ventes.LigneDevis', devis=devis, designation=rang,
              quantite=1, prix_unitaire=1)
        creer('ventes.BonCommande', reference=rang, client=client,
              devis=devis)
        facture = creer('facturation.Facture', reference=rang, client=client,
                        devis=devis)
        creer('facturation.LigneFacture', facture=facture,
              produit=self.produit, designation=rang, quantite=1,
              prix_unitaire=1)
        creer('facturation.Paiement', facture=facture, montant=1,
              date_paiement=date(2026, 1, 1))
        creer('facturation.Avoir', reference=rang, facture=facture,
              client=client)
        chantier = creer('installations.Installation', reference=rang,
                         client=client, lead=lead, devis=devis)
        creer('installations.Intervention', installation=chantier,
              type_intervention='pose')
        creer('sav.Equipement', produit=self.produit, installation=chantier)
        creer('sav.Ticket', reference=rang, client=client)

    def _exports(self):
        rendu = {cle: list(spec.rows(self.company))
                 for cle, spec in REGISTRY.items()}
        for entite, cle in (  # les exports Excel des listes, tout coché
                ('devis', 'devis'), ('factures', 'factures'),
                ('chantiers', 'chantiers'), ('equipements', 'equipements'),
                ('tickets', 'tickets_sav')):
            tous = REGISTRY[cle].model._base_manager.values_list('pk', flat=True)
            rep = self.api.post(f'/api/django/imports/export/{entite}/',
                                {'ids': list(tous)}, format='json')
            self.assertEqual(rep.status_code, 200, rep.content[:300])
            feuille = load_workbook(io.BytesIO(rep.content)).active
            rendu[f'liste {entite}'] = list(feuille.iter_rows(
                min_row=2, values_only=True))
        return rendu

    def test_aucune_entree_ne_sort_l_exemple(self):
        self.produit = Produit.objects.create(
            company=self.company, nom='P', sku='PEM26', prix_vente=1)
        self._chaine(exemple=False)
        avant = self._exports()
        self._chaine(exemple=True)
        apres = self._exports()
        for cle in avant:
            with self.subTest(export=cle):
                if cle not in ('categories', 'fournisseurs',
                               'mouvements_stock'):
                    self.assertTrue(avant[cle])  # le vrai, lui, sort
                self.assertEqual(apres[cle], avant[cle])
