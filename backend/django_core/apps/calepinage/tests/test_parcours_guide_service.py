# -*- coding: utf-8 -*-
"""ACAL392 — l'état du parcours guidé : étapes et « ce qui manque » regroupé.

Tests PURS (ni base, ni réseau) sur les deux fonctions pures du service ;
la forme est comparée au contrat ``calepinage_parcours_guide.json`` (ACAL386).

Run :
    python manage.py test apps.calepinage.tests.test_parcours_guide_service
"""
from __future__ import annotations

import contextlib

import json
import pathlib
import unittest

from apps.calepinage.services.parcours_guide import (
    ETAPES, _etapes_du_parcours, regrouper_manque,
)
from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS

CONTRAT = json.loads((pathlib.Path(__file__).resolve().parents[1]
                      / 'contract_samples'
                      / 'calepinage_parcours_guide.json')
                     .read_text(encoding='utf-8'))

NORME = ("aucune norme électrique sélectionnée : les calculs qui en "
         "dépendent sont OMIS")


def _etats(**faits):
    base = dict(toit_fait=True, modules=10, verdict='indetermine',
                simule=False, perime=False, devis_lie=False)
    base.update(faits)
    return {e['cle']: e['etat'] for e in _etapes_du_parcours(**base)}


MOTIF_DEGRADATION = (
    "La fiche du module ne porte pas sa dégradation : les années suivantes ne sont pas projetées et "
    "seule l'année 1 est publiée. Non renseigné(s) : « FicheTechnique.degradation_annuelle_pct », "
    "« FicheTechnique.degradation_annee1_pct ».")

#: Chaque champ de fiche que les motifs de la cascade citent, avec le libellé clair attendu.
CHAMPS_FICHE_CITES = {
    'degradation_annuelle_pct': 'dégradation annuelle du module (%/an)',
    'degradation_annee1_pct': 'dégradation du module la première année (%)',
    'garantie_pct_a_10_ans': 'garantie de production à 10 ans (%)',
    'garantie_pct_a_25_ans': 'garantie de production à 25 ans (%)',
    'opt_modules_max_par_chaine': "nombre maximal de modules par chaîne d'optimiseurs",
    'opt_v_out_nominal_v': "tension de sortie nominale de l'optimiseur (V)",
    'rendement_par_irradiance': 'rendement du module sous faible éclairement',
    'techno_cellule': 'technologie de cellule du module',
    'tolerance_pmax_min_pct': 'tolérance de puissance minimale du module (%)',
    'tolerance_pmax_max_pct': 'tolérance de puissance maximale du module (%)',
    'type_fiche': 'type de fiche technique',
}


class ManqueSansNomTechniqueTest(unittest.TestCase):
    """« Ce qui manque encore » ne porte jamais un nom de champ : un libellé clair, ou « une donnée »."""

    def test_degradation_dite_en_clair(self):
        ligne, = regrouper_manque([MOTIF_DEGRADATION])
        self.assertIn('« dégradation annuelle du module (%/an) »', ligne['message'])
        self.assertIn('« dégradation du module la première année (%) »', ligne['message'])
        self.assertNotIn('FicheTechnique', ligne['message'])
        self.assertNotIn('_pct', ligne['message'])

    def test_chaque_champ_de_fiche_cite_a_son_libelle(self):
        for champ, libelle in CHAMPS_FICHE_CITES.items():
            with self.subTest(champ=champ):
                ligne, = regrouper_manque(['Non renseigné : « FicheTechnique.%s ».' % champ])
                self.assertIn('« %s »' % libelle, ligne['message'])
                self.assertNotIn(champ, ligne['message'])

    def test_un_controle_electrique_ne_nomme_pas_un_champ_de_fiche(self):
        # Rejeu 17 (lane d) — la phrase d'un CONTRÔLE (pastille « Électrique ») sortait telle quelle.
        controle = {'code': 'optimiseur', 'etat': 'a_regler', 'libelle': 'Optimiseur',
                    'cible': {'onglet': 'electrique', 'champ': ''}, 'valeur_texte': 'à régler',
                    'cause': 'Non renseigné(s) : « FicheTechnique.opt_v_out_nominal_v », '
                             '« FicheTechnique.opt_modules_max_par_chaine ».'}
        ligne, = regrouper_manque([], controles_electriques=[controle])
        self.assertNotIn('FicheTechnique', ligne['message'])
        self.assertIn('tension de sortie nominale', ligne['message'])

    def test_terre_a_cocher_dite_une_seule_fois_quand_le_controle_bloque(self):
        # Même demande, deux sources : le contrôle bloquant et l'avertissement d'information — une seule ligne.
        info = ('Aucune prise de terre n\'est vendue sur ce dossier : cochez « Justification de la continuité '
                'de la terre existante » (NF C 15-100 §542) avant de publier.')
        autre = 'quelque chose de neuf'
        controle = {'code': 'terre_protections', 'etat': 'bloquant', 'libelle': 'Terre et protections',
                    'cible': {'onglet': 'electrique', 'champ': ''}, 'valeur_texte': 'à régler',
                    'cause': 'Aucune prise de terre n\'est vendue sur ce dossier : cochez « Justification de la '
                             'continuité de la terre existante ».'}
        avec = regrouper_manque([autre, info], controles_electriques=[controle])
        self.assertEqual([ligne['code'] for ligne in avec], ['terre_protections', 'divers'])
        self.assertEqual(avec[1]['message'], autre)
        # Sans le contrôle bloquant, l'information reste dite.
        sans = regrouper_manque([info], controles_electriques=[])
        self.assertEqual(len(sans), 1)

    def test_champ_inconnu_tombe_sur_un_libelle_generique(self):
        ligne, = regrouper_manque(['Non renseigné : « FicheTechnique.champ_inconnu_pct ».'])
        self.assertNotIn('FicheTechnique', ligne['message'])
        self.assertNotIn('champ_inconnu', ligne['message'])


