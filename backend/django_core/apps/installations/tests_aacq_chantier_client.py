"""AACQ5 (C-AACQ-004) — `selectors.chantier_client_id(company, chantier_id)` :
id du client propriétaire du chantier, ou None ; lecture seule, scopée société.

D-CHL5-94 (``ChangementClientTest``) — ce client se corrige à tout statut :
l'aperçu dit ce qui suit, le bureau change avant la clôture, le Directeur seul
après.

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.installations.tests_aacq_chantier_client"
"""
import itertools
import json
from decimal import Decimal
from pathlib import Path

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.audit.models import AuditLog
from apps.crm.models import Client
from apps.documents import builders
from apps.documents.contrats import contenu as contenu_acte, services as contrats, types as T
from apps.documents.contrats.identite_client import autre_client
from apps.documents.models import ActeContractuel
from apps.ged import services as ged
from apps.ged.models import Document
from apps.ged.selectors import documents_partages_client_portail as partages
from apps.installations import selectors
from apps.installations.models import Installation, InstallationActivity
from apps.roles.models import Role
from apps.ventes.models import BonCommande, Devis, Facture, Paiement
from authentication.models import Company

BASE = '/api/django/installations/chantiers'
ENTETE = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}
CLES = {'client_actuel', 'client_nouveau', 'brouillons', 'documents_deplaces',
        'a_reemettre', 'restent', 'rien_ne_passe'}
_CONTRAT = json.loads((Path(__file__).resolve().parent / 'contract_samples'
                       / 'chantier_changement_client.json').read_text(encoding='utf-8'))
_seq = itertools.count(1)
LISTES = ('brouillons', 'documents_deplaces', 'a_reemettre', 'restent')
ACTE_SIGNE = {
    'piece': 'Livraison du matériel LIV-1', 'au_nom_de': 'Youssef Bennani',
    'a_faire': 'déjà signé, jamais réécrit ; le Directeur peut le rouvrir '
               'pour le faire signer par Sara Alaoui'}
RECEPTION = {
    'piece': 'Signature de réception', 'au_nom_de': 'Youssef Bennani',
    'a_faire': 'déjà signée sur le chantier, jamais réécrite ; à faire signer '
               'à nouveau par Sara Alaoui, avec un motif'}


class ChantierClientTests(TestCase):
    def setUp(self):
        self.co1 = Company.objects.create(nom='AACQ5 1', slug='aacq5-1')
        self.co2 = Company.objects.create(nom='AACQ5 2', slug='aacq5-2')
        self.client_a = Client.objects.create(
            company=self.co1, nom='A', prenom='Client',
            email='aacq5@example.invalid')
        self.chantier = Installation.objects.create(
            company=self.co1, reference='CH-AACQ5', client=self.client_a)
        self.sans_client = Installation.objects.create(
            company=self.co1, reference='CH-AACQ5-SC')

    def test_client_du_chantier(self):
        self.assertEqual(
            selectors.chantier_client_id(self.co1, self.chantier.id),
            self.client_a.id)

    def test_autre_societe_none(self):
        self.assertIsNone(
            selectors.chantier_client_id(self.co2, self.chantier.id))

    def test_sans_client_none(self):
        self.assertIsNone(
            selectors.chantier_client_id(self.co1, self.sans_client.id))


