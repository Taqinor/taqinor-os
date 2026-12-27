"""
CH4 — Pack de remise client (handover).

Couvre :
  * atteindre la remise (Réceptionné) ASSEMBLE le pack (idempotent) et fait
    tirer la remise de garantie FG70 (parc SAV) inchangée ;
  * le pack RÉFÉRENCE les pièces réelles (as-built, garanties, certificat de
    recette CH3, dossier 82-21, monitoring) ;
  * DÉGRADE proprement : une pièce manquante apparaît `present=False` et un
    pack incomplet est produit quand même (jamais de plantage) ;
  * le gate exige les pièces OBLIGATOIRES : incomplet bloque, complet passe ;
  * D-CHL5-97 : la pièce « Dossier réglementaire loi 82-21 » ne compte comme
    remise qu'à partir du statut « Déposé » du dossier lié.

Run :
    python manage.py test apps.installations.tests_ch4_handover -v2
"""
import itertools
from datetime import date, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client
from apps.installations.dossier_reseau import (
    DOSSIER_A_DEPOSER, dossier_depose, piece_de_remise)
from apps.installations.models import (
    CommissioningRecord, HandoverPack, Installation,
)
from apps.installations.services import (
    RAISON_DOSSIER_REFUSE, _gate_check_pack, assemble_handover_pieces, ensure_commissioning_record,
    generer_handover_pack, seed_stages, verifier_transition_statut,
)
from apps.ventes.models import Devis
from authentication.models import Company

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/installations'
DOSSIERS = '/api/django/ventes/dossiers-reglementaires/'
Statut = Installation.DossierStatut


def make_company():
    n = next(_seq)
    company, _ = Company.objects.get_or_create(
        slug=f'ch4-co-{n}', defaults={'nom': f'CH4 Co {n}'})
    return company


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def make_user(company, role='responsable'):
    return User.objects.create_user(
        username=f'ch4-{next(_seq)}', password='x',
        role_legacy=role, company=company)


def make_installation(company, statut=Installation.Statut.INSTALLE):
    n = next(_seq)
    client = Client.objects.create(
        company=company, nom='Client', prenom='CH4',
        email=f'ch4-{company.id}-{n}@example.invalid')
    return Installation.objects.create(
        company=company, reference=f'CHT-CH4-{n}', client=client,
        statut=statut)


def _pieces_by_type(pieces):
    return {p['type']: p for p in pieces}


class HandoverAssemblyTests(TestCase):
    def setUp(self):
        self.company = make_company()

    def test_degrade_proprement_pieces_manquantes(self):
        inst = make_installation(self.company)
        resume = assemble_handover_pieces(inst)
        by_type = _pieces_by_type(resume['pieces'])
        # Un chantier nu : pièces obligatoires absentes → present=False.
        self.assertFalse(by_type['as_built']['present'])
        self.assertFalse(by_type['commissioning']['present'])
        self.assertFalse(resume['complet'])
        # T7-4 — dossier 82-21 jamais renseigné : dit, sans être exigé.
        self.assertEqual(by_type['dossier_8221']['reference'], 'à renseigner')
        self.assertFalse(by_type['dossier_8221']['present'])
        self.assertFalse(by_type['dossier_8221']['obligatoire'])

    def test_pack_complet_quand_pieces_reunies(self):
        from apps.stock.models import Produit
        from apps.sav.models import Equipement
        from apps.installations.models import DocumentProjet
        inst = make_installation(self.company)
        # As-built.
        DocumentProjet.objects.create(
            company=self.company, installation=inst,
            type_doc='schema_unifilaire', titre='Schéma unifilaire v1')
        # Garantie (parc SAV).
        produit = Produit.objects.create(
            company=self.company, nom='Onduleur CH4',
            prix_vente=Decimal('100'), description='Fiche technique onduleur')
        Equipement.objects.create(
            company=self.company, installation=inst, produit=produit,
            date_fin_garantie=date.today() + timedelta(days=400))
        # Certificat de recette PASSÉ.
        rec = ensure_commissioning_record(inst)
        rec.resultat = CommissioningRecord.Resultat.CONFORME
        rec.save(update_fields=['resultat'])
        inst.refresh_from_db()
        resume = assemble_handover_pieces(inst)
        self.assertTrue(resume['complet'], resume['pieces'])

    def test_generer_pack_idempotent(self):
        inst = make_installation(self.company)
        p1 = generer_handover_pack(inst)
        p2 = generer_handover_pack(inst)
        self.assertEqual(p1.id, p2.id)
        self.assertEqual(
            HandoverPack.objects.filter(installation=inst).count(), 1)
        self.assertIsNotNone(p1.date_generation)


