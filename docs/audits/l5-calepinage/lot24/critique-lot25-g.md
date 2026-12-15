# Critique G — `origin/lot25/outil-toit-5`, commits 062427952, 60d8ab511, 6328345d2, fd4625261

Lecture : `git fetch -q origin` puis `git show` dans `suspicious-pasteur-9b857a`. Exécution : `git archive` de la branche et
de `origin/main` (`apps/web` et `frontend/src`) dans le scratchpad (`g25b`, `g25m`). Jonction vers
`C:\dev\taqinor-nm-lot24\frontend\node_modules`, retirée par `cmd /c rmdir`. Un `tsconfig.json` minimal remplace celui
d'Astro dans les COPIES : `astro/tsconfigs/strict` est introuvable. Sondes `zz_g_*.test.ts` dans les copies seulement.

## 1. `optimizer.ts::pavageValide` (tolérance de 1 mm) : qui l'appelle, ce qui change. Verdict : **ok sur le compte ; un défaut voisin, désormais atteint en Pleine rive**

- Appelants (`git grep -n "departagerRemplissage\|pavageValide" origin/lot25/outil-toit-5 -- apps frontend`) :
  - `pavageValide` est privée. Elle n'est appelée que par `mouDisponible` (optimizer.ts:1907), elle-même appelée par
    `departagerRemplissage` seulement.
  - `departagerRemplissage` n'a qu'un appelant de production, `roof-tool-pro11.ts:3417::appliquerPrioriteRemplissage`.
    Celui-ci ne s'exécute que sur un changement du sélecteur « Priorité de pose » (`select.addEventListener('change')`, l.3472).
  - Le sélecteur est monté sans condition (`ensurePrioriteRemplissage()`, l.3477). Il existe donc aussi sur la page publique
    (`pages/preview/toiture-3d-pro-11.astro` porte `data-orient`).
  - Aucun pavage ni aucune pose existante ne passe par cette fonction. Le compte ne peut pas changer : `translater` fait une
    translation pure et `count: entree.panels.length`.
- Mesure. Sonde `zz_g_departage.test.ts` : 8 toits (rectangles 10,3×6 et 30×26, rectangles tournés de 17° et 33,5°, trapèze,
  arête haute en pente, pentagone, L), 3 azimuts (180, 90, 213,5), deux marges, 4 priorités, soit 192 lignes. Les pavages
  viennent de `packConfig`.
  - Comparaison faite : « avant » = code de main avec le retrait que passait l'appelant (`lateralM` = 0,5) ; « après » = code
    de la branche avec `retraitAlignementM`. Le diff est dans `sonde_avant.txt` et `sonde_apres.txt` du scratchpad.
  - Compte : identique sur les 192 lignes (`n=X->X` partout).
  - Marge gardée : aucune ligne ne change.
  - Pleine rive : 78 lignes changent. 74 passent de « Le pavage est déjà collé de ce côté » à un décalage réel, jusqu'à
    3,06 m ; les 4 lignes du pentagone, az 180, ont une course plus longue. C'est le correctif attendu (R93).
  - La tolérance seule (main avec retrait 0, comparé à la branche) fait passer 15 cas de « collé » à « bouge ». Elle ajoute
    aussi 1 cm de course dans 7 cas.
  - Coin le plus loin dehors après départage : 0,998 mm (`rot33 az180 remove rive-debut`). Les autres : 0,971, 0,887, 0,884,
    0,868, 0,630 et 0,032 mm. Aucun coin au-delà de 1 mm (`FREE_EDGE_EPS_M = 1e-3`, freeLayout.ts:39).
