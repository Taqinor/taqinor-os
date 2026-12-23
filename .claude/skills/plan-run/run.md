# Plan run — the run model (moved verbatim from CLAUDE.md on 2026-12-23; binding)

References elsewhere to « CLAUDE.md step N », « étape 3-bis » or « How a plan run works » point here.

### How a plan run works (applies to EVERY plan command)

A plan run drains the plan's whole BUILD QUEUE as **one continuous work-stealing pipeline** and
lands it as **exactly ONE merge to `main` at the very end** — one merge commit, one CI run, one
deploy, history preserved, 0 approvals, `main` always revertable via `git revert`. NEVER one
task at a time, NEVER a merge per wave or per batch. This is the ONLY run model — it OVERRIDES
any older "waves"/"one merge per wave"/"one task per session"/"stop after one task" wording
anywhere, including in the plan files.

**THE COST MODEL (measured 2026-07-09 — internalize the NEW numbers).** The dominant cost of a
run is the GitHub CI `backend-tests` gate. Its measured arc: **2h15** (serial + coverage, pre-WOW)
→ **45.5 min** (WOW1 `--parallel 4`) → **41 min** (WOW6 4× shard — small gain because the
~850-migration test-DB build was **97% of each shard**; the tests themselves ran in 62s) →
**WOW8** cache-restores that pre-migrated DB (key = migrations hash, rebuilt once per migration
change), targeting **~6-10 min** on the hit path; **WOW8-INCR** (2026-07-11) adds a `restore-keys`
fallback so the exact-key MISS that EVERY migration-adding plan build hits restores the newest
prior dump and applies ONLY the new migrations (delta, a few min) instead of the ~40-min cold
replay — the CI twin of the local harness's `-RestoreDb`; e2e restores from the same cache (its
migrate+seed was 94% of its 32 min — the specs run in 36s). Docs-only merges skip the heavy jobs
entirely and cost **~2 min** (measured) — the floor below NEVER applies to them.
**MERGE FLOOR (founder rule — CONDITION FIRED 2026-07-09).** The old ~200-task floor was the
correct adaptation to the 2h15 gate, but the 5-day evidence shows what it cost: giant PRs sat open
a median 3.16h/mean ~10h (one 202-task PR abandoned outright; #329 open 39h through 4 red cycles),
and 11 red heavy-gate cycles burned ~20-40h of CI wall-clock. The gate is now MEASURED ≤45 min on
two full runs (#335 45.5 min, #342 41 min), so the WOW22 recalibration is ACTIVE. THE FLOOR NOW:
land ONE drained lane-GROUP (≈40-80 tasks) or one full work-day of folded lanes, whichever comes
first; never carry more than ~100 unmerged tasks; once the WOW8 hit-path is confirmed ≤15 min,
a single full app lane (8-15 tasks) is a legitimate merge. **If a batch's CI is red, FIX it within
that batch before building the next on top — NEVER stack a second unvalidated batch on a red one**
(batch-4, merged unvalidated, cost 13 CI-red bugs and 4 red cycles). KEEP unchanged: lane-draining
as the unit of work, one sync-safe self-merge per batch, 0 approvals, `main` always revertable via
`git revert`, and the local combined docker test BEFORE every merge (it has caught ~96 real bugs
pre-merge, 67 in one run — it is the cheap gate; CI is the expensive confirmation). Second-round
same-app lanes still `git merge` the integration branch to inherit the round-1 migration chain.
While ONE batch's CI runs, pipeline the next lanes on DISJOINT apps (never idle on it) and reuse
ONE persistent `--keepdb` test DB across folds (a fresh full test DB build is ~35-38 min measured
— the same migration replay WOW8 caches in CI). **WOW8-local brings that cache to the harness:**
seed the DB once, `test-backend.ps1 -Snapshot` freezes it as a Postgres TEMPLATE, and every later
gate uses `-RestoreDb` (TEMPLATE clone ~seconds + `--keepdb` for only the new migrations) instead
of a cold rebuild — a real ARC+SCA run burned ~3.5 h purely on local test-DB churn without it.

**WOW23 — PIPELINED 80-TASK WAVES (founder, 2026-07-11 — supersedes the sizing/testing specifics
above where they conflict; the mechanics are CODED into `plan_lanes.py`, read them off its output).**
- **A wave = ~80 tasks = 8 file-disjoint lanes of ~5-15 tasks each = ONE merge.** Never a merge per
  agent-round: a "wave of agents" is not a merge unit (a run once shipped 5 PRs for 20 tasks — the
  exact ceremony this forbids). `plan_lanes.py --workers 8 --wave-size 80` emits the whole thing:
  lanes FORCED file-disjoint (lanes sharing a substantive declared `Files:` are auto-unioned;
  append-only surfaces like index.css exempt), LPT time-balanced so the 8 agents finish together,
  and a SEQUENCE of mutually-disjoint waves.
- **Pipeline the waves:** while wave K runs its single CI, wave K+1 is being BUILT (disjointness
  guarantees no collision). Don't wait for a whole wave: an agent that finishes early immediately
  work-steals the heaviest not-yet-started lane of wave K+1. **Disjointness outranks the
  PLAN2→PLAN→NT file order** — pool the plan files (`plan_lanes.py f1 f2 f3`) and pick disjoint
  work over strict order.
- **TEST ECONOMICS (supersedes "local combined docker test before every merge"):** a local gate is
  worth running ONLY if its FULL relevant set is faster than the CI job that catches the same
  thing. With CI at ~6-10 min: the ONLY routine local gate is `eslint` on changed files (seconds —
  catches what no-node_modules worktree agents can't see). NO local vitest subsets (false-green:
  you still pay the CI round), NO local docker test-DB gate (contended, OOM-prone, slower than CI).
  Exceptions: the ONE test you're actively fixing; `vite build` (~8 s) after any MANUAL conflict
  resolution. Local docker remains a debugging tool for reproducing a specific red, never a gate.
- **Merge the INSTANT CI is green** (a green run sat on for an hour went BEHIND main → integrate +
  full CI again + a woken flaky test). During an active CI wait, check every ~5 min. Never run
  preflight.ps1 before a push (founder, 2026-10-27 — docker is slow on every machine; see step 5).
- **At every merge, report:** tasks done this batch (one line each: what it was for) + remaining
  open counts per plan file + (règle fondateur 2026-10-09) la sortie de `python scripts/audit_registre.py
  --du` (groupes d'audit dont le `vérifie <G>` est dû à ≥ 50 % / ≥ 95 % cochées, dette d'acceptation,
  décisions ouvertes) — tant que le script n'existe pas (AMET), le compte de tâches cochées par
  groupe d'audit, tenu à la main.
- **Agent hygiene:** commit-per-task (a process crash killed 7 live agents; only COMMITTED work
  survived — ~16 tasks recovered), push the accumulating batch branch to origin as backup after
  each fold, kill stale 6-8h+ agent processes at run START (never mid-run, never broadly), and on
  a heavy fold conflict DROP & REQUEUE the task on the merged base — never hand-merge 100+-line
  collisions (both build-breakers of the 2026-07-11 batch were manual resolutions).
- **CONTRAT D'ABORD (PACT10, incident du 03/08/2026 — l'écran AO Tableau de bord, 0 clé sur 6
  concordante).** Toute fonctionnalité à deux moitiés livre son **contrat d'abord, SEUL, sur `main`**
  (`apps/<x>/contract_samples/*.json`) : sans fichier partagé, deux lanes file-disjointes inventent
  mécaniquement deux contrats — appliqué par `check_api_shapes.py`, ne le défaites pas en « simplifiant ».
- **`@after` SUR LA MOITIÉ BACKEND (PACT11, même incident).** Une tâche frontend qui consomme les
  données d'une tâche backend du même run **doit** porter `@after` sur ELLE (AOF172 déclarait `@after`
  sur la liste AOF170, jamais sur AOF166 qui produit ses données → départ en parallèle, écran mort) —
  refusé par `plan_lanes.py`, en français ; ajouter la dépendance, jamais `--force-wave`.

