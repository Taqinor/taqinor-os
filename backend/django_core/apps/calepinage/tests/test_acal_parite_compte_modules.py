"""ACAL259 — UN SEUL « modules posés / kWc » dans les livrables et écrans du
module (constats C-ACAL-118, C-ACAL-035).

Le calepinage QA-CAL-RT : pan zA pavé (``geometry.count`` 30, un
``geometry.kwc`` d'OUTIL calculé à 720 W), pan zB dessiné SANS géométrie
(``neededPanels`` 6 — jamais un compte posé), fiche du module 710 Wc,
``panelWatt`` de l'outil 720. Puis un champ au sol de 340 modules.

Tous les lecteurs rendent le MÊME total, celui de
``services/mesures.py:mesures_du_document`` : 30 modules, 21,6 kWc (zB : 0,
motif « non pavé »), et 340 pour le champ au sol. Lot 69 : la puissance d'un
pan posé est celle ENREGISTRÉE avec sa pose (ici 720 W), comme la lecture du
devis ; la fiche (710 Wc) ne s'applique qu'à la repose.

Le résultat vient de la VRAIE chaîne : ``electrique.resultat_calepinage``
(``GET resultat/``, bloc ``pose`` = ``chaines.bloc_pose``, fiche du module du
cas CALX5 à 710 Wc) ; pour le champ au sol, ``bloc_pose`` sur la conception
réelle. ``selectors._mesures_variante`` est hors du périmètre de la tâche.

Run :
    python manage.py test apps.calepinage.tests.test_acal_parite_compte_modules -v2
"""
from __future__ import annotations

import copy
import hashlib
import io
import math
import re
from types import SimpleNamespace
from unittest import mock

from django.test import SimpleTestCase

from apps.calepinage.models import Calepinage
from apps.calepinage.serializers import peremption_du_calepinage
from apps.calepinage.services import (
    asbuilt, comparaison_projets, diff_versions, export_projet, journal,
    lestage, reglementaire,
)
from apps.calepinage.services.chaines import bloc_pose
from apps.calepinage.services.documents.presentation_compacte import (
    _construire_presentation,
)
from apps.calepinage.services.electrique import (
    conception_du_calepinage, enregistrer_entree, resultat_calepinage,
)
from apps.calepinage.services.mesures import (
    MOTIF_NON_PAVE, mesures_du_document,
)
from apps.crm.models import Client
from apps.ventes.models import Devis
from apps.ventes.selectors_calepinage import kwc_lu_du_layout
from apps.ventes.services import pans_du_document
from core.calepinage.pans_poses import pans_poses

from .test_acal_sld_conception_reelle import BaseConceptionReelle
from .test_api_liste import BaseApiCalepinage, url_detail
from .test_calx5_simulation import MATERIEL, REGLAGES, _Calepinage
from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS

STYLES = {'nom_affiche': 'Soleil Atlas', 'logo_url': '',
          'couleur_primaire': '', 'couleur_secondaire': ''}

#: QA-CAL-RT — zA pavé (30), zB non pavé (neededPanels 6), outil à 720 W.
QA_CAL_RT = {
    'version': 2,
    'pin': {'lat': 33.5731, 'lng': -7.5898},
    'panelWatt': 720,
    'zones': [
        {'id': 'zA', 'label': 'zA',
         'geometry': {'count': 30, 'kwc': 21.6, 'azimuthDeg': 180.0,
                      'tiltDeg': 15.0, 'family': 'surimposition'}},
        {'id': 'zB', 'label': 'zB', 'neededPanels': 6},
    ],
}

#: Un champ au sol de 340 modules (fiche 710 Wc).
SOL_340 = {
    'version': 2,
    'pin': {'lat': 33.5731, 'lng': -7.5898},
    'zones': [],
    'poseSurfaces': [{
        'id': 'champ-1', 'kind': 'sol', 'label': 'Champ sud',
        'moduleWc': 710, 'tiltDeg': 20, 'rowAzimuthDeg': 90,
        'engine': {'modules': 340},
    }],
}


