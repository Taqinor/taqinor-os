"""CAL211 — le plan de pose de l'équipe terrain : aucun montant, l'empreinte.

L'app terrain a ses PDF (assemblage, livraison) mais aucun plan d'implantation :
l'équipe travaille sans la planche. Cette variante lui donne ce qu'il lui faut —
repères de RANGÉE, SENS DE POSE, LISTE DES CHAÎNES — et rien d'autre.

Ce qui est prouvé (essais PURS) :

* le plan de pose ne porte AUCUN montant, ni `prix_achat` : la garde REFUSE le
  document plutôt que de filtrer en silence ;
* il porte l'empreinte du calepinage (CAL173), donc il reste rattachable à sa
  conception ;
* les repères de rangée viennent de la SEULE définition de « rangée » du module
  (celle de CAL179) — deux définitions feraient diverger le plan de l'équipe et
  le tableau du bureau d'études ;
* l'emplacement des onduleurs n'est PAS dessiné : la donnée n'existe pas, et un
  onduleur posé à un endroit plausible enverrait une équipe percer le mauvais
  mur. Le bandeau le dit en toutes lettres.

Run :
    python manage.py test apps.calepinage.tests.test_cal211_plan_pose -v2
"""
import copy
import html
import json
import math
import pathlib
import re
import textwrap
from unittest import mock

from html import escape

from django.test import SimpleTestCase

from apps.calepinage.services.rangees import rangees_du_pan
from apps.calepinage.services.planche import (
    CARACTERES_PAR_LIGNE_LEGENDE, CONTENU_IMPLANTATION, CONTENU_POSE, CONTENU_TOITURE, GRIS_MODULE,
    PlanDePoseRefuse,
    geometrie_de_planche,
    _lignes_de_chaines, _rendre_plan_pose_svg, svg_de_planche,
    _verifier_absence_d_argent, rendre_planche_svg,
)

from .acal_livrables_helpers import (
    LAYOUT_PLANCHE_SIMULABLE, MATERIEL, calepinage_simule_reel,
    patch_materiel, texte_des_lignes_svg,
)
from .test_cal171_planche import LAYOUT
from .test_cal173_empreinte import MOMENT, FauxCalepinage
from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS

RACINE_APP = pathlib.Path(__file__).resolve().parents[1]
RESULTAT = json.loads(
    (RACINE_APP / 'contract_samples' / 'calepinage_resultat.json')
    .read_text(encoding='utf-8'))['exemple']


def calepinage_de_pose():
    """ACAL216 - un calepinage SIMULE par les vrais ecrivains : le plan de
    pose lit le resultat SERVI, jamais le contrat colle dans la colonne."""
    simule = calepinage_simule_reel(LAYOUT_PLANCHE_SIMULABLE)
    calepinage = FauxCalepinage(roof_layout=simule.roof_layout)
    calepinage.resultat = simule.resultat
    return calepinage


def plan_de_pose_svg(calepinage, **options):
    """Le plan de pose, materiel injecte (le stock n'a pas de base ici)."""
    with patch_materiel():
        return _rendre_plan_pose_svg(calepinage, moment=MOMENT, **options)


class AucunMontantTest(SimpleTestCase):
    def test_le_plan_de_pose_ne_porte_aucun_montant(self):
        svg = plan_de_pose_svg(calepinage_de_pose())
        for interdit in ('prix', 'prix_achat', 'MAD', 'montant', 'Tarif'):
            self.assertNotIn(interdit.lower(), svg.lower())

    def test_la_garde_refuse_un_document_qui_porterait_un_prix(self):
        with self.assertRaises(PlanDePoseRefuse) as capture:
            _verifier_absence_d_argent('<svg><text>Module 720 Wc — 1 200 MAD'
                                       '</text></svg>')
        self.assertIn('montant', str(capture.exception).lower())

    def test_un_resultat_qui_charrie_un_prix_fait_refuser_le_plan(self):
        avec_prix = copy.deepcopy(MATERIEL)
        avec_prix['designations']['onduleur'] = 'ONDULEUR 10 kW (prix sur demande)'
        calepinage = calepinage_de_pose()
        with mock.patch(
                'apps.calepinage.services.electrique.resoudre_materiel',
                return_value=avec_prix):
            with self.assertRaises(PlanDePoseRefuse):
                _rendre_plan_pose_svg(calepinage, moment=MOMENT)


class EmpreinteEtCheminTest(SimpleTestCase):
    def test_r92_10_le_plan_de_pose_tait_l_empreinte_technique(self):
        svg = plan_de_pose_svg(calepinage_de_pose())
        self.assertNotIn('aaaaaaaaaaaa', svg)
        self.assertNotIn('moteur ', svg)

    def test_le_titre_nomme_la_piece(self):
        svg = plan_de_pose_svg(calepinage_de_pose())
        self.assertIn('Plan de pose', svg)


class ReperesDePoseTest(SimpleTestCase):
    def setUp(self):
        self.geometrie = geometrie_de_planche(LAYOUT)
        self.svg = svg_de_planche(self.geometrie, contenu=CONTENU_POSE)

    def test_les_reperes_de_rangee_sont_sur_le_plan(self):
        self.assertIn('>R1</text>', self.svg)

    def test_la_numerotation_est_celle_du_tableau(self):
        # UNE seule définition de « rangée » : celle de CAL179.
        pan = self.geometrie['pans'][0]
        numeros = set(rangees_du_pan(pan['modules'],
                                     pan['azimut_deg']).values())
        for numero in numeros:
            self.assertIn('>R%d</text>' % numero, self.svg)

    def test_le_sens_de_pose_est_trace_quand_il_est_deductible(self):
        # Deux modules alignés -> une flèche ; la rangée d'un seul module n'en
        # porte aucune (il n'y a pas de sens à déduire).
        self.assertIn('stroke-dasharray="1 0.8"', self.svg)

    def test_un_pan_d_un_seul_module_ne_trace_aucun_sens(self):
        layout = copy.deepcopy(LAYOUT)
        layout['zones'][0]['geometry']['panels'] = [{'cx': 1.0, 'cy': 1.0}]
        svg = svg_de_planche(geometrie_de_planche(layout),
                             contenu=CONTENU_POSE)
        self.assertIn('>R1</text>', svg)
        self.assertNotIn('stroke-dasharray="1 0.8"', svg)

    def test_les_reperes_n_apparaissent_pas_sur_les_autres_plans(self):
        toiture = svg_de_planche(self.geometrie, contenu=CONTENU_TOITURE)
        self.assertNotIn('>R1</text>', toiture)


MOTIF_Z2 = ("Le retrait de rive laisse 0,9 m utiles : moins qu'un module "
            "(1,13 m).")


def layout_pan_vide(motif=True, modules_z2=False):
    """ACAL550 - deux pans ; ``z2`` sans module, avec ou sans motif."""
    layout = layout_pan_existant()
    layout['zones'][0].pop('existant', None)
    layout['zones'][0].pop('anneeMiseEnService', None)
    if not modules_z2:
        layout['zones'][1]['geometry']['panels'] = []
    if motif:
        layout['motifsPansVides'] = {
            'z2': {'code': 'retrait_rive', 'message': MOTIF_Z2,
                   'mesures': {'retraitM': 0.5}},
            'fantome': {'code': 'inconnue', 'message': 'Pan inexistant.',
                        'mesures': {}}}
    return layout


class MotifDePanVideTest(SimpleTestCase):
    """ACAL550 - la cause d'un pan sans module, au centre de ce pan."""

    def svg(self, layout, contenu=CONTENU_POSE):
        return svg_de_planche(geometrie_de_planche(layout), contenu=contenu)

    def test_pan_vide_avec_motif_le_message_est_dans_le_svg_de_pose(self):
        geometrie = geometrie_de_planche(layout_pan_vide())
        vide = [p for p in geometrie['pans'] if p['repere'] == 'z2'][0]
        self.assertEqual(vide['motif_vide'], MOTIF_Z2)
        self.assertIn('>%s</text>' % html.escape(MOTIF_Z2),
                      svg_de_planche(geometrie, contenu=CONTENU_POSE))

    def test_pan_garni_avec_motif_perime_n_imprime_rien(self):
        layout = layout_pan_vide(modules_z2=True)
        geometrie = geometrie_de_planche(layout)
        for pan in geometrie['pans']:
            self.assertIsNone(pan['motif_vide'])
        self.assertNotIn(MOTIF_Z2.split(' : ')[0], self.svg(layout))

    def test_sans_motif_le_svg_est_celui_d_aujourd_hui(self):
        avec = self.svg(layout_pan_vide(motif=False))
        sans_cle = layout_pan_vide(motif=False)
        self.assertNotIn('motifsPansVides', sans_cle)
        self.assertEqual(avec, self.svg(sans_cle))
        self.assertNotIn('retrait de rive', avec)

    def test_un_motif_sans_pan_est_ignore(self):
        self.assertNotIn('Pan inexistant', self.svg(layout_pan_vide()))

    def test_les_autres_contenus_n_impriment_pas_le_motif(self):
        for contenu in (CONTENU_TOITURE, CONTENU_IMPLANTATION):
            self.assertNotIn('retrait de rive',
                             self.svg(layout_pan_vide(), contenu))


def layout_pan_existant(annee=2019):
    """ACAL575 - Pan A existant (10 modules) puis Pan B neuf (6 modules)."""
    layout = copy.deepcopy(LAYOUT)
    zone_a = layout['zones'][0]
    zone_a['obstacles'] = []
    zone_a['existant'] = True
    if annee is not None:
        zone_a['anneeMiseEnService'] = annee
    zone_a['geometry']['panels'] = [
        {'cx': 1.0 + 2.5 * k, 'cy': 1.0 + 2.0 * r}
        for r in range(2) for k in range(5)]
    zone_b = copy.deepcopy(zone_a)
    zone_b.update(id='z2', label='Pan B')
    zone_b.pop('existant')
    zone_b.pop('anneeMiseEnService', None)
    zone_b['geometry']['panels'] = [
        {'cx': 1.0 + 2.5 * k, 'cy': 6.0 + 2.0 * r}
        for r in range(2) for k in range(3)]
    layout['zones'].append(zone_b)
    return layout


class ModulesExistantsTest(SimpleTestCase):
    """ACAL575 - les modules d'un pan existant sont teintes et legendes."""

    def svg(self, layout):
        return svg_de_planche(geometrie_de_planche(layout),
                              contenu=CONTENU_POSE)

    def test_dix_existants_grises_six_neufs_verts_et_la_legende_le_dit(self):
        svg = self.svg(layout_pan_existant())
        self.assertEqual(len(re.findall(
            r'<polygon [^>]*stroke="#2e7d32"', svg)), 6)
        gris = re.findall(r'<polygon [^>]*stroke="%s"[^>]*>' % GRIS_MODULE,
                          svg)
        self.assertEqual(len(gris), 10)
        self.assertTrue(all('stroke-dasharray' in g for g in gris))
        # R3-21 — la légende se COUPE à la largeur du bandeau : chaque ligne coupée est un <text>.
        for ligne in textwrap.wrap('Module existant (déjà posé) — mis en service en 2019',
                                   CARACTERES_PAR_LIGNE_LEGENDE, break_long_words=False):
            self.assertIn('%s<' % escape(ligne), svg)

    def test_sans_annee_saisie_la_legende_n_en_invente_pas(self):
        svg = self.svg(layout_pan_existant(annee=None))
        self.assertIn('Module existant (déjà posé)<', svg)
        self.assertNotIn('mis en service', svg)

    def test_un_pan_sans_la_cle_est_rendu_comme_avant(self):
        svg = self.svg(LAYOUT)
        self.assertNotIn(GRIS_MODULE, svg)
        self.assertNotIn('Module existant', svg)

    def test_la_geometrie_publie_les_deux_cles_additives(self):
        pans = geometrie_de_planche(layout_pan_existant())['pans']
        self.assertEqual([(p['existant'], p['annee_mise_en_service'])
                          for p in pans], [(True, 2019), (False, None)])


def layout_six_modules():
    """ACAL590 - un pan (``z1``) de 6 modules en paysage, 2 rangees de 3."""
    layout = copy.deepcopy(LAYOUT)
    layout['zones'][0]['obstacles'] = []
    layout['zones'][0]['geometry']['panels'] = [
        {'cx': 1.0 + 2.5 * k, 'cy': 1.0 + 2.0 * r}
        for r in range(2) for k in range(3)]
    return layout


def affectation(*chaines):
    """``[(chaine, [cle de module, ...]), ...]`` -> la table publiee."""
    return [{'module': cle, 'pan': cle.partition('#')[0], 'chaine': chaine,
             'onduleur': 1, 'mppt': 1, 'source': 'automatique'}
            for chaine, cles in chaines for cle in cles]


def texte_de_svg(svg):
    """Le texte lu d'une feuille : balises retirees, lignes recollees."""
    return ' '.join(html.unescape(re.sub(r'<[^>]+>', ' ', svg)).split())


def modules_dessines(svg):
    """Les polygones de MODULE (trait fin 0,15) d'une feuille de pan."""
    return re.findall(r'<polygon [^>]*stroke-width="0.15"[^>]*>', svg)


def fleches(svg):
    """Les polylignes des fleches de chaine d'une feuille, dans l'ordre."""
    return re.findall(r'<g class="fleche-chaine"[^>]*><polyline points="'
                      r'([^"]+)"', svg)


