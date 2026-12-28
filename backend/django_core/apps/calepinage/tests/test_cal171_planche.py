"""CAL171 — la planche se compose de la géométrie STOCKÉE, ou elle refuse.

Ces essais sont PURS : ils ne touchent ni la base ni WeasyPrint. C'est
délibéré — la composition du SVG est là où les erreurs se logent (repère
retourné, obstacle pivoté, emprise inventée), et elle doit rester vérifiable
partout, y compris sur un poste sans bibliothèque graphique. Le rendu PDF
lui-même n'ajoute rien à vérifier ici : il délègue à ``core.pdf.render_pdf``
(ARC11), déjà couvert par ses propres essais.

Run :
    python manage.py test apps.calepinage.tests.test_cal171_planche -v2
"""
import math

from django.test import SimpleTestCase

from apps.calepinage.services.planche import (
    PlancheRefusee, _dimensions_module, _echelle_de_dessin, coins_du_module,
    geometrie_de_planche,
    html_de_planche, nom_de_fichier, svg_de_planche, texte_de_longueur,
)

#: Un document de conception minimal mais RÉEL : contour en ``[lat, lng]``,
#: pan en ``[lng, lat]``, un obstacle relevé et deux modules posés.
LAYOUT = {
    'version': 2,
    'outline': [[33.5, -7.6], [33.5, -7.5999], [33.5001, -7.5999],
                [33.5001, -7.6]],
    'panelWatt': 720,
    'zones': [{
        'id': 'z1',
        'label': 'Pan Sud',
        'vertices': [[-7.6, 33.5], [-7.5999, 33.5], [-7.5999, 33.5001],
                     [-7.6, 33.5001]],
        'obstacles': [{'id': 'obs-1', 'centerLng': -7.59995,
                       'centerLat': 33.50005, 'lengthM': 0.8, 'widthM': 1.2,
                       'type': 'cheminee', 'provenance': 'RELEVE'}],
        'geometry': {
            'azimuthDeg': 180.0, 'tiltDeg': 15.0, 'count': 2,
            'panelOrientation': 'landscape',
            'origin': [-7.6, 33.5],
            'panels': [{'cx': 1.0, 'cy': 1.0}, {'cx': 3.5, 'cy': 1.0}],
        },
    }],
}


class GeometrieDePlancheTest(SimpleTestCase):
    def test_refuse_un_calepinage_sans_conception(self):
        for vide in (None, {}, {'zones': []}, {'outline': []}):
            with self.assertRaises(PlancheRefusee) as capture:
                geometrie_de_planche(vide)
            self.assertEqual(capture.exception.champ, 'roof_layout')
            self.assertIn('conception', str(capture.exception).lower())

    def test_projette_le_contour_et_les_pans_en_metres(self):
        geometrie = geometrie_de_planche(LAYOUT)
        self.assertEqual(len(geometrie['contour']), 4)
        self.assertEqual(len(geometrie['pans']), 1)
        x0, y0, x1, y1 = geometrie['etendue']
        # 0,0001° de latitude ≈ 11,1 m ; l'étendue doit être de cet ordre et
        # JAMAIS de l'ordre du degré (repère non projeté).
        self.assertGreater(x1 - x0, 5.0)
        self.assertLess(x1 - x0, 30.0)
        self.assertGreater(y1 - y0, 5.0)
        self.assertLess(y1 - y0, 30.0)

    def test_les_modules_sont_les_centres_reellement_poses(self):
        pan = geometrie_de_planche(LAYOUT)['pans'][0]
        self.assertEqual(len(pan['modules']), 2)
        # L'écart entre les deux centres est celui du document (3,5 - 1,0).
        self.assertAlmostEqual(pan['modules'][1][0] - pan['modules'][0][0],
                               2.5, places=6)
        self.assertAlmostEqual(pan['modules'][1][1], pan['modules'][0][1],
                               places=6)

    def test_l_obstacle_garde_son_orientation_nord_sud(self):
        obstacle = geometrie_de_planche(LAYOUT)['obstacles'][0]
        # ``lengthM`` est l'étendue NORD-SUD, ``widthM`` l'EST-OUEST : les
        # confondre pivoterait l'obstacle de 90°.
        self.assertAlmostEqual(obstacle['hauteur'], 0.8, places=6)
        self.assertAlmostEqual(obstacle['largeur'], 1.2, places=6)

    def test_un_pan_sans_azimut_ne_se_voit_pas_attribuer_zero(self):
        layout = {'outline': LAYOUT['outline'],
                  'zones': [{'id': 'z1',
                             'vertices': LAYOUT['zones'][0]['vertices']}]}
        pan = geometrie_de_planche(layout)['pans'][0]
        self.assertIsNone(pan['azimut_deg'])
        self.assertIsNone(pan['pente_deg'])


def _toit_plat_au_curseur(avec_tables):
    """D-ACAL-149 — un toit plat qui porte la valeur du curseur (22)."""
    import copy

    layout = copy.deepcopy(LAYOUT)
    layout['zones'][0].update(roofType='flat', pitchDeg=22)
    if not avec_tables:
        del layout['zones'][0]['geometry']['tiltDeg']
    return layout


class PenteDuToitPlatTest(SimpleTestCase):
    """D-ACAL-149 — sans ``tiltDeg``, la planche lit 0 pour un toit plat ;
    ``toit_plat_corrige=False`` (devis envoyé avant la coupure) rend la
    planche d'avant à l'octet près."""

    def test_toit_plat_sans_tables_lit_zero(self):
        pan = geometrie_de_planche(_toit_plat_au_curseur(False))['pans'][0]
        self.assertEqual(pan['pente_deg'], 0.0)
        svg = svg_de_planche(geometrie_de_planche(_toit_plat_au_curseur(False)))
        self.assertIn('inclinaison 0°', svg)
        self.assertNotIn('inclinaison 22°', svg)

    def test_les_tables_posees_priment_toujours(self):
        for corrige in (True, False):
            pan = geometrie_de_planche(_toit_plat_au_curseur(True),
                                       toit_plat_corrige=corrige)['pans'][0]
            self.assertEqual(pan['pente_deg'], 15.0)

    def test_devis_ferme_rend_la_planche_d_avant_a_l_octet(self):
        """Avant D-ACAL-149 la planche ne lisait pas ``roofType`` : le même
        document SANS ``roofType`` est la référence d'hier."""
        hier = _toit_plat_au_curseur(False)
        del hier['zones'][0]['roofType']
        ferme = geometrie_de_planche(_toit_plat_au_curseur(False),
                                     toit_plat_corrige=False)
        self.assertEqual(ferme['pans'][0]['pente_deg'], 22.0)
        self.assertEqual(svg_de_planche(ferme, titre='T', pied='p'),
                         svg_de_planche(geometrie_de_planche(hier), titre='T', pied='p'))


class DimensionsModuleTest(SimpleTestCase):
    def test_dimensions_sourcees_par_le_kit_declare(self):
        self.assertEqual(_dimensions_module({'panelWatt': 720}),
                         (2.384, 1.303))

    def test_puissance_inconnue_ne_produit_aucune_dimension(self):
        # Une emprise plausible mais non sourcée se lirait comme une emprise
        # mesurée : on préfère l'absence.
        self.assertIsNone(_dimensions_module({'panelWatt': 615}))
        self.assertIsNone(_dimensions_module({}))


