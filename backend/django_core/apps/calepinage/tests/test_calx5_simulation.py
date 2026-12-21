"""CALX5 — L'ORCHESTRATION de la simulation, bout en bout et SANS BASE.

CE QUE CE FICHIER AFFIRME
--------------------------
1. **le contexte** que ``services/simulation.py`` bâtit porte EXACTEMENT ce
   que les vingt-quatre étapes et les six blocs aval déclarent lire — une clé
   oubliée ici, et l'étape correspondante s'omet en silence sur toute la
   flotte ;
2. **les refus NOMMENT le champ** : sans mode météo saisi, la simulation est
   refusée en nommant ``parametres.simulation.mode_meteo`` (jamais un
   « simulation impossible » générique, règle fondateur du 08/09/2026) ;
3. **la chaîne RÉELLE tourne** sur une réponse météo rejouée : la production
   publiée est un NOMBRE, la cascade suit ``ORDRE_ETAPES`` au poste près, et
   l'en-tête ``simulation`` est écrit avec l'empreinte des entrées ;
4. **la porte HTTP** est routée sous ``simuler/``, en POST, et le suivi passe
   par le kind EXISTANT (D-CALX 12) ;
5. **le contrat committé** ``contract_samples/calepinage_simulation.json`` a
   bien les clés que les producteurs publient — la FORME, jamais les valeurs :
   les nombres de l'exemple sont des placeholders assumés.

AUCUNE BASE, AUCUN RÉSEAU. Le matériel et les réglages société sont INJECTÉS
(``materiel=`` / ``reglages=``, les mêmes seams que
``services/electrique.py::conception_du_calepinage``), et la météo vient d'un
client DOUBLE qui rejoue une réponse fabriquée ici. Les tests qui exigeraient
l'ORM (l'écriture sur ``Calepinage.resultat``, la relecture par
``GET resultat/``) sont écrits en ``TestCase`` et NE SONT PAS EXÉCUTÉS sur le
poste de développement (aucune base) — ils tournent en CI.

Run :
    python manage.py test apps.calepinage.tests.test_calx5_simulation -v2
"""
import json
import pathlib
from unittest import mock

from django.test import SimpleTestCase, TestCase

from apps.calepinage.services import simulation as service
from apps.calepinage.services.chaine_pertes import ORDRE_ETAPES
from apps.calepinage.services.simulation import (
    SimulationRefusee, construire_contexte, simuler_calepinage,
)
from apps.calepinage.tests._m0_en_attente import (
    EN_ATTENTE_SIMULATION as EN_ATTENTE, affirmer_non_servies, sans,
)

CONTRAT = json.loads(
    (pathlib.Path(__file__).resolve().parents[1] / 'contract_samples'
     / 'calepinage_simulation.json').read_text(encoding='utf-8'))
#: L'exemple privé des clés posées par ACAL8 avant leurs producteurs.
SERVI = sans(CONTRAT['exemple'], EN_ATTENTE)

MODULE = {
    'vmp_v': 41.5, 'voc_v': 49.6, 'isc_a': 18.4, 'imp_a': 17.1,
    'pmax_wc': 710.0, 'temp_coeff_voc_pct_c': -0.27,
    'temp_coeff_pmax_pct_c': -0.35,
}
ONDULEUR = {
    'n_mppt': 2, 'mppt_v_min': 150.0, 'mppt_v_max': 800.0,
    'v_max_abs': 1000.0, 'i_max_mppt_a': 26.0, 'ac_kw': 10.0, 'phases': 3,
}
MATERIEL = {
    'module': MODULE, 'onduleur': ONDULEUR, 'optimiseur': None,
    'designations': {'module': 'Module d essai',
                     'onduleur': 'Onduleur d essai', 'optimiseur': ''},
    'absents': (),
}

#: Les réglages société SAISIS du cas — chacun avec sa provenance (CALX145).
#: Aucun n'est un défaut : sans eux, la simulation refuse, et c'est le sujet
#: du premier test.
REGLAGES = {
    'simulation': {
        'mode_meteo': {'valeur': 'pluriannuel', 'source': 'note interne',
                       'reference': 'choix du bureau d’études'},
        'fenetre_annees': {'valeur': [2020, 2021], 'source': 'note interne',
                           'reference': 'base PVGIS disponible'},
    },
    'imagerie': {},
    'norme_electrique': {},
    'electrique_societe': {},
}

LAYOUT = {
    'version': 2,
    'pin': {'lat': 33.5731, 'lng': -7.5898},
    'zones': [
        {'id': 'a', 'label': 'PAN-A',
         'geometry': {'count': 12, 'azimuthDeg': 180.0, 'tiltDeg': 15.0,
                      'family': 'surimposition'}},
    ],
}


class _Calepinage:
    """Le strict minimum que le service lit sur un pivot — aucun ORM.

    ``pk = None`` : rien n'est enregistré, et la recherche d'un fichier météo
    déposé (CALX62) s'arrête avant la moindre requête.
    """

    pk = None
    devis_id = None
    titre = 'Calepinage d essai'

    def __init__(self, layout=None, resultat=None, pertes=None):
        self.roof_layout = layout if layout is not None else LAYOUT
        self.resultat = resultat
        self.pertes = pertes or []
        self.company = None


def _points():
    """Deux jours de janvier sur DEUX années — le strict nécessaire.

    Deux années, parce que la variabilité interannuelle ne se MESURE que sur
    plusieurs années observées (CALX184) ; deux jours, parce qu'une année
    entière ne dirait rien de plus sur la FORME publiée.
    """
    points = []
    for annee in (2020, 2021):
        for jour in (15, 16):
            for heure in range(24):
                globale = max(0.0, 700.0 - abs(heure - 13) * 90.0)
                points.append({
                    'annee': annee, 'mois': 1, 'jour': jour, 'heure': heure,
                    'gi_w_m2': globale,
                    'gb_i_w_m2': globale * 0.8,
                    'gd_i_w_m2': globale * 0.18,
                    'gr_i_w_m2': globale * 0.02,
                    't2m_c': 14.0, 'ws10m': 2.5,
                    'h_sun_deg': max(0.0, 55.0 - abs(heure - 13) * 7.0),
                })
    return points


def _reponse_meteo():
    """La réponse d'irradiance REJOUÉE, à la forme de ``serie_irradiance``."""
    points = _points()
    return {
        'service': 'seriescalc',
        'points': points,
        'composantes_disponibles': True,
        'motif_composantes': None,
        'serie_horaire': {'pas_minutes': 60, 'tronquee': False,
                          'colonnes': ['annee', 'mois', 'jour', 'heure',
                                       'gi_w_m2', 't2m_c'],
                          'points': points},
        'meteo': {
            'service': 'seriescalc',
            'base_rayonnement': 'PVGIS-SARAH3',
            'base_meteo': 'ERA5',
            'fenetre_annees': '2020-2021',
            'annees': [2020, 2021],
            'point': {'lat': 33.5731, 'lon': -7.5898, 'altitude_m': 50.0},
            'horizon': {'origine': 'dem_pvgis', 'hauteur_max_deg': 8.5,
                        'base_horizon': 'SRTM'},
            'url': 'https://re.jrc.ec.europa.eu/api/v5_3/seriescalc',
            'obtenue_le': '2026-09-21T10:14:00Z',
            'depuis_cache': False,
            'convention_azimut': 'pvgis_sud_0_est_-90',
            'heure': {'base': 'locale_standard', 'fuseau_site': None,
                      'decalage_minutes': []},
        },
        'annees': [2020, 2021],
        'url': 'https://re.jrc.ec.europa.eu/api/v5_3/seriescalc',
        'depuis_cache': False,
    }


class _ClientRejoue:
    """Un client PVGIS double : il rejoue une réponse, il n'appelle rien.

    Il n'expose QUE ``serie_irradiance`` : l'écart contre PVcalc (CALX195) est
    donc publié sans mesure, avec son motif — ce qui est exactement ce qu'on
    veut affirmer d'un client qui ne sait pas demander une production.
    """

    def __init__(self, reponse=None):
        self.reponse = reponse if reponse is not None else _reponse_meteo()
        self.demandes = []

    def serie_irradiance(self, **parametres):
        self.demandes.append(parametres)
        return self.reponse


def _simuler(calepinage=None, **kwargs):
    """La simulation du cas, matériel et réglages INJECTÉS, rien d'écrit."""
    kwargs.setdefault('client', _ClientRejoue())
    kwargs.setdefault('materiel', MATERIEL)
    kwargs.setdefault('reglages', REGLAGES)
    kwargs.setdefault('enregistrer', False)
    return simuler_calepinage(calepinage or _Calepinage(), **kwargs)


# ═══════════════════════════════════════════════════════════════════════════
# 1. LE CONTEXTE — ce que les producteurs purs déclarent lire
# ═══════════════════════════════════════════════════════════════════════════

class ContexteTest(SimpleTestCase):
    """Le contexte porte CHAQUE clé qu'une étape ou un bloc aval lit."""

    #: Les clés que les vingt-quatre étapes et les six blocs aval lisent,
    #: relevées dans leurs modules (``contexte.get('…')``). Une clé qui
    #: disparaîtrait d'ici ferait s'omettre son étape en silence.
    ATTENDUES = (
        'reglages_simulation', 'fiche_module', 'fiche_onduleur',
        'fiche_optimiseur', 'fiches_modules', 'designations', 'materiel',
        'site', 'plans', 'layout', 'ombrage', 'horizon', 'entree_electrique',
        'electrique', 'affectation', 'cables', 'cheminement', 'norme',
        'suivi_mpp_par_module', 'postes_saisis', 'consommation', 'batterie',
        'raccordement', 'hors_reseau', 'hash_entree',
    )

    def test_toutes_les_cles_declarees_sont_presentes(self):
        contexte, _meta = construire_contexte(_Calepinage(),
                                              materiel=MATERIEL,
                                              reglages=REGLAGES)

        manquantes = sorted(set(self.ATTENDUES) - set(contexte))
        self.assertEqual(
            manquantes, [],
            'Clé(s) de contexte absente(s) : %s. Une étape qui la lit '
            's\'omettrait en silence sur toute la flotte.' % manquantes)

    def test_le_pan_porte_l_azimut_pvgis_et_sa_geometrie_brute(self):
        contexte, meta = construire_contexte(_Calepinage(),
                                             materiel=MATERIEL,
                                             reglages=REGLAGES)

        plan = contexte['plans'][0]
        self.assertEqual(plan['cle'], 'PAN-A')
        self.assertEqual(plan['azimut_deg'], 180.0)
        # Convention PVGIS : 0 = sud. Un azimut de FACE à 180° (plein sud)
        # devient donc 0 — c'est la conversion, pas un chiffre inventé.
        self.assertEqual(plan['azimut_pvgis_deg'], 0.0)
        self.assertEqual(plan['geometry']['tiltDeg'], 15.0)
        self.assertEqual(plan['type_pose'], 'surimposition')
        self.assertEqual([p['cle'] for p in meta['plans_equipes']], ['PAN-A'])

    def test_l_ombrage_porte_le_document_pour_l_acces_par_module(self):
        contexte, _meta = construire_contexte(_Calepinage(),
                                              materiel=MATERIEL,
                                              reglages=REGLAGES)

        self.assertIs(contexte['ombrage']['layout'], contexte['layout'])

    def test_les_postes_saisis_restent_la_liste_plate(self):
        calepinage = _Calepinage(pertes=[
            {'poste': 'soiling', 'libelle': 'Salissure', 'pct': 2.0,
             'source': 'societe'},
        ])
        contexte, _meta = construire_contexte(calepinage, materiel=MATERIEL,
                                              reglages=REGLAGES)

        self.assertIsInstance(contexte['postes_saisis'], list)
        self.assertEqual(contexte['postes_saisis'][0]['poste'], 'soiling')

    def test_aucune_epingle_aucune_coordonnee_inventee(self):
        sans_pin = {cle: valeur for cle, valeur in LAYOUT.items()
                    if cle != 'pin'}
        contexte, _meta = construire_contexte(_Calepinage(sans_pin),
                                              materiel=MATERIEL,
                                              reglages=REGLAGES)

        self.assertIsNone(contexte['site']['lat'])
        self.assertIsNone(contexte['site']['lon'])


# ═══════════════════════════════════════════════════════════════════════════
# 2. LES REFUS — chacun NOMME son champ
# ═══════════════════════════════════════════════════════════════════════════

class RefusTest(SimpleTestCase):
    """Un refus pointe LE champ à corriger, jamais un message générique."""

    def test_sans_mode_meteo_la_simulation_est_refusee_en_le_nommant(self):
        reglages = dict(REGLAGES, simulation={})

        with self.assertRaises(SimulationRefusee) as refus:
            _simuler(reglages=reglages)

        self.assertEqual(refus.exception.champ,
                         'parametres.simulation.mode_meteo')
        self.assertIn('mode météo', refus.exception.motif)

    def test_un_mode_inconnu_est_refuse_sous_la_meme_cle(self):
        reglages = dict(REGLAGES, simulation={
            'mode_meteo': {'valeur': 'meteonorm', 'source': 'note'},
        })

        with self.assertRaises(SimulationRefusee) as refus:
            _simuler(reglages=reglages)

        self.assertEqual(refus.exception.champ,
                         'parametres.simulation.mode_meteo')

    def test_le_mode_annee_type_sans_transposition_nomme_le_reglage(self):
        # ACAL1715 — l'année type se transpose : sans modèle saisi, le refus
        # nomme LE réglage (jamais « la chaîne ne peut pas démarrer »).
        reglages = dict(REGLAGES, simulation={
            'mode_meteo': {'valeur': 'tmy', 'source': 'note interne'},
        })

        with self.assertRaises(SimulationRefusee) as refus:
            _simuler(reglages=reglages)

        self.assertEqual(refus.exception.champ,
                         'parametres.simulation.modele_transposition')
        self.assertEqual([ligne['champ'] for ligne in refus.exception.manquants],
                         ['parametres.simulation.modele_transposition',
                          'parametres.simulation.albedo_mensuel'])
        self.assertNotIn('ne peut pas démarrer', refus.exception.motif)

    def test_le_mode_annee_type_transpose_aboutit(self):
        # ACAL1715 — l'année type PVGIS (enregistrée) est transposée sur le
        # pan ; le modèle et l'albédo sont nommés, aucune année n'est publiée.
        from apps.calepinage.services.pvgis_serie import ClientPvgis, _Cache
        from apps.calepinage.tests.test_calx153_tmy_vs_pluriannuel import (
            TransportEnregistre, charger)

        pvgis = ClientPvgis(TransportEnregistre(charger('tmy_casablanca.json')),
                            cache=_Cache(), dormir=lambda _s: None)
        client = _ClientRejoue()
        client.tmy = pvgis.tmy
        reglages = dict(REGLAGES, simulation={
            'mode_meteo': {'valeur': 'tmy', 'source': 'note interne'},
            'modele_transposition': {'valeur': 'perez', 'source': 'note'},
            'albedo_mensuel': {'valeur': 0.2, 'source': 'note'},
        })

        blocs = _simuler(client=client, reglages=reglages)['blocs']
        meteo = blocs['meteo']

        self.assertEqual(meteo['mode'], 'tmy')
        self.assertEqual(meteo['annees'], [])
        self.assertEqual(meteo['service'], 'tmy')
        self.assertEqual(meteo['transposition']['modele'], 'perez')
        self.assertEqual(meteo['transposition']['albedo']['source'], 'note')
        self.assertGreater(blocs['production']['total']['p50_kwh'], 0)
        # Revue lot 6 — une année type reste UNE année (jamais « pluriannuelle »).
        from apps.calepinage.services.performance import PERIODE_ANNEE_TYPE
        self.assertEqual(blocs['performance']['periode'], PERIODE_ANNEE_TYPE)

    def test_acal1715_l_annee_type_est_transposee_sur_le_plan_du_pan(self):
        # ACAL1715 — pan 20° / est : la transposition reçoit l'inclinaison et
        # l'azimut DU PAN, jamais un plan horizontal (0°).
        from unittest import mock

        from apps.calepinage.services import transposition
        from apps.calepinage.services.pvgis_serie import (
            ClientPvgis, _Cache, azimut_pvgis)
        from apps.calepinage.tests.test_calx153_tmy_vs_pluriannuel import (
            TransportEnregistre, charger)

        pvgis = ClientPvgis(TransportEnregistre(charger('tmy_casablanca.json')),
                            cache=_Cache(), dormir=lambda _s: None)
        client = _ClientRejoue()
        client.tmy = pvgis.tmy
        reglages = dict(REGLAGES, simulation={
            'mode_meteo': {'valeur': 'tmy', 'source': 'note interne'},
            'modele_transposition': {'valeur': 'perez', 'source': 'note'},
            'albedo_mensuel': {'valeur': 0.2, 'source': 'note'},
        })
        pan = {'id': 'a', 'label': 'PAN-A',
               'geometry': {'count': 12, 'azimuthDeg': 90.0, 'tiltDeg': 20.0,
                            'family': 'surimposition'}}
        calepinage = _Calepinage(dict(LAYOUT, zones=[pan]))

        with mock.patch.object(
                transposition, 'transposer_annee_type',
                wraps=transposition.transposer_annee_type) as espion:
            _simuler(calepinage, client=client, reglages=reglages)

        self.assertTrue(espion.called)
        for appel in espion.call_args_list:
            plan = appel.args[1]
            self.assertEqual(plan['inclinaison_deg'], 20.0)
            self.assertEqual(plan['azimut_pvgis_deg'], azimut_pvgis(90.0))
            self.assertNotEqual(plan['azimut_pvgis_deg'], 0.0)

    def test_sans_pan_equipe_le_refus_nomme_les_plans(self):
        vide = dict(LAYOUT, zones=[])

        with self.assertRaises(SimulationRefusee) as refus:
            _simuler(_Calepinage(vide))

        self.assertEqual(refus.exception.champ, 'plans')

    def test_sans_epingle_le_refus_nomme_le_point_du_site(self):
        sans_pin = {cle: valeur for cle, valeur in LAYOUT.items()
                    if cle != 'pin'}

        with self.assertRaises(SimulationRefusee) as refus:
            _simuler(_Calepinage(sans_pin))

        self.assertEqual(refus.exception.champ, 'site.pin')


