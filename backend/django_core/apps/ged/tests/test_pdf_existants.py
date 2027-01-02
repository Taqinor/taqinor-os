"""Les PDF déjà dans la bibliothèque deviennent trouvables par leurs mots : on
compte d'abord, on écrit ensuite, on relance sans rien refaire."""
import io
from unittest import mock

import fitz
from botocore.exceptions import ClientError, EndpointConnectionError
from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import DatabaseError
from django.utils import timezone

from apps.ged import pdf_existants, services
from apps.ged.models import Document, DocumentVersion
from apps.ged.tests.test_droits_des_documents import GED, SocieteAvecTousLesRoles
from apps.ged.tests.test_texte_pdf import pdf
from authentication.models import Company


class Corps(io.BytesIO):
    """Un objet du stockage, qui refuse d'être lu d'un seul bloc."""

    def read(self, taille=-1):
        assert 0 < taille <= pdf_existants.MORCEAU, 'fichier lu entier en mémoire'
        return super().read(taille)


class Stockage:
    def __init__(self):
        self.fichiers, self.ouverts, self.panne_sur = {}, [], None

    def get_object(self, Bucket, Key):
        self.ouverts.append(Key)
        if Key == self.panne_sur:
            raise EndpointConnectionError(endpoint_url='http://stockage')
        if Key not in self.fichiers:
            raise ClientError({'Error': {'Code': 'NoSuchKey'}}, 'GetObject')
        return {'Body': Corps(self.fichiers[Key])}


