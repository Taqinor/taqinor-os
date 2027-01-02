"""Les mots écrits dans un PDF se retrouvent dans la recherche, sans service
extérieur ; un scan, un fichier protégé ou abîmé reste trouvable par son nom."""
from unittest import mock

import fitz

from django.contrib.contenttypes.models import ContentType

from apps.ged import services, texte_pdf
from apps.ged.models import DocumentLien
from apps.ged.tests.test_droits_des_documents import GED, SocieteAvecTousLesRoles

STOCKAGE = 'apps.records.storage.fetch_attachment'


def pdf(*pages, **options):
    with fitz.open() as fichier:
        for texte in pages:
            fichier.new_page().insert_text((40, 60), texte)
        return fichier.tobytes(**options)


class MotsDesPdfTests(SocieteAvecTousLesRoles):
    def setUp(self):
        super().setUp()
        self.fichiers = {}
        pose = mock.patch(STOCKAGE, side_effect=lambda cle: (self.fichiers.get(cle), None))
        pose.start()
        self.addCleanup(pose.stop)

    def deposer(self, document, octets, mime='application/pdf', filename='bon.pdf'):
        """Une version de plus, comme un dépôt qui vient d'aboutir."""
        cle = f'attachments/v{len(self.fichiers)}'
        self.fichiers[cle] = octets
        with mock.patch('apps.ged.tasks.lire_le_texte_du_pdf.delay', texte_pdf.indexer), \
                self.captureOnCommitCallbacks(execute=True):
            return services.add_version(
                document, file_key=cle, company=self.co, filename=filename, size=9, mime=mime,
                uploaded_by=self.auteur)

    def trouves(self, mots, qui=None):
        reponse = self.api(qui or self.auteur).get(f'{GED}pieces/recherche/', {'q': mots})
        self.assertEqual(reponse.status_code, 200, reponse.content)
        return [ligne['id'] for ligne in reponse.data['pieces']]

    def neuf(self, **champs):
        doc = self.document(**champs)
        doc.versions.all().delete()
        return doc

    def test_un_mot_ecrit_dans_le_fichier_le_retrouve(self):
        doc = self.neuf()
        self.deposer(doc, pdf('Attestation', 'Électricité : onduleur Huawei de la villa Benkirane'))
        for mots in ('Benkirane', 'onduleur villa', 'electricite', 'Électricité', 'villa benkir', '"villa Benkirane"'):
            with self.subTest(mots=mots):
                self.assertEqual(self.trouves(mots), [doc.pk])
        for mots in ('villa Lahlou', 'Benkirane -onduleur', "l'", '&!:*'):
            with self.subTest(mots=mots):
                self.assertEqual(self.trouves(mots), [])

    def test_une_nouvelle_version_remplace_les_mots(self):
        doc = self.neuf()
        self.deposer(doc, pdf('Benkirane'))
        self.deposer(doc, pdf('Lahlou'))
        self.assertEqual((self.trouves('Benkirane'), self.trouves('Lahlou')), ([], [doc.pk]))
        self.deposer(doc, b'photo', mime='image/jpeg', filename='p.jpg')
        self.assertEqual(self.trouves('Lahlou'), [])

    def test_la_lecture_tardive_d_une_ancienne_version_ne_change_rien(self):
        doc = self.neuf()
        ancienne = self.deposer(doc, pdf('Benkirane'))
        self.deposer(doc, pdf('Lahlou'))
        self.assertFalse(texte_pdf.indexer(ancienne.pk))
        self.assertEqual((self.trouves('Benkirane'), self.trouves('Lahlou')), ([], [doc.pk]))

    def test_sans_texte_le_fichier_se_trouve_par_son_nom(self):
        protege = pdf('Benkirane', encryption=fitz.PDF_ENCRYPT_AES_256, user_pw='x', owner_pw='y')
        for cas, octets in {'scan': pdf(''), 'protege': protege, 'abime': b'%PDF-1.4 casse', 'vide': b''}.items():
            with self.subTest(cas=cas):
                doc = self.neuf(nom=f'Releve-{cas}.pdf')
                self.deposer(doc, octets)
                self.assertEqual(self.trouves(cas), [doc.pk])
                self.assertEqual(self.trouves('Benkirane'), [])

    def test_un_document_ferme_ne_se_trouve_pas_par_ses_mots(self):
        commercial = self.compte('Commercial')
        ferme, sien = self.neuf(), self.neuf()
        DocumentLien.objects.create(
            company=self.co, document=ferme, object_id=self.fiches['devis'].pk,
            content_type=ContentType.objects.get_for_model(type(self.fiches['devis'])))
        for doc in (ferme, sien):
            self.deposer(doc, pdf('Benkirane'))
        self.assertEqual(self.trouves('Benkirane', commercial), [sien.pk])
        self.assertCountEqual(self.trouves('Benkirane'), [ferme.pk, sien.pk])

    def test_un_tres_long_fichier_est_lu_jusqu_a_la_limite(self):
        doc = self.neuf()
        with mock.patch.object(texte_pdf, 'OCTETS', 40):
            self.deposer(doc, pdf('Debut', 'x' * 60, 'Finale'))
        doc.refresh_from_db()
        self.assertEqual(len(doc.texte_ocr), 40)
        self.assertEqual((self.trouves('Debut'), self.trouves('Finale')), ([doc.pk], []))

    def test_rien_ne_part_vers_un_service_exterieur(self):
        with mock.patch.object(services, 'index_embedding') as vecteur, \
                mock.patch.object(services, 'index_document_chunks') as morceaux:
            self.deposer(self.neuf(), pdf('Benkirane'))
        self.assertFalse(vecteur.called or morceaux.called)

    def test_sans_file_d_attente_le_depot_aboutit(self):
        doc = self.neuf()
        with mock.patch('apps.ged.tasks.lire_le_texte_du_pdf.delay', side_effect=OSError), \
                self.captureOnCommitCallbacks(execute=True):
            services.add_version(doc, file_key='attachments/z', company=self.co, filename='z.pdf',
                                 size=1, mime='application/pdf', uploaded_by=self.auteur)
        self.assertEqual(doc.versions.count(), 1)
