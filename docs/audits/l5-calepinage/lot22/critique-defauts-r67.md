# Critique (lecture seule) du pli `lot22/defauts-r67` — 06/12/2026

Lu par `git show <sha>` sur `dev-lot22` ; code relu à la tête de travail (les plis arrivés depuis, `9ae719262`,
`f717bdcdf`, ne touchent que `coupuresPavage.ts` et `obstaclesUi.ts` : `git diff --stat c83d658a1..HEAD -- apps/web/src/scripts`).
Aucun fichier produit modifié. Config temporaire `apps/web/vitest.scratch.config.ts` (supprimée en fin de lecture) ;
le worktree n'a pas de `node_modules` : vitest 4.1.9 et les dépendances sont empruntés à un autre worktree par alias.

## Ce qui a tourné

- `vitest run optimizer.test.ts zones.test.ts layoutEditor.test.ts` : **Test Files 3 passed (3) — Tests 310 passed (310)**.
- Suite `src/scripts/roofPro11` entière : **Test Files 2 failed | 56 passed (58) — Tests 1 failed | 1777 passed (1778)**. Les deux rouges sont d'environnement, pas du pli : (a) `allerRetourDocument.test.ts` ne se charge pas, `Cannot find package 'ajv/dist/2020'` (paquet absent des `node_modules` empruntés) — NON exécuté ; (b) `perf.test.ts` « `serializeLayout` (un pan, 10 000 panneaux posés) : < 300 ms » : `expected 341.18 to be less than 300` sous la charge de la suite entière ; relancé seul : **Test Files 1 passed (1) — Tests 19 passed (19)**. Aucun rouge CI imputable au pli observé.

## 0243dd550 (ACAL1528 + R68-D1) — À REPRENDRE

### Réponses aux questions

1. **Pose automatique (jamais libre, ou revenue de libre).** `freeMode.ts::verrousPoseLibre` rend `{}` sans
   `ctx.poseLibreFigee` ou pour un autre pan ; `exitFreeMode` (layoutEditor.ts:1503) et la branche réseau de
   `hydrateLayout` (layoutEditor.ts:1707) remettent `null` ; démarrage (roof-tool-pro11.ts:2125) et `loadArea`
   (roof-tool-pro11.ts:2634) ne posent une valeur que pour une géométrie enregistrée `mode === 'free'`. Un pan
   jamais libre, dans une session où AUCUN pan n'est en libre, reste optimisé comme avant (sens, inclinaison,
   compte, kWc). Un pan revenu de libre l'est aussi (verrou effacé avant le re-snap). Exception : voir constat 1b
   (fuite du mode libre d'un pan à l'autre, antérieure au pli).
2. **Remise à zéro.**
   - Changement de dossier : l'atelier n'est booté qu'une fois par page ; un autre dossier recharge la page
     (`frontend/src/features/calepinage/atelier/useAtelierBoot.js:211-214`, `window.location.reload()`) : ctx neuf. OK.
   - Changement de pan : `loadArea` repose la valeur du pan chargé (roof-tool-pro11.ts:2634). OK pour la variable.
   - Suppression d'un pan : `deleteArea` → `loadArea(next)` (roof-tool-pro11.ts:2747) ; s'il ne reste rien, `reset()`
     ne la touche pas mais `areaId` ne correspond plus au pan vierge → verrou inerte. OK.
   - Changement de module : la valeur est gardée (voulu) ; voir question 5.
   - **Le défaut signalé par le rapporteur est RÉEL et antérieur au pli** : `loadArea` (roof-tool-pro11.ts:2578-2645),
     `selectArea`, `addArea`, `deleteArea`, `clearEditorState` ne remettent jamais `freeMode` / `freeState` à zéro
     (seuls `layoutEditor.ts:1466/1502/1690` les écrivent ; grep `ctx.freeMode = ` sur `roofPro11/*.ts`). Scénario :
     pan A en placement libre ; « Voir » pan B (pose réseau enregistrée). `loadArea(B)` → `recalc()` lit
     `freeMode && freeState` vrais (roof-tool-pro11.ts:2231) → `reenterCustomLayout` → `tenirPoseLibre(état de A, plan de B)`
     pose sur B les panneaux libres de A qui y tiennent ; puis `hydrateLayout(..., 'lattice')` remplit l'occupation
     réseau de B mais laisse `freeMode` vrai et `freeState` (dérivé de A) : `freeActive()` reste vrai, B se dessine et
     s'enregistrera (`capturerGeometrieActive` en quittant B) comme une pose libre faite des panneaux de A — sortie
     fausse et perte de la pose de B. Le pli y ajoute : `reenterCustomLayout` (layoutEditor.ts:1618) fige le sens et
     l'inclinaison du plan automatique de B (`poseLibreFigee = {areaId: B, …}`), donc les re-pavages suivants de B
     (obstacle, contour) ne re-choisissent plus le sens. Hors périmètre du pli ; à ouvrir comme tâche à part (remise
     à zéro de `freeMode` / `freeState` dans `loadArea` avant `recalc`, ou sortie du libre au changement de pan).
