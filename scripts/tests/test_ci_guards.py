"""SOLMVP54 — garde du runner parallele des gardes hote (`scripts/ci_guards.py`).

Le runner a remplace ~85 etapes `run:` de ci.yml (`stage-names` 41, `backend-lint-fast`
44) par UNE etape par job. Ce que cela pourrait casser en silence, et ce que ce test
verrouille :

1. une garde qui pointe sur un script disparu passerait « ECHEC » au premier run — mais
   une garde SUPPRIMEE de la liste cesserait d'etre executee sans aucun rouge. Chaque
   commande doit donc designer un fichier `scripts/*.py` ou un module
   `scripts.tests.*` qui existe (et aucune commande n'est en double) ;
2. ci.yml doit APPELER le runner pour chacun des deux jobs, sinon les gardes ne tournent
   plus nulle part (et aucune etape `check_*.py` ne doit rester en serie a cote : la
   liste vit a UN endroit) ;
3. `scripts/ci_fast_gate_steps.py` (ce que lit `scripts/preflight.ps1`) doit
   DEVELOPPER l'etape runner en une entree par garde — un preflight qui ne verrait
   qu'une ligne « ci_guards.py » aurait perdu le detail, et un preflight qui ne la
   verrait pas du tout ne lancerait plus aucune garde ;
4. la semantique du runner : un echec d'une garde = code 1 et la garde est nommee ;
   toutes vertes = code 0 ; l'ordre d'affichage n'importe pas.
"""
from __future__ import annotations

import argparse
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest import mock

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(REPO_ROOT, "scripts"))

import ci_guards  # noqa: E402 — après sys.path/setup() (D-ENF22)
import ci_fast_gate_steps  # noqa: E402 — après sys.path/setup() (D-ENF22)
from scripts import assembler_branches as ab  # noqa: E402 — après sys.path/setup() (D-ENF22)
from scripts import controle_branche as cb  # noqa: E402 — après sys.path/setup() (D-ENF22)
from scripts import suivre_rapports as sr  # noqa: E402 — après sys.path/setup() (D-ENF22)

_SCRIPT_RE = re.compile(r"python\s+(?:-\S+\s+)*scripts/([\w_]+\.py)")
_UNITTEST_RE = re.compile(r"python\s+-m\s+unittest\s+scripts\.tests\.([\w_]+)")
_MODULE_RE = re.compile(r"python\s+-m\s+(compileall)\b")
_BINAIRES = ("flake8", "lint-imports")


class ManifesteTests(unittest.TestCase):
    def test_deux_jobs_non_vides(self):
        self.assertEqual(set(ci_guards.GARDES), {"stage-names", "backend-lint-fast"})
        for job, rows in ci_guards.GARDES.items():
            self.assertGreaterEqual(len(rows), 30, f"{job} : liste anormalement courte")

    def test_methode_d_audit_cablee_dans_stage_names(self):
        """ADCG78 — un SKILL.md d'audit au-delà de 80 lignes doit rougir stage-names."""
        commandes = [c for _n, c, _wd in ci_guards.gardes_de("stage-names")]
        self.assertIn("python scripts/check_audit_dossier.py --methode", commandes)

    def test_chaque_commande_designe_un_script_ou_module_existant(self):
        for job, rows in ci_guards.GARDES.items():
            for nom, commande, wd in rows:
                with self.subTest(job=job, garde=nom):
                    self.assertTrue(nom.strip(), "nom vide")
                    self.assertTrue(
                        os.path.isdir(os.path.join(REPO_ROOT, wd)),
                        f"repertoire de travail introuvable : {wd}",
                    )
                    m = _SCRIPT_RE.search(commande)
                    if m:
                        self.assertTrue(
                            os.path.isfile(os.path.join(REPO_ROOT, "scripts", m.group(1))),
                            f"script introuvable : scripts/{m.group(1)}",
                        )
                        continue
                    m = _UNITTEST_RE.search(commande)
                    if m:
                        self.assertTrue(
                            os.path.isfile(os.path.join(REPO_ROOT, "scripts", "tests",
                                                        m.group(1) + ".py")),
                            f"module de test introuvable : scripts/tests/{m.group(1)}.py",
                        )
                        continue
                    if _MODULE_RE.search(commande) or commande.split()[0] in _BINAIRES:
                        continue
                    self.fail(f"commande non reconnue (ni script, ni module, ni binaire "
                              f"connu) : {commande}")

    def test_aucune_commande_en_double(self):
        vues: dict[str, str] = {}
        for job, rows in ci_guards.GARDES.items():
            for nom, commande, wd in rows:
                cle = f"{wd}::{commande}"
                self.assertNotIn(cle, vues, f"commande en double : {commande} "
                                            f"({vues.get(cle)} et {job})")
                vues[cle] = job

    def test_filtre_only(self):
        # ADCG65 : `scripts.tests.test_codemap_fingerprint` contient aussi « codemap_fingerprint ».
        rows = ci_guards.gardes_de("stage-names", only="codemap_fingerprint.py --check")
        self.assertEqual(len(rows), 1)
        with self.assertRaises(SystemExit):
            ci_guards.gardes_de("stage-names", only="garde-qui-n-existe-pas")
        with self.assertRaises(SystemExit):
            ci_guards.gardes_de("job-inconnu")


class CiYmlTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(os.path.join(REPO_ROOT, ".github", "workflows", "ci.yml"),
                  encoding="utf-8") as fh:
            cls.jobs = ci_fast_gate_steps.load_jobs()
            cls.texte = fh.read()

    def test_ci_yml_appelle_le_runner_pour_chaque_job(self):
        for job in ci_guards.GARDES:
            runs = [st.get("run") or "" for st in self.jobs[job]["steps"]]
            appels = [r for r in runs if re.search(rf"python scripts/ci_guards\.py {job}\b", r)]
            self.assertEqual(len(appels), 1, f"{job} : le runner doit etre appele UNE fois")
            residus = [r for r in runs if re.search(r"scripts/check_\w+\.py", r)]
            self.assertEqual(residus, [], f"{job} : des gardes restent en etapes serie "
                                          f"dans ci.yml — deplacez-les dans ci_guards.GARDES")

    def test_preflight_developpe_le_runner_en_une_entree_par_garde(self):
        for job, rows in ci_guards.GARDES.items():
            with self.subTest(job=job):
                steps = ci_fast_gate_steps.extract(job, self.jobs)
                commandes = [cmd for _lbl, _wd, cmd in steps]
                self.assertFalse(any("ci_guards.py" in c for c in commandes),
                                 "l'etape runner doit etre remplacee, pas listee")
                for _nom, commande, _wd in rows:
                    self.assertIn(commande, commandes,
                                  f"{job} : la garde « {commande} » n'apparait pas dans "
                                  f"le developpement preflight")
                self.assertGreaterEqual(len(steps), len(rows))


class GardesTests(unittest.TestCase):
    """AMET86 (C-AMET-029) - la garde C20 tourne dans stage-names sur un clone COMPLET
    (sinon elle echoue fermee) ; check_ao_api_contract (NO-OP, app `ao` parquee) est retiree."""

    def test_forme_code_presente_et_ao_api_contract_absente(self):
        commandes = [c for _n, c, _w in ci_guards.GARDES["stage-names"]]
        self.assertIn("python scripts/check_forme_code.py --base origin/main", commandes)
        self.assertIn("python -m unittest scripts.tests.test_check_forme_code -v", commandes)
        toutes = [c for rows in ci_guards.GARDES.values() for _n, c, _w in rows]
        self.assertFalse([c for c in toutes if "check_ao_api_contract" in c])
        self.assertFalse(os.path.exists(os.path.join(REPO_ROOT, "scripts", "check_ao_api_contract.py")))
        etapes = ci_fast_gate_steps.load_jobs()["stage-names"]["steps"]
        checkout = next(e for e in etapes if str(e.get("uses", "")).startswith("actions/checkout"))
        self.assertEqual((checkout.get("with") or {}).get("fetch-depth"), 0)


class RunnerTests(unittest.TestCase):
    def _run(self, gardes):
        buf = io.StringIO()
        with redirect_stdout(buf):
            echecs = ci_guards.run_guards(gardes, jobs=2, repo_root=REPO_ROOT, gh=False)
        return echecs, buf.getvalue()

    def test_toutes_vertes_rend_zero_echec(self):
        py = sys.executable
        gardes = [
            ("une", f'"{py}" -c "print(\'un\')"', "."),
            ("deux", f'"{py}" -c "print(\'deux\')"', "scripts"),
        ]
        echecs, sortie = self._run(gardes)
        self.assertEqual(echecs, [])
        self.assertIn("OK", sortie)
        self.assertIn("un", sortie)
        self.assertIn("(cd scripts)", sortie)

    def test_une_rouge_est_nommee_et_rend_un_echec(self):
        py = sys.executable
        gardes = [
            ("verte", f'"{py}" -c "print(\'ok\')"', "."),
            ("rouge", f'"{py}" -c "import sys; print(\'boum\'); sys.exit(3)"', "."),
        ]
        echecs, sortie = self._run(gardes)
        self.assertEqual([r["nom"] for r in echecs], ["rouge"])
        self.assertEqual(echecs[0]["code"], 3)
        self.assertIn("1 garde(s) en ECHEC", sortie)
        self.assertIn("boum", sortie)

    def test_commande_introuvable_est_un_echec(self):
        echecs, _ = self._run([("fantome", "commande-qui-n-existe-pas-42 --x", ".")])
        self.assertEqual(len(echecs), 1)
        self.assertNotEqual(echecs[0]["code"], 0)


# ADEP12 - une garde de `backend-lint-fast` ne doit lire AUCUN fichier sous `frontend/` ni
# `apps/web/` : ce job est gate sur `backend == true`, donc une PR frontend seule ne la
# lancerait pas et une regression frontend qu'elle detecte passerait au vert.
_SONDE = r"""
import json, os, runpy, shlex, sys
out, repo, cmd = sys.argv[1], sys.argv[2], sys.argv[3]
vus = set()
def hook(ev, args):
    if ev in ('open', 'os.listdir', 'os.scandir') and args and isinstance(args[0], (str, bytes, os.PathLike)):
        try:
            vus.add(os.path.abspath(os.fsdecode(args[0])))
        except Exception:
            pass
sys.addaudithook(hook)
argv = shlex.split(cmd)[1:]
sys.path.insert(0, os.path.join(repo, 'scripts'))
try:
    if argv[0] == '-m':
        sys.argv = [argv[1]] + argv[2:]
        runpy.run_module(argv[1], run_name='__main__', alter_sys=True)
    else:
        sys.argv = argv
        runpy.run_path(argv[0], run_name='__main__')
except SystemExit:
    pass
except BaseException:
    pass
finally:
    with open(out, 'w', encoding='utf-8') as fh:
        json.dump(sorted(vus), fh)
"""


def _fichiers_ouverts(commande, wd, tmpdir, idx):
    import json
    import subprocess
    sonde = os.path.join(tmpdir, "sonde.py")
    if not os.path.exists(sonde):
        with open(sonde, "w", encoding="utf-8") as fh:
            fh.write(_SONDE)
    sortie = os.path.join(tmpdir, f"vus{idx}.json")
    subprocess.run([sys.executable, sonde, sortie, REPO_ROOT, commande],
                   cwd=os.path.join(REPO_ROOT, wd), capture_output=True, timeout=600)
    with open(sortie, encoding="utf-8") as fh:
        return json.load(fh)


def _sous_surface_frontend(chemin):
    rel = os.path.relpath(chemin, REPO_ROOT).replace(os.sep, "/")
    return rel.startswith("frontend/") or rel.startswith("apps/web/") \
        or rel in ("frontend", "apps/web")


