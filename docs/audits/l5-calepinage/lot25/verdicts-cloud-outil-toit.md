# Verdicts cloud — zone outil-toit (calepinage lot 25)

Session cloud « preuves par test », 15/12/2026. Code jugé sur `origin/main` 19b2535bc ; les tâches 1752, 1753, 2051, 2068, 2069, 2072, 2074, 2080, 2081 sur `origin/dev-lot25` 2909ce1b8b. Tests écrits : branche `cloud/tests-outil-toit`.

## Totaux (10 tâches jugées sur 88)

| Verdict | Nombre |
|---|---|
| DÉFAUT | 2 |
| TEXTE | 0 |
| TEST À ÉCRIRE | 1 |
| ÉCRAN | 4 |
| TEST NOMMÉ | 3 |

Un verdict composé porte le verdict le plus défavorable de ses clauses ; le détail clause par clause est plus bas.

## Défauts (à part)

| Tâche | Gravité / verdict | Défaut |
|---|---|---|
| ACAL1902 | DÉFAUT | Pose vivante et tableau suivent les retraits saisis (test vert, mutant rouge) mais un clic sur une ligne repave à 0,50 m (`matrix.ts::renderMatrixRow` l. 252) : à 2 m la ligne dit 0–1 panneau, la pose en dessine 5–7 (sonde exécutée). |
| ACAL2067 | DÉFAUT | Non livré : `tsc --noEmit -p tsconfig.json` signale toujours `mapDraw.ts(598,86) TS2345` (`opacityPropFor` rend `string`) ; mineur, hors de la porte CI (`tsconfig.check.json` = `src/lib` seul). |

## Tableau

| Tâche | Verdict | Preuve, geste ou défaut |
|---|---|---|
| ACAL1902 | DÉFAUT | Pose vivante et tableau suivent les retraits saisis (test vert, mutant rouge) mais un clic sur une ligne repave à 0,50 m (`matrix.ts::renderMatrixRow` l. 252) : à 2 m la ligne dit 0–1 panneau, la pose en dessine 5–7 (sonde exécutée). |
| ACAL1903 | TEST À ÉCRIRE | Nombre et production du maximum = ce que « + » pose (optimizer.test.ts::ACAL1903, mutant cibleProduction.ts:58 rouge) ; manque : le sens de la pose après « + » = sens annoncé, et le cas module 710 W. |
| ACAL1921 | ÉCRAN | Chemin de relecture prouvé en jsdom (shadingUi.test.ts::ACAL1921 garde, mutant l. 1663 rouge) mais appel manuel de `rafraichirOmbres` ; le champ vide vu sur 2051 n'est pas expliqué : rejouer saisie 98 → enregistrer → F5 en direct. |
| ACAL1944 | ÉCRAN | « Chaîne 1 » (scene3d.test.ts::T4-X7-015, 4 modules en 1 chaîne) et pastille « Onduleur » (electrique3d.test.ts::ACAL1944, mutant l. 542 rouge) prouvés ; reste la carte réelle sur GPU, 1440 × 900, calepinage 1969 à côté de Electrique.dc.html. |
| ACAL1947 | TEST NOMMÉ | shadingUi.test.ts::ACAL1947 « pan « Zone 1 » (id z1)… dit « chaîne 2 » » ; mutant `label || id` à shadingUi.ts:1318 exécuté, rouge sur 4 tests. |
| ACAL1966 | TEST NOMMÉ | motifPanVide.test.ts::ACAL1966 « anneau vide + contour du pan… 1,50 m de large » et « A — 6 × 3 m, retraits d'arête » ; mutant `contour = pack.ringENU` (motifPanVide.ts:55) exécuté, rouge sur 2 tests. |
| ACAL1984 | ÉCRAN | Cause écrite et verre sans vernis en ERP prouvés par modèle (scene3d.test.ts::ACAL1408 « couleur rendue… pas noire », mutant clearcoat l. 1016 rouge) ; la teinte réelle des 11 panneaux (Panneaux puis Électrique) reste à voir sur GPU, calepinage 2030, 1440 × 900. |
| ACAL2032 | TEST NOMMÉ | optimizer.test.ts::ACAL2032 (toit rétréci, module plus large, obstacle : `fautes` vides + phrase « gardés / déplacés / retiré ») et ACAL1528 (relu = enregistré) ; mutant panExistant.ts:75 exécuté, rouge sur 3 tests. |
| ACAL2042 | ÉCRAN | Ordre des calques au-dessus de la 3D, trait 2 px or et coins aux jetons clair/sombre prouvés (zones.test.ts « contour du toit en or plein… », mutant cotesAretes.ts:153 rouge) ; fidélité aux maquettes Main / ToitSombre à voir en direct, calepinage 1927, 1440 × 900. |
| ACAL2067 | DÉFAUT | Non livré : `tsc --noEmit -p tsconfig.json` signale toujours `mapDraw.ts(598,86) TS2345` (`opacityPropFor` rend `string`) ; mineur, hors de la porte CI (`tsconfig.check.json` = `src/lib` seul). |