class LegendeEtEchelleR321Test(SimpleTestCase):
    """R3-21 — la légende tient dans le bandeau, la mention d'échelle ne
    chevauche pas les graduations de la barre."""

    def test_un_libelle_long_se_coupe_a_la_largeur_du_bandeau(self):
        import re

        from apps.calepinage.services.planche import (
            CARACTERES_PAR_LIGNE_LEGENDE, _legende_svg,
        )
        from apps.calepinage.services.planche_mentions import (
            LIBELLE_MODULE_SANS_POSE,
        )

        morceaux, fin = _legende_svg(
            0.0, 0.0, [('#000', '#fff', LIBELLE_MODULE_SANS_POSE)])
        textes = [re.sub('<[^>]+>', '', m) for m in morceaux if '<text' in m]
        lignes = textes[1:]  # la première est le titre « LÉGENDE »
        self.assertGreater(len(lignes), 1)
        self.assertTrue(all(len(t) <= CARACTERES_PAR_LIGNE_LEGENDE
                            for t in lignes), lignes)
        self.assertEqual(' '.join(lignes).replace('&#x27;', "'"),
                         LIBELLE_MODULE_SANS_POSE)
        self.assertGreater(fin, 5.0 + 4.6)  # la hauteur suit les lignes

    def test_la_mention_d_echelle_est_au_dessus_de_la_barre(self):
        import re

        svg = svg_de_planche(geometrie_de_planche(LAYOUT))
        mention = re.search(
            r'<text x="[\d.]+" y="([\d.]+)" font-size="3" fill="[^"]+">'
            r'Échelle du tracé', svg)
        barre = re.search(r'<g><rect x="[\d.]+" y="([\d.]+)" '
                          r'width="[\d.]+" height="1.6"', svg)
        self.assertTrue(mention and barre)
        self.assertLess(float(mention.group(1)), float(barre.group(1)))


class SvgDePlancheTest(SimpleTestCase):
    def setUp(self):
        self.svg = svg_de_planche(geometrie_de_planche(LAYOUT),
                                  titre='Toiture atelier')

    def test_le_svg_est_un_a3_paysage_autonome(self):
        self.assertTrue(self.svg.lstrip().startswith('<?xml'))
        self.assertIn('width="420mm" height="297mm"', self.svg)
        self.assertIn('viewBox="0 0 420 297"', self.svg)
        self.assertTrue(self.svg.rstrip().endswith('</svg>'))

    def test_aucun_acces_reseau_dans_le_document(self):
        # La seule URL admise est l'espace de noms SVG, qui n'est jamais
        # RÉSOLU par un rendu : c'est un identifiant, pas une ressource.
        corps = self.svg.replace('http://www.w3.org/2000/svg', '')
        for interdit in ('http://', 'https://', '<image', '@import', 'url('):
            self.assertNotIn(interdit, corps)

    def test_le_dessin_reste_dans_les_marges_de_la_feuille(self):
        import re

        coordonnees = [float(v) for v in
                       re.findall(r'(?:x1|x2|y1|y2)="([-\d.]+)"', self.svg)]
        coordonnees += [float(c) for couple in
                        re.findall(r'points="([^"]+)"', self.svg)
                        for point in couple.split()
                        for c in point.split(',')]
        self.assertTrue(coordonnees)
        self.assertGreaterEqual(min(coordonnees), 0.0)
        self.assertLessEqual(max(coordonnees), 420.0)

    def test_les_cotes_sont_en_metres_a_la_francaise(self):
        self.assertIn(' m<', self.svg)
        self.assertEqual(texte_de_longueur(12.345), '12,35 m')

    def test_les_deux_modules_sont_dessines(self):
        # Emprise sourcée (720 Wc) -> deux polygones de module.
        self.assertGreaterEqual(self.svg.count('stroke="#2e7d32"'), 2)

    def test_le_titre_est_echappe(self):
        svg = svg_de_planche(geometrie_de_planche(LAYOUT),
                             titre='Toiture <script>')
        self.assertNotIn('<script>', svg)
        self.assertIn('&lt;script&gt;', svg)

    def test_l_echelle_tient_dans_la_zone_de_dessin(self):
        etendue = geometrie_de_planche(LAYOUT)['etendue']
        echelle = _echelle_de_dessin(etendue)
        largeur_mm = (etendue[2] - etendue[0]) * echelle
        self.assertLessEqual(round(largeur_mm, 3),
                             420.0 - 2 * 12.0 - 84.0 + 0.001)
        self.assertGreater(echelle, 0.0)


class _Pivot:
    """Un calepinage sans base, à l'état de conception voulu (ACAL1006)."""

    def __init__(self, etat):
        self.pk, self.roof_layout, self.etat_conception = 9, LAYOUT, etat

    def __str__(self):
        return 'Calepinage 9'


class ConceptionRapideTest(SimpleTestCase):
    """ACAL1008 — rien d'un calepinage « rapide » ne sort côté client ;
    un calepinage « complet » sort comme aujourd'hui (mutant : ignorer
    l'état ⇒ les trois sorties du rapide passent, échec)."""

    def test_planche_refusee_puis_acceptee_une_fois_verifiee(self):
        from apps.calepinage.selectors_devis import MOTIF_CONCEPTION_RAPIDE
        from apps.calepinage.services.planche import planche_svg_ou_vide, rendre_planche_svg

        with self.assertRaises(PlancheRefusee) as capture:
            rendre_planche_svg(_Pivot('rapide'), pied='pied')
        self.assertEqual(str(capture.exception), MOTIF_CONCEPTION_RAPIDE)
        self.assertEqual(capture.exception.champ, 'etat_conception')
        self.assertEqual(planche_svg_ou_vide(_Pivot('rapide')), '')
        complet = rendre_planche_svg(_Pivot('complet'), pied='pied')
        # c3ed00b2f6 : sans titre saisi, aucun numéro interne en titre.
        self.assertNotIn('Calepinage 9', complet)
        self.assertEqual(complet, svg_de_planche(geometrie_de_planche(LAYOUT), pied='pied'))
        titre = _Pivot('complet')
        titre.titre = 'Villa Atlas'
        self.assertEqual(rendre_planche_svg(titre, pied='pied'),
                         svg_de_planche(geometrie_de_planche(LAYOUT), titre='Villa Atlas', pied='pied'))

    def test_rendement_de_la_pose_jamais_servi(self):
        from apps.calepinage.selectors_devis import productible_pose_du_calepinage

        self.assertIsNone(productible_pose_du_calepinage(_Pivot('rapide'), tolerance_kwc_ratio=0.05))

    def test_annexe_du_site_omise(self):
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes import calepinage_options as co

        devis = SimpleNamespace(pk=5, company=object(), roof_layout=None, statut='brouillon')
        layout = {'zones': [{'azimut_deg': 180, 'inclinaison_deg': 15}]}
        with mock.patch('apps.calepinage.selectors.calepinage_du_devis', return_value=_Pivot('rapide')):
            self.assertIsNone(co.parametres_site_publics(devis, layout, {'productible_ville': 'Casablanca'}))
        # D4 : un devis déjà envoyé (ou accepté, refusé, expiré) garde son annexe.
        for statut in ('envoye', 'accepte', 'refuse', 'expire'):
            envoye = SimpleNamespace(pk=5, company=object(), roof_layout=None, statut=statut)
            with mock.patch('apps.calepinage.selectors.calepinage_du_devis', return_value=_Pivot('rapide')), \
                    mock.patch.object(co, '_ombrage_mesure', return_value=False):
                annexe = co.parametres_site_publics(envoye, layout, {'productible_ville': 'Casablanca'})
            self.assertEqual((annexe or {}).get('irradiation'), {'source': 'PVGIS', 'ville': 'Casablanca'}, statut)
        with mock.patch('apps.calepinage.selectors.calepinage_du_devis', return_value=_Pivot('complet')), \
                mock.patch.object(co, '_ombrage_mesure', return_value=False):
            annexe = co.parametres_site_publics(devis, layout, {'productible_ville': 'Casablanca'})
        self.assertEqual(annexe['irradiation'], {'source': 'PVGIS', 'ville': 'Casablanca'})


