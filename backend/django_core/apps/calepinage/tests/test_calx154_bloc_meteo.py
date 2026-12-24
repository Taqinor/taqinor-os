"""CALX154 — `resultat['meteo']` : d'où sort le chiffre de production.

`services/production.py` ne publiait que trois clés sous `production.base`, et
`services/electrique.py` écrivait un `production.base` tout à `None` : ni
l'altitude, ni la base météo, ni l'origine de l'horizon, ni l'URL réellement
appelée n'atteignaient jamais le résultat — pourtant toutes rendues par
`pvgis_serie._provenance` et `horizon.lire_profil`. PVsyst imprime les
paramètres de la source météo employée
(https://www.pvsyst.com/help/project-design/results/index.html) : ce bloc fait
la même chose, en UN endroit.

Les valeurs sont DÉRIVÉES de la réponse PVGIS enregistrée
`tests/fixtures_pvgis/seriescalc_casablanca_sud_irradiance.json` — rejouée par
le client, jamais appelée sur le réseau. Aucune base de données.

Run :
    python manage.py test apps.calepinage.tests.test_calx154_bloc_meteo
"""
from __future__ import annotations

import copy
import json
import pathlib
import unittest

from apps.calepinage.services.chaine_pertes import (
    ALBEDO_FACE_AVANT, CLES_METEO_PUBLIEES, SOUS_BLOCS_METEO, MeteoIndecise,
    appliquer_chaine,
)
from apps.calepinage.services.pvgis_serie import ClientPvgis, _Cache

from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS
from .test_api_liste import BaseApiCalepinage

RACINE = pathlib.Path(__file__).resolve().parents[1]
ECHANTILLONS = RACINE / 'contract_samples'
FIXTURES = pathlib.Path(__file__).resolve().parent / 'fixtures_pvgis'

CONTRAT = json.loads(
    (ECHANTILLONS / 'calepinage_meteo.json').read_text(encoding='utf-8'))


class TransportEnregistre:
    def __init__(self, charge):
        self.charge = charge

    def __call__(self, url, timeout_s):
        return 200, json.dumps(self.charge)


def charge_irradiance():
    return json.loads(
        (FIXTURES / 'seriescalc_casablanca_sud_irradiance.json')
        .read_text(encoding='utf-8'))


def rendu_du_client(charge):
    client = ClientPvgis(TransportEnregistre(charge), cache=_Cache(),
                         dormir=lambda _s: None)
    return client.serie_irradiance(
        lat=33.5, lon=-7.6, inclinaison_deg=15.0, aspect_deg=0.0,
        annee_debut=2020, annee_fin=2020, obtenue_le='2026-09-21T10:14:00Z')


def reglages(**valeurs):
    return {cle: {'valeur': valeur, 'source': 'societe', 'reference': 'essai'}
            for cle, valeur in valeurs.items()}


def contexte_de(rendu, **reglages_supplementaires):
    return {
        'meteo': copy.deepcopy(rendu['meteo']),
        'site': {'lat': 33.5, 'lon': -7.6},
        'reglages_simulation': reglages(mode_meteo='tmy',
                                        **reglages_supplementaires),
    }


def simuler(charge=None, **reglages_supplementaires):
    """Une simulation complète sur la fixture : rend ``(resultat, rendu)``."""
    rendu = rendu_du_client(charge if charge is not None
                            else charge_irradiance())
    contexte = contexte_de(rendu, **reglages_supplementaires)
    contexte['reglages_simulation'].update(
        reglages(mode_meteo='pluriannuel', fenetre_annees='2020-2020'))
    serie = {'pas_minutes': 60, 'points': rendu['points'],
             'colonne_energie': 'p_w'}
    for point in serie['points']:
        point.setdefault('p_w', 0.0)
    resultat = {}
    appliquer_chaine(serie, contexte, resultat=resultat)
    return resultat, rendu


class BlocPublieTest(unittest.TestCase):
    """Le bloc a la FORME du contrat, et rien de plus."""

    def setUp(self):
        self.resultat, self.rendu = simuler()
        self.bloc = self.resultat['meteo']

    def test_le_bloc_est_ecrit_par_la_chaine(self):
        self.assertIn('meteo', self.resultat)

    def test_les_clefs_sont_celles_du_contrat_committe(self):
        # ACAL744 / ACAL746 — ``comparaison_base`` et ``comparaison_nasa_power``
        # sont posées APRÈS la chaîne par ``simuler_calepinage``
        # (meteo_comparee), pas par elle.
        attendues = set(CONTRAT['exemple']['meteo']) - {
            'comparaison_base', 'comparaison_nasa_power'}
        self.assertTrue(
            attendues.issubset(set(self.bloc)),
            'une clé du contrat CALX143 manque au bloc publié : '
            f'{sorted(attendues - set(self.bloc))}')
        for nom, champs in SOUS_BLOCS_METEO.items():
            self.assertEqual(sorted(self.bloc[nom]), sorted(champs), nom)

    def test_station_reste_absente_quand_la_reponse_ne_la_porte_pas(self):
        self.assertNotIn(
            'station', self.bloc,
            'PVGIS `seriescalc` ne nomme aucune station : la clé est '
            'ABSENTE, jamais remplie de la ville la plus proche.')

    def test_les_seuls_ajouts_sont_ceux_de_l_ordonnanceur(self):
        # Le compteur d'appels (CALX155) et les cinq clés de résolution
        # (CALX192) : rien d'autre ne s'ajoute au contrat CALX143.
        surplus = set(self.bloc) - set(CLES_METEO_PUBLIEES)
        self.assertEqual(surplus, {
            'appels_pvgis', 'pas_minutes', 'resolution_minutes',
            'pas_charge_minutes', 'interpolation', 'note_resolution'})