def _geo(ville):
    """Le contexte géographique d'un lead SANS repère, de ville ``ville``."""
    return {'pin': None, 'outline': None, 'adresse': ville, 'ville': ville,
            'source': None}


class SiteSansEpingleTest(SimpleTestCase):
    """T4-U1-003 — jamais une simulation sur un point par défaut anonyme.

    Le toit créé « par ses dimensions » sur une carte jamais localisée
    arrivait avec l'épingle au CENTRE PAR DÉFAUT de la carte (31,79 ; −7,09) :
    le rapport imprimait « Coordonnées — », 737 m d'altitude et 1 832 kWh/kWc
    contre 1 599 au devis. Sans épingle, le site est la ville de référence du
    devis (dite) ; sans ville résolue, la simulation est refusée.
    """

    CENTRE = {'lat': 31.789999999984182, 'lng': -7.089999999999918}

    def _sans_pin(self, pin=None):
        layout = {cle: valeur for cle, valeur in LAYOUT.items()
                  if cle != 'pin'}
        if pin is not None:
            layout['pin'] = pin
        return _Calepinage(layout)

    def test_epingle_posee_simulee_telle_quelle_sans_site_de_reference(self):
        client = _ClientRejoue()
        resultat = _simuler(client=client)

        self.assertEqual(client.demandes[0]['lat'], 33.5731)
        self.assertEqual(client.demandes[0]['lon'], -7.5898)
        self.assertNotIn('site', resultat['blocs']['meteo'])

    def _sur_ville(self, calepinage, ville):
        client = _ClientRejoue()
        with mock.patch('apps.calepinage.selectors.contexte_geographique',
                        return_value=_geo(ville)):
            resultat = _simuler(calepinage, client=client)
        return client, resultat

    def test_centre_par_defaut_et_ville_connue_ville_de_reference_dite(self):
        client, resultat = self._sur_ville(self._sans_pin(self.CENTRE),
                                           'casa')

        self.assertEqual((client.demandes[0]['lat'],
                          client.demandes[0]['lon']), (33.573, -7.59))
        site = resultat['blocs']['meteo']['site']
        self.assertEqual(site['source'], 'ville_reference')
        self.assertEqual(site['ville_reference'], 'Casablanca')
        self.assertEqual(site['libelle'], 'Casablanca (ville de référence)')

    def test_sans_epingle_et_ville_connue_ville_de_reference_dite(self):
        client, resultat = self._sur_ville(self._sans_pin(), 'casa')

        self.assertEqual(client.demandes[0]['lat'], 33.573)
        self.assertEqual(resultat['blocs']['meteo']['site']['libelle'],
                         'Casablanca (ville de référence)')

    def test_sans_epingle_ni_ville_refus_dit_quoi_faire_rien_ecrit(self):
        for pin in (None, self.CENTRE):
            calepinage = self._sans_pin(pin)
            with self.subTest(pin=pin), mock.patch(
                    'apps.calepinage.selectors.contexte_geographique',
                    return_value=_geo('')), \
                    self.assertRaises(SimulationRefusee) as refus:
                _simuler(calepinage, enregistrer=True)
            self.assertEqual(refus.exception.champ, 'site.pin')
            self.assertTrue(refus.exception.motif.startswith(
                "Position du site manquante : posez l'épingle du site"))
            self.assertIn('ville du lead', refus.exception.motif)
            self.assertIsNone(calepinage.resultat)

    # T4-U4-013 — un toit tracé par clics à l'échelle du pays : l'épingle est
    # le centre du tracé, À CÔTÉ du centre par défaut (pas dessus), et le
    # document dit que personne n'a localisé le site (``siteLocalise: null``).
    TRACE_PAYS = {'lat': 31.6123, 'lng': -7.3456}

    def _trace_sans_site(self, provenance=None):
        calepinage = self._sans_pin(self.TRACE_PAYS)
        calepinage.roof_layout['siteLocalise'] = provenance
        return calepinage

    def test_t4_u4_013_trace_au_niveau_pays_sans_lead_refuse_rien_ecrit(self):
        calepinage = self._trace_sans_site()
        client = _ClientRejoue()
        with mock.patch('apps.calepinage.selectors.contexte_geographique',
                        return_value={'pin': None, 'outline': None,
                                      'adresse': None, 'ville': None,
                                      'source': None}), \
                self.assertRaises(SimulationRefusee) as refus:
            _simuler(calepinage, client=client, enregistrer=True)
        self.assertEqual(refus.exception.champ, 'site.pin')
        self.assertEqual(client.demandes, [])
        self.assertIsNone(calepinage.resultat)

    def test_t4_u4_013_trace_au_niveau_pays_lead_a_marrakech_dit(self):
        client, resultat = self._sur_ville(self._trace_sans_site(),
                                           'Marrakech')
        self.assertEqual(client.demandes[0]['lat'], 31.63)
        site = resultat['blocs']['meteo']['site']
        self.assertEqual(site['ville_reference'], 'Marrakech')
        self.assertEqual(site['libelle'], 'Marrakech (ville de référence)')

    def test_t4_u4_013_client_sans_lead_adresse_casablanca_dite(self):
        calepinage = self._trace_sans_site()
        client = _ClientRejoue()
        with mock.patch('apps.calepinage.selectors.contexte_geographique',
                        return_value={'pin': None, 'outline': None,
                                      'adresse': 'Casablanca', 'ville': None,
                                      'source': None}):
            resultat = _simuler(calepinage, client=client)
        self.assertEqual(client.demandes[0]['lat'], 33.573)
        self.assertEqual(resultat['blocs']['meteo']['site']['ville_reference'],
                         'Casablanca')

    def test_relecture_m1_adresse_a_deux_villes_jamais_devinee(self):
        """Relecture m1 — « Route d'El Jadida, Casablanca » nomme deux villes :
        le site n'est pas résolu (refus), jamais El Jadida."""
        calepinage = self._trace_sans_site()
        client = _ClientRejoue()
        with mock.patch('apps.calepinage.selectors.contexte_geographique',
                        return_value={'pin': None, 'outline': None,
                                      'adresse': "Route d'El Jadida, Casablanca",
                                      'ville': None, 'source': None}), \
                self.assertRaises(SimulationRefusee) as refus:
            _simuler(calepinage, client=client, enregistrer=True)
        self.assertEqual(refus.exception.champ, 'site.pin')
        self.assertEqual(client.demandes, [])

    def test_t4_u4_013_epingle_localisee_par_l_utilisateur_inchangee(self):
        for provenance in ('adresse', 'epingle', 'trace', 'lead'):
            client = _ClientRejoue()
            with self.subTest(provenance=provenance), mock.patch(
                    'apps.calepinage.selectors.contexte_geographique',
                    return_value=_geo('Marrakech')):
                resultat = _simuler(self._trace_sans_site(provenance),
                                    client=client)
                self.assertEqual((client.demandes[0]['lat'],
                                  client.demandes[0]['lon']),
                                 (31.6123, -7.3456))
                self.assertNotIn('site', resultat['blocs']['meteo'])

    def test_t4_u4_013_document_ancien_sans_provenance(self):
        """Règle sans migration : sans ``siteLocalise``, une épingle à moins de
        2 km d'un centre par défaut n'est pas un site, plus loin elle l'est."""
        pres = {'lat': 31.795, 'lng': -7.085}
        client, resultat = self._sur_ville(self._sans_pin(pres), 'Marrakech')
        self.assertEqual(resultat['blocs']['meteo']['site']['ville_reference'],
                         'Marrakech')
        client, resultat = self._sur_ville(self._sans_pin(self.TRACE_PAYS),
                                           'Marrakech')
        self.assertEqual(client.demandes[0]['lat'], 31.6123)
        self.assertNotIn('site', resultat['blocs']['meteo'])


class SiteDuLeadEnBaseTest(TestCase):
    """T4-U1-003, le cas réel en base : la géométrie porte le centre de carte
    par défaut, aucune épingle n'a été posée, le lead dit sa ville."""

    CENTRE = {'lat': 31.789999999984182, 'lng': -7.089999999999918}

    def _site(self, ville, pin):
        from authentication.models import Company

        from apps.calepinage.models import Calepinage
        from apps.crm.models import Lead

        societe = Company.objects.create(nom='T4U1003', slug='t4u1003')
        lead = Lead.objects.create(company=societe, nom='Villa U1',
                                   ville=ville)
        layout = dict(LAYOUT, pin=pin)
        calepinage = Calepinage.objects.create(
            company=societe, lead_id=lead.pk, titre='Pose U1',
            roof_layout=layout)
        contexte, _meta = construire_contexte(calepinage, materiel=MATERIEL,
                                              reglages=REGLAGES)
        return contexte['site']

    def test_centre_par_defaut_et_lead_a_casablanca_site_de_reference(self):
        site = self._site('Casablanca', self.CENTRE)
        self.assertEqual((site['lat'], site['lon']), (33.573, -7.59))
        self.assertEqual(site['source'], 'ville_reference')
        self.assertEqual(site['libelle'], 'Casablanca (ville de référence)')

    def test_centre_par_defaut_sans_ville_aucun_point(self):
        site = self._site('', self.CENTRE)
        self.assertIsNone(site['lat'])
        self.assertNotIn('source', site)

    def test_epingle_posee_inchangee(self):
        site = self._site('Casablanca', {'lat': 33.5731, 'lng': -7.5898})
        self.assertEqual((site['lat'], site['lon']), (33.5731, -7.5898))
        self.assertNotIn('source', site)


# ═══════════════════════════════════════════════════════════════════════════
# 3. LA CHAÎNE RÉELLE — la production est un NOMBRE, la cascade est complète
# ═══════════════════════════════════════════════════════════════════════════

