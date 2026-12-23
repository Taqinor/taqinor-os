# Plan commands (moved verbatim from CLAUDE.md on 2026-12-23; binding)

« How a plan run works » = `run.md` next to this file. Read it first for every command that drains a plan.

### "work on the plan <domain>" — PARALLEL domain sessions (founder, 2026-07-10)
The 2,084-task NT backlog is SPLIT into 7 domain files under `docs/plans/` — **PLAN_CRM_VENTES,
PLAN_FINANCE, PLAN_SUPPLY, PLAN_SERVICE, PLAN_RH_PAIE, PLAN_DOCS_JURIDIQUE, PLAN_VERTICALS**
(`scripts/split_plan.py` did the move; `docs/new_tasks_plan.md` keeps the PLATFORM tier,
single-session). Each file opens with an **APP-OWNERSHIP CONTRACT** — the guarantee that parallel
sessions never conflict, exactly like the web/ERP split. A domain run is identical to **"How a
plan run works"** EXCEPT:
- It drains ONLY its own file and touches ONLY the apps/dirs its contract owns; anything outside →
  `[BLOCKED: hors périmètre]` + keep going (it returns to the platform run). Foreign apps are read
  via `selectors.py`/string-FK only — NEVER their models/migrations (this keeps every app's
  migration chain single-writer). **COMPOSITION GUARD: a task that depends on a platform/NT
  primitive not yet on `main` (chatter, numbering, job queue, registry…) → `[BLOCKED: attend
  <ID>]` — NEVER hand-roll a local substitute for a platform primitive** (the #1 measured debt
  source: 13 hand-rolled chatters). Cross-queue ORDER is enforced by machinery, not memory:
  `BUILD_ORDER.yml` + `plan_lanes.py` refuse any task whose prerequisite group is under its
  completion threshold, so sessions can be started in ANY order and still compose — the planner
  simply won't hand out work whose foundations are missing.
- Local tests use `DB_NAME=erp_<domain>` (never the shared test DB); at most 2-3 sessions run
  heavy local docker on this box concurrently — further sessions run in the cloud and lean on the
  ~6-min CI gate instead.
- It merges its own `dev-<domain>` branch to `main` independently (`gh pr merge --auto --merge` → merge queue → ~6-min CI sur le groupe →
  merge automatique ; pas de boucle update-branch). If `docs/CODEMAP.md` conflicts at update time (two sessions both moved the
  STRUCTURE fingerprint), take the merged tree and re-run `codemap_fingerprint.py --write` —
  30 seconds, mechanical. Shared frontend files (router/nav/api): append-only additions; a
  conflict there = keep BOTH sides' additions.
- Domain files are NOT in the plan-fingerprint surface (like WEB_PLAN.md): tick `[x]` + DONE LOG
  inside the domain file itself; never touch CODEMAP §10 for them.
- **ONE session per domain file** (the per-file version of the old single-session rule). Any set
  of DIFFERENT domains runs in parallel. The classic platform run (below) also joins, but
  CRM_VENTES should be idle while it drains PLAN2's QX/VX (they touch ventes/crm/frontend-shell).
- **Respect `docs/BUILD_ORDER.yml` (SCA3):** `plan_lanes.py <domain file>` says what is buildable
  NOW vs wave-gated behind platform prerequisites; `--force-wave` is the founder-consigned
  override when Reda wants a domain to start early. Sessions stop at their merge (Deploys rule: Reda deploys).