1. **Plan the lanes once.** Run `python scripts/plan_lanes.py <planfile>` for the file-ownership
   + dependency graph. A **lane** = tasks sharing a file/migration that must run in sequence;
   independent lanes run concurrently. (Drain `docs/PLAN2.md` before `docs/PLAN.md`.)
   **Build-order gate (SCA6).** `plan_lanes.py` automatically consults `docs/BUILD_ORDER.yml`
   (SCA1, the machine-readable wave DAG) before emitting a lane: noyau ARC → NTPLT+NTSEC →
   reste du Tier-1 (NTAPI/NTOBS/NTGRC/NTADM/NTMAR) → floods features/verticaux is a RUN RULE,
   not a suggestion — a task whose prerequisite group is under its `BUILD_ORDER.yml` threshold
   is refused with a French reason (see the "Refusé — ordre de vague" section of the plan-lanes
   output) instead of silently scheduled out of order. This is a pure machinery gate: no
   BUILD_ORDER.yml (or a prefix absent from it / listed `unmapped_ok`) means gating is a no-op,
   byte-identical to pre-SCA3 behaviour — never a reason to skip running `plan_lanes.py` first.
   `--force-wave` bypasses the gate entirely and is **reserved for the founder** (every use is
   logged to stderr) — an agent hitting a refused lane fixes the real prerequisite gap or moves
   to a different lane, it does not reach for `--force-wave` on its own judgment.
