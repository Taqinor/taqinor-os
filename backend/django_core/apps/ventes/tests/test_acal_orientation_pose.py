"""ACAL58 — l'orientation POSÉE des modules avant la pente du toit.

Constat C-ACAL-022 (C1, S1) : un toit PLAT (``pitchDeg: 0``) portant des
tables inclinées à 10° partait à PVGIS à 0° — ``extract_roof_config`` ne
lisait que la pente du TOIT. ``orientation_du_pan`` (ventes/domain/geometrie.py)
lit désormais ``geometry.tiltDeg``/``azimuthDeg`` d'abord ; sans ``geometry``,
la lecture du toit est inchangée au bit près ; une pose est-ouest garde la
lecture actuelle (C-ACAL-081, non tranchée ici).

Run :
    python manage.py test apps.ventes.tests.test_acal_orientation_pose -v2
"""
import copy
from io import StringIO
from types import SimpleNamespace

from django.core.management import call_command
from django.test import SimpleTestCase, TestCase

from apps.crm.models import Client
from apps.ventes.calepinage_options import _pan_principal
from apps.ventes.domain.creation_calepinage import _calepinage_range
from apps.ventes.models import Devis
from apps.ventes.services import extract_roof_config, orientation_du_pan
from apps.ventes.tasks import zones_etude_du_devis
from authentication.models import Company


def _zone_plate_inclinee(**geo):
    geometrie = {'tiltDeg': 10, 'azimuthDeg': 180, 'family': 'south',
                 'count': 12, 'kwc': 7.44}
    geometrie.update(geo)
    return {'label': 'Toit plat', 'roofType': 'flat', 'pitchDeg': 0,
            'facingAzimuthDeg': None, 'geometry': geometrie}


def _layout(zone):
    return {'version': 1, 'pin': {'lat': 33.57, 'lng': -7.59},
            'zones': [zone]}


class OrientationPoseeTest(SimpleTestCase):
    def test_toit_plat_incline_10_part_a_10(self):
        cfg = extract_roof_config(_layout(_zone_plate_inclinee()))
        pan = cfg['pans'][0]
        self.assertEqual(pan['inclinaison_deg'], 10)
        self.assertEqual(pan['azimut_deg'], 180)       # boussole (F3)
        self.assertEqual(pan['orientation'], 'Sud')
        self.assertEqual(pan['source_orientation'], 'pose')
        self.assertEqual(cfg['inclinaison_deg'], 10)
        self.assertEqual(cfg['azimut_deg'], 180)

    def test_zone_sans_geometry_garde_le_toit_au_bit_pres(self):
        zone = {'label': 'Pan', 'roofType': 'pitched', 'pitchDeg': 30,
                'facingAzimuthDeg': 135,
                'result': {'count': 10, 'kwc': 5.5, 'areaM2': 20}}
        pan = extract_roof_config(_layout(zone))['pans'][0]
        self.assertEqual(pan['inclinaison_deg'], 30)
        self.assertEqual(pan['azimut_deg'], 135)
        self.assertEqual(pan['orientation'], 'Sud-Est')
        self.assertEqual(pan['source_orientation'], 'toit')
        # Repli ``aspect`` (PVGIS) et ``pitch`` : inchangés eux aussi.
        zone2 = {'pitch': 12, 'aspect': 0,
                 'result': {'count': 4, 'kwc': 2.0}}
        pan2 = extract_roof_config(_layout(zone2))['pans'][0]
        self.assertEqual(pan2['inclinaison_deg'], 12)
        self.assertEqual(pan2['azimut_deg'], 180.0)
        self.assertEqual(pan2['source_orientation'], 'toit')

    def test_geometry_sans_angles_garde_le_toit(self):
        zone = _zone_plate_inclinee()
        zone['geometry'] = {'count': 12, 'kwc': 7.44, 'family': 'south'}
        zone['pitchDeg'] = 5
        zone['facingAzimuthDeg'] = 170
        o = orientation_du_pan(zone)
        self.assertEqual((o['inclinaison_deg'], o['azimut_deg'],
                          o['source_orientation']), (5, 170, 'toit'))

    def test_eastwest_lit_les_deux_faces_posees(self):
        """ACAL911 (réalignement de C-ACAL-081) : une pose est-ouest lit les
        TABLES posées et porte ses deux faces ; sans face déclarée ½ / ½."""
        zone = _zone_plate_inclinee(family='eastwest', azimuthDeg=90,
                                    tiltDeg=10)
        zone['facingAzimuthDeg'] = 180
        o = orientation_du_pan(zone)
        self.assertEqual((o['inclinaison_deg'], o['azimut_deg'],
                          o['source_orientation']), (10, 90, 'pose'))
        self.assertEqual([(f['face'], f['azimut_deg'], f['part'], f['hypothese'])
                          for f in o['faces']],
                         [('E', 90.0, 0.5, True), ('W', 270.0, 0.5, True)])
        pans = extract_roof_config(_layout(zone))['pans']
        self.assertEqual([(p['azimut_deg'], p['inclinaison_deg'], p['source_orientation'])
                          for p in pans], [(90.0, 10, 'pose'), (270.0, 10, 'pose')])
        self.assertEqual(sum(p['nb_panneaux'] for p in pans), 12)

    def test_orientation_principale_pese_la_pose_est_ouest_entiere(self):
        """Critique D7 — 10 kWc est-ouest + 6 kWc sud : le pan principal est
        la pose est-ouest (son kWc ENTIER), décrite par sa face la plus forte."""
        ew = _zone_plate_inclinee(family='eastwest', azimuthDeg=90, kwc=10.0,
                                  panels=[{'cx': i, 'cy': 0, 'face': 'EW'[i % 2]}
                                          for i in range(16)])
        sud = _zone_plate_inclinee(tiltDeg=20, kwc=6.0)
        cfg = extract_roof_config({'zones': [ew, sud]})
        self.assertEqual((cfg['azimut_deg'], cfg['inclinaison_deg']), (90.0, 10))
        self.assertEqual(cfg['orientation_principale'], 'Est')
        # Un pan simple plus fort que la pose est-ouest entière gagne toujours.
        sud['geometry']['kwc'] = 12.0
        self.assertEqual(extract_roof_config({'zones': [ew, sud]})['azimut_deg'], 180)

    def test_resynchroniser_deux_fois_meme_geometrie(self):
        layout = _layout(_zone_plate_inclinee())
        premier = extract_roof_config(copy.deepcopy(layout))
        second = extract_roof_config(copy.deepcopy(layout))
        self.assertEqual(premier, second)

    def test_dry_run_compare_l_annexe_sans_pans_geometry(self):
        """Critique 22/11 (ACAL911) — sans ``_pans_geometry``, la première zone
        est-ouest : toit (≤ 14, envoyés) → tables (niveau 15) ; sud : rien."""
        from apps.ventes.management.commands.acal_dryrun_orientation import _comparer

        zone = _zone_plate_inclinee(family='eastwest', azimuthDeg=90, tiltDeg=10)
        zone['facingAzimuthDeg'] = 180
        self.assertEqual(_comparer(SimpleNamespace(roof_layout=_layout(zone))),
                         [('annexe (sans _pans_geometry)', (0, 180), (10, 90))])
        self.assertEqual(_comparer(SimpleNamespace(roof_layout=_layout(_zone_plate_inclinee()))), [])

    def test_annexe_client_d_un_champ_au_sol_dit_le_sol(self):
        """P97-02 — panneaux tous au sol, tracé de toit vide : l'annexe client dit l'orientation et la pente
        des tables posées et « sol » ; avec des modules en toiture, elle décrit toujours le toit."""
        from apps.ventes.calepinage_options import parametres_site_publics

        pan = {'label': 'Zone 2', 'orientation': 'Nord', 'azimut_deg': 0, 'inclinaison_deg': 22,
               'nb_panneaux': 0, 'kwc': 0, 'roof_type': 'pitched'}
        sol = {'kind': 'sol', 'tiltDeg': 25, 'rowAzimuthDeg': 180, 'engine': {'modules': 28}}
        layout = {'pans': [pan], 'zones': [{'roofType': 'pitched', 'neededPanels': 0}], 'poseSurfaces': [sol]}
        self.assertEqual(parametres_site_publics(None, layout), {
            'orientation_deg': 180.0, 'inclinaison_deg': 25.0, 'orientation': 'Sud', 'type_toit': 'sol'})
        # Azimut des rangées absent : la ligne d'orientation disparaît, elle n'est pas reprise du toit.
        sans_azimut = dict(layout, poseSurfaces=[{k: v for k, v in sol.items() if k != 'rowAzimuthDeg'}])
        self.assertEqual(parametres_site_publics(None, sans_azimut),
                         {'inclinaison_deg': 25.0, 'type_toit': 'sol'})
        sur_toit = dict(layout, pans=[dict(pan, nb_panneaux=6, kwc=4.2)])
        self.assertEqual(parametres_site_publics(None, sur_toit)['type_toit'], 'pitched')

    def test_annexe_client_branche_zones_lit_la_pose(self):
        pan = _pan_principal({'zones': [_zone_plate_inclinee()]})
        self.assertEqual(pan['inclinaison_deg'], 10)
        self.assertEqual(pan['azimut_deg'], 180)
        self.assertEqual(pan['roof_type'], 'flat')


