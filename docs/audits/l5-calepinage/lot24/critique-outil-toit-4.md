# Critique adversariale — `origin/lot25/outil-toit-4` (lot 25), 15/12/2026

Commits jugés : d2e61cc23 (ACAL1422), 6c747dbc4 (P2), 96120e580 (P1), 6845b6823 + 085f70a4e (R93 D1 / ACAL584).
Méthode : `git fetch -q origin`, `git show` de chaque commit, code lu à `origin/lot25/outil-toit-4`. Tests joués dans une copie
`git archive origin/lot25/outil-toit-4 apps/web` (scratchpad `ot4/`), avec une config vitest minimale et un tsconfig minimal (celui
d'Astro est introuvable hors pipeline Astro). `node_modules` : jonction vers `C:\dev\taqinor-nm-lot24\frontend\node_modules`.
Les mutants et les sondes ne touchent que cette copie. Chaque fichier muté est restauré par `cp` depuis une copie, avec `cmp` quand c'est noté.

## 1. d2e61cc23 — ACAL1422, plafond de zoom 24 — verdict : **partiel** (le fond est juste, le test ne tient pas le plafond de la carte)

- **Imagerie au-delà du zoom natif : image sur-échantillonnée, pas de tuile vide ni de 404 nouvelle.** Aucun fournisseur ne déclare
  `maxzoom` : `lib/roofConfig.ts` l.488 ne l'ajoute que s'il est posé, et ni `mapbox`, ni `maptiler`, ni `ign-bd-ortho`
  n'en posent un. Le repli `buildSatelliteStyle` (source `mapbox-satellite`) n'en pose pas non plus. MapLibre prend alors 22 par défaut
  pour une source raster : `maplibre-gl/src/source/raster_tile_source.ts:83 this.maxzoom = 22` (lu dans la 6.4.1 de `taqinor-nm-lot24`).
  Au-delà, la carte demande des tuiles de niveau 22 et les agrandit. Aucune requête n'est faite à z23 ni à z24. Le style MapTiler sert
  son propre TileJSON avec `maxzoom` : même sur-échantillonnage. À z24, l'image est donc agrandie 4 fois et floue. Les niveaux demandés
  sont ceux d'avant : pas de nouvelle 404. (IGN au niveau 22 : déjà le cas avant, hors Maroc.)
- **Molette jusqu'à 24 partout dans l'atelier ERP : oui.** `roof-tool-pro11.ts:1328` pose `maxZoom: 24` sur la carte dès que
  `opts.chiffrage !== undefined`. L'ERP passe toujours ce champ (`useAtelierBoot.js` l.570 : `chiffrage: ctx?.chiffrage ?? null`).
  Effets de bord, lus au code :
  - Tracé et saisie : les rayons de prise sont en pixels convertis en mètres au zoom courant (`mapDraw.ts` l.886, 920, 1017 ;
    `obstaclesUi.ts` l.1795). Ils restent justes à 24.
  - Capture du toit et image 3D : `scene3d.ts:1663` prend le zoom dans `roofImageRequest` (calculé sur l'anneau, plafonné à 22 par
    `roofConfig.ts:104`), pas dans la carte. Aucun effet.
  - Aucun export ne lit `map.getZoom()`, selon le grep `getZoom()` sur `apps/web/src` et `frontend/src/features/calepinage`.
- **Page publique : non touchée.** L'appel de `pages/preview/toiture-3d-pro-11.astro` l.1185 ne passe pas `chiffrage` (grep : seul `roofType` est
  passé). La fermeture ERP n'est appelée que si `opts.chiffrage !== undefined` (`roof-tool-pro11.ts:2478`).
