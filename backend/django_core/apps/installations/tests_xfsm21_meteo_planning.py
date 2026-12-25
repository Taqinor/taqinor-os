"""
XFSM21 — Météo sur le planning (travaux toiture).

Couvre :
  * `weather.fetch_forecast` / `evaluate_risk` (unitaire, HTTP mocké via
    `sys.modules` — jamais de vrai appel réseau) ;
  * panne API → None, jamais d'exception ;
  * la tâche Beat `meteo_planning_j3` cible les interventions POSE planifiées
    J+3, pose `meteo_risque`/`meteo_verifie_le`, ignore les interventions sans
    GPS chantier ;
  * isolation : une intervention d'un autre type/jour n'est jamais touchée.

Run :
    python manage.py test apps.installations.tests_xfsm21_meteo_planning -v2
"""
import itertools
import sys
from datetime import date, timedelta
from decimal import Decimal
from unittest.mock import MagicMock, patch

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase

from apps.crm.models import Client
from apps.installations import weather
from apps.installations.models import Installation, Intervention
from apps.installations.tasks import casablanca_today, meteo_planning_j3

User = get_user_model()
_seq = itertools.count(1)


def make_company(slug=None, nom=None):
    from authentication.models import Company
    n = next(_seq)
    company, _ = Company.objects.get_or_create(
        slug=slug or f'xfsm21-co-{n}', defaults={'nom': nom or f'XFSM21 Co {n}'})
    return company


def _fake_requests_success(response_json):
    fake = MagicMock()
    mock_resp = MagicMock()
    mock_resp.raise_for_status.return_value = None
    mock_resp.json.return_value = response_json
    fake.get.return_value = mock_resp
    return fake


class TestFetchForecast(TestCase):
    def test_missing_gps_returns_none(self):
        self.assertIsNone(weather.fetch_forecast(None, None, casablanca_today()))

    def test_success_returns_values(self):
        fake_requests = _fake_requests_success({
            'daily': {'precipitation_sum': [12.0], 'windgusts_10m_max': [15.0]}})
        with patch.dict(sys.modules, {'requests': fake_requests}):
            result = weather.fetch_forecast(33.57, -7.58, casablanca_today())
        self.assertEqual(result['precipitation_mm'], 12.0)
        self.assertEqual(result['windgusts_kmh'], 15.0)

    def test_network_error_returns_none(self):
        fake_requests = MagicMock()
        fake_requests.get.side_effect = Exception('timeout')
        with patch.dict(sys.modules, {'requests': fake_requests}):
            result = weather.fetch_forecast(33.57, -7.58, casablanca_today())
        self.assertIsNone(result)

    def test_empty_daily_returns_none(self):
        fake_requests = _fake_requests_success({'daily': {}})
        with patch.dict(sys.modules, {'requests': fake_requests}):
            result = weather.fetch_forecast(33.57, -7.58, casablanca_today())
        self.assertIsNone(result)


class TestEvaluateRisk(TestCase):
    def test_none_forecast_returns_none(self):
        self.assertIsNone(weather.evaluate_risk(None))

    def test_rain_over_threshold_is_risky(self):
        self.assertTrue(weather.evaluate_risk(
            {'precipitation_mm': 10, 'windgusts_kmh': 5}))

    def test_wind_over_threshold_is_risky(self):
        self.assertTrue(weather.evaluate_risk(
            {'precipitation_mm': 0, 'windgusts_kmh': 60}))

    def test_below_both_thresholds_not_risky(self):
        self.assertFalse(weather.evaluate_risk(
            {'precipitation_mm': 1, 'windgusts_kmh': 10}))


