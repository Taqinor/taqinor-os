"""CALX225 — une section et une chute PAR TRONÇON, pas deux pour tout le champ.

CE QUE CE FICHIER GARDE
-----------------------
1. **Trois tronçons DC en cascade rendent trois sections DÉCROISSANTES vers
   l'aval.** C'est tout le sujet : ``dimensionner_cables`` ne connaît que
   ``W1``/``W2``, donc un tronçon amont de forte intensité et un tronçon
   terminal reçoivent aujourd'hui la même section.
2. **Le plancher DC de 6 mm² reste appliqué ET NOMMÉ** (décision fondateur du
   19/08/2026, portée par le noyau) : le critère publié est celui du noyau,
   lu par sa constante et jamais recopié en texte.
3. **Norme non applicable ⇒ aucune section publiée, motif affiché** (D1) —
   et la LONGUEUR, elle, reste publiée : c'est la section qui manque, pas le
   mètre.
4. **La forme publiée est celle du contrat CALX203**, clé pour clé : les 14
   champs d'un tronçon, les 3 clés de ``totaux``, les 3 d'une omission. Une
   grandeur non calculable vaut ``null``, jamais ``0``.

Aucune base de données : ``SimpleTestCase`` pur. Le contexte électrique est
construit soit à la main (tronçon par tronçon), soit depuis une VRAIE
conception montée par ``concevoir_par_pan`` sur un plan en mémoire.

Run :
    python manage.py test apps.calepinage.tests.test_calx225_troncons_sections
"""
from __future__ import annotations

import dataclasses
import datetime
import json
import pathlib
from types import SimpleNamespace
from unittest.mock import patch

from django.test import SimpleTestCase

from core.electrique import cables as noyau
from core.electrique.protections import concevoir_protections

from apps.calepinage.services import troncons as service
from apps.calepinage.services.chaines import concevoir_par_pan, evaluer_onduleurs
from apps.calepinage.services.electrique import temperatures_site
from apps.calepinage.services.norme import norme_applicable
from apps.calepinage.services.pret_a_envoyer import _chutes

ECHANTILLONS = (pathlib.Path(__file__).resolve().parents[1]
                / 'contract_samples')


def charger(nom):
    return json.loads((ECHANTILLONS / nom).read_text(encoding='utf-8'))


CONTRAT = charger('calepinage_troncons.json')
DOCUMENT_EXEMPLE = charger('electrique_cheminements.json')['exemple']

#: Les 14 champs d'un tronçon, LUS sur l'échantillon committé — le contrat
#: est la source, jamais une liste recopiée à la main dans ce test.
CHAMPS_TRONCON = set(CONTRAT['exemple']['troncons'][0])
CLES_TOTAUX = set(CONTRAT['exemple']['totaux'])
CLES_OMISSION = set(CONTRAT['exemple']['omissions'][0])

#: Les grandeurs qui valent `null` quand elles ne sont pas calculables.
GRANDEURS = ('section_mm2', 'ib_a', 'iz_a', 'chute_pct', 'chute_cumulee_pct')

NORME_FR = norme_applicable({'imagerie': {'pays': 'fr'},
                             'norme_electrique': {}})
NORME_MA = norme_applicable({'imagerie': {'pays': 'ma'},
                             'norme_electrique': {}})

TENSION_DC_V = 600.0
LONGUEUR_M = 10.0


def contexte(norme=NORME_FR, courants=None, dc=None, ac=None):
    return {'norme': norme, 'dc': dc, 'ac': ac, 'courants': courants or {}}


def cascade_dc(*courants):
    """Un document à N tronçons DC en série, de l'amont vers l'aval."""
    cheminements = []
    for rang, _courant in enumerate(courants, start=1):
        cheminements.append({
            'id': 'ch%d' % rang, 'cote': 'dc',
            'de': 'n%d' % rang, 'vers': 'n%d' % (rang + 1),
            'longueurSaisieM': LONGUEUR_M, 'points': [],
        })
    return {'electrical': {'cheminements': cheminements}}


def courants_cascade(*courants):
    return {'ch%d' % rang: {'ib_a': courant, 'tension_v': TENSION_DC_V}
            for rang, courant in enumerate(courants, start=1)}


def par_id(paquet):
    return {t['id']: t for t in paquet['troncons']}


# ── une VRAIE conception, montée sans base de données ───────────────────────
MODULE = {
    'vmp_v': 41.5, 'voc_v': 49.6, 'isc_a': 18.4, 'imp_a': 17.1,
    'pmax_wc': 710.0, 'temp_coeff_voc_pct_c': -0.27,
    'temp_coeff_pmax_pct_c': -0.35,
}
ONDULEUR = {
    'n_mppt': 2, 'mppt_v_min': 150.0, 'mppt_v_max': 800.0,
    'v_max_abs': 1000.0, 'i_max_mppt_a': 26.0, 'isc_max_mppt_a': 45.0,
    'ac_kw': 10.0, 'phases': 3,
}
LAYOUT = {'version': 2, 'zones': [
    {'label': 'PAN-A', 'geometry': {
        'count': 6, 'azimuthDeg': 180.0, 'tiltDeg': 15.0,
        'panels': [{'cx': rang * 1.2, 'cy': 0.0} for rang in range(6)]}},
]}


