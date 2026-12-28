"""CIQ109 — production horaire C&I par la MÊME chaîne PVGIS que le résidentiel.

Les sources PVGIS sont résolues par VILLE (tables vendorisées de
``pvgis_profils``) : aucun appel réseau. Les tests purs tournent sans
Django ; la parité avec ``etude_horaire`` importe ce module à la demande.
"""

import ast
import datetime
import os
import unittest

from apps.parametres.pvgis_profils import (
    PVGIS_ANGLE_DEG,
    PVGIS_ASPECT_DEG,
    SAISONS,
    plan_suppose,
    productible_mensuel,
    profil_production_journalier,
    vers_heure_locale,
)
from apps.ventes.moteur_ci import production as module_production
from apps.ventes.moteur_ci.production import (
    ANGLE_POSE_RASANTE_DEG,
    CLE_POSE_RASANTE,
    MESSAGE_ORIENTATION,
    SOURCE_ANGLE_POSE_RASANTE,
    angle_toit_plat_deg,
    bascule_rasante_admissible,
    bloc_production_ci,
    plan_de_production,
    production_jours_types,
    source_angle_toit_plat,
    toit_rasant,
    traces_production,
)
from apps.ventes.quote_engine.pricing import PRODUCTION_DERATE

COORDS = {'lat': None, 'lon': None, 'date_appel': '2026-10-05'}


def _sources(ville):
    """Les MÊMES sources que ``etude_horaire._formes_production_par_saison``."""
    formes = {}
    for saison in SAISONS:
        resolu = profil_production_journalier(saison=saison, ville=ville)
        if resolu:
            formes[saison] = vers_heure_locale(resolu[0])
    mensuel, source = productible_mensuel(ville=ville)
    return mensuel, formes, source


def _bloc(ville, **kwargs):
    mensuel, formes, source = _sources(ville)
    return bloc_production_ci(productible_mensuel=mensuel, formes_saison=formes,
                              derate=PRODUCTION_DERATE, coordonnees_figees=COORDS,
                              source=source, **kwargs)


