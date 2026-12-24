"""LOT69 — le formateur serveur unique : même instant → même texte, quel que soit ``TZ``."""
import datetime as dt
import os
import time
from zoneinfo import ZoneInfo

from django.test import SimpleTestCase, override_settings
from django.utils import timezone

from core import dates

UTC = dt.timezone.utc


class FormateurLocalTests(SimpleTestCase):
    INSTANT = dt.datetime(2026, 12, 24, 23, 30, tzinfo=UTC)

    def test_heure_du_maroc_gmt_depuis_le_20_09_2026(self):
        self.assertEqual(
            dates.date_heure_locale(self.INSTANT), '24/12/2026 23:30')
        self.assertEqual(dates.heure_locale(self.INSTANT), '23:30')
        self.assertEqual(dates.date_locale(self.INSTANT), '24/12/2026')

    def test_utc_plus_un_avant_le_retour_a_gmt(self):
        avant = dt.datetime(2026, 9, 18, 23, 30, tzinfo=UTC)
        self.assertEqual(dates.date_heure_locale(avant), '19/09/2026 00:30')

    def test_meme_instant_ecrit_dans_un_autre_fuseau(self):
        paris = self.INSTANT.astimezone(ZoneInfo('Europe/Paris'))
        self.assertEqual(paris.hour, 0)   # déjà le 25 à Paris
        self.assertEqual(dates.date_heure_locale(paris), '24/12/2026 23:30')

    def test_independant_du_fuseau_du_processus_et_du_fuseau_actif(self):
        ancien = os.environ.get('TZ')
        try:
            for tz in ('UTC', 'Africa/Casablanca', 'Europe/Paris',
                       'America/New_York'):
                os.environ['TZ'] = tz
                time.tzset()
                with timezone.override(ZoneInfo(tz)):
                    self.assertEqual(
                        dates.date_heure_locale(self.INSTANT),
                        '24/12/2026 23:30', tz)
        finally:
            if ancien is None:
                os.environ.pop('TZ', None)
            else:
                os.environ['TZ'] = ancien
            time.tzset()

    @override_settings(TIME_ZONE='Africa/Casablanca', USE_TZ=True)
    def test_naif_lu_dans_le_fuseau_actif_jamais_laisse_naif(self):
        with timezone.override(ZoneInfo('Africa/Casablanca')):
            naif = dt.datetime(2026, 12, 24, 23, 30)
            self.assertEqual(
                dates.date_heure_locale(naif), '24/12/2026 23:30')

    def test_date_pure_none_et_type_inconnu(self):
        self.assertEqual(
            dates.date_locale(dt.date(2026, 12, 24)), '24/12/2026')
        self.assertEqual(dates.date_heure_locale(None), '')
        self.assertEqual(dates.date_locale(None, vide='—'), '—')
        with self.assertRaises(TypeError):
            dates.formater_local('2026-12-24')
