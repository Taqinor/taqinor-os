"""CAL78 — le traducteur ``roof_layout`` v2 → entrée du moteur, sous garde.

CE QUI EST PROUVÉ ICI
---------------------
* un document D'OR (contour, pans, obstacles, zones d'exclusion, épingle) rend
  une entrée RÉELLEMENT acceptée par ``core/calepinage/schema.json`` — la
  validation est dérivée du fichier de schéma lui-même (clés admises, clés
  requises, énumérés), sans ``jsonschema`` qui n'est pas au ``requirements``
  du dépôt (même discipline que ``core/tests/test_calepinage_schema.py``) ;
* un document SANS kit chiffrable est REFUSÉ en nommant le champ manquant —
  jamais un repli silencieux sur les cotes du module d'un autre écran ;
* le RÉGIME DE PREUVE remonte tel quel : un obstacle venu du PLAN rend le
  document non engageable, avec le motif du moteur, mot pour mot ;
* la LATITUDE du site est déclarée dans la politique de pas (décision CAL78,
  documentée en tête de ``services/traduction.py``) et elle CHANGE réellement
  l'espacement — sans quoi la déclarer ne servirait à rien ;
* pans, obstacles et zones passent par la MÊME projection : une zone tracée
  sur un obstacle se retrouve au même endroit que lui.

Aucune base de données : ``SimpleTestCase`` (sauf la commande à blanc
ACAL1250, en fin de module, qui lit des calepinages en base).

Run :
    python manage.py test apps.calepinage.tests.test_traduction_layout -v2
"""
import io
import json
import math
import os

from django.test import SimpleTestCase, TestCase

from apps.calepinage.services.degagements import RETRAIT_ATELIER_M
from apps.calepinage.services.traduction import (
    TraductionRefusee, entree_depuis_layout,
)

CHEMIN_SCHEMA = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(
        os.path.abspath(__file__))))),
    'core', 'calepinage', 'schema.json')


def _schema():
    with io.open(CHEMIN_SCHEMA, encoding='utf-8') as fh:
        return json.load(fh)


def _document_or():
    """Le document D'OR : deux pans, un obstacle typé, une zone interdite.

    Les cotes du panneau sont PORTÉES par le document (aucun produit rattaché
    dans un test sans base) : c'est le second chemin autorisé du traducteur.
    Les coordonnées sont à Casablanca — un lieu réel, pas un (0, 0) qui
    projetterait au large du golfe de Guinée.
    """
    return {
        'version': 2,
        'pin': {'lat': 33.5, 'lng': -7.6},
        'panelWatt': 720,
        'panelLengthM': 2.278,
        'panelWidthM': 1.134,
        'activeAreaId': 'z1',
        'zones': [
            {
                'id': 'z1',
                'label': 'Pan principal',
                'roofType': 'flat',
                'vertices': _rectangle(-7.6, 33.5, 14.0, 10.0),
                'obstacles': [
                    {
                        'id': 'obs-1',
                        'centerLng': -7.6,
                        'centerLat': 33.5,
                        'lengthM': 0.8,
                        'widthM': 1.2,
                        'type': 'cheminee',
                        'heightM': 1.2,
                        'provenance': 'MESURE',
                    },
                ],
            },
            {
                'id': 'z2',
                'label': 'Pan annexe',
                'roofType': 'flat',
                'vertices': _rectangle(-7.59985, 33.5, 6.0, 6.0),
            },
        ],
        'exclusionZones': [
            {
                'id': 'zx-1',
                'nature': 'INTERDITE',
                'vertices': _rectangle(-7.59997, 33.49998, 2.0, 1.5),
                'setbackM': 0.3,
            },
        ],
    }


def _rectangle(lon0, lat0, largeur_m, hauteur_m):
    """Un rectangle en ``[[lng, lat], …]`` autour de ``(lon0, lat0)``.

    La conversion mètres → degrés est celle de ``services/zones.py``
    (``projeteur_local``) : le test et le code mesurent la même Terre.
    """
    dlon = largeur_m / ((math.pi / 180.0 * 6378137.0) * math.cos(math.radians(lat0))) / 2.0
    dlat = hauteur_m / (math.pi / 180.0 * 6378137.0) / 2.0
    return [[lon0 - dlon, lat0 - dlat], [lon0 + dlon, lat0 - dlat],
            [lon0 + dlon, lat0 + dlat], [lon0 - dlon, lat0 + dlat]]


