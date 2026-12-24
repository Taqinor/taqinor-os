"""ACAL343 — scripts/check_calepinage_cles_document.py (dépôt factice en tmp)."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import _cliquet  # noqa: E402 — après sys.path/setup() (D-ENF22)
import check_calepinage_cles_document as guard  # noqa: E402 — après sys.path/setup() (D-ENF22)


def _repo(proprietes, exemple, ecrivain_js, hors_exemple=()):
    tmp = Path(tempfile.mkdtemp())
    schema = tmp / guard.SCHEMA
    schema.parent.mkdir(parents=True)
    schema.write_text(json.dumps({"properties": {k: ({"x-hors-exemple": True} if k in hors_exemple else {})
                                                 for k in proprietes},
                                  "exemple": exemple}), encoding="utf-8")
    js = tmp / "frontend" / "src" / "features" / "calepinage" / "ecrit.js"
    js.parent.mkdir(parents=True)
    js.write_text(ecrivain_js, encoding="utf-8")
    return tmp


class ClesDocumentTests(unittest.TestCase):
    def test_cle_absente_de_l_exemple_est_refusee(self):
        root = _repo(["poseSurfaces", "pin"], {"pin": 1}, "o = { poseSurfaces: 1, pin: 2 }")
        dettes, _n = guard.analyser(root)
        self.assertEqual(dettes, {"exemple::poseSurfaces"})
        erreurs = guard.verifier(dettes, set())
        self.assertIn("poseSurfaces", erreurs[0])

    def test_cle_absente_de_l_exemple_refusee_meme_en_base(self):
        root = _repo(["poseSurfaces", "pin"], {"pin": 1}, "o = { poseSurfaces: 1, pin: 2 }")
        dettes, _n = guard.analyser(root)
        erreurs = guard.verifier(dettes, {"exemple::poseSurfaces"})
        self.assertEqual(len(erreurs), 1)
        self.assertIn("poseSurfaces", erreurs[0])

    def test_marqueur_hors_exemple_exempte(self):
        root = _repo(["repere", "pin"], {"pin": 1}, "o = { repere: 1, pin: 2 }", hors_exemple=("repere",))
        dettes, _n = guard.analyser(root)
        self.assertEqual(dettes, set())
        self.assertEqual(guard.verifier(dettes, set()), [])

    def test_sortie_liste_les_cles_non_rattachees(self):
        self.assertEqual(guard._non_rattachees({"ecrivain::b", "ecrivain::a", "exemple::c"}),
                         "ecrivain::a, ecrivain::b")
        self.assertEqual(guard._non_rattachees(set()), "aucune")

    def test_schema_reel_modepose_dans_exemple_et_repere_exempte(self):
        cles, exemple, hors = guard.lire_schema()
        self.assertEqual(exemple.get("modePoseDeclare"), "sol")
        # ACAL555 (motifsPansVides), ACAL1041 (imageCapture) et plafondsNumerotation
        # (ACAL1720) : marquées `x-hors-exemple` dans le schéma.
        self.assertEqual(hors, {"repere", "motifsPansVides", "imageCapture", "plafondsNumerotation"})
        for cle in hors:
            self.assertNotIn(cle, exemple)

    def test_cle_sans_ecrivain_est_refusee_hors_liste_blanche(self):
        root = _repo(["parcelle", "pin"], {"parcelle": 1, "pin": 1}, "o = { pin: 2 }")
        dettes, _n = guard.analyser(root)
        self.assertEqual(dettes, {"ecrivain::parcelle"})
        self.assertTrue(guard.verifier(dettes, set()))
        self.assertEqual(guard.verifier(dettes, {"ecrivain::parcelle"}), [])
        self.assertTrue(guard.verifier(set(), {"ecrivain::parcelle"}))  # morte

    def test_prose_n_est_pas_un_ecrivain(self):
        root = _repo(["parcelle"], {"parcelle": 1}, "// la parcelle est lue ici")
        self.assertEqual(guard.analyser(root)[0], {"ecrivain::parcelle"})

    def test_ecrivain_hors_calepinage_compte_mais_pas_un_lecteur_du_meme_fichier(self):
        fichier, fonction = guard.ECRIVAINS_HORS_CALEPINAGE[0]
        for nom, corps, dettes in (
                (fonction, "    layout.update(scenarioSource='choix')\n", set()),
                (fonction, "    \"scenarioSource = lue\"\n    return layout\n", {"ecrivain::scenarioSource"}),
                ("un_lecteur", "    return layout.get('scenarioSource')\n", {"ecrivain::scenarioSource"})):
            with self.subTest(nom=nom, corps=corps):
                root = _repo(["scenarioSource"], {"scenarioSource": 1}, "")
                (root / fichier).parent.mkdir(parents=True)
                (root / fichier).write_text("def %s(layout):\n%s" % (nom, corps), encoding="utf-8")
                self.assertEqual(guard.analyser(root)[0], dettes)

    def test_ecrivains_hors_calepinage_existent(self):
        for fichier, fonction in guard.ECRIVAINS_HORS_CALEPINAGE:
            self.assertTrue(guard.corps_fonction(guard.ROOT / fichier, fonction), "%s::%s" % (fichier, fonction))

    def test_baseline_ne_croit_pas(self):
        chemin = Path(tempfile.mkdtemp()) / "b.txt"
        _cliquet.ecrire(chemin, {"a"}, "", "r")
        with self.assertRaises(ValueError):
            _cliquet.ecrire(chemin, {"a", "b"}, "", "r")

    def test_depot_reel_vert(self):
        dettes, n = guard.analyser()
        self.assertGreater(n, 0)
        self.assertEqual(guard.verifier(dettes, _cliquet.charger(guard.BASELINE)), [])


if __name__ == "__main__":
    unittest.main()
