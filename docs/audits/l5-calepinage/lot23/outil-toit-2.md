# Lot 23 — outil de toit, série 2 : instructions par tâche

Branche `lot23/outil-toit-2`. Instruit par lecture du code et par tests unitaires ; aucun rejeu d'écran depuis ce poste.

## ACAL1330 — un calepinage rangé à 0 panneau se rouvre à 5 avec « Enregistré »

- Le document garde la pose vide : `deserializeLayout` (`prefill.ts:1498`) pose `geometrieEnregistree` dès que `geometry.panels` est un tableau, `[]` compris.
- L'ouverture ne la rejoue pas : `roof-tool-pro11.ts:2134` (`close(Boolean(posed?.panels?.length))`) referme le pan comme un plan neuf (retraits de la société posés, re-pavage), et `roof-tool-pro11.ts:2138` (de même `:2661` à l'activation d'un pan) n'appelle `hydrateLayout` que si `panels.length > 0`.
- `layoutEditor.ts:1688` refuse de toute façon une pose vide (`if (!centers.length …) return false`) : l'occupation par défaut `createLayoutState(grid.panels, layoutOptimalCount)` (`layoutEditor.ts:1210`) reste, soit 5 panneaux, et la référence « Enregistré » est prise sur cet écran.
- Correction dans le périmètre : `layoutEditor.rejouerPoseEnregistree(geo, nouveauDocument)` rejoue une pose vide (0 case occupée, `hydrated`, note « aucun panneau posé », écart à la cible dit, jamais appliqué, D-ACAL-75) et renvoie aux chemins existants sinon.
- Hors périmètre, à câbler : dans `roof-tool-pro11.ts`, `close(Array.isArray(posed?.panels))` et `layoutEditor.rejouerPoseEnregistree(posed, true)` aux lignes 2134 / 2138, `rejouerPoseEnregistree(geo)` à la ligne 2661, puis le test source de `cablageLot2.test.ts` qui cherche la chaîne `close(Boolean(posed?.panels?.length));`. Tant que ce câblage manque, la correction est inerte à l'écran.

## ACAL1504 (script) — sans facture, « Indiquez votre facture… » alors que 0 module tient

- `optimizer.ts::motifPanActif` ne mesurait la cause que si `ctx.neededPanels > 0` : sans besoin, `motif` est toujours `null`.
- `optimizer.ts::syncNeedControl`, branche `!active` (l. 650-659), écrit une consigne fixe sans lire ni `fitCount` ni `motif`, alors que `data-tiennent` vaut 0.
- `motifPanVide.ts:90,98` écrivait le mot interne « aucun anneau posable ».
- Correction : la cause est mesurée dès que 0 module tient (`grid.count === 0`), affichée par `noteSansBesoin` avant la consigne, et notée au document seulement avec un besoin (contrat `motifsPansVides` inchangé) ; les deux phrases disent « aucune surface posable ».
- Non couvert : le toit en pente (`motifPenteNord` exige un besoin > 0) garde la consigne sans besoin.
