"""Le dossier contractuel suit la vente (D-ACTR-1).

Un acte émis, non signé, que la vente d'aujourd'hui dément redevient un
brouillon : V2 acceptée, ré-acceptation après correction, échéancier réécrit.
Un acompte tapé d'un autre montant que le convenu n'est pas un changement
(D-ACTR-14). Un acte signé ne change jamais : il demande un avenant.

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.documents.tests.test_contrats_vente"
"""
import re
from contextlib import nullcontext
from datetime import date
from decimal import Decimal
from html import unescape
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from django.utils import timezone

from apps.documents import receivers as R
from apps.documents.contrats import contenu as K
from apps.documents.contrats import ecarts_vente as E
from apps.documents.contrats import etapes_paiement as EP
from apps.documents.contrats import faits_chantier as F
from apps.documents.contrats import liens as L
from apps.documents.contrats import piece_vente as PV
from apps.documents.contrats import selectors as Sel
from apps.documents.contrats import services as S
from apps.documents.contrats import types as T
from apps.documents.contrats.rendu import html_de
from apps.documents.tests.test_contrats_api import ACTE, DOSSIER, api, figer
from apps.documents.tests.test_contrats_dossier import (
    CINQ_ACTES, SIG, Ecran, LecturePure, Vente, acte_pur, chantier_pur, vente_pure,
)
from apps.installations.models import Installation
from apps.ventes.domain.modifiabilite import effet_edition_passe_outre
from apps.ventes.models import Avoir, Devis, Facture, LigneDevis, Paiement
from core.events import (
    avoir_annule, devis_accepted, devis_modifie_apres_acceptation,
    echeancier_vente_modifie, facture_annulee, paiement_rejete,
    reste_du_facture_augmente,
)


# ── Sans base : le comparateur et la préparation du dossier ─────────────────

def lecture_de(acte, vente):
    """La vente du jour du chantier de ``acte``."""
    return LecturePure(acte.chantier, vente)


def acte_fige(type_acte=T.CONTRAT, variante='', statut=T.EMIS, *, vente=None,
              sans_montant=False):
    """Un acte émis (ou signé) quand la vente valait ``vente``."""
    acte = acte_pur(type_acte, variante)
    acte.pk, acte.chantier_id, acte.company = 11, acte.chantier.pk, None
    acte.contenu = K.construire_contenu(
        acte, 'fr', lecture_de(acte, vente or vente_pure()))
    if sans_montant:
        acte.contenu = K.sans_montant(acte.contenu)
    acte.statut = statut
    return acte


class EcartsDeVentePursTests(SimpleTestCase):

    def _ecarts(self, acte, vente):
        return E.ecarts_de_vente(acte, lecture_de(acte, vente))

    def test_vente_inchangee_aucun_ecart_sur_les_cinq_actes(self):
        for type_acte, variante in CINQ_ACTES:
            for statut in (T.EMIS, T.SIGNE):
                with self.subTest(type_acte, variante=variante, statut=statut):
                    acte = acte_fige(type_acte, variante, statut)
                    self.assertEqual(self._ecarts(acte, vente_pure()), set())
                    self.assertFalse(E.vente_a_change(
                        acte, lecture_de(acte, vente_pure())))

    def test_prix_change(self):
        ecarts = self._ecarts(acte_fige(), vente_pure(prix='90000'))
        self.assertEqual(ecarts, {'prix', 'echeancier'})

    def test_meme_prix_autre_echeancier(self):
        acte = acte_fige()
        for pcts, cles in (((50, 40, 10), ('acompte', 'materiel', 'solde')),
                           ((30, 70), ('acompte', 'solde'))):
            with self.subTest(pcts):
                self.assertEqual(
                    self._ecarts(acte, vente_pure(pcts=pcts, cles_=cles)),
                    {'echeancier'})

    def test_autre_devis(self):
        acte = acte_fige()
        acte.chantier.devis.reference = 'DEV-202612-0001'
        self.assertEqual(self._ecarts(acte, vente_pure()), {'devis'})

    def test_tranche_couverte_par_une_facture_ne_se_compare_pas(self):
        """D-ACTR-14 : acompte facturé 29 900 au lieu de 30 000 convenus."""
        vente = vente_pure()
        vente['tranches'][0]['montant'] = Decimal('29900.00')
        vente['tranches'][2]['montant'] = Decimal('10100.00')
        self.assertEqual(self._ecarts(acte_fige(), vente), {'echeancier'})
        vente['tranches'][0]['couverte'] = True
        self.assertEqual(self._ecarts(acte_fige(), vente), set())

    def test_l_echeancier_lu_dit_les_tranches_couvertes(self):
        plan = [{'cle': f't{i}', 'key': f'k{i}', 'libelle': '', 'unite': 'pct',
                 'valeur': Decimal(25), **statut} for i, statut in enumerate((
                     {'statut': 'emise'}, {'statut': 'brouillon'},
                     {'statut': 'a_faire'}, {}))]
        self.assertEqual(
            [t['couverte'] for t in K.tranches_convenues(plan, Decimal(100))],
            [True, True, False, False])

    def test_sans_vente_sans_contenu_ou_brouillon(self):
        acte = acte_fige()
        self.assertEqual(self._ecarts(acte, None), set())
        acte.contenu = None
        self.assertEqual(self._ecarts(acte, vente_pure()), E.ECARTS)
        for statut in (T.SIGNE, T.BROUILLON, T.ANNULE):
            with self.subTest(statut):
                acte.statut = statut
                self.assertEqual(self._ecarts(acte, vente_pure()), set())

    def test_version_sans_montant_compare_le_devis_seulement(self):
        acte = acte_fige(T.RECEPTION, sans_montant=True)
        self.assertEqual(self._ecarts(acte, vente_pure(prix='90000')), set())
        acte.chantier.devis.reference = 'DEV-202612-0001'
        self.assertEqual(self._ecarts(acte, vente_pure()), {'devis'})


class PreparerDossierPurTests(SimpleTestCase):
    """``preparer_dossier`` sur des objets simples : cinq actes déjà créés,
    la base et le portail remplacés par des témoins."""

    def _preparer(self, acte, vente, *, chantier=None, relu=None):
        """Les gestes faits, dans l'ordre : ``('brouillon' | 'partage', pk)``.
        ``relu`` : l'acte tel que le verrou le rend."""
        chantier = chantier or acte.chantier
        chantier.company = SimpleNamespace(pk=1)
        gestes = []

        def lire(*, type, variante, **_reste):
            if (type, variante) == (acte.type, acte.variante):
                return acte, False
            return SimpleNamespace(type=type, variante=variante,
                                   reference='', statut=T.ANNULE,
                                   statut_avant_annulation=T.BROUILLON,
                                   save=mock.Mock()), False

        acte.save, acte.reference = mock.Mock(), ''
        with mock.patch('apps.documents.models.ActeContractuel') as Acte, \
                mock.patch.object(S.transaction, 'atomic', nullcontext), \
                mock.patch.object(K, 'Lecture',
                                  lambda c: LecturePure(c, vente)), \
                mock.patch.object(S, '_verrouiller',
                                  lambda a: relu or a), \
                mock.patch.object(
                    S, '_remettre_en_brouillon',
                    lambda a, user=None, motif='': gestes.append(
                        ('brouillon', a.pk))), \
                mock.patch.object(
                    S, 'remettre_au_portail',
                    lambda a: gestes.append(('partage', a.pk))):
            Acte.objects.get_or_create.side_effect = lire
            S.preparer_dossier(chantier)
        return gestes

    def test_acte_emis_perime_redevient_un_brouillon(self):
        for type_acte, variante in CINQ_ACTES:
            with self.subTest(type_acte, variante=variante):
                acte = acte_fige(type_acte, variante)
                self.assertEqual(
                    self._preparer(acte, vente_pure(prix='90000')),
                    [('brouillon', 11)])

    def test_vente_inchangee_ou_absente_ne_touche_a_rien(self):
        for vente in (vente_pure(), None):
            self.assertEqual(self._preparer(acte_fige(), vente), [])

    def test_un_acte_signe_ne_bouge_jamais(self):
        acte = acte_fige(statut=T.SIGNE)
        self.assertEqual(self._preparer(acte, vente_pure(prix='90000')), [])
        acte.save.assert_not_called()

    def test_signe_ou_reemis_pendant_l_attente_du_verrou(self):
        for relu in (acte_fige(statut=T.SIGNE),
                     acte_fige(vente=vente_pure(prix='90000'))):
            with self.subTest(relu.statut):
                self.assertEqual(self._preparer(
                    acte_fige(), vente_pure(prix='90000'), relu=relu), [])

    def test_chantier_annule_rien_n_est_rouvert(self):
        acte = acte_fige()
        acte.chantier.annule = True
        self.assertEqual(self._preparer(acte, vente_pure(prix='90000')), [])

    def _annule(self):
        acte = acte_fige(statut=T.ANNULE)
        acte.statut_avant_annulation = T.EMIS
        acte.motif_annulation = 'Acceptation annulée'
        return acte

    def test_reacceptation_apres_correction_jamais_repartagee(self):
        acte = self._annule()
        self.assertEqual(self._preparer(acte, vente_pure(prix='90000')),
                         [('brouillon', 11)])
        self.assertEqual(
            (acte.statut_avant_annulation, acte.motif_annulation), ('', ''))

    def test_reacceptation_a_vente_egale_retablie_et_repartagee(self):
        acte = self._annule()
        self.assertEqual(self._preparer(acte, vente_pure()),
                         [('partage', 11)])
        self.assertEqual(acte.statut, T.EMIS)

    def test_quitus_retabli_jamais_sur_une_vente_non_soldee(self):
        """Défaut attrapé : chantier annulé, chèque du solde rejeté, chantier
        réactivé : le quitus revenait « émis » au portail du client."""
        def paye(montant):
            return vente_pure(paiements=((None, Decimal(montant)),))
        for montant, geste in (('90000', 'brouillon'), ('100000', 'partage')):
            with self.subTest(paye=montant):
                acte = acte_fige(T.CLOTURE, statut=T.ANNULE)
                acte.statut_avant_annulation = T.EMIS
                self.assertEqual(self._preparer(acte, paye(montant)),
                                 [(geste, 11)])


class QuitusNonSoldePurTests(SimpleTestCase):

    def _rouvrir(self, chantier, acte, reste):
        """Les actes remis en brouillon, ``reste`` dû sur la vente."""
        vente = vente_pure(paiements=((None, Decimal('100000') - reste),))
        gestes = []
        with mock.patch('apps.documents.models.ActeContractuel') as Acte, \
                mock.patch.object(S.transaction, 'atomic', nullcontext), \
                mock.patch.object(K, 'Lecture',
                                  lambda c: LecturePure(c, vente)), \
                mock.patch.object(S, '_verrouiller', lambda a: a), \
                mock.patch.object(S, 'jumelle_emise', lambda a: False), \
                mock.patch.object(S, '_remettre_en_brouillon',
                                  lambda a, user=None, motif='':
                                  gestes.append(a)):
            Acte.objects.filter.return_value.first.return_value = acte
            S.rouvrir_quitus_non_solde(chantier)
            for appel in Acte.objects.filter.call_args_list:
                self.assertEqual(appel.kwargs, {
                    'company': chantier.company, 'chantier': chantier,
                    'type': T.CLOTURE, 'statut': T.EMIS})
        return gestes

    def test_rouvert_seulement_s_il_reste_du(self):
        acte = acte_fige(T.CLOTURE)
        acte.chantier.company = SimpleNamespace(pk=1)
        self.assertEqual(
            self._rouvrir(acte.chantier, acte, Decimal('11040')), [acte])
        self.assertEqual(
            self._rouvrir(acte.chantier, acte, Decimal('0')), [])

    def test_sans_quitus_emis_signe_entre_temps_ou_chantier_annule(self):
        acte = acte_fige(T.CLOTURE, statut=T.SIGNE)
        chantier = acte.chantier
        chantier.company, reste = SimpleNamespace(pk=1), Decimal('11040')
        self.assertEqual(self._rouvrir(chantier, None, reste), [])
        self.assertEqual(self._rouvrir(chantier, acte, reste), [])
        acte.statut, chantier.annule = T.EMIS, True
        self.assertEqual(self._rouvrir(chantier, acte, reste), [])


