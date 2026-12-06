# Lot 22: verdicts on replay R75 (code served 702c2e3f5)

This is a read-only verifier report, dated 06/12/2026.

Sources:
- Trace: `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R75.md`.
- Captures and JSON: `C:/dev/taqinor-pile-revue/tmp/preuves/R75/`.
- Code: `git show 702c2e3f5:<file>`.

None of the six tasks is `[x]` in `docs/plans/PLAN_AUDIT_CALEPINAGE.md`. ACAL1330 and ACAL1552 are `[ ]`. The other four are BLOCKED.

Status of HEAD commits: the commits checked in HEAD (aec18f68b, 8382dc872, 840d5c1b2, 885fcf2b2, 2bfdbecff) are NOT in 702c2e3f5. I checked this with `git merge-base --is-ancestor`.

## Tasks

| task | verdict | proof (trace, capture, test) | missing (gesture or defect) |
|---|---|---|---|
| ACAL1415 | **SANS RÉSERVE** | `j1.json`: `a_layout[0].moduleId` is set and there is no `moduleChoisi`. `b_recharge.mention` says "… module de départ, à confirmer". `c_layout.moduleChoisi` is true. `d_recharge` says "Module posé : … 710W". Captures j1_b and j1_d were opened. | none |
| ACAL1642 | **SANS RÉSERVE** | `j5.json`: `enrDis` is true at s0, s1 and s2 (Optimiseur = Oui) and false at s3 (after Affecter). `entree1` has #1, #2 and #5. In `s4_recharge`, modules 1, 2 and 5 are marked as entries and `enrDis` is true. Captures j5_1, j5_3, j5_4 and j5_5 were opened: the gold liseré is on 1, 2 and 5 and is still there after reload. | This lifts the reservation in `verification-preuves-lot22-b.md`, because the before/after reading has now been played. |
| ACAL2030 | **NON COCHABLE** | The three named fields have a label and the 44 px / 8 px frame (`j4.json`, capture j4_a). The Expert map buttons are disjoint (`carteExpert.ov: []`). | The Then clause says "chaque champ saisissable … même cadre que le champ du Guidé, aucun champ vide n'est nu". The trace's own measurement contradicts it: the "Genre" select (`poseSurfaces.ts`, markup of the ground-field type) is 28 px high with a 4 px radius. It is visible in capture j1_b and does not have the Guidé frame. `ciq138-assureur` (30 px, radius 4) and `rp9-repere-type` (radius 0) were measured without a visibility flag. The header's "test utilisateur de la partie 2" was not done. **Gesture:** re-measure every visible input/select in Expert (h ≥ 44, radius 8), after fixing the Genre select. **Alternative:** NON COCHABLE avant amendement, if the founder limits the Then clause to the three named fields. |
| ACAL1523 | **NON COCHABLE (défaut)** | At 60, the case is proven: `j3b`, capture j3b_a "3 châssis de 2 × 10 posés", pairs at 0.03 m, reload identical. | The clause "le compte est un multiple de 20 par construction" does not hold. The 60 was typed in "Panneaux à poser". At need 8, capture j3_b (opened) shows one row of 8 posed, with the note "2 châssis de 2 × 10 posés" (`j3.json`: `c_lay.n` = 8, `rangsCy` = 1 row). Cause: `estimatorBrainV2.ts::makeGrid` (`chassis.nombre = blocs`, the capacity of the grid) is read by `chassisPavage.ts::noteChassis`, while the pose is `optimizer.ts::poseSousSeuil`, which is min(need, capacity). |
| ACAL1330 | **NON COCHABLE** | "0 écriture au chargement" was seen (`j6.e_writes = []`). 604 reopened 60. | The proof does not discriminate. The need of 604 was saved as 60 by the field, so a re-pave would also give 60. The module resolves (the starting module), whereas the Given is "aucun module résolu sur le pan". The Preuve clause "un panneau retiré ⇒ Enregistrer écrit 59" was not played. **Gesture:** open a 60-panel document whose pan has no resolvable moduleId; reopen and read 60 / kWc; remove 1 panel; Enregistrer; GET n = 59. `edges.test.ts` ACAL1330 asserts something else (company setbacks), so it does not recover the clause. |
| ACAL1552 | **NON COCHABLE** | Reload without writing on 604 (field 60). | The case specific to this task is "Remplir automatiquement (60)", and it was not played: "Remplir" applied 28 (see the defect below). `prefill.test.ts` "ACAL1552 — memeJson …" only covers key order, and the clause can be replayed on screen. **Gesture:** after the Remplir defect is fixed, Expert → Remplir automatiquement → Appliquer → Enregistrer → reload → Enregistrer without a gesture; check that the fingerprint and `modifie_le` are identical. |

## Defect triage (status · cause · severity)

Any check against dev-lot22 below means `git log --oneline origin/main..HEAD -- <file>`.

