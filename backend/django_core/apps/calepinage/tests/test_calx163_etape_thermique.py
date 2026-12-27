"""CALX163 — l'étape « thermique » chauffe par type de POSE, heure par heure.

Aucune base, aucun réseau : une série de quatre heures, une fiche produit et
une table société en dur dans le fichier — exactement ce que la chaîne verra.

Run :
    python manage.py test apps.calepinage.tests.test_calx163_etape_thermique
"""
from __future__ import annotations

import contextlib
import unittest

from apps.calepinage.services import etapes
from apps.calepinage.services.chaine_pertes import (
    CLES_ETAPE_PUBLIEE, appliquer_chaine)
from apps.calepinage.services.etapes import thermique as etape_thermique
from apps.calepinage.services.thermique import perte_thermique

GAMMA = -0.35

#: Quatre heures de juillet : une nuit et trois heures ensoleillées.
POINTS = [
    {'annee': 2020, 'mois': 7, 'jour': 15, 'heure': 3, 'p_w': 0.0,
     'gi_w_m2': 0.0, 't2m_c': 21.0, 'ws10m': 1.0},
    {'annee': 2020, 'mois': 7, 'jour': 15, 'heure': 10, 'p_w': 3000.0,
     'gi_w_m2': 700.0, 't2m_c': 30.0, 'ws10m': 2.0},
    {'annee': 2020, 'mois': 7, 'jour': 15, 'heure': 12, 'p_w': 4000.0,
     'gi_w_m2': 950.0, 't2m_c': 35.0, 'ws10m': 1.5},
    {'annee': 2020, 'mois': 7, 'jour': 15, 'heure': 16, 'p_w': 2000.0,
     'gi_w_m2': 450.0, 't2m_c': 33.0, 'ws10m': 3.0},
]
SERIE = {'pas_minutes': 60, 'points': POINTS}

FICHE_COMPLETE = {
    'temp_coeff_pmax_pct_c': GAMMA,
    'uc_w_m2k': 29.0,
    'uv_w_m3sk': 0.0,
    'noct_c': 45.0,
}
FICHE_NOCT_SEULE = {'temp_coeff_pmax_pct_c': GAMMA, 'noct_c': 45.0}


def reglage_pose(table):
    """La section « simulation » telle que CALX145 la persiste."""
    return {'thermique_par_pose': {'valeur': table, 'source': 'societe',
                                   'reference': 'Table société'}}


TABLE_SOCIETE = {
    # Une toiture intégrée non ventilée échange MOINS bien : Uc plus faible,
    # donc cellule plus chaude que le même pan relevé sur châssis.
    'integre': {'uc_w_m2k': 20.0, 'uv_w_m3sk': 0.0, 'source': 'texte',
                'reference': 'PV*SOL — Module temperature'},
    'chassis': {'uc_w_m2k': 29.0, 'uv_w_m3sk': 1.2, 'source': 'texte',
                'reference': 'PVsyst — Array thermal losses'},
}


def contexte_de(*, fiche=None, table=None, plans=None):
    contexte = {'fiche_module': dict(fiche or {})}
    if table is not None:
        contexte['reglages_simulation'] = reglage_pose(table)
    if plans is not None:
        contexte['plans'] = plans
    return contexte


def plan(cle='A', **extra):
    base = {'cle': cle, 'inclinaison_deg': 20.0, 'azimut_pvgis_deg': 0.0}
    base.update(extra)
    return base


class OmissionTest(unittest.TestCase):
    """Fiche nue, société muette : l'étape se TAIT, et dit quoi saisir."""

    def test_fiche_nue_et_societe_muette_omettent_l_etape(self):
        _, etape = etape_thermique.appliquer(SERIE, contexte_de())
        self.assertTrue(etape['motif_omission'])
        self.assertIn('thermique', etape['motif_omission'])
        self.assertIsNone(etape['source'])

    def test_la_serie_ressort_intacte_quand_l_etape_s_omet(self):
        rendue, etape = etape_thermique.appliquer(SERIE, contexte_de())
        self.assertTrue(etape['motif_omission'])
        self.assertIs(rendue, SERIE)
        self.assertEqual(etapes.energie_kwh(rendue), 9.0)

    def test_le_motif_de_thermique_py_est_publie_tel_quel(self):
        # ACAL1607 — sans poste forfaitaire SAISI, la phrase « le poste
        # forfaitaire est conservé » est retirée : aucun forfait n'existe.
        _, etape = etape_thermique.appliquer(SERIE, contexte_de())
        attendu = etape_thermique._motif_dit(
            perte_thermique({}, POINTS)['motif'], False)
        self.assertTrue(etape['motif_omission'].startswith(attendu),
                        etape['motif_omission'])
        self.assertNotIn('forfaitaire', etape['motif_omission'])

    def test_le_forfait_n_est_dit_conserve_que_s_il_est_saisi(self):
        contexte = contexte_de(fiche={'uc_w_m2k': 29.0})
        contexte['postes_saisis'] = [{'poste': 'thermique', 'pct': 6.0,
                                      'source': 'societe'}]
        _, etape = etape_thermique.appliquer(SERIE, contexte)
        self.assertIn('temp_coeff_pmax_pct_c', etape['motif_omission'])
        self.assertIn('le forfait saisi est conservé', etape['motif_omission'])

    def test_le_coefficient_de_puissance_manquant_est_nomme(self):
        _, etape = etape_thermique.appliquer(
            SERIE, contexte_de(fiche={'uc_w_m2k': 29.0}))
        self.assertIn('temp_coeff_pmax_pct_c', etape['motif_omission'])

    def test_la_phrase_nomme_le_coefficient_comme_le_champ_de_la_fiche(self):
        # Lot 22 : le motif servi dit le champ avec le mot du formulaire de la fiche produit,
        # jamais sa clé ; la clé ne reste que dans le contrat « Champ manquant ».
        motif = perte_thermique({}, POINTS)['motif']
        self.assertIn('Coefficient de température Pmax', motif)
        self.assertNotIn('temp_coeff_pmax_pct_c', motif)

    def test_sans_uc_ni_noct_les_trois_entrees_possibles_sont_nommees(self):
        _, etape = etape_thermique.appliquer(
            SERIE, contexte_de(fiche={'temp_coeff_pmax_pct_c': GAMMA}))
        self.assertIn('thermique_par_pose', etape['motif_omission'])
        self.assertIn('uc_w_m2k', etape['motif_omission'])
        self.assertIn('noct_c', etape['motif_omission'])

    def test_une_etape_omise_ne_publie_aucun_chiffre(self):
        _, etape = etape_thermique.appliquer(SERIE, contexte_de())
        self.assertIsNone(etape['entree'])
        self.assertIsNone(etape['reference'])
        self.assertFalse(etape['gain'])

    def test_le_module_n_emploie_jamais_de_forfait(self):
        with open(etape_thermique.__file__, encoding='utf-8') as fichier:
            code = fichier.read()
        self.assertNotIn("get('forfait_pct')", code)
        self.assertNotIn('forfait_pct=', code)


class ProvenanceTest(unittest.TestCase):
    """Trois provenances, trois mentions — et elles voyagent dans l'entrée."""

    def test_la_table_societe_prime_et_se_dit_societe(self):
        contexte = contexte_de(fiche=FICHE_COMPLETE, table=TABLE_SOCIETE,
                               plans=[plan(type_pose='intégré')])
        _, etape = etape_thermique.appliquer(SERIE, contexte)
        self.assertEqual(etape['entree']['provenance'], 'societe')
        self.assertEqual(etape['source'], 'societe')
        self.assertEqual(etape['entree']['parametres']['uc_w_m2k'], 20.0)
        self.assertEqual(etape['entree']['reglage_societe']['source'],
                         'texte')

    def test_sans_table_le_uc_de_la_fiche_est_applique_et_annonce(self):
        contexte = contexte_de(fiche=FICHE_COMPLETE, plans=[plan()])
        _, etape = etape_thermique.appliquer(SERIE, contexte)
        self.assertEqual(etape['entree']['provenance'], 'fiche')
        self.assertIn('pose non caractérisée', etape['entree']['mention'])

    def test_sans_uc_la_noct_est_employee_avec_son_avertissement(self):
        contexte = contexte_de(fiche=FICHE_NOCT_SEULE, plans=[plan()])
        _, etape = etape_thermique.appliquer(SERIE, contexte)
        self.assertEqual(etape['entree']['provenance'], 'noct')
        self.assertIn('open-rack', etape['entree']['mention'])
        self.assertIn('sous-estimée', etape['entree']['mention'])

    def test_une_ligne_societe_sans_source_est_ecartee_en_le_disant(self):
        table = {'integre': {'uc_w_m2k': 20.0}}
        contexte = contexte_de(fiche=FICHE_COMPLETE, table=table,
                               plans=[plan(type_pose='integre')])
        _, etape = etape_thermique.appliquer(SERIE, contexte)
        self.assertEqual(etape['entree']['provenance'], 'fiche')
        self.assertIn('ne porte pas sa source', etape['entree']['mention'])

    def test_un_type_de_pose_absent_de_la_table_est_dit(self):
        contexte = contexte_de(fiche=FICHE_COMPLETE, table=TABLE_SOCIETE,
                               plans=[plan(type_pose='ombriere')])
        _, etape = etape_thermique.appliquer(SERIE, contexte)
        self.assertEqual(etape['entree']['provenance'], 'fiche')
        # Lot 22 (reprise R69) — la pose est DITE en mots, pas par sa clé ;
        # l'écart commence sa phrase après la mention de provenance.
        self.assertIn('ce type de pose. Aucune ligne « ombrière » dans la '
                      'table société', etape['entree']['mention'])
        self.assertNotIn('ombriere', etape['entree']['mention'])

    def test_la_reference_cite_les_deux_textes_du_marche(self):
        contexte = contexte_de(fiche=FICHE_COMPLETE, plans=[plan()])
        _, etape = etape_thermique.appliquer(SERIE, contexte)
        self.assertIn('PVsyst', etape['reference'])
        self.assertIn('PV*SOL', etape['reference'])


