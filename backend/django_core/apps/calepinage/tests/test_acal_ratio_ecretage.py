"""ACAL141 — le ratio DC/AC publie l'écrêtage de la simulation FRAÎCHE.

Constat C-ACAL-083 : ``ratio_dc_ac.ecretage_pct`` relisait une colonne
``p_dc_kw`` de la série persistée — qu'AUCUNE étape n'écrit : il valait
``null`` sur tout calepinage réellement simulé.

Désormais il est lu sur l'étape « ecretage » de la cascade SERVIE (fraîche),
calculée heure par heure dans la chaîne (phase ONDULEUR sur la somme DC,
ACAL53). Périmé ou jamais simulé ⇒ ``null`` avec le motif inchangé.

Chaîne RÉELLE : onduleur et écrêtage appliqués par la simulation (client
rejoué) ; aucune colonne écrite à la main.

Run :
    python manage.py test apps.calepinage.tests.test_acal_ratio_ecretage -v2
"""
from __future__ import annotations

import copy

from django.test import SimpleTestCase

from apps.calepinage.services.electrique import (
    METHODE_ECRETAGE_SERIE, MOTIF_ECRETAGE_SANS_SERIE, resultat_calepinage,
)
from apps.calepinage.services.simulation import simuler_calepinage

from .test_acal_multi_pans import _ClientParOrientation
from .test_calx5_simulation import LAYOUT, MATERIEL, REGLAGES, _Calepinage
from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS


def _materiel(ac_kw):
    materiel = copy.deepcopy(MATERIEL)
    materiel['onduleur']['ac_kw'] = ac_kw
    return materiel


def _simule(materiel):
    pivot = _Calepinage(layout=copy.deepcopy(LAYOUT))
    simuler_calepinage(pivot, client=_ClientParOrientation(1000.0),
                       materiel=materiel, reglages=REGLAGES,
                       enregistrer=True)
    return pivot


class RatioEcretageTest(SimpleTestCase):

    def test_ecretage_lu_dans_la_cascade_fraiche(self):
        materiel = _materiel(5.0)
        pivot = _simule(materiel)
        etape = next(e for e in pivot.resultat['cascade']['etapes']
                     if e['etape'] == 'ecretage')
        self.assertEqual(etape['motif_omission'], '')

        servi = resultat_calepinage(pivot, materiel=materiel,
                                    reglages=REGLAGES)

        self.assertFalse(servi['simulation_perimee'])
        self.assertEqual(servi['ratio_dc_ac']['ecretage_pct'],
                         etape['entree']['ecretage_pct'])
        self.assertGreater(servi['ratio_dc_ac']['ecretage_pct'], 0.0)
        self.assertEqual(servi['ratio_dc_ac']['ecretage_methode'],
                         METHODE_ECRETAGE_SERIE)

    def test_acal752_p_dc_kw_persiste_au_moins_p_ac_kw(self):
        materiel = _materiel(5.0)
        materiel['onduleur']['rendement_euro_pct'] = 96.0  # l'étape s'applique
        pivot = _simule(materiel)
        bloc = pivot.resultat['serie_horaire']
        self.assertIn('p_dc_kw', bloc['colonnes'])
        produites = [p for p in bloc['points'] if p['p_ac_kw']]
        self.assertTrue(produites)
        for point in produites:
            self.assertGreaterEqual(point['p_dc_kw'], point['p_ac_kw'])

    def test_perime_rend_null_et_le_motif(self):
        materiel = _materiel(5.0)
        pivot = _simule(materiel)
        pivot.roof_layout = copy.deepcopy(pivot.roof_layout)
        pivot.roof_layout['zones'][0]['geometry']['count'] = 9

        servi = resultat_calepinage(pivot, materiel=materiel,
                                    reglages=REGLAGES)

        self.assertTrue(servi['simulation_perimee'])
        self.assertIsNone(servi['ratio_dc_ac']['ecretage_pct'])
        self.assertEqual(servi['ratio_dc_ac']['ecretage_methode'],
                         MOTIF_ECRETAGE_SANS_SERIE)

    def test_jamais_simule_rend_null_et_le_motif(self):
        materiel = _materiel(5.0)
        servi = resultat_calepinage(_Calepinage(), materiel=materiel,
                                    reglages=REGLAGES)
        self.assertIsNone(servi['ratio_dc_ac']['ecretage_pct'])
        self.assertEqual(servi['ratio_dc_ac']['ecretage_methode'],
                         MOTIF_ECRETAGE_SANS_SERIE)