class HandoverGateTests(TestCase):
    def setUp(self):
        self.company = make_company()
        seed_stages(self.company)

    def _chantier_pret_pour_remise(self):
        """Chantier avec checklist faite + séries + recette OK, mais SANS pack
        assemblé (as-built manquant)."""
        from apps.stock.models import Produit
        from apps.sav.models import Equipement
        inst = make_installation(
            self.company, statut=Installation.Statut.INSTALLE)
        # Recette OK (débloque exige_tests si présent ailleurs).
        rec = ensure_commissioning_record(inst)
        rec.resultat = CommissioningRecord.Resultat.CONFORME
        rec.save(update_fields=['resultat'])
        # Checklist complète.
        from apps.installations.services import ensure_checklist_items
        for item in ensure_checklist_items(inst):
            item.fait = True
            item.save(update_fields=['fait'])
        # Un équipement/série + garantie.
        produit = Produit.objects.create(
            company=self.company, nom='Panneau CH4', prix_vente=Decimal('50'))
        Equipement.objects.create(
            company=self.company, installation=inst, produit=produit,
            numero_serie='SN-CH4', date_fin_garantie=date.today())
        inst.refresh_from_db()
        return inst

    def test_gate_remise_bloque_sans_as_built(self):
        inst = self._chantier_pret_pour_remise()
        raisons = verifier_transition_statut(
            inst, Installation.Statut.RECEPTIONNE)
        self.assertTrue(any('Pack de remise incomplet' in r for r in raisons),
                        raisons)

    def test_gate_remise_passe_avec_pack_complet(self):
        from apps.installations.models import DocumentProjet
        inst = self._chantier_pret_pour_remise()
        DocumentProjet.objects.create(
            company=self.company, installation=inst,
            type_doc='schema_unifilaire', titre='Schéma')
        inst.refresh_from_db()
        raisons = verifier_transition_statut(
            inst, Installation.Statut.RECEPTIONNE)
        self.assertEqual(raisons, [])


class HandoverApiTests(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = make_user(self.company)
        self.api = auth(self.user)

    def test_apercu_get_puis_generation_post(self):
        inst = make_installation(self.company)
        r = self.api.get(f'{BASE}/chantiers/{inst.id}/pack-remise/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertFalse(r.data['complet'])
        self.assertIn('pieces', r.data)
        r2 = self.api.post(f'{BASE}/chantiers/{inst.id}/pack-remise/')
        self.assertEqual(r2.status_code, 201, r2.data)
        self.assertTrue(HandoverPack.objects.filter(
            installation=inst).exists())

    def test_get_pack_persiste_lit_les_pieces_vivantes(self):
        """ACSV38 (C-ACSV-142) — le pack persisté disait l'as-built manquant ;
        après dépôt du schéma, GET pack-remise le montre présent, verdict du
        gate, méta du pack gardée. ROUGE AVANT : as-built absent."""
        from apps.installations.models import DocumentProjet
        inst = make_installation(self.company)
        url = f'{BASE}/chantiers/{inst.id}/pack-remise/'
        self.assertEqual(self.api.post(url).status_code, 201)
        HandoverPack.objects.filter(installation=inst).update(monitoring_acces='https://supervision.example/1')
        self.assertFalse(_pieces_by_type(HandoverPack.objects.get(installation=inst).pieces)['as_built']['present'])
        DocumentProjet.objects.create(
            company=self.company, installation=inst,
            type_doc='schema_unifilaire', titre='Schéma unifilaire tel que posé')
        inst = Installation.objects.get(pk=inst.pk)
        r = self.api.get(url)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(_pieces_by_type(r.data['pieces'])['as_built']['present'])
        self.assertEqual(r.data['complet'], assemble_handover_pieces(inst)['complet'])
        self.assertTrue(r.data['persiste'])
        self.assertTrue(r.data['date_generation'])
        self.assertEqual(r.data['monitoring_acces'], 'https://supervision.example/1')

    def test_reception_assemble_le_pack_et_remet_la_garantie(self):
        from apps.stock.models import Produit
        produit = Produit.objects.create(
            company=self.company, nom='Onduleur R', prix_vente=Decimal('100'))
        inst = make_installation(
            self.company, statut=Installation.Statut.INSTALLE)
        inst.bom = [{'produit_id': produit.id, 'designation': 'Onduleur R',
                     'quantite': 1}]
        inst.save(update_fields=['bom'])
        r = self.api.patch(
            f'{BASE}/chantiers/{inst.id}/',
            {'statut': Installation.Statut.RECEPTIONNE}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        # FG70 — garantie remise (équipement au parc).
        self.assertTrue(inst.equipements.exists())
        # CH4 — pack assemblé.
        self.assertTrue(HandoverPack.objects.filter(
            installation=inst).exists())


class DossierDeposeTest(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='CHL597', slug='chl597-co')
        self.user = User.objects.create_user(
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
            r = self.api.get(f'{BASE}/chantiers/{self.chantier.pk}/pack-remise/')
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