def _pivot(layout):
    return _Calepinage(layout=copy.deepcopy(layout))


def _lecteurs(layout, resultat):
    """``{lecteur: (modules, kwc)}`` — ``kwc`` vaut ``...`` pour un lecteur
    qui ne publie que le compte."""
    pivot = _pivot(layout)
    pivot.resultat = resultat
    lus = {}

    totaux = _construire_presentation(
        SimpleNamespace(company=None, pk=None, titre='QA-CAL-RT',
                        roof_layout=layout, resultat=None, layout_hash='',
                        version_moteur=''),
        resultat=resultat, roof_layout=layout, svg_planche='',
        styles=STYLES)['totaux']
    lus['presentation_compacte'] = (totaux['total_modules'],
                                    totaux['total_kwc'])

    infos = reglementaire._infos_du_calepinage(
        SimpleNamespace(company=None, client=None, roof_layout=layout),
        resultat=resultat)
    lus['reglementaire'] = (infos['nombre_modules'], infos['puissance_kwc'])

    prevus, _source = asbuilt._pans_prevus(
        SimpleNamespace(roof_layout=layout))
    lus['asbuilt'] = (sum(p['modules'] for p in prevus), ...)

    masse = lestage._masse_du_layout(layout)
    lus['lestage'] = (masse['total_modules'], ...)

    lus['journal'] = (int(journal._modules(layout)), ...)

    grandeurs = diff_versions._grandeurs(SimpleNamespace(
        roof_layout=layout, resultat=resultat, version_moteur=''))
    lus['diff_versions'] = (grandeurs['modules'][1], grandeurs['kwc'][1])

    lus['comparaison_projets'] = comparaison_projets._mesures_du_calepinage(
        pivot, simule=True)

    lus['export_projet'] = (export_projet._modules_du_document(layout), ...)

    calepinage = SimpleNamespace(roof_layout=layout)
    with mock.patch('apps.ventes.selectors.peremption_layout_devis',
                    return_value={'layout_stale': None,
                                  'conception_divergente': None,
                                  'layout_nb_panneaux': 999,
                                  'calepinage_nb_panneaux': 999}):
        badge = peremption_du_calepinage(SimpleNamespace(), calepinage)
    lus['serializers'] = (badge['layout_nb_panneaux'], ...)
    return lus


class PariteCompteModulesTest(SimpleTestCase):

    def _verifier(self, lus, modules, kwc):
        self.assertEqual(len(lus), 9, sorted(lus))
        for lecteur, (compte, puissance) in lus.items():
            self.assertEqual(compte, modules, lecteur)
            if puissance is not ...:
                self.assertEqual(puissance, kwc, lecteur)

    def test_meme_total_tous_lecteurs(self):
        servi = resultat_calepinage(_pivot(QA_CAL_RT), materiel=MATERIEL,
                                    reglages=REGLAGES)
        # La vraie chaîne : 30 modules à la puissance enregistrée (720 W).
        self.assertEqual(servi['pose']['total_modules'], 30)
        self.assertEqual(servi['pose']['kwc'], 21.6)

        mesures = mesures_du_document(QA_CAL_RT, servi)
        self.assertEqual((mesures['modules'], mesures['kwc']), (30, 21.6))
        zb = next(p for p in mesures['pans'] if p['pan'] == 'zB')
        self.assertEqual((zb['modules'], zb['kwc'], zb['motif']),
                         (0, None, MOTIF_NON_PAVE))

        self._verifier(_lecteurs(QA_CAL_RT, servi), 30, 21.6)

    def test_champ_au_sol_340_partout(self):
        pivot = _pivot(SOL_340)
        conception = conception_du_calepinage(pivot, materiel=MATERIEL)[0]
        resultat = {'pose': bloc_pose(conception)}
        self.assertEqual(resultat['pose']['total_modules'], 340)

        self._verifier(_lecteurs(SOL_340, resultat), 340, 241.4)

    def test_sans_resultat_jamais_le_wattage_de_l_outil(self):
        # Pose SANS kWc enregistré ni fiche déclarée : le kWc n'est pas
        # inventé (jamais 30 × 720 W d'outil).
        sans_kwc = copy.deepcopy(QA_CAL_RT)
        del sans_kwc['zones'][0]['geometry']['kwc']
        mesures = mesures_du_document(sans_kwc)
        self.assertEqual(mesures['modules'], 30)
        self.assertIsNone(mesures['kwc'])
        # Fiche DÉCLARÉE par le document : modules × pmax de la fiche.
        avec_fiche = copy.deepcopy(sans_kwc)
        avec_fiche['modules'] = [{'id': 'm710', 'pmaxWc': 710}]
        avec_fiche['zones'][0]['geometry']['moduleId'] = 'm710'
        self.assertEqual(mesures_du_document(avec_fiche)['kwc'], 21.3)