class TestMeteoPlanningJ3Task(TestCase):
    def setUp(self):
        self.company = make_company()
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='XFSM21',
            email=f'xfsm21-{next(_seq)}@example.invalid')
        self.jour_cible = casablanca_today() + timedelta(days=3)

    def _make_inst(self, with_gps=True):
        n = next(_seq)
        inst = Installation.objects.create(
            company=self.company, reference=f'CHT-XFSM21-{n}',
            client=self.client_obj)
        if with_gps:
            inst.gps_lat = Decimal('33.573110')
            inst.gps_lng = Decimal('-7.589843')
            inst.save(update_fields=['gps_lat', 'gps_lng'])
        return inst

    def test_pose_targeted_and_flagged_risky(self):
        inst = self._make_inst()
        interv = Intervention.objects.create(
            company=self.company, installation=inst,
            type_intervention=Intervention.Type.POSE,
            date_prevue=self.jour_cible)
        fake_requests = _fake_requests_success({
            'daily': {'precipitation_sum': [20.0], 'windgusts_10m_max': [10.0]}})
        with patch.dict(sys.modules, {'requests': fake_requests}):
            result = meteo_planning_j3()
        self.assertEqual(result['cibles'], 1)
        self.assertEqual(result['evaluees'], 1)
        self.assertEqual(result['a_risque'], 1)
        interv.refresh_from_db()
        self.assertTrue(interv.meteo_risque)
        self.assertIsNotNone(interv.meteo_verifie_le)

    def test_non_pose_type_ignored(self):
        inst = self._make_inst()
        Intervention.objects.create(
            company=self.company, installation=inst,
            type_intervention=Intervention.Type.CONTROLE,
            date_prevue=self.jour_cible)
        fake_requests = _fake_requests_success({
            'daily': {'precipitation_sum': [20.0], 'windgusts_10m_max': [10.0]}})
        with patch.dict(sys.modules, {'requests': fake_requests}):
            result = meteo_planning_j3()
        self.assertEqual(result['cibles'], 0)

    def test_wrong_day_ignored(self):
        inst = self._make_inst()
        Intervention.objects.create(
            company=self.company, installation=inst,
            type_intervention=Intervention.Type.POSE,
            date_prevue=self.jour_cible + timedelta(days=1))
        fake_requests = _fake_requests_success({
            'daily': {'precipitation_sum': [20.0], 'windgusts_10m_max': [10.0]}})
        with patch.dict(sys.modules, {'requests': fake_requests}):
            result = meteo_planning_j3()
        self.assertEqual(result['cibles'], 0)

    def test_api_failure_is_silent_noop(self):
        inst = self._make_inst()
        interv = Intervention.objects.create(
            company=self.company, installation=inst,
            type_intervention=Intervention.Type.POSE,
            date_prevue=self.jour_cible)
        fake_requests = MagicMock()
        fake_requests.get.side_effect = Exception('API down')
        with patch.dict(sys.modules, {'requests': fake_requests}):
            result = meteo_planning_j3()
        self.assertEqual(result['cibles'], 1)
        self.assertEqual(result['evaluees'], 0)
        interv.refresh_from_db()
        self.assertIsNone(interv.meteo_risque)

    def test_no_gps_no_crash(self):
        inst = self._make_inst(with_gps=False)
        Intervention.objects.create(
            company=self.company, installation=inst,
            type_intervention=Intervention.Type.POSE,
            date_prevue=self.jour_cible)
        result = meteo_planning_j3()
        self.assertEqual(result['cibles'], 1)
        self.assertEqual(result['evaluees'], 0)