class AbonnesDeLaVentePursTests(SimpleTestCase):
    """Un abonné ne travaille qu'APRÈS le commit, et ne casse jamais la
    vente."""

    def _envoyer(self, abonne, **kwargs):
        """Les fonctions que l'abonné a remises à ``on_commit``."""
        apres = []
        with mock.patch('core.events._transaction.atomic', nullcontext), \
                mock.patch.object(R.transaction, 'on_commit', apres.append):
            abonne(sender=None, **kwargs)
        return apres

    def test_vente_modifiee_prepare_le_dossier_apres_le_commit(self):
        for abonne in (R._rouvrir_actes_on_echeancier_vente_modifie,
                       R._rouvrir_actes_on_devis_modifie_apres_acceptation):
            with mock.patch.object(R, 'preparer_dossier_du_devis') as preparer:
                (geste,) = self._envoyer(abonne, devis=self, user=None)
                preparer.assert_not_called()
                geste()
            preparer.assert_called_once_with(self, None)

    def _facture(self, devis=None, bon_commande=None, sources=()):
        relation = mock.Mock()
        relation.select_related.return_value = [
            SimpleNamespace(devis=d) for d in sources]
        return SimpleNamespace(devis=devis, bon_commande=bon_commande,
                               sources=relation)

    def test_vente_plus_soldee_relit_le_quitus_apres_le_commit(self):
        direct, du_bc, source = (SimpleNamespace(pk=n) for n in (3, 4, 5))
        facture = self._facture(
            devis=direct, bon_commande=SimpleNamespace(devis=du_bc),
            sources=(source, direct))
        avance = SimpleNamespace(affectations=mock.Mock())
        avance.affectations.select_related.return_value = [
            SimpleNamespace(facture=facture)]
        for abonne, envoi in (
                (R._rouvrir_quitus_on_paiement_rejete,
                 {'paiement': None, 'facture': facture}),
                (R._rouvrir_quitus_on_paiement_rejete,
                 {'paiement': avance, 'facture': None}),
                (R._rouvrir_quitus_on_facture_annulee, {'instance': facture}),
                (R._rouvrir_quitus_on_reste_du_facture_augmente,
                 {'facture': facture, 'source': 'note_debit'}),
                (R._rouvrir_quitus_on_avoir_annule,
                 {'instance': SimpleNamespace(facture=facture)})):
            with self.subTest(abonne.__name__, **envoi), \
                    mock.patch.object(R, 'rouvrir_quitus_du_devis') as rouvrir:
                apres = self._envoyer(abonne, **envoi)
                rouvrir.assert_not_called()
                for geste in apres:
                    geste()
                self.assertEqual([a.args for a in rouvrir.call_args_list],
                                 [(direct,), (du_bc,), (source,)])

    def test_saisie_annulee_annonce_chaque_facture_touchee(self):
        """Ce n'est pas un rejet : aucun ``paiement_rejete`` (AFAC17)."""
        from apps.ventes.domain import encaissements
        f1, f2 = (SimpleNamespace(pk=n, company=self) for n in (8, 9))
        paiement = mock.MagicMock(
            statut=Paiement.Statut.ENCAISSE, facture_id=8, facture=f1,
            idempotency_key='')
        paiement.affectations.select_related.return_value = [
            SimpleNamespace(facture=f2)]
        with mock.patch('django.db.transaction.atomic', nullcontext), \
                mock.patch.object(Paiement, 'objects') as objets, \
                mock.patch.object(encaissements, '_refus_si_remis'), \
                mock.patch.object(encaissements, '_note_facture'), \
                mock.patch.object(encaissements,
                                  'recalculer_statut_paiement'), \
                mock.patch.object(paiement_rejete, 'send') as rejet, \
                mock.patch.object(reste_du_facture_augmente,
                                  'send') as hausse:
            objets.select_for_update.return_value.get.return_value = paiement
            encaissements.annuler_saisie_paiement(
                paiement=paiement, motif='Doublon')
        rejet.assert_not_called()
        self.assertEqual(
            [(a.kwargs['facture'], a.kwargs['company'], a.kwargs['source'])
             for a in hausse.call_args_list],
            [(f, self, 'annulation_saisie_paiement') for f in (f1, f2)])

    def test_paiement_reaffecte_annonce_la_facture_quittee(self):
        """Le dû de la facture quittée remonte ; celui de la cible baisse."""
        from apps.ventes.domain import encaissements
        quittee, cible = (SimpleNamespace(
            pk=n, company=self, company_id=1, client_id=2, montant_du=500,
            reference=f'F{n}', refresh_from_db=mock.Mock()) for n in (8, 9))
        paiement = mock.MagicMock(statut=Paiement.Statut.ENCAISSE,
                                  facture_id=8, montant=500,
                                  escompte_montant=None)
        with mock.patch('django.db.transaction.atomic', nullcontext), \
                mock.patch.object(Paiement, 'objects') as objets, \
                mock.patch.object(Facture, 'objects') as factures, \
                mock.patch.multiple(
                    encaissements, _refus_si_remis=mock.DEFAULT,
                    _note_facture=mock.DEFAULT,
                    recalculer_statut_paiement=mock.DEFAULT,
                    motif_non_encaissable=lambda *_: None), \
                mock.patch.object(reste_du_facture_augmente,
                                  'send') as hausse:
            objets.select_for_update.return_value.get.return_value = paiement
            (factures.select_for_update.return_value.filter.return_value
             .order_by.return_value) = [quittee, cible]
            encaissements.reaffecter_paiement(
                paiement=paiement, facture_cible=cible)
        self.assertEqual(
            [(a.kwargs['facture'], a.kwargs['company'], a.kwargs['source'])
             for a in hausse.call_args_list],
            [(quittee, self, 'reaffectation_paiement')])

    def test_facture_sans_vente_ne_demande_rien(self):
        self.assertEqual(self._envoyer(
            R._rouvrir_quitus_on_facture_annulee,
            instance=self._facture()), [])

    def test_quitus_cherche_sur_toute_la_chaine_sans_jamais_lever(self):
        v1, v2 = SimpleNamespace(pk=3), SimpleNamespace(pk=4)
        chantier = SimpleNamespace(pk=7)
        with mock.patch('apps.ventes.vente_facturation.chaine_vente',
                        return_value=[v1, v2]), \
                mock.patch.object(R, '_chantier_du_devis',
                                  lambda d: chantier if d is v2 else None), \
                mock.patch.object(S, 'rouvrir_quitus_non_solde') as rouvrir:
            R.rouvrir_quitus_du_devis(v1)
            rouvrir.assert_called_once_with(chantier)
            rouvrir.side_effect = RuntimeError('panne')
            with self.assertLogs(R.logger, 'ERROR'):
                self.assertIsNone(R.rouvrir_quitus_du_devis(v1))

    def test_abonnes_poses_une_fois(self):
        for signal, uid in (
                (echeancier_vente_modifie,
                 'documents_rouvrir_actes_on_echeancier_vente_modifie'),
                (devis_modifie_apres_acceptation, 'documents_rouvrir_actes_on_'
                 'devis_modifie_apres_acceptation'),
                (paiement_rejete, 'documents_rouvrir_quitus_on_paiement_rejete'),
                (facture_annulee, 'documents_rouvrir_quitus_on_facture_annulee'),
                (avoir_annule, 'documents_rouvrir_quitus_on_avoir_annule'),
                (reste_du_facture_augmente,
                 'documents_rouvrir_quitus_on_reste_du_facture_augmente'),
        ):
            self.assertEqual(
                [cle[0] for cle, *_ in signal.receivers].count(uid), 1, uid)


AVENANT = 'Faire signer un avenant au contrat'
PHRASE_PRIX = ("Cet acte signé dit {} ; la vente dit aujourd'hui {} : faites "
               "signer un avenant.")
PHRASE_ECHEANCIER = ("L'échéancier de la vente a changé depuis la signature "
                     "de cet acte : faites signer un avenant.")
PHRASE_DEVIS = ("Cet acte signé cite le devis {} ; la vente est aujourd'hui "
                "le devis {} : faites signer un avenant.")
AUTRES_PARTS = {'pcts': (50, 40, 10),
                'cles_': ('acompte', 'materiel', 'solde')}


class AvenantDemandePurTests(SimpleTestCase):

    def _avertissements(self, acte, vente):
        return K.avertissements(acte, lecture=lecture_de(acte, vente))

    def test_la_phrase_du_premier_ecart(self):
        acte = acte_fige(statut=T.SIGNE)
        prix = PHRASE_PRIX.format(K.C.montant('100000'), K.C.montant('90000'))
        self.assertEqual(self._avertissements(acte, vente_pure()), [])
        self.assertEqual(
            self._avertissements(acte, vente_pure(prix='90000')), [prix])
        self.assertEqual(
            self._avertissements(acte, vente_pure(**AUTRES_PARTS)),
            [PHRASE_ECHEANCIER])
        signe = acte.chantier.devis.reference
        acte.chantier.devis.reference = 'DEV-202612-0001'
        self.assertEqual(self._avertissements(acte, vente_pure()),
                         [PHRASE_DEVIS.format(signe, 'DEV-202612-0001')])
        self.assertEqual(
            self._avertissements(acte, vente_pure(prix='90000')), [prix])

    def test_un_acte_emis_ne_dit_rien(self):
        self.assertEqual(
            self._avertissements(acte_fige(), vente_pure(prix='90000')), [])

    def _prochaine(self, vente, *signes, annule=False):
        chantier = chantier_pur(annule=annule)
        actes = []
        for pk, (type_acte, variante) in enumerate(CINQ_ACTES, 1):
            acte = acte_pur(type_acte, variante, chantier=chantier)
            if type_acte in signes:
                acte.contenu = K.construire_contenu(
                    acte, 'fr', lecture_de(acte, vente_pure()))
                acte.statut = T.SIGNE
            acte.pk = pk
            actes.append(acte)
        return Sel._prochaine_action(
            chantier, actes, vente, LecturePure(chantier, vente))

    def test_contrat_signe_perime_demande_un_avenant(self):
        for vente in (vente_pure(prix='90000'), vente_pure(**AUTRES_PARTS)):
            self.assertEqual(self._prochaine(vente, T.CONTRAT), {
                'acte_id': 1, 'type': T.CONTRAT, 'libelle': AVENANT})
        # Même quand tout le reste est signé.
        self.assertEqual(
            self._prochaine(vente, *(t for t, _v in CINQ_ACTES))['libelle'],
            AVENANT)

    def test_vente_inchangee_ou_chantier_annule_sans_avenant(self):
        self.assertEqual(
            self._prochaine(vente_pure(), T.CONTRAT)['type'], T.LIVRAISON)
        self.assertIsNone(self._prochaine(
            vente_pure(prix='90000'), T.CONTRAT, annule=True))

    def test_livraison_signee_perimee_ne_change_pas_la_prochaine_action(self):
        self.assertEqual(
            self._prochaine(vente_pure(prix='90000'), T.LIVRAISON),
            {'acte_id': 1, 'type': T.CONTRAT,
             'libelle': 'Envoyer et faire signer le contrat'})


# ── Avec base ───────────────────────────────────────────────────────────────

def tranches(devis, *parts):
    """L'échéancier de ``devis``, aux pourcentages ``parts``."""
    return [dict(t, pct_or_montant=p)
            for t, p in zip(devis.echeancier, parts, strict=True)]