class ChangementClientTest(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='CHL594', slug='chl594-co')
        self.ailleurs = Company.objects.create(nom='CHL594 bis', slug='chl594-bis')
        call_command('init_roles', verbosity=0)
        self.directeur = self._compte('Directeur')
        self.bureau = self._compte('Responsable')
        self.tech = self._compte('Technicien')
        self.a = self._client('Bennani', 'Youssef', '0661000001')
        self.b = self._client('Alaoui', 'Sara', '0661000002')
        self.chantier = Installation.objects.create(
            company=self.company, reference='CHT-CHL594', client=self.a,
            created_by=self.directeur, technicien_responsable=self.tech)
        self.url = f'{BASE}/{self.chantier.pk}/'

    def _compte(self, nom, company=None):
        company = company or self.company
        return get_user_model().objects.create_user(
            username=f'chl594-{next(_seq)}', password='x', company=company,
            role=Role.objects.get(company=company, nom=nom))

    def _client(self, nom, prenom, telephone, company=None):
        return Client.objects.create(
            company=company or self.company, nom=nom, prenom=prenom,
            telephone=telephone, email=f'{nom.lower()}@example.invalid')

    def _api(self, user):
        api = APIClient()
        api.force_authenticate(user)
        return api

    def _document(self, nom, source_type, source_id, partage=True):
        document, _cree = ged.deposit_document(
            company=self.company, nom=nom, source_type=source_type,
            source_id=source_id, cabinet_nom='Chantiers', folder_nom='CHT-CHL594')
        if partage:
            ged.partager_document_avec_client_portail(document, self.a.pk)
        return document

    def _acte(self, type_acte, statut, reference):
        return ActeContractuel.objects.create(
            company=self.company, chantier=self.chantier, type=type_acte,
            statut=statut, reference=reference, preuve={'client_id': self.a.pk},
            signe_le=timezone.now() if statut == 'signe' else None,
            contenu={'client': {'nom_complet': 'Youssef BENNANI',
                                'telephone': '0661000001'}})

    def _dossier(self):
        self.pv = self._document(
            'PV de réception', builders.SOURCE_PV_RECEPTION, self.chantier.pk)
        self.emis = self._acte(T.CONTRAT, 'emis', 'CTR-1')
        self.signe = self._acte(T.LIVRAISON, 'signe', 'LIV-1')
        self._acte(T.RECEPTION, 'brouillon', '')
        self.contrat_pdf = self._document(
            "Contrat d'installation CTR-1", contrats.source_ged(self.emis), self.emis.pk)
        # Attestation d'avant la trace du client : faite au nom de A.
        self.attestation = self._document(
            'Attestation', f'{builders.SOURCE_ATTESTATION}.installation',
            self.chantier.pk, partage=False)

    def _apercu(self, user, client, pk=None):
        return self._api(user).get(
            f'{BASE}/{pk or self.chantier.pk}/changement-client/', {'client': client})

    def _changer(self, user, client, **entete):
        return self._api(user).patch(self.url, {'client': client.pk}, format='json', **entete)

    def _cloturer(self):
        Installation.objects.filter(pk=self.chantier.pk).update(
            statut=Installation.Statut.CLOTURE, cloture_verrouillee=True)

    def _portail(self, client):
        return set(partages(self.company, client.pk).values_list('nom', flat=True))

    def test_l_apercu_dit_ce_qui_suit_et_n_ecrit_rien(self):
        self._dossier()
        r = self._apercu(self.bureau, self.b.pk)
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data, {
            'client_actuel': 'Youssef Bennani', 'client_nouveau': 'Sara Alaoui',
            'brouillons': ['Réception des travaux'],
            'documents_deplaces': ['PV de réception'],
            'a_reemettre': ["Contrat d'installation CTR-1 (passe sur l'espace client "
                            "de Sara Alaoui en attendant)", "Attestation d'installation"],
            'restent': [ACTE_SIGNE], 'rien_ne_passe': False})
        self.chantier.refresh_from_db()
        self.assertEqual(self.chantier.client_id, self.a.pk)
        self.assertEqual(self._portail(self.b), set())

    def _vente(self):
        """Le devis accepté du chantier, une facture émise, une en brouillon,
        une annulée : toutes au nom de A."""
        self.devis = Devis.objects.create(
            company=self.company, client=self.a, reference='DEV-CHL594',
            statut=Devis.Statut.ACCEPTE, date_acceptation=timezone.localdate())
        Installation.objects.filter(pk=self.chantier.pk).update(devis=self.devis)
        self.factures = [Facture.objects.create(
            company=self.company, devis=self.devis, client=self.a, statut=statut,
            reference=reference, type_facture=nature, cle_tranche=nature,
            montant_ht=Decimal('15000'), montant_tva=Decimal('3000'),
            montant_ttc=Decimal('18000'))
            for reference, statut, nature in (
                ('FAC-CHL594', 'emise', 'acompte'),
                ('FAC-CHL594-B', 'brouillon', 'solde'),
                ('FAC-CHL594-X', 'annulee', 'intermediaire'))]

    def test_devis_et_factures_restent_a_l_ancien_client_et_sont_nommes(self):
        """A-01 — rien ne suit : l'aperçu le dit, et nomme ce qui reste."""
        self._vente()
        r = self._apercu(self.bureau, self.b.pk)
        self.assertEqual([r.data[c] for c in LISTES[:3]], [[], [], []])
        self.assertIs(r.data['rien_ne_passe'], True)
        self.assertEqual(r.data['restent'], [
            {'piece': 'Devis DEV-CHL594', 'au_nom_de': 'Youssef Bennani',
             'a_faire': 'à réviser au nom de Sara Alaoui'},
            {'piece': 'Facture FAC-CHL594', 'au_nom_de': 'Youssef Bennani',
             'a_faire': 'à refaire, par un avoir puis une nouvelle facture au nom de Sara Alaoui'},
            {'piece': 'Facture FAC-CHL594-B', 'au_nom_de': 'Youssef Bennani',
             'a_faire': "encore en brouillon, à mettre au nom de Sara Alaoui avant de l'émettre"}])
        self.assertNotIn('000', r.content.decode())  # jamais un montant
        self.assertEqual(self._changer(self.bureau, self.b).status_code, 200)
        # L'aperçu a dit vrai : aucune pièce de la vente n'a changé de client.
        for piece in (self.devis, *self.factures):
            piece.refresh_from_db()
            self.assertEqual(piece.client_id, self.a.pk, piece.reference)
        # Le retour au client d'origine n'a donc rien à refaire.
        self.assertEqual(self._apercu(self.bureau, self.a.pk).data['restent'], [])
        # Vers un troisième client, elles restent au nom de A, pas de B.
        tiers = self._client('Tazi', 'Omar', '0661000004')
        self.assertEqual({p['au_nom_de'] for p in self._apercu(self.bureau, tiers.pk).data['restent']},
                         {'Youssef Bennani'})

    def _payer_l_acompte(self):
        return Paiement.objects.create(
            company=self.company, facture=self.factures[0], montant=Decimal('18000'),
            mode='virement', date_paiement=timezone.localdate())

    def test_le_recu_de_l_acompte_suit_sa_facture_et_est_annonce(self):
        self._vente()
        self._payer_l_acompte()
        r = self._apercu(self.bureau, self.b.pk)
        self.assertEqual([p for p in r.data['restent'] if 'Reçu' in p['piece']], [
            {'piece': "Reçu de l'acompte", 'au_nom_de': 'Youssef Bennani',
             'a_faire': "établi d'après la facture d'acompte, à refaire avec elle"}])
        self.assertNotIn('000', r.content.decode())  # jamais un montant
        self.assertEqual(self._changer(self.bureau, self.b).status_code, 200)
        self.assertEqual(self._apercu(self.bureau, self.a.pk).data['restent'], [])

    def _signer_sur_le_chantier(self):
        Installation.objects.filter(pk=self.chantier.pk).update(
            signe_le=timezone.now(), signature_client='data:image/png;base64,AA==',
            signataire_nom='Youssef Bennani')

    def test_la_reception_signee_sur_le_chantier_est_nommee(self):
        self._signer_sur_le_chantier()
        self.assertEqual(self._apercu(self.bureau, self.b.pk).data['restent'], [RECEPTION])
        self.assertEqual(self._changer(self.bureau, self.b).status_code, 200)
        # Vers un troisième client elle reste à A, qui a signé ; de retour chez A, rien.
        tiers = self._client('Tazi', 'Omar', '0661000004')
        self.assertEqual([p['au_nom_de'] for p in self._apercu(self.bureau, tiers.pk).data['restent']],
                         ['Youssef Bennani'])
        self.assertEqual(self._apercu(self.bureau, self.a.pk).data['restent'], [])
        # B signe à son tour : c'est désormais la sienne.
        self._signer_sur_le_chantier()
        self.assertEqual([p['au_nom_de'] for p in self._apercu(self.bureau, tiers.pk).data['restent']],
                         ['Sara Alaoui'])

    def test_un_document_n_apparait_qu_une_fois(self):
        """L'acte signé, partagé au portail : une ligne, qui dit les deux faits."""
        signe = self._acte(T.LIVRAISON, 'signe', 'LIV-1')
        for suffixe, langue in (('', 'fr'), (' (traduction arabe)', 'ar')):
            self._document(f'Livraison du matériel LIV-1{suffixe}',
                           contrats.source_ged(signe, langue), signe.pk)
        r = self._apercu(self.bureau, self.b.pk)
        self.assertEqual(r.data['documents_deplaces'], [])
        self.assertEqual(r.data['restent'], [{**ACTE_SIGNE, 'a_faire': (
            "déjà signé, jamais réécrit, même s'il passe sur l'espace client de Sara Alaoui ; "
            'le Directeur peut le rouvrir pour le faire signer par Sara Alaoui')}])
        self.assertIs(r.data['rien_ne_passe'], False)
        self.assertEqual(self._changer(self.bureau, self.b).status_code, 200)
        self.assertIn('Livraison du matériel LIV-1', self._portail(self.b))
        # Vers son signataire, l'acte repasse : là, il est nommé avec ce qui passe.
        self.assertIn('Livraison du matériel LIV-1',
                      self._apercu(self.bureau, self.a.pk).data['documents_deplaces'])

    def test_deux_depots_vivants_du_meme_document_ne_font_qu_une_ligne(self):
        premier = self._document('PV de réception', builders.SOURCE_PV_RECEPTION, self.chantier.pk)
        second = Document.objects.create(
            company=self.company, folder=premier.folder, nom=premier.nom,
            custom_data=premier.custom_data)
        ged.partager_document_avec_client_portail(second, self.a.pk)
        self.assertEqual(self._apercu(self.bureau, self.b.pk).data['documents_deplaces'],
                         ['PV de réception'])

    def test_un_acte_annule_encore_partage_ne_passe_pas(self):
        annule = self._acte(T.CONTRAT, 'annule', 'CTR-9')
        self._document("Contrat d'installation CTR-9", contrats.source_ged(annule), annule.pk)
        r = self._apercu(self.bureau, self.b.pk)
        self.assertEqual((r.data['documents_deplaces'], r.data['rien_ne_passe']), ([], True))
        self.assertEqual(self._changer(self.bureau, self.b).status_code, 200)
        self.assertEqual(self._portail(self.b), set())

    def test_le_bon_de_commande_reste_a_l_ancien_client_sauf_annule(self):
        commande = BonCommande.objects.create(
            company=self.company, client=self.a, reference='BC-CHL594', statut='confirme')
        Installation.objects.filter(pk=self.chantier.pk).update(bon_commande=commande)
        self.assertEqual(self._apercu(self.bureau, self.b.pk).data['restent'], [
            {'piece': 'Bon de commande BC-CHL594', 'au_nom_de': 'Youssef Bennani',
             'a_faire': 'à refaire au nom de Sara Alaoui, avec le devis révisé'}])
        BonCommande.objects.filter(pk=commande.pk).update(statut='annule')
        self.assertEqual(self._apercu(self.bureau, self.b.pk).data['restent'], [])

    def test_un_acte_en_brouillon_suit_le_client(self):
        brouillon = self._acte(T.RECEPTION, 'brouillon', '')
        ActeContractuel.objects.filter(pk=brouillon.pk).update(contenu=None)
        self.assertEqual(self._apercu(self.bureau, self.b.pk).data['brouillons'],
                         ['Réception des travaux'])
        self.assertEqual(self._changer(self.bureau, self.b).status_code, 200)
        acte = ActeContractuel.objects.get(pk=brouillon.pk)
        client = contenu_acte.construire_contenu(acte, 'fr')['client']
        self.assertIn('alaoui', client['nom_complet'].lower())

    def test_la_forme_est_celle_du_contrat_partage(self):
        self.assertEqual(set(_CONTRAT['exemple']), CLES)
        self.assertEqual(set(self._apercu(self.bureau, self.b.pk).data), CLES)

    def test_le_client_deja_en_place_ne_fait_rien_suivre(self):
        self._dossier()
        r = self._apercu(self.bureau, self.a.pk)
        self.assertEqual([r.data[c] for c in LISTES], [[], [], [], []])

    def test_revenir_au_client_d_origine_ne_demande_plus_de_reemettre(self):
        self._dossier()
        self.assertEqual(self._changer(self.bureau, self.b).status_code, 200)
        r = self._apercu(self.bureau, self.a.pk)
        self.assertEqual((r.data['a_reemettre'], r.data['restent']), ([], []))
        self.assertIn('PV de réception', r.data['documents_deplaces'])

    def test_refus_de_l_apercu(self):
        etranger = self._client('Tazi', 'Omar', '0661000003', self.ailleurs)
        voisin = Installation.objects.create(
            company=self.ailleurs, reference='CHT-AILLEURS', client=etranger)
        self.assertEqual(self._apercu(self.tech, self.b.pk).status_code, 403)
        self.assertEqual(self._apercu(self.bureau, etranger.pk).status_code, 404)
        self.assertEqual(self._apercu(self.bureau, self.b.pk, pk=voisin.pk).status_code, 404)
        self.assertEqual(self._apercu(self._compte('Directeur', self.ailleurs),
                                      etranger.pk).status_code, 404)
        for brut in ('', 'abc'):
            self.assertEqual(self._apercu(self.bureau, brut).status_code, 400)

    def test_avant_cloture_le_bureau_change_et_tout_suit(self):
        self._dossier()
        contenu = self.signe.contenu
        promis = self._apercu(self.bureau, self.b.pk).data
        r = self._changer(self.bureau, self.b)
        self.assertEqual(r.status_code, 200, r.content)
        self.chantier.refresh_from_db()
        self.assertEqual(self.chantier.client_id, self.b.pk)
        # L'aperçu a dit vrai : les documents nommés sont chez B, plus chez A.
        self.assertEqual(self._portail(self.a), set())
        self.assertIn('PV de réception', promis['documents_deplaces'])
        self.assertIn('PV de réception', self._portail(self.b))
        self.emis.refresh_from_db()
        self.signe.refresh_from_db()
        self.assertTrue(autre_client(self.emis))
        self.assertEqual((self.signe.statut, self.signe.contenu), ('signe', contenu))
        self.assertEqual(set(builders.attestations_a_reemettre(self.chantier)), {'installation'})
        self.assertTrue(Document.objects.filter(pk=self.attestation.pk).exists())
        ligne = InstallationActivity.objects.get(installation=self.chantier, field='client')
        self.assertEqual((ligne.old_value, ligne.new_value, ligne.user),
                         ('Youssef Bennani', 'Sara Alaoui', self.bureau))
        self.assertFalse(AuditLog.objects.filter(detail__icontains='passe-outre').exists())

    def test_technicien_et_autre_societe_ne_changent_rien(self):
        etranger = self._client('Tazi', 'Omar', '0661000003', self.ailleurs)
        self.assertEqual(self._changer(self.tech, self.b).status_code, 403)
        # Client d'une autre société : la même réponse qu'un id absent.
        r = self._changer(self.bureau, etranger)
        self.assertEqual((r.status_code, r.data.get('passe_outre')), (409, None))
        self.assertIn('client', r.data)
        self.assertEqual(self._changer(self._compte('Directeur', self.ailleurs), self.b).status_code, 404)
        self.chantier.refresh_from_db()
        self.assertEqual(self.chantier.client_id, self.a.pk)

    def test_apres_cloture_le_directeur_seul_par_passe_outre(self):
        self._dossier()
        self._cloturer()
        self.assertEqual(self._changer(self.bureau, self.b, **ENTETE).status_code, 400)
        r = self._changer(self.directeur, self.b)
        self.assertEqual(r.status_code, 409)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.chantier.refresh_from_db()
        self.assertEqual(self.chantier.client_id, self.a.pk)
        self.assertEqual(self._apercu(self.directeur, self.b.pk).data['documents_deplaces'],
                         ['PV de réception'])
        r = self._changer(self.directeur, self.b, **ENTETE)
        self.assertEqual(r.status_code, 200, r.content)
        self.chantier.refresh_from_db()
        self.assertEqual(self.chantier.client_id, self.b.pk)
        self.assertIn('PV de réception', self._portail(self.b))
        self.assertEqual(AuditLog.objects.filter(detail__icontains='passe-outre du directeur').count(), 1)
