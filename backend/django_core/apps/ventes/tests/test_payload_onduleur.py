"""Fondateur 04/12/2026 (D1/D3) — clé publique ``onduleur_ecretage``.

Nouveau fichier car : le module testé (``public/payload_onduleur.py``) est
neuf, comme ``test_payload_paliers_batterie.py`` l'est pour sa clé.
Tests PURS (sans base) : le bloc rangé est un dict, l'empreinte est doublée.
"""
from types import SimpleNamespace
from unittest import mock

from django.test import SimpleTestCase

from apps.ventes.domain import ecretage_onduleur
from apps.ventes.public import payload_onduleur

HISTOGRAMME = {'borne_kw': 10.0,
               'classes': [[0.0, 5.0, 4000.0], [5.0, 10.0, 9000.0], [10.0, 12.0, 3000.0]]}


def _option(pct, *, superieur=True, surcout=4200.0, gain=310.0):
    return {
        'onduleur': {'produit_id': 7, 'designation': 'Onduleur hybride Deye 10kW Monophasé',
                     'kw': 10.0, 'quantite': 1},
        'kwc_option': 11.44, 'kwc_calepinage': 11.44, 'histogramme': HISTOGRAMME,
        'vendu': {'pct': pct, 'kwh_an': 680.0, 'recupere_batterie_kwh': None},
        'au_champ': {'pct': pct, 'kwh_an': 680.0},
        'superieur': ({'produit_id': 8, 'designation': 'Onduleur hybride Deye 12kW Monophasé',
                       'kw': 12.0, 'prix_ttc': 30000.0, 'surcout_ttc': surcout,
                       'kwh_recuperes_an': 610.0, 'gain_mad_an': gain} if superieur else None),
    }


class OptionPubliqueTests(SimpleTestCase):

    def test_perte_sous_1_pct_ne_s_affiche_pas(self):
        entree = payload_onduleur.option_publique('sans', _option(0.4, superieur=False), 4.8)
        self.assertFalse(entree['afficher'])
        self.assertIsNone(entree['superieur'])
        self.assertFalse(entree['recommande'])

    def test_perte_de_1_pct_et_plus_montre_le_superieur(self):
        entree = payload_onduleur.option_publique('avec', _option(3.4), 6.2)
        self.assertTrue(entree['afficher'])
        self.assertEqual(entree['superieur'], {'designation': 'Onduleur hybride Deye 12kW Monophasé',
                                               'kw': 12.0, 'surcout_ttc': 4200.0})
        self.assertEqual(entree['gain_kwh_an'], 610.0)
        self.assertEqual(entree['vendu']['kw'], 10.0)
        # Jamais un identifiant produit ni un prix catalogue côté client.
        self.assertNotIn('produit_id', str(entree))
        self.assertNotIn('prix_ttc', entree['superieur'])

    def test_recommande_seulement_si_le_surcout_se_rembourse_plus_vite(self):
        lent = payload_onduleur.option_publique('avec', _option(3.4, surcout=4200.0, gain=310.0), 6.2)
        self.assertGreater(lent['payback_surcout_annees'], 6.2)
        self.assertFalse(lent['recommande'])
        rapide = payload_onduleur.option_publique('avec', _option(3.4, surcout=1000.0, gain=400.0), 6.2)
        self.assertLess(rapide['payback_surcout_annees'], 6.2)
        self.assertTrue(rapide['recommande'])
        sans_gain = payload_onduleur.option_publique('avec', _option(3.4, gain=None), 6.2)
        self.assertIsNone(sans_gain['payback_surcout_annees'])
        self.assertFalse(sans_gain['recommande'])


class FraicheurTests(SimpleTestCase):

    def _devis(self):
        return SimpleNamespace(reference='DEV-T', etude_params={ecretage_onduleur.CLE: {
            'empreinte': 'abc', 'options': {'avec': _option(3.4), 'sans': {'motif': 'aucun'}}}})

    def test_empreinte_perimee_rien_n_est_servi(self):
        with mock.patch.object(ecretage_onduleur, 'empreinte', return_value='autre'):
            self.assertIsNone(payload_onduleur.onduleur_ecretage_public(self._devis(), {'roi_a': 6.2}))

    def test_empreinte_fraiche_sert_les_options_lisibles(self):
        with mock.patch.object(ecretage_onduleur, 'empreinte', return_value='abc'):
            servi = payload_onduleur.onduleur_ecretage_public(self._devis(), {'roi_a': 6.2})
        self.assertEqual(set(servi), {'avec'})
        self.assertEqual(servi['avec']['payback_installation_annees'], 6.2)

    def test_ecretage_au_champ_simule_puis_mis_a_l_echelle(self):
        option = _option(3.4)
        self.assertEqual(ecretage_onduleur.ecretage_au_champ(option, 11.44)['pct'], 3.4)
        agrandi = ecretage_onduleur.ecretage_au_champ(option, 11.44 * 1.3)
        self.assertGreater(agrandi['pct'], ecretage_onduleur.ecretage_au_champ(option, 11.5)['pct'])
        self.assertIsNone(ecretage_onduleur.ecretage_au_champ({}, 11.44))
