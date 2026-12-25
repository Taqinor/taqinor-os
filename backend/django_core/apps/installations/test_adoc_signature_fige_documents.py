"""ADOC71 — BL figé en GED AU GESTE « signer-client ».

ACHT1532 (décision du 24/12/2026) — ce geste ne fige et ne partage que le BON
DE LIVRAISON : aucun PV de réception n'est créé ni partagé par ce chemin.

Constat C-ADOC-038 (C9, S2) — sonde CHANT #69 : sans téléchargement
intermédiaire, un PV signé puis un chantier modifié imprimait la NOUVELLE
puissance au premier GET (le gel ADOC70 n'avait lieu qu'au téléchargement).

Rendu WeasyPrint réel, GED et MinIO de test réels (aucun mock de la source).
(Module à la racine de l'app : ``apps/installations/tests.py`` existe déjà,
un paquet ``tests/`` le masquerait.)

Run :
    python manage.py test apps.installations.test_adoc_signature_fige_documents -v2
"""
import hashlib
import itertools
from decimal import Decimal
from unittest.mock import patch

import fitz
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client
from apps.documents import builders
from apps.ged import services as ged_services
from apps.installations.models import Installation, InstallationActivity
from apps.records.storage import fetch_attachment
from authentication.models import Company

User = get_user_model()
_seq = itertools.count(1)
SIG_A = ('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAf'
         'FcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==')
SIG_B = ('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAf'
         'FcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==')


def _texte(contenu):
    doc = fitz.open(stream=contenu, filetype='pdf')
    try:
        return '\n'.join(page.get_text() for page in doc)
    finally:
        doc.close()


def _sha(data):
    return hashlib.sha256(data).hexdigest()


class SignatureFigeDocumentsTests(TestCase):
    def setUp(self):
        n = next(_seq)
        self.company = Company.objects.create(
            slug=f'adoc71-co-{n}', nom=f'ADOC71 Co {n}')
        self.user = User.objects.create_user(
            username=f'adoc71-resp-{n}', password='x',
            company=self.company, role_legacy='responsable')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        client = Client.objects.create(
            company=self.company, nom='Alaoui', prenom='Samir',
            telephone='+212600000071')
        self.chantier = Installation.objects.create(
            company=self.company, reference=f'CH-ADOC71-{n}', client=client,
            statut=Installation.Statut.INSTALLE,
            puissance_installee_kwc=Decimal('6.60'),
            site_adresse='12 rue Ancienne', site_ville='Rabat')

    def _url(self, route):
        return f'/api/django/installations/chantiers/{self.chantier.pk}/{route}/'

    def _signer(self, signature=SIG_A, **extra):
        return self.api.post(
            self._url('signer-client'),
            {'signature_client': signature, 'signataire_nom': 'Samir Alaoui',
             **extra}, format='json')

    def _modifier_chantier(self):
        Installation.objects.filter(pk=self.chantier.pk).update(
            puissance_installee_kwc=Decimal('8.00'),
            site_adresse='99 boulevard Nouveau')

    def _document(self, source_type):
        return ged_services.find_document_by_source(
            self.company, source_type=source_type, source_id=self.chantier.pk)

    def _octets_en_vigueur(self, document):
        version = document.versions.order_by('-version').first()
        data, err = fetch_attachment(version.file_key)
        self.assertIsNone(err)
        return data

    def _get(self, route):
        r = self.api.get(
            f'/api/django/documents/chantiers/{self.chantier.pk}/{route}/')
        self.assertEqual(r.status_code, 200, getattr(r, 'data', r))
        return r.content

    def _partages(self):
        from apps.ged.selectors import documents_partages_client_portail
        return {d.pk for d in documents_partages_client_portail(
            self.company, self.chantier.client_id)}

    def test_signer_client_fige_le_seul_bl_a_l_instant(self):
        r = self._signer()
        self.assertEqual(r.status_code, 200, r.data)
        # GED relue juste après le POST : BL déjà figé, aucun PV (ACHT1532),
        # même à l'étape « Installé ».
        bl_doc = self._document(builders.SOURCE_BON_LIVRAISON)
        self.assertIsNotNone(bl_doc)
        self.assertIsNone(self._document(builders.SOURCE_PV_RECEPTION))
        fige = self._octets_en_vigueur(bl_doc)

        self._modifier_chantier()
        servi = self._get('bon-livraison')

        self.assertEqual(_sha(servi), _sha(fige))
        self.assertNotIn('99 boulevard Nouveau', _texte(servi))
        self.assertEqual(bl_doc.versions.count(), 1)

    def test_signature_a_l_etape_signe_bl_seul_et_pv_deja_fige_garde(self):
        """ACHT1532 — à l'étape « Signé » : bon de livraison figé et partagé,
        aucun PV de réception créé ni partagé ; un PV figé avant la décision
        reste en GED, inchangé et toujours partagé.
        ROUGE AVANT : PV de réception figé et partagé."""
        Installation.objects.filter(pk=self.chantier.pk).update(
            statut=Installation.Statut.SIGNE)
        self.assertEqual(self._signer(SIG_A).status_code, 200)
        bl_doc = self._document(builders.SOURCE_BON_LIVRAISON)
        self.assertIsNotNone(bl_doc)
        self.assertIsNone(self._document(builders.SOURCE_PV_RECEPTION))
        self.assertEqual(self._partages(), {bl_doc.pk})

        # PV figé par l'ancien comportement du geste de signature.
        self.chantier.refresh_from_db()
        builders._servir_pv(self.chantier)
        pv_doc = self._document(builders.SOURCE_PV_RECEPTION)
        self.assertIsNotNone(pv_doc)
        avant = self._octets_en_vigueur(pv_doc)
        r = self._signer(SIG_B, motif_override_signature='Signature illisible')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(bl_doc.versions.count(), 2)
        self.assertEqual(pv_doc.versions.count(), 1)
        self.assertEqual(_sha(self._octets_en_vigueur(pv_doc)), _sha(avant))
        self.assertEqual(self._partages(), {bl_doc.pk, pv_doc.pk})

    def test_resignature_motivee_cree_une_nouvelle_version(self):
        self.assertEqual(self._signer(SIG_A).status_code, 200)
        bl_doc = self._document(builders.SOURCE_BON_LIVRAISON)
        self.assertEqual(bl_doc.versions.count(), 1)
        r = self._signer(SIG_B, motif_override_signature='Signature illisible')
        self.assertEqual(r.status_code, 200, r.data)
        bl_doc.refresh_from_db()
        self.assertEqual(bl_doc.versions.count(), 2)
        self.assertIsNone(self._document(builders.SOURCE_PV_RECEPTION))

    def test_panne_ged_n_empeche_pas_la_signature(self):
        with patch('apps.documents.builders.figer_bon_livraison_signe',
                   side_effect=RuntimeError('MinIO indisponible')), \
                self.assertLogs('apps.installations', level='WARNING'):
            r = self._signer()
        self.assertEqual(r.status_code, 200, r.data)
        self.chantier.refresh_from_db()
        self.assertIsNotNone(self.chantier.signe_le)
        notes = list(InstallationActivity.objects.filter(
            installation=self.chantier).values_list('body', flat=True))
        self.assertTrue(any('Signature client enregistrée' in (b or '')
                            for b in notes), notes)
        self.assertTrue(any('gel' in (b or '').lower() for b in notes), notes)
        # Repli ADOC70 : le premier GET fige.
        self._get('bon-livraison')
        self.assertIsNotNone(self._document(builders.SOURCE_BON_LIVRAISON))
