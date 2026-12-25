"""ACAL2026 (D-ACAL-97, Q1 du 23/11 : « Same simulation, default roof ») — le plan par
défaut d'un lead sans toit tracé : un toit SUPPOSÉ (pente du lead ou la pente supposée — 20°
depuis le 03/12/2026 —, plein sud, kWc
donné) simulé par LA cascade de la pose (``simulation.simuler_calepinage``), rien d'écrit.

Météo rejouée et matériel / réglages injectés (mêmes doubles que
``test_calx5_simulation``) : aucun réseau.

Run :
    python manage.py test apps.calepinage.tests.test_plan_par_defaut -v2
"""
import json
import pathlib
import urllib.parse
from collections import Counter
from unittest import mock

from django.db import connection
from django.test import SimpleTestCase, TestCase
from django.test.utils import CaptureQueriesContext

from apps.calepinage.models import Calepinage
from apps.calepinage.services import bifacial_sheds, simulation
from apps.calepinage.services.plan_par_defaut import _pente_supposee_deg, simuler_plan_par_defaut
from apps.calepinage.tests.test_calx5_simulation import MATERIEL, REGLAGES, _ClientRejoue
from authentication.models import Company
from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS

CASABLANCA = (33.5731, -7.5898)
#: La table société de l'échauffement (profil de départ, D-ACAL-84) : sans elle ni Uc / NOCT
#: sur la fiche, l'étape « Échauffement des modules » est omise et le plan la DIT (B1).
REGLAGES_THERMIQUE = {**REGLAGES, 'simulation': {**REGLAGES['simulation'], 'thermique_par_pose': {
    'source': 'profil de départ', 'valeur': {
        'pose_libre': {'uc_w_m2k': 29, 'uv_w_m3sk': 0, 'source': 'texte'},
        'dos_isole': {'uc_w_m2k': 15, 'uv_w_m3sk': 0, 'source': 'texte'}}}}}

#: Un masque lointain dessiné au document (le plan par défaut n'en pose aucun : cas ajouté par l'essai).
HORIZON = {'source': 'saisie', 'hauteurMaxDeg': 25.0, 'points': [
    {'azimuthDeg': float(azimut), 'heightDeg': 25.0} for azimut in range(0, 360, 30)]}


