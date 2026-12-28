"""ACAL2147 — la carte « Conception » de la fiche du lead annonce la production du rapport d'étude.

Fichier à part : ``ventes/tests/test_conception_lead.py`` est au mur (C20). Ses fabriques sont EMPRUNTÉES une à une,
jamais héritées : aucun de ses tests n'est rejoué ici.
"""
from unittest import mock

from django.test import TestCase

from apps.calepinage.selectors_devis import contrat_depuis_servi
from apps.ventes.domain.regles_calcul import REGLES_POSE_REELLE_2111 as niveau
from apps.ventes.tests import test_conception_lead as fabriques


class CarteConceptionDuLeadTest(
        fabriques._emprunt(fabriques.PoseReelleTests, 'KWH_KWC', '_servi', '_pose', '_calculer'),
        fabriques._emprunt(fabriques.FigeageDevisAutoTests, *fabriques._FABRIQUES), TestCase):
    """ACAL2147 (D-ACAL-310) — la carte « Conception » de la fiche du lead."""

    def test_acal2147_la_carte_du_lead_annonce_la_production_du_rapport_d_etude(self):
        """``production_annuelle`` de l'option retenue, au kWh : le contrat RÉEL de la pose passe par le vrai
        moteur, simulation complète ou non. Mutant : arrondir un mois ⇒ rouge."""
        company, lead = self._cas('res_facture_dirhams')
        temoin, _l, _s = self._calculer(company, lead, niveau=niveau, calepinage_id=None)
        avant = temoin.valeurs[temoin.option_retenue]
        kwc, nb = avant['puissance_kwc']['valeur'], avant['nb_panneaux']['valeur']
        p50 = 8065.3
        for complete in (True, False):
            production = {'total': {'kwc': kwc, 'p50_kwh': p50, 'complete': complete},
                          'mensuel': [{'mois': m, 'p50_kwh': p50 * m / 78} for m in range(1, 13)]}
            servi = contrat_depuis_servi({'simule': True, 'production': production}, kwc, tolerance_kwc_ratio=0.02)
            with self.subTest(complete=complete), mock.patch.object(self, '_servi', return_value=servi):
                resultat, _l, _s = self._calculer(company, lead, niveau=niveau, pose=self._pose(nb))
                carte = resultat.valeurs[resultat.option_retenue]['production_annuelle']
                self.assertEqual((round(carte['valeur']), carte['source']), (round(p50), 'pose'))
