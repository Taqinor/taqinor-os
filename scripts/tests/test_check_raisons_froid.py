"""Tests L5F-301 — scripts/check_raisons_froid.py (stdlib pure).

Run:
    python -m unittest scripts.tests.test_check_raisons_froid -v
"""
import contextlib
import io
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))

import check_raisons_froid as garde  # noqa: E402 — après sys.path

MODELE = (ROOT / garde.MODELE).read_text(encoding='utf-8')
ECRAN = (ROOT / garde.ECRAN).read_text(encoding='utf-8')


def _lancer(modele=MODELE, ecran=ECRAN):
    """(code de sortie, texte) de la garde sur une copie temporaire."""
    with tempfile.TemporaryDirectory() as dossier:
        racine = Path(dossier)
        for chemin, texte in ((garde.MODELE, modele), (garde.ECRAN, ecran)):
            (racine / chemin).parent.mkdir(parents=True, exist_ok=True)
            (racine / chemin).write_text(texte, encoding='utf-8')
        sortie = io.StringIO()
        with contextlib.redirect_stdout(sortie):
            code = garde.main(racine)
    return code, sortie.getvalue()


class TestRaisonsFroid(unittest.TestCase):
    def _rouge(self, mot, **copies):
        code, sortie = _lancer(**copies)
        self.assertEqual(code, 1, sortie)
        self.assertIn(mot, sortie)

    def _remplace(self, texte, avant, apres):
        self.assertIn(avant, texte)  # le sabotage porte vraiment
        return texte.replace(avant, apres, 1)

    def test_depot_reel_vert(self):
        code, sortie = _lancer()
        self.assertEqual(code, 0, sortie)

    def test_libelle_modifie_cote_serveur(self):
        self._rouge('trop_cher', modele=self._remplace(
            MODELE, "'trop_cher', 'Trop cher pour lui'", "'trop_cher', 'Trop onéreux'"))

    def test_libelle_modifie_cote_ecran(self):
        self._rouge('budget', ecran=self._remplace(
            ECRAN, "['budget', 'Budget']", "['budget', 'Budgets']"))

    def test_code_cote_serveur_seulement(self):
        self._rouge('doublon', ecran=self._remplace(
            ECRAN, "['doublon', 'Doublon'],", ''))

    def test_code_cote_ecran_seulement(self):
        self._rouge('neuf', ecran=self._remplace(
            ECRAN, "['doublon', 'Doublon'],",
            "['doublon', 'Doublon'],\n  ['neuf', 'Neuf'],"))

    def test_entree_illisible_rouge(self):
        self._rouge('illisible', ecran=self._remplace(
            ECRAN, "['doublon', 'Doublon'],", "['doublon', t('doublon')],"))

    def test_plus_tard_date_exempte_par_son_nom(self):
        self.assertEqual(garde.SERVEUR_SEUL, ('plus_tard_date',))
        self.assertEqual(garde.ecarts({'plus_tard_date': 'x'}, {}), [])
        self.assertEqual(len(garde.ecarts({'autre': 'x'}, {})), 1)

    def test_motifs_internes_facultatifs_a_l_ecran(self):
        for code in garde.INTERNES:
            self.assertEqual(garde.ecarts({code: 'x'}, {}), [])
            self.assertEqual(len(garde.ecarts({code: 'x'}, {code: 'y'})), 1)


if __name__ == '__main__':
    unittest.main()