class PlanParDefautTest(TestCase):
    """Plan virtuel 21,6 kWc à Casablanca : production par la cascade, pente supposée dite, 0 écriture."""

    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='Plan par défaut')

    def _plan(self, client=None, kwc=21.6, materiel=MATERIEL, reglages=REGLAGES_THERMIQUE, **kwargs):
        return simuler_plan_par_defaut(self.company, *CASABLANCA, kwc, materiel=materiel, reglages=reglages,
                                       client=client or _ClientRejoue(), **kwargs)

    def test_production_par_la_cascade_de_la_pose_et_rien_d_ecrit(self):
        avant = Calepinage.objects.count()
        with CaptureQueriesContext(connection) as requetes:
            plan = self._plan()
        ecritures = [q['sql'] for q in requetes.captured_queries
                     if q['sql'].lstrip().upper().startswith(('INSERT', 'UPDATE', 'DELETE'))]
        self.assertEqual(ecritures, [])
        self.assertEqual(Calepinage.objects.count(), avant)

        # 21,6 kWc de modules 710 Wc : 30 modules, posés sur UN pan plein sud.
        self.assertEqual(plan['nb_panneaux'], 30)
        self.assertAlmostEqual(plan['kwc'], 21.3, places=3)
        self.assertEqual(plan['azimut_deg'], 180.0)
        # LA cascade de la pose : la même simulation sur le même toit rend le même chiffre.
        pose = simulation.simuler_calepinage(
            Calepinage(company=self.company, roof_layout=plan['document'], pertes=[]), forcer=True,
            enregistrer=False, materiel=MATERIEL, reglages=REGLAGES_THERMIQUE, client=_ClientRejoue())
        total = pose['blocs']['production']['total']
        self.assertGreater(plan['production_annuelle'], 0)
        self.assertEqual(plan['production_annuelle'], total['p50_kwh'])
        self.assertEqual(plan['production_mensuelle'],
                         [m.get('p50_kwh') for m in pose['blocs']['production']['mensuel']])
        self.assertEqual(plan['version_moteur'], simulation._version_moteur())
        # ADEV155 — la complétude du total de la cascade, lue telle quelle (jamais recalculée).
        self.assertIs(plan['complete'], total['complete'] is True)
        # Rappeler rend le même résultat.
        self.assertEqual(self._plan()['production_annuelle'], plan['production_annuelle'])

    def test_pente_non_declaree_supposee_et_dite_pente_declaree_respectee(self):
        suppose = self._plan()
        self.assertEqual(suppose['pente_deg'], _pente_supposee_deg())
        self.assertEqual(_pente_supposee_deg(), 20.0)  # fondateur 03/12/2026 (30° avant)
        # (B1 — les manques de la fiche d'essai, dits à part, ne sont pas le sujet de ce test.)
        self.assertEqual([s['champ'] for s in suppose['suppositions'] if s['code'] != 'fiche_module_incomplete'],
                         ['inclinaison_deg', 'type_toiture'])
        self.assertIn('20°', suppose['suppositions'][0]['message'])
        self.assertEqual(suppose['suppositions'][0]['valeur'], 20.0)

        client = _ClientRejoue()
        declaree = self._plan(pente=18, client=client)
        self.assertEqual(declaree['pente_deg'], 18.0)
        # ACAL2045 — la pose reste supposée (dite), la pente non.
        self.assertEqual([s['code'] for s in declaree['suppositions'] if s['code'] != 'fiche_module_incomplete'],
                         ['pose_supposee'])
        self.assertEqual(declaree['document']['zones'][0]['geometry']['tiltDeg'], 18.0)
        # La météo est DEMANDÉE au plan déclaré (la réponse rejouée, elle, ne dépend pas de l'angle ;
        # 0° = la demande horizontale que la cascade fait aussi pour tout plan).
        self.assertEqual({demande['inclinaison_deg'] for demande in client.demandes} - {0.0}, {18.0})

    def test_fiche_sans_puissance_simule_a_la_taille_de_la_conception(self):
        """Correction d'ACAL2026 — la fiche du module ne porte AUCUNE puissance (« Panneau mono
        550W » de la production) : le plan prend le compte et la puissance unitaire de la
        conception (22 kWc ÷ 40 panneaux), portés dans le document comme une pose réelle
        (``modules[].pmaxWc``), et DIT ce que la fiche vide fait supposer."""
        materiel = dict(MATERIEL, module={}, designations={'module': 'Panneau mono 550W', 'onduleur': '',
                                                           'optimiseur': ''})
        plan = self._plan(materiel=materiel, nb_panneaux=40, kwc=22.0)
        self.assertEqual(plan['nb_panneaux'], 40)
        self.assertAlmostEqual(plan['kwc'], 22.0, places=3)
        self.assertGreater(plan['production_annuelle'], 0)
        # LE chemin d'une pose réelle : le même document simulé tel quel rend le même chiffre.
        self.assertEqual(plan['document']['modules'][0]['pmaxWc'], 550.0)
        pose = simulation.simuler_calepinage(
            Calepinage(company=self.company, roof_layout=plan['document'], pertes=[]), forcer=True,
            enregistrer=False, materiel=materiel, reglages=REGLAGES_THERMIQUE, client=_ClientRejoue())
        self.assertEqual(plan['production_annuelle'], pose['blocs']['production']['total']['p50_kwh'])
        # Rien d'inventé : la puissance prise de la conception et chaque étape que la fiche vide
        # empêche sont dites, le produit nommé, le champ à remplir = sa fiche technique.
        fiches = [s for s in plan['suppositions'] if s['champ'] == 'fiche_technique']
        self.assertTrue(fiches)
        self.assertEqual(fiches[0]['code'], 'puissance_module_de_la_conception')
        self.assertTrue(all('Panneau mono 550W' in s['message'] for s in fiches))
        self.assertIn('fiche_module_incomplete', {s['code'] for s in fiches})

    def test_toit_suppose_echauffement_applique_et_pose_supposee_dite(self):
        """ACAL2045 — le document du toit supposé DIT sa pose (``flush``, comme une pose réelle) :
        l'étape « Échauffement des modules » est appliquée par la table société (affleurant ⇒
        « dos isolé », châssis ⇒ « pose libre ») au lieu d'être omise, et ``suppositions`` dit la
        pose supposée avec le champ du lead à renseigner. Mutant « retirer la pose du document »
        ⇒ l'étape est omise : rouge."""
        reglages = REGLAGES_THERMIQUE

        def plan(**lead):
            rendu = simuler_plan_par_defaut(self.company, *CASABLANCA, 21.6, materiel=MATERIEL, reglages=reglages,
                                            client=_ClientRejoue(), pente=30, **lead)
            pose = simulation.simuler_calepinage(
                Calepinage(company=self.company, roof_layout=rendu['document'], pertes=[]), forcer=True,
                enregistrer=False, materiel=MATERIEL, reglages=reglages, client=_ClientRejoue())
            etapes = pose['blocs']['cascade']['etapes']
            return rendu, next(e for e in etapes if e.get('libelle') == 'Échauffement des modules')

        residentiel, etape_r = plan(type_installation='residentiel', type_toiture='tuiles')
        terrasse, etape_t = plan(type_installation='residentiel', type_toiture='terrasse_beton')
        industriel, _etape_i = plan(type_installation='industriel')
        inconnu, _etape_x = plan()
        self.assertTrue(residentiel['document']['zones'][0]['geometry']['flush'])
        self.assertFalse(terrasse['document']['zones'][0]['geometry']['flush'])
        self.assertFalse(industriel['document']['zones'][0]['geometry']['flush'])
        self.assertTrue(inconnu['document']['zones'][0]['geometry']['flush'])
        for etape in (etape_r, etape_t):
            self.assertFalse(etape.get('motif_omission'), etape)
        # Affleurant (dos isolé, Uc 15) chauffe plus que châssis (pose libre, Uc 29) : moins de production.
        self.assertLess(residentiel['production_annuelle'], terrasse['production_annuelle'])
        dites = {nom: [s for s in r['suppositions'] if s['code'] == 'pose_supposee']
                 for nom, r in (('r', residentiel), ('t', terrasse), ('i', industriel), ('x', inconnu))}
        self.assertEqual({nom: [(s['champ'], s['valeur']) for s in d] for nom, d in dites.items()},
                         {'r': [('type_toiture', 'affleurante')], 't': [('type_toiture', 'sur châssis')],
                          'i': [('type_installation', 'sur châssis')], 'x': [('type_toiture', 'affleurante')]})
        # B2 (relecture lot 5) — la phrase nomme le geste qui LÈVE la supposition : « Type de
        # toiture » seulement s'il est vide ; rempli (tuiles), ou site industriel : le toit tracé.
        # Tour 4 — vide : les DEUX gestes dans leur vrai rôle — le toit tracé confirme la pose,
        # « Type de toiture » ne la change que pour un toit plat (mutant « renseigner … ou tracer » : rouge).
        self.assertTrue(dites['x'][0]['message'].endswith(
            ': tracer le toit au calepinage pour la confirmer ; « Type de toiture » sur la fiche du lead ne la '
            'change que pour un toit plat (« Terrasse béton » : pose sur châssis).'), dites['x'][0]['message'])
        self.assertNotIn('renseigner « Type de toiture »', dites['x'][0]['message'])
        for nom in ('r', 't', 'i'):
            self.assertNotIn('Type de toiture', dites[nom][0]['message'], nom)  # mutant « phrase d'avant » : rouge
            self.assertTrue(dites[nom][0]['message'].endswith(': tracer le toit au calepinage.'), nom)

    def test_acal2045_l_appelant_du_moteur_transmet_le_type_de_toiture_a_la_pose_supposee(self):
        """ACAL2045 (C2b) — le chemin RÉEL de l'appelant du moteur,
        ``porte_calepinage.production_du_plan_par_defaut`` : le ``type_toiture`` du lead arrive à
        la pose supposée. Lead toit plat sans toit tracé ⇒ sur châssis ; tuiles ⇒ affleurante.
        Mutant « type_toiture=None » dans l'appelant ⇒ le toit plat est posé affleurant : rouge.
        Seuls le point, le matériel, les réglages et la météo sont injectés (aucun réseau)."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.calepinage.services import plan_par_defaut
        from apps.ventes.conception.porte_calepinage import production_du_plan_par_defaut

        reel = plan_par_defaut.simuler_plan_par_defaut
        recus = []

        def avec_le_cas(company, lat, lon, kwc, **kwargs):
            recus.append(kwargs)
            return reel(company, *CASABLANCA, kwc, **dict(
                kwargs, materiel=MATERIEL, reglages=REGLAGES_THERMIQUE, client=_ClientRejoue()))

        def plan(type_toiture):
            lead = SimpleNamespace(pk=None, inclinaison_deg=None, type_installation='residentiel',
                                   type_toiture=type_toiture)
            with mock.patch.object(plan_par_defaut, 'simuler_plan_par_defaut', side_effect=avec_le_cas):
                return production_du_plan_par_defaut(self.company, lead, 21.6, {})

        plat, tuiles = plan('terrasse_beton'), plan('tuiles')
        self.assertEqual([r['type_toiture'] for r in recus], ['terrasse_beton', 'tuiles'])
        self.assertFalse(plat['document']['zones'][0]['geometry']['flush'])
        self.assertTrue(tuiles['document']['zones'][0]['geometry']['flush'])
        pose = {nom: [(s['champ'], s['valeur']) for s in rendu['suppositions'] if s['code'] == 'pose_supposee']
                for nom, rendu in (('plat', plat), ('tuiles', tuiles))}
        self.assertEqual(pose, {'plat': [('type_toiture', 'sur châssis')],
                                'tuiles': [('type_toiture', 'affleurante')]})
        self.assertLess(tuiles['production_annuelle'], plat['production_annuelle'])  # dos isolé chauffe plus

    def test_fiche_a_puissance_sans_coefficient_de_temperature_echauffement_omis_dit(self):
        """B1 (relecture lot 5) — la fiche porte ``pmax_wc`` mais pas ``temp_coeff_pmax_pct_c`` :
        l'échauffement est omis ; le plan le DIT (``fiche_module_incomplete``, champ nommé) même
        sans puissance prise de la conception. Mutant « ne scanner que si la fiche n'a pas de
        puissance » ⇒ aucune supposition : rouge."""
        module = {cle: valeur for cle, valeur in MATERIEL['module'].items() if cle != 'temp_coeff_pmax_pct_c'}
        plan = self._plan(materiel=dict(MATERIEL, module=module))
        self.assertNotIn('puissance_module_de_la_conception', [s['code'] for s in plan['suppositions']])
        manques = [s for s in plan['suppositions'] if s['code'] == 'fiche_module_incomplete'
                   and 'Échauffement' in s['message']]
        self.assertEqual(len(manques), 1, plan['suppositions'])
        self.assertEqual(manques[0]['valeur'], 'fiche_module.temp_coeff_pmax_pct_c')
        self.assertIn('Coefficient de température Pmax', manques[0]['message'])
        # La fiche complète (table société de l'échauffement) : l'étape n'est pas dite manquante.
        self.assertFalse([s for s in self._plan()['suppositions'] if 'Échauffement' in s.get('message', '')])

    def test_valeur_illisible_de_la_fiche_est_un_manque_dit(self):
        """Relecture lot 5, tour 4 — la valeur BRUTE n'est plus rejugée : une fiche qui porte
        « -0,35 » (virgule), ``uc_w_m2k: 0`` sans NOCT ni table, ou une technologie faite
        d'espaces fait omettre son étape (lue par le lecteur de l'étape) ; le plan le DIT, champ
        nommé (la porte ne le sert donc pas). Mutant « champ porté = non vide » : rouge."""
        def manques(module, reglages=REGLAGES_THERMIQUE):
            plan = self._plan(materiel=dict(MATERIEL, module=dict(MATERIEL['module'], **module)), reglages=reglages)
            return [s['valeur'] for s in plan['suppositions'] if s['code'] == 'fiche_module_incomplete']

        self.assertIn('fiche_module.temp_coeff_pmax_pct_c', manques({'temp_coeff_pmax_pct_c': '-0,35'}))
        self.assertTrue(any('fiche_module.uc_w_m2k' in m for m in manques({'uc_w_m2k': 0}, reglages=REGLAGES)))
        # Technologie faite d'espaces : l'étape LID ne lit la fiche QU'AVEC une table société
        # (sans elle, elle s'omet d'abord sur `simulation.lid_par_techno`, cause réglage, pas
        # fiche) ; table posée sans ligne « inconnue » ⇒ `strip()` vide = technologie non dite ⇒
        # omise sur `fiche_module.techno_cellule`. (Avec la ligne « inconnue », l'étape applique
        # cette ligne DITE supposée — `entree.supposee`, `mention` — : rien à refuser.)
        lid = {**REGLAGES_THERMIQUE, 'simulation': {**REGLAGES_THERMIQUE['simulation'], 'lid_par_techno': {
            'source': 'profil de départ', 'valeur': {'p-type PERC': {'pct': 1.5, 'source': 'texte'}}}}}
        self.assertIn('fiche_module.techno_cellule', manques({'techno_cellule': '   '}, reglages=lid))
        self.assertNotIn('fiche_module.techno_cellule', manques({'techno_cellule': 'p-type PERC'}, reglages=lid))

    def test_seul_faux_manque_le_chainage_absent_des_etapes_mppt_et_ohmique_dc(self):
        """Le Vmp nommé par « Fenêtre MPPT » / « Pertes ohmiques DC » quand c'est le chaînage
        qui manque n'est PAS un manque de fiche (Vmp lisible par le lecteur de l'étape) ; un Vmp
        illisible l'est ; une cascade sans étape omise ne dit rien (plan servi)."""
        from apps.calepinage.services import etapes
        from apps.calepinage.services.etapes import mppt, ohmique_dc, thermique
        from apps.calepinage.services.plan_par_defaut import _suppositions_du_module

        def dites(module, *omises):
            rendu = {'blocs': {'cascade': {'etapes': [etapes.etape_omise(lib, 'Omise.', champ=champ)
                                                      for lib, champ in omises]}}}
            return [s['valeur'] for s in _suppositions_du_module(rendu, {'module': module}, 30, None)]

        lisible = dict(MATERIEL['module'])
        self.assertEqual(dites(lisible), [])  # fiche lisible, rien d'omis : servi
        for libelle in (mppt.LIBELLE, ohmique_dc.LIBELLE):
            self.assertEqual(dites(lisible, (libelle, 'fiche_module.vmp_v')), [], libelle)  # chaînage absent
            self.assertEqual(dites(dict(lisible, vmp_v='41,5'), (libelle, 'fiche_module.vmp_v')),
                             ['fiche_module.vmp_v'], libelle)  # Vmp illisible : un vrai manque
        # Le même champ nommé par une AUTRE étape n'est jamais excusé.
        self.assertEqual(dites(lisible, (thermique.LIBELLE, 'fiche_module.vmp_v')), ['fiche_module.vmp_v'])

    def test_fiche_sans_puissance_sans_compte_de_conception_refuse_comme_avant(self):
        materiel = dict(MATERIEL, module={})
        with self.assertRaises(simulation.SimulationRefusee):
            self._plan(materiel=materiel)

    def test_r44_ra3_fiche_sans_puissance_le_watt_est_lu_jamais_le_kwc_arrondi_divise(self):
        """R44 R-A3 — 3 modules de 715 W = 2,145 kWc, rangé ARRONDI 2,15 : l'ancien quotient posait un module de
        716,67 W qui n'existe pas. Le watt est LU sur la désignation du module (``WATT_RE``) : 715 W, 2,145 kWc."""
        materiel = dict(MATERIEL, module={}, designations={'module': 'Panneau mono 715W', 'onduleur': '',
                                                           'optimiseur': ''})
        plan = self._plan(materiel=materiel, nb_panneaux=3, kwc=2.15)
        self.assertEqual(plan['nb_panneaux'], 3)
        self.assertEqual(plan['document']['modules'][0]['pmaxWc'], 715.0)
        self.assertAlmostEqual(plan['kwc'], 2.145, places=3)
        # Le watt lu par l'appelant prime sur la désignation.
        lu = self._plan(materiel=materiel, nb_panneaux=3, kwc=2.15, watt_conception=720)
        self.assertEqual(lu['document']['modules'][0]['pmaxWc'], 720.0)

    def test_r44_ra3_watt_illisible_le_plan_refuse_il_ne_devine_pas(self):
        """R44 R-A3 — ni la fiche ni la désignation ne disent le watt : refus nommé, jamais kWc ÷ panneaux."""
        materiel = dict(MATERIEL, module={}, designations={'module': 'Panneau mono', 'onduleur': '',
                                                           'optimiseur': ''})
        with self.assertRaises(simulation.SimulationRefusee):
            self._plan(materiel=materiel, nb_panneaux=3, kwc=2.15)