class SixValeursVerifiablesTest(unittest.TestCase):
    """Les six clés que la fixture permet de VÉRIFIER, une à une."""

    def setUp(self):
        self.charge = charge_irradiance()
        self.resultat, self.rendu = simuler(self.charge)
        self.bloc = self.resultat['meteo']
        self.entrees = self.charge['inputs']

    def test_base_rayonnement(self):
        self.assertEqual(self.bloc['base_rayonnement'],
                         self.entrees['meteo_data']['radiation_db'])

    def test_base_meteo(self):
        self.assertEqual(self.bloc['base_meteo'],
                         self.entrees['meteo_data']['meteo_db'])

    def test_mode(self):
        self.assertEqual(self.bloc['mode'], 'pluriannuel')

    def test_fenetre_annees(self):
        self.assertEqual(self.bloc['fenetre_annees'], '2020')

    def test_point_altitude_m(self):
        self.assertEqual(self.bloc['point']['altitude_m'],
                         self.entrees['location']['elevation'])

    def test_horizon_origine(self):
        self.assertEqual(self.bloc['horizon']['origine'], 'dem_pvgis')

    def test_l_url_reellement_appelee_atteint_le_resultat(self):
        self.assertEqual(self.bloc['url'], self.rendu['url'])
        self.assertIn('pvcalculation=0', self.bloc['url'])


class AucuneValeurPlausibleTest(unittest.TestCase):
    """Ce que la réponse ne porte pas reste NUL — jamais 0, jamais plausible."""

    def test_une_reponse_sans_elevation_ne_rend_pas_zero(self):
        charge = charge_irradiance()
        charge['inputs']['location'].pop('elevation')
        resultat, _ = simuler(charge)
        self.assertIsNone(
            resultat['meteo']['point']['altitude_m'],
            "Une altitude absente vaut « non publiée » : un 0 se lirait "
            '« site au niveau de la mer, mesuré ».')

    def test_l_albedo_reste_nul_avec_son_motif_tant_qu_il_n_est_pas_saisi(self):
        resultat, _ = simuler()
        albedo = resultat['meteo']['albedo_face_avant']
        self.assertIsNone(albedo['valeur'])
        self.assertEqual(albedo['motif'], ALBEDO_FACE_AVANT['motif'])

    def test_un_albedo_saisi_et_source_remplit_la_cle(self):
        resultat, _ = simuler(albedo_mensuel=[0.2] * 12)
        albedo = resultat['meteo']['albedo_face_avant']
        self.assertEqual(albedo['valeur'], [0.2] * 12)
        self.assertIn('societe', albedo['motif'])

    def test_un_contexte_sans_meteo_publie_des_nuls_et_pas_des_zeros(self):
        resultat = {}
        appliquer_chaine(
            {'pas_minutes': 60, 'points': [{'p_w': 1000.0}]},
            {'reglages_simulation': reglages(mode_meteo='tmy')},
            resultat=resultat)
        bloc = resultat['meteo']
        for cle in ('service', 'base_rayonnement', 'base_meteo',
                    'fenetre_annees', 'url', 'obtenue_le', 'depuis_cache',
                    'convention_azimut'):
            self.assertIsNone(bloc[cle], cle)
        self.assertEqual(bloc['annees'], [])
        self.assertEqual(bloc['heure']['decalage_minutes'], [])


class ModeEtCompteurTest(unittest.TestCase):
    """Le mode REFUSE la publication quand il n'est pas saisi (CALX153)."""

    def test_sans_mode_saisi_la_publication_est_refusee(self):
        rendu = rendu_du_client(charge_irradiance())
        contexte = {'meteo': copy.deepcopy(rendu['meteo'])}
        with self.assertRaises(MeteoIndecise) as capture:
            appliquer_chaine({'pas_minutes': 60, 'points': [{'p_w': 1.0}]},
                             contexte, resultat={})
        self.assertIn('mode_meteo', capture.exception.champ)

    def test_sans_resultat_la_chaine_ne_publie_rien_et_ne_refuse_rien(self):
        _, cascade = appliquer_chaine(
            {'pas_minutes': 60, 'points': [{'p_w': 1.0}]}, {})
        self.assertTrue(cascade['etapes'])

    def test_le_compteur_d_appels_pvgis_est_publie(self):
        resultat, _ = simuler()
        self.assertEqual(resultat['meteo']['appels_pvgis'], 0)

    def test_en_mode_tmy_aucune_annee_observee_n_est_publiee(self):
        rendu = rendu_du_client(charge_irradiance())
        contexte = contexte_de(rendu)
        resultat = {}
        appliquer_chaine({'pas_minutes': 60, 'points': rendu['points']},
                         contexte, resultat=resultat)
        self.assertEqual(resultat['meteo']['mode'], 'tmy')
        self.assertEqual(resultat['meteo']['annees'], [])


class ProductionBaseIntacteTest(unittest.TestCase):
    """Les lecteurs d'aujourd'hui gardent `production.base` tel quel."""

    def test_le_bloc_production_deja_ecrit_n_est_pas_touche(self):
        rendu = rendu_du_client(charge_irradiance())
        contexte = contexte_de(rendu)
        base = {'source': 'pvgis', 'base_rayonnement': 'PVGIS-SARAH3',
                'fenetre_annees': '2020-2020', 'loss_passee_pct': 7.25,
                'commentaire': 'essai'}
        resultat = {'production': {'base': dict(base)}}
        appliquer_chaine({'pas_minutes': 60, 'points': rendu['points']},
                         contexte, resultat=resultat)
        self.assertEqual(resultat['production']['base'], base)


def _reponse_mensuelle(watts_par_mois, annees=(2019, 2020)):
    """Une heure par mois et par année, ``gi_w_m2`` connu (jeu d'essai)."""
    return {'serie_horaire': {'pas_minutes': 60}, 'depuis_cache': False,
            'points': [{'annee': annee, 'mois': mois, 'jour': 15, 'heure': 12,
                        'gi_w_m2': watts_par_mois[mois - 1]}
                       for annee in annees for mois in range(1, 13)]}