class VenteChangeeTests(TestCase):

    def setUp(self):
        self.v = Vente(self)
        self.v.devis.refresh_from_db()

    def _v2(self, *, remise='0', parts=(30, 60, 10)):
        """Une V2 acceptée : le chantier la suit, puis l'événement part."""
        v1 = self.v.devis
        v2 = Devis.objects.create(
            company=v1.company, reference=f'{v1.reference}-V2',
            client=v1.client, statut=Devis.Statut.ACCEPTE,
            taux_tva=v1.taux_tva, remise_globale=Decimal(remise),
            created_by=self.v.user, mode_installation=v1.mode_installation,
            date_acceptation=timezone.localdate(),
            echeancier=tranches(v1, *parts))
        for ligne in v1.lignes.all():
            LigneDevis.objects.create(
                devis=v2, produit=ligne.produit,
                designation=ligne.designation, quantite=ligne.quantite,
                prix_unitaire=ligne.prix_unitaire)
        Installation.objects.filter(pk=self.v.chantier.pk).update(devis=v2)
        with self.captureOnCommitCallbacks(execute=True):
            devis_accepted.send(sender=None, devis=v2, user=self.v.user,
                                ancien_statut='envoye', avenant_de=v1.pk)
        return v2

    def _dossier(self):
        r = api(self.v.user).get(DOSSIER.format(self.v.chantier.pk))
        self.assertEqual(r.status_code, 200, getattr(r, 'data', r))
        return r.data

    def _rouvert(self, avant):
        """``avant`` est redevenu un brouillon, à la version suivante."""
        acte = self.v.actes().get(pk=avant.pk)
        self.assertEqual(acte.statut, T.BROUILLON)
        self.assertEqual(acte.version, avant.version + 1)
        self.assertIsNone(acte.contenu)
        self.assertIsNone(acte.contenu_ar)
        self.assertFalse(L.envoyable(acte))

    def _intact(self, avant):
        acte = self.v.actes().get(pk=avant.pk)
        self.assertEqual(
            (acte.statut, acte.version, acte.contenu, acte.preuve),
            (avant.statut, avant.version, avant.contenu, avant.preuve))

    def test_v2_acceptee_rouvre_les_actes_emis_perimes(self):
        contrat = figer(self.v.acte(T.CONTRAT), T.EMIS)
        livraison = figer(self.v.acte(T.LIVRAISON, T.RESTE_A_REGLER), T.EMIS)
        with mock.patch.object(S, 'retirer_du_portail') as retrait:
            self._v2(remise='10')
        self.assertEqual({appel.args[0].pk for appel in retrait.call_args_list},
                         {contrat.pk, livraison.pk})
        self._rouvert(contrat)
        self._rouvert(livraison)
        # 55 200 − 10 % = 49 680, ramené à la centaine inférieure (ARRONDI-100).
        self.assertEqual(self._dossier()['prix_ttc'], '49600.00')

    def test_passe_outre_nomme_les_seuls_actes_qui_suivent_le_prix(self):
        devis = self.v.devis
        self.assertNotIn('actes', effet_edition_passe_outre(devis).lower())
        figer(self.v.acte(T.CONTRAT), T.EMIS)
        figer(self.v.acte(T.RECEPTION), T.SIGNE)
        effet = effet_edition_passe_outre(devis)
        self.assertNotIn('actes déjà émis ne changent pas', effet)
        self.assertIn('leur lien client ne vaudra plus) : '
                      f'{T.TITRES[T.CONTRAT]}.', effet)
        self.assertIn(f'Actes signés, inchangés : {T.TITRES[T.RECEPTION]}.',
                      effet)
        self.assertNotIn(T.TITRES[T.CLOTURE], effet)

    def test_reouverture_automatique_tracee_sans_auteur(self):
        """ACTR44 — UNE ligne, sans auteur : quel acte, quelle version,
        pourquoi, et qui l'avait émis."""
        contrat = self.v.acte(T.CONTRAT)
        figer(contrat, T.EMIS, emis_par=self.v.user)
        self._v2(remise='10')
        self._dossier()
        ligne = self.v.chantier.activites.get(
            body__contains='rouvert automatiquement')
        self.assertIsNone(ligne.user_id)
        self.assertIn(f'{contrat.reference} (version 1) rouvert '
                      'automatiquement : la vente a changé', ligne.body)
        self.assertIn(f'émis par {self.v.user.username} le ', ligne.body)

    def test_historique_en_panne_la_reouverture_tient(self):
        contrat = figer(self.v.acte(T.CONTRAT), T.EMIS)
        with mock.patch('apps.installations.activity.log_note',
                        side_effect=RuntimeError('panne')):
            self._v2(remise='10')
        self._rouvert(contrat)

    def test_v2_au_meme_prix_autre_echeancier_rouvre(self):
        contrat = figer(self.v.acte(T.CONTRAT), T.EMIS)
        self._v2(parts=(50, 40, 10))
        self._rouvert(contrat)

    def test_rejeu_sur_vente_inchangee_ne_rouvre_rien(self):
        contrat = figer(self.v.acte(T.CONTRAT), T.EMIS)
        self.v.accepter()
        self._dossier()
        self._intact(contrat)

    def test_acompte_tape_ne_rouvre_pas_le_contrat(self):
        from apps.ventes.domain.facturation_vente import facturer_vente
        contrat = figer(self.v.acte(T.CONTRAT), T.EMIS)
        avant = self.v.devis.echeancier
        with self.captureOnCommitCallbacks(execute=True):
            facturer_vente(self.v.devis, nature='acompte', user=self.v.user,
                           montant_ttc='16460.00')  # convenu : 16 560,00
        self.v.devis.refresh_from_db()
        self.assertNotEqual(self.v.devis.echeancier, avant)
        self._intact(contrat)
        self._dossier()
        self._intact(contrat)

    def _reecrire(self, *parts):
        """Réécrit l'échéancier ; rend ce qui attend le commit."""
        from apps.ventes.domain.facturation_vente import (
            modifier_echeancier_vente)
        self.v.devis.refresh_from_db()
        with self.captureOnCommitCallbacks() as rappels:
            modifier_echeancier_vente(
                self.v.devis, tranches(self.v.devis, *parts), user=self.v.user)
        return rappels

    def test_echeancier_reecrit_rouvre_le_contrat_emis(self):
        contrat = figer(self.v.acte(T.CONTRAT), T.EMIS)
        # Le brouillon d'acompte de l'acceptation fige sa tranche (30 %).
        rappels = self._reecrire(30, 50, 20)
        self._intact(contrat)  # rien avant le commit de la vente
        with mock.patch.object(S, 'retirer_du_portail') as retrait:
            for rappel in rappels:
                rappel()
        retrait.assert_called_once()
        self._rouvert(contrat)  # aucune lecture du dossier entre-temps

    def test_echeancier_identique_ne_rouvre_rien(self):
        contrat = figer(self.v.acte(T.CONTRAT), T.EMIS)
        for rappel in self._reecrire(30, 60, 10):
            rappel()
        self._intact(contrat)

    def _reaccepter(self, remise):
        """Dés-acceptation, remise corrigée, ré-acceptation. Rend l'espion du
        partage au portail ; un document existe pour chaque langue."""
        self.v.desaccepter()
        self.assertEqual(self.v.acte(T.CONTRAT).statut, T.ANNULE)
        Devis.objects.filter(pk=self.v.devis.pk).update(
            remise_globale=Decimal(remise))
        self.v.devis.refresh_from_db()
        with mock.patch('apps.ged.services.'
                        'partager_document_avec_client_portail') as partage, \
                mock.patch.object(S, 'document_ged',
                                  side_effect=lambda acte, langue: langue):
            self.v.accepter()
        return partage

    def test_reacceptation_apres_correction_ne_repartage_pas(self):
        contrat = figer(self.v.acte(T.CONTRAT), T.EMIS)
        partage = self._reaccepter('10')
        partage.assert_not_called()
        self._rouvert(contrat)
        acte = self.v.acte(T.CONTRAT)
        self.assertEqual(
            (acte.statut_avant_annulation, acte.motif_annulation), ('', ''))

    def test_reacceptation_a_vente_egale_retablit_et_repartage(self):
        contrat = figer(self.v.acte(T.CONTRAT), T.EMIS)
        partage = self._reaccepter('0')
        self._intact(contrat)
        self.assertEqual([appel.args for appel in partage.call_args_list],
                         [(langue, self.v.client.pk) for langue in T.LANGUES])

    def _resume(self, avant, dossier):
        return next(a for a in dossier['actes'] if a['id'] == avant.pk)

    def _dits(self, avant, dossier):
        """Les avertissements sur la vente : ``figer`` ne range aucun PDF en
        GED, ce que le dossier dit aussi depuis ACTR62."""
        return [a for a in self._resume(avant, dossier)['avertissements']
                if "n'est pas rangé dans les documents" not in a]

    def test_v2_acceptee_contrat_signe_demande_un_avenant(self):
        contrat = figer(self.v.acte(T.CONTRAT), T.SIGNE)
        livraison = figer(self.v.acte(T.LIVRAISON, T.RESTE_A_REGLER), T.SIGNE)
        avant = self._dossier()
        self._v2(remise='10')
        dossier = self._dossier()
        phrase = PHRASE_PRIX.format(K.C.montant('55200'),
                                    K.C.montant('49600'))
        for acte in (contrat, livraison):
            self._intact(acte)
            self.assertEqual(self._dits(acte, avant), [])
            self.assertEqual(self._dits(acte, dossier), [phrase])
        self.assertEqual(dossier['prochaine_action'], {
            'acte_id': contrat.pk, 'type': T.CONTRAT, 'libelle': AVENANT})

    def test_contrat_signe_echeancier_change_dit_l_echeancier(self):
        contrat = figer(self.v.acte(T.CONTRAT), T.SIGNE)
        self._v2(parts=(50, 40, 10))
        dossier = self._dossier()
        self.assertEqual(self._dits(contrat, dossier),
                         [PHRASE_ECHEANCIER])
        self.assertEqual(dossier['prochaine_action']['libelle'], AVENANT)

    def test_contrat_signe_autre_devis_dit_le_devis(self):
        contrat = figer(self.v.acte(T.CONTRAT), T.SIGNE)
        v2 = self._v2()
        self.assertEqual(
            self._dits(contrat, self._dossier()),
            [PHRASE_DEVIS.format(self.v.devis.reference, v2.reference)])

    def test_autre_societe_intacte(self):
        voisine = Vente(self)
        contrat = figer(voisine.acte(T.CONTRAT), T.EMIS)
        self._v2(remise='10')
        acte = voisine.acte(T.CONTRAT)
        self.assertEqual((acte.statut, acte.version, acte.contenu),
                         (T.EMIS, contrat.version, contrat.contenu))


