"""CALX310 — le plan de câblage des chaînes, en PDF et en DXF.

Ce qui est prouvé ici :

* 12 modules sur 2 chaînes produisent 2 entrées de légende et 12 formes
  teintées ; chaque entrée dit son numéro, son nombre de modules, l'onduleur
  et l'entrée MPPT publiés ;
* un module NON affecté (ligne à ``chaine: null`` ou absente de la table) est
  dessiné en contour seul, JAMAIS teinté d'une chaîne voisine, et compté dans
  l'encart « non affectés » ;
* un module en affectation MANUELLE porte un signe distinct ;
* le repère « <pan>#<rang> » est celui de ``services/chaines.affectation`` —
  un panneau illisible ne fait pas glisser le rang des suivants ;
* la teinte est la palette de l'écran (``AffectationChaines.jsx``), relue ;
* sans chaîne publiée, refus en nommant ``electrique.chainage`` ; sans
  géométrie, en nommant ``roof_layout`` ;
* le DXF produit porte le calque ``CHAINES`` et se RELIT par ``ezdxf`` ; sans
  le paramètre explicite, il reste celui de CAL178 ;
* aucun montant dans la légende ; le PDF passe par ``core.pdf.render_pdf`` et
  partage la mise en page de l'aperçu ;
* en base (CI) : ``GET …/plan-cablage.pdf/`` et ``…/plan-cablage.dxf/``
  bornés société (404) et permission (403), 400 + champ nommé.

Run :
    python manage.py test apps.calepinage.tests.test_calx310_plan_cablage -v2
"""
import copy
import datetime
import io
import pathlib
import re
import unittest
import xml.etree.ElementTree as ET
from types import SimpleNamespace
from unittest import mock

from apps.calepinage.models import Calepinage
from apps.calepinage.services.documents import mise_en_page
from apps.calepinage.services.documents.plan_cablage import (
    CHAMP_CHAINAGE, COULEUR_NON_AFFECTE, MOTS_DE_MONTANT, PALETTE_CHAINES,
    PlanCablageRefuse, _affectation_publiee_du_calepinage,
    exporter_plan_cablage_dxf,
    html_du_plan_cablage, _lignes_de_legende, _modules_du_plan,
    _plan_de_cablage, _plan_du_calepinage, rendre_plan_cablage_pdf,
    _rendre_plan_cablage_svg,
    _svg_de_plan_cablage, _verifier_legende_sans_montant,
)
from apps.calepinage.services.export_dxf import (
    CALQUE_CHAINES, CALQUE_MODULES, octets_dxf,
)
from apps.calepinage.services.planche import (
    PlancheRefusee, geometrie_de_planche,
)
from apps.calepinage.services.rapport import RapportRefuse

from .test_api_liste import BaseApiCalepinage, url_detail

RACINE_DEPOT = pathlib.Path(__file__).resolve().parents[5]
JSX = (RACINE_DEPOT / 'frontend' / 'src' / 'features' / 'calepinage' / 'plan'
       / 'AffectationChaines.jsx')
MOMENT = datetime.datetime(2026, 9, 23, 10, 0, tzinfo=datetime.timezone.utc)


def _panneaux(n):
    """``n`` centres ENU (m) en rangées de 4, dans l'ordre du document."""
    return [{'cx': 1.2 + 2.2 * (rang % 4), 'cy': 1.0 + 2.5 * (rang // 4)}
            for rang in range(n)]


#: Un pan de 12 modules posés (720 Wc : emprise SOURCÉE par le kit villa).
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
        'geometry': {'azimuthDeg': 180.0, 'tiltDeg': 15.0, 'count': 12,
                     'panelOrientation': 'portrait',
                     'origin': [-7.6, 33.5], 'panels': _panneaux(12)},
    }],
}


def ligne(rang, chaine, *, mppt=None, onduleur=1, source='automatique',
          pan='Pan Sud', cle='z1'):
    # ACAL265 — le module est repéré par la clé STABLE du pan (zone.id), le
    # libellé (« Pan Sud ») n'est que l'affichage de la ligne.
    return {'module': '%s#%d' % (cle, rang), 'pan': pan, 'chaine': chaine,
            'onduleur': onduleur if chaine is not None else None,
            'mppt': (mppt if mppt is not None else chaine)
            if chaine is not None else None,
            'source': source}


#: La table PUBLIÉE : 6 modules sur la chaîne 1 (MPPT 1), 6 sur la 2 (MPPT 2).
AFFECTATION = [ligne(r, 1) for r in range(1, 7)] + \
    [ligne(r, 2) for r in range(7, 13)]


def layout(**zone):
    donnees = copy.deepcopy(LAYOUT)
    donnees['zones'][0].update(zone)
    return donnees


def svg_de(plan):
    return _svg_de_plan_cablage(plan, titre='Plan de câblage — Villa Anfa',
                                pied='calepinage abababababab')


def formes(svg, classe):
    racine = ET.fromstring(svg.split('?>', 1)[1])
    return [e for e in racine.iter() if e.get('class') == classe]


