"""Un document ou un dossier qu'une personne ne lit pas n'existe pour elle dans
aucune liste ni aucun corps de requête ; un dossier en lecture seule ne reçoit
rien et ne bouge pas ; un document à la corbeille ne se lit ni ne se signe plus."""
import io
import zipfile
from datetime import timedelta
from unittest import mock

from django.apps import apps
from django.contrib.contenttypes.models import ContentType
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from PIL import Image

from apps.ged import selectors, services
from apps.ged.models import (
    AclGed, ArchivageLegal, Coffre, DemandeDocument, DemandeSignatureDocument, Document, AnnotationDocument,
    DocumentTag, DocumentTagAssignment, Folder, PlanificationDocument, PolitiqueRetention, RegleDossier,
)
from apps.ged.routage_source import document_deja_route

from .test_droits_des_documents import GED, SocieteAvecTousLesRoles, lignes


def une_image():
    octets = io.BytesIO()
    Image.new('RGB', (8, 8), 'white').save(octets, 'PNG')
    return SimpleUploadedFile('photo.png', octets.getvalue(), content_type='image/png')


class Reserves(SocieteAvecTousLesRoles):
    def setUp(self):
        super().setUp()
        self.vendeur = self.compte('Commercial')
        self.api_vendeur = self.api(self.vendeur)
        self.ferme, self.lu = (Folder.objects.create(
            company=self.co, cabinet=self.dossier.cabinet, nom=nom) for nom in ('Fermé', 'Lu'))
        AclGed.objects.create(company=self.co, folder=self.ferme, niveau='gestion', utilisateur=self.auteur)
        AclGed.objects.create(company=self.co, folder=self.lu, niveau='lecture', utilisateur=self.vendeur)
        self.cache = self.document(folder=self.ferme, nom='Secret')
        self.ouvert = self.document(created_by=self.vendeur)


class DossiersReservesTests(Reserves):
    def test_un_dossier_en_lecture_seule_ne_bouge_pas(self):
        sous = Folder.objects.create(company=self.co, cabinet=self.lu.cabinet, parent=self.lu, nom='Sous')
        url = f'{GED}dossiers/{sous.pk}/'
        corps = {'cabinet': sous.cabinet_id, 'parent': self.lu.pk, 'nom': 'Z'}
        for reponse in (
                self.api_vendeur.post(f'{url}deplacer/', {'parent': None}, format='json'),
                self.api_vendeur.patch(url, {'nom': 'Z'}, format='json'),
                self.api_vendeur.delete(url),
                self.api_vendeur.post(f'{GED}dossiers/', corps, format='json')):
            self.assertEqual(reponse.status_code, 403, reponse.content)
        sous.refresh_from_db()
        self.assertEqual((sous.nom, sous.parent_id), ('Sous', self.lu.pk))

    def test_un_dossier_ferme_n_est_pas_une_destination(self):
        mien = Folder.objects.create(company=self.co, cabinet=self.lu.cabinet, nom='Mien')
        for reponse in (
                self.api_vendeur.post(f'{GED}dossiers/{mien.pk}/deplacer/', {'parent': self.ferme.pk}, format='json'),
                self.api_vendeur.post(f'{GED}dossiers/', {
                    'cabinet': mien.cabinet_id, 'parent': self.ferme.pk, 'nom': 'X'}, format='json')):
            self.assertIn(reponse.status_code, (400, 404, 409), reponse.content)
        self.api_vendeur.patch(f'{GED}dossiers/{mien.pk}/', {'parent': self.ferme.pk}, format='json')
        self.assertFalse(Folder.objects.filter(parent=self.ferme).exists())

    def test_aucun_depot_dans_un_dossier_reserve(self):
        depots = {
            'documents/scan-lot/': lambda: {'fichier': une_image()},
            'documents/assembler-photos/': lambda: {'photos': une_image(), 'nom': 'x'},
            'documents/deposer-lot-scans-separe/': lambda: {'fichier': une_image()},
            'documents/import-masse/': lambda: {'metadonnees': SimpleUploadedFile('m.csv', b'nom\nx\n')},
        }
        for dossier, attendu in ((self.ferme, 404), (self.lu, 403)):
            for chemin, corps in depots.items():
                with self.subTest(chemin=chemin, dossier=dossier.nom):
                    self.assertEqual(self.api_vendeur.post(
                        GED + chemin, {'folder': dossier.pk, **corps()}, format='multipart').status_code, attendu)
            with self.subTest(chemin='documents/', dossier=dossier.nom):
                self.assertEqual(self.api_vendeur.post(
                    f'{GED}documents/', {'folder': dossier.pk, 'nom': 'x'}, format='json').status_code, attendu)
                self.assertIn(self.api_vendeur.patch(
                    f'{GED}documents/{self.ouvert.pk}/', {'folder': dossier.pk}, format='json').status_code,
                    (attendu, 409))
                lot = self.api_vendeur.post(f'{GED}documents/operations-lot/', {
                    'documents': [self.ouvert.pk], 'operation': 'deplacer', 'params': {'folder': dossier.pk}},
                    format='json')
                self.assertEqual(lot.data['resultats'], [])
        self.assertEqual(Document.objects.filter(folder__in=[self.ferme, self.lu]).count(), 1)

    def test_l_equipe_range_toujours_dans_un_dossier_ouvert(self):
        self.assertEqual(self.api_vendeur.post(
            f'{GED}documents/', {'folder': self.dossier.pk, 'nom': 'x'}, format='json').status_code, 201)
        sous = self.api_vendeur.post(f'{GED}dossiers/', {
            'cabinet': self.dossier.cabinet_id, 'parent': self.dossier.pk, 'nom': 'S'}, format='json')
        self.assertEqual(sous.status_code, 201, sous.content)
        self.assertEqual(self.api_vendeur.post(
            f"{GED}dossiers/{sous.data['id']}/deplacer/", {'parent': None}, format='json').status_code, 200)