### "work on the plan"
Drain in STANDING PRIORITY ORDER (founder, 2026-07-10): **1) `docs/PLAN2.md` → 2) `docs/PLAN.md`
→ 3) `docs/new_tasks_plan.md` (the NT platform tier)** using **"How a plan run works"** above.
Anything typed after the command is extra detail. This is the PLATFORM/cross-cutting run
(ARC, SCA, ODX, YAPIC, VX shell, QX journey, then the NT platform groups — the work that touches
many apps and therefore stays single-session).
- **The priority order is STANDING and re-checked at every lane refill:** when a higher-priority
  file gains new `[ ]` tasks mid-run (an "add to plan:" landed, a task got unblocked), the next
  free lane pulls from the highest-priority non-empty queue FIRST — new PLAN2/PLAN tasks always
  jump ahead of the NT tier, today and after any future additions. A run only descends to
  `new_tasks_plan.md` when PLAN2 + PLAN.md hold zero buildable `[ ]` tasks (blocked/gated ones
  don't hold it back).
- NT-tier bookkeeping follows its file's own rules (NOT in the plan-fingerprint surface: tick +
  DONE LOG in-file, never CODEMAP §10; respect `BUILD_ORDER.yml` wave-gating within it; the NT
  header's built-digest regeneration step applies). The `docs/plans/PLAN_*` domain files are NEVER
  part of this run — they belong to their own parallel `work on the plan <domain>` sessions.
- One session at a time ON THESE THREE FILES (domain sessions on `docs/plans/*` run in parallel
  with it, per the section above). Read them fully and verify real repo state before building.
- Process EVERY unchecked `[ ]` task; verify each isn't already built (if it is, mark
  `[x] (already present)`), then tick `[x]` + add a dated DONE LOG line as it lands.
- Lane-draining, batches sized by the RECALIBRATED MERGE FLOOR above (≈40-80 task lane-groups now
  that the gate is measured ≤45 min — not the old ≥200), each batch locally tested then one
  sync-safe self-merge (no deploy — Deploys rule). The rich self-contained lanes to drain first:
  rh/flotte/qhse/contrats/ged/paie, then parametres/publicapi/kb/core/stock/sav/litiges/crm, then
  the rest. Report once with the lane plan (how many ran in parallel + what each shipped) and what
  was skipped/blocked.

### "loop work on the plan" (`/loop work on the plan`)
The SAME run model, self-paced across wakeups — NOT a merge per wakeup. Each `/loop` fire CONTINUES
the one accumulating run: keep lane-draining onto the single branch and **merge exactly once when
the lanes drain or a usage cap hits**. While the one CI runs you are NOT idle — build the next lanes
(disjoint apps) during it. The fire that finds nothing left to build does the final merge (or
reports the queue drained; deploy stays Reda's — Deploys rule). Wake-ups exist to resume a paused drain,
never to chop the run into many small merges.

### "work on all plans" (founder, 2026-10-04)
EVERY active plan file drained at once as ONE pooled pipeline, so the 8 lanes stay full: when one
file's backlog collapses into a few colliding lanes, the free slots take disjoint lanes from the
other files instead of idling. Identical to **"How a plan run works"** (WOW23 ~80-task waves, one
merge per wave, pipelining, model routing, review, retro) EXCEPT:
- **The pool.** `docs/ERROR_PLAN.md`, `docs/WEB_ERROR_PLAN.md`, `docs/PLAN2.md`, `docs/PLAN.md`,
  `docs/new_tasks_plan.md`, every `docs/plans/PLAN_*.md` (domain + audit files), `docs/WEB_PLAN.md`,
  `docs/FRONTEND_GAP_PLAN.md` — never `docs/backlog/*` (parked) nor `PLAN_HOWTO.md`. Re-glob at every
  lane refill (files added mid-run join). Plan with ONE pooled call, files in priority order:
  `python scripts/plan_lanes.py <the pool> --workers 8 --wave-size 80`.
- **Priority = tie-break, never a reason to idle.** A free slot takes the highest-priority DISJOINT
  lane: bugs (ERROR_PLAN, WEB_ERROR_PLAN) → PLAN2 → PLAN → new_tasks_plan → `docs/plans/*` →
  WEB_PLAN → FRONTEND_GAP_PLAN. A collision-bound oversized lane (e.g. 270+ CIQ/AGR tasks unioned on
  shared `Files:`) stays ONE agent; the other slots fill around it — pooling never splits a lane.
- **Shared by claims, not exclusive (founder, 2026-10-08 — two PCs loop at once).** Several plan
  sessions (on any machine) may run at once IF each holds a claim (`python scripts/plan_claims.py`,
  atomic leases as refs `refs/plan-claims/*` on origin, 6 h TTL). Owner id = `<hostname>/<branch>`.
  Before dispatching a lane: `claim file:<plan file> app:<each app its Files: touch>` (all or
  nothing) — REFUSED → skip that lane, take another; `renew` your claims at every loop fire;
  `release` them right after the wave's merge — NEVER at fold time (D-CLAIMS-MERGE, 10/10/2026 : 7 tâches reconstruites sur l'autre PC parce que les coches ne vivaient que sur la branche non mergée). `plan_claims.py list` at every refill. Sessions not
  using claims (older runs): a plan file touched by an open PR or a live `dev-*` branch
  (`git diff --name-only origin/main...origin/<branch>`) belongs to them → drop it from the pool,
  and drop any lane whose `Files:` or app migrations overlap that diff (file-level, not app-level).
  On a migration collision at merge time (same app, same number from the other session), add a
  merge migration (`makemigrations --merge`), never renumber a migration already on `main`.