## Détail par tâche

### ACAL1902 — DÉFAUT
- Clauses : C1 plat 3 × 1,5 m à 0,8 m ⇒ 0 panneau (pose) ; C2 idem 0 dans chaque ligne du balayage ; C3 plat 10 × 7 m à 2 m ⇒ moins que sans retrait ; C4 chaque ligne de « Comparer les poses » note le même compte que la pose ; C5 note « Aucun module : le retrait de rive … » ; C6 Persistance : `setbacksM` relu (`prefill.ts`) redonne les mêmes comptes ; C7 (code net) plus de `PERIMETER_SETBACK_M` dans le balayage.
- Code : `apps/web/src/scripts/roofPro11/optimizer.ts:430` (`setbacksForMargin`) ; `matrix.ts:312` (`recomputeMatrix` passe `setbacksM`) ; MAIS `matrix.ts:87` (`anneauPose`) et `matrix.ts:252` (`renderMatrixRow` : `const setbackM = r.margin === 'keep' ? PERIMETER_SETBACK_M : 0;`) pavent toujours au retrait par défaut, sans les retraits saisis.
- Preuve : `apps/web/src/scripts/roofPro11/optimizer.test.ts::ACAL1902 — un retrait saisi retire des panneaux (pose et balayage)` (vert, 3 tests) — C1+C2 : `expect(await poser(3, 1.5, 0.8)).toEqual({ pose: 0, balayage: 0 })` ; C3 : `expect(deux.pose).toBeLessThan(defaut.pose)` ; C4 (partiel : max du balayage = pose) : `expect(deux.pose).toBe(deux.balayage)`. C5 : `optimizer.test.ts::ACAL1504 — la note sans besoin dit la cause…` `toMatch(/^Aucun module : le retrait de rive \(0,80 m de chaque côté\) ne laisse/)`. C6 : seul l'aller-retour de la clé est testé (`prefill.test.ts::CAL76`), pas « mêmes comptes ».
- Mutant : optimizer.ts:431 `margin === 'keep' ? keepSetbacks() :` → `margin === "keep" ? undefined :` — EXÉCUTÉ, rouge sur « plat 10 × 7 m, retraits 2 m : moins de panneaux… ».
- DÉFAUT (gênant) : clic sur une ligne de « Comparer les poses » (`matrix.ts::renderMatrixRow`, l. 252) repave à 0,50 m au lieu des retraits saisis. Sonde exécutée (fichier de test temporaire, supprimé) : plat 10 × 7 m, `setbacksOf: () => uniformSetbacks(2)`, `recomputeMatrix()` puis `renderMatrixRow(ligne)` sur les 5 premières lignes « marge gardée » ⇒ [compte noté, compte posé] = [0,6], [1,6], [0,7], [1,7], [0,5]. La ligne dit 0 ou 1 panneau, la pose dessinée en montre 5 à 7. C4 et C7 faux.
- Reste : après correction, test à ajouter dans `matrix.test.ts` (321 l.) : même montage que « Demande croisée — recomputeMatrix passe retraits… », `renderConfig: (o) => poses.push(o.grid.count)`, attendu `poses[i] === ligne.placedCount` pour chaque ligne ; mutant : remettre `PERIMETER_SETBACK_M` l. 252 ⇒ rouge. C6 : fiche dans `prefill.test.ts` (relire un document avec `setbacksM` 2 m puis poser ⇒ même compte).