class TestProductionCI(unittest.TestCase):

    def test_meme_chaine_que_le_residentiel(self):
        mensuel, formes, _source = _sources('Casablanca')
        par_mois = production_jours_types(37.5, productible_mensuel=mensuel,
                                          formes_saison=formes, derate=PRODUCTION_DERATE)
        attendu = sum(v for v in mensuel) * 37.5 * PRODUCTION_DERATE
        self.assertAlmostEqual(sum(m['prod_mois_kwh'] for m in par_mois), attendu, places=6)
        for m in par_mois:
            # formes PVGIS arrondies à 5 décimales (``_normaliser_forme``) : Σ ≈ 1 à 1e-4 près
            self.assertAlmostEqual(sum(m['prod_24h']) / m['prod_jour_kwh'], 1.0, delta=1e-4)

    def test_bloc_contrat_par_kwc(self):
        production, hypotheses, alertes = _bloc('Casablanca')
        self.assertEqual(production['source'], 'pvgis')
        self.assertEqual(production['inclinaison_deg'], PVGIS_ANGLE_DEG)
        self.assertEqual(production['azimut_deg'], PVGIS_ASPECT_DEG)
        self.assertEqual(production['coordonnees_figees'], COORDS)
        self.assertEqual(len(production['kwh_kwc_mensuel']), 12)
        self.assertEqual([j['mois'] for j in production['jours_types']], list(range(1, 13)))
        self.assertTrue(all(len(j['production_kwh_kwc']) == 24 for j in production['jours_types']))
        cles = {h['cle'] for h in hypotheses}
        self.assertTrue({'inclinaison_deg', 'azimut_deg'} <= cles)
        self.assertEqual(alertes, [])

    def test_agadir_differe_de_casablanca(self):
        agadir, _h, _a = _bloc('Agadir')
        casa, _h, _a = _bloc('Casablanca')
        self.assertNotEqual(agadir['kwh_kwc_mensuel'], casa['kwh_kwc_mensuel'])
        self.assertNotAlmostEqual(sum(agadir['kwh_kwc_mensuel']), sum(casa['kwh_kwc_mensuel']))

    def test_pvgis_indisponible_null_et_avertissement(self):
        production, _h, alertes = bloc_production_ci(
            productible_mensuel=None, formes_saison={}, derate=PRODUCTION_DERATE,
            coordonnees_figees=COORDS)
        self.assertIsNone(production)
        self.assertEqual(alertes[0]['code'], 'production_indisponible')
        # une saison sans forme : jamais une cloche inventée
        mensuel, formes, _s = _sources('Casablanca')
        formes.pop('ete')
        production, _h, alertes = bloc_production_ci(
            productible_mensuel=mensuel, formes_saison=formes, derate=PRODUCTION_DERATE,
            coordonnees_figees=COORDS)
        self.assertIsNone(production)

    def test_azimut_declare_90_production_inchangee_et_alerte(self):
        reference, _h, _a = _bloc('Casablanca')
        production, _h, alertes = _bloc('Casablanca', toit={'azimut_deg': 90, 'pente_deg': 30})
        self.assertEqual(production['kwh_kwc_mensuel'], reference['kwh_kwc_mensuel'])
        self.assertEqual(production['jours_types'], reference['jours_types'])
        orientation = [a for a in alertes if a['code'] == 'orientation_non_prise_en_compte']
        self.assertEqual(len(orientation), 1)
        self.assertEqual(orientation[0]['message'], MESSAGE_ORIENTATION)

    def test_r1_p4_repli_sert_le_plan_declare_ou_rasant_et_l_alerte(self):
        # R1 (P4, arbitrage coordinatrice 28/10/2026) — sans série horaire, le
        # bloc sert le plan du toit (pente déclarée, défaut toit plat, pose
        # rasante), la production reste la table plein sud : UNE règle,
        # l'alerte « orientation non prise en compte » pour tout plan hors table.
        reference, _h, _a = _bloc('Casablanca')
        declare, _h, alertes = _bloc('Casablanca', toit={'type_pose': 'toit_plat_leste', 'pente_deg': 10})
        self.assertEqual((declare['inclinaison_deg'], declare['azimut_deg']), (10.0, PVGIS_ASPECT_DEG))
        self.assertEqual(declare['kwh_kwc_mensuel'], reference['kwh_kwc_mensuel'])
        self.assertIn('orientation_non_prise_en_compte', {a['code'] for a in alertes})
        self.assertIsNone(declare['inclinaison_source'])      # pente déclarée : aucune source de défaut
        self.assertIsNone(reference['inclinaison_source'])
        toit = {'type_pose': 'toit_plat_leste'}
        rasant, hyp, alertes = _bloc('Casablanca', toit=toit, plan=plan_de_production(toit_rasant(toit)))
        self.assertEqual(rasant['inclinaison_deg'], ANGLE_POSE_RASANTE_DEG)
        self.assertEqual(rasant['inclinaison_source'], SOURCE_ANGLE_POSE_RASANTE)
        self.assertEqual(rasant['kwh_kwc_mensuel'], reference['kwh_kwc_mensuel'])
        self.assertIn('orientation_non_prise_en_compte', {a['code'] for a in alertes})
        self.assertEqual(next(h for h in hyp if h['cle'] == 'inclinaison_deg')['source'],
                         SOURCE_ANGLE_POSE_RASANTE)
        defaut, _h, alertes = _bloc('Casablanca', toit=toit)
        self.assertEqual((defaut['inclinaison_deg'], defaut['inclinaison_source']),
                         (angle_toit_plat_deg(), source_angle_toit_plat(angle_toit_plat_deg())))
        self.assertNotIn('orientation_non_prise_en_compte', {a['code'] for a in alertes})

    def test_bac_acier_sans_calepinage_a_confirmer(self):
        _p, _h, alertes = _bloc('Casablanca', toit={'type_pose': 'bac_acier'})
        self.assertIn('production_a_confirmer_calepinage', {a['code'] for a in alertes})

    def test_calepinage_passe_devant(self):
        mensuel_cal = [100.0] * 12
        production, _h, alertes = _bloc('Casablanca', toit={'azimut_deg': 90},
                                        calepinage={'id': 7, 'kwh_kwc_mensuel': mensuel_cal})
        self.assertEqual(production['source'], 'calepinage')
        self.assertEqual(production['kwh_kwc_mensuel'], mensuel_cal)
        janvier = production['jours_types'][0]['production_kwh_kwc']
        self.assertAlmostEqual(sum(janvier) / (100.0 / 31), 1.0, delta=1e-4)
        self.assertNotIn('orientation_non_prise_en_compte', {a['code'] for a in alertes})


class TestPariteResidentiel(unittest.TestCase):
    """Même ville et même kWc → même production annuelle que le résidentiel."""

    def test_meme_annuelle_que_production_annuelle_pour_kwc(self):
        from apps.ventes.horaire.public import production_annuelle_pour_kwc
        for ville in ('Casablanca', 'Agadir', 'Marrakech'):
            production, _h, _a = _bloc(ville)
            kwc = 42.0
            annuelle = sum(production['kwh_kwc_mensuel']) * kwc
            self.assertEqual(round(annuelle), production_annuelle_pour_kwc(kwc, ville=ville), ville)

    def test_jours_types_annee_lit_la_fonction_partagee(self):
        from apps.ventes import etude_horaire
        self.assertIs(etude_horaire.production_jours_types, production_jours_types)
        jours, _av, _src = etude_horaire.jours_types_annee(
            kwc=10, conso_kwh_mensuelles=[500] * 12, ville='Casablanca',
            jour_reference=datetime.date(2027, 1, 15))
        mensuel, formes, _s = _sources('Casablanca')
        attendu = production_jours_types(10.0, productible_mensuel=mensuel, formes_saison=formes,
                                         derate=PRODUCTION_DERATE)
        self.assertEqual([j['prod_24h'] for j in jours], [m['prod_24h'] for m in attendu])


