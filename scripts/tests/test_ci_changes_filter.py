#!/usr/bin/env python3
"""AUD826 — le filtre de chemins `changes` de ci.yml doit couvrir `scripts/`.

POURQUOI CETTE GARDE EXISTE. Le job `changes` de `.github/workflows/ci.yml`
resout quelles surfaces une PR a touchees, et les jobs lourds sont gates
dessus. 27 des 32 gardes de `backend-lint-fast` + 2 de `backend-openapi` sont
conditionnees a `backend == true` et lisent leur BASELINE dans `scripts/`
(`on_delete_allowlist.txt`, `tenant_view_allowlist.txt`,
`read_modify_write_allow.txt`, ...). Tant que le filtre ne connaissait que
`STAGES.py`, `backend/`, `frontend/` et `apps/web/`, un commit d'hygiene qui
ne touchait QUE `scripts/*.txt` — typiquement « allowlists rebasees », qui
ELARGIT une exemption — rendait `backend=false` : la garde modifiee ne
tournait pas, les six checks requis etaient satisfaits (un `skipped` ne fait
pas rougir un agregateur), et la PR fusionnait sans que la garde ne se soit
jamais validee elle-meme.

CE QUE LE TEST FAIT. Il n'execute pas bash (le job tourne sous Linux, la
garde doit tourner partout) : il LIT le script shell du job `changes` dans
ci.yml, en extrait les regles `grep -qE '<regex>' <<< "$changed" && <affect>`
telles qu'elles sont ecrites, puis rejoue la resolution en Python sur des
listes de fichiers modifies. La source de verite reste ci.yml — le test ne
porte aucune copie de la liste des regles.

Stdlib pure (le job `stage-names` n'installe aucune dependance : pas de
PyYAML disponible, et de toute facon le contenu a lire est un script shell
imbrique, pas de la donnee YAML).
"""
from __future__ import annotations

import re
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
WORKFLOW = REPO_ROOT / ".github" / "workflows" / "ci.yml"

# `grep -qE '<regex>' <<< "$changed" && <affectations> || true`
_RULE_RE = re.compile(
    r"""^\s*grep\s+-qE\s+'(?P<regex>[^']+)'\s*<<<\s*"\$changed"\s*&&\s*(?P<assign>.+?)\s*(?:\|\|\s*true)?\s*$"""
)
_ASSIGN_RE = re.compile(r"\b(backend|frontend|web|yanbow|fastapi)\s*=\s*true\b")


def _detect_step_script() -> str:
    """Return the shell script of the `changes` job's `detect` step, verbatim."""
    text = WORKFLOW.read_text(encoding="utf-8")
    # The `changes` job is a top-level job (2-space indent); take everything up
    # to the next top-level job header.
    m = re.search(r"^  changes:\n(?P<body>.*?)(?=^  [A-Za-z0-9_-]+:\n)", text, re.S | re.M)
    if not m:
        raise AssertionError(
            "ci.yml : job `changes` introuvable — le filtre de chemins a ete "
            "renomme ou supprime. Cette garde doit suivre, pas se taire."
        )
    body = m.group("body")
    m2 = re.search(r"^        run: \|\n(?P<script>(?:^ {10}.*\n|^\s*\n)+)", body, re.S | re.M)
    if not m2:
        raise AssertionError(
            "ci.yml : etape `detect` du job `changes` sans bloc `run: |` "
            "reconnaissable — la lecture est cassee, on refuse plutot que de "
            "rendre un test faussement vert."
        )
    return m2.group("script")


def _parse_rules(script: str):
    """[(regex, {surfaces mises a true})] dans l'ordre d'apparition de ci.yml."""
    rules = []
    for line in script.splitlines():
        m = _RULE_RE.match(line)
        if not m:
            continue
        surfaces = set(_ASSIGN_RE.findall(m.group("assign")))
        if surfaces:
            rules.append((m.group("regex"), surfaces))
    return rules


def _resolve(rules, changed_files):
    """Rejoue la resolution du job sur une liste de chemins modifies."""
    out = {"backend": False, "frontend": False, "web": False, "yanbow": False,
           "fastapi": False}
    for regex, surfaces in rules:
        rx = re.compile(regex)
        if any(rx.search(path) for path in changed_files):
            for surface in surfaces:
                out[surface] = True
    out["code"] = out["backend"] or out["frontend"]
    return out


class CiChangesFilterTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rules = _parse_rules(_detect_step_script())

    def test_rules_are_readable(self):
        """Une lecture qui ne rend AUCUNE regle serait un faux vert."""
        self.assertGreaterEqual(
            len(self.rules),
            4,
            "ci.yml : moins de 4 regles `grep -qE ... && <surface>=true` "
            "extraites du job `changes` — la lecture est cassee.",
        )

    def test_scripts_only_diff_runs_the_backend_gates(self):
        """AUD826 — un diff limite a scripts/ doit declencher les gardes backend.

        Les gardes de `backend-lint-fast` lisent leurs baselines dans
        `scripts/` : un commit qui ELARGIT une allowlist doit faire tourner la
        garde qu'il vient de modifier.
        """
        for path in (
            "scripts/on_delete_allowlist.txt",
            "scripts/tenant_view_allowlist.txt",
            "scripts/read_modify_write_allow.txt",
            "scripts/check_tenant_isolation.py",
        ):
            with self.subTest(path=path):
                self.assertTrue(
                    _resolve(self.rules, [path])["backend"],
                    f"ci.yml : un diff limite a {path} rend backend=false — "
                    "les gardes de backend-lint-fast qui lisent cette baseline "
                    "ne tourneraient pas, et la PR fusionnerait sans que la "
                    "garde modifiee se soit validee elle-meme (AUD826). "
                    "Ajoutez une regle `^scripts/` au job `changes`.",
                )

    def test_known_surfaces_still_resolve(self):
        """Les quatre surfaces historiques ne doivent pas avoir regresse."""
        cases = [
            ("STAGES.py", ("backend", "frontend")),
            ("backend/django_core/apps/crm/models.py", ("backend",)),
            ("frontend/src/main.jsx", ("frontend",)),
            ("apps/web/src/pages/index.astro", ("web",)),
        ]
        for path, expected in cases:
            with self.subTest(path=path):
                resolved = _resolve(self.rules, [path])
                for surface in expected:
                    self.assertTrue(
                        resolved[surface],
                        f"ci.yml : {path} ne met plus {surface}=true.",
                    )

    def test_yanbow_only_diff_runs_the_site_job(self):
        """YBW1 — un diff limite a apps/yanbow-web doit poser yanbow=true.

        Sans cette regle, un diff YanBow seul passait TOUS les controles requis
        sans rien construire (le motif `^apps/web/` ne couvre pas
        `apps/yanbow-web/`). Il ne doit PAS non plus reconstruire le site
        TAQINOR ni lancer les jobs ERP.
        """
        resolved = _resolve(self.rules, ["apps/yanbow-web/src/pages/_bonjour.astro"])
        self.assertTrue(
            resolved["yanbow"],
            "ci.yml : un diff limite a apps/yanbow-web rend yanbow=false — le "
            "job requis web-build-test ne construirait pas le site YanBow (YBW1).",
        )
        self.assertFalse(
            resolved["web"] or resolved["backend"] or resolved["frontend"],
            "ci.yml : un diff apps/yanbow-web declenche aussi apps/web ou l'ERP.",
        )
        self.assertFalse(
            _resolve(self.rules, ["apps/web/src/pages/index.astro"])["yanbow"],
            "ci.yml : un diff apps/web pose yanbow=true (regle trop large).",
        )

    def test_fastapi_declenche_lane_securite(self):
        """ADEP15 — un diff backend/fastapi_ia/** pose fastapi=true ; un diff
        docs-only ou apps/web ne le pose pas."""
        self.assertTrue(_resolve(
            self.rules, ["backend/fastapi_ia/app/services/sql_agent_service.py"]
        )["fastapi"])
        for path in ("docs/PLAN.md", "apps/web/src/pages/index.astro",
                     "backend/django_core/apps/crm/models.py"):
            self.assertFalse(_resolve(self.rules, [path])["fastapi"], path)

    def test_fichiers_d_image_de_prod_declenchent_images_prod(self):
        """ADCG91 — un fichier d'image de production pose images_prod=true ;
        le code applicatif seul ne la pose pas (le build compose est lourd)."""
        regle = re.search(r"grep -qE '([^']+)' <<< \"\$changed\" && images_prod=true",
                          _detect_step_script())
        self.assertIsNotNone(regle, "ci.yml : aucune regle `images_prod=true` dans detect")
        for chemin in ("backend/django_core/requirements.txt", "backend/django_core/Dockerfile",
                       "backend/fastapi_ia/requirements.txt", "frontend/Dockerfile.prod",
                       "frontend/package-lock.json", ".dockerignore"):
            self.assertRegex(chemin, regle.group(1))
        for chemin in ("backend/django_core/apps/crm/views.py", "apps/web/src/pages/index.astro",
                       "docs/PLAN.md"):
            self.assertNotRegex(chemin, regle.group(1))

    def test_docs_only_diff_stays_cheap(self):
        """Cas negatif : docs/**.md ne doit declencher aucun job lourd.

        Sans ce cas, une regle trop large (`.` ou `^`) satisferait le test
        precedent tout en supprimant l'economie des merges docs-only (~2 min).
        """
        resolved = _resolve(self.rules, ["docs/PLAN.md", "README.md", ".gitignore"])
        self.assertFalse(
            resolved["backend"] or resolved["frontend"] or resolved["web"]
            or resolved["yanbow"],
            "ci.yml : un diff docs-only declenche un job lourd — la regle "
            "ajoutee pour scripts/ est trop large.",
        )


# ---------------------------------------------------------------------------
# ADEP10 — les cinq checks requis alimentes par `changes` doivent ROUGIR quand
# `changes` n'est pas `success` (checkout transitoire, timeout 5 min), tandis qu'un
# saut par filtre de chemins reste vert. Emulation minimale de la semantique des `if`.
# ---------------------------------------------------------------------------
import yaml  # noqa: E402 — fin de module (anti-cycle) (D-ENF22)

REQUIS_ALIMENTES_PAR_CHANGES = ("backend-lint", "backend-tests", "frontend-lint", "e2e",
                                "web-build-test")
