"""Tests de `scripts/registre_verdicts.py` (un verdict de tri par tâche tant que le code tient)."""
import contextlib
import io
import os
import subprocess
import tempfile
import unittest

from scripts import registre_verdicts as registre


class RaisonAJuger(unittest.TestCase):
    def test_jamais_jugee(self):
        self.assertEqual(registre.raison_a_juger(None), 'jamais jugée')

    def test_verdict_negatif_reutilise_si_code_inchange(self):
        entree = {'verdict': 'D', 'sha': 'abc', 'fichiers': ['a.py']}
        self.assertIsNone(registre.raison_a_juger(entree, changes=lambda sha, f: []))

    def test_code_change_rejuge(self):
        entree = {'verdict': 'D', 'sha': 'abc', 'fichiers': ['a.py', 'b.py']}
        raison = registre.raison_a_juger(entree, changes=lambda sha, f: ['b.py'])
        self.assertIn('b.py', raison)

    def test_verdict_positif_jamais_reutilise(self):
        entree = {'verdict': 'A', 'sha': 'abc', 'fichiers': ['a.py']}
        self.assertIn('preuve stricte', registre.raison_a_juger(entree, changes=lambda s, f: []))

    def test_sans_fichier_ou_commit_inconnu_rejuge(self):
        self.assertIsNotNone(registre.raison_a_juger({'verdict': 'C', 'sha': 'abc'}))
        entree = {'verdict': 'C', 'sha': 'abc', 'fichiers': ['a.py']}
        self.assertIn('inconnu', registre.raison_a_juger(entree, changes=lambda s, f: None))


class BoutEnBoutSurUnVraiDepot(unittest.TestCase):
    def setUp(self):
        self.dossier = tempfile.TemporaryDirectory()
        self.addCleanup(self.dossier.cleanup)
        self.addCleanup(os.chdir, os.getcwd())
        os.chdir(self.dossier.name)
        self._git('init', '-q')
        self._ecrire('a.py', 'x = 1\n')
        self._ecrire('b.py', 'y = 1\n')
        self._commit('depart')

    def _git(self, *args):
        subprocess.run(('git', '-c', 'user.name=t', '-c', 'user.email=t@t', '-c',
                        'commit.gpgsign=false') + args, check=True, capture_output=True)

    def _ecrire(self, nom, texte):
        with open(nom, 'w', encoding='utf-8') as flux:
            flux.write(texte)

    def _commit(self, message):
        self._git('add', '-A')
        self._git('commit', '-q', '-m', message)

    def _a_juger(self, *ids):
        sortie = io.StringIO()
        with contextlib.redirect_stdout(sortie):
            self.assertEqual(registre.main(['r.jsonl', 'a-juger', *ids]), 0)
        return [ligne.split('\t')[0] for ligne in sortie.getvalue().splitlines()]

    def test_cycle_noter_puis_a_juger(self):
        self.assertEqual(self._a_juger('T1', 'T2'), ['T1', 'T2'])
        registre.main(['r.jsonl', 'noter', 'T1', 'D', '--fichiers', 'a.py', '--preuve', 'p.md'])
        registre.main(['r.jsonl', 'noter', 'T2', 'C', '--fichiers', 'b.py'])
        self.assertEqual(self._a_juger('T1', 'T2'), [])
        self._ecrire('b.py', 'y = 2\n')
        self._commit('corrige b')
        self.assertEqual(self._a_juger('T1', 'T2'), ['T2'])
        registre.main(['r.jsonl', 'noter', 'T2', 'A', '--fichiers', 'b.py'])
        self.assertEqual(self._a_juger('T1', 'T2'), ['T2'])

    def test_ligne_illisible_ignoree(self):
        self._ecrire('r.jsonl', 'pas du json\n{"sans": "id"}\n')
        self.assertEqual(registre.lire('r.jsonl'), {})


if __name__ == '__main__':
    unittest.main()