class LeDocumentDOrEstAccepteParLeSchema(SimpleTestCase):
    """Le contrat du moteur, vérifié sur la sortie RÉELLE du traducteur."""

    def setUp(self):
        self.schema = _schema()
        self.document = entree_depuis_layout(_document_or()).document

    def test_aucune_cle_hors_du_schema(self):
        # ``additionalProperties: false`` à la racine : une clé de plus est
        # un document REFUSÉ par le moteur, pas une extension tolérée.
        admises = set(self.schema['properties'])
        self.assertFalse(set(self.document) - admises)

    def test_toutes_les_cles_requises_sont_la(self):
        for cle in self.schema['required']:
            self.assertIn(cle, self.document)

    def test_les_enumeres_du_schema_sont_respectes(self):
        defs = self.schema['$defs']
        for surface in self.document['surfaces']:
            self.assertIn(surface['type'], defs['surface']
                          ['properties']['type']['enum'])
            self.assertIn(surface['axe_rangee'], defs['surface']
                          ['properties']['axe_rangee']['enum'])
            self.assertGreaterEqual(len(surface['contour']), 3)
        for kit in self.document['kits']:
            self.assertIn(kit['orientation'],
                          defs['kit']['properties']['orientation']['enum'])
            for cle in defs['kit']['required']:
                self.assertIn(cle, kit)
        for obstacle in self.document['obstacles']:
            self.assertIn(obstacle['provenance'],
                          defs['obstacle']['properties']['provenance']['enum'])
        for zone in self.document['zones']:
            self.assertIn(zone['nature'],
                          defs['zone']['properties']['nature']['enum'])
        self.assertIn(self.document['parametres']['mode_pose'],
                      defs['parametres']['properties']['mode_pose']['enum'])

    def test_le_document_se_relit_par_le_noyau(self):
        """La preuve ultime : le noyau lui-même le désérialise."""
        from core.calepinage.serialisation import EntreeCalepinage

        entree = EntreeCalepinage.depuis_dict(self.document)
        self.assertEqual(len(entree.surfaces), 2)
        self.assertEqual(len(entree.obstacles), 1)
        self.assertEqual(len(entree.zones), 1)
        self.assertEqual(len(entree.hash_entree), 64)

    def test_les_deux_pans_gardent_leur_identifiant(self):
        self.assertEqual([s['repere'] for s in self.document['surfaces']],
                         ['z1', 'z2'])

    def test_le_retrait_de_rive_est_celui_de_l_atelier_par_defaut(self):
        rives = self.document['parametres']['rives']
        self.assertEqual(rives['laterale_m'], RETRAIT_ATELIER_M)
        self.assertEqual(rives['extremite_m'], RETRAIT_ATELIER_M)


class LeKitVientDuDocumentOuDuProduitJamaisDAilleurs(SimpleTestCase):

    def test_les_cotes_du_document_font_le_kit(self):
        kit = entree_depuis_layout(_document_or()).document['kits'][0]
        self.assertEqual(kit['module_long_m'], 2.278)
        self.assertEqual(kit['module_court_m'], 1.134)
        self.assertEqual(kit['puissance_module_wc'], 720.0)

    def test_sans_cotes_le_document_est_refuse_en_nommant_le_champ(self):
        document = _document_or()
        document.pop('panelLengthM')
        document.pop('panelWidthM')
        with self.assertRaises(TraductionRefusee) as refus:
            entree_depuis_layout(document)
        self.assertEqual(refus.exception.champ, 'panelLengthM')
        self.assertIn('les cotes du panneau', str(refus.exception))

    def test_sans_puissance_le_document_est_refuse_en_nommant_le_champ(self):
        document = _document_or()
        document.pop('panelWatt')
        with self.assertRaises(TraductionRefusee) as refus:
            entree_depuis_layout(document)
        self.assertEqual(refus.exception.champ, 'panelWatt')

    def test_aucun_repli_sur_le_kit_villa(self):
        """Le refus ne doit JAMAIS rendre un kit par défaut (720 Wc villa)."""
        from core.calepinage.types import KIT_VILLA_720

        document = _document_or()
        document.pop('panelLengthM')
        document.pop('panelWidthM')
        try:
            traduction = entree_depuis_layout(document)
        except TraductionRefusee:
            return
        self.assertNotEqual(traduction.kit.module_long_m,
                            KIT_VILLA_720.module_long_m)

    def test_les_cotes_transmises_priment_sur_celles_du_document(self):
        traduction = entree_depuis_layout(_document_or(),
                                          cotes_module=(2.384, 1.303))
        self.assertEqual(traduction.kit.module_long_m, 2.384)


