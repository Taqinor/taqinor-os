"""CALX166 — le LID suit la TECHNOLOGIE de cellule, ou se tait.

Aucune base, aucun réseau : une série de deux heures, une fiche produit et
une table société en dur.

Run :
    python manage.py test apps.calepinage.tests.test_calx166_lid
"""
from __future__ import annotations

import unittest

from apps.calepinage.services import etapes
from apps.calepinage.services.chaine_pertes import appliquer_chaine
from apps.calepinage.services.etapes import lid

SERIE = {'pas_minutes': 60,
         'points': [{'p_w': 1000.0}, {'p_w': 3000.0}]}

TABLE = {
    'p-type PERC': {'pct': 1.5, 'source': 'texte',
                    'reference': 'Fiche fournisseur 2026'},
    'N-type TOPCon': {'pct': 0.4, 'source': 'mesure',
                      'reference': 'Mesure atelier'},
}


def contexte_de(*, techno=None, table=None, source='societe'):
    contexte = {}
    if table is not None:
        contexte['reglages_simulation'] = {
            'lid_par_techno': {'valeur': table, 'source': source,
                               'reference': 'Table LID société'}}
    if techno is not None:
        contexte['fiche_module'] = {'techno_cellule': techno}
    return contexte


class OmissionTest(unittest.TestCase):
    """Chaque silence nomme SON champ — jamais un « non calculé » générique."""

    def test_aucune_table_societe_omet_l_etape_en_nommant_la_cle(self):
        rendue, etape = lid.appliquer(SERIE, contexte_de(techno='PERC'))
        self.assertIn('lid_par_techno', etape['motif_omission'])
        self.assertIn("Aucune perte LID n'est saisie", etape['motif_omission'])
        self.assertIs(rendue, SERIE)

    def test_une_fiche_sans_techno_omet_l_etape_en_le_disant(self):
        _, etape = lid.appliquer(SERIE, contexte_de(techno='', table=TABLE))
        self.assertIn('techno_cellule', etape['motif_omission'])
        self.assertIsNone(etape['source'])

    def test_une_fiche_absente_omet_l_etape_de_la_meme_facon(self):
        _, etape = lid.appliquer(SERIE, contexte_de(table=TABLE))
        self.assertIn('techno_cellule', etape['motif_omission'])

    def test_une_techno_hors_table_est_omise_en_citant_la_chaine_lue(self):
        _, etape = lid.appliquer(
            SERIE, contexte_de(techno='HJT bifacial', table=TABLE))
        self.assertIn('« HJT bifacial »', etape['motif_omission'])
        self.assertIn("aucune perte n'est supposée", etape['motif_omission'])

    def test_une_ligne_sans_source_est_refusee_en_nommant_la_technologie(self):
        table = dict(TABLE, **{'HJT': {'pct': 0.6}})
        contexte = contexte_de(techno='HJT', table=table)
        _, etape = lid.appliquer(SERIE, contexte)
        self.assertIn('refusée', etape['motif_omission'])
        self.assertIn('« HJT »', etape['motif_omission'])
        self.assertIn('source', etape['motif_omission'])

    def test_une_ligne_sans_pourcentage_lisible_est_refusee(self):
        table = dict(TABLE, **{'HJT': {'pct': 'un peu', 'source': 'societe'}})
        contexte = contexte_de(techno='HJT', table=table)
        _, etape = lid.appliquer(SERIE, contexte)
        self.assertIn('« HJT »', etape['motif_omission'])
        self.assertIn('pourcentage', etape['motif_omission'])

    def test_la_serie_ressort_intacte_a_chaque_omission(self):
        for contexte in (contexte_de(techno='PERC'),
                         contexte_de(techno='', table=TABLE),
                         contexte_de(techno='HJT bifacial', table=TABLE)):
            rendue, etape = lid.appliquer(SERIE, contexte)
            self.assertTrue(etape['motif_omission'])
            self.assertEqual(etapes.energie_kwh(rendue), 4.0)