class ComparaisonDeBasesTest(unittest.TestCase):
    """ACAL744 — l'irradiation de la base utilisée face à l'AUTRE base."""

    PRINCIPALE = [100.0 * mois for mois in range(1, 13)]
    COMPAREE = [90.0] + [110.0 * mois for mois in range(2, 13)]

    def _comparer(self, principale, comparee, **options):
        from apps.calepinage.services.meteo_comparee import _bloc_comparaison

        return _bloc_comparaison(principale, comparee,
                                 base_principale='PVGIS-SARAH3',
                                 base_comparee='PVGIS-ERA5', **options)

    def test_ecart_annuel_et_mensuel_calcule_a_la_main(self):
        bloc = self._comparer(_reponse_mensuelle(self.PRINCIPALE),
                              _reponse_mensuelle(self.COMPAREE))
        # Par année : Σ W/m² × 1 h ÷ 1000, moyenne des deux années identiques.
        principale = sum(self.PRINCIPALE) / 1000.0
        comparee = sum(self.COMPAREE) / 1000.0
        self.assertEqual(bloc['ecart_pct'],
                         round((comparee - principale) / principale * 100, 2))
        self.assertEqual(bloc['irradiation_kwh_m2'],
                         {'principale': round(principale, 1),
                          'comparee': round(comparee, 1)})
        self.assertEqual(len(bloc['mensuel']), 12)
        self.assertEqual(bloc['mensuel'][0]['ecart_pct'], -10.0)
        self.assertEqual(bloc['mensuel'][5]['ecart_pct'], 10.0)
        self.assertEqual(bloc['motif'], '')
        self.assertEqual((bloc['base_principale'], bloc['base_comparee']),
                         ('PVGIS-SARAH3', 'PVGIS-ERA5'))

    def test_annees_differentes_motif_sans_ecart(self):
        from apps.calepinage.services.meteo_comparee import MOTIF_ANNEES

        bloc = self._comparer(_reponse_mensuelle(self.PRINCIPALE),
                              _reponse_mensuelle(self.COMPAREE,
                                                 annees=(2020, 2021)))
        self.assertIsNone(bloc['ecart_pct'])
        self.assertEqual(bloc['motif'], MOTIF_ANNEES)

    def test_autre_base_indisponible_motif_et_appel_compte(self):
        from apps.calepinage.services.meteo_comparee import (
            MOTIF_AUTRE_BASE_INDISPONIBLE, comparer_bases,
        )
        from apps.calepinage.services.pvgis_serie import PvgisIndisponible

        class Client:
            def __init__(self, refuse):
                self.refuse, self.bases = refuse, []

            def serie_irradiance(self, *, base, **_demande):
                self.bases.append(base)
                if self.refuse and base == 'PVGIS-ERA5':
                    raise PvgisIndisponible('PVGIS ne répond pas.')
                return _reponse_mensuelle(
                    ComparaisonDeBasesTest.PRINCIPALE if base == 'PVGIS-SARAH3'
                    else ComparaisonDeBasesTest.COMPAREE)

        plan = {'lat': 33.57, 'lon': -7.59, 'inclinaison_deg': 30,
                'azimut_pvgis_deg': 0}
        decision = {'fenetre_annees': (2019, 2020)}
        compteur = {'appels': 0}
        refus = comparer_bases(Client(True), plan, decision, {}, None, compteur)
        self.assertIsNone(refus['ecart_pct'])
        # Lot 19 : la phrase française du service, jamais le texte du fournisseur.
        self.assertEqual(refus['motif'], MOTIF_AUTRE_BASE_INDISPONIBLE)
        self.assertNotIn('PVGIS ne répond pas', refus['motif'])
        client = Client(False)
        bloc = comparer_bases(client, plan, decision, {}, None, compteur)
        self.assertEqual(client.bases, ['PVGIS-SARAH3', 'PVGIS-ERA5'])
        self.assertIsNotNone(bloc['ecart_pct'])
        self.assertEqual(compteur['appels'], 2)
        fichier = comparer_bases(client, plan, decision, {},
                                 {'identite': {}}, compteur)
        self.assertIsNone(fichier['ecart_pct'])
        self.assertTrue(fichier['motif'])

    def test_lot19_entree_refusee_motif_francais_sans_texte_du_fournisseur(self):
        from apps.calepinage.services.meteo_comparee import (
            MOTIF_AUTRE_BASE_ENTREE_REFUSEE, comparer_bases,
        )
        from apps.calepinage.services.pvgis_serie import EntreeInvalide

        class Client:
            def serie_irradiance(self, *, base, **_demande):
                raise EntreeInvalide('HTTP 400 {"message": "Location over the sea"}')

        plan = {'lat': 33.57, 'lon': -7.59, 'inclinaison_deg': 30,
                'azimut_pvgis_deg': 0}
        bloc = comparer_bases(Client(), plan, {'fenetre_annees': (2019, 2020)},
                              {}, None, {'appels': 0})
        self.assertIsNone(bloc['ecart_pct'])
        self.assertEqual(bloc['motif'], MOTIF_AUTRE_BASE_ENTREE_REFUSEE)
        self.assertNotIn('HTTP 400', bloc['motif'])
        self.assertNotIn('over the sea', bloc['motif'])

    def test_lot11_duree_autre_base_une_tentative_au_temps_restant(self):
        """Lot 11 (durée) — la base comparée (ERA5) est FACULTATIVE : passé l'échéance de la
        simulation elle est omise SANS appel ; avant, elle part par un client BORNÉ (une seule
        tentative, au plus le temps qui reste) ; la principale reste lue par le client de la chaîne."""
        import time

        from apps.calepinage.services.meteo_comparee import MOTIF_PLUS_LE_TEMPS, comparer_bases

        class Client:
            def __init__(self, nom='chaine', journal=None):
                self.nom, self.delais = nom, []
                self.journal = journal if journal is not None else []

            def borne(self, timeout_s):
                self.delais.append(timeout_s)
                return Client('borne', self.journal)

            def serie_irradiance(self, *, base, **_demande):
                self.journal.append((self.nom, base))
                return _reponse_mensuelle(
                    ComparaisonDeBasesTest.PRINCIPALE if base == 'PVGIS-SARAH3'
                    else ComparaisonDeBasesTest.COMPAREE)

        plan = {'lat': 33.57, 'lon': -7.59, 'inclinaison_deg': 30,
                'azimut_pvgis_deg': 0}
        decision = {'fenetre_annees': (2019, 2020)}
        tard = Client()
        bloc = comparer_bases(tard, plan, decision, {}, None, {'appels': 0},
                              echeance=time.monotonic() - 1.0)
        self.assertEqual(tard.journal, [])
        self.assertEqual(bloc['motif'], MOTIF_PLUS_LE_TEMPS)
        self.assertIsNone(bloc['ecart_pct'])
        client = Client()
        bloc = comparer_bases(client, plan, decision, {}, None, {'appels': 0},
                              echeance=time.monotonic() + 12.0)
        self.assertEqual(client.journal, [('chaine', 'PVGIS-SARAH3'),
                                          ('borne', 'PVGIS-ERA5')])
        self.assertEqual(len(client.delais), 1)
        self.assertTrue(10.0 < client.delais[0] <= 12.0)
        self.assertIsNotNone(bloc['ecart_pct'])

    def test_lot11_duree_client_borne_une_tentative_meme_cache(self):
        """Le client borné partage cache, cadence et journal d'URL ; il n'essaie qu'UNE fois
        (jamais de reprise sur 529) et jamais au-delà du délai du client d'origine."""
        from apps.calepinage.services.pvgis_serie import PvgisIndisponible

        delais, sommes = [], []

        def transport(url, timeout_s):
            delais.append(timeout_s)
            return 529, ''

        client = ClientPvgis(transport, cache=_Cache(), dormir=sommes.append)
        borne = client.borne(5.0)
        self.assertIs(borne.cache, client.cache)
        self.assertIs(borne.limiteur, client.limiteur)
        self.assertIs(borne.urls_appelees, client.urls_appelees)
        with self.assertRaises(PvgisIndisponible):
            borne._appeler('seriescalc', {'lat': 33.5})
        self.assertEqual((delais, sommes), ([5.0], []))
        self.assertEqual(client.borne(600.0).timeout_s, client.timeout_s)
        self.assertEqual(client.retentatives_529, 3)

    def test_contrat_porte_le_bloc(self):
        contrat = json.loads((ECHANTILLONS / 'calepinage_meteo.json')
                             .read_text(encoding='utf-8'))
        servi = self._comparer(_reponse_mensuelle(self.PRINCIPALE),
                               _reponse_mensuelle(self.COMPAREE))
        self.assertEqual(contrat['exemple']['meteo']['comparaison_base'],
                         servi)
        self.assertIsNone(contrat['exemple_vide']['meteo']['comparaison_base'])
        sans = contrat['exemple_comparaison_sans_ecart']['meteo'][
            'comparaison_base']
        self.assertEqual(sorted(sans), sorted(servi))
        self.assertIsNone(sans['ecart_pct'])
        self.assertTrue(sans['motif'])

    def test_acal744_la_simulation_publie_le_bloc_et_la_relecture_le_sert(self):
        """ACAL744 — `comparaison_base` posé dans `resultat['meteo']`, relu à l'identique."""
        from apps.calepinage.services.electrique import (
            CLE_SIMULATION, resultat_calepinage)
        from apps.calepinage.services.simulation import simuler_calepinage

        from .test_calx5_simulation import (
            LAYOUT, MATERIEL, REGLAGES, _Calepinage, _ClientRejoue)
        from .test_calx70_resultat_sert_la_simulation import (
            _Calepinage as _Pivot)

        blocs = simuler_calepinage(
            _Calepinage(), client=_ClientRejoue(), materiel=MATERIEL,
            reglages=REGLAGES, enregistrer=False)['blocs']
        publie = blocs['meteo']['comparaison_base']
        modele = CONTRAT['exemple']['meteo']['comparaison_base']
        self.assertEqual(sorted(publie), sorted(modele))
        self.assertEqual(publie['base_comparee'], 'PVGIS-ERA5')

        pivot = _Pivot(copy.deepcopy(LAYOUT))
        blocs[CLE_SIMULATION]['hash_entree'] = resultat_calepinage(
            pivot, materiel=MATERIEL)['hash_entree']
        pivot.resultat = blocs
        servi = resultat_calepinage(pivot, materiel=MATERIEL)
        self.assertTrue(servi['simule'])
        self.assertEqual(servi['meteo']['comparaison_base'], publie)