class ChaineReelleTest(SimpleTestCase):
    """La simulation passe par la VRAIE chaîne, pas par une doublure."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.client_rejoue = _ClientRejoue()
        cls.rendu = _simuler(client=cls.client_rejoue)
        cls.blocs = cls.rendu['blocs']

    def test_la_production_annuelle_est_un_nombre(self):
        p50 = self.blocs['production']['total']['p50_kwh']

        self.assertIsInstance(p50, float)
        self.assertGreater(p50, 0.0)

    def test_la_cascade_suit_l_ordre_des_etapes(self):
        ordre = [etape['etape'] for etape in self.blocs['cascade']['etapes']]

        self.assertEqual(ordre, list(ORDRE_ETAPES))

    def test_chaque_etape_publie_les_douze_cles_du_contrat(self):
        attendues = sorted(CONTRAT['exemple']['cascade']['etapes'][0])

        for etape in self.blocs['cascade']['etapes']:
            self.assertEqual(sorted(etape), attendues, etape['etape'])

    def test_la_meteo_publiee_compte_les_appels_reellement_partis(self):
        # Le compteur publié = les requêtes réellement parties : ce client
        # double ne répond jamais « depuis le cache », chaque demande compte.
        # Chaîne : UN pan, UNE requête, + UNE à 0° (ACAL706, gain
        # d'inclinaison) ; ACAL744 (comparer_bases) : + DEUX requêtes (la
        # base principale puis l'autre base), soit 4.
        self.assertEqual(self.blocs['meteo']['appels_pvgis'],
                         len(self.client_rejoue.demandes))
        self.assertEqual(self.blocs['meteo']['appels_pvgis'], 4)
        self.assertEqual(self.blocs['meteo']['service'], 'seriescalc')

    def test_l_entete_de_simulation_porte_l_empreinte_et_la_duree(self):
        entete = self.blocs[service.CLE_SIMULATION]

        self.assertEqual(entete['hash_entree'], self.rendu['hash_entree'])
        self.assertTrue(entete['calcule_le'].endswith('Z'))
        self.assertIsInstance(entete['duree_s'], float)
        self.assertTrue(entete['version_moteur'])

    def test_les_blocs_du_contrat_sont_tous_ecrits(self):
        attendus = {'production', 'cascade', 'meteo', 'serie_horaire',
                    'incertitude', 'performance', 'validation',
                    'autoconsommation', 'batterie', 'hors_reseau',
                    'consommation', service.CLE_SIMULATION}

        self.assertEqual(sorted(attendus - set(self.blocs)), [])

    def test_les_pertes_saisies_ne_sont_jamais_reecrites(self):
        # D-CALX 11 : ``resultat['pertes']`` est la liste plate des postes
        # SAISIS ; la simulation n'y touche pas.
        self.assertNotIn('pertes', self.blocs)

    def test_sans_fuseau_les_trois_blocs_horaires_sont_omis_avec_leur_motif(
            self):
        for nom in ('batterie', 'autoconsommation', 'hors_reseau'):
            with self.subTest(bloc=nom):
                self.assertTrue(self.blocs[nom]['motif_absence'],
                                'Le bloc « %s » doit DIRE pourquoi il est '
                                'omis.' % nom)

    def test_la_projection_pluriannuelle_a_sa_cle_propre(self):
        # ARBITRAGE de clôture : ``annees[]`` reste les années MÉTÉO
        # observées, la projection de vieillissement vit sous ``projection``.
        production = self.blocs['production']
        self.assertIn('projection', production)
        self.assertIsInstance(production['projection'], list)
        for ligne in production['annees']:
            # ACAL54 — chaque année porte ``observe: true`` : un total
            # OBSERVÉ, jamais forcé à sommer au P50.
            self.assertEqual(sorted(ligne),
                             ['annee', 'kwh', 'observe', 'source'])
            self.assertIs(ligne['observe'], True)

    def test_l_incertitude_refuse_les_quantiles_sans_sigma_source(self):
        # Aucune composante saisie : σ ne peut pas être publié, et les
        # quantiles restent nuls AVEC leur motif (jamais un P50 recopié).
        incertitude = self.blocs['incertitude']
        if incertitude['sigma_total'] is None:
            self.assertTrue(incertitude['motif_refus'])
            self.assertIsNone(incertitude['quantiles']['p90_kwh'])

    def test_la_validation_est_publiee_sans_ecart_faute_de_mesure(self):
        validation = self.blocs['validation']

        self.assertIsNone(validation['ecart_pct'])
        self.assertTrue(validation['motif'])

    def test_aucun_chiffre_n_entre_sans_la_serie(self):
        # La série d'entrée est la DÉFINITION du kWc : p_w = kWc × G(i).
        # Un point sans irradiance n'a donc pas de puissance — pas un zéro.
        reponse = _reponse_meteo()
        reponse['points'][0]['gi_w_m2'] = None
        rendu = _simuler(client=_ClientRejoue(reponse))

        premier = rendu['blocs']['serie_horaire']['points'][0]
        self.assertIsNone(premier['p_w'])


class ModulePoseCascadeTest(SimpleTestCase):
    """ACAL1959 — la cascade publiée porte la LID du module POSÉ, pas du défaut."""

    def test_la_lid_publiee_est_celle_du_module_pose(self):
        import copy

        table = {
            'p-type PERC': {'pct': 1.5, 'source': 'texte', 'reference': 'Table d essai'},
            'N-type TOPCon': {'pct': 0.4, 'source': 'texte', 'reference': 'Table d essai'}}
        reglages = copy.deepcopy(REGLAGES)
        reglages['simulation']['lid_par_techno'] = {
            'valeur': table, 'source': 'note interne', 'reference': 'Table d essai'}
        layout = copy.deepcopy(LAYOUT)
        layout['modules'] = [{'id': 'm1', 'produitId': 22984, 'pmaxWc': 710.0}]
        layout['zones'][0]['geometry']['moduleId'] = 'm1'
        materiel = dict(MATERIEL, produits={'module': 1}, fiches_modules={
            22984: {'specs': dict(MODULE, techno_cellule='N-type TOPCon'), 'designation': 'Module pose'}})
        materiel['module'] = dict(MODULE, techno_cellule='p-type PERC')  # le défaut de l'entrée

        rendu = _simuler(_Calepinage(layout), materiel=materiel, reglages=reglages)

        lid = next(e for e in rendu['blocs']['cascade']['etapes'] if e['etape'] == 'lid')
        self.assertEqual(lid['motif_omission'], '')
        self.assertEqual(lid['entree']['techno_lue'], 'N-type TOPCon')
        self.assertEqual(lid['entree']['pct'], 0.4)


class DureeDeLaSimulationTest(SimpleTestCase):
    """Lot 11 (durée) — mesuré le 04/12/2026 sur la pile de revue : 111 à 122 s pour un pan de
    16 modules, 2 échecs sur 4 à la limite de 120 s, tous dans une demande FACULTATIVE."""

    def test_les_comparaisons_facultatives_recoivent_l_echeance(self):
        import time

        from apps.calepinage.services import meteo_comparee, simulation

        vus = {}

        def espion(nom, vraie):
            def appel(*args, **kwargs):
                vus[nom] = kwargs.get('echeance')
                return vraie(*args, **kwargs)
            return appel

        depart = time.monotonic()
        with mock.patch.object(meteo_comparee, 'comparer_bases',
                               espion('bases', meteo_comparee.comparer_bases)), \
                mock.patch.object(meteo_comparee, 'comparer_nasa_power',
                                  espion('nasa', meteo_comparee.comparer_nasa_power)), \
                mock.patch.object(simulation, 'reponse_pvcalculation',
                                  espion('pvcalc', simulation.reponse_pvcalculation)):
            _simuler()
        self.assertLessEqual(simulation.ECHEANCE_APPELS_FACULTATIFS_S, 90)
        self.assertEqual(sorted(vus), ['bases', 'nasa', 'pvcalc'])
        for nom, echeance in vus.items():
            self.assertIsNotNone(echeance, nom)
            self.assertTrue(
                depart < echeance <= time.monotonic()
                + simulation.ECHEANCE_APPELS_FACULTATIFS_S, nom)

    def test_la_progression_avance_a_chaque_etape(self):
        """La barre restait figée au début pendant ~110 s : chaque étape franchie est publiée,
        en pourcentages croissants, sans jamais annoncer 100 avant la fin de la tâche."""
        etapes = []
        _simuler(progression=etapes.append)
        self.assertGreaterEqual(len(etapes), 4, etapes)
        self.assertEqual(etapes, sorted(set(etapes)), etapes)
        self.assertGreater(etapes[0], 5)
        self.assertLess(etapes[-1], 100)

    def test_la_tache_passe_la_progression_du_job(self):
        from apps.calepinage import tasks

        with open(tasks.__file__, encoding='utf-8') as source:
            texte = source.read()
        appel = texte.split('service_simulation.simuler_calepinage(', 1)[1].split('except', 1)[0]
        self.assertIn('progression=job.marquer_progression', appel)


class FraicheurTest(SimpleTestCase):
    """``forcer=False`` et empreinte inchangée ⇒ aucun recalcul."""

    def test_une_entree_inchangee_rend_la_date_du_calcul_existant(self):
        empreinte = _simuler()['hash_entree']
        calepinage = _Calepinage(resultat={
            service.CLE_SIMULATION: {'hash_entree': empreinte,
                                     'calcule_le': '2026-09-21T10:15:00Z'},
        })

        rendu = _simuler(calepinage)

        self.assertTrue(rendu['deja_calcule'])
        self.assertEqual(rendu['calcule_le'], '2026-09-21T10:15:00Z')

    def test_forcer_recalcule_malgre_l_empreinte_inchangee(self):
        empreinte = _simuler()['hash_entree']
        calepinage = _Calepinage(resultat={
            service.CLE_SIMULATION: {'hash_entree': empreinte,
                                     'calcule_le': '2026-09-21T10:15:00Z'},
        })

        rendu = _simuler(calepinage, forcer=True)

        self.assertFalse(rendu['deja_calcule'])
        self.assertIn('blocs', rendu)


class ServiParResultatTest(SimpleTestCase):
    """CALX70 — ce que la simulation ÉCRIT, ``GET resultat/`` le SERT."""

    def _servi(self, blocs, entete):
        from apps.calepinage.services.electrique import resultat_calepinage

        stocke = dict(blocs)
        stocke[service.CLE_SIMULATION] = entete
        calepinage = _Calepinage(resultat=stocke)
        # ACAL48 — les réglages société entrent dans l'empreinte de
        # simulation : la lecture voit les MÊMES réglages que le calcul.
        return resultat_calepinage(calepinage, materiel=MATERIEL,
                                   reglages=REGLAGES)

    def test_une_simulation_fraiche_est_servie_telle_quelle(self):
        rendu = _simuler()
        blocs = rendu['blocs']

        servi = self._servi(blocs, blocs[service.CLE_SIMULATION])

        self.assertTrue(servi['simule'])
        self.assertFalse(servi['simulation_perimee'])
        self.assertEqual(servi['production']['total']['p50_kwh'],
                         blocs['production']['total']['p50_kwh'])
        self.assertEqual(servi['calcule_le'],
                         blocs[service.CLE_SIMULATION]['calcule_le'])

    def test_une_empreinte_perimee_ne_sert_aucun_chiffre(self):
        blocs = _simuler()['blocs']
        entete = dict(blocs[service.CLE_SIMULATION], hash_entree='0' * 64)

        servi = self._servi(blocs, entete)

        self.assertTrue(servi['simulation_perimee'])
        self.assertIsNone(servi['production'])
        # D-CALX 11 : ``pertes`` garde son TYPE même périmée.
        self.assertEqual(servi['pertes'], [])
        self.assertTrue(servi['motif'])


# ═══════════════════════════════════════════════════════════════════════════
# 4. LA PORTE HTTP — routée, en POST, sur le kind EXISTANT
# ═══════════════════════════════════════════════════════════════════════════

class PorteHttpTest(SimpleTestCase):
    """L'action est DÉCOUVERTE par le routeur DRF, sous le bon chemin."""

    def test_l_action_simuler_est_rattachee_au_viewset(self):
        from apps.calepinage.views.calepinages import CalepinageViewSet

        par_nom = {action.__name__: action
                   for action in CalepinageViewSet.get_extra_actions()}

        self.assertIn('simuler', par_nom)
        self.assertEqual(set(par_nom['simuler'].mapping), {'post'})

    def test_le_chemin_est_celui_du_contrat(self):
        from django.urls import reverse

        self.assertEqual(
            reverse('calepinage-simuler', args=('1',)),
            '/api/django/calepinage/calepinages/1/simuler/')

    def test_la_garde_est_celle_de_la_gestion(self):
        from apps.calepinage.permissions import PeutGererCalepinage
        from apps.calepinage.views.simulation import simuler

        self.assertIn(PeutGererCalepinage,
                      simuler.kwargs['permission_classes'])

    def test_le_suivi_passe_par_le_kind_existant(self):
        # D-CALX 12 — un SECOND kind rendrait GET moteur/resultat/<job>/ 404.
        from apps.calepinage.tasks import KIND_CALEPINAGE, NATURE_SIMULATION

        self.assertEqual(KIND_CALEPINAGE, 'calepinage')
        self.assertEqual(NATURE_SIMULATION, 'simulation')

    def test_l_accuse_a_les_cles_du_contrat(self):
        from apps.calepinage.views.simulation import accuse_de_simulation

        class _Job:
            pk = 7
            kind = 'calepinage'
            statut = 'en_attente'
            progress_pct = 0
            message_erreur = ''

        self.assertEqual(sorted(accuse_de_simulation(_Job())),
                         sorted(CONTRAT['exemple_accepte']))


# ═══════════════════════════════════════════════════════════════════════════
# 5. LE CONTRAT COMMITTÉ — la FORME, jamais les valeurs
# ═══════════════════════════════════════════════════════════════════════════

