"""CALX178 — le vieillissement se publie ANNÉE PAR ANNÉE, hors de la chaîne.

Aucune base, aucun réseau : un P50 d'année 1, une fiche produit et des
réglages société en dur.

Run :
    python manage.py test apps.calepinage.tests.test_calx178_vieillissement
"""
from __future__ import annotations

import datetime
import unittest

from apps.calepinage.services import etapes
from apps.calepinage.services.chaine_pertes import (
    ORDRE_ETAPES, POSTES_HORS_CHAINE)
from apps.calepinage.services.etapes import vieillissement

P50_ANNEE1 = 13020.0

FICHE = {
    'degradation_annuelle_pct': 0.55,
    'degradation_annee1_pct': 2.0,
    'designation': 'JA Solar JAM72D40 580 MB',
}


def contexte_de(*, fiche=None, horizon=None, modele=None, fiches=None):
    reglages = {}
    if horizon is not None:
        reglages['annees_exploitation'] = {
            'valeur': horizon, 'source': 'societe',
            'reference': 'Décision société'}
    if modele is not None:
        reglages['modele_degradation'] = {
            'valeur': modele, 'source': 'societe',
            'reference': 'PV*SOL — Module degradation'}
    contexte = {'reglages_simulation': reglages}
    if fiche is not None:
        contexte['fiche_module'] = fiche
    if fiches is not None:
        contexte['fiches_modules'] = fiches
    return contexte


class HorsDeLaChaineTest(unittest.TestCase):
    """Le vieillissement n'est pas une étape horaire, et ne peut pas l'être."""

    def test_il_n_est_pas_dans_l_ordre_des_etapes(self):
        self.assertNotIn('vieillissement', ORDRE_ETAPES)

    def test_il_est_declare_hors_chaine_avec_sa_raison(self):
        self.assertIn('vieillissement', POSTES_HORS_CHAINE)
        self.assertIn('deux fois', POSTES_HORS_CHAINE['vieillissement'])

    def test_le_module_n_expose_aucun_appliquer(self):
        self.assertFalse(hasattr(vieillissement, 'appliquer'),
                         'un « appliquer » ferait de lui une étape horaire, '
                         'et le vieillissement se soustrairait deux fois.')

    def test_le_registre_ne_le_chargerait_de_toute_facon_jamais(self):
        module = etapes.charger('vieillissement')
        self.assertIsNone(getattr(module, 'appliquer', None))


class TableauPluriannuelTest(unittest.TestCase):
    """Le tableau, modèle linéaire, sur un horizon saisi."""

    def setUp(self):
        self.bloc = vieillissement.tableau_pluriannuel(
            P50_ANNEE1,
            contexte_de(fiche=FICHE, horizon=25, modele='lineaire'))

    def test_le_tableau_couvre_l_horizon_saisi(self):
        self.assertEqual(self.bloc['motif_omission'], '')
        self.assertEqual(len(self.bloc['annees']), 25)
        self.assertEqual(self.bloc['horizon_annees'], 25)
        self.assertEqual(self.bloc['source_horizon'], 'reglage')

    def test_le_facteur_de_l_annee_1_vaut_un_moins_la_degradation_annee1(self):
        self.assertAlmostEqual(self.bloc['annees'][0]['facteur'],
                               1 - 2.0 / 100.0, places=9)

    def test_le_facteur_decroit_de_facon_monotone(self):
        facteurs = [ligne['facteur'] for ligne in self.bloc['annees']]
        for precedent, suivant in zip(facteurs, facteurs[1:]):
            self.assertLess(suivant, precedent)

    def test_l_annee_1_egale_le_p50_de_la_chaine_a_l_unite_pres(self):
        self.assertAlmostEqual(self.bloc['annees'][0]['p50_kwh'],
                               P50_ANNEE1, delta=1.0)

    def test_la_production_suit_le_rapport_des_facteurs(self):
        premiere = self.bloc['annees'][0]
        dixieme = self.bloc['annees'][9]
        self.assertAlmostEqual(
            dixieme['p50_kwh'],
            P50_ANNEE1 * dixieme['facteur'] / premiere['facteur'], delta=0.01)

    def test_chaque_ligne_dit_sa_source(self):
        self.assertEqual(self.bloc['annees'][0]['source'], 'chaine')
        self.assertIn('lineaire', self.bloc['annees'][1]['source'])

    def test_la_reference_cite_les_trois_textes(self):
        self.assertIn('PV*SOL', self.bloc['reference'])
        self.assertIn('PVsyst', self.bloc['reference'])
        self.assertIn('OpenSolar', self.bloc['reference'])