# ═══ ACAL746 (D-ACAL-81) — NASA POWER : seconde source météo, en comparaison seulement ═══
# La référence est une réponse RÉELLE de l'API horaire de NASA POWER, enregistrée le
# 23/11/2026 (point générique 33,5° N / 7,6° O, 21-22 juin 2023, 48 heures,
# ``time-standard=UTC``). AUCUN appel réseau : le transport est simulé.
FIXTURE_NASA = (pathlib.Path(__file__).resolve().parent / 'fixtures_nasa_power'
                / 'hourly_point_33.5_-7.6_20230621_20230622_utc.json')


def _reponse_nasa():
    return json.loads(FIXTURE_NASA.read_text(encoding='utf-8'))


class _TransportNasa:
    def __init__(self, charge=None, statut=200, erreur=None):
        self.charge, self.statut, self.erreur, self.urls = charge, statut, erreur, []

    def __call__(self, url, timeout_s):
        self.urls.append((url, timeout_s))
        if self.erreur is not None:
            raise self.erreur
        return self.statut, json.dumps(self.charge)


class _TransportNasaParAnnee(_TransportNasa):
    """ACAL2043 — la règle MESURÉE le 25/11/2026 : une demande horaire JSON de plus d'un an est
    refusée en HTTP 422 ; une demande d'une année reçoit les heures de CETTE année de ``charge``."""

    def __call__(self, url, timeout_s):
        from urllib.parse import parse_qs, urlparse

        self.urls.append((url, timeout_s))
        demande = parse_qs(urlparse(url).query)
        debut, fin = demande['start'][0], demande['end'][0]
        if debut[:4] != fin[:4]:
            return 422, json.dumps({'messages': ['please shorten your requested time extent']})
        charge = copy.deepcopy(self.charge)
        charge['properties']['parameter'] = {
            nom: {h: v for h, v in heures.items() if h[:4] == debut[:4]}
            for nom, heures in charge['properties']['parameter'].items()}
        return 200, json.dumps(charge)


