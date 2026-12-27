"""Lot 92, U1 — la mémoire des séries solaires rangées est bornée par processus."""
from unittest import mock

from django.test import SimpleTestCase

from apps.parametres import pvgis_profils as pp


class SeriesRangeesBorneesTest(SimpleTestCase):
    def setUp(self):
        self.addCleanup(pp._SERIES_RANGEES.clear)
        pp._SERIES_RANGEES.clear()

    def test_la_plus_ancienne_sort_et_la_derniere_relue_reste(self):
        with mock.patch.object(pp, 'SERIES_RANGEES_MAX', 4):
            for n in range(6):
                pp._retenir_serie((float(n), 33.5, -7.6, 'mensuel'), ([n], 'essai'))
            self.assertEqual([cle[0] for cle in pp._SERIES_RANGEES], [2.0, 3.0, 4.0, 5.0])
            pp._retenir_serie((2.0, 33.5, -7.6, 'mensuel'), ([2], 'essai'))  # relue : redevient la plus récente
            pp._retenir_serie((6.0, 33.5, -7.6, 'mensuel'), ([6], 'essai'))
            self.assertEqual([cle[0] for cle in pp._SERIES_RANGEES], [4.0, 5.0, 2.0, 6.0])

    def test_la_borne_par_defaut_est_deux_mille(self):
        self.assertEqual(pp.SERIES_RANGEES_MAX, 2000)