class ModeleExponentielTest(unittest.TestCase):
    """Les deux modèles ne donnent pas la même courbe — et c'est le sujet."""

    def _facteurs(self, modele):
        bloc = vieillissement.tableau_pluriannuel(
            P50_ANNEE1, contexte_de(fiche=FICHE, horizon=25, modele=modele))
        return [ligne['facteur'] for ligne in bloc['annees']]

    def test_le_depart_est_le_meme_mais_la_fin_differe(self):
        lineaire = self._facteurs('lineaire')
        exponentiel = self._facteurs('exponentiel')
        self.assertAlmostEqual(lineaire[0], exponentiel[0], places=9)
        self.assertNotAlmostEqual(lineaire[-1], exponentiel[-1], places=4)

    def test_l_exponentiel_reste_au_dessus_du_lineaire(self):
        lineaire = self._facteurs('lineaire')
        exponentiel = self._facteurs('exponentiel')
        self.assertGreater(exponentiel[-1], lineaire[-1])

    def test_le_facteur_ne_descend_jamais_sous_zero(self):
        fiche = dict(FICHE, degradation_annuelle_pct=8.0)
        bloc = vieillissement.tableau_pluriannuel(
            P50_ANNEE1,
            contexte_de(fiche=fiche, horizon=25, modele='lineaire'))
        derniere = bloc['annees'][-1]
        self.assertEqual(derniere['facteur'], 0.0)
        self.assertEqual(derniere['p50_kwh'], 0.0)
        self.assertTrue(derniere['plancher'])