class _Transport:
    """Le FAUX réseau (PVGIS et NASA POWER) : rejoue les réponses enregistrées et compte les appels par service.

    La réponse DÉPEND de la demande (série à 0° : 0,85 × ; autre base : 1,1 × ; horizon dessiné : 0,9 ×) :
    une série prise pour une autre changerait la production. ``horizontale_refusee`` : PVGIS refuse la série à 0°."""

    FIXTURES = pathlib.Path(__file__).resolve().parent

    def __init__(self, horizontale_refusee=False):
        self.appels, self.horizontale_refusee = [], horizontale_refusee

    def _charge(self, nom):
        return json.loads((self.FIXTURES / nom).read_text(encoding='utf-8'))

    def __call__(self, url, timeout_s):
        adresse = urllib.parse.urlsplit(url)
        service = adresse.path.rsplit('/', 1)[-1]
        params = dict(urllib.parse.parse_qsl(adresse.query))
        if 'nasa' in adresse.netloc:
            self.appels.append('nasa_power')
            return 200, json.dumps(self._charge(
                'fixtures_nasa_power/hourly_point_33.5_-7.6_20230621_20230622_utc.json'))
        if service == 'tmy':
            self.appels.append('tmy')
            return 200, json.dumps(self._charge('fixtures_pvgis/tmy_casablanca.json'))
        if service == 'PVcalc':
            self.appels.append('plan_optimal')
            return 200, json.dumps(self._charge('fixtures_pvgis/pvcalc_optimalangles_casablanca.json'))
        assert service == 'seriescalc', url
        if params.get('pvcalculation') == '1':
            self.appels.append('ecart_pvcalc')
            return 200, json.dumps(self._charge('fixtures_pvgis/seriescalc_casablanca_sud.json'))
        facteur, nom = 1.0, 'serie_du_plan'
        if params['raddatabase'] != 'PVGIS-SARAH3':
            facteur, nom = 1.1, 'serie_autre_base'
        elif float(params['angle']) == 0.0:
            facteur, nom = 0.85, 'serie_horizontale'
        facteur *= 0.9 if 'userhorizon' in params else 1.0
        self.appels.append(nom)
        if nom == 'serie_horizontale' and self.horizontale_refusee:
            return 400, '{}'
        charge = self._charge('fixtures_pvgis/seriescalc_casablanca_sud_composantes.json')
        for heure in charge['outputs']['hourly']:
            for cle in ('Gb(i)', 'Gd(i)', 'Gr(i)'):
                heure[cle] = heure[cle] * facteur
        return 200, json.dumps(charge)


