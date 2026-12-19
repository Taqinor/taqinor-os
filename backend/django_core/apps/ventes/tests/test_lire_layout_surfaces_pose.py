"""ERR-QAH-CALEPINAGE-SOL-DEVIS-422 — un champ au sol enregistré est COMPTÉ.

REPRO (QA 30/09) : calepinage → Terrain → « Calculer » → « Enregistrer le
champ » (≈340 modules sous ``poseSurfaces[0].engine.modules``) → « Générer le
devis » → 422 « Aucun panneau détecté dans le layout… ». Le lecteur unique
``geometrie.lire_layout`` (QJR165), qu'utilisent le pré-vol
``validate_composition_for_layout`` ET la création, ne lisait que ``result``
et les pans de toiture : il rendait 0.

ACAL59 — réécrit sur la sortie de ``pans_du_document`` (la primitive qui a
absorbé ``compte_surfaces_de_pose``) : une surface de pose est un PAN, son
compte s'ADDITIONNE à celui du toit (plus un simple repli).

``SimpleTestCase`` : la lecture est PURE (un dict entre, un tuple sort).

Run :
    python manage.py test apps.ventes.tests.test_lire_layout_surfaces_pose -v2
"""
from django.test import SimpleTestCase

from apps.ventes.domain.geometrie import lire_layout, pans_du_document


def _layout_sol(modules=340, **surface):
    """Le ``roof_layout`` qu'écrit ``ModeTerrain.jsx`` (``documentTerrain``)."""
    return {
        'poseSurfaces': [dict({
            'kind': 'sol', 'id': 'TERRAIN', 'label': 'Champ au sol',
            'contourM': [[0, 0], [40, 0], [40, 25], [0, 25]], 'areaM2': 1000,
            'rowAzimuthDeg': 180, 'tiltDeg': 25,
            'engine': {'modules': modules, 'tables': [], 'rowPitchM': 4.2},
        }, **surface)],
    }


class LireLayoutSurfacesDePoseTest(SimpleTestCase):
    def test_un_champ_au_sol_enregistre_est_compte(self):
        self.assertEqual(lire_layout(_layout_sol()).compte, 340)
        pans = pans_du_document(_layout_sol())
        self.assertEqual([(p['kind'], p['modules']) for p in pans],
                         [('sol', 340)])

    def test_le_kwc_est_mesure_quand_la_puissance_module_est_saisie(self):
        lecture = lire_layout(_layout_sol(moduleWc=550))
        self.assertEqual(lecture.compte, 340)
        self.assertAlmostEqual(lecture.kwc, 187.0)
        self.assertEqual(lecture.watt, 550)
        self.assertAlmostEqual(lecture.pans[0]['kwc'], 187.0)

    def test_sans_puissance_saisie_aucun_kwc_invente(self):
        pan, = pans_du_document(_layout_sol())
        self.assertEqual(pan['modules'], 340)
        self.assertIsNone(pan['kwc'])
        self.assertIn('Champ au sol', pan['refus'])
        self.assertEqual(lire_layout(_layout_sol()).kwc, 0.0)

    def test_le_toit_du_result_racine_s_additionne_a_la_surface(self):
        # D-ACAL-5 : le ``result`` racine est le TOIT seul ; sans zone, il
        # est lu, et la surface de pose est un pan de plus.
        layout = dict(_layout_sol(moduleWc=550),
                      result={'panels': 12, 'kwc': 6.6})
        lecture = lire_layout(layout)
        self.assertEqual(lecture.compte, 12 + 340)
        self.assertAlmostEqual(lecture.kwc, 6.6 + 187.0)

    def test_plusieurs_surfaces_se_totalisent(self):
        layout = _layout_sol(100, moduleWc=500)
        layout['poseSurfaces'].append({
            'kind': 'ombriere', 'moduleWc': 500,
            'engine': {'modules': 40}})
        pans = pans_du_document(layout)
        self.assertEqual(sum(p['modules'] for p in pans), 140)
        self.assertAlmostEqual(sum(p['kwc'] for p in pans), 70.0)
        self.assertEqual(lire_layout(layout).compte, 140)

    def test_surface_sans_plan_moteur_ignoree(self):
        layout = {'poseSurfaces': [{'kind': 'sol', 'engine': {'modules': None}},
                                   'pas-un-dict', {'kind': 'sol'}]}
        pans = pans_du_document(layout)
        self.assertEqual([p['modules'] for p in pans], [0, 0])
        self.assertTrue(all('non pavé' in p['avertissement'] for p in pans))
        self.assertEqual(lire_layout(layout).compte, 0)

    def test_layout_muet_reste_a_zero(self):
        self.assertEqual(lire_layout({}).compte, 0)
        self.assertEqual(pans_du_document(None), [])

    def test_modules_affleurants_seuls_comptes(self):
        """ACAL1029 (D-ACAL-39) — 42 affleurants + 10 sur châssis + 176 au
        sol ⇒ 42 ; sans clé ``flush`` ⇒ 0, pans inchangés par ailleurs.
        Mutant : compter toute zone ⇒ 52 ⇒ rouge."""
        from apps.ventes.domain.geometrie import modules_affleurants
        layout = _layout_sol(176, moduleWc=550)
        layout['zones'] = [
            {'id': 'A', 'geometry': {'count': 42, 'flush': True, 'tiltDeg': 25}},
            {'id': 'B', 'geometry': {'count': 10, 'flush': False, 'tiltDeg': 25}}]
        pans = pans_du_document(layout)
        self.assertEqual([p['affleurant'] for p in pans], [True, False, False])
        self.assertEqual(modules_affleurants(layout), 42)
        for zone in layout['zones']:
            del zone['geometry']['flush']
        self.assertEqual(modules_affleurants(layout), 0)
        self.assertEqual([p['modules'] for p in pans_du_document(layout)], [42, 10, 176])
        self.assertEqual(modules_affleurants(None), 0)

    def test_acal916_chaque_surface_a_sa_puissance_sans_modules(self):
        """ACAL916 — zone 42 × 710 W + champ 176 × 550 Wc, SANS ``modules[]``
        ⇒ deux modèles, rendus aussi par ``modeles_designes`` ; une seule
        puissance ⇒ inchangé au bit près (un groupe, ``modeles_designes`` vide).
        Mutant : grouper au watt du toit ⇒ un seul modèle 218 × 710 ⇒ rouge."""
        from apps.ventes.domain.geometrie import modeles_designes
        layout = _layout_sol(176, moduleWc=550)
        layout.update(panelWatt=710, zones=[{'id': 'Z1', 'geometry': {'count': 42}}])
        attendu = [{'produit_id': None, 'watt': 710, 'count': 42},
                   {'produit_id': None, 'watt': 550, 'count': 176}]
        self.assertEqual(lire_layout(layout).modeles, attendu)
        self.assertEqual(modeles_designes(layout), attendu)
        layout['poseSurfaces'][0]['moduleWc'] = 710
        self.assertEqual(lire_layout(layout).modeles,
                         [{'produit_id': None, 'watt': 710, 'count': 218}])
        self.assertEqual(modeles_designes(layout), [])