_ALL_JOBS = ("changes", "ci-image-check", "backend-lint-fast", "backend-openapi",
             "backend-tests-shard", "frontend-static", "frontend-vitest-shard",
             "e2e-shard", "web-build-test", "fastapi-security",
             # WOW8-ONCE (09/10/2026) — constructeur unique du dump de base de test ;
             # « skipped » par défaut = hit exact du cache (le cas courant).
             "backend-testdb",
             # ENF11 — sous-ensemble PR du fuzz API (suivi par `backend-tests`).
             "api-fuzz-pr",
             # ADCG72 — SAST + audit CVE (suivis par `backend-lint`).
             "bandit", "semgrep", "dependency-audit",
             # ADCG74 — suite RLS hors des lanes (suivie par `backend-tests`).
             "backend-rls",
             # ADCG91 — build des images de production (suivi par `backend-lint`).
             "images-prod")


def _expr(cond, results, outputs):
    """Evalue une condition `${{ ... }}` (sous-ensemble : always(), success(), needs.X.result,
    needs.X.outputs.Y, hashFiles(), ==, !=, &&, ||, ()). Rend un booleen."""
    if cond is None:
        return None
    if isinstance(cond, bool):
        return cond
    texte = str(cond).strip()
    m = re.fullmatch(r"\$\{\{(.*)\}\}", texte, re.S)
    texte = (m.group(1) if m else texte).strip()
    texte = re.sub(r"hashFiles\([^)]*\)", "'h'", texte)
    texte = re.sub(r"\b(always|success)\(\)", "True", texte)
    texte = re.sub(r"needs\.([\w-]+)\.result", lambda g: f"R[{g.group(1)!r}]", texte)
    texte = re.sub(r"needs\.([\w-]+)\.outputs\.(\w+)",
                   lambda g: f"O[{g.group(1)!r}].get({g.group(2)!r}, '')", texte)
    texte = texte.replace("&&", " and ").replace("||", " or ")
    if re.search(r"contains\(|github\.|failure\(\)|cancelled\(\)", texte):
        raise AssertionError(f"condition hors du sous-ensemble emule : {cond}")
    return bool(eval(texte, {"__builtins__": {}}, {"R": results, "O": outputs}))


def _verdict(jobs, nom, results, outputs):
    """'failure' | 'success' | 'skipped' pour l'agregateur `nom` dans le scenario."""
    job = jobs[nom]
    needs = job.get("needs", [])
    needs = [needs] if isinstance(needs, str) else needs
    cond = _expr(job.get("if"), results, outputs)
    if cond is None:
        cond = all(results.get(n) == "success" for n in needs)
    if not cond:
        return "skipped"
    for step in job["steps"]:
        marche = _expr(step.get("if"), results, outputs)
        if marche is None or marche:
            if "exit 1" in (step.get("run") or ""):
                return "failure"
    return "success"


class AgregateursChangesTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.jobs = yaml.safe_load(WORKFLOW.read_text(encoding="utf-8"))["jobs"]

    def _scenario(self, changes, outputs):
        results = {j: "skipped" for j in _ALL_JOBS}
        results["changes"] = changes
        results["ci-image-check"] = "success"
        out = {"changes": outputs}
        return results, out

    def test_changes_echec_rougit_les_requis(self):
        results, out = self._scenario("failure", {})
        for nom in REQUIS_ALIMENTES_PAR_CHANGES:
            with self.subTest(requis=nom):
                self.assertEqual(
                    _verdict(self.jobs, nom, results, out), "failure",
                    f"ci.yml : `{nom}` reste vert quand `changes` echoue — un check REQUIS "
                    f"ne doit jamais passer sans que le filtre ait resolu.")

    def test_agregateurs_rougissent_si_le_constructeur_du_dump_echoue(self):
        """WOW8-ONCE — si `backend-testdb` echoue, les lanes sont « skipped » :
        `backend-tests` et `e2e` (checks REQUIS) doivent rougir, jamais passer au
        vert par le seul fait qu'aucune lane n'a tourne. Saute (hit exact) = vert."""
        results, out = self._scenario("success", {"backend": "true", "code": "true"})
        results["backend-testdb"] = "failure"
        for nom in ("backend-tests", "e2e"):
            self.assertEqual(_verdict(self.jobs, nom, results, out), "failure",
                             f"ci.yml : `{nom}` reste vert alors que backend-testdb a echoue.")
        results["backend-testdb"] = "skipped"
        results["backend-tests-shard"] = "success"
        results["e2e-shard"] = "success"
        for nom in ("backend-tests", "e2e"):
            self.assertEqual(_verdict(self.jobs, nom, results, out), "success")

    def test_backend_tests_suit_fastapi_security(self):
        """ADEP15 (D-ADEP-1) — la lane PR `fastapi-security` est dans les `needs`
        du check REQUIS `backend-tests` : son échec le fait rougir, son saut
        (aucun diff fastapi_ia) le laisse vert. Test-du-test : retirer la lane
        des `needs` de `backend-tests` fait échouer ce test."""
        self.assertIn("fastapi-security", self.jobs["backend-tests"]["needs"])
        base = {"backend": "false", "frontend": "false", "web": "false",
                "yanbow": "false", "code": "false", "fastapi": "true"}
        results, out = self._scenario("success", base)
        results["fastapi-security"] = "failure"
        self.assertEqual(
            _verdict(self.jobs, "backend-tests", results, out), "failure",
            "ci.yml : `backend-tests` reste vert quand `fastapi-security` echoue.")
        results["fastapi-security"] = "success"
        self.assertEqual(_verdict(self.jobs, "backend-tests", results, out),
                         "success")
        results["fastapi-security"] = "skipped"
        self.assertEqual(_verdict(self.jobs, "backend-tests", results, out),
                         "success")

    def test_backend_tests_suit_api_fuzz_pr(self):
        """ENF11 — le sous-ensemble PR du fuzz API est dans les `needs` du check
        REQUIS `backend-tests` (et de `ci-gate`) : son échec le fait rougir, son
        saut le laisse vert. Test-du-test : retirer `api-fuzz-pr` des `needs` de
        `backend-tests` fait échouer ce test."""
        self.assertIn("api-fuzz-pr", self.jobs["backend-tests"]["needs"])
        self.assertIn("api-fuzz-pr", self.jobs["ci-gate"]["needs"])
        results, out = self._scenario("success", {"backend": "true", "code": "true"})
        results["backend-tests-shard"] = "success"
        for resultat, attendu in (("failure", "failure"), ("cancelled", "failure"),
                                  ("success", "success"), ("skipped", "success")):
            with self.subTest(api_fuzz_pr=resultat):
                results["api-fuzz-pr"] = resultat
                self.assertEqual(_verdict(self.jobs, "backend-tests", results, out),
                                 attendu)

    def test_backend_lint_suit_bandit_semgrep_et_audit_cve(self):
        """ADCG72 (C-ADCG-039) — bandit, semgrep et l'audit CVE sont dans les
        `needs` du check REQUIS `backend-lint` (et de `ci-gate`) : leur échec le
        rougit, leur saut par filtre le laisse vert. Test-du-test : retirer
        `bandit` des `needs` de `backend-lint` fait échouer ce test."""
        lanes = ("bandit", "semgrep", "dependency-audit")
        for lane in lanes:
            self.assertIn(lane, self.jobs["backend-lint"]["needs"])
            self.assertIn(lane, self.jobs["ci-gate"]["needs"])
        self.assertIn("backend == 'true'", self.jobs["bandit"]["if"])
        self.assertIn("backend == 'true'", self.jobs["semgrep"]["if"])
        self.assertIn("deps == 'true'", self.jobs["dependency-audit"]["if"])
        self.assertEqual(self.jobs["dependency-audit"]["uses"], "./.github/workflows/dependency-audit.yml")
        results, out = self._scenario("success", {"backend": "true", "code": "true", "deps": "true"})
        results.update({"backend-lint-fast": "success", "backend-openapi": "success"})
        for lane in lanes:
            for resultat, attendu in (("failure", "failure"), ("cancelled", "failure"),
                                      ("success", "success"), ("skipped", "success")):
                with self.subTest(lane=lane, resultat=resultat):
                    essai = dict(results, **{lane: resultat})
                    self.assertEqual(_verdict(self.jobs, "backend-lint", essai, out), attendu)

    def test_manifestes_et_baselines_sast_declenchent_leurs_lanes(self):
        script = _detect_step_script()
        regle = re.search(r"grep -qE '([^']+)' <<< \"\$changed\" && deps=true", script)
        self.assertIsNotNone(regle, "ci.yml : aucune regle `deps=true` dans detect")
        for chemin in ("backend/django_core/requirements.txt", "frontend/package-lock.json",
                       "frontend/package.json", "scripts/check_cve_severite.py"):
            self.assertRegex(chemin, regle.group(1))
        self.assertNotRegex("backend/django_core/apps/crm/models.py", regle.group(1))
        for chemin in (".bandit.baseline", ".semgrep/taqinor.yml"):
            self.assertTrue(_resolve(_parse_rules(script), [chemin])["backend"], chemin)
        self.assertFalse(_resolve(_parse_rules(script), [".gitignore"])["backend"])

    def test_echec_images_prod_rougit_backend_lint(self):
        """ADCG91 — l'échec du build des images de prod rougit `backend-lint` (et
        figure dans `ci-gate`) ; sauté (aucun fichier d'image) = vert."""
        self.assertIn("images-prod", self.jobs["ci-gate"]["needs"])
        results, out = self._scenario("success", {"backend": "true", "images_prod": "true"})
        results.update({"backend-lint-fast": "success", "backend-openapi": "success"})
        for resultat, attendu in (("failure", "failure"), ("cancelled", "failure"),
                                  ("success", "success"), ("skipped", "success")):
            with self.subTest(images_prod=resultat):
                essai = dict(results, **{"images-prod": resultat})
                self.assertEqual(_verdict(self.jobs, "backend-lint", essai, out), attendu)

    def test_lane_api_fuzz_pr_declaree(self):
        job = self.jobs["api-fuzz-pr"]
        self.assertIn("backend == 'true'", job["if"])
        # CI-5MIN (23/10/2026) — la portee est calculee UNE fois par `changes`
        # (sortie `fuzz_owners`) ; la matrice saute quand elle est vide.
        self.assertIn("api_fuzz_scope.py proprietaires", _detect_step_script())
        self.assertIn("fuzz_owners", self.jobs["changes"]["outputs"])
        self.assertIn("needs.changes.outputs.fuzz_owners != ''", job["if"])
        script = " ".join(s.get("run", "") for s in job["steps"])
        for fragment in ("api_fuzz_scope.py schema",
                         "api_fuzz_scope.py verdict", "--checks all",
                         "--phases coverage", "--max-time 1500",
                         "--shard \"${{ matrix.shard }}/8\""):
            self.assertIn(fragment, script)
        # CI #997 (14/10/2026) — 8 tranches déterministes, plus d'échantillon
        # aléatoire : chaque tranche fuzze TOUT son lot. CI-5MIN (23/10/2026) :
        # la partition reste FIXE (un autre N a sorti des constats nouveaux).
        self.assertEqual(job["strategy"]["matrix"]["shard"], list(range(8)))
        self.assertFalse(job["strategy"]["fail-fast"])
        self.assertNotIn("continue-on-error", job)
        self.assertFalse(any("continue-on-error" in s for s in job["steps"]))

    def test_lane_fastapi_security_declaree(self):
        job = self.jobs["fastapi-security"]
        self.assertIn("fastapi == 'true'", job["if"])
        script = " ".join(s.get("run", "") for s in job["steps"])
        for suite in ("test_margin_guard", "test_sql_security",
                      "test_permissions_agent", "test_jwt_security",
                      "test_asec42_agent_sql_formes",
                      "test_config_agent_sql"):
            self.assertIn(suite, script)
        self.assertIn("verifier_sortie_unittest.py", script)

    def test_filtre_saute_reste_vert(self):
        tout_faux = {"backend": "false", "frontend": "false", "web": "false",
                     "yanbow": "false", "code": "false"}
        results, out = self._scenario("success", tout_faux)
        for nom in REQUIS_ALIMENTES_PAR_CHANGES:
            with self.subTest(requis=nom):
                self.assertIn(_verdict(self.jobs, nom, results, out), ("success", "skipped"))