def _regle(**valeurs):
    """``REGLAGES_THERMIQUE``, la fenêtre des réponses enregistrées (2020) et ``valeurs``, sourcées."""
    saisies = {cle: {'valeur': valeur, 'source': 'essai'} for cle, valeur in valeurs.items()}
    fenetre = {'fenetre_annees': {'valeur': [2020, 2020], 'source': 'essai'}}
    # Le fuseau du site : sans lui, le gain bifacial horaire (celui qui lit la série à 0°) ne se calcule pas.
    return {**REGLAGES_THERMIQUE, 'imagerie': {'fuseau': 'Africa/Casablanca'},
            'simulation': {**REGLAGES_THERMIQUE['simulation'], **fenetre, **saisies}}


class SansAppelFacultatifTest(TestCase):
    """Lot 69 (lenteurs) — le plan par défaut avec et sans les comparaisons facultatives (``comparer``) de la
    simulation, au VRAI client PVGIS (anticipations comprises) sur un faux transport : aucun réseau."""

    BIFACIAL = {'albedo_mensuel': 0.25, 'bifacial_hauteur_pose_m': 1.0, 'bifacial_taux_occupation': 0.5,
                'bifacial_pas_rangee_m': 4.0}
    TMY = {'mode_meteo': 'tmy', 'modele_transposition': 'perez', 'albedo_mensuel': 0.25}
    #: ``{cas: (module bifacial, réglages, options)}``.
    CAS = {
        'monofacial': (False, {}, {}),
        'bifacial': (True, BIFACIAL, {}),
        'bifacial, série à 0° refusée': (True, BIFACIAL, {'horizontale_refusee': True}),
        'année type': (False, TMY, {}),
        'année type bifacial': (True, {**BIFACIAL, **TMY}, {}),
        'horizon au document': (False, {}, {'horizon': True}),
        'bifacial, horizon au document': (True, BIFACIAL, {'horizon': True}),
    }

    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='Plan sans appel facultatif')

    def _plan(self, cas, comparer=None):
        """``(dict rendu, appels par service)`` ; ``comparer`` : valeur FORCÉE, ``None`` = celle du produit."""
        from apps.calepinage.services import plan_par_defaut
        from apps.calepinage.services.nasa_power import ClientNasaPower
        from apps.calepinage.services.pvgis_serie import ClientPvgis, _Cache, _Limiteur
        from apps.calepinage.tests.test_acal_completude_simulation import SOCLE_SAISI

        bifacial, valeurs, options = self.CAS[cas]
        transport = _Transport(options.get('horizontale_refusee', False))
        client = ClientPvgis(transport, cache=_Cache(), limiteur=_Limiteur(par_seconde=1000),
                             dormir=lambda _s: None)
        client.client_nasa_power = ClientNasaPower(transport, cache=_Cache())
        module = dict(MATERIEL['module'], noct_c=45.0, **({'bifacialite_pct': 70.0} if bifacial else {}))
        reel, document_reel = simulation.simuler_calepinage, plan_par_defaut._document_du_plan
        cascades = []

        def simuler(*args, **kwargs):
            rendu = reel(*args, **(kwargs if comparer is None else dict(kwargs, comparer=comparer)))
            cascades.append(rendu['blocs']['cascade'])
            return rendu

        def document(*args, **kwargs):
            horizon = {'horizonProfile': HORIZON} if options.get('horizon') else {}
            return {**document_reel(*args, **kwargs), **horizon}

        with mock.patch.object(simulation, 'simuler_calepinage', side_effect=simuler), \
                mock.patch.object(plan_par_defaut, '_document_du_plan', side_effect=document):
            plan = simuler_plan_par_defaut(
                self.company, *CASABLANCA, 21.6, materiel=dict(MATERIEL, module=module), reglages=_regle(**valeurs),
                client=client, pertes=SOCLE_SAISI)
        # Une demande partie d'avance et jamais relue se compte aussi : on l'attend.
        for future in list(client._anticipees.values()):
            future.exception()
        self.assertEqual(len(cascades), 1)
        modele = next((e.get('entree') or {}).get('modele') for e in cascades[0]['etapes'] if e['etape'] == 'bifacial')
        return plan, dict(Counter(transport.appels)), modele

    #: Les appels que l'aperçu ne lit pas (cas monofacial, ``comparer=True`` : 6 appels, dont 1 lu).
    FACULTATIFS = {'plan_optimal': 1, 'serie_autre_base': 1, 'nasa_power': 1, 'ecart_pvcalc': 1}

    def _utiles(self, cas):
        """Les appels que le calcul LIT : la météo du pan, et la série à 0° pour un module bifacial."""
        if cas.startswith('année type'):
            return {'tmy': 1}
        return {'serie_du_plan': 1, **({'serie_horizontale': 1} if self.CAS[cas][0] else {})}

    def _comparer_les_cas(self, comparer):
        """Le dict ENTIER du plan (``comparer``) = celui de ``comparer=True``, et les appels par service."""
        plans, modeles = {}, {}
        for cas in self.CAS:
            with self.subTest(cas=cas):
                avec, appels_avec, modele_avec = self._plan(cas, comparer=True)
                sans, appels_sans, modele_sans = self._plan(cas, comparer=comparer)
                self.assertIs(avec['complete'], True)  # plan complet, pas refusé
                self.assertEqual(sans, avec)
                self.assertEqual(modele_sans, modele_avec)
                self.assertEqual(appels_sans, self._utiles(cas))
                if cas.startswith('année type'):
                    self.assertEqual(appels_avec, {'tmy': 1, 'plan_optimal': 1})
                else:  # à 0° : une fois, deux si PVGIS la refuse (le gain d'inclinaison la redemande)
                    fois = 2 if 'refusée' in cas else 1
                    self.assertEqual(appels_avec, {**self.FACULTATIFS, 'serie_du_plan': 1, 'serie_horizontale': fois})
                plans[cas], modeles[cas] = avec['production_annuelle'], modele_avec
        # Le cas bifacial n'est pas vide : la série à 0° est LUE (modèle horaire) et change la production.
        self.assertEqual(modeles['bifacial'], bifacial_sheds.MODELE)
        self.assertEqual(modeles['bifacial, série à 0° refusée'], bifacial_sheds.MODELE_REPLI)
        self.assertEqual(len({plans[c] for c in ('monofacial', 'bifacial', 'bifacial, série à 0° refusée')}), 3)
        # L'horizon dessiné non plus : il change la demande du pan, donc la production.
        self.assertNotEqual(plans['horizon au document'], plans['monofacial'])

    def test_le_plan_est_identique_sans_les_comparaisons(self):
        """GARDE : tel que le produit l'appelle, le plan ne demande que l'utile et rend le même dict."""
        self._comparer_les_cas(comparer=None)