class TestPlanToitPlat(unittest.TestCase):
    """CMP5 (D-CMP-4=c, fondateur 27/10/2026) — toit plat sans inclinaison
    déclarée : l'inclinaison SUPPOSÉE (20° depuis le 03/12/2026, 30° pour un
    devis envoyé avant) ; l'inclinaison saisie dans le générateur passe devant."""

    def test_toit_plat_sans_pente_vingt_degres_source_dite(self):
        for pose in ('toit_plat_leste', 'toit_plat_fixe'):
            plan = plan_de_production({'type_pose': pose})
            self.assertEqual(plan['angle_deg'], angle_toit_plat_deg())
            self.assertEqual(plan['angle_deg'], 20.0)
            self.assertEqual(plan['angle_deg'], PVGIS_ANGLE_DEG)
            self.assertEqual(plan['source_angle'], 'toit plat sans inclinaison déclarée : 20° (décision '
                                                   'fondateur du 03/12/2026), modifiable dans le générateur')

    def test_devis_envoye_avant_garde_trente_degres_et_sa_phrase_a_l_octet(self):
        # Fondateur 03/12/2026 — « nouveaux rendus seulement » : sous le plan
        # d'un devis envoyé avant la coupure, la phrase CMP5 d'avant à l'octet.
        with plan_suppose(30):
            plan = plan_de_production({'type_pose': 'toit_plat_leste'})
            hors_table = plan_de_production({'type_pose': 'toiture_inclinee'})
        self.assertEqual((plan['angle_deg'], plan['source_angle']), (
            30.0, 'toit plat sans inclinaison déclarée : 30° (décision fondateur du 27/10/2026), '
                  'modifiable dans le générateur'))
        self.assertEqual(hors_table['angle_deg'], 30)

    def test_toit_plat_inclinaison_saisie_dix_degres(self):
        plan = plan_de_production({'type_pose': 'toit_plat_leste', 'pente_deg': 10})
        self.assertEqual(plan['angle_deg'], 10.0)
        self.assertIsNone(plan['source_angle'])

    def test_pente_declaree_et_autres_poses_inchangees(self):
        self.assertEqual(plan_de_production({'type_pose': 'toit_plat_leste',
                                             'pente_deg': 15})['angle_deg'], 15.0)
        self.assertEqual(plan_de_production({'type_pose': 'toiture_inclinee'})['angle_deg'],
                         PVGIS_ANGLE_DEG)
        self.assertEqual(plan_de_production(None)['angle_deg'], PVGIS_ANGLE_DEG)
        self.assertIsNone(plan_de_production({'type_pose': 'bac_acier'})['source_angle'])

    def test_r1_pose_rasante_dix_degres_source_dite(self):
        # R1 (fondateur 28/10/2026) — le toit de la série rasante garde la pose
        # et l'azimut, porte le marqueur ; son plan dit 10° et sa source.
        for pose in ('toit_plat_leste', 'toit_plat_fixe'):
            rasant = toit_rasant({'type_pose': pose, 'azimut_deg': -90})
            self.assertTrue(rasant[CLE_POSE_RASANTE])
            self.assertTrue(bascule_rasante_admissible(rasant))
            plan = plan_de_production(rasant)
            self.assertEqual(plan['angle_deg'], ANGLE_POSE_RASANTE_DEG)
            self.assertEqual(plan['angle_deg'], 10.0)
            self.assertEqual(plan['aspect_deg'], -90.0)
            self.assertEqual(plan['source_angle'], SOURCE_ANGLE_POSE_RASANTE)
            self.assertIn('28/10/2026', plan['source_angle'])
            self.assertIn('modifiable dans le générateur', plan['source_angle'])
        # Sans marqueur, le défaut supposé (CMP5) reste.
        self.assertEqual(plan_de_production({'type_pose': 'toit_plat_leste'})['angle_deg'],
                         angle_toit_plat_deg())

    def test_r1_pente_declaree_ou_autre_pose_jamais_rasante(self):
        # (d) — une pente DÉCLARÉE l'emporte toujours ; le marqueur seul ne
        # change rien à un bac acier ni à une pente saisie (0° compris).
        self.assertIsNone(toit_rasant({'type_pose': 'toit_plat_leste', 'pente_deg': 15}))
        self.assertIsNone(toit_rasant({'type_pose': 'toit_plat_leste', 'pente_deg': 0}))
        self.assertIsNone(toit_rasant({'type_pose': 'bac_acier'}))
        self.assertIsNone(toit_rasant(None))
        plan = plan_de_production({'type_pose': 'toit_plat_leste', 'pente_deg': 15,
                                   CLE_POSE_RASANTE: True})
        self.assertEqual((plan['angle_deg'], plan['source_angle']), (15.0, None))
        plan = plan_de_production({'type_pose': 'bac_acier', CLE_POSE_RASANTE: True})
        self.assertEqual((plan['angle_deg'], plan['source_angle']), (PVGIS_ANGLE_DEG, None))


