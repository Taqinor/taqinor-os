# Verdicts R74: lot 22, L5 calepinage

- Date: 2026-12-06.
- Verifier: read-only. Served code `702c2e3f5` (main, merge of dev-lot21). The task commits 372d81d22, fdcea98e0, e1768bf38, 593825721, 8e6aadaa0, d2f362dcf, c4b66e768 and 84087c1d2 are all ancestors of it.
- Evidence: `C:/dev/taqinor-pile-revue/tmp/preuves/R74/`. The captures were opened one by one. The JSON files were read.
- Not done: no Docker, no stack, no vitest run. The named tests are all in apps/web, so they are **non lancé**.
- Status: none of the 8 tasks is `[x]`. All 8 are `[BLOCKED: code livré …]`.

## Per-task verdicts

### ACAL1533: SANS RÉSERVE

**Proof**
- `j3.mjs` clicks the lines `[data-orient-ombre=…]` themselves.
- `j3_resume.txt`, at threshold 97:
  - Portrait 4 (marked) → click Paysage → 6 placed, Paysage marked → click Portrait → 4 placed, Portrait marked.
  - The margin stays on Garder throughout.
- Captures that show the 4 / 6 / 4 panels drawn and the amber marking:
  - j3_581_s97.png
  - j3_581_s97_ligne_paysage.png
  - j3_581_s97_ligne_portrait.png
- Mockup v2: PROCHE. None of the gaps concerns the announced number, the marking or the margin.

**Rest**
- O1 (the header says 6 when the pose is 0, at threshold 98) is outside the clauses.

### ACAL1526: NON COCHABLE

**Proof**
- j5_582_1_s98_note.png and j5_582_4_reouvert_note.png: "0 posés / 8 cible … le seuil de 98 % a écarté les 6 emplacements". This holds before and after reopening.

**Rest**
- The case "n posés / m cible — k emplacements écartés" with n > 0 (581 in Paysage, 5/8) was seen only before saving. It was never saved and reopened.
- D2 proves that the saved document diverges from the screen. The persistence of n > 0 is therefore not established.
- Gesture to replay:
  1. On a copy, set threshold 98.
  2. Click the Paysage line (5/8).
  3. Enregistrer, then reload.
  4. Capture the note.

### ACAL1530: SANS RÉSERVE

**Proof**
- Threshold 98 was saved (Enregistré 06:44).
- After reopening:
  - j5_582_5_reouvert_bloc.png shows the "Personnaliser la disposition / Déplacer les panneaux" block.
  - j7_582_1_phrase.png shows "Aucun emplacement à personnaliser : tous sont sous le seuil d'accès solaire, ou écartés par les retraits et les obstacles."

**Rest**
- The header "6 panneaux · 4,29 kWc" on the same captures is D2/O1. It is outside the clause.

### ACAL1520: SANS RÉSERVE

**Proof**
- j8_580_1_bandeau_710.png, Déplacer panel: "5 panneaux posés / 3,55 kWc".
- j8_580_2_pastille_710.png, chip: "3,55 kWc · 5 × 710 W".
- The header also reads 3,55 kWc.
- In the JSON, j8 `dep.kwc` = "3,55 kWc".

**Rest**
- The same capture shows O3 ("6 panneaux reposés à l'identique"). It is a separate phrase, outside the clause.

### ACAL1505: NON COCHABLE avant amendement

**Proof**
- j9_581_*.json: 203 rows, `pctZero` 0, top rows at 74 % for 6 panels, N0 = N1 (number placed unchanged).
- j9_581_3_cartes_1440.png: the "Couvre le besoin" card is displayed.
- The fini quand is therefore met to the letter.

**Rest: the clause in conflict**
- The Then says: "la carte apparaît quand une ligne atteint 100 %, sinon la phrase".
- No row reaches 100 %. The rows are capped at 6 by `matrix.ts::recomputeMatrix`, through `neededPanelsPose: ctx.neededPanels` (ACAL1918, line 314).
- Yet the card appears, because it extrapolates to 9 panels / 110 %. This is by design: `cibleProduction.ts::panneauxQuiCouvrent` and `optimizer.ts::pickVariantCards` (ACAL547).

**Proposed amendment.** Replace the clause with:
> la carte « Couvre le besoin » apparaît quand une pose de n panneaux (n ≤ ceux qui tiennent), au rendement d'une ligne, atteint 100 % — estimation dite et n cité —, sinon la phrase « Aucune pose ne couvre le besoin (estimation) … »

**Gesture to replay after the amendment**
- No capture shows the header « % du besoin ↓ » or the 74 % rows: j9_581_1 and j9_581_4 are identical and show the tail at 47 % / 46 %.
- Replay: sort by % du besoin, then take a 1440 capture of the header with the top rows and of the cards.

### ACAL1525: SANS RÉSERVE