- **Défaut voisin (lu au code, non joué à l'écran)** : le départage ne voit aucun obstacle.
  - `EntreeDepartage` n'a pas de champ obstacle. `pavageValide` ne teste que `ringENU` et `setback` (optimizer.ts:1880-1899).
    `grep -n obstacle` ne trouve rien entre les lignes 1820 et 2010.
  - Aucune validation ne suit dans `appliquerPrioriteRemplissage`, `translaterPavage` (l.3366) ou `hydrateLayout`.
  - Un décalage de 1,11 à 3,06 m peut donc poser des modules sur une cheminée ou un lanterneau relevé.
  - Avant ce lot, en Pleine rive, le geste ne bougeait jamais : `setbackM` valait `lateralM` alors que les modules sont à 0 m
    de la rive. Avec 062427952, ce défaut de CAL83, déjà présent en marge gardée, devient atteignable en Pleine rive.

## 2. `alignementRangees.ts::violationsDures` mode `'v'`. Verdict : **ok**

Sonde `zz_g_align.test.ts` : tronçon de 10,30 m, 9 × 1,13 m plaqués à gauche, retrait 0. Résultats dans `align_apres.txt`
et `align_avant.txt`.

| Cas | main (Centre) | branche (Centre / Droite / Justifié) | coin dehors max |
|---|---|---|---|
| haut pile y = 2,5 | immobile « contour » | 0,065/0,065 · 0,130/0 · 0/0 | 0 mm |
| bas pile y = −2,5 | bouge | idem | 0 mm |
| haut 1e-12 dehors | immobile | bouge (0,065/0,065) | 0 mm |
| bas 1e-12 dehors | immobile | bouge | 0 mm |
| u au bord − 1e-12 | immobile | bouge | 0 mm |
| haut 0,9 mm dehors | immobile | immobile « contour » | 0,9 mm (pose d'origine) |
| haut 1,5 mm dehors | immobile | immobile | 1,5 mm (pose d'origine) |
| obstacle collé à droite (x 10,25-10,30) | immobile | Centre g 0,04 / d 0,09 ; Droite fin à 10,25 | 0 mm, aucun empiètement |

- Aucun module DÉPLACÉ ne sort du contour. Le décalage en `'v'` ne retire que `outline`. Les autres violations (obstacle,
  chevauchement) viennent de `hardViolationsFor`, calculées sur les coins non décalés. Par construction, un coin accepté est à
  1 mm au plus d'un point intérieur.
- La sonde avec obstacle montre que la rangée s'arrête au bord de l'obstacle.
- Les 4 tests ajoutés lisent le chemin réel `alignerRangees`. Aucun test n'est affaibli.

## 3. `useAtelierBoot.js` importe `@roofpro/vueFermetureToit`. Verdict : **ok (pas d'outil de toit tiré)**

- Ce que `vueFermetureToit.ts` importe (51 l.) :
  - `../../lib/roof`, qui importe `productionEngine` (→ `roofEstimate`, `systemLoss`), `geo` et `surfaceToitMax` ;
  - `./constants`, qui importe `geo` ;
  - `./zoneLibre`, qui importe `geo` et `roof`.
- Ni `roof-tool-pro11.ts` (4 382 l.), ni maplibre, ni three ne sont tirés. `useAtelierBoot.js` importait déjà
  `@rooflib/productionEngine` sur main.
- Ce n'est pas le premier chargement : `useAtelierBoot` est importé par `pages/ventes/ToitureDesign.jsx:102`, chargé par
  `lazy()` (`router/index.jsx:53`, `module.config.jsx:60`, `VueClient.jsx:27`).
- Le test passe de 22 à 24 : c'est la spécification ACAL1422 et il est lié à `ZOOM_MAX_CARTE_ATELIER`. Rien n'est affaibli.
- NON VÉRIFIÉ : `useAtelierBoot.test.js` n'a pas été joué. La config vitest du frontend et ses alias ne sont pas archivés.

## 4. `optimizer.ts:440::retraitsParArete` « soustrait le retrait latéral en Pleine rive ». Verdict : **faux (pas de défaut)**

- `supplementsParArete` (roofSetbackEdge.ts:182) ne garde que `supplementM`. Pour une arête saisie,
  `retraitArete` (l.161-166) rend `supplementM: saisi`. Le retrait de catégorie n'entre que dans `totalM`, que la table n'utilise pas.
- Exécuté (`zz_g_arete.test.ts`) : `cat0 {"0":0.8,"2":0.3} cat0.5 {"0":0.8,"2":0.3} catDefaut {"0":0.8,"2":0.3}`. L'argument
  `keepSetbacks()?.lateralM` est sans effet sur la table.
- Le contrat CALX95 (en-tête de `retraitArete`) et ACAL561 (plan, l.1117 : « retrait SUPPLÉMENTAIRE … en plus du retrait de
  pourtour ») disent : en Pleine rive, pourtour 0 + supplément saisi. C'est ce que fait le code.

## 5. Suites `apps/web/src/scripts/roofPro11` (toutes). Verdict : **aucun rouge propre à la branche**

- Branche : `Test Files 20 failed | 39 passed (59)`, `Tests 21 failed | 1527 passed (1548)`.
- main : `Test Files 20 failed | 38 passed (58)`, `Tests 21 failed | 1469 passed (1490)`.
- Les listes des FAIL (32 lignes chacune) sont identiques, à une ligne `perf.test.ts` près : un budget différent de chaque côté.
  Ces rouges viennent de l'environnement :
  - « Racine du dépôt introuvable » ×10 : le backend n'est pas archivé ;
  - `contract_samples/...json` absent ;
  - `ajv/dist/2020` introuvable ;
  - parités avec les fichiers Python du serveur.
- `perf.test.ts` seul : sur la branche, une passe `1 failed` (`serializeLayout` < 300 ms, 11 processus node actifs), puis
  `19 passed (19)`. Sur main : `19 passed (19)`. La branche ne modifie pas `perf.test.ts` ; ce rouge est intermittent, sous charge.

## Non couvert
- eslint, tsc, `useAtelierBoot.test.js` et `cadrageToit.test.ts` hors de la suite globale : NON VÉRIFIÉ.
- Aucun geste à l'écran. Le départage sur obstacle (point 1) est lu au code, pas joué.

## FACULTATIF
- Pas de 1 cm et tolérance de 1 mm : sur une rive biaise, `mouDisponible` gagne un pas de plus en laissant un coin
  0,6-1,0 mm dehors (7 cas sur 96). C'est dans la tolérance déclarée, mais ce n'est plus de l'arrondi.
- `alignerRangees` : une pose d'origine 0,9 mm dehors (sous la tolérance de 1 mm) est refusée « contour ». Le resserrement
  RADIAL de `pose(0)` ne rentre que d'environ 0,66 mm en v pour une empreinte 1,13 × 1. Ce comportement est antérieur au lot.
- Les rouges d'environnement de la suite (backend absent) masquent 21 tests dans une copie partielle. Une copie avec
  `backend/` les rendrait jouables.

A REPRENDRE: 1. apps/web/src/scripts/roofPro11/optimizer.ts:1880 (`pavageValide`) + apps/web/src/scripts/roof-tool-pro11.ts:3408-3417 (`appliquerPrioriteRemplissage`) — le départage ne teste aucun obstacle (ni `EntreeDepartage` ni la validation après coup) : passer les obstacles (empreinte + dégagement) et refuser tout décalage qui y entre, avec un test « obstacle dans le mou ⇒ course bornée » ; défaut CAL83 antérieur, rendu atteignable en Pleine rive par 062427952 (tâche à ouvrir).
