"""P-3 — une ligne du certificat n'écrit que SA garantie ; « Rétablir » remet
le chantier dans l'état d'avant la saisie (``contrats/garantie_chantier``)."""
from contextlib import nullcontext
from types import SimpleNamespace
from unittest import mock

from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from apps.documents.contrats import contenu as K
from apps.documents.contrats import garantie_chantier as GC
from apps.documents.contrats import services as S
from apps.documents.contrats import types as T
from apps.documents.tests.test_contrats_dossier import (
    LecturePure, Vente, acte_pur, vente_pure,
)
from apps.installations import services_garantie
from apps.installations.models import Installation

ACTE = '/api/django/documents/actes/{}/'


def _lignes(pose, onduleur=24):
    return [{'cle': 'onduleur', 'duree_mois': onduleur},
            {'cle': 'installation', 'duree_mois': pose}]


class SansBaseTests(SimpleTestCase):
    """La règle, sur un contrat et un chantier en mémoire."""

    def setUp(self):
        self.chantier = SimpleNamespace(garantie_installation_mois=None)
        self.contrat = SimpleNamespace(
            preuve={'client_id': 5}, surcharges={}, chantier=self.chantier,
            company_id=1, chantier_id=2, save=lambda **k: None)

        def poser(_societe, _chantier, mois):
            return mois != self.chantier.garantie_installation_mois

        def retablir(_societe, _chantier, posee, avant):
            return self.chantier.garantie_installation_mois == posee
        for nom, faux in (('poser_garantie_installation_mois', poser),
                          ('retablir_garantie_installation_mois', retablir)):
            patch = mock.patch.object(services_garantie, nom, side_effect=faux)
            patch.start()
            self.addCleanup(patch.stop)

    @property
    def mois(self):
        return self.chantier.garantie_installation_mois

    def test_une_autre_ligne_ne_touche_pas_la_pose(self):
        GC.poser(self.contrat, _lignes(24, onduleur=60), _lignes(24))
        self.assertIsNone(self.mois)
        self.assertEqual(self.contrat.preuve, {'client_id': 5})

    def test_retablir_apres_deux_saisies_rend_l_etat_d_avant(self):
        for avant in (None, 12):
            with self.subTest(avant=avant):
                self.chantier.garantie_installation_mois = avant
                GC.poser(self.contrat, _lignes(36), _lignes(24))
                GC.poser(self.contrat, _lignes(48), _lignes(36))
                self.assertEqual(self.mois, 48)
                GC.retablir(self.contrat)
                self.assertEqual(self.mois, avant)
                self.assertEqual(self.contrat.preuve, {'client_id': 5})

    def test_une_duree_changee_sur_la_fiche_depuis_reste(self):
        GC.poser(self.contrat, _lignes(36), _lignes(24))
        self.chantier.garantie_installation_mois = 18
        GC.retablir(self.contrat)
        self.assertEqual(self.mois, 18)

    def test_les_lignes_portees_au_contrat_reviennent(self):
        for avant in (None, _lignes(12)):
            with self.subTest(avant=avant):
                depart = {} if avant is None else {'garanties': avant}
                self.contrat.surcharges = dict(depart)
                GC.garder_les_lignes(self.contrat)
                self.contrat.surcharges = {'garanties': _lignes(24, 60)}
                GC.retablir(self.contrat, lignes=True)
                self.assertEqual(self.contrat.surcharges, depart)

    def test_le_contrat_regle_par_lui_meme_n_est_pas_defait(self):
        GC.garder_les_lignes(self.contrat)
        GC.oublier_les_lignes(self.contrat)
        self.contrat.surcharges = {'garanties': _lignes(36)}
        GC.retablir(self.contrat, lignes=True)
        self.assertEqual(self.contrat.surcharges, {'garanties': _lignes(36)})

    def test_l_emission_n_est_pas_une_saisie(self):
        GC.poser(self.contrat, _lignes(24), None)
        self.assertEqual(self.mois, 24)
        self.assertEqual(self.contrat.preuve, {'client_id': 5})


