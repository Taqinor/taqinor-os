---
name: plan-run
description: Binding procedure for TAQINOR OS plan commands. Invoke BEFORE acting whenever Reda types « work on the plan », « work on the plan <domain> », « work on all plans », « work on error plan », « work on the web plan », any « loop work on … » form, « add to plan: », « add to web plan: », « clean the plans » or « setup nightly QA ».
---

# Plan run — where the procedure is

These files hold the founder's rules for plan commands, moved verbatim out of `CLAUDE.md` so that
sessions which run no plan do not load them. They bind exactly as before.

| Reda typed | Read, in this order |
|---|---|
| work on the plan · work on the plan <domain> · work on all plans · work on error plan · work on the web plan · any « loop … » form | `run.md` in full, then the command's own section in `commandes.md` |
| add to plan: · add to web plan: · clean the plans · setup nightly QA | the command's section in `commandes.md` |

Both files sit next to this one. Read with the Read tool; do not act on a command from memory of an
older `CLAUDE.md`. The rules that stay in `CLAUDE.md` (non-negotiable rules, repo facts, model
selection, fleet quality and economics, token discipline, safety model, Deploys) apply on top.
