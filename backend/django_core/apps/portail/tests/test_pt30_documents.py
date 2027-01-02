"""PT-30 (D-PP-24) — les documents du client rangés sur « Votre dossier »."""
import json
import pathlib
from datetime import date
from unittest.mock import patch

from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from apps.facturation.models import Paiement
from apps.ged.models import AclGed, Cabinet, Document, DocumentVersion, Folder
from apps.installations.models import Installation
from apps.portail import lien_dossier
from apps.portail.tests.test_ntprt11_mes_factures import make_client, make_company, make_facture
from apps.ventes.models import Devis

CONTRAT = json.loads((pathlib.Path(__file__).parents[1] / 'contract_samples'
                      / 'dossier_client.json').read_text(encoding='utf-8'))['exemple']


class DocumentsDossierTests(TestCase):
    def setUp(self):
        cache.clear()
        self.company = make_company('pt30-co', 'PT30')
        self.api = APIClient()
        self.alpha, self.beta = (self._client_complet(n) for n in ('Alpha', 'Beta'))

    def _client_complet(self, nom):
        client = make_client(self.company, nom)
        devis = Devis.objects.create(company=self.company, client=client, reference=f'DEV-{nom}',
                                     statut='accepte', date_acceptation=date(2026, 10, 20))
        facture = make_facture(self.company, client)
        recu = Paiement.objects.create(company=self.company, facture=facture, montant='500.00',
                                       date_paiement=date.today())
        Paiement.objects.create(company=self.company, facture=facture, montant='-50.00',
                                date_paiement=date.today())
        Installation.objects.create(company=self.company, client=client, reference=f'CHT-{nom}',
                                    garantie_installation_mois=24)
        armoire = Cabinet.objects.create(company=self.company, nom=f'A-{nom}')
        dossier = Folder.objects.create(company=self.company, cabinet=armoire, nom='D')
        doc = Document.objects.create(company=self.company, folder=dossier, nom=f'Attestation {nom}')
        DocumentVersion.objects.create(company=self.company, document=doc, version=1, file_key='k',
                                       filename='attestation.pdf', size=4, mime='application/pdf')
        Document.objects.create(company=self.company, folder=dossier, nom='Interne')
        AclGed.objects.create(company=self.company, document=doc, client=client)
        lien = lien_dossier.ouvrir(self.company, client, None)
        return {'page': f'/api/django/public/portail/dossier/{lien.token}/',
                'devis-signe': devis.pk, 'recu': recu.pk, 'partage': doc.pk}

    def test_tout_est_range_sous_un_nom_clair(self):
        corps = self.api.get(self.alpha['page']).json()
        self.assertEqual(set(corps), set(CONTRAT))
        self.assertEqual([(d['type'], d['id']) for d in corps['documents']],
                         [(t, self.alpha[t]) for t in ('devis-signe', 'recu', 'partage')])
        self.assertEqual(set(corps['documents'][0]), set(CONTRAT['documents'][0]))
        self.assertEqual([d['nom'] for d in corps['documents']][::2],
                         ['Devis signé DEV-Alpha', 'Attestation Alpha'])
        self.assertEqual(corps['garanties'], [
            {'chantier': 'CHT-Alpha', 'lieu': None, 'garanties': CONTRAT['garanties'][0]['garanties']}])

    def test_chaque_fichier_s_ouvre_et_jamais_celui_d_un_autre_client(self):
        with patch('apps.ventes.public_views._octets_pdf_signe', return_value=b'%PDF-signe'), \
                patch('apps.ventes.utils.pdf.generate_recu_pdf', return_value=b'%PDF-recu'), \
                patch('apps.ged.services._fetch_version_bytes', return_value=(b'%PDF-ged', None)):
            for type_, octets in (('devis-signe', b'%PDF-signe'), ('recu', b'%PDF-recu'),
                                  ('partage', b'%PDF-ged')):
                with self.subTest(type_):
                    adresse = f"{self.alpha['page']}documents/{type_}/"
                    r = self.api.get(f'{adresse}{self.alpha[type_]}/')
                    self.assertEqual((r.status_code, r.content), (200, octets))
                    self.assertEqual(self.api.get(f'{adresse}{self.beta[type_]}/').status_code, 404)
            self.assertEqual(self.api.get(f"{self.alpha['page']}documents/interne/1/").status_code, 404)