2. **Lane-draining is the unit of work: one agent OWNS one app and drains its WHOLE lane.**
   Dispatch up to ~8 worktree subagents (`isolation: worktree`) in parallel; each owns one
   `apps/<x>` and drains its ENTIRE pending queue in sequence — per task: verify-not-built →
   build with tests → flake8 + compileall (LIGHTWEIGHT static checks ONLY) → commit that task
   alone → next, building on the last (migrations chain inside its own worktree). **One agent =
   many tasks, never one.** Give each the explicit ordered task-ID list. A true blocker → mark
   `[BLOCKED]` and SKIP; the lane keeps going. Agents do NOT build a full test DB or spawn
   Postgres/containers (thrashes the shared DB, OOM-kills it) — the orchestrator runs the ONE
   combined test after folding. Each agent keeps ALL its code inside its own app, reading others
   only via their `selectors.py` or string-FKs, so file-disjoint lanes fold with zero conflict.
   When a same-app lane tail needs a just-built prior task, that prior must be on `origin/main`
   first (worktree agents branch from `origin/main`) — so build a lane's available head tasks,
   land them, then the tail; or split the lane across runs.
   **Tâches d'audit (règle fondateur 2026-10-09 — mesuré sur 48 tâches cochées : 48 % corrigées en
   un coup ; causes = clauses affirmées jamais calculées, un fichier de test par tâche, appends sur
   fichiers-dieux).** (a) Une tâche au format v2 (id dans `scripts/taches_audit_v2.txt`) se construit
   sur des clauses CALCULÉES, jamais sur le texte seul : `python scripts/audit_tache.py <ID>` (AMET, à
   construire) ou, tant qu'il manque, les greps équivalents exécutés par la lane et collés dans le
   message de commit — Appelants (dont lecteurs FRONT d'une clé servie), Assertions existantes
   (tests/goldens/contract_samples qui portent l'ancien littéral), Listes figées, Jumeaux, module de
   test EXISTANT ; la ligne du plan n'est pas modifiée. (b) v2 ou v3 : le test va dans le module de
   test existant du module touché — jamais un fichier `test_<id>_*.py` par tâche sauf « Nouveau
   fichier car : » dans la tâche ; un fichier ≥ 2 000 lignes ne grossit pas (`Code net : … lignes
   nettes attendues ≤ N`) ; une ancre est `fichier::symbole`. (c) Une tâche dont un `@after` vise une
   tâche d'une AUTRE lane de la même vague n'est pas commencée avant que celle-ci soit foldée sur la
   branche d'intégration (le planner ne l'impose pas encore — AMET). (d) Une tâche « Si (a)/(b) »
   n'est pas construite : elle est GATED jusqu'à `docs/audits/decisions.yml`.
3. **Orchestrator reviews each lane + runs the combined local test — CACHED, not rebuilt (WOW8-local,
   2026-07-10).** As each lane returns, adversarially review its commits vs the safety rules +
   acceptance criteria, then — AT FOLD TIME, per lane — run THAT lane's new/changed test modules via
   `powershell -File scripts/test-backend.ps1 -RestoreDb -Modules "<lane's test modules>"` (WOW11 —
   the harness's single-writer guard means only one run touches the shared `--keepdb` DB at a time,
   so parallel lanes never corrupt it). A lane whose modules are red is NOT fold-eligible: fix first.
   Then, once all file-disjoint lanes are in, run the SINGLE combined test over all new modules.
   **THE COST DISCIPLINE — a real ARC+SCA run's whole lost afternoon (~3.5 h) was LOCAL test-DB
   churn, not CI (it never reached CI): the test DB is CACHED locally exactly like WOW8 caches it in
   CI.** Seed it once, then `test-backend.ps1 -Snapshot` freezes the migrated DB as a Postgres
   TEMPLATE (`test_erp_db_base`); every gate after uses `-RestoreDb` — a TEMPLATE clone (~seconds) +
   `--keepdb` applying only the NEW migrations. **NEVER `-RebuildDb`** (the ~35-min cold "heures"
   rebuild) except once to seed; a migration collision or stale `--keepdb` DB is recovered with
   `-RestoreDb`, not a rebuild. Run the FULL combined gate ONCE per merge-batch, **not once per fold**
   (that run did ~6 gates = ~6 rebuilds — the whole afternoon); never fold while a gate runs (the
   harness live-mounts the worktree → code shifts under the tests) and cap concurrent heavy lanes at
   2-3 (more OOM-kills the gate → forces a rebuild). This per-fold gate is exactly what batch-4
   SKIPPED when it shipped 113 unvalidated failures; the combined test is the real pre-merge feedback
   — it has caught a real bug in most runs (missing import, `clean()`-vs-`save()`, name clash,
   hard-vs-soft-delete, a silently-swallowed effect). Fix, re-run only the affected module, then the
   single gate. NOT the GitHub CI (once at the end).
3-bis. **ACCEPTATION EN DIRECT (règle fondateur 2026-10-09 — mesuré : 0 des 19 tâches d'acceptation
   d'audit jouées, 2 régressions d'écran mergées sous CI verte, ATOT2/ATOT9).** Une tâche taguée
   `@acceptation` (ou « acceptation live » d'un groupe d'audit) n'est JAMAIS confiée à une lane : les
   lanes n'ont pas de pile. L'ORCHESTRATEUR la joue lui-même — rejeu du parcours sur la pile locale
   (`migrate` + rebuild du front d'abord), spec `frontend/e2e/acceptation/<g>.spec.js` quand elle
   existe, sinon Playwright MCP avec les oracles qa-explorer 1-10 — AVANT le push de toute vague qui
   coche une tâche de ce groupe, et commite l'enregistrement `docs/audits/acceptation/<G>/<date>-<sha9>.md`
   (`couvre:` = ids cochés, `results.json`). Règle de couverture : toute tâche cochée à preuve
   exécutable est couverte par un enregistrement ou figure dans la dette gelée du groupe (amorcée une
   fois avec les tâches déjà cochées à la bascule, elle ne fait que rétrécir — `scripts/check_acceptation.py`,
   job stage-names, AMET, à construire ; tant qu'il n'existe pas, la règle porte sur les tâches cochées dans la
   PR, appliquée à la main par l'orchestrateur et dite dans le rapport ; une session sans pile locale ne coche
   aucune tâche à preuve en direct : elle les laisse à l'orchestrateur d'une session avec pile). Ce rejeu est
   l'EXCEPTION explicite à WOW23 « TEST ECONOMICS » : il ne double aucun job CI (#864 et #885 étaient
   verts avec les deux régressions). Méthode : `docs/audits/METHODE.md` §C.4.
4. **Fold continuously into ONE `dev` branch + advance LOCAL `main`.** As each reviewed+tested
   task passes: fold its branch into the accumulating `dev`, tick it `[x]`, add one dated DONE LOG
   line, and **fast-forward LOCAL `main` to the `dev` tip — locally only: never push, never PR,
   never run GitHub CI between tasks.** This lets later same-app tasks inherit prior migrations;
   advancing LOCAL `main` is NOT a merge.
5. **ONE gate at the very end.** When the queue drains (or a cap is hit): refresh `docs/CODEMAP.md`
   if structure/plan changed (then `codemap_fingerprint.py --write`), integrate the latest
   `origin/main` into `dev` (sync-safe — merge it in, recompute the structure fingerprint if the
   structural surface moved, NEVER force-push). **NO docker preflight before pushing (règle fondateur
   2026-10-27, supersedes the WOW 2026-07-11 « run preflight on a cache-miss or high-risk surface »
   rule).** Reda, 27/10 : « docker is always slow on any machine I own » — measured the same day: a
   `scripts/preflight.ps1` meant to take ~7 min ran over an hour on a shared box and hung once after a
   Docker restart, while the CI fast gates take ~6-7 min. So NEVER run `preflight.ps1` (or any local
   docker gate) before a push, whatever the surface (migrations, imports, stage-names/CODEMAP
   included): run only the cheap HOST checks on what the batch touched — `flake8` + `py_compile` on
   changed Python, `eslint` on changed frontend files, and the specific `scripts/check_*.py` /
   `scripts/tests` of any guard the batch added or edited — then push and let CI be the gate (it
   reports every failing job of the run at once ; on a red, fix all reds of that run before re-pushing).
   `preflight.ps1` stays available only to reproduce a specific CI red locally when Reda asks. Fix
   everything red, THEN push `dev` and run the four required checks **once** over the whole batch. To WAIT on that CI, use `powershell -File scripts/watch-ci.ps1` (or
   `-Pr <n>`) — it wraps `gh run watch --exit-status` and prints a per-job PASS/FAIL summary, so no
   session re-invents a waiter/monitor or hand-rolls a `2>&1 | tail` status check that masks the exit
   code. Self-merge `dev` → `main` **exactly once**. The run ENDS at the merge — no deploy, no server verification (Deploys rule: Reda deploys in 2 min;
   the server's auto-deploy also fires by itself). When branch
   protection requires it, ONE batch PR used purely as the CI-gated merge vehicle counts as that
   single self-merge. **Merge queue (fondateur, 09/10/2026) :** `main` est derrière une merge queue GitHub — `gh pr merge --auto --merge` met la PR dans la file, qui la reconstruit sur `main` + les PR devant elle et la merge seule ; plus JAMAIS de boucle `gh pr update-branch` ni d'attente « à jour avec main ». Si la file retire la PR (checks rouges sur le groupe), corriger et re-mettre en file — never force.

**Engine.** Prefer a dynamic `Workflow` `pipeline()` (build → review → local-test → fold as
independent stages with no barriers; concurrency auto-caps at ~8 = native work-stealing). Fall
back to manually-dispatched worktree subagents with the SAME refill-on-completion rule. NEVER a
single serial one-task-at-a-time agent.

**Autonomy & stop conditions (founder standing consent).** Every run — local, remote/cloud, or
phone — must land the single `dev` → `main` self-merge; never stop at a feature branch, never wait
to be asked. Every task category (ROUTINE/SCHEMA/ARCH/DECISION/AUTH/COST/GALLERY/DEP) builds; additive
AND destructive migrations are pre-approved provided they stay revertable — NOTE in the DONE LOG any
new paid/external dependency, auth change, destructive migration, or brand-new architecture. **Stop
ONLY when:** the queue is drained; the usage/length cap is hit (re-firing resumes idempotently from
the first unchecked task); or a task hits a true external blocker it cannot satisfy (a
founder-provisioned credential/secret/account, a deleted state file, or a conflict with rules #1-#5)
— mark it `[BLOCKED: reason]`, move it to GATED, KEEP GOING. A single blocked task never halts the run.

**CODEMAP upkeep.** If the run changed backend models/endpoints, frontend routes/features, or module
structure, regenerate `docs/CODEMAP.md` from source and run `scripts/codemap_fingerprint.py --write`
(skip on docs-only runs). Whenever a task is ticked/blocked/added/removed, refresh §10 "Plan status"
+ re-run `--write` in the SAME commit. The `stage-names` CI job re-runs `--check`, so a stale map
fails CI.

**Report once**, in plain language: how many tasks shipped (and what), what was skipped/blocked and
why, and the single merge (deploy = Reda — Deploys rule).

**RETRO — every plan run learns from itself (MANDATORY, ≤5 min, BOUNDED so memory improves
instead of bloating).** After the report, run a short self-retrospective over what THIS run got
wrong and fixed, and bank it in the ONE right place:
1. **New CI/test bug class** a subagent shipped → ONE numbered 2-4-line entry in the memory file
   `plan_drain_ci_bug_classes` (the proven pattern: that catalog grew 8→19 entries across runs and
   each entry saved later runs a red cycle). **Dedupe first**: if the class exists, sharpen the
   existing entry — never add a near-duplicate.
2. **Routing misjudgment** (a sonnet lane returned `[BLOCKED]` and opus fixed it, or an opus lane
   proved trivially mechanical) → fix it in CODE, not notes: add `@model:` tags to the similar
   remaining plan tasks or refine `scripts/plan_lanes.py`'s classifier regexes in the same run.
   The router IS the memory for routing lessons.
3. **New infra/concurrency hazard** → the matching memory file (`local_ci_via_docker` for
   docker/test-harness, `worktree_drain_mechanics` for worktree/git, `plan_run_addenda` for
   run-economics), 1-3 lines, evidence-counted where possible.
4. **ANTI-BLOAT RULES (absolute):** only bank a lesson that would CHANGE a future run's behavior —
   run history belongs in the DONE LOG, never in memory; update-in-place beats appending; NEVER
   create a new memory file for a lesson that fits an existing one; if a touched file exceeds its
   budget (gotcha files ~40 lines, mechanics files ~180, the bug catalog ~4 lines/entry), fold its
   weakest/stalest entries into `done_history_archive` IN THE SAME edit — memory must come out of
   every run at the same size or smaller, just sharper. A run with nothing genuinely new banks
   NOTHING (most runs — that is success, not failure).