class ContratTest(SimpleTestCase):
    """L'échantillon décrit ce que les producteurs publient RÉELLEMENT."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.blocs = _simuler()['blocs']

    def test_l_echantillon_porte_les_trois_cles_de_pact10(self):
        for cle in ('endpoint', 'pourquoi', 'exemple'):
            self.assertIn(cle, CONTRAT)

    def test_l_endpoint_est_celui_de_l_action(self):
        self.assertEqual(
            CONTRAT['endpoint'],
            'POST /api/django/calepinage/calepinages/<int:pk>/simuler/')

    def test_les_pertes_restent_une_liste(self):
        # D-CALX 11 : quatre lecteurs itèrent ``pertes`` telle quelle.
        self.assertIsInstance(CONTRAT['exemple']['pertes'], list)
        self.assertIsInstance(CONTRAT['exemple_vide']['pertes'], list)

    def test_l_entete_de_simulation_a_les_quatre_cles(self):
        # ACAL8 (contrat v2) : + version_simulation, reglages_utilises,
        # meteo_fichier — servies par leurs producteurs (EN_ATTENTE).
        self.assertEqual(
            sorted(CONTRAT['exemple']['simulation']),
            ['calcule_le', 'duree_s', 'hash_entree', 'meteo_fichier', 'parties',
             'reglages_utilises', 'version_moteur', 'version_simulation'])
        affirmer_non_servies(self, self.blocs, EN_ATTENTE)
        self.assertEqual(sorted(self.blocs[service.CLE_SIMULATION]),
                         sorted(SERVI['simulation']))

    def test_la_cascade_servie_a_les_cles_de_l_echantillon(self):
        self.assertEqual(sorted(self.blocs['cascade']),
                         sorted(SERVI['cascade']))

    def test_la_meteo_servie_a_les_cles_de_l_echantillon(self):
        self.assertEqual(sorted(self.blocs['meteo']),
                         sorted(SERVI['meteo']))

    def test_la_serie_horaire_servie_a_les_cles_de_l_echantillon(self):
        self.assertEqual(sorted(self.blocs['serie_horaire']),
                         sorted(CONTRAT['exemple']['serie_horaire']))

    def test_l_incertitude_servie_a_les_cles_de_l_echantillon(self):
        self.assertEqual(sorted(self.blocs['incertitude']),
                         sorted(CONTRAT['exemple']['incertitude']))

    def test_la_validation_servie_a_les_cles_de_l_echantillon(self):
        self.assertEqual(sorted(self.blocs['validation']),
                         sorted(CONTRAT['exemple']['validation']))

    def test_acal787_le_total_batterie_servi_a_les_cles_de_l_echantillon(self):
        # Le cas d'essai omet la batterie (pas de fuseau) : le total est
        # produit par l'étape réelle sur la série synthétique de CALX188.
        from apps.calepinage.services.etapes import batterie as etape
        from apps.calepinage.tests.test_calx188_batterie import (
            contexte_de_test, serie_de_test,
        )

        _suite, servi = etape.bloc_batterie(
            serie_de_test(heures=48),
            contexte_de_test(strategie='peak_shaving', heures=48,
                             seuil_effacement_kw=0.5))
        for nom in ('exemple', 'exemple_borne_haute'):
            with self.subTest(exemple=nom):
                attendu = CONTRAT[nom]['batterie']['total']
                self.assertEqual(sorted(servi['total']), sorted(attendu))
                self.assertEqual(sorted(servi['total']['energie']),
                                 sorted(attendu['energie']))
                self.assertEqual(sorted(servi['total']['vieillissement']),
                                 sorted(attendu['vieillissement']))
                # ACAL793 — les faits de la série.
                self.assertEqual(sorted(servi['total']['faits_serie']),
                                 sorted(attendu['faits_serie']))
                # ACAL794 — le mot de verdict : null + motif sans réglage.
                self.assertEqual(
                    sorted(attendu['verdict'] or ['mot', 'seuils_utilises']),
                    ['mot', 'seuils_utilises'])
        # ACAL797 — le secours : coupures null + motif, ou le bloc rejoué.
        sec = CONTRAT['exemple']['batterie']['total']['secours']
        self.assertIsNone(sec['coupures'])
        self.assertTrue(sec['motif_coupures'])
        rejoue = CONTRAT['exemple_borne_haute']['batterie']['total'][
            'secours']['coupures']
        self.assertEqual(sorted(rejoue), sorted([
            'nombre_par_an', 'duree_h', 'heure_debut', 'jours_testes',
            'energie_non_fournie_par_coupure_moyenne_kwh',
            'energie_non_fournie_par_coupure_pire_kwh',
            'energie_non_fournie_kwh', 'mention']))
        self.assertEqual(servi['total']['secours'].keys(), sec.keys())
        # ACAL798 — la liste d'appareils de l'exemple borne haute.
        liste = CONTRAT['exemple_borne_haute']['batterie']['total'][
            'secours']['appareils']
        self.assertEqual(sorted(liste[0]), sorted([
            'nom', 'quantite', 'puissance_continue_kw', 'heures_tenues']))
        self.assertIsNone(sec['appareils'])
        self.assertIsNone(CONTRAT['exemple']['batterie']['total']['verdict'])
        self.assertTrue(
            CONTRAT['exemple']['batterie']['total']['motif_verdict'])
        self.assertIn(
            CONTRAT['exemple_borne_haute']['batterie']['total'][
                'verdict']['mot'], ('trop_petite', 'trop_grande', 'adaptee'))
        self.assertIsNone(CONTRAT['exemple_vide']['batterie']['total'])

    def test_acal801_le_groupe_d_appoint_servi_a_les_cles_de_l_echantillon(
            self):
        from apps.calepinage.services.etapes import hors_reseau as etape
        from apps.calepinage.tests.test_calx191_hors_reseau import (
            GROUPE, contexte_de_test, serie_de_test,
        )

        contexte = contexte_de_test(heures=720, jours=0.1)
        contexte[etape.CLE_CONTEXTE]['groupe'] = GROUPE
        _suite, servi = etape.bloc_hors_reseau(serie_de_test(heures=720),
                                               contexte)
        self.assertEqual(sorted(servi), sorted(
            CONTRAT['exemple']['hors_reseau']))
        for nom in ('exemple', 'exemple_borne_haute'):
            with self.subTest(exemple=nom):
                attendu = CONTRAT[nom]['hors_reseau']['groupe']
                self.assertEqual(sorted(servi['groupe']), sorted(attendu))
                self.assertEqual(sorted(servi['groupe']['par_mois'][0]),
                                 sorted(attendu['par_mois'][0]))
        self.assertIsNone(CONTRAT['exemple_vide']['hors_reseau']['groupe'])
        # ACAL802 — la banque du mois chargé : mêmes clés que l'étape.
        from apps.calepinage.tests.test_calx191_hors_reseau import (
            contexte_de_test as contexte_hr, serie_de_test as serie_hr,
        )

        _suite, annuel = etape.bloc_hors_reseau(
            serie_hr(), contexte_hr(jours=2.0))
        for nom in ('exemple', 'exemple_borne_haute'):
            with self.subTest(exemple=nom, bloc='banque_mois_charge'):
                self.assertEqual(
                    sorted(annuel['banque_mois_charge']),
                    sorted(CONTRAT[nom]['hors_reseau']['banque_mois_charge']))
        self.assertIsNone(
            CONTRAT['exemple_vide']['hors_reseau']['banque_mois_charge'])

    def test_les_trois_blocs_horaires_omis_ont_les_cles_de_exemple_vide(self):
        for nom in ('batterie', 'autoconsommation', 'hors_reseau'):
            with self.subTest(bloc=nom):
                self.assertEqual(sorted(self.blocs[nom]),
                                 sorted(CONTRAT['exemple_vide'][nom]))

    def test_la_production_servie_couvre_les_cles_de_l_echantillon(self):
        # ``par_module`` / ``par_chaine`` n'entrent que lorsque le document
        # porte un accès solaire par module (CALX182) : l'échantillon les
        # décrit, le cas d'essai ne les produit pas.
        attendues = set(CONTRAT['exemple']['production'])
        servies = set(self.blocs['production'])

        self.assertEqual(sorted(attendues - servies - {'par_module',
                                                       'par_chaine'}), [])
        self.assertEqual(sorted(servies - attendues), [])

    def test_la_maille_electrique_est_au_contrat_et_toujours_servie(self):
        # CALX183 — les TROIS blocs de `agregation_electrique` sont toujours
        # PRÉSENTS. Sans table d'affectation ils valent `null` et leur motif
        # part dans `avertissements` : jamais des zéros.
        for cle in service.CLES_AGREGATION:
            with self.subTest(cle=cle):
                self.assertIn(cle, CONTRAT['exemple']['production'])
                self.assertIn(cle, CONTRAT['exemple_vide']['production'])
                self.assertIsNone(CONTRAT['exemple_vide']['production'][cle])
                self.assertIn(cle, self.blocs['production'])

    def test_chaque_chaine_de_l_echantillon_porte_ses_deux_pertes(self):
        # CALX183 — la maille chaîne porte mismatch et écrêtage ; une perte
        # non publiée DIT pourquoi (D-CALX 7), et les clés de CALX182 ne
        # disparaissent pas au passage.
        for ligne in CONTRAT['exemple']['production']['par_chaine']:
            for cle in service.CLES_PERTE_CHAINE:
                self.assertIn(cle, ligne)
            for cle in ('kwc', 'acces_solaire_min_pct',
                        'ecart_intra_chaine_pct', 'source'):
                self.assertIn(cle, ligne)
            if ligne['perte_mismatch_pct'] is None:
                self.assertTrue(ligne['motif_mismatch'])
            if ligne['perte_ecretage_pct'] is None:
                self.assertTrue(ligne['motif_ecretage'])


# ═══════════════════════════════════════════════════════════════════════════
# 6. L'ÉCRITURE EN BASE — écrite, NON EXÉCUTÉE sur le poste (aucune base)
# ═══════════════════════════════════════════════════════════════════════════

class EcritureTest(TestCase):
    """La fusion de clés préserve ce que la simulation ne produit pas.

    NON EXÉCUTÉ localement : ``TestCase`` exige une base de données, et le
    poste de développement n'en a pas. Ce test tourne en CI.
    """

    def test_la_fusion_preserve_les_cles_etrangeres(self):
        from authentication.models import Company

        from apps.calepinage.models import Calepinage
        from apps.crm.models import Client

        societe = Company.objects.create(nom='Simulation Co',
                                         slug='simulation-co')
        client = Client.objects.create(company=societe, nom='Client')
        calepinage = Calepinage.objects.create(
            company=societe, client=client, titre='Simulation',
            roof_layout=LAYOUT,
            resultat={'entree_electrique': {'phases': 3},
                      'pertes': [{'poste': 'soiling', 'pct': 2.0}]})

        # ACAL57 — ``_fusionner`` a disparu au profit de l'écrivain unique.
        from apps.calepinage.services.resultat import modifier_resultat

        modifier_resultat(calepinage, lambda resultat: resultat.update(
            {'production': {'total': {}}}))

        calepinage.refresh_from_db()
        self.assertEqual(calepinage.resultat['entree_electrique'],
                         {'phases': 3})
        self.assertEqual(len(calepinage.resultat['pertes']), 1)
        self.assertIn('production', calepinage.resultat)


class _ProcessusTue(BaseException):
    """Le processus tué par le système (SIGKILL) : aucune exception Python
    n'est attrapée par la tâche, le job reste « en cours » et le message est
    remis en file (``CELERY_TASK_ACKS_LATE`` + ``REJECT_ON_WORKER_LOST``)."""


class LivraisonsBorneesTest(TestCase):
    """ACAL1622 — un calcul que le serveur tue deux fois finit en échec DIT."""

    def setUp(self):
        from django.contrib.auth import get_user_model

        from authentication.models import Company
        from core.models import BackgroundJob

        from apps.calepinage.models import Calepinage
        from apps.calepinage.tasks import KIND_CALEPINAGE
        from apps.crm.models import Lead

        self.societe = Company.objects.create(nom='ACAL1622', slug='acal1622')
        user = get_user_model().objects.create_user(
            username='acal1622', password='x', company=self.societe)
        lead = Lead.objects.create(company=self.societe, nom='Toiture 1622')
        self.calepinage = Calepinage.objects.create(
            company=self.societe, lead_id=lead.pk, titre='Tué 1622',
            roof_layout=LAYOUT)
        self.job = BackgroundJob.objects.create(
            company=self.societe, user=user, kind=KIND_CALEPINAGE,
            statut=BackgroundJob.STATUT_QUEUED)

    def _livrer(self, tache, **corps):
        return tache(job_id=self.job.pk, company_id=self.societe.pk,
                     calepinage_id=self.calepinage.pk, **corps)

    def test_troisieme_livraison_d_un_job_deja_en_cours_echec_dit(self):
        from unittest import mock

        from apps.calepinage import tasks

        with mock.patch('apps.calepinage.services.simulation.'
                        'simuler_calepinage',
                        side_effect=_ProcessusTue) as calcul:
            for _ in range(2):
                with self.assertRaises(_ProcessusTue):
                    self._livrer(tasks.simuler_calepinage)
            self.job.refresh_from_db()
            self.assertEqual((self.job.statut, self.job.progress_pct),
                             ('running', 5))
            issue = self._livrer(tasks.simuler_calepinage)

        # Le calcul n'est PAS relancé une troisième fois.
        self.assertEqual(calcul.call_count, 2)
        self.assertEqual(issue['statut'], 'failed')
        self.job.refresh_from_db()
        self.assertEqual(self.job.statut, 'failed')
        self.assertIn('le calcul a été interrompu par le serveur (mémoire) : '
                      'réessayez ou réduisez la fenêtre météo',
                      self.job.message_erreur)
        # Relire / rouvrir : la charge servie à l'écran porte le motif.
        charge = tasks.resultat_du_job(self.job)
        self.assertEqual(charge['elements'][0]['statut'], 'failed')
        self.assertIn('interrompu', charge['elements'][0]['motif'])

    def test_une_tache_normale_n_est_jamais_marquee_en_echec(self):
        from unittest import mock

        from apps.calepinage import tasks

        rendu = {'deja_calcule': True, 'hash_entree': 'h',
                 'calcule_le': '2026-11-23T10:00:00Z'}
        with mock.patch('apps.calepinage.services.simulation.'
                        'simuler_calepinage', return_value=rendu):
            issue = self._livrer(tasks.simuler_calepinage)
        self.assertEqual(issue['statut'], 'done')
        self.job.refresh_from_db()
        self.assertEqual(self.job.statut, 'done')

    def test_acal1622_le_calcul_json_et_la_relance_ont_la_meme_borne(self):
        """ACAL1622 — les jumeaux ``calculer_calepinage`` et
        ``relancer_moteur_calepinage`` : 3e livraison d'un job « en cours »
        ⇒ échec dit, rien relancé."""
        from unittest import mock

        from apps.calepinage import tasks

        cas = (
            ('apps.calepinage.moteur_service.calepinage_json',
             tasks.calculer_calepinage, {'entree': {'repere': 'a'}}),
            ('apps.calepinage.services.layout.relancer_le_moteur',
             tasks.relancer_moteur_calepinage, {}),
        )
        for cible, tache, corps in cas:
            with self.subTest(tache=tache.name):
                from core.models import BackgroundJob

                from apps.calepinage.tasks import KIND_CALEPINAGE

                self.job = BackgroundJob.objects.create(
                    company=self.societe, user=self.job.user,
                    kind=KIND_CALEPINAGE,
                    statut=BackgroundJob.STATUT_QUEUED)
                with mock.patch(cible, side_effect=_ProcessusTue) as calcul:
                    for _ in range(2):
                        with self.assertRaises(_ProcessusTue):
                            tache(job_id=self.job.pk,
                                  company_id=self.societe.pk,
                                  **({'calepinage_id': self.calepinage.pk}
                                     if 'relancer' in tache.name else {}),
                                  **corps)
                    self.job.refresh_from_db()
                    self.assertEqual(self.job.statut, 'running')
                    issue = tache(
                        job_id=self.job.pk, company_id=self.societe.pk,
                        **({'calepinage_id': self.calepinage.pk}
                           if 'relancer' in tache.name else {}), **corps)
                self.assertEqual(calcul.call_count, 2)
                self.assertEqual(issue['statut'], 'failed')
                self.job.refresh_from_db()
                self.assertEqual(self.job.statut, 'failed')
                self.assertIn('interrompu par le serveur',
                              self.job.message_erreur)

    def test_le_balayage_a_la_meme_borne(self):
        from unittest import mock

        from apps.calepinage import tasks

        with mock.patch('apps.calepinage.services.balayage.balayer',
                        side_effect=_ProcessusTue) as calcul:
            for _ in range(2):
                with self.assertRaises(_ProcessusTue):
                    self._livrer(tasks.balayer_calepinage, corps={})
            issue = self._livrer(tasks.balayer_calepinage, corps={})
        self.assertEqual(calcul.call_count, 2)
        self.assertEqual(issue['statut'], 'failed')


class ManquantsDuMaterielPompageTest(SimpleTestCase):
    """Lot 12 : un pompage n'a pas d'onduleur (D-ACAL-178) ; le serveur ne
    sert jamais ``materiel.onduleur`` comme manquant pour lui."""

    def _champs(self, pompage):
        from apps.calepinage.services.simulation_auto import (
            _manquants_du_materiel)

        with mock.patch('apps.calepinage.services.rapport.est_pompage',
                        return_value=pompage):
            return [m['champ'] for m in _manquants_du_materiel({}, object())]

    def test_pompage_sans_onduleur_ne_manque_que_le_module(self):
        self.assertEqual(self._champs(True), ['materiel.module'])

    def test_hors_pompage_l_onduleur_manque_toujours(self):
        self.assertEqual(self._champs(False),
                         ['materiel.module', 'materiel.onduleur'])


class SimulationAutomatiqueTest(TestCase):
    """ACAL1987 (D-ACAL-90 renversée) — la simulation PART SEULE à
    l'enregistrement d'une pose complète : UN job, jamais deux, jamais de
    boucle, rien pour une pose incomplète (le manque est dit)."""

    def setUp(self):
        from django.contrib.auth import get_user_model

        from authentication.models import Company

        from apps.calepinage.models import Calepinage
        from apps.crm.models import Lead

        self.societe = Company.objects.create(nom='ACAL1987', slug='acal1987')
        self.user = get_user_model().objects.create_user(
            username='acal1987', password='x', company=self.societe)
        lead = Lead.objects.create(company=self.societe, nom='Toiture 1987')
        self.calepinage = Calepinage.objects.create(
            company=self.societe, lead_id=lead.pk, titre='Pose 1987')
        # La tâche directe est le chemin du niveau 14, joué EXPLICITEMENT ; au
        # niveau 15 la pose part par la file du moteur (SimulationParLeMoteurTest).
        niveau_14 = mock.patch('apps.ventes.domain.regles_calcul.REGLES_COURANTES', 14)
        niveau_14.start()
        self.addCleanup(niveau_14.stop)

    def _enregistrer(self, layout, *, user='auteur'):
        """``enregistrer_layout`` sous matériel et réglages du cas, les
        callbacks de fin de transaction JOUÉS, la tâche Celery interceptée."""
        import copy
        from unittest import mock

        from apps.calepinage import tasks
        from apps.calepinage.services.layout import enregistrer_layout

        from .acal_livrables_helpers import patch_materiel

        auteur = self.user if user == 'auteur' else user
        with patch_materiel(), mock.patch.object(
                tasks.simuler_calepinage, 'delay') as depart:
            with self.captureOnCommitCallbacks(execute=True):
                enregistrer_layout(self.calepinage, copy.deepcopy(layout),
                                   user=auteur)
        return depart

    def _jobs(self):
        from core.models import BackgroundJob

        return BackgroundJob.objects.filter(company=self.societe,
                                            kind='calepinage')

    def test_enregistrer_une_pose_neuve_cree_un_job_de_simulation(self):
        depart = self._enregistrer(LAYOUT)
        self.assertEqual(self._jobs().count(), 1)
        depart.assert_called_once()
        corps = depart.call_args.kwargs
        self.assertEqual(corps['calepinage_id'], self.calepinage.pk)
        self.assertEqual(corps['nature'], 'simulation')
        self.assertFalse(corps['forcer'])
        self.assertEqual(self._jobs().get().user_id, self.user.pk)

    def test_reenregistrer_sans_geste_n_en_cree_pas(self):
        self._enregistrer(LAYOUT)
        depart = self._enregistrer(LAYOUT)
        depart.assert_not_called()
        self.assertEqual(self._jobs().count(), 1)

    def test_une_pose_modifiee_relance_une_simulation(self):
        import copy

        from core.models import BackgroundJob

        self._enregistrer(LAYOUT)
        # ACAL2033 — un job EN COURS ne compte pas comme « en attente » : la
        # pose modifiée en lance un nouveau.
        self._jobs().update(statut=BackgroundJob.STATUT_RUNNING)
        autre = copy.deepcopy(LAYOUT)
        autre['zones'][0]['geometry']['count'] += 2
        depart = self._enregistrer(autre)
        depart.assert_called_once()
        self.assertEqual(self._jobs().count(), 2)

    def test_une_rafale_d_enregistrements_differents_ne_laisse_qu_un_job_en_file(
            self):
        import copy

        from apps.calepinage.services.simulation_auto import (
            simulation_automatique_en_cours)

        for rang in range(10):
            pose = copy.deepcopy(LAYOUT)
            pose['zones'][0]['geometry']['count'] += rang
            depart = self._enregistrer(pose)
            if rang:
                depart.assert_not_called()
        self.assertEqual(self._jobs().count(), 1)
        job = self._jobs().get()
        self.calepinage.refresh_from_db()
        self.assertEqual(simulation_automatique_en_cours(self.calepinage),
                         job.pk)
        # Le marqueur porte la DERNIERE empreinte (le job relit le document).
        from core import cache as cache_tenant

        from apps.calepinage.services.simulation import construire_contexte

        from .acal_livrables_helpers import patch_materiel

        marqueur = cache_tenant.get(
            self.societe.pk,
            'calepinage:simulation_auto:%s' % self.calepinage.pk)
        with patch_materiel():
            _contexte, meta = construire_contexte(self.calepinage)
        self.assertEqual(marqueur['hash_entree'], meta['hash_entree'])
        self.assertEqual(marqueur['job_id'], job.pk)

    def test_acal2033_un_job_termine_ou_echoue_ne_compte_pas_comme_en_attente(self):
        """ACAL2033 — seul un job EN FILE regroupe les poses : le job du marqueur terminé ou échoué laisse
        partir un nouveau job pour une pose différente."""
        import copy

        from core.models import BackgroundJob

        self._enregistrer(LAYOUT)
        for rang, statut in enumerate((BackgroundJob.STATUT_DONE, BackgroundJob.STATUT_FAILED), start=1):
            with self.subTest(statut=statut):
                self._jobs().filter(statut=BackgroundJob.STATUT_QUEUED).update(statut=statut)
                pose = copy.deepcopy(LAYOUT)
                pose['zones'][0]['geometry']['count'] += rang
                depart = self._enregistrer(pose)
                depart.assert_called_once()
                self.assertEqual(self._jobs().count(), rang + 1)
                self.assertEqual(self._jobs().filter(statut=BackgroundJob.STATUT_QUEUED).count(), 1)

    def test_le_meme_etat_demande_deux_fois_ne_se_double_pas(self):
        from unittest import mock

        from apps.calepinage import tasks
        from apps.calepinage.services.simulation_auto import (
            ETAT_EN_FILE, lancer_simulation_automatique)

        from .acal_livrables_helpers import patch_materiel

        self._enregistrer(LAYOUT)
        self.assertEqual(self._jobs().count(), 1)
        with patch_materiel(), mock.patch.object(
                tasks.simuler_calepinage, 'delay'):
            self.calepinage.refresh_from_db()
            rendu = lancer_simulation_automatique(self.calepinage,
                                                  user=self.user)
        self.assertEqual(rendu['etat'], ETAT_EN_FILE)
        self.assertEqual(self._jobs().count(), 1)

    def test_une_pose_incomplete_ne_cree_rien_et_dit_ce_qui_manque(self):
        import copy
        from unittest import mock

        from apps.calepinage import tasks
        from apps.calepinage.services.simulation_auto import (
            ETAT_INCOMPLETE, lancer_simulation_automatique)

        from .acal_livrables_helpers import patch_materiel

        vide = copy.deepcopy(LAYOUT)
        vide['zones'][0]['geometry']['count'] = 0
        depart = self._enregistrer(vide)
        depart.assert_not_called()
        self.assertEqual(self._jobs().count(), 0)
        with patch_materiel(), mock.patch.object(
                tasks.simuler_calepinage, 'delay'):
            self.calepinage.refresh_from_db()
            rendu = lancer_simulation_automatique(self.calepinage,
                                                  user=self.user)
        self.assertEqual(rendu['etat'], ETAT_INCOMPLETE)
        self.assertIn('plans', [m['champ'] for m in rendu['manquants']])
        self.assertTrue(all(m['motif'] for m in rendu['manquants']))

    def test_sans_module_ni_onduleur_designes_rien_ne_part(self):
        from unittest import mock

        from apps.calepinage import tasks
        from apps.calepinage.services.simulation_auto import (
            ETAT_INCOMPLETE, lancer_simulation_automatique)

        from .acal_livrables_helpers import patch_materiel

        sans_materiel = dict(MATERIEL, module={}, onduleur={})
        with patch_materiel() as materiel, mock.patch.object(
                tasks.simuler_calepinage, 'delay') as depart:
            materiel.return_value = sans_materiel
            self.calepinage.roof_layout = LAYOUT
            self.calepinage.save()
            rendu = lancer_simulation_automatique(self.calepinage,
                                                  user=self.user)
        self.assertEqual(rendu['etat'], ETAT_INCOMPLETE)
        champs = [m['champ'] for m in rendu['manquants']]
        self.assertIn('materiel.module', champs)
        self.assertIn('materiel.onduleur', champs)
        depart.assert_not_called()

    def test_sans_auteur_rien_ne_part(self):
        depart = self._enregistrer(LAYOUT, user=None)
        depart.assert_not_called()
        self.assertEqual(self._jobs().count(), 0)

    def test_un_calepinage_fige_n_est_jamais_resimule(self):
        from unittest import mock

        with mock.patch('apps.calepinage.services.verrou.est_verrouille',
                        return_value=True):
            depart = self._enregistrer(LAYOUT)
        depart.assert_not_called()
        self.assertEqual(self._jobs().count(), 0)

    def test_une_simulation_a_jour_n_est_pas_relancee(self):
        from unittest import mock

        from apps.calepinage import tasks
        from apps.calepinage.services.simulation import simuler_calepinage
        from apps.calepinage.services.simulation_auto import (
            ETAT_A_JOUR, lancer_simulation_automatique)

        from .acal_livrables_helpers import patch_materiel

        self.calepinage.roof_layout = LAYOUT
        self.calepinage.save()
        with patch_materiel(), mock.patch.object(
                tasks.simuler_calepinage, 'delay') as depart:
            simuler_calepinage(self.calepinage, client=_ClientRejoue(),
                               materiel=MATERIEL, enregistrer=True)
            self.calepinage.refresh_from_db()
            rendu = lancer_simulation_automatique(self.calepinage,
                                                  user=self.user)
        self.assertEqual(rendu['etat'], ETAT_A_JOUR)
        depart.assert_not_called()

    def test_un_resultat_range_comme_une_annee_sur_fichier_court_est_relance(
            self):
        """Lot 22 (reprise A-2) — même empreinte, mais un résultat RANGÉ
        comme une année sur un fichier météo de 7 mois est servi périmé : la
        simulation automatique ne répond pas « à jour » (le devis attendrait
        sans fin, ``SimulationEnCours``) ; elle lit LA garde du bouton,
        ``empreinte_deja_calculee``, et lance le recalcul."""
        from unittest import mock

        from apps.calepinage import tasks
        from apps.calepinage.services.periode_meteo import (
            motif_range_comme_annuel)
        from apps.calepinage.services.simulation import (
            construire_contexte, simuler_calepinage)
        from apps.calepinage.services.simulation_auto import (
            ETAT_LANCEE, lancer_simulation_automatique)

        from .acal_livrables_helpers import patch_materiel

        self.calepinage.roof_layout = LAYOUT
        self.calepinage.save()
        with patch_materiel(), mock.patch.object(
                tasks.simuler_calepinage, 'delay') as depart:
            simuler_calepinage(self.calepinage, client=_ClientRejoue(),
                               materiel=MATERIEL, enregistrer=True)
            self.calepinage.refresh_from_db()
            # L'ancien rangement : sept mois d'un fichier DÉPOSÉ publiés sous
            # la portée annuelle (empreinte d'entrée inchangée). La météo
            # rejouée (``_points``) ne porte que JANVIER : la chaîne publie
            # février à décembre à ``None``. Les sept mois du cas sont donc
            # posés ici : janvier tel que calculé, février à juillet à
            # l'énergie de janvier, août à décembre sans énergie.
            resultat = self.calepinage.resultat
            resultat['meteo']['service'] = 'fichier'
            mensuel = resultat['production']['mensuel']
            janvier = next(ligne['p50_kwh'] for ligne in mensuel
                           if ligne['mois'] == 1)
            self.assertIsNotNone(janvier)
            for ligne in mensuel:
                ligne['p50_kwh'] = janvier if ligne['mois'] <= 7 else None
            resultat['production']['total']['portee'] = 'annee_moyenne'
            self.calepinage.save(update_fields=['resultat'])
            self.calepinage.refresh_from_db()
            _contexte, meta = construire_contexte(self.calepinage)
            self.assertEqual(
                self.calepinage.resultat['simulation']['hash_entree'],
                meta['hash_entree'])
            self.assertIn('7 mois (janvier à juillet)',
                          motif_range_comme_annuel(self.calepinage.resultat))
            with self.captureOnCommitCallbacks(execute=True):
                rendu = lancer_simulation_automatique(self.calepinage,
                                                      user=self.user)
        self.assertEqual(rendu['etat'], ETAT_LANCEE)
        self.assertEqual(self._jobs().count(), 1)
        depart.assert_called_once()

    def test_ecrire_le_resultat_ne_relance_jamais_de_simulation(self):
        """Pas de boucle : la simulation écrit ``resultat`` sans repasser par
        ``enregistrer_layout`` ni par la mise en file."""
        from unittest import mock

        from apps.calepinage.services.simulation import simuler_calepinage

        from .acal_livrables_helpers import patch_materiel

        self.calepinage.roof_layout = LAYOUT
        self.calepinage.save()
        with patch_materiel(), \
                mock.patch('core.jobs.submit') as mise_en_file, \
                mock.patch('apps.calepinage.services.layout.'
                           'enregistrer_layout') as ecriture:
            with self.captureOnCommitCallbacks(execute=True):
                simuler_calepinage(self.calepinage, client=_ClientRejoue(),
                                   materiel=MATERIEL, enregistrer=True)
        mise_en_file.assert_not_called()
        ecriture.assert_not_called()
        self.calepinage.refresh_from_db()
        self.assertIn('production', self.calepinage.resultat)

    def test_la_simulation_en_cours_se_lit_par_le_selecteur(self):
        from apps.calepinage.selectors import simulation_automatique_en_cours

        self.assertIsNone(simulation_automatique_en_cours(self.calepinage))
        self._enregistrer(LAYOUT)
        self.assertEqual(simulation_automatique_en_cours(self.calepinage),
                         self._jobs().get().pk)

    def test_la_simulation_automatique_est_la_tache_du_bouton(self):
        """Même kind, même tâche, même borne de livraisons que « Simuler »."""
        from apps.calepinage import tasks

        self._enregistrer(LAYOUT)
        self.assertEqual(self._jobs().get().kind, tasks.KIND_CALEPINAGE)
        self.assertEqual(tasks.LIVRAISONS_MAX, 2)

    def test_designer_le_materiel_electrique_lance_la_simulation(self):
        """Désigner le matériel (``POST entree-electrique/``) est le dernier
        geste d'une pose complète : il met la simulation en file, seul."""
        from unittest import mock

        from apps.calepinage import tasks
        from apps.calepinage.services.electrique import enregistrer_entree

        from .acal_livrables_helpers import patch_materiel

        self.calepinage.roof_layout = LAYOUT
        self.calepinage.save()
        self.assertEqual(self._jobs().count(), 0)
        with patch_materiel(), mock.patch.object(
                tasks.simuler_calepinage, 'delay') as depart:
            with self.captureOnCommitCallbacks(execute=True):
                enregistrer_entree(self.calepinage, {'dc_m': 42.0},
                                   user=self.user)
        depart.assert_called_once()
        self.assertEqual(self._jobs().count(), 1)

    def _etat_servi(self):
        """``simulation_automatique`` lu par la VRAIE porte ``GET resultat/``."""
        from rest_framework.test import APIClient
        from rest_framework_simplejwt.tokens import AccessToken

        from apps.roles.models import Role
        from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS

        from .acal_livrables_helpers import patch_materiel

        self.user.role, _cree = Role.objects.get_or_create(
            company=self.societe, nom='Directeur',
            defaults={'permissions': list(DIRECTEUR_PERMISSIONS)})
        self.user.save()
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        with patch_materiel():
            reponse = api.get('/api/django/calepinage/calepinages/'
                              f'{self.calepinage.pk}/resultat/')
        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        return reponse.data['simulation_automatique']

    def test_get_resultat_dit_simulation_en_cours(self):
        echantillon = json.loads(
            (pathlib.Path(__file__).resolve().parents[1] / 'contract_samples'
             / 'calepinage_resultat.json').read_text(encoding='utf-8'))
        self._enregistrer(LAYOUT)
        etat = self._etat_servi()
        self.assertEqual(sorted(etat), sorted(
            echantillon['acal1987_simulation_automatique']))
        self.assertTrue(etat['en_cours'])
        self.assertEqual(etat['job_id'], self._jobs().get().pk)
        self.assertEqual(etat['manquants'], [])

    def test_get_resultat_dit_ce_qui_manque_tant_que_la_pose_n_a_pas_bouge(
            self):
        import copy

        vide = copy.deepcopy(LAYOUT)
        vide['zones'][0]['geometry']['count'] = 0
        self._enregistrer(vide)
        etat = self._etat_servi()
        self.assertFalse(etat['en_cours'])
        self.assertIn('plans', [m['champ'] for m in etat['manquants']])
        self.assertTrue(all(m['motif'] for m in etat['manquants']))
        # La pose a changé depuis (sans passer par l'enregistrement) : la liste
        # ne décrit plus ce dossier, elle n'est plus servie.
        self.calepinage.roof_layout = LAYOUT
        self.calepinage.save()
        self.assertEqual(self._etat_servi()['manquants'], [])


