"""``core.test_runner`` : un sous-test en échec se transmet entre processus."""
import pickle
import unittest

from django.test import Client, SimpleTestCase


class _CasQuiEchoue(SimpleTestCase):
    """Jamais découvert seul (aucune méthode ``test_*``) : lancé ci-dessous."""

    def sous_test_en_echec(self):
        self.api = Client()
        # Ce que fait la première requête : la chaîne des middlewares est une
        # fonction locale, que pickle refuse.
        self.api.handler.load_middleware()
        self.repere = 'gardé'
        with self.subTest(cas='un'):
            self.fail('échec voulu')


class EchecTransmissibleTest(SimpleTestCase):
    def test_un_sous_test_en_echec_se_serialise_une_fois_le_test_fini(self):
        resultat = unittest.TestResult()
        _CasQuiEchoue('sous_test_en_echec').run(resultat)
        sous_tests = [cas for cas, _trace in resultat.failures]
        self.assertEqual(len(sous_tests), 1)
        with self.assertRaises((AttributeError, TypeError, pickle.PickleError)):
            pickle.dumps(sous_tests[0].test_case.api)

        relu = pickle.loads(pickle.dumps(sous_tests[0]))

        self.assertIn('sous_test_en_echec', relu.id())
        self.assertIn("cas='un'", relu.id())
        self.assertEqual(relu.test_case.repere, 'gardé')
        self.assertFalse(hasattr(relu.test_case, 'api'))
