"""Tests YOPSB7 — CONN_MAX_AGE + CONN_HEALTH_CHECKS posés et pilotables."""
import os

from django.conf import settings
from django.db import connection
from django.test import SimpleTestCase, TestCase


def _delai_par_requete_demande():
    return int(os.environ.get('DB_STATEMENT_TIMEOUT_MS', '30000')) > 0


class DbConnSettingsTests(SimpleTestCase):
    def test_conn_max_age_is_set_and_positive(self):
        conn_max_age = settings.DATABASES['default'].get('CONN_MAX_AGE')
        self.assertIsNotNone(conn_max_age)
        self.assertIsInstance(conn_max_age, int)
        self.assertGreaterEqual(conn_max_age, 0)

    def test_conn_health_checks_enabled(self):
        self.assertTrue(
            settings.DATABASES['default'].get('CONN_HEALTH_CHECKS'))

    def test_le_jit_eteint_ne_chasse_pas_le_delai_par_requete(self):
        """Les deux réglages voyagent dans la même option : l'un ne chasse pas l'autre."""
        options = settings.DATABASES['default']['OPTIONS']['options']
        self.assertIn('-c jit=off', options)
        if _delai_par_requete_demande():
            self.assertRegex(options, r'-c statement_timeout=\d+')


class JitEteintSurLaConnexionTests(TestCase):
    """La compilation « JIT » de Postgres coûtait ~0,4 s par page profonde de la liste des leads en production
    (457 ms avec, 69 ms sans, mesuré le 04/12/2026) et ~4 s au-delà de 1 700 leads : elle est éteinte sur toute
    connexion Django. Lu sur la connexion réelle, pas seulement dans les réglages."""

    def test_la_connexion_ouverte_a_le_jit_eteint(self):
        with connection.cursor() as curseur:
            curseur.execute('SHOW jit')
            self.assertEqual(curseur.fetchone()[0], 'off')

    def test_le_delai_par_requete_arrive_toujours_a_postgres(self):
        """Posé quand l'environnement le demande, absent quand il vaut 0 : jamais chassé par `jit=off`."""
        with connection.cursor() as curseur:
            curseur.execute("SELECT setting FROM pg_settings WHERE name = 'statement_timeout'")
            pose = curseur.fetchone()[0] != '0'
        self.assertEqual(pose, _delai_par_requete_demande())