class TypeDePoseTest(unittest.TestCase):
    """Le document porte la pose ; `flush` suffit à distinguer deux poses."""

    def _temperature_max(self, pan):
        contexte = contexte_de(fiche=FICHE_COMPLETE, table=TABLE_SOCIETE,
                               plans=[pan])
        _, etape = etape_thermique.appliquer(SERIE, contexte)
        return etape

    def test_un_pan_flush_chauffe_plus_que_le_meme_pan_en_chassis(self):
        integre = self._temperature_max(plan(flush=True))
        chassis = self._temperature_max(plan(flush=False))
        self.assertEqual(integre['entree']['type_pose'], 'integre')
        self.assertEqual(chassis['entree']['type_pose'], 'chassis')
        self.assertGreater(
            integre['entree']['temperature_cellule_max_c'],
            chassis['entree']['temperature_cellule_max_c'],
            'une pose intégrée non ventilée doit sortir PLUS chaude.')

    def test_flush_se_lit_aussi_dans_la_geometrie_du_plan(self):
        etape = self._temperature_max(plan(geometry={'flush': True}))
        self.assertEqual(etape['entree']['type_pose'], 'integre')
        self.assertEqual(etape['entree']['champ_type_pose'], 'plans[].flush')

    def test_le_type_saisi_prime_sur_le_booleen(self):
        etape = self._temperature_max(plan(type_pose='chassis', flush=True))
        self.assertEqual(etape['entree']['type_pose'], 'chassis')
        self.assertEqual(etape['entree']['champ_type_pose'],
                         'plans[].type_pose')

    def test_les_types_lus_sont_tous_publies(self):
        contexte = contexte_de(fiche=FICHE_COMPLETE, table=TABLE_SOCIETE,
                               plans=[plan('A', type_pose='integre'),
                                      plan('B', type_pose='chassis')])
        _, etape = etape_thermique.appliquer(SERIE, contexte)
        self.assertEqual(etape['entree']['types_pose_lus'],
                         ['integre', 'chassis'])


#: ACAL1671 (D-ACAL-84) — les deux lignes que le profil de départ pose.
TABLE_PROFIL = {
    'pose_libre': {'uc_w_m2k': 29.0, 'uv_w_m3sk': 0.0, 'source': 'texte',
                   'reference': 'PVsyst — free-standing'},
    'dos_isole': {'uc_w_m2k': 15.0, 'uv_w_m3sk': 0.0, 'source': 'texte',
                  'reference': 'PVsyst — fully insulated backside'},
}
#: Une fiche au Uc distinct des deux lignes : on voit si la fiche a servi.
FICHE_GAMMA = {'temp_coeff_pmax_pct_c': GAMMA, 'uc_w_m2k': 31.0}


class CorrespondancePoseTest(unittest.TestCase):
    """ACAL1671 (D-ACAL-84) — châssis ⇒ ligne « pose libre » ; affleurant ⇒
    ligne « dos isolé », dites « par défaut — à confirmer »."""

    def _etape(self, pan, table=None):
        return etape_thermique.appliquer(SERIE, contexte_de(
            fiche=FICHE_GAMMA, table=TABLE_PROFIL if table is None else table,
            plans=[pan]))[1]

    def test_un_chassis_prend_la_ligne_pose_libre(self):
        etape = self._etape(plan(type_pose='chassis'))
        self.assertEqual(etape['motif_omission'], '')
        self.assertEqual(etape['entree']['parametres']['uc_w_m2k'], 29.0)
        self.assertEqual(etape['entree']['provenance'], 'societe')
        self.assertEqual(
            etape['entree']['mention'],
            'par défaut — à confirmer : pose « châssis » lue sur le document, '
            'ligne « Pose libre » de la table société.')

    def test_un_affleurant_prend_la_ligne_dos_isole(self):
        etape = self._etape(plan(type_pose='integre'))
        self.assertEqual(etape['entree']['parametres']['uc_w_m2k'], 15.0)
        self.assertIn('pose « intégré »', etape['entree']['mention'])
        self.assertIn('ligne « Dos isolé »', etape['entree']['mention'])
        self.assertIn('par défaut — à confirmer', etape['entree']['mention'])

    def test_le_document_reel_dit_sa_pose_par_flush_pas_par_le_type(self):
        # ``zones[].geometry.family`` vaut « south » : la pose se lit sur ``flush``.
        releve = self._etape(plan(type_pose='south', geometry={'flush': False}))
        a_plat = self._etape(plan(type_pose='south', geometry={'flush': True}))
        self.assertEqual(releve['entree']['parametres']['uc_w_m2k'], 29.0)
        self.assertEqual(a_plat['entree']['parametres']['uc_w_m2k'], 15.0)
        self.assertGreater(
            a_plat['entree']['temperature_cellule_max_c'],
            releve['entree']['temperature_cellule_max_c'])

    def test_une_ligne_a_son_nom_prime_sur_la_correspondance(self):
        table = dict(TABLE_PROFIL, chassis={
            'uc_w_m2k': 22.0, 'uv_w_m3sk': 0.0, 'source': 'societe',
            'reference': 'Mesure du bureau'})
        etape = self._etape(plan(type_pose='chassis'), table)
        self.assertEqual(etape['entree']['parametres']['uc_w_m2k'], 22.0)
        self.assertNotIn('par défaut', etape['entree']['mention'])

    def test_sans_la_ligne_correspondante_l_ecart_reste_dit(self):
        table = {'pose_libre': TABLE_PROFIL['pose_libre']}
        etape = self._etape(plan(type_pose='integre'), table)
        self.assertEqual(etape['entree']['provenance'], 'fiche')
        self.assertIn('Aucune ligne « intégré »', etape['entree']['mention'])

    def test_une_ligne_de_correspondance_sans_source_est_ecartee(self):
        table = {'pose_libre': {'uc_w_m2k': 29.0}}
        etape = self._etape(plan(type_pose='chassis'), table)
        self.assertEqual(etape['entree']['provenance'], 'fiche')
        # La ligne écartée est celle qui a été LUE (« Pose libre »), pas la
        # pose du document.
        self.assertIn('La ligne « Pose libre » de la table société est '
                      'écartée : elle ne porte pas sa source.',
                      etape['entree']['mention'])

    def test_une_pose_hors_chassis_et_affleurant_n_est_pas_devinee(self):
        etape = self._etape(plan(type_pose='ombriere'))
        self.assertEqual(etape['entree']['provenance'], 'fiche')
        self.assertIn('« ombrière »', etape['entree']['mention'])


#: R69 — un document mixte : un pan de toit et trois surfaces de pose, telles
#: que ``simulation._plans_du_contexte`` les rend (une surface n'a pas de
#: zone : ni type de pose, ni géométrie).
LAYOUT_SURFACES = {'poseSurfaces': [
    {'id': 's1', 'kind': 'sol', 'label': 'Champ au sol'},
    {'id': 's2', 'kind': 'ombriere', 'label': 'Ombrière'},
    {'id': 's3', 'kind': 'facade', 'label': 'Façade'},
]}


def plan_de_surface(cle_pan, libelle):
    return plan(libelle, pan=libelle, cle_pan=cle_pan, type_pose=None,
                geometry=None)