def _candidats_backend_lint_fast():
    import shlex
    candidates = []
    for nom, commande, wd in ci_guards.GARDES["backend-lint-fast"]:
        mots = shlex.split(commande)
        if mots[0] != "python" or mots[1] in ("-m",) and mots[2] == "compileall":
            continue
        candidates.append((nom, commande, wd))
    return candidates


_TRACES = None


def _traces_backend_lint_fast():
    """[(commande, [fichiers ouverts])] pour chaque garde Python de `backend-lint-fast`.

    CI-5MIN (23/10/2026) — calcule UNE fois par processus et partage par ADEP12 et
    ADEP13 (ci-dessous). Les deux tests rejouaient chacun TOUTES les gardes du job
    sous la meme sonde, dans deux processus de `stage-names` : ~110 s de mur
    chacun sur le run 40032000655, le meme travail deux fois.
    """
    global _TRACES
    if _TRACES is None:
        import tempfile
        from concurrent.futures import ThreadPoolExecutor
        with tempfile.TemporaryDirectory() as tmp:
            with ThreadPoolExecutor(max_workers=6) as pool:
                futs = [(commande, pool.submit(_fichiers_ouverts, commande, wd, tmp, i))
                        for i, (_nom, commande, wd) in enumerate(_candidats_backend_lint_fast())]
                _TRACES = [(commande, fut.result()) for commande, fut in futs]
    return _TRACES


class GardeBackendNeLitPasLeFrontendTests(unittest.TestCase):
    def test_garde_backend_lint_fast_ne_lit_pas_le_frontend(self):
        self.assertGreaterEqual(len(_candidats_backend_lint_fast()), 20)
        fautives = []
        for commande, ouverts in _traces_backend_lint_fast():
            lus = [c for c in ouverts if _sous_surface_frontend(c)]
            if lus:
                fautives.append(f"{commande} lit {os.path.relpath(lus[0], REPO_ROOT)}")
        self.assertEqual(fautives, [],
                         "gardes de `backend-lint-fast` qui lisent le frontend — a deplacer "
                         "dans GARDES['stage-names'] : " + "; ".join(fautives))

    def test_fichiers_lus_par_gardes_gatees_declenchent_le_job(self):
        """ADEP13 — fichiers OUVERTS (sys.addaudithook) par les gardes de
        `backend-lint-fast`, job gate sur `backend == true` : chacun situe dans le
        depot doit declencher `backend`. Deplace ici depuis
        test_check_filtre_chemins_ci (CI-5MIN) pour partager la trace d'ADEP12."""
        from pathlib import Path
        import check_filtre_chemins_ci as cf
        rules = cf.regles(Path(REPO_ROOT))
        rouges = {}
        for commande, ouverts in _traces_backend_lint_fast():
            for chemin in ouverts:
                rel = os.path.relpath(chemin, REPO_ROOT).replace(os.sep, "/")
                if rel.startswith("..") or rel.startswith(".git/")                         or "/__pycache__" in rel or not os.path.isfile(chemin):
                    continue
                if not cf.filtre._resolve(rules, [rel])["backend"]:
                    rouges.setdefault(rel, commande)
        self.assertEqual(rouges, {}, "fichiers ouverts par une garde de `backend-lint-fast` "
                                     "sans declencher `backend` dans le filtre `changes`")


# ADEP21 - test inverse : tout `scripts/tests/test_*.py` et tout `scripts/check_*.py` est
# cite par GARDES (ou une etape des workflows) ou par la liste d'exclusion nommee et datee.
class ToutEstBrancheTests(unittest.TestCase):
    EXCLUSIONS = os.path.join(REPO_ROOT, "scripts", "ci_guards_non_branches.txt")

    @staticmethod
    def _cite(cle, texte):
        """ADEP105 - nom EXACT : borne par des non-mots (`test_x` n'est pas cite par `test_x_y`)."""
        return re.search(r"(?<!\w)" + re.escape(cle) + r"(?!\w)", texte) is not None

    @classmethod
    def _textes_cites(cls):
        morceaux = [c for rows in ci_guards.GARDES.values() for _n, c, _w in rows]
        wf = os.path.join(REPO_ROOT, ".github", "workflows")
        for nom in sorted(os.listdir(wf)):
            with open(os.path.join(wf, nom), encoding="utf-8") as fh:
                # lignes de commentaire exclues : une mention n'est pas une execution
                morceaux.extend(ligne for ligne in fh if not ligne.lstrip().startswith("#"))
        return "\n".join(morceaux)

    @classmethod
    def _exclusions(cls):
        sortie = {}
        if not os.path.isfile(cls.EXCLUSIONS):
            return sortie
        with open(cls.EXCLUSIONS, encoding="utf-8") as fh:
            for ligne in fh:
                ligne = ligne.strip()
                if not ligne or ligne.startswith("#"):
                    continue
                champs = [c.strip() for c in ligne.split("|")]
                sortie[champs[0]] = champs
        return sortie

    @classmethod
    def _fichiers(cls):
        sortie = []
        for nom in sorted(os.listdir(os.path.join(REPO_ROOT, "scripts", "tests"))):
            if nom.startswith("test_") and nom.endswith(".py"):
                sortie.append((f"tests/{nom}", nom[:-3]))
        for nom in sorted(os.listdir(os.path.join(REPO_ROOT, "scripts"))):
            if nom.startswith("check_") and nom.endswith(".py"):
                sortie.append((nom, nom))
        return sortie

    def test_tout_test_et_garde_est_branche(self):
        texte = self._textes_cites()
        exclusions = self._exclusions()
        orphelins = [rel for rel, cle in self._fichiers()
                     if not self._cite(cle, texte) and rel not in exclusions]
        self.assertEqual(
            orphelins, [],
            "scripts jamais executes en CI - ajoutez une entree a ci_guards.GARDES, ou une "
            "ligne `fichier | motif | date` a scripts/ci_guards_non_branches.txt : "
            + ", ".join(orphelins))

    def test_entree_exacte_retiree_rouge(self):
        """ADEP105 - retirer l'entree exacte `test_check_stages` n'est plus masque par
        `test_check_stages_litteraux` ; idem `check_x.py` cite seulement dans `check_x_y.py`."""
        texte = "python -m unittest scripts.tests.test_check_stages_litteraux -v\nscripts/check_x_y.py"
        self.assertFalse(self._cite("test_check_stages", texte))
        self.assertFalse(self._cite("check_x.py", texte))
        self.assertTrue(self._cite("test_check_stages_litteraux", texte))
        self.assertTrue(self._cite("check_x_y.py", texte))
        self.assertTrue(self._cite("test_check_stages", texte + "\nscripts.tests.test_check_stages -v"))

    def test_exclusions_datees_et_vivantes(self):
        texte = self._textes_cites()
        existants = {rel: cle for rel, cle in self._fichiers()}
        for rel, champs in self._exclusions().items():
            with self.subTest(exclusion=rel):
                self.assertEqual(len(champs), 3, f"{rel} : format `fichier | motif | date`")
                self.assertRegex(champs[2], r"^\d{4}-\d{2}-\d{2}$")
                self.assertIn(rel, existants, f"{rel} n'existe plus - retirez la ligne")
                self.assertFalse(self._cite(existants[rel], texte),
                                 f"{rel} est desormais branche - retirez la ligne (cliquet)")