class LeRegimeDePreuveRemonteTelQuel(SimpleTestCase):

    def test_un_obstacle_releve_laisse_le_compte_engageable(self):
        traduction = entree_depuis_layout(_document_or())
        self.assertTrue(traduction.engageable)
        self.assertEqual(traduction.motifs_non_engageable, ())

    def test_un_obstacle_du_plan_rend_le_compte_non_engageable(self):
        document = _document_or()
        document['zones'][0]['obstacles'][0]['provenance'] = 'PLAN'
        traduction = entree_depuis_layout(document)
        self.assertFalse(traduction.engageable)
        self.assertEqual(len(traduction.motifs_non_engageable), 1)
        self.assertIn('obs-1', traduction.motifs_non_engageable[0])

    def test_le_vocabulaire_ao_est_accepte(self):
        """``MESURE`` ≡ ``RELEVE`` : refuser l'une ferait rougir un producteur."""
        document = _document_or()
        document['zones'][0]['obstacles'][0]['provenance'] = 'MESURE_DOUTEUX'
        obstacle = entree_depuis_layout(document).document['obstacles'][0]
        self.assertEqual(obstacle['provenance'], 'RELEVE_DOUTEUX')

    def test_une_provenance_inconnue_est_refusee_en_nommant_le_champ(self):
        document = _document_or()
        document['zones'][0]['obstacles'][0]['provenance'] = 'AU_PIF'
        with self.assertRaises(TraductionRefusee) as refus:
            entree_depuis_layout(document)
        self.assertIn('provenance', refus.exception.champ)
        self.assertIn('les anciens termes de mesure restent acceptés',
                      str(refus.exception))
        self.assertNotIn('MESURE_DOUTEUX', str(refus.exception))

    def test_le_degagement_respecte_le_plancher_de_provenance(self):
        """Une provenance qui EXIGE plus que l'atelier gagne (jamais l'inverse)."""
        from core.calepinage.obstacles import degagement_par_provenance
        from core.calepinage.types import Provenance

        document = _document_or()
        obstacle_brut = document['zones'][0]['obstacles'][0]
        obstacle_brut['type'] = 'antenne'          # atelier : 0,30 m
        obstacle_brut['provenance'] = 'DEVINE'     # plancher : 0,50 m
        obstacle = entree_depuis_layout(document).document['obstacles'][0]
        self.assertEqual(obstacle['degagement_m'],
                         degagement_par_provenance(Provenance.DEVINE))

    def test_le_degagement_de_l_atelier_est_annonce_non_source(self):
        obstacle = entree_depuis_layout(
            _document_or()).document['obstacles'][0]
        self.assertEqual(obstacle['degagement_m'], 0.50)   # cheminée
        self.assertIn('non sourcée', obstacle['regle_appliquee'])

    def _cheminee(self, **champs):
        document = _document_or()
        document['zones'][0]['obstacles'][0].update(champs)
        return entree_depuis_layout(document).document['obstacles'][0]

    def test_le_degagement_propre_de_l_obstacle_remplace_la_regle(self):
        for valeur in (0, 0.1, 1.5, 5):
            with self.subTest(valeur=valeur):
                obstacle = self._cheminee(degagementM=valeur)
                self.assertEqual(obstacle['degagement_m'], valeur)
                self.assertIn('obstacle', obstacle['regle_appliquee'])
                self.assertNotIn('non sourcée', obstacle['regle_appliquee'])

    def test_la_source_portee_par_l_obstacle_est_dite(self):
        obstacle = self._cheminee(degagementM=1.5,
                                  sourceDegagement='Consigne de pose')
        self.assertIn('Consigne de pose', obstacle['regle_appliquee'])

    def test_un_degagement_propre_illisible_ou_hors_borne_est_ignore(self):
        regle = self._cheminee()
        for valeur in (None, -3, 'abc', float('nan'), 99, True):
            with self.subTest(valeur=valeur):
                self.assertEqual(self._cheminee(degagementM=valeur), regle)

    def test_le_plancher_de_provenance_prime_sur_le_degagement_propre(self):
        obstacle = self._cheminee(degagementM=0.1, provenance='DEVINE')
        self.assertEqual(obstacle['degagement_m'], 0.50)

    def test_la_contrainte_du_projet_prime_sur_le_degagement_propre(self):
        document = _document_or()
        document['zones'][0]['obstacles'][0]['degagementM'] = 0.1
        contraintes = {'degagements_m': {'cheminee': 0.8},
                       'source': {'document': 'Cahier des charges'}}
        obstacle = entree_depuis_layout(
            document,
            contraintes_site=contraintes).document['obstacles'][0]
        self.assertEqual(obstacle['degagement_m'], 0.8)