#: ACAL1002 — un document qui porte toit pavé, pan non pavé, pose est-ouest
#: et surface de pose : chaque lecture du devis a son pan posé.
MIXTE = copy.deepcopy(QA_CAL_RT)
MIXTE['zones'].append(
    {'id': 'zEO', 'label': 'zEO', 'roofType': 'flat',
     'geometry': {'family': 'eastwest', 'azimuthDeg': 90.0, 'tiltDeg': 10.0,
                  'panelOrientation': 'landscape',
                  'panels': [{'cx': 0, 'cy': 0, 'face': 'E'},
                             {'cx': 1, 'cy': 0, 'face': 'W'}]}})
MIXTE['poseSurfaces'] = copy.deepcopy(SOL_340['poseSurfaces'])


class PansPosesTest(SimpleTestCase):
    """ACAL1002 — ``pans_poses`` (noyau) rend, pan par pan, ce que la
    lecture du devis ``pans_du_document`` compte et oriente, surfaces de
    pose comprises (déplacement sans changement de résultat)."""

    def test_pans_poses_egale_pans_du_document(self):
        for nom, document in (('QA-CAL-RT', QA_CAL_RT), ('sol 340', SOL_340),
                              ('mixte', MIXTE)):
            for toit_plat_corrige in (False, True):
                with self.subTest(document=nom,
                                  toit_plat_corrige=toit_plat_corrige):
                    devis = [
                        (p['cle'], p['modules'], p['inclinaison_deg'],
                         p['azimut_deg'])
                        for p in pans_du_document(
                            document, toit_plat_corrige=toit_plat_corrige)
                        if p['modules'] > 0]
                    noyau = [
                        (p['cle'], p['modules'], p['inclinaison_deg'],
                         p['azimut_deg'])
                        for p in pans_poses(
                            document, toit_plat_corrige=toit_plat_corrige)]
                    self.assertEqual(noyau, devis)

    def test_nature_pose_et_est_ouest(self):
        lus = {p['cle']: p for p in pans_poses(MIXTE)}
        self.assertEqual(sorted(lus), ['champ-1', 'zA', 'zEO'])  # zB non pavé
        self.assertEqual(lus['champ-1']['nature'], 'surface')
        self.assertEqual(lus['champ-1']['modules'], 340)
        self.assertEqual((lus['zEO']['nature'], lus['zEO']['pose'],
                          lus['zEO']['est_ouest'], lus['zEO']['modules']),
                         ('toit', 'paysage', True, 2))
        # Une pose non déclarée n'est jamais devinée.
        self.assertEqual((lus['zA']['pose'], lus['zA']['est_ouest']),
                         (None, False))