def conception_reelle():
    return concevoir_par_pan(
        LAYOUT, module_specs=MODULE, onduleur_specs=ONDULEUR,
        temperatures=temperatures_site(
            saisie={'temperature_min_c': -5.0, 'temperature_max_c': 70.0}),
        onduleur_designation='Onduleur d essai')


class CascadeDecroissanteTest(SimpleTestCase):
    """Le courant décroît vers l'aval : la section aussi."""

    def setUp(self):
        # 130 A / 90 A / 50 A : trois exigences d'échauffement distinctes du
        # barème H1Z2Z2-K, la dernière sous le plancher DC.
        self.troncons = par_id(service._troncons_du_document(
            cascade_dc(130.0, 90.0, 50.0),
            contexte(courants=courants_cascade(130.0, 90.0, 50.0))))

    def test_trois_sections_strictement_decroissantes(self):
        sections = [self.troncons['ch%d' % rang]['section_mm2']
                    for rang in (1, 2, 3)]
        self.assertEqual(len(set(sections)), 3,
                         'trois tronçons, trois sections : %r' % (sections,))
        self.assertGreater(sections[0], sections[1])
        self.assertGreater(sections[1], sections[2])

    def test_chaque_troncon_publie_son_propre_courant(self):
        self.assertEqual(self.troncons['ch1']['ib_a'], 130.0)
        self.assertEqual(self.troncons['ch2']['ib_a'], 90.0)
        self.assertEqual(self.troncons['ch3']['ib_a'], 50.0)

    def test_chaque_troncon_publie_sa_propre_chute(self):
        chutes = [self.troncons['ch%d' % rang]['chute_pct']
                  for rang in (1, 2, 3)]
        for chute in chutes:
            self.assertIsNotNone(chute)
            self.assertGreater(chute, 0.0)

    def test_le_plancher_dc_est_applique_et_nomme(self):
        """Le tronçon terminal tombe sous 6 mm² : le plancher tranche."""
        terminal = self.troncons['ch3']
        self.assertEqual(terminal['section_mm2'],
                         noyau.SECTION_MIN_DC_MM2)
        self.assertEqual(terminal['critere_dimensionnant'],
                         noyau.CRITERE_PLANCHER)

    def test_la_regle_source_cite_des_references_pas_des_nombres(self):
        source = self.troncons['ch1']['regle_source']
        for reference in ('EN 50618', 'IEC 62548', 'NF C 15-100'):
            self.assertIn(reference, source)


class NormeNonApplicableTest(SimpleTestCase):
    """D1 — pays « ma » sans norme : le dimensionnement s'OMET en le disant."""

    def setUp(self):
        self.paquet = service._troncons_du_document(
            DOCUMENT_EXEMPLE,
            contexte(norme=NORME_MA,
                     dc={'ib_a': 23.0, 'tension_v': TENSION_DC_V},
                     ac={'ib_a': 21.7, 'tension_v': 400.0, 'phases': 3}))

    def test_aucune_section_publiee(self):
        for troncon in self.paquet['troncons']:
            for grandeur in GRANDEURS:
                self.assertIsNone(troncon[grandeur],
                                  '%s.%s devrait être omis sans norme'
                                  % (troncon['id'], grandeur))

    def test_la_longueur_reste_publiee(self):
        for troncon in self.paquet['troncons']:
            self.assertIsNotNone(troncon['longueur_m'])
            self.assertIsNotNone(troncon['longueur_origine'])

    def test_chaque_omission_nomme_le_troncon_le_champ_et_la_norme(self):
        omissions = [o for o in self.paquet['omissions']
                     if o['champ'] == 'section_mm2']
        self.assertEqual(len(omissions),
                         len(self.paquet['troncons']))
        for omission in omissions:
            self.assertIn('norme', omission['motif'])
            # ACAL879 — la norme est nommée en mots du métier, jamais par
            # un chemin de code ; le champ reste la clé ``champ``.
            self.assertIn('Choisissez une norme dans les réglages',
                          omission['motif'])
            for chemin in ('::', '.py', 'norme_applicable'):
                self.assertNotIn(chemin, omission['motif'])

    def test_le_metre_garde_la_ligne_de_section_omise(self):
        lignes = self.paquet['totaux']['metre_par_section']
        self.assertEqual(len(lignes), 1)
        self.assertIsNone(lignes[0]['section_mm2'])
        attendu = sum(t['longueur_m'] for t in self.paquet['troncons'])
        self.assertAlmostEqual(lignes[0]['longueur_m'], round(attendu, 2),
                               places=2)


