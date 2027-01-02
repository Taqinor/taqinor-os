"""RES-6 — portail à onglets : la réponse s'est perdue, le client renvoie ; une seule écriture."""
from datetime import timedelta
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile

from apps.portail.models import DemandeTicketPortail, DocumentClientPortail
from apps.portail.tests.test_ntprt16_mes_contrats_maintenance import URL_LISTE, make_contrat
from apps.portail.tests.test_aud525_demandes_sav_client import BASE, AUD525DemandesSavClientTests
from apps.records.models import Activity
from django.test import TestCase
from django.utils import timezone


class EnvoiRefaitTests(TestCase):
    setUp = AUD525DemandesSavClientTests.setUp

    def _deposer(self, contenu, nom='image.jpg'):
        piece = {'file_key': 'k', 'filename': nom, 'size': len(contenu), 'mime': 'image/jpeg'}
        with patch('apps.records.storage.store_attachment', return_value=(piece, None)):
            return self.api.post('/api/django/portail/mes-documents/', {
                'type_document': 'facture_onee', 'libelle': '',
                'fichier': SimpleUploadedFile(nom, contenu, 'image/jpeg')}, format='multipart')

    def test_demande_sav(self):
        corps = {'sujet': 'Onduleur muet', 'description': 'Depuis hier'}
        premiere, seconde = (self.api.post(BASE, corps, format='json') for _ in range(2))
        self.assertEqual((premiere.status_code, seconde.status_code), (201, 201))
        self.assertEqual(premiere.data['id'], seconde.data['id'])
        self.api.post(BASE, {**corps, 'description': 'Encore ce matin'}, format='json')
        self.assertEqual(DemandeTicketPortail.objects.count(), 2)
        DemandeTicketPortail.objects.update(date_creation=timezone.now() - timedelta(hours=2))
        self.api.post(BASE, corps, format='json')
        self.assertEqual(DemandeTicketPortail.objects.count(), 3)

    def test_document(self):
        self.assertEqual(self._deposer(b'page un').status_code, 201)
        self.assertEqual(self._deposer(b'page un').status_code, 201)
        self.assertEqual(DocumentClientPortail.objects.count(), 1)
        # Un téléphone nomme toutes ses photos « image.jpg » : une autre photo n'est jamais avalée.
        self._deposer(b'page deux')
        self.assertEqual(DocumentClientPortail.objects.count(), 2)

    def test_demande_sur_contrat(self):
        url = f'{URL_LISTE}{make_contrat(self.company, self.client_a).id}/demander/'
        notes = Activity.objects.filter(body__startswith='[Portail client]')
        for _ in range(2):
            self.assertEqual(self.api.post(url, {'type_demande': 'resiliation'}, format='json').status_code, 200)
        self.assertEqual(notes.count(), 1)
        self.api.post(url, {'type_demande': 'renouvellement'}, format='json')
        self.assertEqual(notes.count(), 2)
