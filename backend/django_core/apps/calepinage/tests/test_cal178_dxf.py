"""CAL178 — le DXF produit se RELIT, et son calque MODULES compte juste.

L'essai est un ALLER-RETOUR : on écrit le DXF, on le relit avec ``ezdxf`` et on
compte. C'est la seule vérification qui prouve qu'un bureau d'études pourra
l'ouvrir — un fichier « écrit sans erreur » peut très bien être illisible.

Essais PURS : ni base, ni WeasyPrint. ``ezdxf`` est déjà une dépendance du
dépôt (elle n'y servait qu'en lecture) : aucune n'est ajoutée.

Run :
    python manage.py test apps.calepinage.tests.test_cal178_dxf -v2
"""
import io
import re
from types import SimpleNamespace
from unittest import mock

from django.test import SimpleTestCase

from apps.calepinage.services.apercu_dxf import svg_du_dxf
from apps.calepinage.services.export_dxf import (
    CALQUE_COTES, CALQUE_MODULES, CALQUE_NUMEROS, CALQUE_OBSTACLES, CALQUE_TOITURE, CALQUES,
    _document_dxf, _geometrie_et_modules, dxf_porte_les_chaines, exporter_dxf, octets_dxf,
)
from apps.calepinage.services.planche import geometrie_de_planche

from .test_cal171_planche import LAYOUT


def relire(octets):
    """Relit le DXF exactement comme le ferait le logiciel du client."""
    import ezdxf

    return ezdxf.read(io.StringIO(octets.decode('utf-8')))


def par_calque(document):
    compte = {}
    for entite in document.modelspace():
        compte.setdefault(entite.dxf.layer, 0)
        compte[entite.dxf.layer] += 1
    return compte


class AllerRetourDxfTest(SimpleTestCase):
    def setUp(self):
        self.geometrie = geometrie_de_planche(LAYOUT)
        self.document = relire(octets_dxf(self.geometrie))
        self.comptes = par_calque(self.document)

    def test_le_fichier_se_relit(self):
        self.assertIsNotNone(self.document.modelspace())

    def test_les_quatre_calques_sont_declares(self):
        for nom, _couleur in CALQUES:
            self.assertIn(nom, self.document.layers,
                          'calque « %s » absent' % nom)

    def test_le_calque_modules_porte_exactement_les_modules_du_layout(self):
        poses = sum(len(pan['modules']) for pan in self.geometrie['pans'])
        self.assertEqual(poses, 2)
        self.assertEqual(self.comptes.get(CALQUE_MODULES), poses)

    def test_la_toiture_ne_double_pas_un_pan_egal_au_contour(self):
        # ACAL604 — dans LAYOUT, le pan EST le contour : une seule polyligne.
        self.assertEqual(self.comptes.get(CALQUE_TOITURE), 1)

    def test_un_pan_distinct_du_contour_est_conserve(self):
        geometrie = dict(self.geometrie)
        pan = dict(geometrie['pans'][0])
        pan['points'] = [(x + 1.0, y) for x, y in pan['points']]
        geometrie['pans'] = [pan]
        comptes = par_calque(relire(octets_dxf(geometrie)))
        self.assertEqual(comptes.get(CALQUE_TOITURE), 2)

    def test_les_obstacles_sont_sur_leur_calque(self):
        self.assertEqual(self.comptes.get(CALQUE_OBSTACLES), 1)

    def test_les_cotes_sont_sur_leur_calque_et_en_metres(self):
        # Deux lignes de cote + leurs deux textes.
        self.assertEqual(self.comptes.get(CALQUE_COTES), 4)
        textes = [e.dxf.text for e in self.document.modelspace()
                  if e.dxftype() == 'TEXT']
        self.assertTrue(textes)
        for texte in textes:
            self.assertTrue(texte.endswith(' m'), texte)

    def test_l_unite_du_dessin_est_le_metre(self):
        from ezdxf import units

        self.assertEqual(self.document.header['$INSUNITS'], units.M)

    def test_la_geometrie_est_a_l_echelle_du_terrain(self):
        # Le contour relu mesure une dizaine de mètres, pas un degré.
        contour = [e for e in self.document.modelspace()
                   if e.dxf.layer == CALQUE_TOITURE][0]
        points = [(p[0], p[1]) for p in contour.get_points()]
        largeur = max(p[0] for p in points) - min(p[0] for p in points)
        self.assertGreater(largeur, 5.0)
        self.assertLess(largeur, 30.0)