class DocumentsCachesTests(Reserves):
    def test_un_numero_cache_repond_comme_un_numero_invente(self):
        tag = DocumentTag.objects.create(company=self.co, nom='T', slug='t')
        corps = {
            'tag-assignments/': lambda pk: {'document': pk, 'tag': tag.pk},
            'annotations/': lambda pk: {'version': pk, 'type': 'commentaire', 'page': 1, 'contenu': 'x'},
            'planifications/': lambda pk: {'document': pk, 'libelle': 'x', 'echeance': '2027-03-01'},
            'archivages-legaux/': lambda pk: {'document': pk},
        }
        for chemin, faire in corps.items():
            with self.subTest(chemin=chemin):
                cache = self.cache.version_lue.pk if chemin == 'annotations/' else self.cache.pk
                reponses = [self.api_vendeur.post(GED + chemin, faire(pk), format='json')
                            for pk in (cache, 999999)]
                self.assertEqual(*[r.status_code for r in reponses])
                self.assertIn(reponses[0].status_code, (400, 404))
                textes = [str({k: v for k, v in r.data.items() if k != 'error'}) for r in reponses]
                self.assertEqual(textes[0].replace(str(cache), '#'), textes[1].replace('999999', '#'))
        for modele in (DocumentTagAssignment, AnnotationDocument, PlanificationDocument, ArchivageLegal):
            self.assertFalse(modele.objects.exists(), modele)

    def test_ce_que_la_personne_lit_s_etiquette_encore(self):
        tag = DocumentTag.objects.create(company=self.co, nom='T', slug='t')
        self.assertEqual(self.api_vendeur.post(
            f'{GED}tag-assignments/', {'document': self.ouvert.pk, 'tag': tag.pk}, format='json').status_code, 201)

    def test_aucune_liste_ne_nomme_un_document_cache(self):
        PolitiqueRetention.objects.create(company=self.co, nom='P', duree_conservation_jours=1)
        Document.objects.update(created_at=timezone.now() - timedelta(days=30))
        for doc in (self.cache, self.ouvert):
            DemandeSignatureDocument.objects.create(
                company=self.co, document=doc, signataire_nom='S', signataire_email='s@example.com')
            services.journaliser_acces(doc, utilisateur=self.auteur, type_acces='apercu')
            DemandeDocument.objects.create(
                company=self.co, folder=doc.folder, libelle='CIN', destinataire_email='p@example.com')
        regle = RegleDossier.objects.create(company=self.co, folder=self.ferme, nom='R')
        for api, voit in ((self.api_vendeur, False), (self.api(self.compte('Directeur')), True)):
            for chemin in ('politiques-retention/echus/', 'demandes-signature/tableau-bord/', 'journal-acces/'):
                with self.subTest(chemin=chemin, voit=voit):
                    reponse = api.get(GED + chemin)
                    self.assertEqual(reponse.status_code, 200)
                    self.assertIn(self.ouvert.nom, reponse.content.decode())
                    self.assertEqual('Secret' in reponse.content.decode(), voit)
            demandes = api.get(f'{GED}demandes-document/').data
            self.assertEqual(len(demandes.get('results', demandes) if isinstance(demandes, dict) else demandes),
                             2 if voit else 1)
            self.assertEqual(api.get(f'{GED}regles-dossier/{regle.pk}/executions/').status_code,
                             200 if voit else 404)

    def test_une_destruction_ne_designe_pas_un_document_cache(self):
        reponse = self.api_vendeur.post(f'{GED}demandes-disposition/', {
            'libelle': 'L', 'documents': [self.cache.pk], 'action': 'archiver'}, format='json')
        self.assertEqual(reponse.status_code, 409)
        self.assertNotIn('Secret', str(reponse.data))