class RunAllegeTests(unittest.TestCase):
    """CI-UNE (fondateur, 27/10/2026 — « une seule CI par PR ») : sur un run
    `pull_request` d'une branche `claude/*`, `changes` sort `allege=true` et les
    lanes lourdes sont sautees ; les gardes rapides et les agregateurs REQUIS
    restent, verts (lanes « skipped » = acceptables). Le run `merge_group`
    (allege=false) reste le seul gate complet."""

    LOURDES = ("backend-testdb", "backend-tests-shard", "backend-rls", "api-fuzz-pr",
               "frontend-vitest-shard", "e2e-shard", "images-prod")
    RAPIDES = ("backend-lint-fast", "backend-openapi", "frontend-static",
               "stage-names", "web-build-test", "fastapi-security", "ci-image-check")

    @classmethod
    def setUpClass(cls):
        cls.jobs = yaml.safe_load(WORKFLOW.read_text(encoding="utf-8"))["jobs"]

    def test_allege_sort_de_changes_et_ne_vaut_que_pull_request_claude(self):
        self.assertIn("allege", self.jobs["changes"]["outputs"])
        script = _detect_step_script()
        self.assertIn('"$EVENT_NAME" = "pull_request"', script)
        self.assertIn('${PR_HEAD_REF#claude/}', script)
        self.assertIn("allege=true", script)

    def test_lanes_lourdes_sautees_en_mode_allege_gardes_rapides_intactes(self):
        for nom in self.LOURDES:
            with self.subTest(lane=nom):
                self.assertIn("needs.changes.outputs.allege != 'true'", str(self.jobs[nom]["if"]),
                              f"ci.yml : la lane lourde `{nom}` tourne encore en mode allege.")
        for nom in self.RAPIDES:
            with self.subTest(garde=nom):
                self.assertNotIn("allege", str(self.jobs[nom].get("if", "")),
                                 f"ci.yml : la garde rapide `{nom}` ne doit pas dependre du mode allege.")

    def test_agregateurs_requis_restent_verts_en_mode_allege(self):
        results = {j: "skipped" for j in _ALL_JOBS}
        results.update(changes="success", **{"ci-image-check": "success"})
        out = {"changes": {"backend": "true", "frontend": "true", "code": "true",
                           "fastapi": "false", "allege": "true"}}
        for nom in ("backend-tests", "e2e", "frontend-lint"):
            with self.subTest(requis=nom):
                self.assertEqual(_verdict(self.jobs, nom, results, out), "success")