class SimulationParLeMoteurTest(TestCase):
    """ACAL2019 (D-ACAL-97, lié au niveau de règles 15 comme ADEV149) — au niveau 15 le bouton
    « Simuler » est une relance FORCÉE du moteur unique (``relancer(…, forcer=True)``, dans un
    job du kind ``calepinage`` dont le 202 garde sa forme) et l'enregistrement d'une pose passe
    par la file du moteur (ADEV139) : un geste = une relance, AUCUNE mise en file directe de
    ``tasks.simuler_calepinage``. Au niveau 14 rien ne change (``SimulationAutomatiqueTest``)."""

    setUp = SimulationAutomatiqueTest.setUp
    _enregistrer = SimulationAutomatiqueTest._enregistrer
    _jobs = SimulationAutomatiqueTest._jobs

    def _niveau(self, niveau):
        from unittest import mock

        from apps.ventes.domain import regles_calcul as RC

        return mock.patch.object(RC, 'REGLES_COURANTES', niveau)

    def _api(self):
        from rest_framework.test import APIClient
        from rest_framework_simplejwt.tokens import AccessToken

        from apps.roles.models import Role
        from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS

        self.user.role, _cree = Role.objects.get_or_create(
            company=self.societe, nom='Directeur', defaults={'permissions': list(DIRECTEUR_PERMISSIONS)})
        self.user.save()
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        return api

    def test_niveau_15_enregistrer_une_pose_passe_par_la_file_du_moteur(self):
        from unittest import mock

        from apps.ventes import tasks as taches_ventes

        with self._niveau(15), mock.patch.object(taches_ventes.task_relancer_conception,
                                                 'apply_async') as relance_du_moteur:
            depart = self._enregistrer(LAYOUT)
        depart.assert_not_called()  # mutant « remettre la mise en file directe » : rouge
        self.assertEqual(self._jobs().count(), 0)
        relance_du_moteur.assert_called_once()  # un geste = UNE relance (file dédupliquée)
        # Porteur = le lead du calepinage (la pose regroupée garde son calepinage dans le marqueur).
        self.assertEqual(relance_du_moteur.call_args.kwargs['kwargs']['lead_id'], self.calepinage.lead_id)

    # ACAL1501 (O-7) — « Simulation en cours » sur le chemin du moteur. Avant la
    # correction, ``_lancer`` (``simulation_auto.py``, branche ``par_le_moteur``) émettait
    # ``pose_enregistree`` sans ranger le marqueur : ``etat_simulation_automatique`` servait
    # ``en_cours: false`` pendant tout le calcul — chaque test ci-dessous est rouge sur ce
    # code dès sa première affirmation « en cours ».

    def _poser_au_niveau_15(self):
        """La pose enregistrée au niveau 15, la tâche du moteur interceptée : ``(relance,
        empreinte)`` — l'appel ``apply_async`` (kwargs de la tâche, jeton compris) et
        l'empreinte de simulation du document enregistré."""
        from django.core.cache import cache

        from apps.calepinage.services.simulation import construire_contexte
        from apps.ventes import tasks as taches_ventes

        from .acal_livrables_helpers import patch_materiel

        cache.clear()
        self.addCleanup(cache.clear)
        with self._niveau(15), mock.patch.object(taches_ventes.task_relancer_conception,
                                                 'apply_async') as relance:
            self._enregistrer(LAYOUT)
            self.calepinage.refresh_from_db()
            with patch_materiel():
                empreinte = construire_contexte(self.calepinage)[1]['hash_entree']
        relance.assert_called_once()
        return relance.call_args.kwargs['kwargs'], empreinte

    def _etat(self, empreinte):
        from apps.calepinage.services.simulation_auto import etat_simulation_automatique

        with self._niveau(15):
            return etat_simulation_automatique(self.calepinage, empreinte)

    def _jouer_la_tache_du_moteur(self, kwargs, **relancer):
        """Ce que ferait le worker : LA tâche mise en file, son ``relancer`` simulé."""
        from apps.ventes.tasks import task_relancer_conception

        with self._niveau(15), mock.patch('apps.ventes.conception.service.relancer', **relancer):
            task_relancer_conception(**kwargs)

    def test_acal1501_niveau_15_la_pose_envoyee_au_moteur_est_dite_en_cours(self):
        from core import cache as cache_tenant

        tache, empreinte = self._poser_au_niveau_15()
        etat = self._etat(empreinte)
        echantillon = json.loads((pathlib.Path(__file__).resolve().parents[1] / 'contract_samples'
                                  / 'calepinage_resultat.json').read_text(encoding='utf-8'))
        self.assertEqual(sorted(etat), sorted(echantillon['acal1987_simulation_automatique']))
        self.assertTrue(etat['en_cours'])  # code d'avant : aucun marqueur ⇒ False
        # Aucun BackgroundJob sur ce chemin : rien que l'écran puisse suivre par
        # ``moteur/resultat/<int:job_id>/`` ; l'identité du travail est rangée (son jeton).
        self.assertIsNone(etat['job_id'])
        self.assertEqual(self._jobs().count(), 0)
        marqueur = cache_tenant.get(self.societe.pk, 'calepinage:simulation_auto:%s' % self.calepinage.pk)
        self.assertEqual((marqueur['hash_entree'], marqueur['jeton_moteur']), (empreinte, tache['jeton']))
        self.assertTrue(tache['jeton'])

    def test_acal1501_travail_du_moteur_fini_n_est_plus_en_cours(self):
        tache, empreinte = self._poser_au_niveau_15()
        self.assertTrue(self._etat(empreinte)['en_cours'])
        self._jouer_la_tache_du_moteur(tache, return_value=mock.Mock(ecrite=True))
        self.assertFalse(self._etat(empreinte)['en_cours'])  # mutant « jeton jamais relu » : rouge

    def test_acal1501_travail_du_moteur_echoue_n_est_plus_en_cours(self):
        tache, empreinte = self._poser_au_niveau_15()
        self.assertTrue(self._etat(empreinte)['en_cours'])
        with self.assertLogs('apps.ventes.conception.receivers', level='ERROR'):
            self._jouer_la_tache_du_moteur(tache, side_effect=RuntimeError('moteur en panne'))
        self.assertFalse(self._etat(empreinte)['en_cours'])  # jamais « en cours » pour toujours

    def test_acal1501_empreinte_changee_n_est_pas_en_cours_pour_le_nouveau_document(self):
        import copy

        from apps.calepinage.services.simulation import construire_contexte

        from .acal_livrables_helpers import patch_materiel

        _tache, empreinte = self._poser_au_niveau_15()
        self.assertTrue(self._etat(empreinte)['en_cours'])
        autre = copy.deepcopy(LAYOUT)
        autre['zones'][0]['geometry']['count'] += 2
        self.calepinage.roof_layout = autre  # le document a changé depuis l'envoi
        self.calepinage.save()
        with self._niveau(15), patch_materiel():
            nouvelle = construire_contexte(self.calepinage)[1]['hash_entree']
        self.assertNotEqual(nouvelle, empreinte)
        self.assertFalse(self._etat(nouvelle)['en_cours'])  # mutant « empreinte non comparée » : rouge
        self.assertTrue(self._etat(empreinte)['en_cours'])  # la relance, elle, vit toujours

    def test_niveau_15_le_bouton_relance_le_moteur_force(self):
        from unittest import mock

        from apps.calepinage import tasks
        from apps.calepinage.services.simulation_auto import simulation_automatique_en_cours

        from .acal_livrables_helpers import patch_materiel

        self.calepinage.roof_layout = LAYOUT
        self.calepinage.save()
        echantillon = json.loads((pathlib.Path(__file__).resolve().parents[1] / 'contract_samples'
                                  / 'calepinage_simulation.json').read_text(encoding='utf-8'))
        api = self._api()
        with self._niveau(15), patch_materiel(), \
                mock.patch.object(tasks.simuler_calepinage, 'delay') as simulation_directe, \
                mock.patch.object(tasks.relancer_moteur_calepinage, 'delay') as depart:
            reponse = api.post(f'/api/django/calepinage/calepinages/{self.calepinage.pk}/simuler/',
                               {'forcer': True}, format='json')
        self.assertEqual(reponse.status_code, 202, reponse.content[:300])
        simulation_directe.assert_not_called()
        depart.assert_called_once()
        job = self._jobs().get()
        self.assertEqual(reponse.data['job_id'], job.pk)  # l'identifiant est celui du job du moteur
        self.assertEqual(sorted(reponse.data), sorted(echantillon['exemple_accepte']))
        self.assertEqual(simulation_automatique_en_cours(self.calepinage), job.pk)
        # Le job : UNE relance forcée du moteur unique, porteur = ce calepinage.
        with self._niveau(15), patch_materiel(), mock.patch('apps.ventes.services.relancer') as relancer:
            relancer.return_value = mock.Mock(refus=None, resultat=None)
            tasks.relancer_moteur_calepinage(job_id=job.pk, company_id=self.societe.pk,
                                             calepinage_id=self.calepinage.pk)
        relancer.assert_called_once()
        self.assertEqual((relancer.call_args.kwargs['forcer'], relancer.call_args.kwargs['calepinage_id'],
                          relancer.call_args.kwargs['auteur']), (True, self.calepinage.pk, self.user))
        job.refresh_from_db()
        # Lot 22 (R1) — ce ``relancer`` simulé ne range AUCUNE simulation de la pose : le job ne
        # dit plus « terminé / déjà calculé » (il le disait, ``calcule_le`` à ``None``) ; il dit
        # en clair que la pose n'a pas été simulée, sans « Réessayer » (champ nommé).
        self.assertEqual(job.statut, job.STATUT_FAILED)
        charge = tasks.resultat_du_job(job)
        self.assertEqual((charge['elements'][0]['champ'], charge['elements'][0]['motif']),
                         ('simulation', tasks.MOTIF_POSE_JAMAIS_SIMULEE))
        self.assertIsNone(charge['resultat'])

    def test_niveau_14_le_bouton_garde_la_simulation_directe(self):
        from unittest import mock

        from apps.calepinage import tasks

        from .acal_livrables_helpers import patch_materiel

        self.calepinage.roof_layout = LAYOUT
        self.calepinage.save()
        api = self._api()
        with self._niveau(14), patch_materiel(), \
                mock.patch.object(tasks.simuler_calepinage, 'delay') as simulation_directe, \
                mock.patch('apps.ventes.services.relancer') as relancer:
            reponse = api.post(f'/api/django/calepinage/calepinages/{self.calepinage.pk}/simuler/',
                               {'forcer': True}, format='json')
        self.assertEqual(reponse.status_code, 202, reponse.content[:300])
        simulation_directe.assert_called_once()
        relancer.assert_not_called()

    # ── Lot 22 (simulation 534) — la tâche du bouton, ``relancer`` RÉEL (jamais simulé ici) ──

    def _pose_simulee_puis_perimee(self, saisie):
        """La pose simulée une fois (entête rangée), puis ``saisie`` enregistrée sur l'entrée
        électrique (batterie, stratégie…) : la simulation est périmée, l'empreinte de la
        conception imprimée (``layout_hash``) n'a pas bougé. Rend l'entête d'avant."""
        from apps.calepinage.services.comparaison import simulation_perimee_du_calepinage
        from apps.calepinage.services.electrique import enregistrer_entree
        from apps.calepinage.services.simulation import CLE_SIMULATION
        from apps.ventes.domain.geometrie import layout_hash

        from .acal_livrables_helpers import patch_materiel

        self.calepinage.roof_layout = LAYOUT
        self.calepinage.save()
        with patch_materiel():
            simuler_calepinage(self.calepinage, client=_ClientRejoue(), materiel=MATERIEL, enregistrer=True)
            self.calepinage.refresh_from_db()
            avant = dict(self.calepinage.resultat[CLE_SIMULATION])
            empreinte_imprimee = layout_hash(self.calepinage.roof_layout)
            enregistrer_entree(self.calepinage, saisie)
            self.calepinage.refresh_from_db()
            self.assertTrue(simulation_perimee_du_calepinage(self.calepinage), saisie)
        self.assertEqual(layout_hash(self.calepinage.roof_layout), empreinte_imprimee)
        return avant

    def _cliquer_simuler(self, *patches):
        """Le job du bouton « Simuler » au niveau 15, joué par la VRAIE tâche et le VRAI
        ``relancer`` : la pose passe par la vraie porte du moteur (``_base_de_la_pose``) ;
        seuls la météo (rejouée), le lieu du lead et le calcul du MARCHÉ (hors de ce test,
        refusé après avoir lu la pose) sont remplacés. Rend ``(job, charge publiée)``."""
        import contextlib
        from types import SimpleNamespace

        from core.models import BackgroundJob

        from apps.calepinage import tasks
        from apps.ventes.conception import moteur
        from apps.ventes.domain.taille import AutoDevisError

        from .acal_livrables_helpers import patch_materiel

        base_de_la_pose = moteur._base_de_la_pose

        def calcul_du_marche(resultat, lead, company, entrees, **_options):
            base_de_la_pose(resultat, SimpleNamespace(), company)
            raise AutoDevisError('Calcul du marché hors de cet essai.')

        job = BackgroundJob.objects.create(company=self.societe, user=self.user, kind=tasks.KIND_CALEPINAGE,
                                           statut=BackgroundJob.STATUT_QUEUED)
        with contextlib.ExitStack() as pile:
            for gestionnaire in (self._niveau(15), patch_materiel(),
                                 mock.patch.object(service, 'ClientPvgis', _ClientRejoue),
                                 mock.patch.object(moteur, 'refus_localisation', return_value=None),
                                 mock.patch.object(moteur, '_residentiel', calcul_du_marche),
                                 mock.patch.object(moteur, '_ci', calcul_du_marche), *patches):
                pile.enter_context(gestionnaire)
            tasks.relancer_moteur_calepinage(job_id=job.pk, company_id=self.societe.pk,
                                             calepinage_id=self.calepinage.pk)
        job.refresh_from_db()
        return job, tasks.resultat_du_job(job)

    def _pose_jamais_simulee(self):
        """La pose tracée, AUCUNE simulation rangée."""
        from apps.calepinage.services.simulation import CLE_SIMULATION

        self.calepinage.roof_layout = LAYOUT
        self.calepinage.resultat = {}
        self.calepinage.save()
        self.calepinage.refresh_from_db()
        self.assertNotIn(CLE_SIMULATION, self.calepinage.resultat or {})

    def _hash_servi(self):
        """L'empreinte d'entrée que la simulation aurait AUJOURD'HUI (celle que juge ``GET resultat/``)."""
        from .acal_livrables_helpers import patch_materiel

        self.calepinage.refresh_from_db()
        with patch_materiel():
            return construire_contexte(self.calepinage)[1]['hash_entree']

    def test_niveau_15_simuler_apres_une_batterie_simule_la_pose_a_neuf(self):
        from django.utils import timezone
        from django.utils.dateparse import parse_datetime

        from apps.calepinage.services.simulation import CLE_SIMULATION

        avant = self._pose_simulee_puis_perimee({'batterie': {'strategie': 'autoconso', 'packs': 2, 'couplage': 'ac'}})
        clic = timezone.now().replace(microsecond=0)  # l'horodatage rangé est à la seconde
        job, charge = self._cliquer_simuler()
        # Rouge avant le correctif : la tâche ne posait aucun contexte, la porte levait
        # « simulation en cours » et le job finissait sur « erreur inattendue ».
        self.assertEqual(job.statut, job.STATUT_DONE, job.message_erreur)
        hash_servi = self._hash_servi()
        rangee = self.calepinage.resultat[CLE_SIMULATION]
        self.assertEqual(rangee['hash_entree'], hash_servi)  # la simulation servie EST à jour
        self.assertNotEqual(rangee['hash_entree'], avant['hash_entree'])
        self.assertGreaterEqual(parse_datetime(rangee['calcule_le']), clic)  # calculée APRÈS le clic
        self.assertEqual(charge['resultat']['hash_entree'], rangee['hash_entree'])
        self.assertEqual(charge['resultat']['calcule_le'], rangee['calcule_le'])

    def test_niveau_15_un_refus_de_la_pose_est_dit_jamais_termine(self):
        from apps.calepinage.services.simulation import CLE_SIMULATION

        avant = self._pose_simulee_puis_perimee({'batterie': {'strategie': 'autoconso', 'packs': 2, 'couplage': 'ac'}})
        motif = 'Le service météo ne répond pas pour ce site : réessayez plus tard.'
        # Le piège : ``moteur._base_de_la_pose`` avale ce refus (production de la ville gardée).
        job, charge = self._cliquer_simuler(mock.patch(
            'apps.calepinage.services.simulation.simuler_calepinage',
            side_effect=SimulationRefusee(motif, champ='meteo')))
        self.assertEqual(job.statut, job.STATUT_FAILED)
        self.assertEqual((charge['elements'][0]['champ'], charge['elements'][0]['motif']), ('meteo', motif))
        self.assertIsNone(charge['resultat'])
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.resultat[CLE_SIMULATION]['hash_entree'], avant['hash_entree'])

    def test_niveau_15_rien_de_simule_n_est_jamais_termine(self):
        """R1 — une pose JAMAIS simulée que le moteur ne lit pas (lead sans ville ni GPS, refus du
        marché avant la pose) : le refus du moteur est dit, jamais « terminé / déjà calculé »."""
        from apps.calepinage import tasks
        from apps.calepinage.services.simulation import CLE_SIMULATION
        from apps.ventes.conception import moteur
        from apps.ventes.domain.taille import AutoDevisError

        refus_du_marche = 'La facture du lead manque : la taille ne se décide pas.'

        def refuse_avant_la_pose(resultat, lead, company, entrees, **_options):
            raise AutoDevisError(refus_du_marche, field='facture_hiver')

        cas = (
            ('ville', moteur.MESSAGE_LOCALISATION, mock.patch.object(moteur, 'refus_localisation', return_value={
                'code': moteur.CODE_LOCALISATION, 'champ': 'ville', 'message': moteur.MESSAGE_LOCALISATION})),
            ('facture_hiver', refus_du_marche, mock.patch.object(moteur, '_residentiel', refuse_avant_la_pose)),
        )
        for champ, message, refus in cas:
            with self.subTest(champ=champ):
                self._pose_jamais_simulee()
                job, charge = self._cliquer_simuler(refus)
                # Rouge avant le correctif : ``done``, ``deja_calcule`` True et ``calcule_le`` None.
                self.assertEqual(job.statut, job.STATUT_FAILED)
                self.assertEqual((charge['elements'][0]['champ'], charge['elements'][0]['motif']),
                                 (champ, tasks.MOTIF_RELANCE_REFUSEE % message))
                self.assertIsNone(charge['resultat'])
                self.calepinage.refresh_from_db()
                self.assertNotIn(CLE_SIMULATION, self.calepinage.resultat or {})

    def test_niveau_15_un_refus_suivi_d_une_simulation_reussie_finit_termine(self):
        """La pose lue DEUX fois dans la même relance (repli d'une désignation, autre option) :
        le premier essai est refusé, le second simule et range. Le refus d'avant ne survit pas."""
        from types import SimpleNamespace

        from apps.calepinage.services.simulation import CLE_SIMULATION
        from apps.ventes.conception import moteur, porte_calepinage
        from apps.ventes.domain.taille import AutoDevisError

        avant = self._pose_simulee_puis_perimee({'batterie': {'strategie': 'autoconso', 'packs': 2, 'couplage': 'ac'}})
        vraie_simulation, base_de_la_pose, essais = porte_calepinage.simuler_la_pose, moteur._base_de_la_pose, []

        def simuler_la_pose(*args):
            essais.append(args)
            if len(essais) == 1:
                raise SimulationRefusee('Le service météo ne répond pas pour ce site : réessayez plus tard.',
                                        champ='meteo')
            return vraie_simulation(*args)

        def deux_lectures(resultat, lead, company, entrees, **_options):
            base_de_la_pose(resultat, SimpleNamespace(), company)
            base_de_la_pose(resultat, SimpleNamespace(), company)
            raise AutoDevisError('Calcul du marché hors de cet essai.')

        job, charge = self._cliquer_simuler(mock.patch.object(porte_calepinage, 'simuler_la_pose', simuler_la_pose),
                                            mock.patch.object(moteur, '_residentiel', deux_lectures))
        self.assertEqual(len(essais), 2)
        # Rouge avant le correctif : le refus « meteo » du premier essai restait rangé, job failed.
        self.assertEqual(job.statut, job.STATUT_DONE, job.message_erreur)
        hash_servi = self._hash_servi()  # relit le calepinage
        rangee = self.calepinage.resultat[CLE_SIMULATION]
        self.assertEqual(rangee['hash_entree'], hash_servi)
        self.assertNotEqual(rangee['hash_entree'], avant['hash_entree'])
        self.assertFalse(charge['resultat']['deja_calcule'])

    def test_niveau_15_le_materiel_du_moteur_est_celui_de_la_simulation_rangee(self):
        """R3 — le chemin nominal : le moteur a composé ses lignes (un panneau, un onduleur), il
        IMPOSE ce matériel à la pose (``_materiel_des_lignes`` → ``simuler_pose`` →
        ``resoudre_materiel``), la simulation est faite à neuf et rangée, et la tâche finit
        « terminée » avec l'heure et la durée de CETTE simulation. Le calcul du marché reste
        remplacé (lignes posées à la main, refus après la lecture de la pose) : la conception
        acceptée de bout en bout par le vrai moteur n'est pas couverte ici."""
        from types import SimpleNamespace

        from django.utils import timezone
        from django.utils.dateparse import parse_datetime

        from apps.calepinage.services.simulation import CLE_SIMULATION
        from apps.ventes.conception import moteur
        from apps.ventes.domain.taille import AutoDevisError

        base_de_la_pose, imposes_lus = moteur._base_de_la_pose, []
        module_id, onduleur_id = 987001, 987002

        def ligne(produit_id, nom, variante=''):
            return SimpleNamespace(type_ligne='produit', optionnelle=False, produit_id=produit_id,
                                   produit=SimpleNamespace(nom=nom), designation=nom, variante=variante)

        def marche_compose(resultat, lead, company, entrees, **_options):
            resultat.lignes = [ligne(module_id, 'Panneau monocristallin 550 Wc'),
                               ligne(onduleur_id, 'Onduleur réseau 5 kW', 'avec')]
            base_de_la_pose(resultat, SimpleNamespace(), company)
            raise AutoDevisError('Calcul du marché hors de cet essai.')

        def resoudre_materiel(company, entree, **_kw):
            imposes_lus.append({cle: entree.get(cle) for cle in ('module_produit', 'onduleur_produit')})
            return MATERIEL  # les fiches du cas (le stock n'a pas de base ici), comme ``patch_materiel``

        avant = self._pose_simulee_puis_perimee({'batterie': {'strategie': 'autoconso', 'packs': 2, 'couplage': 'ac'}})
        clic = timezone.now().replace(microsecond=0)  # l'horodatage rangé est à la seconde
        job, charge = self._cliquer_simuler(
            mock.patch.object(moteur, '_residentiel', marche_compose),
            # Le rôle RANGÉ d'une ligne hors de cet essai : le classifieur des noms décide.
            mock.patch('apps.ventes.domain.classe_ligne.role_stocke', return_value=None),
            mock.patch('apps.calepinage.services.electrique.resoudre_materiel', side_effect=resoudre_materiel))
        self.assertEqual(job.statut, job.STATUT_DONE, job.message_erreur)
        # Le matériel des lignes du moteur est arrivé jusqu'à la résolution de la simulation.
        self.assertIn({'module_produit': module_id, 'onduleur_produit': onduleur_id}, imposes_lus)
        hash_servi = self._hash_servi()  # relit le calepinage
        rangee = dict(self.calepinage.resultat[CLE_SIMULATION])
        self.assertEqual(rangee['hash_entree'], hash_servi)
        self.assertNotEqual(rangee['hash_entree'], avant['hash_entree'])
        self.assertGreaterEqual(parse_datetime(rangee['calcule_le']), clic)
        # La tâche dit CETTE simulation : son heure, sa durée, pas « déjà calculé ».
        self.assertFalse(charge['resultat']['deja_calcule'])
        self.assertEqual(charge['resultat']['hash_entree'], rangee['hash_entree'])
        self.assertEqual(charge['resultat']['calcule_le'], rangee['calcule_le'])
        self.assertIsNotNone(rangee.get('duree_s'))
        self.assertEqual(charge['resultat']['duree_s'], rangee['duree_s'])

    def test_niveau_15_batterie_et_onduleur_designe_la_simulation_reussit_deux_fois(self):
        """ACAL1666 (R86) — calepinage AVEC batterie dont l'onduleur est DÉSIGNÉ à l'étape Électrique
        (copie d'un calepinage : l'onduleur repris), le moteur en retient un AUTRE (hybride, option
        « avec ») : « Simuler » (``tasks.relancer_moteur_calepinage``, vrai moteur jusqu'à
        ``simuler_pose``) réussit, et un second clic réussit aussi. Rouge avant le correctif : le
        matériel du moteur écrasait la désignation, la simulation rangée portait l'empreinte d'un
        autre onduleur que celui que relit ``GET resultat/`` ⇒ « pas à jour » à chaque essai."""
        from types import SimpleNamespace

        from apps.calepinage.services.electrique import CLE_ENTREE
        from apps.calepinage.services.simulation import CLE_SIMULATION
        from apps.ventes.conception import moteur
        from apps.ventes.domain.taille import AutoDevisError

        from .acal_livrables_helpers import _reglages_du_cas

        base_de_la_pose = moteur._base_de_la_pose
        module_id, onduleur_du_moteur, onduleur_designe = 987001, 987002, 987003
        fiches = {onduleur_du_moteur: ({**ONDULEUR, 'ac_kw': 8.0}, 'Onduleur hybride du moteur'),
                  onduleur_designe: (ONDULEUR, 'Onduleur désigné')}

        def ligne(produit_id, nom, variante=''):
            return SimpleNamespace(type_ligne='produit', optionnelle=False, produit_id=produit_id,
                                   produit=SimpleNamespace(nom=nom), designation=nom, variante=variante)

        def marche_compose(resultat, lead, company, entrees, **_options):
            resultat.lignes = [ligne(module_id, 'Panneau monocristallin 550 Wc'),
                               ligne(onduleur_du_moteur, 'Onduleur hybride 8 kW', 'avec')]
            base_de_la_pose(resultat, SimpleNamespace(), company)
            raise AutoDevisError('Calcul du marché hors de cet essai.')

        def resoudre_materiel(company, entree, **_kw):
            # La fiche de l'onduleur que l'entrée désigne (le stock n'a pas de base ici).
            fiche, nom = fiches.get(entree.get('onduleur_produit'), (ONDULEUR, 'Onduleur d essai'))
            return {**MATERIEL, 'onduleur': fiche, 'designations': {**MATERIEL['designations'], 'onduleur': nom}}

        patches = (mock.patch.object(moteur, '_residentiel', marche_compose),
                   mock.patch('apps.ventes.domain.classe_ligne.role_stocke', return_value=None),
                   mock.patch('apps.calepinage.services.electrique.resoudre_materiel', side_effect=resoudre_materiel))
        self._pose_simulee_puis_perimee({'batterie': {'strategie': 'autoconso', 'packs': 2, 'couplage': 'ac'}})
        resultat = dict(self.calepinage.resultat)
        resultat[CLE_ENTREE] = {**resultat[CLE_ENTREE], 'onduleur_produit': onduleur_designe}
        self.calepinage.resultat = resultat
        self.calepinage.save(update_fields=['resultat'])

        job, charge = self._cliquer_simuler(*patches)
        self.assertEqual(job.statut, job.STATUT_DONE, (job.message_erreur, charge['elements'][0]))
        self.calepinage.refresh_from_db()
        with mock.patch('apps.calepinage.services.electrique.resoudre_materiel', side_effect=resoudre_materiel), \
                mock.patch('apps.calepinage.services.electrique.parametres_societe', side_effect=_reglages_du_cas):
            hash_servi = construire_contexte(self.calepinage)[1]['hash_entree']
        rangee = dict(self.calepinage.resultat[CLE_SIMULATION])
        self.assertEqual(rangee['hash_entree'], hash_servi)  # la simulation rangée EST celle servie
        self.assertFalse(charge['resultat']['deja_calcule'])
        # Second lancement : terminé lui aussi, rien à refaire (jamais une boucle « Réessayer »).
        job, charge = self._cliquer_simuler(*patches)
        self.assertEqual(job.statut, job.STATUT_DONE, (job.message_erreur, charge['elements'][0]))
        self.assertTrue(charge['resultat']['deja_calcule'])
        self.assertEqual(charge['resultat']['hash_entree'], rangee['hash_entree'])

    def test_niveau_15_un_devis_de_pompage_dit_que_la_pose_n_est_pas_simulee(self):
        """R2 — le moteur agricole ne lit pas la pose (``pose_reelle`` rend ``None``) : relancer
        ne la simulera jamais. Le job le dit en clair, champ ``marche`` (hors des champs que
        l'écran propose de « Réessayer »), jamais « terminé », jamais le manque ou le refus
        d'un champ qu'on corrigerait pour rien. La substance (simuler ou non la pose d'un
        pompage) n'est PAS décidée ici."""
        from types import SimpleNamespace

        from apps.calepinage import tasks
        from apps.calepinage.services.simulation import CLE_SIMULATION
        from apps.crm.models import Lead
        from apps.ventes.conception import moteur
        from apps.ventes.domain.taille import AutoDevisError

        lectures = []

        def calcul_agricole(resultat, lead, company, entrees, **_options):
            lectures.append(resultat.pose_a_produire)
            raise AutoDevisError('Le débit de la pompe manque.', field='debit_pompe')

        # Les entrées du pompage hors de cet essai (résolution vide) : seul le MARCHÉ compte ici.
        entrees_vides = mock.patch('apps.ventes.domain.pompage.resoudre_entrees',
                                   return_value=(SimpleNamespace(entrees_resolues=lambda: {}), {}))
        saisie = {'batterie': {'strategie': 'autoconso', 'packs': 2, 'couplage': 'ac'}}
        for cas in ('perimee', 'jamais_simulee'):
            with self.subTest(cas=cas):
                avant = self._pose_simulee_puis_perimee(saisie) if cas == 'perimee' else None
                if avant is None:
                    self._pose_jamais_simulee()
                leads = Lead.objects.filter(pk=self.calepinage.lead_id)
                marche_d_avant = leads.get().type_installation
                leads.update(type_installation='agricole')
                job, charge = self._cliquer_simuler(entrees_vides,
                                                    mock.patch.object(moteur, '_agricole', calcul_agricole))
                self.assertTrue(lectures)
                self.assertIsNone(lectures[-1])  # la pose n'a pas été lue : rien ne la simule
                self.assertEqual(job.statut, job.STATUT_FAILED)
                self.assertEqual((charge['elements'][0]['champ'], charge['elements'][0]['motif']),
                                 (tasks.CHAMP_POSE_POMPAGE, tasks.MOTIF_POSE_POMPAGE))
                self.assertIsNone(charge['resultat'])
                self.calepinage.refresh_from_db()
                rangee = (self.calepinage.resultat or {}).get(CLE_SIMULATION)
                self.assertEqual((rangee or {}).get('hash_entree'), (avant or {}).get('hash_entree'))
                leads.update(type_installation=marche_d_avant)

    def test_niveau_15_simulation_en_cours_dit_sa_phrase_sans_cle_de_champ(self):
        from apps.calepinage import tasks
        from apps.ventes.services import MESSAGE_SIMULATION_EN_COURS, SimulationEnCours

        self._pose_simulee_puis_perimee({'batterie': {'strategie': 'autoconso', 'packs': 2, 'couplage': 'ac'}})
        job, charge = self._cliquer_simuler(mock.patch(
            'apps.ventes.conception.porte_calepinage.simuler_la_pose',
            side_effect=SimulationEnCours(MESSAGE_SIMULATION_EN_COURS, field='calepinage')))
        self.assertEqual(job.statut, job.STATUT_FAILED)
        # Rouge avant le correctif : « erreur inattendue » pour un refus PRÉVU.
        self.assertEqual(job.message_erreur, MESSAGE_SIMULATION_EN_COURS)
        self.assertNotIn(tasks.MOTIF_ERREUR_INATTENDUE, job.message_erreur)
        self.assertEqual((charge['elements'][0]['champ'], charge['elements'][0]['motif']),
                         ('', MESSAGE_SIMULATION_EN_COURS))

    def test_niveau_15_l_heure_du_calcul_ne_ment_pas(self):
        from apps.calepinage.services.simulation import CLE_SIMULATION

        self._pose_simulee_puis_perimee({'batterie': {'strategie': 'autoconso', 'packs': 2, 'couplage': 'ac'}})
        job, recalcul = self._cliquer_simuler()
        self.assertEqual(job.statut, job.STATUT_DONE, job.message_erreur)
        self.calepinage.refresh_from_db()
        rangee = dict(self.calepinage.resultat[CLE_SIMULATION])
        # Recalculée par CE job : son heure et sa durée.
        self.assertFalse(recalcul['resultat']['deja_calcule'])
        self.assertEqual((recalcul['resultat']['calcule_le'], recalcul['resultat']['duree_s']),
                         (rangee['calcule_le'], rangee.get('duree_s')))
        # Second clic, rien à refaire : l'heure du calcul EXISTANT, aucune durée inventée.
        job, rien = self._cliquer_simuler()
        self.assertEqual(job.statut, job.STATUT_DONE, job.message_erreur)
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.resultat[CLE_SIMULATION]['calcule_le'], rangee['calcule_le'])
        self.assertTrue(rien['resultat']['deja_calcule'])  # rouge avant le correctif : False écrit en dur
        self.assertEqual(rien['resultat']['calcule_le'], rangee['calcule_le'])
        self.assertIsNone(rien['resultat']['duree_s'])

    def test_niveau_15_les_entrees_hors_conception_resimulent_au_clic(self):
        """Les autres portes d'entrée : une saisie que l'empreinte de SIMULATION lit
        (``ENTREES_ELECTRIQUES_SIMULEES``) mais que l'empreinte imprimée (``layout_hash``) ne
        porte pas périme la simulation ; « Simuler » la refait à neuf, à chaque fois."""
        from apps.calepinage.services.comparaison import simulation_perimee_du_calepinage
        from apps.calepinage.services.simulation import CLE_SIMULATION

        from .acal_livrables_helpers import patch_materiel

        saisies = (
            {'batterie': {'strategie': 'autoconso', 'packs': 2, 'couplage': 'ac'}},  # batterie déclarée
            {'batterie': {'strategie': 'autoconso', 'packs': 3, 'couplage': 'ac'}},  # packs changés
            {'hors_reseau': {'actif': False}},  # mode hors réseau saisi
        )
        for saisie in saisies:
            with self.subTest(saisie=saisie):
                avant = self._pose_simulee_puis_perimee(saisie)
                job, charge = self._cliquer_simuler()
                self.assertEqual(job.statut, job.STATUT_DONE, job.message_erreur)
                hash_servi = self._hash_servi()
                rangee = self.calepinage.resultat[CLE_SIMULATION]
                self.assertEqual(rangee['hash_entree'], hash_servi)
                self.assertNotEqual(rangee['hash_entree'], avant['hash_entree'])
                self.assertFalse(charge['resultat']['deja_calcule'])
                with patch_materiel():
                    self.assertFalse(simulation_perimee_du_calepinage(self.calepinage))

    def test_acal1987_niveau_15_reenregistrer_sans_geste_n_emet_rien(self):
        """ACAL1987 (niveau 15) — la pose neuve émet UNE relance du moteur ; la ré-enregistrer sans geste n'en
        émet aucune et ne crée aucun job de simulation."""
        from unittest import mock

        from apps.ventes import tasks as taches_ventes

        self._poser_au_niveau_15()
        with self._niveau(15), mock.patch.object(taches_ventes.task_relancer_conception,
                                                 'apply_async') as seconde:
            depart = self._enregistrer(LAYOUT)
        seconde.assert_not_called()
        depart.assert_not_called()
        self.assertEqual(self._jobs().count(), 0)

    def test_acal1987_niveau_15_une_pose_incomplete_ne_part_pas_et_dit_ce_qui_manque(self):
        """ACAL1987 (niveau 15) — une pose sans panneau n'émet aucune relance, ne crée aucun job et dit ce
        qui manque."""
        import copy
        from unittest import mock

        from apps.calepinage.services.simulation_auto import ETAT_INCOMPLETE, lancer_simulation_automatique
        from apps.ventes import tasks as taches_ventes

        from .acal_livrables_helpers import patch_materiel

        vide = copy.deepcopy(LAYOUT)
        vide['zones'][0]['geometry']['count'] = 0
        with self._niveau(15), mock.patch.object(taches_ventes.task_relancer_conception,
                                                 'apply_async') as relance:
            depart = self._enregistrer(vide)
            # ACAL2011 : changer la pose le dit toujours au moteur unique (UNE émission, celle de
            # ``enregistrer_layout``) ; ce que la pose incomplète ne fait pas, c'est lancer la simulation.
            relance.reset_mock()
            self.calepinage.refresh_from_db()
            with patch_materiel():
                rendu = lancer_simulation_automatique(self.calepinage, user=self.user)
        relance.assert_not_called()
        depart.assert_not_called()
        self.assertEqual(self._jobs().count(), 0)
        self.assertEqual(rendu['etat'], ETAT_INCOMPLETE)
        self.assertIn('plans', [m['champ'] for m in rendu['manquants']])
        self.assertTrue(all(m['motif'] for m in rendu['manquants']))