class TestRisqueMeteoBureau(TestCase):
    """ACHT1901 (D-CHL5-2) — seuils en UN endroit ; risque d'une pose ou d'un
    travail électrique lu dans le seul cache, jamais par un appel réseau."""

    JOUR = date(2026, 12, 21)   # un lundi

    def setUp(self):
        from django.core.cache import cache
        self.cache = cache
        self.cles = []

    def _prevoir(self, lat, lng, pluie, vent, jour=None):
        cle = weather.cle_prevision(lat, lng, jour or self.JOUR)
        self.cache.set(cle, {'precipitation_mm': pluie, 'windgusts_kmh': vent}, 60)
        self.addCleanup(self.cache.delete, cle)

    def test_seuils_pluie_des_5_mm_et_vent_strictement_au_dessus_de_40(self):
        causes = weather.causes_du_risque
        self.assertEqual((weather.SEUIL_PLUIE_MM, weather.SEUIL_VENT_KMH), (5, 40))
        self.assertIsNone(causes(None))
        self.assertIsNone(causes({'precipitation_mm': None, 'windgusts_kmh': None}))
        self.assertEqual(causes({'precipitation_mm': 4.9, 'windgusts_kmh': 40}), [])
        self.assertEqual(causes({'precipitation_mm': 5, 'windgusts_kmh': 40}), ['pluie'])
        self.assertEqual(causes({'precipitation_mm': 0, 'windgusts_kmh': 40.1}), ['vent'])
        self.assertEqual(causes({'precipitation_mm': 9, 'windgusts_kmh': 55}), ['pluie', 'vent'])
        # ``evaluate_risk`` (balayage XFSM21) suit la même règle.
        self.assertFalse(weather.evaluate_risk({'precipitation_mm': 0, 'windgusts_kmh': 40}))
        self.assertTrue(weather.evaluate_risk({'precipitation_mm': 0, 'windgusts_kmh': 41}))

    def test_risque_lu_dans_le_cache_sans_aucun_appel_reseau(self):
        self._prevoir(34.03, -5.0, 8.0, 12.0)
        self._prevoir(33.57, -7.59, 0.0, 10.0)
        travaux = [
            {'jour': self.JOUR, 'type': 'pose', 'lat': 34.0331, 'lng': -5.0003,
             'ville': 'Fès', 'client': 'Riad Fassi', 'installation_id': 1},
            {'jour': self.JOUR, 'type': 'raccordement', 'lat': 34.0331, 'lng': -5.0003,
             'ville': None, 'client': None, 'installation_id': 2},
            {'jour': self.JOUR, 'type': 'pose', 'lat': 33.57, 'lng': -7.59},    # temps calme
            {'jour': self.JOUR, 'type': 'pose', 'lat': 31.63, 'lng': -8.01},    # pas de prévision
            {'jour': self.JOUR, 'type': 'pose', 'lat': None, 'lng': None},      # site sans position
            {'jour': self.JOUR, 'type': 'controle', 'lat': 34.0331, 'lng': -5.0003},  # non exposé
        ]
        with patch.object(weather, '_fetch_json', side_effect=AssertionError('réseau')) as reseau:
            risques, connues = weather.risques_meteo(travaux)
        reseau.assert_not_called()
        self.assertEqual(connues, 3)
        self.assertEqual([(r['installation_id'], r['nature'], r['causes']) for r in risques],
                         [(1, 'pose', ['pluie']), (2, 'electricite', ['pluie'])])
        self.assertEqual(risques[0]['texte'],
                         'Pluie annoncée lundi 21 à Fès : pose à revoir (Riad Fassi).')
        self.assertEqual(risques[1]['texte'], 'Pluie annoncée lundi 21 : électricité à revoir.')

    def test_une_prevision_lue_par_le_balayage_est_gardee_pour_les_ecrans(self):
        fake_requests = _fake_requests_success({
            'daily': {'precipitation_sum': [0.0], 'windgusts_10m_max': [62.0]}})
        cle = weather.cle_prevision(30.42, -9.6, self.JOUR)
        self.addCleanup(self.cache.delete, cle)
        with patch.dict(sys.modules, {'requests': fake_requests}):
            weather.fetch_forecast(30.42, -9.6, self.JOUR)
        risques, connues = weather.risques_meteo(
            [{'jour': self.JOUR, 'type': 'mise_en_service', 'lat': 30.42, 'lng': -9.6}])
        self.assertEqual((connues, risques[0]['causes']), (1, ['vent']))
        self.assertTrue(risques[0]['texte'].startswith('Vent fort annoncé lundi 21'))