class SurfaceDePoseTest(unittest.TestCase):
    """R69 — un champ au sol et une ombrière sont des châssis (D-ACAL-84 :
    ligne « pose libre ») ; une façade n'est pas devinée ; un toit ne change
    pas."""

    def _etape(self, pan, fiche, layout=LAYOUT_SURFACES):
        contexte = contexte_de(fiche=fiche, table=TABLE_PROFIL, plans=[pan])
        if layout is not None:
            contexte['layout'] = layout
        return etape_thermique.appliquer(SERIE, contexte)[1]

    def test_sol_et_ombriere_prennent_la_ligne_pose_libre(self):
        fiche_nue = {'temp_coeff_pmax_pct_c': GAMMA}
        for cle_pan, libelle, pose in (
                ('s1', 'Champ au sol', 'champ au sol sur châssis'),
                ('s2', 'Ombrière', 'ombrière sur châssis')):
            etape = self._etape(plan_de_surface(cle_pan, libelle), fiche_nue)
            self.assertEqual(etape['motif_omission'], '', libelle)
            self.assertEqual(etape['entree']['parametres']['uc_w_m2k'], 29.0)
            self.assertEqual(etape['entree']['champ_type_pose'],
                             'poseSurfaces[].kind')
            # Lot 22 (reprise R69) — la mention LUE dit la pose et la ligne
            # en mots (accents compris), sans clé ni numéro de décision ;
            # les clés publiées, elles, ne changent pas.
            self.assertEqual(
                etape['entree']['mention'],
                f'par défaut — à confirmer : pose « {pose} » lue sur le '
                'document, ligne « Pose libre » de la table société.')
            self.assertIn(etape['entree']['type_pose'], ('sol', 'ombriere'))

    def test_la_surface_se_retrouve_aussi_par_son_libelle(self):
        pan = plan('Ombrière', pan='Ombrière', type_pose=None, geometry=None)
        etape = self._etape(pan, {'temp_coeff_pmax_pct_c': GAMMA})
        self.assertEqual(etape['entree']['parametres']['uc_w_m2k'], 29.0)

    def test_une_facade_n_est_pas_devinee(self):
        etape = self._etape(plan_de_surface('s3', 'Façade'),
                            {'temp_coeff_pmax_pct_c': GAMMA})
        self.assertTrue(etape['motif_omission'])
        self.assertIsNone(etape['entree'])
        self.assertIn('aucune ligne « façade » dans la table société',
                      etape['motif_omission'])
        self.assertNotIn('« facade »', etape['motif_omission'])

    def test_la_couverture_dit_la_facade_sans_promettre_de_reglage(self):
        """Lot 22 (reprise R69) — la phrase de couverture dit la façade en
        mots et pourquoi elle n'est pas comptée, sans renvoyer aux réglages :
        l'écran n'a que « Pose libre » et « Dos isolé », il ne la complète
        pas."""
        from apps.calepinage.services.chaine_pertes import cascade_de_la_somme

        def chaine(cle_pan, libelle):
            contexte = contexte_de(fiche={'temp_coeff_pmax_pct_c': GAMMA},
                                   table=TABLE_PROFIL,
                                   plans=[plan_de_surface(cle_pan, libelle)])
            contexte['layout'] = LAYOUT_SURFACES
            contexte['meteo'] = {'heure': {'base': None}}
            return appliquer_chaine(SERIE, contexte, phase='pan')[1]

        somme = cascade_de_la_somme(
            [chaine('s1', 'Champ au sol'), chaine('s3', 'Façade')], None,
            None, {'plans': [
                {'pan': 'Champ au sol', 'modules': 8, 'kwc': 5.6},
                {'pan': 'Façade', 'modules': 4, 'kwc': 2.8}]})
        thermique = next(e for e in somme['etapes']
                         if e['etape'] == 'thermique')
        texte = thermique['entree']['couverture']['texte']
        self.assertTrue(texte.startswith(
            'Comptée sur 8 modules sur 12 seulement ; non comptée sur '
            '« Façade » (4 modules)'), texte)
        self.assertIn('aucune ligne « façade »', texte)
        for absent in ('« facade »', 'compléter', 'réglages de simulation'):
            self.assertNotIn(absent, texte)

    def test_un_pan_de_toit_ne_change_pas(self):
        toit = plan('Zone 1', pan='Zone 1', cle_pan='z1', type_pose='south',
                    geometry={'flush': False})
        avec = self._etape(toit, FICHE_GAMMA)
        sans = self._etape(toit, FICHE_GAMMA, layout=None)
        self.assertEqual(avec, sans)
        self.assertEqual(avec['entree']['champ_type_pose'], 'plans[].type_pose')


class HeureParHeureTest(unittest.TestCase):
    """La dérate est horaire, et la température reste sur la série."""

    def setUp(self):
        self.contexte = contexte_de(fiche=FICHE_COMPLETE, plans=[plan()])
        self.rendue, self.etape = etape_thermique.appliquer(
            SERIE, self.contexte)

    def test_t_cell_c_est_ecrit_sur_chaque_point(self):
        for point in self.rendue['points']:
            self.assertIn('t_cell_c', point, point)

    def test_la_nuit_la_cellule_est_a_la_temperature_de_l_air(self):
        nuit = self.rendue['points'][0]
        self.assertEqual(nuit['t_cell_c'], 21.0)

    def test_la_moyenne_ponderee_egale_la_perte_de_thermique_py(self):
        somme, poids = 0.0, 0.0
        for point in self.rendue['points']:
            irradiance = point['gi_w_m2']
            if irradiance <= 0:
                continue
            derate = -GAMMA * (point['t_cell_c'] - 25.0)
            somme += derate * irradiance
            poids += irradiance
        attendu = perte_thermique(FICHE_COMPLETE, POINTS)['pct']
        self.assertAlmostEqual(somme / poids, attendu, delta=0.01)

    def test_la_serie_d_entree_n_est_jamais_modifiee_sur_place(self):
        self.assertNotIn('t_cell_c', POINTS[1])
        self.assertEqual(POINTS[1]['p_w'], 3000.0)

    def test_une_heure_chaude_perd_de_l_energie(self):
        midi = self.rendue['points'][2]
        self.assertLess(midi['p_w'], 4000.0)
        self.assertLess(etapes.energie_kwh(self.rendue), 9.0)

    def test_une_heure_sans_temperature_d_air_reste_intacte_et_comptee(self):
        points = list(POINTS) + [
            {'annee': 2020, 'mois': 7, 'jour': 15, 'heure': 17,
             'p_w': 1000.0, 'gi_w_m2': 200.0}]
        rendue, etape = etape_thermique.appliquer(
            {'pas_minutes': 60, 'points': points}, self.contexte)
        self.assertEqual(etape['entree']['heures_sans_temperature'], 1)
        self.assertNotIn('t_cell_c', rendue['points'][-1])
        self.assertEqual(rendue['points'][-1]['p_w'], 1000.0)

    def test_un_site_froid_produit_un_gain_declare(self):
        froid = {'pas_minutes': 60, 'points': [
            {'annee': 2020, 'mois': 1, 'jour': 15, 'heure': 12,
             'p_w': 1000.0, 'gi_w_m2': 300.0, 't2m_c': 2.0, 'ws10m': 1.0}]}
        rendue, etape = etape_thermique.appliquer(froid, self.contexte)
        self.assertTrue(etape['gain'],
                        'une cellule sous 25 °C produit PLUS : le gain est '
                        'déclaré, pas effacé.')
        self.assertGreater(etapes.energie_kwh(rendue), 1.0)


class DansLaChaineTest(unittest.TestCase):
    """L'étape passe par l'ordonnanceur sans rien lui devoir."""

    def setUp(self):
        contexte = contexte_de(fiche=FICHE_COMPLETE, table=TABLE_SOCIETE,
                               plans=[plan(type_pose='integre')])
        self.serie, self.cascade = appliquer_chaine(SERIE, contexte)
        self.etape = next(e for e in self.cascade['etapes']
                          if e['etape'] == 'thermique')

    def test_l_etape_est_appliquee_et_mesuree(self):
        self.assertEqual(self.etape['motif_omission'], '')
        self.assertEqual(self.etape['kwh_avant'], 9.0)
        self.assertGreater(self.etape['perte_pct'], 0.0)

    def test_les_douze_champs_du_contrat_sont_publies(self):
        self.assertEqual(sorted(self.etape), sorted(CLES_ETAPE_PUBLIEE))

    def test_la_provenance_et_la_mention_voyagent_dans_l_entree(self):
        self.assertEqual(self.etape['entree']['provenance'], 'societe')
        self.assertIn('mention', self.etape['entree'])

    def test_la_temperature_reste_disponible_pour_les_etapes_aval(self):
        self.assertTrue(all('t_cell_c' in point
                            for point in self.serie['points']))

    def test_une_chaine_sans_reglage_ni_fiche_omet_l_etape(self):
        _, cascade = appliquer_chaine(SERIE, {})
        etape = next(e for e in cascade['etapes']
                     if e['etape'] == 'thermique')
        self.assertTrue(etape['motif_omission'])
        self.assertIsNone(etape['perte_pct'])