class PosePourMoteurTest(TestCase):
    """ACAL2018 — la façade de la pose pour le moteur unique : pose complète ⇒ production de
    LA simulation (détail au même ``hash_entree``) ; incomplète ⇒ manque nommé, aucune
    simulation ; ajustée à la main ⇒ ``a_la_main``. Une autre société n'y lit rien."""

    def setUp(self):
        from authentication.models import Company

        from apps.calepinage.models import Calepinage

        from apps.crm.models import Lead

        self.societe = Company.objects.create(nom='ACAL2018', slug='acal2018')
        lead = Lead.objects.create(company=self.societe, nom='Toiture 2018')
        self.calepinage = Calepinage.objects.create(company=self.societe, lead_id=lead.pk, titre='Pose 2018',
                                                    roof_layout=LAYOUT, layout_hash='e' * 64)

    def _poser(self, **zone):
        import copy

        layout = copy.deepcopy(LAYOUT)
        layout['zones'][0].update(zone)
        self.calepinage.roof_layout = layout
        self.calepinage.save()

    def test_pose_complete_production_de_la_simulation(self):
        from apps.calepinage.services.pose_pour_moteur import pose_servie, simuler_pose

        from .acal_livrables_helpers import patch_materiel

        with patch_materiel():
            pose = pose_servie(self.societe, self.calepinage.pk)
            sortie = simuler_pose(self.calepinage, materiel={'module': 1, 'onduleur': 2}, client=_ClientRejoue())
        self.assertEqual((pose['nb_panneaux'], pose['complete'], pose['a_la_main'], pose['empreinte_pose']),
                         (12, True, False, 'e' * 64))
        self.calepinage.refresh_from_db()
        production = self.calepinage.resultat['production']
        self.assertEqual((sortie['complete'], sortie['production_annuelle'], sortie['hash_entree']),
                         (True, production['total']['p50_kwh'],
                          self.calepinage.resultat[service.CLE_SIMULATION]['hash_entree']))
        self.assertEqual(sortie['production_mensuelle'], [m['p50_kwh'] for m in production['mensuel']])

    def test_simuler_pose_resout_le_materiel_sous_lecture_de_liste(self):
        """Bascule 15 — simulée par le moteur pendant la relance du lead : chaque résolution du
        matériel (un rôle non imposé se lit par la conception du lead) se fait en lecture de liste,
        sinon la conception périmée remettait une relance en file pendant la relance."""
        from apps.calepinage.services import devis_retenu
        from apps.calepinage.services.pose_pour_moteur import simuler_pose

        from .acal_livrables_helpers import patch_materiel

        en_liste = []

        def resoudre(*_args, **_kwargs):
            en_liste.append(devis_retenu._EN_LISTE.get())
            return MATERIEL

        with patch_materiel(), mock.patch('apps.calepinage.services.electrique.resoudre_materiel',
                                          side_effect=resoudre):
            sortie = simuler_pose(self.calepinage, materiel={'module': 1, 'onduleur': 2}, client=_ClientRejoue())
        self.assertTrue(sortie['complete'])
        self.assertTrue(en_liste)
        self.assertNotIn(False, en_liste)
        self.assertFalse(devis_retenu._EN_LISTE.get())  # rendu après le bloc

    def test_lot69_onduleur_propose_sans_devis_n_est_pas_remplace_par_celui_du_moteur(self):
        """Lot 69 — calepinage neuf, ni devis lié ni onduleur désigné : il lit l'onduleur PROPOSÉ (celui
        que « Générer le devis » prendrait). La pose se simule avec lui, pas avec celui de la conception
        du moteur (sinon simulation périmée dès son écriture et refus « matériel divergent »). Sans
        onduleur proposé, le moteur impose toujours le sien (non-régression : mêmes chiffres)."""
        from apps.calepinage.services.pose_pour_moteur import noter_materiel_simule, simuler_pose

        from .acal_livrables_helpers import patch_materiel

        for propose, onduleur_impose in ((7, None), (None, 2)):
            with self.subTest(propose=propose):
                entrees = []

                def resoudre(_societe, entree, **_kwargs):
                    entrees.append(dict(entree))
                    return MATERIEL

                with patch_materiel(), \
                        mock.patch('apps.calepinage.services.electrique.resoudre_materiel', side_effect=resoudre), \
                        mock.patch('apps.calepinage.services.pose_pour_moteur.onduleur_du_devis',
                                   return_value=propose), noter_materiel_simule() as note:
                    sortie = simuler_pose(self.calepinage, materiel={'module': 1, 'onduleur': 2},
                                          client=_ClientRejoue())
                self.assertTrue(sortie['complete'])
                self.assertEqual(entrees[0].get('module_produit'), 1)
                self.assertEqual(entrees[0].get('onduleur_produit') or None, onduleur_impose)
                self.assertEqual(set(note), {'module', 'onduleur'})

    def test_lot69_onduleur_propose_l_empreinte_rangee_est_celle_de_get_resultat(self):
        """Lot 69 (cœur de la correction) — onduleur seulement PROPOSÉ (2 dans la conception du moteur, 7
        pris par le devis) : la simulation du moteur range l'empreinte d'entrée de l'onduleur 7, celle
        que ``GET resultat/`` recalcule (``construire_contexte``). Résolution RÉELLE du matériel
        (``electrique.resoudre_materiel``, ``equipements.materiel_retenu``) ; seuls le catalogue, la
        conception rangée et ``onduleur_du_devis`` sont des doublures."""
        from types import SimpleNamespace

        from apps.calepinage.services import electrique
        from apps.calepinage.services.pose_pour_moteur import simuler_pose

        from .acal_livrables_helpers import _reglages_du_cas

        lus = []

        def produit(_societe, identifiant):
            lus.append(identifiant)
            return SimpleNamespace(pk=identifiant, sku=None)

        def fiche(produit_lu):
            return dict(MODULE if produit_lu.pk == 1 else ONDULEUR)

        conception = {'produits': {'module': 1, 'onduleur': 2}, 'nombre_onduleurs': None, 'longueur': None,
                      'avertissements': (), 'sans_fiche': ()}
        with mock.patch('apps.calepinage.services.electrique.parametres_societe', side_effect=_reglages_du_cas), \
                mock.patch('apps.stock.selectors.get_produit_scoped', side_effect=produit), \
                mock.patch('apps.stock.selectors.specs_for_produit', side_effect=fiche), \
                mock.patch.object(electrique, '_designation', side_effect=lambda p: 'Produit %s' % p.pk), \
                mock.patch.object(electrique, 'famille_de_l_onduleur', return_value=''), \
                mock.patch('apps.calepinage.services.equipements.materiel_de_la_conception',
                           return_value=conception), \
                mock.patch('apps.calepinage.services.devis_apercu.onduleur_du_devis', return_value=7), \
                mock.patch('apps.calepinage.services.pose_pour_moteur.onduleur_du_devis', return_value=7):
            sortie = simuler_pose(self.calepinage, materiel={'module': 1, 'onduleur': 2}, client=_ClientRejoue())
            relu = service.construire_contexte(self.calepinage)[1]['hash_entree']
        self.assertTrue(sortie['complete'])
        self.assertIn(7, lus)
        self.assertNotIn(2, lus)
        self.assertTrue(sortie['hash_entree'])
        self.assertEqual(sortie['hash_entree'], relu)

    def test_pose_incomplete_manque_nomme_aucune_simulation(self):
        from apps.calepinage.services import pose_pour_moteur

        from .acal_livrables_helpers import patch_materiel

        self._poser(geometry=dict(LAYOUT['zones'][0]['geometry'], count=0))
        with patch_materiel(), mock.patch.object(service, 'simuler_calepinage') as simulation:
            pose = pose_pour_moteur.pose_servie(self.societe, self.calepinage.pk)
            sortie = pose_pour_moteur.simuler_pose(self.calepinage, materiel={'module': 1})
        simulation.assert_not_called()  # mutant « simuler une pose incomplète » : rouge
        self.assertFalse(pose['complete'])
        self.assertEqual(sortie['complete'], False)
        self.assertIn('plans', [m['champ'] for m in sortie['manquants']])

    def test_pose_ajustee_a_la_main_et_autre_societe(self):
        from authentication.models import Company

        from apps.calepinage.services.pose_pour_moteur import pose_servie

        from .acal_livrables_helpers import patch_materiel

        def geometrie(pose_manuelle):
            return dict(LAYOUT['zones'][0]['geometry'], poseManuelle=pose_manuelle)

        with patch_materiel():
            # Relecture E6 M2 — la marque ÉCRITE par l'outil de toiture fait foi : un toit trop
            # petit pour la cible (12 posés sur 20 demandés) rempli automatiquement N'EST PAS
            # posé à la main (mutant « ancienne règle » : rouge) ; une pose ajustée l'est.
            self._poser(neededPanels=20, geometry=geometrie(False))
            self.assertIs(pose_servie(self.societe, self.calepinage.pk)['a_la_main'], False)
            self._poser(neededPanels=12, geometry=geometrie(True))
            self.assertIs(pose_servie(self.societe, self.calepinage.pk)['a_la_main'], True)
            # Un document enregistré AVANT la marque garde la règle d'avant (compte ≠ cible).
            self._poser(neededPanels=10)
            self.assertIs(pose_servie(self.societe, self.calepinage.pk)['a_la_main'], True)
            self._poser(neededPanels=12)
            self.assertIs(pose_servie(self.societe, self.calepinage.pk)['a_la_main'], False)
        autre = Company.objects.create(nom='Autre 2018', slug='autre-2018')
        self.assertIsNone(pose_servie(autre, self.calepinage.pk))

    def test_acal2018_la_facade_n_ecrit_rien_de_plus(self):
        """ACAL2018 — « n'écrit rien d'autre » : ``pose_servie`` (complète ou non) et ``simuler_pose`` d'une pose
        incomplète n'émettent aucune écriture SQL et laissent la ligne du calepinage identique."""
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        from apps.calepinage.models import Calepinage
        from apps.calepinage.services.pose_pour_moteur import pose_servie, simuler_pose

        from .acal_livrables_helpers import patch_materiel

        def ecritures(requetes):
            return [q['sql'] for q in requetes
                    if q['sql'].lstrip().upper().startswith(('INSERT', 'UPDATE', 'DELETE'))]

        def ligne():
            return Calepinage.objects.filter(pk=self.calepinage.pk).values().get()

        avant = ligne()
        with patch_materiel(), CaptureQueriesContext(connection) as complete:
            self.assertTrue(pose_servie(self.societe, self.calepinage.pk)['complete'])
        self.assertEqual(ecritures(complete.captured_queries), [])
        self._poser(geometry=dict(LAYOUT['zones'][0]['geometry'], count=0))
        incomplete_avant = ligne()
        with patch_materiel(), mock.patch.object(service, 'simuler_calepinage') as simulation, \
                CaptureQueriesContext(connection) as vide:
            self.assertFalse(pose_servie(self.societe, self.calepinage.pk)['complete'])
            self.assertFalse(simuler_pose(self.calepinage, materiel={'module': 1})['complete'])
        simulation.assert_not_called()
        self.assertEqual(ecritures(vide.captured_queries), [])
        self.assertEqual(ligne(), incomplete_avant)
        self.assertEqual(avant['resultat'], incomplete_avant['resultat'])


