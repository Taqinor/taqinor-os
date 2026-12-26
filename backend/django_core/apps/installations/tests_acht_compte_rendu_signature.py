"""ACHT29 (C-ACHT-027) — le PDF « compte-rendu d'intervention » imprime la
signature recueillie (image data-URL, nom du signataire, date et heure) dans
le bloc « Le client / Bon pour accord » ; une intervention non signée garde
la case vide et le nom du client du chantier.

Rejoue CINT-3 : PDF d'une intervention signée sans image, sans nom, sans
date de signature.

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.installations.tests_acht_compte_rendu_signature"
"""
import base64
from datetime import datetime, timezone as fuseau
from unittest import mock

import fitz
from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from django.utils import timezone

from authentication.models import Company

from apps.crm.models import Client
from apps.installations import intervention_pdf
from apps.installations.intervention_pdf import compte_rendu_pdf, statut_imprime
from apps.installations.models import Installation, Intervention

User = get_user_model()

_PNG_1x1 = (
    b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08'
    b'\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\nIDATx\x9cc\x00\x01\x00\x00'
    b'\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82')
SIGNATURE = 'data:image/png;base64,' + base64.b64encode(_PNG_1x1).decode()


def _pdf(contenu):
    doc = fitz.open(stream=contenu, filetype='pdf')
    try:
        texte = '\n'.join(page.get_text() for page in doc)
        images = sum(len(page.get_images(full=True)) for page in doc)
    finally:
        doc.close()
    return texte, images


class StatutImprimeTests(SimpleTestCase):
    """Client 9, D5 — « Statut À préparer » était imprimé à côté de l'arrivée
    17:45 et du retour 17:54 : noter ces heures n'avance pas le statut."""

    def test_statut_coherent_avec_les_heures(self):
        S = Intervention.Statut
        h = [timezone.make_aware(datetime(2026, 12, 26, 17, m)) for m in (10, 45, 54, 58)]
        cas = (
            (S.A_PREPARER, None, None, None, 'À préparer'),
            (S.PRETE, None, None, None, 'Prête'),
            (S.A_PREPARER, h[0], None, None, 'En route'),
            (S.A_PREPARER, h[0], h[1], None, 'Sur site'),
            (S.SUR_SITE, h[0], None, None, 'Sur site'),
            (S.A_PREPARER, None, h[1], h[2], 'Non terminée'),
            (S.SUR_SITE, h[0], h[1], h[2], 'Non terminée'),
            (S.A_PREPARER, None, h[3], h[2], 'Sur site'),  # second passage
            (S.TERMINEE, h[0], h[1], h[2], 'Terminée'),
            (S.VALIDEE, None, None, None, 'Validée'),
        )
        for statut, depart, arrivee, retour, attendu in cas:
            with self.subTest(statut=statut, attendu=attendu):
                self.assertEqual(statut_imprime(Intervention(
                    statut=statut, depart_depot_le=depart, arrivee_site_le=arrivee,
                    retour_depot_le=retour)), attendu)


class CompteRenduSignatureTests(TestCase):
    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='co-acht29', defaults={'nom': 'Co ACHT29'})
        self.user = User.objects.create_user(
            username='resp-acht29', password='x', company=self.company,
            role_legacy='responsable')
        client = Client.objects.create(
            company=self.company, nom='Benali', prenom='Karim',
            email='acht29@example.invalid')
        self.inst = Installation.objects.create(
            company=self.company, reference='CH-ACHT29', client=client)

    def _intervention(self, **extra):
        return Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='pose', created_by=self.user,
            technicien=self.user, statut=Intervention.Statut.VALIDEE,
            **extra)

    def test_visite_non_terminee_jamais_a_preparer_a_cote_du_retour(self):
        iv = self._intervention(
            arrivee_site_le=timezone.make_aware(datetime(2026, 12, 26, 17, 45)),
            retour_depot_le=timezone.make_aware(datetime(2026, 12, 26, 17, 54)))
        iv.statut = Intervention.Statut.A_PREPARER
        texte, _images = _pdf(compte_rendu_pdf(iv))
        self.assertIn('26/12/2026 17:54', texte)
        self.assertIn('Non terminée', texte)
        self.assertNotIn('À préparer', texte)

    def test_signature_imprimee(self):
        signe_le = timezone.make_aware(datetime(2026, 10, 1, 10, 15))
        iv = self._intervention(
            signature_client=SIGNATURE, signataire_nom='M. ProbeSignataire',
            signe_le=signe_le)
        texte, images = _pdf(compte_rendu_pdf(iv))
        self.assertIn('M. ProbeSignataire', texte)
        self.assertIn('Signé le 01/10/2026 10:15', texte)
        # Témoin : la même fiche sans signature porte une image de moins
        # (le logo éventuel de la société est commun aux deux).
        _texte, images_temoin = _pdf(compte_rendu_pdf(self._intervention()))
        self.assertEqual(images, images_temoin + 1)

    def test_non_signee_case_vide(self):
        iv = self._intervention()
        texte, _images = _pdf(compte_rendu_pdf(iv))
        self.assertIn('Karim Benali', texte)
        self.assertNotIn('Signé le', texte)

    def test_arrivee_et_retour_a_l_heure_du_maroc(self):
        """Arrivée à 23 h 30, retour à 00 h 30 au Maroc (juillet 2026, UTC+1).
        Rouge avant : 22:30 et 23:30, le retour restant daté de la VEILLE."""
        iv = self._intervention(
            arrivee_site_le=datetime(2026, 7, 14, 22, 30, tzinfo=fuseau.utc),
            retour_depot_le=datetime(2026, 7, 14, 23, 30, tzinfo=fuseau.utc))
        with mock.patch.object(intervention_pdf, '_html_to_pdf',
                               return_value=b'%PDF') as rendu:
            compte_rendu_pdf(iv)
        html = rendu.call_args[0][0]
        self.assertIn('<strong>Arrivée</strong><span>14/07/2026 23:30</span>', html)
        self.assertIn('<strong>Retour</strong><span>15/07/2026 00:30</span>', html)