class ModulePoseTest(unittest.TestCase):
    """ACAL1607 — l'étape lit la fiche du module POSÉ, pas celle du défaut.

    Calepinage 1978 : le pan porte le produit 22984 (fiche 2793 : γ −0,290
    %/°C, NOCT 44, Uc 29) alors que le module par défaut de l'entrée n'a ni
    NOCT ni Uc. La fiche du posé est complète : l'étape s'applique.
    """

    def test_module_pose_different_du_defaut_sa_fiche_est_lue(self):
        import copy

        from apps.calepinage.services.simulation import construire_contexte

        from .test_calx5_simulation import (
            LAYOUT, MATERIEL, MODULE, REGLAGES, _Calepinage)

        fiche_posee = dict(MODULE, pmax_wc=700.0, temp_coeff_pmax_pct_c=-0.29,
                           noct_c=44.0, uc_w_m2k=29.0)
        layout = copy.deepcopy(LAYOUT)
        layout['modules'] = [{'id': 'm700', 'produitId': 22984,
                              'pmaxWc': 700.0}]
        layout['zones'][0]['geometry']['moduleId'] = 'm700'
        materiel = dict(MATERIEL, produits={'module': 1}, fiches_modules={
            22984: {'specs': fiche_posee, 'designation': 'Module 700W'}})
        contexte, _meta = construire_contexte(
            _Calepinage(layout), materiel=materiel, reglages=REGLAGES)

        self.assertEqual(contexte['fiche_module_pose']['noct_c'], 44.0)
        rendue, etape = etape_thermique.appliquer(SERIE, contexte)
        self.assertEqual(etape['motif_omission'], '')
        self.assertEqual(etape['entree']['provenance'],
                         etape_thermique.PROVENANCE_FICHE)
        self.assertEqual(
            etape['entree']['parametres']['temp_coeff_pmax_pct_c'], -0.29)
        # Juillet chaud : la perte est non nulle (9,0 kWh entrent).
        self.assertLess(etapes.energie_kwh(rendue), 9.0)

    def test_acal1607_l_etape_thermique_rangee_se_relit_a_l_identique(self):
        """ACAL1607 — Persistance : l'étape appliquée se relit identique."""
        import copy

        from apps.calepinage.services.electrique import (
            CLE_SIMULATION, resultat_calepinage)
        from apps.calepinage.services.simulation import simuler_calepinage

        from .test_calx5_simulation import (
            LAYOUT, MATERIEL, MODULE, REGLAGES, _Calepinage, _ClientRejoue)
        from .test_calx70_resultat_sert_la_simulation import (
            _Calepinage as _Pivot)

        fiche_posee = dict(MODULE, pmax_wc=700.0, temp_coeff_pmax_pct_c=-0.29,
                           noct_c=44.0, uc_w_m2k=29.0)
        layout = copy.deepcopy(LAYOUT)
        layout['modules'] = [{'id': 'm700', 'produitId': 22984,
                              'pmaxWc': 700.0}]
        layout['zones'][0]['geometry']['moduleId'] = 'm700'
        materiel = dict(MATERIEL, produits={'module': 1}, fiches_modules={
            22984: {'specs': fiche_posee, 'designation': 'Module 700W'}})

        blocs = simuler_calepinage(
            _Calepinage(copy.deepcopy(layout)), client=_ClientRejoue(),
            materiel=materiel, reglages=REGLAGES, enregistrer=False)['blocs']
        pivot = _Pivot(copy.deepcopy(layout))
        blocs[CLE_SIMULATION]['hash_entree'] = resultat_calepinage(
            pivot, materiel=materiel)['hash_entree']
        pivot.resultat = blocs

        def thermique():
            servi = resultat_calepinage(pivot, materiel=materiel)
            self.assertTrue(servi['simule'])
            return [etape for etape in servi['cascade']['etapes']
                    if etape['etape'] == 'thermique'][0]

        premiere, seconde = thermique(), thermique()
        self.assertEqual(premiere['motif_omission'], '')
        self.assertEqual(premiere['entree']['provenance'],
                         etape_thermique.PROVENANCE_FICHE)
        self.assertEqual(premiere, seconde)

    def test_etapes_eclairement_et_qualite_nomment_le_module_pose(self):
        """ACAL1910 — 13 modules d'un autre produit que le module par défaut :
        « niveau d'éclairement » et « qualité module » nomment (et lisent la
        fiche du) module POSÉ, jamais celui de l'entrée."""
        import copy

        from apps.calepinage.services.etapes import (
            niveau_irradiance, qualite_module)
        from apps.calepinage.services.simulation import construire_contexte

        from .test_calx5_simulation import (
            LAYOUT, MATERIEL, MODULE, REGLAGES, _Calepinage)

        posee = dict(MODULE)
        layout = copy.deepcopy(LAYOUT)
        layout['modules'] = [{'id': 'm1', 'produitId': 22984, 'pmaxWc': 710.0}]
        layout['zones'][0]['geometry']['moduleId'] = 'm1'
        nom_defaut, nom_pose = 'Panneau par defaut Jinko', 'Canadian Solar 710W'
        materiel = dict(MATERIEL, produits={'module': 1},
                        designations=dict(MATERIEL['designations'], module=nom_defaut),
                        fiches_modules={22984: {'specs': posee, 'designation': nom_pose}})
        contexte, _meta = construire_contexte(
            _Calepinage(layout), materiel=materiel, reglages=REGLAGES)

        # Rien de publié sur les deux fiches : les motifs d'omission nomment le produit.
        for etape in (niveau_irradiance, qualite_module):
            _, bloc = etape.appliquer(SERIE, contexte)
            self.assertIn(nom_pose, bloc['motif_omission'], etape.__name__)
            self.assertNotIn(nom_defaut, bloc['motif_omission'], etape.__name__)
        # Mono-module : le nom reste celui du module par défaut.
        sans, _ = construire_contexte(_Calepinage(), materiel=materiel, reglages=REGLAGES)
        self.assertEqual(sans['designation_module_pose'], nom_defaut)

    def test_acal1910_les_etapes_nommees_se_relisent_a_l_identique(self):
        """ACAL1910 — Persistance : simulation puis ``GET resultat/`` (le
        service qui le sert) ; les motifs des étapes « niveau d'irradiance » et
        « qualité module » nomment le module POSÉ, identiques à chaque lecture."""
        import copy

        from apps.calepinage.services.electrique import (
            CLE_SIMULATION, resultat_calepinage)
        from apps.calepinage.services.simulation import simuler_calepinage

        from .test_calx5_simulation import (
            LAYOUT, MATERIEL, MODULE, REGLAGES, _Calepinage, _ClientRejoue)
        from .test_calx70_resultat_sert_la_simulation import (
            _Calepinage as _Pivot)

        layout = copy.deepcopy(LAYOUT)
        layout['modules'] = [{'id': 'm1', 'produitId': 22984, 'pmaxWc': 710.0}]
        layout['zones'][0]['geometry']['moduleId'] = 'm1'
        nom_defaut, nom_pose = 'Panneau par defaut Jinko', 'Canadian Solar 710W'
        materiel = dict(
            MATERIEL, produits={'module': 1},
            designations=dict(MATERIEL['designations'], module=nom_defaut),
            fiches_modules={22984: {'specs': dict(MODULE),
                                    'designation': nom_pose}})

        blocs = simuler_calepinage(
            _Calepinage(copy.deepcopy(layout)), client=_ClientRejoue(),
            materiel=materiel, reglages=REGLAGES, enregistrer=False)['blocs']
        pivot = _Pivot(copy.deepcopy(layout))
        blocs[CLE_SIMULATION]['hash_entree'] = resultat_calepinage(
            pivot, materiel=materiel, reglages=REGLAGES)['hash_entree']
        pivot.resultat = blocs

        def motifs():
            servi = resultat_calepinage(pivot, materiel=materiel,
                                        reglages=REGLAGES)
            self.assertTrue(servi['simule'])
            return {etape['etape']: etape['motif_omission']
                    for etape in servi['cascade']['etapes']
                    if etape['etape'] in ('niveau_irradiance',
                                          'qualite_module')}

        premiere = motifs()
        self.assertEqual(set(premiere), {'niveau_irradiance', 'qualite_module'})
        for nom, motif in premiere.items():
            self.assertIn(nom_pose, motif, nom)
            self.assertNotIn(nom_defaut, motif, nom)
        self.assertEqual(premiere, motifs())

    def test_champ_mono_module_garde_la_fiche_par_defaut(self):
        from apps.calepinage.services.simulation import construire_contexte

        from .test_calx5_simulation import MATERIEL, REGLAGES, _Calepinage

        contexte, _meta = construire_contexte(
            _Calepinage(), materiel=MATERIEL, reglages=REGLAGES)
        self.assertEqual(contexte['fiche_module_pose'], MATERIEL['module'])