class AnnonceDeLaVarianteTest(SimpleTestCase):
    """R3 (lot 69) — une simulation de VARIANTE s'annonce aussi quand un devis y est lié,
    avec le pivot en ``calepinage`` et la variante pour expéditeur (le webhook public,
    branché sur le seul modèle du calepinage, ne part pas)."""

    def test_r3_lot69_variante_annoncee_seulement_avec_un_devis(self):
        from types import SimpleNamespace

        from core import events
        pivot = SimpleNamespace(pk=3, company_id=7)

        class _Variante(SimpleNamespace):
            pass
        avec_devis = _Variante(pk=9, devis_id=41)
        with mock.patch.object(service, '_ecrire_resultat_variante') as ecrire, \
                mock.patch.object(events.calepinage_simule, 'send') as envoi:
            service._ecrire_les_blocs(pivot, avec_devis, {'simulation': {}})
            ecrire.assert_called_once_with(avec_devis, {'simulation': {}})
            envoi.assert_called_once_with(sender=_Variante, calepinage=pivot, company_id=7)
            envoi.reset_mock()
            # Sans devis lié, ou variante jamais enregistrée : rien à annoncer.
            service._ecrire_les_blocs(pivot, _Variante(pk=9, devis_id=None), {})
            service._ecrire_les_blocs(pivot, _Variante(pk=None, devis_id=41), {})
            envoi.assert_not_called()