class PdfExistantsTests(SocieteAvecTousLesRoles):
    def setUp(self):
        super().setUp()
        self.stockage = Stockage()
        pose = mock.patch('apps.ventes.utils.minio_client.get_minio_client', return_value=self.stockage)
        pose.start()
        self.addCleanup(pose.stop)

    def ancien(self, octets, **champs):
        doc = self.document(**champs)
        if octets is not None:
            self.stockage.fichiers[doc.version_lue.file_key] = octets
        return doc

    def lancer(self, *options):
        sortie = io.StringIO()
        call_command('lire_les_pdf_existants', *options, stdout=sortie)
        return sortie.getvalue()

    def trouves(self, mots):
        return [ligne['id'] for ligne in self.api(self.auteur).get(
            f'{GED}pieces/recherche/', {'q': mots}).data['pieces']]

    def test_compter_n_ecrit_rien_et_dit_ce_qui_sera_saute(self):
        doc = self.ancien(pdf('', 'Benkirane'))
        self.ancien(pdf(''))
        self.ancien(pdf('x', encryption=fitz.PDF_ENCRYPT_AES_256, user_pw='x', owner_pw='y'))
        self.ancien(b'%PDF-1.4 casse')
        self.ancien(None)
        dit = self.lancer()
        for ligne in ('5 PDF sans texte à ouvrir', '1 seraient lus', '1 sans texte', '1 protégés', '1 abîmés',
                      '1 fichier absent', 'Rien n’a été écrit'):
            self.assertIn(ligne, dit)
        self.assertEqual(self.trouves('Benkirane'), [])
        self.assertIn('1 lus', self.lancer('--appliquer'))
        self.assertEqual(self.trouves('Benkirane'), [doc.pk])
        self.assertEqual(Document.objects.exclude(texte_ocr='').count(), 1)

    def test_relancer_ne_reprend_pas_ce_qui_est_lu(self):
        lu, scan = self.ancien(pdf('Benkirane')), self.ancien(pdf(''))
        self.lancer('--appliquer')
        self.stockage.ouverts.clear()
        self.assertIn('1 PDF sans texte', self.lancer('--appliquer'))
        self.assertEqual(self.stockage.ouverts, [scan.version_lue.file_key])
        self.stockage.ouverts.clear()
        self.lancer('--appliquer', '--apres', str(scan.pk))
        self.assertEqual((self.stockage.ouverts, self.trouves('Benkirane')), ([], [lu.pk]))

    def test_stockage_coupe_le_passage_s_arrete_et_reprend(self):
        docs = [self.ancien(pdf('Benkirane')) for _ in range(5)]
        self.stockage.panne_sur = docs[3].version_lue.file_key
        with self.assertRaisesMessage(CommandError, f'--apres {docs[1].pk}'):
            self.lancer('--appliquer', '--lot', '2')
        self.assertEqual(Document.objects.exclude(texte_ocr='').count(), 3)
        self.stockage.panne_sur = None
        self.lancer('--appliquer', '--lot', '2', '--apres', str(docs[1].pk))
        self.assertCountEqual(self.trouves('Benkirane'), [d.pk for d in docs])

    def test_la_derniere_version_seule_et_ce_qui_est_en_place(self):
        doc = self.ancien(pdf('Ancienne'))
        self.stockage.fichiers['attachments/v2'] = pdf('Benkirane')
        DocumentVersion.objects.create(company=self.co, document=doc, version=2, file_key='attachments/v2',
                                       filename='b.PDF', mime='', size=9)
        jete = self.ancien(pdf('Benkirane'), supprime_le=timezone.now())
        photo = self.ancien(b'photo')
        DocumentVersion.objects.filter(document=photo).update(mime='image/jpeg', filename='p.jpg')
        deja = self.ancien(pdf('Benkirane'), texte_ocr='lu par un humain')
        self.lancer('--appliquer')
        self.assertEqual((self.trouves('Benkirane'), self.trouves('Ancienne')), ([doc.pk], []))
        self.assertEqual(self.stockage.ouverts, ['attachments/v2'])
        jete.refresh_from_db()
        deja.refresh_from_db()
        self.assertEqual((jete.texte_ocr, deja.texte_ocr), ('', 'lu par un humain'))

    def test_un_texte_arrive_pendant_le_passage_est_garde(self):
        doc = self.ancien(pdf('Benkirane'))
        vraie = pdf_existants.lire_pdf

        def pendant(*args, **options):
            Document.objects.filter(pk=doc.pk).update(texte_ocr='arrivé entre-temps')
            return vraie(*args, **options)
        with mock.patch.object(pdf_existants, 'lire_pdf', pendant):
            self.assertIn('1 changés pendant', self.lancer('--appliquer'))
        doc.refresh_from_db()
        self.assertEqual(doc.texte_ocr, 'arrivé entre-temps')

    def test_un_document_refuse_par_la_base_n_arrete_pas_les_autres(self):
        refuse, doc = self.ancien(pdf('Benkirane')), self.ancien(pdf('Benkirane'))
        vrai = services.update_search_vector

        def vecteur(document):
            if document.pk == refuse.pk:
                raise DatabaseError('trop long')
            vrai(document)
        with mock.patch.object(services, 'update_search_vector', vecteur):
            self.assertIn('1 refusés', self.lancer('--appliquer'))
        self.assertEqual(self.trouves('Benkirane'), [doc.pk])
        refuse.refresh_from_db()
        self.assertEqual(refuse.texte_ocr, '')

    def test_une_seule_societe_et_une_limite(self):
        autre = Company.objects.create(nom='autre', slug='autre')
        docs = [self.ancien(pdf('Benkirane')) for _ in range(3)]
        self.assertIn('0 PDF', self.lancer('--appliquer', '--company', 'autre'))
        self.lancer('--appliquer', '--company', str(self.co.pk), '--limite', '2', '--lot', '5')
        self.assertCountEqual(self.trouves('Benkirane'), [d.pk for d in docs[:2]])
        ailleurs = self.ancien(pdf('Benkirane'))
        cle = f'attachments/{autre.pk}/x'
        self.stockage.fichiers[cle] = pdf('Benkirane')
        DocumentVersion.objects.filter(document=ailleurs).update(file_key=cle)
        self.assertIn('1 fichier absent', self.lancer('--appliquer'))
        for options in (['--company', 'inconnue'], ['--lot', '0'], ['--limite', '0']):
            with self.assertRaises(CommandError):
                self.lancer(*options)
