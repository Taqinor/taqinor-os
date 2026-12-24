"""Lot 69 — la puissance d'un pan DÉJÀ POSÉ est celle enregistrée avec sa pose.

Dossier « type 853 » : sept modules 715 W désignés, cinq posés à 720 W sans
module désigné (8,605 kWc enregistrés). Résultats, documents et lecture du
devis disent tous 8,605 ; après le geste de repose (les cinq passent au 715 W)
tous disent 8,58. Un devis envoyé ne bouge pas.
"""
from __future__ import annotations

from apps.calepinage.services.chaines import bloc_pose
from apps.calepinage.services.electrique import (
    conception_du_calepinage, enregistrer_entree, resultat_calepinage,
)
from apps.calepinage.services.mesures import mesures_du_document
from apps.crm.models import Client
from apps.ventes.models import Devis
from apps.ventes.selectors_calepinage import kwc_lu_du_layout

from .test_acal_sld_conception_reelle import BaseConceptionReelle


class PuissancePoseeTest(BaseConceptionReelle):

    def setUp(self):
        super().setUp()
        self.m715 = self._produit(
            nom='Module 715', type_fiche='module', vmp_v=41.6, voc_v=49.5,
            isc_a=18.6, imp_a=17.6, pmax_wc=715.0)
        self.ref = 'produit-%d' % self.m715.pk

    def _zone(self, ident, nombre, watt, designe):
        geo = {'count': nombre, 'kwc': nombre * watt / 1000,
               'azimuthDeg': 180, 'tiltDeg': 15,
               'panels': [{'cx': rang, 'cy': 0} for rang in range(nombre)]}
        if designe:
            geo['moduleId'] = self.ref
        return {'id': ident, 'label': ident, 'neededPanels': nombre,
                'facingAzimuthDeg': 180.0, 'pitchDeg': 15.0, 'geometry': geo}

    def _document(self, zones, entree):
        document = {
            'version': 2, 'pin': {'lat': 33.57, 'lng': -7.58}, 'zones': zones,
            'modules': [{'id': self.ref, 'produitId': self.m715.pk,
                         'libelle': 'Module 715', 'longueurMm': 2384,
                         'largeurMm': 1303, 'pmaxWc': 715,
                         'source': 'fiche'}],
            'panelWatt': 715,
        }
        self.calepinage.roof_layout = document
        self.calepinage.save()
        saisie = {'onduleur_produit': self.onduleur.pk,
                  'temperature_min_c': -5.0, 'temperature_max_c': 70.0,
                  'phases': 3}
        if entree is not None:
            saisie['module_produit'] = entree.pk
        enregistrer_entree(self.calepinage, saisie)
        self.calepinage.refresh_from_db()
        return document

    def _lectures(self, document):
        servi = resultat_calepinage(self.calepinage)
        conception = conception_du_calepinage(self.calepinage)[0]
        documents = mesures_du_document(document, servi)
        return {
            'resultats': bloc_pose(conception)['kwc'],
            'resultat servi': servi['pose']['kwc'],
            'documents': documents['kwc'],
            'documents sans résultat': mesures_du_document(document)['kwc'],
            'devis': round(kwc_lu_du_layout(document), 3),
        }, [ligne['kwc'] for ligne in documents['pans']]

    def test_853_un_seul_chiffre_puis_le_geste(self):
        for nom, entree in (('entrée 715', self.m715), ('entrée 710',
                                                        self.module)):
            with self.subTest(nom):
                document = self._document(
                    [self._zone('a', 7, 715, True),
                     self._zone('b', 5, 720, False)], entree)
                lus, pans = self._lectures(document)
                self.assertEqual(lus, dict.fromkeys(lus, 8.605))
                self.assertEqual(pans, [5.005, 3.6])

                document = self._document(
                    [self._zone('a', 7, 715, True),
                     self._zone('b', 5, 715, True)], entree)
                lus, pans = self._lectures(document)
                self.assertEqual(lus, dict.fromkeys(lus, 8.58))
                self.assertEqual(pans, [5.005, 3.575])

    def test_une_pose_rangee_d_avant_ne_l_emporte_pas(self):
        document = self._document(
            [self._zone('a', 7, 715, True), self._zone('b', 5, 720, False)],
            self.m715)
        rangee = {'pose': {'total_modules': 12, 'kwc': 8.58, 'pans': [
            {'modules': 7, 'kwc': 5.005}, {'modules': 5, 'kwc': 3.575}]}}
        self.assertEqual(mesures_du_document(document, rangee)['kwc'], 8.605)

    def test_le_devis_envoye_ne_bouge_pas(self):
        document = self._document(
            [self._zone('a', 7, 715, True), self._zone('b', 5, 720, False)],
            self.m715)
        devis = Devis.objects.create(
            company=self.company, reference='DEV-POSE-853', lead=self.lead,
            client=Client.objects.create(company=self.company, nom='C853'),
            statut=Devis.Statut.ENVOYE, created_by=self.user,
            etude_params={'puissance_kwc': 8.58})
        self.calepinage.devis = devis
        self.calepinage.save()
        avant = Devis.objects.filter(pk=devis.pk).values().get()
        self._lectures(document)
        self.assertEqual(Devis.objects.filter(pk=devis.pk).values().get(),
                         avant)