class RegistresDeriveTests(unittest.TestCase):
    """ADEP22 - les deux registres generes sont gardes en `--check` (derive seulement ; les
    violations restent consultatives, YDATA22 / AUD831 inchanges)."""

    def test_registres_derive_branches(self):
        commandes = [c for rows in ci_guards.GARDES.values() for _n, c, _w in rows]
        for script in ("check_db_invariants.py", "check_money_monodevise.py"):
            with self.subTest(script=script):
                self.assertIn(f"python scripts/{script} --check", commandes)

    def test_garde_des_parcours_dans_stage_names(self):
        """AMET98 - les tables de parcours sont validees globalement dans stage-names."""
        commandes = [c for _n, c, _w in ci_guards.GARDES["stage-names"]]
        self.assertIn("python scripts/check_parcours.py", commandes)
        self.assertIn("python -m unittest scripts.tests.test_check_parcours -v", commandes)
        self.assertIn("python -m unittest scripts.tests.test_check_acceptation -v", commandes)


class TypeDeCleTests(unittest.TestCase):
    """AMET100 - toute garde qui lit une baseline / allowlist declare `TYPE_DE_CLE` (lu par
    `audit_tache.py listes-figees`) : `par_symbole` = cle de contenu, `par_ligne` = numero de ligne."""

    _BASELINE = re.compile(
        r"\w+_(?:allow|allowlist|exceptions|non_branches)\w*\.txt|exceptions_permanentes\.yml|_dette\.yml")
    _TYPE = re.compile(r"(?m)^TYPE_DE_CLE\s*=\s*['\"](par_ligne|par_symbole)['\"]")

    def test_toute_garde_a_baseline_declare_son_type_de_cle(self):
        scripts = os.path.join(REPO_ROOT, "scripts")
        sans_type = []
        lisant = 0
        for nom in sorted(os.listdir(scripts)):
            if not (nom.startswith("check_") and nom.endswith(".py")):
                continue
            with open(os.path.join(scripts, nom), encoding="utf-8") as f:
                source = f.read()
            if self._BASELINE.search(source):
                lisant += 1
                if not self._TYPE.search(source):
                    sans_type.append(nom)
        self.assertGreater(lisant, 40)  # la detection ne s'est pas videe
        self.assertEqual(sans_type, [], "ajoutez `TYPE_DE_CLE = \"par_symbole\"` (ou par_ligne) apres les imports")


# --- Outils « scripts plutôt que tokens » (25/12/2026) : contrôle, assemblage, rapports cloud ---
GARDES = '''GARDES = {
    'stage-names': [('Garde A', 'python garde.py a.txt', '.')],
    'backend-lint-fast': [('Garde B', 'python garde.py b.txt', '.'),
                          ('Test outil', 'python -m unittest scripts.tests.test_outil', '.')],
}
'''
TEST_OUTIL = """import os
if os.path.exists('reglage_outil.txt'):
    raise SystemExit('réglage refusé')
"""
GARDE = "import pathlib, sys\nsys.exit('mauvais' in pathlib.Path(sys.argv[1]).read_text())\n"
# Faux vitest : un fichier *.test.js qui contient « mauvais » est rouge ; « panne » = aucun rapport.
VITEST = '''
import fs from 'node:fs'; import path from 'node:path';
const a = process.argv.slice(2), sortie = a.find((x) => x.startsWith('--outputFile=')).slice(13);
const r = fs.readdirSync('.').filter((f) => f.endsWith('.test.js')).map((f) => {
  const t = fs.readFileSync(f, 'utf8'); if (t.includes('panne')) process.exit(3);
  const rouge = t.includes('mauvais') || (t.includes('instable') && !sortie.includes('rejeu'));
  return { name: path.resolve(f), status: rouge ? 'failed' : 'passed',
    assertionResults: [{ status: rouge ? 'failed' : 'passed', fullName: 'compte',
      failureMessages: ['attendu 1'] }] }; });
fs.writeFileSync(sortie, JSON.stringify({ testResults: r }));
process.exit(r.some((x) => x.status === 'failed') ? 1 : 0);
'''
# Test de logique pure qui balaie le dossier : aucun nom de fichier cité, comme ACAL1312 et SPL282.
LOGIQUE = """import test from 'node:test'; import assert from 'node:assert'; import fs from 'node:fs';
test('aucune feuille é', () => assert.deepEqual(fs.readdirSync('src').filter((f) => f.endsWith('.css')), []));
"""
ESLINT = """
import fs from 'node:fs'; const a = process.argv; fs.writeFileSync(a[a.indexOf('-o') + 1], '[]');
"""


