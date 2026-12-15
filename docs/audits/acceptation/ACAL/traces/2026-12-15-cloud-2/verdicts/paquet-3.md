# Verdicts — paquet P = 3 (preuves du joueur de la pile N = 3)

The judge: fresh, 2026-12-15. Pile `origin/dev-lot25` (HEAD 2909ce1b), read-only; nothing replayed.

Every capture cited below was OPENED by the judge.
- Maquettes were rendered by the judge (Playwright, 1440 × 900, TelephoneClient 390 × 844) under `/home/user/sortie/verdicts/maquettes/p3-*.png`.
- Captures live in `/home/user/sortie/p3/captures/`, abbreviated `c/` below.

| Tâche | Verdict de tête | Clauses vues (capture ouverte, valeur lue) | Reste : clause manquante / défaut / geste POSTE | Captures utiles (≤4) |
|---|---|---|---|---|
| ACAL1515 | POSTE | **Seen:**<br>• Clicking the legend title turns the tint on: modules amber/orange when on (o2_allumee), grey-blue when off (o3_eteinte).<br>• The figures puce (Panneaux 18 · 12,78 kWc · 7 983 kWh) sits at the top-left of the map (5_ete).<br>• Hiver, then Été, stays pressed (aria-pressed in ACAL1515o.json) and the tint changes: pale yellow in winter (o4_hiver), amber in summer (o5).<br>**Named test:** "teinte du module = couleur de la légende" → AVEC TEST NOMMÉ `apps/web/src/scripts/roofPro11/scene3d.test.ts` l.727-736 (`expect(vue).toEqual(legende)`).<br>**Fidelity to Panneaux.dc.html: PROCHE.** Gaps:<br>• the real palette ends in orange, the maquette in yellow;<br>• the compact legend shows "Ombragé / Plein soleil" with no %;<br>• the "N panneaux à l'ombre" bubble is missing. | **POSTE, real GPU** (everything here is headless Chromium). Gesture:<br>1. Safari or Chrome with GPU, cal 1959, Panneaux step.<br>2. Click "Ensoleillement de chaque panneau", then Hiver, then Été.<br>3. Read the shaded modules: they should run yellow → grey-blue. No module here reached the grey-blue end. | c/ACAL1515_o2_allumee.png, c/ACAL1515_o4_hiver.png, c/ACAL1515_o3_eteinte.png, c/ACAL1515_5_ete.png |
| ACAL1516 | POSTE | **Seen in Chromium, cal 9 (Deye 10 kW, 2 × 10):**<br>• 10 blue modules labelled "Chaîne 1", then 10 orange modules labelled "Chaîne 2";<br>• legend "Chaîne 1 · entrée 1" in blue and "Chaîne 2 · entrée 2" in orange (bdeye10).<br>• Cal 10 (4 × 5): 4 distinct colours (bdeye5).<br>**Named test:** "module non affecté neutre" → AVEC TEST NOMMÉ `scene3d.test.ts` l.900-915 (unassigned cell = AFFECTATION_UNASSIGNED, grey).<br>**Fidelity to Electrique.dc.html: PROCHE.** Gaps:<br>• chain 2 is VIOLET in the maquette and orange in the real product (and in the task text);<br>• the real chain labels are small;<br>• no string wires are drawn. | **POSTE, WebKit + GPU.** Gesture: Safari, a cal with 2 chains, Électrique step; read blue / orange and an unassigned module in grey.<br>**Unresolved gap (not a DÉFAUT):** cal 7 (manual pose fabricated through the API) shows GREY modules while the legend says "Chaîne 1" in blue (2_apres, 2_zoom). Replay on a real manual pose made with "Placement libre". | c/ACAL1516_bdeye10.png, c/ACAL1516_bdeye5.png, c/ACAL1516_2_apres.png, c/ACAL1516_3_deux_chaines.png |
| ACAL1519 | DÉFAUT (S4) | **Seen at 1024 × 800, cal 11/12:**<br>• Retraits, right column 272 px: "Retrait d'extrémité (m)" sits above its field, field full width (1024_setbacks; ACAL1519b.json: label 69 px high, input 25 px below it).<br>• "Déplacer les panneaux" bandeau at 272 px: 2 figures per line, cells 124 px, 0 overlaps (b1024_bandeau: 13 · 9,23 kWc / 167 · 325 %).<br>• Total at 272 px: "14 772 kWh/an" and "5 593 MAD/an", no overlap, French format (b1024_total). | **DÉFAUT:** the Total puts **1 figure per line** where the clause wants 2 (see Défauts).<br>The exact 280 px column was not played.<br>The 1440 run shows the Total with no units ("production au prochain enregistrement", "—"). | c/ACAL1519_1024_setbacks.png, c/ACAL1519_b1024_bandeau.png, c/ACAL1519_b1024_total.png, c/ACAL1519_b1440_total.png |
| ACAL1606 | NON COCHABLE | **Seen, on a validation block written through the shell on cal 2:**<br>• Tile "Écart avec PVGIS +3,2 % · Même site, mêmes panneaux, à pertes système égales · dans ±5 %" (egal_guide).<br>• The same tile WITHOUT the mention when unequal (inegal_guide).<br>• Expert note "Comparé à PVGIS au même endroit, à pertes système égales : +3,2 %" (egal).<br>The native validation of cal 2 has NO tile (1_tuile; cal2_validation_orig.json: "aucune production").<br>**Named test:** "mention only when `egales === true`" → AVEC TEST NOMMÉ `frontend/src/features/calepinage/atelier/coque/etapes/EtapeResultats.test.jsx` l.407-419. | **NON COCHABLE:** the REPORT note was not played. Gesture: Documents › "Rapport d'étude" › Aperçu, then read the PVGIS note on the same state.<br>**POSTE:** "+17,3 % gone on cal 1898" needs real PVGIS (this pile's PVGIS is fake). Gesture: on the workstation, simulate cal 1898 with real PVcalc, then read the tile and the report. | c/ACAL1606_egal_guide.png, c/ACAL1606_inegal_guide.png, c/ACAL1606_egal.png, c/ACAL1606_1_tuile.png |
| ACAL1621 | SANS RÉSERVE | **Seen, Documents in Expert, cal 6 (12 panels, 14 m tree, sun access measured):**<br>• "Joindre la carte de chaleur", then "Carte de chaleur jointe (2026-12-15T18:19:50…)" and the list line "Carte de chaleur (ombrage) — 15/12/2026 18:19 — Voir" (3_apres_clic).<br>• The deposited image, opened (depose.png, 1832 × 1185): modules TINTED (north row orange, south row olive) and a band "à l'ombre (0 %) … plein soleil (100 %)", "Période évaluée : année entière".<br>• The view comes back: plan identical to 1_avant, modules grey-blue (4_vue_apres; heat=false).<br>• Reopened: liste2 identical, and `md5sum` depose = rouvert = 29c7825e16096f467f13200608279bf0 (195 205 bytes).<br>**Fidelity to Documents.dc.html:** not applicable, the maquette does not draw this block. | The ramp is navy → turquoise → orange (atelier palette, D-ACAL-78). The task text says "rouge-jaune-vert". To be arbitrated (see Remarques). | c/ACAL1621_3_apres_clic.png, c/ACAL1621_depose.png, c/ACAL1621_4_vue_apres.png, c/ACAL1621_1_avant_panneaux.png |
| ACAL1802 | NON COCHABLE | **(1) Dark theme, seen:**<br>• Guidé: active step "Électrique" has a gold background and navy text; "Générer le devis" is light (dark_1; ACAL1802_dark.json: rgb(226,181,74) / rgb(12,19,53), Générer rgb(243,245,251), radius 11).<br>• Expert › Toit: "Obstacle polygonal" pressed in gold (dark_3).<br>**(3) Pastilles, seen:** green tick on Toit and Panneaux; gold dot on "4 à régler" and "1 à régler" (dark_1, light_1).<br>**(4) Board, v2 against the real screen (by the judge):** Main.dc.html against light_3, ToitSombre.dc.html against dark_1/dark_3: **PROCHE**.<br>• Matches: active rail tile (navy in light / gold in dark), "Générer le devis", the only gold flat on the step button.<br>• Gaps: the maquette's chosen tile ("2 pans" with a border) was not captured on the real screen; v1 was not supplied. | **(2) "Paysage" segment chosen: NEVER SEEN.** In Expert the click is refused ("Orientation non changée : vous avez gardé votre placement manuel"; Paysage aria-pressed=false, Auto stays pressed in ACAL1802b_*.json).<br>Gesture: a cal with automatic pose, Guidé › Panneaux, segment Portrait \| Paysage \| Au mieux, click "Paysage". Read a white, shadowed background, in light then dark theme. | c/ACAL1802_dark_1_guide.png, c/ACAL1802_dark_3_expert_outil.png, c/ACAL1802_dark_4_paysage.png, c/ACAL1802_light_3_expert_outil.png |
| ACAL1821 | SANS RÉSERVE | **Seen:**<br>• Whole year: "à l'ombre (0 %)" under the left end of the bar and "plein soleil (100 %)" under the right end, apart (1821_1_annee).<br>• December: the same, plus "Période évaluée : décembre" and the bar under the note (1821_2_decembre).<br>• The note text contains neither "vert" nor "rouge" (ACAL1821.json). | Positions were read by eye; the script measured nothing (`sp` = [], no `bar`). Cal 6, not B2. | c/ACAL1821_1_annee.png, c/ACAL1821_2_decembre.png |
| ACAL1839 | NON COCHABLE | **Seen in Chromium at 390 × 844 and 1440 × 900, pitched roof:** light walls, terracotta roof, navy panels with visible cells and a light frame, gradient sky (tel_13, bur_13).<br>**Flat roof:** light concrete, panels on frames (bur_14_plat).<br>**Atelier reopened:** working materials, grey plan (leg_3).<br>**Named test:** présentation / atelier materials and teintesBatiment → AVEC TEST NOMMÉ `scene3d.test.ts` l.835-849.<br>**Fidelity to TelephoneClient / Presentation: PROCHE.** Gaps: no sun halo, no lawn or trees, no windows or door, small house. | **"Legend on ⇒ ACAL1408 tint stays": NO PATH on screen.**<br>• The client view has no legend control: `grep -i "heatmap\|legende\|légende\|ensoleill"` over `frontend/src/features/calepinage/client/*.jsx` returns nothing.<br>• The atelier tint does not carry over: on in leg_1, client with no tint in leg_2, heat2=false on return.<br>Gesture: a client view that offers the legend, or an arbitration of the clause.<br>**POSTE:** real WebKit on an iPhone 13. | c/ACAL1839_tel_13.png, c/ACAL1839_bur_13.png, c/ACAL1839_leg_2_client_apres.png, c/ACAL1839_leg_1_atelier_allume.png |

## Défauts

**ACAL1519 — S4**

**Entrée**
- Cal 12 "P3-1519b", window 1024 × 800, Expert › Panneaux.
- Right column 272 px.
- Block "Total — toutes les zones": `dl` 254 px wide.

**Attendu**
- "deux chiffres par ligne dans une colonne étroite" (ACAL1519, Then).

**Vu**
- 4 lines of ONE figure each: "13 × 710 W" / "9,23 kWc" / "14 772 kWh/an" / "5 593 MAD/an" (c/ACAL1519_b1024_total.png).
- ACAL1519b.json `t.1024.total.cells`: all at l=709, w=254.
- At the same width, the bandeau, whose grid is 7rem, does give 2 per line.

**Où**
- `frontend/src/styles/calepinage/51-etape-toit.css:296`: `.cal-coque #rp9-areas-window dl { grid-template-columns: repeat(auto-fit, minmax(7.5rem, 1fr)); }`
  - It is a twin that was not updated (commit ff0d5864, before the task).
  - It is more specific than the `minmax(7rem,1fr)` class in `InspecteurBuilder.jsx:76`, so it overrides it.
- Two columns need 2 × 120 + 24 = 264 px, which is more than 254 px.
- At an exact 280 px column, the `dl` is about 262 px, still less than 264, so the result is the same. This is a calculation; it was not played.
- The named test `EtapePanneaux.test.jsx` l.1575 checks only the 7rem Tailwind class. It does not see this rule.

## Remarques sur les traces

**ACAL1516**
- The trace says the cal 8 replay gave "même résultat" (grey modules) and puts forward "à revoir ⇒ pas de teinte". c/ACAL1516_3_deux_chaines.png (Huawei 10 kW, 1 × 20, "à revoir") shows BLUE modules: both statements are contradicted.
- The zzP-1516b TAG ↔ JSON mapping is unclear: `ACAL1516b.json` (id 8) has no capture with a matching name.
- The grey modules seen on cal 7 come from a pose fabricated through the API (`_e2lib.js::rect`), which is not proven equivalent to a real manual pose.

**ACAL1606**
- The state was written through the shell into the `validation` of cal 2, which is the shared, read-only T6-demo.
- Restoration is not proven: the `poser.sh` cited does not exist and `poser.py` is truncated.
- The figures +3,2 % and 44,2 % are a staged state, not a product computation.

**ACAL1621**
- The trace says the list is visible in c/ACAL1621_5_rouvert.png. The capture shows the "Prêt à envoyer ?" panel and the list is NOT in it.
- Reopening is proven only by `liste2` (JSON) and the md5 match, which I recomputed.
- The palette needs an arbitration:
  - The task wants "rouge-jaune-vert".
  - D-ACAL-78 (`docs/audits/decisions.yml`) gives navy → gold in the atelier and keeps red → green for "le rapport d'ombrage PDF".
  - The attached image (genre "ombrage") takes the atelier palette.
  - The founder should say whether this image is a "rapport d'ombrage". If it is, this becomes a DÉFAUT.

**ACAL1515**
- Identical files (`md5sum`): o1 = o2 = o5 and 1 = 2 = 4. On cal 2, "allumée" and "hiver" are the same file as the entry, so Hiver changes nothing visible on that object.
- The proof of the Hiver/Été change rests on cal 6 only (o4 against o2).

**ACAL1519**
- The `setbacks` and `layout-panel` captures are byte-identical at 1024 and at 1440 (`md5sum`), so there is no separate capture of the "Déplacer" panel in the first script.
- "325 %" at 1024 against "100 %" at 1440 for "POSÉS ÷ CIBLE" on the same object: outside scope (ACAL1520), but to be followed up.

**ACAL1821**
- No script measured the position of the bounds: `sp` = [], no `bar`.

**Header figures (all fabricated cals)**
- The header shows "156 panneaux · 112,20 kWc · 1 onduleur 100 kW" (cal 6) and "174 panneaux · 124,98 kWc" (cal 13) for poses of 12 and 30.
- These are the figures of the "conception du lead" (leg_3: "calculées pour la conception du lead : 123,54 kWc — votre pose en compte 21,30 kWc").
- They are atelier-only, and probably an artefact of the fabrication. Outside these tasks, to be checked.

**ACAL1802**
- The several gold flats in dark Expert › Toit ("Toit en pente", "Auto", "Garder", "Obstacle polygonal") are `--cal-actif`, which is gold in dark mode. This matches ToitSombre.dc.html, so it is not a defect.

**Environment artefacts, not counted**
- Fallback map / 403 tiles, the recurring 409 (unidentified), fake PVGIS 2020.