class LaLatitudeDuSiteEstDeclaree(SimpleTestCase):
    """DÉCISION CAL78 : le traducteur DÉCLARE la latitude à ``AntiOmbrage``.

    Elle est disponible (l'épingle du document), le MAJEUR correspondant est
    déjà journalisé (``core/calepinage/version.py`` 2.0.0, PV65/CAL167), et
    AUCUN golden ne bouge : l'adaptateur villa reste sans latitude.
    """

    def test_la_politique_porte_la_latitude_de_l_epingle(self):
        traduction = entree_depuis_layout(_document_or())
        self.assertEqual(traduction.latitude_deg, 33.5)
        self.assertEqual(traduction.politique.latitude_deg, 33.5)

    def test_la_latitude_change_reellement_l_espacement(self):
        """Déclarer la latitude sans effet mesurable serait un faux confort."""
        from core.calepinage.politique_pas import AntiOmbrage

        traduction = entree_depuis_layout(_document_or())
        kit = traduction.kit
        self.assertNotAlmostEqual(
            traduction.politique.pas_apres_rangee(kit, 0.0),
            AntiOmbrage().pas_apres_rangee(kit, 0.0), places=3)

    def test_la_version_du_moteur_porte_deja_ce_majeur(self):
        from core.calepinage.version import VERSION_MOTEUR, version_tuple

        self.assertGreaterEqual(version_tuple(VERSION_MOTEUR)[0], 2)

    def test_un_toit_en_pente_se_pose_affleurant(self):
        from core.calepinage.politique_pas import Affleurant

        document = _document_or()
        for pan in document['zones']:
            pan['roofType'] = 'pitched'
            pan['pitchDeg'] = 15.0
        traduction = entree_depuis_layout(document)
        self.assertIsInstance(traduction.politique, Affleurant)

    def test_chaque_pan_a_sa_politique(self):
        document = _document_or()
        document['zones'][1]['roofType'] = 'pitched'
        document['zones'][1]['pitchDeg'] = 20.0
        politiques = dict(entree_depuis_layout(document).politiques)
        self.assertEqual(politiques['z1'].code, 'ANTI_OMBRAGE')
        self.assertEqual(politiques['z2'].code, 'AFFLEURANT')

    def test_acal1250_pan_plat_neuf_a_22_degres_pose_plate_traduit_deux_fois_meme_pose(self):
        """ACAL1250 (D-ACAL-62 = tous) — un pan NEUF « Toit plat » (``roofType: 'flat'``,
        ``pitchDeg: 22`` du pan vierge), sans mode de pose déclaré : politique de toit plat
        (rangées anti-ombrage, pente 0), jamais affleurant à 22° ; le même pan déclaré en
        pente reste affleurant à 22° ; traduire deux fois ⇒ même pose."""
        document = _document_or()
        for pan in document['zones']:
            pan.pop('modePose', None)
            pan['roofType'] = 'flat'
            pan['pitchDeg'] = 22.0
        document.pop('modePoseDeclare', None)
        premiere, seconde = entree_depuis_layout(document), entree_depuis_layout(document)
        self.assertEqual({p.code for _, p in premiere.politiques}, {'ANTI_OMBRAGE'})
        self.assertEqual({s['pente_deg'] for s in premiere.document['surfaces']}, {0.0})
        self.assertEqual(premiere.document, seconde.document)
        self.assertEqual([(r, p.code) for r, p in premiere.politiques],
                         [(r, p.code) for r, p in seconde.politiques])
        for declare in ('bac_acier', 'toiture_inclinee'):   # « avec ou sans mode déclaré »
            avec_mode = entree_depuis_layout({**document, 'modePoseDeclare': declare})
            self.assertEqual({p.code for _, p in avec_mode.politiques}, {'ANTI_OMBRAGE'}, declare)
        for pan in document['zones']:
            pan['roofType'] = 'pitched'
        en_pente = entree_depuis_layout(document)
        self.assertEqual({p.code for _, p in en_pente.politiques}, {'AFFLEURANT'})
        self.assertEqual({s['pente_deg'] for s in en_pente.document['surfaces']}, {22.0})

    def test_un_toit_plat_au_curseur_garde_ses_rangees(self):
        """D-ACAL-149 — sur un toit plat, ``pitchDeg`` (22 par défaut) n'est que
        le curseur mémorisé : la pente traduite vaut 0 et le pan garde
        l'espacement anti-ombrage, jamais une pose affleurante."""
        document = _document_or()
        for pan in document['zones']:
            pan['roofType'] = 'flat'
            pan['pitchDeg'] = 22.0
        traduction = entree_depuis_layout(document)
        self.assertEqual({p.code for _, p in traduction.politiques}, {'ANTI_OMBRAGE'})
        self.assertEqual({s['pente_deg'] for s in traduction.document['surfaces']}, {0.0})