class TailleDuPlanTest(SimpleTestCase):
    """R44 R-A3 — ``_taille`` : jamais le quotient du kWc arrondi par le compte."""

    def test_watt_lu_porte_le_document_et_watt_absent_refuse(self):
        from apps.calepinage.services.plan_par_defaut import _taille

        self.assertEqual(_taille(2.15, 0, 3, 715.0), (3, 715.0, 715.0))
        self.assertEqual(_taille(2.15, 0, 3, None), (0, 0.0, None))
        self.assertEqual(_taille(2.15, 0, 3, 0), (0, 0.0, None))
        self.assertEqual(_taille(2.15, 0, None, 715.0), (0, 0.0, None))
        # La fiche publie sa puissance : prioritaire.
        self.assertEqual(_taille(21.6, 710.0, 40, 550.0)[0:2], (30, 710.0))


class PenteSupposeeTest(SimpleTestCase):
    """Fondateur 03/12/2026 — la pente du toit supposé est l'inclinaison SUPPOSÉE
    du calcul en cours (20°, 30° sous le plan d'un devis envoyé avant), dite."""

    def test_pente_supposee_suit_le_plan_et_la_phrase_dit_sa_valeur(self):
        from apps.calepinage.services.plan_par_defaut import MESSAGE_PENTE_SUPPOSEE
        from apps.parametres.pvgis_profils import plan_suppose
        self.assertEqual(_pente_supposee_deg(), 20.0)
        with plan_suppose(30):
            self.assertEqual(_pente_supposee_deg(), 30.0)
        self.assertTrue((MESSAGE_PENTE_SUPPOSEE % _pente_supposee_deg()).startswith(
            'Pente du toit supposée à 20° : '))


class FacadeDuRefusTest(SimpleTestCase):
    """ACAL2018 — ``ventes`` ne lit jamais ``simulation.py`` (garde : contrat import-linter
    « ventes-n-importe-pas-la-simulation-du-calepinage ») : le refus d'une simulation se lit
    par son module léger ``refus_simulation``, et c'est LA classe que la simulation lève."""

    def test_le_refus_se_lit_par_son_module_et_c_est_celui_de_la_simulation(self):
        from apps.calepinage.services import refus_simulation
        self.assertIs(refus_simulation.SimulationRefusee, simulation.SimulationRefusee)