class ApplicationTest(unittest.TestCase):
    """La technologie lue choisit la ligne, et la ligne dit sa provenance."""

    def setUp(self):
        self.rendue, self.etape = lid.appliquer(
            SERIE, contexte_de(techno='p-type PERC', table=TABLE))

    def test_la_perte_de_la_ligne_est_appliquee(self):
        self.assertAlmostEqual(etapes.energie_kwh(self.rendue),
                               4.0 * (1 - 0.015), places=9)

    def test_l_entree_dit_la_techno_lue_et_la_ligne_retenue(self):
        self.assertEqual(self.etape['entree']['techno_lue'], 'p-type PERC')
        self.assertEqual(self.etape['entree']['ligne_retenue'],
                         'p-type PERC')
        self.assertEqual(self.etape['entree']['pct'], 1.5)

    def test_la_source_publiee_est_celle_de_la_ligne(self):
        self.assertEqual(self.etape['source'], 'texte')
        self.assertEqual(self.etape['entree']['source_du_reglage'],
                         'societe')

    def test_la_reference_cite_pvsyst(self):
        self.assertIn('PVsyst', self.etape['reference'])
        self.assertIn('type p', self.etape['reference'])

    def test_la_casse_et_la_ponctuation_de_la_fiche_ne_comptent_pas(self):
        _, etape = lid.appliquer(
            SERIE, contexte_de(techno='n_type TOPCON', table=TABLE))
        self.assertEqual(etape['motif_omission'], '')
        self.assertEqual(etape['entree']['ligne_retenue'], 'N-type TOPCon')
        self.assertEqual(etape['entree']['pct'], 0.4)

    def test_la_serie_d_entree_n_est_jamais_modifiee_sur_place(self):
        self.assertEqual(etapes.energie_kwh(SERIE), 4.0)


#: ACAL1968 — la table que pose le profil de départ : quatre lignes, dont « inconnue ».
TABLE_PROFIL = {
    'p-type PERC': TABLE['p-type PERC'],
    'topcon': {'pct': 1.0, 'source': 'texte', 'reference': 'Profil de départ'},
    'inconnue': {'pct': 1.5, 'source': 'texte',
                 'reference': 'Profil de départ'}}


class ModulePoseTest(unittest.TestCase):
    """ACAL1959 — module posé ≠ module par défaut : la LID du module POSÉ est appliquée."""

    def test_la_lid_du_module_pose_est_appliquee(self):
        contexte = contexte_de(techno='p-type PERC', table=TABLE)  # défaut : Jinko PERC
        contexte['fiche_module_pose'] = {'techno_cellule': 'N-type TOPCon'}  # posé : Canadian
        rendue, etape = lid.appliquer(SERIE, contexte)
        self.assertEqual(etape['entree']['techno_lue'], 'N-type TOPCon')
        self.assertAlmostEqual(etapes.energie_kwh(rendue), 4.0 * (1 - 0.004), places=9)

    def test_un_seul_module_le_defaut_est_inchange(self):
        contexte = contexte_de(techno='p-type PERC', table=TABLE)
        rendue, etape = lid.appliquer(SERIE, contexte)
        self.assertEqual(etape['entree']['techno_lue'], 'p-type PERC')
        self.assertAlmostEqual(etapes.energie_kwh(rendue), 4.0 * (1 - 0.015), places=9)