class ContratTest(SimpleTestCase):
    """La sortie épingle ``calepinage_troncons.json``, clé pour clé."""

    def setUp(self):
        self.paquet = service._troncons_du_document(
            DOCUMENT_EXEMPLE,
            contexte(dc={'ib_a': 23.0, 'i_service_a': 17.1,
                         'tension_v': TENSION_DC_V, 'calibre_in_a': None},
                     ac={'ib_a': 21.7, 'tension_v': 400.0, 'phases': 3,
                         'calibre_in_a': 25.0}))

    def test_les_quatorze_champs_dun_troncon(self):
        for troncon in self.paquet['troncons']:
            self.assertEqual(set(troncon), CHAMPS_TRONCON,
                             'tronçon %s' % troncon['id'])

    def test_les_cles_de_totaux(self):
        self.assertEqual(set(self.paquet['totaux']), CLES_TOTAUX)

    def test_les_cles_dune_omission(self):
        for omission in self.paquet['omissions']:
            self.assertEqual(set(omission), CLES_OMISSION)

    def test_les_troncons_sont_ceux_du_document(self):
        attendus = [c['id'] for c
                    in DOCUMENT_EXEMPLE['electrical']['cheminements']]
        self.assertEqual([t['id'] for t in self.paquet['troncons']], attendus)

    def test_la_terre_nest_pas_dimensionnee_mais_reste_mesuree(self):
        terre = par_id(self.paquet)['ch5']
        self.assertEqual(terre['nb_conducteurs'],
                         service.NB_CONDUCTEURS_TERRE)
        self.assertIsNone(terre['section_mm2'])
        self.assertIsNotNone(terre['longueur_m'])
        motifs = [o['motif'] for o in self.paquet['omissions']
                  if o['troncon'] == 'ch5']
        self.assertTrue(any('terre' in m for m in motifs), motifs)

    def test_le_metre_se_recompose_depuis_les_troncons(self):
        attendu = {}
        for troncon in self.paquet['troncons']:
            if troncon['longueur_m'] is None:
                continue
            cle = troncon['section_mm2']
            attendu[cle] = attendu.get(cle, 0.0) + troncon['longueur_m']
        lignes = {ligne['section_mm2']: ligne['longueur_m']
                  for ligne in self.paquet['totaux']['metre_par_section']}
        self.assertEqual(set(lignes), set(attendu))
        for section, longueur in attendu.items():
            self.assertAlmostEqual(lignes[section], round(longueur, 2),
                                   places=2)

    def test_un_troncon_sans_longueur_ne_compte_pas_au_metre(self):
        paquet = service._troncons_du_document(
            {'electrical': {'cheminements': [
                {'id': 'chX', 'cote': 'dc', 'points': []}]}},
            contexte(dc={'ib_a': 23.0, 'tension_v': TENSION_DC_V}))
        self.assertEqual(paquet['totaux']['metre_par_section'], [])

    def test_le_nombre_de_conducteurs_suit_le_cote(self):
        troncons = par_id(self.paquet)
        self.assertEqual(troncons['ch1']['nb_conducteurs'],
                         service.NB_CONDUCTEURS_DC)
        self.assertEqual(troncons['ch3']['nb_conducteurs'],
                         service.NB_CONDUCTEURS_AC_TRI)


class ContexteDepuisLaConceptionTest(SimpleTestCase):
    """Le courant vient de la CONCEPTION du calepinage — lecture seule."""

    def test_une_conception_reelle_publie_les_deux_cotes(self):
        contexte_lu = service._contexte_electrique(conception_reelle(),
                                                   NORME_FR)
        self.assertIsNotNone(contexte_lu['dc'])
        self.assertIsNotNone(contexte_lu['ac'])
        self.assertGreater(contexte_lu['dc']['ib_a'], MODULE['isc_a'])
        self.assertEqual(contexte_lu['dc']['i_service_a'], MODULE['imp_a'])
        self.assertEqual(contexte_lu['ac']['phases'], ONDULEUR['phases'])

    def test_modules_mixtes_le_cote_dc_suit_le_plus_fort_isc_pose(self):
        # ACAL885 — le pan B porte un module à PLUS FORT Isc que le défaut :
        # un tronçon DC non rattaché ne se dimensionne plus sur le défaut.
        fort = dict(MODULE, isc_a=20.0, imp_a=18.9, pmax_wc=720.0)
        zones = [{'id': pan, 'label': pan, 'facingAzimuthDeg': 180.0,
                  'pitchDeg': 15.0, 'geometry': {'count': 6, 'moduleId': m}}
                 for pan, m in (('A', 'm1'), ('B', 'm2'))]
        mixte = concevoir_par_pan(
            {'version': 2, 'zones': zones, 'modules': [
                {'id': 'm1', 'produitId': 1, 'pmaxWc': 710},
                {'id': 'm2', 'produitId': 2, 'pmaxWc': 720}]},
            module_specs=MODULE, onduleur_specs=ONDULEUR,
            temperatures=temperatures_site(saisie={
                'temperature_min_c': -5.0, 'temperature_max_c': 70.0}),
            onduleur_designation='Onduleur d essai',
            fiches_modules={2: {'specs': fort, 'designation': 'Module fort'}})
        mono = conception_reelle()
        self.assertTrue(mixte.modules_par_pan)
        self.assertFalse(mono.modules_par_pan)  # mono-module : rien ne change
        dc = service._contexte_electrique(mixte, NORME_FR)['dc']
        dc_mono = service._contexte_electrique(mono, NORME_FR)['dc']
        self.assertEqual(dc['i_service_a'], fort['imp_a'])
        self.assertAlmostEqual(dc['ib_a'] / dc_mono['ib_a'],
                               fort['isc_a'] / MODULE['isc_a'])

    def test_sans_chaine_le_contexte_dit_ce_qui_manque(self):
        contexte_lu = service._contexte_electrique(None, NORME_FR)
        self.assertIsNone(contexte_lu['dc'])
        self.assertIn('chaîne', contexte_lu['manque'])

    def test_sans_courant_la_section_est_omise_en_nommant_le_champ(self):
        paquet = service._troncons_du_document(
            cascade_dc(1.0), service._contexte_electrique(None, NORME_FR))
        self.assertIsNone(par_id(paquet)['ch1']['section_mm2'])
        omission = [o for o in paquet['omissions']
                    if o['champ'] == 'ib_a'][0]
        self.assertNotIn('ib_a', omission['motif'])  # R3-09 : la clé reste au champ, la phrase est du français
        self.assertIn('chaîne', omission['motif'])