class ModifierSansBaseTests(SimpleTestCase):
    """``services.modifier`` — les lignes que l'écran renvoie, sans base."""

    def _geste(self, type_acte, *corps):
        contrat = acte_pur(T.CONTRAT)
        actes = {T.CONTRAT: contrat,
                 T.CLOTURE: acte_pur(T.CLOTURE, chantier=contrat.chantier)}
        for acte in actes.values():
            acte.chantier_id, acte.company_id, acte.preuve = 2, 1, {}
            acte.save = mock.Mock()
        contenu = K.construire_contenu

        def lecture(chantier):
            return LecturePure(chantier, vente_pure())

        def poser(_societe, _chantier, mois):
            return mois != contrat.chantier.garantie_installation_mois
        with mock.patch.object(S.transaction, 'atomic', nullcontext), \
                mock.patch.object(S, '_verrouiller', lambda a: a), \
                mock.patch.object(S, '_garde_chantier'), \
                mock.patch.object(S, '_contrat_du_chantier', lambda a: contrat), \
                mock.patch.object(S.H, 'noter'), \
                mock.patch.object(K, 'Lecture', lecture), \
                mock.patch.object(services_garantie,
                                  'poser_garantie_installation_mois', poser), \
                mock.patch.object(services_garantie,
                                  'retablir_garantie_installation_mois',
                                  lambda *a: True):
            for pose, autre in corps:
                lignes = None if pose is None else [
                    dict(g, duree_mois=pose) if g['cle'] == 'installation'
                    else dict(g, duree_mois=autre, duree_libelle='')
                    for g in contenu(contrat)['garanties']]
                S.modifier(actes[type_acte], {'garanties': lignes})
        return contrat

    def test_une_autre_ligne_seule_n_ecrit_rien_au_chantier(self):
        for type_acte in (T.CONTRAT, T.CLOTURE):
            with self.subTest(acte=type_acte):
                contrat = self._geste(type_acte, (24, 60))
                self.assertIsNone(contrat.chantier.garantie_installation_mois)
                self.assertIn(60, [g['duree_mois'] for g in contrat.surcharges['garanties']])

    def test_la_ligne_de_pose_va_au_chantier_puis_retablir_la_retire(self):
        for type_acte in (T.CONTRAT, T.CLOTURE):
            with self.subTest(acte=type_acte):
                contrat = self._geste(type_acte, (36, 60))
                self.assertEqual(contrat.chantier.garantie_installation_mois, 36)
                contrat = self._geste(type_acte, (36, 60), (None, None))
                self.assertIsNone(contrat.chantier.garantie_installation_mois)
                self.assertEqual(contrat.surcharges, {})


class ParLaRouteTests(TestCase):
    """Le geste de l'écran : toutes les lignes renvoyées, une seule changée."""

    def setUp(self):
        self.v = Vente(self)
        self.api = APIClient()
        self.api.force_authenticate(self.v.user)

    def _mois(self):
        return Installation.objects.get(
            pk=self.v.chantier.pk).garantie_installation_mois

    def _garanties(self, type_acte):
        r = self.api.get(ACTE.format(self.v.acte(type_acte).pk))
        return r.data['contenu']['garanties']

    def _patch(self, type_acte, garanties):
        r = self.api.patch(ACTE.format(self.v.acte(type_acte).pk),
                           {'surcharges': {'garanties': garanties}}, format='json')
        self.assertEqual(r.status_code, 200, r.data)

    def _saisir(self, type_acte, pose, mois):
        """``mois`` sur la ligne de pose, ou sur la première autre ligne."""
        lignes = self._garanties(type_acte)
        cible = next(g['cle'] for g in lignes
                     if (g['cle'] == 'installation') is pose)
        self._patch(type_acte, [dict(g, duree_mois=mois, duree_libelle='')
                                if g['cle'] == cible else g for g in lignes])

    def test_une_autre_ligne_seule_n_ecrit_rien_au_chantier(self):
        for type_acte in (T.CLOTURE, T.CONTRAT):
            with self.subTest(acte=type_acte):
                self._saisir(type_acte, False, 60)
                self.assertIsNone(self._mois())

    def test_retablir_rend_le_chantier_et_les_durees_d_avant(self):
        for type_acte in (T.CLOTURE, T.CONTRAT):
            for avant in (None, 12):
                with self.subTest(acte=type_acte, avant=avant):
                    Installation.objects.filter(pk=self.v.chantier.pk).update(
                        garantie_installation_mois=avant)
                    depart = self._garanties(type_acte)
                    self._saisir(type_acte, False, 60)
                    self._saisir(type_acte, True, 36)
                    self.assertEqual(self._mois(), 36)
                    self._patch(type_acte, None)
                    self.assertEqual(self._mois(), avant)
                    self.assertEqual(self._garanties(type_acte), depart)
                    self.assertNotIn(
                        'garanties', self.v.acte(T.CONTRAT).surcharges)