class ModulePoseToutesEtapesTest(unittest.TestCase):
    """ACAL1959 — chaque étape qui lit la fiche du module lit celle du module POSÉ, jamais celle
    du module par défaut : deux fiches aux valeurs différentes, la lecture du défaut rougit."""

    @staticmethod
    def _contexte(pose, defaut, **reste):
        contexte = {'fiche_module': defaut, 'fiche_module_pose': pose}
        contexte.update(reste)
        return contexte

    def _lues(self):
        from apps.calepinage.services.etapes import (
            bifacial, diodes, iam, mismatch_ombrage, mppt, ohmique_dc, onduleur, vieillissement)
        chainage = {'electrique': {'chainage': {'modules_par_chaine': 10}}}
        cables = {'cables': {'cables': [{'repere': ohmique_dc.REPERE_DC,
                                         'section_mm2': 6, 'longueur_m': 20}]}}
        antireflet = iam.CLES_ANTIREFLET[0]
        brins = mismatch_ombrage.CHAMPS_BRINS[0]
        return [
            ('diodes', diodes._sous_chaines,
             self._contexte({diodes.CHAMP_SOUS_CHAINES: 3}, {diodes.CHAMP_SOUS_CHAINES: 2}), 3),
            ('lid', lambda c: lid.appliquer(SERIE, c)[1]['entree']['techno_lue'],
             dict(contexte_de(techno='p-type PERC', table=TABLE),
                  fiche_module_pose={'techno_cellule': 'N-type TOPCon'}), 'N-type TOPCon'),
            ('iam', lambda c: iam._indice(c)['valeur'],
             self._contexte({antireflet: True}, {antireflet: False}), iam.INDICE_VERRE_ANTIREFLET),
            ('mismatch_ombrage', mismatch_ombrage._brins_proteges,
             self._contexte({brins: 4}, {brins: 2}), 4),
            ('onduleur', onduleur._tension_chaine_v,
             self._contexte({'vmp_v': 40.0}, {'vmp_v': 30.0}, **chainage), 400.0),
            ('vieillissement', lambda c: vieillissement._fiches(c)[0]['degradation_annuelle_pct'],
             self._contexte({'degradation_annuelle_pct': 0.4}, {'degradation_annuelle_pct': 0.7}), 0.4),
            # Étapes dont la lecture se prouve par l'omission : la fiche POSÉE manque le champ,
            # la fiche par défaut le porte ; lire le défaut ferait passer la porte.
            ('bifacial', lambda c: bifacial.appliquer(SERIE, c)[1]['motif_omission'],
             self._contexte({'techno_cellule': 'N-type TOPCon'}, {bifacial.CHAMP_BIFACIALITE: 70.0}),
             bifacial.MOTIF_MONOFACIAL),
            ('mppt', lambda c: mppt.appliquer(SERIE, c)[1]['motif_omission'],
             self._contexte({'vmp_v': 40.0}, {mppt.CHAMP_COEFFICIENT: -0.3, 'vmp_v': 30.0}, **chainage),
             mppt.MOTIF_SANS_COEFFICIENT),
            ('ohmique_dc', lambda c: ohmique_dc._liaison_de_chaine(c)['motif_omission'],
             self._contexte({'techno_cellule': 'x'}, {'vmp_v': 30.0}, **cables, **chainage),
             ohmique_dc.MOTIF_SANS_TENSION),
        ]

    def test_chaque_etape_lit_la_fiche_du_module_pose(self):
        for nom, lire, contexte, attendu in self._lues():
            with self.subTest(etape=nom):
                lu = lire(contexte)
                if isinstance(attendu, str):  # le motif d'omission peut y ajouter « Champ manquant »
                    self.assertIn(attendu.strip(), lu)
                else:
                    self.assertEqual(lu, attendu)

    def test_sans_module_pose_le_module_par_defaut_sert(self):
        # Un seul module (le défaut) : rien ne change, la fiche par défaut est lue.
        from apps.calepinage.services.etapes import diodes, fiche_du_module
        defaut = {diodes.CHAMP_SOUS_CHAINES: 2}
        self.assertIs(fiche_du_module({'fiche_module': defaut}), defaut)
        self.assertEqual(diodes._sous_chaines({'fiche_module': defaut}), 2)