class EnveloppeTest(SimpleTestCase):
    """L'enveloppe ne fait que LIRE : document, norme, conception."""

    @patch('apps.calepinage.services.electrique.parametres_societe')
    @patch('apps.calepinage.services.electrique.conception_du_calepinage')
    def test_le_calepinage_traverse_jusquau_metre(self, conception, reglages):
        reglages.return_value = {'imagerie': {'pays': 'fr'},
                                 'norme_electrique': {}}
        conception.return_value = (conception_reelle(), {}, {},
                                   DOCUMENT_EXEMPLE)

        paquet = service.troncons_du_calepinage(object())

        self.assertEqual(set(paquet['totaux']), CLES_TOTAUX)
        self.assertEqual(len(paquet['troncons']),
                         len(DOCUMENT_EXEMPLE['electrical']['cheminements']))
        for troncon in paquet['troncons']:
            self.assertEqual(set(troncon), CHAMPS_TRONCON)
        dc = par_id(paquet)['ch1']
        self.assertIsNotNone(dc['section_mm2'])
        self.assertGreaterEqual(dc['section_mm2'], noyau.SECTION_MIN_DC_MM2)


@patch('apps.calepinage.services.electrique.parametres_societe',
       return_value={'imagerie': {'pays': 'fr'}, 'norme_electrique': {}})