class QuitusNonSoldeTests(TestCase):
    """Le quitus atteste un paiement intégral : émis, il ne survit pas à une
    vente qui n'est plus soldée."""

    def setUp(self):
        self.v = Vente(self)

    def _quitus(self):
        self.assertEqual(self.v.solde()['restant'], Decimal('0'))
        return figer(self.v.acte(T.CLOTURE), T.EMIS)

    def _rouvert(self, avant):
        acte = self.v.acte(T.CLOTURE)
        self.assertEqual((acte.statut, acte.version, acte.contenu),
                         (T.BROUILLON, avant.version + 1, None))
        self.assertFalse(L.envoyable(acte))

    def _rejeter(self, paiement):
        from apps.ventes.domain.recouvrement import rejeter_paiement
        with self.captureOnCommitCallbacks(execute=True):
            rejeter_paiement(paiement=paiement, motif='Chèque impayé',
                             user=self.v.user)

    def test_cheque_du_solde_rejete_rouvre_le_quitus(self):
        for type_acte, variante in ((T.CONTRAT, ''),
                                    (T.LIVRAISON, T.RESTE_A_REGLER),
                                    (T.RECEPTION, '')):
            figer(self.v.acte(type_acte, variante), T.SIGNE)
        self.v.payer('49680.00')
        solde = self.v.payer('5520.00')
        quitus = self._quitus()
        with mock.patch.object(S, 'retirer_du_portail') as retrait:
            self._rejeter(solde.paiements.get())
        retrait.assert_called_once()
        self._rouvert(quitus)
        ligne = self.v.chantier.activites.get(
            body__contains='rouvert automatiquement')
        self.assertIsNone(ligne.user_id)
        self.assertIn("(version 1) rouvert automatiquement : la vente n'est "
                      'plus soldée', ligne.body)
        r = api(self.v.user).get(DOSSIER.format(self.v.chantier.pk))
        self.assertEqual(r.status_code, 200, getattr(r, 'data', r))
        self.assertEqual(r.data['prochaine_action'], {
            'acte_id': quitus.pk, 'type': T.CLOTURE,
            'libelle': 'Solde non réglé : enregistrez le paiement avant de '
                       'remettre le quitus'})

    def test_rejet_couvert_par_un_autre_paiement_ne_rouvre_rien(self):
        facture = self.v.payer('55200.00')
        en_trop = Paiement.objects.create(
            company=self.v.company, facture=facture, montant=Decimal('1000'),
            date_paiement=timezone.localdate(), mode=Paiement.Mode.CHEQUE)
        quitus = self._quitus()
        self._rejeter(en_trop)
        self.assertEqual(self.v.solde()['restant'], Decimal('0'))
        acte = self.v.acte(T.CLOTURE)
        self.assertEqual((acte.statut, acte.version, acte.contenu),
                         (T.EMIS, quitus.version, quitus.contenu))

    def test_facture_annulee_rouvre_le_quitus(self):
        from apps.ventes.domain.annulation_facture import annuler_facture
        self.v.payer('49680.00')
        solde = self.v.payer('5520.00')
        quitus = self._quitus()
        with self.captureOnCommitCallbacks(execute=True):
            annuler_facture(solde, user=self.v.user,
                            directive={'action': 'garder_en_avance'})
        self._rouvert(quitus)

    def _solder_par_avoir(self):
        """55 200 facturés, 54 000 payés, 1 200 de geste commercial."""
        facture = self.v.payer('55200.00')
        facture.paiements.update(montant=Decimal('54000.00'))
        return Avoir.objects.create(
            company=self.v.company, facture=facture, client=self.v.client,
            reference=f'AV-{facture.reference}',
            type=Avoir.Type.GESTE_COMMERCIAL, statut=Avoir.Statut.EMISE,
            montant_ht=Decimal('1000.00'), montant_tva=Decimal('200.00'),
            montant_ttc=Decimal('1200.00'))

    def test_avoir_annule_rouvre_le_quitus(self):
        avoir = self._solder_par_avoir()
        quitus = self._quitus()
        admin = get_user_model().objects.create_user(
            username=f'ctr-vente-adm-{self.v.company.pk}', password='x',
            company=self.v.company, role_legacy='admin')
        with mock.patch('apps.ventes.utils.pdf.generate_avoir_pdf'), \
                self.captureOnCommitCallbacks(execute=True):
            r = api(admin).post(
                f'/api/django/ventes/avoirs/{avoir.pk}/annuler/')
        self.assertEqual(r.status_code, 200, getattr(r, 'data', r))
        self._rouvert(quitus)

    def test_avoir_supprime_rouvre_le_quitus(self):
        """La suppression envoie ``avoir_annule`` AVANT d'effacer la ligne :
        le solde se relit après le commit."""
        avoir = self._solder_par_avoir()
        quitus = self._quitus()
        with self.captureOnCommitCallbacks(execute=True):
            avoir_annule.send(sender=Avoir, instance=avoir,
                              company=avoir.company)
            avoir.delete()
        self._rouvert(quitus)

    def test_saisie_de_paiement_annulee_rouvre_le_quitus(self):
        from apps.ventes.domain.encaissements import annuler_saisie_paiement
        self.v.payer('49680.00')
        solde = self.v.payer('5520.00')
        quitus = self._quitus()
        with self.captureOnCommitCallbacks(execute=True):
            annuler_saisie_paiement(
                paiement=solde.paiements.get(), motif='Montant mal tapé',
                user=self.v.user)
        self._rouvert(quitus)

    def test_paiement_reaffecte_rouvre_le_quitus_de_la_facture_quittee(self):
        from apps.ventes.domain.encaissements import reaffecter_paiement
        self.v.payer('49680.00')
        solde = self.v.payer('5520.00')
        ailleurs = Facture.objects.create(
            company=self.v.company, client=solde.client,
            reference='FAC-AUTRE-VENTE', statut=Facture.Statut.EMISE,
            taux_tva=Decimal('20'), montant_ht=Decimal('4600.00'),
            montant_tva=Decimal('920.00'), montant_ttc=Decimal('5520.00'))
        quitus = self._quitus()
        with self.captureOnCommitCallbacks(execute=True):
            reaffecter_paiement(paiement=solde.paiements.get(),
                                facture_cible=ailleurs, user=self.v.user)
        self._rouvert(quitus)

    def test_note_de_debit_rouvre_le_quitus(self):
        facture = self.v.payer('55200.00')
        quitus = self._quitus()
        admin = get_user_model().objects.create_user(
            username=f'ctr-vente-nd-{self.v.company.pk}', password='x',
            company=self.v.company, role_legacy='admin')
        with mock.patch('apps.ventes.utils.pdf.generate_note_debit_pdf'), \
                self.captureOnCommitCallbacks(execute=True):
            r = api(admin).post(
                f'/api/django/ventes/factures/{facture.pk}/creer-note-debit/',
                {'motif': 'Complément', 'montant': '1000', 'taux_tva': '20'},
                format='json')
        self.assertEqual(r.status_code, 201, getattr(r, 'data', r))
        self._rouvert(quitus)


# ── La durée de la garantie de pose écrite au chantier à l'émission ─────────

GARANTIE_36 = [{'cle': 'installation', 'duree_mois': 36}]


class DureeDePosePurTests(SimpleTestCase):

    def _emettre(self, acte, *, modele=None, refus=None):
        """Les écritures demandées au service du chantier pendant l'émission :
        ``[(société, chantier, mois)]``."""
        acte.pk, acte.chantier_id, acte.company_id = 11, acte.chantier.pk, 1
        acte.preuve, acte.chantier.client_id = {}, 5
        acte.save = mock.Mock()
        modeles = {T.CONTRAT: SimpleNamespace(
            surcharges={'garanties': modele}, surcharges_ar={})} if modele else {}
        ecrites = []

        def poser(*args):
            ecrites.append(args)
            return True
        with mock.patch.object(S.transaction, 'atomic', nullcontext), \
                mock.patch.object(S, '_verrouiller', lambda a: a), \
                mock.patch.object(S, 'motif_refus_emission',
                                  lambda *_a: refus), \
                mock.patch.object(S, 'deposer_pdfs', return_value=[]), \
                mock.patch.object(S.H, 'noter_geste'), \
                mock.patch.object(S.K, 'Lecture', lambda c: LecturePure(
                    c, vente_pure(), modeles=modeles)), \
                mock.patch('apps.installations.services_garantie.'
                           'poser_garantie_installation_mois', poser):
            S.emettre(acte)
        self.assertEqual(acte.preuve, {'client_id': 5})  # la fiche nommée
        return ecrites

    def test_la_duree_imprimee_s_ecrit_sur_un_chantier_sans_duree(self):
        """Défaut attrapé : le contrat signé disait « 24 mois » et la fiche
        du chantier restait vide (le SAV ne comptait aucune garantie)."""
        acte = acte_pur(T.CONTRAT)
        self.assertEqual(self._emettre(acte), [(1, 7, 24)])
        self.assertEqual(acte.chantier.garantie_installation_mois, 24)
        self.assertEqual(self._emettre(acte_pur(T.CONTRAT),
                                       modele=GARANTIE_36), [(1, 7, 36)])

    def test_une_duree_deja_posee_n_est_jamais_ecrasee(self):
        for modele in (None, GARANTIE_36):
            for mois in (12, 36):
                with self.subTest(modele=modele, mois=mois):
                    chantier = chantier_pur(garantie_installation_mois=mois)
                    self.assertEqual(self._emettre(
                        acte_pur(T.CONTRAT, chantier=chantier),
                        modele=modele), [])

    def test_seul_le_contrat_ecrit_et_un_refus_n_ecrit_rien(self):
        self.assertEqual(self._emettre(acte_pur(T.CLOTURE)), [])
        acte = acte_pur(T.CONTRAT)
        with self.assertRaises(S.ErreurActe):
            self._emettre(acte, refus=(T.CODE_MONTANT_FIGE, 'refusé'))
        self.assertIsNone(acte.chantier.garantie_installation_mois)


class DureeDePoseTests(TestCase):

    def setUp(self):
        self.v = Vente(self)
        self.api = api(self.v.user)

    def _emettre(self):
        return self.api.post('/api/django/documents/actes/{}/emettre/'.format(
            self.v.acte(T.CONTRAT).pk))

    def _mois(self):
        return Installation.objects.get(
            pk=self.v.chantier.pk).garantie_installation_mois

    def _traces(self):
        """Les lignes du journal qui disent la durée du chantier."""
        from apps.audit.models import AuditLog
        return [c for ligne in AuditLog.objects.filter(
                    content_type__app_label='installations',
                    content_type__model='installation',
                    object_id=str(self.v.chantier.pk))
                for c in ligne.changes or []
                if c['field'] == 'garantie_installation_mois']

    def test_emettre_contrat_ecrit_la_duree_de_pose_au_chantier(self):
        self.assertIsNone(self._mois())
        r = self._emettre()
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(self._mois(), 24)
        self.assertEqual([str(c['new']) for c in self._traces()], ['24'])

    def test_duree_du_modele_de_la_societe(self):
        from apps.documents.models import ModeleActe
        ModeleActe.objects.create(company=self.v.company, type=T.CONTRAT,
                                  surcharges={'garanties': GARANTIE_36})
        self.assertEqual(self._emettre().status_code, 200)
        self.assertEqual(self._mois(), 36)

    def test_duree_deja_posee_gardee(self):
        Installation.objects.filter(pk=self.v.chantier.pk).update(
            garantie_installation_mois=36)
        self.assertEqual(self._emettre().status_code, 200)
        self.assertEqual(self._mois(), 36)
        self.assertEqual(self._traces(), [])

    def test_emission_refusee_laisse_le_chantier_intact(self):
        contrat = self.v.acte(T.CONTRAT)
        articles = [dict(a, paragraphes=a['paragraphes']
                         + ['Frais de dossier : 12 345,67 DH.'])
                    if a['cle'] == 'objet' else a
                    for a in K.construire_contenu(contrat)['articles']]
        S.modifier(contrat, {'articles': articles}, self.v.user)
        r = self._emettre()
        self.assertEqual((r.status_code, r.data['code']),
                         (409, T.CODE_MONTANT_FIGE))
        self.assertIsNone(self._mois())


# ── Les jalons tardifs ne sont pas dus à la réception ───────────────────────

JALONS = ('commande', 'livraison_materiel', 'mise_en_service',
          'reception_definitive', 'liberation_retenue')


def vente_a_jalons(prix, pcts, paye):
    """Une vente aux jalons d'une installation industrielle."""
    return vente_pure(prix=prix, pcts=pcts, cles_=JALONS[:len(pcts)],
                      paiements=[('2026-12-02', paye)])


def vente_financeur(paye=None, acompte=20, prix='100000', retenue=0):
    """Une vente dont l'organisme financeur règle le reste à la réception :
    l'échéancier de ``modele_financeur``, relu comme le plan le sert.
    ``retenue`` : un dernier jalon tardif, en %, à la charge du Client."""
    from apps.ventes.utils.echeancier import modele_financeur
    vente = vente_pure(prix=prix, paiements=[('2026-12-02', paye)]
                       if paye else [])
    modele = modele_financeur(None, acompte)
    if retenue:
        modele[-1]['pct_or_montant'] -= retenue
        modele.append({'libelle': 'Retenue', 'pct_or_montant': retenue,
                       'jalon': 'liberation_retenue'})
    vente['tranches'] = K.tranches_convenues([
        {**t, 'cle': f't{i}', 'key': t['jalon'], 'unite': 'pct',
         'valeur': t['pct_or_montant']}
        for i, t in enumerate(modele)], Decimal(prix))
    return vente


#: La phrase qui attribue sa part à l'organisme financeur.
PHRASE_FINANCEUR = {
    'fr': "La somme de {montant} est réglée par l'organisme financeur à la "
          'réception signée, comme le prévoit le devis DEV-202611-0042.',
    'ar': 'يُؤدّى مبلغ {montant} من طرف الجهة المموِّلة عند التسلُّم الموقَّع، '
          'كما ينصّ على ذلك عرض الأثمان DEV-202611-0042.'}


#: Le Client n'a plus rien à payer ; ou rien à la signature seulement.
PHRASE_QUITTE = {
    'fr': 'Le Client ne doit plus rien à {societe} au titre du prix du devis '
          'DEV-202611-0042.',
    'ar': 'لم يعد الزبون مدينًا بأي مبلغ لفائدة {societe} برسم ثمن '
          'عرض الأثمان DEV-202611-0042.'}
PHRASE_ECHEANCES = {
    'fr': "Aucune somme n'est due à la signature du présent procès-verbal ; "
          'le reste du prix dû par le Client, {montant}, est payable aux '
          'échéances du devis DEV-202611-0042.',
    'ar': 'لا يُستحق أي مبلغ عند توقيع هذا المحضر؛ أما باقي الثمن الواجب على '
          'الزبون، وقدره {montant}، فيُؤدّى في الآجال المبيَّنة في '
          'عرض الأثمان DEV-202611-0042.'}