class LigneInconnueTest(unittest.TestCase):
    """ACAL1968 (D-ACAL-82) — la ligne « inconnue » sert, DITE supposée, quand la
    fiche ne dit pas sa technologie ou qu'elle n'est pas dans la table."""

    def test_fiche_sans_techno_prend_la_ligne_inconnue_dite_supposee(self):
        rendue, etape = lid.appliquer(
            SERIE, contexte_de(techno='', table=TABLE_PROFIL))
        self.assertEqual(etape['motif_omission'], '')
        self.assertEqual(etape['entree']['ligne_retenue'], 'inconnue')
        self.assertTrue(etape['entree']['supposee'])
        self.assertIn('supposé', etape['entree']['mention'])
        self.assertIn('non dite par la fiche', etape['entree']['mention'])
        self.assertAlmostEqual(etapes.energie_kwh(rendue), 4.0 * (1 - 0.015),
                               places=9)

    def test_fiche_absente_prend_aussi_la_ligne_inconnue(self):
        _, etape = lid.appliquer(SERIE, contexte_de(table=TABLE_PROFIL))
        self.assertTrue(etape['entree']['supposee'])

    def test_techno_hors_table_prend_la_ligne_inconnue_en_citant_la_chaine(self):
        _, etape = lid.appliquer(
            SERIE, contexte_de(techno='Cellules lamellaires',
                               table=TABLE_PROFIL))
        self.assertTrue(etape['entree']['supposee'])
        self.assertIn('« Cellules lamellaires »', etape['entree']['mention'])

    def test_techno_connue_n_est_pas_dite_supposee(self):
        _, etape = lid.appliquer(
            SERIE, contexte_de(techno='p-type PERC', table=TABLE_PROFIL))
        self.assertFalse(etape['entree']['supposee'])
        self.assertEqual(etape['entree']['mention'], '')

    def test_la_fiche_du_catalogue_trouve_sa_ligne_par_ses_mots(self):
        # La fiche réelle dit « N-type TOPCon (Tiger Neo) », pas « topcon ».
        _, etape = lid.appliquer(
            SERIE, contexte_de(techno='N-type TOPCon (Tiger Neo)',
                               table=TABLE_PROFIL))
        self.assertEqual(etape['entree']['ligne_retenue'], 'topcon')
        self.assertEqual(etape['entree']['pct'], 1.0)
        self.assertFalse(etape['entree']['supposee'])

    def test_la_ligne_la_plus_precise_gagne(self):
        table = dict(TABLE_PROFIL, **{'n type topcon': {
            'pct': 0.8, 'source': 'mesure', 'reference': 'Mesure atelier'}})
        _, etape = lid.appliquer(
            SERIE, contexte_de(techno='N-type TOPCon (Tiger Neo)',
                               table=table))
        self.assertEqual(etape['entree']['ligne_retenue'], 'n type topcon')

    def test_sans_ligne_inconnue_les_omissions_d_avant_restent(self):
        _, etape = lid.appliquer(SERIE, contexte_de(techno='', table=TABLE))
        self.assertIn('techno_cellule', etape['motif_omission'])
        _, etape = lid.appliquer(
            SERIE, contexte_de(techno='HJT bifacial', table=TABLE))
        self.assertIn('« HJT bifacial »', etape['motif_omission'])

    def test_une_ligne_inconnue_sans_source_est_refusee(self):
        table = {'inconnue': {'pct': 1.5}}
        _, etape = lid.appliquer(SERIE, contexte_de(techno='', table=table))
        self.assertIn('refusée', etape['motif_omission'])


class DansLaChaineTest(unittest.TestCase):
    """L'étape passe par l'ordonnanceur sans rien lui devoir."""

    def test_l_etape_est_appliquee_et_mesuree(self):
        _, cascade = appliquer_chaine(
            SERIE, contexte_de(techno='p-type PERC', table=TABLE))
        etape = next(e for e in cascade['etapes'] if e['etape'] == 'lid')
        self.assertEqual(etape['motif_omission'], '')
        self.assertEqual(etape['kwh_avant'], 4.0)
        self.assertAlmostEqual(etape['perte_pct'], 1.5, places=3)

    def test_une_chaine_sans_table_omet_l_etape(self):
        _, cascade = appliquer_chaine(SERIE, {})
        etape = next(e for e in cascade['etapes'] if e['etape'] == 'lid')
        self.assertTrue(etape['motif_omission'])
        self.assertIsNone(etape['perte_pct'])


if __name__ == '__main__':
    unittest.main()
