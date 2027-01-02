"""DT-57 — un lien dit la langue du client à qui il est destiné, et rien d'autre de lui."""
from django.apps import apps
from django.contrib.contenttypes.models import ContentType
from rest_framework.test import APIClient

from apps.crm import services as services_crm
from apps.ged import services
from apps.ged.demandes_pieces import demander_une_piece
from apps.ged.models import DemandeSignatureDocument
from apps.ged.tests.test_droits_des_documents import GED, SocieteAvecTousLesRoles


class LangueDuClientTests(SocieteAvecTousLesRoles):
    def setUp(self):
        super().setUp()
        self.client_crm.langue_document = 'ar'
        self.client_crm.save(update_fields=['langue_document'])
        self.francophone = apps.get_model('crm', 'Client').objects.create(company=self.co, nom='Lahlou')

    def langue(self, chemin):
        reponse = APIClient().get(f'{GED}{chemin}')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        return reponse.json()['langue']

    def du_partage(self, document, *autres, **options):
        lien = services.create_partage(document=document, company=self.co, created_by=self.auteur, **options)
        lien.autres_documents.set(autres)
        return self.langue(f'public/{lien.token}/infos/')

    def test_la_fiche_du_client_ou_celle_qui_mene_a_lui(self):
        self.assertEqual(self.du_partage(self.document(self.client_crm)), 'ar')
        self.assertEqual(self.du_partage(self.document(self.fiches['devis'])), 'ar')
        self.assertEqual(self.du_partage(self.document(contact_id=self.client_crm.pk)), 'ar')
        self.assertEqual(self.du_partage(self.document(custom_data={'routage_client_id': self.client_crm.pk})), 'ar')

    def test_le_francais_sinon(self):
        self.assertEqual(self.du_partage(self.document()), 'fr')
        self.assertEqual(self.du_partage(self.document(self.francophone)), 'fr')
        self.assertEqual(self.du_partage(self.document(self.client_crm), self.document(self.francophone)), 'fr')

    def test_un_prospect_darija_ne_fait_pas_arriver_l_arabe(self):
        lead = apps.get_model('crm', 'Lead').objects.create(
            company=self.co, nom='Tazi', prenom='Omar', langue_preferee='darija', owner=self.auteur)
        client = services_crm.resolve_client_for_lead(lead)
        self.assertEqual(client.langue_document, 'ar')
        self.assertEqual(self.du_partage(self.document(client)), 'fr')
        api = self.api(self.auteur)
        for langue in ('fr', 'ar'):
            reponse = api.patch(f'/api/django/crm/clients/{client.pk}/', {'langue_document': langue}, format='json')
            self.assertEqual(reponse.status_code, 200, reponse.content)
            self.assertEqual(self.du_partage(self.document(client)), langue)

    def test_rien_avant_le_mot_de_passe(self):
        self.assertEqual(self.du_partage(self.document(self.client_crm), password='secret-9'), '')

    def test_la_piece_demandee_et_la_signature(self):
        devis = self.fiches['devis']
        demande = demander_une_piece(
            user=self.auteur, cible=(ContentType.objects.get_for_model(type(devis)), devis), libelle='CIN')
        self.assertEqual(self.langue(f'depot/{demande.depot.token}/'), 'ar')
        signature = DemandeSignatureDocument.objects.create(
            company=self.co, document=self.document(devis), signataire_nom='Alaoui', created_by=self.auteur)
        self.assertEqual(self.langue(f'signature/{signature.token}/'), 'ar')
