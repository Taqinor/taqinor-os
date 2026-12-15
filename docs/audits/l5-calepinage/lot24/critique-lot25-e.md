# Critique lot25-e — 4dd9d196c + 9cf0d9015 (`origin/lot25/clavier-carte`)

Lecture : `git show origin/lot25/clavier-carte:<chemin>` dans `suspicious-pasteur-9b857a` (après `git fetch -q origin`).
Diff produit : `git diff 4dd9d196c~1 9cf0d9015` sur `clavier.ts`, `mapDraw.ts`, `layoutEditor.ts`, `calageFondUi.test.ts`.
Tests : `git archive origin/lot25/clavier-carte apps/web frontend/src/features/calepinage backend/django_core/apps/calepinage/contract_samples`
dans le scratchpad, jonction `node_modules` vers `C:\dev\taqinor-nm-lot24\frontend\node_modules`, config vitest minimale,
tsconfig de la COPIE remplacé par un minimal (le `extends astro/tsconfigs/strict` est introuvable hors du dépôt).

## Exécution
- `vitest run clavierEcran.test.ts clavier.test.ts layoutEditor.test.ts calageFondUi.test.ts` : **4 fichiers, 152/152 verts** (run2.log).
  (Un premier passage avait 5 échecs, tous environnementaux : `RaccourcisAtelier.helpers.js` et `backend/django_core` absents de la copie. Une fois ces fichiers ajoutés, tout passe.)
- **Mutant Q6** : `mapDraw.ts` remis à `4dd9d196c~1` dans la copie → **5 rouges** : `calageFondUi` « le bandeau d’aide… »
  + 4 cas de `clavierEcran` (Suppr 2 sélectionnés, sans sélection, « au moins un panneau », obstacle sélectionné). Le test protège bien le correctif. Fichier restauré ensuite (`diff --strip-trailing-cr` vide).
- Contre-épreuves (fichier de copie `clavierCritique.test.ts`, 5/5 verts, sortie console) :
  - Suppr sur 2 panneaux puis Ctrl+Z → 4 panneaux, note « Action annulée — 4 panneaux posés. », `defaultPrevented` vrai.
  - Seconde frappe Suppr : rien de plus n'est retiré, note « Aucun panneau sélectionné… », l'écran n'est pas appelé.
  - Sélection `[0,0,1,99]` → « Supprimé — 2 panneaux. », 2 retirés réellement : N = nombre réel.
  - Échap en pose, sans sélection : aucune annonce, aucune note, rien n'est bloqué.
  - « ? » en pose → « 4 raccourcis disponibles : ? (ou F1)… ; Alt + glissé… ; Alt + molette… ; Alt + clic… ».

## Verdicts par question
1. **TRACÉ inchangé : ok.** Le contour n'est pas fermé, `layoutMode` est faux, le mode reste 'trace'. `supprimer: () => (ctx.closed ? null : annuler())` (`mapDraw.ts::gestesTrace`)
   est identique à l'ancien `annuler` tant que le contour est ouvert. Retour arrière, Entrée et Échap ne changent pas. Ctrl+Z n'est pas dans `PLAN_CLAVIER` (portée 'disposition', `raccourcisAtelier.ts`) : le diff ne change pas son routage. Test « le TRACÉ en cours garde Suppr » vert.
   **Cas `layoutMode` vrai pendant qu'on trace un nouveau pan : non trouvé.** `clearEditorState` (rtp l.2476-2559) remet `closed=false` ET `layoutMode=false`. La sélection d'un pan (l.2609/2631) fait de même. `recommencerDepuisTraceClient` met `closed=false` puis appelle `close()` dans le même appel. Le bouton bascule vit dans `layoutWindowEl`, masqué si `!ctx.closed` (`layoutEditor.ts` l.1323). Je n'ai pas exploré toutes les entrées de `ctx.layoutMode` côté hydratation. Le risque reste résiduel et sans preuve.
   **Effet de bord réel (F1)** : en pose, Échap n'est plus résolu par le tracé (`clavier.ts::agitEn` : en 'pose', seule `aide` agit). Un « Caler le fond » ouvert en pose ne s'abandonne donc plus à Échap. Avant, `gestesTrace().sortir` appelait `annulerCalageFond()`. La pastille de calage n'a aucune garde de pose (`mapDraw.ts` l.1381-1384), et l'Échap de `layoutEditor` ne touche pas au calage. Constat de lecture seulement, non rejoué.
