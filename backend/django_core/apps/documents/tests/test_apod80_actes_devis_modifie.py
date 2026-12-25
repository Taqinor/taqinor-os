"""APOD80 — un devis accepté modifié ne laisse plus un acte émis signable à
l'ancien prix : il redevient un brouillon, son lien public ne vaut plus. Un
acte signé ne bouge jamais.

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.documents.tests.test_apod80_actes_devis_modifie"
"""
from contextlib import nullcontext
from decimal import Decimal
from types import SimpleNamespace
from unittest import mock

from django.test import SimpleTestCase, TestCase

from apps.documents import receivers as R
from apps.documents.contrats import ecarts_vente as E
from apps.documents.contrats import liens as L
from apps.documents.contrats import types as T
from apps.documents.tests.test_contrats_api import figer
from apps.documents.tests.test_contrats_dossier import Vente, vente_pure
from apps.documents.tests.test_contrats_vente import acte_fige, lecture_de
from apps.installations.models import Installation
from core.events import devis_modifie_apres_acceptation


class AbonnePurTests(SimpleTestCase):

    def test_le_dossier_est_repris_apres_le_commit_seulement(self):
        devis, user, apres = SimpleNamespace(pk=3), SimpleNamespace(pk=5), []
        with mock.patch('core.events._transaction.atomic', nullcontext), \
                mock.patch.object(R.transaction, 'on_commit', apres.append), \
                mock.patch.object(R, 'preparer_dossier_du_devis') as preparer:
            devis_modifie_apres_acceptation.send(
                sender=None, devis=devis, user=user)
            preparer.assert_not_called()
            for geste in apres:
                geste()
        preparer.assert_called_once_with(devis, user)


class LignesPuresTests(SimpleTestCase):
    """À prix égal, le matériel compte aussi — sur un acte ÉMIS seulement."""

    def _ecarts(self, acte, change):
        lecture = lecture_de(acte, vente_pure())
        lignes = [dict(c) for c in lecture.composants()]
        change(lignes)
        lecture.composants = lambda: lignes
        return E.ecarts_de_vente(acte, lecture)

    CHANGEMENTS = {
        'quantité': lambda ls: ls[0].update(quantite='12'),
        'désignation': lambda ls: ls[1].update(designation='Autre onduleur'),
        'ligne retirée': lambda ls: ls.pop(),
        'ligne ajoutée': lambda ls: ls.append(
            {'designation': 'Batterie', 'quantite': '1'}),
    }

    def test_acte_emis_autre_materiel(self):
        for nom, change in self.CHANGEMENTS.items():
            with self.subTest(nom):
                self.assertEqual(self._ecarts(acte_fige(), change),
                                 {'systeme'})

    def test_acte_signe_ne_demande_aucun_avenant(self):
        for nom, change in self.CHANGEMENTS.items():
            with self.subTest(nom):
                self.assertEqual(
                    self._ecarts(acte_fige(statut=T.SIGNE), change), set())

    def test_marque_ou_ordre_seuls_ne_rouvrent_rien(self):
        for change in (lambda ls: ls[0].update(marque='Autre'),
                       lambda ls: ls.reverse(), lambda ls: None):
            self.assertEqual(self._ecarts(acte_fige(), change), set())

    def test_contenu_fige_sans_systeme_ne_se_compare_pas(self):
        for systeme in (None, {}):
            acte = acte_fige()
            acte.contenu['systeme'] = systeme
            self.assertEqual(self._ecarts(acte, lambda ls: ls.pop()), set())


class ActeEmisApresPasseOutreTests(TestCase):
    """Le chemin réel (base requise)."""

    def setUp(self):
        self.v = Vente(self)
        self.v.devis.refresh_from_db()

    def _modifier(self, **champs):
        """Le geste encadré, comme les vues du devis."""
        from apps.ventes.domain.modifiabilite import (
            debut_de_geste_devis, fin_de_geste_devis)
        devis = self.v.devis
        with self.captureOnCommitCallbacks(execute=True):
            avant = debut_de_geste_devis(devis, self.v.user)
            type(devis).objects.filter(pk=devis.pk).update(**champs)
            fin_de_geste_devis(devis, self.v.user, avant=avant,
                               objet='en-tête')

    def test_acte_emis_redevient_brouillon_et_son_lien_meurt(self):
        contrat = figer(self.v.acte(T.CONTRAT), T.EMIS)
        version = contrat.version
        self._modifier(remise_globale=Decimal('10'))
        contrat = self.v.actes().get(pk=contrat.pk)
        self.assertEqual((contrat.statut, contrat.version, contrat.contenu),
                         (T.BROUILLON, version + 1, None))
        self.assertFalse(L.envoyable(contrat))

    def test_acte_signe_ne_change_jamais(self):
        contrat = figer(self.v.acte(T.CONTRAT), T.SIGNE)
        self._modifier(remise_globale=Decimal('10'))
        relu = self.v.actes().get(pk=contrat.pk)
        self.assertEqual((relu.statut, relu.version, relu.contenu),
                         (T.SIGNE, contrat.version, contrat.contenu))

    def test_changement_sans_effet_sur_l_acte_ne_rouvre_rien(self):
        contrat = figer(self.v.acte(T.CONTRAT), T.EMIS)
        self._modifier(note='Une note interne au devis')
        self.assertEqual(self.v.actes().get(pk=contrat.pk).statut, T.EMIS)

    def test_nomenclature_regelee_au_meme_prix_rouvre(self):
        contrat = figer(self.v.acte(T.CONTRAT), T.EMIS)
        bom = list(self.v.chantier.bom)
        bom[0] = dict(bom[0], designation='Autre onduleur 6 kW')
        Installation.objects.filter(pk=self.v.chantier.pk).update(bom=bom)
        R.preparer_dossier_du_devis(self.v.devis, self.v.user)
        self.assertEqual(self.v.actes().get(pk=contrat.pk).statut, T.BROUILLON)