#: Lot 22 (reprise R69) — un champ au sol seul, à la forme du document réel
#: (``test_golden_trois_projets.PROJETS['champ_sol_sud']``).
CHAMP_SOL = {
    'version': 2, 'pin': {'lat': 33.5731, 'lng': -7.5898}, 'zones': [],
    'poseSurfaces': [{'id': 'champ-1', 'kind': 'sol', 'label': 'CHAMP-SOL',
                      'moduleWc': 710, 'tiltDeg': 20.0, 'rowAzimuthDeg': 180.0,
                      'engine': {'modules': 24}}],
}
OMISE_AVANT_R69 = {
    'etape': 'thermique', 'entree': None,
    'motif_omission': etapes.etape_omise(
        etape_thermique.LIBELLE, 'Ni Uc ni NOCT sur la fiche.',
        champ=etape_thermique.CHAMP_COEFFICIENTS_POSE)['motif_omission']}
FICHE_AVANT_R69 = {
    'etape': 'thermique', 'motif_omission': '',
    'entree': {'provenance': 'fiche', 'champ_type_pose': '', 'mention': ''}}
NON_COMPTEE_SOL = ("Simulation à relancer : la perte due à la chaleur "
                   "n'était pas comptée pour le champ au sol.")


def range_avant(*lignes, table=TABLE_PROFIL):
    """Un résultat RANGÉ : réglages figés au calcul et cascade par pan."""
    return {
        'simulation': {'hash_entree': 'abc',
                       'reglages_utilises': reglage_pose(table)},
        'ombrage': {'par_pan': [{'pan': pan, 'cascade': {'etapes': [etape]}}
                                for pan, etape in lignes]},
    }


class ResultatRangeAvantR69Test(unittest.TestCase):
    """Lot 22 (reprise R69) — un résultat rangé avant que la chaleur d'un
    champ au sol ou d'une ombrière soit comptée est PÉRIMÉ, par la même porte
    que la période partielle ; un toit seul n'est jamais touché, et un
    résultat recalculé n'est plus dit périmé (aucune boucle)."""

    def _motif(self, *lignes, table=TABLE_PROFIL, layout=LAYOUT_SURFACES):
        return etape_thermique.motif_chaleur_non_comptee(
            range_avant(*lignes, table=table), layout)

    def test_une_chaleur_omise_au_sol_ou_sous_l_ombriere_est_dite(self):
        self.assertEqual(
            self._motif(('Champ au sol', OMISE_AVANT_R69)), NON_COMPTEE_SOL)
        self.assertEqual(
            self._motif(('Ombrière', OMISE_AVANT_R69)),
            "Simulation à relancer : la perte due à la chaleur n'était pas "
            "comptée pour l'ombrière.")
        self.assertIn("pour le champ au sol et l'ombrière.", self._motif(
            ('Ombrière', OMISE_AVANT_R69), ('Champ au sol', OMISE_AVANT_R69)))

    def test_une_chaleur_prise_sur_la_fiche_sans_lire_la_pose_est_dite(self):
        self.assertEqual(
            self._motif(('Champ au sol', FICHE_AVANT_R69)),
            'Simulation à relancer : la perte due à la chaleur du champ au '
            'sol était estimée avec la fiche du panneau, sans le réglage '
            '« Échauffement selon la pose » de la société.')

    def test_ce_que_r69_ne_change_pas_n_est_jamais_perime(self):
        apres_r69 = {'etape': 'thermique', 'motif_omission': '', 'entree': {
            'provenance': 'societe', 'champ_type_pose': 'poseSurfaces[].kind'}}
        sans_gamma = dict(OMISE_AVANT_R69, motif_omission=etapes.etape_omise(
            'x', 'Pas de coefficient.',
            champ='fiche_module.temp_coeff_pmax_pct_c')['motif_omission'])
        cas = {
            'recalculé avec R69': self._motif(('Champ au sol', apres_r69)),
            'table muette': self._motif(('Champ au sol', OMISE_AVANT_R69),
                                        table={}),
            'ligne sans source': self._motif(
                ('Champ au sol', OMISE_AVANT_R69),
                table={'pose_libre': {'uc_w_m2k': 29.0}}),
            'façade': self._motif(('Façade', OMISE_AVANT_R69)),
            'toit': self._motif(('Zone 1', OMISE_AVANT_R69)),
            'toit, fiche': self._motif(('Zone 1', FICHE_AVANT_R69)),
            'autre champ': self._motif(('Champ au sol', sans_gamma)),
            'sans document': self._motif(('Champ au sol', OMISE_AVANT_R69),
                                         layout=None),
        }
        self.assertEqual(cas, {nom: '' for nom in cas})
        self.assertEqual(etape_thermique.motif_chaleur_non_comptee(
            {'ombrage': {'par_pan': []}}, LAYOUT_SURFACES), '')

    def _relancer(self, pivot):
        import copy

        from apps.calepinage.services.simulation import simuler_calepinage

        from .test_calx5_simulation import MATERIEL, REGLAGES, _ClientRejoue

        reglages = copy.deepcopy(REGLAGES)
        reglages['simulation'].update(reglage_pose(TABLE_PROFIL))
        return simuler_calepinage(pivot, client=_ClientRejoue(),
                                  materiel=MATERIEL, reglages=reglages,
                                  enregistrer=True)

    @staticmethod
    def _thermique(resultat):
        return _etape_rangee(resultat, 'thermique')

    def test_relance_recalcule_un_champ_au_sol_range_avant_r69(self):
        """L'empreinte n'a pas bougé : la relance NON forcée recalcule
        pourtant, la lecture servie le dit périmé avec le motif en clair, et
        une fois recalculé il n'est plus jamais dit périmé."""
        import copy
        from unittest import mock

        from apps.calepinage.services import simulation as service
        from apps.calepinage.services.electrique import _simulation_servie
        from apps.calepinage.services.simulation import (
            empreinte_deja_calculee, motif_resultat_a_relancer)

        from .test_calx5_simulation import _Calepinage

        version = service.VERSION_SIMULATION
        pivot = _Calepinage(layout=copy.deepcopy(CHAMP_SOL))
        # L'ancien code : la pose d'une surface n'était pas lue.
        with mock.patch.object(etape_thermique, '_surface_du_plan',
                               return_value=None):
            self._relancer(pivot)
        empreinte = pivot.resultat['simulation']['hash_entree']
        ancien_p50 = pivot.resultat['production']['total']['p50_kwh']
        self.assertIn(etape_thermique.CHAMP_COEFFICIENTS_POSE,
                      self._thermique(pivot.resultat)['motif_omission'])

        self.assertEqual(motif_resultat_a_relancer(
            pivot.resultat, pivot.roof_layout), NON_COMPTEE_SOL)
        self.assertFalse(empreinte_deja_calculee(pivot, empreinte))
        blocs, perimee, motif, _ = _simulation_servie(pivot, empreinte)
        self.assertTrue(perimee)
        self.assertEqual(motif, NON_COMPTEE_SOL)
        self.assertIsNone(blocs['production'])

        reponse = self._relancer(pivot)
        self.assertFalse(reponse.get('deja_calcule'))
        self.assertEqual(pivot.resultat['simulation']['hash_entree'],
                         empreinte)
        thermique = self._thermique(pivot.resultat)
        self.assertEqual(thermique['motif_omission'], '')
        self.assertEqual(thermique['entree']['champ_type_pose'],
                         etape_thermique.CHAMP_SURFACE)
        self.assertLess(pivot.resultat['production']['total']['p50_kwh'],
                        ancien_p50)
        # Aucune boucle : recalculé, il est frais et la relance suivante est
        # « déjà calculé ».
        self.assertEqual(motif_resultat_a_relancer(
            pivot.resultat, pivot.roof_layout), '')
        self.assertTrue(empreinte_deja_calculee(pivot, empreinte))
        self.assertFalse(_simulation_servie(pivot, empreinte)[1])
        self.assertTrue(self._relancer(pivot).get('deja_calcule'))
        self.assertEqual(service.VERSION_SIMULATION, version)

    def test_un_toit_seul_n_est_jamais_touche(self):
        """Le même toit calculé par l'ancien et le nouveau code : même
        chiffre, jamais périmé, « déjà calculé » à la relance."""
        import copy
        from unittest import mock

        from apps.calepinage.services.electrique import _simulation_servie
        from apps.calepinage.services.simulation import (
            empreinte_deja_calculee, motif_resultat_a_relancer)

        from .test_calx5_simulation import LAYOUT, _Calepinage

        ancien = _Calepinage(layout=copy.deepcopy(LAYOUT))
        with mock.patch.object(etape_thermique, '_surface_du_plan',
                               return_value=None):
            self._relancer(ancien)
        neuf = _Calepinage(layout=copy.deepcopy(LAYOUT))
        self._relancer(neuf)

        self.assertEqual(ancien.resultat['production']['total'],
                         neuf.resultat['production']['total'])
        self.assertEqual(self._thermique(ancien.resultat),
                         self._thermique(neuf.resultat))
        for pivot in (ancien, neuf):
            empreinte = pivot.resultat['simulation']['hash_entree']
            self.assertEqual(motif_resultat_a_relancer(
                pivot.resultat, pivot.roof_layout), '')
            self.assertTrue(empreinte_deja_calculee(pivot, empreinte))
            self.assertFalse(_simulation_servie(pivot, empreinte)[1])
            self.assertTrue(self._relancer(pivot).get('deja_calcule'))