#: ACAL1003 — le toit plat est-ouest (forme du golden ACAL382 :
#: ``ci_toit_plat_est_ouest_chassis``, tables à 10° vers l'est) AVEC ses
#: positions, posé en paysage, sur le contour de la planche de CAL171.
def _toit_plat_est_ouest():
    from .test_cal171_planche import LAYOUT

    document = copy.deepcopy(LAYOUT)
    zone = document['zones'][0]
    zone.update({'roofType': 'flat', 'pitchDeg': 10.0,
                 'facingAzimuthDeg': 90.0})
    zone['geometry'] = {
        'family': 'eastwest', 'azimuthDeg': 90.0, 'tiltDeg': 10.0,
        'count': 4, 'panelOrientation': 'landscape',
        'origin': [-7.6, 33.5],
        'panels': [{'cx': 1.0 + 2.5 * i, 'cy': 1.0, 'face': 'EW'[i % 2]}
                   for i in range(4)]}
    return document


def _pose_et_azimut(coins):
    """La pose d'un rectangle de module (le côté le long de la rangée, le
    premier, est le grand en paysage : ``planche.coins_du_module``) et, en
    mètres, l'azimut que ce côté porte (u = (-cos az, sin az))."""
    (x0, y0), (x1, y1), (x2, y2) = coins[:3]
    rangee = math.hypot(x1 - x0, y1 - y0)
    pente = math.hypot(x2 - x1, y2 - y1)
    pose = 'paysage' if rangee > pente else 'portrait'
    azimut = math.degrees(math.atan2((y1 - y0) / rangee,
                                     -(x1 - x0) / rangee)) % 360.0
    return pose, round(azimut, 6)


def _modules_du_dxf(octets, calque):
    """Les objets du ``calque`` d'un DXF servi et les rectangles (coins en
    mètres) de ses polylignes."""
    import ezdxf

    dessin = ezdxf.read(io.StringIO(octets.decode('utf-8')))
    objets = [e for e in dessin.modelspace() if e.dxf.layer == calque]
    return objets, [[tuple(p[:2]) for p in e.get_points('xy')]
                    for e in objets if e.dxftype() == 'LWPOLYLINE']