class OmissionTest(unittest.TestCase):
    """Chaque silence publie l'année 1 SEULE, et nomme ce qui manque."""

    def _bloc(self, **kwargs):
        return vieillissement.tableau_pluriannuel(
            P50_ANNEE1, contexte_de(**kwargs))

    def test_une_fiche_sans_degradation_publie_une_seule_annee(self):
        bloc = self._bloc(fiche={}, horizon=25, modele='lineaire')
        self.assertEqual(len(bloc['annees']), 1)
        self.assertEqual(bloc['annees'][0]['annee'], 1)
        self.assertIsNone(bloc['annees'][0]['facteur'])
        self.assertIn('degradation_annuelle_pct', bloc['motif_omission'])

    def test_sans_degradation_la_duree_d_exploitation_reste_servie(self):
        """Reprise d'ACAL1634 — « production dans 25 ans : la fiche du module ne porte pas
        sa dégradation » : l'horizon (réglage, ou garantie du module) est servi même sans
        dégradation ; aucun horizon connu : ``None``, jamais 25 supposés."""
        bloc = self._bloc(fiche={}, horizon=25, modele='lineaire')
        self.assertEqual((bloc['horizon_annees'], bloc['source_horizon']), (25, 'reglage'))
        self.assertEqual(len(bloc['annees']), 1)
        derive = self._bloc(fiche={'garantie_production_mois': 360}, modele='lineaire')
        self.assertEqual((derive['horizon_annees'], derive['source_horizon']), (30, 'derivee_fiche'))
        self.assertIn('degradation_annuelle_pct', derive['motif_omission'])
        sans = self._bloc(fiche={}, modele='lineaire')
        self.assertEqual((sans['horizon_annees'], sans['source_horizon'], sans['produit_horizon']),
                         (None, None, ''))

    def test_le_pdf_dit_la_phrase_de_l_ecran_sans_degradation(self):
        """Reprise d'ACAL1634 (relecture R95, B1) — le PDF du rapport dit LA phrase de l'écran,
        pour le motif d'aujourd'hui comme pour celui d'un résultat rangé avant (« OMIS ») ; la
        durée nommée est l'horizon servi, « sur la durée » sans horizon."""
        from apps.calepinage.services.rapport.production import html_de_section

        def pdf(duree):
            return html_de_section({'langue': 'fr', 'resultat': {'production': {'duree_de_vie': duree}}})

        servi = self._bloc(fiche={}, horizon=25, modele='lineaire')
        range_avant = ('La fiche du module ne porte pas sa dégradation : le tableau pluriannuel est '
                       'OMIS et seule l\'année 1 est publiée.')
        for motif in (servi['motif_omission'], range_avant):
            for horizon, phrase in ((25, 'Production dans 25 ans : la fiche du module ne porte pas '
                                         'sa dégradation.'),
                                    (None, vieillissement.PHRASE_SANS_DEGRADATION)):
                html = pdf({'motif_omission': motif, 'horizon_annees': horizon})
                self.assertIn(phrase, html)
                self.assertNotIn('OMIS', html)
                self.assertNotIn('ne sont pas projetées', html)
        self.assertIn('Non renseigné', pdf({'motif_omission': servi['motif_omission'],
                                            'horizon_annees': 25}))
        autre = self._bloc(fiche=FICHE, horizon=25)['motif_omission']
        self.assertEqual(vieillissement.phrase_du_motif_duree(autre, 25), autre)

    def test_la_degradation_de_premiere_annee_manquante_est_nommee(self):
        fiche = {'degradation_annuelle_pct': 0.55}
        bloc = self._bloc(fiche=fiche, horizon=25, modele='lineaire')
        self.assertIn('degradation_annee1_pct', bloc['motif_omission'])
        self.assertEqual(len(bloc['annees']), 1)

    def test_aucun_modele_choisi_omet_le_tableau_en_nommant_la_cle(self):
        bloc = self._bloc(fiche=FICHE, horizon=25)
        self.assertIn('modele_degradation', bloc['motif_omission'])
        self.assertEqual(len(bloc['annees']), 1)

    def test_un_modele_inconnu_est_refuse_en_le_citant(self):
        bloc = self._bloc(fiche=FICHE, horizon=25, modele='quadratique')
        self.assertIn('quadratique', bloc['motif_omission'])

    def test_ni_horizon_ni_garantie_n_invente_ni_20_ni_25(self):
        bloc = self._bloc(fiche=FICHE, modele='lineaire')
        self.assertEqual(len(bloc['annees']), 1)
        self.assertIsNone(bloc['horizon_annees'])
        self.assertIn('annees_exploitation', bloc['motif_omission'])
        self.assertIn('garantie_production_mois', bloc['motif_omission'])
        self.assertIn('Ni 20 ni 25 ans', bloc['motif_omission'])

    def test_aucun_motif_affiche_ne_porte_le_jargon_omis(self):
        # Règle du fondateur (06/12/2026) : l'écran dit en clair ce qui n'est
        # pas compté et pourquoi, jamais « est OMIS ». Les quatre motifs.
        motifs = [
            self._bloc(fiche={}, horizon=25, modele='lineaire'),
            self._bloc(fiche=FICHE, horizon=25),
            self._bloc(fiche=FICHE, horizon=25, modele='quadratique'),
            self._bloc(fiche=FICHE, modele='lineaire'),
        ]
        for bloc in motifs:
            motif = bloc['motif_omission']
            self.assertTrue(motif)
            self.assertNotRegex(motif, r'(?i)\bomise?s?\b')
            self.assertIn('année 1', motif)

    def test_un_p50_inconnu_ne_publie_aucune_annee(self):
        bloc = vieillissement.tableau_pluriannuel(
            None, contexte_de(fiche=FICHE, horizon=25, modele='lineaire'))
        self.assertEqual(bloc['annees'], [])
        self.assertIn('P50', bloc['motif_omission'])