class TestCielDuJour(SimpleTestCase):
    """ACHT1940 — ciel et température du jour, lus avec la pluie et le vent."""

    JOUR = date(2026, 12, 21)

    def setUp(self):
        self.ranges = {}
        self.enterContext(patch.object(
            weather, '_memoriser',
            side_effect=lambda lat, lng, jour, prevision: self.ranges.__setitem__(jour, prevision)))

    def _lus(self, *travaux):
        return [{'jour': self.JOUR, 'source': source, 'ville': ville,
                 'prevision': {'precipitation_mm': 0, 'windgusts_kmh': 5, **prevision}}
                for source, ville, prevision in travaux]

    def test_la_plage_range_le_ciel_et_la_temperature_de_chaque_jour(self):
        daily = {'time': ['2026-12-21', '2026-12-22'], 'precipitation_sum': [0.0, 9.0],
                 'windgusts_10m_max': [5.0, 6.0], 'weather_code': [0, None],
                 'temperature_2m_max': [19.4]}
        with patch.object(weather, '_fetch_json', return_value={'daily': daily}) as appel:
            self.assertEqual(weather.memoriser_previsions(34.03, -5.0, self.JOUR), 2)
        self.assertEqual(appel.call_count, 1)
        self.assertEqual(weather.ciel_du_jour(self.ranges[self.JOUR]), ('soleil', 19))
        self.assertEqual(self.ranges[date(2026, 12, 22)],
                         {'precipitation_mm': 9.0, 'windgusts_kmh': 6.0})

    def test_le_balayage_a_j3_garde_aussi_le_ciel(self):
        daily = {'precipitation_sum': [0.0], 'windgusts_10m_max': [5.0],
                 'weather_code': [3], 'temperature_2m_max': [17.0]}
        with patch.object(weather, '_fetch_json', return_value={'daily': daily}):
            weather.fetch_forecast(34.03, -5.0, self.JOUR)
        self.assertEqual(weather.ciel_du_jour(self.ranges[self.JOUR]), ('nuageux', 17))

    def test_ce_qui_n_est_pas_connu_n_est_pas_dit(self):
        self.assertEqual(weather.ciel_du_jour({'precipitation_mm': 0}), (None, None))
        self.assertEqual(weather.ciel_du_jour({'code_ciel': 42, 'temperature_max_c': 0}), (None, 0))
        self.assertEqual(weather.ciels_par_jour(self._lus(('site', 'Fès', {}))), [])

    def test_une_ligne_par_lieu_sans_moyenne_ni_doublon(self):
        fes = ('site', 'Fès', {'code_ciel': 61, 'temperature_max_c': 11.6})
        rabat = ('ville', 'Rabat', {'code_ciel': 1, 'temperature_max_c': 19})
        self.assertEqual(weather.ciels_par_jour(self._lus(rabat, fes, fes)), [
            {'date': '2026-12-21', 'ville': 'Fès', 'source': 'site',
             'ciel': 'pluie', 'temperature_c': 12},
            {'date': '2026-12-21', 'ville': 'Rabat', 'source': 'ville',
             'ciel': 'soleil', 'temperature_c': 19}])