class LivrablesCommeLeDevisTest(BaseApiCalepinage):
    """ACAL1003 — la planche A3, le DXF et le plan de câblage du MÊME
    calepinage dessinent, par les routes de production, le nombre de
    modules, la pose et l'orientation du devis (``pans_poses``, la lecture
    du devis ; mutant : la planche garde sa lecture de la pose ⇒ échec)."""

    def setUp(self):
        super().setUp()
        self.document = _toit_plat_est_ouest()
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Toit plat EO',
            roof_layout=self.document, layout_hash='e' * 64)

    def _get(self, suffixe, calepinage=None):
        servi = {'electrique': {'affectation': [
            {'module': 'z1#%d' % rang, 'pan': 'Pan Sud', 'chaine': 1,
             'onduleur': 1, 'mppt': 1, 'source': 'automatique'}
            for rang in range(1, 5)]}}
        with mock.patch(
                'apps.calepinage.services.electrique.resultat_calepinage',
                return_value=servi):
            reponse = self.api.get(
                '%s%s/' % (url_detail((calepinage or self.calepinage).pk),
                           suffixe))
        self.assertEqual(reponse.status_code, 200, suffixe)
        return reponse.content

    def test_acal1003_planche_dxf_plan_cablage_meme_compte_pose_orientation(
            self):
        from apps.calepinage.services.export_dxf import (
            CALQUE_CHAINES, CALQUE_MODULES,
        )
        from apps.calepinage.services.planche import VERT_MODULE_FOND

        devis, = pans_poses(self.document)
        self.assertEqual((devis['modules'], devis['pose'], devis['azimut_deg'],
                          devis['est_ouest']), (4, 'paysage', 90.0, True))
        # Les deux DXF (pose, câblage) : un rectangle par module du devis,
        # posé et orienté comme le devis — jamais un point ni une croix. Le
        # plan de câblage dessine SES modules (``_modules_du_plan``) sur le
        # calque des chaînes.
        for suffixe, calque in (('export.dxf', CALQUE_MODULES),
                                ('plan-cablage.dxf', CALQUE_MODULES),
                                ('plan-cablage.dxf', CALQUE_CHAINES)):
            with self.subTest(livrable=suffixe, calque=calque):
                objets, rectangles = _modules_du_dxf(self._get(suffixe),
                                                     calque)
                if calque == CALQUE_MODULES:
                    self.assertEqual(len(objets), devis['modules'])
                self.assertEqual(len(rectangles), devis['modules'])
                for coins in rectangles:
                    self.assertEqual(_pose_et_azimut(coins),
                                     (devis['pose'], devis['azimut_deg']))
        # La planche A3 : le même compte de modules, rectangles en paysage
        # (repère de la feuille : seule la pose y est comparée).
        svg = self._get('planche.svg').decode('utf-8')
        rectangles = [
            [tuple(float(c) for c in point.split(','))
             for point in points.split()]
            for points in re.findall(
                r'<polygon points="([^"]+)" fill="%s"' % VERT_MODULE_FOND,
                svg)]
        self.assertEqual(len(rectangles), devis['modules'])
        for coins in rectangles:
            self.assertEqual(_pose_et_azimut(coins)[0], devis['pose'])

    def test_acal1003_azimut_absent_du_pan_pose_lu_comme_le_devis(self):
        """Défaut 1 de tests-2 (lot 26) : ``geometry.azimuthDeg`` nul ou
        absent, orientation portée par ``facingAzimuthDeg`` ou ``aspect``.
        Avant : planche sans azimut, DXF en 4 ``POINT``, plan de câblage
        aux coins ``None``. Les trois livrables suivent le devis (90)."""
        from apps.calepinage.services.export_dxf import (
            CALQUE_CHAINES, CALQUE_MODULES,
        )
        from apps.calepinage.services.planche import VERT_MODULE_FOND

        nul = _toit_plat_est_ouest()
        nul['zones'][0]['geometry']['azimuthDeg'] = None
        aspect = _toit_plat_est_ouest()
        del aspect['zones'][0]['geometry']['azimuthDeg']
        del aspect['zones'][0]['facingAzimuthDeg']
        aspect['zones'][0]['aspect'] = -90.0
        for nom, document in (('azimuthDeg nul', nul),
                              ('aspect seul', aspect)):
            devis, = pans_poses(document)
            self.assertEqual((devis['modules'], devis['pose'],
                              devis['azimut_deg']), (4, 'paysage', 90.0), nom)
            calepinage = Calepinage.objects.create(
                company=self.company, lead_id=self.lead.pk, titre=nom,
                roof_layout=document, layout_hash='f' * 64)
            for suffixe, calque in (('export.dxf', CALQUE_MODULES),
                                    ('plan-cablage.dxf', CALQUE_MODULES),
                                    ('plan-cablage.dxf', CALQUE_CHAINES)):
                with self.subTest(document=nom, livrable=suffixe,
                                  calque=calque):
                    objets, rectangles = _modules_du_dxf(
                        self._get(suffixe, calepinage), calque)
                    self.assertNotIn('POINT', [o.dxftype() for o in objets])
                    self.assertEqual(len(rectangles), devis['modules'])
                    for coins in rectangles:
                        self.assertEqual(_pose_et_azimut(coins),
                                         (devis['pose'], devis['azimut_deg']))
            with self.subTest(document=nom, livrable='planche.svg'):
                svg = self._get('planche.svg', calepinage).decode('utf-8')
                self.assertEqual(len(re.findall(
                    r'<polygon points="[^"]+" fill="%s"' % VERT_MODULE_FOND,
                    svg)), devis['modules'])
                # Un pan Est-Ouest se dit versant par versant (jamais un seul
                # azimut) : les deux versants viennent du pan lu à 90.
                self.assertIn('versant Est : 2 panneaux', svg)
                self.assertIn('versant Ouest : 2 panneaux', svg)
                self.assertNotIn('azimut', svg.partition(
                    'ORIENTATION DES PANS')[2])