- **Each task keeps its SOURCE file's rules**, exactly as its own command would apply them: domain
  ownership contracts + INTERDIT lists (outside → `[BLOCKED: hors périmètre …]`), WEB_PLAN /
  WEB_ERROR_PLAN tasks touch ONLY `apps/web/**`, bookkeeping per file (PLAN/PLAN2/ERROR_PLAN →
  CODEMAP §10 + `codemap_fingerprint.py --write` in the same commit; every other file → tick + DONE
  LOG in-file). One branch `dev-all`; a wave's merge may mix files (an `apps/web` change auto-deploys
  the site via Cloudflare — never `wrangler`).
- **Report at every merge** per file: tasks shipped + remaining open, plus `PLAN_STATUS: EMPTY|MORE`
  for ERROR_PLAN. Stop when no pooled file holds a buildable `[ ]`.

### "loop work on all plans" (`/loop work on all plans`)
**"loop work on the plan"** over the pool: each fire continues the one pipeline (re-glob, refill
free lanes, merge each wave the instant its CI is green, build the next wave during CI). The fire that
finds nothing buildable in ANY pooled file does the last merge or reports all plans drained.

### "add to plan:" followed by tasks (one per line or separated by ;)
Append them as `[ ]` lines to `docs/PLAN.md`'s BUILD QUEUE, then refresh §10 "Plan status" of
`docs/CODEMAP.md` and re-run `python scripts/codemap_fingerprint.py --write` in the same commit
(adding a task moves the plan fingerprint, so `stage-names` fails otherwise), then commit on `dev`
and self-merge to `main`. Confirm in one line.

### "work on error plan"
Identical to **"work on the plan"** / **"How a plan run works"** in every respect — EXCEPT it drains
`docs/ERROR_PLAN.md` (the bug/error backlog); plan lanes with `python scripts/plan_lanes.py
docs/ERROR_PLAN.md`. Same pool of up to 8, same per-task review + local test + fold, same single
sync-safe self-merge (no deploy — Deploys rule), same stop conditions, same verify-not-already-built. Anything typed
after is extra detail.
- `docs/ERROR_PLAN.md` IS in the plan-fingerprint surface: ticking/adding/removing an `ERR*` task
  means refresh §10 of `docs/CODEMAP.md` + re-run `codemap_fingerprint.py --write` in the same commit.
- **Headless status.** At the end (or when asked) print exactly `PLAN_STATUS: EMPTY` if no unchecked
  `[ ]` task remains in `docs/ERROR_PLAN.md`, else `PLAN_STATUS: MORE`.
- Report once, in plain language, including the lane plan.

### "work on the web plan"
Identical to **"How a plan run works"**, with three differences: it drains `docs/WEB_PLAN.md`, it
edits ONLY `apps/web/**` and the `docs/WEB_PLAN*` files (NEVER touch anything outside `apps/web`),
and the single merge **auto-deploys the website via Cloudflare — never run a deploy command or
`wrangler`**. Plan lanes with `python scripts/plan_lanes.py docs/WEB_PLAN.md`. Same pool of up to 8,
same per-task review + local build/test + fold, same single sync-safe self-merge. Anything typed
after is extra detail.
- Active file: `docs/WEB_PLAN.md` (no WEB_PLAN2.md, no lock). It is NOT in the plan-fingerprint
  surface.