class ManqueRegroupeTest(unittest.TestCase):
    def test_lot69_aucune_ligne_en_double_et_l_ordre_est_garde(self):
        from apps.calepinage.services.parcours_guide import _sans_doublon

        def ligne(code, message, nombre=1, champ='x'):
            return {'code': code, 'message': message, 'etape': 'electrique',
                    'cible': {'onglet': 'reglages', 'champ': champ}, 'gravite': 'a_regler', 'nombre': nombre}

        lignes = [ligne('b', 'deux'), ligne('a', 'un'), ligne('b', 'deux', 2), ligne('a', 'un', champ='y')]
        uniques = _sans_doublon(lignes)
        self.assertEqual([(u['code'], u['message'], u['cible']['champ'], u['nombre']) for u in uniques],
                         [('b', 'deux', 'x', 3), ('a', 'un', 'x', 1), ('a', 'un', 'y', 1)])

    def test_norme_absente_trois_fois_donne_une_ligne_nombre_3(self):
        lignes = regrouper_manque([NORME, NORME, NORME])
        self.assertEqual(len(lignes), 1)
        self.assertEqual(lignes[0]['code'], 'norme_absente')
        self.assertEqual(lignes[0]['nombre'], 3)
        self.assertEqual(lignes[0]['cible']['onglet'], 'reglages')

    def test_motif_inconnu_garde_tel_quel(self):
        lignes = regrouper_manque(['quelque chose de neuf'])
        self.assertEqual(lignes, [{
            'code': 'divers', 'message': 'quelque chose de neuf',
            'etape': 'resultats', 'cible': {'onglet': 'production',
                                            'champ': ''},
            'gravite': 'info', 'nombre': 1}])

    def test_rien_ne_se_perd(self):
        brut = [NORME, 'simulation périmée : le document a changé',
                'autre', NORME, 'autre']
        lignes = regrouper_manque(brut)
        self.assertEqual(sum(ligne['nombre'] for ligne in lignes), len(brut))

    def test_simulation_perimee_et_production_non_calculee_ne_comptent_qu_un_point(self):
        """N6 (lot 11) - une simulation périmée sert DEUX avertissements pour la même
        cause (le motif de péremption et « la production n'est pas encore calculée ») :
        le rail comptait 2 « à régler » avant la visite de l'étape Résultats, 1 après
        (le Verdict et l'écran en comptent 1). Un seul point à régler."""
        lignes = regrouper_manque([
            'simulation périmée : le document a changé depuis le calcul',
            "La production n'est pas encore calculée : lancez la simulation "
            "à l'étape Résultats pour connaître ce que l'installation produira."])
        a_regler = [ligne for ligne in lignes
                    if ligne['etape'] == 'resultats' and ligne['gravite'] == 'a_regler']
        self.assertEqual(sum(ligne['nombre'] for ligne in a_regler), 1)
        self.assertEqual([ligne['code'] for ligne in a_regler], ['simulation_perimee'])

    def test_vide(self):
        self.assertEqual(regrouper_manque(None), [])
        self.assertEqual(regrouper_manque(['', None]), [])

    def test_textes_servis_en_phrases_simples_et_toujours_ranges(self):
        """ACAL1338 — les phrases SERVIES (constantes des services) ne portent ni sigle
        de norme ni terme de bureau d'études, et chacune garde son code et sa cible."""
        from apps.calepinage.services import electrique, ombrage_chaines
        from apps.calepinage.services.norme import norme_applicable

        sans_norme = norme_applicable({'imagerie': {'pays': 'ma'}, 'norme_electrique': {}})
        production = ("La production n'est pas encore calculée : lancez la simulation "
                      "à l'étape Résultats pour connaître ce que l'installation produira.")
        attendus = {sans_norme['motif']: ('norme_absente', 'reglages'),
                    production: ('production_non_simulee', 'production'),
                    electrique.MENTION_NON_SOURCEE: ('coefficients_non_sources', 'reglages'),
                    ombrage_chaines.MOTIF_SANS_ACCES: ('acces_solaire_absent', 'production')}
        for message, (code, onglet) in attendus.items():
            for jargon in ('OMIS', 'NF C 15-100', 'UTE C 15-712-1', 'silence est explicite',
                           'non sourcées', 'TSRF', 'TOF'):
                self.assertNotIn(jargon, message)
            ligne, = regrouper_manque([message])
            self.assertEqual((ligne['code'], ligne['cible']['onglet']), (code, onglet), message)
        self.assertIn('Choisissez une norme dans les réglages', sans_norme['motif'])

    def test_le_rail_compte_les_memes_lignes_que_la_pastille(self):
        """ACAL1539 — l'étape Électrique du rail compte les contrôles à
        régler de « Prêt à envoyer ? » (mutant : compter les motifs ⇒ échec)."""
        def controle(code, etat, onglet='schema'):
            return {'code': code, 'libelle': code, 'etat': etat,
                    # R42-11 (reste a) — une phrase PAR contrôle : deux phrases identiques font une ligne.
                    'valeur_texte': 'v', 'cause': 'cause de %s' % code, 'geste': '',
                    'cible': {'etape': 'electrique', 'onglet': onglet,
                              'champ': ''}, 'seuil_source': None}
        controles = [controle('verdict_electrique', 'a_regler',
                              'verdict-electrique'),
                     controle('chutes_tension', 'a_regler',
                              'cheminement-cables'),
                     controle('tension_froid', 'bloquant'),
                     controle('ratio_dc_ac', 'info'),
                     controle('materiel_designe', 'ok', 'materiel')]
        brut = [NORME, NORME, 'ratio DC/AC de 1,42 au-dessus de la borne',
                'longueur de chaîne hors plage',
                'simulation périmée : le document a changé']
        lignes = regrouper_manque(brut, controles_electriques=controles)
        pastille = sum(c['etat'] in ('bloquant', 'a_regler')
                       for c in controles)
        rail = sum(ligne['nombre'] for ligne in lignes
                   if ligne['etape'] == 'electrique'
                   and ligne['gravite'] != 'info')
        self.assertEqual(rail, pastille)
        self.assertEqual(rail, 3)
        tension, = [ligne for ligne in lignes
                    if ligne['code'] == 'tension_froid']
        self.assertEqual(tension['gravite'], 'bloquant')
        modele = CONTRAT['exemple']['manque'][0]
        self.assertEqual(sorted(tension), sorted(modele))
        # Les autres étapes gardent leurs avertissements regroupés.
        self.assertIn('simulation_perimee', [ligne['code'] for ligne in lignes])

    def test_obstacles_poses_sans_ombre_enregistree_ne_disent_pas_aucune_ombre(self):
        """T4-U1-023 — toit à cheminée de 1,5 m et bâtiment voisin de 6 m, aucune
        lecture d'ombre enregistrée : la ligne servie NOMME les objets qui portent
        une ombre et le geste, jamais « acces_solaire_absent » (que l'écran lit
        « Aucune ombre n'est signalée »). Sans objet haut, la ligne reste celle d'avant."""
        from apps.calepinage.services.ombrage_chaines import MOTIF_SANS_ACCES

        layout = {'version': 2, 'zones': [
            {'id': 'sud', 'label': 'Pan sud', 'obstacles': [
                {'id': 'o1', 'type': 'cheminee', 'lengthM': 0.8, 'widthM': 0.8,
                 'heightM': 1.5},
                {'id': 'o2', 'type': 'antenne'}]},
            {'id': 'nord', 'label': 'Pan nord', 'obstacles': []}],
            'environment': [{'id': 'b1', 'kind': 'batiment', 'heightM': 6.0,
                             'lengthM': 8.0, 'widthM': 5.0}]}
        ligne, = regrouper_manque([MOTIF_SANS_ACCES], layout=layout)
        self.assertEqual(ligne['code'], 'ombres_non_mesurees')
        self.assertEqual(ligne['gravite'], 'a_regler')
        self.assertEqual(ligne['etape'], 'resultats')
        self.assertEqual(ligne['message'],
                         'Ce toit porte 1 obstacle et 1 objet voisin qui font de '
                         'l’ombre, pas encore comptée dans la production simulée : ouvrez le '
                         'calcul des ombres du toit, puis relancez la simulation.')
        self.assertNotIn('Aucune ombre', ligne['message'])
        # X2 (cloud4) — un seul objet s'accorde au singulier, et « non comptée » dit OÙ.
        un = {'version': 2, 'zones': [{'id': 'sud', 'obstacles': [{'id': 'o1', 'heightM': 1.5}]}]}
        seule, = regrouper_manque([MOTIF_SANS_ACCES], layout=un)
        self.assertIn('1 obstacle qui fait de l’ombre, pas encore comptée dans la production simulée :',
                      seule['message'])
        plat = {'version': 2, 'zones': [{'id': 'sud', 'obstacles': [
            {'id': 'o2', 'type': 'antenne'}]}]}
        ligne, = regrouper_manque([MOTIF_SANS_ACCES], layout=plat)
        self.assertEqual(ligne['code'], 'acces_solaire_absent')
        ligne, = regrouper_manque([MOTIF_SANS_ACCES])
        self.assertEqual(ligne['code'], 'acces_solaire_absent')

    def test_message_chiffre_nu_porte_son_libelle_et_son_unite(self):
        """Lot 11 : « 2,27 pour 1,35 au plus » ne s'affiche jamais sans dire
        de quelle grandeur il s'agit."""
        def ctl(code, libelle, valeur):
            return {'code': code, 'libelle': libelle, 'etat': 'a_regler',
                    'valeur_texte': valeur, 'cause': '', 'geste': '',
                    'cible': {'etape': 'electrique', 'onglet': 'schema',
                              'champ': ''}, 'seuil_source': None}
        lignes = regrouper_manque([], controles_electriques=[
            ctl('ratio_dc_ac', 'Puissance des panneaux face à l’onduleur',
                '2,27 pour 1,35 au plus (règle du devis)'),
            ctl('norme', 'Norme', 'Aucune norme choisie')])
        ratio, norme = lignes
        # Rejeu L11 C5 — la MÊME phrase que l'écran « Prêt à envoyer ? » (ratio_devis).
        self.assertEqual(
            ratio['message'],
            'Rapport de puissance (kWc des panneaux '
            '÷ kW de l’onduleur) : 2,27 pour 1,35 au plus (règle du devis)')
        self.assertEqual(norme['message'], 'Aucune norme choisie')

    def test_forme_des_lignes_egale_celle_du_contrat(self):
        modele = CONTRAT['exemple']['manque'][0]
        ligne = regrouper_manque([NORME])[0]
        self.assertEqual(sorted(ligne), sorted(modele))
        self.assertEqual(sorted(ligne['cible']), sorted(modele['cible']))
        self.assertIn(ligne['gravite'], ('bloquant', 'a_regler', 'info'))
        self.assertIn(ligne['etape'], ETAPES)


