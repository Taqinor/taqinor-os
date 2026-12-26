# Pilot lot « same work, fewer tokens » — rules A to D (23/12/2026)

One lot of at least 40 tasks runs under these four rules; its cost and its quality are read at the
merge and compared with the baseline below. Source: the audit of the calepinage campaign's cost
(18 cloud sessions measured). The rules are enforced by machinery, not by this page:
`scripts/garde_agents.py` (hook), `.claude/agents/trieur-leger.md`, `scripts/registre_verdicts.py`.

## A. Opus orchestrator, short-lived
- The session starts on **Opus** (`.claude/settings.json` already says so; name the model when
  starting a cloud session). Never Fable as orchestrator in the pilot.
- It closes at the lot's merge. Idle for more than an hour: do not wake it, open a fresh session on
  the handoff file.
- It launches, gathers, ticks and merges. It does not build, set up a database or run a suite.
- Guard: before the merge, one fresh `verificateur-leger` (opus, high) plays one full client
  journey of the lot and reads the document it produces.

## B. Models by role
- Build and fix: `lane-legere` (sonnet). Sort: `trieur-leger` (sonnet). The hook refuses either on
  Opus or Fable unless the prompt carries `MODEL-REASON: <reason>` (high-risk lane, or a lane that
  already failed on Sonnet).
- Reviewers, adversarial verifiers and EVERY verdict that ticks a task: opus, high. Never Sonnet.

## C. One verdict per task, proof by journey
- The sorter asks the ledger first (`registre_verdicts.py <ledger> a-juger …`) and judges only
  what it prints. Ledger of the lot: `docs/audits/<campaign>/verdicts.jsonl`.
- Only negative verdicts (B-F) are reused, and only while the code they depend on (callers and
  twins included) is unchanged. An A never replaces the strict tick; the two-pass replay and
  `vérifie <G>` do not go through the ledger.
- Prove a whole journey once and let it cover its tasks (METHODE §C.4.1), not task by task.

## D. No wait over 270 seconds inside an agent
- The hook refuses a sub-agent's foreground wait above 270 s (`sleep`, or `timeout` around a wait
  loop). A real long command (a test suite) is never refused.
- Database, Python environment and `npm ci` belong in the cloud environment's setup script (run
  once, reused about two days), not in an agent. Not done by this PR: it is an environment setting.

## What to read at the merge
| Measure | How | Baseline |
|---|---|---|
| Cost of the lot | cloud: the session's own total (`get_session` / last result event); desk: `outils/cout_session.py` | lots 25-26 on 15/12: $1,347 ; judging ≈ $11 per tick |
| Weekly quota points used | usage panel before and after | 16 sessions: 60 → 90 % in two hours |
| Blind re-judging of ≥ 30 ticks | fresh `verificateur-leger` (opus, high) | November: 143 ok / 37 partiel / 5 non-fait / 3 régression of 191 (the 188 with a closed verdict) |
| Wrong A from the Sonnet sort | A refused by the opus tick | new risk, no baseline |
| CI reds after the merge, serious defects at the next replay | next lot | read then |
| Hours from the lot's first commit to its merge on `main` | `git log --reverse --format=%cI origin/main..<lot branch> \| head -1` for the start, the PR's `merged_at` for the end | none measured: run the same two reads on a past lot of similar size and write both |
| Of which hours waiting, not working | PR events: time between « CI green » and « merged » (merge queue), plus the hours the account sat stopped on its weekly limit, plus the hours waiting on Reda (decision, deploy, device) | none measured; on 23/12 the queue alone took 10 to 15 minutes per PR |

Thirty re-judged tasks only show a large drop in quality. Hours are elapsed time, so a lot that waited
a night on a decision is not slower work: always give the two hour lines together. Write the seven
lines in the lot's PR body.