def _client_nasa(transport):
    from apps.calepinage.services.nasa_power import ClientNasaPower
    return ClientNasaPower(transport, cache=_Cache())


class NasaPowerSerieHorizontaleTest(unittest.TestCase):

    def test_la_reponse_enregistree_donne_la_serie_horizontale(self):
        from apps.calepinage.services.nasa_power import PARAMETRES
        charge = _reponse_nasa()
        transport = _TransportNasa(charge)
        serie = _client_nasa(transport).serie_horizontale(33.5, -7.6, 2023, 2023, obtenue_le='2026-11-23T10:00:00Z')
        valeurs = charge['properties']['parameter']
        self.assertEqual(len(serie['points']), len(valeurs['ALLSKY_SFC_SW_DWN']))
        self.assertEqual(serie['plan_des_donnees'], 'horizontal')
        midi = next(p for p in serie['points'] if (p['jour'], p['heure']) == (21, 12))
        self.assertEqual(sorted(midi), sorted(['annee', 'mois', 'jour', 'heure', *PARAMETRES.values()]))
        for parametre, colonne in PARAMETRES.items():
            self.assertEqual(midi[colonne], valeurs[parametre]['2023062112'])
        meteo = serie['meteo']
        self.assertEqual(meteo['service'], 'nasa_power')
        self.assertEqual(meteo['obtenue_le'], '2026-11-23T10:00:00Z')
        self.assertEqual(meteo['point'], {'lat': 33.5, 'lon': -7.6, 'altitude_m': charge['geometry']['coordinates'][2]})
        self.assertIn('time-standard=UTC', meteo['url'])
        self.assertEqual(transport.urls[0][1], 10)

    def test_une_valeur_de_remplissage_refuse_en_nommant_l_heure(self):
        from apps.calepinage.services.nasa_power import NasaPowerIndisponible
        charge = _reponse_nasa()
        charge['properties']['parameter']['ALLSKY_SFC_SW_DNI']['2023062112'] = charge['header']['fill_value']
        with self.assertRaises(NasaPowerIndisponible) as refus:
            _client_nasa(_TransportNasa(charge)).serie_horizontale(33.5, -7.6, 2023, 2023)
        self.assertIn('2023-06-21 à 12 h UTC', refus.exception.motif)
        self.assertEqual(refus.exception.champ, 'meteo.nasa_power.ALLSKY_SFC_SW_DNI')

    def test_une_panne_reseau_refuse_sans_serie_partielle(self):
        import urllib.error

        from apps.calepinage.services.nasa_power import NasaPowerIndisponible
        transport = _TransportNasa(erreur=urllib.error.URLError('hors ligne'))
        with self.assertRaises(NasaPowerIndisponible) as refus:
            _client_nasa(transport).serie_horizontale(33.5, -7.6, 2023, 2023)
        self.assertIn('injoignable', refus.exception.motif)

    def test_aucune_cle_lue_et_coordonnee_arrondie(self):
        import os
        from unittest import mock
        transport = _TransportNasa(_reponse_nasa())
        with mock.patch.dict(os.environ, {'NASA_POWER_API_KEY': 'secret', 'NASA_API_KEY': 'secret'}):
            _client_nasa(transport).serie_horizontale(33.56789, -7.61234, 2023, 2023)
        url = transport.urls[0][0]
        self.assertNotIn('secret', url)
        self.assertNotIn('key', url.lower())
        self.assertIn('latitude=33.57', url)
        self.assertIn('longitude=-7.61', url)
        self.assertNotIn('33.56789', url)