class EtapesTest(unittest.TestCase):
    def test_calepinage_neuf_tout_a_faire(self):
        etats = _etats(toit_fait=False, modules=0)
        self.assertEqual(set(etats.values()), {'a_faire'})
        attendu = [e['cle'] for e in CONTRAT['exemple_vide']['etapes']]
        self.assertEqual(list(etats), attendu)

    def test_ordre_et_cles_du_contrat(self):
        etapes = _etapes_du_parcours(toit_fait=True, modules=1,
                                     verdict='conforme', simule=True,
                                     perime=False, devis_lie=True)
        self.assertEqual([e['cle'] for e in etapes],
                         [e['cle'] for e in CONTRAT['exemple']['etapes']])

    def test_perime_donne_resultats_en_cours(self):
        self.assertEqual(_etats(simule=True, perime=True)['resultats'],
                         'en_cours')

    def test_verdict_bloquant_bloque_l_electrique(self):
        self.assertEqual(_etats(verdict='bloquant')['electrique'], 'bloque')

    def test_verdicts_conforme_alerte_indetermine(self):
        self.assertEqual(_etats(verdict='conforme')['electrique'], 'fait')
        self.assertEqual(_etats(verdict='alerte')['electrique'], 'fait')
        self.assertEqual(_etats(verdict='indetermine')['electrique'],
                         'en_cours')

    def test_electrique_avec_points_a_regler_n_est_jamais_fait(self):
        # Lot 11 : verdict conforme MAIS des contrôles à régler -> en cours.
        self.assertEqual(
            _etats(verdict='conforme', electrique_a_regler=2)['electrique'],
            'en_cours')
        self.assertEqual(
            _etats(verdict='alerte', electrique_a_regler=1)['electrique'],
            'en_cours')
        self.assertEqual(
            _etats(verdict='bloquant', electrique_a_regler=1)['electrique'],
            'bloque')

    def test_sans_panneaux_electrique_a_faire(self):
        etats = _etats(modules=0, verdict='bloquant')
        self.assertEqual(etats['panneaux'], 'a_faire')
        self.assertEqual(etats['electrique'], 'a_faire')

    def test_documents(self):
        self.assertEqual(_etats(devis_lie=True)['documents'], 'fait')
        self.assertEqual(_etats(simule=True)['documents'], 'en_cours')
        self.assertEqual(_etats()['documents'], 'a_faire')


if __name__ == '__main__':
    unittest.main()


class ToitSansContourFermeTest(unittest.TestCase):
    """Lot 52 (b4) — un tracé NON refermé puis enregistré cochait l'étape Toit (vu à 390)."""

    CARRE = [[-7.6, 33.59], [-7.599, 33.59], [-7.599, 33.591], [-7.6, 33.591]]

    def _document(self, **zone):
        return {'outline': [[lat, lng] for lng, lat in self.CARRE], 'activeAreaId': 'z1',
                'zones': [{'id': 'z1', 'vertices': self.CARRE, **zone}]}

    def test_un_contour_ouvert_ne_fait_pas_le_toit(self):
        from apps.calepinage.services.layout import layout_decrit_une_geometrie

        for document, fait in ((self._document(contourOuvert=True), False), (self._document(), True)):
            with self.subTest(fait=fait):
                self.assertIs(layout_decrit_une_geometrie(document), fait)
                self.assertEqual(_etats(toit_fait=layout_decrit_une_geometrie(document))['toit'],
                                 'fait' if fait else 'a_faire')