### ACAL1903 — TEST À ÉCRIRE
- Clauses : C1 la phrase « au plus N » dit le nombre que « + » atteint (pas 16) ; C2 elle dit la production de ce maximum ; C3 la pose, une fois « + » au bout, bascule au sens annoncé (celui qui donne le plus) ; C4 cas du constat : plat 12 × 8 m, module 710 W, cible 5, objectif 40 000.
- Code : `apps/web/src/scripts/roofPro11/optimizer.ts:603` (`maxSensCarte` : gagnant vivant sans plafond, re-pavé) ; `cibleProduction.ts:40` (`maxDuSolveur`), `cibleProduction.ts:52` (`cibleDepuisCarte`).
- Preuve : `apps/web/src/scripts/roofPro11/optimizer.test.ts::ACAL1903 — « Production visée » : le maximum est celui que « + » atteint` (6 tests verts) — C1 : l. 488 `expect(r.panneaux).toBe(atteint)` (`atteint` = compte dessiné par `renderScene` après « + ») ; C2 : l. 489 `expect(r.maxKwhAn).toBe(Math.round(a.opt.etatCarte()!.kwhParPanneau * atteint))` et l. 490 début de phrase. Sonde exécutée (ligne temporaire, retirée) : module par défaut ⇒ `[27, 27, "portrait", "Le toit donne au plus … kWh/an avec 27 panneaux en portrait (estimation)."]` : la règle tient.
- Mutant : cibleProduction.ts:58 `max?.n ?? e.tiennent, clamp` → `e.tiennent, clamp` — EXÉCUTÉ, rouge sur 4 tests dont « 12 × 8 m, cible 5 : « au plus N » = le compte que « + » pose… ».
- Reste : C3 non testé (aucune assertion ne compare le sens de la grille dessinée après « + » au `r.sens` de la phrase) ; C4 joué avec le module par défaut (27), pas 710 W. Fiche : `optimizer.test.ts` a 2 401 lignes ⇒ module voisin `cibleAuto.test.ts` (192 l.), recopier le montage `atelier` (plat 12 × 8 m, cible 5) ; `renderScene: (p, grille, …, n) => { pack = p; grid = grille; }` ; après `plus()` attendu `grid === (r.sens === 'portrait' ? pack.portrait : pack.landscape)` et `phraseCible(r)` contient ` en ${r.sens === 'portrait' ? 'portrait' : 'paysage'}` ; variante avec un module 710 W au document (`modulesDuDocument` + `activeArea().moduleId`). Mutant : `maxDuSolveur` rend `sens: 'landscape'` en dur ⇒ rouge.

