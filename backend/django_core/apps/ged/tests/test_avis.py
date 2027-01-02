"""Ce que Documents écrit dans la cloche, et où mène chaque ligne."""
from datetime import timedelta
from unittest import mock

from django.contrib.contenttypes.models import ContentType
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from rest_framework.test import APIClient

from apps.ged import services
from apps.ged.avis import jours_restants
from apps.ged.demandes_pieces import demander_une_piece
from apps.ged.models import DemandeSignatureDocument, Document, PlanificationDocument
from apps.ged.tests.test_droits_des_documents import GED, SocieteAvecTousLesRoles
from apps.notifications.models import Notification
from apps.notifications.services import notify


class AvisDeDocumentsTests(SocieteAvecTousLesRoles):
    def recues(self, qui):
        return list(Notification.objects.filter(recipient=qui).order_by('pk').values_list(
            'title', 'objet', 'phrase', 'link'))

    def envoyer(self, depot, **champs):
        meta = {'file_key': 'attachments/recu', 'filename': 'cin.pdf', 'size': 9, 'mime': 'application/pdf'}
        with mock.patch('apps.ged.views.store_attachment', return_value=(meta, None)):
            reponse = APIClient().post(f'{GED}depot/{depot.token}/', {
                'file': SimpleUploadedFile('cin.pdf', b'%PDF-1.4', 'application/pdf'), **champs}, format='multipart')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        return Document.objects.get(pk=reponse.data['document'])

    def test_un_fichier_arrive_par_un_lien_previent_son_createur_seul(self):
        responsable = self.compte('Commercial responsable')
        Notification.objects.all().delete()
        depot = services.create_depot_public(folder=self.dossier, company=self.co, created_by=responsable)
        recu = self.envoyer(depot, nom='Samira')
        self.assertEqual(self.recues(responsable), [(
            'Fichier reçu : cin.pdf', 'Samira', 'cin.pdf : fichier reçu par votre lien, envoyé par Samira.',
            f'/ged?document={recu.pk}')])
        self.assertEqual(Notification.objects.exclude(recipient=responsable).count(), 0)

    def test_une_piece_demandee_dit_laquelle_et_pour_quel_client(self):
        devis = self.fiches['devis']
        demande = demander_une_piece(
            user=self.auteur, cible=(ContentType.objects.get_for_model(type(devis)), devis), libelle='CIN')
        recu = self.envoyer(demande.depot)
        self.assertEqual(self.recues(self.auteur), [(
            'Fichier reçu : CIN', 'Alaoui', 'CIN : fichier reçu par votre lien.', f'/ged?document={recu.pk}')])

    def test_sans_cloche_le_fichier_est_quand_meme_recu(self):
        depot = services.create_depot_public(folder=self.dossier, company=self.co, created_by=self.auteur)
        with mock.patch('apps.notifications.services.notify', side_effect=RuntimeError):
            self.envoyer(depot)
        depot.created_by = None
        depot.save()
        self.envoyer(depot)
        self.assertEqual(self.recues(self.auteur), [])

    def test_une_signature_qui_expire_se_dit_en_clair_et_ouvre_le_document(self):
        document = self.document(nom='Contrat')
        midi = timezone.localtime().replace(hour=12, minute=0)
        DemandeSignatureDocument.objects.create(
            company=self.co, document=document, signataire_nom='Alaoui', created_by=self.auteur,
            expires_at=midi + timedelta(hours=3))
        services.notifier_emetteur_expiration_proche(self.co, now=midi)
        self.assertEqual(self.recues(self.auteur), [(
            "Demande de signature « Contrat » expire aujourd'hui", 'Alaoui', "Personne n'a encore signé.",
            f'/ged?document={document.pk}')])
        self.assertEqual([jours_restants(n) for n in (1, 3)], ['expire demain', 'expire dans 3 jours'])

    def test_chaque_relance_ouvre_le_bon_endroit(self):
        document = self.document(nom='Contrat')
        PlanificationDocument.objects.create(
            company=self.co, document=document, libelle='À relire', assigne_a=self.auteur,
            echeance=timezone.localdate())
        services.notifier_planifications_echues(self.co)
        services.relancer_demande_document(services.creer_demande_document(
            folder=self.dossier, company=self.co, libelle='RIB', utilisateur=self.auteur))
        self.assertEqual([ligne[3] for ligne in self.recues(self.auteur)],
                         [f'/ged?document={document.pk}', f'/ged?dossier={self.dossier.pk}'])

    def test_une_alerte_de_securite_va_aux_directeurs_en_exercice(self):
        directeur = self.compte('Directeur')
        self.assertIn(directeur, services._administrateurs_societe(self.co))
        self.assertIsNotNone(notify(directeur, 'security_alert', 'Essai', company=self.co))