@patch('apps.calepinage.services.electrique.conception_du_calepinage')
class LongueursSaisiesSansTraceTest(SimpleTestCase):
    """M3 — ``dc_m`` / ``ac_m`` saisies, aucun cheminement : le point se lève."""

    def setUp(self):
        # Jamais simulé : la règle est celle d'un calcul d'aujourd'hui, figé au jour de la coupure.
        from apps.ventes.domain.regles_calcul import COUPURE_LONGUEURS_SAISIES

        jour = patch('django.utils.timezone.localdate', return_value=datetime.date(*COUPURE_LONGUEURS_SAISIES))
        jour.start()
        self.addCleanup(jour.stop)

    def _paquet(self, conception, document=None, cheminement=None, **longueurs):
        faite = conception_reelle()
        faite = dataclasses.replace(faite, entree=dataclasses.replace(faite.entree, **longueurs))
        self.document = {'zones': LAYOUT['zones']} if document is None else document
        conception.return_value = (faite, {}, {'cheminement': cheminement or {}}, self.document)
        self.faite = faite
        return service.troncons_du_calepinage(object(), longueurs_saisies=True)

    def test_deux_longueurs_deux_troncons_et_la_chute_du_noyau(self, conception, _reglages):
        paquet = self._paquet(conception, dc_m=15.0, ac_m=10.0)
        self.assertEqual(paquet['omissions'], [])
        troncons = par_id(paquet)
        self.assertEqual([(t['cote'], t['longueur_m'], t['longueur_origine']) for t in paquet['troncons']],
                         [('dc', 15.0, 'saisie'), ('ac', 10.0, 'saisie')])
        protections = concevoir_protections(self.faite.entree, self.faite.resultat, evaluer_onduleurs(self.faite))
        cables = {c.repere: c for c in noyau.dimensionner_cables(
            self.faite.entree, self.faite.resultat, protections).cables}
        for repere, cable in (('liaison DC', 'W1'), ('liaison AC', 'W2')):
            self.assertEqual(troncons[repere]['longueur_m'], cables[cable].longueur_m)
            self.assertEqual(troncons[repere]['section_mm2'], cables[cable].section_mm2)
            self.assertAlmostEqual(troncons[repere]['chute_pct'], cables[cable].chute_tension_pct, places=2)
        self.assertNotIn('electrical', self.document)
        ligne = _chutes(paquet)
        self.assertEqual(ligne['etat'], 'ok')
        self.assertIn('longueurs saisies, non tracées', ligne['valeur_texte'])

    def test_une_seule_longueur_nomme_celle_qui_manque(self, conception, _reglages):
        paquet = self._paquet(conception, dc_m=15.0, ac_m=0.0)
        self.assertEqual([o['troncon'] for o in paquet['omissions']], ['liaison AC'])
        self.assertIn('onduleur → tableau', paquet['omissions'][0]['motif'])
        self.assertEqual(_chutes(paquet)['etat'], 'a_regler')

    def test_aucune_longueur_l_omission_d_aujourd_hui(self, conception, _reglages):
        paquet = self._paquet(conception, dc_m=0.0, ac_m=0.0)
        self.assertEqual((paquet['troncons'], paquet['omissions']),
                         ([], [service._omission_aucun_cheminement()]))

    def test_une_chute_trop_forte_reste_un_point(self, conception, _reglages):
        self.assertNotEqual(_chutes(self._paquet(conception, dc_m=20000.0, ac_m=10.0))['etat'], 'ok')

    def test_le_trace_garde_la_priorite_et_le_metre_ne_change_pas(self, conception, _reglages):
        trace = self._paquet(conception, DOCUMENT_EXEMPLE, dc_m=15.0, ac_m=10.0)
        self.assertNotIn('liaison DC', par_id(trace))
        self._paquet(conception, dc_m=15.0, ac_m=10.0)
        self.assertEqual(service.troncons_du_calepinage(object())['troncons'], [])

    @patch('apps.calepinage.services.simulation.empreinte_simulation', return_value='abc')
    def test_d4_les_trois_lectures_suivent_la_date_du_resultat_range(self, _empreinte, conception, _reglages):
        from apps.calepinage.services.cables import cables_du_calepinage, jour_du_calcul_servi
        from apps.ventes.domain.regles_calcul import COUPURE_LONGUEURS_SAISIES

        self._paquet(conception, dc_m=15.0, ac_m=10.0)
        for decalage, empreinte, comptees in ((-1, 'abc', False), (0, 'abc', True),
                                              (-1, 'perimee', True)):  # périmé : le prochain calcul est neuf
            with self.subTest(decalage=decalage, empreinte=empreinte):
                jour = datetime.date(*COUPURE_LONGUEURS_SAISIES) + datetime.timedelta(days=decalage)
                calcule_le = '%sT12:00:00+00:00' % jour.isoformat()
                porteur = SimpleNamespace(roof_layout=None, resultat={
                    'simulation': {'hash_entree': empreinte, 'calcule_le': calcule_le}})
                paquet = service.troncons_du_calepinage(porteur, longueurs_saisies=True)  # GET troncons/
                cables = cables_du_calepinage(  # GET resultat/
                    self.faite, cheminement={}, norme=NORME_FR, layout=self.document,
                    jour=jour_du_calcul_servi(porteur, empreinte != 'abc', calcule_le))['cables']
                self.assertEqual([t['longueur_m'] for t in paquet['troncons']],
                                 [c['longueur_m'] for c in cables])
                self.assertEqual(len(cables), 2 if comptees else 0)
                self.assertEqual(_chutes(paquet)['etat'], 'ok' if comptees else 'a_regler')  # Prêt à envoyer ?

    @patch('apps.calepinage.services.simulation.empreinte_simulation', return_value='abc')
    def test_p102_03_une_longueur_pas_encore_comptee_est_dite(self, _empreinte, conception, _reglages):
        from apps.calepinage.services.equipements import coupure_longueurs_saisies

        coupure = coupure_longueurs_saisies()
        veille = coupure - datetime.timedelta(days=1)
        porteur = SimpleNamespace(roof_layout=None, resultat={
            'simulation': {'hash_entree': 'abc', 'calcule_le': '%sT12:00:00+00:00' % veille.isoformat()}})
        self._paquet(conception, dc_m=80.0, ac_m=10.0)
        for aujourd_hui, suite in ((veille, coupure.strftime('%d/%m/%Y')), (coupure, 'relancez le calcul')):
            with self.subTest(aujourd_hui=aujourd_hui), patch(
                    'django.utils.timezone.localdate', return_value=aujourd_hui):
                paquet = service.troncons_du_calepinage(porteur, longueurs_saisies=True)
                self.assertEqual([(o['troncon'], o['champ']) for o in paquet['omissions']],
                                 [('liaison DC', 'longueur_m'), ('liaison AC', 'longueur_m')])
                motif = paquet['omissions'][0]['motif']
                for morceau in ('longueur saisie : 80,0 m', 'longueur utilisée : aucune', suite):
                    self.assertIn(morceau, motif)
                ligne = _chutes(paquet)
                self.assertEqual((ligne['etat'], ligne['cause']), ('a_regler', motif))

    def test_p102_03_la_chute_et_sa_longueur_sont_dites(self, conception, _reglages):
        paquet = self._paquet(conception, dc_m=15.0, ac_m=10.0)
        dc = next(v for v in paquet['verdicts'] if v['cote'] == 'dc')
        texte = _chutes(paquet)['valeur_texte']
        self.assertIn('courant continu : %s %% sur 15,0 m' % ('%.2f' % dc['valeur_pct']).replace('.', ','), texte)
        self.assertIn('courant alternatif : ', texte)

    def test_p102_03_au_dela_du_seuil_le_verdict_dit_quoi_faire(self, conception, _reglages):
        # La plus grosse section ne suffit pas : la longueur donnée tient la cible.
        paquet = self._paquet(conception, dc_m=20000.0, ac_m=10.0)
        detail = next(v for v in paquet['verdicts'] if v['cote'] == 'dc')['detail']
        self.assertIn('ramener la liaison à ', detail)
        admise = float(detail.split('ramener la liaison à ')[1].split(' m ')[0].replace('\u202f', '').replace(
            '\xa0', '').replace(' ', '').replace(',', '.'))
        tenu = next(v for v in self._paquet(conception, dc_m=admise, ac_m=10.0)['verdicts'] if v['cote'] == 'dc')
        self.assertTrue(tenu['conforme'], tenu)

    def test_p102_03_le_remede_nomme_la_section_qui_suffit(self, _conception, _reglages):
        troncon = {'id': 'liaison DC', 'cote': 'dc', 'longueur_m': 80.0, 'section_mm2': 6.0, 'chute_pct': 2.0}
        with patch.object(service, '_cumuler_les_chutes', side_effect=lambda ts: {'dc': ts[0]['chute_pct']}):
            self.assertIn('Passer en 10 mm² ramène la chute à 1,20 %',
                          service._remede_de_chute('dc', 2.0, [troncon], 1.5))
            self.assertIn('2,5 mm²', service._remede_de_chute(
                'dc', 2.0, [dict(troncon, section_mm2=1.5)], 1.5))

    def test_p102_03_regler_mene_au_champ_de_la_longueur(self, conception, _reglages):
        """« Régler » ouvrait Cheminement, qui n'a AUCUN champ de longueur : la cible est la case fautive."""
        def cible(paquet):
            ligne = _chutes(paquet, self.faite, {})
            self.assertEqual(ligne['etat'] in ('a_regler', 'bloquant'), True, ligne)
            return ligne['cible']['onglet'], ligne['cible']['champ']

        def case(cle):
            return 'saisies-electriques', 'acal153-champ-%s' % cle

        cas = (
            ('DC manquante', {}, {'dc_m': 0.0, 'ac_m': 10.0}, case('dc_m')),
            ('AC manquante', {}, {'dc_m': 15.0, 'ac_m': 0.0}, case('ac_m')),
            ('rien de saisi', {}, {'dc_m': 0.0, 'ac_m': 0.0}, case('dc_m')),
            ('DC trop longue', {}, {'dc_m': 20000.0, 'ac_m': 10.0}, case('dc_m')),
            ('AC trop longue', {}, {'dc_m': 15.0, 'ac_m': 20000.0}, case('ac_m')),
            ('AC trop longue, saisie dans le détail', {'onduleur_vers_tgbt_m': 20000.0},
             {'dc_m': 15.0, 'ac_m': 0.0}, case('onduleur_vers_tgbt_m')))
        for nom, cheminement, longueurs, attendue in cas:
            with self.subTest(nom):
                self.assertEqual(cible(self._paquet(conception, cheminement=cheminement, **longueurs)), attendue)
        with self.subTest('micro-onduleurs : ces longueurs ne comptent pas, le tracé reste la voie'):
            paquet = self._paquet(conception, dc_m=0.0, ac_m=0.0)
            with patch.object(service, '_branches_micro_du_champ', return_value=('BR1',)):
                self.assertEqual(cible(paquet), ('cheminement-cables', ''))

    def test_p102_03_les_cases_visees_sont_les_quatre_de_l_ecran(self, _conception, _reglages):
        """Tout ce que le serveur peut viser tient en quatre cases, celles que le test de l'écran rend et
        retrouve par leur ``id`` (``SaisiesElectriques.test.jsx``, « les cases que le serveur vise existent »)."""
        visees = {service.cible_de_l_omission({'troncon': repere, 'champ': 'longueur_m'})['champ']
                  for _cote, _cle, repere, _relie in service.LIAISONS_SAISIES}
        visees.add(service.cible_de_l_omission({'champ': service.CHAMP_CHEMINEMENTS})['champ'])
        for cote, _cle, repere, _relie in service.LIAISONS_SAISIES:
            visees.add(service.cible_du_verdict({'cote': cote}, [{'cote': cote, 'id': repere, 'longueur_m': 5.0}],
                                                SimpleNamespace(entree=SimpleNamespace(dc_m=0.0, ac_m=0.0)))['champ'])
        self.assertEqual(visees, {'acal153-champ-dc_m', 'acal153-champ-ac_m',
                                  'acal153-champ-coffret_vers_onduleur_m', 'acal153-champ-onduleur_vers_tgbt_m'})

    def test_d4_le_controle_juge_la_longueur_que_la_simulation_compte(self, conception, _reglages):
        from apps.calepinage.services.cables import cables_du_calepinage
        from apps.ventes.domain.regles_calcul import COUPURE_LONGUEURS_SAISIES

        jour = datetime.date(*COUPURE_LONGUEURS_SAISIES)
        for cheminement, attendu in (({}, 10.0), ({'onduleur_vers_tgbt_m': 40.0}, 40.0)):
            with self.subTest(cheminement=cheminement):
                paquet = self._paquet(conception, cheminement=cheminement, dc_m=15.0, ac_m=10.0)
                cables = {c['repere']: c for c in cables_du_calepinage(
                    self.faite, cheminement=cheminement, norme=NORME_FR, layout=self.document, jour=jour)['cables']}
                troncons = par_id(paquet)
                self.assertEqual(troncons['liaison AC']['longueur_m'], attendu)
                for repere, cable in (('liaison DC', 'W1'), ('liaison AC', 'W2')):
                    self.assertEqual(troncons[repere]['longueur_m'], cables[cable]['longueur_m'])
                    self.assertEqual(troncons[repere]['section_mm2'], cables[cable]['section_mm2'])

    def test_d4_deux_longueurs_differentes_pour_une_liaison_sont_signalees(self, conception, _reglages):
        for document in (None, DOCUMENT_EXEMPLE):
            with self.subTest(trace=document is not None):
                paquet = self._paquet(conception, document, {'onduleur_vers_tgbt_m': 40.0}, dc_m=15.0, ac_m=10.0)
                ecart, = [o for o in paquet['omissions'] if 'deux longueurs' in o['motif']]
                self.assertEqual(ecart['troncon'], 'liaison AC')
                self.assertIn('40,0 m', ecart['motif'])
                self.assertIn('10,0 m', ecart['motif'])
                self.assertEqual(_chutes(paquet)['etat'], 'a_regler')
        egales = self._paquet(conception, None, {'onduleur_vers_tgbt_m': 10.0}, dc_m=15.0, ac_m=10.0)
        self.assertEqual((egales['omissions'], _chutes(egales)['etat']), ([], 'ok'))


