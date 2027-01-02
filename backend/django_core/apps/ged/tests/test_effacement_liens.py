"""Effacer une personne (loi 09-08) coupe aussitôt les liens de ses documents ;
ceux des autres, les documents et les preuves de signature restent."""
from django.apps import apps
from django.utils import timezone

from apps.ged import services
from apps.ged.demandes_pieces import demander_une_piece
from apps.ged.models import DemandeDocument, DemandeSignatureDocument, PartageGed
from apps.ged.tests.test_droits_des_documents import GED, SocieteAvecTousLesRoles
from django.contrib.contenttypes.models import ContentType
from rest_framework.test import APIClient


class LiensDUnePersonneEffaceeTests(SocieteAvecTousLesRoles):
    def setUp(self):
        super().setUp()
        modele = apps.get_model
        self.lead = modele('crm', 'Lead').objects.create(company=self.co, nom='Alaoui')
        self.fiches['lead_du_client'] = modele('crm', 'Lead').objects.create(
            company=self.co, nom='Alaoui', client=self.client_crm)
        self.fiches['ticket'] = modele('sav', 'Ticket').objects.create(
            company=self.co, client=self.client_crm, reference='SAV-1', created_by=self.auteur)
        self.autre = modele('crm', 'Client').objects.create(company=self.co, nom='Lahlou')

    def partage(self, document, *autres):
        lien = services.create_partage(document=document, company=self.co, created_by=self.auteur)
        lien.autres_documents.set(autres)
        return lien

    def signature(self, document, **champs):
        return DemandeSignatureDocument.objects.create(
            company=self.co, document=document, signataire_nom='Alaoui', created_by=self.auteur, **champs)

    def effacer(self, client=None):
        reponse = self.api(self.auteur).post(
            f'/api/django/crm/clients/{(client or self.client_crm).pk}/anonymize/', {}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)

    def codes(self, *chemins):
        return [APIClient().get(f'{GED}{chemin}').status_code for chemin in chemins]

    def test_les_partages_de_toutes_ses_fiches_sont_coupes(self):
        documents = {nom: self.document(fiche) for nom, fiche in self.fiches.items()}
        documents.update(
            client=self.document(self.client_crm), proprietaire=self.document(contact_id=self.client_crm.pk),
            produit=self.document(custom_data={'routage_client_id': self.client_crm.pk}),
            facture_rangee=self.document(custom_data={'routage_reference': 'FAC-1'}))
        liens = {nom: self.partage(document) for nom, document in documents.items()}
        liens['avec_d_autres'] = self.partage(self.document(), documents['devis'])
        self.effacer()
        for nom, lien in liens.items():
            with self.subTest(fiche=nom):
                self.assertEqual(self.codes(f'public/{lien.token}/', f'public/{lien.token}/infos/'), [404, 404])

    def test_ceux_des_autres_restent(self):
        siens = self.partage(self.document(self.autre))
        sans_fiche = self.partage(self.document())
        self.partage(self.document(self.client_crm))
        self.effacer()
        self.assertCountEqual(
            PartageGed.objects.filter(actif=True).values_list('pk', flat=True), [siens.pk, sans_fiche.pk])

    def test_la_piece_demandee_ne_s_envoie_plus(self):
        devis = self.fiches['devis']
        cible = (ContentType.objects.get_for_model(type(devis)), devis)
        demande = demander_une_piece(user=self.auteur, cible=cible, libelle='CIN')
        self.assertEqual(self.codes(f'depot/{demande.depot.token}/'), [200])
        self.effacer()
        self.assertEqual(self.codes(f'depot/{demande.depot.token}/'), [404])
        self.assertEqual(DemandeDocument.objects.get().statut, 'annulee')

    def test_la_signature_ne_s_ouvre_plus_et_la_preuve_reste(self):
        document = self.document(self.fiches['devis'])
        attente = self.signature(document)
        signee = self.signature(document, statut='signe', date_signature=timezone.now(), hash_contenu='a' * 64)
        self.effacer()
        self.assertEqual(self.codes(f'signature/{attente.token}/document/', f'signature/{signee.token}/document/'),
                         [404, 404])
        self.assertEqual(self.codes(f'signature/{attente.token}/'), [410])
        attente.refresh_from_db()
        signee.refresh_from_db()
        self.assertEqual((attente.statut, signee.statut, signee.hash_contenu), ('annule', 'signe', 'a' * 64))

    def test_un_prospect_efface_aussi(self):
        from apps.crm.dsr_provider import anonymiser_lead
        lien, client = self.partage(self.document(self.lead)), self.partage(self.document(self.client_crm))
        affaire = self.partage(self.document(self.fiches['devis']))
        with self.captureOnCommitCallbacks(execute=True):
            anonymiser_lead(self.co, self.lead, motif='essai')
            anonymiser_lead(self.co, self.fiches['lead_du_client'], motif='essai')
        self.assertEqual(
            self.codes(f'public/{lien.token}/infos/', f'public/{client.token}/infos/',
                       f'public/{affaire.token}/infos/'), [404, 200, 200])