class PlanDeCablageTest(unittest.TestCase):
    def setUp(self):
        self.plan = _plan_de_cablage(LAYOUT, AFFECTATION)
        self.svg = svg_de(self.plan)

    def test_12_modules_sur_2_chaines_2_entrees_et_12_formes_teintees(self):
        self.assertEqual([e['chaine'] for e in self.plan['legende']], [1, 2])
        self.assertEqual([e['modules'] for e in self.plan['legende']], [6, 6])
        teintees = formes(self.svg, 'module-chaine')
        self.assertEqual(len(teintees), 12)
        self.assertEqual(len(formes(self.svg, 'legende-chaine')), 2)
        self.assertEqual(formes(self.svg, 'module-non-affecte'), [])
        self.assertEqual(self.plan['non_affectes'], 0)

    def test_chaque_module_porte_la_couleur_de_sa_chaine(self):
        couleurs = {e.get('data-module'): (e.get('data-chaine'), e.get('fill'))
                    for e in formes(self.svg, 'module-chaine')}
        self.assertEqual(couleurs['z1#1'], ('1', PALETTE_CHAINES[0]))
        self.assertEqual(couleurs['z1#12'], ('2', PALETTE_CHAINES[1]))

    def test_la_legende_dit_numero_modules_onduleur_et_mppt(self):
        lignes = _lignes_de_legende(self.plan)
        self.assertIn('Chaîne 1 — 6 modules', lignes)
        self.assertIn('onduleur 1 · entrée MPPT 1', lignes)
        self.assertIn('Chaîne 2 — 6 modules', lignes)
        self.assertIn('onduleur 1 · entrée MPPT 2', lignes)
        self.assertIn('Non affectés : 0 module', lignes)

    def test_chaque_chaine_porte_sa_tension_a_froid_et_sa_temperature(self):
        # ACAL672 — valeurs SERVIES (6 modules x 53,5 V a froid d'exemple de
        # la fiche = 321,0 V ; la tension a chaud 216,0 V ne doit PAS sortir).
        servies = {
            1: {'voc_froid_v': 321.0, 'temperature_froide_c': -5.0,
                'vmp_chaud_v': 216.0, 'isc_a': 13.9},
            2: {'voc_froid_v': None, 'temperature_froide_c': -5.0,
                'vmp_chaud_v': None, 'isc_a': None}}
        plan = dict(self.plan, chaines=servies)
        lignes = _lignes_de_legende(plan)
        self.assertIn('Voc à −5 °C : 321,0 V · Isc : 13,9 A', lignes)
        self.assertIn('tension non calculée : fiche incomplète', lignes)
        self.assertFalse([t for t in lignes if '216' in t])
        for texte in lignes:
            self.assertIsNone(MOTS_DE_MONTANT.search(texte), texte)
        self.assertIn('Voc à −5 °C : 321,0 V', svg_de(plan))

    def test_sans_chaines_servies_la_legende_reste_celle_d_avant(self):
        self.assertNotIn('tension non calculée : fiche incomplète',
                         _lignes_de_legende(self.plan))

    def test_le_plan_du_calepinage_lit_les_tensions_servies(self):
        servies = {'chaines': [{'chaine': 1, 'voc_froid_v': 321.0,
                                'temperature_froide_c': -5.0,
                                'isc_a': 13.9}]}
        with mock.patch(
                'apps.calepinage.services.electrique.resultat_calepinage',
                return_value={'electrique': {'affectation': AFFECTATION}}),                 mock.patch(
                    'apps.calepinage.services.electrique.'
                    'evaluation_electrique', return_value=servies),                 mock.patch(
                    'apps.calepinage.selectors.parametres_de_societe',
                    return_value={}):
            plan = _plan_du_calepinage(NU)
        self.assertEqual(plan['chaines'][1]['voc_froid_v'], 321.0)
        self.assertIn('Voc à −5 °C : 321,0 V · Isc : 13,9 A',
                      _lignes_de_legende(plan))

    def test_un_onduleur_non_attribue_est_dit_jamais_numerote(self):
        table = [dict(entree, onduleur=None) for entree in AFFECTATION]
        lignes = _lignes_de_legende(_plan_de_cablage(LAYOUT, table))
        self.assertIn('onduleur non attribué · entrée MPPT 1', lignes)

    def test_aucun_montant_dans_la_legende(self):
        for texte in _lignes_de_legende(self.plan):
            self.assertIsNone(MOTS_DE_MONTANT.search(texte), texte)
        visible = re.sub(r'<[^>]+>', ' ', self.svg.split('legende-cablage')[1])
        self.assertIsNone(MOTS_DE_MONTANT.search(visible))

    def test_une_legende_porteuse_d_un_montant_est_refusee(self):
        with self.assertRaises(PlanCablageRefuse) as capture:
            _verifier_legende_sans_montant(['Chaîne 1 — 1200 MAD'])
        self.assertEqual(capture.exception.champ, 'legende')
        self.assertIn('MAD', str(capture.exception))

    def test_le_svg_se_parse_et_ne_charge_rien(self):
        ET.fromstring(self.svg.split('?>', 1)[1])
        sans_espace_de_noms = self.svg.replace(
            'xmlns="http://www.w3.org/2000/svg"', '')
        for interdit in ('http://', 'https://', '@import', '<image'):
            self.assertNotIn(interdit, sans_espace_de_noms)

    def test_la_consigne_dc_de_la_societe_est_imprimee_telle_quelle(self):
        # ACAL673 — saisie une fois dans les réglages société, avec sa
        # source ; vide : aucune ligne, jamais une consigne par défaut.
        import html as html_

        consigne = ("Les chaînes DC restent sous tension dès qu'elles sont "
                    "éclairées : couper l'AC avant le DC.")
        reglages = {'electrique_societe': {'consigne_dc_plan_cablage': {
            'valeur': {'texte': consigne}, 'source': 'societe'}}}
        cible = 'apps.calepinage.selectors.parametres_de_societe'
        with mock.patch(cible, return_value=reglages):
            plan = _plan_du_calepinage(NU, affectation=AFFECTATION)
            svg = _rendre_plan_cablage_svg(NU, moment=MOMENT,
                                           affectation=AFFECTATION)
        self.assertEqual(_lignes_de_legende(plan)[-1], consigne)
        visible = html_.unescape(re.sub(
            r'\s+', ' ', re.sub(r'<[^>]+>', ' ',
                                svg.split('consigne-dc')[1])))
        self.assertIn(consigne, visible)
        # ACAL1717 — repliée à 44 caractères par ligne, relue entière.
        lignes_imprimees = [html_.unescape(t) for t in re.findall(
            r'<tspan[^>]*>([^<]*)</tspan>', svg.split('consigne-dc')[1])]
        self.assertGreater(len(lignes_imprimees), 1)
        self.assertTrue(all(len(t) <= 44 for t in lignes_imprimees),
                        lignes_imprimees)
        self.assertEqual(' '.join(lignes_imprimees), consigne)
        with mock.patch(cible, return_value={'electrique_societe': {}}):
            vide = _plan_du_calepinage(NU, affectation=AFFECTATION)
            svg_vide = _rendre_plan_cablage_svg(NU, moment=MOMENT,
                                                affectation=AFFECTATION)
        self.assertNotIn('consigne-dc', svg_vide)
        self.assertEqual(vide['consigne_dc'], '')
        self.assertNotIn(consigne, _lignes_de_legende(vide))

    def test_la_toiture_reste_celle_de_la_planche_sans_module_vert(self):
        # Contenu « toiture » : la planche ne dessine pas ses modules verts —
        # la couche de câblage est la SEULE à dessiner les modules.
        from apps.calepinage.services.planche import VERT_MODULE_FOND

        self.assertNotIn(VERT_MODULE_FOND, self.svg)
        self.assertIn('Plan de câblage — Villa Anfa', self.svg)
        self.assertIn('calepinage abababababab', self.svg)