def reglages_cablage(**saisies):
    """Réglages société « fr » avec des clés ``electrique_societe`` sourcées."""
    return {'imagerie': {'pays': 'fr'}, 'norme_electrique': {},
            'electrique_societe': {
                cle: {'valeur': valeur, 'source': 'texte',
                      'reference': 'notice câble X'}
                for cle, valeur in saisies.items()}}


class ResistiviteAChaudTest(SimpleTestCase):
    """ACAL635 — ρ(θ) saisie par la société (θ et α sourcés)."""

    def test_noyau_la_chute_suit_la_resistivite_passee(self):
        # DC 40 m, 12 A, 6 mm² : ρ(70 °C) = ρ20 × (1 + 0,00393 × 50).
        rho_70 = noyau.RHO_CUIVRE_20C * (1 + 0.00393 * (70 - 20))
        froid = noyau.proposer_section(12.0, 40.0, 600.0, 50.0,
                                       section_min_mm2=6.0)
        chaud = noyau.proposer_section(12.0, 40.0, 600.0, 50.0,
                                       section_min_mm2=6.0, rho=rho_70)
        self.assertEqual(froid.section_mm2, 6.0)
        self.assertAlmostEqual(chaud.chute_pct / froid.chute_pct, 1.1965,
                               places=6)

    def test_le_reglage_sourcé_calcule_rho_a_chaud(self):
        cablage = service._cablage_societe(reglages_cablage(
            temperature_service_cable_c=70, alpha_cuivre_par_c=0.00393))
        self.assertAlmostEqual(cablage['rho'],
                               0.01851 * (1 + 0.00393 * 50), places=9)
        self.assertIn('résistivité à 70 °C (réglage société, source notice '
                      'câble X', cablage['mention_rho'])

    def test_un_reglage_vide_garde_rho_20(self):
        for saisies in ({'temperature_service_cable_c': 70},
                        {'alpha_cuivre_par_c': 0.00393}, {}):
            with self.subTest(saisies=saisies):
                cablage = service._cablage_societe(reglages_cablage(**saisies))
                self.assertEqual(cablage['rho'], noyau.RHO_CUIVRE_20C)
                self.assertIn('résistivité à 20 °C', cablage['mention_rho'])

    @patch('apps.calepinage.services.electrique.parametres_societe')
    @patch('apps.calepinage.services.electrique.conception_du_calepinage')
    def test_la_chute_publiee_et_la_regle_source_changent(self, conception,
                                                          reglages):
        conception.return_value = (conception_reelle(), {}, {},
                                   DOCUMENT_EXEMPLE)
        reglages.return_value = reglages_cablage()
        froid = par_id(service.troncons_du_calepinage(object()))['ch1']
        reglages.return_value = reglages_cablage(
            temperature_service_cable_c=70, alpha_cuivre_par_c=0.00393)
        chaud = par_id(service.troncons_du_calepinage(object()))['ch1']
        self.assertGreater(chaud['chute_pct'], froid['chute_pct'])
        self.assertIn('résistivité à 20 °C', froid['regle_source'])
        self.assertIn('résistivité à 70 °C (réglage société, source notice',
                      chaud['regle_source'])