class DxfPorteLesChainesTest(SimpleTestCase):
    """Lot 69 — l'indicateur de la liste des sorties lit les modules du MÊME DXF que l'export."""

    def setUp(self):
        self.calepinage = SimpleNamespace(roof_layout=LAYOUT)
        self.modules = _geometrie_et_modules(self.calepinage, ())[1]

    def test_sans_affectation_le_dxf_ne_porte_aucune_chaine(self):
        self.assertFalse(dxf_porte_les_chaines(self.calepinage, ()))

    def test_une_affectation_donne_la_chaine_au_dxf(self):
        affectation = [{'module': self.modules[0]['module'], 'chaine': 'CHZZ9'}]
        self.assertTrue(dxf_porte_les_chaines(self.calepinage, affectation))
        # D-ACAL-315 — le fichier porte le numéro AFFICHÉ (rang 1..n), jamais l'identifiant interne.
        octets = exporter_dxf(self.calepinage, affectation=affectation)
        self.assertEqual(chaines_ecrites_dans(octets), [('attribut', '1')])
        self.assertNotIn('CHZZ9', octets.decode('utf-8'))
        self.assertEqual(chaines_ecrites_dans(exporter_dxf(self.calepinage, affectation=())), [])

    def test_acal2154_sans_table_passee_l_indicateur_lit_celle_de_l_export(self):
        """La liste des sorties n'en passe aucune : la table lue est ``affectation_pour_dxf``, celle que
        la vue d'export donne à ``exporter_dxf``."""
        affectation = [{'module': self.modules[0]['module'], 'chaine': 'CHZZ9'}]
        with mock.patch('apps.calepinage.services.export_dxf.affectation_pour_dxf',
                        return_value=affectation) as lue:
            self.assertTrue(dxf_porte_les_chaines(self.calepinage))
        lue.assert_called_once_with(self.calepinage)

    def test_sans_conception_lisible_l_indicateur_est_faux(self):
        self.assertFalse(dxf_porte_les_chaines(SimpleNamespace(roof_layout=None), ()))


def chaines_ecrites_dans(octets):
    """Les chaînes que le fichier porte RÉELLEMENT sur le calque NUMEROS, avec leur support :
    ``('attribut', c)`` pour la valeur non vide de l'attribut ``CHAINE`` d'un bloc ``MODULE_POSE``,
    ``('texte', c)`` pour le « C<chaîne> » du texte visible d'un module sans emprise.

    Lot 69 (ACAL1721, 55b35d849e) — un module sans emprise est AUSSI un bloc point ``MODULE_POSE``
    (attributs invisibles, pour la CAO) et garde son texte (L66R-G1-01) : une étiquette visible, deux
    supports. Le support est donc rendu, pour qu'un doublon sur un MÊME support reste rouge."""
    ecrites = []
    for entite in relire(octets).modelspace():
        if entite.dxf.layer != CALQUE_NUMEROS:
            continue
        if entite.dxftype() == 'INSERT':
            ecrites += [('attribut', a.dxf.text) for a in entite.attribs if a.dxf.tag == 'CHAINE' and a.dxf.text]
        elif entite.dxftype() == 'TEXT':
            ecrites += [('texte', mot[1:]) for mot in entite.dxf.text.split() if mot.startswith('C') and len(mot) > 1]
    return sorted(ecrites)


class IndicateurAccordeAuFichierTest(SimpleTestCase):
    """Lot 70 (ACAL2154) — ``dxf_porte_les_chaines`` dit ce que le FICHIER contient, avec et sans chaînes,
    pour un module à emprise (attribut) comme pour un module sans emprise (texte). Une seule règle,
    ``_chaine_ecrite``, sert l'écriture du calque et l'indicateur."""

    def verifier(self, layout, supports):
        calepinage = SimpleNamespace(roof_layout=layout)
        modules = _geometrie_et_modules(calepinage, ())[1]
        self.assertTrue(modules)
        # Sans chaîne : le fichier ne porte aucune valeur, l'indicateur est faux.
        self.assertEqual(chaines_ecrites_dans(exporter_dxf(calepinage, affectation=())), [])
        self.assertFalse(dxf_porte_les_chaines(calepinage, ()))
        # Chaîne vide : ni écrite ni annoncée.
        vide = [{'module': modules[0]['module'], 'chaine': ''}]
        self.assertEqual(chaines_ecrites_dans(exporter_dxf(calepinage, affectation=vide)), [])
        self.assertFalse(dxf_porte_les_chaines(calepinage, vide))
        # Une chaîne : écrite dans le fichier sous son numéro affiché (D-ACAL-315 : rang 1..n), annoncée.
        une = [{'module': modules[0]['module'], 'chaine': 'CHZZ9'}]
        self.assertEqual(chaines_ecrites_dans(exporter_dxf(calepinage, affectation=une)),
                         [(support, '1') for support in supports])
        self.assertTrue(dxf_porte_les_chaines(calepinage, une))

    def test_module_a_emprise_attribut_chaine(self):
        self.verifier(LAYOUT, ('attribut',))

    def test_module_sans_emprise_texte_chaine(self):
        layout = dict(LAYOUT)
        layout.pop('panelWatt', None)
        # Le texte visible ET l'attribut (invisible) du bloc point, une fois chacun.
        self.verifier(layout, ('attribut', 'texte'))