- Pre-approved: anything website-safe a task plainly needs. Stop-and-ask (skip that ONE task, leave
  it `[ ]` with a one-line note, continue): a new external dependency, an auth or cost change, a new
  Cloudflare secret, a deleted state file, brand-new architecture, anything touching the form's
  lead-data flow, or anything outside `apps/web`.
- Report once, with the lane plan and the exact preview URLs / live changes Reda can click.

### "add to web plan:" followed by tasks (one per line or separated by ;)
Append them as `[ ]` lines to `docs/WEB_PLAN.md`'s BUILD QUEUE (there is no WEB_PLAN2.md), then commit
on `dev` and self-merge to `main`. Confirm in one line which file you appended to.

### "setup nightly QA" (founder, 2026-09-28)
Configures THE MACHINE WHERE IT IS TYPED as a nightly QA box — nothing else: no plan drain, no
merge, no deploy. Run `powershell -File scripts/setup-nightly-qa.ps1` (built by QAH11; until it
exists, do the same steps by hand from `docs/nightly-qa.md` and say so): prerequisites check
(Docker Desktop, Node, git, Claude Code logged in — a missing one is reported with the action to
take, never installed silently), repo on `main` and pulled, `.env` from `.env.example` if missing,
`docker compose up -d --build`, `seed_demo` if the demo company is empty, a reminder to approve
Playwright MCP + Chrome DevTools MCP in `/mcp`, then the Windows scheduled task `TAQINOR nightly QA`
— daily at **23:00 local time (Africa/Casablanca)** by default. `setup nightly QA at 08:00` passes
`-Time 08:00` (NOT recommended: the pass shares the Claude usage window, CPU/RAM and the test-DB
single-writer lock with Reda's daytime sessions); `setup nightly QA with error-autopilot` adds
`-WithErrorAutopilot` (registers the noon error-autopilot on this machine too). Each night the task
pulls `main`, brings the stack up, reads the kill switch `docs/qa-explorer.config.yml` FIRST, runs
the `qa-explorer` skill headless (`claude -p`, Claude subscription — no API key), logs to
`logs/nightly-qa/`, and lets the skill file its `ERR-QAH-*` findings in `docs/ERROR_PLAN.md`
(docs-only self-merge, like error-autopilot). Idempotent: re-typing it updates the task, never
duplicates it. It never touches the GitHub nightly crons (`release-verify` 03:00 UTC and `mutation`
03:30 UTC run on GitHub runners, not on any of Reda's machines). Report in five lines: what was
verified, what was created, what is still manual.

### "clean the plans"
Structural plan-file housekeeping (founder rewrite 2026-08-04). This command **NEVER builds, edits,
or implements any task** and makes **no code changes** of any kind. For **PENDING work** the old
guarantees still hold absolutely: it **never rewords a pending task, its ID, or its gating tag**,
**never reorders pending tasks**, **never moves a pending task between queues**, **never decides
priorities**. What changed: it now **restructures** the active files — done tasks leave **with their
emptied menus**, stale scaffolding is condensed out, and the archive is a **condensed story**, not a
verbatim ledger.
- **Scope.** ALL active plan files: `docs/PLAN.md`, `docs/PLAN2.md`, `docs/WEB_PLAN.md`,
  `docs/ERROR_PLAN.md`, `docs/WEB_ERROR_PLAN.md`, `docs/new_tasks_plan.md`,
  `docs/FRONTEND_GAP_PLAN.md`, every `docs/plans/PLAN_*.md` domain file, and any other
  `docs/PLAN*.md` (not `PLAN_HOWTO.md`).
- **What counts as DONE.** Only explicitly checked complete — `[x]` or an equivalent explicit
  "done/shipped" mark. Anything `[ ]`, `[BLOCKED…]`, `[SKIP]`, gated, or ambiguous is NOT done and
  stays, byte-identical. **When in doubt, treat as NOT done and leave it.**
- **Archive condensed into ONE file: `docs/done_task.md`** (create if missing). Done tasks are
  REMOVED from the active file and SUMMARIZED there — per source file, per group/menu: the group
  title, a 1-3 line story (what shipped, when, PR # when noted), then **one short line per task ID**
  (ID + a clause saying what it was) for small/heterogeneous groups — large homogeneous groups
  compress to **explicit ID ranges** (e.g. `FG1–FG106 — module feature-gap audit, all shipped`) with
  a theme summary. Long bodies, acceptance criteria, and evidence paragraphs are
  dropped — `git` history keeps every verbatim word; `done_task.md` keeps just enough to understand
  the story and MUST stay small (target well under ~1,000 lines total; tighten summaries rather than
  grow it). In-file **DONE LOG entries** fold in the same condensed way (keep one empty `## DONE LOG`
  header per active file so future runs can append). The legacy verbatim `docs/DONE.md` is folded in
  condensed too, then **deleted** — its full text stays in git history.
- **Clean the menus.** A group/menu header whose tasks are ALL archived is removed with them (its
  story lives in `done_task.md`). Prose/preamble that refers ONLY to archived work condenses out.
  KEEP: every header that still owns at least one pending task; HOW TO RUN / STANDING RULES /
  ALREADY LIVE / NE PAS FAIRE / GATED sections and every rule, constraint, or note a future run
  needs; all pending tasks in their original order. When unsure whether prose is still load-bearing,
  keep it.
- **Wave-gate ledger (the machinery must never notice the archive).** `docs/done_task.md` opens
  with a machine-readable `plan-progress-ledger` block (`PREFIX=N` lines) counting the archived
  `[x]` tasks per id-prefix from the files `scripts/plan_progress.py` scans; `plan_progress.py`
  folds it back into the default surface, so archiving NEVER lowers a group's `BUILD_ORDER.yml`
  completion (an absent prefix would read 0.0% and re-gate every downstream wave). Every clean run
  recomputes the ledger by diffing the pre-clean files (git HEAD) with
  `plan_progress.count_file` and MUST prove per-prefix done/total/pct equivalence before landing.
- **Model routing (per the model-selection rules).** The ORCHESTRATOR (session model) rewrites
  nothing by hand at scale: it dispatches **one subagent per plan file** (file-disjoint, parallel,
  `sonnet` — condensation is synthesis work; `haiku` only for pure counting/inventory scouting),
  then itself does the judgment: adversarial review of each cleaned file, reconciliation, fingerprint,
  the single merge. Subagents never inherit the session model.
- **Reconcile — mechanical, never guessed.** Before dispatch, snapshot every pending-task line
  (`[ ]`/`[BLOCKED…]`/gated) per file. After: (a) the pending-line set per file is **byte-identical**
  to the snapshot; (b) zero `[x]` tasks remain in active files; (c) every archived task ID is
  covered in `docs/done_task.md` — individually or by an explicit ID range. Any mismatch → STOP and
  report — do not guess.
- **Fingerprint.** `docs/PLAN.md` / `docs/PLAN2.md` / `docs/ERROR_PLAN.md` are in the
  plan-fingerprint surface: refresh §10 "Plan status" of `docs/CODEMAP.md` (paste
  `python scripts/codemap_fingerprint.py --print-plan-status` — `PYTHONIOENCODING=utf-8` on Windows)
  and re-run `python scripts/codemap_fingerprint.py --write` **in the same commit**, then confirm
  `--check` and `python scripts/check_stages.py` green. (`WEB_PLAN.md`, `new_tasks_plan.md`, and the
  `docs/plans/*` domain files are NOT in the surface.)
- **Land it.** Commit on `dev`, get the required CI checks green (docs-only → only the fast gates
  run), then **one sync-safe self-merge to `main`** (merge commit, never squash). If CI is red, do
  not merge — report and stop. No deploy (docs-only; Reda deploys).
- **Report** in plain language: per file, how many done tasks were archived and how many pending
  remain; the size of `done_task.md`; confirm no pending task was reworded, reordered,
  re-prioritized, or built.