class FacteurDeRegroupementTest(SimpleTestCase):
    """ACAL636 — facteur de regroupement sourcé appliqué à Iz."""

    def test_noyau_compare_ib_a_facteur_fois_iz(self):
        # Ib 60 A : 6 mm² = 70 A suffit seul ; 0,8 × 70 = 56 A non ⇒ 10 mm².
        sans = noyau.proposer_section(60.0, 1.0, 600.0, 50.0)
        avec = noyau.proposer_section(60.0, 1.0, 600.0, 50.0, facteur_iz=0.8)
        self.assertEqual(sans.section_mm2, 6.0)
        self.assertEqual(avec.section_mm2, 10.0)
        self.assertAlmostEqual(avec.iz_a, 0.8 * 98.0)

    def test_le_reglage_sourcé_fait_choisir_plus_gros_et_le_dit(self):
        document = cascade_dc(60.0)
        document['electrical']['cheminements'][0]['longueurSaisieM'] = 1.0
        sans = par_id(service._troncons_du_document(
            document, contexte(courants=courants_cascade(60.0))))['ch1']
        norme = dict(NORME_FR, cablage=service._cablage_societe(
            reglages_cablage(facteur_regroupement=0.8)))
        avec = par_id(service._troncons_du_document(
            document, contexte(norme=norme,
                               courants=courants_cascade(60.0))))['ch1']
        self.assertGreater(avec['section_mm2'], sans['section_mm2'])
        self.assertEqual(avec['section_mm2'], 10.0)
        self.assertEqual(avec['critere_dimensionnant'],
                         'échauffement (facteur de regroupement 0,8, '
                         'source notice câble X)')

    def test_reglage_vide_facteur_un(self):
        self.assertNotIn('facteur_iz', service._cablage_societe(
            reglages_cablage()))