- **`ZOOM_MAX_CADRAGE_ATELIER = 22` (`useAtelierBoot.js:83`) reste, et ce n'est pas une contradiction de la tâche.** ACAL1422
  (PLAN l.1646) ne vise que la fermeture du contour et « Créer le toit » (`creer` → `close()`, `roof-tool-pro11.ts:1183`). Les cadrages
  d'étape (`cadrageZoneLibre.js:39`, plafond 22, part par défaut) ne promettaient pas 40 % avant non plus. Effet visible, hors tâche :
  à Marrakech, la fermeture pose le toit à ≥ 40 %. Le recadrage suivant de l'hôte le ramène sous le plafond 22 : tiroir plié ou déplié
  (85404c5a3), changement d'étape, ou Plan ↔ 3D par `dernier` (`cadrageToit.ts::apiCamera.appliquerVue`). Voir FACULTATIF.
- **Le test « ≥ 40 % » emprunte bien le chemin de l'écran pour la caméra.** `apresFermeture` (`cadrageToit.test.ts` l.304) appelle
  `apiCamera(...).cadrerToit({ zoomMax: 22, ... })`, puis `cadrerALaFermeture()`. C'est l'appel de `roof-tool-pro11.ts:2478`.
  - Joué : `vitest run cadrageToit.test.ts` → `Tests 33 passed (33)`.
  - Mutant joué : l'ordre d'avant, `{ zoomMax: …, ...dernier, part }`, à `cadrageToit.ts:174` → `2 failed | 31 passed`
    (« Tanger, toit 5 × 4 m: expected 0.229… to be greater than or equal to 0.4 »). Fichier restauré par `cp`.
  - **Trou du test :** la carte factice ne borne pas le zoom. Personne ne vérifie le `maxZoom: ZOOM_MAX_CARTE_ATELIER` passé à
    `new maplibregl.Map` (`roof-tool-pro11.ts:1328`). Le grep de `ZOOM_MAX_CARTE_ATELIER` dans les tests ne trouve que
    `cadrageToit.test.ts`, qui importe la constante. Retirer ce `maxZoom` laisse donc tous les tests verts. À l'écran, MapLibre
    ramènerait pourtant `jumpTo` à 22, soit 39,3 % à Marrakech : le défaut d'origine revient. C'est le motif du rappel 3 du brief :
    une correction que le test ne tient pas.

## 2. 6c747dbc4 — P2, `restaurerPanEtSurfaces` — verdict : **ok**

- Joué : `vitest run zones.test.ts -t "D2 \(ACAL554\)"` → `3 passed | 135 skipped`.
- Mutant joué : la ligne P2 de `layoutHistory.ts::restaurerPanEtSurfaces` retirée → le test P2 échoue
  (« expected [ false, +0, true ] to deeply equal [ true, 7, false ] »). Fichier restauré, `cmp` → identique.
- Les setters existent (`roof-tool-pro11.ts` l.834, 846, 852). L'écriture n'est donc pas perdue et ne lève rien en mode strict.
- **Autres annulations :** la restauration ne joue que si le pan actif CHANGE (`s.activeAreaId !== ctx.activeAreaId`) et si la photo
  porte le champ. Le seul appelant est `layoutEditor.ts::applyWorkshopSnapshot` l.1166, partagé par ↶ et ↷.
  - Cas lus : suppression d'un pan, ajout d'un pan, report.
  - L'annulation rend les valeurs VIVES du pan actif au moment de la photo. C'est le sens d'une annulation, pas un besoin périmé.
  - Un besoin saisi sur un autre pan après la photo, et non encore figé dans son enregistrement, est défait avec le reste. ↷ le rend :
    la photo de ↷ est prise par `photoAtelierDepuisCtx` au moment du ↶, et elle porte désormais ces champs.
  - Avant ce commit, ce besoin était ATTRIBUÉ au mauvais pan.
- Non vérifié : après ↶, le champ « besoin » de l'écran est-il repeint ? `undo()` (`layoutEditor.ts:1105`) n'appelle ni `recalc` ni
  `syncNeedControl`. C'était déjà le cas pour la pente et la face avant ce commit.

## 3. 96120e580 — P1, `refleterTypeDeToit` — verdict : **ok**