class CouplagesInterSurfacesTest(unittest.TestCase):
    """ADEP11 - couplages inter-surfaces prouves : un test/une garde d'une surface lit un
    fichier d'une autre ; l'edition seule de ce fichier doit declencher la surface qui lit."""

    @classmethod
    def setUpClass(cls):
        cls.rules = _parse_rules(_detect_step_script())

    def test_apps_web_src_declenche_frontend(self):
        r = _resolve(self.rules, ["apps/web/src/lib/roofPro2.ts"])
        self.assertTrue(r["frontend"] and r["code"] and r["web"], r)

    def test_apps_web_worker_declenche_frontend(self):
        r = _resolve(self.rules, ["apps/web/worker/index.ts"])
        self.assertTrue(r["frontend"] and r["web"], r)

    def test_apps_web_public_reste_web_seul(self):
        r = _resolve(self.rules, ["apps/web/public/robots.txt"])
        self.assertTrue(r["web"])
        self.assertFalse(r["frontend"] or r["code"], r)

    def test_nginx_declenche_frontend(self):
        r = _resolve(self.rules, ["backend/nginx/security-headers.conf.template"])
        self.assertTrue(r["frontend"] and r["code"], r)

    def test_contract_samples_declenche_frontend(self):
        r = _resolve(self.rules, ["backend/django_core/apps/crm/contract_samples/x.json"])
        self.assertTrue(r["frontend"] and r["backend"], r)

    def test_corpus_parite_calculs_declenche_frontend(self):
        base = "backend/django_core/apps/ventes/tests/fixtures/"
        for nom in ("solar_corpus_expected.json", "solar_calculs_corpus.json"):
            with self.subTest(nom=nom):
                self.assertTrue(_resolve(self.rules, [base + nom])["frontend"])

    def test_baseline_docs_declenche_backend(self):
        for doc in ("on-delete-financial-audit.md", "openapi-schema.yml",
                    "money-fields-audit.md", "currency-audit.md"):
            with self.subTest(doc=doc):
                r = _resolve(self.rules, ["docs/" + doc])
                self.assertTrue(r["backend"] and r["code"], r)
                self.assertFalse(r["frontend"], r)

    def test_config_fuzz_declenche_backend(self):
        # ENF11 — schemathesis.toml (racine) est lu par le job `api-fuzz-pr`.
        r = _resolve(self.rules, ["schemathesis.toml"])
        self.assertTrue(r["backend"] and r["code"], r)
        self.assertFalse(r["frontend"], r)

    def test_docs_ordinaire_reste_leger(self):
        r = _resolve(self.rules, ["docs/README.md", "docs/plans/PLAN_AUDIT_DEPLOY.md"])
        self.assertFalse(any(r.values()), r)