class TestRevueConstat2ProductionFigee(unittest.TestCase):
    """Revue du 03/12/2026, constat 2 (C&I) : un ré-examen reprend une
    ``production_figee`` à 30° pendant que la contenance du toit plat, les phrases
    et l'alerte « orientation » se calculaient à 20°. Tout ce qui se calcule à
    côté d'une production figée prend SON angle (absent = 30°) ; une production
    neuve range l'angle qu'elle a pris."""

    def test_a_cote_d_une_production_figee_d_avant_tout_est_a_30(self):
        from types import SimpleNamespace

        from apps.ventes.domain.inclinaison_etudes import angle_de_l_etude_ci, plan_de_l_etude_ci
        figee = {'source': 'pvgis', 'inclinaison_deg': 30, 'azimut_deg': 0}  # rangée avant : sans angle supposé
        devis = SimpleNamespace(regles_calcul=14, statut='brouillon', date_envoi=None, date_creation=None,
                                mode_installation='commercial', etude_params={'production_figee': figee})
        self.assertEqual(angle_de_l_etude_ci(devis), 30)
        with plan_de_l_etude_ci(devis):
            hyp, alertes = traces_production(figee, source='pvgis_ville:casablanca', toit={})
            self.assertEqual(angle_toit_plat_deg(), 30.0)
        self.assertNotIn('orientation_non_prise_en_compte', {a['code'] for a in alertes})
        methode = next(h for h in hyp if h['cle'] == 'methode_autoconsommation')
        self.assertIn('(30° plein sud)', methode['source'])
        # Sans production figée : la règle du jour (brouillon : 20°).
        self.assertEqual(angle_de_l_etude_ci(SimpleNamespace(statut='brouillon', date_envoi=None,
                                                             etude_params={})), 20)

    def test_une_production_neuve_range_son_angle(self):
        production, _h, _a = _bloc('Casablanca')
        self.assertEqual(production['inclinaison_supposee_deg'], 20)
        with plan_suppose(30):
            production, _h, _a = _bloc('Casablanca')
        self.assertEqual(production['inclinaison_supposee_deg'], 30)