class EnveloppeHtmlTest(SimpleTestCase):
    def test_le_html_porte_le_svg_et_le_format_a3(self):
        html = html_de_planche('<svg/>')
        self.assertIn('size:A3 landscape', html)
        self.assertIn('<svg/>', html)

    def test_p102_16_un_document_de_plusieurs_pages_les_numerote(self):
        from apps.calepinage.services.planche_pan import STYLE_FEUILLE_PAN, _svgs_de_pans

        planche = svg_de_planche(geometrie_de_planche(LAYOUT))
        pages = ''.join('<div class="feuille-pan">%s</div>' % s for s in _svgs_de_pans(LAYOUT, []))
        html = html_de_planche(planche, STYLE_FEUILLE_PAN, pages)
        self.assertEqual(html.count('</svg>'), 2)
        self.assertLess(html.index('>1 / 2</text>'), html.index('>2 / 2</text>'))
        # Une seule page : rien n'est ajouté au dessin.
        self.assertIn(planche, html_de_planche(planche))

    def test_le_nom_de_fichier_est_assaini(self):
        class Faux:
            pk = 41
            titre = 'Toiture / atelier «Bouskoura»'

        nom = nom_de_fichier(Faux(), 'pdf')
        self.assertTrue(nom.startswith('calepinage-41-'))
        self.assertTrue(nom.endswith('.pdf'))
        self.assertNotIn('/', nom)
        self.assertNotIn(' ', nom)


# ── ACAL601 — chaque module dans son vrai sens ──────────────────────────────

def _layout_de_48_modules(pose, pas=1.323):
    import copy

    layout = copy.deepcopy(LAYOUT)
    geometrie = layout['zones'][0]['geometry']
    geometrie['panelOrientation'] = pose
    geometrie['count'] = 48
    geometrie['panels'] = [{'cx': 1.0 + pas * i, 'cy': 1.0}
                           for i in range(48)]
    return layout


def _se_recouvrent(a, b):
    """Deux rectangles alignés sur les axes (azimut 180°) : recouvrement ?"""
    ax = [p[0] for p in a]
    ay = [p[1] for p in a]
    bx = [p[0] for p in b]
    by = [p[1] for p in b]
    return (min(ax) < max(bx) - 1e-9 and min(bx) < max(ax) - 1e-9
            and min(ay) < max(by) - 1e-9 and min(by) < max(ay) - 1e-9)


class EmpriseVraieDesModulesTest(SimpleTestCase):
    def _coins(self, pose, **modifs):
        pan = dict(geometrie_de_planche(_layout_de_48_modules(pose))['pans'][0],
                   **modifs)
        return pan, [coins_du_module(pan, c) for c in pan['modules']]

    def test_48_modules_portrait_au_pas_de_1_323_ne_se_recouvrent_pas(self):
        pan, coins = self._coins('portrait')
        self.assertEqual(len(coins), 48)
        for carre in coins:
            largeur = max(p[0] for p in carre) - min(p[0] for p in carre)
            hauteur = max(p[1] for p in carre) - min(p[1] for p in carre)
            self.assertAlmostEqual(largeur, 1.303, places=3)
            # 2,384 x cos(15 deg) dans la pente (le LAYOUT du fichier est a 15).
            self.assertAlmostEqual(hauteur, 2.384 * 0.9659258, places=3)
        for i, a in enumerate(coins):
            for b in coins[i + 1:]:
                self.assertFalse(_se_recouvrent(a, b))

    def test_pente_de_30_degres_donne_2_065_m_dans_la_pente(self):
        _pan, coins = self._coins('portrait', pente_deg=30.0)
        hauteur = (max(p[1] for p in coins[0]) - min(p[1] for p in coins[0]))
        self.assertAlmostEqual(hauteur, 2.065, places=3)

    def test_paysage_le_grand_cote_le_long_de_la_rangee(self):
        _pan, coins = self._coins('landscape')
        largeur = max(p[0] for p in coins[0]) - min(p[0] for p in coins[0])
        self.assertAlmostEqual(largeur, 2.384, places=3)

    def test_pose_mixte_lit_l_orientation_de_chaque_module(self):
        layout = _layout_de_48_modules('mixed')
        panneaux = layout['zones'][0]['geometry']['panels']
        panneaux[0]['orient'] = 'portrait'
        panneaux[1]['orient'] = 'landscape'
        pan = geometrie_de_planche(layout)['pans'][0]
        premier, deuxieme, troisieme = (
            coins_du_module(pan, c) for c in pan['modules'][:3])
        self.assertAlmostEqual(max(p[0] for p in premier)
                               - min(p[0] for p in premier), 1.303, places=3)
        self.assertAlmostEqual(max(p[0] for p in deuxieme)
                               - min(p[0] for p in deuxieme), 2.384, places=3)
        self.assertIsNone(troisieme)  # sans `orient` : jamais devine

    def test_sans_pose_azimut_ou_pente_le_module_reste_un_cercle(self):
        for retrait in ({'orientation_modules': None}, {'azimut_deg': None},
                        {'pente_deg': None}):
            _pan, coins = self._coins('portrait', **retrait)
            self.assertEqual(coins, [None] * 48)
        layout = _layout_de_48_modules('diagonale')
        pan = geometrie_de_planche(layout)['pans'][0]
        self.assertIsNone(pan['orientation_modules'])
        self.assertIsNone(coins_du_module(pan, pan['modules'][0]))

    def test_la_planche_dessine_les_rectangles_ou_dit_la_pose_absente(self):
        svg = svg_de_planche(
            geometrie_de_planche(_layout_de_48_modules('portrait')))
        self.assertNotIn('r="0.7"', svg)
        self.assertNotIn('orientation non enregistrée', svg)
        svg = svg_de_planche(geometrie_de_planche(_layout_de_48_modules('diagonale')))
        self.assertIn('r="0.7"', svg)
        # R3-21 : la légende est coupée à la largeur du bandeau. ACAL1834 : aucun geste, le dossier peut être figé.
        for morceau in ('Module posé — orientation non', 'enregistrée (figuré par son centre)'):
            self.assertIn(morceau, svg)
        self.assertNotIn('ouvrir et enregistrer', svg)

    def test_acal1834_un_ancien_calepinage_sans_pose_dessine_ses_panneaux(self):
        """La pose non enregistrée est MESURÉE sur l'écart des voisins de rangée ; sans voisin, ou avec un écart
        que deux poses expliquent, rien n'est conclu."""
        from apps.calepinage.services.planche_mentions import pose_mesuree

        layout = _layout_de_48_modules('portrait')
        attendu = geometrie_de_planche(layout)['pans'][0]
        del layout['zones'][0]['geometry']['panelOrientation']
        geometrie = geometrie_de_planche(layout)
        pan = geometrie['pans'][0]
        self.assertEqual([coins_du_module(pan, c) for c in pan['modules']],
                         [coins_du_module(attendu, c) for c in attendu['modules']])
        self.assertNotIn('r="0.7"', svg_de_planche(geometrie))

        def lue(pas_u, pas_f, module, colonnes=3, azimut=200.0, pente=10.0):
            az = math.radians(azimut)
            return pose_mesuree([(-math.cos(az) * i * pas_u + math.sin(az) * j * pas_f,
                                  math.sin(az) * i * pas_u + math.cos(az) * j * pas_f)
                                 for i in range(colonnes) for j in range(2)], azimut, pente, module)

        grand, demi = (2.384, 1.303), (2.278, 1.134)
        self.assertEqual(lue(1.323, 3.6, grand), 'portrait')
        self.assertEqual(lue(2.404, 2.0, grand), 'landscape')
        self.assertIsNone(lue(2.646, 3.6, grand))  # une colonne sur deux
        self.assertIsNone(lue(1.323, 3.6, grand, colonnes=1))
        self.assertEqual(lue(1.154, 3.4, demi), 'portrait')
        self.assertEqual(lue(2.298, 1.7, demi), 'landscape')
        self.assertIsNone(lue(2.308, 3.4, demi))  # paysage, ou portrait une colonne sur deux