class EmpreintesPlancheTest(SimpleTestCase):
    """ACAL1003 — un document qui porte DÉJÀ son azimut (``geometry.
    azimuthDeg`` ou ``facingAzimuthDeg``) sort au bit près comme avant :
    la géométrie de planche (lue par la planche, le DXF et le plan de
    câblage) et le SVG ont la même empreinte avec la lecture du devis
    (``pans_poses``) et avec la lecture propre de la planche (``pans_poses``
    neutralisé : chaque pan retombe sur la lecture d'avant ACAL1003)."""

    @staticmethod
    def _documents():
        from .test_cal171_planche import LAYOUT

        documents = {'cal171': LAYOUT, 'est-ouest': _toit_plat_est_ouest()}
        variantes = (
            ('est-ouest, facingAzimuthDeg seul',
             _toit_plat_est_ouest(), lambda z: z['geometry'].pop('azimuthDeg')),
            ('facingAzimuthDeg contraire', LAYOUT,
             lambda z: z.update(facingAzimuthDeg=200.0)),
            ('azimut 0', LAYOUT,
             lambda z: z['geometry'].update(azimuthDeg=0)),
            ('azimut en texte', LAYOUT,
             lambda z: z['geometry'].update(azimuthDeg='180')),
            ('pose mixte', LAYOUT,
             lambda z: z['geometry'].update(panelOrientation='mixed')),
        )
        for nom, base, retouche in variantes:
            document = copy.deepcopy(base)
            retouche(document['zones'][0])
            documents[nom] = document
        vide = copy.deepcopy(LAYOUT)
        vide['zones'].append({'id': 'z2', 'label': 'Pan vide',
                              'facingAzimuthDeg': 90.0,
                              'vertices': vide['zones'][0]['vertices']})
        documents['pan non posé'] = vide
        return documents

    @staticmethod
    def _empreintes(document, toit_plat_corrige):
        from apps.calepinage.services.planche import (
            geometrie_de_planche, svg_de_planche,
        )

        geometrie = geometrie_de_planche(copy.deepcopy(document),
                                         toit_plat_corrige=toit_plat_corrige)
        return (hashlib.sha256(repr(geometrie).encode()).hexdigest(),
                hashlib.sha256(svg_de_planche(geometrie).encode())
                .hexdigest())

    def test_acal1003_document_a_azimut_au_bit_pres(self):
        for nom, document in self._documents().items():
            for toit_plat_corrige in (True, False):
                with self.subTest(document=nom,
                                  toit_plat_corrige=toit_plat_corrige):
                    devis = self._empreintes(document, toit_plat_corrige)
                    with mock.patch('apps.calepinage.services.planche.'
                                    'pans_poses', return_value=[]):
                        avant = self._empreintes(document, toit_plat_corrige)
                    self.assertEqual(devis, avant)