class ModuleSansEmpriseTest(SimpleTestCase):
    """Sans emprise SOURCÉE, un module reste un POINT — jamais un rectangle."""

    def setUp(self):
        layout = dict(LAYOUT)
        layout.pop('panelWatt', None)
        self.geometrie = geometrie_de_planche(layout)
        self.document = _document_dxf(self.geometrie)

    def test_les_modules_sont_des_points(self):
        self.assertIsNone(self.geometrie['module_m'])
        types = {e.dxftype() for e in self.document.modelspace()
                 if e.dxf.layer == CALQUE_MODULES}
        self.assertEqual(types, {'POINT'})

    def test_le_compte_reste_juste(self):
        modules = [e for e in self.document.modelspace()
                   if e.dxf.layer == CALQUE_MODULES]
        self.assertEqual(len(modules), 2)


class CotesDuToitSeulDxfTest(SimpleTestCase):
    """ACAL603 — le DXF cote le toit seul, jamais la boîte avec obstacles."""

    def test_un_obstacle_hors_rive_ne_change_pas_les_cotes(self):
        from apps.calepinage.services.planche import texte_de_longueur

        from .test_cal171_planche import _layout_avec_obstacles_hors_rive

        geometrie = geometrie_de_planche(_layout_avec_obstacles_hors_rive())
        document = relire(octets_dxf(geometrie))
        textes = sorted(e.dxf.text for e in document.modelspace()
                        if e.dxftype() == 'TEXT')
        x0, y0, x1, y1 = geometrie['etendue_toit']
        self.assertEqual(textes, sorted([texte_de_longueur(x1 - x0),
                                         texte_de_longueur(y1 - y0)]))
        e0, f0, e1, f1 = geometrie['etendue']
        self.assertNotIn(texte_de_longueur(e1 - e0), textes)


class EmpriseVraieDxfTest(SimpleTestCase):
    """ACAL604 — chaque module du DXF a l'emprise vraie, sans recouvrement."""

    def test_48_modules_portrait_donnent_48_polylignes_de_1_303_m(self):
        from .test_cal171_planche import (
            _layout_de_48_modules, _se_recouvrent,
        )

        geometrie = geometrie_de_planche(_layout_de_48_modules('portrait'))
        modules = [e for e in relire(octets_dxf(geometrie)).modelspace()
                   if e.dxf.layer == CALQUE_MODULES]
        self.assertEqual(len(modules), 48)
        carres = [[(p[0], p[1]) for p in e.get_points()] for e in modules]
        for carre in carres:
            largeur = max(p[0] for p in carre) - min(p[0] for p in carre)
            self.assertAlmostEqual(largeur, 1.303, places=3)
        for i, a in enumerate(carres):
            for b in carres[i + 1:]:
                self.assertFalse(_se_recouvrent(a, b))


class ApercuDuDxfTest(SimpleTestCase):
    """ACAL1307 — l'image d'aperçu est rendue depuis les OCTETS du fichier téléchargé, jamais d'un dessin à part."""

    def setUp(self):
        self.octets = octets_dxf(geometrie_de_planche(LAYOUT))

    def _document_modifie(self, geste):
        document = relire(self.octets)
        geste(document)
        tampon = io.StringIO()
        document.write(tampon)
        return tampon.getvalue().encode('utf-8')

    def _traits(self, octets):
        """Le nombre de formes dessinées, lu dans le SVG."""
        svg = svg_du_dxf(octets).decode('utf-8')
        # Lu sur le texte, sans analyseur XML (bandit B314) : la racine est la
        # première balise qui n'est ni une déclaration ni un commentaire.
        racine = re.search(r'<(?![?!])(?:[\w.-]+:)?([\w.-]+)', svg)
        self.assertIsNotNone(racine)
        self.assertEqual(racine.group(1), 'svg')
        self.assertNotIn('<script', svg)
        return len(re.findall(r'<(?:[\w.-]+:)?path[\s/>]', svg))

    def test_chaque_entite_du_fichier_est_dans_l_image(self):
        complet = self._traits(self.octets)
        for calque in (CALQUE_TOITURE, CALQUE_MODULES, CALQUE_COTES):
            with self.subTest(calque=calque):
                def retirer(document, calque=calque):
                    espace = document.modelspace()
                    for entite in list(espace.query('*[layer=="%s"]' % calque)):
                        espace.delete_entity(entite)
                self.assertLess(self._traits(self._document_modifie(retirer)), complet)

    def test_une_entite_de_plus_dans_le_fichier_se_voit(self):
        def ajouter(document):
            document.modelspace().add_circle((0, 0), 1.0)
        self.assertGreater(self._traits(self._document_modifie(ajouter)), self._traits(self.octets))