### ACAL1921 — ÉCRAN
- Clauses : C1 un seuil 98 % saisi puis enregistré se relit dans « Accès solaire minimal (%) » après rechargement ; C2 Persistance : `optimisation.seuilAccesSolaire` du document.
- Code : `apps/web/src/scripts/roofPro11/shadingUi.ts:1623` (`syncSeuilUi`), appelé par `rafraichirOmbres` (l. 1663) ; `apps/web/src/scripts/roof-tool-pro11.ts:1932` (`appliquerHydratation` : `if (h.shadeObstructions !== undefined) shadingUi.rafraichirOmbres()`).
- Preuve (partielle) : `apps/web/src/scripts/roofPro11/shadingUi.test.ts::ACAL1921 — garde : le boot d'un document relit le seuil d'accès solaire` (vert) — `expect(h.shadeObstructions).toEqual([])` puis `expect(champ.value).toBe('98')` après `ui.rafraichirOmbres()` appelé À LA MAIN. Le test le dit lui-même : « GARDE du chemin de relecture, pas une preuve de correctif » ; la cause du champ vide vu en direct (calepinage 2051) n'est pas trouvée (en-tête BLOCKED : « cause non confirmée… reproduction en direct requise »). Le vrai boot (`initRoofToolPro8` → `appliquerHydratation`) n'est pas joué.
- Mutant : shadingUi.ts:1663 `syncSeuilUi(); // ACAL548` → mis en commentaire — EXÉCUTÉ, rouge sur « document (seuil 98 %, aucune ombre tracée) … lit 98 » (attendu 98, reçu vide).
- Reste : geste — ERP, atelier calepinage, écran 1440 × 900, calepinage 2051 (ou un plat neuf avec au moins un pan) ; saisir 98 dans « Accès solaire minimal (%) », quitter le champ, Enregistrer, recharger la page (F5), ouvrir le même panneau : le champ doit lire « 98 ». Si vide : relever l'ordre réel `semerOptimisationDepuisDocument` / `createShadingUi` / `appliquerHydratation` dans le boot devis. Refaire aussi sur un plan sans emplacement (hors périmètre, à noter).

### ACAL1944 — ÉCRAN
- Clauses : C1 4 panneaux en une chaîne ⇒ « Chaîne 1 » posé sur la carte de l'étape Électrique ; C2 pastille « Onduleur » sur l'onduleur ; C3 « comme la maquette » `Electrique.dc.html`, sur la carte RÉELLE (GPU).
- Code : `apps/web/src/scripts/roofPro11/electrique3d.ts:494` (`etiquettesChaines`), `electrique3d.ts:542` (`creerMarqueur` : pastille `#0c1335` pour l'onduleur) ; branchement `scene3d.ts:2749` (`poserEtiquettesChaines`).
- Preuve (logique) : C1 — `apps/web/src/scripts/roofPro11/scene3d.test.ts::T4-X7-015 — la case Électrique redit les étiquettes « Chaîne n »… > case cochée : « Chaîne 1 » et la teinte…` : scène réelle (sans GL), 4 modules `PAN-A#1..4` en chaîne 1 ⇒ `expect(etiquettes(couche)).toHaveLength(1)` (texte commençant par « Chaîne ») ; et `electrique3d.test.ts::ACAL1944 … > une pilule par chaîne servie…` `expect(groupe.children.map((e) => e.userData.texte)).toEqual(['Chaîne 1', 'Chaîne 2'])`. C2 — `electrique3d.test.ts::ACAL1944 … > l'onduleur posé porte la pastille « Onduleur »…` `expect([ond.userData.texte, ond.userData.pastille]).toEqual(['Onduleur', '#0c1335'])`.
- Mutant : electrique3d.ts:542 `equipement.type === 'onduleur' ? '#0c1335' : null` → `null` — EXÉCUTÉ, rouge sur « l'onduleur posé porte la pastille « Onduleur »… ».
- Reste : C3 à l'œil. Geste : machine avec carte graphique (Chrome), 1440 × 900, calepinage 1969 (ou 4 panneaux affectés à une chaîne et un onduleur posé), étape Électrique, case « Électrique » cochée ; capture à côté de `docs/audits/l5-calepinage/maquettes-v2/Electrique.dc.html` : pilule blanche « ● Chaîne 1 » au nord du champ, pastille « Onduleur » sur l'onduleur, panneaux teintés de la couleur de la chaîne.

### ACAL1947 — TEST NOMMÉ
- Clauses : C1 pan « Zone 1 » d'identifiant `z1` avec une chaîne affectée ⇒ l'info-bulle d'un module dit sa chaîne (preuve prévue : « API seulement — test de rendu de l'info-bulle »).
- Code : `apps/web/src/scripts/roofPro11/shadingUi.ts:1318` (`moduleShadeTooltip` : `identifiantsModulesParCellule(..., clePanAffectation(aire, ctx.activeAreaId))`).
- Preuve : `apps/web/src/scripts/roofPro11/shadingUi.test.ts::ACAL1947 — info-bulle d'un module d'un pan au libellé ≠ identifiant > pan « Zone 1 » (id z1), module z1#1 en chaîne 2 ⇒ l'info-bulle dit « chaîne 2 »` — C1 : `expect(ui.moduleShadeTooltip(0)).toContain('chaîne 2')` (zone `{ id: 'z1', label: 'Zone 1' }`).
- Mutant : shadingUi.ts:1318 `clePanAffectation(aire, ctx.activeAreaId)` → `String(aire?.label || aire?.id || "")` — EXÉCUTÉ, rouge sur les 4 tests du bloc ACAL1947.
- Reste : rien (le survol réel est renvoyé à la recette par le texte).