class PuissancePoseeTest(BaseConceptionReelle):
    """Lot 69 — dossier « type 853 » : sept 715 W désignés, cinq posés à 720 W sans module désigné
    (8,605 kWc). Résultats, documents et devis disent 8,605 ; après la repose au 715 W, 8,58. Un devis
    envoyé ne bouge pas."""

    def setUp(self):
        super().setUp()
        self.m715 = self._produit(
            nom='Module 715', type_fiche='module', vmp_v=41.6, voc_v=49.5,
            isc_a=18.6, imp_a=17.6, pmax_wc=715.0)
        self.ref = 'produit-%d' % self.m715.pk

    def _zone(self, ident, nombre, watt, designe):
        geo = {'count': nombre, 'kwc': nombre * watt / 1000,
               'azimuthDeg': 180, 'tiltDeg': 15,
               'panels': [{'cx': rang, 'cy': 0} for rang in range(nombre)]}
        if designe:
            geo['moduleId'] = self.ref
        return {'id': ident, 'label': ident, 'neededPanels': nombre,
                'facingAzimuthDeg': 180.0, 'pitchDeg': 15.0, 'geometry': geo}

    def _document(self, zones, entree):
        document = {
            'version': 2, 'pin': {'lat': 33.57, 'lng': -7.58}, 'zones': zones,
            'modules': [{'id': self.ref, 'produitId': self.m715.pk,
                         'libelle': 'Module 715', 'longueurMm': 2384,
                         'largeurMm': 1303, 'pmaxWc': 715,
                         'source': 'fiche'}],
            'panelWatt': 715,
        }
        self.calepinage.roof_layout = document
        self.calepinage.save()
        saisie = {'onduleur_produit': self.onduleur.pk,
                  'temperature_min_c': -5.0, 'temperature_max_c': 70.0,
                  'phases': 3}
        if entree is not None:
            saisie['module_produit'] = entree.pk
        enregistrer_entree(self.calepinage, saisie)
        self.calepinage.refresh_from_db()
        return document

    def _lectures(self, document):
        servi = resultat_calepinage(self.calepinage)
        conception = conception_du_calepinage(self.calepinage)[0]
        documents = mesures_du_document(document, servi)
        return {
            'resultats': bloc_pose(conception)['kwc'],
            'resultat servi': servi['pose']['kwc'],
            'documents': documents['kwc'],
            'documents sans résultat': mesures_du_document(document)['kwc'],
            'devis': round(kwc_lu_du_layout(document), 3),
        }, [ligne['kwc'] for ligne in documents['pans']]

    def test_853_un_seul_chiffre_puis_le_geste(self):
        for nom, entree in (('entrée 715', self.m715), ('entrée 710',
                                                        self.module)):
            with self.subTest(nom):
                document = self._document(
                    [self._zone('a', 7, 715, True),
                     self._zone('b', 5, 720, False)], entree)
                lus, pans = self._lectures(document)
                self.assertEqual(lus, dict.fromkeys(lus, 8.605))
                self.assertEqual(pans, [5.005, 3.6])

                document = self._document(
                    [self._zone('a', 7, 715, True),
                     self._zone('b', 5, 715, True)], entree)
                lus, pans = self._lectures(document)
                self.assertEqual(lus, dict.fromkeys(lus, 8.58))
                self.assertEqual(pans, [5.005, 3.575])

    def test_une_pose_rangee_d_avant_ne_l_emporte_pas(self):
        document = self._document(
            [self._zone('a', 7, 715, True), self._zone('b', 5, 720, False)],
            self.m715)
        rangee = {'pose': {'total_modules': 12, 'kwc': 8.58, 'pans': [
            {'modules': 7, 'kwc': 5.005}, {'modules': 5, 'kwc': 3.575}]}}
        self.assertEqual(mesures_du_document(document, rangee)['kwc'], 8.605)

    def test_le_devis_envoye_ne_bouge_pas(self):
        document = self._document(
            [self._zone('a', 7, 715, True), self._zone('b', 5, 720, False)],
            self.m715)
        devis = Devis.objects.create(
            company=self.company, reference='DEV-POSE-853', lead=self.lead,
            client=Client.objects.create(company=self.company, nom='C853'),
            statut=Devis.Statut.ENVOYE, created_by=self.user,
            etude_params={'puissance_kwc': 8.58})
        self.calepinage.devis = devis
        self.calepinage.save()
        avant = Devis.objects.filter(pk=devis.pk).values().get()
        self._lectures(document)
        self.assertEqual(Devis.objects.filter(pk=devis.pk).values().get(),
                         avant)