class HorizonDeriveTest(unittest.TestCase):
    """À défaut de saisie, la plus LONGUE garantie de production le fixe."""

    def test_la_garantie_du_module_derive_l_horizon_et_nomme_le_produit(self):
        fiche = dict(FICHE, garantie_production_mois=360)
        bloc = vieillissement.tableau_pluriannuel(
            P50_ANNEE1, contexte_de(fiche=fiche, modele='lineaire'))
        self.assertEqual(bloc['horizon_annees'], 30)
        self.assertEqual(bloc['source_horizon'], 'derivee_fiche')
        self.assertEqual(bloc['produit_horizon'],
                         'JA Solar JAM72D40 580 MB')
        self.assertEqual(len(bloc['annees']), 30)

    def test_la_plus_longue_garantie_du_systeme_gagne(self):
        fiches = [
            dict(FICHE, garantie_production_mois=300, designation='Module A'),
            dict(FICHE, garantie_production_mois=360, designation='Module B'),
        ]
        bloc = vieillissement.tableau_pluriannuel(
            P50_ANNEE1,
            contexte_de(fiche=FICHE, modele='lineaire', fiches=fiches))
        self.assertEqual(bloc['horizon_annees'], 30)
        self.assertEqual(bloc['produit_horizon'], 'Module B')

    def test_la_saisie_societe_prime_sur_la_garantie(self):
        fiche = dict(FICHE, garantie_production_mois=360)
        bloc = vieillissement.tableau_pluriannuel(
            P50_ANNEE1,
            contexte_de(fiche=fiche, horizon=20, modele='lineaire'))
        self.assertEqual(bloc['horizon_annees'], 20)
        self.assertEqual(bloc['source_horizon'], 'reglage')