class FeuilleDePanTest(SimpleTestCase):
    """ACAL590 - une feuille A4 par pan : teintes, numeros, fleches de chaine.

    « + » au premier numero, « − » au dernier (ACAL1719), la polarite se
    verifie sur site (meme convention et meme legende que le plan de cablage,
    ACAL643)."""

    def feuilles(self, layout, table):
        from apps.calepinage.services.planche_pan import _svgs_de_pans

        return _svgs_de_pans(layout, table, pied='calepinage aaaaaaaaaaaa')

    def deux_chaines(self):
        return affectation((1, ['z1#1', 'z1#2', 'z1#3']),
                           (2, ['z1#4', 'z1#5', 'z1#6']))

    def test_deux_chaines_deux_teintes_six_numeros_deux_fleches(self):
        from apps.calepinage.services.documents.plan_cablage import (
            LEGENDE_SENS)

        feuilles = self.feuilles(layout_six_modules(), self.deux_chaines())
        self.assertEqual(len(feuilles), 1)
        svg = feuilles[0]
        self.assertIn('viewBox="0 0 297 210"', svg)
        self.assertIn('Pan Sud — plan de pose', svg)
        modules = modules_dessines(svg)
        self.assertEqual(len(modules), 6)
        self.assertEqual(len({re.search(r'fill="([^"]+)"', m).group(1)
                              for m in modules}), 2)
        for numero in range(1, 7):
            self.assertIn('>%d</text>' % numero, svg)
        # ACAL1719 — « + » au premier module, « − » au dernier, par chaîne.
        self.assertEqual(svg.count('>+</text>'), 2)
        self.assertEqual(svg.count('>−</text>'), 2)
        self.assertNotIn('début', texte_de_svg(svg))
        self.assertIn(LEGENDE_SENS, texte_de_svg(svg))
        self.assertEqual(svg.count('class="fleche-chaine"'), 2)
        self.assertIn('calepinage aaaaaaaaaaaa', svg)

    def test_acal1719_la_legende_du_sens_est_a_9_pt_au_moins(self):
        """ACAL1719 - la legende « sens de numerotation » du plan de pose est a 9 pt au moins."""
        from apps.calepinage.services.documents.plan_cablage import (
            LEGENDE_SENS)

        svg = self.feuilles(layout_six_modules(), self.deux_chaines())[0]
        premiere = textwrap.wrap(LEGENDE_SENS, 46)[0]
        corps = re.findall(r'<text [^>]*font-size="([\d.]+)"[^>]*>%s</text>'
                           % re.escape(html.escape(premiere)), svg)
        self.assertEqual(len(corps), 1, premiere)
        self.assertGreaterEqual(float(corps[0]) * 72 / 25.4, 9.0)

    def test_lot19_aucun_numero_de_module_sous_la_fleche_de_sa_chaine(self):
        """ACAL590 (R12) - la fleche passe par les centres : chaque numero de
        module est decale hors du lisere de la fleche (mesure : aucun point
        du trace ne tombe dans la boite du texte)."""
        svg = self.feuilles(layout_six_modules(), self.deux_chaines())[0]
        traces = [[tuple(map(float, p.split(','))) for p in t.split()]
                  for t in fleches(svg)]
        demi_lisere = 0.4 * 6 / 2.0
        numeros = re.findall(
            r'<text x="([^"]+)" y="([^"]+)" font-size="3" '
            r'font-weight="bold" text-anchor="middle" fill="[^"]+">(\d+)'
            r'</text>', svg)
        self.assertEqual(len(numeros), 6)
        for x, y, texte in numeros:
            x, y = float(x), float(y)
            demi_l = 0.6 * 3.0 * len(texte) / 2.0
            boite = (x - demi_l, y - 3.0, x + demi_l, y)
            for trace in traces:
                for (xa, ya), (xb, yb) in zip(trace, trace[1:]):
                    for i in range(201):
                        px = xa + (xb - xa) * i / 200.0
                        py = ya + (yb - ya) * i / 200.0
                        dedans = (boite[0] - demi_lisere < px
                                  < boite[2] + demi_lisere
                                  and boite[1] - demi_lisere < py
                                  < boite[3] + demi_lisere)
                        self.assertFalse(
                            dedans, 'le numero %s est sous la fleche'
                            % texte)

    def test_la_fleche_suit_le_rang_publie_de_la_chaine(self):
        """ACAL1719 (revue) - la fleche suit le rang du module dans sa chaine
        (l'ordre de l'affectation publiee, l'attribut N du DXF), comme le plan
        de cablage : une table a l'envers donne la fleche a l'envers."""
        dans_l_ordre = self.feuilles(layout_six_modules(), affectation(
            (1, ['z1#1', 'z1#2', 'z1#3'])))[0]
        a_l_envers = self.feuilles(layout_six_modules(), affectation(
            (1, ['z1#3', 'z1#2', 'z1#1'])))[0]
        self.assertEqual(len(fleches(dans_l_ordre)), 1)
        self.assertEqual(fleches(a_l_envers)[0].split(),
                         list(reversed(fleches(dans_l_ordre)[0].split())))

    def test_la_fleche_du_plan_de_pose_est_foncee_et_la_legende_lisible(self):
        """ACAL1719 - sur le plan de pose aussi : la fleche est en encre
        foncee sur un lisere clair (jamais la teinte de la chaine) et la
        legende du sens est a 9 pt au moins (3,18 mm)."""
        svg = self.feuilles(layout_six_modules(), self.deux_chaines())[0]
        fleches_svg = re.findall(
            r'<g class="fleche-chaine".*?</g>', svg, flags=re.S)
        self.assertEqual(len(fleches_svg), 2)
        teintes = {re.search(r'fill="([^"]+)"', m).group(1)
                   for m in modules_dessines(svg)}
        for fleche in fleches_svg:
            self.assertEqual(re.findall(r'<polyline[^>]*stroke="([^"]+)"',
                                        fleche), ['#ffffff', '#111111'])
            for teinte in teintes:
                self.assertNotIn(teinte, fleche)
        corps = re.search(r'<text[^>]*font-size="([\d.]+)"[^>]*>[^<]*'
                          r'sens de num', svg)
        self.assertIsNotNone(corps)
        self.assertGreaterEqual(float(corps.group(1)), 3.18)

    def test_le_bout_seul_sur_son_pan_garde_son_signe(self):
        """ACAL1719 (revue) - le dernier module d'une chaine, seul sur son
        pan : pas de fleche, mais son « − » (et la legende du sens)."""
        from apps.calepinage.services.documents.plan_cablage import (
            LEGENDE_SENS)

        layout = layout_six_modules()
        zone_b = copy.deepcopy(layout['zones'][0])
        zone_b.update(id='z2', label='Pan B')
        zone_b['geometry']['panels'] = [{'cx': 1.0, 'cy': 1.0},
                                        {'cx': 3.5, 'cy': 1.0}]
        layout['zones'].append(zone_b)
        table = affectation((1, ['z1#1', 'z1#2', 'z1#3', 'z2#1']))
        feuille_a, feuille_b = self.feuilles(layout, table)
        self.assertEqual((feuille_a.count('>+</text>'),
                          feuille_a.count('>−</text>')), (1, 0))
        self.assertEqual(fleches(feuille_b), [])
        self.assertEqual((feuille_b.count('>+</text>'),
                          feuille_b.count('>−</text>')), (0, 1))
        self.assertIn('class="bout-chaine"', feuille_b)
        self.assertIn(LEGENDE_SENS, texte_de_svg(feuille_b))

    def test_un_module_non_affecte_reste_en_contour_gris_seul(self):
        table = affectation((1, ['z1#1', 'z1#2', 'z1#3', 'z1#4', 'z1#5']))
        svg = self.feuilles(layout_six_modules(), table)[0]
        neutres = [m for m in modules_dessines(svg) if 'fill="none"' in m]
        self.assertEqual(len(neutres), 1)
        self.assertEqual(svg.count('class="fleche-chaine"'), 1)

    def test_sans_chaine_les_modules_sont_neutres_et_la_mention_est_la(self):
        from apps.calepinage.services.planche import MENTION_NON_CHAINE

        svg = self.feuilles(layout_six_modules(), [])[0]
        self.assertEqual(len(modules_dessines(svg)), 6)
        self.assertTrue(all('fill="none"' in m
                            for m in modules_dessines(svg)))
        self.assertIn(MENTION_NON_CHAINE, svg)
        self.assertNotIn('>+</text>', svg)
        self.assertNotIn('class="fleche-chaine"', svg)
        self.assertNotIn('polarité', svg)

    def test_une_chaine_a_cheval_sur_deux_pans_a_une_fleche_par_pan(self):
        layout = layout_six_modules()
        zone_b = copy.deepcopy(layout['zones'][0])
        zone_b.update(id='z2', label='Pan B')
        zone_b['geometry']['panels'] = [{'cx': 1.0, 'cy': 1.0},
                                        {'cx': 3.5, 'cy': 1.0}]
        layout['zones'].append(zone_b)
        table = affectation((1, ['z1#1', 'z1#2', 'z2#1', 'z2#2']))
        feuille_a, feuille_b = self.feuilles(layout, table)
        for feuille in (feuille_a, feuille_b):
            self.assertEqual(len(fleches(feuille)), 1)
        # ACAL1719 — « + » sur le pan du premier module, « − » sur le dernier.
        self.assertEqual((feuille_a.count('>+</text>'),
                          feuille_a.count('>−</text>')), (1, 0))
        self.assertEqual((feuille_b.count('>+</text>'),
                          feuille_b.count('>−</text>')), (0, 1))
        self.assertIn('suite sur Pan B', feuille_a)
        self.assertIn('suite sur Pan Sud', feuille_b)

    def test_un_pan_sans_module_n_a_pas_de_feuille(self):
        layout = layout_six_modules()
        vide = copy.deepcopy(layout['zones'][0])
        vide.update(id='z2', label='Pan vide')
        vide['geometry']['panels'] = []
        layout['zones'].append(vide)
        self.assertEqual(len(self.feuilles(layout, self.deux_chaines())), 1)
        sans_module = copy.deepcopy(layout)
        sans_module['zones'][0]['geometry']['panels'] = []
        self.assertEqual(self.feuilles(sans_module, []), [])

    def test_aucun_montant_sur_la_feuille(self):
        svg = self.feuilles(layout_six_modules(), self.deux_chaines())[0]
        for interdit in ('prix', 'prix_achat', 'mad', 'montant'):
            self.assertNotIn(interdit, svg.lower())

    def test_le_pdf_ajoute_les_pages_a4_apres_les_feuilles_a3(self):
        from apps.calepinage.services.planche import html_de_planche
        from apps.calepinage.services.planche_pan import feuilles_de_pans

        calepinage = calepinage_de_pose()
        svg = plan_de_pose_svg(calepinage)
        with patch_materiel():
            style, pages = feuilles_de_pans(calepinage, moment=MOMENT)
        self.assertIn('@page pan{size:A4 landscape', style)
        self.assertEqual(pages.count('class="feuille-pan"'), 1)
        avant = html_de_planche(svg)
        apres = html_de_planche(svg, style, pages)
        self.assertNotIn('feuille-pan', avant)
        self.assertTrue(apres.index('</svg>') < apres.index('class="feuille-pan"'))
        self.assertEqual(apres.count('<svg'), avant.count('<svg') + 1)

    def test_acal590_feuilles_de_pans_pose_le_pied_a_empreinte(self):
        """ACAL590 C10 - la feuille porte le pied calcule par l'appelant reel."""
        from apps.calepinage.services.planche import pied_du_calepinage
        from apps.calepinage.services.planche_pan import feuilles_de_pans

        calepinage = calepinage_de_pose()
        with patch_materiel():
            _, pages = feuilles_de_pans(calepinage, moment=MOMENT)
            pied = pied_du_calepinage(calepinage, moment=MOMENT)
        self.assertIn(MOMENT.strftime('%d/%m/%Y'), pied)
        for ligne in pied.splitlines():
            self.assertIn(escape(ligne), pages)

    def test_acal590_rendre_plan_pose_pdf_place_la_page_a4_apres_les_a3(self):
        """ACAL590 - ``rendre_plan_pose_pdf`` livre au rendu le HTML avec la page A4 de pan apres les feuilles A3."""
        from apps.calepinage.services.planche import rendre_plan_pose_pdf

        with patch_materiel(), mock.patch(
                'core.pdf.render_pdf', return_value=b'%PDF') as rendu:
            rendre_plan_pose_pdf(calepinage_de_pose(), moment=MOMENT)
        page = rendu.call_args.kwargs['html']
        self.assertIn('class="feuille-pan"', page)
        self.assertIn('@page pan{size:A4 landscape', page)
        self.assertLess(page.index('</svg>'),
                        page.index('class="feuille-pan"'))

    def test_acal590_barre_d_echelle_et_nord_sur_la_feuille(self):
        """ACAL590 - la feuille A4 porte le nord et une barre d'echelle metrique."""
        svg = self.feuilles(layout_six_modules(), self.deux_chaines())[0]
        self.assertRegex(svg, r'<text [^>]*font-size="4"[^>]*>N</text>')
        self.assertRegex(svg, r'<text [^>]*>0</text><text [^>]*>\d+,\d{2} m'
                              r'</text></g>')

    def test_acal590_module_sans_emprise_figure_par_son_centre(self):
        """ACAL590 - un module sans emprise sourcee est figure par son centre (cercle), jamais un rectangle."""
        layout = layout_six_modules()
        del layout['panelWatt']
        svg = self.feuilles(layout, self.deux_chaines())[0]
        self.assertEqual(len(re.findall(r'<circle [^>]*r="1.4"', svg)), 6)
        self.assertEqual(modules_dessines(svg), [])

    def test_acal590_modules_dessines_dans_leur_sens_pose(self):
        """ACAL590 - portrait puis paysage inversent le rapport largeur/hauteur du module dessine."""
        def rapport(pose):
            layout = layout_six_modules()
            layout['zones'][0]['geometry']['panelOrientation'] = pose
            svg = self.feuilles(layout, self.deux_chaines())[0]
            points = re.search(r'points="([^"]+)"', modules_dessines(svg)[0])
            sommets = [tuple(map(float, p.split(',')))
                       for p in points.group(1).split()]
            xs, ys = [p[0] for p in sommets], [p[1] for p in sommets]
            return (max(xs) - min(xs)) / (max(ys) - min(ys))

        portrait, paysage = rapport('portrait'), rapport('landscape')
        self.assertLess(portrait, 1.0)
        self.assertGreater(paysage, 1.0)


class BandeauDansLaPageTest(SimpleTestCase):
    """T4-V1-006 — page 1 du plan de pose : le bandeau de droite était coupé
    par le bord de la feuille (« Onduleur Huawei … 5kW Monophas », « Chaîne 1 :
    152,4 V à vide maxi à froid (4,18 °C, météo type d »). Le PDF RÉEL est rendu
    et lu par PyMuPDF : chaque mot tient dans la page, chaque phrase est entière."""

    LIGNES = (
        'Onduleur Huawei Onduleur réseau Huawei 5kW Monophasé — emplacement '
        ': à définir sur site',
        'Chaîne 1 : 152,4 V à vide maxi à froid (4,18 °C, météo type du site)',
    )

    def test_chaque_mot_du_bandeau_tient_dans_la_page_et_les_phrases_sont_entieres(self):
        import fitz

        from core.pdf import render_pdf

        from apps.calepinage.services.planche import html_de_planche

        svg = svg_de_planche(geometrie_de_planche(LAYOUT), titre='Plan de pose',
                             bandeau=self.LIGNES, contenu=CONTENU_POSE)
        document = fitz.open(stream=render_pdf(html=html_de_planche(svg)),
                             filetype='pdf')
        page = document[0]
        mots = page.get_text('words')
        dehors = [m[4] for m in mots if m[2] > page.rect.width + 0.5]
        self.assertEqual(dehors, [])
        texte = ' '.join(m[4] for m in mots)
        for ligne in self.LIGNES:
            self.assertIn(ligne, texte)
        # La mention d'échelle, en bas : aucun trait du dessin (cote, toit) ne la
        # traverse.
        mention = page.search_for('Échelle du tracé')[0]
        mention.x1 = mention.x0 + 140 * 72 / 25.4  # la phrase entière (≈ 140 mm)
        traversants = [d['rect'] for d in page.get_drawings()
                       if d['rect'].width < page.rect.width - 1  # fond de page
                       and fitz.Rect(d['rect']).intersects(mention)]
        self.assertEqual(traversants, [])