class NumerosDesModulesTest(unittest.TestCase):
    def test_p102_15_chaque_module_porte_le_numero_du_plan_de_pose(self):
        toit = layout()
        for rang, panneau in enumerate(
                toit['zones'][0]['geometry']['panels']):
            panneau['n'] = 13 + rang
        plan = _plan_de_cablage(toit, [ligne(n, 1) for n in range(13, 25)])
        racine = ET.fromstring(svg_de(plan).split('?>', 1)[1])
        groupe = [e for e in racine.iter()
                  if e.get('class') == 'numeros-modules']
        self.assertEqual(len(groupe), 1)
        self.assertEqual(
            sorted(int(e.text) for e in groupe[0]
                   if e.tag.endswith('text')), list(range(13, 25)))


class NomsDesPansTest(unittest.TestCase):
    def test_p102_17_chaque_pan_est_nomme_hors_de_ses_modules(self):
        import re

        from apps.calepinage.services.planche import svg_de_planche

        toit = layout()
        second = copy.deepcopy(toit['zones'][0])
        second.update(id='z2', label='Pan Nord', vertices=[
            [lng, lat + 0.0002] for lng, lat in second['vertices']])
        second['geometry']['origin'] = [-7.6, 33.5002]
        toit['zones'].append(second)
        plan = _plan_de_cablage(toit, AFFECTATION)
        for svg in (svg_de_planche(plan['geometrie']), svg_de(plan)):
            for nom in ('Pan Sud', 'Pan Nord'):
                self.assertEqual(len(re.findall(r'class="nom-de-pan"[^>]*>%s<' % nom, svg)), 1)
        # Sur le plan de câblage, le nom est écrit APRÈS les modules (jamais dessous).
        svg = svg_de(plan)
        self.assertGreater(svg.index('class="nom-de-pan"'), svg.index('class="cablage"'))
        # Un seul pan : rien n'est ajouté.
        self.assertNotIn('nom-de-pan', svg_de(_plan_de_cablage(LAYOUT, AFFECTATION)))


class EmpriseVraieDesModulesTest(unittest.TestCase):
    """ACAL605 — plan et calque CHAINES dessinent l'emprise VRAIE."""

    def setUp(self):
        self.plan = _plan_de_cablage(LAYOUT, AFFECTATION)

    @staticmethod
    def _largeur(points):
        return max(p[0] for p in points) - min(p[0] for p in points)

    def test_12_modules_portrait_12_polygones_de_1_303_m_sans_recouvrement(
            self):
        from .test_cal171_planche import _se_recouvrent

        carres = [m['coins'] for m in self.plan['modules']]
        self.assertEqual(len(carres), 12)
        for carre in carres:
            self.assertAlmostEqual(self._largeur(carre), 1.303, places=3)
        for i, a in enumerate(carres):
            for b in carres[i + 1:]:
                self.assertFalse(_se_recouvrent(a, b))
        polygones = [e for e in formes(svg_de(self.plan), 'module-chaine')
                     if e.tag.endswith('polygon')]
        self.assertEqual(len(polygones), 12)

    def test_le_calque_chaines_reprend_les_memes_sommets(self):
        import ezdxf

        document = ezdxf.read(io.StringIO(octets_dxf(
            self.plan['geometrie'],
            chaines=self.plan['modules']).decode('utf-8')))
        lus = sorted(tuple(round(c, 6) for p in e.get_points() for c in p[:2])
                     for e in document.modelspace()
                     if e.dxf.layer == CALQUE_CHAINES
                     and e.dxftype() == 'LWPOLYLINE')
        attendus = sorted(tuple(round(c, 6) for p in m['coins'] for c in p)
                          for m in self.plan['modules'])
        self.assertEqual(lus, attendus)

    def test_sans_pose_enregistree_le_module_reste_un_cercle(self):
        sans = copy.deepcopy(LAYOUT)
        del sans['zones'][0]['geometry']['panelOrientation']
        plan = _plan_de_cablage(sans, AFFECTATION)
        self.assertTrue(all(m['coins'] is None for m in plan['modules']))
        self.assertEqual(
            len([e for e in formes(svg_de(plan), 'module-chaine')
                 if e.tag.endswith('circle')]), 12)


class NonAffectesTest(unittest.TestCase):
    def test_un_module_a_chaine_nulle_reste_en_contour_seul(self):
        table = AFFECTATION[:11] + [ligne(12, None)]
        plan = _plan_de_cablage(LAYOUT, table)
        svg = svg_de(plan)
        seuls = formes(svg, 'module-non-affecte')
        self.assertEqual([e.get('data-module') for e in seuls], ['z1#12'])
        self.assertEqual(seuls[0].get('fill'), 'none')
        self.assertEqual(seuls[0].get('stroke'), COULEUR_NON_AFFECTE)
        self.assertEqual(seuls[0].get('data-chaine'), '')
        self.assertEqual(len(formes(svg, 'module-chaine')), 11)
        self.assertEqual(plan['non_affectes'], 1)
        self.assertIn('Non affectés : 1 module', _lignes_de_legende(plan))

    def test_un_module_absent_de_la_table_n_emprunte_aucune_teinte(self):
        # Le 12e module n'a AUCUNE ligne : il n'hérite pas de la chaîne 2 de
        # son voisin — il est non affecté.
        plan = _plan_de_cablage(LAYOUT, AFFECTATION[:11])
        dernier = [m for m in plan['modules']
                   if m['module'] == 'z1#12'][0]
        self.assertIsNone(dernier['chaine'])
        self.assertIsNone(dernier['couleur'])
        voisin = [m for m in plan['modules']
                  if m['module'] == 'z1#11'][0]
        self.assertEqual(voisin['chaine'], 2)
        self.assertEqual(plan['non_affectes'], 1)
        for module in formes(svg_de(plan), 'module-non-affecte'):
            self.assertNotIn(module.get('stroke'), PALETTE_CHAINES)
            self.assertEqual(module.get('fill'), 'none')

    def test_un_module_affecte_mais_non_dessine_est_compte_a_part(self):
        table = AFFECTATION + [ligne(13, 2)]
        plan = _plan_de_cablage(LAYOUT, table)
        self.assertEqual(plan['non_dessines'], 1)
        self.assertEqual(plan['legende'][1]['modules'], 7)
        self.assertEqual(len(formes(svg_de(plan), 'module-chaine')), 12)