- **ACAL1900 (the target disappears after reload)**: **DÉCISION + RÉEL**, split as follows.
  - **DÉCISION.** The lead's conception follows the pose. `conception.kwc`, the inverter and "Matériel utilisé par le calcul" are rewritten to the posed 710 W module. This is D-ACAL-97 (one engine, stored on the lead, relaunched when the pose changes) together with D-ACAL-1 and D-ACAL-2.
    - Chain: `calepinage/services/layout.py::_emettre_pose_enregistree` (and `simulation_auto.py::_lancer` when `par_le_moteur`) → `ventes/conception/receivers.py::_sur_pose_enregistree` → `executer_relance` → `ventes.conception.service::relancer(toit=pose)`.
  - **RÉEL (wrong number).** The *bill target* takes the value of the pose: Guidé shows "Couvrir la facture — Recommandé 16 / Factures du lead" and "Le plus de panneaux 16". ACAL1900 requires the gap to the target to be "DIT, jamais appliqué", so the bills' target must stay the bills' value.
    - The Expert card shows "27 posés" under 16 posed. It comes from `affichageErp.ts::noteLePlus(placed, besoinFacture())`, called from `optimizer.ts::renderConfig` when `estLePlus(ctx.neededPanels)` holds (need stuck on "le plus").
    - NOT established: where the served target is rewritten (`ventes/conception/service.py::relancer` and the serving of `panneauxSelonWatt` were not read).
    - dev-lot22: no commit on `receivers.py` / `service.py`. aec18f68b ("pose proposée suit les factures", roof-tool) is not served and was not checked against this case.
  - Severity: wrong number.
- **Remplir automatiquement 16 → 8 and 42 → 28**: **RÉEL**.
  - 16 and 42 are the engine's count (`RemplissageProuve.helpers.js::regimeDePreuve`, `total_retenu`). That is the number promised to the user, so it is the right one.
  - 8 and 28 are `reposes.length` in `roof-tool-pro11.ts::appliquerPlan` → `layoutResnap.ts::resnapEnMasse(st.cells, centres)`. That count is capped by the atelier lattice, which is the grid of the winning configuration *for the current need* (`scene3d.ts::renderScene` ← `optimizer.ts::paveDuGagnant`). The plan is truncated without any message and re-snapped onto another geometry. At need 8, j3_b shows the winner "30° portrait".
  - Not excluded: that `centresDepuisPlan` already produces fewer centres than `total_retenu`.
  - dev-lot22: no commit on `layoutResnap.ts` or `entreeMoteur.ts`. The 4 commits on `roof-tool-pro11.ts` do not touch `appliquerPlan`.
  - Severity: wrong number.
- **"2 châssis de 2 × 10 posés" with 8 panels**: **RÉEL**. Cause: `estimatorBrainV2.ts::makeGrid` (`chassis.nombre = blocs`, the capacity) is shown by `chassisPavage.ts::noteChassis` as "posés". dev-lot22: no commit on either file. Severity: wrong message (it contradicts ACAL1523).
- **"Affecter la sélection" active while nothing is selected**: **RÉEL**.
  - Cause: `AffectationChaines.jsx`, the button `cal234-affecter` has no `disabled`. `affecterSelection` replies "Aucun module sélectionné : glissez…".
  - The 3 dev-lot22 commits on the file do not touch this.
  - Severity: comfort.
- **"Plan du moteur appliqué — 28 modules reposés" next to 60 × 715 W**: **RÉEL**.
  - Cause: a stale `setStatus` from `roof-tool-pro11.ts::appliquerPlan`.
  - **2bfdbecff does not fix it.** It only changes `layoutEditor.ts` (`direPoseRelue` / `taireRelueSiPoseChangee`, the "Disposition du dossier rechargée" note), and it is not served.
  - Severity: wrong message.
- **DOM texts "9 panneaux · 6,44 kWc" and "8 panneaux · 5,72 kWc"**: **FAUX as a visible defect (probable)**.
  - The reader `lib.mjs::head` takes `document.body.innerText`, which includes lists outside the viewport.
  - The templates are in `chiffresVariante.ts::texteChiffresVariante` (variant cards) and `zones.ts` (zone list line, `${panels} panneaux · ${kwc}`). They are the figures of other variants or other zones.
  - Which element produced them was NOT confirmed.
- **"Année de mise en service" label read as empty**: **FAUX**. The field is inside a closed `<details>` (`zones.ts`, `rp9-pan-annee`).

## Not covered

- `ventes/conception/service.py::relancer` and the serving of the bill target were not read, so the exact cause of the target being replaced (ACAL1900) is not established.
- The exact source of the stale "27 posés" was not established.
- Which DOM element carries "9/8 panneaux" was not established.
- Nothing was run: no apps/web or server test, no front test, no Docker, no pile. The named tests cited were read, not run.

COCHABLES: ACAL1415=preuves-R75.md ACAL1642=preuves-R75.md