class DureeDeVieTest(unittest.TestCase):
    """ACAL693 — horizon, motif et garantie LUE sur la fiche, jamais supposée."""

    #: Garantie de référence écrite ICI (jamais recopiée de la sortie).
    G10, G25 = 90.0, 84.8

    def _fiche(self, nom, g10=G10, g25=G25):
        fiche = dict(FICHE, designation=nom)
        if g10 is not None:
            fiche['garantie_pct_a_10_ans'] = g10
        if g25 is not None:
            fiche['garantie_pct_a_25_ans'] = g25
        return fiche

    def _bloc(self, contexte):
        projection = vieillissement.tableau_pluriannuel(P50_ANNEE1, contexte)
        return vieillissement.bloc_duree_de_vie(projection, contexte)

    def test_paire_commune_a_deux_modeles(self):
        fiches = [self._fiche('Module A'), self._fiche('Module B')]
        bloc = self._bloc(contexte_de(fiche=fiches[0], horizon=25,
                                      modele='lineaire', fiches=fiches))
        self.assertEqual(bloc['horizon_annees'], 25)
        self.assertEqual(bloc['source_horizon'], 'reglage')
        self.assertEqual(bloc['motif_omission'], '')
        self.assertEqual(bloc['garantie']['pct_a_10_ans'], self.G10)
        self.assertEqual(bloc['garantie']['pct_a_25_ans'], self.G25)
        self.assertEqual(bloc['garantie']['motif'], '')

    def test_paires_differentes_aucune_retenue(self):
        # Mutant « premier modèle seulement » : rendrait 90,0 / 84,8.
        fiches = [self._fiche('Module A'),
                  self._fiche('Module B', g10=88.0, g25=80.0)]
        garantie = self._bloc(contexte_de(fiche=fiches[0], horizon=25,
                                          fiches=fiches))['garantie']
        self.assertIsNone(garantie['pct_a_10_ans'])
        self.assertIsNone(garantie['pct_a_25_ans'])
        self.assertIn('garanties différentes entre modèles', garantie['motif'])

    def test_champ_absent_nomme_le_champ(self):
        fiche = self._fiche('Module A', g25=None)
        garantie = self._bloc(contexte_de(fiche=fiche, horizon=25))['garantie']
        self.assertEqual(garantie['pct_a_10_ans'], self.G10)
        self.assertIsNone(garantie['pct_a_25_ans'])
        self.assertIn('FicheTechnique.garantie_pct_a_25_ans',
                      garantie['motif'])

    def test_horizon_derive_et_omission(self):
        fiche = dict(self._fiche('Module A'), garantie_production_mois=360)
        bloc = self._bloc(contexte_de(fiche=fiche, modele='lineaire'))
        self.assertEqual(bloc['horizon_annees'], 30)
        self.assertEqual(bloc['source_horizon'], 'derivee_fiche')
        self.assertEqual(bloc['produit_horizon'], 'Module A')
        omis = self._bloc(contexte_de(fiche=FICHE, modele='lineaire'))
        self.assertIsNone(omis['horizon_annees'])
        self.assertTrue(omis['motif_omission'])
        self.assertIsNone(omis['garantie']['pct_a_10_ans'])

    def test_sans_degradation_le_bloc_servi_porte_motif_et_horizon(self):
        """ACAL1634 — ``production.duree_de_vie`` est la clé que l'écran lit
        (``LigneSurLaDuree.jsx``) : une fiche sans dégradation y sert le motif
        « la fiche du module ne porte pas sa dégradation » ET l'horizon, pour
        que la ligne dise « Production dans 25 ans : … ». Mutant : taire
        l'horizon quand un motif est servi ⇒ échec."""
        bloc = self._bloc(contexte_de(fiche={}, horizon=25, modele='lineaire'))
        self.assertIn('fiche du module ne porte pas sa dégradation',
                      bloc['motif_omission'])
        self.assertEqual((bloc['horizon_annees'], bloc['source_horizon']),
                         (25, 'reglage'))
        self.assertEqual(
            vieillissement.phrase_du_motif_duree(bloc['motif_omission'],
                                                 bloc['horizon_annees'])
            .split(' Non renseigné')[0],
            'Production dans 25 ans : la fiche du module ne porte pas sa '
            'dégradation.')