- Joué : `vitest run refleterTypeDeToit.test.ts` → `5 passed (5)`.
- **Pas de boucle.** La chaîne est : setter `ctx.roofType` (l.815) → `roofType = v`, puis `refleterTypeDeToit`. Ce dernier n'appelle
  `select.set(v)` que si `select.get() !== v`. `set` notifie `setRoofType(v)` (l.2306), qui sort aussitôt (`if (roofType === t) return`),
  puisque la variable est déjà écrite. Même chose depuis `syncRoofTypeChips` (l.2299), y compris quand il est appelé par
  `appliquerTypeDeToit` : le sélecteur vaut déjà `t`, donc rien ne se passe. Le refus d'un pan existant passe par `remettre` →
  `opts.roofType.set(roofType)` → notification → sortie immédiate. Un seul abonné existe (`roof-tool-pro11.ts:3660`).
- **ERP :** aucun `roofType` n'est passé (`opts.roofType` vaut `undefined`). `refleterTypeDeToit(undefined, …)` ne fait rien.
- **Page publique :** `toiture-3d-pro-11.astro` l.1181-1187 passe `createRoofTypeSelect(document)`. C'est le chemin corrigé.
- Limite : le test « câblage » lit le TEXTE de `roof-tool-pro11.ts`. Le test du comportement rejoue une page factice, pas `initRoofToolPro8`.

## 4. 6845b6823 + 085f70a4e — alignement en « Pleine rive » (R93 D1, ACAL584) — verdict : **partiel**

- Joué : `vitest run alignementRangees.test.ts` → `23 passed (23)`.
- **Mutant demandé.** `retraitAlignementM` rend `lateralM` même en `remove` → `2 failed | 21 passed`. Échecs : « retrait effectif nul… »
  (`expected 1.2 to be +0`) et « Pleine rive, 9 × 1,13 m… » (`expected [ { rangee: 1, …(1) } ] to deeply equal []`). Le test rougit.
  Fichier restauré par `cp`. Le câblage `roof-tool-pro11.ts:3479` n'est tenu que par une regex sur le texte du fichier (test « câblage »).
  Ce retrait est bien celui du pavage : `optimizer.ts::setbacksForMargin` l.430 rend `uniformSetbacks(0)` en `remove`.