@unittest.skipUnless(shutil.which('git') and shutil.which('node'), 'git et node requis')
class TestControleBranche(unittest.TestCase):
    def setUp(self):
        dossier = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(dossier.cleanup)
        self.racine = Path(dossier.name).resolve()
        self.depot, self.sorties = self.racine / 'depot', self.racine / 'sorties'
        self.sorties.mkdir()
        self.ecrire('scripts/ci_guards.py', GARDES)
        self.ecrire('garde.py', GARDE)
        self.ecrire('scripts/tests/test_outil.py', TEST_OUTIL)
        self.ecrire('.gitignore', 'node_modules\n__pycache__\n')
        for nom in ('a.txt', 'b.txt', 'frontend/x.test.js', 'frontend/y.test.js'):
            self.ecrire(nom, 'bon')
        self.ecrire('frontend/src/feuilles.test.mjs', LOGIQUE)
        self.ecrire('frontend/package-lock.json', json.dumps({'packages': {}}))
        self.ecrire('frontend/node_modules/.package-lock.json', json.dumps({'packages': {}}))
        self.ecrire('frontend/node_modules/vitest/vitest.mjs', VITEST)
        self.ecrire('frontend/node_modules/eslint/bin/eslint.js', ESLINT)
        cb.git(self.depot, 'init', '--quiet', '--initial-branch=base')
        self.commettre()
        cb.git(self.depot, 'checkout', '--quiet', '-b', 'branche')

    def ecrire(self, nom, texte):
        chemin = self.depot / nom
        chemin.parent.mkdir(parents=True, exist_ok=True)
        chemin.write_text(texte, encoding='utf-8')

    def commettre(self):
        cb.git(self.depot, 'add', '-A')
        cb.git(self.depot, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'core.hooksPath=/dev/null',
               'commit', '--quiet', '-m', 'essai')

    def test_branche_seulement_locale_ou_introuvable(self):
        cb.git(self.racine, 'clone', '--quiet', '--bare', str(self.depot), 'origine.git')
        cb.git(self.depot, 'remote', 'add', 'origin', str(self.racine / 'origine.git'))
        self.ecrire('a.txt', 'bon, plus tard')
        self.commettre()
        cb.git(self.depot, 'branch', 'locale')
        tete = cb.git(self.depot, 'rev-parse', 'HEAD')
        options = argparse.Namespace(sans_fetch=False)
        with mock.patch.object(cb, 'RACINE', self.depot), mock.patch.object(cb, 'placer'), \
                mock.patch.object(cb, 'controler', return_value=(cb.VERT, ['Joué.'], [])):
            # Poussée : c'est le commit de GitHub qui est jugé, pas celui du poste, plus récent.
            pousse, remarque = cb.tete_de('branche', False)
            self.assertNotEqual(pousse, tete)
            self.assertIsNone(remarque)
            _, texte = cb.traiter('locale', options, self.racine, self.sorties, self.depot)
            self.assertIn(tete[:9], texte)
            self.assertIn('seulement sur ce poste', texte)
            # Le 26/12/2026, ce cas levait une erreur au lieu d'un résumé (« ? » dans un nom de fichier).
            etat, texte = cb.traiter('absente', options, self.racine, self.sorties, self.depot)
            self.assertEqual(etat, cb.NON_JUGE)
            self.assertIn('introuvable', texte)
            cb.git(self.depot, 'remote', 'set-url', 'origin', str(self.racine / 'nulle-part'))
            etat, _ = cb.traiter('locale', options, self.racine, self.sorties, self.depot)
            self.assertEqual(etat, cb.NON_JUGE)

    def controler(self, base='base', minutes=None):
        self.commettre()
        self.ecrire('frontend/node_modules/vitest/vitest.mjs', VITEST)
        options = argparse.Namespace(jobs=2, complet=False, base=base, sans_django=True,
                                     avec_django=False, minutes=minutes)
        tete = cb.git(self.depot, 'rev-parse', 'HEAD')
        # Ici le dépôt sert aussi de copie : ses faux node_modules sont un vrai dossier, à ne pas retirer.
        with mock.patch.object(cb, 'retirer_liens'):
            etat, lignes, _ = cb.controler(self.depot, tete, options, self.sorties, self.depot, self.racine / 'outils')
        return etat, '\n'.join(lignes)

    def test_branche_saine_verte(self):
        self.ecrire('frontend/x.test.js', 'bon aussi')
        etat, texte = self.controler()
        self.assertEqual(etat, cb.VERT, texte)
        self.assertIn('2 gardes', texte)
        self.assertIn('2 fichiers de test frontend', texte)

    def test_temps_ecoule_non_juge_jamais_vert(self):
        self.ecrire('frontend/x.test.js', 'bon aussi')
        etat, texte = self.controler(minutes=1e-9)
        self.assertEqual(etat, cb.NON_JUGE, texte)
        self.assertIn('temps écoulé, laissé à la CI', texte)

    def test_gardes_courtes_d_abord_et_longues_dites_en_une_ligne(self):
        controle = cb.Controle(self.depot, self.sorties, self.depot, self.racine / 'outils', jobs=1)
        (self.racine / 'outils').mkdir()
        (self.racine / 'outils' / 'durees-gardes.json').write_text('{"longue": 90, "courte": 1}', encoding='utf-8')
        ordre = []

        def lancer(commande, _, journal, *__, **___):
            journal.touch()
            ordre.append(commande)
            if commande == 'longue':
                raise cb.NonJuge(cb.ECOULE)
            return 0
        with mock.patch.object(cb, 'lancer', lancer):
            rouges, non_juges = controle.jouer_gardes({'longue': ('longue', '.'), 'courte': ('courte', '.')})
        self.assertEqual((ordre, rouges), (['courte', 'longue'], {}))
        self.assertEqual(non_juges, [f'1 gardes, les plus longues : {cb.ECOULE}'])
        self.assertEqual(json.loads(cb.lire(self.racine / 'outils' / 'durees-gardes.json'))['longue'], 90)

    def test_echeance_arrete_la_commande_en_cours(self):
        self.addCleanup(setattr, cb.Echeance, 'fin', None)
        cb.Echeance.fin = time.monotonic() + 1
        with self.assertRaisesRegex(cb.NonJuge, 'temps écoulé'):
            cb.lancer([sys.executable, '-c', 'import time; time.sleep(60)'], self.racine, self.sorties / 'l.log', 900)
        self.assertLess(time.monotonic() - cb.Echeance.fin, 30)

    def test_rouge_non_compare_a_la_base_non_juge(self):
        self.ecrire('a.txt', 'mauvais')
        with mock.patch.object(cb, 'rouges_de_la_base', return_value=(set(), ['temps écoulé'])):
            etat, texte = self.controler()
        self.assertEqual(etat, cb.NON_JUGE, texte)
        self.assertIn('PAS TOUS COMPARÉS à la base', texte)

    def test_feuille_neuve_jugee_par_les_tests_de_logique_pure(self):
        self.ecrire('frontend/src/neuve.css', 'a{}')
        etat, texte = self.controler()
        self.assertEqual(etat, cb.ROUGE, texte)
        self.assertIn('frontend/src/feuilles.test.mjs › aucune feuille é', texte)
        self.assertIn('1 tests node:test', texte)

    def test_rouge_passager_dit_instable_et_branche_vide_non_jugee(self):
        self.ecrire('frontend/x.test.js', 'instable')
        etat, texte = self.controler()
        self.assertEqual(etat, cb.VERT, texte)
        self.assertIn('INSTABLES, rouges puis verts rejoués seuls (1) : frontend/x.test.js', texte)
        self.ecrire('frontend/x.test.js', 'bon')
        with self.assertRaisesRegex(cb.NonJuge, 'aucun changement'):
            self.controler(base='HEAD')

    def test_rouge_serveur_vert_rejoue_seul_range_a_part(self):
        neufs = {'django': {'apps.x.tests.test_y.Z.test_pk': 'collision'}, 'frontend': {'x.test.js › a': 'lent'}}
        with mock.patch.object(cb, 'jouer', return_value=({}, [], '')):
            confirmes, a_part, rates = cb.ecarter_instables(None, [], None, neufs)
        self.assertEqual((confirmes, rates), ({'django': {}, 'frontend': {}}, []))
        self.assertEqual(a_part, {'django': ['apps.x.tests.test_y.Z.test_pk'], 'frontend': ['x.test.js › a']})

    def test_copie_en_fins_de_ligne_de_la_ci(self):
        self.ecrire('CLAUDE.md', 'un\ndeux\n')
        self.commettre()
        (self.depot / 'CLAUDE.md').write_bytes(b'un\r\ndeux\r\n')
        cb.git(self.depot, 'config', 'core.autocrlf', 'true')
        with mock.patch.object(cb, 'retirer_liens'):
            cb.placer(self.depot, cb.git(self.depot, 'rev-parse', 'HEAD'))
        self.assertNotIn('\r', cb.lire_brut(self.depot / 'CLAUDE.md') + cb.lire_brut(self.depot / 'garde.py'))

    def test_garde_et_test_casses_par_la_branche_rouges_et_nommes(self):
        self.ecrire('b.txt', 'mauvais')
        self.ecrire('frontend/x.test.js', 'mauvais')
        etat, texte = self.controler()
        self.assertEqual(etat, cb.ROUGE, texte)
        self.assertIn('Garde B', texte)
        self.assertNotIn('Garde A', texte)
        self.assertIn('frontend/x.test.js', texte)
        self.assertIn('compte — attendu 1', texte)
        self.assertNotIn('hors de cause', texte)

    def test_rouge_deja_sur_la_base_non_impute(self):
        cb.git(self.depot, 'checkout', '--quiet', 'base')
        self.ecrire('a.txt', 'mauvais')
        self.ecrire('frontend/y.test.js', 'mauvais')
        self.commettre()
        cb.git(self.depot, 'branch', '--force', 'branche', 'base')
        cb.git(self.depot, 'checkout', '--quiet', 'branche')
        self.ecrire('frontend/x.test.js', 'bon aussi')
        etat, texte = self.controler()
        self.assertEqual(etat, cb.VERT, texte)
        self.assertIn('non départagés ici (2)', texte)
        cache = list((self.racine / 'outils' / 'bases').glob('*.json'))
        self.assertEqual(len(cache), 1)
        # Deuxième contrôle : la base est lue au cache, plus rien n'y est rejoué.
        cb.git(self.depot, 'checkout', '--quiet', 'branche')
        shutil.rmtree(self.sorties / 'base')
        self.ecrire('frontend/x.test.js', 'encore bon')
        self.assertEqual(self.controler()[0], cb.VERT)
        self.assertEqual(list((self.sorties / 'base').iterdir()), [])

    def test_panne_de_vitest_jamais_verte(self):
        self.ecrire('frontend/x.test.js', 'panne')
        etat, texte = self.controler()
        self.assertEqual(etat, cb.NON_JUGE, texte)
        self.assertIn('aucun rapport', texte)

    def test_autre_version_demandee_et_installation_impossible_non_juge(self):
        self.ecrire('frontend/package-lock.json',
                    json.dumps({'packages': {'node_modules/z': {'version': '2.0.0'}}}))
        self.ecrire('frontend/package.json', '{}')
        vrai, installations = cb.lancer, []

        def sans_npm(commande, *reste, **options):
            if not str(commande).startswith('npm ci'):
                return vrai(commande, *reste, **options)
            installations.append(commande)
            return 1  # installation refusée, quel que soit le npm du poste

        with mock.patch.object(cb, 'lancer', sans_npm):
            etat, texte = self.controler()
        self.assertEqual(etat, cb.NON_JUGE, texte)
        self.assertIn('npm ci en échec', texte)
        self.assertTrue(installations)

    def test_test_d_outil_joue_seulement_si_concerne(self):
        self.ecrire('b.txt', 'bon aussi')
        self.assertEqual(self.controler()[0], cb.VERT)
        self.ecrire('reglage_outil.txt', 'x')
        etat, texte = self.controler()
        self.assertEqual(etat, cb.ROUGE, texte)
        self.assertIn('Test outil', texte)

    def test_delai_depasse_non_juge(self):
        with self.assertRaises(cb.NonJuge):
            cb.lancer(['node', '-e', 'setInterval(() => {}, 1000)'], self.racine, self.racine / 'long.log', 1)

    def test_file_dans_l_ordre_et_places_mortes_retirees(self):
        file = self.racine / 'file'
        premiere, seconde = cb.Place(file, 'une'), cb.Place(file, 'deux')
        self.assertEqual([b for _, b in cb.places(file)], ['une', 'deux'])
        premiere.rendre()
        seconde.attendre()
        self.assertEqual([b for _, b in cb.places(file)], ['deux'])
        # Un programme mort laisse son fichier sans verrou : sa place est retirée.
        seconde.verrou.fermer()
        cb.os.utime(seconde.chemin, (0, 0))
        self.assertEqual(cb.places(file), [])

    def test_verrou_refuse_a_un_autre_programme(self):
        chemin = self.racine / 'verrou'
        code = ('import sys; from scripts.controle_branche import Verrou; '
                'sys.exit(0 if Verrou(sys.argv[1]).essayer() else 7)')
        verrou = cb.Verrou(chemin)
        self.assertTrue(verrou.essayer())
        commande = [cb.sys.executable, '-c', code, str(chemin)]
        self.assertEqual(subprocess.run(commande, cwd=cb.RACINE, check=False).returncode, 7)
        verrou.fermer()
        self.assertEqual(subprocess.run(commande, cwd=cb.RACINE, check=False).returncode, 0)

    def test_retirer_liens_ne_vide_pas_la_cible(self):
        cible = self.racine / 'principal'
        (cible / 'apps/web/node_modules').mkdir(parents=True)
        (cible / 'apps/web/node_modules/garder.txt').write_text('x', encoding='utf-8')
        copie = self.racine / 'copie'
        (copie / 'apps/web').mkdir(parents=True)
        cb.lier(copie, 'apps/web', cible / 'apps/web/node_modules')
        self.assertTrue((copie / 'apps/web/node_modules/garder.txt').exists())
        cb.retirer_liens(copie)
        self.assertFalse((copie / 'apps/web/node_modules').exists())
        self.assertTrue((cible / 'apps/web/node_modules/garder.txt').exists())

    def test_rouges_django_lus_par_nom(self):
        barre, trait = '=' * 70, '-' * 70
        texte = (f'E\n{barre}\nFAIL: test_a (apps.x.tests.test_y.Cas.test_a)\n{trait}\nTraceback\n  File "f"\n'
                 f'AssertionError: 1 != 2\n\n{barre}\nERROR: apps.x.tests.test_z (unittest.loader._FailedTest'
                 f'.apps.x.tests.test_z)\n{trait}\nImportError: Failed to import\n\n{trait}\nRan 2 tests in 1s\n')
        rouges = cb.rouges_django(texte)
        self.assertEqual(rouges['apps.x.tests.test_y.Cas.test_a'], 'AssertionError: 1 != 2')
        self.assertEqual(cb.a_rejouer({'django': rouges})['django'], ['apps.x.tests.test_y', 'apps.x.tests.test_z'])