class AgeDesPansExistantsTest(unittest.TestCase):
    """ACAL842 — un pan posé il y a 5 ans vieillit de f(âge + N) / f(1)."""

    PARTS = [{'p50_kwh': 4000.0, 'age_ans': 5},
             {'p50_kwh': 3000.0, 'age_ans': 0}]

    def _bloc(self, parts, **options):
        options.setdefault('fiche', FICHE)
        return vieillissement.tableau_pluriannuel(
            7000.0, contexte_de(horizon=10, modele='lineaire', **options),
            parts=parts)

    def test_pan_de_5_ans_decale_la_projection(self):
        bloc = self._bloc(self.PARTS)
        f = vieillissement._facteurs('lineaire', 0.55, 2.0, 15)
        for rang in (1, 4, 10):
            attendu = (3000.0 * f[rang - 1] + 4000.0 * f[5 + rang - 1]) / f[0]
            self.assertAlmostEqual(bloc['annees'][rang - 1]['p50_kwh'],
                                   attendu, places=2)
        neufs = self._bloc([{'p50_kwh': 7000.0, 'age_ans': 0}])
        self.assertLess(bloc['annees'][0]['p50_kwh'],
                        neufs['annees'][0]['p50_kwh'])
        self.assertEqual(bloc['annees'][0]['source'],
                         'chaîne + âge des pans existants')
        self.assertIn('JA Solar JAM72D40 580 MB', bloc['mention_age'])

    def test_sans_pan_existant_le_bloc_est_identique(self):
        sans = vieillissement.tableau_pluriannuel(
            7000.0, contexte_de(fiche=FICHE, horizon=10, modele='lineaire'))
        for parts in (None, [], [{'p50_kwh': 7000.0, 'age_ans': 0}]):
            self.assertEqual(self._bloc(parts), sans)
        self.assertNotIn('mention_age', sans)

    def test_sans_fiche_de_degradation_l_age_est_omis(self):
        bloc = self._bloc(self.PARTS, fiche={'designation': 'X'})
        self.assertEqual(len(bloc['annees']), 1)
        self.assertNotIn('mention_age', bloc)
        self.assertIn('dégradation', bloc['motif_omission'])

    def test_production_d_un_pan_inconnue_ne_projette_que_l_annee_1(self):
        """Rejeu 24 — un pan dont la production n'est pas lue ne compte pas
        pour 0 kWh dans « Dans N ans » : seule l'année 1 est publiée, motif dit."""
        import datetime

        from apps.calepinage.services.simulation import _parts_vieillies
        moment = datetime.datetime(2026, 11, 21, tzinfo=datetime.timezone.utc)
        document = {'zones': [{'id': 'A', 'label': 'PAN-A', 'existant': True,
                               'anneeMiseEnService': 2021}]}
        par_pan = [{'pan': 'PAN-A', 'p50_kwh': 4000.0},
                   {'pan': 'PAN-B', 'p50_kwh': None}]
        bloc = self._bloc(_parts_vieillies(document, par_pan, moment))
        self.assertEqual([a['annee'] for a in bloc['annees']], [1])
        self.assertEqual(bloc['annees'][0]['p50_kwh'], 7000.0)
        self.assertIn("production d'un des pans n'est pas connue",
                      bloc['motif_omission'])

    def test_annee_future_refusee_en_nommant_le_champ(self):
        import datetime

        from apps.calepinage.services.simulation import (
            SimulationRefusee, _parts_vieillies)
        moment = datetime.datetime(2026, 11, 21, tzinfo=datetime.timezone.utc)
        document = {'zones': [
            {'id': 'A', 'label': 'PAN-A', 'existant': True,
             'anneeMiseEnService': 2021},
            {'id': 'B', 'label': 'PAN-B'},
            {'id': 'C', 'label': 'PAN-C', 'existant': True,
             'anneeMiseEnService': 2027}]}
        par_pan = [{'pan': 'PAN-A', 'p50_kwh': 4000.0},
                   {'pan': 'PAN-B', 'p50_kwh': 3000.0}]
        with self.assertRaises(SimulationRefusee) as capture:
            _parts_vieillies(document, par_pan, moment)
        self.assertEqual(capture.exception.champ,
                         'zones[2].anneeMiseEnService')
        document['zones'].pop()
        self.assertEqual(_parts_vieillies(document, par_pan, moment),
                         [{'p50_kwh': 4000.0, 'age_ans': 5},
                          {'p50_kwh': 3000.0, 'age_ans': 0}])
        document['zones'][0]['existant'] = False
        self.assertIsNone(_parts_vieillies(document, par_pan, moment))