class MemeCablagePourTousTest(SimpleTestCase):
    """ACAL635/636 (lot 25) — le schéma électrique et le résultat du calepinage
    publient le tronçon de ``GET troncons/`` : même câblage société, même
    section, même chute, même règle citée."""

    REGLAGES = reglages_cablage(temperature_service_cable_c=70,
                                alpha_cuivre_par_c=0.00393,
                                facteur_regroupement=0.8)

    def _servi(self):
        return par_id(service.troncons_du_calepinage(object()))['ch1']

    @staticmethod
    def _cles(troncon):
        return {cle: troncon[cle] for cle in
                ('section_mm2', 'chute_pct', 'regle_source')}

    @patch('apps.calepinage.services.electrique.parametres_societe')
    @patch('apps.calepinage.services.electrique.conception_du_calepinage')
    def test_le_schema_lit_la_section_de_troncons(self, conception, reglages):
        from apps.calepinage.services.sld import _norme_du_calepinage

        conception.return_value = (conception_reelle(), {}, {},
                                   DOCUMENT_EXEMPLE)
        reglages.return_value = self.REGLAGES
        schema = par_id(service.troncons_de_la_conception(
            conception_reelle(), DOCUMENT_EXEMPLE,
            _norme_du_calepinage(object())))['ch1']
        self.assertIn('résistivité à 70 °C', schema['regle_source'])
        self.assertEqual(self._cles(schema), self._cles(self._servi()))

    @patch('apps.calepinage.services.electrique.parametres_societe')
    @patch('apps.calepinage.services.electrique.conception_du_calepinage')
    def test_le_resultat_lit_la_section_de_troncons(self, conception,
                                                    reglages):
        # ``resultat_calepinage`` passe ``norme_des_troncons(reglages, norme)``
        # où ``norme`` est le verdict publié sur les MÊMES réglages.
        conception.return_value = (conception_reelle(), {}, {},
                                   DOCUMENT_EXEMPLE)
        reglages.return_value = self.REGLAGES
        publie = par_id(service.troncons_de_la_conception(
            conception_reelle(), DOCUMENT_EXEMPLE,
            service.norme_des_troncons(
                self.REGLAGES, norme_applicable(self.REGLAGES))))['ch1']
        self.assertEqual(self._cles(publie), self._cles(self._servi()))

    def test_sans_norme_le_verdict_reste_celui_de_la_norme(self):
        sans = norme_applicable({})
        self.assertEqual(service.norme_des_troncons({}, sans), sans)