class SuppositionOnduleurProposeTest(SimpleTestCase):
    """Lot 69 — la production calculée avec un onduleur seulement PROPOSÉ (rien de désigné à l'étape Électrique)
    le DIT dans ``suppose[]``, avec l'étape où le fixer ; absente dès qu'un onduleur est désigné. La forme est celle
    du contrat (``calepinage_resultat.json`` › ``lot69_onduleur_propose``)."""

    CONTRAT = json.loads((pathlib.Path(__file__).resolve().parents[1] / 'contract_samples'
                          / 'calepinage_resultat.json').read_text(encoding='utf-8'))['lot69_onduleur_propose']

    def _suppose(self, provenance, produit=7):
        from apps.calepinage.services.suppositions import supposition_onduleur_propose

        designation = self.CONTRAT['suppose'][0]['valeur']
        return supposition_onduleur_propose({'produits': {'onduleur': produit},
                                             'designations': {'onduleur': designation},
                                             'provenances': {'onduleur': provenance}})

    def test_onduleur_propose_par_le_calcul_est_dit_avec_l_etape_ou_le_fixer(self):
        from apps.calepinage.services.equipements import PROVENANCE_MOTEUR

        self.assertEqual(self._suppose(PROVENANCE_MOTEUR), self.CONTRAT['suppose'])
        self.assertEqual(self.CONTRAT['suppose'][0]['libelle'],
                         "Onduleur proposé par le calcul : Huawei SUN2000-6KTL-M1 — désignez-le à l'étape "
                         "Électrique pour le fixer")

    def test_onduleur_designe_ou_absent_aucune_supposition(self):
        from apps.calepinage.services.electrique import PROVENANCE_EXPLICITE
        from apps.calepinage.services.equipements import PROVENANCE_MOTEUR

        self.assertEqual(self._suppose(PROVENANCE_EXPLICITE), [])
        self.assertEqual(self._suppose(None, produit=None), [])  # micro-onduleurs, pompage : aucun onduleur
        self.assertEqual(self._suppose(PROVENANCE_MOTEUR, produit=None), [])