#: Lot 22 (reprise chaleur, point 2) — la mention que ``main`` RANGEAIT
#: (``MENTION_CORRESPONDANCE`` formatée par le genre et la clé de la ligne) :
#: une clé de pose, une clé de ligne et un numéro de décision.
ANCIENNE_CORRESPONDANCE = (
    'par défaut — à confirmer : pose « chassis » lue sur le document, ligne '
    '« pose_libre » de la table société (D-ACAL-84).')
#: L'ancien écart, collé en minuscule après la mention de fiche.
ANCIEN_ECART = (etape_thermique.MENTIONS['fiche']
                + ' aucune ligne « facade » dans la table société des '
                'coefficients par type de pose.')
ANCIEN_MOTIF = ('Uc manquant. Table société : la ligne « pose_libre » de la '
                'table société est écartée : elle ne porte pas sa source.')


def _thermique_rangee(mention, motif=''):
    return {'etape': 'thermique', 'motif_omission': motif,
            'entree': {'provenance': 'societe', 'mention': mention,
                       'type_pose': 'chassis'}}


class MentionDiteAuServiceTest(unittest.TestCase):
    """Le résultat range un CODE (``ligne_table``) ; la phrase est dite au
    moment de servir. Un résultat rangé par ``main`` (clé + numéro de
    décision) est servi en clair, sans relance."""

    def test_le_calcul_range_le_code_et_la_meme_phrase(self):
        etape = etape_thermique.appliquer(SERIE, contexte_de(
            fiche=FICHE_GAMMA, table=TABLE_PROFIL,
            plans=[plan(type_pose='chassis')]))[1]
        entree = etape['entree']
        self.assertEqual(entree['ligne_table'], {
            'code': 'correspondance', 'pose': 'chassis', 'genre': 'chassis',
            'ligne': 'pose_libre'})
        self.assertEqual(etape_thermique._mention_dite(entree),
                         entree['mention'])

    def test_l_ancienne_correspondance_est_servie_en_clair(self):
        self.assertEqual(
            etape_thermique._mention_dite({'mention': ANCIENNE_CORRESPONDANCE}),
            'par défaut — à confirmer : pose « châssis » lue sur le document, '
            'ligne « Pose libre » de la table société.')

    def test_l_ancien_ecart_commence_sa_phrase_et_dit_le_mot(self):
        dite = etape_thermique._mention_dite({'mention': ANCIEN_ECART})
        self.assertTrue(dite.endswith(
            'type de pose. Aucune ligne « façade » dans la table société des '
            'coefficients par type de pose.'), dite)

    def test_un_texte_d_aujourd_hui_revient_inchange(self):
        for pan in (plan(type_pose='chassis'), plan(type_pose='integre'),
                    plan(type_pose='ombriere'), plan(type_pose='south')):
            etape = etape_thermique.appliquer(SERIE, contexte_de(
                fiche=FICHE_GAMMA, table=TABLE_PROFIL, plans=[pan]))[1]
            mention = etape['entree']['mention']
            self.assertEqual(etape_thermique._en_clair(mention), mention)

    def test_la_lecture_servie_dit_chaque_cascade_en_clair(self):
        import copy
        import json
        from types import SimpleNamespace

        from apps.calepinage.services.electrique import _simulation_servie

        resultat = {
            'simulation': {'hash_entree': 'abc'},
            'cascade': {'etapes': [
                _thermique_rangee(ANCIENNE_CORRESPONDANCE)]},
            'ombrage': {'par_pan': [{'pan': 'Zone 1', 'cascade': {'etapes': [
                _thermique_rangee(ANCIEN_ECART),
                _thermique_rangee('', ANCIEN_MOTIF)]}}]},
        }
        avant = copy.deepcopy(resultat)
        blocs, perimee, motif, _ = _simulation_servie(
            SimpleNamespace(resultat=resultat, roof_layout=None), 'abc')
        self.assertFalse(perimee, motif)
        servi = json.dumps(blocs, ensure_ascii=False)
        for reste in ('D-ACAL', 'pose_libre', '« chassis »', '« facade »',
                      '. aucune ligne'):
            self.assertNotIn(reste, servi)
        self.assertEqual(
            blocs['cascade']['etapes'][0]['entree']['mention'],
            'par défaut — à confirmer : pose « châssis » lue sur le document, '
            'ligne « Pose libre » de la table société.')
        self.assertIn('la ligne « Pose libre » de la table société est '
                      'écartée', blocs['ombrage']['par_pan'][0]['cascade']
                      ['etapes'][1]['motif_omission'])
        # Lecture PURE : le résultat rangé n'est pas réécrit.
        self.assertEqual(resultat, avant)


#: L'écart que ``main`` rangeait pour une clé d'orientation lue comme pose.
ANCIEN_ECART_SOUTH = ('aucune ligne « south » dans la table société des '
                      'coefficients par type de pose.')


def _resultat_range_par_main():
    """Un résultat FRAIS rangé par le code de ``main`` : mentions et motifs
    d'avant la mise en clair (clé de pose, numéro de décision)."""
    return {
        'simulation': {'hash_entree': 'abc', 'calcule_le': '2026-11-01'},
        'cascade': {'etapes': [_thermique_rangee(ANCIENNE_CORRESPONDANCE)]},
        'ombrage': {'par_pan': [{'pan': 'Zone 1', 'cascade': {'etapes': [
            _thermique_rangee(ANCIEN_ECART),
            _thermique_rangee('', ANCIEN_MOTIF),
            _thermique_rangee('', 'Uc manquant. Table société : '
                              + ANCIEN_ECART_SOUTH)]}}]},
    }


class EmpreinteSurLeRangeTest(unittest.TestCase):
    """Lot 22 (reprise chaleur 3, point E) — l'empreinte d'un livrable
    (``empreinte_livrable``) se calcule sur le résultat RANGÉ, comme sur
    ``main`` : la mise en clair, faite sur la copie servie, ne change jamais
    une empreinte déjà remise."""

    def test_l_empreinte_hache_le_range_jamais_la_phrase_servie(self):
        import copy
        import json
        from types import SimpleNamespace
        from unittest import mock

        from apps.calepinage.services import empreinte_livrable
        from apps.calepinage.services.electrique import (
            BLOCS_SIMULATION, _simulation_servie)

        resultat = _resultat_range_par_main()
        avant = copy.deepcopy(resultat)
        pivot = SimpleNamespace(resultat=resultat, roof_layout=None)

        def servi(calepinage, **_options):
            # ``resultat_calepinage`` réduit à ses blocs de simulation.
            blocs, perimee, _motif, _date = _simulation_servie(calepinage, 'abc')
            return dict(blocs, hash_entree='abc', simule=True,
                        simulation_perimee=perimee)

        with mock.patch('apps.calepinage.selectors.resultat_servi',
                        side_effect=servi):
            hachee = empreinte_livrable._simulation_servie(pivot)
        # Ce que ``main`` hachait : les blocs RANGÉS, tels quels.
        self.assertEqual(hachee, empreinte_livrable._sans_volatils({
            'hash_entree': 'abc', 'simule': True, 'simulation_perimee': False,
            'blocs': {cle: avant.get(cle) for cle in BLOCS_SIMULATION}}))
        # La copie servie, elle, reste dite en clair.
        texte_servi = json.dumps(servi(pivot), ensure_ascii=False)
        self.assertNotIn('D-ACAL', texte_servi)
        self.assertNotIn('« pose_libre »', texte_servi)
        self.assertEqual(resultat, avant)


#: Lot 22 (reprise chaleur 3, point D) — les phrases d'une pose que la table
#: ne nomme pas : jamais la clé, jamais « None ».
GENERIQUE_ABSENTE = ('aucune ligne de la table société des coefficients par '
                     'type de pose ne correspond à la pose de ce toit.')
GENERIQUE_SANS_SOURCE = ('la ligne de la table société retenue pour cette pose '
                         'est écartée : elle ne porte pas sa source.')
GENERIQUE_SANS_UC = ('la ligne de la table société retenue pour cette pose ne '
                     'porte pas de Uc exploitable.')