class PartiesExistantEtAjouteTest(unittest.TestCase):
    """ACAL843 — ``production.parties`` regroupe ``par_pan`` sans rien changer."""

    DOCUMENT = {'zones': [
        {'id': 'z1', 'label': 'z1', 'existant': True, 'anneeMiseEnService': 2021},
        {'id': 'z2', 'label': 'z2'}]}
    PAR_PAN = [{'pan': 'z1', 'kwc': 3.0, 'p50_kwh': 4000.0},
               {'pan': 'z2', 'kwc': 2.0, 'p50_kwh': 3000.0}]
    MOMENT = datetime.datetime(2026, 11, 21, tzinfo=datetime.timezone.utc)

    def _parties(self, document=None, **options):
        from apps.calepinage.services.production_parties import (
            parties_de_la_production)

        options.setdefault('fiche', FICHE)
        return parties_de_la_production(
            self.DOCUMENT if document is None else document, self.PAR_PAN,
            contexte_de(horizon=10, modele='lineaire', **options), self.MOMENT)

    def test_trois_parties_sommees(self):
        parties = self._parties()
        f = vieillissement._facteurs('lineaire', 0.55, 2.0, 15)
        vieilli = round(4000.0 * f[5] / f[0], 3)  # âge 5 : f(5 + 1) ÷ f(1)
        self.assertEqual(parties['existant']['pans'], ['z1'])
        self.assertEqual(parties['ajoute']['pans'], ['z2'])
        self.assertEqual(parties['existant']['p50_kwh_neuf'], 4000.0)
        self.assertEqual(parties['ajoute']['p50_kwh_neuf'], 3000.0)
        self.assertEqual(parties['ajoute']['p50_kwh_avec_age'], 3000.0)
        self.assertAlmostEqual(parties['existant']['p50_kwh_avec_age'], vieilli, 2)
        self.assertLess(vieilli, 4000.0)
        total = parties['total']
        self.assertEqual(total['kwc'], 5.0)
        self.assertEqual(total['p50_kwh_neuf'], 7000.0)
        self.assertAlmostEqual(total['p50_kwh_avec_age'], vieilli + 3000.0, 2)
        self.assertTrue(parties['mention'])

    def test_la_forme_est_celle_du_contrat_partage(self):
        import json
        import pathlib

        from apps.calepinage.services.production_parties import MENTION

        chemin = (pathlib.Path(__file__).resolve().parent.parent
                  / 'contract_samples' / 'calepinage_resultat.json')
        exemple = json.loads(chemin.read_text(encoding='utf-8'))[
            'exemple_avec_existant']['production']['parties']
        parties = self._parties()
        self.assertEqual(sorted(parties), sorted(exemple))
        for cle in ('existant', 'ajoute'):
            self.assertEqual(sorted(parties[cle]), sorted(exemple[cle]))
        self.assertEqual(sorted(parties['total']), sorted(exemple['total']))
        self.assertEqual(exemple['mention'], MENTION)

    def test_cle_absente_sans_pan_existant(self):
        sans = {'zones': [{'id': 'z1', 'label': 'z1'}, {'id': 'z2', 'label': 'z2'}]}
        self.assertIsNone(self._parties(sans))

    def test_l_existant_n_est_pas_compte_dans_ajoute(self):
        parties = self._parties()
        self.assertNotIn('z1', parties['ajoute']['pans'])
        self.assertEqual(parties['ajoute']['kwc'], 2.0)

    def test_sans_fiche_de_degradation_l_age_est_omis_et_dit(self):
        parties = self._parties(fiche={'designation': 'X'})
        self.assertIsNone(parties['existant']['p50_kwh_avec_age'])
        self.assertIsNone(parties['total']['p50_kwh_avec_age'])
        self.assertEqual(parties['ajoute']['p50_kwh_avec_age'], 3000.0)
        self.assertEqual(parties['total']['p50_kwh_neuf'], 7000.0)
        self.assertIn('absente', parties['mention'])

    def test_l_autoconsommation_lit_la_serie_de_tous_les_pans(self):
        from apps.calepinage.services.simulation import _somme_des_series

        def serie(valeur):
            return {'pas_minutes': 60, 'points': [{'p_ac_kw': valeur}] * 3}
        somme = _somme_des_series([serie(2.0), serie(1.5)])
        self.assertEqual([p['p_ac_kw'] for p in somme['points']], [3.5] * 3)


if __name__ == '__main__':
    unittest.main()