class TestBaseDeLaPoseCI(unittest.TestCase):
    """ACAL1195 (D-ACAL-44) — un brouillon C&I de niveau 15 lié à un calepinage
    simulé complet calcule son étude sur la pose réelle ; niveau ≤ 14 ou devis
    émis : chemin d'aujourd'hui. Doublures seulement (aucune base de données)."""

    SERVI = {'kwh_kwc_annuel': 1500.0, 'kwh_kwc_mensuel': [125.0] * 12,
             'pertes_et_ombrage_inclus': True, 'kwc_simule': 50.0}
    FIGEE = {'source': 'pvgis', 'kwh_kwc_mensuel': [140.0] * 12}

    def _devis(self, regles=15, statut='brouillon', **params):
        from types import SimpleNamespace
        return SimpleNamespace(pk=1, reference='DEV-ACAL1195', mode_installation='commercial',
                               statut=statut, regles_calcul=regles, company=None, lead=None,
                               etude_params=dict({'production_figee': self.FIGEE}, **params))

    def _rafraichir(self, devis, servi=None):
        from unittest import mock

        from apps.ventes.domain import etude_ci
        etude = {'bilan': {}, 'production': {'source': 'calepinage'}, 'hypotheses': []}
        with mock.patch('apps.ventes.domain.etudes.puissances_etude_horaire', return_value=(50.0, None)), \
                mock.patch.object(etude_ci, 'lire_catalogue_ci', return_value={}), \
                mock.patch.object(etude_ci, '_onduleurs_des_lignes', return_value=[]), \
                mock.patch.object(etude_ci, '_option_avec_du_devis', return_value=(None, False)), \
                mock.patch('apps.ventes.domain.depart_une_batterie_ci.empreinte_depart', side_effect=lambda d, e: e), \
                mock.patch('apps.ventes.domain.depart_une_batterie_ci.poser_depart', side_effect=lambda d, b, e: b), \
                mock.patch('apps.ventes.domain.etude_schema.ecrire') as ecrire, \
                mock.patch('apps.calepinage.selectors_devis.productible_pose_servi',
                           return_value=dict(servi or self.SERVI)) as servi_lu, \
                mock.patch.object(etude_ci, 'etudier_ci', return_value=etude) as etudier:
            bloc = etude_ci.rafraichir_etude_ci_devis(devis)
        return bloc, etudier, ecrire, servi_lu

    def test_niveau_15_base_servie_passe_devant_et_production_recalculee(self):
        from apps.ventes.horaire.base import FORME_HORAIRE_BASE
        bloc, etudier, ecrire, _lu = self._rafraichir(self._devis())
        kwargs = etudier.call_args.kwargs
        self.assertEqual(kwargs['base_production']['kwh_kwc_mensuel'], self.SERVI['kwh_kwc_mensuel'])
        self.assertTrue(kwargs['base_production']['pertes_incluses'])
        self.assertIsNone(kwargs['production_figee'])           # recalculé puis re-figé
        self.assertTrue(ecrire.called)
        forme = [h for h in bloc['hypotheses'] if h['cle'] == 'forme_horaire']
        self.assertEqual([h['valeur'] for h in forme], [FORME_HORAIRE_BASE])

    def test_base_changee_change_l_empreinte_meme_base_ne_recalcule_pas(self):
        premier, _e, _w, _l = self._rafraichir(self._devis())
        autre = dict(self.SERVI, kwh_kwc_mensuel=[120.0] * 12)
        second, _e, _w, _l = self._rafraichir(self._devis(), servi=autre)
        self.assertNotEqual(premier['empreinte'], second['empreinte'])
        _b, etudier, ecrire, _l = self._rafraichir(self._devis(etude_ci=premier))
        self.assertFalse(etudier.called)
        self.assertFalse(ecrire.called)

    def test_niveau_14_chemin_d_aujourd_hui(self):
        from apps.ventes.domain import etude_ci
        bloc, etudier, _w, servi_lu = self._rafraichir(self._devis(regles=14))
        kwargs = etudier.call_args.kwargs
        self.assertIsNone(kwargs['base_production'])
        self.assertEqual(kwargs['production_figee'], self.FIGEE)
        self.assertFalse(servi_lu.called)
        self.assertEqual(bloc['hypotheses'], [])
        stockees = {k: v for k, v in self._devis().etude_params.items()
                    if k not in etude_ci.cles_hors_empreinte()}
        self.assertEqual(bloc['empreinte'], etude_ci._empreinte(stockees, 50.0, [], None))

    def test_acal1195_base_absente_garde_le_bloc_range_et_dit_le_motif(self):
        """ACAL1195 : base None au niveau 15 => bloc figé gardé et motif du diagnostic aux hypothèses."""
        from unittest import mock

        from apps.ventes.horaire import productible_pose
        with mock.patch.object(productible_pose, 'diagnostic_base_de_production',
                               return_value=(None, 'simulation périmée')):
            bloc, etudier, _w, _l = self._rafraichir(self._devis())
        kwargs = etudier.call_args.kwargs
        self.assertIsNone(kwargs['base_production'])
        self.assertEqual(kwargs['production_figee'], self.FIGEE)
        self.assertTrue(any('simulation périmée' in str(h.get('source'))
                            for h in bloc['hypotheses']), bloc['hypotheses'])

    def test_acal1195_bac_acier_et_base_servie_aucune_alerte_a_confirmer(self):
        """ACAL1195 : bac acier + calepinage servi => aucune alerte production_a_confirmer_calepinage."""
        _p, _h, alertes = _bloc('Casablanca', toit={'type_pose': 'bac_acier'},
                                calepinage={'id': 1, 'kwh_kwc_mensuel': [100.0] * 12})
        self.assertNotIn('production_a_confirmer_calepinage', {a['code'] for a in alertes})

    def test_devis_envoye_garde_son_bloc_fige(self):
        _b, etudier, _w, servi_lu = self._rafraichir(self._devis(statut='envoye'))
        self.assertFalse(servi_lu.called)
        self.assertEqual(etudier.call_args.kwargs['production_figee'], self.FIGEE)
        self.assertIsNone(etudier.call_args.kwargs['base_production'])

    def test_base_de_production_sans_marches_reste_residentielle(self):
        from unittest import mock

        from apps.ventes.horaire.productible_pose import base_de_production
        with mock.patch('apps.calepinage.selectors_devis.productible_pose_servi',
                        return_value=dict(self.SERVI)):
            self.assertIsNone(base_de_production(self._devis(), kwc=50.0))
            base = base_de_production(self._devis(), kwc=50.0, marches=('commercial', 'industriel'))
        self.assertEqual(base['kwh_kwc_mensuel'], self.SERVI['kwh_kwc_mensuel'])

    def test_etudier_ci_passe_la_base_en_calepinage_sans_derate_ni_serie(self):
        from unittest import mock

        from apps.ventes.domain import etude_ci
        base = {'kwh_kwc_annuel': 1500.0, 'kwh_kwc_mensuel': [125.0] * 12,
                'pertes_incluses': True, 'source': 'calepinage_enregistre'}
        pvgis = ([140.0] * 12, {'ete': [1.0]}, 'PVGIS test', {'kwh_kwc': [0.1]})
        with mock.patch.object(etude_ci, 'lire_production', return_value=pvgis), \
                mock.patch('apps.ventes.moteur_ci.production.bloc_production_ci',
                           return_value=(None, [], [])) as bloc:
            etude_ci.etudier_ci(None, {'mode': 'commercial', 'site': {'ville': 'Casablanca'},
                                       'taille_explicite_kwc': 50}, base_production=base)
        kwargs = bloc.call_args.kwargs
        self.assertEqual(kwargs['calepinage'], {'id': 'calepinage_enregistre',
                                                'kwh_kwc_mensuel': base['kwh_kwc_mensuel']})
        self.assertEqual(kwargs['productible_mensuel'], pvgis[0])  # la base n'est pas re-dératée
        self.assertIsNone(kwargs['serie'])


