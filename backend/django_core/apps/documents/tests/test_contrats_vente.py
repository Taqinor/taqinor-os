"""Le dossier contractuel suit la vente (D-ACTR-1).

Un acte émis, non signé, que la vente d'aujourd'hui dément redevient un
brouillon : V2 acceptée, ré-acceptation après correction, échéancier réécrit.
Un acompte tapé d'un autre montant que le convenu n'est pas un changement
(D-ACTR-14). Un acte signé ne change jamais : il demande un avenant.

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.documents.tests.test_contrats_vente"
"""
from contextlib import nullcontext
from decimal import Decimal
from types import SimpleNamespace
from unittest import mock

from django.test import SimpleTestCase, TestCase
from django.utils import timezone

from apps.documents import receivers as R
from apps.documents.contrats import contenu as K
from apps.documents.contrats import ecarts_vente as E
from apps.documents.contrats import liens as L
from apps.documents.contrats import selectors as Sel
from apps.documents.contrats import services as S
from apps.documents.contrats import types as T
from apps.documents.tests.test_contrats_api import DOSSIER, api, figer
from apps.documents.tests.test_contrats_dossier import (
    CINQ_ACTES, LecturePure, Vente, acte_pur, chantier_pur, vente_pure,
)
from apps.installations.models import Installation
from apps.ventes.models import Devis, LigneDevis
from core.events import devis_accepted, echeancier_vente_modifie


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
                    lambda a, user=None: gestes.append(('brouillon', a.pk))), \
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

    def test_echeancier_reecrit_prepare_le_dossier_apres_le_commit(self):
        devis, user = SimpleNamespace(pk=3), SimpleNamespace(pk=5)
        with mock.patch.object(R, 'preparer_dossier_du_devis') as preparer:
            apres = self._envoyer(R._rouvrir_actes_on_echeancier_vente_modifie,
                                  devis=devis, user=user)
            preparer.assert_not_called()
            for geste in apres:
                geste()
        preparer.assert_called_once_with(devis, user)

    def test_abonnes_poses_une_fois(self):
        for signal, uid in (
                (echeancier_vente_modifie,
                 'documents_rouvrir_actes_on_echeancier_vente_modifie'),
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
        self.assertEqual(self._dossier()['prix_ttc'], '49680.00')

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

    def test_v2_acceptee_contrat_signe_demande_un_avenant(self):
        contrat = figer(self.v.acte(T.CONTRAT), T.SIGNE)
        livraison = figer(self.v.acte(T.LIVRAISON, T.RESTE_A_REGLER), T.SIGNE)
        avant = self._dossier()
        self._v2(remise='10')
        dossier = self._dossier()
        phrase = PHRASE_PRIX.format(K.C.montant('55200'),
                                    K.C.montant('49680'))
        for acte in (contrat, livraison):
            self._intact(acte)
            self.assertEqual(self._resume(acte, avant)['avertissements'], [])
            self.assertEqual(self._resume(acte, dossier)['avertissements'],
                             [phrase])
        self.assertEqual(dossier['prochaine_action'], {
            'acte_id': contrat.pk, 'type': T.CONTRAT, 'libelle': AVENANT})

    def test_contrat_signe_echeancier_change_dit_l_echeancier(self):
        contrat = figer(self.v.acte(T.CONTRAT), T.SIGNE)
        self._v2(parts=(50, 40, 10))
        dossier = self._dossier()
        self.assertEqual(self._resume(contrat, dossier)['avertissements'],
                         [PHRASE_ECHEANCIER])
        self.assertEqual(dossier['prochaine_action']['libelle'], AVENANT)

    def test_contrat_signe_autre_devis_dit_le_devis(self):
        contrat = figer(self.v.acte(T.CONTRAT), T.SIGNE)
        v2 = self._v2()
        self.assertEqual(
            self._resume(contrat, self._dossier())['avertissements'],
            [PHRASE_DEVIS.format(self.v.devis.reference, v2.reference)])

    def test_autre_societe_intacte(self):
        voisine = Vente(self)
        contrat = figer(voisine.acte(T.CONTRAT), T.EMIS)
        self._v2(remise='10')
        acte = voisine.acte(T.CONTRAT)
        self.assertEqual((acte.statut, acte.version, acte.contenu),
                         (T.EMIS, contrat.version, contrat.contenu))