3. **R68 toit plat, portrait 30°, obstacle glissé pendant la session.** Couvert par le code : `enterFreeMode` fige
   le plan courant (layoutEditor.ts:1467, `poseLibreDuPlan` lit `plan.grid.panelOrientation` et `plan.tiltDeg`) ; le
   recalcul de l'obstacle passe par `buildFlatLocks` (optimizer.ts:774-776) qui complète le verrou ; `reenterCustomLayout`
   recopie le plan tenu. **Non couvert par un test** : le test ajouté (`optimizer.test.ts`, « ACAL1528 — … posée dans
   l'autre sens … ») pose avec un sens ÉPINGLÉ (`ctx.pinned`), qui tenait déjà avant le pli, et ne joue l'obstacle
   qu'après une réouverture où `poseLibreFigee` est posée à la main (`relu.ctx.poseLibreFigee = poseLibreEnregistree(geo, 'z1')`).
   Le cas en session sans sens épinglé n'est exercé par aucun test lu.
4. **Toit en pente.** `buildPitchedLocks` (optimizer.ts:1409-1412) prend le sens figé s'il est portrait / paysage
   (« mixte » ignoré, correct : le solveur en pente n'a pas ce sens) ; l'inclinaison n'est pas verrouillée (c'est la
   pente). Couvert par le code, aucun test en pente lu.
5. **Changement de module sur une pose libre figée.** `zones.ts` (sélecteur de module) → `deps.recalc()` ; le plan
   repave avec le sens / l'inclinaison figés et les cotes du nouveau module ; `reenterCustomLayout` →
   `panExistant.ts::tenirPoseLibre` revérifie chaque panneau avec la nouvelle empreinte (chevauchement, contour,
   obstacle), déplace ou retire et le DIT (`phrasePoseLibreTenue`). Cohérent ; couvert par le test existant
   « ACAL2032 — module plus large (2 → 3,6 m) » (vert dans la passe ci-dessus).

### Constat de justesse 1a (introduit par le pli)

`freeMode.ts::poseLibreDuPlan` (freeMode.ts, `figee(areaId, plan.grid?.panelOrientation, plan.tiltDeg)`) fige aussi
`tiltDeg` sur un pan EN PENTE, où `plan.tiltDeg` vaut la pente (`optimizer.ts:1360` et `:1449` appellent
`renderScene(..., fp.pitchDeg / w.pack.pitchDeg, ..., true)`, `scene3d.ts:2392` le recopie dans `ctx.layoutPlan`).
Le commentaire du type dit « tenue sur toit plat seulement », mais rien n'empêche de l'appliquer au plat :
scénario : pan en pente à 30°, placement libre (verrou `{sens, tiltDeg: 30}`), puis puce « Toit plat » →
`roof-tool-pro11.ts::setRoofType` → `recalc()` → `optimizer.ts::buildFlatLocks` (l. 776) verrouille l'inclinaison du
toit plat à 30° (la pente quittée), que personne n'a choisie ; `useRecommended` passe à faux (l. 1037-1038) et la carte,
le compte et les kWh affichés sont ceux d'une pose à 30°. Puis `reenterCustomLayout` recopie ce 30° dans le verrou.
Même chose après réouverture d'une pose libre enregistrée en pente (`geometry.tiltDeg` = la pente) puis passage au
plat. Correction minimale : ne pas figer `tiltDeg` quand `plan.flush` (pose affleurante) — ou garder le type de toit
dans `PoseLibreFigee` et n'appliquer l'inclinaison qu'au même type.

### Collage (layoutEditor.ts)

`collerSelection() || collageJoue` : la priorité de `?:` donne bien `presse === 'copier' ? copierSelection() :
(collerSelection() || collageJoue)` ; un collage refusé arrête la propagation, « rien à coller » remonte comme avant.
TIENT pour cette partie (test `layoutEditor.test.ts` vert).

## 407b9712c (ACAL554 / ACAL1527) — TIENT

- Appelants de `hydrateLayout` (grep `apps/web/src`, `frontend/src`, hors tests) : `roof-tool-pro11.ts:2130` (démarrage,
  `true`), `:2641` (`loadArea`, défaut `false`), `:3395`, `:3449`, `:4097`, `:4135`, `roofPro11/barreSelection.ts:90`
  (tous `'free'` sans 4e argument, gestes du même document : `false` correct). `frontend/src` : aucun appel.
- Ouverture d'un AUTRE dossier : l'hydratation n'a lieu qu'au boot (`roof-tool-pro11.ts:1845-1849`), et le boot React
  recharge la page si un atelier a déjà booté (`useAtelierBoot.js:211-214`) : `createWorkshopHistory()` neuf
  (layoutEditor.ts:1125). Ctrl+Z ne peut pas ramener la pose d'un autre client. Le passage de `true` au démarrage est
  donc redondant mais juste.
- `setLayoutMode` (layoutEditor.ts:1773) vide toujours l'historique à l'ouverture d'une session de disposition non
  hydratée, désormais avec ↶ / ↷ resynchronisés.
- Non vérifié (OPTIONNEL, pas un constat) : « Voir » ne vidant plus l'historique, un Ctrl+Z après un changement de pan
  restaure `activeAreaId`, contour et réglages du pan d'avant via `applyWorkshopSnapshot` puis `recalc()` ; la cohérence
  des autres états par pan (cible, sens choisi) après ce retour n'a pas été rejouée. Avant le pli, l'historique
  survivait déjà à « Voir » vers un pan sans pose enregistrée ou en pose libre (seule la branche réseau le vidait).

## c7a884a11 (ACAL574) — TIENT

ACAL574 (`PLAN_AUDIT_CALEPINAGE.md:1128`) : « When … il change son module ou son inclinaison/azimut (re-pavage) …
Then chaque geste est refusé SANS rien écrire avec le motif de `motifPanExistant` … décochez « Pan existant » pour le
modifier ». Refuser la pente et l'azimut d'un pan `existant` est donc le texte même ; la correction passe par le geste
nommé (décocher). Aucun pan « existant » dont la pente devrait rester modifiable selon le texte. `motifPanExistant`
rend `null` sans la clé (panExistant.ts:125-127) : un pan sans `existant` se comporte comme avant. Gardes relues :
`roof-tool-pro11.ts:3675/3684/3692/3702/3717` (`penteRefusee`) et `:3742` (`gesteCurseurPente`). Le bouton
« inclinaison recommandée » (l. 3951) n'est pas gardé ici mais `liveResolveFlat` refuse en tête (`refusPanExistant`,
optimizer.ts:1033).