class NasaPowerComparaisonTest(unittest.TestCase):
    """PVGIS reste la source du chiffre ; NASA POWER est affiché à côté, jamais à la place."""

    @staticmethod
    def _annee_synthetique(ghi_w_m2):
        """Une année COMPLÈTE synthétique (même forme que la réponse réelle)."""
        import datetime

        from apps.calepinage.services.nasa_power import PARAMETRES
        charge = _reponse_nasa()
        heures, instant = [], datetime.datetime(2023, 1, 1)
        while instant.year == 2023:
            heures.append(instant.strftime('%Y%m%d%H'))
            instant += datetime.timedelta(hours=1)
        charge['properties']['parameter'] = {
            nom: {h: (ghi_w_m2 if nom == 'ALLSKY_SFC_SW_DWN' else 1.0) for h in heures} for nom in PARAMETRES}
        return charge

    def test_l_ecart_est_calcule_a_cote_de_pvgis(self):
        ghi = 200.0
        nasa_attendu = round(ghi * 8760 / 1000.0, 1)
        pvgis = nasa_attendu / 1.05
        bloc = _client_nasa(_TransportNasa(self._annee_synthetique(ghi))).comparaison_horizontale(
            lat=33.5, lon=-7.6, annee_debut=2023, annee_fin=2023, ghi_pvgis_kwh_m2=pvgis)
        self.assertEqual(bloc['source_du_chiffre'], 'pvgis')
        self.assertEqual(bloc['irradiation_horizontale_kwh_m2'], {'pvgis': pvgis, 'nasa_power': nasa_attendu})
        self.assertAlmostEqual(bloc['ecart_pct'], round((nasa_attendu - pvgis) / pvgis * 100.0, 2))
        self.assertEqual(bloc['annees'], [2023])
        self.assertEqual(bloc['motif'], '')

    def test_service_muet_repli_silencieux_avec_motif(self):
        bloc = _client_nasa(_TransportNasa(erreur=TimeoutError())).comparaison_horizontale(
            lat=33.5, lon=-7.6, annee_debut=2023, annee_fin=2023, ghi_pvgis_kwh_m2=1900.0)
        self.assertIsNone(bloc['irradiation_horizontale_kwh_m2']['nasa_power'])
        self.assertIsNone(bloc['ecart_pct'])
        self.assertIn('injoignable', bloc['motif'])

    def test_r95_le_motif_d_un_service_muet_parle_en_clair_jamais_un_nom_technique(self):
        """R95 n° 5 (D-ACAL-228) — Expert › Production affichait « NASA POWER est injoignable
        (TimeoutError) » : un nom d'exception, un code HTTP ou « JSON » n'arrive jamais à l'écran.
        Appelant de production : ``meteo_comparee.comparer_nasa_power`` → ``comparaison_horizontale``."""
        import urllib.error

        class _Illisible(_TransportNasa):
            def __call__(self, url, timeout_s):
                self.urls.append((url, timeout_s))
                return 200, '{pas du json'

        transports = {
            'TimeoutError': _TransportNasa(erreur=TimeoutError()),
            'URLError': _TransportNasa(erreur=urllib.error.URLError('hors ligne')),
            'OSError': _TransportNasa(erreur=OSError('réseau coupé')),
            'HTTP 503': _TransportNasa({}, statut=503),
            'JSON': _Illisible(),
        }
        for cas, transport in transports.items():
            with self.subTest(cas=cas):
                motif = _client_nasa(transport).comparaison_horizontale(
                    lat=33.5, lon=-7.6, annee_debut=2023, annee_fin=2023,
                    ghi_pvgis_kwh_m2=1900.0)['motif']
                self.assertIn('NASA POWER', motif)
                self.assertIn('PVGIS reste la source', motif)
                for technique in ('Error', 'HTTP', 'JSON', '503', '('):
                    self.assertNotIn(technique, motif)

    def test_annee_incomplete_aucune_moyenne(self):
        bloc = _client_nasa(_TransportNasa(copy.deepcopy(_reponse_nasa()))).comparaison_horizontale(
            lat=33.5, lon=-7.6, annee_debut=2023, annee_fin=2023, ghi_pvgis_kwh_m2=1900.0)
        self.assertIsNone(bloc['ecart_pct'])
        self.assertIn('2023', bloc['motif'])