class AffectationManuelleTest(unittest.TestCase):
    def test_un_module_manuel_porte_un_signe_distinct(self):
        table = copy.deepcopy(AFFECTATION)
        table[2]['source'] = 'affectation manuelle'
        plan = _plan_de_cablage(LAYOUT, table)
        svg = svg_de(plan)
        marques = formes(svg, 'marque-manuelle')
        self.assertEqual([m.get('data-module') for m in marques],
                         ['z1#3'])
        self.assertEqual(plan['manuels'], 1)
        self.assertIn('× affectation manuelle : 1 module',
                      _lignes_de_legende(plan))

    def test_sans_affectation_manuelle_aucun_signe(self):
        svg = svg_de(_plan_de_cablage(LAYOUT, AFFECTATION))
        self.assertEqual(formes(svg, 'marque-manuelle'), [])


class JointDocumentElectriqueTest(unittest.TestCase):
    def test_un_panneau_illisible_ne_fait_pas_glisser_les_rangs(self):
        panneaux = _panneaux(12)
        panneaux[4] = {'cx': None, 'cy': 1.0}  # rang 5 non dessinable
        donnees = layout(geometry=dict(LAYOUT['zones'][0]['geometry'],
                                       panels=panneaux))
        geometrie = geometrie_de_planche(donnees)
        reperes = [m['module'] for m in _modules_du_plan(donnees, geometrie)]
        self.assertEqual(len(reperes), 11)
        self.assertNotIn('z1#5', reperes)
        self.assertEqual(reperes[4], 'z1#6')
        plan = _plan_de_cablage(donnees, AFFECTATION)
        sixieme = [m for m in plan['modules'] if m['module'] == 'z1#6'][0]
        self.assertEqual(sixieme['chaine'], 1)
        self.assertEqual(plan['non_dessines'], 1)

    def test_le_repere_de_pan_suit_la_regle_des_chaines(self):
        # Sans label : l'identifiant ; sans l'un ni l'autre : PAN-<rang>.
        sans_label = layout(label=None)
        geometrie = geometrie_de_planche(sans_label)
        self.assertEqual(_modules_du_plan(sans_label, geometrie)[0]['module'],
                         'z1#1')
        anonyme = layout(label=None, id=None)
        geometrie = geometrie_de_planche(anonyme)
        self.assertEqual(_modules_du_plan(anonyme, geometrie)[0]['module'],
                         'PAN-1#1')

    def test_la_palette_est_la_source_unique_servie(self):
        # ACAL285 (réécrit) — plus de lecture du source JSX : la palette est
        # CELLE de ``services/chaines.py``, servie dans
        # ``electrique.affectation[]`` que l'écran consomme.
        from apps.calepinage.services import chaines

        self.assertIs(PALETTE_CHAINES, chaines.PALETTE_CHAINES)
        self.assertEqual(COULEUR_NON_AFFECTE, chaines.COULEUR_NON_AFFECTE)


class RefusTest(unittest.TestCase):
    def test_sans_chaine_publiee_refus_nommant_le_chainage(self):
        for table in ([], [ligne(r, None) for r in range(1, 13)], None):
            with self.subTest(table=table):
                with self.assertRaises(PlanCablageRefuse) as capture:
                    _plan_de_cablage(LAYOUT, table)
                self.assertEqual(capture.exception.champ, CHAMP_CHAINAGE)
                self.assertEqual(capture.exception.champ,
                                 'electrique.chainage')

    def test_sans_geometrie_refus_nommant_roof_layout(self):
        with self.assertRaises(PlancheRefusee) as capture:
            _plan_de_cablage(None, AFFECTATION)
        self.assertEqual(capture.exception.champ, 'roof_layout')

    def test_une_cle_de_cout_dans_la_table_publiee_est_refusee(self):
        table = copy.deepcopy(AFFECTATION)
        table[0]['prix_achat'] = 1
        with mock.patch(
                'apps.calepinage.services.electrique.resultat_calepinage',
                return_value={'electrique': {'affectation': table}}):
            with self.assertRaises(RapportRefuse) as capture:
                _affectation_publiee_du_calepinage(NU)
        self.assertIn('prix_achat', capture.exception.champ)


class DxfChainesTest(unittest.TestCase):
    @staticmethod
    def relire(octets):
        import ezdxf

        return ezdxf.read(io.StringIO(octets.decode('utf-8')))

    def setUp(self):
        self.plan = _plan_de_cablage(LAYOUT, AFFECTATION)
        self.document = self.relire(octets_dxf(self.plan['geometrie'],
                                               chaines=self.plan['modules']))

    def test_le_dxf_porte_le_calque_chaines_et_se_relit(self):
        self.assertIn(CALQUE_CHAINES, self.document.layers)
        sur_chaines = [e for e in self.document.modelspace()
                       if e.dxf.layer == CALQUE_CHAINES]
        formes_ = [e for e in sur_chaines if e.dxftype() == 'LWPOLYLINE']
        reperes = sorted(e.dxf.text for e in sur_chaines
                         if e.dxftype() == 'TEXT')
        self.assertEqual(len(formes_), 12)
        self.assertEqual(reperes, sorted(['C1'] * 6 + ['C2'] * 6))

    def test_la_couleur_vraie_est_celle_de_la_chaine(self):
        from ezdxf import colors

        attendues = {colors.rgb2int((36, 130, 214)),
                     colors.rgb2int((232, 125, 33))}
        lues = {e.dxf.true_color for e in self.document.modelspace()
                if e.dxf.layer == CALQUE_CHAINES}
        self.assertEqual(lues, attendues)

    def test_les_modules_de_pose_restent_sur_leur_calque(self):
        modules = [e for e in self.document.modelspace()
                   if e.dxf.layer == CALQUE_MODULES]
        self.assertEqual(len(modules), 12)

    def test_un_module_non_affecte_n_entre_pas_sur_le_calque(self):
        plan = _plan_de_cablage(LAYOUT, AFFECTATION[:11] + [ligne(12, None)])
        document = self.relire(octets_dxf(plan['geometrie'],
                                          chaines=plan['modules']))
        formes_ = [e for e in document.modelspace()
                   if e.dxf.layer == CALQUE_CHAINES
                   and e.dxftype() == 'LWPOLYLINE']
        self.assertEqual(len(formes_), 11)

    def test_sans_le_parametre_le_dxf_reste_celui_de_cal178(self):
        document = self.relire(octets_dxf(self.plan['geometrie']))
        self.assertNotIn(CALQUE_CHAINES, document.layers)

    def test_conception_en_recalcul_le_dxf_porte_le_calque_provisoire(self):
        """Lot 69 — le DXF du plan dit « provisoire » (calque imprimé)
        tant que la conception est en recalcul ; sinon, aucun calque de plus."""
        lu = {'electrique': {'affectation': AFFECTATION}}
        with mock.patch('apps.calepinage.services.electrique.resultat_calepinage',
                        return_value=lu):
            sans = self.relire(exporter_plan_cablage_dxf(NU))
            with mock.patch('apps.calepinage.services.equipements.'
                            'conception_en_recalcul', return_value=True):
                avec = self.relire(exporter_plan_cablage_dxf(NU))
        self.assertNotIn('PROVISOIRE', sans.layers)
        self.assertIn('PROVISOIRE', avec.layers)
        self.assertNotEqual(avec.layers.get('PROVISOIRE').dxf.plot, 0)
        textes = [e.text for e in avec.modelspace()
                  if e.dxf.layer == 'PROVISOIRE' and e.dxftype() == 'MTEXT']
        self.assertEqual(textes, ['Provisoire — conception en recalcul'])
        self.assertIn(CALQUE_CHAINES, avec.layers)

    def test_l_export_du_calepinage_passe_par_l_affectation_publiee(self):
        with mock.patch(
                'apps.calepinage.services.electrique.resultat_calepinage',
                return_value={'electrique': {'affectation': AFFECTATION}}):
            document = self.relire(exporter_plan_cablage_dxf(NU))
        self.assertIn(CALQUE_CHAINES, document.layers)


