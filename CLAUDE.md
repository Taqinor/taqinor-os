# CLAUDE.md — TAQINOR OS

The rules below come from the founder and are enforced. They override default
assistant behavior. When a rule references a system that does not exist in this
repo yet, the rule still applies to any future integration.

## Non-negotiable rules

1. **Odoo — JSON-2 API only.** All writes to Odoo go through its JSON-2 API. Never
   write to the Odoo database with SQL, under any circumstances. (No Odoo
   integration exists in this repo today; the rule binds any future one.)

2. **Pipeline stage names come from `STAGES.py` — never hardcoded.** Import the 6
   canonical keys (NEW, CONTACTED, QUOTE_SENT, FOLLOW_UP, SIGNED, COLD; French UI
   labels in the same file) from `STAGES.py` at the repo root in backend, frontend
   build constants, scripts, and tests — never a hardcoded stage list. CI
   (`scripts/check_stages.py`) fails on divergence. Do NOT invent or rename stages;
   ask the founder. FUTURE INTENT: the funnel stage is NOT wired to any table yet —
   it will live on a new CRM `Lead`/`Opportunity` model built in a future session
   with the new quote engine; build nothing for it now. It is a separate, permanent
   layer from the quote/invoice *document* statuses (rule #4) — the two never merge.

3. **Meta Ads CLI — campaigns are born paused.** Any campaign creation through the
   Meta Ads CLI must always carry `--status PAUSED`. Never create an active campaign
   programmatically. (No Meta Ads code exists in this repo today.)

4. **`/proposal` is the only path for client-facing quote PDFs.** The vendored
   premium engine at `apps/ventes/quote_engine/` renders them, exposed at `/proposal`
   (`GET /api/django/ventes/devis/<id>/proposal/`); `generer-pdf` + the Celery task
   route through it (toggle `USE_PREMIUM_QUOTE_ENGINE`, default on). Do not add or
   keep any alternative client quote-PDF path; the legacy ventes WeasyPrint quote PDF
   exists ONLY as the off-switch fallback — never extend it. `generate_devis_premium.py`
   may be edited for fixes. The engine only RENDERS — it never changes statuses: the
   Devis (`brouillon`/`envoye`/`accepte`/`refuse`/`expire`) and downstream
   BonCommande/Facture chains are preserved 1:1, a separate permanent layer from the
   STAGES.py funnel (rule #2). Invoices (factures) keep their own separate legacy PDF —
   only the QUOTE PDF changed. See `docs/quote-engine-swap-map.md`.

5. **Scraper policy.** Scrapers must never run from personal accounts. Any scraping
   with Terms-of-Service risk requires BOTH: (a) a risk file committed under
   `tos_risk/` describing target, risk, and mitigation, and (b) explicit manual
   approval from the founder before the first run.

## Repo facts

- Backend: Django at `backend/django_core` (apps: authentication, stock, crm, ventes,
  reporting, parametres, roles, contact) + FastAPI AI service at `backend/fastapi_ia`
  (OCR via Zhipu AI, natural-language SQL agent via LangChain). Frontend: React/Vite
  at `frontend`. Run backend tests locally via the canonical harness
  `powershell -File scripts/test-backend.ps1 [-Modules "apps authentication core"]`
  (docker `--keepdb --parallel`, single-writer guard so parallel lanes never
  corrupt the shared `test_erp_db`; see WOW9). Full stack:
  `docker compose up` (nginx :80, Postgres+pgvector, Redis, MinIO, Celery, Django,
  FastAPI, frontend) — copy `.env.example` to `.env` first.
- **Multi-tenant.** All business data is scoped by `authentication.Company`. New
  models need a `company` FK; new viewsets must filter querysets by
  `request.user.company` and force-assign `company` in `perform_create` — never
  accept it from the request body.
- **Cross-app boundary — go through `services.py`/`selectors.py`.** Between
  business-core domain apps (`apps/{crm,ventes,stock,installations,sav}`), all
  cross-app READS/WRITES route through the TARGET app's `selectors.py` (reads) or
  `services.py` (writes/orchestration) — or string-FK references — never by importing
  its `models`/`views`. Add a thin function to the target's selector/service and call
  it (keep lazy/function-local imports where they avoid cycles). Same-app imports and
  foundation-app imports (roles, records, authentication, core, customfields,
  parametres, reporting, etc.) are exempt. **CI-enforced (M3):**
  `backend/django_core/.importlinter` + the `lint-imports` step (in `backend-lint`)
  fail on regression — the five core domain *models* stay mutually decoupled (string
  FKs only) and `core` stays a base foundation layer. **Domain events (M6):**
  `core/events.py` is a small synchronous Django-signal bus (depends on nothing); apps
  react to another app's state change by subscribing in their `apps.py` `ready()`
  (e.g. `ventes` emits `devis_accepted`, `crm` subscribes in `apps/crm/receivers.py`
  to advance the lead stage).
- **Deploys — Claude STOPS AT THE MERGE (règle fondateur 2026-09-08, supersedes the 02/09 « Claude fait
  TOUT » rule and every older wording).** EXCEPTION (règle fondateur 2026-12-06): the calepinage L5 campaign session deploys its own lots right after their merge (`scripts/deploy-prod.ps1`, up-to-date script from `origin/main`, one deploy per lot, then a short READ-ONLY check of the real ERP) — see `docs/claude-memory/deploy-manuel-1711.md`; every other session still stops at the merge. Reda, 08/09: « stop deploying yourself, it takes you ages to
  deploy while when I deploy locally it only takes me 2 min ». After a merge to `main`, Claude runs NO
  deploy and NO server wait/verification loop: it says « mergé — à déployer par toi :
  `scripts/deploy-prod.ps1`, ~2 min » and moves on. Only on Reda's explicit request does Claude
  run `scripts/deploy-prod.ps1` or verify the server. Facts that stay true: the public site (`apps/web`)
  auto-deploys via **Cloudflare Workers Builds** on every merge to `main` (NEVER ask for a Cloudflare API
  token, NEVER run `wrangler deploy`; Worker secrets are dashboard-only); for the ERP (Django + React on
  Hetzner, `api.taqinor.ma`), `/opt/autodeploy/auto-deploy.sh` LIVES ON THE SERVER but **no longer fires by itself:
  the ERP deploys ONLY when Reda launches it (règle fondateur 2026-11-17, supersedes « never disable it »)**.
  Reda, 17/11 : « stop the automatic deploy and only let me do it manually » — measured that day: 10 automatic
  deploys in one working day, each restarting the containers for 3 to 9 minutes. The systemd timer
  `taqinor-autodeploy.timer` is DISABLED on the server (`systemctl disable --now`); the service stays, and
  `scripts/deploy-prod.ps1` still starts it (`systemctl start taqinor-autodeploy.service`). NEVER re-enable the
  timer (nor run `installer-serveur.sh` / step 9 of `docs/production.md`, which enable it) unless Reda asks; a
  merge to `main` is therefore NOT live until he deploys — say so in every report. Known traps (for when Reda asks for a check): the
  « HEALTHCHECK ECHEC — rollback automatique » can be a FALSE rollback, and two
  simultaneous deploys collide (« container name already in use » on celery_worker) — so
  never launch deploy-prod.ps1 while auto-deploy is still running. Diagnose first without
  touching anything: `curl` root=200 / api=401, `docker ps` (12 containers), `git log -1`
  in `/opt/taqinor-os`, `showmigrations` — the dangerous state is « new code deployed,
  migrations not applied »; never interrupt a running `manage.py migrate`.
- Backend production URL: `https://api.taqinor.ma` (canonical); the old
  `https://178-105-192-116.sslip.io` still answers (same server/Caddy).
  `taqinor-web.taqinor.workers.dev` 301-redirects to `https://taqinor.ma` (wrapper in
  `apps/web/worker/`, installed by the `workersDevRedirect` hook in
  `apps/web/astro.config.mjs`).
- **Key-gated features** (work only with API keys in `.env`): OCR (`ZHIPU_API_KEY`),
  chatbot/SQL agent (`GROQ_API_KEY` or alternative), outbound email/contact-form delivery
  (`SENDGRID_API_KEY`; console backend locally).
- **Public contact form is PARKED (off by default).** The `apps/contact` endpoint
  (`/api/django/contact/`) returns 404 and sends no email when off; landing CTAs route to
  `/login`. Code intact behind two flags. Re-enable: set `CONTACT_FORM_ENABLED=1` +
  `VITE_CONTACT_FORM_ENABLED=1` in `.env`, then `docker compose up -d --build` (the
  frontend flag is a build-time arg → rebuild required). Park again: both back to `0` +
  rebuild.
- **Quote generator.** `/ventes/devis/nouveau` is the creation screen (Sami's modal is
  edit-only), a faithful port of RedaSolar/devis-simulator with three market modes:
  Résidentiel (simulator behaviour), Industriel/Commercial (autoconsommation étude: taux
  d'autoconsommation/couverture, économies, payback → `Devis.etude_params`), Agricole
  (pompage: pump CV/type/alim/HMT/débit, array ≈1.4× pump kW, matched VFD/coffret, no
  battery/inverter). The screen is 100 % TTC and must NEVER snap/reject typed numbers
  (form `noValidate`, all inputs `step="any"` — guarded by a test). Solar math + auto-fill
  live in `frontend/src/features/ventes/solar.js`; keep its classification keywords aligned
  with `quote_engine/builder.py` (réseau/injection, hybride, batterie, panneau) — the PDF
  option split depends on line designations.
- **Quote PDFs.** The one vendored engine
  (`apps/ventes/quote_engine/generate_devis_premium.py`) renders all formats, selected via
  the list's PDF dialog → `generer-pdf` body / `/proposal` query params (whitelist in
  `clean_pdf_options`): premium 'full' = 3 pages — 4 for a residential quote whose profitability block needs its own page (about 9+ lines, RPDF23 ; D-AMOT-8, 26/11/2026 : the PDF dialog promises no page count) — (commercial: 3, étude intégrée, `include_etude` no effect —
  CIQ332; industriel: 4, étude intégrée, `include_etude` no effect — D-QJR5-12, CIQ340; agricole: the dedicated
  3-page document of `quote_engine/agricole/`, `include_etude`/`include_calepinage` no effect — D-AGR-2, AGR312;
  +1 page only for an EXPLICIT `include_note_calcul` — FDA design note, AGR319), residential +`include_etude` = 4
  (degrades to 3 without étude data), 'onepage' = 1 (adaptive density, never overflows); residential premium
  +1 page only for an EXPLICIT `include_calepinage` (planche; `devis_final`/`show_monthly`/langue
  never add a page — QJR666). The technical annex (an EXPLICIT `include_annexe_technique`, +1 page) exists only in the documents the older engine renders — a residential quote with `include_etude` (or one the redesigned renderer refused) — never the redesigned 3-page residential document, commercial, industrial, agricole or one-page; on a two-option quote sent after `COUPURE_SCHEMA_ELECTRIQUE` whose two electrical designs were both stored at the send (D-ACAL-158), the annex is ONE PAGE PER OPTION (one more page — D-ACAL-166, 26/11/2026) ; every quote sent before, and every one-option quote, keeps its single annex page. PDFs show
  per-line P.U./Total HT with a visible Sous-total HT → Remise → Total HT → TVA → Total TTC
  chain, a system summary (kWc/production/économie/prix-kWc, or pompe/débit/HMT), and product
  sheets from `Produit.marque/description/garantie`. Page counts enforced in
  `apps/ventes/tests/test_quote_engine.py`. `Produit.prix_achat` powers a GENERATOR-ONLY
  margin indicator — it must NEVER appear in any PDF or client-facing output.
- **CRM leads.** Full solar records (contact incl. WhatsApp/GPS; pipeline incl.
  owner/canal/priorité/tags/relance/type_installation/motif_perte; energy profile incl.
  bills + `ete_differente` + 82-21 flag; roof & site; light survey) with an Odoo-style
  chatter (`crm.LeadActivity`: automatic old→new field logs + manual notes via
  `historique`/`noter`; acting user + company always server-side). Lead-primary quoting: a
  Devis can carry `lead` + `client`; client resolved server-side from the lead
  (`apps/crm/services.resolve_client_for_lead` — reuse link, else company-scoped email match,
  else create; never duplicates).
- **Reference numbering.** NEVER count()+1 (it collided in production — deleted quotes shrink
  the count). Use `apps/ventes/utils/references.py` (highest-used+1 per company+month,
  savepoint + retry on races).
- **Catalogue seeding.** `manage.py seed_catalogue` (idempotent, additive-only; never touches
  existing prices/quantities) seeds the simulator catalogue + Pompage items and re-applies
  product sheets (marque/description/garantie only). 16 VEICHI variateurs carry the founder's
  REAL prices (public TTC + revendeur buy in `prix_achat`); 6 estimated coffret placeholders
  are ARCHIVED by the seeder (founder-authorized, never deleted). 11 OSP 30-series pumps ship
  with manufacturer curves (`Produit.courbe_pompe` debit→HMT + `pompe_kw`, `tension_v`) and
  DELIBERATELY EMPTY prices — excluded from auto-fill, greyed "prix à renseigner" until the
  founder prices them. Small-pump prices are market estimates flagged "à confirmer" (buy
  prices 0).
- **Pompage sizing.** HMT + débit souhaité (m³/h) select the smallest curve pump that delivers
  enough at that HMT (`solar.js debitAtHmt`); matched VEICHI variateur (smallest kW ≥ pump kW,
  tension 220/380 assortie) + one AFFICHEUR SI22 by default. m³/jour = débit@HMT × heures
  (editable, default 7 h), computed ONCE at creation, stored in `etude_params`, rendered
  identically on screen and the one-page PDF. Never print a COMPUTED m³/jour for curve-less pumps
  (omit the card) — D-AMOT-7 (founder, 08/10/2026): when the client DECLARED the flow, the card stays
  and reads « estimation · débit déclaré par vous » (nightly rule `DOC_POMPAGE_M3_SANS_COURBE` flags
  any printed m³/jour with neither a curve pump nor a declared flow). Pompage compositions contain NO
  inverter and NO battery; auto-fill never quotes a price-less product (all guarded by tests).
- **Shared Claude memory.** Durable facts (founder decisions, standing approvals, open incidents)
  live in `docs/claude-memory/` so every machine and Claude account gets them after `git pull`;
  update them there by PR, never with secrets. Index:
  @docs/claude-memory/MEMORY.md

## Workflow

These rules govern HOW work gets done and landed.

- **Fewest steps.** Default to the fewest steps that do exactly what was asked. Never add
  ceremony; never do extra or adjacent work (don't resolve unrelated gated items, restructure
  neighboring files, or create files nobody asked for).
- **Touch only the named files.** Asked to change two files → change exactly those two. Never
  create alternate or fallback files.
- **Several commands in one request** are all handled in the one run and land in the one merge
  to `main` — never split across merges or sessions.

### Plan commands — the procedure lives in the `plan-run` skill

The full run model and every plan command moved out of this file on 2026-12-23 (they were two
thirds of it and were loaded by every session, plan run or not). They are unchanged and still
binding. **Before acting on any of the commands below, invoke the `plan-run` skill (or read
`.claude/skills/plan-run/SKILL.md`) and follow the file it names — never run one from memory.**

- « work on the plan », « work on the plan <domain> », « work on all plans », « work on error plan »,
  « work on the web plan », and their « loop … » forms → `.claude/skills/plan-run/run.md` (the run
  model: steps 1 to 5, step 3-bis « acceptation en direct », WOW23 waves, autonomy and stop
  conditions, CODEMAP upkeep, report, retro) then the command's section in `commandes.md`.
- « add to plan: », « add to web plan: », « clean the plans », « setup nightly QA » →
  `.claude/skills/plan-run/commandes.md` only.

What stays true in every session, plan run or not: a plan run lands as ONE merge at the end and
Claude stops at the merge (Deploys rule); an `@acceptation` task is played by the orchestrator
itself, never by a lane; plan sessions share work through claims (`scripts/plan_claims.py`); the
merge goes through the merge queue, never a force-push.

**Model selection (per task/role) — auto-pick the cheapest model that fits; NEVER let subagents
inherit the session model (founder rule).** This applies to plan-build runs AND research/audit/any
multi-agent workflow (an all-Fable audit once burned ~4× the tokens it needed). The ORCHESTRATOR
(main loop) keeps the session model (Opus for a plan run, never downgraded — that is where the
costly judgment lives: lane planning, adversarial review, real-vs-environmental triage, revert/keep
calls, migration-chain orchestration, the combined test, CODEMAP/fingerprint/DONE-LOG bookkeeping,
the merge gate). Every SUBAGENT is dispatched via `Agent` `model:` / `Workflow` `agent()`
`opts.model` on the cheapest tier that fits:
  - **haiku** — scouting/mechanical: greps, file reads, web search/WebFetch, verify-and-skip, DC
    single-source wiring, small additive CRUD, trivial-or-no migration. Zero frontier reasoning.
  - **sonnet** (DEFAULT) — standard feature lanes (models+migrations+viewsets+tests, cross-app
    reads via `selectors.py`, moderate logic) and standard research synthesis / per-domain audit
    lanes. The bulk of the work.
  - **opus** — high-risk lanes ONLY (the quote engine RULE #4, `core` under import-linter
    contracts, auth/permissions/security, destructive migrations, brand-new cross-app ARCH/event
    flows) AND judgment work (adversarial verification, cross-domain dedupe, completeness
    synthesis, the merge/report gate). Escalate any lane a cheaper agent returns
    `[BLOCKED]`/uncertain one tier up.
  - **fable** — the 1-3 passes per run where frontier reasoning materially changes the outcome.
    **AUTO-AUTHORIZED (2026-07-10, founder) when a pass is objectively WORTH IT — no longer only
    on request.** Worth it means one of exactly these (each backed by a real catch in this repo's
    history: the QW7 live data-corruption bug, two ARC security catches, the VX false-premise
    fixes were ALL single Fable critic passes): (a) ONE final adversarial/completeness critic
    over a large or high-risk batch BEFORE its single merge (≥~40 folded tasks, or any batch
    touching rule-#4/auth/architecture); (b) adjudicating a contradiction two Opus passes could
    not resolve, or a lane that failed twice at the opus tier; (c) ONE decisive synthesis whose
    verdict shapes many downstream tasks. HARD LIMITS: cap 1-3 Fable calls per run; NEVER for
    build lanes, scouts, or verifier fleets; each Fable call gets a one-line DONE-LOG note
    (what it was for + what it caught) so the founder sees whether it earned its cost. Fable is
    the MOST capable AND MOST EXPENSIVE model (Fable 5.2, read 26/11/2026 in the claude-api skill:
    $8/$40 per 1M — 2× Opus 5.5 on new tokens and output, the SAME price as Opus for re-reading
    cached context, $0.20 per 1M; current prices always come from that skill, never from this
    line); a scalpel, not the house model. Measured on the calepinage L5 (619 agents): the same
    lane work costs ×1.4 on Fable instead of Opus, ×3 instead of Sonnet. A small batch (<~40 routine tasks, no high-risk surface) does NOT get
    a Fable pass — Opus review is enough there.
  The orchestrator still adversarially reviews + locally tests EVERY lane regardless of which model
  built it, so a cheaper builder never lowers the merge bar. Config (`.claude/settings.json`):
  `"model": "opus"` runs the orchestrator on Opus. **`CLAUDE_CODE_SUBAGENT_MODEL` stays UNSET
  (removed 2026-08-24; re-read against the official model-config docs 2026-12-23):** it is now only
  the DEFAULT for a subagent given no model another way — a per-call `model:` or an agent's
  frontmatter `model` takes precedence over it (only `CLAUDE_CODE_SUBAGENT_MODEL_FORCE` overrides
  them; never set that one). It protects nothing the tags do not. The real protections against inheritance are: (a) NEVER dispatch an
  untagged subagent (this rule), (b) read each lane's `model=` off `plan_lanes.py`, (c) in a
  `/model fable` session EVERY subagent call carries an explicit `model:` — inheritance at $10/$50
  is the 2026-07-04 ~4× incident. **Effort is the second dial (official levels low→max):** set it
  per role — `low` for haiku scouts, `medium` for routine sonnet lanes (official: Sonnet 5 at
  medium ≈ Sonnet 4.6 at high), `high` for opus judgment/verifiers and Fable passes. NEVER switch
  `/model` MID-session: the model is a prompt-cache key — one switch re-bills the whole
  transcript uncached (changing `/effort` keeps the cache on Fable 5.1+, Opus 5.5+ and Sonnet 5.5+,
  official prompt-caching docs read 2026-12-23); run a Fable critique as a fresh subagent/session instead (also the
  documented higher-quality pattern). For a deliberate Fable deep-dive, `/model fable`
  at session start. **AUTOMATIC ROUTING (2026-07-10): `python scripts/plan_lanes.py <planfile>`
  prints the model tier per task AND per lane** (a lane's model = its highest-risk task; an explicit
  `@model:haiku|sonnet|opus` tag on a task line overrides the classifier) — a plan run reads each
  lane's `model=` off the lane plan and passes it to the Agent call; no judgment call needed for
  the routine tiers. Sur une tâche d'audit v3 le tag `@model` est OBLIGATOIRE (ses clauses
  calculées contiennent les mots-clés du classifieur et le feraient basculer — mesuré : ACHT22
  sonnet → opus). `fable` is deliberately not routable — it stays a session-level scalpel.
  **EVERY-PROMPT RULE (2026-07-10, founder): this routing applies to ALL of Reda's prompts, not
  only plan runs.** On ANY substantive request — bug fix, audit, research, a facture, an
  investigation — the session model acts as the ORCHESTRATOR ONLY: it thinks, decomposes, reviews
  and reports, and DELEGATES the heavy mechanical volume (bulk edits, sweeps, log-reading, broad
  greps, transcript/file mining, standard build work) to subagents tagged per the tiers above
  (haiku scout / sonnet worker / opus judgment). Answer directly WITHOUT delegation only when the
  work is genuinely small (a question, a one-file fix, pure judgment) — spawning an agent for a
  two-minute task wastes more than it saves. The session model itself is never downgraded; the
  savings come from where the VOLUME runs, and the orchestrator's adversarial review keeps the
  quality bar identical regardless of which tier produced the work.

**Fleet quality & economics (founder-adopted 2026-08-24; each rule audit-verified against
official docs).**
- **Size by independent surfaces, never by emphasis.** A fact-check = 1 agent. A breadth audit =
  one lane per genuinely independent surface (378 numbers over 9 surfaces = ~9-12 lanes — never
  161 agents at 2,3 numbers each). Go past ~10 lanes only when the material genuinely exceeds one
  context window. When Reda escalates (« best in EVERY aspect »), answer with a DEEPER pass per
  lane (more rounds, higher effort, adversarial re-reads) — never more lanes.
- **Grounding block — include VERBATIM in every dispatched agent/lane prompt:** « Before reporting
  progress, audit each claim against a tool result from this session. Only report work you can
  point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say
  so with the output. » Every done-claim cites its commit SHA + the gate command it ran; the
  orchestrator then SPOT-checks git state instead of sweeping every lane.
- **Reviewer calibration.** Critics/verifiers flag ONLY correctness or spec (plan-task-text)
  findings; style, defensive hardening and hypothetical cases are reported separately as OPTIONAL.
  EXCEPTION: checked-facts / zero-invented-number findings are ALWAYS correctness, never optional.
  TRIAGE findings (classify → decide) before dispatching any corrector — never « fix all N »
  blindly (the 47-findings-all-fixed episode and PR #547's over-broad guard both came from that).
- **Read-only fleets never get worktrees.** Audit/verifier fleets run as same-directory fan-outs
  (Workflow): the prompt cache is scoped per directory, so homogeneous siblings read the first
  agent's cached prefix at ~10% of the input rate; worktrees are ONLY for lanes that edit files.
  Structure big audits as ONE workflow (on a stop in the same session, completed agents replay
  from cache). Resume a subagent only to DEEPEN its own lane; adversarial round-2 is always a
  FRESH agent (fresh context is the point).
- **Lean agents for every fleet, plan runs included (founder, 2026-12-04; measured).** A lane that builds or fixes is
  dispatched as `lane-legere`, a live replay on the review stack as `relecteur-leger`, a reviewer / verifier / CI-log
  scout / final critic as `verificateur-leger` (`.claude/agents/`) — never `general-purpose` for these roles. They start
  without this file (16k tokens instead of 101k) and cap their own context. Measured on the calepinage L5: $1.95 per
  agent instead of ~$6.44, 0% of agent cost above 200k of context (71% before). Still explicit `model:` + effort on
  every call, the grounding block verbatim, at most ~5 tasks per lane, the common brief in a FILE the lane reads, and
  ONE worktree agent per message. The orchestrator is now the heavy part (a third of a week-long session): a new lot =
  a new session opened on a short handoff file. Rules: `.claude/skills/go-deep/L4.md` « Token economy »; measure at each
  merge with `.claude/skills/go-deep/outils/cout_session.py`; details: `docs/claude-memory/agents-legers-economie-tokens.md`.
- **Scripts before tokens (25/12/2026; measured: 27 to 42 % of the cost went to tests, guards and waiting).** A slow script beats a
  waiting agent: `scripts/controle_branche.py` (judges a branch), `assembler_branches.py`, `suivre_rapports.py`,
  `sonde.py --local` (draws). **CI first, always:** push and open the PR before any local control; the control runs in
  parallel, stops itself at 15 minutes, and is never a condition to push, assemble or merge. Details: `docs/claude-memory/economie-tokens-scripts-2512.md`.
- `ENABLE_PROMPT_CACHING_1H=1` stays set in `.claude/settings.json` env: on usage credits the
  prompt-cache TTL silently drops 1 h → 5 min (official) — exactly the overnight/credit-cap
  windows where long runs live.

**Go-deep levels.** « go deep » / « go very deep » / « go extremely deep » (or « go L1 » … « go L3 ») map to
calibrated investigation depths; « go L4 » / « go L5 » to the ship-grade loop and the multi-session campaign —
full doctrine in the **`go-deep` skill** (`.claude/skills/go-deep/`), injected by the prompt hook on those
phrases. On any substantive audit/investigation request WITHOUT an explicit level, auto-pick L1-L3 per that
skill's criteria and announce the choice in one line; L4 / L5 run only when Reda names them (Reda's named level
always overrides).

**Token discipline — read the MAP before grepping the territory (founder rule).** `docs/CODEMAP.md`
is the curated, always-current map (§3 repository map + §4 app-by-app: every app's
models/endpoints/routes) — a "read-once" index so an agent spends a few thousand tokens reading ONE
map instead of grepping hundreds of files (the biggest free token lever after model selection). On
any task that needs to LOCATE code: (1) consult CODEMAP §3/§4 FIRST for the owning app + file; (2)
jump there with a TARGETED `Grep`/`Glob` or a line-ranged `Read` — never a repo-wide grep or a
blanket whole-file read; (3) delegate broad exploration / log-reading / verbose output to a subagent
that returns a SHORT CONCLUSION (only its summary enters the orchestrator's context). Keep CODEMAP
LEAN (§4 is an index, not a knowledge dump). Optional accelerator: the **Serena code-index MCP**
(`.mcp.json`) gives symbol-level `find_symbol`/`find_referencing_symbols` retrieval — approve it in
`/mcp` when you want it; everything above degrades gracefully to CODEMAP + targeted Grep without it.
No tool grants free cross-session memory: every session starts fresh, so savings always come from
loading LESS.

**Safety model — never bypass.** The four required checks (backend-lint, backend-tests with MinIO,
frontend-lint, stage-names) gate the single merge with 0 approvals, and `main` stays revertable via
`git revert`. Keep branch protection exactly as configured — do not loosen, bypass, or add approvals.