class TestAssemblerBranches(unittest.TestCase):
    def setUp(self):
        self.racine = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.racine, ignore_errors=True)
        self.depot = self.racine / 'depot'
        self.depot.mkdir()
        for commande in (['init', '-q', '-b', 'main'], ['config', 'user.email', 'essai@exemple.test'],
                         ['config', 'user.name', 'Essai'], ['config', 'core.autocrlf', 'false']):
            subprocess.run(['git', *commande], cwd=self.depot, check=True, capture_output=True)
        self.commettre('main', 'commun.txt', 'départ')
        for branche, fichier, texte in (('a', 'a.txt', 'a'), ('b', 'commun.txt', 'b'), ('c', 'commun.txt', 'c'),
                                        ('d', 'd.txt', 'd')):
            cb.git(self.depot, 'checkout', '-q', '-b', branche, 'main')
            self.commettre(branche, fichier, texte)
        cb.git(self.depot, 'checkout', '-q', 'main')
        remplace = mock.patch.object(cb, 'RACINE', self.depot)
        remplace.start()
        self.addCleanup(remplace.stop)

    def commettre(self, branche, fichier, texte):
        (self.depot / fichier).write_text(texte, encoding='utf-8', newline='\n')
        cb.git(self.depot, 'add', '-A')
        cb.git(self.depot, 'commit', '-q', '-m', f'{branche} {fichier}')

    def assembler(self, *branches):
        reussi, lignes = ab.assembler('cible', 'main', branches, sans_fetch=True)
        return reussi, '\n'.join(lignes)

    def contient(self, branche):
        return cb.git(self.depot, 'merge-base', 'cible', branche) == cb.git(self.depot, 'rev-parse', branche)

    def test_conflit_nomme_puis_reprise(self):
        reussi, texte = self.assembler('a', 'b', 'c', 'd')
        self.assertFalse(reussi)
        self.assertIn('CONFLIT avec c', texte)
        self.assertIn('commun.txt', texte)
        self.assertIn('Pas encore essayées : d', texte)
        self.assertEqual([self.contient(x) for x in 'abcd'], [True, True, False, False])
        # La lane règle le conflit dans SA branche ; la même commande reprend où elle en était.
        cb.git(self.depot, 'checkout', '-q', 'c')
        cb.git(self.depot, 'merge', '-q', '-X', 'ours', '-m', 'règle le conflit', 'b')
        cb.git(self.depot, 'checkout', '-q', 'main')
        reussi, texte = self.assembler('a', 'b', 'c', 'd')
        self.assertTrue(reussi, texte)
        self.assertIn('Fusionnées : 2 ; déjà dedans : 2', texte)
        self.assertTrue(all(self.contient(x) for x in 'abcd'))

    def test_conflit_d_empreinte_seule_regle(self):
        (self.depot / 'docs').mkdir()

        def carte(branche, empreinte, titre='Carte'):
            cb.git(self.depot, 'checkout', '-q', '-B', branche, 'main' if branche != 'main' else 'HEAD')
            (self.depot / 'docs').mkdir(exist_ok=True)
            self.commettre(branche, 'docs/CODEMAP.md', f'{titre}\nStructure fingerprint: {empreinte}\n\nfin\n')
        carte('main', '0' * 64)
        carte('e', '1' * 64)
        carte('f', '2' * 64)
        carte('g', '3' * 64, 'Autre carte')
        carte('h', '4' * 64, 'Encore une autre')
        cb.git(self.depot, 'checkout', '-q', 'main')
        reussi, texte = self.assembler('e', 'f')
        self.assertTrue(reussi, texte)
        self.assertEqual(cb.git(self.depot, 'show', 'cible:docs/CODEMAP.md'),
                         f"Carte\nStructure fingerprint: {'1' * 64}\n\nfin")
        reussi, texte = self.assembler('e', 'f', 'g', 'h')
        self.assertFalse(reussi)
        self.assertIn('docs/CODEMAP.md', texte)

    def test_assemblage_sans_controle_et_sans_attendre_le_poste(self):
        outils = self.racine / 'outils'
        occupe = cb.Place(outils / 'file', 'autre')
        self.addCleanup(occupe.rendre)
        with mock.patch.object(cb, 'emplacements', return_value=(self.depot, outils)), \
                mock.patch.object(cb, 'sortie_utf8'), mock.patch.object(cb, 'traiter') as traiter, \
                redirect_stdout(io.StringIO()) as sortie:
            code = ab.main(['--cible', 'cible', '--depart', 'main', '--sans-fetch',
                            '--resultats', str(self.racine / 'res'), 'a'])
        self.assertEqual(code, 0, sortie.getvalue())
        self.assertIn('Poste occupé', sortie.getvalue())
        self.assertTrue(self.contient('a'))
        traiter.assert_not_called()

    def test_cible_ouverte_ailleurs_refusee(self):
        with self.assertRaisesRegex(cb.NonJuge, 'ouverte'):
            ab.assembler('main', 'main', ['a'], sans_fetch=True)

    def test_branche_inconnue_ne_cree_pas_la_cible(self):
        with self.assertRaisesRegex(cb.NonJuge, 'introuvable'):
            self.assembler('a', 'inconnue')
        self.assertIsNone(ab.commit_de('refs/heads/cible'))