class TestPurete(unittest.TestCase):

    def test_aucun_import_django(self):
        with open(module_production.__file__, encoding='utf-8') as fh:
            arbre = ast.parse(fh.read())
        for noeud in ast.walk(arbre):
            if isinstance(noeud, ast.ImportFrom):
                module = noeud.module or ''
            elif isinstance(noeud, ast.Import):
                module = noeud.names[0].name
            else:
                continue
            self.assertNotIn(module.split('.')[0], ('django', 'rest_framework', 'celery'))
            self.assertNotIn('models', module)
            if module.startswith('apps.'):
                self.assertIn(module, ('apps.parametres.pvgis_profils',))
        self.assertTrue(os.path.exists(module_production.__file__))


class TestPoseDessinee(unittest.TestCase):
    """D-ACAL-325 — sans simulation servie, le repli lit l'inclinaison et l'orientation des pans
    DESSINÉS, pondérées par leurs panneaux. PVGIS est doublé : aucun réseau, aucune base de données."""

    EST = {'nb_panneaux': 10, 'inclinaison_deg': 10, 'azimut_deg': 90}
    OUEST = {'nb_panneaux': 30, 'inclinaison_deg': 10, 'azimut_deg': 270}
    SUD_15 = {'nb_panneaux': 20, 'inclinaison_deg': 15, 'azimut_deg': 180}
    # kWh/kWc par mois rendus par le PVGIS doublé, selon l'azimut (0 = sud, −90 = est).
    MENSUEL = {-90.0: 80.0, 90.0: 120.0, 0.0: 150.0}

    def _devis(self, *pans, **champs):
        from types import SimpleNamespace
        valeurs = dict(pk=1, statut='brouillon', date_envoi=None, regles_calcul=15, company=None, lead=None,
                       mode_installation='residentiel', roof_layout=None,
                       etude_params={'toiture': {'pans': list(pans)}})
        return SimpleNamespace(**dict(valeurs, **champs))

    def _base(self, devis, *, fiche=None, societe=None, ombrage=None, muet=False, **kwargs):
        from unittest import mock

        from apps.ventes.domain import pose_dessinee
        ici = 'apps.ventes.domain.inclinaison_residentielle.'
        with mock.patch(ici + '_toiture', return_value={'inclinaison_deg': fiche}), \
                mock.patch(ici + '_lieu', return_value=('Casablanca', 33.5, -7.6)), \
                mock.patch('apps.ventes.horaire.ombrage.perte_ombrage_du_devis', return_value=ombrage), \
                mock.patch('apps.ventes.horaire.productible_societe.productible_du_devis',
                           return_value=societe), \
                mock.patch.object(pose_dessinee, '_mensuel_du_plan', side_effect=lambda plan, *lieu: (
                    None if muet else [self.MENSUEL[plan['aspect_deg']]] * 12)):
            return pose_dessinee.base_pose_dessinee(devis, **kwargs)

    def test_residentiel_production_ponderee_par_les_panneaux(self):
        base = self._base(self._devis(self.EST, self.OUEST))
        # (10 × 80 + 30 × 120) / 40 = 110, pertes système déduites ; jamais l'azimut moyen (sud).
        self.assertAlmostEqual(base['kwh_kwc_mensuel'][0], 110 * PRODUCTION_DERATE, places=2)
        self.assertEqual(base['source'], 'pose_dessinee')
        self.assertTrue(base['pertes_incluses'])
        self.assertEqual([(p['angle_deg'], p['aspect_deg'], p['part']) for p in base['plans']],
                         [(10.0, -90.0, 0.25), (10.0, 90.0, 0.75)])
        ombree = self._base(self._devis(self.EST, self.OUEST), ombrage=10)
        self.assertLess(ombree['kwh_kwc_annuel'], base['kwh_kwc_annuel'])

    def test_residentiel_la_fiche_garde_la_priorite_sur_la_pente(self):
        self.assertEqual(self._base(self._devis(self.SUD_15))['plans'][0]['angle_deg'], 15.0)
        # Fiche remplie et pan plein sud : c'est déjà le plan du repli, rien ne change.
        self.assertIsNone(self._base(self._devis(self.SUD_15), fiche=25))
        plans = self._base(self._devis(self.EST, self.OUEST), fiche=25)['plans']
        self.assertEqual({p['angle_deg'] for p in plans}, {25.0})

    def test_pan_sans_azimut_prend_l_orientation_de_la_fiche_puis_le_plein_sud_suppose(self):
        """Un pan dessiné SANS azimut devenait plein sud alors que la fiche déclare « Est » ; sans fiche, le
        plein sud est dit supposé. L'azimut dessiné garde la priorité, une surface au sol ignore la fiche."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.domain.pose_dessinee import plan_dessine_ci, plans_de_la_pose, texte_des_plans
        muet = {'nb_panneaux': 10, 'inclinaison_deg': 10}
        for orientation, attendus in (('est', [-90.0]), (None, [0.0]), ('autre', [0.0])):
            with self.subTest(orientation=orientation), mock.patch(
                    'apps.crm.devis_selectors.lead_du_devis',
                    return_value=SimpleNamespace(orientation=orientation)):
                plans = self._base(self._devis(muet))['plans']
                self.assertEqual([p['aspect_deg'] for p in plans], attendus)
                self.assertEqual(bool(plans[0].get('orientation_supposee')), orientation != 'est')
        devis = self._devis(muet, self.OUEST, mode_installation='commercial')
        self.assertEqual([p['aspect_deg'] for p in plan_dessine_ci(devis, {'azimut_deg': -90})['plans']],
                         [-90.0, 90.0])
        sans_fiche = plan_dessine_ci(devis, {})
        self.assertIn('10° sud (azimut 180°, 25 %, orientation supposée)', sans_fiche['source_angle'])
        self.assertIn('10° ouest (azimut 270°, 75 %)', sans_fiche['source_angle'])
        au_sol = plans_de_la_pose([{'poids': 5, 'toit': False, 'pente_deg': 15, 'aspect_deg': None}],
                                  pente_fiche=None, angle_suppose=20, aspect_fiche=-90)
        self.assertIn('sud (azimut 180°, 100 %, orientation supposée)', texte_des_plans(au_sol))

    def test_residentiel_le_productible_de_la_societe_garde_son_niveau(self):
        base = self._base(self._devis(self.EST, self.OUEST), societe=1500)
        # 1 500 saisi plein sud × (110 / 150) à la pose dessinée, pertes déduites.
        self.assertAlmostEqual(base['kwh_kwc_annuel'], 1500 * 110 / 150 * PRODUCTION_DERATE, delta=0.5)
        # U5 : l'année est la somme de ses douze mois, au kWh près sur un grand champ (jamais ré-arrondie).
        self.assertEqual(base['kwh_kwc_annuel'], sum(base['kwh_kwc_mensuel']))

    def test_residentiel_pvgis_muet_ou_liste(self):
        devis = self._devis(self.EST, self.OUEST)
        self.assertIsNone(self._base(devis, muet=True))
        rangee = self._base(devis)
        self.assertEqual(self._base(devis, rangee=rangee, muet=True), rangee)
        self.assertEqual(self._base(devis, rangee=rangee, en_liste=True, muet=True), rangee)
        self.assertIsNone(self._base(devis, en_liste=True))

    def _fermes(self, mode):
        for champs in ({'statut': 'envoye'}, {'statut': 'accepte'}, {'statut': 'signe'},
                       {'date_envoi': datetime.datetime(2026, 12, 1)}, {'regles_calcul': 14}):
            yield champs, self._devis(self.EST, self.OUEST, mode_installation=mode, **champs)

    def test_devis_envoye_accepte_signe_ou_anterieur_inchange(self):
        from apps.ventes.domain.pose_dessinee import figee_d_un_autre_dessin, plan_dessine_ci
        for champs, devis in self._fermes('residentiel'):
            with self.subTest(marche='residentiel', **champs):
                self.assertIsNone(self._base(devis))
        for champs, devis in self._fermes('commercial'):
            with self.subTest(marche='commercial', **champs):
                self.assertIsNone(plan_dessine_ci(devis, {}))
                self.assertFalse(figee_d_un_autre_dessin(devis, {'inclinaison_source': 'x'}, None))

    def test_ci_plan_dessine_et_priorite_de_la_fiche(self):
        from apps.ventes.domain.pose_dessinee import plan_dessine_ci
        devis = self._devis(self.EST, self.OUEST, mode_installation='commercial')
        plan = plan_dessine_ci(devis, {})
        self.assertEqual(plan['angle_deg'], 10.0)
        self.assertIsNone(plan['aspect_deg'])  # deux orientations : aucun azimut unique n'est publié
        self.assertTrue(plan['source_angle'].startswith(module_production.SOURCE_ANGLE_POSE_DESSINEE))
        self.assertEqual(plan_dessine_ci(devis, {'pente_deg': 5})['angle_deg'], 5.0)
        self.assertIsNone(plan_dessine_ci(self._devis(mode_installation='commercial'), {}))

    def test_ci_serie_horaire_ponderee_et_jamais_partielle(self):
        from unittest import mock

        from apps.ventes.domain import etude_ci
        from apps.ventes.domain.pose_dessinee import plan_dessine_ci
        plan = plan_dessine_ci(self._devis(self.EST, self.OUEST, mode_installation='commercial'), {})

        def pvgis(_lat, _lon, *, angle_deg, aspect_deg, montage):
            return {'kwh_kwc': [self.MENSUEL[aspect_deg]] * 8760, 'annees': [2015] * 12}
        cible = 'apps.parametres.pvgis_profils.serie_horaire_annee_type'
        with mock.patch(cible, side_effect=pvgis):
            serie = etude_ci._serie_horaire(33.5, -7.6, {'plan_dessine': plan})
        self.assertEqual(len(serie['kwh_kwc']), 8760)
        self.assertAlmostEqual(serie['kwh_kwc'][0], 110.0, places=3)
        self.assertEqual(serie['plan'], plan)
        with mock.patch(cible, side_effect=lambda *a, aspect_deg, **k: (
                pvgis(*a, aspect_deg=aspect_deg, **k) if aspect_deg < 0 else None)):
            self.assertIsNone(etude_ci._serie_horaire(33.5, -7.6, {'plan_dessine': plan}))

    def _etudier(self, devis, *, serie=True, **kwargs):
        from unittest import mock

        from apps.ventes.domain import etude_ci
        lus = []

        def lire(_site, *, toit=None):
            lus.append((toit or {}).get('plan_dessine'))
            mensuel, formes, source = _sources('Casablanca')
            plan = (toit or {}).get('plan_dessine') or plan_de_production(toit)
            return mensuel, formes, source, ({'kwh_kwc': [0.15] * 8760, 'annees': [2015] * 12, 'plan': plan}
                                             if serie else None)
        entrees = {'mode': 'commercial', 'site': {'ville': 'Casablanca'}, 'taille_explicite_kwc': 50}
        with mock.patch.object(etude_ci, 'lire_production', side_effect=lire):
            return etude_ci.etudier_ci(None, entrees, devis=devis, **kwargs), lus

    def test_ci_etude_calculee_sur_la_pose_dessinee_et_dite_estimee(self):
        devis = self._devis(self.EST, self.OUEST, mode_installation='commercial')
        etude, lus = self._etudier(devis)
        self.assertEqual([p['angle_deg'] for p in lus[0]['plans']], [10.0, 10.0])
        self.assertTrue(etude['production']['inclinaison_source'].startswith('pose dessinée au calepinage'))
        hyp = [h for h in etude['hypotheses'] if h['cle'] == 'inclinaison_deg']
        self.assertEqual([h['statut'] for h in hyp], ['estimation'])
        # PVGIS muet : le chemin d'aujourd'hui sert, et l'orientation non prise en compte est dite.
        muette, _lus = self._etudier(devis, serie=False)
        self.assertIn('orientation_non_prise_en_compte', {a['code'] for a in muette['alertes']})

    def test_ci_production_figee_d_un_autre_dessin_recalculee_au_brouillon_seulement(self):
        figee = self._etudier(None)[0]['production']
        brouillon = self._devis(self.EST, self.OUEST, mode_installation='commercial')
        etude, lus = self._etudier(brouillon, production_figee=figee)
        self.assertEqual(len(lus), 1)
        self.assertTrue(etude['production']['inclinaison_source'].startswith('pose dessinée au calepinage'))
        # Même dessin : la production figée sert, rien n'est relu.
        self.assertEqual(self._etudier(brouillon, production_figee=etude['production'])[1], [])
        for champs, devis in self._fermes('commercial'):
            with self.subTest(**champs):
                gardee, lus = self._etudier(devis, production_figee=figee)
                self.assertEqual(lus, [])
                self.assertEqual(gardee['production']['kwh_kwc_mensuel'], figee['kwh_kwc_mensuel'])


if __name__ == '__main__':
    unittest.main()