def article_de(contenu, cle):
    """Le texte d'un article du contenu, None s'il n'y est pas."""
    return next(('\n'.join(a['paragraphes']) for a in contenu['articles']
                 if a['cle'] == cle), None)


def sans_balises(html):
    """Le texte lu : ni balises ni marques de sens d'écriture (arabe)."""
    return re.sub(r'<[^>]+>|[\u200e\u200f\u2066-\u2069]', '', html)


class ExigibleReceptionTests(SimpleTestCase):

    def _lire(self, vente, langue='fr', type_acte=T.RECEPTION, variante=''):
        c = Ecran(type_acte, variante, vente=vente).lire(langue)
        return ([t['statut'] for t in c['echeancier']], c['paiement'], c)

    def test_jalons_tardifs_hors_de_l_exigible(self):
        """Défaut attrapé : le PV de réception faisait reconnaître
        « 100 000,00 DH … payable à la signature » d'un jalon que le contrat
        dit dû à la réception définitive."""
        for prix, pcts, paye, tardif in (
                ('1000000', (30, 40, 20, 10), '900000', '100000.00'),
                ('500000', (30, 40, 20, 5, 5), '450000', '50000.00')):
            for langue in T.LANGUES:
                with self.subTest(pcts=pcts, langue=langue):
                    statuts, p, c = self._lire(
                        vente_a_jalons(prix, pcts, paye), langue)
                    self.assertEqual(statuts, ['regle'] * 3
                                     + ['a_venir'] * (len(pcts) - 3))
                    self.assertEqual(
                        (p['exigible_maintenant'], p['restera_ensuite'],
                         p['reste_a_regler']), ('0.00', tardif, tardif))
                    # Le jalon tardif est dit payable à son échéance, jamais
                    # reconnu ni payable à la signature.
                    self.assertEqual(
                        article_de(c, 'solde').split('\n')[0],
                        PHRASE_ECHEANCES[langue].format(
                            montant=K.C.montant(tardif, langue=langue)))
                    self.assertIsNotNone(article_de(c, 'retard'))

    def test_encadre_paye_integralement_seulement_sans_reste(self):
        """Défaut attrapé : 100 000 DH dus plus tard, l'encadré disait « Vous
        avez réglé la totalité du prix. Il ne reste rien à payer. »"""
        from apps.documents.contrats.rendu.libelles import libelle
        for paye, du, reste in (('900000', None, '100000'),
                                ('700000', '200000', '100000'),
                                ('1000000', None, None)):
            for langue in T.LANGUES:
                with self.subTest(paye=paye, langue=langue):
                    _s, _p, c = self._lire(vente_a_jalons(
                        '1000000', (30, 40, 20, 10), paye), langue)
                    html = sans_balises(html_de(c))

                    def dit(cle, **valeurs):
                        return sans_balises(
                            libelle(cle, langue, **valeurs)) in html

                    def montant(valeur):
                        return K.C.montant(valeur, langue=langue)
                    solde = reste is None
                    self.assertEqual((dit('paye_integralement'),
                                      dit('regle_totalite')), (solde, solde))
                    self.assertEqual(
                        (dit('reste_plus_tard'), dit('rien_a_la_signature')),
                        (not solde and du is None,) * 2)
                    self.assertEqual(dit('solde_a_regler'), du is not None)
                    if du:
                        self.assertIn(montant(du), html)
                        self.assertTrue(dit('restera_plus_tard',
                                            montant=montant(reste)))
                    elif reste:
                        # Le chiffre suit le titre de l'encadré.
                        apres = html.split(sans_balises(
                            libelle('reste_plus_tard', langue)))[1]
                        self.assertTrue(apres.startswith(montant(reste)))

    def test_encadre_part_du_financeur_ou_vente_absente(self):
        from apps.documents.contrats.rendu.libelles import libelle
        for vente in (vente_financeur('20000'), vente_financeur(None, 0), None):
            html = html_de(self._lire(vente)[2])
            self.assertNotIn(libelle('regle_totalite', 'fr'), html)
            self.assertNotRegex(html, r'(?<!\d)0,00')

    def test_mise_en_service_impayee_seule_exigible(self):
        statuts, p, _c = self._lire(
            vente_a_jalons('500000', (30, 40, 20, 5, 5), '350000'))
        self.assertEqual(statuts, ['regle', 'regle', 'exigible',
                                   'a_venir', 'a_venir'])
        self.assertEqual((p['exigible_maintenant'], p['restera_ensuite']),
                         ('100000.00', '50000.00'))

    def test_residentiel_et_quitus_inchanges(self):
        statuts, p, _c = self._lire(
            vente_pure(paiements=[('2026-12-02', '90000')]))
        self.assertEqual(statuts, ['regle', 'regle', 'exigible'])
        self.assertEqual((p['exigible_maintenant'], p['restera_ensuite']),
                         ('10000.00', '0.00'))
        # Le quitus compte tout le prix, jalons tardifs compris.
        statuts, p, _c = self._lire(
            vente_a_jalons('1000000', (30, 40, 20, 10), '900000'),
            type_acte=T.CLOTURE)
        self.assertEqual(statuts[-1], 'exigible')
        self.assertEqual(p['exigible_maintenant'], '100000.00')

    def test_part_du_financeur_hors_de_ce_que_doit_le_client(self):
        """Défaut attrapé : acompte de 20 % payé, le PV faisait reconnaître
        au Client les 80 000 DH que l'organisme financeur règle."""
        for paye, acompte, retenue, statuts, exigible, part in (
                ('20000', 20, 0, ['regle', 'a_venir'], '0.00', '80000'),
                (None, 20, 0, ['exigible', 'a_venir'], '20000.00', '80000'),
                ('50000', 20, 0, ['regle', 'a_venir'], '0.00', '50000'),
                (None, 0, 0, ['a_venir'], '0.00', '100000'),
                (None, 0, 10, ['a_venir', 'a_venir'], '0.00', '90000')):
            vente = vente_financeur(paye, acompte, retenue=retenue)
            for langue in T.LANGUES:
                with self.subTest(paye=paye, acompte=acompte, langue=langue,
                                  retenue=retenue):
                    lus, p, c = self._lire(vente, langue)
                    self.assertEqual(lus, statuts)
                    self.assertEqual(p['exigible_maintenant'], exigible)
                    self.assertIn(PHRASE_FINANCEUR[langue].format(
                        montant=K.C.montant(part, langue=langue)),
                        article_de(c, 'solde'))
                    self.assertFalse([k for k in c['options'] if k[0] == '_'])

    def test_tranche_du_client_apres_celle_du_financeur(self):
        """20 % commande, 50 % financeur, 30 % à la mise en service : seule
        la part du Client est à régler."""
        vente = vente_pure(pcts=(20, 50, 30), cles_=(
            'commande', 'reception_financeur', 'mise_en_service'),
            paiements=[('2026-12-02', '20000')])
        vente['tranches'][1]['payeur'] = 'tiers'
        statuts, p, _c = self._lire(vente)
        self.assertEqual(statuts, ['regle', 'a_venir', 'exigible'])
        self.assertEqual((p['exigible_maintenant'], p['restera_ensuite']),
                         ('30000.00', '50000.00'))

    def test_la_part_du_financeur_ne_rend_pas_dus_les_jalons_tardifs(self):
        """Une tranche du financeur écrite APRÈS un jalon tardif du Client ne
        le fait pas réclamer à la réception."""
        vente = vente_pure(pcts=(20, 10, 70), cles_=(
            'commande', 'reception_definitive', 'reception_financeur'),
            paiements=[('2026-12-02', '20000')])
        vente['tranches'][2]['payeur'] = 'tiers'
        statuts, p, _c = self._lire(vente)
        self.assertEqual(statuts, ['regle', 'a_venir', 'a_venir'])
        self.assertEqual(p['exigible_maintenant'], '0.00')

    def test_sans_financeur_ou_part_reglee_aucune_phrase(self):
        for vente in (vente_pure(), vente_financeur('100000')):
            self.assertNotIn('financeur',
                             article_de(self._lire(vente)[2], 'solde'))

    def test_seuls_des_jalons_tardifs_le_dernier_reste_exigible(self):
        vente = vente_pure(pcts=(50, 50), cles_=JALONS[3:])
        statuts, p, _c = self._lire(vente)
        self.assertEqual(statuts, ['exigible', 'exigible'])
        self.assertEqual(p['exigible_maintenant'], '100000.00')

    def test_un_acte_emis_hier_n_est_pas_rouvert(self):
        """Un PV émis quand le jalon tardif s'imprimait « À régler » : ni sa
        somme exigible ni ses statuts ne sont comparés à la vente."""
        vente = vente_a_jalons('1000000', (30, 40, 20, 10), '900000')
        for type_acte, variante in CINQ_ACTES:
            for statut in (T.EMIS, T.SIGNE):
                with self.subTest(type_acte, variante=variante, statut=statut):
                    acte = acte_fige(type_acte, variante, statut, vente=vente)
                    for tranche in acte.contenu['echeancier']:
                        tranche['statut'] = 'exigible'
                    acte.contenu['paiement'].update(
                        exigible_maintenant='100000.00', restera_ensuite='0.00')
                    self.assertEqual(E.ecarts_de_vente(
                        acte, lecture_de(acte, vente)), set())