#: Un calepinage NON ENREGISTRÉ, sans société : aucune lecture en base.
NU = SimpleNamespace(pk=None, company=None, titre='Villa Anfa',
                     roof_layout=LAYOUT, resultat=None, layout_hash='ab' * 32,
                     version_moteur='calepinage-1.0.0')


class RenduPartageTest(unittest.TestCase):
    def test_sans_titre_saisi_aucun_numero_interne_en_titre(self):
        nu = SimpleNamespace(**dict(vars(NU), pk=7, titre=''))
        svg = _rendre_plan_cablage_svg(nu, moment=MOMENT,
                                       affectation=AFFECTATION)
        self.assertIn('Plan de câblage — Étude photovoltaïque', svg)
        self.assertNotIn('Calepinage #', svg)

    def test_r92_10_le_pied_du_plan_porte_la_date_sans_empreinte(self):
        """R92-10 — le pied du plan remis ne porte que la date : ni
        l'empreinte technique, ni la version du moteur."""
        svg = _rendre_plan_cablage_svg(NU, moment=MOMENT,
                                       affectation=AFFECTATION)
        self.assertIn('>Émis le 23/09/2026<', svg)
        self.assertNotIn('calepinage abababababab', svg)
        self.assertNotIn('moteur ', svg)

    def test_conception_en_recalcul_le_plan_porte_la_mention_provisoire(self):
        """Lot 69 — tant que la conception est en recalcul, le plan ne
        présente pas ses chaînes comme à jour ; sinon, aucune mention."""
        mention = 'Provisoire — conception en recalcul'
        svg = _rendre_plan_cablage_svg(NU, moment=MOMENT,
                                       affectation=AFFECTATION)
        self.assertNotIn(mention, svg)
        with mock.patch('apps.calepinage.services.equipements.'
                        'conception_en_recalcul', return_value=True):
            svg = _rendre_plan_cablage_svg(NU, moment=MOMENT,
                                           affectation=AFFECTATION)
        self.assertIn(mention, svg)

    def test_le_pdf_passe_par_la_plomberie_partagee(self):
        with mock.patch('core.pdf.render_pdf',
                        return_value=b'%PDF-simule') as rendu:
            octets = rendre_plan_cablage_pdf(NU, moment=MOMENT,
                                             affectation=AFFECTATION)
        self.assertEqual(octets, b'%PDF-simule')
        self.assertEqual(
            rendu.call_args.kwargs['html'],
            html_du_plan_cablage(NU, moment=MOMENT, affectation=AFFECTATION))

    def test_l_apercu_et_le_pdf_partagent_une_seule_fonction(self):
        self.assertIs(mise_en_page('plan_cablage'), html_du_plan_cablage)

    def test_aucun_import_weasyprint_direct_ni_marque_en_dur(self):
        source = (pathlib.Path(__file__).resolve().parents[1] / 'services'
                  / 'documents' / 'plan_cablage.py').read_text(
                      encoding='utf-8')
        self.assertNotIn('import weasyprint', source)
        self.assertNotRegex(source, r'TAQINOR|taqinor\.ma')


PDF = b'%PDF-1.7 plan de cablage simule'


class EndpointPlanCablageEnBaseTest(BaseApiCalepinage):
    """``GET …/plan-cablage.pdf/`` et ``…/plan-cablage.dxf/`` (CI)."""

    def setUp(self):
        super().setUp()
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk,
            titre='Villa Anfa', roof_layout=LAYOUT, layout_hash='a' * 64)
        self.etranger = Calepinage.objects.create(
            company=self.autre, lead_id=7, titre='Chez la voisine',
            roof_layout=LAYOUT)

    def _get(self, calepinage, suffixe, *, api=None, table=None):
        servi = {'electrique': {
            'affectation': AFFECTATION if table is None else table}}
        with mock.patch(
                'apps.calepinage.services.electrique.resultat_calepinage',
                return_value=servi), \
                mock.patch('core.pdf.render_pdf', return_value=PDF) as rendu:
            reponse = (api or self.api).get(
                '%s%s/' % (url_detail(calepinage.pk), suffixe))
        return reponse, rendu

    def test_le_pdf_se_telecharge_borne_societe(self):
        reponse, rendu = self._get(self.calepinage, 'plan-cablage.pdf')
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse['Content-Type'], 'application/pdf')
        self.assertEqual(reponse.content, PDF)
        self.assertTrue(reponse['Content-Disposition'].endswith(
            'plan-cablage.pdf"'))
        self.assertEqual(rendu.call_args.kwargs['company'], self.company)
        self.assertIn('module-chaine', rendu.call_args.kwargs['html'])

    def test_le_dxf_porte_le_calque_chaines(self):
        reponse, _rendu = self._get(self.calepinage, 'plan-cablage.dxf')
        self.assertEqual(reponse.status_code, 200)
        self.assertIn(b'CHAINES', reponse.content)
        self.assertTrue(reponse['Content-Disposition'].endswith(
            'plan-cablage.dxf"'))

    def test_sans_chaine_400_en_nommant_le_chainage(self):
        for suffixe in ('plan-cablage.pdf', 'plan-cablage.dxf'):
            reponse, rendu = self._get(self.calepinage, suffixe, table=[])
            self.assertEqual(reponse.status_code, 409)
            self.assertIn('electrique.chainage', reponse.data)
            rendu.assert_not_called()

    def test_une_autre_societe_est_introuvable(self):
        for suffixe in ('plan-cablage.pdf', 'plan-cablage.dxf'):
            reponse, _rendu = self._get(self.etranger, suffixe)
            self.assertEqual(reponse.status_code, 404)

    def test_sans_permission_de_lecture_c_est_403(self):
        reponse, _rendu = self._get(self.calepinage, 'plan-cablage.pdf',
                                    api=self.api_sans)
        self.assertEqual(reponse.status_code, 403)