# ── ACAL603 — les cotes générales mesurent le TOIT seul ─────────────────────

def _layout_avec_obstacles_hors_rive():
    import copy

    layout = copy.deepcopy(LAYOUT)
    zone = layout['zones'][0]
    # Une lucarne à cheval sur la rive ouest et une cheminée au nord.
    zone['obstacles'] += [
        {'id': 'obs-2', 'centerLng': -7.60000, 'centerLat': 33.50005,
         'lengthM': 2.0, 'widthM': 3.0, 'type': 'lucarne',
         'provenance': 'RELEVE'},
        {'id': 'obs-3', 'centerLng': -7.59995, 'centerLat': 33.50010,
         'lengthM': 4.0, 'widthM': 1.0, 'type': 'cheminee',
         'provenance': 'RELEVE'}]
    return layout


class CotesDuToitSeulTest(SimpleTestCase):
    def test_p96_04_des_chaines_inegales_disent_leur_repartition(self):
        from apps.calepinage.services.planche_mentions import _chainage_lu

        lignes = [{'chaine': 1}] * 6 + [{'chaine': 2}] * 5 + [{'chaine': None}]
        electrique = {'chainage': {'chaines': 2, 'modules_par_chaine': None},
                      'affectation': lignes}
        self.assertEqual(_chainage_lu(electrique)['modules_par_chaine'], '6 et 5')
        self.assertEqual(
            _chainage_lu(dict(electrique, affectation=[]))['modules_par_chaine'],
            'non relevé')

    def test_p96_12_l_obstacle_est_nomme_sur_les_deux_plans(self):
        from apps.calepinage.services.planche_pan import _svgs_de_pans

        self.assertIn('>Cheminée</text>',
                      svg_de_planche(geometrie_de_planche(LAYOUT)))
        self.assertIn('>Cheminée</text>', ''.join(_svgs_de_pans(LAYOUT, [])))

    def test_plan_obstacle_porte_son_nom_et_ses_cotes(self):
        import copy

        layout = copy.deepcopy(LAYOUT)
        obstacle = layout['zones'][0]['obstacles'][0]
        svg = svg_de_planche(geometrie_de_planche(layout))
        self.assertIn('>Cheminée</text>', svg)
        self.assertIn('>1,20 m × 0,80 m</text>', svg)  # hauteur inconnue : pas de cote
        obstacle.update(type='ventilation', heightM=0.6, forme='cercle', rayonM=0.4)
        svg = svg_de_planche(geometrie_de_planche(layout))
        self.assertIn('>Ventilation / VMC</text>', svg)
        self.assertIn('>Ø 0,80 m · haut. 0,60 m</text>', svg)
        del obstacle['type']
        self.assertIn('>Obstacle</text>', svg_de_planche(geometrie_de_planche(layout)))

    def test_plan_forme_un_obstacle_rond_ou_polygonal_est_dessine_a_sa_forme(self):
        import copy
        import re

        from apps.calepinage.services.planche_pan import _svgs_de_pans

        layout = copy.deepcopy(LAYOUT)
        obstacle = layout['zones'][0]['obstacles'][0]

        def dessins():
            return svg_de_planche(geometrie_de_planche(layout)), ''.join(_svgs_de_pans(layout, []))

        rond = r'<circle class="obstacle" [^>]*r="[\d.]+"'
        trace = r'<polygon class="obstacle" points="([^"]+)"'
        for svg in dessins():  # sans ``forme`` : le rectangle
            self.assertIsNone(re.search(rond, svg))
            self.assertEqual([len(p.split()) for p in re.findall(trace, svg)], [4])
        obstacle.update(forme='cercle', rayonM=0.4)
        for svg in dessins():
            self.assertEqual(len(re.findall(rond, svg)), 1)
            self.assertIsNone(re.search(trace, svg))
        del obstacle['rayonM']
        obstacle.update(forme='polygone', contour=[
            [-7.599956, 33.499996], [-7.599944, 33.499996], [-7.599944, 33.500054],
            [-7.599950, 33.500058], [-7.599956, 33.500054]])
        for svg in dessins():
            self.assertEqual([len(p.split()) for p in re.findall(trace, svg)], [5])

    def test_plan_libelles_deux_obstacles_proches_et_un_module_dessous(self):
        import copy
        import re

        from apps.calepinage.services.planche_pan import _svgs_de_pans

        layout = copy.deepcopy(LAYOUT)
        modele = layout['zones'][0]['obstacles'][0]

        def pose(repere, est, nord):
            return dict(modele, id=repere, widthM=0.6, lengthM=0.6,
                        centerLng=-7.6 + est * 1.0778e-5, centerLat=33.5 + nord * 8.98e-6)

        # Deux souches à 30 cm l'une de l'autre, une troisième près du bord bas, juste au-dessus d'un module.
        layout['zones'][0]['obstacles'] = [pose('a', 4.0, 5.0), pose('b', 4.9, 5.0), pose('c', 1.0, 2.1)]
        for svg in (svg_de_planche(geometrie_de_planche(layout)), ''.join(_svgs_de_pans(layout, []))):
            boites = []
            for x, y, texte in re.findall(
                    r'<text x="([\d.]+)" y="([\d.]+)" font-size="2\.6" text-anchor="middle"[^>]*>([^<]*)</text>', svg):
                demi = 0.3 * 2.6 * len(texte)
                boites.append((float(x) - demi, float(y) - 2.6, float(x) + demi, float(y)))
            self.assertEqual(len(boites), 6)
            formes = []
            for classe, points, fond in re.findall(
                    r'<polygon (class="obstacle" )?points="([^"]+)" fill="([^"]+)"', svg):
                if fond == '#111111':  # la flèche du nord
                    continue
                xs, ys = zip(*[[float(v) for v in p.split(',')] for p in points.split()])
                formes.append((bool(classe), (min(xs), min(ys), max(xs), max(ys))))
            aire = max((b[2] - b[0]) * (b[3] - b[1]) for _o, b in formes)
            modules = [b for obstacle, b in formes if not obstacle and (b[2] - b[0]) * (b[3] - b[1]) < aire / 3.0]
            self.assertEqual(len(modules), 2)
            autres = modules + [b for obstacle, b in formes if obstacle]
            for rang, boite in enumerate(boites):
                for autre in boites[rang + 1:] + autres:
                    self.assertFalse(boite[0] < autre[2] and autre[0] < boite[2]
                                     and boite[1] < autre[3] and autre[1] < boite[3], (boite, autre))

    def test_plan_pan_obstacle_dessine_et_lisible_sur_la_page_du_pan(self):
        import copy

        from apps.calepinage.services.planche_pan import _svgs_de_pans

        # Centre hors de tout pan (souche en bord de toit) : la page du pan qui l'a déclaré la porte.
        layout = copy.deepcopy(LAYOUT)
        layout['zones'][0]['obstacles'][0]['centerLng'] = -7.60001
        pages = ''.join(_svgs_de_pans(layout, []))
        self.assertIn('>Cheminée</text>', pages)
        self.assertIn('>1,20 m × 0,80 m</text>', pages)
        # Le nom et les cotes s'écrivent APRÈS les modules : aucun module ne les recouvre.
        pages = ''.join(_svgs_de_pans(LAYOUT, []))
        obstacle = pages.index('>Cheminée</text>')
        self.assertGreater(obstacle, pages.rindex('fill="none"'))

    def test_p102_20_la_feuille_du_pan_cote_l_obstacle(self):
        import re

        from apps.calepinage.services.planche_pan import _svgs_de_pans

        texte = ' '.join(re.findall(r'>([^<>]+)</text>',
                                    ''.join(_svgs_de_pans(LAYOUT, []))))
        texte = ' '.join(texte.split())
        self.assertIn('Cheminée 1,20 m × 0,80 m ; aux bords', texte)
        self.assertRegex(texte, r'aux bords : N \d+,\d\d m, S \d+,\d\d m')

    def test_p102_20_un_obstacle_qui_depasse_la_rive_n_est_pas_cote(self):
        import re

        from apps.calepinage.services.planche_pan import _svgs_de_pans

        texte = ' '.join(re.findall(
            r'>([^<>]+)</text>',
            ''.join(_svgs_de_pans(_layout_avec_obstacles_hors_rive(), []))))
        texte = ' '.join(texte.split())
        # Mesurées depuis un coin hors du pan, les distances seraient celles
        # de la rive d'en face (« E 1,50 m, O 1,50 m » pour 7,78 m réels).
        self.assertIn('Obstacle 3,00 m × 2,00 m ; au ras du bord du pan ou au-delà, non coté', texte)
        self.assertNotIn('Obstacle 3,00 m × 2,00 m ; aux bords', texte)
        self.assertIn('Cheminée 1,20 m × 0,80 m ; aux bords', texte)

    def test_p102_22_une_cote_ne_s_ecrit_pas_sur_la_valeur_descendue_de_la_precedente(self):
        import re

        from apps.calepinage.services.planche_chaines import _boite_du_texte, _se_recoupent
        from apps.calepinage.services.planche_pan import _cotes_sur_la_feuille

        cotes = {'E': {'distance': 0.17, 'depart': (2.19, 0.0), 'arrivee': (2.36, 0.0)},
                 'O': {'distance': 0.0, 'depart': (0.0, 0.0), 'arrivee': (0.0, 0.0)}}
        rives = [((70.4, 24.0), (145.6, 46.5)), ((145.6, 46.5), (70.4, 172.0)),
                 ((70.4, 172.0), (70.4, 24.0))]
        modules = [[(70.4, y + 9.1), (70.4, y), (85.7, y), (85.7, y + 9.1)]
                   for y in (135.3, 126.1, 116.9)]
        groupes = _cotes_sur_la_feuille(
            cotes, [], lambda p: (70.4 + 7.0 * p[0], 150.4 - 7.0 * p[1]), [], rives, modules)
        textes = [(t, _boite_du_texte(dict(re.findall(r'([\w-]+)="([^"]*)"', attrs)), t))
                  for attrs, t in re.findall(r'<text ([^>]*)>([^<]*)</text>', ''.join(groupes))]
        self.assertIn('0,00 m', [t for t, _ in textes])
        self.assertEqual([(a[0], b[0]) for i, a in enumerate(textes) for b in textes[i + 1:]
                          if _se_recoupent(a[1], b[1])], [])

    def test_p96_17_des_reperes_de_1_a_n_sur_un_seul_pan_sans_mention(self):
        from apps.calepinage.services.planche_pan import _svgs_de_pans

        self.assertNotIn('repères propres à ce pan',
                         ''.join(_svgs_de_pans(LAYOUT, [])))

    def test_un_obstacle_a_cheval_sur_la_rive_ne_change_pas_les_cotes(self):
        base = geometrie_de_planche(LAYOUT)
        large = geometrie_de_planche(_layout_avec_obstacles_hors_rive())
        # La boîte entière grandit, l'emprise du toit non.
        self.assertGreater(large['etendue'][2] - large['etendue'][0],
                           base['etendue'][2] - base['etendue'][0])
        self.assertEqual(large['etendue_toit'], base['etendue_toit'])
        x0, y0, x1, y1 = large['etendue_toit']
        svg = svg_de_planche(large)
        self.assertIn('>%s</text>' % texte_de_longueur(x1 - x0), svg)
        self.assertIn('>%s</text>' % texte_de_longueur(y1 - y0), svg)
        e0, f0, e1, f1 = large['etendue']
        self.assertNotIn('>%s</text>' % texte_de_longueur(e1 - e0), svg)
        self.assertNotIn('>%s</text>' % texte_de_longueur(f1 - f0), svg)

    def test_sans_contour_ni_pan_repli_sur_l_etendue(self):
        from apps.calepinage.services.planche import _etendue_du_toit

        geometrie = dict(geometrie_de_planche(LAYOUT), contour=[])
        geometrie['pans'] = [dict(p, points=[]) for p in geometrie['pans']]
        geometrie['etendue_toit'] = _etendue_du_toit(geometrie)
        self.assertIsNone(geometrie['etendue_toit'])
        x0, y0, x1, y1 = geometrie['etendue']
        self.assertIn('>%s</text>' % texte_de_longueur(x1 - x0),
                      svg_de_planche(geometrie))