class CorbeilleTests(Reserves):
    def test_la_corbeille_garde_les_limites_de_lecture(self):
        routee = self.document(created_by=self.auteur, custom_data={
            'routage_reference': 'FAC-1', 'routage_source': 'facture'})
        Document.objects.update(supprime_le=timezone.now())
        for role in ('Technicien', 'Viewer'):
            with self.subTest(role=role):
                self.assertNotIn(routee.pk, lignes(self.api(self.compte(role)).get(f'{GED}documents/corbeille/')))
        self.assertIn(routee.pk, lignes(self.api(self.compte('Directeur')).get(f'{GED}documents/corbeille/')))

    def test_un_document_a_la_corbeille_ne_se_signe_plus(self):
        demande = DemandeSignatureDocument.objects.create(
            company=self.co, document=self.ouvert, signataire_nom='S', signataire_email='s@example.com')
        autre = DemandeSignatureDocument.objects.create(
            company=self.co, document=self.ouvert, signataire_nom='S', signataire_email='s@example.com')
        signataire = autre.signataires.create(
            company=self.co, nom='S', email='s@example.com', ordre=1, statut='notifie')
        liens = (f'{GED}signature/{demande.token}/', f'{GED}signataire/{signataire.token}/')
        self.client.logout()
        for lien in liens:
            self.assertEqual(self.client.get(lien).status_code, 200, lien)
        self.ouvert.supprime_le = timezone.now()
        self.ouvert.save(update_fields=['supprime_le'])
        for lien in liens:
            self.assertEqual(self.client.get(lien).status_code, 404, lien)
            self.assertEqual(self.client.post(lien, {
                'action': 'signer', 'consentement': True, 'nom': 'S'},
                content_type='application/json').status_code, 404, lien)
        demande.refresh_from_db()
        self.assertEqual(demande.statut, 'en_attente')


class CopiesTests(Reserves):
    def setUp(self):
        super().setUp()
        self.coffre = Coffre.objects.create(company=self.co, nom='K', proprietaire=self.auteur)
        self.source = self.document(self.fiches['facture'], coffre=self.coffre, custom_data={
            'routage_reference': 'FAC-1', 'routage_source': 'facture'})
        import fitz
        pdf = fitz.open()
        for _ in range(2):
            pdf.new_page()
        for cible, valeur in (('_octets_version', pdf.tobytes()), ('_store_bytes', ('cle', {}))):
            pose = mock.patch.object(services, cible, return_value=valeur)
            pose.start()
            self.addCleanup(pose.stop)

    def test_une_copie_se_lit_comme_son_original(self):
        copies = [
            *services.scinder_pdf(self.source.version_lue, [1, 2], created_by=self.auteur),
            services.fusionner_pdf([self.source, self.source], created_by=self.auteur),
            services.caviarder_document(
                self.source.version_lue, [{'page': 0, 'x0': 10, 'y0': 10, 'x1': 30, 'y1': 30}],
                created_by=self.auteur)]
        facture = ContentType.objects.get_for_model(type(self.fiches['facture']))
        for copie in copies:
            with self.subTest(copie=copie.nom):
                self.assertEqual(copie.coffre_id, self.coffre.pk)
                self.assertEqual(copie.custom_data['routage_reference'], 'FAC-1')
                self.assertTrue(copie.liens.filter(content_type=facture).exists())
        self.assertEqual(document_deja_route(self.co, 'FAC-1', {}), self.source)
        self.source.supprime_le = timezone.now()
        self.source.save(update_fields=['supprime_le'])
        self.assertIsNone(document_deja_route(self.co, 'FAC-1', {}))

    def test_le_contenu_d_un_coffre_ne_rejoint_pas_un_document_ouvert(self):
        with self.assertRaises(ValueError):
            services.fusionner_pdf([self.source, self.source], cible=self.ouvert, created_by=self.auteur)


class FichiersLourdsTests(Reserves):
    def test_un_zip_ne_deplie_jamais_plus_que_la_limite(self):
        octets = io.BytesIO()
        with zipfile.ZipFile(octets, 'w', zipfile.ZIP_DEFLATED) as archive:
            archive.writestr('lourd.pdf', b'0' * (11 * 1024 * 1024))
        rapport = services.importer_en_masse(
            company=self.co, folder=self.dossier, lignes=[{'nom': 'L', 'fichier': 'lourd.pdf'}],
            zip_bytes=octets.getvalue(), created_by=self.auteur)
        self.assertEqual(rapport['crees'], 0)
        self.assertIn('trop volumineux', rapport['erreurs'][0]['detail'])

    def test_une_photo_demesuree_est_refusee_par_un_message(self):
        with mock.patch.object(Image, 'MAX_IMAGE_PIXELS', 10):
            reponse = self.api_vendeur.post(f'{GED}documents/assembler-photos/', {
                'folder': self.dossier.pk, 'photos': une_image(), 'nom': 'x'}, format='multipart')
        self.assertEqual(reponse.status_code, 400, reponse.content[:200])