class ResteApresLivraisonTests(SimpleTestCase):
    """Le PV de livraison ne dit dû « à la réception des travaux » que ce que
    le Client y devra (même règle que le PV de réception)."""

    RECEPTION = {'fr': 'La somme de {} sera exigible à la réception des '
                       'travaux.',
                 'ar': 'يصبح مبلغ {} مستحق الأداء عند تسلُّم الأشغال.'}
    ENSUITE = {'fr': 'Le reste du prix dû par le Client, {}, est payable aux '
                     'échéances du devis DEV-202611-0042.',
               'ar': 'أما باقي الثمن الواجب على الزبون، وقدره {}، فيُؤدّى في '
                     'الآجال المبيَّنة في عرض الأثمان DEV-202611-0042.'}
    #: Un échéancier ordinaire : les phrases d'avant, au caractère près.
    TOUT = {'fr': 'Le reste du prix, soit {}, sera exigible à la réception '
                  'des travaux.',
            'ar': 'يصبح باقي الثمن، أي {}، مستحق الأداء عند تسلُّم الأشغال.'}

    def _cas(self, vente):
        """(variante, langue, contenu, texte de l'acte imprimé)."""
        for variante in (T.RESTE_A_REGLER, T.TRANCHE_REGLEE):
            for langue in T.LANGUES:
                c = Ecran(T.LIVRAISON, variante, vente=vente).lire(langue)
                yield variante, langue, c, sans_balises(html_de(c))

    def _dit(self, cle, langue, valeur):
        from apps.documents.contrats.rendu.libelles import libelle
        return sans_balises(libelle(
            cle, langue, montant=K.C.montant(valeur, langue=langue)))

    def _verifier(self, vente, a_la_reception, plus_tard, part):
        """Les phrases de l'encadré, et de l'article (tranche réglée)."""
        total = sum(Decimal(v or 0) for v in (a_la_reception, plus_tard, part))
        for variante, langue, c, html in self._cas(vente):
            phrase = ('il_restera' if variante == T.TRANCHE_REGLEE
                      else 'restera_reception')
            with self.subTest(variante=variante, langue=langue):
                self.assertNotIn(self._dit(phrase, langue, total), html)
                if a_la_reception:
                    self.assertIn(
                        self._dit(phrase, langue, a_la_reception), html)
                self.assertIn(self._dit(
                    'restera_plus_tard', langue,
                    total - Decimal(a_la_reception or 0)), html)
                self.assertFalse([k for k in c['options'] if k[0] == '_'])
                if variante == T.TRANCHE_REGLEE:
                    self.assertEqual(
                        article_de(c, 'paiement').split('\n')[-1],
                        ' '.join(texte.format(
                            K.C.montant(v, langue=langue)) for texte, v in (
                                (self.RECEPTION[langue], a_la_reception),
                                (self.ENSUITE[langue], plus_tard),
                                (PHRASE_FINANCEUR[langue].replace(
                                    '{montant}', '{}'), part)) if v))

    def test_jalons_tardifs_dits_apres_la_reception(self):
        """Défaut attrapé : 300 000 DH annoncés « à régler à la réception des
        travaux » quand 100 000 y échappent."""
        self._verifier(vente_a_jalons('1000000', (30, 40, 20, 10), '700000'),
                       '200000', '100000', None)

    def test_part_du_financeur_jamais_due_par_le_client(self):
        self._verifier(vente_financeur('20000'), None, None, '80000')
        self._verifier(vente_financeur('20000', retenue=10), None, '10000',
                       '70000')

    def test_financeur_sans_acompte_rien_du_par_le_client(self):
        """Défaut attrapé : acompte 0, le PV faisait reconnaître au Client
        qu'il devait à la livraison la part de l'organisme financeur."""
        RIEN = {'fr': "Rien n'est à payer à la livraison.",
                'ar': 'لا شيء يُؤدّى عند التسليم.'}
        for retenue, part, tard in ((0, '100000', None),
                                    (10, '90000', '10000')):
            vente = vente_financeur(None, 0, retenue=retenue)
            self._verifier(vente, None, tard, part)
            for variante, langue, c, _html in self._cas(vente):
                with self.subTest(variante, langue=langue, retenue=retenue):
                    p, texte = c['paiement'], article_de(c, 'paiement')
                    self.assertEqual(
                        (p['total_regle'], p['exigible_maintenant'],
                         p['restera_ensuite']), ('0.00', '0.00', '100000.00'))
                    self.assertEqual({t['statut'] for t in c['echeancier']},
                                     {'a_venir'})
                    self.assertIn(RIEN[langue], texte)
                    self.assertIn(PHRASE_FINANCEUR[langue].format(
                        montant=K.C.montant(part, langue=langue)), texte)
                    self.assertNotRegex(texte, r'(?<!\d)0,00')
                    for mot in ('devoir', 'دين', 'encaissé', 'encaissement',
                                'حصّلت', 'تحصيل'):
                        self.assertNotIn(mot, texte)
            acte = acte_fige(T.LIVRAISON, T.TRANCHE_REGLEE, T.BROUILLON,
                             vente=vente)
            self.assertIsNone(K.paiement_suppose(acte, vente))
            self.assertEqual(K.titre_acte(T.LIVRAISON, T.TRANCHE_REGLEE,
                                          vente), T.TITRE_RESTE_A_REGLER)
        self.assertIn('100', K.titre_acte(
            T.LIVRAISON, T.TRANCHE_REGLEE, vente_financeur('100000', 0)))

    def test_echeancier_ordinaire_inchange(self):
        for vente in (vente_pure(paiements=[('2026-12-02', '90000')]),
                      # Des jalons tous tardifs : le dernier est dû à la
                      # réception, comme sur son procès-verbal.
                      vente_pure(pcts=(90, 10), cles_=JALONS[3:],
                                 paiements=[('2026-12-02', '90000')])):
            for variante, langue, c, html in self._cas(vente):
                with self.subTest(variante=variante, langue=langue):
                    self.assertFalse({'reste_a_la_reception',
                                      'reste_plus_tard'} & set(c['paiement']))
                    regle = variante == T.TRANCHE_REGLEE
                    self.assertIn(self._dit(
                        'il_restera' if regle else 'restera_reception',
                        langue, '10000'), html)
                    if regle:
                        self.assertEqual(
                            article_de(c, 'paiement').split('\n')[-1],
                            self.TOUT[langue].format(
                                K.C.montant('10000', langue=langue)))

    def test_acte_fige_avant_garde_sa_phrase(self):
        for variante, langue, c, _html in self._cas(
                vente_a_jalons('1000000', (30, 40, 20, 10), '700000')):
            for cle in ('reste_a_la_reception', 'reste_plus_tard'):
                del c['paiement'][cle]
            with self.subTest(variante=variante, langue=langue):
                self.assertIn(self._dit(
                    'il_restera' if variante == T.TRANCHE_REGLEE
                    else 'restera_reception', langue, '300000'),
                    sans_balises(html_de(c)))


class ReceptionSansDevoirZeroTests(SimpleTestCase):
    """Le PV de réception ne fait jamais reconnaître « devoir 0,00 DH () »."""

    def _solde(self, contenu, phrase, *suite):
        """L'article « Solde du prix » commence par ``phrase``."""
        nom = contenu['societe'].get('nom_court') or contenu['societe']['nom']
        texte = article_de(contenu, 'solde')
        self.assertEqual(texte.split('\n')[0],
                         ' '.join((phrase.format(societe=nom), *suite)))
        self.assertNotRegex(texte, r'(?<!\d)0,00')
        for mot in ('reconnaît devoir', 'في ذمته', 'à la signature ;',
                    'retenue', 'المحتجز'):
            self.assertNotIn(mot, texte)

    def test_reception_soldee_sans_devoir_zero(self):
        for langue in T.LANGUES:
            with self.subTest(langue=langue):
                c = Ecran(T.RECEPTION, vente=vente_pure(
                    prix='110400', paiements=[('2026-12-02', '110400')])
                    ).lire(langue)
                self.assertEqual([a['cle'] for a in c['articles']],
                                 ['portee', 'solde'])
                self._solde(c, PHRASE_QUITTE[langue])
                self.assertNotRegex(html_de(c), r'(?<!\d)0,00')
                self.assertFalse([k for k in c['options'] if k[0] == '_'])

    def test_client_quitte_et_financeur_encore_debiteur(self):
        """Mutant attrapé : compter la part du financeur dans le reste du
        Client imprimait « payable aux échéances »."""
        for langue in T.LANGUES:
            with self.subTest(langue=langue):
                c = Ecran(T.RECEPTION,
                          vente=vente_financeur('20000')).lire(langue)
                self.assertEqual([a['cle'] for a in c['articles']],
                                 ['portee', 'solde'])
                self._solde(c, PHRASE_QUITTE[langue],
                            PHRASE_FINANCEUR[langue].format(
                                montant=K.C.montant('80000', langue=langue)))
                # La propriété tient jusqu'au paiement de l'organisme.
                self.assertEqual(len(article_de(c, 'solde').split('\n')), 2)

    def test_jalon_tardif_du_client_a_cote_du_financeur(self):
        """20 % réglés, 70 % financeur, 10 % de retenue : le Client ne doit
        que ses 10 000 DH, à l'échéance."""
        for langue in T.LANGUES:
            with self.subTest(langue=langue):
                c = Ecran(T.RECEPTION, vente=vente_financeur(
                    '20000', retenue=10)).lire(langue)
                self._solde(c, PHRASE_ECHEANCES[langue].format(
                    montant=K.C.montant('10000', langue=langue)),
                    PHRASE_FINANCEUR[langue].format(
                        montant=K.C.montant('70000', langue=langue)))
                self.assertIsNotNone(article_de(c, 'retard'))

    def test_somme_due_texte_inchange(self):
        c = Ecran(T.RECEPTION).lire()
        self.assertIn('reconnaît devoir', article_de(c, 'solde'))
        self.assertIsNotNone(article_de(c, 'retard'))

    def test_article_retard_personnalise_puis_client_quitte(self):
        """Le texte écrit par la société n'est pas perdu, et l'avertissement
        nomme l'article par son titre."""
        e = Ecran(T.RECEPTION)
        c = e.lire()
        e.enregistrer({'articles': [
            {**a, 'paragraphes': a['paragraphes'] + ['Texte de la société.']}
            if a['cle'] == 'retard' else a for a in c['articles']]})
        e.vente = vente_pure(paiements=[('2026-12-02', '100000')])
        self.assertIsNone(article_de(e.lire(), 'retard'))
        self.assertIn('« Retard de paiement »', '\n'.join(
            K.avertissements(e.acte, lecture=e.lecture())))
        e.vente = vente_pure()
        self.assertIn('Texte de la société.', article_de(e.lire(), 'retard'))


class FriseExigibleTests(SimpleTestCase):

    def test_toute_tranche_exigible_dite_a_regler(self):
        """L'encadré réclame la somme des tranches que la frise dit
        « À régler » : l'acompte impayé n'y manque jamais."""
        for langue in T.LANGUES:
            with self.subTest(langue=langue):
                c = Ecran(T.LIVRAISON, T.RESTE_A_REGLER,
                          vente=vente_pure(prix='110400')).lire(langue)
                self.assertEqual([t['statut'] for t in c['echeancier']],
                                 ['exigible', 'exigible', 'a_venir'])
                self.assertEqual([t['reste_ttc'] for t in c['echeancier']],
                                 ['33120.00', '66240.00', '11040.00'])
                self.assertEqual(c['paiement']['exigible_maintenant'],
                                 '99360.00')
                self.assertEqual(sum(
                    Decimal(t['reste_ttc']) for t in c['echeancier']
                    if t['statut'] == 'exigible'), Decimal('99360.00'))


def vente_facturee(prix, facture, paye=None, *, statut='emise', cle='t1'):
    """La vente 30 / 60 / 10 dont l'acompte porte une facture de ``facture``
    (``cle`` : la clé que porte la facture)."""
    vente = vente_pure(prix=prix, paiements=[('2026-12-02', paye)]
                       if paye else [])
    tranches = vente['tranches']
    EP.poser_montants_factures(tranches, {
        'factures_parts': [(SimpleNamespace(pk=7, cle_tranche=cle), 1)],
        'tranches': [{
            'cle': t['cle'],
            'statut': 'a_faire' if i else statut,
            'facture_id': None if i else 7,
            'montant_ttc': t['montant'] if i else Decimal(facture),
        } for i, t in enumerate(tranches)]})
    return vente


class EtatFacturePursTests(SimpleTestCase):
    """D-ACTR-6, précisée le 25/12/2026 : la ligne imprime le montant FACTURÉ,
    l'état et le dû le suivent, l'écart passe au solde final."""

    def _lire(self, vente, langue='fr', variante=T.RESTE_A_REGLER,
              type_acte=T.LIVRAISON):
        return Ecran(type_acte, variante, vente=vente).lire(langue)

    def test_acompte_facture_sous_le_convenu_et_paye(self):
        """Défaut attrapé : acompte facturé 33 024 et payé, « Acompte À
        régler » pour les 96 DH qui manquaient au convenu."""
        vente = vente_facturee('110400', '33024', '33024')
        for langue in T.LANGUES:
            with self.subTest(langue=langue):
                c = self._lire(vente, langue)
                lignes, p = c['echeancier'], c['paiement']
                self.assertEqual([t['statut'] for t in lignes],
                                 ['regle', 'exigible', 'a_venir'])
                self.assertEqual(lignes[0]['regle_le'], '2026-12-02')
                self.assertEqual([t['montant_ttc'] for t in lignes], ['33024.00', '66240.00', '11136.00'])
                self.assertEqual([t['pourcentage'] for t in lignes], ['29.91', '60', '10.09'])
                self.assertEqual([t['reste_ttc'] for t in lignes],
                                 ['0.00', '66240.00', '11136.00'])
                self.assertEqual(p['exigible_maintenant'], '66240.00')
                self.assertEqual(p['restera_ensuite'], '11136.00')
                self.assertEqual(p['reste_a_regler'], '77376.00')
                self.assertNotIn('montant_convenu', str(c))

    def test_acompte_facture_au_dessus_du_convenu(self):
        """Payé au montant convenu : la ligne dit ce que la facture ajoute."""
        c = self._lire(vente_facturee('110400', '34000', '33120'))
        self.assertEqual([t['montant_ttc'] for t in c['echeancier']],
                         ['34000.00', '66240.00', '10160.00'])
        self.assertEqual([t['reste_ttc'] for t in c['echeancier']],
                         ['880.00', '66240.00', '10160.00'])
        self.assertEqual(c['echeancier'][0]['statut'], 'exigible')

    def test_tranche_reglee_exige_le_montant_facture(self):
        acte = acte_pur(T.LIVRAISON, T.TRANCHE_REGLEE)
        vente = vente_facturee('110400', '33024', '99264')
        self.assertIsNone(K.paiement_suppose(acte, vente))
        self.assertEqual(
            self._lire(vente, variante=T.TRANCHE_REGLEE)['paiement'][
                'total_regle'], '99264.00')
        self.assertEqual(
            K.paiement_suppose(acte, vente_facturee('110400', '33024',
                                                    '99263'))['cible'],
            Decimal('99264.00'))

    def test_sans_facture_qui_porte_la_tranche_rien_ne_change(self):
        """Brouillon, facture sans clé, facture corrigée à zéro : le convenu
        fait foi, comme sans aucune facture."""
        temoin = vente_pure(prix='110400', paiements=[('2026-12-02', '33024')])
        for facture, cas in (('33024', {'statut': 'brouillon'}),
                             ('33024', {'cle': ''}), ('0', {})):
            with self.subTest(facture=facture, **cas):
                self.assertEqual(
                    vente_facturee('110400', facture, '33024', **cas), temoin)

    def test_aucun_ecart_nouveau(self):
        """Un acte émis avant la facture ne se rouvre pas."""
        for type_acte, variante in CINQ_ACTES:
            for statut in (T.EMIS, T.SIGNE):
                with self.subTest(type_acte, variante=variante, statut=statut):
                    acte = acte_fige(type_acte, variante, statut,
                                     vente=vente_pure(prix='110400'))
                    self.assertEqual(E.ecarts_de_vente(acte, lecture_de(
                        acte, vente_facturee('110400', '33024', '33024'))),
                        set())