class ReutilisationMergeQueueTests(unittest.TestCase):
    """CI-5MIN (décision fondateur, 24/10/2026) — la merge queue reprend le vert
    d'une PR seulement sur PREUVE (même arbre, run PR vert couvrant chaque
    surface et chaque paquet fuzzé) ; le moindre doute rejoue le gate complet."""

    @classmethod
    def setUpClass(cls):
        import importlib.util
        spec = importlib.util.spec_from_file_location(
            "ci_merge_group_reuse", REPO_ROOT / "scripts" / "ci_merge_group_reuse.py")
        cls.m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.m)

    JOURNAL = (
        "2026-10-24T01:00:00.0Z ##[group]Run set -euo pipefail\n"
        '2026-10-24T01:00:00.1Z echo "Resolved -> backend=$backend frontend=$frontend"\n'
        "2026-10-24T01:00:00.2Z echo \"Paquets d'API modifiés (fuzz PR) : ${fuzz_owners:-aucun}\"\n"
        "2026-10-24T01:00:09.0Z Resolved -> backend=true frontend=true web=false "
        "yanbow=false fastapi=false e2e(code)=true\n"
        "2026-10-24T01:00:09.1Z Paquets d'API modifiés (fuzz PR) : apps.ventes apps.crm\n")

    def _faux_gh(self, arbre_pr="t1", runs="111", journal=None):
        journal = self.JOURNAL if journal is None else journal

        def gh(*args):
            url = args[0]
            if "/pulls/" in url:
                return "abc123\n"
            if "/git/commits/" in url:
                return arbre_pr + "\n"
            if "/workflows/ci.yml/runs" in url:
                return runs + "\n"
            if url.endswith("/jobs?per_page=100"):
                return "999\n"
            if url.endswith("/logs"):
                return journal
            raise AssertionError(url)
        return gh

    def _chercher(self, gh, groupe=None, fuzz=("apps.ventes",)):
        groupe = groupe or {"backend": True, "frontend": False, "web": False,
                            "yanbow": False, "fastapi": False, "code": True}
        ancien = self.m._gh
        self.m._gh = gh
        try:
            return self.m.chercher("o/r", "refs/heads/gh-readonly-queue/main/pr-1023-abcdef",
                                   "t1", groupe, set(fuzz))
        finally:
            self.m._gh = ancien

    def test_journal_ignore_l_entete_du_script(self):
        surfaces, fuzz = self.m.lire_journal_changes(self.JOURNAL)
        self.assertEqual(surfaces, {"backend": True, "frontend": True, "web": False,
                                    "yanbow": False, "fastapi": False, "code": True})
        self.assertEqual(fuzz, {"apps.ventes", "apps.crm"})
        self.assertIsNone(self.m.lire_journal_changes("rien d'utile"))

    def test_numero_pr(self):
        self.assertEqual(self.m.numero_pr("refs/heads/gh-readonly-queue/main/pr-1023-0a1b"), 1023)
        self.assertIsNone(self.m.numero_pr("refs/heads/main"))

    def test_reprise_si_meme_arbre_et_couverture(self):
        self.assertEqual(self._chercher(self._faux_gh()), "111")

    def test_arbre_different_rejoue_tout(self):
        self.assertIsNone(self._chercher(self._faux_gh(arbre_pr="t2")))

    def test_surface_ou_paquet_non_couverts_rejouent_tout(self):
        groupe = {"backend": True, "frontend": False, "web": True, "yanbow": False,
                  "fastapi": False, "code": True}
        self.assertIsNone(self._chercher(self._faux_gh(), groupe=groupe))
        self.assertIsNone(self._chercher(self._faux_gh(), fuzz=("apps.stock",)))

    def test_aucun_run_vert_rejoue_tout(self):
        self.assertIsNone(self._chercher(self._faux_gh(runs="")))

    def test_run_pr_allege_rejoue_tout(self):
        # CI-UNE (fondateur, 27/10/2026) — un run `pull_request` d'une branche
        # `claude/*` saute les lanes lourdes : son vert, meme arbre identique,
        # ne vaut pas gate ; le groupe rejoue tout.
        journal = self.JOURNAL + (
            "2026-10-24T01:00:09.2Z Run allege (pull_request sur claude/x) : "
            "lanes lourdes reportees au merge_group - allege=true\n")
        self.assertTrue(self.m.est_allege(journal))
        self.assertFalse(self.m.est_allege(self.JOURNAL))
        # la copie du script en en-tete (ligne avec `$`) ne compte pas
        self.assertFalse(self.m.est_allege('echo "… - allege=$allege"\n'))
        self.assertIsNone(self._chercher(self._faux_gh(journal=journal)))

    def test_journal_complet_avec_script_recopie_n_est_pas_allege(self):
        # ADCG71 (C-ADCG-038) — GitHub recopie le script de `detect` (affectation
        # `allege=true`, commentaire qui la nomme) : un run COMPLET n'est pas allege.
        lignes = _detect_step_script().splitlines()
        horo = "2026-11-10T02:37:40.9Z "
        recopie = [horo + "##[group]Run " + lignes[0]] + [horo + ligne for ligne in lignes[1:]]
        self.assertTrue(any("allege=true" in ligne and "$" not in ligne for ligne in recopie))
        journal = "\n".join(recopie + [horo + "##[endgroup]"]) + "\n" + self.JOURNAL
        self.assertFalse(self.m.est_allege(journal))
        self.assertTrue(self.m.est_allege(
            journal + horo + "Run allege (pull_request sur claude/x) : "
            "lanes lourdes reportees au merge_group - allege=true\n"))
        self.assertEqual(self._chercher(self._faux_gh(journal=journal)), "111")

    def test_erreur_api_ne_fait_jamais_echouer(self):
        def gh(*args):
            raise OSError("réseau")
        ancien = self.m._gh
        self.m._gh = gh
        try:
            rc = self.m.main(["--repo", "o/r", "--head-ref", "x/pr-1-ab",
                              "--group-tree", "t1", "--flags", "backend=true"])
        finally:
            self.m._gh = ancien
        self.assertEqual(rc, 0)

    def test_ci_yml_ne_reprend_que_sur_merge_group_et_saute_tout(self):
        script = _detect_step_script()
        self.assertIn('if [ "$EVENT_NAME" = "merge_group" ] && [ "$run_all" = false ]', script)
        self.assertIn("scripts/ci_merge_group_reuse.py", script)
        bloc = script.split('if [ -n "$reused_run" ]; then', 1)[1].split("fi", 1)[0]
        for surface in ("backend", "frontend", "web", "yanbow", "fastapi", "code"):
            self.assertIn(f"{surface}=false", bloc)
        self.assertIn('fuzz_owners=""', bloc)