# ── ACAL1969 — motif `orientation_nord` d'un pan vide (contrat du document) ──

class MotifOrientationNordTest(SimpleTestCase):
    """Le schéma v2 accepte `orientation_nord` (exemple du contrat), refuse un
    code inconnu en NOMMANT le champ, et la planche (ACAL550) l'imprime."""

    def setUp(self):
        import copy
        import json
        import pathlib

        chemin = (pathlib.Path(__file__).resolve().parents[1]
                  / 'contract_samples' / 'roof_layout_v2.schema.json')
        schema = json.loads(chemin.read_text(encoding='utf-8'))
        self.motif = copy.deepcopy(
            schema['exemple_motifs_pans_vides']['pan-nord-pente'])
        self.document = copy.deepcopy(schema['exemple'])
        self.document['motifsPansVides'] = {'pan-nord-pente': self.motif}

    def test_orientation_nord_conforme_au_schema(self):
        from apps.calepinage.services.io_layout import valider_document

        self.assertEqual(self.motif['code'], 'orientation_nord')
        valider_document(self.document)

    def test_code_inconnu_refuse_en_nommant_le_champ(self):
        from apps.calepinage.services.io_layout import (
            ImportLayoutRefuse, valider_document)

        self.motif['code'] = 'autre'
        with self.assertRaises(ImportLayoutRefuse) as capture:
            valider_document(self.document)
        self.assertEqual(capture.exception.champ,
                         'motifsPansVides.pan-nord-pente.code')

    def test_la_planche_imprime_le_motif_d_un_pan_nord_vide(self):
        import copy

        from apps.calepinage.services.planche import CONTENU_POSE

        layout = copy.deepcopy(LAYOUT)
        geometrie = layout['zones'][0]['geometry']
        geometrie.update(azimuthDeg=0.0, tiltDeg=22.0, count=0, panels=[])
        layout['motifsPansVides'] = {'z1': self.motif}
        planche = geometrie_de_planche(layout)
        self.assertEqual(planche['pans'][0]['motif_vide'], self.motif['message'])
        # Le plan de pose (CAL211) est la feuille qui imprime le motif.
        self.assertIn(self.motif['message'],
                      svg_de_planche(planche, contenu=CONTENU_POSE))


# ── ACAL984 — une conception, trois documents, une seule vérité ─────────────

