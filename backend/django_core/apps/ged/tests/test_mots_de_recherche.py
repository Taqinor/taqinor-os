"""CHE-1 — ce qu'une personne tape dans la recherche de Documents, et ce qu'elle
trouve : le tableau du rapport « classement et recherche », joué tel quel.
"""
import unicodedata
from datetime import datetime, timezone

from apps.ged.models import Document
from apps.ged.mots_recherche import termes

from .test_droits_des_documents import GED, SocieteAvecTousLesRoles

LYDEC, CONTRAT, ARABE = 'Facture Lydec décembre 2026.pdf', 'Contrat Fassi signé.pdf', 'فاتورة الكهرباء.pdf'
SCAN, PHOTO = 'Scan_0001.pdf', 'IMG_4821.jpg'


class MotsDeRechercheTests(SocieteAvecTousLesRoles):
    TROUVE = (
        ({LYDEC}, ('facture lydec', 'lydec facture', 'FACTURES LYDEC', 'facture de lydec', 'lydec, facture', '"lydec"',
                   'lydec decembre', 'décembre 2026', 'DECEMBRE 2026', 'facture lydec décembre 2026')),
        ({CONTRAT}, ('contrat signe', 'contrats fassi', 'Contrat Fassi signé', 'fassi', 'le contrat de fassi')),
        ({ARABE}, ('الكهرباء',)),
        ({SCAN}, ('02/01/2027', '2027-01-02', '2/1/2027', 'janvier 2027', 'scan 0001', 'scan janvier 2027')),
        ({PHOTO}, ('IMG_4821', 'photo lâmrani', 'photos lamrani', 'photo')),
        (set(), ('45/13/2027', 'zzz', ',', '%', 'facture fassi', 'janvier 2020')),
    )

    def setUp(self):
        super().setUp()
        self.qui = self.compte('Directeur')
        ancien = datetime(2026, 11, 20, 12, tzinfo=timezone.utc)
        noms = [LYDEC, unicodedata.normalize('NFD', CONTRAT), ARABE, SCAN]  # un Mac écrit « é » en deux signes
        for nom in noms:
            doc = self.document(nom=nom)
            quand = datetime(2027, 1, 2, 12, tzinfo=timezone.utc) if nom == SCAN else ancien
            Document.objects.filter(pk=doc.pk).update(created_at=quand)
        lead = self.fiches['mon_lead']
        type(lead).objects.filter(pk=lead.pk).update(nom='Lâmrani')
        piece = self.piece(lead)
        type(piece).objects.filter(pk=piece.pk).update(filename=PHOTO, mime='image/jpeg', created_at=ancien)

    def test_le_tableau(self):
        api = self.api(self.qui)
        for attendu, demandes in self.TROUVE:
            for q in demandes:
                with self.subTest(q=q):
                    corps = api.get(f'{GED}pieces/recherche/', {'q': q}).json()
                    self.assertEqual({unicodedata.normalize('NFC', p['nom']) for p in corps['pieces']}, attendu)

    def test_ce_qui_est_lu(self):
        for q, mots in (
                ("la facture de l'onduleur, photos", ['facture', 'onduleur', 'photo']), ('de la', ['de', 'la'])):
            self.assertEqual([t.ecritures[0] for t in termes(q)], mots)
        self.assertEqual(termes(' , '), [])