def _toit_plat_vide():
    """D-ACAL-149 — toit plat au curseur (22), sans tables ni module."""
    return {'version': 2,
            'outline': [[33.5, -7.6], [33.5, -7.5999], [33.5001, -7.5999], [33.5001, -7.6]],
            'zones': [{'id': 'z1', 'label': 'Terrasse', 'roofType': 'flat', 'pitchDeg': 22,
                       'facingAzimuthDeg': 180,
                       'vertices': [[-7.6, 33.5], [-7.5999, 33.5], [-7.5999, 33.5001],
                                    [-7.6, 33.5001]]}]}


class ToitPlatAuCurseurTest(SimpleTestCase):
    """D-ACAL-149 — la lecture corrigée est OPT-IN ; par défaut, au bit près."""

    def _devis(self, ouvert, signe=None):
        import datetime

        from apps.ventes.domain.regles_calcul import COUPURE_TOIT_PLAT
        jour = datetime.datetime(*COUPURE_TOIT_PLAT, 9, 0)
        envoi = jour if ouvert else jour - datetime.timedelta(days=1)
        # D-ACAL-194 (05/12/2026) — seul un devis SIGNÉ électroniquement avant la
        # date garde la lecture d'avant : le cas fermé est signé, sauf demande.
        signe = (not ouvert) if signe is None else signe
        return SimpleNamespace(statut='envoye', date_envoi=envoi, date_creation=None,
                               regles_calcul=1, roof_layout=_toit_plat_vide(),
                               signature=object() if signe else None)

    def test_defaut_lecture_d_avant(self):
        zone = _toit_plat_vide()['zones'][0]
        o = orientation_du_pan(zone)
        self.assertEqual(o['inclinaison_deg'], 22)
        self.assertNotIn('inclinaison_supposee', o)
        cfg = extract_roof_config(_toit_plat_vide())
        self.assertEqual(cfg['inclinaison_deg'], 22)
        self.assertNotIn('suppositions', cfg)

    def test_lecture_corrigee_sans_inclinaison_et_dite(self):
        from apps.ventes.domain.geometrie import SUPPOSITION_INCLINAISON_TOIT_PLAT
        from apps.ventes.services import pans_du_document

        zone = _toit_plat_vide()['zones'][0]
        o = orientation_du_pan(zone, toit_plat_corrige=True)
        self.assertIsNone(o['inclinaison_deg'])
        self.assertTrue(o['inclinaison_supposee'])
        cfg = extract_roof_config(_toit_plat_vide(), toit_plat_corrige=True)
        # D-ACAL-168 (fondateur, 26/11/2026) — la production prend 20°, plus « aucune inclinaison ».
        self.assertEqual(cfg['inclinaison_deg'], 20)
        self.assertEqual(cfg['suppositions'], [SUPPOSITION_INCLINAISON_TOIT_PLAT])
        self.assertNotIn('inclinaison_supposee', cfg['pans'][0])
        self.assertIsNone(pans_du_document(_toit_plat_vide(), toit_plat_corrige=True)[0]['inclinaison_deg'])
        self.assertEqual(pans_du_document(_toit_plat_vide())[0]['inclinaison_deg'], 22)
        from apps.ventes.domain.geometrie import lire_layout
        self.assertEqual(lire_layout(_toit_plat_vide()).toiture['inclinaison_deg'], 22)
        self.assertEqual(lire_layout(_toit_plat_vide(), toit_plat_corrige=True).toiture['suppositions'],
                         [SUPPOSITION_INCLINAISON_TOIT_PLAT])
        # Les tables posées priment toujours, et rien n'est supposé.
        pose = orientation_du_pan(_zone_plate_inclinee(), toit_plat_corrige=True)
        self.assertEqual((pose['inclinaison_deg'], 'inclinaison_supposee' in pose), (10, False))

    def test_annexe_et_planche_concordent_de_part_et_d_autre_de_la_coupure(self):
        """Le cas limite : tous les pans plats, sans tables ni module. Fermé, la
        planche et l'annexe « paramètres du site » disent 22 (ce que le client a
        reçu) ; ouvert, aucune des deux ne dit 22 (planche : pente 0 du toit ;
        annexe : inclinaison omise, la production prend le réglage société)."""
        from apps.calepinage.services.planche import geometrie_de_planche
        from apps.ventes.calepinage_options import parametres_site_publics
        from apps.ventes.domain.regles_calcul import toit_plat_ouvert

        for ouvert in (False, True):
            devis = self._devis(ouvert)
            self.assertIs(toit_plat_ouvert(devis), ouvert)
            annexe = parametres_site_publics(devis, _toit_plat_vide()) or {}
            planche = geometrie_de_planche(_toit_plat_vide(), toit_plat_corrige=toit_plat_ouvert(devis))
            pente = planche['pans'][0]['pente_deg']
            if ouvert:
                self.assertNotIn('inclinaison_deg', annexe)
                self.assertEqual(pente, 0.0)
            else:
                self.assertEqual(annexe.get('inclinaison_deg'), 22.0)
                self.assertEqual(pente, 22.0)
        # D-ACAL-194 — envoyé avant la date SANS signature électronique : la lecture d'aujourd'hui.
        envoye = self._devis(False, signe=False)
        self.assertIs(toit_plat_ouvert(envoye), True)
        self.assertNotIn('inclinaison_deg', parametres_site_publics(envoye, _toit_plat_vide()) or {})
        self.assertEqual(geometrie_de_planche(_toit_plat_vide(), toit_plat_corrige=toit_plat_ouvert(envoye))
                         ['pans'][0]['pente_deg'], 0.0)