class EtatFactureTests(TestCase):

    def test_etat_lu_sur_le_montant_facture(self):
        """Même règle sur une vraie facture d'acompte : 16 464 émis et payés
        pour 16 560 convenus (vente de 55 200)."""
        v = Vente(self)
        tranche = v.plan()['tranches'][0]
        ttc = Decimal('16464.00')
        montants = {'statut': Facture.Statut.EMISE, 'montant_ttc': ttc,
                    'montant_ht': Decimal('13720.00'),
                    'montant_tva': Decimal('2744.00')}
        # Une seule facture vivante par tranche : le brouillon d'acompte de
        # l'acceptation, s'il existe, devient la facture émise.
        if tranche['facture_id']:
            Facture.objects.filter(pk=tranche['facture_id']).update(**montants)
            facture = Facture.objects.get(pk=tranche['facture_id'])
        else:
            facture = Facture.objects.create(
                company=v.company, reference='FAC-ETAT-FACTURE',
                devis=v.devis, client=v.client, taux_tva=Decimal('20'),
                cle_tranche=tranche['cle'], **montants)
        Paiement.objects.create(
            company=v.company, facture=facture, montant=ttc,
            date_paiement=date(2026, 12, 2), mode='virement')
        self.assertEqual(v.plan()['tranches'][0]['montant_ttc'], ttc)
        for langue in T.LANGUES:
            with self.subTest(langue=langue):
                c = K.construire_contenu(
                    v.acte(T.LIVRAISON, T.RESTE_A_REGLER), langue)
                self.assertEqual([t['statut'] for t in c['echeancier']],
                                 ['regle', 'exigible', 'a_venir'])
                self.assertEqual(c['echeancier'][0]['regle_le'], '2026-12-02')
                self.assertEqual([t['montant_ttc'] for t in c['echeancier']],
                                 ['16464.00', '33120.00', '5616.00'])
                self.assertEqual(c['paiement']['exigible_maintenant'],
                                 '33120.00')


class PieceVenteTests(SimpleTestCase):
    """D-ACTR-4 : contrat émis, sinon devis accepté."""

    SOLDEE = [('2026-12-02', '100000')]
    PIECES = {
        'fr': ('devis DEV-202611-0042',
               'contrat CTR-2026-11-0007 du 24 novembre 2026'),
        'ar': ('عرض الأثمان DEV-202611-0042',
               'العقد CTR-2026-11-0007 المؤرَّخ في 24 نونبر 2026'),
    }

    def _textes(self, langue, **lecture):
        """Les textes de la réception, de la livraison et du quitus."""
        def lire(type_acte, variante='', vente=None):
            return Ecran(type_acte, variante, vente=vente,
                         **lecture).lire(langue)
        sortie = {
            a['cle']: '\n'.join(a['paragraphes'])
            for a in lire(T.LIVRAISON, T.RESTE_A_REGLER)['articles']}
        sortie.update({a['cle']: '\n'.join(a['paragraphes'])
                       for a in lire(T.RECEPTION)['articles']})
        cloture = lire(T.CLOTURE, vente=vente_pure(paiements=self.SOLDEE))
        sortie.update({'cloture_' + a['cle']: '\n'.join(a['paragraphes'])
                       for a in cloture['articles']})
        return {**sortie, 'quitus': '\n'.join(cloture['quitus'])}

    def test_sans_contrat_emis_les_actes_citent_le_devis(self):
        """Défaut attrapé : contrat resté brouillon, la réception renvoyait à
        « contrat CTR-… », une pièce que le client n'a jamais reçue."""
        for langue, (devis, _contrat) in self.PIECES.items():
            textes = self._textes(langue)
            for cle, texte in textes.items():
                with self.subTest(langue=langue, cle=cle):
                    self.assertNotIn('CTR-', texte)
            for cle in ('propriete', 'paiement', 'portee', 'solde', 'quitus'):
                with self.subTest(langue=langue, cite=cle):
                    self.assertEqual(textes[cle].count(devis), 1)
        textes = self._textes('fr')
        self.assertIn('les travaux prévus au devis DEV-202611-0042, que '
                      "l'installation y est conforme", textes['portee'])
        self.assertIn('reste du prix du devis DEV-202611-0042 encore dû',
                      textes['solde'])

    def test_contrat_emis_les_actes_le_citent_date(self):
        for langue, (devis, contrat) in self.PIECES.items():
            textes = self._textes(langue, date_contrat=date(2026, 11, 24))
            for cle in ('propriete', 'paiement', 'portee', 'solde', 'quitus'):
                with self.subTest(langue=langue, cle=cle):
                    self.assertEqual(textes[cle].count(contrat), 1)
                    self.assertEqual(textes[cle].count(devis),
                                     1 if cle == 'portee' else 0)
        self.assertIn(
            'contrat CTR-2026-11-0007 du 24 novembre 2026 et au devis '
            'DEV-202611-0042',
            self._textes('fr', date_contrat=date(2026, 11, 24))['portee'])

    def test_sans_devis_ni_contrat_a_preciser(self):
        self.assertEqual(PV.reperes('CTR-1', None, None),
                         {'piece_vente': 'devis à préciser',
                          'et_au_devis': ''})

    def test_acte_deja_emis_jamais_rouvert(self):
        """Émis hier avec l'ancienne phrase : son texte figé n'est pas un
        écart avec la vente."""
        for type_acte, variante in CINQ_ACTES:
            with self.subTest(type_acte, variante=variante):
                acte = acte_fige(type_acte, variante, T.EMIS)
                for a in acte.contenu.get('articles') or []:
                    a['paragraphes'] = ['Prévu au contrat CTR-2026-11-0007.']
                self.assertEqual(E.ecarts_de_vente(
                    acte, lecture_de(acte, vente_pure())), set())


# ── L'étape du chantier (D-ACTR-3) ──────────────────────────────────────────

ETAPE_PV = ("Le chantier n'est pas encore « Installé » : en signant ce "
            "procès-verbal, le client reconnaît une installation achevée et "
            "les garanties commencent ce jour.")
ETAPE_QUITUS = "Le chantier n'est pas encore « Réceptionné » : "


class StatutChantierPurTests(SimpleTestCase):
    """Le procès-verbal attend « Installé », le quitus « Réceptionné » : dit,
    jamais imposé."""

    def _dits(self, type_acte, statut_chantier, statut=T.BROUILLON):
        chantier = Installation(statut=statut_chantier)
        return F.avertissements_etape(SimpleNamespace(
            type=type_acte, statut=statut, chantier=chantier))

    def test_la_phrase_suit_l_etape(self):
        for etape, pv, quitus in (
                ('signe', True, True), ('en_cours', True, True),
                ('installe', False, True), ('receptionne', False, False),
                ('cloture', False, False),
                # Anciens noms : « pose » vaut « Installé ».
                ('pose', False, True), ('mise_en_service', False, False)):
            with self.subTest(etape):
                self.assertEqual(self._dits(T.RECEPTION, etape),
                                 [ETAPE_PV] if pv else [])
                dits = self._dits(T.CLOTURE, etape)
                self.assertEqual(len(dits), int(quitus))
                self.assertTrue(all(d.startswith(ETAPE_QUITUS) for d in dits))

    def test_seuls_les_actes_encore_a_signer(self):
        self.assertEqual(self._dits(T.RECEPTION, 'signe', T.EMIS), [ETAPE_PV])
        for type_acte, statut in (
                (T.RECEPTION, T.SIGNE), (T.RECEPTION, T.ANNULE),
                (T.CLOTURE, T.EMIS), (T.CONTRAT, T.BROUILLON),
                (T.LIVRAISON, T.BROUILLON)):
            with self.subTest(type_acte, statut=statut):
                self.assertEqual(self._dits(type_acte, 'signe', statut), [])

    def test_servi_par_l_acte_meme_sans_devis(self):
        for statut, vente in ((T.BROUILLON, vente_pure()),
                              (T.BROUILLON, None), (T.EMIS, vente_pure())):
            acte = acte_pur(T.RECEPTION)
            lecture = lecture_de(acte, vente)
            acte.statut, acte.contenu = statut, {}
            acte.chantier = Installation(statut='planifie')
            acte.surcharges_ar = {}
            with self.subTest(statut, vente=bool(vente)), \
                    mock.patch.object(K, '_avertissements_arabe',
                                      lambda *a: []):
                self.assertIn(ETAPE_PV, K.avertissements(acte, lecture=lecture))

    def _servis(self, type_acte, voit, statut=T.BROUILLON, etape='signe'):
        acte = acte_pur(type_acte)
        acte.chantier = Installation(statut=etape)
        vars(acte).update(
            pk=11, statut=statut, contenu={}, contenu_ar={}, surcharges_ar={},
            reference='', version=1, emis_le=None, signe_le=None,
            signataire_nom='', mode_signature='', sans_montant=False)
        with mock.patch.object(Sel, '_drapeaux', lambda *a: mock.MagicMock()), \
                mock.patch.object(K, 'avertissements',
                                  lambda *a: ['Reste 12 000 DH']):
            return Sel.resume_acte(
                acte, lecture_de(acte, vente_pure()), [acte], documents={},
                droits=dict(Sel.DROITS_COMPLETS, voir_montants=voit)
            )['avertissements']

    def test_dit_aussi_a_qui_ne_voit_pas_les_prix(self):
        """ACTR63 — l'étape ne porte aucun montant : elle seule est servie
        sans le droit des prix ; le quitus, illisible alors, reste muet."""
        for statut in (T.BROUILLON, T.EMIS):
            with self.subTest(statut):
                dits = self._servis(T.RECEPTION, False, statut)
                self.assertEqual([d for d in dits if 'PDF' not in d],
                                 [ETAPE_PV])
        self.assertEqual(
            self._servis(T.RECEPTION, False, etape='installe'), [])
        for type_acte in (T.CONTRAT, T.CLOTURE):
            self.assertEqual(self._servis(type_acte, False), [], type_acte)
        self.assertEqual(self._servis(T.RECEPTION, True), ['Reste 12 000 DH'])


class StatutChantierTests(TestCase):

    def test_pv_reception_et_quitus_avant_la_pose_avertissent(self):
        v = Vente(self)

        def dits(type_acte):
            r = api(v.user).get(DOSSIER.format(v.chantier.pk))
            self.assertEqual(r.status_code, 200, getattr(r, 'data', r))
            acte = next(a for a in r.data['actes'] if a['type'] == type_acte)
            return [a for a in acte['avertissements'] if 'pas encore «' in a]

        for etape, pv, quitus in (
                ('en_cours', 1, 1), ('installe', 0, 1), ('pose', 0, 1),
                ('receptionne', 0, 0)):
            Installation.objects.filter(pk=v.chantier.pk).update(statut=etape)
            with self.subTest(etape):
                self.assertEqual(dits(T.RECEPTION), [ETAPE_PV] * pv)
                self.assertEqual(len(dits(T.CLOTURE)), quitus)
        Installation.objects.filter(pk=v.chantier.pk).update(statut='en_cours')
        figer(v.acte(T.RECEPTION), T.EMIS)
        self.assertEqual(dits(T.RECEPTION), [ETAPE_PV])


# ── Un acte émis que les paiements d'aujourd'hui démentent (D-ACTR-13) ──────