### ACAL1966 — TEST NOMMÉ
- Clauses : C1 un pan dont l'anneau posable est vide ⇒ la note nomme le retrait et la largeur RÉELLE du pan (ou dit qu'il ne reste rien), jamais « 0,00 m sur 0,00 m » ; C2 l'assertion existante « ne laisse que 0,00 m sur 1,50 m de large » reste verte.
- Code : `apps/web/src/scripts/roofPro11/motifPanVide.ts:51` (`mesurerPanVide` : contour du pan si l'anneau est vide), `motifPanVide.ts:80` (`causeDuPanVide`) ; appelants `optimizer.ts:624` et `statutPanVide.ts:21` passent `contourPanENU(...)`.
- Preuve : `apps/web/src/scripts/roofPro11/motifPanVide.test.ts::ACAL1966 — pan vide, anneau posable et retraits d'arête` — C1 : « anneau vide + contour du pan… » `expect(m.message).toBe('Aucun module : le retrait de rive (0,80 m de chaque côté) ne laisse aucune surface posable sur ce pan de 1,50 m de large')` ; « anneau posable vide sans contour… » `expect(m.message).not.toContain('0,00 m sur 0,00 m')` ; « A — pan 6 × 3 m, retraits d'arête 1,60 m… » (vraie chaîne `anneauPosableParArete` → `packConfig`) : `…ne laissent aucune surface posable sur ce pan de 3,00 m de large`. C2 : sonde sur le chemin d'écran (`optimizer.test.ts::ACAL1504`, plat 3 × 1,5 m à 0,8 m) ⇒ « Aucun module : le retrait de rive (0,80 m de chaque côté) ne laisse que 0,00 m sur 1,50 m de large. » (largeur réelle).
- Mutant : motifPanVide.ts:55 `const contour = anneauVide && ringPanENU && ringPanENU.length >= 3 ? ringPanENU : pack.ringENU;` → `const contour = pack.ringENU;` — EXÉCUTÉ, rouge sur « A — pan 6 × 3 m… » et « anneau vide + contour du pan… ».
- Reste : rien. Note : la phrase dit « aucune surface posable » et non « aucun anneau posable » (mot interne refusé par ACAL1504, et le texte admet « ou ») ; le test vit dans `motifPanVide.test.ts`, pas `optimizer.test.ts` comme prévu (module existant, acceptable).

### ACAL1984 — ÉCRAN
- Clauses : C1 établir la cause des panneaux noirs ; C2 sur 11 panneaux, chaque panneau porte la teinte de son ensoleillement (étape Panneaux) ; C3 puis la couleur de sa chaîne (étape Électrique) ; C4 comme les maquettes, sur machine à carte graphique (sinon cause écrite).
- Code : `apps/web/src/scripts/roofPro11/scene3d.ts:1015` (`materiauVerre` : `clearcoat: erp ? 0 : 1`) ; `oeilCamera.ts` (`poserOeil`, `verreEtOeilAtelier`) ; `scene3d.ts::ecrireTeintesPanneaux` (gain `GAIN_TEINTE_PANNEAU`).
- Preuve (logique, modèle) : C1 cause écrite dans `scene3d.test.ts` l. 632-635 (vernis + œil à l'origine ⇒ Fresnel = 1). `scene3d.test.ts::ACAL1408 … > la couleur rendue d'un panneau non ombré n'est pas noire…` : `expect(lum(rendu(erp, …))).toBeGreaterThan(0.3)` et `expect(erp.clearcoat).toBe(0)` — mais `rendu` est une formule recopiée du shader dans le test, pas un rendu. `scene3d.test.ts::ACAL1984 — l'œil de la caméra de la couche est celui de la carte` : `poserOeil` retrouve l'œil (`distanceTo < 1e-6`). Teinte de chaîne gainée : « la teinte de chaîne (setStringColoring, même canal) est gainée… ».
- Mutant : scene3d.ts:1016 `clearcoat: erp ? 0 : 1,` → `clearcoat: 1,` — EXÉCUTÉ, rouge sur « la couleur rendue d'un panneau non ombré n'est pas noire… » et « LOT 6 — teinteAccesVisible… ».
- Reste : C2–C4 ne se jugent qu'au rendu GPU. Geste : machine avec carte graphique, Chrome, 1440 × 900, calepinage 2030 (11 panneaux simulés) ; étape Panneaux : chaque panneau teinté par son accès solaire (bleu nuit → or), aucun noir plein ; puis étape Électrique : couleur de la chaîne ; captures à côté de `Panneaux.dc.html` et `Electrique.dc.html`. Vérifier aussi que le site public `/devis/mon-toit` garde son verre vernis (inchangé).

### ACAL2032 — TEST NOMMÉ
- Clauses : C1 toit changé ⇒ chaque panneau libre garde sa place ou la phrase dit combien sont déplacés/retirés, aucun hors du pan ; C2 idem après changement de module ; C3 idem après changement d'obstacle ; C4 Persistance : `freeState` relu après enregistrement.
- Code : `apps/web/src/scripts/roofPro11/panExistant.ts:58` (`tenirPoseLibre`), `panExistant.ts:90` (`phrasePoseLibreTenue`) ; appel `layoutEditor.ts:1643` (`reenterCustomLayout`, branche libre) ; entrée `roof-tool-pro11.ts:2240-2246` (`recalc` capture `occupiedCenters()` et `origineAvant` aussi en placement libre).
- Preuve : `apps/web/src/scripts/roofPro11/optimizer.test.ts::ACAL2032 — placement libre : la pose tenue suit un changement de toit, de module, d'obstacle` (6 tests verts, vrai `createLayoutEditor`) — C1 « toit rétréci (12 → 8 m)… » : `expect(fautes(ctx)).toEqual([])` + note « 2 panneaux gardés à leur place, 4 déplacés… » ; C2 « module plus large (2 → 3,6 m)… » : `fautes` vide + note « 4 … gardés, 2 déplacés » ; C3 « obstacle posé sur un panneau… » : note « 1 déplacé », puis sans place « 1 retiré (plus de place sur le toit) ». C4 : `optimizer.test.ts` (ACAL1528, l. 2236-2242) `serializeLayout` puis `hydrateLayout(..., 'free')` ⇒ `expect(relu.editeur.freePanels().map(...)).toEqual(geo!.panels.map(...))`.
- Mutant : panExistant.ts:75 `(tient(q) ? gardes.panels : aReposer).push(q);` → `gardes.panels.push(q);` — EXÉCUTÉ, rouge sur les 3 tests C1, C2, C3.
- Reste : rien de bloquant. Réserve : le test rejoue `recalc` par sa fonction `recalculer` (mêmes trois pas que roof-tool-pro11.ts:2240-2246) ; le « changement de module » est un plan re-pavé à 3,6 m, pas un vrai choix de module (la capture 1440 × 900 prévue reste à la recette).

### ACAL2042 — ÉCRAN
- Clauses : C1 toit plat 12,4 × 8,1 m, étape Toit en Plan : contour en trait or plein de 2 px AU-DESSUS du toit ; C2 quatre poignées de coin rondes, fond de surface, filet or (jetons `--cal-action`, `--cal-or-trait`, `--cal-surface`) ; C3 thème clair et sombre ; C4 aucun sommet ne bouge ; C5 « comme les maquettes Main / ToitSombre ».
- Code : `apps/web/src/scripts/roofPro11/cotesAretes.ts:121` (`monterCotesAretes` : calque `CONTOUR` 2 px, l. 132-133 ; remontée au-dessus de `rp9-3d` à chaque `idle`, l. 153-155) ; `cotesAretes.ts:67` (`styleContour` : jetons du thème, cercles des coins).
- Preuve (logique) : `apps/web/src/scripts/roofPro11/zones.test.ts::… > contour du toit en or plein au-dessus de la 3D, poignées de coin aux jetons du thème` (vert) — C1 : `expect(ordre.slice(ordre.indexOf('rp9-3d'))).toEqual(['rp9-3d', CALQUE_CONTOUR, 'rp9-pts', CALQUE_COTES])`, `line-width` 2, `line-color` `rgb(226, 181, 74)`, contour = pan choisi seul ; C2+C3 : `circle-color` / `circle-stroke-color` = `rgb(255, 255, 255)` / `rgb(201, 154, 43)` en clair puis `rgb(18, 26, 63)` / `rgb(226, 181, 74)` en sombre. C4 : aucune assertion (le code n'écrit que des calques ; aucun sommet n'est touché à la lecture, non prouvé par test).
- Mutant : cotesAretes.ts:153 `const voulus = [CONTOUR, COINS, CALQUE_COTES]` → `const voulus = [CALQUE_COTES]` — EXÉCUTÉ, rouge sur « contour du toit en or plein au-dessus de la 3D… ».
- Reste : C5 à l'œil. Geste : Chrome, 1440 × 900, calepinage 1927 (plat 12,4 × 8,1 m), étape Toit, vue Plan, outil Sélection ; capture en thème clair puis sombre, à côté de `docs/audits/l5-calepinage/maquettes-v2/Main.dc.html` et `ToitSombre.dc.html` : trait or plein 2 px visible par-dessus la dalle, 4 poignées rondes (fond surface, filet or) ; noter les sommets du document avant / après (identiques).

### ACAL2067 — DÉFAUT
- Clauses : C1 `tsc --noEmit` ne signale plus `mapDraw.ts(598,86)` ; C2 type seul, aucun changement de comportement.
- Code : `apps/web/src/scripts/roofPro11/mapDraw.ts:217` (`opacityPropFor(type): string | null`, type de retour inchangé) ; appel `mapDraw.ts:597-598` (`map.setPaintProperty(layerId, prop, state.opacite)`).
- Preuve : `cd apps/web && npx tsc --noEmit -p tsconfig.json` sur 19b2535bc ⇒ `src/scripts/roofPro11/mapDraw.ts(598,86): error TS2345: Argument of type 'string' is not assignable to parameter of type 'keyof AllPaintProperties'.` (sortie complète : `/tmp/claude-0/s/534931659987/scratchpad/p4-tsc.txt`, l. 179). La tâche est `[ ]` : aucun code livré (derniers commits sur mapDraw.ts : 4ac867b88d, aa23c9efca, sans rapport).
- Mutant : sans objet (la preuve est `tsc`).
- Reste : DÉFAUT mineur — l'erreur est toujours là ; elle ne casse pas la CI car `npm run check` lance `tsc -p tsconfig.check.json`, qui n'inclut que `src/lib/**` (pas `src/scripts`). Correction attendue : `opacityPropFor` rend une union littérale (`'fill-opacity' | 'line-opacity' | …`) ou `keyof AllPaintProperties | null`, puis rejouer la commande ci-dessus filtrée sur `mapDraw.ts` (zéro ligne).