class TitreDuBandeauRepliTest(SimpleTestCase):
    """ACAL1717 — un titre long (« Plan de pose — F2-DOCS-a Villa Essaouira 2
    pans ») se replie aux mots dans le bandeau : aucune ligne ne dépasse sa
    largeur et le titre se relit entier."""

    TITRE = 'Plan de pose — F2-DOCS-a Villa Essaouira 2 pans'

    def test_un_titre_long_est_replie_et_se_relit_entier(self):
        from apps.calepinage.services.planche import (
            CARACTERES_PAR_LIGNE_TITRE_BANDEAU,
        )

        svg = svg_de_planche(geometrie_de_planche(LAYOUT), titre=self.TITRE,
                             contenu=CONTENU_POSE)
        lignes = re.findall(
            r'<text[^>]*font-size="5" font-weight="bold"[^>]*>([^<]*)</text>', svg)
        self.assertGreater(len(lignes), 1)
        self.assertTrue(all(len(x) <= CARACTERES_PAR_LIGNE_TITRE_BANDEAU
                            for x in lignes), lignes)
        self.assertEqual(html.unescape(' '.join(lignes)), self.TITRE)


class LignesLonguesDuBandeauRepliTest(SimpleTestCase):
    """ACAL1717 — une consigne de société longue et la ligne « Pieds de
    châssis : … (source) » se replient aux mots dans le bandeau : aucune ligne
    ne dépasse sa largeur et chaque texte se relit entier."""

    CONSIGNE = ("Les chaînes DC restent sous tension dès qu'elles sont "
                "éclairées : couper l'AC avant le DC, puis consigner le "
                "sectionneur et vérifier l'absence de tension avant toute "
                "intervention sur les connecteurs.")
    PIEDS = ('Pieds de châssis : 68 (portée saisie 2,4 m — notice du système '
             'de fixation, tableau des portées admissibles, page 4)')

    def test_consigne_et_source_des_pieds_longues_sont_repliees_et_relues(self):
        from apps.calepinage.services.planche import (
            CARACTERES_PAR_LIGNE_BANDEAU,
        )

        svg = svg_de_planche(geometrie_de_planche(LAYOUT), titre='Plan',
                             contenu=CONTENU_POSE,
                             bandeau=(self.PIEDS, self.CONSIGNE))
        textes = [html.unescape(x) for x in re.findall(
            r'<text[^>]*>([^<]*)</text>', svg)]
        for texte in (self.PIEDS, self.CONSIGNE):
            morceaux = textwrap.wrap(texte, CARACTERES_PAR_LIGNE_BANDEAU,
                                     break_long_words=False)
            self.assertGreater(len(morceaux), 1)
            for morceau in morceaux:
                self.assertIn(morceau, textes)
                self.assertLessEqual(len(morceau), CARACTERES_PAR_LIGNE_BANDEAU)


def pan_de_10_sur_6(pose='portrait'):
    """ACAL591 - un pan rectangulaire de 10 x 6 m (repere local, metres),
    plein sud, a plat, module 1,7 x 1,1 m dont la pose est ``pose``."""
    return {'repere': 'z1', 'libelle': 'Pan Sud',
            'points': [(0.0, 0.0), (10.0, 0.0), (10.0, 6.0), (0.0, 6.0)],
            'module_m': (1.7, 1.1), 'azimut_deg': 180.0, 'pente_deg': 0.0,
            'orientation_modules': pose, 'orientations_par_module': {},
            'modules': []}


#: ACAL1065 - un point [lng, lat] AU CENTRE du pan z1 de LAYOUT, un autre loin.
DANS_LE_PAN = [-7.59995, 33.50005]
HORS_PAN = [-7.5, 33.6]


def layout_avec_reperes(*reperes):
    layout = layout_six_modules()
    layout['reperesChantier'] = [dict(r) for r in reperes]
    return layout


def ancre(rayon, point=None, texte='Ancrage nord'):
    return {'id': 'r1', 'type': 'ancre_antichute', 'texte': texte,
            'rayonM': rayon, 'point': point or DANS_LE_PAN}


class ReperesDeChantierSurLaFeuilleTest(SimpleTestCase):
    """ACAL1065 - les repères saisis, sur la feuille A4 de leur pan."""

    def feuilles(self, layout):
        from apps.calepinage.services.planche_pan import _svgs_de_pans

        return _svgs_de_pans(layout, affectation(
            (1, ['z1#1', 'z1#2', 'z1#3'])), pied='calepinage aaaaaaaaaaaa')

    def cercles(self, svg):
        return [float(r) for r in re.findall(
            r'<circle [^>]*r="([\d.]+)"[^>]*stroke-dasharray', svg)]

    def test_ancre_de_2_m_cercle_a_l_echelle_texte_et_legende(self):
        layout = layout_avec_reperes(ancre(2.0))
        svg = self.feuilles(layout)[0]
        rayons = self.cercles(svg)
        self.assertEqual(len(rayons), 1)
        # Même transformation que les modules : r(mm) / 2 m == mm par m.
        module = modules_dessines(svg)[0]
        abscisses = [float(p.split(',')[0]) for p in re.search(
            r'points="([^"]+)"', module).group(1).split()]
        etendue = max(abscisses) - min(abscisses)
        cotes = geometrie_de_planche(layout)['pans'][0]['module_m']
        self.assertTrue(any(abs(rayons[0] / 2.0 - etendue / m) < 0.01
                            for m in cotes), (rayons, etendue, cotes))
        texte = texte_de_svg(svg)
        self.assertIn('Ancrage nord', texte)
        self.assertIn("Repères saisis par l'équipe d'étude — rayon saisi, "
                      "non calculé", texte)
        self.assertIn('Triangle : ancre antichute', texte)

    def test_sans_rayon_saisi_aucun_cercle(self):
        svg = self.feuilles(layout_avec_reperes(ancre(None)))[0]
        self.assertEqual(self.cercles(svg), [])
        self.assertIn('Ancrage nord', texte_de_svg(svg))

    def test_hors_pan_liste_sur_la_derniere_feuille(self):
        svg = self.feuilles(layout_avec_reperes(
            ancre(2.0, HORS_PAN, 'Echelle'), ancre(None)))[-1]
        self.assertIn('Repère hors pan : Echelle', texte_de_svg(svg))
        self.assertEqual(len(self.cercles(svg)), 0)

    def test_sans_repere_la_feuille_est_celle_d_avant(self):
        sans = self.feuilles(layout_six_modules())
        vide = layout_six_modules()
        vide['reperesChantier'] = []
        self.assertEqual(self.feuilles(vide), sans)
        self.assertNotIn('Repères saisis', texte_de_svg(sans[0]))

    def test_un_repere_ne_change_pas_l_empreinte_du_document(self):
        from apps.calepinage.services.layout import empreinte_document

        seul = layout_six_modules()
        avec = layout_avec_reperes(ancre(2.0))
        avec.pop('reperesChantier')
        self.assertEqual(empreinte_document(seul), empreinte_document(avec))


def modules_aux_marges(pan, centres):
    from apps.calepinage.services.planche import coins_du_module

    pan['modules'] = list(centres)
    return [{'centre': c, 'coins': coins_du_module(pan, c)}
            for c in centres]


#: Marges voulues N 0,50 / S 0,60 / E 0,40 / O 0,30 pour un module PORTRAIT
#: (1,1 le long de la rangee, 1,7 dans la pente) : 4 modules aux quatre coins.
CENTRES_AUX_MARGES = [(0.85, 1.45), (9.05, 1.45), (0.85, 4.65), (9.05, 4.65)]


class DistancesAuxRivesTest(SimpleTestCase):
    """ACAL591 - les quatre distances du champ aux rives, MESUREES."""

    def mesures(self, pan, modules):
        from apps.calepinage.services.planche_pan import _distances_aux_rives

        return _distances_aux_rives(pan, modules)

    def test_quatre_cotes_egales_aux_marges_d_un_module_portrait(self):
        pan = pan_de_10_sur_6('portrait')
        distances, motif = self.mesures(
            pan, modules_aux_marges(pan, CENTRES_AUX_MARGES))
        self.assertEqual(motif, '')
        for cote, marge in (('N', 0.50), ('S', 0.60), ('E', 0.40),
                            ('O', 0.30)):
            self.assertAlmostEqual(distances[cote]['distance'], marge,
                                   places=6, msg=cote)

    def test_un_module_paysage_a_les_memes_centres_autres_marges(self):
        # Meme centres, pose paysage (1,7 le long de la rangee, 1,1 dans la
        # pente) : les marges se mesurent sur le rectangle ROTATIF, pas sur
        # un rectangle suppose portrait.
        pan = pan_de_10_sur_6('landscape')
        distances, _ = self.mesures(
            pan, modules_aux_marges(pan, CENTRES_AUX_MARGES))
        self.assertAlmostEqual(distances['O']['distance'], 0.85 - 0.85,
                               places=6)
        self.assertAlmostEqual(distances['S']['distance'], 1.45 - 0.55,
                               places=6)

    def test_une_marge_est_la_plus_petite_distance_parallele_a_l_axe(self):
        pan = pan_de_10_sur_6('portrait')
        centres = CENTRES_AUX_MARGES + [(5.0, 4.15)]
        distances, _ = self.mesures(pan, modules_aux_marges(pan, centres))
        # Le module central monte a y = 5,0 : il serre le nord a 1,0 ; la
        # marge nord reste la plus petite des distances, 0,50.
        self.assertAlmostEqual(distances['N']['distance'], 0.50, places=6)

    def test_champ_au_contact_des_rives_ouest_et_nord(self):
        """ACAL1712 — deux modules portrait (1,1 × 1,7) posés x 0..2,2, y 4,3..6,0 :
        le champ TOUCHE l'ouest et le nord (0,00), l'est est à 10 − 2,2 = 7,80 et le
        sud à 4,30 (mutant : compter la rive de départ, t ≈ 0 ⇒ E = S = 0)."""
        pan = pan_de_10_sur_6('portrait')
        distances, _ = self.mesures(
            pan, modules_aux_marges(pan, [(0.55, 5.15), (1.65, 5.15)]))
        for cote, attendu in (('N', 0.0), ('O', 0.0), ('E', 7.8), ('S', 4.3)):
            self.assertAlmostEqual(distances[cote]['distance'], attendu,
                                   places=6, msg=cote)
            # Jamais « −0,00 » : une distance nulle est un zéro positif.
            self.assertEqual(math.copysign(1.0, distances[cote]['distance']), 1.0)

    def test_g1_en_pleine_rive_le_reliquat_de_la_trame_est_mesure(self):
        """G1 — 5 × 6 modules paysage (2,384 × 1,303) collés au nord et à l'ouest d'un pan de 12,003 × 9,018 dont
        les rives sont droites à 1e-8 m près : le sud garde 0,95 m, il se lit 0,95 (jamais 0,00 par la rive ouest,
        quasi parallèle à la mesure), y compris quand cette rive est biaisée d'un degré."""
        centres = [(-4.809640645 + 2.404 * i, 3.857504611 - 1.353 * j) for i in range(5) for j in range(6)]
        for biais in (0.0, 0.16):
            pan = dict(pan_de_10_sur_6('landscape'), module_m=(2.384, 1.303), points=[
                (-6.001640645, 4.509004611), (6.001640617, 4.509004580), (6.001640617, -4.509004596),
                (-6.001640590 - biais, -4.509004596)])
            distances, _ = self.mesures(pan, modules_aux_marges(pan, centres))
            for cote, attendu in (('N', 0.0), ('S', 0.950009), ('E', 0.003281)):
                self.assertAlmostEqual(distances[cote]['distance'], attendu, places=4, msg=(cote, biais))
            self.assertAlmostEqual(distances['O']['distance'], 0.0, places=4, msg=biais)

    def test_orientation_non_enregistree_aucune_distance_et_motif_nomme(self):
        pan = pan_de_10_sur_6('portrait')
        modules = modules_aux_marges(pan, CENTRES_AUX_MARGES)
        modules[0]['coins'] = None
        distances, motif = self.mesures(pan, modules)
        self.assertEqual(distances, {})
        self.assertIn('orientation du module non enregistrée : distances '
                      'non calculées', motif)


class CotesDesZonesInterditesTest(SimpleTestCase):
    """ACAL591 - une cote d'emprise par zone interdite qui recoupe le pan."""

    def cotes(self, zone_points, coins=True):
        from apps.calepinage.services.planche_pan import _cotes_des_zones

        pan = pan_de_10_sur_6('portrait')
        modules = modules_aux_marges(pan, CENTRES_AUX_MARGES)
        if not coins:
            modules[0]['coins'] = None
        zone = {'repere': 'ZONE-1', 'libelle': 'Cheminee', 'nature': '',
                'points': zone_points}
        return _cotes_des_zones(pan, modules, [zone])

    def test_emprise_et_distance_au_module_le_plus_proche(self):
        # x 4..6, y 1..2 : emprise 2 x 1 ; les modules du bas se tiennent a
        # x 0,3..1,4 et 8,5..9,6 : le plus proche est a droite, 8,5 - 6 =
        # 2,5 m, les ordonnees se chevauchant.
        (cote,) = self.cotes([(4.0, 1.0), (6.0, 1.0), (6.0, 2.0),
                              (4.0, 2.0)])
        self.assertAlmostEqual(cote['largeur_m'], 2.0, places=6)
        self.assertAlmostEqual(cote['hauteur_m'], 1.0, places=6)
        self.assertFalse(cote['recouvre'])
        self.assertAlmostEqual(cote['distance_m'], 2.5, places=6)

    def test_une_zone_qui_recouvre_un_module_le_dit(self):
        (cote,) = self.cotes([(0.5, 1.0), (2.0, 1.0), (2.0, 2.0),
                              (0.5, 2.0)])
        self.assertTrue(cote['recouvre'])
        self.assertIsNone(cote['distance_m'])

    def test_une_zone_hors_du_pan_n_a_pas_de_cote(self):
        self.assertEqual(self.cotes([(20.0, 1.0), (22.0, 1.0), (22.0, 2.0),
                                     (20.0, 2.0)]), [])

    def test_sans_emprise_de_module_pas_de_distance_ni_de_recouvrement(self):
        (cote,) = self.cotes([(4.0, 1.0), (6.0, 1.0), (6.0, 2.0),
                              (4.0, 2.0)], coins=False)
        self.assertAlmostEqual(cote['largeur_m'], 2.0, places=6)
        self.assertIsNone(cote['distance_m'])
        self.assertFalse(cote['recouvre'])