PAIEMENTS = ("Les paiements ont changé depuis l'émission : cet acte compte {} "
             "réglés, l'ERP en enregistre aujourd'hui {}. Régénérez-le avant "
             "de le faire signer.")
RESTE = ("Le reste à régler a changé depuis l'émission : cet acte dit {}, "
         "l'ERP en compte aujourd'hui {}. Régénérez-le avant de le faire "
         "signer.")


class SignatureVenteDuJourPurTests(SimpleTestCase):

    def _vente(self, paye, avoirs='0'):
        return vente_pure(prix='110400', paiements=[('2026-12-02', paye)],
                          avoirs=avoirs)

    def _dits(self, avant, apres, type_acte=T.RECEPTION, variante='', **fige):
        acte = acte_fige(type_acte, variante, vente=avant, **fige)
        return K.avertissements(acte, lecture=lecture_de(acte, apres))

    def test_paiement_en_baisse(self):
        for type_acte, variante in ((T.LIVRAISON, T.TRANCHE_REGLEE),
                                    (T.LIVRAISON, T.RESTE_A_REGLER),
                                    (T.RECEPTION, '')):
            with self.subTest(type_acte, variante=variante):
                dits = self._dits(self._vente('99360'), self._vente('33120'),
                                  type_acte, variante)
                self.assertEqual(dits, [PAIEMENTS.format(
                    K.C.montant('99360'), K.C.montant('33120'))])
        self.assertIn('99 360,00', dits[0].replace('\u202f', ' ')
                      .replace('\xa0', ' '))

    def test_reste_du_en_hausse_sans_paiement_perdu(self):
        self.assertEqual(
            self._dits(self._vente('99360', avoirs='1200'),
                       self._vente('99360')),
            [RESTE.format(K.C.montant('9840'), K.C.montant('11040'))])

    def test_paiement_arrive_depuis_l_emission_ne_dit_rien(self):
        for apres in ('99360', '110400', '120000'):
            for type_acte, variante in ((T.LIVRAISON, T.RESTE_A_REGLER),
                                        (T.RECEPTION, '')):
                with self.subTest(apres, type_acte=type_acte):
                    self.assertEqual(self._dits(
                        self._vente('33120'), self._vente(apres),
                        type_acte, variante), [])

    def test_hors_champ(self):
        """Contrat, quitus, version sans montant, contenu absent, chantier
        sans vente."""
        avant, apres = self._vente('99360'), self._vente('33120')
        self.assertEqual(self._dits(avant, apres, T.CONTRAT), [])
        self.assertEqual(self._dits(avant, apres, T.CLOTURE), [])
        self.assertEqual(self._dits(avant, apres, sans_montant=True), [])
        self.assertEqual(self._dits(avant, None), [])
        acte = acte_fige(T.RECEPTION, vente=avant)
        acte.contenu = None
        self.assertEqual(
            K.avertissements(acte, lecture=lecture_de(acte, apres)), [])


class SignatureVenteDuJourTests(TestCase):

    def setUp(self):
        self.v = Vente(self)

    def _resume(self, acte):
        r = api(self.v.user).get(DOSSIER.format(self.v.chantier.pk))
        self.assertEqual(r.status_code, 200, getattr(r, 'data', r))
        return next(a for a in r.data['actes'] if a['id'] == acte.pk)

    def _dits(self, acte):
        return [a for a in self._resume(acte)['avertissements']
                if "a changé depuis l'émission" in a
                or "ont changé depuis l'émission" in a]

    def test_paiement_rejete_apres_emission_avertit_sans_bloquer(self):
        from apps.ventes.domain.recouvrement import rejeter_paiement
        self.v.payer('16560.00')
        materiel = self.v.payer('33120.00')
        acte = figer(self.v.acte(T.LIVRAISON, T.TRANCHE_REGLEE), T.EMIS)
        self.assertEqual(self._dits(acte), [])
        with self.captureOnCommitCallbacks(execute=True):
            rejeter_paiement(paiement=materiel.paiements.get(),
                             motif='Chèque impayé', user=self.v.user)
        self.assertEqual(self._dits(acte), [PAIEMENTS.format(
            K.C.montant('49680'), K.C.montant('16560'))])
        self.assertTrue(self._resume(acte)['peut_signer'])
        r = api(self.v.user).post(ACTE.format(acte.pk) + 'signer/', {
            'signature_client': SIG, 'signataire_nom': 'Youssef EXEMPLE',
            'version': acte.version},
            format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['statut'], T.SIGNE)

    def test_solde_paye_apres_emission_ne_dit_rien(self):
        self.v.payer('49680.00')
        acte = figer(self.v.acte(T.RECEPTION), T.EMIS)
        self.v.payer('5520.00')
        self.assertEqual(self._dits(acte), [])

    def test_avoir_annule_fait_remonter_le_reste_du(self):
        facture = self.v.payer('55200.00')
        facture.paiements.update(montant=Decimal('49680.00'))
        avoir = Avoir.objects.create(
            company=self.v.company, facture=facture, client=self.v.client,
            reference=f'AV-{facture.reference}',
            type=Avoir.Type.GESTE_COMMERCIAL, statut=Avoir.Statut.EMISE,
            montant_ht=Decimal('1000.00'), montant_tva=Decimal('200.00'),
            montant_ttc=Decimal('1200.00'))
        acte = figer(self.v.acte(T.RECEPTION), T.EMIS)
        self.assertEqual(self._dits(acte), [])
        Avoir.objects.filter(pk=avoir.pk).update(statut=Avoir.Statut.ANNULEE)
        self.assertEqual(self._dits(acte), [RESTE.format(
            K.C.montant('4320'), K.C.montant('5520'))])


# ── Garanties : durée tapée, détail arabe ───────────────────────────────────

class DureeDeGarantieTapeeTests(SimpleTestCase):
    """Sur l'acte de clôture, la durée imprimée et la date de fin disent la
    même chose."""

    LIBELLE = "10 ans + 5 ans d'extension"

    def _onduleur(self, mois, langue, fin=None):
        e = Ecran(T.CLOTURE, reception_signee=date(2026, 12, 5))
        ligne = next(g for g in e.lire()['garanties']
                     if g['cle'] == 'onduleur')
        e.enregistrer({'garanties': [
            {**ligne, 'duree_mois': mois, 'duree_libelle': self.LIBELLE,
             'fin': fin}]})
        contenu = e.lire(langue)
        return contenu, next(g for g in contenu['garanties']
                             if g['cle'] == 'onduleur')

    def _imprime(self, contenu):
        """Le texte de l'acte, sans balises (l'arabe isole les chiffres)."""
        return unescape(re.sub(r'<[^>]+>', '', html_de(contenu)))

    def test_duree_tapee_prime_sur_le_libelle_produit(self):
        """Défaut attrapé : 60 mois tapés, l'acte imprimait « 10 ans + 5 ans
        d'extension » avec une fin à cinq ans."""
        for langue in T.LANGUES:
            with self.subTest(langue=langue):
                contenu, ligne = self._onduleur(60, langue)
                self.assertEqual((ligne['duree_libelle'], ligne['duree_mois'],
                                  ligne['fin']), ('', 60, '2031-12-05'))
                texte = self._imprime(contenu)
                self.assertNotIn('extension', texte)
                self.assertIn(K.C.duree_mois(60, langue), texte)

    def test_sans_mois_le_libelle_reste(self):
        for langue in T.LANGUES:
            with self.subTest(langue=langue):
                contenu, ligne = self._onduleur(None, langue)
                self.assertEqual((ligne['duree_libelle'], ligne['fin']),
                                 (self.LIBELLE, None))
                self.assertIn(self.LIBELLE, self._imprime(contenu))

    def test_mois_vides_la_fin_part_avec_eux(self):
        """L'écran renvoie la ligne entière, avec la fin de l'ancienne
        durée."""
        for langue in T.LANGUES:
            with self.subTest(langue=langue):
                contenu, ligne = self._onduleur(None, langue, '2036-12-05')
                self.assertIsNone(ligne['fin'])
                autres = [g['fin'] for g in contenu['garanties']
                          if g['duree_mois']]
                self.assertTrue(all(autres), autres)


class GarantiesVenteArabeTests(SimpleTestCase):
    """L'acte arabe imprime le détail que la vente fournit, comme le
    français."""

    def _lecture(self, chantier, detail='80 % garanti'):
        from apps.ventes.quote_engine.i18n_labels import libelle
        traduit = {'80 % garanti': libelle(
            'res_gar_pct_garanti', 'ar').format(pct='80 %')}

        class Lecture(LecturePure):
            def garanties_vente(self, langue):
                return [
                    {'designation': 'Performance' if langue == 'fr'
                     else 'الأداء', 'duree': '25 ans',
                     'detail': detail if langue == 'fr'
                     else traduit.get(detail, '')},
                    {'designation': 'Coffret', 'duree': '2 ans',
                     'detail': detail}]
        return Lecture(chantier, vente_pure())

    def test_pourcentage_de_performance_garde_en_arabe(self):
        acte = acte_pur(T.CONTRAT)
        lecture = self._lecture(acte.chantier)
        lignes = {g['cle']: g['detail']
                  for g in K._garanties_vente(lecture, 'ar')}
        defaut = K._DETAILS_AR['panneaux_performance']
        self.assertRegex(lignes['panneaux_performance'],
                         r'^' + defaut.rstrip('.') + r' \(.*80 %.*\)\.$')
        # Une ligne que l'ERP ne connaît pas reste sans détail, comme en
        # français.
        self.assertEqual(lignes['coffret'], '')
        for langue in T.LANGUES:
            with self.subTest(langue=langue):
                contenu = K.construire_contenu(acte, langue, lecture)
                ligne = next(g for g in contenu['garanties']
                             if g['cle'] == 'panneaux_performance')
                self.assertIn('80 %', ligne['detail'])

    def test_sans_detail_le_texte_par_defaut_seul(self):
        lecture = self._lecture(acte_pur(T.CONTRAT).chantier, '')
        ligne = next(g for g in K._garanties_vente(lecture, 'ar')
                     if g['cle'] == 'panneaux_performance')
        self.assertEqual(ligne['detail'],
                         K._DETAILS_AR['panneaux_performance'])


# ── Raison sociale « à confirmer » (client société) ─────────────────────────

RAISON_SOCIALE_A_CONFIRMER = (
    "La raison sociale du client est à confirmer : l'acte nommerait « Karim "
    'Alaoui » comme société. Corrigez la fiche client avant d\'émettre.')


class RaisonSocialePureTests(SimpleTestCase):

    def test_avertissement_seulement_societe_a_confirmer(self):
        for type_client, drapeau, attendu in (
                ('entreprise', True, True), ('entreprise', False, False),
                ('entreprise', None, False), ('particulier', True, False)):
            for type_acte, variante in CINQ_ACTES:
                with self.subTest(type_client=type_client, drapeau=drapeau,
                                  acte=type_acte):
                    chantier = chantier_pur()
                    chantier.client.type_client = type_client
                    chantier.client.nom = 'Karim Alaoui'
                    chantier.client.contact_nom = 'Karim Alaoui'
                    if drapeau is not None:
                        chantier.client.raison_sociale_a_confirmer = drapeau
                    acte = acte_pur(type_acte, variante, chantier=chantier)
                    self.assertEqual(
                        RAISON_SOCIALE_A_CONFIRMER in K.avertissements(
                            acte, lecture=lecture_de(acte, vente_pure())),
                        attendu)


class RaisonSocialeTests(TestCase):

    def test_raison_sociale_a_confirmer_avertit_avant_emission(self):
        v = Vente(self, entreprise=True)
        client = v.client
        client.nom = client.contact_nom = 'Karim Alaoui'
        client.raison_sociale_a_confirmer = True
        client.save()

        def dossier():
            r = api(v.user).get(DOSSIER.format(v.chantier.pk))
            self.assertEqual(r.status_code, 200, getattr(r, 'data', r))
            self.assertTrue(r.data['actes'])
            return [a['avertissements'] for a in r.data['actes']]
        for phrases in dossier():
            self.assertIn(RAISON_SOCIALE_A_CONFIRMER, phrases)
        client.raison_sociale_a_confirmer = False
        client.save()
        for phrases in dossier():
            self.assertNotIn(RAISON_SOCIALE_A_CONFIRMER, phrases)