class TestSuivreRapports(unittest.TestCase):
    def test_etat_lu_en_tete(self):
        self.assertTrue(sr.est_pret('PRÊT À JUGER : tout est vert'))
        self.assertTrue(sr.est_pret('Pret à juger'))
        self.assertFalse(sr.est_pret('PAS PRÊT : une garde rouge'))
        self.assertIsNone(sr.est_pret('Rapport de tour, presque prêt'))
        self.assertEqual(sr.premiere_phrase('# Rapport\n\n> **PAS PRÊT** : lanes en cours\n'),
                         'PAS PRÊT : lanes en cours')

    def test_seul_le_changement_se_dit(self):
        def vu(sha, phrase):
            return {'sha': sha, 'phrases': {'r.md': phrase}}
        avant = {'a': vu('1' * 40, 'PAS PRÊT : x'), 'b': vu('2' * 40, 'PAS PRÊT : y'), 'c': vu('3' * 40, 'z')}
        apres = {'a': vu('4' * 40, 'PAS PRÊT : x'), 'b': vu('5' * 40, 'PRÊT À JUGER : y')}
        lignes = sr.nouveautes(avant, apres)
        self.assertEqual([pret for pret, _ in lignes], [True, False])
        self.assertIn('PRÊT À JUGER', lignes[0][1])
        self.assertIn('c — fusionnée ou supprimée', lignes[1][1])
        self.assertEqual(sr.nouveautes(apres, apres), [])
        self.assertEqual(len(sr.nouveautes(apres, apres, tout=True)), 2)

    def test_lecture_dans_un_vrai_depot(self):
        depot = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, depot, ignore_errors=True)

        def git(*arguments):
            subprocess.run(['git', *arguments], cwd=depot, check=True, capture_output=True)

        def ecrire(nom, texte):
            (depot / 'docs/audits/x').mkdir(parents=True, exist_ok=True)
            (depot / 'docs/audits/x' / nom).write_text(texte, encoding='utf-8')
            git('add', '-A')
            git('commit', '-q', '-m', nom)
        git('init', '-q', '-b', 'main')
        git('config', 'user.email', 'essai@exemple.test')
        git('config', 'user.name', 'Essai')
        ecrire('vieux-RAPPORT.md', 'PRÊT À JUGER : ancien, venu de main')
        git('update-ref', 'refs/remotes/origin/main', 'HEAD')
        ecrire('neuf-RAPPORT.md', 'PAS PRÊT : en cours')
        git('update-ref', 'refs/remotes/origin/lot/un', 'HEAD')
        with mock.patch.object(cb, 'RACINE', depot):
            etat = sr.rapports(['lot/*'], 'docs/audits/**/*RAPPORT.md', {})
        self.assertEqual(etat['lot/un']['phrases'], {'docs/audits/x/neuf-RAPPORT.md': 'PAS PRÊT : en cours'})


if __name__ == "__main__":
    unittest.main()