class EcretageOnduleurImposeTest(SimpleTestCase):
    """Fondateur 04/12/2026 (D1) — l'écrêtage d'un onduleur IMPOSÉ (celui
    des lignes du devis), par une simulation À BLANC, et sa mise à l'échelle
    d'un champ agrandi (``services.ecretage_devis``)."""

    def _impose(self, ac_kw):
        from unittest import mock

        from apps.calepinage.services import ecretage_devis
        from apps.calepinage.services.balayage import simuler_a_blanc

        pivot = _Calepinage(layout=copy.deepcopy(LAYOUT))

        def simuler(cal, *, variante, client, **kwargs):
            # La porte de production (``balayage.simuler_a_blanc``), client et réglages de test.
            return simuler_a_blanc(cal, variante=variante, client=_ClientParOrientation(1000.0),
                                   reglages=REGLAGES, **kwargs)

        with mock.patch.object(ecretage_devis, '_materiel_onduleur_impose',
                               return_value=(_materiel(ac_kw), 9.0)):
            sortie = ecretage_devis.ecretage_onduleur_impose(
                pivot, produit_id=1, ac_kw_total=ac_kw, simuler=simuler)
        self.assertIsNone(pivot.resultat)  # à blanc : rien d'écrit
        return sortie

    def test_lit_l_etape_de_la_simulation_a_blanc(self):
        sortie = self._impose(5.0)
        self.assertGreater(sortie['pct'], 0.0)
        self.assertGreater(sortie['kwh_an'], 0.0)
        self.assertEqual(sortie['kwc'], 9.0)
        self.assertTrue(sortie['histogramme']['classes'])
        self.assertLess(self._impose(8.0)['pct'], sortie['pct'])

    def test_mise_a_l_echelle_de_l_histogramme(self):
        from apps.calepinage.services.ecretage_devis import ecretage_mis_a_l_echelle

        sortie = self._impose(5.0)
        meme = ecretage_mis_a_l_echelle(sortie['histogramme'], 1.0)
        # Approximation par milieu de classe : proche du calcul heure par heure.
        self.assertAlmostEqual(meme['pct'], sortie['pct'], delta=1.0)
        plus = ecretage_mis_a_l_echelle(sortie['histogramme'], 1.3)
        self.assertGreater(plus['pct'], meme['pct'])
        superieur = ecretage_mis_a_l_echelle(sortie['histogramme'], 1.0, borne_kw=8.0)
        self.assertLess(superieur['kwh_an'], meme['kwh_an'])
        self.assertIsNone(ecretage_mis_a_l_echelle({}, 1.0))


#: ACAL1538 — un seuil BAS réglé par la société (cas de la vérification lot14-f : 1,00).
REGLAGES_SEUIL_BAS = {'seuil_bas_dc_ac': {'valeur': 1.0, 'source': 'réglages de la société'}}


class RatioUnSeulVerdictTest(SimpleTestCase):
    """ACAL1538 — la carte de comparaison, « Prêt à envoyer ? » et l'étape Électrique jugent le
    ratio par LA règle unique (``ratio_devis.juger_ratio``) : à 0,71 sous un seuil bas société de
    1,00, la carte disait « Conforme » quand le reste de l'écran le refusait."""

    def _carte(self, valeur):
        from types import SimpleNamespace
        from unittest import mock

        from apps.calepinage.services import chaines, configurations_onduleur, electrique

        conception = SimpleNamespace(fiche_incomplete=False, chaines=[], entree=None)
        calcul = SimpleNamespace(nombre=1, ac_kw_unitaire=10.0, puissance_ac_kw=10.0,
                                 puissance_dc_kwc=valeur * 10.0, ratio_dc_ac=SimpleNamespace(valeur=valeur))
        evaluation = {'verdict': 'conforme', 'bloquants': [], 'alertes': [], 'manquantes': []}
        with mock.patch.object(electrique, 'evaluation_electrique', return_value=evaluation), \
                mock.patch.object(electrique, 'conception_du_calepinage', return_value=(conception, {}, {}, None)), \
                mock.patch.object(electrique, '_parametres_electriques', return_value={}), \
                mock.patch.object(chaines, 'evaluer_onduleurs', return_value=calcul):
            return configurations_onduleur._configuration(
                SimpleNamespace(company=None), SimpleNamespace(pk=1, nom='Onduleur', marque=''),
                {}, 'retenue', REGLAGES_SEUIL_BAS)

    def test_carte_sous_le_seuil_bas_societe_n_est_pas_conforme(self):
        ligne = self._carte(0.71)
        self.assertEqual(ligne['verdict'], 'alerte')
        self.assertEqual(len(ligne['alertes']), 1)
        self.assertIn('sous le seuil bas', ligne['alertes'][0])

    def test_carte_dans_la_regle_reste_conforme_et_au_dessus_alerte(self):
        from apps.calepinage.services.equipements import borne_dc_ac_devis

        borne = borne_dc_ac_devis()  # la règle du devis, lue à sa source
        ligne = self._carte(1.0)
        self.assertEqual((ligne['verdict'], ligne['alertes']), ('conforme', []))
        self.assertEqual(self._carte(round(borne + 0.07, 2))['verdict'], 'alerte')

    def test_pret_a_envoyer_nomme_la_societe_quand_le_seuil_bas_juge(self):
        # La bulle disait « Source du seuil : règle du devis » pour un 0,71 refusé par le seuil bas société.
        from apps.calepinage.services.pret_a_envoyer import _ratio_de_la_conception
        from apps.calepinage.services.ratio_devis import SOURCE_BORNE_DEVIS, SOURCE_BORNE_SOCIETE

        def source(valeur, conforme):
            ratio = {'conforme': conforme, 'valeur': valeur, 'borne': 1.35,
                     'borne_source': SOURCE_BORNE_DEVIS, 'detail': 'phrase du moteur'}
            return _ratio_de_la_conception(({'ratio_dc_ac': ratio}, '', False))['seuil_source']

        self.assertEqual(source(0.71, False), SOURCE_BORNE_SOCIETE)
        self.assertEqual(source(1.42, False), SOURCE_BORNE_DEVIS)
        self.assertEqual(source(1.10, True), SOURCE_BORNE_DEVIS)