## 085c6a2f6 (R67 rowHtml) — À REPRENDRE

Le pli unifie bien la ligne et le total de la fenêtre des pans (`zones.ts::kwcDeLaPose`) ; le tableau par pan et
l'en-tête de bâtiment (`panStats.ts::computePanStats`, l. 99) donnent le même nombre dans le cas courant.

### Constat de justesse 2 (antérieur, que le pli recopie dans la ligne)

`zones.ts::kwcDeLaPose` (l. 593-597) et `zones.ts::moduleDuPan` (l. 1180) résolvent le module du pan dans
`catalogueAtelier.choisissables` SEUL, alors que la carte (`optimizer.ts::moduleDuPanActif`, l. 459-463) et le
panneau de disposition (`layoutEditor.ts:1310-1316`) le résolvent dans `catalogueAvecModulesDuDocument(…,
ctx.modulesDuDocument)` (ACAL30 : modules du document absents du catalogue de la société, produit archivé).
Scénario : dossier rouvert dont un pan porte un module archivé de 710 W (présent dans `modules[]` du document, plus au
catalogue), 10 panneaux : la carte dit « 10 × 710 W » et 7,1 kWc ; la ligne du pan (nouveau code), le total et le
tableau retombent sur `r.kwc` (solveur, module par défaut) → 7,2 kWc. Deux nombres pour la même valeur, et la promesse
du pli (« la ligne d'un pan dit le kWc de son module ») est fausse dans ce cas. Pas une régression (la ligne disait
déjà 7,2), mais un chiffre faux affiché. Correction : résoudre dans le même catalogue effectif que la carte.

Les autres affichages relus (`chiffresVariante.ts:133/138`, `tailleAuto.ts:55`, `panStats.ts:372/391` tableau du site
tracé) passent par `kwcDuPan` du module du pan ; non rejoués à l'écran.

## Non vérifié

- Aucun geste à l'écran (pas de pile) : constats 1a, 1b et 2 établis par lecture du code, non exécutés.
- Pas de test écrit pour 1a / 1b / 2 (interdit d'écrire hors du rapport).

A REPRENDRE: 0243dd550 085c6a2f6