class ToitPlatPartieDeuxTest(SimpleTestCase):
    """D-ACAL-149 (ii) / D-ACAL-168 — création et resynchro : 20° supposés pour la production, dits
    au vendeur, jamais rangés ni imprimés pour le client."""

    def _plat_avec_compte(self):
        layout = _toit_plat_vide()
        layout['zones'][0]['result'] = {'count': 10, 'kwc': 7.1, 'areaM2': 30}  # estimé, sans tables
        return layout

    def test_la_lecture_corrigee_prend_20_degres_nommes(self):
        from apps.ventes.domain.geometrie import SUPPOSITION_INCLINAISON_TOIT_PLAT
        from apps.ventes.domain.regles_calcul import INCLINAISON_TOIT_PLAT_SUPPOSEE_DEG

        self.assertEqual(INCLINAISON_TOIT_PLAT_SUPPOSEE_DEG, 20)
        cfg = extract_roof_config(self._plat_avec_compte(), toit_plat_corrige=True)
        self.assertEqual((cfg['pans'][0]['inclinaison_deg'], cfg['inclinaison_deg']), (20, 20))
        self.assertIn('20°', SUPPOSITION_INCLINAISON_TOIT_PLAT['message'])
        self.assertIn('Posez les panneaux dans le calepinage', SUPPOSITION_INCLINAISON_TOIT_PLAT['message'])
        # Un toit en pente à 22° ne change nulle part.
        pente = _toit_plat_vide()
        pente['zones'][0]['roofType'] = 'pitched'
        for corrige in (False, True):
            cfg_pente = extract_roof_config(pente, toit_plat_corrige=corrige)
            self.assertEqual((cfg_pente['inclinaison_deg'], 'suppositions' in cfg_pente), (22, False))

    def test_la_supposition_n_est_pas_rangee_et_va_au_vendeur(self):
        from apps.ventes.domain.creation_calepinage import phrases_des_suppositions, toiture_sans_suppositions
        from apps.ventes.domain.geometrie import SUPPOSITION_INCLINAISON_TOIT_PLAT

        toiture = extract_roof_config(self._plat_avec_compte(), toit_plat_corrige=True)
        stocke, etude = _calepinage_range(self._plat_avec_compte(), toiture, 7.1)
        self.assertNotIn('suppositions', etude['toiture'])
        self.assertNotIn('suppositions', toiture_sans_suppositions(toiture))
        self.assertEqual(phrases_des_suppositions(toiture), [SUPPOSITION_INCLINAISON_TOIT_PLAT['message']])
        from apps.ventes.domain.geometrie import CLE_INCLINAISON_SUPPOSEE, layout_hash

        for pan in stocke['_pans_geometry']:
            # Round 4, point 3 — seule trace : le drapeau PRIVÉ (préfixe « _ »), jamais la phrase.
            self.assertFalse({'suppositions', 'inclinaison_supposee'} & set(pan))
            self.assertIs(pan[CLE_INCLINAISON_SUPPOSEE], True)
        texte = repr(etude) + repr(stocke)
        self.assertNotIn(SUPPOSITION_INCLINAISON_TOIT_PLAT['message'], texte)
        self.assertNotIn(CLE_INCLINAISON_SUPPOSEE, repr(etude))
        # etude_params est servi au client (data['etude']) : la valeur supposée n'y est pas.
        self.assertNotIn('inclinaison_deg', etude['toiture'])
        self.assertNotIn('inclinaison_deg', etude['toiture']['pans'][0])
        self.assertEqual(stocke['_pans_geometry'][0]['inclinaison_deg'], 20)  # la production la garde
        # Hors empreintes : layout_hash et les groupes de l'étude électrique ne lisent pas le drapeau.
        from types import SimpleNamespace

        from apps.ventes.electrical_service import groupes_du_devis
        sans = dict(stocke, _pans_geometry=[{k: v for k, v in pan.items() if k != CLE_INCLINAISON_SUPPOSEE}
                                            for pan in stocke['_pans_geometry']])
        self.assertEqual(layout_hash(stocke), layout_hash(sans))
        self.assertEqual(groupes_du_devis(SimpleNamespace(roof_layout=stocke)),
                         groupes_du_devis(SimpleNamespace(roof_layout=sans)))

    def test_l_annexe_client_n_imprime_pas_l_inclinaison_supposee(self):
        from types import SimpleNamespace

        from apps.ventes.public_views import _safe_roof_layout

        # Round 4, point 3 — masqué SUR LE DRAPEAU, avec ou sans modules (le cas avec modules est celui
        # où 20° entre en production) ; jamais imprimé, ni à l'annexe ni à la 3D publique.
        for layout in (_toit_plat_vide(), self._plat_avec_compte()):
            pans = extract_roof_config(layout, toit_plat_corrige=True)['pans']
            self.assertEqual(pans[0]['inclinaison_deg'], 20)
            self.assertNotIn('inclinaison_deg', _pan_principal({'pans': pans}, toit_plat_corrige=True))
            public = _safe_roof_layout(SimpleNamespace(roof_layout=dict(layout, _pans_geometry=pans),
                                                       statut='envoye', pk=None))
            self.assertNotIn('inclinaison_deg', public['pans'][0])
            self.assertNotIn('inclinaison_deg', _pan_principal(public, toit_plat_corrige=True))
        poses = extract_roof_config(_layout(_zone_plate_inclinee()), toit_plat_corrige=True)['pans']
        self.assertEqual(_pan_principal({'pans': poses}, toit_plat_corrige=True)['inclinaison_deg'], 10)

    def test_l_etude_electrique_recoit_la_pente_de_la_production(self):
        """Point 5 — un pan plat AVEC modules et sans ``tiltDeg`` : l'étude électrique lit 20°, la
        valeur de la production, jamais 0,0 par accident (``_flottant(None, 0.0)``)."""
        from apps.ventes.electrical_service import _flottant

        pan = extract_roof_config(self._plat_avec_compte(), toit_plat_corrige=True)['pans'][0]
        self.assertGreater(pan['nb_panneaux'], 0)
        self.assertEqual(_flottant(pan['inclinaison_deg'], 0.0), 20.0)

    def test_zone_plate_vide_et_modules_au_sol_rien_n_est_suppose(self):
        """Lot 69 — la zone plate VIDE créée à l'enregistrement, tous les modules sur un champ au sol :
        aucune inclinaison supposée, la phrase « Toit plat sans tables » n'est pas servie. Le même toit
        plat portant des modules (zone comptée, ou ``result`` racine d'un toit d'avant) reste supposé."""
        from apps.ventes.domain.geometrie import CLE_INCLINAISON_SUPPOSEE, lire_layout

        sol = {'id': 's1', 'kind': 'sol', 'label': 'Parking', 'moduleWc': 600, 'tiltDeg': 25,
               'rowAzimuthDeg': 180, 'engine': {'modules': 8}}
        au_sol = dict(_toit_plat_vide(), poseSurfaces=[sol])
        cfg = extract_roof_config(au_sol, toit_plat_corrige=True)
        self.assertNotIn('suppositions', cfg)
        self.assertNotIn(CLE_INCLINAISON_SUPPOSEE, cfg['pans'][0])
        self.assertIsNone(cfg['inclinaison_deg'])
        self.assertNotIn('suppositions', lire_layout(au_sol, toit_plat_corrige=True).toiture)
        # Un champ au sol sans module ne retire rien au toit vide (lecture d'avant).
        sol_vide = dict(_toit_plat_vide(), poseSurfaces=[dict(sol, engine={'modules': 0})])
        self.assertEqual(extract_roof_config(sol_vide, toit_plat_corrige=True)['inclinaison_deg'], 20)
        # Le toit plat AVEC modules, à côté du même champ au sol : 20° supposés et dits, comme avant.
        for avec_modules in (dict(self._plat_avec_compte(), poseSurfaces=[sol]),
                             dict(_toit_plat_vide(), result={'panels': 10, 'kwc': 5.5}, poseSurfaces=[sol])):
            cfg = extract_roof_config(avec_modules, toit_plat_corrige=True)
            self.assertEqual((cfg['inclinaison_deg'], len(cfg['suppositions'])), (20, 1))

    def test_acal2159_champ_au_sol_l_inclinaison_saisie_n_est_pas_supposee(self):
        # ACAL2159 — un calepinage SANS toit (``zones`` vide), un seul champ au sol
        # de 420 modules, inclinaison et azimut 180° SAISIS : l'étude prend l'angle
        # saisi et le dit (« calepinage »), jamais « supposée » ; la fiche (toit à
        # 10°) ne s'applique pas aux modules posés au sol.
        from unittest import mock

        from apps.ventes.domain import inclinaison_residentielle as IR

        def champ(**saisie):
            return {'kind': 'sol', 'id': 'TERRAIN', 'label': 'Champ au sol',
                    'contourM': [[0, 0], [40, 0], [40, 30], [0, 30]], 'areaM2': 1200, 'terrainSlopeDeg': None,
                    'moduleLongM': 2.3, 'moduleCourtM': 1.1, 'moduleWc': 715, 'modulesParTable': 4,
                    'alleeM': None, 'engine': {'modules': 420}, **saisie}

        def plan(layout, pvgis=True):
            devis = SimpleNamespace(regles_calcul=14, date_creation=None, statut='brouillon', date_envoi=None,
                                    mode_installation='residentiel', etude_params={}, roof_layout=layout)
            toit = {'inclinaison_deg': 10, 'type_toiture': 'tuiles', 'ville': 'Bouskoura',
                    'gps_lat': None, 'gps_lng': None}
            with mock.patch('apps.crm.selectors.toiture_pour_devis', return_value=toit), \
                    mock.patch.object(IR, '_pvgis_repond', side_effect=lambda angle, *a: pvgis or angle == 20), \
                    mock.patch.object(IR, '_base_sert', return_value=False):
                return IR.plan_du_devis(devis)

        def document(*surfaces, zones=()):
            return {'version': 2, 'zones': list(zones), 'result': {'panels': 0, 'kwc': 0}, 'panelWatt': 720,
                    'poseSurfaces': list(surfaces)}
        saisi = plan(document(champ(tiltDeg=25, rowAzimuthDeg=180)))
        self.assertEqual(saisi, {'angle_deg': 25, 'source': 'calepinage'})
        self.assertNotIn('suppos', IR.LIBELLES_SOURCE[saisi['source']])
        # Le journal (panneau du lead) dit ce qui est vraiment supposé : l'orientation, pas l'angle saisi
        from apps.ventes.domain.creation_auto_residentiel import alerte_inclinaison
        ligne = alerte_inclinaison(saisi)
        # La fiche du lead ne lève rien : aucun champ désigné, la phrase dit le geste qui lève la supposition
        self.assertIsNone(ligne['champ_lead'])
        self.assertTrue(ligne['message'].startswith(
            'Production calculée à 25° (inclinaison saisie au calepinage), orientation supposée plein sud'))
        self.assertIn("relancez la simulation du calepinage puis mettez le devis à jour depuis l'atelier",
                      ligne['message'])
        self.assertNotIn('interne', ligne)
        self.assertNotIn('fiche', ligne['message'])
        self.assertEqual(plan(document(champ(tiltDeg=20, rowAzimuthDeg=180))),  # le cas du relecteur
                         {'angle_deg': 20, 'source': 'calepinage'})
        # PVGIS muet à l'angle saisi : la supposée sert, et c'est dit (jamais 20° présentés comme saisis),
        # en parlant du calepinage, pas de la fiche — relu aussi depuis le bloc rangé
        repli = plan(document(champ(tiltDeg=25, rowAzimuthDeg=180)), pvgis=False)
        self.assertEqual(repli, {'angle_deg': 20, 'source': 'supposee_pvgis_indisponible_calepinage',
                                 'inclinaison_fiche_deg': 25})
        self.assertIn('suppos', IR.LIBELLES_SOURCE[repli['source']])
        relu = IR.plan_du_bloc({'inclinaison_deg': 20, 'inclinaison_source': repli['source'],
                                'inclinaison_fiche_deg': 25})
        for message in (alerte_inclinaison(repli)['message'], alerte_inclinaison(relu)['message']):
            self.assertTrue(message.startswith('Inclinaison saisie au calepinage (25°) non appliquée'))
            self.assertNotIn('fiche', message)
        # Inclinaison ABSENTE : rien n'est saisi, la supposée sert et le dit (la fiche parle du toit)
        sans = plan(document(champ(rowAzimuthDeg=180)))
        self.assertEqual(sans, {'angle_deg': 20, 'source': 'supposee'})
        self.assertIn('supposée', IR.LIBELLES_SOURCE[sans['source']])
        # Orientation saisie franchement hors du sud : le plan la porte et la phrase la dit (vendeur seul)
        for azimut, cote in ((90, 'est'), (270, 'ouest'), (0, 'nord'), (134, 'est'), (226, 'ouest')):
            ecarte = plan(document(champ(tiltDeg=25, rowAzimuthDeg=azimut)))
            self.assertEqual(ecarte, {'angle_deg': 25, 'source': 'calepinage', 'orientation_ecartee': cote})
            ligne = alerte_inclinaison(ecarte)
            self.assertEqual(ligne['message'], 'La pose est orientée %s : cette production, calculée plein sud, '
                             "est surestimée. Relancez la simulation du calepinage puis mettez le devis à jour "
                             "depuis l'atelier." % cote)
            self.assertEqual((ligne['niveau'], ligne['interne'], ligne['champ_lead']), ('alerte', True, None))
            self.assertNotRegex(ligne['message'], r'\d')
        est_ouest = plan(document(champ(tiltDeg=25, rowAzimuthDeg=90), champ(id='B', tiltDeg=25, rowAzimuthDeg=270)))
        self.assertEqual(est_ouest['orientation_ecartee'], 'est-ouest')
        partie = plan(document(champ(tiltDeg=25, rowAzimuthDeg=90), champ(id='B', tiltDeg=25, rowAzimuthDeg=180)))
        self.assertEqual(partie['orientation_ecartee'], 'en partie est')
        # Au plus 45° du sud (sud-est, sud-ouest) ou azimut non saisi : rien n'est dit, plan inchangé
        for azimut in (180, 135, 225, 150):
            self.assertEqual(plan(document(champ(tiltDeg=25, rowAzimuthDeg=azimut))),
                             {'angle_deg': 25, 'source': 'calepinage'})
        # Relue depuis le bloc rangé, la phrase reste ; PVGIS muet : la phrase suit l'angle non appliqué
        relu = IR.plan_du_bloc({'inclinaison_deg': 25, 'inclinaison_source': 'calepinage',
                                'orientation_ecartee': 'est'})
        self.assertEqual(alerte_inclinaison(relu), alerte_inclinaison(
            {'angle_deg': 25, 'source': 'calepinage', 'orientation_ecartee': 'est'}))
        muet = alerte_inclinaison(plan(document(champ(tiltDeg=25, rowAzimuthDeg=90)), pvgis=False))
        self.assertTrue(muet['message'].startswith('Inclinaison saisie au calepinage (25°) non appliquée'))
        self.assertTrue(muet['message'].endswith('La pose est orientée est : cette production, calculée plein sud, '
                                                 "est surestimée. Relancez la simulation du calepinage puis mettez "
                                                 "le devis à jour depuis l'atelier."))
        # Le journal rangé suit : la phrase passe de l'une à l'autre sans garder ses marques
        from apps.ventes.domain.creation_auto_residentiel import journal_a_jour
        journal = {'alertes': [dict(alerte_inclinaison({'angle_deg': 25, 'source': 'calepinage',
                                                        'orientation_ecartee': 'est'}))]}
        neuf = journal_a_jour(journal, {'angle_deg': 25, 'source': 'calepinage'})
        self.assertNotIn('interne', neuf['alertes'][0])
        self.assertNotIn('niveau', neuf['alertes'][0])
        # Un TOIT qui porte des modules : chemin d'aujourd'hui (la fiche), inchangé
        toit = {'id': 'z1', 'label': 'Pan sud', 'geometry': {'count': 12}, 'tiltDeg': 30, 'azimuthDeg': 180}
        self.assertEqual(plan(document(champ(tiltDeg=25, rowAzimuthDeg=180), zones=[toit])),
                         {'angle_deg': 10, 'source': 'fiche'})
        self.assertEqual(plan({'zones': [toit]}), {'angle_deg': 10, 'source': 'fiche'})

    def test_acal2159_champ_au_sol_simule_l_angle_saisi_sert_avec_la_pose_reelle(self):
        """La base de la pose réelle sert (champ au sol simulé) : l'angle de l'étude est l'angle SAISI,
        pas les 20° supposés ; la source reste la pose réelle (aucune ligne au journal)."""
        from unittest import mock

        from apps.ventes.domain import inclinaison_residentielle as IR
        from apps.ventes.domain.creation_auto_residentiel import alerte_inclinaison

        def plan(*surfaces, pvgis=True, zones=()):
            devis = SimpleNamespace(regles_calcul=15, date_creation=None, statut='brouillon', date_envoi=None,
                                    mode_installation='residentiel', etude_params={},
                                    roof_layout={'zones': list(zones), 'poseSurfaces': list(surfaces)})
            with mock.patch.object(IR, '_lieu', return_value=(None, None, None)), \
                    mock.patch.object(IR, '_pvgis_repond', side_effect=lambda angle, *a: pvgis or angle == 20), \
                    mock.patch.object(IR, '_base_sert', return_value={'source': 'calepinage_enregistre'}):
                return IR.plan_du_devis(devis)

        sol = {'id': 's1', 'kind': 'sol', 'label': 'Champ au sol', 'moduleWc': 715, 'tiltDeg': 25,
               'rowAzimuthDeg': 90, 'engine': {'modules': 420}}
        saisi = plan(sol)
        self.assertEqual(saisi, {'angle_deg': 25, 'source': 'supposee_pose_reelle', 'inclinaison_fiche_deg': 25})
        # Rien n'est supposé ni à dire au journal (l'orientation est celle de la simulation, pas le plein sud).
        self.assertIsNone(alerte_inclinaison(saisi))
        devis = SimpleNamespace(etude_params={'etude_horaire': {'inclinaison_deg': 25}})
        self.assertEqual(IR._libelle(devis, saisi), IR.LIBELLES_SOURCE['calepinage'])
        # Inclinaison non saisie, PVGIS muet à l'angle saisi, ou toit portant des modules : comme avant.
        avant = {'angle_deg': 20, 'source': 'supposee_pose_reelle'}
        self.assertEqual(plan({k: v for k, v in sol.items() if k != 'tiltDeg'}), avant)
        self.assertEqual(plan(sol, pvgis=False), avant)
        self.assertEqual(plan(sol, zones=[{'id': 'z1', 'label': 'Pan sud', 'geometry': {'count': 12}}]), avant)
        self.assertIn('supposée', IR._libelle(devis, avant))

    def test_ligne_calepinage_sans_champ_est_rangee_relue_suivie_sans_doublon(self):
        """Réserve 73b — la ligne d'inclinaison de source ``calepinage`` n'a pas de ``champ_lead`` : elle est
        pourtant rangée à la création (par son code), suivie quand la pose revient au sud, jamais dupliquée."""
        from apps.ventes.domain.creation_auto import cles_rapides
        from apps.ventes.domain.creation_auto_residentiel import alerte_inclinaison, journal_a_jour
        est = alerte_inclinaison({'angle_deg': 25, 'source': 'calepinage', 'orientation_ecartee': 'est'})
        autre = {'code': 'sans_champ_autre', 'message': 'Une autre ligne sans champ.', 'champ_lead': None}
        rangees = cles_rapides({'alertes': [autre, est]})['journal_auto']['alertes']
        # rangée (l'autre ligne sans champ, non) ; la marque interne et le texte sont conservés
        self.assertEqual(len(rangees), 1)
        self.assertEqual((rangees[0]['code'], rangees[0]['champ_lead'], rangees[0]['interne']),
                         (est['code'], None, True))
        self.assertEqual(rangees[0]['message'], est['message'])
        # relue à la réouverture : le journal rangé contient encore la ligne telle quelle
        self.assertEqual(journal_a_jour({'alertes': rangees}, {'angle_deg': 25, 'source': 'calepinage',
                                                               'orientation_ecartee': 'est'}), None)
        # pose revenue au sud : la phrase est retirée, la ligne reste, sans doublon, sans toucher une autre ligne
        mixte = {'alertes': [dict(autre), *rangees]}
        neuf = journal_a_jour(mixte, {'angle_deg': 25, 'source': 'calepinage'})
        self.assertEqual(len(neuf['alertes']), 2)
        self.assertEqual(neuf['alertes'][0], autre)
        self.assertNotIn('interne', neuf['alertes'][1])
        self.assertNotIn('orientée', neuf['alertes'][1]['message'])
        self.assertEqual(neuf['alertes'][1]['code'], est['code'])
        # idempotent ; la pose réelle retire la ligne
        self.assertIsNone(journal_a_jour(neuf, {'angle_deg': 25, 'source': 'calepinage'}))
        retire = journal_a_jour(neuf, {'angle_deg': 25, 'source': 'supposee_pose_reelle'})
        self.assertEqual(retire['alertes'], [autre])

    def test_champ_au_sol_l_etude_electrique_nomme_la_surface_et_son_orientation(self):
        """ACAL2159 — un champ au sol (``zones=[]``) : l'étude électrique d'un brouillon porte la surface
        telle que le calepinage la nomme, son azimut et son inclinaison réels, plus « Toiture » 0°/0°.
        Un devis envoyé, un compte qui diffère des lignes, une surface sans inclinaison : comme avant."""
        from unittest import mock

        from apps.ventes.electrical_service import groupes_du_devis
        from core.electrique.types import GroupePan

        sol = {'id': 's1', 'kind': 'sol', 'label': 'Parking', 'moduleWc': 600, 'tiltDeg': 25,
               'rowAzimuthDeg': 200, 'engine': {'modules': 8}}
        nord = dict(sol, id='s2', label='Verger', tiltDeg=0, rowAzimuthDeg=0, engine={'modules': 4})
        toiture = (GroupePan(label='Toiture', nb_modules=12, azimut_deg=0.0, inclinaison_deg=0.0),)

        def groupes(layout, panneaux=12, **devis):
            devis = dict({'statut': 'brouillon', 'date_envoi': None}, **devis)
            with mock.patch('apps.ventes.services.cible_depuis_lignes', return_value={'panneaux': panneaux}):
                return groupes_du_devis(SimpleNamespace(roof_layout=layout, **devis))

        au_sol = {'version': 2, 'zones': [], 'poseSurfaces': [sol, nord]}
        self.assertEqual(groupes(au_sol), (
            GroupePan(label='Parking', nb_modules=8, azimut_deg=200.0, inclinaison_deg=25.0),
            GroupePan(label='Verger', nb_modules=4, azimut_deg=0.0, inclinaison_deg=0.0)))
        # Même orientation : UN groupe (une seule entrée MPPT), libellés distincts joints dans l'ordre.
        meme = dict(nord, tiltDeg=25, rowAzimuthDeg=200)
        self.assertEqual(groupes({'zones': [], 'poseSurfaces': [sol, meme]}), (
            GroupePan(label='Parking + Verger', nb_modules=12, azimut_deg=200.0, inclinaison_deg=25.0),))
        self.assertEqual(groupes({'zones': [], 'poseSurfaces': [sol, dict(meme, label='Parking')]})[0].label,
                         'Parking')
        # La phrase de la note de calcul nomme la surface et son orientation réelle.
        from core.electrique.chaines import RepartitionPan
        from core.electrique.note import note_de_calcul
        un = groupes({'zones': [], 'poseSurfaces': [sol]}, panneaux=8)
        entree = SimpleNamespace(module=SimpleNamespace(pmax_wc=600), onduleur=None, nb_modules=8,
                                 puissance_kwc=4.8, groupes=un)
        chaines = SimpleNamespace(fenetre=None, longueur_forcee=None, chaines=(), repartitions=(
            RepartitionPan(pan='Parking', nb_modules=8, longueur_chaine=8, nb_chaines=1, reste=0, mppt=(1,)),))
        self.assertIn("pan « Parking » (azimut 200°, inclinaison 25°) : 8 modules → 1 chaîne(s) de 8 modules "
                      "sur l'entrée MPPT 1", note_de_calcul(entree, chaines))
        # D1 — hors brouillon, la décision suit l'étude RANGÉE : sans la marque (envoyé d'avant), « Toiture ».
        self.assertEqual(groupes(au_sol, statut='envoye'), toiture)
        self.assertEqual(groupes(au_sol, date_envoi='2026-12-01', electrical_design={'source_entree': {}}), toiture)
        marque = {'source_entree': {'groupes': 'surfaces'}}
        self.assertEqual(groupes(au_sol, statut='envoye', electrical_design=marque), groupes(au_sol))
        self.assertEqual(groupes(au_sol, panneaux=10)[0].label, 'Toiture')
        sans_pente = {'zones': [], 'poseSurfaces': [{k: v for k, v in sol.items() if k != 'tiltDeg'}]}
        self.assertEqual(groupes(sans_pente, panneaux=8)[0].label, 'Toiture')
        # Un devis de toiture (``_pans_geometry``) ne change pas, surfaces de pose ou non.
        pans = [{'label': 'Pan 1', 'nb_panneaux': 12, 'azimut_deg': 180, 'inclinaison_deg': 30}]
        attendu = (GroupePan(label='Pan 1', nb_modules=12, azimut_deg=180.0, inclinaison_deg=30.0),)
        self.assertEqual(groupes({'_pans_geometry': pans}), attendu)
        self.assertEqual(groupes(dict(au_sol, _pans_geometry=pans)), attendu)

    def _au_sol_deux_options(self):
        from apps.ventes.tests.test_l_choix_avec_sld import _devis_deux_options_servables

        devis = _devis_deux_options_servables(n_panneaux=30)
        parking = {'id': 's1', 'kind': 'sol', 'label': 'Parking', 'moduleWc': 710, 'tiltDeg': 20,
                   'rowAzimuthDeg': 180, 'engine': {'modules': 20}}
        verger = dict(parking, id='s2', label='Verger', engine={'modules': 10})
        devis.roof_layout = {'zones': [], 'poseSurfaces': [parking, verger]}
        devis.statut, devis.date_envoi, devis.clauses_appliquees = 'brouillon', None, []
        return devis

    def test_champ_au_sol_l_etude_rangee_decide_apres_l_envoi(self):
        """ACAL2159 (D1) — brouillon calculé sur les surfaces, puis envoyé : l'étude rangée ne bouge
        pas au rafraîchissement et l'autre option est figée sur les MÊMES groupes. Un envoyé d'avant
        (étude « Toiture », sans marque) garde son étude et son empreinte."""
        from apps.ventes import conceptions_options as co
        from apps.ventes import electrical_service as es

        phrase = 'pan « Parking + Verger » (azimut 180°, inclinaison 20°)'
        devis = self._au_sol_deux_options()
        es.build_electrical_design(devis)
        design, empreinte = copy.deepcopy(devis.electrical_design), devis.electrical_design_hash
        self.assertIn(phrase, ' '.join(design['note']))
        devis.statut, devis.date_envoi = 'envoye', '2026-12-21'
        sans = co.figer_conceptions_des_options(devis)['sans_batterie']['design']
        self.assertIn(phrase, ' '.join(sans['note']))
        es.rafraichir_conception_electrique_devis(devis)
        es.build_electrical_design(devis)
        self.assertEqual((devis.electrical_design, devis.electrical_design_hash), (design, empreinte))
        # Envoyé d'avant le lot : étude « Toiture » rangée sans marque — inchangée, empreinte comprise.
        avant = self._au_sol_deux_options()
        avant.statut, avant.date_envoi = 'envoye', '2026-12-01'
        es.build_electrical_design(avant)
        rangee, hash_avant = copy.deepcopy(avant.electrical_design), avant.electrical_design_hash
        self.assertNotIn('groupes', rangee['source_entree'])
        self.assertIn('pan « Toiture »', ' '.join(rangee['note']))
        es.rafraichir_conception_electrique_devis(avant)
        self.assertEqual((avant.electrical_design, avant.electrical_design_hash), (rangee, hash_avant))
        toiture = co.figer_conceptions_des_options(avant)['sans_batterie']['design']
        self.assertIn('pan « Toiture »', ' '.join(toiture['note']))

    def test_champ_au_sol_brouillon_sans_etude_rangee_la_range_avant_la_bascule(self):
        """ACAL2159 (D1) — brouillon champ au sol envoyé sans étude rangée (fiche complétée après
        l'enregistrement des lignes) : l'envoi la range AVANT la bascule, marque comprise, et l'autre
        option est figée sur les mêmes surfaces que l'aperçu du brouillon. Par ``geler_document_engage`` :
        l'étude est lue à l'instant où le statut est écrit (rouge si l'appel manque ou suit la bascule)."""
        from apps.ventes import conceptions_options as co

        devis = self._au_sol_deux_options()
        self.assertIsNone(devis.electrical_design)
        vu = self._geler_jusqu_a_la_bascule(devis)
        self.assertEqual(vu['design']['source_entree']['groupes'], 'surfaces')
        self.assertTrue(vu['empreinte'])
        devis.statut, devis.date_envoi = 'envoye', '2026-12-22'
        sans = co.figer_conceptions_des_options(devis)['sans_batterie']['design']
        self.assertIn('pan « Parking + Verger » (azimut 180°, inclinaison 20°)', ' '.join(sans['note']))

    def _geler_jusqu_a_la_bascule(self, devis, *patches):
        """Passe par ``geler_document_engage`` jusqu'à l'écriture du statut, et rend l'étude en
        mémoire telle qu'elle est à cet instant (les étapes de base de la suite sont hors champ)."""
        from contextlib import ExitStack
        from unittest import mock

        from apps.ventes.domain import envoi

        class Bascule(Exception):
            pass

        vu = {}

        def bascule(update_fields):
            vu.update(statut=devis.statut, champs=update_fields, design=copy.deepcopy(devis.electrical_design),
                      empreinte=devis.electrical_design_hash)
            raise Bascule

        devis.etude_params, devis.save = {}, bascule
        with ExitStack() as pile:
            pile.enter_context(mock.patch('apps.ventes.domain.tarification.exiger_approbation_remise'))
            pile.enter_context(mock.patch('apps.ventes.horaire.productible_pose.base_a_ranger_a_l_envoi',
                                          return_value=None))
            pile.enter_context(mock.patch('apps.ventes.horaire.batterie_servie.bilan_a_ranger_a_l_envoi',
                                          return_value=None))
            for cible in patches:
                pile.enter_context(cible)
            with self.assertRaises(Bascule):
                envoi.geler_document_engage(devis, None, statut='envoye')
        self.assertEqual((vu['statut'], vu['champs']), ('envoye', ['statut', 'date_envoi']))
        return vu

    def test_champ_au_sol_etude_qui_echoue_n_arrete_pas_l_envoi(self):
        """ACAL2159 (D1) — ``build_electrical_design`` lève (erreur de base après l'écriture en
        mémoire) : le gel va jusqu'à la bascule, l'étude en mémoire est rendue telle qu'avant et
        l'échec est journalisé avec la référence du devis."""
        from unittest import mock

        from django.db import DatabaseError

        devis = self._au_sol_deux_options()

        def echoue(d, **_):
            d.electrical_design, d.electrical_design_hash = {'conformite': {}}, 'abc'
            raise DatabaseError('écriture refusée')

        with self.assertLogs('apps.ventes.services', level='WARNING') as journal:
            vu = self._geler_jusqu_a_la_bascule(
                devis, mock.patch('apps.ventes.electrical_service.build_electrical_design', side_effect=echoue))
        self.assertEqual((vu['design'], vu['empreinte']), (None, None))
        lignes = [ligne for ligne in journal.output if 'Étude électrique non rangée' in ligne]
        self.assertEqual(len(lignes), 1)
        self.assertIn('DEV-L-CHOIX-AVEC', lignes[0])

    def test_toiture_sans_etude_rangee_rien_n_est_range_a_l_envoi(self):
        """ACAL2159 (D1), portée — un brouillon de toiture sans étude rangée, pourtant dessinable :
        l'envoi ne range rien (pas d'annexe ni de schéma que l'aperçu ne montrait pas). Un champ au
        sol dont le compte diffère des lignes (repli « Toiture ») non plus."""
        from apps.ventes import electrical_service as es
        from apps.ventes.domain import envoi
        from apps.ventes.tests.test_l_choix_avec_sld import _devis_deux_options_servables

        toiture = _devis_deux_options_servables(n_panneaux=30)
        toiture.statut, toiture.date_envoi = 'brouillon', None
        self.assertTrue(es.conception_electrique_dessinable(toiture))
        envoi.ranger_etude_avant_envoi(toiture)
        self.assertEqual((toiture.electrical_design, toiture.electrical_design_hash), (None, None))
        repli = self._au_sol_deux_options()
        repli.roof_layout['poseSurfaces'][1]['engine'] = {'modules': 4}
        envoi.ranger_etude_avant_envoi(repli)
        self.assertEqual((repli.electrical_design, repli.electrical_design_hash), (None, None))