class FeuilleCoteeTest(SimpleTestCase):
    """ACAL591 - les cotes et la mention sont imprimees sur la feuille."""

    def test_quatre_cotes_nommees_et_mention_de_projection(self):
        from apps.calepinage.services.planche_pan import _feuille_de_pan

        pan = pan_de_10_sur_6('portrait')
        modules = [dict(m, pan='z1', chaine=None, couleur=None, rang=None,
                        module='z1#%d' % (i + 1))
                   for i, m in enumerate(
                       modules_aux_marges(pan, CENTRES_AUX_MARGES))]
        zone = {'repere': 'ZONE-1', 'libelle': 'Cheminee', 'nature': '',
                'points': [(4.0, 1.0), (6.0, 1.0), (6.0, 2.0), (4.0, 2.0)]}
        svg = _feuille_de_pan(pan, modules, [], [pan], '', [zone])
        for cote, nom, valeur in (('N', 'Nord', '0,50 m'), ('S', 'Sud', '0,60 m'),
                                  ('E', 'Est', '0,40 m'), ('O', 'Ouest', '0,30 m')):
            self.assertIn('data-cote="%s"' % cote, svg)
            # Lot 69 D6 : la valeur est dessinée si une place existe, et toujours lue dans la légende des mesures.
            self.assertIn('%s : %s' % (nom, valeur), texte_de_svg(svg))
        self.assertIn('Distances mesurées en plan, projection horizontale '
                      'du pan', texte_de_svg(svg))
        # P97-03 (6c4b070e8b) : la zone est mesurée, son nom d'atelier tu.
        self.assertNotIn('Cheminee', svg)
        self.assertIn('Zone laissée libre : 2,00 m × 1,00 m', texte_de_svg(svg))

    def test_champ_au_contact_quatre_lettres_distinctes_dans_la_feuille(self):
        """ACAL1712 — champ au contact des rives ouest et nord : quatre cotes
        justes, aucune « −0,00 », chaque lettre sur son propre bord et dans la
        feuille (jamais empilées au même point, jamais x < 0)."""
        from apps.calepinage.services.planche_pan import _feuille_de_pan

        pan = pan_de_10_sur_6('portrait')
        modules = [dict(m, pan='z1', chaine=None, couleur=None, rang=None,
                        module='z1#%d' % (i + 1))
                   for i, m in enumerate(
                       modules_aux_marges(pan, [(0.55, 5.15), (1.65, 5.15)]))]
        svg = _feuille_de_pan(pan, modules, [], [pan], '', [])
        texte = texte_de_svg(svg)
        for ligne in ('Nord : 0,00 m', 'Ouest : 0,00 m', 'Est : 7,80 m', 'Sud : 4,30 m'):
            self.assertIn(ligne, texte)
        self.assertNotIn('−0,00', texte)
        self.assertNotIn('-0,00', texte)
        # ACAL2172 — la légende est en toutes lettres, la lettre seule reste sur le dessin.
        for ancien in ('N : 0,00 m', 'O : 0,00 m', 'E : 7,80 m', 'S : 4,30 m'):
            self.assertNotIn('>%s<' % ancien, svg)
        lettres = dict(
            (cote, (float(x), float(y))) for cote, x, y in re.findall(
                r'<g data-cote="(\w)">.*?<text x="([-\d.]+)" y="([-\d.]+)" '
                r'font-size="3.2" font-weight="bold"', svg))
        self.assertEqual(sorted(lettres), ['E', 'N', 'O', 'S'])
        self.assertEqual(sorted(re.findall(
            r'<g data-cote="(\w)">.*?font-size="3.2" font-weight="bold" fill="[^"]*">([^<]*)</text>', svg)),
            [('E', 'E'), ('N', 'N'), ('O', 'O'), ('S', 'S')])
        self.assertEqual(len(set(lettres.values())), 4, lettres)
        for cote, (x, y) in lettres.items():
            self.assertGreaterEqual(x, 0.0, cote)
            self.assertGreaterEqual(y, 0.0, cote)

    def feuille(self, zone_points=None, sans_coins=False):
        from apps.calepinage.services.planche_pan import _feuille_de_pan

        pan = pan_de_10_sur_6('portrait')
        modules = [dict(m, pan='z1', chaine=None, couleur=None, rang=None,
                        module='z1#%d' % (i + 1))
                   for i, m in enumerate(
                       modules_aux_marges(pan, CENTRES_AUX_MARGES))]
        if sans_coins:
            modules[0]['coins'] = None
        zones = [] if zone_points is None else [
            {'repere': 'ZONE-1', 'libelle': 'Cheminee', 'nature': '',
             'points': zone_points}]
        return _feuille_de_pan(pan, modules, [], [pan], '', zones)

    def test_acal591_la_feuille_dit_la_distance_de_la_zone_au_module(self):
        """ACAL591 - la feuille imprime « a 2,50 m du module le plus proche » pour la zone interdite."""
        svg = self.feuille([(4.0, 1.0), (6.0, 1.0), (6.0, 2.0), (4.0, 2.0)])
        self.assertIn('à 2,50 m du module le plus proche', texte_de_svg(svg))

    def test_acal591_svgs_de_pans_transmet_les_zones_du_document(self):
        """ACAL591 C4 - une zone du document arrive cotee sur la feuille par ``_svgs_de_pans``."""
        from apps.calepinage.services.planche_pan import _svgs_de_pans

        layout = layout_six_modules()
        layout['exclusionZones'] = [{
            'id': 'ex-1', 'label': 'Edicule',
            'vertices': [[-7.59995, 33.50005], [-7.59992, 33.50005],
                         [-7.59992, 33.50007], [-7.59995, 33.50007]]}]
        texte = texte_de_svg(_svgs_de_pans(layout, [])[0])
        self.assertRegex(texte, r'Zone laissée libre : \d+,\d{2} m × '
                                r'\d+,\d{2} m — à \d+,\d{2} m du module')

    def test_acal591_la_feuille_dit_qu_une_zone_recouvre_un_module(self):
        """ACAL591 - la feuille imprime « recouvre un module » pour une zone sur un module."""
        svg = self.feuille([(0.5, 1.0), (2.0, 1.0), (2.0, 2.0), (0.5, 2.0)])
        self.assertIn('recouvre un module', texte_de_svg(svg))

    def test_acal591_sans_emprise_la_feuille_le_dit_et_n_a_aucune_cote(self):
        """ACAL591 - un module sans coins : aucune distance imprimee, et la feuille nomme le motif."""
        svg = self.feuille(sans_coins=True)
        self.assertIn('orientation du module non enregistrée : distances '
                      'non calculées', texte_de_svg(svg))
        self.assertNotIn('data-cote=', svg)


def boites_de_textes(svg):
    """ACAL1935 — la boîte (x0, y0, x1, y1, texte) de chaque ``<text>`` du SVG : largeur ≈ 0,6 × le corps
    par caractère (DejaVu Sans, comme les autres gardes de ce module), hauteur = le corps ; un texte
    tourné de −90° (cote verticale) échange les deux dimensions."""
    boites = []
    for m in re.finditer(r'<text ([^>]*)>([^<]*)</text>', svg):
        attrs = dict(re.findall(r'([\w-]+)="([^"]*)"', m.group(1)))
        corps = float(attrs.get('font-size', 3.2))
        x, y = float(attrs['x']), float(attrs['y'])
        texte = html.unescape(m.group(2))
        largeur, hauteur = 0.6 * corps * len(texte), corps
        ancre = attrs.get('text-anchor', 'start')
        debut = {'start': 0.0, 'middle': -largeur / 2.0, 'end': -largeur}[ancre]
        if 'rotate(-90' in attrs.get('transform', ''):
            boites.append((x - hauteur, y - debut - largeur, x, y - debut, texte))
        else:
            boites.append((x + debut, y - hauteur, x + debut + largeur, y, texte))
    return boites