def _layout_croise(pose):
    """LAYOUT à 30° : 6 modules en deux rangées, pas de 2,6 m (aucun recouvrement
    possible en portrait comme en paysage)."""
    import copy

    layout = copy.deepcopy(LAYOUT)
    geometrie = layout['zones'][0]['geometry']
    geometrie.update(tiltDeg=30.0, panelOrientation=pose, count=6)
    geometrie['panels'] = [{'cx': 1.5 + 2.6 * (i % 3), 'cy': 1.5 + 3.5 * (i // 3)}
                           for i in range(6)]
    return layout


def _boite(points):
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    return (min(xs), min(ys), max(xs), max(ys))


class CroisementDesDocumentsTest(SimpleTestCase):
    """ACAL984 — planche, DXF et plan de câblage dessinent la MÊME conception :
    mêmes emprises (1 mm), échelle imprimée = échelle mesurée, un seul tracé
    TOITURE par contour. L'échec nomme le document et le module."""

    def _attendues(self, geometrie, pose):
        """Boîtes ATTENDUES, calculées des cotes du kit et des centres
        stockés — sans passer par ``coins_du_module``."""
        import math

        long_, court = 2.384, 1.303
        rangee, pente = (court, long_) if pose == 'portrait' else (long_, court)
        demi_x, demi_y = rangee / 2.0, pente * math.cos(math.radians(30)) / 2.0
        return [(c[0] - demi_x, c[1] - demi_y, c[0] + demi_x, c[1] + demi_y)
                for c in geometrie['pans'][0]['modules']]

    @staticmethod
    def _planche(geometrie):
        """Boîtes des modules lues DANS le SVG, ramenées en mètres avec
        l'échelle MESURÉE sur la barre ; + (échelle mesurée, rang imprimé)."""
        import re

        from apps.calepinage.services.planche import (
            VERT_MODULE, _transformation,
        )

        svg = svg_de_planche(geometrie)
        barre = re.search(r'<g><rect x="[\d.]+" y="[\d.]+" width="([\d.]+)" '
                          r'height="1.6"', svg)
        metres = re.search(r'<text x="[\d.]+" y="[\d.]+" font-size="3" '
                           r'text-anchor="end" fill="[^"]+">([\d,]+) m</text>',
                           svg)
        rang = re.search(r'Échelle du tracé 1/(\d+)', svg)
        assert barre and metres and rang, 'planche : barre ou mention absente'
        echelle = 2.0 * float(barre.group(1)) / float(
            metres.group(1).replace(',', '.'))
        vers_feuille, _interne = _transformation(geometrie['etendue'])
        ox, oy = vers_feuille((0.0, 0.0))
        boites = []
        for brut in re.findall(r'<polygon points="([^"]+)" fill="[^"]+" '
                               r'stroke="%s"' % VERT_MODULE, svg):
            pts = [tuple(float(c) for c in couple.split(','))
                   for couple in brut.split()]
            boites.append(_boite([((x - ox) / echelle, (oy - y) / echelle)
                                  for x, y in pts]))
        return boites, echelle, int(rang.group(1))

    def _verifier(self, nom, boites, attendues):
        self.assertEqual(len(boites), len(attendues), '%s : compte' % nom)
        for rang, (lue, voulue) in enumerate(
                zip(sorted(boites), sorted(attendues)), start=1):
            for a, b in zip(lue, voulue):
                self.assertAlmostEqual(
                    a, b, delta=0.001,
                    msg='%s, module %d : %s au lieu de %s' % (nom, rang, lue, voulue))
        for i, a in enumerate(boites):
            for b in boites[i + 1:]:
                self.assertFalse(
                    _se_recouvrent(
                        [(a[0], a[1]), (a[2], a[3])],
                        [(b[0], b[1]), (b[2], b[3])]),
                    '%s : deux modules se recouvrent' % nom)

    def test_planche_dxf_et_cablage_ont_les_emprises_de_la_conception(self):
        import io

        import ezdxf

        from apps.calepinage.services.documents.plan_cablage import (
            _plan_de_cablage,
        )
        from apps.calepinage.services.export_dxf import (
            CALQUE_MODULES, CALQUE_TOITURE, octets_dxf,
        )

        for pose in ('portrait', 'landscape'):
            layout = _layout_croise(pose)
            geometrie = geometrie_de_planche(layout)
            attendues = self._attendues(geometrie, pose)
            self.assertEqual(len(attendues), 6, pose)

            boites, echelle, rang = self._planche(geometrie)
            self._verifier('planche %s' % pose, boites, attendues)
            # (3) l'échelle mesurée dans le SVG est l'imprimée.
            self.assertLessEqual(abs(1000.0 / echelle - rang), 0.5,
                                 'planche %s : 1/%d imprimé, 1/%.1f dessiné'
                                 % (pose, rang, 1000.0 / echelle))

            dxf = ezdxf.read(io.StringIO(octets_dxf(geometrie).decode('utf-8')))
            modules = [e for e in dxf.modelspace()
                       if e.dxf.layer == CALQUE_MODULES]
            self._verifier('DXF %s' % pose,
                           [_boite([(p[0], p[1]) for p in e.get_points()])
                            for e in modules], attendues)
            # (4) un seul tracé TOITURE : le pan est égal au contour.
            self.assertEqual(
                len([e for e in dxf.modelspace()
                     if e.dxf.layer == CALQUE_TOITURE]), 1,
                'DXF %s : TOITURE en double' % pose)

            affectation = [{'module': 'z1#%d' % r, 'pan': 'Pan Sud',
                            'chaine': 1, 'onduleur': 1, 'mppt': 1,
                            'source': 'automatique'} for r in range(1, 7)]
            plan = _plan_de_cablage(layout, affectation)
            self._verifier('câblage %s' % pose,
                           [_boite(m['coins']) for m in plan['modules']],
                           attendues)

    def test_zone_plus_champ_au_sol_les_documents_ne_dessinent_que_le_pose(self):
        """ACAL984 (5) — un champ au sol sans positions est COMPTÉ (176) par
        ``pans_du_document`` mais n'est dessiné par aucun document : les trois
        montrent les 6 modules de la zone, jamais un module inventé."""
        import copy
        import io

        import ezdxf

        from apps.calepinage.services.documents.plan_cablage import (
            _plan_de_cablage,
        )
        from apps.calepinage.services.export_dxf import (
            CALQUE_MODULES, octets_dxf,
        )
        from apps.ventes.services import pans_du_document

        layout = _layout_croise('portrait')
        layout['poseSurfaces'] = [{
            'id': 'champ-1', 'kind': 'sol', 'label': 'Champ au sol 1',
            'moduleWc': 550, 'tiltDeg': 20, 'rowAzimuthDeg': 90,
            'engine': {'modules': 176}}]
        compte = {p['cle']: p['modules'] for p in pans_du_document(layout)}
        self.assertEqual(compte, {'z1': 6, 'champ-1': 176})

        geometrie = geometrie_de_planche(copy.deepcopy(layout))
        attendues = self._attendues(geometrie, 'portrait')
        boites, _echelle, _rang = self._planche(geometrie)
        self._verifier('planche zone+champ', boites, attendues)
        dxf = ezdxf.read(io.StringIO(octets_dxf(geometrie).decode('utf-8')))
        self._verifier('DXF zone+champ',
                       [_boite([(p[0], p[1]) for p in e.get_points()])
                        for e in dxf.modelspace()
                        if e.dxf.layer == CALQUE_MODULES], attendues)
        affectation = [{'module': 'z1#%d' % r, 'pan': 'Pan Sud', 'chaine': 1,
                        'onduleur': 1, 'mppt': 1, 'source': 'automatique'}
                       for r in range(1, 7)]
        plan = _plan_de_cablage(layout, affectation)
        self._verifier('câblage zone+champ',
                       [_boite(m['coins']) for m in plan['modules']], attendues)


# ── ACAL1003 — le compte de la lecture du devis, même sans positions ────────
#
# Décision du fondateur (15/12/2026) : un pan qui a le NOMBRE de panneaux mais
# pas (toutes) leurs positions imprime le vrai nombre (lecture unique des pans,
# ``pans_du_document``), dit que les positions ne sont pas enregistrées et la
# marche à suivre. Jamais une position inventée, jamais « 0 module » à côté
# d'un devis qui en compte 12.

def _exemple_pan_sud():
    """Forme A : l'exemple semé (``count`` 12 et ``origin``, sans ``panels``)."""
    import json
    from pathlib import Path

    chemin = (Path(__file__).resolve().parents[1] / 'exemples'
              / 'residentiel_pan_sud_15.json')
    return json.loads(chemin.read_text(encoding='utf-8'))


def _pan_sans_positions(forme):
    """``LAYOUT`` dont le pan prend la forme B, C, D ou E de l'étude."""
    import copy

    document = copy.deepcopy(LAYOUT)
    zone = document['zones'][0]
    if forme == 'B':  # devis automatique : ``result.count`` seul
        del zone['geometry']
        zone['result'] = {'count': 10}
    elif forme == 'C':  # plan par défaut : ni panneaux ni origine
        zone['geometry'] = {'count': 12, 'azimuthDeg': 180.0, 'tiltDeg': 15.0,
                            'family': 'surimposition', 'flush': True}
    elif forme == 'D':  # panneaux sans origine
        del zone['geometry']['origin']
        zone['geometry']['panels'] = [{'cx': 1.0 + i, 'cy': 1.0}
                                      for i in range(4)]
    elif forme == 'E':  # trois panneaux, dont un sans centre
        zone['geometry']['panels'] = [{'cx': 1.0, 'cy': 1.0},
                                      {'cx': 3.5, 'cy': 1.0}, {'n': 3}]
    return document


def _absente(libelle, modules):
    """La consigne INTERNE (pièces de l'atelier)."""
    return ("Pan « %s » : %s. Les positions des panneaux de ce pan ne sont "
            "pas enregistrées : aucun n'est dessiné. Rouvrir l'atelier et "
            "enregistrer." % (libelle, modules))


def _courte(libelle, modules):
    """La mention CLIENT (pièces remises) : aucune instruction interne."""
    return ("Pan « %s » : %s. La position des panneaux de ce pan n'est pas "
            "encore enregistrée." % (libelle, modules))


#: (forme, document, compte de la lecture du devis, consigne interne,
#: mention client)
CAS_SANS_POSITIONS = (
    ('A', _exemple_pan_sud(), 12, _absente('PAN-SUD', '12 modules'),
     _courte('PAN-SUD', '12 modules')),
    ('B', _pan_sans_positions('B'), 10, _absente('Pan Sud', '10 modules'),
     _courte('Pan Sud', '10 modules')),
    ('C', _pan_sans_positions('C'), 12, _absente('Pan Sud', '12 modules'),
     _courte('Pan Sud', '12 modules')),
    ('D', _pan_sans_positions('D'), 4, _absente('Pan Sud', '4 modules'),
     _courte('Pan Sud', '4 modules')),
    ('E', _pan_sans_positions('E'), 3,
     "Pan « Pan Sud » : 3 modules. Les positions des panneaux de ce pan ne "
     "sont pas toutes enregistrées : 2 seulement sont dessinés. Rouvrir "
     "l'atelier et enregistrer.",
     "Pan « Pan Sud » : 3 modules. La position des panneaux de ce pan n'est "
     "pas encore entièrement enregistrée : 2 seulement sont dessinés."),
)

#: Le fragment de la consigne interne, tel qu'un SVG l'échappe.
CONSIGNE_ECHAPPEE = 'Rouvrir l&#x27;atelier'


class _PivotDe:
    """Un calepinage sans base, vérifié, qui porte ``document``."""

    def __init__(self, document):
        self.pk, self.roof_layout, self.etat_conception = 9, document, 'complet'
        self.company = None

    def __str__(self):
        return 'Calepinage 9'


class CompteSansPositionsTest(SimpleTestCase):
    """ACAL1003 — le compte imprimé est celui du devis ; les positions
    absentes sont DITES (mutant : la planche garde sa lecture par centres
    seuls ⇒ aucune mention, échec)."""

    def _imprimee(self, mention, svg):
        from html import escape

        from apps.calepinage.services.planche import _lignes_du_bandeau

        for morceau in _lignes_du_bandeau(mention):
            self.assertIn('>%s</text>' % escape(morceau), svg)

    def test_la_planche_imprime_le_compte_et_la_marche_a_suivre(self):
        from apps.calepinage.services.planche import (
            CONTENU_IMPLANTATION, CONTENU_POSE,
        )
        from apps.ventes.services import pans_du_document

        for forme, document, compte, consigne, mention in CAS_SANS_POSITIONS:
            with self.subTest(forme=forme):
                # Le compte attendu EST celui de la lecture du devis.
                self.assertEqual(pans_du_document(document)[0]['modules'],
                                 compte)
                pan = geometrie_de_planche(document)['pans'][0]
                self.assertEqual(pan['modules_au_devis'], compte)
                self.assertEqual(pan['mention_positions'], mention)
                self.assertEqual(pan['consigne_positions'], consigne)
                for technique in ('geometry', 'panels', 'origin', 'count'):
                    self.assertNotIn(technique, mention)
                    self.assertNotIn(technique, consigne)
                geometrie = geometrie_de_planche(document)
                # Par défaut (pièce remise) : la mention, sans la consigne.
                for contenu in (CONTENU_IMPLANTATION, CONTENU_POSE):
                    svg = svg_de_planche(geometrie, contenu=contenu)
                    self._imprimee(mention, svg)
                    self.assertNotIn('Rouvrir', svg)
                    # Pièce de l'atelier : la consigne complète.
                    self._imprimee(consigne, svg_de_planche(
                        geometrie, contenu=contenu, interne=True))

    def test_un_pan_pose_ou_vide_ne_gagne_aucune_mention(self):
        import copy

        pose = geometrie_de_planche(LAYOUT)
        self.assertNotIn('mention_positions', pose['pans'][0])
        self.assertNotIn('consigne_positions', pose['pans'][0])
        self.assertNotIn('Rouvrir', svg_de_planche(pose, interne=True))
        self.assertNotIn('Rouvrir', svg_de_planche(pose))
        vide = copy.deepcopy(LAYOUT)
        vide['zones'][0]['geometry'] = {'count': 0, 'origin': [-7.6, 33.5]}
        vide['motifsPansVides'] = {'z1': {'message': 'Aucun module ne tient.'}}
        pan = geometrie_de_planche(vide)['pans'][0]
        self.assertNotIn('mention_positions', pan)
        self.assertEqual(pan['motif_vide'], 'Aucun module ne tient.')
        # Un motif de pan vide ne contredit pas un pan qui compte 12 modules.
        exemple = _exemple_pan_sud()
        exemple['motifsPansVides'] = {
            'z1': {'message': 'Aucun module ne tient.'}}
        self.assertIsNone(geometrie_de_planche(exemple)['pans'][0]['motif_vide'])

    def _sans_consigne(self, mention, rendu):
        """Pièce REMISE : la mention courte, jamais la consigne interne."""
        self._imprimee(mention, rendu)
        self.assertNotIn('Rouvrir', rendu)
        self.assertNotIn(CONSIGNE_ECHAPPEE, rendu)

    def test_les_pieces_remises_portent_la_mention_sans_la_consigne(self):
        """ACAL1003 — chaque appelant de PRODUCTION d'une pièce remise :
        présentation compacte (``_construire_presentation``), as-built
        (``planche_svg_ou_vide(roof_layout=…)``), dossier réglementaire
        (``reglementaire._rendus_du_module``, pièce « planche ») et pack
        technique (``pack_technique._rendus`` : « planche », « plan_pose »).
        Même compte que le devis, mention courte, jamais « Rouvrir… »
        (mutant : le bandeau imprime la consigne par défaut ⇒ échec)."""
        from unittest import mock

        from apps.calepinage.services import pack_technique, reglementaire
        from apps.calepinage.services.documents import presentation_compacte
        from apps.calepinage.services.planche import planche_svg_ou_vide

        for forme, document, compte, _consigne, mention in CAS_SANS_POSITIONS:
            with self.subTest(forme=forme):
                pivot = _PivotDe(document)
                self.assertEqual(presentation_compacte._totaux_de_pose(
                    document)['total_modules'], compte)
                with mock.patch.object(presentation_compacte,
                                       '_production_du_devis_lie',
                                       return_value=None):
                    presentation = presentation_compacte._construire_presentation(
                        pivot, resultat=None, styles={}, provenance={},
                        etat={})
                self._sans_consigne(mention, presentation['svg_planche'])
                self._sans_consigne(mention, planche_svg_ou_vide(
                    pivot, roof_layout=document))
                with mock.patch('core.pdf.render_pdf',
                                return_value=b'%PDF') as rendu, \
                        mock.patch('apps.calepinage.selectors.resultat_servi',
                                   return_value={}), \
                        mock.patch('apps.calepinage.services.planche_pan.'
                                   'feuilles_de_pans', return_value=('', '')):
                    reglementaire._rendus_du_module(pivot, None)['planche']()
                    self._sans_consigne(
                        mention, rendu.call_args.kwargs['html'])
                    pieces = pack_technique._rendus(pivot, None)
                    pieces['planche']()
                    self._sans_consigne(
                        mention, rendu.call_args.kwargs['html'])
                    pieces['plan_pose']()
                    self._sans_consigne(
                        mention, rendu.call_args.kwargs['html'])

    def test_la_piece_de_l_atelier_porte_la_consigne(self):
        """``interne=True`` (passé par ``views/sorties.py`` seulement) : la
        planche A3 et le plan de pose de l'atelier portent la consigne."""
        from unittest import mock

        from apps.calepinage.services.planche import (
            rendre_plan_pose_pdf, rendre_planche_pdf, rendre_planche_svg,
        )

        for forme, document, _compte, consigne, _mention in CAS_SANS_POSITIONS:
            with self.subTest(forme=forme):
                pivot = _PivotDe(document)
                self._imprimee(consigne, rendre_planche_svg(
                    pivot, pied='pied', interne=True))
                with mock.patch('core.pdf.render_pdf',
                                return_value=b'%PDF') as rendu, \
                        mock.patch('apps.calepinage.selectors.resultat_servi',
                                   return_value={}), \
                        mock.patch('apps.calepinage.services.planche_pan.'
                                   'feuilles_de_pans', return_value=('', '')):
                    rendre_planche_pdf(pivot, pied='pied', interne=True)
                    self._imprimee(consigne, rendu.call_args.kwargs['html'])
                    rendre_plan_pose_pdf(pivot, pied='pied', interne=True)
                    self._imprimee(consigne, rendu.call_args.kwargs['html'])

    def test_plan_de_cablage_et_fixation_ne_contredisent_pas_le_compte(self):
        from apps.calepinage.services import fixation
        from apps.calepinage.services.documents.plan_cablage import (
            _lignes_de_legende, _plan_de_cablage,
        )

        document = _exemple_pan_sud()
        affectation = [{'module': 'z1#%d' % r, 'pan': 'PAN-SUD', 'chaine': 1,
                        'onduleur': 1, 'mppt': 1, 'source': 'automatique'}
                       for r in range(1, 13)]
        plan = _plan_de_cablage(document, affectation)
        self.assertEqual(plan['modules'], [])
        self.assertIn('Affectés sans position posée (non dessinés) : '
                      '12 modules', _lignes_de_legende(plan))
        motif = fixation._grandeurs_du_document(document)['manquants'][
            'modules']
        self.assertNotIn("Aucun module n'est posé", motif)
        self.assertIn('« PAN-SUD » : 12 modules', motif)
        self.assertIn("Rouvrir l'atelier et enregistrer", motif)


def _mixte():
    """``LAYOUT`` (pan Sud, 2 modules POSÉS) + un pan Nord qui compte 12
    modules sans aucune position (forme C)."""
    import copy

    document = copy.deepcopy(LAYOUT)
    document['zones'].append({
        'id': 'z2', 'label': 'Pan Nord',
        'vertices': [[-7.6, 33.5001], [-7.5999, 33.5001],
                     [-7.5999, 33.5002], [-7.6, 33.5002]],
        'geometry': {'count': 12, 'azimuthDeg': 0.0, 'tiltDeg': 15.0,
                     'family': 'surimposition', 'flush': True},
    })
    return document


CONSIGNE_NORD = ("Pan « Pan Nord » : 12 modules. Les positions des panneaux "
                 "de ce pan ne sont pas enregistrées : aucun n'est dessiné. "
                 "Rouvrir l'atelier et enregistrer.")
QUANTITES_PARTIELLES = (
    "Les quantités ne couvrent que les panneaux positionnés : 12 panneaux du "
    "pan « Pan Nord » ne sont pas comptés (positions non enregistrées). "
    "Rouvrir l'atelier et enregistrer.")


class CasMixteSansPositionsTest(SimpleTestCase):
    """ACAL1003 — un pan posé + un pan qui ne compte que son nombre : la
    fixation et le DXF ne taisent pas les panneaux non positionnés."""

    def test_la_fixation_dit_que_ses_quantites_sont_partielles(self):
        """Mutant : aucune notice en cas mixte ⇒ des quantités trop basses
        sans le dire, échec."""
        from types import SimpleNamespace

        from apps.calepinage.services import fixation

        grandeurs = fixation._grandeurs_du_document(_mixte())
        self.assertEqual(grandeurs['valeurs']['modules'], 2)
        for base in ('modules', 'rangees', 'pans', 'jonctions', 'extremites',
                     'longueur_rangees_m'):
            with self.subTest(base=base):
                self.assertIsNotNone(grandeurs['valeurs'][base])
                self.assertEqual(grandeurs['manquants'].get(base),
                                 QUANTITES_PARTIELLES)
        crochet = SimpleNamespace(libelle='Crochet', role='crochet',
                                  unite='u', produit_id=None,
                                  regle={'base': 'modules', 'facteur': 2})
        ligne = fixation._lignes_de_fixation([crochet], grandeurs)[0]
        # La quantité des panneaux positionnés reste, et la ligne le DIT.
        self.assertEqual(ligne['quantite'], 4)
        self.assertEqual(ligne['manquant'], QUANTITES_PARTIELLES)
        # Un document entièrement posé ne gagne aucune notice.
        self.assertNotIn('ne couvrent que', str(
            fixation._grandeurs_du_document(LAYOUT)['manquants']))

    def test_le_dxf_porte_la_consigne_du_pan_sans_positions(self):
        """Production : ``exporter_dxf`` (views/sorties.py). Mutant : aucune
        consigne au DXF ⇒ un pan muet à 0 module, échec."""
        import io
        from unittest import mock

        import ezdxf

        from apps.calepinage.services.export_dxf import (
            CALQUE_MODULES, CALQUE_POSITIONS, exporter_dxf,
        )

        def _relu(document):
            with mock.patch('apps.calepinage.services.provenance_document.'
                            'lignes_de_provenance', return_value=['essai']):
                octets = exporter_dxf(_PivotDe(document))
            return ezdxf.read(io.StringIO(octets.decode('utf-8')))

        dxf = _relu(_mixte())
        espace = dxf.modelspace()
        self.assertEqual(
            [e.plain_text() for e in espace.query('MTEXT')
             if e.dxf.layer == CALQUE_POSITIONS], [CONSIGNE_NORD])
        # Les deux modules POSÉS restent dessinés, aucun n'est inventé.
        self.assertEqual(len([e for e in espace
                              if e.dxf.layer == CALQUE_MODULES]), 2)
        # Un pan posé seul : ni calque, ni texte de consigne.
        pose = _relu(LAYOUT)
        self.assertFalse(pose.layers.has_entry(CALQUE_POSITIONS))
        self.assertNotIn('Rouvrir', ' '.join(
            e.plain_text() for e in pose.modelspace().query('MTEXT')))