class TestAlimentationDuCache(TestCase):
    """ACHT1901 — le balayage quotidien remplit le cache lu par le bureau pour
    les travaux exposés des 7 prochains jours. Sans la correction,
    ``weather.memoriser_previsions`` n'a aucun appelant : ces tests échouent
    (aucune prévision en cache, pas de clé ``sites_prevus``)."""

    LAT, LNG = Decimal('35.760100'), Decimal('-5.830100')

    def setUp(self):
        from django.core.cache import cache
        self.cache = cache
        self.company = make_company()
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='ACHT1901',
            email=f'acht1901-{next(_seq)}@example.invalid')
        self.aujourdhui = casablanca_today()
        self.jours = [self.aujourdhui + timedelta(days=i) for i in range(8)]
        for jour in self.jours:
            cle = weather.cle_prevision(self.LAT, self.LNG, jour)
            self.cache.delete(cle)
            self.addCleanup(self.cache.delete, cle)

    def _make_inst(self, lat=LAT, lng=LNG, **champs):
        return Installation.objects.create(
            company=self.company, reference=f'CHT-ACHT1901-{next(_seq)}',
            client=self.client_obj, gps_lat=lat, gps_lng=lng, **champs)

    def _make_interv(self, inst, type_intervention, dans=5, **champs):
        return Intervention.objects.create(
            company=self.company, installation=inst,
            type_intervention=type_intervention,
            date_prevue=self.jours[dans], **champs)

    def _reponse_plage(self, jour_de_pluie=5):
        return _fake_requests_success({'daily': {
            'time': [j.isoformat() for j in self.jours],
            'precipitation_sum': [12.0 if i == jour_de_pluie else 0.0 for i in range(8)],
            'windgusts_10m_max': [10.0] * 8}})

    def _balayer(self, fake_requests):
        with patch.dict(sys.modules, {'requests': fake_requests}):
            return meteo_planning_j3()

    def test_acht1901_un_raccordement_a_j5_a_sa_prevision_en_cache(self):
        self._make_interv(self._make_inst(), Intervention.Type.RACCORDEMENT)
        fake_requests = self._reponse_plage()
        result = self._balayer(fake_requests)
        self.assertEqual((result['sites_prevus'], result['cibles']), (1, 0))
        params = fake_requests.get.call_args.kwargs['params']
        self.assertEqual((params['start_date'], params['end_date']),
                         (self.jours[0].isoformat(), self.jours[7].isoformat()))
        risques, connues = weather.risques_meteo(
            [{'jour': self.jours[5], 'type': 'raccordement',
              'lat': float(self.LAT), 'lng': float(self.LNG)}])
        self.assertEqual((connues, risques[0]['causes']), (1, ['pluie']))

    def test_acht1901_un_seul_appel_de_plage_par_site(self):
        self._make_interv(self._make_inst(), Intervention.Type.RACCORDEMENT)
        voisin = self._make_inst(lat=Decimal('35.760300'))  # même clé arrondie
        self._make_interv(voisin, Intervention.Type.POSE, dans=6)
        fake_requests = self._reponse_plage()
        result = self._balayer(fake_requests)
        self.assertEqual(fake_requests.get.call_count, 1)
        self.assertEqual(result['sites_prevus'], 1)

    def test_acht1901_une_pose_datee_sans_intervention_est_prevue(self):
        self._make_inst(date_pose_prevue=self.jours[5])
        fake_requests = self._reponse_plage()
        result = self._balayer(fake_requests)
        self.assertEqual(fake_requests.get.call_count, 1)
        self.assertEqual(result['sites_prevus'], 1)

    def test_sans_position_la_ville_est_balayee_une_fois(self):
        for ville in ('Fès', 'fes', 'Zzz'):   # inconnue : aucun appel
            self._make_interv(self._make_inst(lat=None, lng=None, site_ville=ville),
                              Intervention.Type.POSE)
        point = weather.point_meteo(None, None, 'Fès')
        for jour in self.jours:
            self.addCleanup(self.cache.delete,
                            weather.cle_prevision(point['lat'], point['lng'], jour))
        fake_requests = self._reponse_plage()
        self.assertEqual(self._balayer(fake_requests)['sites_prevus'], 1)
        self.assertEqual(fake_requests.get.call_count, 1)
        params = fake_requests.get.call_args.kwargs['params']
        self.assertEqual((params['latitude'], params['longitude']), (point['lat'], point['lng']))

    def test_acht1901_non_expose_annule_ou_sans_position_aucun_appel(self):
        self._make_interv(self._make_inst(), Intervention.Type.CONTROLE)
        self._make_interv(self._make_inst(), Intervention.Type.POSE, annulee=True)
        self._make_interv(self._make_inst(lat=None, lng=None), Intervention.Type.RACCORDEMENT)
        self._make_inst(date_pose_prevue=self.jours[5], annule=True)
        fake_requests = self._reponse_plage()
        result = self._balayer(fake_requests)
        fake_requests.get.assert_not_called()
        self.assertEqual(result['sites_prevus'], 0)

    def test_acht1901_panne_reseau_le_balayage_ne_leve_pas(self):
        self._make_interv(self._make_inst(), Intervention.Type.MISE_EN_SERVICE)
        fake_requests = MagicMock()
        fake_requests.get.side_effect = Exception('API down')
        result = self._balayer(fake_requests)
        self.assertEqual(fake_requests.get.call_count, 1)
        self.assertEqual(result['sites_prevus'], 0)