**Proof**
- j9_581_2_puces_1440.png: 5 separate, rounded chips (y 571 to 779 in the JSON).
- j9c_E_1_tableau.png: "—" without a target (lead E without a bill).
- Width of the table against its frame:

  | Viewport | Frame | Table (min width) | Result |
  |---|---|---|---|
  | 1440 | 338 | 338 | no overflow |
  | 1279 and 1024 | 302 | 309 | fits a 320 px frame, the width the spec sets |

- j9_581_5_tableau_1024.png: the kWh/an and % du besoin columns are visible inside the card.
- The plan says the screen is "écran expert sans maquette propre", and `t3-tableau-1.png` is not in the repo. The comparison is against LANGAGE v2.

### ACAL1501: NON COCHABLE

**Proof**
- j10_583_*.json, chip a0 to a2: "Production la première année 7 348 kWh".
- After saving (a3), after reload (a4) and at t + 15 s (a5): "Production et économie calculées pour la conception du lead : 5,72 kWc — votre pose en compte 4,29 kWc." This has no kWh/an.
- The shade "≈ 4 %" is kept at a3, a4 and a5. The obstacle clause was therefore seen.

**Rest**
- The clause "même kWh/an avant/après" was played and is not met: there is no kWh after saving.
- The clause "deux estimations de nature différente ne portent pas la même étiquette" was not read.
- The named test cannot rescue a clause that was played and failed. The test is `apps/web/src/scripts/roofPro11/shadingUi.test.ts`, "ACAL1501 — un document rouvert avec obstacle haut rend le même facteur annuel que la session de pose" (line 1099 at 702c2e3f5), non lancé.
- Gesture to replay:
  1. Save.
  2. Wait for the automatic simulation that the save starts (see the note below).
  3. Read the chip and the "Année 1" band before reload, after reload and at t + 15 s.
  4. Note the labels.

### ACAL1515: NON COCHABLE

**Proof**
- j11 legende_allumee.png: the chip is at top left, and the ramp runs dark blue → amber.
- j11 hiver_zoom.png and ete_zoom.png show the panels white in Hiver and yellow in Été.

**Rest**
- The clause "chaque panneau est teinté par son accès, mêmes couleurs que la légende" is contradicted. White is not on the legend's ramp.
- No panel is below 80 %, so the tint varying from panel to panel was not shown.
- The rendering was done without a graphics card (twin ACAL1984), which can distort it. It does not prove the clause.
- Named test: `scene3d.test.ts` "ACAL1408 … plein soleil ⇒ teinte lisible ; panneau ombré ⇒ nettement plus sombre" (line 566), non lancé. It cannot override a contradicting screen.
- Gesture to replay:
  1. In Guidé, add a tall obstacle so that one panel falls below 80 %.
  2. Turn the legend on, then Hiver, then Été.
  3. Use a machine with a GPU.
  4. Capture at 1440 next to `Panneaux.dc.html`.

## Note: every save starts a server simulation

- `apps/calepinage/services/layout.py`: lines 767-768 call `simuler_apres_enregistrement` when `not inchange`.
- Line 806 runs `transaction.on_commit(lancer_simulation_automatique)`, which submits a `core.jobs.submit` job.
- So the saves of 582 and 583 did start a simulation. The trace's statement "aucune simulation" is wrong on this point.

**Effect on the verdicts**
- No verdict changes.
- ACAL1501: the gesture now includes waiting for the job, and the trace did not capture the job's state.
- D2 gets worse: a document of 6 modules is simulated when the screen shows 0.

## Defect triage

| Defect | Status | Severity | Location |
|---|---|---|---|
| ACAL552 | RÉEL | confort | `apps/web/src/scripts/roofPro11/orientationOmbre.ts::afficherSensDePose` |
| R74-D2 | RÉEL | chiffre faux | `apps/web/src/scripts/roofPro11/prefill.ts::serializeLayout` |
| R74-O1 | RÉEL, same cause as D2 | chiffre faux | `frontend/src/features/calepinage/atelier/coque/etapes/panneaux/constructeur.js::lirePoseDocument` ← `prefill.ts::serializeLayout` |
| R74-O3 | RÉEL | message faux | `apps/web/src/scripts/roofPro11/layoutEditor.ts::hydrateLayout` |
| R74-O4 | DÉCISION in part, RÉEL in part | message faux | see detail |
| R74-O5 | RÉEL | message manquant / confort | `frontend/src/features/calepinage/production/BandeauProvenanceProduction.helpers.js::simulationARefaire` |
| R74-O6 | RÉEL (seen) | esthétique, but a clause of ACAL1515 | cause not established |

### ACAL552

- **Cause:** line 99 hides the box when `!modeExpertActif()`. The function is called only during the render (`optimizer.ts:709` and `:859`).
- **Missing:** nothing observes `data-mode-expert`. The neighbour `alignementRangees.ts::monterAlignementRangees` does, with a MutationObserver and `popstate`.
- **dev-lot22:** no commit on the file.

### R74-D2: the document keeps 6 modules when the threshold excludes everything