class EtiquettesEtSuivisTests(Reserves):
    def test_ceux_d_une_fiche_fermee_ne_se_lisent_pas(self):
        modele, devis = apps.get_model, self.fiches['devis']
        ct = ContentType.objects.get_for_model(type(devis))
        tag = modele('records', 'Tag').objects.create(company=self.co, nom='T')
        pose = modele('records', 'TaggedItem').objects.create(tag=tag, content_type=ct, object_id=devis.pk)
        suivis = [modele('records', 'Follower').objects.create(
            company=self.co, user=qui, content_type=ct, object_id=devis.pk) for qui in (self.auteur, self.vendeur)]
        base = '/api/django/records/'
        self.assertEqual(lignes(self.api_vendeur.get(f'{base}tagged-items/')), set())
        self.assertIn(self.api_vendeur.delete(f'{base}tagged-items/{pose.pk}/').status_code, (403, 404))
        self.assertEqual(lignes(self.api_vendeur.get(f'{base}followers/')), {suivis[1].pk})
        directeur = self.api(self.compte('Directeur'))
        self.assertEqual(lignes(directeur.get(f'{base}tagged-items/')), {pose.pk})
        self.assertEqual(lignes(directeur.get(f'{base}followers/')), {s.pk for s in suivis})


class MemesDroitsPartoutTests(Reserves):
    def test_les_ids_lus_comptent_la_corbeille_et_jamais_le_cache(self):
        self.ouvert.supprime_le = timezone.now()
        self.ouvert.save(update_fields=['supprime_le'])
        self.assertEqual(
            selectors.ids_documents_lus([self.ouvert.pk, self.cache.pk], self.vendeur), {self.ouvert.pk})


class EnvoisEnMasseTests(Reserves):
    """Un lot d'envoi porte le nom et l'e-mail de chaque destinataire."""

    def setUp(self):
        super().setUp()
        self.lot = apps.get_model('ged', 'LotEnvoi').objects.create(
            company=self.co, libelle='L', created_by=self.auteur, total=1,
            resultats=[{'nom': 'Alaoui', 'email': 'a@example.com', 'ok': True}])

    def test_un_lot_se_lit_comme_les_documents_qu_il_a_produits(self):
        for role, voit in (('Directeur', True), ('Commercial responsable', True),
                           ('Commercial', False), ('Magasinier', False), ('Technicien', False)):
            with self.subTest(role=role):
                api = self.api_vendeur if role == 'Commercial' else self.api(self.compte(role))
                self.assertEqual(lignes(api.get(f'{GED}lots-envoi/')), {self.lot.pk} if voit else set())

    def test_le_client_d_un_collegue_n_est_pas_un_destinataire(self):
        modele = apps.get_model('ged', 'ModeleDocument').objects.create(
            company=self.co, nom='M', corps_html='<p>x</p>')
        cache = self.api_vendeur.post(f'{GED}lots-envoi/envoi-masse/', {
            'modele': modele.pk, 'clients': [self.client_crm.pk]}, format='json')
        self.assertIn(cache.status_code, (403, 404), cache.content)
        self.assertNotIn(b'Alaoui', cache.content)
        self.assertEqual(apps.get_model('ged', 'LotEnvoi').objects.count(), 1)


class NomsDeFichiersTests(Reserves):
    def test_un_zip_ne_sort_pas_du_dossier_ou_on_l_ouvre(self):
        for nom in ('../../demarrage/x.pdf', '..\\..\\x.pdf', 'facture\u202efdp.exe', 'a\x00b.pdf', '..'):
            self.ouvert.versions.update(filename=nom.replace('\x00', ''))
            with self.subTest(nom=nom):
                octets, _erreurs = services.zipper_documents([self.ouvert])
                for entree in zipfile.ZipFile(io.BytesIO(octets)).namelist():
                    self.assertFalse(set('/\\\u202e\x00') & set(entree), entree)
                    self.assertTrue(entree.strip('. '), entree)

    def test_un_nom_demesure_ou_invisible_ne_casse_rien(self):
        for nom in ('n' * 300, 'a\x00b', 'x\u202efdp.exe', ' '):
            with self.subTest(nom=nom[:12]):
                creation = self.api_vendeur.post(
                    f'{GED}documents/', {'folder': self.dossier.pk, 'nom': nom}, format='json')
                self.assertIn(creation.status_code, (201, 400), creation.content)