class CotesDeRiveSansChevauchementTest(SimpleTestCase):
    """ACAL1935 — sur la page d'un pan, ni une cote de rive ni sa lettre N/E/S/O n'en recoupe une autre, et
    aucun texte ne sort de la feuille (x ≥ 0) : « 0,00 m » tourné coupé à x = −1,8, « 0,82 m » sur le E."""

    def feuille(self, centres, pose='portrait'):
        from apps.calepinage.services.planche_pan import _feuille_de_pan

        pan = pan_de_10_sur_6(pose)
        modules = [dict(m, pan='z1', chaine=None, couleur=None, rang=None, module='z1#%d' % (i + 1))
                   for i, m in enumerate(modules_aux_marges(pan, centres))]
        return _feuille_de_pan(pan, modules, [], [pan], '', [])

    def verifier(self, svg):
        groupes = re.findall(r'<g data-cote="\w">.*?</g>', svg)
        boites = [b for g in groupes for b in boites_de_textes(g)]
        # Lot 69 D6 : quatre lettres toujours ; une valeur sans place est reportée dans la légende des mesures.
        self.assertEqual(len([b for b in boites if len(b[4]) == 1]), 4)
        self.assertGreaterEqual(len(boites), 4)
        for x0, y0, x1, y1, texte in boites_de_textes(svg):
            self.assertGreaterEqual(x0, 0.0, texte)
            self.assertGreaterEqual(y0, 0.0, texte)
        for i, a in enumerate(boites):
            for b in boites[i + 1:]:
                recoupe = a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]
                self.assertFalse(recoupe, (a, b))

    def test_champ_au_contact_des_rives(self):
        self.verifier(self.feuille([(0.55, 5.15), (1.65, 5.15)]))

    def test_champ_aux_marges_ordinaires(self):
        self.verifier(self.feuille(CENTRES_AUX_MARGES))

    def test_acal1935_cote_verticale_au_cadre_gauche_reste_dans_la_feuille(self):
        """ACAL1935 — une cote verticale posée au bord gauche de la feuille garde son texte en x ≥ 0."""
        from apps.calepinage.services.planche import _cote_verticale

        trace = _cote_verticale(0.0, 1.0, 0.0, lambda p: (10.0 + p[0], 30.0 + p[1]))
        boites = boites_de_textes(trace)
        self.assertEqual(len(boites), 1)
        self.assertGreaterEqual(min(b[0] for b in boites), 0.0)

    def test_acal1935_zone_contre_la_rive_ouest_aucun_texte_hors_de_la_feuille(self):
        """ACAL1935 — par la feuille réelle : un pan large (14,8 × 6,5 m) dont une zone interdite longe la rive
        ouest met la cote d'emprise de la zone au bord gauche ; son texte tourné reste dans la feuille (x ≥ 0)."""
        from apps.calepinage.services.planche_pan import _feuille_de_pan

        pan = dict(pan_de_10_sur_6('portrait'),
                   points=[(0.0, 0.0), (14.8, 0.0), (14.8, 6.5), (0.0, 6.5)])
        modules = [dict(m, pan='z1', chaine=None, couleur=None, rang=None, module='z1#%d' % (i + 1))
                   for i, m in enumerate(modules_aux_marges(pan, [(7.0, 3.0), (9.0, 3.0)]))]
        zone = {'repere': 'Z1', 'libelle': 'Acrotère', 'nature': '',
                'points': [(0.0, 0.0), (1.5, 0.0), (1.5, 6.5), (0.0, 6.5)]}
        svg = _feuille_de_pan(pan, modules, [], [pan], '', [zone])
        self.assertIn('6,50 m', texte_de_svg(svg))
        for x0, y0, _x1, _y1, texte in boites_de_textes(svg):
            self.assertGreaterEqual(x0, 0.0, texte)
            self.assertGreaterEqual(y0, 0.0, texte)

    def test_aucune_cote_ni_lettre_sur_la_legende_ou_la_rose(self):
        """Lot 11 — un champ collé à l'est du dessin : la lettre E de la cote
        ne passe pas dans la colonne de légende (x ≥ 214) où elle recouvrait
        « S : 1,67 m » ; aucune cote ni lettre N/E/S/O ne recoupe un texte
        hors du dessin (légende, rose des vents, pied)."""
        svg = self.feuille([(4.56, 2.22), (1.15, 4.74), (9.13, 4.97)], 'landscape')
        cotes = [b for g in re.findall(r'<g data-cote="\w">.*?</g>', svg)
                 for b in boites_de_textes(g)]
        for a in cotes:
            for b in boites_de_textes(svg):
                if b in cotes or b[4].isdigit():
                    continue
                self.assertFalse(a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3], (a, b))

    def test_forme_reelle_ecarts_0_0_011_179_aucune_cote_n_en_recoupe_une_autre_ni_une_rive(self):
        """ACAL1935 — écarts nord 0, ouest 0, est 0,11 m, sud 1,79 m : les valeurs de cote ne se recoupent pas
        aux coins et aucun trait de rive ne traverse la boîte d'une valeur."""
        svg = self.feuille([(0.55, 0.85), (9.34, 3.36)])
        groupes = re.findall(r'<g data-cote="\w">.*?</g>', svg)
        boites = [b for g in groupes for b in boites_de_textes(g)]
        self.assertEqual(len([b for b in boites if len(b[4]) == 1]), 4)  # lot 69 D6 : les valeurs sans place : légende
        for i, a in enumerate(boites):
            for b in boites[i + 1:]:
                self.assertFalse(a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3], (a, b))
        points = [tuple(float(v) for v in p.split(',')) for p in
                  re.search(r'<polygon points="([^"]*)"', svg).group(1).split()]
        rives = list(zip(points, points[1:] + points[:1]))
        for x0, y0, x1, y1, texte in boites:
            if not texte.endswith(' m'):
                continue
            for (ax, ay), (bx, by) in rives:
                if ax == bx:
                    traverse = x0 < ax < x1 and min(ay, by) < y1 and y0 < max(ay, by)
                else:
                    traverse = y0 < ay < y1 and min(ax, bx) < x1 and x0 < max(ax, bx)
                self.assertFalse(traverse, ((x0, y0, x1, y1, texte), (ax, ay), (bx, by)))

    def feuille_cotee(self, points, centres, zones=(), chaines=False):
        """Un pan de contour ``points`` (m), modules portrait aux ``centres``, une chaîne par les modules si
        ``chaines``, et les zones interdites ``zones``."""
        from apps.calepinage.services.planche_pan import _feuille_de_pan

        pan = dict(pan_de_10_sur_6('portrait'), points=points)
        modules = [dict(m, pan='z1', chaine=1 if chaines else None, couleur='#2e9e5b' if chaines else None,
                        rang=None, module='z1#%d' % (i + 1))
                   for i, m in enumerate(modules_aux_marges(pan, centres))]
        entrees = [{'chaine': 1, 'modules': len(modules)}] if chaines else []
        return _feuille_de_pan(pan, modules, entrees, [pan], '', list(zones))

    def test_acal1935_pan_etroit_cote_courte_hors_des_modules_et_de_la_fleche(self):
        """ACAL1935 (revue) — pan étroit, marge est 0,12 m : « 0,12 m » se posait en travers du module 1 et la
        flèche de chaîne, dessinée après, passait sur son « 0 » (on lisait « ,12 m »). Aucune valeur ni lettre
        de cote de rive ne recoupe un module ni le liseré d'une flèche ; tout reste dans la feuille."""
        svg = self.feuille_cotee([(0.0, 0.0), (1.22, 0.0), (1.22, 6.0), (0.0, 6.0)],
                                 [(0.55, 0.95), (0.55, 2.65), (0.55, 4.35)], chaines=True)
        self.assertIn('>0,12 m</text>', svg)
        cotes = [b for g in re.findall(r'<g data-cote="\w">.*?</g>', svg) for b in boites_de_textes(g)]
        self.assertEqual(len(cotes), 8)
        modules = []
        for polygone in modules_dessines(svg):
            points = [tuple(float(v) for v in p.split(',')) for p in
                      re.search(r'points="([^"]+)"', polygone).group(1).split()]
            modules.append((min(p[0] for p in points), min(p[1] for p in points),
                            max(p[0] for p in points), max(p[1] for p in points)))
        traits = [tuple(tuple(float(v) for v in p.split(',')) for p in trace.split()) for trace in fleches(svg)]
        self.assertEqual(len(modules), 3)
        self.assertEqual(len(traits), 1)
        for x0, y0, x1, y1, texte in cotes:
            self.assertGreaterEqual(x0, 0.0, texte)
            for m in modules:
                self.assertFalse(x0 < m[2] and m[0] < x1 and y0 < m[3] and m[1] < y1, (texte, (x0, y0, x1, y1), m))
            for trace in traits:
                for a, b in zip(trace, trace[1:]):
                    self.assertFalse(le_trait_croise_la_boite(a, b, (x0, y0, x1, y1), 1.2), (texte, a, b))

    def test_acal1935_lettre_s_hors_de_la_cote_d_une_zone_collee_aux_rives(self):
        """ACAL1935 (revue) — modules collés au nord, zones interdites collées aux rives ouest et est : la lettre
        « S » recoupait le « m » de la cote de zone « 1,49 m ». Aucune valeur ni lettre de cote de rive ne
        recoupe un autre texte de la feuille (cote de zone, numéro, légende)."""
        zones = [{'repere': 'Z%d' % k, 'libelle': 'Acrotère', 'nature': '',
                  'points': [(x, 0.0), (x + 1.49, 0.0), (x + 1.49, 6.46), (x, 6.46)]}
                 for k, x in ((1, 0.0), (2, 13.31))]
        svg = self.feuille_cotee([(0.0, 0.0), (14.8, 0.0), (14.8, 6.46), (0.0, 6.46)],
                                 [(0.63, 5.61), (1.75, 5.61), (13.05, 5.61), (14.17, 5.61)], zones)
        self.assertEqual(svg.count('>1,49 m</text>'), 2)
        cotes = [b for g in re.findall(r'<g data-cote="\w">.*?</g>', svg) for b in boites_de_textes(g)]
        self.assertEqual(len(cotes), 8)
        for a in cotes:
            self.assertGreaterEqual(a[0], 0.0, a[4])
            for b in boites_de_textes(svg):
                if b not in cotes:
                    self.assertFalse(a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3], (a, b))

    def test_acal1935_valeur_hors_du_trait_d_une_autre_cote_pan_rive_zero_grille(self):
        """ACAL1935 (revue L66) — pan « Rive zero grille » (données de revue, repère local) : quatre modules
        collés au nord, zones contre les rives ouest et est ; la valeur « 0,08 m » se posait EN TRAVERS du trait
        vertical de la cote « 4,07 m » (lisible mais barrée). Aucune valeur de cote ne recoupe le trait d'une
        AUTRE cote (de rive ou de zone), ni une autre valeur."""
        from apps.calepinage.services.planche_pan import _feuille_de_pan

        largeur, hauteur, y, zone = 14.759602944451279, 6.456530466319119, 5.265530466319118, 1.4852430635526543
        pan = {'repere': 'z1', 'libelle': 'Rive zero grille', 'module_m': (2.384, 1.303), 'azimut_deg': 180.0,
               'pente_deg': 0.0, 'orientation_modules': 'portrait', 'orientations_par_module': {}, 'modules': [],
               'points': [(0.0, 0.0), (largeur, 0.0), (largeur, hauteur), (0.0, hauteur)]}
        modules = [dict(m, pan='z1', chaine=None, couleur=None, rang=None, module='z1#%d' % (i + 1))
                   for i, m in enumerate(modules_aux_marges(
                       pan, [(0.572, y), (1.772, y), (14.18761146966923, y), (12.98761146966923, y)]))]
        zones = [{'repere': 'zx-%d' % k, 'libelle': '', 'nature': '',
                  'points': [(x, 0.0), (x + zone, 0.0), (x + zone, hauteur), (x, hauteur)]}
                 for k, x in ((1, 0.0), (2, largeur - zone))]
        svg = _feuille_de_pan(pan, modules, [], [pan], '', zones)
        self.assertIn('>4,07 m</text>', svg)
        self.assertIn(svg.count('>0,08 m</text>'), (1, 2))  # lot 69 D6 : une valeur sans place va dans la légende
        self.verifier_valeurs_hors_des_traits(svg)

    def test_acal1935_valeur_deplacee_jamais_en_travers_d_une_rive_pan_etroit(self):
        """ACAL1935 (revue L66) — pan étroit « P3B2-Est » (données de revue, repère local, 1,42 × 10,60 m, modules
        paysage) : la valeur « 0,00 m » barrée par le trait de la cote sud ne passe pas, pour l'éviter, en travers de
        la rive ouest du pan."""
        from apps.calepinage.services.planche_pan import _feuille_de_pan

        largeur, hauteur = 1.4229991780673323, 10.599999999329622
        pan = {'repere': 'z1', 'libelle': 'P3B2-Est', 'module_m': (2.384, 1.303), 'azimut_deg': 90.0,
               'pente_deg': 0.0, 'orientation_modules': 'landscape', 'orientations_par_module': {}, 'modules': [],
               'points': [(0.0, 0.0), (largeur, 0.0), (largeur, hauteur), (0.0, hauteur)]}
        centres = [(0.6515157966288712, y + 0.099999999664812) for y in (1.6, 4.0, 6.4, 8.8)]
        modules = [dict(m, pan='z1', chaine=None, couleur=None, rang=None, module='z1#%d' % (i + 1))
                   for i, m in enumerate(modules_aux_marges(pan, centres))]
        svg = _feuille_de_pan(pan, modules, [], [pan], '', [])
        self.assertIn('>0,00 m</text>', svg)
        self.verifier_valeurs_hors_des_traits(svg)

    def verifier_valeurs_hors_des_traits(self, svg):
        """Aucune valeur de cote de rive ne recoupe le trait d'une AUTRE cote (de rive ou de zone), une rive du pan,
        le contour (tirets orange) d'une zone interdite, un module, ni une autre valeur."""
        groupes = re.findall(r'<g data-cote="\w">.*?</g>', svg)
        self.assertEqual(len(groupes), 4)
        motif = r'<line x1="([^"]*)" y1="([^"]*)" x2="([^"]*)" y2="([^"]*)"'
        lignes = [((float(a), float(b)), (float(c), float(d))) for a, b, c, d in re.findall(motif, svg)]
        points = [tuple(float(v) for v in p.split(',')) for p in
                  re.search(r'<polygon points="([^"]*)"', svg).group(1).split()]
        rives = list(zip(points, points[1:] + points[:1]))
        for contour in re.findall(r'<polygon points="([^"]*)" fill="none" stroke="#ef6c00"', svg):
            coins = [tuple(float(v) for v in p.split(',')) for p in contour.split()]
            rives += list(zip(coins, coins[1:] + coins[:1]))
        modules = []
        for polygone in modules_dessines(svg):
            coins = [tuple(float(v) for v in p.split(',')) for p in
                     re.search(r'points="([^"]+)"', polygone).group(1).split()]
            modules.append((min(p[0] for p in coins), min(p[1] for p in coins),
                            max(p[0] for p in coins), max(p[1] for p in coins)))
        self.assertTrue(modules)
        valeurs = []
        for groupe in groupes:
            propres = [((float(a), float(b)), (float(c), float(d))) for a, b, c, d in re.findall(motif, groupe)]
            for boite in boites_de_textes(groupe):
                if not boite[4].endswith(' m'):
                    continue
                valeurs.append(boite)
                for a, b in [ligne for ligne in lignes if ligne not in propres] + rives:
                    self.assertFalse(le_trait_croise_la_boite(a, b, boite[:4], 0.0), (boite, a, b))
                for m in modules:
                    self.assertFalse(boite[0] < m[2] and m[0] < boite[2] and boite[1] < m[3] and m[1] < boite[3],
                                     (boite, m))
        self.assertGreaterEqual(len(valeurs), 3)  # lot 69 D6 : une valeur sans place est lue dans la légende
        for i, a in enumerate(valeurs):
            for b in valeurs[i + 1:]:
                self.assertFalse(a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3], (a, b))

    def pan_plein(self, rng, azimut=180.0):
        """Lot 69 — un pan de taille tirée dont les modules (grille) touchent les rives : ``(svg, modules)``."""
        pose = rng.choice(['portrait', 'landscape'])
        demi = (0.55, 0.85) if pose == 'portrait' else (0.85, 0.55)
        largeur, hauteur = round(rng.uniform(1.3, 16), 2), round(rng.uniform(3, 12), 2)
        colonnes = min(max(1, int(largeur // (2 * demi[0]))), rng.randint(1, 6))
        rangees = min(max(1, int(hauteur // (2 * demi[1]))), rng.randint(1, 5))
        ox = rng.choice([0, 0, largeur - colonnes * 2 * demi[0]])
        oy = rng.choice([0, 0, hauteur - rangees * 2 * demi[1]])
        return self.pan_grille(pose, largeur, hauteur, colonnes, rangees, ox, oy, azimut)

    def pan_grille(self, pose, largeur, hauteur, colonnes, rangees, ox, oy, azimut):
        """ACAL2162 — le pan rectangulaire et sa grille de modules donnés, sans tirage : ``(svg, modules)``."""
        from apps.calepinage.services.planche_pan import _feuille_de_pan

        demi = (0.55, 0.85) if pose == 'portrait' else (0.85, 0.55)
        pan = dict(pan_de_10_sur_6(pose), azimut_deg=azimut,
                   points=[(0, 0), (largeur, 0), (largeur, hauteur), (0, hauteur)])
        centres = [(round(ox + demi[0] * (2 * i + 1), 3), round(oy + demi[1] * (2 * j + 1), 3))
                   for i in range(colonnes) for j in range(rangees)]
        modules = [dict(m, pan='z1', chaine=None, couleur=None, rang=None, module='z1#%d' % (i + 1))
                   for i, m in enumerate(modules_aux_marges(pan, centres))]
        return _feuille_de_pan(pan, modules, [], [pan], '', []), len(modules)

    def problemes_de_cotes(self, svg):
        """Lot 69 — les (genre, texte) de cote (valeur ou lettre) qui recoupent un module, un trait (rive, autre cote),
        un autre texte, qui sortent de la feuille ou entrent dans la colonne de la légende. Boîtes mesurées."""
        from apps.calepinage.services.planche_pan import COLONNE_X_MM, FORMAT_A4_MM

        motif = r'<line x1="([^"]*)" y1="([^"]*)" x2="([^"]*)" y2="([^"]*)"'
        lignes = [((float(a), float(b)), (float(c), float(d))) for a, b, c, d in re.findall(motif, svg)]
        points = [tuple(float(v) for v in p.split(',')) for p in
                  re.search(r'<polygon points="([^"]*)"', svg).group(1).split()]
        rives = list(zip(points, points[1:] + points[:1]))
        modules = []
        for polygone in modules_dessines(svg):
            coins = [tuple(float(v) for v in p.split(',')) for p in
                     re.search(r'points="([^"]+)"', polygone).group(1).split()]
            modules.append((min(p[0] for p in coins), min(p[1] for p in coins),
                            max(p[0] for p in coins), max(p[1] for p in coins)))
        problemes, toutes = [], []
        for groupe in re.findall(r'<g data-cote="\w">.*?</g>', svg):
            propres = [((float(a), float(b)), (float(c), float(d))) for a, b, c, d in re.findall(motif, groupe)]
            for boite in boites_de_textes(groupe):
                toutes.append(boite)
                if boite[0] < 0 or boite[1] < 0 or boite[3] > FORMAT_A4_MM[1]:
                    problemes.append(('hors de la feuille', boite[4]))
                if boite[2] > COLONNE_X_MM:
                    problemes.append(('dans la colonne de la légende', boite[4]))
                if any(boite[0] < m[2] and m[0] < boite[2] and boite[1] < m[3] and m[1] < boite[3] for m in modules):
                    problemes.append(('sur un module', boite[4]))
                if any(le_trait_croise_la_boite(a, b, boite[:4], 0.0)
                       for a, b in [ligne for ligne in lignes if ligne not in propres] + rives):
                    problemes.append(('sur un trait', boite[4]))
        for i, a in enumerate(toutes):
            for b in toutes[i + 1:]:
                if a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]:
                    problemes.append(('sur un autre texte', a[4] + ' / ' + b[4]))
        return problemes

    def test_lot69_pans_pleins_aucune_valeur_ni_lettre_sur_un_module_un_trait_ou_la_legende(self):
        """Lot 69 (ACAL1935, décision n°5) — pans dont les modules touchent les rives (grilles tirées, graine 7) :
        quand aucune place libre n'existe dans le dessin, la valeur sort du cadre avec un trait de rappel ; ni
        une valeur ni une lettre ne recoupe un module, un trait ou un autre texte, ni n'entre dans la colonne de
        la légende. Les calepinages 73, 84, 201 et 210 ne sont pas reconstruits ici (données absentes du dépôt)."""
        import random

        rng = random.Random(7)
        restes, avec_rappel = [], 0
        for k in range(40):
            svg, _nombre = self.pan_plein(rng)
            avec_rappel += 'data-rappel="1"' in svg
            reste = self.problemes_de_cotes(svg)
            if reste:
                restes.append((k, reste))
        self.assertEqual(restes, [])
        self.assertGreater(avec_rappel, 0)

    def test_lot69_d6_pan_plein_aucune_lettre_ni_cote_sur_le_trait_du_cadre_quatre_orientations(self):
        """Lot 69 D6 — géométrie pure sur pan réel : pour quatre orientations de pan, aucune boîte de lettre (N, E, S,
        O) ni de valeur de cote ne recoupe un trait du cadre du dessin (les modules : voir le test des pans pleins)."""
        import random

        from apps.calepinage.services.planche_pan import CADRE_DESSIN_MM

        x0, y0, x1, y1 = CADRE_DESSIN_MM
        traits = [((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0))]
        fautes = []
        for azimut in (0.0, 90.0, 180.0, 270.0):
            rng = random.Random(7)
            for k in range(50):  # ACAL2162 : le pan 45 (azimut 0) écrivait « 0,00 m » sur le trait gauche
                svg, _nombre = self.pan_plein(rng, azimut)
                for groupe in re.findall(r'<g data-cote="\w">.*?</g>', svg):
                    for boite in boites_de_textes(groupe):
                        if any(le_trait_croise_la_boite(a, b, boite[:4], 0.0) for a, b in traits):
                            fautes.append((azimut, k, boite[4], boite[:4]))
        self.assertEqual(fautes, [])

    def test_lot69_la_valeur_sortie_du_cadre_garde_son_trait_de_rappel_et_sa_cote(self):
        """Lot 69 — la valeur posée hors du dessin reste dans le groupe de SA cote et le trait de rappel part du
        trait de cette cote."""
        import random

        rng = random.Random(7)
        for _ in range(40):
            svg, _nombre = self.pan_plein(rng)
            for groupe in re.findall(r'<g data-cote="\w">.*?</g>', svg):
                if 'data-rappel="1"' not in groupe:
                    continue
                lignes = re.findall(r'<line [^>]*>', groupe)
                self.assertEqual(len(lignes), 2, groupe)
                return
        self.fail('aucun trait de rappel produit')

    def test_lot70_acal2162_cote_sortie_du_cadre_ni_sur_le_titre_ni_sur_la_rose_et_rappel_continu(self):
        """ACAL2162 — pour quatre orientations (les quatre cotes), aucune boîte de lettre ou de valeur ne recoupe le
        titre de la page ni la rose des vents ; le trait de rappel va, sans coupure, du trait de la cote au bord de
        la boîte de sa valeur (écart de 0,6 mm au plus). Le rappel se trouve par sa marque ``data-rappel`` : pointillé
        (4 mm et plus) ou plein (plus court), les deux formes sont couvertes."""
        import random

        titre = next(b for b in boites_de_textes(self.pan_plein(random.Random(7))[0]) if b[4].endswith('plan de pose'))
        rose = (270.0, 148.0, 290.0, 168.0)  # la flèche (x = 281, y = 150 à 162) et sa lettre N
        fautes, rappels, formes = [], 0, set()
        for azimut in (0.0, 90.0, 180.0, 270.0):
            rng = random.Random(7)
            for k in range(40):
                svg, _nombre = self.pan_plein(rng, azimut)
                for groupe in re.findall(r'<g data-cote="\w">.*?</g>', svg):
                    boites = boites_de_textes(groupe)
                    for boite in boites:
                        for nom, zone in (('titre', titre[:4]), ('rose', rose)):
                            if boite[0] < zone[2] and zone[0] < boite[2] and boite[1] < zone[3] and zone[1] < boite[3]:
                                fautes.append((azimut, k, nom, boite[4]))
                    rappel = re.findall(r'<line ([^>]*data-rappel="1"[^>]*)>', groupe)
                    if not rappel:
                        continue
                    rappels += 1
                    formes.add('stroke-dasharray' in rappel[0])
                    a = {n: float(v) for n, v in re.findall(r'([xy]\d)="([^"]*)"', rappel[0])}
                    longueur = math.hypot(a['x2'] - a['x1'], a['y2'] - a['y1'])
                    if (longueur < 4.0) == ('stroke-dasharray' in rappel[0]):  # < 4 mm plein, pointillé >= 4 mm
                        fautes.append((azimut, k, 'rappel de %.2f mm, forme contraire' % longueur, rappel[0]))
                    valeur = next((b for b in boites if b[4].endswith(' m')), None)
                    if valeur is None:
                        fautes.append((azimut, k, 'rappel sans valeur', groupe))
                        continue
                    fin = (a['x2'], a['y2'])
                    ecart = math.hypot(max(valeur[0] - fin[0], 0.0, fin[0] - valeur[2]),
                                       max(valeur[1] - fin[1], 0.0, fin[1] - valeur[3]))
                    if ecart > 0.6:
                        fautes.append((azimut, k, 'rappel coupé de %.1f mm' % ecart, valeur[4]))
        self.assertEqual(fautes, [])
        self.assertEqual(formes, {True, False})

    def test_lot72_acal2162_un_rappel_court_est_un_trait_plein_jusqu_a_sa_valeur(self):
        """ACAL2162 (763, « 0,50 m ») — un rappel pointillé (0,8 / 0,8) de moins de 4 mm n'est qu'un tiret, illisible :
        un rappel court est tracé en trait plein, du trait de sa cote jusqu'à la boîte de sa valeur. Cas fixe, sans
        tirage : pan de 3,04 × 6,76 m plein sud, 2 × 2 modules portrait au coin, rappel de la cote sud ≈ 1 mm."""
        svg, _nombre = self.pan_grille('portrait', 3.04, 6.76, 2, 2, 0, 0, 180.0)
        groupe = re.search(r'<g data-cote="\w">(?:(?!</g>).)*data-rappel="1".*?</g>', svg).group(0)
        rappel = re.findall(r'<line ([^>]*data-rappel="1"[^>]*)>', groupe)
        self.assertEqual(len(rappel), 1, groupe)
        a = {n: float(v) for n, v in re.findall(r'([xy]\d)="([^"]*)"', rappel[0])}
        self.assertLess(math.hypot(a['x2'] - a['x1'], a['y2'] - a['y1']), 4.0, rappel[0])
        self.assertNotIn('stroke-dasharray', rappel[0])
        valeur = next(b for b in boites_de_textes(groupe) if b[4].endswith(' m'))
        self.assertTrue(valeur[0] - 0.01 <= a['x2'] <= valeur[2] + 0.01
                        and valeur[1] - 0.01 <= a['y2'] <= valeur[3] + 0.01, (a, valeur))

    def pan_oriente(self, pose, azimut, colonnes, rangees, marges):
        """ACAL2162 — un pan réaliste : le pan et sa grille de modules tournés ENSEMBLE (aucun module hors du pan),
        ``marges`` = retraits (u début, u fin, v début, v fin) en mètres."""
        from apps.calepinage.services.planche_pan import _feuille_de_pan

        du, dv = (0.55, 0.85) if pose == 'portrait' else (0.85, 0.55)
        largeur, hauteur = colonnes * 2 * du + marges[0] + marges[1], rangees * 2 * dv + marges[2] + marges[3]
        angle = math.radians(azimut - 180.0)

        def tourne(u, v):
            return (u * math.cos(angle) + v * math.sin(angle), -u * math.sin(angle) + v * math.cos(angle))

        pan = dict(pan_de_10_sur_6(pose), azimut_deg=azimut,
                   points=[tourne(*p) for p in ((0, 0), (largeur, 0), (largeur, hauteur), (0, hauteur))])
        centres = [tourne(marges[0] + du * (2 * i + 1), marges[2] + dv * (2 * j + 1))
                   for i in range(colonnes) for j in range(rangees)]
        modules = [dict(m, pan='z1', chaine=None, couleur=None, rang=None, module='z1#%d' % (i + 1))
                   for i, m in enumerate(modules_aux_marges(pan, centres))]
        return _feuille_de_pan(pan, modules, [], [pan], '', [])

    def cotes_sans_valeur_vraie(self, svg):
        """ACAL2162 — les cotes du dessin sans valeur, ou dont la valeur n'est pas celle de la légende."""
        from apps.calepinage.services.planche_pan import SENS_EN_TOUTES_LETTRES

        legende, fautes = texte_de_svg(svg), []
        groupes = re.findall(r'<g data-cote="(\w)">(.*?)</g>', svg)
        # Autant de cotes dessinées que de distances écrites à la légende : aucune cote n'est retirée.
        ecrites = [s for s in SENS_EN_TOUTES_LETTRES.values() if '%s : ' % s in legende]
        self.assertEqual(sorted(SENS_EN_TOUTES_LETTRES[c] for c, _g in groupes), sorted(ecrites))
        for cote, groupe in groupes:
            valeurs = [b[4] for b in boites_de_textes(groupe) if b[4].endswith(' m')]
            if len(valeurs) != 1 or '%s : %s' % (SENS_EN_TOUTES_LETTRES[cote], valeurs[0]) not in legende:
                fautes.append((cote, valeurs, groupe))
        return fautes

    def test_acal2162_aucune_valeur_de_cote_n_est_retiree_du_dessin(self):
        """ACAL2162 — marge pleine ou non, chaque cote garde sa valeur (la vraie) sur le dessin. Pans pleins tirés,
        six graines, quatre orientations ; puis le pan réaliste dont la cote est (0,50 m) n'avait aucune place."""
        import random

        perdues = []
        for graine in (1, 2, 3, 4, 5, 7):
            for azimut in (0.0, 90.0, 180.0, 270.0):
                rng = random.Random(graine)
                for k in range(160):
                    svg, _nombre = self.pan_plein(rng, azimut)
                    perdues += [(graine, azimut, k) + f for f in self.cotes_sans_valeur_vraie(svg)]
        svg = self.pan_oriente('portrait', 0.0, 6, 3, (0.5, 1.0, 0.5, 0.5))
        perdues += [('réaliste',) + f for f in self.cotes_sans_valeur_vraie(svg)]
        self.assertEqual(len(perdues), 0, perdues[:2])

    def test_acal2162_toute_valeur_posee_en_marge_a_son_trait_de_rappel(self):
        """ACAL2162 — chaque fois que la valeur d'une cote est posée en marge (l'une ou l'autre des deux poses), le
        trait de rappel est là (il finit sur la boîte de cette valeur : voir ``lecture_des_cotes``)."""
        import random

        from apps.calepinage.services import planche_pan

        posees = []

        def espion(nom):
            vraie = getattr(planche_pan, nom)

            def joue(*args):
                sortie = vraie(*args)
                trace = sortie if isinstance(sortie, str) else sortie[0]
                if trace != args[0]:
                    posees.append((nom, trace))
                return sortie

            return mock.patch.object(planche_pan, nom, joue)

        with espion('_valeur_dans_la_marge'), espion('_valeur_hors_du_cadre'):
            for graine in (3, 7):
                rng = random.Random(graine)
                for _ in range(100):
                    self.pan_plein(rng, 90.0)
            svg = self.pan_oriente('portrait', 0.0, 6, 3, (0.5, 1.0, 0.5, 0.5))
        self.assertEqual({nom for nom, _trace in posees}, {'_valeur_dans_la_marge', '_valeur_hors_du_cadre'})
        self.assertEqual([p for p in posees if p[1].count('data-rappel="1"') != 1], [])
        # Le pan réaliste : « 0,50 m » (est) fuyait en marge devant un trait de cadre inexistant (x = 196). Le cadre lu
        # d'une seule façon, elle est revenue à sa place normale, contre sa cote : plus rien à relier.
        _cote, valeur, ecart, _voisin, rappel = next(c for c in self.lecture_des_cotes(svg) if c[0] == 'E')
        self.assertEqual((valeur, round(ecart, 1), rappel), ('0,50 m', 0.8, None))

    def pans_realistes(self, graines, nombre, azimuts=(0.0, 90.0, 180.0, 270.0)):
        """ACAL2162 — ``(repère, svg)`` : ``nombre`` pans réalistes par graine (1 à 10 colonnes, 1 à 5 rangées, retraits
        de 0 à 3 m, pan et modules tournés ensemble)."""
        import random

        for graine in graines:
            rng = random.Random(graine)
            for k in range(nombre):
                marges = [rng.choice([0, 0.2, 0.3, 0.5, 1.0, round(rng.uniform(0, 3), 2)]) for _ in range(4)]
                yield (graine, k), self.pan_oriente(rng.choice(['portrait', 'landscape']), rng.choice(azimuts),
                                                    rng.randint(1, 10), rng.randint(1, 5), marges)

    def lecture_des_cotes(self, svg):
        """ACAL2162 — par cote : ``(cote, valeur, ecart, voisin, rappel)`` en mm de feuille. ``ecart`` : de la boîte de
        la valeur au trait de SA cote ; ``voisin`` : au trait le plus proche d'une AUTRE cote qui porte une autre
        valeur ; ``rappel`` : ``(longueur, trou au départ, trou à l'arrivée)`` ou ``None``."""
        def ecart(boite, trait):
            (ax, ay), (bx, by) = trait  # trait horizontal ou vertical : deux rectangles
            return math.hypot(max(boite[0] - max(ax, bx), min(ax, bx) - boite[2], 0.0),
                              max(boite[1] - max(ay, by), min(ay, by) - boite[3], 0.0))

        lues = {}
        for cote, groupe in re.findall(r'<g data-cote="(\w)">(.*?)</g>', svg):
            traits = [((float(a), float(b)), (float(c), float(d)), 'data-rappel' in reste) for a, b, c, d, reste in
                      re.findall(r'<line x1="([^"]*)" y1="([^"]*)" x2="([^"]*)" y2="([^"]*)"([^>]*)>', groupe)]
            lues[cote] = (next(b for b in boites_de_textes(groupe) if b[4].endswith(' m')),
                          next(t[:2] for t in traits if not t[2]), next((t[:2] for t in traits if t[2]), None))
        sortie = []
        for cote, (valeur, trait, rappel) in lues.items():
            voisins = [ecart(valeur, t) for c, (v, t, _r) in lues.items() if c != cote and v[4] != valeur[4]]
            relie = rappel and (math.dist(*rappel), ecart(rappel[0] + rappel[0], trait),
                                ecart(valeur, (rappel[1], rappel[1])))
            sortie.append((cote, valeur[4], ecart(valeur, trait), min(voisins, default=math.inf), relie))
        return sortie

    def test_acal2162_une_valeur_loin_de_sa_cote_a_toujours_son_trait_de_rappel(self):
        """ACAL2162 (3e passe) — une valeur à plus de 4 mm du trait de sa cote (0,8 à 1,2 mm à sa place normale ; à
        4 mm, une autre valeur de 3,2 mm de haut tiendrait entre les deux) lui est reliée, de la cote à la valeur, quel
        que soit le chemin qui l'a déplacée. Quatre graines, huit azimuts. Avant : 1 686 cotes sur 6 000 sans lien."""
        fautes, deplacees = [], 0
        for repere, svg in self.pans_realistes((1, 2, 3, 7), 60, (0., 90., 180., 270., 135., 225., 160., 200.)):
            for cote, valeur, ecart, _voisin, rappel in self.lecture_des_cotes(svg):
                deplacees += ecart > 4.0
                if (ecart > 4.0 and rappel is None) or (rappel and max(rappel[1:]) > 0.05):
                    fautes.append((repere, cote, valeur, round(ecart, 1), rappel))
        self.assertGreater(deplacees, 50)
        self.assertEqual(len(fautes), 0, fautes[:3])

    def test_acal2162_aucune_valeur_ne_se_lit_sur_la_cote_voisine(self):
        """ACAL2162 (3e passe) — sans trait de rappel, une valeur n'est jamais plus près du trait d'une AUTRE cote (qui
        porte une autre valeur) que du sien : le client lisait une fausse distance. Cas mesuré (graine 1, pan 93) : le
        « 0,50 m » du Sud écrit contre la rive ouest, à côté de la cote Ouest « 0,00 m » ; puis quatre graines."""
        mesure = self.pan_oriente('landscape', 180.0, 9, 4, (0, 0.5, 0.5, 1.84))
        fautes = []
        for repere, svg in [('pan 93', mesure)] + list(self.pans_realistes(
                (1, 2, 3, 7), 60, (0., 90., 180., 270., 135., 225., 160., 200.))):
            fautes += [(repere, cote, valeur, round(ecart, 1), round(voisin, 1))
                       for cote, valeur, ecart, voisin, rappel in self.lecture_des_cotes(svg)
                       if rappel is None and voisin < ecart]
        self.assertEqual(len(fautes), 0, fautes[:3])

    def test_acal2162_la_place_choisie_est_libre_et_la_plus_proche(self):
        """ACAL2162 (3e passe) — sur des pans réalistes, ni valeur ni lettre sur un module, un trait, un autre texte ou
        la légende ; aucun rappel ne traverse un texte ; et la place choisie est une place PROCHE : la moitié des
        rappels font moins de 15 mm, et moins d'un sur cent dépasse 100 mm."""
        fautes, longueurs = [], []
        for repere, svg in self.pans_realistes((1, 2, 3, 7), 60):
            fautes += [(repere, p) for p in self.problemes_de_cotes(svg)]
            textes = boites_de_textes(svg)
            for a, b, c, d in re.findall(r'<line x1="([^"]*)" y1="([^"]*)" x2="([^"]*)" y2="([^"]*)" data-rappel', svg):
                fautes += [(repere, 'rappel sur', t[4]) for t in textes
                           if le_trait_croise_la_boite((float(a), float(b)), (float(c), float(d)), t[:4], -0.01)]
            longueurs += [r[4][0] for r in self.lecture_des_cotes(svg) if r[4]]
        self.assertEqual(len(fautes), 0, fautes[:3])
        longueurs.sort()
        self.assertLess(longueurs[len(longueurs) // 2], 15.0)
        self.assertLess(sum(1 for v in longueurs if v > 100.0) * 100, len(longueurs))

    def test_acal2162_le_cadre_du_dessin_est_celui_que_le_dessin_occupe(self):
        """ACAL2162 (3e passe) — ``CADRE_DESSIN_MM`` se lit d'une seule façon, ``(x0, y0, x1, y1)`` : un pan large
        touche ses bords gauche et droit, un pan haut ses bords haut et bas. Lu aussi comme (x, y, largeur, hauteur), il
        faisait fuir les cotes devant deux traits inexistants (x = 196 et y = 148)."""
        from apps.calepinage.services.planche_pan import CADRE_DESSIN_MM

        for axe, colonnes, rangees in ((0, 10, 1), (1, 1, 5)):
            svg = self.pan_oriente('portrait', 180.0, colonnes, rangees, (0.5, 0.5, 0.5, 0.5))
            contour = [float(p.split(',')[axe]) for p in re.search(r'<polygon points="([^"]*)"', svg).group(1).split()]
            self.assertAlmostEqual(min(contour), CADRE_DESSIN_MM[axe], places=2)
            self.assertAlmostEqual(max(contour), CADRE_DESSIN_MM[axe + 2], places=2)

    def test_lot69_aucune_cote_ni_lettre_dans_la_colonne_de_la_legende(self):
        """Lot 69 — ACAL1935 : une cote sur un pan qui remplit la largeur du dessin (valeur et lettre poussées vers
        l'est) ne passe jamais dans la colonne de la légende (x ≥ 214 mm), même sortie du cadre."""
        import random

        rng = random.Random(11)
        for _ in range(25):
            svg, _nombre = self.pan_plein(rng)
            for groupe in re.findall(r'<g data-cote="\w">.*?</g>', svg):
                for x0, _y0, x1, _y1, texte in boites_de_textes(groupe):
                    self.assertLessEqual(x1, 214.0, texte)

    def test_lot69_un_texte_sur_le_trait_du_cadre_s_ecarte_d_au_moins_3_mm(self):
        """Lot 69 — D6 : la lettre « O » posée sur le trait gauche du cadre, et « 2,66 m » collé au trait droit, sont
        poussées à 3 mm au moins du cadre ; la valeur écrite ne change pas ; sans pose libre le texte reste en place."""
        from apps.calepinage.services.planche_chaines import ecarter_du_cadre

        cadre = (10.0, 24.0, 196.0, 148.0)
        trace = ('<text x="9.5" y="60" font-size="3.2">O</text>'
                 '<text x="190" y="80" font-size="3.2" text-anchor="middle">2,66 m</text>')
        sortie = ecarter_du_cadre(trace, cadre, lambda boite: True)
        boites = boites_de_textes(sortie)
        self.assertEqual([b[4] for b in boites], ['O', '2,66 m'])
        lettre, valeur = boites
        self.assertTrue(lettre[2] <= 10.0 - 3.0 + 1e-6 or lettre[0] >= 10.0 + 3.0, lettre)
        self.assertTrue(valeur[0] >= 196.0 + 3.0 or valeur[2] <= 196.0 - 3.0 + 1e-6, valeur)
        self.assertEqual(ecarter_du_cadre(trace, cadre, lambda boite: False), trace)

    def feuille_large(self, largeur, hauteur, pose, centres):
        """Un grand pan (échelle de feuille réduite) : mêmes modules que ``feuille``,
        pan de ``largeur`` × ``hauteur`` m."""
        from apps.calepinage.services.planche_pan import _feuille_de_pan

        pan = pan_de_10_sur_6(pose)
        pan['points'] = [(0.0, 0.0), (largeur, 0.0), (largeur, hauteur), (0.0, hauteur)]
        modules = [dict(m, pan='z1', chaine=None, couleur=None, rang=None, module='z1#%d' % (i + 1))
                   for i, m in enumerate(modules_aux_marges(pan, centres))]
        return _feuille_de_pan(pan, modules, [], [pan], '', [])

    def recouvrements_de_numeros(self, svg):
        """Les (texte de cote, numéro) dont les boîtes se recoupent."""
        cotes = [b for g in re.findall(r'<g data-cote="\w">.*?</g>', svg) for b in boites_de_textes(g)]
        numeros = [b for b in boites_de_textes(svg) if b not in cotes and b[4].isdigit()]
        return [(a[4], n[4]) for a in cotes for n in numeros
                if a[0] < n[2] and n[0] < a[2] and a[1] < n[3] and n[1] < a[3]]

    def test_lettre_o_et_valeur_ne_recouvrent_pas_un_numero_de_module(self):
        """Lot 11 — grand pan (40 m), module à 5 cm de la rive ouest : la valeur « 0,05 m » (plus large que la cote)
        et la lettre O passaient sur le numéro « 1 » du module."""
        svg = self.feuille_large(40.0, 6.0, 'portrait', [(0.6, 3.0)])
        self.assertEqual(self.recouvrements_de_numeros(svg), [])

    def test_balayage_de_300_toits_sans_cote_sur_un_numero(self):
        """Lot 11 — balayage déterministe (graine 2026) : grands pans, modules près des rives."""
        import random

        rng = random.Random(2026)
        restes = []
        for k in range(300):
            pose = rng.choice(['portrait', 'landscape'])
            demi = (0.55, 0.85) if pose == 'portrait' else (0.85, 0.55)
            largeur, hauteur = round(rng.uniform(8, 45), 1), round(rng.uniform(4, 15), 1)
            centres = []
            for _ in range(rng.randint(1, 4)):
                cx = round(rng.choice([demi[0] + rng.uniform(0, 0.4), rng.uniform(demi[0], largeur - demi[0])]), 2)
                cy = round(rng.uniform(demi[1], hauteur - demi[1]), 2)
                if all(abs(cx - o[0]) >= 2 * demi[0] + 0.02 or abs(cy - o[1]) >= 2 * demi[1] + 0.02 for o in centres):
                    centres.append((cx, cy))
            reste = self.recouvrements_de_numeros(self.feuille_large(largeur, hauteur, pose, centres))
            if reste:
                restes.append((k, reste))
        self.assertEqual(restes, [])


class EncartFixationDuPanTest(SimpleTestCase):
    """ACAL592 - l'encart « Fixation de ce pan » de la feuille A4."""

    def feuille(self, fixation):
        from apps.calepinage.services.planche_pan import _svgs_de_pans

        return texte_de_svg(_svgs_de_pans(
            layout_six_modules(), [], pied='', fixation=fixation)[0])

    def ligne(self, composant, quantite, unite, manquant=None):
        return {'composant': composant, 'role': composant,
                'quantite': quantite, 'unite': unite, 'manquant': manquant}

    def test_l_encart_liste_les_composants_dans_l_ordre(self):
        texte = self.feuille({'z1': [
            self.ligne('Rail aluminium', 6.5, 'm'),
            self.ligne('Pince de milieu', 8, 'u')]})
        self.assertIn('Fixation de ce pan', texte)
        self.assertLess(texte.index('Rail aluminium : 6,5 m'),
                        texte.index('Pince de milieu : 8 u'))
        self.assertIn("Arrondi par pan : la somme peut dépasser la commande "
                      "du projet", texte)

    def test_sans_unite_u_pas_de_note_d_arrondi(self):
        texte = self.feuille({'z1': [self.ligne('Rail aluminium', 6.5, 'm')]})
        self.assertNotIn('Arrondi par pan', texte)

    def test_une_quantite_absente_imprime_son_manquant_jamais_zero(self):
        texte = self.feuille({'z1': [self.ligne(
            'Crochet', None, 'u', "« Entraxe » non saisi : la quantité "
            "n'est pas calculée.")]})
        self.assertIn("Crochet : « Entraxe » non saisi", texte)
        self.assertNotIn('Crochet : 0', texte)

    def test_sans_nomenclature_l_encart_est_absent(self):
        for fixation in (None, {}, {'z2': []}):
            self.assertNotIn('Fixation de ce pan', self.feuille(fixation))

    def test_aucune_mention_de_prix(self):
        texte = self.feuille({'z1': [self.ligne('Rail', 6.5, 'm')]})
        for interdit in ('prix', 'mad', 'montant'):
            self.assertNotIn(interdit, texte.lower())


class ListeDesChainesTest(SimpleTestCase):
    def test_les_chaines_sont_recopiees_du_moteur(self):
        lignes = _lignes_de_chaines(RESULTAT)
        chainage = RESULTAT['electrique']['chainage']
        self.assertIn('Chaînes : %s' % chainage['chaines'], lignes)
        self.assertIn('Modules par chaîne : %s'
                      % chainage['modules_par_chaine'], lignes)

    def test_les_onduleurs_sont_listes_avec_leurs_mppt(self):
        lignes = _lignes_de_chaines(RESULTAT)
        self.assertTrue(any('ONDULEUR-ESSAI-1' in ligne and 'MPPT' in ligne
                            for ligne in lignes))

    def test_l_emplacement_des_onduleurs_n_est_jamais_invente(self):
        # La donnée n'existe ni dans le layout ni dans le résultat : on le DIT
        # plutôt que de poser un onduleur à un endroit plausible.
        lignes = _lignes_de_chaines(RESULTAT)
        self.assertTrue(any('non relevé' in ligne for ligne in lignes))

    def test_l11_c9_le_nom_reel_de_l_onduleur_ne_repete_ni_le_type_ni_la_marque(self):
        """Rejeu L11 C9 (cal 67) — le plan lit ``resultat.electrique.onduleurs[].reference``,
        RANGÉ au calcul : un résultat d'avant la correction porte encore « Huawei Onduleur
        réseau Huawei 15kW Triphasé », et le plan préfixait « Onduleur » une seconde fois."""
        from types import SimpleNamespace

        from apps.calepinage.services.electrique import _designation

        neuf = _designation(SimpleNamespace(marque='Huawei', nom='Onduleur réseau Huawei 15kW Triphasé'))
        for reference in (neuf, 'Huawei Onduleur réseau Huawei 15kW Triphasé'):
            lignes = _lignes_de_chaines({'electrique': {'onduleurs': [
                {'reference': reference, 'nombre': 1, 'n_mppt': 2}]}})
            self.assertIn('Onduleur réseau Huawei 15kW Triphasé ×1 2 MPPT', lignes)
        lignes = _lignes_de_chaines({'electrique': {'onduleurs': [
            {'reference': 'Canadien Solar CS-10K', 'nombre': 2}]}})
        self.assertIn('Onduleur Canadien Solar CS-10K ×2', lignes)

    def test_sans_resultat_aucune_ligne_n_est_fabriquee(self):
        self.assertEqual(_lignes_de_chaines(None), ())
        self.assertEqual(_lignes_de_chaines({}), ())

    def test_la_liste_paraît_dans_le_bandeau_du_plan(self):
        from apps.calepinage import selectors

        calepinage = calepinage_de_pose()
        svg = plan_de_pose_svg(calepinage)
        with patch_materiel():
            servi = selectors.resultat_servi(calepinage)
        chainage = servi['electrique']['chainage']
        self.assertIn('Chaînes : %s' % chainage['chaines'], svg)
        self.assertIn('Onduleur', svg)


class TensionsDesChainesSurLePlanTest(SimpleTestCase):
    """ACAL889 — une ligne de tension à froid par chaîne + la consigne."""

    SERVIES = {
        1: {'voc_froid_v': 343.0, 'temperature_froide_c': -5.0,
            'temperature_source': 'saisie', 'vmp_chaud_v': 216.0},
        2: {'voc_froid_v': None, 'temperature_froide_c': -5.0,
            'temperature_source': 'saisie', 'vmp_chaud_v': None}}
    CONSIGNE = "Couper l'AC avant le DC : les chaînes restent sous tension."

    def _rendre(self, servies, consigne=''):
        cible = 'apps.calepinage.services.tensions_chaines.chaines_servies'
        reglage = ('apps.calepinage.services.documents.plan_cablage.'
                   '_consigne_dc_de_societe')
        with mock.patch(cible, return_value=servies),                 mock.patch(reglage, return_value=consigne):
            return plan_de_pose_svg(calepinage_de_pose())

    def test_une_ligne_par_chaine_avec_la_temperature_citee(self):
        svg = self._rendre(self.SERVIES)
        lu = texte_des_lignes_svg(svg)  # T4-V1-006 — lignes coupées à la largeur du bandeau
        self.assertIn('Chaîne 1 : 343 V à vide maxi à froid (−5 °C, saisie)',
                      lu)
        self.assertIn('Chaîne 2 : tension non calculée : fiche incomplète',
                      lu)
        self.assertNotIn('216', svg)  # jamais la tension à chaud

    def test_la_consigne_de_la_societe_est_imprimee_mot_pour_mot(self):
        svg = self._rendre(self.SERVIES, self.CONSIGNE)
        self.assertIn(self.CONSIGNE, texte_des_lignes_svg(svg))
        self.assertNotIn('Couper', self._rendre(self.SERVIES, ''))

    def test_electrique_non_chaine_garde_la_mention_existante(self):
        with mock.patch('apps.calepinage.selectors.resultat_servi',
                        return_value={}):
            svg = self._rendre(self.SERVIES, self.CONSIGNE)
        self.assertIn('Électrique non chaîné', svg)
        self.assertNotIn('à vide maxi à froid', svg)

    def test_les_tensions_sont_celles_du_serveur_pas_un_second_calcul(self):
        from apps.calepinage.services.electrique import evaluation_electrique

        calepinage = calepinage_de_pose()
        with patch_materiel():
            servies = evaluation_electrique(calepinage)['chaines']
            svg = _rendre_plan_pose_svg(calepinage, moment=MOMENT)
        for ligne in servies:
            if ligne['voc_froid_v'] is not None:
                self.assertIn(
                    'Chaîne %s : %s V à vide maxi à froid' % (
                        ligne['chaine'],
                        ('%g' % ligne['voc_froid_v']).replace('.', ',')),
                    texte_des_lignes_svg(svg))


class PiedsDeChassisTest(SimpleTestCase):
    """ACAL580 — le nombre de pieds de châssis (portée saisie) sur le plan de pose."""

    PORTEE = {'valeurM': 2.4, 'source': 'notice du système, p. 4'}

    def test_toit_plat_a_portee_saisie_sept_pieds(self):
        from apps.calepinage.services.planche import _ligne_des_pieds

        from .test_calx359_bom_fixation import layout as layout_d_un_pan

        document = layout_d_un_pan([(1.0 + 1.15 * k, 1.0) for k in range(12)])
        document['zones'][0]['porteeEntrePieds'] = dict(self.PORTEE)
        self.assertEqual(_ligne_des_pieds(document), (
            'Pieds de châssis : 7 (portée saisie 2,4 m — notice du système, p. 4)',))

    def test_sans_portee_le_plan_d_aujourd_hui(self):
        from apps.calepinage.services.planche import _ligne_des_pieds

        self.assertEqual(_ligne_des_pieds(copy.deepcopy(LAYOUT)), ())

    def test_la_ligne_est_imprimee_sur_le_plan_de_pose(self):
        calepinage = calepinage_de_pose()
        for zone in calepinage.roof_layout['zones']:
            zone['porteeEntrePieds'] = dict(self.PORTEE)
        self.assertIn('Pieds de châssis : ', texte_de_svg(plan_de_pose_svg(calepinage)))


def layout_en_grille(nombre, colonnes, pas_x=2.5, pas_y=2.0):
    """ACAL1719 - un pan (``z1``) de ``nombre`` modules en paysage, ``colonnes`` par rangee."""
    layout = copy.deepcopy(LAYOUT)
    layout['zones'][0]['obstacles'] = []
    layout['zones'][0]['geometry']['panels'] = [
        {'cx': 1.0 + pas_x * (k % colonnes), 'cy': 1.0 + pas_y * (k // colonnes)} for k in range(nombre)]
    return layout


def chaines_de(nombre, par_chaine):
    cles = ['z1#%d' % (k + 1) for k in range(nombre)]
    return affectation(*[(c + 1, cles[c * par_chaine:(c + 1) * par_chaine]) for c in range(nombre // par_chaine)])


def le_trait_croise_la_boite(a, b, boite, marge):
    """Vrai si le segment ``a``-``b``, epaissi de ``marge``, entre dans ``boite`` (x0, y0, x1, y1)."""
    for i in range(401):
        x, y = a[0] + (b[0] - a[0]) * i / 400.0, a[1] + (b[1] - a[1]) * i / 400.0
        if boite[0] - marge < x < boite[2] + marge and boite[1] - marge < y < boite[3] + marge:
            return True
    return False


class DegagementDesObstaclesTest(SimpleTestCase):
    """G2 — le plan de pose dessine en pointillé le dégagement autour de chaque obstacle et dit sa valeur, celle de
    la règle du calcul (``traduction._degagement``) : la propre de l'obstacle, sinon celle du type."""

    def feuilles(self, **obstacle):
        from apps.calepinage.services.planche_pan import _svgs_de_pans

        layout = layout_six_modules()
        layout['zones'][0]['obstacles'] = [dict(LAYOUT['zones'][0]['obstacles'][0], **obstacle)]
        calepinage = FauxCalepinage(roof_layout=layout)
        a3 = plan_de_pose_svg(calepinage)
        (a4,) = _svgs_de_pans(layout, [], calepinage=calepinage)
        return a3, a4, calepinage

    def largeur(self, svg, classe):
        (points,) = re.findall(r'<polygon class="%s" points="([^"]+)"' % classe, svg)
        xs = [float(couple.split(',')[0]) for couple in points.split()]
        return max(xs) - min(xs)

    def test_g2_le_degagement_est_dessine_en_pointille_et_dit(self):
        for propre, attendu, valeur in (({}, 0.5, '0,50 m'), ({'degagementM': 0.8}, 0.8, '0,80 m')):
            a3, a4, calepinage = self.feuilles(**propre)
            for svg in (a3, a4):
                self.assertIn('dégagement %s' % valeur, texte_de_svg(svg))
                self.assertRegex(svg, r'<polygon class="degagement" [^>]*stroke-dasharray=')
                # l'obstacle mesure 1,2 m d'est en ouest.
                self.assertAlmostEqual(self.largeur(svg, 'degagement') / self.largeur(svg, 'obstacle'),
                                       (1.2 + 2 * attendu) / 1.2, places=2)
        # La planche d'implantation (remise avec le devis) ne change pas.
        self.assertNotIn('degagement', rendre_planche_svg(calepinage, moment=MOMENT))


class FlecheDuNordHorsDesModulesTest(SimpleTestCase):
    """G3 — quand le champ remplit la feuille, la flèche du nord du plan de pose ne se pose pas sur un module."""

    def test_g3_la_fleche_du_nord_sort_des_modules(self):
        calepinage = FauxCalepinage(roof_layout=layout_en_grille(36, 6))
        svg = plan_de_pose_svg(calepinage)
        (x, y), = [(float(m.group(1)), float(m.group(2))) for m in re.finditer(
            r'<polygon points="([\d.]+),([\d.]+) [^"]+" fill="#111111" />', svg)]
        boite = (x - 2.0, y, x + 2.0, y + 17.0)  # la pointe, la hampe et la lettre N
        modules = re.findall(r'<polygon points="([^"]+)" [^>]*stroke-width="0.15" />', svg)
        self.assertTrue(modules)
        for brut in modules:
            points = [tuple(map(float, c.split(','))) for c in brut.split()]
            xs, ys = [p[0] for p in points], [p[1] for p in points]
            self.assertFalse(boite[0] < max(xs) and min(xs) < boite[2] and boite[1] < max(ys) and min(ys) < boite[3],
                             (boite, points))


class NumerosLisiblesSousLesFlechesTest(SimpleTestCase):
    """ACAL1719 - sur le plan de pose, le numero de chaque module reste lisible : une fleche de chaine
    qui croise la boite d'un numero passe DESSOUS (le numero est dessine apres elle, sur un fond)."""

    DEMI_LISERE = 0.4 * 6 / 2.0  # le liseré blanc de la flèche : 6 traits de pan de large
    # (modules, par chaine, colonnes) : 5 chaines de 6 (le cas rejoue), une chaine de 3 et une de 9.
    CAS = ((30, 6, 3), (30, 6, 10), (15, 3, 5), (18, 9, 6), (18, 9, 3))

    def svg(self, nombre, par_chaine, colonnes, *, ordre_saisi=False):
        from apps.calepinage.services.planche_pan import _svgs_de_pans

        table = chaines_de(nombre, par_chaine)
        feuilles = _svgs_de_pans(layout_en_grille(nombre, colonnes), table[::-1] if ordre_saisi else table, pied='x')
        self.assertEqual(len(feuilles), 1)
        return feuilles[0]

    def fleches_et_numeros(self, svg):
        """``([(rang dans le SVG, trace)], [(rang, boite, fond avant, numero)])``, dans l'ordre de dessin."""
        traces = [(m.start(), [tuple(map(float, p.split(','))) for p in m.group(1).split()])
                  for m in re.finditer(r'<g class="fleche-chaine"[^>]*><polyline points="([^"]+)"', svg)]
        numeros = []
        for m in re.finditer(r'(<rect class="fond-numero" x="([^"]+)" y="([^"]+)" width="([^"]+)" '
                             r'height="([^"]+)"[^>]*/>)?<text x="([^"]+)" y="([^"]+)" font-size="3" '
                             r'font-weight="bold" text-anchor="middle" fill="[^"]+">(\d+)</text>', svg):
            x, y, texte = float(m.group(6)), float(m.group(7)), m.group(8)
            demi_l = 0.6 * 3.0 * len(texte) / 2.0
            fond = None
            if m.group(1):
                fx, fy, fl, fh = (float(m.group(i)) for i in (2, 3, 4, 5))
                fond = (fx, fy, fx + fl, fy + fh)
            numeros.append((m.start(), (x - demi_l, y - 3.0, x + demi_l, y), fond, texte))
        return traces, numeros

    def test_acal1719_aucun_numero_cache_par_une_fleche_de_chaine(self):
        # P100-11 — tracée de voisin en voisin, une chaîne de 3 en rangées de 5 ne croise plus aucun
        # numéro : c'est un ordre SAISI (table rangée autrement, gardée telle quelle) qui en croise encore.
        for nombre, par_chaine, colonnes, ordre_saisi in [cas + (False,) for cas in self.CAS] + [(15, 3, 5, True)]:
            with self.subTest(modules=nombre, par_chaine=par_chaine, colonnes=colonnes, ordre_saisi=ordre_saisi):
                traces, numeros = self.fleches_et_numeros(
                    self.svg(nombre, par_chaine, colonnes, ordre_saisi=ordre_saisi))
                self.assertEqual(len(traces), nombre // par_chaine)
                self.assertEqual(len(numeros), nombre)
                croises = 0
                for rang_texte, boite, fond, texte in numeros:
                    for rang_fleche, trace in traces:
                        if not any(le_trait_croise_la_boite(a, b, boite, self.DEMI_LISERE)
                                   for a, b in zip(trace, trace[1:])):
                            continue
                        croises += 1
                        # le trait passe sur la boite : le numero est dessine apres lui, sur son fond.
                        self.assertGreater(rang_texte, rang_fleche, 'le numero %s est sous la fleche' % texte)
                        self.assertIsNotNone(fond, 'le numero %s n\'a pas de fond' % texte)
                        self.assertTrue(fond[0] <= boite[0] and fond[1] <= boite[1]
                                        and fond[2] >= boite[2] and fond[3] >= boite[3],
                                        'le fond du numero %s ne couvre pas sa boite' % texte)
                # le cas rejoue : des fleches croisent bien des numeros (le test n'est pas vide).
                if (nombre, par_chaine, colonnes, ordre_saisi) in (
                        (30, 6, 3, False), (15, 3, 5, True), (18, 9, 6, False)):
                    self.assertGreater(croises, 0)

    def test_acal1719_les_numeros_sont_tous_apres_toutes_les_fleches(self):
        for nombre, par_chaine, colonnes in self.CAS:
            with self.subTest(modules=nombre, par_chaine=par_chaine, colonnes=colonnes):
                traces, numeros = self.fleches_et_numeros(self.svg(nombre, par_chaine, colonnes))
                self.assertGreater(min(rang for rang, _b, _f, _t in numeros), max(rang for rang, _t in traces))

    def test_acal1719_le_plan_de_cablage_garde_sa_fleche(self):
        """Fleche foncee sur liseré clair par chaine ; P102-15 : chaque module porte son numero."""
        from apps.calepinage.services.documents.plan_cablage import _plan_de_cablage, _svg_de_plan_cablage

        plan = _plan_de_cablage(layout_en_grille(30, 3), chaines_de(30, 6))
        svg = _svg_de_plan_cablage(plan)
        groupes = re.findall(r'<g class="fleche-chaine".*?</g>', svg, flags=re.S)
        self.assertEqual(len(groupes), 5)
        for groupe in groupes:
            self.assertEqual(re.findall(r'<polyline[^>]*stroke="([^"]+)"[^>]*stroke-width="([^"]+)"', groupe),
                             [('#ffffff', '2.4'), ('#111111', '1.2')])
            self.assertEqual(groupe.count('<polygon'), 1)
        self.assertEqual(svg.count('class="fond-numero"'), 30)


class PlancheTeinteeParChaineTest(SimpleTestCase):
    """ACAL1726 - les modules du plan de pose A3 prennent la teinte de leur chaine
    (la meme source que l'ecran : ``couleur_de_chaine``), sans affectation le vert d'avant."""

    def svg(self, table):
        from apps.calepinage.services.planche_chaines import teinter_geometrie

        calepinage = FauxCalepinage(roof_layout=layout_six_modules())
        geometrie = teinter_geometrie(calepinage, CONTENU_POSE, table)
        return svg_de_planche(geometrie, contenu=CONTENU_POSE)

    def traits(self, svg):
        return [re.search(r'stroke="([^"]+)"', m).group(1) for m in modules_dessines(svg)]

    def test_deux_chaines_deux_teintes_et_la_legende_les_nomme(self):
        from core.electrique.schema_electrique import couleur_de_chaine

        svg = self.svg(affectation((1, ['z1#1', 'z1#2', 'z1#3']), (2, ['z1#4', 'z1#5', 'z1#6'])))
        self.assertEqual(sorted(self.traits(svg)),
                         sorted([couleur_de_chaine(1)] * 3 + [couleur_de_chaine(2)] * 3))
        self.assertNotIn('#2e7d32', self.traits(svg))
        texte = texte_de_svg(svg)
        self.assertIn('Chaîne 1 — 3 modules', texte)
        self.assertIn('Chaîne 2 — 3 modules', texte)
        self.assertNotIn('Module posé', texte)

    def test_un_module_non_raccorde_est_neutre_et_la_legende_le_dit(self):
        from apps.calepinage.services.chaines import COULEUR_NON_AFFECTE

        svg = self.svg(affectation((1, ['z1#1', 'z1#2', 'z1#3', 'z1#4', 'z1#5'])))
        self.assertEqual(self.traits(svg).count(COULEUR_NON_AFFECTE), 1)
        self.assertIn('Module non raccordé à une chaîne — 1', texte_de_svg(svg))

    def test_sans_affectation_le_rendu_est_celui_d_avant(self):
        from apps.calepinage.services.planche_chaines import teinter_geometrie

        calepinage = FauxCalepinage(roof_layout=layout_six_modules())
        base = geometrie_de_planche(calepinage.roof_layout)
        for table in ([], None):
            self.assertEqual(teinter_geometrie(calepinage, CONTENU_POSE, table), base)
        svg = self.svg([])
        self.assertEqual(svg, svg_de_planche(base, contenu=CONTENU_POSE))
        self.assertEqual(self.traits(svg), ['#2e7d32'] * 6)
        self.assertIn('Module posé', texte_de_svg(svg))

    def test_les_autres_plans_ne_sont_pas_teintes(self):
        from apps.calepinage.services.planche_chaines import teinter_geometrie

        calepinage = FauxCalepinage(roof_layout=layout_six_modules())
        table = affectation((1, ['z1#1', 'z1#2', 'z1#3', 'z1#4', 'z1#5', 'z1#6']))
        base = geometrie_de_planche(calepinage.roof_layout)
        self.assertEqual(teinter_geometrie(calepinage, CONTENU_IMPLANTATION, table), base)