class AucuneCleDansLeTexteServiTest(unittest.TestCase):
    """Point D — chaque nom de pose ou de ligne passe par les mots de l'écran
    (``MOTS_POSE``, orientations et types de toit du constructeur) ; une
    valeur inconnue donne une phrase générique, jamais la clé ni « None »."""

    def test_le_calcul_d_aujourd_hui_dit_le_mot_de_l_ecran(self):
        import json

        attendus = {'south': '« Plein sud »', 'eastwest': '« Est-Ouest »',
                    'flat': '« Toit plat »'}
        for cle, mot in attendus.items():
            etape = etape_thermique.appliquer(SERIE, contexte_de(
                fiche=FICHE_GAMMA, table=TABLE_PROFIL,
                plans=[plan(type_pose=cle)]))[1]
            texte = json.dumps(etape, ensure_ascii=False)
            self.assertIn(f'ucune ligne {mot} dans la table société', texte)
            self.assertNotIn(f'« {cle} »', texte)

    def test_une_pose_inconnue_donne_la_phrase_generique(self):
        etape = etape_thermique.appliquer(SERIE, contexte_de(
            fiche=FICHE_GAMMA, table=TABLE_PROFIL,
            plans=[plan(type_pose='bac_acier_zz')]))[1]
        self.assertTrue(etape['entree']['mention'].endswith(
            GENERIQUE_ABSENTE[:1].upper() + GENERIQUE_ABSENTE[1:]),
            etape['entree']['mention'])
        self.assertNotIn('bac_acier_zz', etape['entree']['mention'])

    def test_les_anciens_textes_de_main_sont_dits_sans_cle(self):
        absente = ('aucune ligne « {} » dans la table société des '
                   'coefficients par type de pose.')
        source = ('la ligne « {} » de la table société est écartée : elle ne '
                  'porte pas sa source.')
        sans_uc = ('la ligne « {} » de la table société ne porte pas de Uc '
                   'exploitable.')
        cas = {
            absente.format('south'): absente.format('Plein sud'),
            absente.format('eastwest'): absente.format('Est-Ouest'),
            absente.format('flat'): absente.format('Toit plat'),
            absente.format('None'): GENERIQUE_ABSENTE,
            absente.format('xyz'): GENERIQUE_ABSENTE,
            # ``main`` nommait la POSE lue, pas la ligne réellement écartée :
            # seules les deux lignes de l'écran des réglages sont redites.
            source.format('chassis'): GENERIQUE_SANS_SOURCE,
            source.format('None'): GENERIQUE_SANS_SOURCE,
            source.format('pose_libre'): source.format('Pose libre'),
            sans_uc.format('south'): GENERIQUE_SANS_UC,
            sans_uc.format('dos_isole'): sans_uc.format('Dos isolé'),
        }
        for ancien, attendu in cas.items():
            self.assertEqual(etape_thermique._en_clair(ancien), attendu)
            # Déjà dit : inchangé (la lecture servie peut repasser).
            self.assertEqual(etape_thermique._en_clair(attendu), attendu)

    def test_un_nom_de_pan_entre_guillemets_n_est_jamais_touche(self):
        texte = ('Comptée sur 4 modules sur 9 seulement ; non comptée sur '
                 '« sol » (5 modules) : Uc manquant.')
        self.assertEqual(etape_thermique._en_clair(texte), texte)


class JumeauxServisEnClairTest(unittest.TestCase):
    """Point C — UNE porte (``_simulation_servie`` →
    ``dire_les_mentions_de_chaleur``) dit en clair TOUS les textes de chaleur
    rangés : la mention et le motif de l'étape, mais aussi le motif d'une
    ligne à renseigner (``cascade.a_renseigner``) et la couverture
    (``entree.couverture.texte`` / ``pans_omis[].motif``)."""

    def test_les_jumeaux_sont_servis_en_clair_et_le_range_reste(self):
        import copy
        import json
        from types import SimpleNamespace

        from apps.calepinage.services.electrique import _simulation_servie

        ecart = ('la ligne « chassis » de la table société est écartée : '
                 'elle ne porte pas sa source.')
        motif = 'Uc manquant. Table société : ' + ecart
        thermique = _thermique_rangee('', '')
        thermique['entree']['couverture'] = {
            'modules_comptes': 4, 'modules_total': 9,
            'pans_omis': [{'pan': 'sol', 'modules': 5, 'motif': motif}],
            'texte': ('Comptée sur 4 modules sur 9 seulement ; non comptée '
                      'sur « sol » (5 modules) : ' + motif)}
        resultat = {
            'simulation': {'hash_entree': 'abc'},
            'cascade': {
                'etapes': [thermique],
                'a_renseigner': {
                    'lignes': [
                        {'etape': 'thermique', 'cle': 'thermique_par_pose',
                         'motif': ecart},
                        {'etape': 'thermique', 'cle': 'thermique_par_pose',
                         'motif': ('aucune ligne « integre » dans la table '
                                   'société des coefficients par type de '
                                   'pose.')}],
                    'non_localisables': []}},
        }
        avant = copy.deepcopy(resultat)
        blocs, perimee, raison, _ = _simulation_servie(
            SimpleNamespace(resultat=resultat, roof_layout=None), 'abc')
        self.assertFalse(perimee, raison)
        servi = json.dumps(blocs['cascade'], ensure_ascii=False)
        for reste in ('« chassis »', '« integre »'):
            self.assertNotIn(reste, servi)
        lignes = blocs['cascade']['a_renseigner']['lignes']
        self.assertEqual(lignes[0]['motif'], GENERIQUE_SANS_SOURCE)
        self.assertEqual(lignes[1]['motif'], (
            'aucune ligne « intégré » dans la table société des coefficients '
            'par type de pose.'))
        couverture = blocs['cascade']['etapes'][0]['entree']['couverture']
        attendu = 'Uc manquant. Table société : ' + GENERIQUE_SANS_SOURCE
        self.assertEqual(couverture['pans_omis'][0]['motif'], attendu)
        # Le nom du pan entre guillemets n'est jamais touché.
        self.assertEqual(couverture['texte'], (
            'Comptée sur 4 modules sur 9 seulement ; non comptée sur « sol » '
            '(5 modules) : ' + attendu))
        self.assertEqual(resultat, avant)

    def test_l_empreinte_ne_voit_pas_les_jumeaux_dits(self):
        with etape_thermique.textes_tels_que_ranges():
            ligne = {'etape': 'thermique', 'motif': 'aucune ligne « south » '
                     'dans la table société des coefficients par type de pose.'}
            avant = dict(ligne)
            etape_thermique.dire_les_mentions_de_chaleur({'lignes': [ligne]})
        self.assertEqual(ligne, avant)


def _etape_rangee(resultat, nom):
    """L'étape ``nom`` de la cascade du premier pan rangé."""
    for ligne in (resultat.get('ombrage') or {}).get('par_pan') or ():
        for etape in (ligne.get('cascade') or {}).get('etapes') or ():
            if etape.get('etape') == nom:
                return etape
    return None


#: Lot 67 (chaleur) — la phrase de péremption d'un résultat rangé « complet »
#: alors que la fiche du panneau n'avait pas son coefficient de chaleur.
DIT_COMPLET_SANS_COEFFICIENT = (
    "Simulation à relancer : la perte due à la chaleur n'était pas comptée "
    "(la fiche du panneau n'a pas son coefficient de température de "
    "puissance), et le résultat se disait complet.")