def _document_deux_pans(existant):
    """R42-17 — 1 module 710 W, 2 pans ; le second porte les 6 panneaux posés."""
    return {'version': 2, 'modules': [{'id': 'm1', 'pmaxWc': 710}], 'zones': [
        {'id': 'a', 'label': 'Pan 1', 'geometry': {'moduleId': 'm1', 'panels': []}},
        dict({'id': 'b', 'label': 'Pan 2', 'geometry': {
            'moduleId': 'm1', 'panels': [{'cx': i, 'cy': 0} for i in range(6)]}},
            **({'existant': True} if existant else {}))]}


class RefusSansPanneauNeufDitLaVeriteTest(SimpleTestCase):
    """R42-17 — l'en-tête dit « 6 panneaux · 4,26 kWc » (la somme de
    ``pans_du_document``, pans existants compris) ; le devis, lui, ne vend
    jamais un pan « existant » (Critique D1) et rend 0. Seule forme où les deux
    divergent : les 6 panneaux sont sur un pan marqué existant. Le refus le dit,
    lu sur le MÊME lecteur, au lieu de « aucun panneau détecté ».
    Mutant : garder ``MSG_AUCUN_PANNEAU`` pour ce document ⇒ rouge."""

    def _prevol(self, document):
        from apps.ventes.domain.geometrie import validate_composition_for_layout
        from apps.ventes.tests.test_qjr_pipeline_verifier import _CatalogueFictif
        with _CatalogueFictif():
            return validate_composition_for_layout(document, None)

    def test_les_panneaux_deja_en_place_sont_nommes_avec_le_chiffre_de_l_en_tete(self):
        from apps.ventes.domain.etape_composer import MSG_AUCUN_PANNEAU
        document = _document_deux_pans(existant=True)
        pans = pans_du_document(document)
        self.assertEqual(sum(p['modules'] for p in pans), 6)  # le chiffre de l'en-tête
        self.assertAlmostEqual(sum(p['kwc'] or 0 for p in pans), 4.26)
        self.assertEqual(lire_layout(document).compte, 0)  # rien de neuf à vendre (D1)
        erreurs = self._prevol(document)
        self.assertEqual(len(erreurs), 1)
        self.assertNotEqual(erreurs[0], MSG_AUCUN_PANNEAU)
        for attendu in ('6 panneaux', 'déjà en place', '« Pan 2 »', 'Modules déjà en place',
                        "l'étape Toit", "l'étape Panneaux", '« Générer le devis »'):
            self.assertIn(attendu, erreurs[0])

    def test_le_meme_document_sans_pan_existant_passe(self):
        self.assertEqual(lire_layout(_document_deux_pans(existant=False)).compte, 6)
        self.assertIsNone(self._prevol(_document_deux_pans(existant=False)))

    def test_aucun_panneau_dit_quoi_faire_et_a_quelle_etape(self):
        from apps.ventes.domain.etape_composer import MSG_AUCUN_PANNEAU
        self.assertEqual(self._prevol({'zones': [{'id': 'a', 'geometry': {}}]}),
                         [MSG_AUCUN_PANNEAU])
        for interdit in ('layout', 'optimiseur'):
            self.assertNotIn(interdit, MSG_AUCUN_PANNEAU.lower())
        for attendu in ("l'étape Toit", "l'étape Panneaux", '« Générer le devis »'):
            self.assertIn(attendu, MSG_AUCUN_PANNEAU)