- **Mode « Garder » : positions strictement inchangées, notes changées.** Sonde (copie de travail) : l'`alignerRangees` d'avant
  (`origin/lot24/outil-toit-3`) contre celle d'après. Plan du balayage : 3 anneaux (rectangle, trapèze, L), avec et sans obstacle,
  Centre / Droite / Justifié, de 1 à 9 modules, 5 ordonnées, 2 départs, retraits de 0,5 et 0,3 m. Résultat :
  `cas 3240 positions différentes 0 motifs différents 584`.
  Les motifs nouveaux sont de deux formes :
  - « rangée N : un seul module, rien à justifier » (Justifié, rangée d'un module) ;
  - « rangée N : ne peut pas bouger — N modules (X m) ne tiennent pas dans la place libre de X m, retrait latéral de X m de chaque côté
    compris ». Avant, ces rangées étaient TAIRES.

  En Garder, la note change donc dans deux cas :
  - rien ne bouge : « Rien n'a bougé (Justifié) : rangée N : … » au lieu de « Rangées déjà alignées » ;
  - d'autres rangées bougent : le motif s'ajoute à « Rangées alignées (Justifié) — … ».

  Le libellé passe aussi de « (Justifié (jeux égaux)) » à « (Justifié) ». Ces changements sont vrais et annoncés dans le commit. Aucun
  module n'est déplacé autrement : ce que le rejeu R93 a jugé exact (positions en Garder) reste exact. Les phrases ont changé dans les cas
  ci-dessus. Aucune assertion existante n'est affaiblie : le diff du fichier de test ne fait qu'ajouter, en plus de la ligne d'import.
- **La tolérance de 1 mm ne fait pas sortir un panneau DÉPLACÉ.** Sonde de balayage sur 4 anneaux (dont un L et un quadrilatère
  irrégulier), 3 modes, de 2 à 9 modules, 6 ordonnées, 3 départs, retrait 0. Contrôle : `panelOutsideOutline` STRICT sur chaque module
  qui a bougé. Résultat : `déplacés 3569 dehors 0`. Raison, lue au code : la course (`course()`) est STRICTE (`du !== 0` ⇒ non
  tolérant), et les cibles restent dans cette course. Seule la pose ACTUELLE est tolérée à 1 mm. Une pose déjà à < 1 mm dehors peut
  donc rester où elle est. C'est la règle que le pavage et la pose libre appliquent déjà (`lib/freeLayout.ts` l.281, 446, `FREE_EDGE_EPS_M`).
- **DÉFAUT RESTANT (bloquant pour la clause « aucune rangée posée sur le contour n'est refusée / jamais "déjà alignées" à tort »).**
  La tolérance ne couvre que la pose actuelle. Une rangée posée pile sur l'arête BASSE ou HAUTE du pan (côté v, perpendiculaire à
  l'alignement) bloque toute la course : pour chaque `du ≠ 0`, le coin reste sur l'arête et le test strict tranche « dehors » selon
  l'arrondi. Sonde : 9 × 1,13 m plaqués à gauche dans 10,30 m, Centre, retrait 0, quatre positions de la rangée.

  | Position de la rangée | Décalage obtenu | `immobiles` |
  |---|---|---|
  | bas pile sur l'arête | 0,0650 m (bouge) | vide |
  | bas 1e-12 m dehors | 0,0000 m | vide |
  | haut pile sur l'arête | 0,0000 m | vide |
  | haut 0,3 mm dehors | 0,0000 m | vide |

  Sans motif et sans déplacement, `monterAlignementRangees` écrit « Rangées déjà alignées (Centre) : rien n'a bougé. » alors que
  0,13 m sont libres. C'est le symptôme D1, à 90° : en Pleine rive, la première et la dernière rangée touchent l'égout et le faîtage.
  Sur un pan réel, tourné et passé du repère ENU au repère UV, l'écart d'arrondi est de l'ordre de 1e-12. Le test 085f70a4e ne couvre
  que le débord côté u (`rangee(9, W/2 − 0,0005)`). Ce défaut est lu au code et sondé dans la copie, pas vu à l'écran.
  - Correctif à faire : dans `alignementRangees.ts::alignerRangees`, `pose(du)` (l.113 (`course` l.127)), appliquer la même tolérance de 1 mm aux
    déplacements, sans laisser un coin s'éloigner de plus de 1 mm hors du contour. Ajouter le cas « rangée pile sur l'arête haute,
    Centre bouge de 0,065 m » au test.
- **Voisin `roof-tool-pro11.ts:3414` (départage) : même défaut (lu, non joué, non corrigé).** `setbackM: setbacks.lateralM` est passé
  quelle que soit la marge. `optimizer.ts::pavageValide` (l.1879) refuse tout coin à moins de `setback` d'un bord, sur TOUTES les
  arêtes. Il refuse aussi tout coin non strictement dedans (`pointInPolygon` sans tolérance). En Pleine rive, le pavage est posé à 0 m
  du bord. Aucun décalage ne passe donc, et l'écran dit « Le pavage est déjà collé de ce côté : aucun mou à reprendre. » (repli
  `res.motif ??`, `roof-tool-pro11.ts` ~l.3419). La phrase est fausse quand il reste du mou.

## 5. Suite `roofPro11` — `perf.test.ts` SEUL — verdict : **vert, budgets larges ; échecs « sous charge » non dus à la branche**

- La branche ne modifie pas `perf.test.ts` (absent de `git diff --stat origin/lot24/outil-toit-3 origin/lot25/outil-toit-4`).
- Trois passes seules, machine libre après le redémarrage, `testTimeout` de 30 s comme dans `vitest.config.ts` :
  `19 passed (19)` à chaque passe. Durées 13,45 s, 11,50 s, 16,84 s. Temps mesurés :

  | Test (budget) | Passe 1 | Passe 2 | Passe 3 |
  |---|---|---|---|
  | re-snap 10 000 (< 7 000 ms) | 499 ms | 687 ms | 1 175 ms |
  | accès solaire (< 15 000 ms) | 801 ms | 750 ms | 1 882 ms |
  | `serializeLayout` (< 300 ms) | 77 ms | 71 ms | 129 ms |
  | projection 2D (< 300 ms) | 26 ms | 34 ms | 96 ms |
  | re-teinte (< 150 ms) | 3 ms | 3 ms | 45 ms |
  | équivalence stricte 10 000 (sans budget, seulement le délai de 30 s) | 5 847 ms | 3 649 ms | 4 935 ms |

- Le pire rapport mesure/budget est de 43 % (`serializeLayout`, troisième passe). Les budgets tiennent avec une marge de 2,3 fois au
  moins, machine libre. Les deux échecs annoncés par la lane « sous charge » ne sont pas reproduits seuls. Si la CI partage le cœur
  avec d'autres suites, les tests aux budgets courts (150, 300 ms) restent les plus exposés à un rouge intermittent. Ce risque existait
  avant cette branche ; il est hors de ses commits.

## Non couvert
- eslint et tsc non joués.
- Aucun geste à l'écran (pas de pile de revue) : rendu flou à z24, note d'alignement, sélecteur public.
- Le repeint du champ « besoin » après ↶ (point 2) n'est pas vérifié.
- Les sondes sont des fichiers `zz_*` dans la copie du scratchpad, jamais dans le dépôt.

## FACULTATIF
- ACAL1422 : le gain de la fermeture est perdu au premier recadrage d'étape, du tiroir ou de la vue (plafond 22 de
  `useAtelierBoot.js:83`, part par défaut). Hors du texte de la tâche, mais un utilisateur à Marrakech voit le toit rétrécir. Passer
  `ZOOM_MAX_CADRAGE_ATELIER` à `ZOOM_MAX_CARTE_ATELIER` serait cohérent.