When all cells are excluded:
1. `grilleSansEcartes` returns a grid with 0 panels, so `renderPlan.count` = 0.
2. In `serializeLayout`, the test `g.grid.panels.length && !jamaisPave` is false.
3. The `else if (a.geometrieEnregistree)` branch (lines 1036-1040, ACAL28) then re-emits the saved geometry, 6 panels.
4. `panelsTotal += z.geometry.count` (line 1082) sums 6.
5. After that:
   - `layout_nb_panneaux` = 6 and `surfaces_chiffrables` = 6 (j6_582_api.json).
   - `etat_conception` = complet.
   - The auto simulation runs on 6 modules.

**Scope and fix lead**
- This happens only when everything is excluded. In the partial case (5/8) the grid is not empty, so the count is right.
- The trace's hypothesis ("géométrie non réduite par poseSousSeuil") is inexact.
- Lead for the fix: distinguish "pan re-paved to 0" from "pan never paved".
- **dev-lot22:** no commit on prefill.ts.

### R74-O1: the header says "6 panneaux · 4,29 kWc" when the pose is 0

- `CoqueAtelier.jsx:343-345` calls `usePoseVivante`, which goes through `constructeur.js::lirePoseDocument`, `builderApi.serializeLayout()` and `totalPose`. It therefore inherits D2.
- `projet.js::sousTitrePose` would correctly say "Aucun panneau posé" if it received 0.
- **dev-lot22:** none on prefill.ts or constructeur.js. CoqueAtelier.jsx has only 939e200d4, which is unrelated.

### R74-O3: "Disposition du dossier rechargée — 6 panneaux reposés à l'identique" stays after the pose changes

- Line 1674 writes the note with `placed` as it was at load time (6).
- `renderScene` never resets `rp9-layout-note`.
- `layoutEditor.ts::renderLayoutPanel` (line 1310) writes the note only `if (!layoutNoteEl.textContent)`.
- This is seen on j8_580_2 with 5 placed.
- Twin: line 1656 (placement libre).
- **dev-lot22:** no commit on layoutEditor.ts.

### R74-O4: detail of the split

- **DÉCISION:** the "Couvre le besoin" card extrapolates to 9 panels / 110 %, absent from the table. This is ACAL547 by design.
  - The rows are capped at `neededPanels` (`matrix.ts:314`, ACAL1918).
  - `cibleProduction.ts::panneauxQuiCouvrent` returns `ceil(placed*100/pct)`, bounded by `max(fit, placed)`.
  - `optimizer.ts::pickVariantCards` scales kWc / kWh by n / placed.
- **RÉEL (a):** `chiffresVariante.ts::texteChiffresVariante` (line 131) labels "module de référence 720 Wc" (`MODULE_PAR_DEFAUT_ATELIER`). The figures use the pan's module: 9 × 715 = 6,44 and 6 × 715 = 4,29. The label is wrong.
- **RÉEL (b):** two meanings of "cible" sit side by side.
  - `phrasesRecommandation.ts::phraseDensiteMax` says "6 posés pour votre cible" (from `placedCount`, capped by neededPanels).
  - The note says "8 cible" (bills of the lead).
- **dev-lot22:** optimizer.ts has only 8382dc872 (R58), which is unrelated.

### R74-O5: the "simulation à refaire" message cannot appear

- The helper returns `resultat?.simule === true && resultat?.simulation_perimee === true`.
- An outdated result is served with `simule: false, simulation_perimee: true`:
  - `contract_samples/calepinage_resultat.json` `exemple_perime`;
  - `services/assistant.py:776`.
- So `aRefaire` (`EtapePanneaux.jsx:124`) and `BandeauProvenanceProduction.jsx:83-84` are never true for 583 (q3_resultat.json: simule false, perimee true).
- **dev-lot22:** 063695683 (ACAL1654) touches the file, not this function.
- Not read: the cause of the hash change on an identical save.

### R74-O6: panels white in Hiver

- The lead in the trace, `shadingEngine.ts::solarAccessColorRGB` (tint multiplied by the material), was not verified.
- The rendering was done without a GPU (ACAL1984). Replay with a GPU before any fix.
- **dev-lot22:** no commit on scene3d.ts or shadingEngine.ts.

## OPTIONAL

- ACAL1525: the table overflows by 7 px at viewports 1279 and 1024 (frame 302 < 320, outside the spec). Its overflow-x is visible, so there is no scroll bar.
- ACAL1520: the n5 note still says "il reste de la place sur le toit, laissée libre" even though no threshold is set. This falls under ACAL1526 / ACAL1519, not under ACAL1520.
- Two coverage figures are not reconciled:
  - Guidé "Couvrir la facture : 8 panneaux ≈ 71 % de la consommation";
  - Expert "6 panneaux = 74 % du besoin".
  - They may be two different measures. Not verified.
- After saving 583, the Expert "Année 1" band reads "—" (a6). This is consistent with a simulation that had not finished.

COCHABLES: ACAL1533=preuves-R74.md ACAL1530=preuves-R74.md ACAL1520=preuves-R74.md ACAL1525=preuves-R74.md