class CoefficientDeChaleurAbsentTest(unittest.TestCase):
    """Lot 67 (chaleur) — une fiche de panneau SANS coefficient de chaleur
    (``temp_coeff_pmax_pct_c``) omet l'échauffement : le résultat ne se dit
    plus complet (« borne haute », même mécanisme que le socle manquant), un
    résultat rangé « complet » est à relancer, et une fiche qui PORTE son
    coefficient rend le même résultat, au bit près, que l'ancien code."""

    @staticmethod
    def _simuler(pivot, *, gamma=True, noct=True, temperature=True,
                 ancien=False):
        import copy
        from unittest import mock

        from apps.calepinage.services.simulation import simuler_calepinage

        from .test_acal_completude_simulation import REGLAGES_SIGMAS, SOCLE_SAISI
        from .test_calx5_simulation import (
            MATERIEL, _ClientRejoue, _reponse_meteo)

        materiel = copy.deepcopy(MATERIEL)
        if not gamma:
            materiel['module'].pop('temp_coeff_pmax_pct_c')
        if noct:
            materiel['module']['noct_c'] = 45.0
        reponse = _reponse_meteo()
        if not temperature:
            for point in reponse['points']:
                point.pop('t2m_c')
        pivot.pertes = list(SOCLE_SAISI)
        avant = (mock.patch.object(etape_thermique, 'socle_de_la_fiche',
                                   return_value=[]) if ancien
                 else contextlib.nullcontext())
        with avant:  # ``ancien`` : le code d'avant (la chaleur hors du socle)
            return simuler_calepinage(
                pivot, client=_ClientRejoue(reponse), materiel=materiel,
                reglages=copy.deepcopy(REGLAGES_SIGMAS),
                enregistrer=True)

    @staticmethod
    def _pivot():
        import copy

        from .test_calx5_simulation import LAYOUT, _Calepinage

        return _Calepinage(layout=copy.deepcopy(LAYOUT))

    def test_sans_coefficient_le_resultat_est_incomplet_et_le_dit(self):
        from apps.calepinage.services.rapport.champs_lisibles import (
            libelle_de_poste)

        pivot = self._pivot()
        self._simuler(pivot, gamma=False)
        total = pivot.resultat['production']['total']
        self.assertFalse(total['complete'])
        self.assertEqual(total['socle_manquant'], ['thermique'])
        self.assertEqual(total['mention'],
                         'borne haute — 1 perte non renseignée')
        self.assertIsNotNone(total['p50_kwh'])
        for cle in ('performance_ratio', 'p75_kwh', 'p90_kwh', 'p95_kwh'):
            self.assertIsNone(total[cle], cle)
        # Le mot servi à l'écran et au rapport : le libellé du poste, une
        # seule source (jamais le nom du champ).
        self.assertEqual(libelle_de_poste('thermique'),
                         'Échauffement des modules')
        lignes = pivot.resultat['cascade']['a_renseigner']['lignes']
        self.assertIn(('thermique', 'temp_coeff_pmax_pct_c'),
                      [(ligne['etape'], ligne['cle']) for ligne in lignes])

    def test_acal2144_la_fiche_completee_puis_resimulee_rend_le_resultat_complet_au_bit(self):
        """ACAL2144, clause 3 (lot 90, A29) — le MÊME calepinage : sans coefficient (incomplet), fiche remplie,
        resimulé : le résultat complet d'une fiche qui l'a toujours eu, sans trace de l'ancien manque."""
        import json

        complete, toujours = self._pivot(), self._pivot()
        self._simuler(complete, gamma=False)
        self.assertFalse(complete.resultat['production']['total']['complete'])
        self._simuler(complete)
        self._simuler(toujours)
        blocs = ('production', 'pertes', 'cascade', 'performance', 'incertitude')
        self.assertEqual(*(json.dumps({cle: pivot.resultat.get(cle) for cle in blocs}, sort_keys=True, default=str)
                           for pivot in (complete, toujours)))
        self.assertTrue(complete.resultat['production']['total']['complete'])

    def test_avec_coefficient_le_resultat_est_identique_au_bit(self):
        import json

        neuf, ancien = self._pivot(), self._pivot()
        self._simuler(neuf)
        self._simuler(ancien, ancien=True)
        self.assertTrue(neuf.resultat['production']['total']['complete'])
        self.assertNotIn('thermique',
                         neuf.resultat['production']['total']['socle_manquant'])

        def au_bit(resultat):
            # L'horloge du calcul (durée, date) n'est pas un chiffre publié.
            simulation = {cle: valeur for cle, valeur in
                          resultat['simulation'].items()
                          if cle not in ('duree_s', 'calcule_le')}
            return json.dumps(dict(resultat, simulation=simulation),
                              sort_keys=True, default=repr, allow_nan=True)

        self.assertEqual(au_bit(neuf.resultat), au_bit(ancien.resultat))

    def test_un_resultat_range_complet_sans_coefficient_est_a_relancer(self):
        from apps.calepinage.services.simulation import (
            empreinte_deja_calculee, motif_resultat_a_relancer)

        pivot = self._pivot()
        self._simuler(pivot, gamma=False, ancien=True)
        self.assertTrue(pivot.resultat['production']['total']['complete'])
        empreinte = pivot.resultat['simulation']['hash_entree']
        self.assertEqual(motif_resultat_a_relancer(
            pivot.resultat, pivot.roof_layout), DIT_COMPLET_SANS_COEFFICIENT)
        self.assertFalse(empreinte_deja_calculee(pivot, empreinte))

        self._simuler(pivot, gamma=False)
        self.assertFalse(pivot.resultat['production']['total']['complete'])
        # Aucune boucle : recalculé, il est frais.
        self.assertEqual(motif_resultat_a_relancer(
            pivot.resultat, pivot.roof_layout), '')
        self.assertTrue(empreinte_deja_calculee(pivot, empreinte))

    #: D-ACAL-316 — (ce qui manque, ce que le motif de l'étape dit, le fait
    #: dit par la péremption).
    AUTRES_DONNEES = (
        ({'noct': False}, ('ni NOCT', 'fiche_module.noct_c'),
         "la fiche du panneau n'a ni NOCT ni coefficient d'échange Uc"),
        ({'temperature': False},
         ("La météo ne donne pas la température de l'air",
          'déposez un fichier météo', 'serie_horaire.t2m_c'),
         "la météo ne donne pas la température de l'air"),
    )

    def test_sans_uc_ni_noct_ou_sans_temperature_meme_regle(self):
        """D-ACAL-316 — même refus que sans coefficient : résultat incomplet,
        PR et quantiles masqués, motif qui dit ce qui manque."""
        for manque, dits, _fait in self.AUTRES_DONNEES:
            with self.subTest(manque=manque):
                pivot = self._pivot()
                self._simuler(pivot, **manque)
                total = pivot.resultat['production']['total']
                self.assertFalse(total['complete'])
                self.assertEqual(total['socle_manquant'], ['thermique'])
                self.assertEqual(total['mention'],
                                 'borne haute — 1 perte non renseignée')
                for cle in ('performance_ratio', 'p75_kwh', 'p90_kwh',
                            'p95_kwh'):
                    self.assertIsNone(total[cle], cle)
                motif = _etape_rangee(pivot.resultat,
                                      'thermique')['motif_omission']
                for dit in dits:
                    self.assertIn(dit, motif)

    def test_un_devis_recu_garde_son_resultat_et_une_note_interne(self):
        """D-ACAL-316 (reprise) — devis envoyé, accepté, refusé, expiré ou
        remplacé : le résultat rangé reste servi, une note interne le dit ;
        brouillon : à relancer, sans note. Une variante suit son calepinage."""
        from types import SimpleNamespace

        from apps.calepinage.services.simulation import (
            empreinte_deja_calculee, motif_resultat_a_relancer)

        for manque in ({'gamma': False}, {'noct': False},
                       {'temperature': False}):
            pivot = self._pivot()
            self._simuler(pivot, ancien=True, **manque)
            empreinte = pivot.resultat['simulation']['hash_entree']
            variante = SimpleNamespace(resultat=pivot.resultat, devis=None,
                                       calepinage=pivot)
            # ``actif`` faux : devis remplacé par une révision (ou archivé).
            for statut, actif, garde in (('envoye', True, True),
                                         ('accepte', True, True),
                                         ('refuse', True, True),
                                         ('expire', True, True),
                                         ('brouillon', False, True),
                                         ('brouillon', True, False)):
                pivot.devis = SimpleNamespace(statut=statut, is_active=actif)
                with self.subTest(manque=manque, statut=statut, actif=actif):
                    self.assertEqual(
                        empreinte_deja_calculee(pivot, empreinte), garde)
                    for porteur in (pivot, variante):
                        self.assertEqual(motif_resultat_a_relancer(
                            pivot.resultat, pivot.roof_layout,
                            lie=porteur) == '', garde)
                        note = etape_thermique.note_chaleur_gardee(porteur)
                        self.assertEqual(note.startswith(
                            'Fiche sans donnée de chaleur'), garde, note)
            self.assertNotIn('Fiche sans donnée de chaleur',
                             str(pivot.resultat['avertissements']))

    def test_l_ecran_dit_noct_ou_uc_en_clair_et_garde_le_code(self):
        from apps.calepinage.services.rapport.champs_lisibles import (
            avec_motifs_lisibles)

        pivot = self._pivot()
        self._simuler(pivot, noct=False)
        servie = _etape_rangee(avec_motifs_lisibles(pivot.resultat),
                               'thermique')
        self.assertTrue(servie['motif_omission'].endswith(
            'Fiche du panneau : renseignez la température nominale de '
            "fonctionnement (NOCT) ou le coefficient d'échange (Uc)."),
            servie['motif_omission'])
        self.assertNotIn('fiche_module', servie['motif_omission'])
        self.assertEqual(servie['champ_manquant'],
                         etape_thermique.CHAMP_COEFFICIENTS_POSE)
        self.assertIn('fiche_module.noct_c',  # le rangé garde son contrat
                      _etape_rangee(pivot.resultat,
                                    'thermique')['motif_omission'])

    def test_un_range_complet_sans_ces_donnees_est_a_relancer(self):
        from apps.calepinage.services.simulation import (
            motif_resultat_a_relancer)

        for manque, _dits, fait in self.AUTRES_DONNEES:
            with self.subTest(manque=manque):
                pivot = self._pivot()
                self._simuler(pivot, ancien=True, **manque)
                self.assertTrue(pivot.resultat['production']['total']['complete'])
                self.assertEqual(
                    motif_resultat_a_relancer(pivot.resultat,
                                              pivot.roof_layout),
                    "Simulation à relancer : la perte due à la chaleur "
                    "n'était pas comptée (%s), et le résultat se disait "
                    'complet.' % fait)
                self._simuler(pivot, **manque)  # aucune boucle
                self.assertEqual(motif_resultat_a_relancer(
                    pivot.resultat, pivot.roof_layout), '')


if __name__ == '__main__':
    unittest.main()