class UneSeuleProjectionPourToutLeDocument(SimpleTestCase):

    def test_la_zone_tombe_bien_sur_le_pan(self):
        """Zone et pan viennent du même repère : la zone est DANS le pan."""
        traduction = entree_depuis_layout(_document_or())
        pan = traduction.document['surfaces'][0]['contour']
        zone = traduction.document['zones'][0]['sommets']
        xmin = min(p[0] for p in pan)
        xmax = max(p[0] for p in pan)
        ymin = min(p[1] for p in pan)
        ymax = max(p[1] for p in pan)
        for x, y in zone:
            self.assertGreaterEqual(x, xmin)
            self.assertLessEqual(x, xmax)
            self.assertGreaterEqual(y, ymin)
            self.assertLessEqual(y, ymax)

    def test_le_pan_mesure_ce_qu_il_a_ete_trace(self):
        """14 m × 10 m tracés ⇒ 14 m × 10 m projetés (tolérance mm)."""
        contour = entree_depuis_layout(
            _document_or()).document['surfaces'][0]['contour']
        largeur = max(p[0] for p in contour) - min(p[0] for p in contour)
        hauteur = max(p[1] for p in contour) - min(p[1] for p in contour)
        # L'axe est-ouest (module unique plein sud) : x = est, y = nord.
        self.assertAlmostEqual(largeur, 14.0, places=2)
        self.assertAlmostEqual(hauteur, 10.0, places=2)

    def test_l_obstacle_garde_ses_dimensions(self):
        obstacle = entree_depuis_layout(
            _document_or()).document['obstacles'][0]
        self.assertAlmostEqual(obstacle['x1'] - obstacle['x0'], 1.2, places=3)
        self.assertAlmostEqual(obstacle['y1'] - obstacle['y0'], 0.8, places=3)


class LesRefusNommentToujoursLeChamp(SimpleTestCase):

    def test_un_document_sans_pan_est_refuse(self):
        with self.assertRaises(TraductionRefusee) as refus:
            entree_depuis_layout({'panelWatt': 720})
        self.assertEqual(refus.exception.champ, 'zones')

    def test_un_document_qui_n_est_pas_un_objet_est_refuse(self):
        with self.assertRaises(TraductionRefusee) as refus:
            entree_depuis_layout([])
        self.assertEqual(refus.exception.champ, 'roof_layout')

    def test_un_contour_a_deux_sommets_est_refuse(self):
        document = _document_or()
        document['zones'][0]['vertices'] = [[-7.6, 33.5], [-7.6, 33.6]]
        with self.assertRaises(TraductionRefusee) as refus:
            entree_depuis_layout(document)
        self.assertEqual(refus.exception.champ, 'zones[0].vertices')

    def test_un_obstacle_sans_centre_est_refuse(self):
        document = _document_or()
        document['zones'][0]['obstacles'][0].pop('centerLng')
        with self.assertRaises(TraductionRefusee) as refus:
            entree_depuis_layout(document)
        self.assertEqual(refus.exception.champ,
                         'zones[0].obstacles[0].centerLng')

    def test_une_zone_d_exclusion_illisible_garde_le_refus_de_cal68(self):
        document = _document_or()
        document['exclusionZones'][0]['nature'] = 'INVENTEE'
        with self.assertRaises(TraductionRefusee) as refus:
            entree_depuis_layout(document)
        self.assertEqual(refus.exception.champ, 'exclusionZones[0]')
        self.assertIn('Nature de zone inconnue', str(refus.exception))