2. **Suppr en pose et l'écran React : ok.** L'écran (`roof-tool-pro11.ts::raccourcisAtelier.supprimer`) supprime l'obstacle si `ctx.selectedObsId`, sinon `removeCells(selection())`. Il ne supprime jamais de pan.
   `layoutEditor` s'efface si `ctx.selectedObsId` ou `isObstacleMode()` : l'écran garde l'obstacle. Le cas est testé, l'écran est appelé une fois.
   Deux suppressions pour une frappe : impossibles. `stopPropagation` sur `document` arrête la bulle avant l'écouteur `window`, et `mapDraw` décline (contour fermé). Le test vérifie que l'écran n'est pas appelé.
   Champ de saisie : garde `saisie` (input, textarea, select, contentEditable), testée, rien n'est supprimé.
   Dialogue : `dialogueOuvert()` est plus strict que `dialogueParDessus` : il compte aussi un dialogue qui contiendrait l'atelier. C'est sans effet ici : le tiroir `.cal-coque-avance` n'a pas de `data-state` (`CoqueAtelier.jsx` l.446). L'aide-mémoire React (`role="dialog"` sans `data-state`) n'est vue par aucune des deux gardes, comme avant.
3. **N : ok.** `removeCells` → `retirerPanneauxPoses` (`freeLayout.ts` l.688) rend `removeFreePanels`, et la grille rend `cibles.length` après filtrage des cases occupées. Ctrl+Z rend les panneaux (`recordFreeHistory`/`recordHistory` → `workshopHistory`), rejoué plus haut. Le cas de la grille (hors placement libre) est lu, pas rejoué.
4. **Page publique : ok, avec une réserve.** Ctrl+C/V/Z/Y, flèches, Échap et Suppr sont servis par `layoutEditor` (sans React). Suppr supprime désormais en pose, alors qu'avant il n'y avait qu'une note étrangère. Pertes :
   F1 ci-dessus (Échap ne ferme plus le calage). En outils obstacle, zone ou mesure, Suppr ne dit plus « pas disponible » (`modes:['trace']`) et devient muette sur la page publique.
   **F2** : l'aide « ? » en pose annonce « 4 raccourcis disponibles » sans Suppr, Ctrl+Z/Y, Ctrl+C/V, flèches ni Échap, qui agissent pourtant (sortie ci-dessus). L'aide ne dérive plus du clavier réel du mode (ACAL414/CALX128). Avant, elle listait les touches du tracé, fausses en pose : c'est une autre inexactitude, pas une régression nette.
5. **`calageFondUi.test.ts` : modification légitime.** La chaîne épinglée suit le renommage `modeClavierCourant` → `modeClavierEffectif()`, et le contrat (« l'aide sert les deux tables ») reste affirmé. Le mutant Q6 la fait rougir. Une chaîne de source reste une preuve faible, mais elle n'a pas été affaiblie.
6. **Mutant : rouge**, voir Exécution (5 échecs sans le correctif de `mapDraw.ts`).
7. **D7, confirmé en partie.** « Exprès » est vrai : `obstaclesUi.ts::gesteSommet` (doc : « en mode obstacle / disposition, aucun geste sommet n'existe ») et `tryBeginVertexMove` l.1729 `if (!ctx.closed || ctx.obstacleMode || ctx.layoutMode) return false;`. « En silence » est vrai : `return false`, sans `setStatus`.
   **Inexact** sur « en pose libre » : la garde porte sur `ctx.layoutMode` (panneau de disposition ouvert, grille OU libre), pas sur `ctx.freeMode`. Panneau fermé, une pose libre persiste (`setLayoutMode(false)` ne remet pas `freeMode` à faux), et la poignée se glisse alors. Je n'ai pas établi si l'étape Toit de R93 avait `layoutMode` vrai.
   ACAL2032 (plan l.1960) ne demande PAS de poignée glissable. Il exige qu'après un changement de toit, de module ou d'obstacle, la pose libre tienne ou que la note le dise. D7 le cite pour son « fini quand ». Rendre la poignée active en disposition ouvre donc ACAL2032, ce que la garde actuelle évite.

## Non couvert
Pas de navigateur ni de capture. F1 non rejoué en test. Le cas de la grille de Suppr n'a pas été rejoué. Les autres écouteurs `keydown` hors des fichiers cités n'ont pas été lus. eslint/tsc non lancés.

## FACULTATIF
- L'écran simulé du test (`clavierEcran.test.ts::atelierPose`) reprend `dialogueParDessus` sans la nuance « contient l'atelier » : cela n'a pas d'effet aujourd'hui.
- `gestes()` en 'pose' recalcule `gestesTrace()` entier pour la seule `aide` : sans effet.

A REPRENDRE: 1. apps/web/src/scripts/roofPro11/mapDraw.ts:1564 (modeClavierEffectif) / clavier.ts::agitEn — en 'pose', laisser `sortir` (Échap) au tracé quand `calageActif`, ou faire abandonner le calage par l'Échap de layoutEditor.ts:2116 ; test : calage ouvert + layoutMode + Échap ⇒ calage fermé (F1). 2. clavier.ts::aideClavier('pose') — l'aide en pose doit lister les touches de l'éditeur de pose (portées 'disposition'/'atelier' de raccourcisAtelier.ts), pas seulement « ? » (F2).