class NasaPowerDansLaSimulationTest(unittest.TestCase):
    """ACAL746 — ``meteo.comparaison_nasa_power`` posé par la simulation (``meteo_comparee``),
    au contrat du bloc météo ; jamais un appel réseau en test, jamais une simulation arrêtée."""

    PLAN = {'lat': 33.57, 'lon': -7.59}
    DECISION = {'fenetre_annees': (2019, 2020)}
    GAIN = {'ghi_annuel_kwh_m2': 1850.0}

    @staticmethod
    def _deux_annees(ghi_w_m2, premiere=2019, derniere=2020):
        import datetime

        from apps.calepinage.services.nasa_power import PARAMETRES
        charge = _reponse_nasa()
        heures, instant = [], datetime.datetime(premiere, 1, 1)
        while instant.year <= derniere:
            heures.append(instant.strftime('%Y%m%d%H'))
            instant += datetime.timedelta(hours=1)
        charge['properties']['parameter'] = {
            nom: {h: (ghi_w_m2 if nom == 'ALLSKY_SFC_SW_DWN' else 1.0) for h in heures} for nom in PARAMETRES}
        return charge

    def _comparer(self, client, *, fichier=None, decision=None):
        from apps.calepinage.services.meteo_comparee import comparer_nasa_power
        return comparer_nasa_power(client, self.PLAN, decision or self.DECISION, fichier, self.GAIN)

    @staticmethod
    def _client_pvgis(**attributs):
        return type('ClientPvgisEssai', (), attributs)()

    def test_le_bloc_servi_est_celui_du_contrat(self):
        contrat = json.loads((ECHANTILLONS / 'calepinage_meteo.json').read_text(encoding='utf-8'))
        transport = _TransportNasaParAnnee(self._deux_annees(210.0))
        servi = self._comparer(self._client_pvgis(client_nasa_power=_client_nasa(transport)))
        attendu = copy.deepcopy(contrat['exemple']['meteo']['comparaison_nasa_power'])
        servi['meteo']['obtenue_le'] = attendu['meteo']['obtenue_le']  # l'horloge du jour
        self.assertEqual(servi, attendu)
        self.assertEqual(servi['source_du_chiffre'], 'pvgis')
        self.assertEqual(len(transport.urls), 2)  # ACAL2043 : une demande par année
        self.assertIsNone(contrat['exemple_vide']['meteo']['comparaison_nasa_power'])

    def test_acal2043_fenetre_de_dix_ans_un_service_qui_refuse_plus_d_un_an_donne_l_ecart(self):
        """ACAL2043 — le service refuse en 422 toute demande horaire de plus d'un an (mesuré le
        25/11/2026) : la fenêtre 2014-2023 est demandée année par année et l'écart est servi."""
        transport = _TransportNasaParAnnee(self._deux_annees(210.0, 2014, 2023))
        servi = self._comparer(self._client_pvgis(client_nasa_power=_client_nasa(transport)),
                               decision={'fenetre_annees': (2014, 2023)})
        self.assertEqual(servi['motif'], '')  # mutant « toute la fenêtre en un appel » : 422, motif
        self.assertEqual(servi['annees'], list(range(2014, 2024)))
        self.assertIsNotNone(servi['irradiation_horizontale_kwh_m2']['nasa_power'])
        self.assertIsNotNone(servi['ecart_pct'])
        self.assertEqual(len(transport.urls), 10)

    def test_acal2043_dix_annees_a_3_s_chacune_tiennent_sous_le_delai_total(self):
        """ACAL2043 — mesuré : ≈ 3,8 s par demande annuelle, dix à la suite ≈ 38 s > ``DELAI_TOTAL_S``.
        Le transport simulé compte 3 s par année SANS attendre : il ne rend la main qu'aux
        ``TRAVAILLEURS`` premières demandes réunies (barrière), preuve qu'elles partent de front ;
        la durée simulée est alors ``ceil(10 / pic) × 3 s``, sous le délai (à la suite : 30 s)."""
        import math
        import threading

        from apps.calepinage.services import nasa_power

        SECONDES_PAR_ANNEE = 3.0
        barriere = threading.Barrier(nasa_power.TRAVAILLEURS)
        verrou = threading.Lock()
        etat = {'appels': 0, 'en_vol': 0, 'pic': 0}

        class _TransportLent(_TransportNasaParAnnee):
            def __call__(self, url, timeout_s):
                with verrou:
                    etat['appels'] += 1
                    premiers = etat['appels'] <= nasa_power.TRAVAILLEURS
                    etat['en_vol'] += 1
                    etat['pic'] = max(etat['pic'], etat['en_vol'])
                try:
                    if premiers:
                        barriere.wait(timeout=10)  # BrokenBarrierError si les demandes se suivent
                    return super().__call__(url, timeout_s)
                finally:
                    with verrou:
                        etat['en_vol'] -= 1

        transport = _TransportLent(self._deux_annees(210.0, 2014, 2023))
        servi = self._comparer(self._client_pvgis(client_nasa_power=_client_nasa(transport)),
                               decision={'fenetre_annees': (2014, 2023)})
        duree_simulee = math.ceil(10 / etat['pic']) * SECONDES_PAR_ANNEE
        self.assertGreaterEqual(etat['pic'], 2)
        self.assertGreater(10 * SECONDES_PAR_ANNEE, nasa_power.DELAI_TOTAL_S)  # à la suite : trop long
        self.assertLess(duree_simulee, nasa_power.DELAI_TOTAL_S)
        self.assertEqual(servi['motif'], '')
        self.assertEqual(servi['annees'], list(range(2014, 2024)))
        self.assertIsNotNone(servi['ecart_pct'])
        self.assertEqual(len(transport.urls), 10)

    def test_acal2043_delai_total_depasse_motif_et_valeurs_nulles(self):
        from unittest import mock

        from apps.calepinage.services import nasa_power
        transport = _TransportNasaParAnnee(self._deux_annees(210.0))
        lectures = []

        def horloge():  # départ, 1re année à 0 s, puis le délai total dépassé
            lectures.append(None)
            return 0.0 if len(lectures) <= 2 else nasa_power.DELAI_TOTAL_S + 1.0

        with mock.patch('time.monotonic', horloge):
            bloc = _client_nasa(transport).comparaison_horizontale(
                lat=33.5, lon=-7.6, annee_debut=2019, annee_fin=2020, ghi_pvgis_kwh_m2=1850.0)
        self.assertIn('à temps', bloc['motif'])
        self.assertIsNone(bloc['irradiation_horizontale_kwh_m2']['nasa_power'])
        self.assertIsNone(bloc['ecart_pct'])
        self.assertEqual(len(transport.urls), 1)

    def test_lot11_duree_chaque_demande_bornee_au_reste_du_delai_total(self):
        """Lot 11 (durée) — mesuré le 04/12/2026 : 10 demandes de 3,8 à 7 s ne tiennent jamais
        dans le délai total, et la dernière pouvait le dépasser de tout son délai propre. Chaque
        demande part désormais au plus avec le temps qui RESTE ; le total reste court (≤ 20 s)."""
        from unittest import mock

        from apps.calepinage.services import nasa_power
        transport = _TransportNasaParAnnee(self._deux_annees(210.0))
        client = _client_nasa(transport)  # le cache lit l'horloge réelle, pas celle du test
        lectures = []

        def horloge():  # départ et 1re année à 0 s, puis 5 s avant la fin du délai total
            lectures.append(None)
            return 0.0 if len(lectures) <= 2 else nasa_power.DELAI_TOTAL_S - 5.0

        with mock.patch('time.monotonic', horloge):
            bloc = client.comparaison_horizontale(
                lat=33.5, lon=-7.6, annee_debut=2019, annee_fin=2020, ghi_pvgis_kwh_m2=1850.0)
        self.assertLessEqual(nasa_power.DELAI_TOTAL_S, 20)
        self.assertEqual([delai for _url, delai in transport.urls], [nasa_power.TIMEOUT_S, 5.0])
        self.assertEqual(bloc['annees'], [2019, 2020])

    def test_lot11_duree_nasa_omise_sans_appel_apres_l_echeance(self):
        """Lot 11 (durée) — passé l'échéance de la simulation, NASA POWER est omise SANS appel ;
        avant, son délai total ne dépasse jamais le temps qui reste."""
        import time

        from apps.calepinage.services.meteo_comparee import MOTIF_PLUS_LE_TEMPS, comparer_nasa_power
        transport = _TransportNasaParAnnee(self._deux_annees(210.0))
        client = self._client_pvgis(client_nasa_power=_client_nasa(transport))
        plan, decision = {'lat': 33.5, 'lon': -7.6}, {'fenetre_annees': (2019, 2020)}
        bloc = comparer_nasa_power(client, plan, decision, None, {'ghi_annuel_kwh_m2': 1850.0},
                                   echeance=time.monotonic() - 1.0)
        self.assertEqual(transport.urls, [])
        self.assertEqual(bloc['motif'], MOTIF_PLUS_LE_TEMPS)
        self.assertIsNone(bloc['irradiation_horizontale_kwh_m2']['nasa_power'])
        bloc = comparer_nasa_power(client, plan, decision, None, {'ghi_annuel_kwh_m2': 1850.0},
                                   echeance=time.monotonic() + 8.0)
        self.assertEqual(len(transport.urls), 2)
        self.assertTrue(all(delai <= 8.0 for _url, delai in transport.urls))
        self.assertEqual(bloc['annees'], [2019, 2020])

    def test_un_transport_de_test_ne_recoit_jamais_d_url_nasa(self):
        contrat = json.loads((ECHANTILLONS / 'calepinage_meteo.json').read_text(encoding='utf-8'))
        transport = _TransportNasa(self._deux_annees(210.0))
        servi = self._comparer(self._client_pvgis(transport=transport))
        self.assertEqual(transport.urls, [])
        self.assertEqual(servi, contrat['exemple_comparaison_sans_ecart']['meteo']['comparaison_nasa_power'])

    def test_le_transport_reseau_de_pvgis_sert_aussi_nasa_power(self):
        from unittest import mock

        from apps.calepinage.services import nasa_power, pvgis_serie
        sonde = _TransportNasaParAnnee(self._deux_annees(210.0))
        with mock.patch.object(pvgis_serie, '_transport_urllib', sonde):
            with mock.patch.object(nasa_power, '_CACHE_PARTAGE', pvgis_serie._Cache()):
                servi = self._comparer(self._client_pvgis(transport=pvgis_serie._transport_urllib))
        self.assertEqual(len(sonde.urls), 2)
        self.assertIn('power.larc.nasa.gov', sonde.urls[0][0])
        self.assertEqual(servi['irradiation_horizontale_kwh_m2']['nasa_power'], 1842.1)

    def test_aucune_panne_ne_fait_echouer_la_simulation(self):
        from apps.calepinage.services.meteo_comparee import MOTIF_NASA_ECHEC

        class Casse:
            def comparaison_horizontale(self, **_demande):
                raise AssertionError('transport inattendu')

        servi = self._comparer(self._client_pvgis(client_nasa_power=Casse()))
        self.assertEqual(servi['motif'], MOTIF_NASA_ECHEC)
        self.assertIsNone(servi['ecart_pct'])
        self.assertEqual(servi['irradiation_horizontale_kwh_m2']['pvgis'], 1850.0)

    def test_fichier_depose_ou_annee_type_aucune_comparaison(self):
        from apps.calepinage.services.meteo_comparee import MOTIF_NASA_FENETRE, MOTIF_NASA_FICHIER
        transport = _TransportNasa(self._deux_annees(210.0))
        client = self._client_pvgis(client_nasa_power=_client_nasa(transport))
        self.assertEqual(self._comparer(client, fichier={'identite': {}})['motif'], MOTIF_NASA_FICHIER)
        self.assertEqual(self._comparer(client, decision={'fenetre_annees': None})['motif'], MOTIF_NASA_FENETRE)
        self.assertEqual(transport.urls, [])


