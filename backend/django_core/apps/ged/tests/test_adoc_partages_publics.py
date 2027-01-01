"""ADOC6 — les liens publics GED respectent l'ACL et la corbeille.

Rejoue les sondes #41/#49 de l'audit documents (2026-10-05) : un employé
« normal » lisait le jeton d'un partage d'un document du coffre d'autrui ; un
responsable partageait un document qu'il ne voit pas (201) ; un PATCH
réactivait un lien révoqué ; un document en corbeille restait servi (200).
"""
from datetime import timedelta
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.ged import selectors, services
from apps.ged.models import (
    Cabinet, Coffre, Document, DocumentVersion, Folder, PartageGed,
)
from authentication.models import Company

User = get_user_model()
BASE = '/api/django/ged/'
PDF = b'%PDF-1.4\n%%EOF'


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def lignes(resp):
    data = resp.data
    return data['results'] if isinstance(data, dict) and 'results' in data else data


class PartagesPublicsTests(TestCase):
    def setUp(self):
        self.co = Company.objects.get_or_create(
            slug='adoc6', defaults={'nom': 'ADOC6'})[0]
        self.admin = User.objects.create_user(
            username='adoc6-admin', password='x', company=self.co,
            role_legacy='admin')
        self.emp1 = User.objects.create_user(
            username='adoc6-emp1', password='x', company=self.co,
            role_legacy='normal')
        self.emp2 = User.objects.create_user(
            username='adoc6-emp2', password='x', company=self.co,
            role_legacy='normal')
        self.resp = User.objects.create_user(
            username='adoc6-resp', password='x', company=self.co,
            role_legacy='responsable')
        cab = Cabinet.objects.create(company=self.co, nom='Cab')
        folder = Folder.objects.create(company=self.co, cabinet=cab, nom='R')
        coffre = Coffre.objects.create(
            company=self.co, nom='Coffre emp1', proprietaire=self.emp1)
        self.doc_secret = Document.objects.create(
            company=self.co, folder=folder, coffre=coffre, nom='Secret')
        self.partage_secret = services.create_partage(
            document=self.doc_secret, company=self.co, created_by=self.admin)
        self.doc_public = Document.objects.create(
            company=self.co, folder=folder, nom='Public')
        DocumentVersion.objects.create(
            company=self.co, document=self.doc_public, version=1,
            file_key='attachments/p.pdf', filename='p.pdf', size=len(PDF),
            mime='application/pdf')
        self.partage_public = services.create_partage(
            document=self.doc_public, company=self.co, created_by=self.admin)

    def test_jeton_masque(self):
        resp = auth(self.emp2).get(f'{BASE}partages/')
        self.assertEqual(resp.status_code, 200)
        rows = lignes(resp)
        ids = [r['id'] for r in rows]
        self.assertNotIn(self.partage_secret.pk, ids)
        self.assertNotIn(self.partage_secret.token, str(resp.content))
        ligne = next(r for r in rows if r['id'] == self.partage_public.pk)
        self.assertNotIn('token', ligne)
        self.assertNotIn('public_url', ligne)
        # Le créateur (admin) voit toujours le jeton.
        resp = auth(self.admin).get(f'{BASE}partages/')
        ligne = next(r for r in lignes(resp) if r['id'] == self.partage_public.pk)
        self.assertEqual(ligne['token'], self.partage_public.token)

    def test_dt02_liste_refusee_sans_droit_du_module(self):
        """DT-02 — un rôle sans aucun code du module Documents ne lit ni les
        noms ni les échéances des partages ; avec ``ged_voir``, il les lit."""
        from apps.roles.models import Role
        for nom, codes, attendu in (('Sans GED', ['stock_voir'], 403),
                                    ('Avec GED', ['ged_voir'], 200)):
            role = Role.objects.create(
                company=self.co, nom=nom, permissions=codes)
            compte = User.objects.create_user(
                username=f'dt02-{attendu}', password='x', company=self.co,
                role=role)
            for url in ('partages/', f'partages/{self.partage_public.pk}/'):
                resp = auth(compte).get(f'{BASE}{url}')
                self.assertEqual(resp.status_code, attendu, (nom, url))

    def test_dt13_partage_sans_date_dure_trente_jours_puis_le_dit(self):
        """D-PP-12 — rien de réglé : 30 jours, ligne à ligne comme en lot ;
        la date se change ; échu, la page publique le dit."""
        api = auth(self.admin)
        cree = api.post(f'{BASE}partages/', {'document': self.doc_public.pk},
                        format='json')
        self.assertEqual(cree.status_code, 201, cree.content)
        partage = PartageGed.objects.get(pk=cree.data['id'])
        for lien in (partage, self.partage_public):
            self.assertIsNotNone(lien.expires_at)
            reste = lien.expires_at - timezone.now()
            self.assertTrue(timedelta(days=29) < reste <= timedelta(days=31))
        change = api.patch(f'{BASE}partages/{partage.pk}/', {
            'expires_at': (timezone.now() - timedelta(days=1)).isoformat()},
            format='json')
        self.assertEqual(change.status_code, 200, change.content)
        echu = APIClient().get(f'{BASE}public/{partage.token}/')
        self.assertEqual(echu.status_code, 410)
        self.assertIn('expiré', echu.data['detail'])

    def test_dt16_la_page_dit_qui_envoie_quoi_sans_user_le_lien(self):
        self.admin.first_name, self.admin.last_name = 'Salma', 'Idrissi'
        self.admin.save(update_fields=['first_name', 'last_name'])
        partage = services.create_partage(
            document=self.doc_public, company=self.co, created_by=self.admin,
            quota_max=1)
        url = f'{BASE}public/{partage.token}/infos/'
        lu = APIClient().get(url)
        self.assertEqual(lu.status_code, 200, lu.content)
        self.assertEqual(lu.data['societe'], 'ADOC6')
        self.assertEqual(lu.data['document_nom'], self.doc_public.nom)
        self.assertEqual(lu.data['envoye_par'], 'Salma Idrissi')
        self.assertEqual(lu.data['expires_at'], partage.expires_at)
        self.assertFalse(lu.data['mot_de_passe_requis'])
        self.assertNotIn('prix', lu.content.decode())
        self.assertIn('noindex', lu['X-Robots-Tag'])
        partage.refresh_from_db()
        self.assertEqual(partage.telechargements, 0)

        # Gardé par un mot de passe : son nom ne sort pas avant.
        garde = services.create_partage(
            document=self.doc_public, company=self.co, created_by=self.admin,
            password='s3cret')
        lu = APIClient().get(f'{BASE}public/{garde.token}/infos/')
        self.assertTrue(lu.data['mot_de_passe_requis'])
        self.assertNotIn(self.doc_public.nom, lu.content.decode())

        services.revoke_partage(partage)
        self.assertEqual(APIClient().get(url).status_code, 404)

    def test_dt22_un_morceau_du_nom_de_fichier_suffit(self):
        doc = Document.objects.create(
            company=self.co, folder=self.doc_public.folder, nom='Pièce du client')
        DocumentVersion.objects.create(
            company=self.co, document=doc, version=1, file_key='k/1',
            filename='2027-01_facture_Benzorgati_2027.pdf')
        autre = Document.objects.create(
            company=self.co, folder=self.doc_public.folder, nom='Plan de toiture')
        for mot in ('Benzorgati', 'fact', 'benzor fact'):
            with self.subTest(mot=mot):
                ids = [d.id for d in selectors.search_documents(self.admin, mot)]
                self.assertEqual(ids, [doc.id])
        ids = [d.id for d in selectors.search_documents(self.admin, 'toit')]
        self.assertEqual(ids, [autre.id])

    def test_creation_doc_invisible_404_comme_absent(self):
        api = auth(self.resp)
        self.assertEqual(
            api.get(f'{BASE}documents/{self.doc_secret.pk}/').status_code, 404)
        avant = PartageGed.objects.count()
        resp = api.post(f'{BASE}partages/', {'document': self.doc_secret.pk},
                        format='json')
        # ERR-ENF11-FUZZ-GED : invisible = absent → 404, même corps.
        self.assertEqual(resp.status_code, 404, resp.content)
        absent = api.post(f'{BASE}partages/', {'document': 999999},
                          format='json')
        self.assertEqual(absent.status_code, 404, absent.content)
        self.assertEqual(
            [str(m).replace(str(self.doc_secret.pk), '{pk}')
             for m in resp.data['document']],
            [str(m).replace('999999', '{pk}') for m in absent.data['document']])
        self.assertEqual(PartageGed.objects.count(), avant)

    def test_reactivation_patch_ignoree(self):
        services.revoke_partage(self.partage_public)
        resp = auth(self.admin).patch(
            f'{BASE}partages/{self.partage_public.pk}/', {'actif': True},
            format='json')
        self.assertIn(resp.status_code, (200, 400), resp.content)
        self.partage_public.refresh_from_db()
        self.assertFalse(self.partage_public.actif)

    def test_corbeille_404(self):
        url = f'{BASE}public/{self.partage_public.token}/'
        with mock.patch('apps.ged.views.fetch_attachment',
                        return_value=(PDF, None)):
            avant = APIClient().get(url)
            self.assertNotEqual(avant.status_code, 404)
            services.mettre_en_corbeille(self.doc_public, self.admin)
            apres = APIClient().get(url)
        self.assertEqual(apres.status_code, 404)
        statut, _ = services.resolve_partage_public(self.partage_public.token)
        self.assertEqual(statut, services.PARTAGE_INTROUVABLE)

    def test_obsolete_404(self):
        """ASOC47 (C-ASOC-150) — un document passé OBSOLÈTE n'est plus servi
        par son lien public (404, corps du jeton inconnu) ; « archivé » : servi."""
        from apps.ged.models import LIFECYCLE_ARCHIVE, LIFECYCLE_OBSOLETE
        url = f'{BASE}public/{self.partage_public.token}/'
        docs = Document.objects.filter(pk=self.doc_public.pk)
        with mock.patch('apps.ged.views.fetch_attachment',
                        return_value=(PDF, None)):
            docs.update(statut=LIFECYCLE_ARCHIVE)
            self.assertNotEqual(APIClient().get(url).status_code, 404)
            docs.update(statut=LIFECYCLE_OBSOLETE)
            apres = APIClient().get(url)
        inconnu = APIClient().get(f'{BASE}public/jeton-inconnu-asoc47/')
        self.assertEqual(apres.status_code, 404)
        self.assertEqual(apres.content, inconnu.content)
        statut, _ = services.resolve_partage_public(self.partage_public.token)
        self.assertEqual(statut, services.PARTAGE_INTROUVABLE)