class PlanCablageGetSansEffetTest(BaseApiCalepinage):
    """Rejeu 15 (lot 49) — deux ``GET plan-cablage.pdf`` sans écriture entre
    eux rendent la MÊME réponse : le GET n'écrit rien et ne met en file
    AUCUNE relance de conception (dont l'écriture en arrière-plan changeait
    le matériel lu, donc la réponse suivante : 200 puis 409)."""

    def setUp(self):
        super().setUp()
        from apps.ventes.services import layout_hash

        from .acal_livrables_helpers import (
            LAYOUT_PLANCHE_SIMULABLE, calepinage_simule_reel,
        )
        pivot = calepinage_simule_reel(LAYOUT_PLANCHE_SIMULABLE)
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Rejeu 15',
            roof_layout=copy.deepcopy(pivot.roof_layout),
            resultat=copy.deepcopy(pivot.resultat),
            layout_hash=layout_hash(pivot.roof_layout) or '',
            version_moteur=pivot.version_moteur or '')

    def test_deux_get_sans_ecriture_ni_relance(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        from .acal_livrables_helpers import patch_materiel
        url = '%splan-cablage.pdf/' % url_detail(self.calepinage.pk)
        statuts = []
        for _rang in (1, 2):
            with mock.patch('apps.ventes.conception.receivers.mettre_en_file',
                            return_value='lancee') as file_relance, \
                    patch_materiel(), \
                    mock.patch('core.pdf.render_pdf', return_value=PDF), \
                    CaptureQueriesContext(connection) as requetes:
                reponse = self.api.get(url)
            ecritures = [q['sql'] for q in requetes.captured_queries
                         if q['sql'].lstrip().upper().startswith(
                             ('INSERT', 'UPDATE', 'DELETE'))]
            self.assertEqual(ecritures, [])
            file_relance.assert_not_called()
            statuts.append(reponse.status_code)
        self.assertEqual(statuts, [200, 200])


if __name__ == '__main__':  # pragma: no cover
    unittest.main()


class SensDeNumerotationTest(unittest.TestCase):
    """ACAL643 — une flèche par chaîne de plus d'un module, sans polarité."""

    def test_une_fleche_par_chaine_et_la_legende(self):
        plan = _plan_de_cablage(LAYOUT, AFFECTATION)
        svg = svg_de(plan)
        fleches = formes(svg, 'fleche-chaine')
        self.assertEqual([e.get('data-chaine') for e in fleches], ['1', '2'])
        self.assertIn('sens de numérotation — la polarité se vérifie sur '
                      'site', _lignes_de_legende(plan))
        self.assertIn('sens de numérotation — la polarité se vérifie sur '
                      'site', svg)

    def test_la_fleche_n_a_pas_la_couleur_des_modules_plus_et_moins(self):
        # ACAL1719 — encre foncée sur liseré clair, pointe pleine, « + » au
        # premier module et « − » au dernier, aussi sur une chaîne de 3.
        trois = AFFECTATION[:6] + [ligne(r, 2) for r in range(7, 10)] + [
            ligne(r, None) for r in range(10, 13)]
        for table in (AFFECTATION, trois):
            plan = _plan_de_cablage(LAYOUT, table)
            svg = svg_de(plan)
            fleches = formes(svg, 'fleche-chaine')
            self.assertEqual(len(fleches), 2)
            for fleche, couleur in zip(fleches, PALETTE_CHAINES):
                traits = [e.get('stroke') for e in fleche.iter()
                          if e.tag.endswith('polyline')]
                pointe = [e for e in fleche.iter()
                          if e.tag.endswith('polygon')][0]
                self.assertEqual(traits, ['#ffffff', '#111111'])
                self.assertEqual(pointe.get('fill'), '#111111')
                self.assertNotIn(couleur, ET.tostring(fleche, 'unicode'))
                self.assertEqual([e.text for e in fleche.iter()
                                  if e.tag.endswith('text')], ['+', '−'])
            sens = formes(svg, 'legende-sens')[0]
            self.assertGreaterEqual(float(sens.get('font-size')), 3.18)

    def test_la_fleche_suit_le_rang_publie_et_les_signes_ceux_du_dxf(self):
        # ACAL1719 (revue) — affectation MANUELLE hors de l'ordre des numéros :
        # la flèche suit le rang de la chaîne (l'attribut N du DXF, ACAL674),
        # « + » sur le module N = 1, « − » sur N = 6 : un seul ordre pour les
        # deux livrables (avant : « + » sur z1#1, que le DXF dit N = 2).
        import math

        import ezdxf

        ordre = [3, 1, 6, 2, 5, 4]
        table = [ligne(r, 1, source='affectation manuelle')
                 for r in ordre] + AFFECTATION[6:]
        plan = _plan_de_cablage(LAYOUT, table)
        centres = {m['module']: m['centre'] for m in plan['modules']}
        document = ezdxf.read(io.StringIO(octets_dxf(
            plan['geometrie'], chaines=plan['modules']).decode('utf-8')))
        par_rang = {}
        for insert in document.modelspace().query('INSERT'):
            attributs = {a.dxf.tag: a.dxf.text for a in insert.attribs}
            if attributs.get('CHAINE') != '1':
                continue
            x, y = insert.dxf.insert.x, insert.dxf.insert.y
            par_rang[int(attributs['N'])] = min(
                centres, key=lambda cle: math.hypot(centres[cle][0] - x,
                                                    centres[cle][1] - y))
        self.assertEqual([par_rang[n] for n in range(1, 7)],
                         ['z1#%d' % r for r in ordre])

        svg = svg_de(plan)
        dessines = {}
        for forme in formes(svg, 'module-chaine'):
            coins = [tuple(float(c) for c in p.split(','))
                     for p in forme.get('points').split()]
            dessines[forme.get('data-module')] = (
                sum(c[0] for c in coins) / len(coins),
                sum(c[1] for c in coins) / len(coins))
        attendus = [dessines[par_rang[n]] for n in range(1, 7)]
        premiere = formes(svg, 'fleche-chaine')[0]
        trace = [e for e in premiere.iter() if e.tag.endswith('polyline')][0]
        points = [tuple(float(c) for c in p.split(','))
                  for p in trace.get('points').split()]
        self.assertEqual(len(points), 6)
        for lu, attendu in zip(points, attendus):
            self.assertAlmostEqual(lu[0], attendu[0], delta=0.05)
            self.assertAlmostEqual(lu[1], attendu[1], delta=0.05)
        signes = {e.text: (float(e.get('x')), float(e.get('y')) + 1.6)
                  for e in premiere.iter() if e.tag.endswith('text')}
        for signe, attendu in (('+', attendus[0]), ('−', attendus[-1])):
            self.assertAlmostEqual(signes[signe][0], attendu[0], delta=0.05)
            self.assertAlmostEqual(signes[signe][1], attendu[1], delta=0.05)
        # ACAL1719 — la pointe pleine est sur le DERNIER module (rang N = 6).
        pointe = [e for e in premiere.iter() if e.tag.endswith('polygon')][0]
        bout = tuple(float(c) for c in pointe.get('points').split()[0].split(','))
        self.assertAlmostEqual(bout[0], attendus[-1][0], delta=0.05)
        self.assertAlmostEqual(bout[1], attendus[-1][1], delta=0.05)

    @staticmethod
    def _grille(rangees, colonnes, *, par_colonne=False, azimut=0.0):
        """Des centres posés en grille (module 1,13 m × 2,28 m), dans l'ordre du document."""
        import math

        cases = ([(i, j) for i in range(colonnes) for j in range(rangees)] if par_colonne else
                 [(i, j) for j in range(rangees) for i in range(colonnes)])
        cos, sin = math.cos(math.radians(azimut)), math.sin(math.radians(azimut))
        return [{'cx': 60 + 1.15 * i * cos - 2.3 * j * sin, 'cy': 60 + 1.15 * i * sin + 2.3 * j * cos}
                for i, j in cases]

    def _pas_de_la_chaine(self, panneaux, table, chaine):
        """Les distances (m) entre modules successifs de la flèche ``chaine``, lues sur le plan."""
        import math

        geometrie = dict(LAYOUT['zones'][0]['geometry'], panels=panneaux, count=len(panneaux))
        plan = _plan_de_cablage(layout(geometry=geometrie), table)
        lot = sorted((m for m in plan['modules'] if m['chaine'] == chaine), key=lambda m: m['rang'])
        self.assertEqual([m['rang'] for m in lot], list(range(1, len(lot) + 1)))
        return [math.dist(a['centre'], b['centre']) for a, b in zip(lot, lot[1:])]

    def test_p100_11_la_fleche_va_de_voisin_en_voisin_sans_traverser_le_champ(self):
        """P100-11 — 60 modules en 5 rangées de 12, chaînes de 18 (une rangée et demie) : le tracé
        ne revient plus en début de rangée (13 m de diagonale) mais tourne au bout ; vrai aussi
        quand le document numérote par COLONNE, et sur un pan tourné."""
        table = [ligne(r, (r - 1) // 18 + 1) for r in range(1, 55)] + [ligne(r, None) for r in range(55, 61)]
        for options in ({}, {'par_colonne': True}, {'azimut': 33.0}, {'par_colonne': True, 'azimut': 33.0}):
            for chaine in (1, 2, 3):
                with self.subTest(chaine=chaine, **options):
                    pas = self._pas_de_la_chaine(self._grille(5, 12, **options), table, chaine)
                    self.assertEqual(len(pas), 17)
                    self.assertLess(max(pas), 2.6)  # au plus le voisin en diagonale : √(1,15² + 2,30²) = 2,57 m

    def test_p100_11_le_dxf_porte_le_meme_ordre_que_la_fleche(self):
        """Chaîne 1 = z1#1 à z1#6, rangées de 4 : 6-5-1-2-3-4, un pas de module à chaque fois
        (avant : 7,06 m de la fin d'une rangée au début de la suivante). Le « N » du DXF relu suit."""
        pas = self._pas_de_la_chaine(_panneaux(12), AFFECTATION, 1)
        self.assertLess(max(pas), 2.6)
        plan = _plan_de_cablage(LAYOUT, AFFECTATION)
        ordre = sorted((m for m in plan['modules'] if m['chaine'] == 1), key=lambda m: m['rang'])
        self.assertEqual([m['module'] for m in ordre], ['z1#%d' % r for r in (6, 5, 1, 2, 3, 4)])
        document = DxfChainesTest.relire(octets_dxf(plan['geometrie'], chaines=plan['modules']))
        lus = {}
        for insert in document.modelspace().query('INSERT'):
            attributs = {a.dxf.tag: a.dxf.text for a in insert.attribs}
            if attributs.get('CHAINE') == '1':
                lus[int(attributs['N'])] = (insert.dxf.insert.x, insert.dxf.insert.y)
        self.assertEqual(sorted(lus), [1, 2, 3, 4, 5, 6])
        for module in ordre:
            for lu, attendu in zip(lus[module['rang']], module['centre']):
                self.assertAlmostEqual(lu, attendu, places=3)

    def test_une_chaine_d_un_seul_module_n_a_pas_de_fleche(self):
        table = AFFECTATION[:11] + [ligne(12, 3, mppt=2)]
        plan = _plan_de_cablage(LAYOUT, table)
        self.assertEqual(
            [e.get('data-chaine')
             for e in formes(svg_de(plan), 'fleche-chaine')], ['1', '2'])
        plan = _plan_de_cablage(LAYOUT, [ligne(1, 1)] + [
            ligne(r, None) for r in range(2, 13)])
        self.assertEqual(formes(svg_de(plan), 'fleche-chaine'), [])
        self.assertNotIn('sens de numérotation',
                         '\n'.join(_lignes_de_legende(plan)))


def _grande_toiture(nombre, par_chaine=18):
    """``nombre`` modules sur un pan, en chaînes de ``par_chaine``."""
    donnees = layout()
    donnees['zones'][0]['geometry'].update(count=nombre, panels=[
        {'cx': 1.0 + 1.8 * (k % 40), 'cy': 1.0 + 1.2 * (k // 40)}
        for k in range(nombre)])
    table = [ligne(k + 1, k // par_chaine + 1) for k in range(nombre)]
    plan = _plan_de_cablage(donnees, table)
    plan['chaines'] = {e['chaine']: {
        'voc_froid_v': 650.5, 'temperature_froide_c': -5.0, 'isc_a': 13.9}
        for e in plan['legende']}
    plan['consigne_dc'] = 'Couper le courant continu avant intervention.'
    return plan


class LegendeDUneGrandeToitureTest(unittest.TestCase):
    """La légende des chaînes tient toujours : sinon, feuilles de suite."""

    SVG = '{http://www.w3.org/2000/svg}'

    def feuilles(self, svg):
        racine = ET.fromstring(svg.split('?>', 1)[1])
        return racine.findall(self.SVG + 'svg') or [racine]

    def test_aucun_texte_ne_sort_de_la_feuille_et_chaque_chaine_est_dite(self):
        for nombre in (180, 400, 800, 2000):
            with self.subTest(modules=nombre):
                plan = _grande_toiture(nombre)
                svg = svg_de(plan)
                titres = []
                for feuille in self.feuilles(svg):
                    for texte in feuille.iter(self.SVG + 'text'):
                        y = float(texte.get('y'))
                        bas = y + sum(float(t.get('dy', 0)) for t in texte)
                        self.assertGreaterEqual(
                            y - float(texte.get('font-size')), 0, texte.text)
                        self.assertLessEqual(bas, 297, texte.text)
                        # jamais sous 6 pt (2,117 mm)
                        self.assertGreaterEqual(
                            float(texte.get('font-size')), 2.12)
                        if (texte.text or '').startswith('Chaîne '):
                            titres.append(texte.text)
                    # la légende ne recouvre pas celle de la planche
                    bandeau = sorted(
                        float(t.get('y'))
                        for t in feuille.iter(self.SVG + 'text')
                        if float(t.get('x')) >= 327.0)
                    self.assertEqual(
                        [b for a, b in zip(bandeau, bandeau[1:])
                         if b - a < 3.0], [])
                self.assertEqual(
                    titres, ['Chaîne %s — %d module%s' % (
                        e['chaine_affichee'], e['modules'],
                        's' if e['modules'] > 1 else '')
                        for e in plan['legende']])

    def test_la_suite_est_une_page_de_plus_annoncee_sur_le_plan(self):
        from apps.calepinage.services.planche import html_de_planche

        svg = svg_de(_grande_toiture(2000))
        pages = html_de_planche(svg).count('<div class="feuille">')
        self.assertEqual(pages, len(self.feuilles(svg)))
        self.assertGreaterEqual(pages, 2)
        premiere = ET.tostring(self.feuilles(svg)[0], encoding='unicode')
        self.assertIn('voir à la suite', premiere)

    def test_une_petite_toiture_reste_sur_une_feuille(self):
        svg = svg_de(_grande_toiture(60))
        self.assertNotIn('data-feuilles', svg)
        self.assertNotIn('voir à la suite', svg)


class BlocModuleDxfTest(unittest.TestCase):
    """ACAL674 — un bloc MODULE inséré par module, avec ses attributs."""

    @staticmethod
    def _inserts(table):
        import ezdxf

        plan = _plan_de_cablage(LAYOUT, table)
        document = ezdxf.read(io.StringIO(octets_dxf(
            plan['geometrie'], chaines=plan['modules']).decode('utf-8')))
        return document, [e for e in document.modelspace()
                          if e.dxftype() == 'INSERT']

    @staticmethod
    def _attributs(insert):
        return {a.dxf.tag: a.dxf.text for a in insert.attribs}

    def test_un_insert_par_module_avec_chaine_mppt_onduleur_et_rang(self):
        document, inserts = self._inserts(AFFECTATION)
        self.assertIn('MODULE', document.blocks)
        self.assertEqual(len(inserts), 12)
        lus = sorted((int(self._attributs(i)['CHAINE']),
                      int(self._attributs(i)['N'])) for i in inserts)
        self.assertEqual(lus, [(1, n) for n in range(1, 7)]
                         + [(2, n) for n in range(1, 7)])
        for insert in inserts:
            attributs = self._attributs(insert)
            self.assertEqual(attributs['MPPT'], attributs['CHAINE'])
            self.assertEqual(attributs['ONDULEUR'], '1')
            self.assertEqual(insert.dxf.layer, CALQUE_CHAINES)

    def test_le_rang_suit_l_ordre_des_lignes_de_l_affectation(self):
        desordre = list(reversed(AFFECTATION[:6])) + AFFECTATION[6:]
        plan = _plan_de_cablage(LAYOUT, desordre)
        rangs = {m['module']: m['rang'] for m in plan['modules']}
        # z1#6 est la 1re ligne de la chaîne 1 : son N vaut 1 (pas son n°).
        self.assertEqual((rangs['z1#6'], rangs['z1#1']), (1, 6))
        self.assertEqual(rangs['z1#7'], 1)
        _document, inserts = self._inserts(desordre)
        self.assertEqual(
            sorted(int(self._attributs(i)['N']) for i in inserts
                   if self._attributs(i)['CHAINE'] == '1'),
            [1, 2, 3, 4, 5, 6])

    def test_un_module_sans_affectation_n_est_pas_insere_et_le_reste_demeure(
            self):
        document, inserts = self._inserts(AFFECTATION[:11] + [ligne(12, None)])
        self.assertEqual(len(inserts), 11)
        # Les polylignes et textes d'aujourd'hui restent.
        types = {e.dxftype() for e in document.modelspace()
                 if e.dxf.layer == CALQUE_CHAINES}
        self.assertTrue({'LWPOLYLINE', 'TEXT', 'INSERT'} <= types)