class LesTypesDObstacleDeLAtelierSeTraduisent(SimpleTestCase):
    """ACAL498 — chaque type du menu de l'atelier rend son type moteur exact."""

    def _type_moteur(self, type_atelier):
        document = _document_or()
        document['zones'][0]['obstacles'][0]['type'] = type_atelier
        return entree_depuis_layout(
            document).document['obstacles'][0]['type_obstacle']

    def test_climatiseur_garde_corps_et_citerne(self):
        self.assertEqual(self._type_moteur('climatiseur'), 'CLIMATISEUR')
        self.assertEqual(self._type_moteur('garde_corps'), 'GARDE_CORPS')
        # Jamais de correspondance approchée : la citerne reste inconnue.
        self.assertEqual(self._type_moteur('citerne'), 'NATURE_INCONNUE')

    def test_chaque_valeur_de_l_enum_du_contrat_est_traduisible(self):
        chemin = os.path.join(
            os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
            'contract_samples', 'roof_layout_v2.schema.json')
        with io.open(chemin, encoding='utf-8') as fh:
            enum = json.load(fh)['$defs']['obstacle']['properties']['type'][
                'enum']
        for valeur in ('climatiseur', 'garde_corps', 'citerne', 'lanterneau',
                       'exutoire', 'joint_dilatation'):
            self.assertIn(valeur, enum)
        for valeur in enum:
            self.assertTrue(self._type_moteur(valeur))


def _pan_toit(roof_type, pente, modules=10, incline=None):
    """Un pan de toit POSÉ (``modules`` comptés) au curseur ``pente`` ;
    ``incline`` = ``geometry.tiltDeg`` du châssis posé (absent si ``None``)."""
    geometrie = {'count': modules, 'azimuthDeg': 180}
    if incline is not None:
        geometrie['tiltDeg'] = incline
    return {'id': 'z1', 'label': 'Pan', 'roofType': roof_type,
            'pitchDeg': pente, 'geometry': geometrie}