class PompageDansLeRailTest(unittest.TestCase):
    """Lot 11 - un pompage n'a ni onduleur ni chaines MPPT (``controles_electriques`` rend ``[]``) : l'etape
    Electrique du rail ne reste pas « en cours » faute de verdict d'onduleur, et ne dit rien d'un onduleur absent."""

    def test_pompage_sans_verdict_d_onduleur_electrique_fait_au_devis(self):
        self.assertEqual(_etats(verdict='indetermine', pompage=True, devis_lie=True)['electrique'], 'fait')
        # P99-06 - sans devis, jamais « fait ».
        self.assertEqual(_etats(verdict='indetermine', pompage=True)['electrique'], 'a_faire')

    def test_un_champ_au_sol_vaut_un_toit_dessine(self):
        from apps.calepinage.services.parcours_guide import _porte_un_champ_au_sol

        self.assertTrue(_porte_un_champ_au_sol({'zones': [], 'poseSurfaces': [{'kind': 'sol'}]}))
        self.assertFalse(_porte_un_champ_au_sol({'poseSurfaces': [{'kind': 'ombriere'}]}))
        self.assertFalse(_porte_un_champ_au_sol(None))

    def test_pompage_sans_panneau_reste_a_faire(self):
        self.assertEqual(_etats(modules=0, pompage=True)['electrique'], 'a_faire')

    def test_pompage_avec_un_point_a_regler_reste_en_cours(self):
        self.assertEqual(
            _etats(verdict='indetermine', pompage=True, electrique_a_regler=1)['electrique'], 'en_cours')

    def test_hors_pompage_le_verdict_indetermine_reste_en_cours(self):
        self.assertEqual(_etats(verdict='indetermine')['electrique'], 'en_cours')

    def test_etat_du_parcours_d_un_pompage_n_evalue_pas_d_onduleur_et_ne_le_reclame_pas(self):
        from unittest import mock

        from apps.calepinage.services import parcours_guide

        calepinage = mock.Mock(roof_layout={'zones': []}, devis_id=None)
        servi = {'pose': {'total_modules': 12},
                 'avertissements': ['onduleur non désigné : le dimensionnement électrique est OMIS']}
        patches = [
            mock.patch('apps.calepinage.selectors.resultat_servi', return_value=servi),
            mock.patch('apps.calepinage.services.electrique.evaluation_electrique',
                       side_effect=AssertionError("pas d'onduleur à évaluer pour un pompage")),
            mock.patch('apps.calepinage.services.layout.layout_decrit_une_geometrie', return_value=True),
            mock.patch('apps.calepinage.services.pret_a_envoyer._pompage', return_value=True),
            mock.patch('apps.calepinage.services.pret_a_envoyer.agreger', return_value={'controles': []}),
        ]
        with contextlib.ExitStack() as pile:
            for patch in patches:
                pile.enter_context(patch)
            etat = parcours_guide.etat_du_parcours(calepinage)
        electrique = {e['cle']: e['etat'] for e in etat['etapes']}['electrique']
        self.assertEqual(electrique, 'a_faire')
        self.assertEqual([m for m in etat['manque'] if m['etape'] == 'electrique'], [])

    def test_omb_proches_un_objet_haut_est_dit_a_compter_avant_toute_simulation(self):
        from unittest import mock

        from apps.calepinage.services import parcours_guide

        cheminee = {'zones': [{'id': 'z1', 'obstacles': [{'id': 'o1', 'type': 'cheminee', 'heightM': 3}]}]}
        patches = [
            mock.patch('apps.calepinage.selectors.resultat_servi', return_value={}),
            mock.patch('apps.calepinage.services.layout.layout_decrit_une_geometrie', return_value=True),
            mock.patch('apps.calepinage.services.pret_a_envoyer._pompage', return_value=False),
            mock.patch('apps.calepinage.services.pret_a_envoyer.agreger', return_value={'controles': []}),
        ]
        with contextlib.ExitStack() as pile:
            for patch in patches:
                pile.enter_context(patch)
            for layout, attendu in ((cheminee, True), ({'zones': []}, False)):
                etat = parcours_guide.etat_du_parcours(mock.Mock(roof_layout=layout, devis_id=None))
                self.assertIs(etat['ombres_a_compter'], attendu)
                self.assertEqual(set(etat), set(CONTRAT['exemple']))


class AvertissementsServisNonFusionnesTest(unittest.TestCase):
    """ACAL1623 — ce que sert ``GET parcours/`` (``etat_du_parcours``) lit le résultat
    RÉEL d'une simulation rejouée : la phrase « hors de la plage vraisemblable » ne se
    fond jamais dans une ligne « × n » d'un autre texte."""

    def _etat(self, reglages):
        import copy
        from unittest import mock

        from apps.calepinage.services import parcours_guide
        from apps.calepinage.services.electrique import CLE_SIMULATION, resultat_calepinage
        from apps.calepinage.services.simulation import simuler_calepinage

        from .test_calx5_simulation import LAYOUT, MATERIEL, _Calepinage, _ClientRejoue
        from .test_calx70_resultat_sert_la_simulation import _Calepinage as _Pivot

        pivot = _Pivot(copy.deepcopy(LAYOUT))
        empreinte = resultat_calepinage(pivot, materiel=MATERIEL)['hash_entree']
        blocs = simuler_calepinage(
            _Calepinage(layout=copy.deepcopy(LAYOUT)), client=_ClientRejoue(),
            materiel=MATERIEL, reglages=reglages, enregistrer=False)['blocs']
        blocs[CLE_SIMULATION]['hash_entree'] = empreinte
        pivot.resultat = blocs
        pivot.devis_id = None
        with contextlib.ExitStack() as pile:
            pile.enter_context(mock.patch(
                'apps.calepinage.selectors.resultat_servi',
                side_effect=lambda cal, **_: resultat_calepinage(cal, materiel=MATERIEL)))
            pile.enter_context(mock.patch(
                'apps.calepinage.services.pret_a_envoyer._pompage', return_value=False))
            pile.enter_context(mock.patch(
                'apps.calepinage.services.electrique.evaluation_electrique',
                return_value={'verdict': 'indetermine'}))
            pile.enter_context(mock.patch(
                'apps.calepinage.services.pret_a_envoyer.agreger', return_value={'controles': []}))
            return parcours_guide.etat_du_parcours(pivot)

    def test_ACAL1623_la_phrase_vraisemblable_est_servie_dans_manque_puis_disparait(self):
        import copy

        from .test_calx5_simulation import REGLAGES

        avec = copy.deepcopy(REGLAGES)
        avec['simulation']['rendement_specifique_max_kwh_kwc'] = {
            'valeur': 1.0, 'source': 'Saisie', 'reference': 'Cas ACAL1623'}
        textes = [m['message'] for m in self._etat(avec)['manque']]
        self.assertEqual(sum('hors de la plage vraisemblable' in t for t in textes), 1, textes)
        ligne, = [m for m in self._etat(avec)['manque'] if 'vraisemblable' in m['message']]
        self.assertEqual((ligne['code'], ligne['nombre']), ('rendement_invraisemblable', 1))
        sans = [m['message'] for m in self._etat(REGLAGES)['manque']]
        self.assertFalse([t for t in sans if 'vraisemblable' in t], sans)

    def test_ACAL1623_deux_textes_differents_ne_sont_jamais_fusionnes(self):
        lignes = regrouper_manque(['premier texte inconnu', 'second texte inconnu',
                                   'premier texte inconnu'])
        self.assertEqual([(m['message'], m['nombre']) for m in lignes],
                         [('premier texte inconnu', 2), ('second texte inconnu', 1)])


