"""D-CHL5-97 — à la Réception, la pièce « Dossier réglementaire loi 82-21 » ne
compte comme remise qu'à partir du statut « Déposé » du dossier lié.

Nouveau fichier car : règle neuve du lot 7, un module par décision du fondateur.

Run :
    python manage.py test apps.installations.tests_l7_dossier_depose -v2
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.installations.dossier_reseau import (
    DOSSIER_A_DEPOSER, dossier_depose, piece_de_remise)
from apps.installations.models import Installation
from apps.installations.services import (
    RAISON_DOSSIER_REFUSE, _gate_check_pack, assemble_handover_pieces)
from apps.ventes.models import Devis
from authentication.models import Company

DOSSIERS = '/api/django/ventes/dossiers-reglementaires/'
CHANTIERS = '/api/django/installations/chantiers/'
Statut = Installation.DossierStatut


class DossierDeposeTest(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='CHL597', slug='chl597-co')
        self.user = get_user_model().objects.create_user(
            username='chl597', password='x', role_legacy='responsable',
            company=self.company)
        self.api = APIClient()
        self.api.force_authenticate(self.user)
        client = Client.objects.create(
            company=self.company, nom='Usine', email='chl597@example.com')
        devis = Devis.objects.create(
            company=self.company, reference='DEV-CHL597', client=client,
            statut='accepte', taux_tva=Decimal('20'),
            mode_installation='industriel')
        self.chantier = Installation.objects.create(
            company=self.company, reference='CHT-CHL597', devis=devis,
            client=client, type_installation='industriel',
            regime_8221='accord_raccordement', dossier_statut=Statut.A_DEPOSER)

    def _dossier(self, **champs):
        r = self.api.post(DOSSIERS, {
            'devis': self.chantier.devis_id, 'chantier': self.chantier.id,
            'regime_8221': 'accord_raccordement', **champs}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        return r.data['id']

    def _statut(self, pk, statut):
        r = self.api.patch(
            f'{DOSSIERS}{pk}/', {'statut': statut}, format='json')
        self.assertEqual(r.status_code, 200, r.data)

    def _piece(self):
        self.chantier.refresh_from_db()
        return piece_de_remise(self.chantier)

    def test_en_constitution_avec_reference_reste_manquante(self):
        self._dossier(reference_dossier='REF-2026-1')
        piece = self._piece()
        self.assertFalse(piece['present'])
        self.assertTrue(piece['obligatoire'])
        self.assertEqual(piece['detail'], DOSSIER_A_DEPOSER)
        self.assertEqual(piece['reference'], 'REF-2026-1')

    def test_en_constitution_sans_reference_reste_manquante(self):
        self._dossier()
        piece = self._piece()
        self.assertFalse(piece['present'])
        self.assertEqual(piece['detail'], 'dossier à déposer')

    def test_depose_et_les_statuts_suivants_comptent_sans_reference(self):
        pk = self._dossier()
        for statut in ('depose', 'en_instruction', 'complement_demande',
                       'approuve', 'comptage_pose'):
            with self.subTest(statut=statut):
                self._statut(pk, statut)
                piece = self._piece()
                self.assertTrue(piece['present'])
                self.assertNotIn('detail', piece)

    def test_refuse_garde_sa_raison_meme_avec_une_reference(self):
        pk = self._dossier(reference_dossier='REF-2026-2')
        self._statut(pk, 'refuse')
        piece = self._piece()
        self.assertFalse(piece['present'])
        self.assertNotIn('detail', piece)
        self.assertFalse(dossier_depose(Statut.DEPOSE, True))
        self._statut(pk, 'depose')
        self.assertTrue(self._piece()['present'])

    def test_refuse_sans_reference_dit_dossier_refuse(self):
        self._statut(self._dossier(), 'refuse')
        self.assertEqual(self._piece()['reference'], RAISON_DOSSIER_REFUSE)

    def test_la_porte_et_l_ecran_lisent_la_meme_regle(self):
        """La porte de la Réception et la liste des pièces à l'écran disent la
        même chose, avant et après le dépôt."""
        pk = self._dossier(reference_dossier='REF-2026-3')

        def dit():
            self.chantier.refresh_from_db()
            pack = next(p for p in assemble_handover_pieces(
                self.chantier)['pieces'] if p['type'] == 'dossier_8221')
            r = self.api.get(f'{CHANTIERS}{self.chantier.pk}/pack-remise/')
            self.assertEqual(r.status_code, 200, r.data)
            ecran = next(p for p in r.data['pieces']
                         if p['type'] == 'dossier_8221')
            return pack, ecran, _gate_check_pack(self.chantier) or ''

        phrase = 'Dossier réglementaire loi 82-21 (dossier à déposer)'
        pack, ecran, porte = dit()
        self.assertEqual((pack['present'], ecran['present']), (False, False))
        self.assertEqual(ecran['detail'], DOSSIER_A_DEPOSER)
        self.assertIn(phrase, porte)
        self._statut(pk, 'depose')
        pack, ecran, porte = dit()
        self.assertEqual((pack['present'], ecran['present']), (True, True))
        self.assertNotIn('82-21', porte)

    def test_non_concerne_et_rien_de_renseigne_inchanges(self):
        self.chantier.regime_8221 = Installation.Regime8221.NON_CONCERNE
        self.chantier.dossier_statut = Statut.NON_CONCERNE
        self.chantier.save()
        piece = self._piece()
        self.assertFalse(piece['present'])
        self.assertNotIn('detail', piece)
        self.chantier.custom_data = {'dossier_non_concerne': True}
        self.chantier.save()
        self.assertTrue(self._piece()['present'])