class LaCommandeABlancToitPlatNEcritRien(TestCase):
    """ACAL1250 (D-ACAL-62, fondateur 15/12/2026) — la commande à blanc liste
    les calepinages dont l'inclinaison des modules, la production ou les
    chaînes changeraient si un « Toit plat » à pente non nulle se calculait
    comme un toit plat, rangés libre / devis envoyé / devis accepté ou signé
    (EXCLU). Base requise (``TestCase``) : seule exception de ce module."""

    def setUp(self):
        from django.utils import timezone

        from authentication.models import Company

        from apps.calepinage.models import Calepinage
        from apps.crm.models import Client
        from apps.ventes.models import Devis, DevisSignature

        self.company = Company.objects.create(nom='Plat Co', slug='plat-co-acal1250')
        autre = Company.objects.create(nom='Autre Co', slug='autre-co-acal1250')
        client = Client.objects.create(company=self.company, nom='Client Secret')
        client_autre = Client.objects.create(company=autre, nom='Client Autre')

        numeros = iter(range(9001, 9100))

        def calepinage(pan, statut=None, signe=False, company=None, cli=None):
            company, cli = company or self.company, cli or client
            devis = None
            if statut is not None:
                devis = Devis.objects.create(
                    company=company, client=cli, statut=statut,
                    reference='DEV-202612-%04d' % next(numeros))
                if signe:
                    DevisSignature.objects.create(company=company, devis=devis,
                                                  signataire_nom='Signataire',
                                                  consentement_explicite=True,
                                                  signed_at=timezone.now())
            return Calepinage.objects.create(
                company=company, client=cli, titre='Plat', devis=devis,
                roof_layout={'version': 2, 'panelWatt': 500, 'zones': [pan]})

        self.libre = calepinage(_pan_toit('flat', 22.0))
        self.brouillon = calepinage(_pan_toit('flat', 22.0), 'brouillon')
        self.envoye = calepinage(_pan_toit('flat', 22.0), 'envoye')
        self.accepte = calepinage(_pan_toit('flat', 22.0), 'accepte')
        self.signe = calepinage(_pan_toit('flat', 22.0), 'envoye', signe=True)
        self.pente_nulle = calepinage(_pan_toit('flat', 0.0))
        self.incline = calepinage(_pan_toit('pitched', 22.0))
        self.chassis_pose = calepinage(_pan_toit('flat', 22.0, incline=15.0))
        self.non_pave = calepinage(_pan_toit('flat', 22.0, modules=0))
        self.autre_societe = calepinage(_pan_toit('flat', 22.0), company=autre,
                                        cli=client_autre)

    def _lancer(self, *arguments):
        from django.core.management import call_command

        sortie = io.StringIO()
        call_command('acal_dryrun_toit_plat', *arguments, stdout=sortie)
        return sortie.getvalue()

    @staticmethod
    def _lignes(texte):
        """``{id calepinage: (catégorie, grandeurs)}`` des lignes listées."""
        lignes = {}
        for ligne in texte.splitlines():
            if ligne.startswith('calepinage '):
                morceaux = [m.strip() for m in ligne.split('|')]
                lignes[int(morceaux[0].split()[1])] = (morceaux[2], morceaux[3])
        return lignes

    def test_sans_dry_run_refuse_en_clair(self):
        from django.core.management.base import CommandError

        with self.assertRaisesMessage(CommandError, 'ajoutez --dry-run'):
            self._lancer('--company', 'plat-co-acal1250')

    def test_societe_inconnue_refusee_en_clair(self):
        from django.core.management.base import CommandError

        with self.assertRaisesMessage(CommandError, 'société inconnue'):
            self._lancer('--dry-run', '--company', 'nulle-part')
        with self.assertRaisesMessage(CommandError, 'société inconnue'):
            self._lancer('--dry-run', '--company', '987654')

    def test_trois_categories_et_seuls_les_plats_a_pente_non_nulle(self):
        lignes = self._lignes(self._lancer('--dry-run', '--company', 'plat-co-acal1250'))
        self.assertEqual(set(lignes), {self.libre.pk, self.brouillon.pk, self.envoye.pk,
                                       self.accepte.pk, self.signe.pk})
        self.assertEqual(lignes[self.libre.pk][0], 'libre')
        self.assertEqual(lignes[self.brouillon.pk][0], 'libre')
        self.assertEqual(lignes[self.envoye.pk][0], 'devis envoyé (deviendra à resynchroniser)')
        self.assertEqual(lignes[self.accepte.pk][0], 'devis accepté ou signé (EXCLU, garde son calcul)')
        self.assertEqual(lignes[self.signe.pk][0], 'devis accepté ou signé (EXCLU, garde son calcul)')
        for categorie, grandeurs in lignes.values():
            self.assertIn('inclinaison des modules', grandeurs)
            self.assertIn('production', grandeurs)

    def test_production_non_evaluee_jamais_liste_vide(self):
        texte = self._lancer('--dry-run', '--company', 'plat-co-acal1250')
        self.assertIn('non évaluée hors ligne', texte)
        self.assertIn('5 calepinage(s) à production non évaluée hors ligne', texte)
        self.assertNotIn('aucun calepinage ne changerait', texte)

    def test_ni_reference_ni_client_ni_montant(self):
        texte = self._lancer('--dry-run')
        self.assertNotIn('DEV-', texte)
        self.assertNotIn('Client', texte)
        self.assertNotIn('MAD', texte)
        self.assertIn(self.autre_societe.pk, self._lignes(texte))

    def test_rien_n_est_ecrit_ni_appele_sur_le_reseau(self):
        import socket
        from unittest import mock

        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        from apps.calepinage.models import Calepinage
        from apps.ventes.models import Devis

        def photo():
            return (list(Calepinage.objects.order_by('pk').values()),
                    list(Devis.objects.order_by('pk').values()))

        avant = photo()
        with mock.patch.object(socket.socket, 'connect',
                               side_effect=AssertionError('appel réseau')), \
                CaptureQueriesContext(connection) as requetes:
            self._lancer('--dry-run')
        self.assertTrue(requetes.captured_queries)
        self.assertEqual([r['sql'] for r in requetes.captured_queries
                          if not r['sql'].lstrip().upper().startswith('SELECT')], [])
        self.assertEqual(photo(), avant)