_CIBLE_MATERIEL = {'onglet': 'materiel-electrique', 'champ': ''}


class FicheIncompleteNommeeTest(unittest.TestCase):
    """R41-24 (rejeu 4) — « Pour un résultat complet » déplié répétait une même phrase, donnait deux chemins pour
    une même correction et dix liens vers l'onglet Production : chaque valeur absente d'une fiche technique est UNE
    ligne qui la NOMME (code de la fiche, jamais ``divers``), la cible est celle des contrôles électriques (onglet
    Matériel électrique) et la phrase ne répète ni un chemin ni le même geste par valeur."""

    def test_une_ligne_par_valeur_nommee_par_sa_valeur(self):
        lignes = regrouper_manque(['module : tension à vide (Voc)', 'module : courant de court-circuit (Isc)',
                                   'onduleur : haut de plage MPPT', 'module : tension à vide (Voc)',
                                   'module « Panneau A » : puissance crête (Pmax)'], controles_electriques=[])
        self.assertEqual([(m['code'], m['message'], m['nombre']) for m in lignes], [
            # R42-11 — sous le nom du catalogue, où la valeur se saisit (le même que le contrôle du ratio).
            ('fiche_panneau', 'Tension circuit ouvert — Voc (V) du panneau', 2),
            ('fiche_panneau', 'Courant court-circuit — Isc (A) du panneau', 1),
            ('fiche_onduleur', 'Plage MPPT — tension maxi (V) de l’onduleur', 1),
            ('fiche_panneau', 'Puissance crête (Wc) du panneau « Panneau A »', 1)])
        self.assertEqual({(m['etape'], m['gravite']) for m in lignes}, {('resultats', 'info')})
        self.assertEqual({tuple(sorted(m['cible'].items())) for m in lignes},
                         {(('champ', ''), ('onglet', 'materiel-electrique'))})
        self.assertEqual(sorted(lignes[0]), sorted(CONTRAT['exemple']['manque'][0]))

    def test_aucun_onduleur_designe_n_est_pas_une_valeur_de_fiche(self):
        ligne, = regrouper_manque(["onduleur : aucun onduleur désigné — désignez-le dans l'onglet Matériel électrique"])
        self.assertEqual(ligne['code'], 'divers')

    def test_coefficients_non_sources_une_ligne_par_coefficient_sans_cle_technique(self):
        texte = ("Coefficients de température non sourcés sur la fiche de Panneau A (« temp_coeff_voc_pct_c » — "
                 "coefficient de la tension à vide (β Voc) : -0,290 %/°C, « temp_coeff_pmax_pct_c » — coefficient "
                 "de la puissance crête (γ Pmax) : -0,350 %/°C). Ces valeurs sont les défauts du noyau, pas des "
                 "données constructeur.")
        lignes = regrouper_manque([texte])
        self.assertEqual([(m['code'], m['message']) for m in lignes], [
            ('fiche_panneau', 'Coefficient de température Voc (%/°C) du panneau « Panneau A » : '
                              'valeur supposée -0,290 %/°C'),
            ('fiche_panneau', 'Coefficient de température Pmax (%/°C) du panneau « Panneau A » : '
                              'valeur supposée -0,350 %/°C')])
        self.assertNotIn('temp_coeff', ' '.join(m['message'] for m in lignes))

    def _controle(self, code, valeur_texte, cause=''):
        return {'code': code, 'libelle': 'Rapport de puissance', 'etat': 'a_regler', 'valeur_texte': valeur_texte,
                'cause': cause, 'geste': '', 'seuil_source': None,
                'cible': {'etape': 'electrique', 'onglet': 'materiel-electrique', 'champ': ''}}

    def test_ratio_non_calcule_nomme_chaque_valeur_une_fois_sans_repeter_le_chemin(self):
        fragment = ("« %s » non renseigné(e) sur la fiche technique %s — complétez la fiche technique du produit "
                    "(Stock → Catalogue).")
        texte = 'Non calculé : ' + ' ; '.join(fragment % v for v in (
            ('Tension à vide', 'du panneau'), ('Courant de court-circuit', 'du panneau'),
            ('Tension max MPPT', "de l'onduleur")))
        # R42-11 — un ratio non calculé faute de fiche EST une demande de fiche : son code, chaque valeur nommée une
        # fois ; le contrôle reste UNE ligne de l'étape Électrique (le compte de la pastille).
        ligne, *valeurs = regrouper_manque([], controles_electriques=[self._controle('ratio_dc_ac', texte)])
        self.assertEqual(ligne['message'], 'Fiche du panneau incomplète : tension à vide, courant de court-circuit ; '
                                           'fiche de l’onduleur incomplète : tension max MPPT')
        self.assertEqual((ligne['code'], ligne['gravite'], ligne['etape']), ('fiche_panneau', 'a_regler', 'electrique'))
        self.assertEqual([(m['code'], m['message'], m['etape']) for m in valeurs], [
            ('fiche_panneau', 'Tension à vide du panneau', 'resultats'),
            ('fiche_panneau', 'Courant de court-circuit du panneau', 'resultats'),
            ('fiche_onduleur', 'Tension max MPPT de l’onduleur', 'resultats')])

    def test_R42_11_la_fiche_du_panneau_demandee_sous_son_code_chaque_valeur_une_fois_sous_le_nom_du_catalogue(self):
        """R42-11 (rejeu 6) — entrées RÉELLES (chaîne serveur pure exécutée hors base : panneau sans Voc, sans
        coefficients de température ni tolérance ; onduleur sans rendement). La fiche du panneau était demandée sous
        trois codes (``fiche_panneau``, ``ratio_dc_ac``, ``divers`` « Longueur des chaînes à confirmer »), la même
        valeur sous deux noms, les coefficients seulement dans la ligne du ratio."""
        norme = ("Aucune norme électrique n'est choisie : les câbles et les protections ne sont pas calculés. "
                 "Choisissez une norme dans les réglages du calepinage de votre société pour les calculer.")
        avertissements = [
            "L'ombre sur chaque panneau n'est pas encore calculée : l'écart d'ombre entre les chaînes n'est pas "
            "connu. Lancez le calcul des ombres du toit pour le connaître (un panneau non calculé n'est pas un "
            "panneau sans ombre).",
            norme,
            "Longueur des chaînes à confirmer : la fiche du module et celle de l'onduleur ne permettent pas encore "
            "de la vérifier — complétez-les",
            'module : tension à vide (Voc)',
            'températures habituelles supposées : celles du site ne sont pas connues',
            "La production n'est pas encore calculée : lancez la simulation à l'étape Résultats pour connaître ce "
            "que l'installation produira."]
        vente = ("« %s » non renseigné(e) sur la fiche technique du panneau — complétez la fiche technique du "
                 "produit (Stock → Catalogue).")
        cible = lambda onglet: {'etape': 'electrique', 'onglet': onglet, 'champ': ''}  # noqa: E731
        controles = [
            dict(self._controle('verdict_electrique', 'À compléter', cause=norme), cible=cible('verdict-electrique')),
            self._controle('materiel_designe', 'Fiche incomplète : tension à vide (Voc) du module',
                           cause='module : tension à vide (Voc)'),
            self._controle('ratio_dc_ac', 'Non calculé : ' + ' ; '.join(vente % v for v in (
                'tension circuit ouvert — Voc (V)', 'coefficient de température Voc (%/°C)',
                'coefficient de température Pmax (%/°C)'))),
            dict(self._controle('terre_protections', '1 point', cause=norme), cible=cible('decisions-electriques')),
            dict(self._controle('compatibilite', 'Non vérifiable : matériel non désigné'), etat='info')]
        manque = regrouper_manque(avertissements, controles_electriques=controles)
        # Le rail compte toujours les lignes de la pastille : 4 contrôles à régler, 4 lignes de l'étape Électrique.
        self.assertEqual(sum(m['nombre'] for m in manque if m['etape'] == 'electrique' and m['gravite'] != 'info'), 4)
        demandes = [m['code'] for m in manque if 'fiche du module' in m['message'].lower()
                    or 'fiche du panneau' in m['message'].lower()]
        self.assertEqual(set(demandes), {'fiche_panneau'}, manque)
        self.assertEqual([m['message'] for m in manque if m['code'] == 'fiche_panneau' and m['etape'] == 'resultats'], [
            'Tension circuit ouvert — Voc (V) du panneau', 'Coefficient de température Voc (%/°C) du panneau',
            'Coefficient de température Pmax (%/°C) du panneau'])
        self.assertNotIn('Stock →', ' '.join(m['message'] for m in manque))

    def test_acal2151_l_omission_de_la_terre_dite_par_son_controle_une_seule_ligne(self):
        """ACAL2151 — l'onglet Production listait « Aucune chaîne calculée : la check-list de terre n'a pas d'objet »
        deux fois : la cause du contrôle de la terre (à régler, onglet des décisions) et l'omission brute du résultat
        (en minuscule, ``divers`` vers Production). Une ligne, celle du contrôle ; une autre omission reste."""
        terre = "aucune chaîne calculée : la check-list de terre n'a pas d'objet"
        cables = "aucune chaîne calculée : il n'y a pas de liaison à dimensionner"
        cible = {'etape': 'electrique', 'onglet': 'decisions-electriques', 'champ': ''}
        controles = [dict(self._controle('terre_protections', '1 point', cause=terre[:1].upper() + terre[1:]),
                          cible=cible)]
        manque = regrouper_manque([terre, cables], controles_electriques=controles)
        dites = [m for m in manque if m['message'].casefold() == terre]
        self.assertEqual(len(dites), 1, manque)
        self.assertEqual((dites[0]['etape'], dites[0]['cible']['onglet']), ('electrique', 'decisions-electriques'))
        self.assertEqual([m['message'] for m in manque if m['message'] == cables], [cables])
        # Sans contrôles servis (lecteurs historiques), l'omission garde sa ligne.
        self.assertEqual(len([m for m in regrouper_manque([terre]) if m['message'] == terre]), 1)

    def test_R42_11_la_phrase_de_norme_de_deux_controles_une_ligne_vers_le_choix_de_la_norme(self):
        """R42-11 (reste a) — le Dossier électrique et la Terre servaient LA MÊME phrase (``norme.MOTIF_SANS_NORME``)
        vers deux onglets dont aucun ne porte la norme (réglage société, ``ReglagesNorme.jsx`` ``id="norme"``) : UNE
        ligne, la destination que nomme la phrase (``MOTIFS`` : réglages, champ ``norme``), ``nombre`` = contrôles
        fondus (le compte de la pastille), la pire gravité, l'étape Électrique."""
        from apps.calepinage.services.norme import MOTIF_SANS_NORME

        norme = MOTIF_SANS_NORME % ''
        cible = lambda onglet: {'etape': 'electrique', 'onglet': onglet, 'champ': ''}  # noqa: E731
        controles = [
            dict(self._controle('verdict_electrique', 'À compléter', cause=norme), cible=cible('verdict-electrique')),
            dict(self._controle('chutes_tension', '1 point', cause='Tracez'), cible=cible('cheminement-cables')),
            dict(self._controle('terre_protections', '1 point', cause=norme), cible=cible('decisions-electriques'),
                 etat='bloquant')]
        manque = regrouper_manque([norme], controles_electriques=controles)
        ligne, = [m for m in manque if m['message'] == norme]
        self.assertEqual(ligne, {'code': 'norme_absente', 'message': norme, 'etape': 'electrique',
                                 'cible': {'onglet': 'reglages', 'champ': 'norme'}, 'gravite': 'bloquant',
                                 'nombre': 2})
        self.assertEqual(sum(m['nombre'] for m in manque if m['etape'] == 'electrique'), 3)
        seul, = regrouper_manque([], controles_electriques=controles[2:])
        self.assertEqual((seul['code'], seul['cible'], seul['nombre']),
                         ('norme_absente', {'onglet': 'reglages', 'champ': 'norme'}, 1))

    def test_R42_11_les_noms_du_catalogue_ne_derivent_pas_de_ceux_du_controle_du_ratio(self):
        """R42-11 (reste b) — le nom d'une valeur est, clé pour clé, celui que sert la vente (alignée sur la fiche
        produit du catalogue) : un libellé changé d'un côté seulement fait lire deux noms pour un même trou."""
        from apps.calepinage.services.parcours_guide import _NOM_AU_CATALOGUE
        from apps.ventes.electrical_service import VARIABLES_MODULE_REQUISES, VARIABLES_ONDULEUR_REQUISES

        source = dict(VARIABLES_MODULE_REQUISES + VARIABLES_ONDULEUR_REQUISES)
        self.assertEqual(_NOM_AU_CATALOGUE, {cle: source.get(cle) for cle in _NOM_AU_CATALOGUE})
        self.assertEqual(set(_NOM_AU_CATALOGUE), set(source) - {'phases'})

    def test_R42_11_la_fiche_mene_a_la_fiche_du_produit_designe_jamais_a_celle_d_un_autre_modele(self):
        """R42-11 (reste c) — le produit DÉSIGNÉ (``resoudre_materiel`` : de la société du calepinage) est servi dans
        la cible des lignes de SA fiche ; inconnu, ou la ligne nomme un autre modèle : la cible reste sans produit."""
        materiel = {'produits': {'module': 7, 'onduleur': None}, 'designations': {'module': 'Marque P550'}}
        avertissements = ['module : tension à vide (Voc)', 'onduleur : haut de plage MPPT',
                          'module « Marque P550 » : puissance crête (Pmax)',
                          'module « Autre » : puissance crête (Pmax)']
        lignes = regrouper_manque(avertissements, controles_electriques=[], materiel=materiel)
        vers_la_fiche = {'onglet': 'materiel-electrique', 'champ': '', 'produit_id': 7, 'produit_nom': 'Marque P550'}
        self.assertEqual([m['cible'] for m in lignes], [
            {**vers_la_fiche, 'champ': 'voc_v'}, _CIBLE_MATERIEL,  # ACAL700 — la clé de la valeur, avec le produit
            {**vers_la_fiche, 'champ': 'pmax_wc'}, _CIBLE_MATERIEL])
        self.assertEqual([m['cible'] for m in regrouper_manque(avertissements[:1])], [_CIBLE_MATERIEL])

    def test_ACAL700_la_ligne_du_panneau_sert_la_cle_de_fiche_qui_manque(self):
        materiel = {'produits': {'module': 7, 'onduleur': 9}, 'designations': {}}
        coefficients = ('Coefficients de température non sourcés sur la fiche de ce module (« temp_coeff_voc_pct_c » '
                        '— coefficient de la tension à vide (β Voc) : -0,25 %/°C). Le reste.')
        lignes = regrouper_manque([coefficients, 'module : courant de court-circuit (Isc)',
                                   'onduleur : haut de plage MPPT'], controles_electriques=[], materiel=materiel)
        self.assertEqual([(m['code'], m['cible']['champ']) for m in lignes], [
            ('fiche_panneau', 'temp_coeff_voc_pct_c'), ('fiche_panneau', 'isc_a'), ('fiche_onduleur', '')])
        for ligne in lignes:
            self.assertEqual(set(ligne), {'code', 'message', 'etape', 'cible', 'gravite', 'nombre'})

    def test_R42_11_le_parcours_sert_le_materiel_du_rapport_des_controles(self):
        from unittest import mock

        from apps.calepinage.services import parcours_guide

        servi = {'pose': {'total_modules': 12}, 'avertissements': ['onduleur : haut de plage MPPT']}
        materiel = {'produits': {'module': 7, 'onduleur': 9}, 'designations': {'onduleur': 'Marque O5'}}
        a = 'apps.calepinage.services.'
        patches = [mock.patch('apps.calepinage.selectors.resultat_servi', return_value=servi),
                   mock.patch(a + 'electrique.evaluation_electrique', return_value={'verdict': 'conforme'}),
                   mock.patch(a + 'layout.layout_decrit_une_geometrie', return_value=True),
                   mock.patch(a + 'pret_a_envoyer._pompage', return_value=False),
                   mock.patch(a + 'pret_a_envoyer.controles_electriques', return_value=[]),
                   mock.patch(a + 'pret_a_envoyer.controle_compatibilite', return_value=[]),
                   mock.patch(a + 'pret_a_envoyer._rapport', return_value=({}, None, materiel))]
        with contextlib.ExitStack() as pile:
            for patch in patches:
                pile.enter_context(patch)
            ligne, = parcours_guide.etat_du_parcours(mock.Mock(roof_layout={}, devis_id=None, pk=1))['manque']
        self.assertEqual(ligne['cible'], {**_CIBLE_MATERIEL, 'produit_id': 9, 'produit_nom': 'Marque O5'})

    def test_fiche_incomplete_du_controle_rejoint_la_fiche_et_nomme_ses_valeurs(self):
        controle = self._controle('materiel_designe', 'Fiche incomplète : tension à vide (Voc) du module',
                                  cause='module : tension à vide (Voc) ; module : courant de court-circuit (Isc)')
        ligne, *_ = regrouper_manque([], controles_electriques=[controle])
        self.assertEqual((ligne['code'], ligne['message'], ligne['gravite'], ligne['etape']), (
            'fiche_panneau', 'Fiche du panneau incomplète : tension circuit ouvert — Voc (V), courant court-circuit — '
            'Isc (A)', 'a_regler', 'electrique'))
        non_designe = self._controle('materiel_designe', 'Non désigné', cause='Module non désigné — choisissez-le')
        self.assertEqual(regrouper_manque([], controles_electriques=[non_designe])[0]['code'], 'materiel_designe')


