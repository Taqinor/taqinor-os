"""Un fichier parti d'un téléphone finit toujours dans un état clair : rangé
entier, ou refusé avec la raison. Jamais rangé à moitié, jamais perdu."""
import io
from unittest import mock
from urllib.parse import quote

import fitz
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client
from apps.ged import services
from apps.ged.models import Cabinet, Document, Folder
from apps.records.models import Attachment
from authentication.models import Company

ARABE = 'فاتورة الكهرباء يناير.pdf'
LIMITE = 'boundary-essai'


class Stockage:
    """Le stockage objet, en mémoire."""

    def __init__(self):
        self.objets = {}

    def upload_fileobj(self, fichier, bucket, cle, ExtraArgs=None):
        self.objets[cle] = fichier.read()

    def get_object(self, Bucket, Key):
        return {'Body': io.BytesIO(self.objets[Key])}


def pdf(pages=1):
    doc = fitz.open()
    for n in range(pages):
        doc.new_page().insert_text((72, 72), f'page {n + 1}')
    return doc.tobytes()


class FichiersDeTelephoneTests(TestCase):
    def setUp(self):
        self.co = Company.objects.create(nom='tel', slug='tel')
        self.chef = get_user_model().objects.create_user(
            username='chef-tel', password='x', company=self.co, role_legacy='admin')
        self.client_fiche = Client.objects.create(company=self.co, nom='Alaoui')
        self.dossier = Folder.objects.create(
            company=self.co, nom='D', cabinet=Cabinet.objects.create(company=self.co, nom='C'))
        self.depot = services.create_depot_public(folder=self.dossier, company=self.co, created_by=self.chef)
        self.stockage = Stockage()
        for cible in ('apps.records.storage.get_minio_client', 'apps.records.storage.ensure_uploads_bucket'):
            mock.patch(cible, return_value=self.stockage).start()
        self.addCleanup(mock.patch.stopall)
        self.api = APIClient()
        self.api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.chef)}')

    def portes(self):
        """Les trois façons d'envoyer : fiche, bibliothèque, lien de dépôt."""
        return (
            ('fiche', self.api, '/api/django/records/attachments/',
             {'model': 'crm.client', 'id': str(self.client_fiche.pk)}),
            ('bibliothèque', self.api, '/api/django/ged/documents/televerser/', {'folder': str(self.dossier.pk)}),
            ('dépôt', APIClient(), f'/api/django/ged/depot/{self.depot.token}/', {}),
        )

    def rien_de_range(self):
        self.assertEqual((Attachment.objects.count(), Document.objects.count(), self.stockage.objets), (0, 0, {}))

    def test_refus_dit_la_raison_et_ne_range_rien(self):
        heic = b'\x00\x00\x00\x18ftypheic' + b'\x00' * 64
        cas = (('IMG_1.jpg', b'\xff\xd8\xff' + b'\x00' * (11 * 1024 * 1024), 'trop volumineux'),
               ('IMG_2.HEIC', heic, 'HEIC'))
        for nom, octets, raison in cas:
            for porte, api, url, champs in self.portes():
                with self.subTest(porte=porte, nom=nom):
                    r = api.post(url, {**champs, 'file': SimpleUploadedFile(nom, octets)}, format='multipart')
                    self.assertEqual(r.status_code, 400)
                    self.assertIn(raison, r.content.decode())
                    self.rien_de_range()

    def test_pdf_de_200_pages_range_entier(self):
        octets = pdf(200)
        for porte, api, url, champs in self.portes():
            with self.subTest(porte=porte):
                r = api.post(url, {**champs, 'file': SimpleUploadedFile('dossier.pdf', octets)}, format='multipart')
                self.assertEqual(r.status_code, 201, r.content)
                self.assertIn(octets, self.stockage.objets.values())
                self.stockage.objets.clear()

    def test_nom_en_arabe_rendu_au_telechargement(self):
        for porte, api, url, champs in self.portes():
            with self.subTest(porte=porte):
                r = api.post(url, {**champs, 'file': SimpleUploadedFile(ARABE, pdf())}, format='multipart')
                self.assertEqual(r.status_code, 201, r.content)
        piece = Attachment.objects.get(object_id=self.client_fiche.pk, filename=ARABE)
        recu = self.api.get(f'/api/django/records/attachments/{piece.pk}/download/')
        self.assertEqual(recu['Content-Disposition'], f"inline; filename*=utf-8''{quote(ARABE)}")
        for doc in Document.objects.filter(folder=self.dossier):
            lien = services.create_partage(document=doc, company=self.co, created_by=self.chef)
            recu = APIClient().get(f'/api/django/ged/public/{lien.token}/')
            self.assertIn(quote(ARABE), recu['Content-Disposition'])
            page = APIClient().get(f'/api/django/ged/public/{lien.token}/infos/')
            self.assertEqual(page.data['document_nom'], doc.nom)

    def test_envoi_coupe_en_route_rien_n_est_range(self):
        """La connexion tombe au milieu : le serveur a reçu moins que promis."""
        for porte, api, url, champs in self.portes():
            corps = b''.join(
                f'--{LIMITE}\r\nContent-Disposition: form-data; name="{c}"\r\n\r\n{v}\r\n'.encode()
                for c, v in champs.items())
            corps += (f'--{LIMITE}\r\nContent-Disposition: form-data; name="file"; filename="a.pdf"\r\n'
                      'Content-Type: application/pdf\r\n\r\n').encode() + pdf(20)
            for recus in (len(corps) // 2, len(corps) - 1):
                with self.subTest(porte=porte, recus=recus):
                    r = api.generic('POST', url, b'-', f'multipart/form-data; boundary={LIMITE}', **{
                        'wsgi.input': io.BytesIO(corps[:recus]), 'CONTENT_LENGTH': str(len(corps))})
                    self.assertEqual(r.status_code, 400)
                    self.rien_de_range()