class ZonesEtudeDuDevisTest(TestCase):
    def setUp(self):
        self.co = Company.objects.create(nom='ACAL58', slug='acal58')
        self.client_ = Client.objects.create(company=self.co, nom='Plat')

    def _devis(self, reference, layout, statut=Devis.Statut.BROUILLON):
        return Devis.objects.create(
            company=self.co, client=self.client_, reference=reference,
            statut=statut, roof_layout=layout)

    def test_zones_etude_du_devis_tilt_pose(self):
        layout = _layout(_zone_plate_inclinee())
        stocke, _etude = _calepinage_range(
            layout, extract_roof_config(layout), 7.44)
        devis = self._devis('DEV-ACAL58-001', stocke)
        devis.refresh_from_db()

        zones = zones_etude_du_devis(devis)

        self.assertEqual(len(zones), 1)
        self.assertEqual(zones[0]['tilt'], 10.0)
        self.assertEqual(zones[0]['azimuth'], 0.0)   # PVGIS : 0 = Sud

    def test_devis_cree_d_un_toit_plat_sans_tables_20_degres_dits_au_vendeur(self):
        """D-ACAL-149 (ii) / D-ACAL-168 — la création lit corrigé : production à 20°, la phrase dans
        ``avertissements``, rien de la supposition dans ``etude_params`` ni ``_pans_geometry``."""
        from django.contrib.auth import get_user_model

        from apps.crm.models import Lead
        from apps.ventes.domain.geometrie import SUPPOSITION_INCLINAISON_TOIT_PLAT
        from apps.ventes.services import build_devis_from_layout
        from apps.ventes.tests.test_build_from_layout import seed_catalogue

        seed_catalogue(self.co)
        user = get_user_model().objects.create_user(username='acal149ii', password='x', role_legacy='responsable',
                                                    company=self.co)
        lead = Lead.objects.create(company=self.co, nom='Plat', prenom='Toit', email='plat149@ex.com')
        layout = _toit_plat_vide()
        layout['zones'][0]['result'] = {'count': 10, 'kwc': 5.5, 'areaM2': 30}
        layout['result'] = {'panels': 10, 'kwc': 5.5}
        journal = {}
        devis = build_devis_from_layout(layout=layout, user=user, company=self.co, lead=lead, journal=journal)
        devis.refresh_from_db()
        self.assertIn(SUPPOSITION_INCLINAISON_TOIT_PLAT['message'], journal['avertissements'])
        self.assertEqual([p['inclinaison_deg'] for p in devis.roof_layout['_pans_geometry']], [20])
        self.assertEqual(zones_etude_du_devis(devis)[0]['tilt'], 20.0)
        from apps.ventes.public_views import _safe_roof_layout

        texte = repr(devis.etude_params) + repr(devis.roof_layout.get('_pans_geometry'))
        for interdit in ("'suppositions'", "'inclinaison_supposee'", SUPPOSITION_INCLINAISON_TOIT_PLAT['message']):
            self.assertNotIn(interdit, texte)
        self.assertNotIn('inclinaison_deg', (_safe_roof_layout(devis) or {}).get('pans', [{}])[0])

    def test_dry_run_liste_le_devis_envoye_sans_le_reecrire(self):
        layout = _layout(_zone_plate_inclinee())
        ancien = dict(layout)
        # La géométrie STOCKÉE avant ACAL58 : la pente du toit (0°).
        ancien['_pans_geometry'] = [{'label': 'Toit plat', 'kwc': 7.44,
                                     'inclinaison_deg': 0,
                                     'azimut_deg': None}]
        devis = self._devis('DEV-ACAL58-ENV', ancien,
                            statut=Devis.Statut.ENVOYE)
        self._devis('DEV-ACAL58-BRO', dict(ancien))

        sortie = StringIO()
        call_command('acal_dryrun_orientation', stdout=sortie)
        texte = sortie.getvalue()

        self.assertIn('DEV-ACAL58-ENV', texte)
        self.assertNotIn('DEV-ACAL58-BRO', texte)
        self.assertIn('inclinaison 0 → 10', texte)
        self.assertIn('Devis concernés : 1', texte)
        devis.refresh_from_db()
        self.assertEqual(devis.roof_layout['_pans_geometry'][0]
                         ['inclinaison_deg'], 0)

    def test_dry_run_liste_l_annexe_d_un_envoye_sans_pans_geometry(self):
        zone = _zone_plate_inclinee(family='eastwest', azimuthDeg=90, tiltDeg=10)
        zone['facingAzimuthDeg'] = 180
        self._devis('DEV-ACAL911-ENV', _layout(zone), statut=Devis.Statut.ENVOYE)
        self._devis('DEV-ACAL911-SUD', _layout(_zone_plate_inclinee()),
                    statut=Devis.Statut.ENVOYE)

        sortie = StringIO()
        call_command('acal_dryrun_orientation', stdout=sortie)
        texte = sortie.getvalue()

        self.assertIn('DEV-ACAL911-ENV', texte)
        self.assertIn('annexe (sans _pans_geometry) : inclinaison 0 → 10, azimut 180 → 90', texte)
        self.assertNotIn('DEV-ACAL911-SUD', texte)
        self.assertIn('Devis concernés : 1', texte)