_PHRASE_SANS_FICHE = ("%s de la conception (%s) n'a pas encore de fiche technique — complétez-la dans le catalogue, "
                      "sur la fiche du produit, ou désignez-en un autre dans l’onglet Matériel électrique%s")
_DE_LA_VENTE = {'module': 'du panneau', 'onduleur': "de l'onduleur"}


class MaterielSansFicheTest(unittest.TestCase):
    """R42-11 (rejeu 7) — entrées de la chaîne serveur exécutée hors base (conception : un panneau, ou un onduleur, SANS
    fiche technique). Sa fiche était demandée par trois lignes : ``materiel_designe`` (« … dans Paramètres > Données
    … »), ``fiche_panneau`` (le ratio, « 7 valeurs ») et ``divers`` (la même phrase, « valeurs supposées ») ; le lien
    menait à la fiche du module POSÉ, ou au catalogue. UNE ligne, chaque valeur une fois, vers LA fiche du produit de
    la conception ; le rail compte toujours les lignes de la pastille."""

    _CAS = {'module': ('Le module', 'Marque Panneau 500', 7, ' (le module posé sert en attendant)',
                       ['module : tension à vide (Voc)', 'module : puissance crête (Pmax)'],
                       ('puissance crête (Wc)', 'tension circuit ouvert — Voc (V)',
                        'coefficient de température Voc (%/°C)')),
            'onduleur': ("L'onduleur", 'Marque Onduleur 10K', 9, '', ['onduleur : haut de plage MPPT'],
                         ('puissance AC (kW)', 'plage MPPT — tension maxi (V)'))}

    def _entrees(self, role, pose):
        sujet, nom, produit, en_attendant, valeurs, du_ratio = self._CAS[role]
        phrase = _PHRASE_SANS_FICHE % (sujet, nom, en_attendant)
        controle = FicheIncompleteNommeeTest._controle
        vente = ("« %s » non renseigné(e) sur la fiche technique %s — complétez la fiche technique du produit "
                 "(Stock → Catalogue).")
        ratio = 'Non calculé : ' + ' ; '.join(vente % (v, _DE_LA_VENTE[role]) for v in du_ratio)
        controles = [
            dict(controle(self, 'verdict_electrique', 'À compléter', cause=NORME),
                 cible={'etape': 'electrique', 'onglet': 'verdict-electrique', 'champ': ''}),
            controle(self, 'materiel_designe', 'Non désigné', cause=phrase),
            controle(self, 'ratio_dc_ac', ratio)]
        materiel = {'produits': {role: pose}, 'designations': {role: 'Autre Modèle' if pose else ''},
                    'absents': (phrase,),
                    'sans_fiche': {role: {'produit_id': produit, 'designation': nom, 'avertissement': phrase}}}
        return [NORME, phrase] + valeurs, controles, materiel

    def test_R42_11_materiel_sans_fiche_une_seule_ligne_vers_sa_fiche(self):
        attendu = {
            'module': ('fiche_panneau', "Le panneau « Marque Panneau 500 » n'a pas encore de fiche technique — à "
                                        "compléter dans le catalogue : tension circuit ouvert — Voc (V), puissance "
                                        "crête (Wc), coefficient de température Voc (%/°C)", 7, 'Marque Panneau 500'),
            'onduleur': ('fiche_onduleur', "L’onduleur « Marque Onduleur 10K » n'a pas encore de fiche technique — à "
                                           "compléter dans le catalogue : plage MPPT — tension maxi (V), puissance AC "
                                           "(kW)", 9, 'Marque Onduleur 10K')}
        for role, (code, message, produit, nom) in attendu.items():
            for pose in (None, produit):
                with self.subTest(role=role, pose=pose):
                    avertissements, controles, materiel = self._entrees(role, pose)
                    manque = regrouper_manque(avertissements, controles_electriques=controles, materiel=materiel)
                    ligne, = [m for m in manque if m['code'] in ('fiche_panneau', 'fiche_onduleur')]
                    # ACAL700 — plusieurs valeurs du panneau manquent : la première dans l'ordre de la fiche.
                    champ = 'pmax_wc' if role == 'module' else ''
                    self.assertEqual(ligne, {'code': code, 'message': message, 'etape': 'electrique',
                                             'cible': {'onglet': 'materiel-electrique', 'champ': champ,
                                                       'produit_id': produit, 'produit_nom': nom},
                                             'gravite': 'a_regler', 'nombre': 2})
                    textes = ' | '.join(m['message'] for m in manque)
                    self.assertNotIn('Paramètres', textes)
                    self.assertEqual(textes.count('fiche technique'), 1, textes)
                    # 3 contrôles à régler (la pastille) : la norme, le matériel et le ratio fondus dans la fiche.
                    self.assertEqual(sum(m['nombre'] for m in manque
                                         if m['etape'] == 'electrique' and m['gravite'] != 'info'), 3)

    def test_R44_8_non_designe_du_repli_rejoint_la_ligne_de_la_fiche(self):
        """R44-8 (rejeu 9)—le contrôle ``materiel_designe`` servi dit la phrase sans fiche ET « module PV non désigné —
        désignez-le dans l'onglet Matériel électrique » : UNE ligne, celle de la fiche du produit."""
        from apps.calepinage.services.electrique import GESTE_DESIGNATION, LIBELLES_ROLES
        for role, code in (('module', 'fiche_panneau'), ('onduleur', 'fiche_onduleur')):
            with self.subTest(role=role):
                avertissements, controles, materiel = self._entrees(role, None)
                absence = '%s non désigné — %s' % (LIBELLES_ROLES[role], GESTE_DESIGNATION)
                controles[1]['cause'] = '%s ; %s' % (controles[1]['cause'], absence)
                manque = regrouper_manque(avertissements, controles_electriques=controles, materiel=materiel)
                textes = ' | '.join(m['message'] for m in manque)
                self.assertEqual([m['code'] for m in manque if m['code'] == 'materiel_designe'], [], textes)
                self.assertNotIn('non désigné', textes)
                ligne, = [m for m in manque if m['code'] == code]
                self.assertEqual(ligne['cible']['produit_id'], self._CAS[role][2])
                self.assertEqual(sum(m['nombre'] for m in manque
                                     if m['etape'] == 'electrique' and m['gravite'] != 'info'), 3)

    def test_R42_11_un_autre_module_pose_garde_sa_fiche_la_conception_la_sienne(self):
        """Le module posé (un AUTRE produit, sa fiche à lui) sert le calcul : ses valeurs restent SES lignes, vers SA
        fiche ; la ligne du panneau sans fiche mène au produit de la conception, jamais au posé."""
        avertissements, controles, materiel = self._entrees('module', 11)
        manque = regrouper_manque(avertissements, controles_electriques=controles, materiel=materiel)
        ids = [(m['message'].split(' ')[:2], m['cible'].get('produit_id')) for m in manque
               if m['code'] == 'fiche_panneau']
        self.assertEqual(ids, [(['Le', 'panneau'], 7), (['Tension', 'circuit'], 11), (['Puissance', 'crête'], 11)])

    def test_R42_11_le_parcours_lit_le_produit_sans_fiche_de_la_conception(self):
        import sys
        import types
        from unittest import mock

        from apps.calepinage.services import parcours_guide

        avertissements, controles, materiel = self._entrees('module', None)
        conception = {'sans_fiche': materiel.pop('sans_fiche')}
        equipements = types.SimpleNamespace(materiel_de_la_conception=lambda calepinage: conception)
        a = 'apps.calepinage.services.'
        patches = [mock.patch.dict(sys.modules, {a + 'equipements': equipements}),
                   mock.patch('apps.calepinage.selectors.resultat_servi',
                              return_value={'pose': {'total_modules': 12}, 'avertissements': avertissements}),
                   mock.patch(a + 'electrique.evaluation_electrique', return_value={'verdict': 'indetermine'}),
                   mock.patch(a + 'layout.layout_decrit_une_geometrie', return_value=True),
                   mock.patch(a + 'pret_a_envoyer._pompage', return_value=False),
                   mock.patch(a + 'pret_a_envoyer.controles_electriques', return_value=controles),
                   mock.patch(a + 'pret_a_envoyer.controle_compatibilite', return_value=[]),
                   mock.patch(a + 'pret_a_envoyer._rapport', return_value=({}, None, materiel))]
        with contextlib.ExitStack() as pile:
            for patch in patches:
                pile.enter_context(patch)
            manque = parcours_guide.etat_du_parcours(mock.Mock(roof_layout={}, devis_id=None, pk=1))['manque']
        ligne, = [m for m in manque if m['code'] == 'fiche_panneau']
        self.assertEqual((ligne['cible']['produit_id'], ligne['nombre']), (7, 2))