- L'imagerie sur-échantillonnée jusqu'à 4 fois (z24) est floue : aucun fournisseur ne déclare son `maxzoom` réel. Le déclarer
  (MapTiler le fait par TileJSON) rendrait l'agrandissement plus juste, sans changer les requêtes.
- Le motif « ne tiennent pas dans la place libre … retrait latéral … compris » retranche le retrait latéral même quand la course est
  bornée par un obstacle ou un autre tronçon, pas par la rive (logique d'avant, maintenant écrite à l'écran).
- Le test P1 « le reflet ne notifie jamais… » (`every` sur une liste peut-être vide) ne prouve presque rien.

A REPRENDRE: 1. apps/web/src/scripts/roofPro11/alignementRangees.ts:~113-120 (`alignerRangees::pose`) — tolérer 1 mm aussi pendant la course (sans éloigner un coin de plus de 1 mm hors du contour) : une rangée posée pile sur l'arête haute/basse en Pleine rive reste immobile et la note dit « Rangées déjà alignées » ; ajouter à alignementRangees.test.ts le cas « rangée pile sur l'arête haute (y = 2,5), Centre ⇒ 0,065 m de chaque côté ». 2. apps/web/src/scripts/roofPro11/cadrageToit.test.ts (ACAL1422) — tenir par un test le `maxZoom: ZOOM_MAX_CARTE_ATELIER` passé à la carte (roof-tool-pro11.ts:1328) : aujourd'hui le retirer laisse tout vert et ramène 39,3 % à Marrakech. 3. apps/web/src/scripts/roof-tool-pro11.ts:3414 — départage : passer le retrait effectif de la marge (0 en Pleine rive) et la tolérance de rive à `optimizer.ts::pavageValide` (même défaut que D1, message « déjà collé » faux) — tâche à ouvrir, non corrigée ici.