class NasaPowerResultatServiTest(BaseApiCalepinage):
    """ACAL2043 — ``meteo.comparaison_nasa_power`` relu au résultat SERVI après une simulation."""

    def test_acal2043_comparaison_relue_au_resultat_servi_apres_simulation(self):
        """ACAL2043 Persistance — fenêtre 2014-2023, service refusant > 1 an : l'écart est servi."""
        from apps.calepinage.models import Calepinage
        from apps.calepinage.selectors import resultat_servi
        from apps.calepinage.services.simulation import simuler_calepinage

        from unittest import mock

        from .acal_livrables_helpers import _reglages_du_cas
        from .test_calx5_simulation import LAYOUT, MATERIEL, _ClientRejoue

        calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='NASA 2043', roof_layout=copy.deepcopy(LAYOUT))

        def reglages_du_cas(pivot):  # la MÊME fenêtre au calcul et à la lecture
            reglages = _reglages_du_cas(pivot)
            reglages['simulation']['fenetre_annees'] = {
                'valeur': [2014, 2023], 'source': 'note interne', 'reference': 'fenêtre de test ACAL2043'}
            return reglages

        def patch_materiel():
            return mock.patch.multiple(
                'apps.calepinage.services.electrique', resoudre_materiel=mock.Mock(return_value=MATERIEL),
                parametres_societe=mock.Mock(side_effect=reglages_du_cas))

        transport = _TransportNasaParAnnee(NasaPowerDansLaSimulationTest._deux_annees(210.0, 2014, 2023))
        client = _ClientRejoue()
        client.client_nasa_power = _client_nasa(transport)
        with patch_materiel():
            simuler_calepinage(calepinage, client=client, materiel=MATERIEL, enregistrer=True, forcer=True)
        calepinage.refresh_from_db()
        with patch_materiel():
            servi = resultat_servi(calepinage)
        bloc = servi['meteo']['comparaison_nasa_power']
        self.assertEqual(bloc['motif'], '')
        self.assertEqual(bloc['annees'], list(range(2014, 2024)))
        self.assertIsNotNone(bloc['irradiation_horizontale_kwh_m2']['nasa_power'])
        self.assertIsNotNone(bloc['ecart_pct'])
        self.assertEqual(len(transport.urls), 10)


if __name__ == '__main__':
    unittest.main()