class ApresFileTests(unittest.TestCase):
    """APRES-FILE (fondateur, 04/12/2026) — le run `push` de `main` ne rejoue pas
    le gate d'un commit que la merge queue vient de passer au vert ; sans preuve
    (push direct, API, run de la file pas fini), il rejoue tout comme avant. Le
    dump de base de test de `main` reste ecrit, et un manifeste de dependances
    modifie garde le run complet (caches npm/pip de `main`)."""

    @classmethod
    def setUpClass(cls):
        import importlib.util
        spec = importlib.util.spec_from_file_location(
            "ci_push_apres_file", REPO_ROOT / "scripts" / "ci_push_apres_file.py")
        cls.m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.m)
        cls.jobs = yaml.safe_load(WORKFLOW.read_text(encoding="utf-8"))["jobs"]

    def _chercher(self, reponses, attente=120.0):
        """`reponses` : sorties successives de l'appel API (la derniere se repete)."""
        appels, pauses = [], []

        def gh(*args):
            self.assertIn("event=merge_group", args[0])
            self.assertIn("head_sha=abc123", args[0])
            appels.append(args[0])
            return reponses[min(len(appels), len(reponses)) - 1]
        ancien = self.m._gh
        self.m._gh = gh
        try:
            run = self.m.chercher("o/r", "abc123", attente=attente, pause=15.0,
                                  dormir=pauses.append)
        finally:
            self.m._gh = ancien
        return run, len(appels), sum(pauses)

    def test_run_vert_de_la_file_vaut_preuve(self):
        run, appels, attendu = self._chercher(["777 completed success\n"])
        self.assertEqual((run, appels, attendu), ("777", 1, 0))

    def test_push_direct_sans_run_de_la_file_rejoue_tout(self):
        run, appels, attendu = self._chercher([""])
        self.assertEqual((run, appels, attendu), (None, 1, 0))

    def test_run_rouge_de_la_file_rejoue_tout(self):
        self.assertIsNone(self._chercher(["777 completed failure\n"])[0])
        self.assertIsNone(self._chercher(["777 completed cancelled\n"])[0])

    def test_run_encore_en_cours_est_attendu_puis_vaut_preuve(self):
        run, appels, attendu = self._chercher(
            ["777 in_progress null\n", "777 in_progress null\n", "777 completed success\n"])
        self.assertEqual((run, appels, attendu), ("777", 3, 30.0))

    def test_run_jamais_fini_rejoue_tout_apres_le_delai(self):
        run, appels, attendu = self._chercher(["777 in_progress null\n"], attente=45.0)
        self.assertIsNone(run)
        self.assertEqual(attendu, 45.0)

    def test_erreur_api_ne_fait_jamais_echouer(self):
        def gh(*args):
            raise OSError("réseau")
        ancien = self.m._gh
        self.m._gh = gh
        try:
            rc = self.m.main(["--repo", "o/r", "--sha", "abc123"])
        finally:
            self.m._gh = ancien
        self.assertEqual(rc, 0)

    def test_ci_yml_ne_saute_que_sur_push_de_main_avec_preuve(self):
        script = _detect_step_script()
        self.assertIn('if [ "$EVENT_NAME" = "push" ] && [ "$REF" = "refs/heads/main" ] '
                      '&& [ "$run_all" = false ]; then', script)
        self.assertIn('scripts/ci_push_apres_file.py --repo "$REPO" --sha "$PUSH_AFTER"', script)
        bloc = script.split('if [ -n "$valide_par" ]; then', 1)[1].split("fi", 1)[0]
        for surface in ("backend", "frontend", "web", "yanbow", "fastapi", "code",
                        "deps", "images_prod"):
            self.assertIn(f"{surface}=false", bloc)
        self.assertIn('fuzz_owners=""', bloc)
        self.assertIn("cache_seul=true", bloc)
        self.assertIn("cache_seul", self.jobs["changes"]["outputs"])

    def test_manifeste_de_dependances_modifie_garde_le_run_complet(self):
        script = _detect_step_script()
        m = re.search(r"""if grep -qE '([^']+)' <<< "\$changed"; then\n\s*echo "Push sur main : un manifeste""",
                      script)
        self.assertIsNotNone(m, "ci.yml : la regle des manifestes de dependances a disparu.")
        rx = re.compile(m.group(1))
        for chemin in ("frontend/package-lock.json", "frontend/package.json",
                       "apps/web/package-lock.json", "apps/yanbow-web/package-lock.json",
                       "backend/django_core/requirements.txt",
                       "backend/django_core/requirements-dev.txt",
                       "backend/fastapi_ia/requirements.txt"):
            with self.subTest(chemin=chemin):
                self.assertTrue(rx.search(chemin))
        for chemin in ("backend/django_core/apps/crm/models.py", "frontend/src/main.jsx",
                       "docs/requirements.md", "frontend/src/package.json.md"):
            with self.subTest(chemin=chemin):
                self.assertFalse(rx.search(chemin))

    def test_seul_le_constructeur_du_dump_tourne_encore(self):
        faux = {"backend": "false", "frontend": "false", "web": "false", "yanbow": "false",
                "fastapi": "false", "code": "false", "allege": "false", "cache_seul": "true"}
        cond = self.jobs["backend-testdb"]["if"]
        self.assertTrue(_expr(cond, {}, {"changes": dict(faux, testdb_hit="")}),
                        "ci.yml : le dump de main n'est plus ecrit apres une fusion.")
        self.assertFalse(_expr(cond, {}, {"changes": dict(faux, testdb_hit="true")}))
        self.assertFalse(_expr(cond, {}, {"changes": dict(faux, cache_seul="false",
                                                          testdb_hit="")}))
        for nom, job in self.jobs.items():
            if nom not in ("changes", "backend-testdb"):
                with self.subTest(job=nom):
                    self.assertNotIn("cache_seul", str(job.get("if", "")))

    def test_requis_verts_apres_la_file(self):
        results = {j: "skipped" for j in _ALL_JOBS}
        results.update(changes="success", **{"ci-image-check": "success",
                                              "backend-testdb": "success"})
        out = {"changes": {"backend": "false", "frontend": "false", "web": "false",
                           "yanbow": "false", "code": "false", "cache_seul": "true"}}
        for nom in REQUIS_ALIMENTES_PAR_CHANGES:
            with self.subTest(requis=nom):
                self.assertIn(_verdict(self.jobs, nom, results, out), ("success", "skipped"))
        results["backend-testdb"] = "failure"
        self.assertEqual(_verdict(self.jobs, "backend-tests", results, out), "failure",
                         "ci.yml : un dump de main non ecrit doit rougir le run.")


if __name__ == "__main__":
    unittest.main()
