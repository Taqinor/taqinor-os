"""ALEA41 — le contrat `.importlinter` qui interdit au CRM d'importer les vues
d'autres domaines existe, et ses exceptions sont NOMMÉES (jamais un joker).

    python -m unittest scripts.tests.test_importlinter_crm_vues -v
"""
import configparser
import unittest
from pathlib import Path

CFG = Path(__file__).resolve().parents[2] / "backend" / "django_core" / ".importlinter"
SECTION = "importlinter:contract:crm-n-importe-pas-les-vues-d-autres-domaines"


def _cfg():
    cp = configparser.ConfigParser(interpolation=None)
    cp.read(CFG, encoding="utf-8")
    return cp


def _lines(cp, key):
    return [x.strip() for x in cp[SECTION].get(key, "").splitlines() if x.strip()]


class ContratCrmVues(unittest.TestCase):
    def test_contrat_present_et_nomme(self):
        cp = _cfg()
        self.assertTrue(cp.has_section(SECTION))
        self.assertEqual(cp[SECTION]["type"], "forbidden")
        self.assertEqual(_lines(cp, "source_modules"), ["apps.crm"])
        self.assertEqual(set(_lines(cp, "forbidden_modules")),
                         {"apps.visites.views", "apps.ventes.views"})

    def test_exceptions_nommees_jamais_de_joker(self):
        for exc in _lines(_cfg(), "ignore_imports"):
            self.assertNotIn("*", exc)
            src, sep, dst = exc.partition(" -> ")
            self.assertTrue(sep and src.startswith("apps.crm") and dst, exc)


class ContratCrmModelesDeVentes(unittest.TestCase):
    """L5F-060 — le contrat nomme TOUS les modules de production du CRM."""

    SECTION = "importlinter:contract:crm-n-importe-pas-les-modeles-de-ventes"
    #: Outils importés par les seuls tests : ils fabriquent des devis.
    OUTILS_DE_TEST = {"cockpit_oracle_outils", "parcours_suivi_outils"}

    def _lignes(self, cle):
        return [x.strip() for x in _cfg()[self.SECTION].get(cle, "").splitlines()
                if x.strip()]

    def test_chaque_module_de_production_est_nomme(self):
        crm = CFG.parent / "apps" / "crm"
        attendus = {
            p.stem for p in crm.glob("*.py")
            if not p.stem.startswith("test") and p.stem != "__init__"
        } | {d.name for d in crm.iterdir()
             if (d / "__init__.py").exists() and d.name != "migrations"}
        self.assertEqual(
            set(self._lignes("source_modules")),
            {f"apps.crm.{nom}" for nom in attendus - self.OUTILS_DE_TEST})
        self.assertEqual(self._lignes("forbidden_modules"), ["apps.ventes.models"])

    def test_les_outils_exclus_ne_servent_qu_aux_tests(self):
        crm = CFG.parent / "apps" / "crm"
        for chemin in crm.rglob("*.py"):
            if chemin.name.startswith("test") or chemin.stem in self.OUTILS_DE_TEST:
                continue
            texte = chemin.read_text(encoding="utf-8")
            for outil in self.OUTILS_DE_TEST:
                self.assertNotRegex(
                    texte, rf"(?m)^\s*(from|import)\s.*\b{outil}\b", chemin.name)

    def test_exceptions_nommees_jamais_de_joker(self):
        for exc in self._lignes("ignore_imports"):
            self.assertNotIn("*", exc)


if __name__ == "__main__":
    unittest.main()
