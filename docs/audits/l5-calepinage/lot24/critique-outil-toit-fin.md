# Critique fin — `origin/lot24/outil-toit-2` (tête 70bc442de) et `origin/lot24/gris-3d` (tête f66ac37ff), lecture seule, 15/12/2026

Méthode : `git fetch -q origin` ; `git show <sha>` des 5 commits ; fichiers de tête relus par `git show <branche>:<chemin>`.
Moteur joué : `git archive origin/lot24/outil-toit-2 backend/django_core/core/...` dans le scratchpad, puis
`python -m unittest core.tests.test_calepinage_optimum` → `Ran 24 tests in 4.788s OK`, plus un balayage
(`scratchpad/scripts/balayage1552.py`) des retraits sur `perf.optimiser_economique` et `optimum.optimiser`.
Aucun vitest lancé (machine chargée) : les verdicts front reposent sur la lecture du test et du code ; c'est dit à chaque fois.
Abrégés : `RT` = `apps/web/src/scripts/roof-tool-pro11.ts`, `OPT` = `apps/web/src/scripts/roofPro11/optimizer.ts`,
`S3D` = `apps/web/src/scripts/roofPro11/scene3d.ts` (sur gris-3d).

## ec1af4126 — ACAL1504 : test du chemin de l'écran — **ok** (par lecture)
- Le test (`optimizer.test.ts`, « ACAL1504 — la note sans besoin… ») monte `createOptimizer` par `montagePlat(..., 0)` (aucun besoin),
  appelle `opt.liveResolveFlat()` et lit `#rp9-need-note`. Chemin lu : `OPT::liveResolveFlat` (l. 1042, aucun retour anticipé sur un
  pan fermé et plat) → `renderLiveWinner` (l. 861 ; la branche `noViableConfig` ne fait que choisir le texte `why`, pas de `return`)
  → `syncNeedControl(..., motifPanActif(...))` (l. 919) → branche `!active` → `noteSansBesoin(consigne, capacite, motif)` (l. 658).
- Mutant 1 (retirer `|| grid.count === 0`, l. 623) : sans besoin, `mesure = null` → `noteSansBesoin` rend la consigne
  (`motifPanVide.ts:143`, `tiennent > 0 || !motif ? consigne : …`) → « Indiquez votre facture… » → `toMatch(/^Aucun module…/)` rouge.
- Mutant 2 (retirer l'appel `noteSansBesoin`, l. 658) : la note est la consigne → rouge, même raison.
- Le cas « jumeau » (10 × 7 m) rougit si la cause était affichée à tort quand des modules tiennent. Les deux mutants rougissent :
  conforme au « A REPRENDRE 1 » de `critique-outil-toit-2.md`. NON VÉRIFIÉ : exécution vitest.

## f4d51134e — ACAL1552 : 42 figé par le moteur — test **ok** ; texte **non amendé (A REPRENDRE)**
- Chemin du bouton confirmé : `entreeMoteur.ts:492` (`mode_pose: 'rangees_explicites_dp'`) → `apps/calepinage/moteur_service.py:101-103`
  (`MoteurCalepinage.calculer` → `optimiser_economique`). Le test joue bien cette fonction. Il tient la raison (allée par défaut 0,60,
  rangées 2,375 m) : passer l'allée par défaut à 0,41 le fait rougir (56 ≠ 42). Joué : 24 tests OK.
- Balayage joué (rectangle 20 × 12, module 2,384 × 1,303 portrait 5°, allée par défaut 0,60, mêmes retraits sur les deux rives),
  sortie `(modules, rangées, optimal)` du bouton / `optimiser` (DP 1 cm) :
  0,00-0,22 ⇒ 60 / 60 ; 0,23-0,34 ⇒ 56 / 56 ; **0,35 ⇒ 56 (4 rangées) / 42** ; 0,36-0,50 ⇒ 42 / 42.
  Rives séparées : `laterale_m` 0,20 + `extremite_m` 0,50 ⇒ 56 ; `laterale_m` 0,50 + `extremite_m` 0,20 ⇒ 45.
  Cause de l'écart à 0,35 : 4 rangées = 4 × 2,374928 + 3 × 0,60 = 11,2997 m ≤ 11,30 m (0,3 mm de jeu) ; le DP au pas de 1 cm perd
  ~0,5 cm par pas de rangée et la manque. Le bouton a raison (56 tient), `optimiser` se trompe en disant « optimal » à 42.
- **Le constat de la lane est juste** : « retraits 0,35 ⇒ 42 » est FAUX pour le bouton (56). Les seuils vrais du bouton sont :
  4 rangées si `laterale_m` ≤ 0,35 (pas « ≥ 0,35 ⇒ 42 ») ; 15 par rangée si `extremite_m` ≤ 0,22 (pas « latéral ≤ 0,23 » : 0,23 ⇒ 56).
  La note nomme aussi les deux rives à l'envers (dans le moteur, `laterale_m` gouverne le nombre de rangées, `extremite_m` le nombre par rangée).
- **La décision du fondateur repose-t-elle sur un chiffre faux ?** Sur le fond, non : 42 est bien ce que le bouton pose dès que le
  retrait transverse est ≥ 0,36 m avec l'allée 0,60, et l'écran de 645 a affiché « Optimum prouvé (42) » par ce même chemin.
  Seule la borne écrite est fausse d'un centimètre (« ≥ 0,35 » doit devenir « ≥ 0,36 », soit « > 0,35 »). Les retraits réels de 645
  restent non lus (aucune donnée dans le dépôt).
- **Le cas cité par la tâche n'est pas celui de la note.** `PLAN_AUDIT_CALEPINAGE.md:1897` parle du calepinage 1970 (28 × 12 m,
  60 posés par « Remplir »). Balayage joué sur 28 × 12 : ≥ 0,36 ⇒ 60 (3 × 20) ; 0,35 ⇒ 80 ; ≤ 0,30 ⇒ 84. Les « 60 par Remplir » de
  la clause sont donc compatibles avec le moteur (retraits ≥ 0,36 ; non vérifié faute des retraits de 1970). Le « 42 au lieu de 60 »
  vient de R85, qui a joué la clause sur 645 (copie de 604, 20 × 12). Or les 60 de 604 avaient été posés par le champ
  « Panneaux à poser = 60 », pas par « Remplir » (`traces/2026-12-05/preuves-R75.md:20`, « second chemin »).
- Texte à amender (aucun ne l'est sur la branche : `git diff --stat origin/main...origin/lot24/outil-toit-2 -- docs` ne montre que
  `lot23/outil-toit*.md`, et le constat de f4d51134e n'est que dans son message de commit) :
  1. `docs/audits/l5-calepinage/lot23/outil-toit-2.md:33` : « que si le retrait d'extrémité est ≤ 0,35 m (au pas de 1 cm : ≤ 0,34) » →
     « que si le retrait `laterale_m` est ≤ 0,35 m (le bouton, `optimiser_economique`, les pose à 0,35 ; le DP au pas de 1 cm seulement
     jusqu'à 0,34) » ; « exigent un retrait latéral ≤ 0,23 m » → « exigent un retrait `extremite_m` ≤ 0,22 m (0,23 ⇒ 14 par rangée) ».
  2. Même fichier, l. 34 : « retraits 0,35 ou 0,50 et allée 0,60 ⇒ 42 » → « retraits 0,36 ou 0,50 et allée 0,60 ⇒ 42 ; 0,35 ⇒ 56
     par le bouton (42 par `optimiser`, qui manque la 4e rangée à 0,3 mm près) » ; « (retraits ≥ 0,35 m, allée 0,60 m) » →
     « (retraits ≥ 0,36 m, allée 0,60 m) ».
  3. `docs/plans/PLAN_AUDIT_CALEPINAGE.md:1897` (ACAL1552) : ajouter une phrase. Sur 645 / 604 (20 × 12, allée 0,60, retraits
     ≥ 0,36), « Remplir » pose 42 = 3 × 14, et c'est le maximum attendu (décision du 15/12, test
     `test_calepinage_optimum.py::RemplirUnToitPlatVilla`). Les 60 de 604 viennent du champ « Panneaux à poser ». La clause
     « 60 rouverts à 60 » reste celle de 1970 (28 × 12). Aucun bouton « Remplir » n'est attendu à 60 sur 20 × 12.

## 7d53cca79 + 70bc442de — ACAL1330, second appel — **ok**
- `RT::loadArea` l. 2661 : `layoutEditor.rejouerPoseEnregistree(a.geometrieEnregistree)` après `recalc()` (sans `nouveauDocument` :
  l'historique de l'atelier est gardé, comme demandé).
- **Pan JAMAIS pavé** : `geometrieEnregistree` n'est écrite que par `RT::capturerGeometrieActive` (l. 2592, `if (geo)`),
  `prefill.ts:1497-1500` (document, seulement si `Array.isArray(z.geometry.panels)`) et `zones.ts:880` (rotation). Un pan sans pose
  n'en reçoit pas : `prefill.ts:1001-1010`, `jamaisPave` ⇒ aucune géométrie, sauf si une géométrie enregistrée existait déjà
  (`grilleCalculeeVide`). `rejouerPoseEnregistree` (`layoutEditor.ts:1760-1765`) rend alors `false` dès
  `!geo || !Array.isArray(geo.panels)` sans rien toucher, et la pose de `recalc()` (objectif > 0) reste. Comportement identique à l'ancien
  `if (geo?.panels?.length)` : **aucune régression**.
- **Pan enregistré non vide** : `rejouerPoseEnregistree` appelle `hydrateLayout(geo.panels, geo.origin, mode, false)`. Ce sont les mêmes
  arguments qu'avant (`nouveauDocument = false` par défaut, `layoutEditor.ts:1687` ; même choix `free` / `lattice`) : **identique**.
- **Pan enregistré à 0** : il se rouvre vide (`occupied.clear()`, `hydrated = true`). L'écart à la cible est dit (`direEcartALaPose`),
  jamais appliqué. Cela ferme le J1 de `critique-outil-toit-2-suite.md`.
- Test (`cablageLot2.test.ts`, diff net 7be71a60a..70bc442de) : il lit le corps de `applyDevisHydration` et de `loadArea` débarrassé
  des commentaires (`/* */` et `//`). Il exige `close(Array.isArray(posed?.panels));` puis l'appel, ou `recalc();` puis l'appel, SANS rien
  entre les deux. Lecture des mutants : garde `if (posed?.panels?.length)` ⇒ le motif ne colle plus et `not.toMatch(/if\s*\(posed…/)`
  rougit ; appel mis en commentaire ⇒ il est retiré du texte lu, rouge ; ancien `close(Boolean(` ⇒ rouge ; même chose pour la garde ou
  le commentaire dans `loadArea`. Les 5 mutants annoncés rougissent (lecture ; NON VÉRIFIÉ par vitest).
  Le comportement « vide ⇒ 0 case » est tenu à part : `layoutEditor.test.ts:438-453`. Le fichier de test est de nouveau en LF
  (`file -` : « UTF-8 text », sans CRLF).

## f66ac37ff — ACAL1828 (gris-3d) — **partiel** (test du chemin principal manquant)
- Jeton et 34 % : `docs/audits/l5-calepinage/maquettes-v2/ToitSombre.dc.html:77`
  `<rect width="1440" height="900" fill="#0a0f2a" opacity="0.34"/>`, sous le commentaire « Grain, voile de nuit et vignette ».
  C'est un voile posé sur TOUTE la scène (toit compris). La maquette n'a pas de jeton « pan » : son pan est une photo à tuiles,
  sous ce voile. `#0a0f2a` = `--cal-papier` sombre (`frontend/src/styles/calepinage/49-jetons-v2.css:87`, `rgb(10 15 42)`),
  c'est-à-dire le fond. La lane le cite comme couleur du VOILE, ce qui est exact. Elle ne prétend pas que c'est un jeton du pan.
  Limite : la maquette voile le PIXEL final, la lane voile l'albédo avant l'éclairage et l'ACES. C'est une approximation ; le verdict
  revient à la planche.
- Conversion : `teinteDalleSelonTheme` mélange en sRGB entier, puis `Color.setHex` fait une seule conversion sRGB → linéaire. C'est
  cohérent avec 32e7258b5 : là-bas l'attribut brut `instanceColor` devait être converti à la main ; ici Three convertit `Color`
  lui-même. En clair, `poser` réécrit la même valeur que le constructeur : rien ne change.
- Observateur : `S3D` l. 1601-1602 (`onAdd` débranche l'ancien puis branche) et l. 1625-1626 (`onRemove`). MapLibre appelle
  `onRemove` de chaque couche custom dans `Style.destroy` (`C:\dev\taqinor-nm-lot24\frontend\node_modules\maplibre-gl\dist\maplibre-gl-dev.mjs:14381-14384`,
  v6.4.1, appelé par `Map.remove` l. 23002) et dans `removeLayer` (l. 13813). Une carte recréée ne laisse donc pas d'observateur
  vivant, tant que l'écran retire sa carte (cycle de vie identique à celui du renderer, déjà libéré à cet endroit). `disposeScene`
  vide la table (l. 1668) : pas de matériau mort repeint.
- Pans sous photo : `renderScene` l. 2508 construit (`poser`) PUIS l. 2511 `applyRoofPhoto`. Une photo déjà chargée fait `oublier`
  puis met la couleur en blanc (l. 1727). Une photo en vol fait `oublier` à son arrivée (l. 1748). Les pans voisins n'ont jamais de
  photo. L'ordre est correct.
- Clauses : ACAL1828 (`PLAN_AUDIT_CALEPINAGE.md:1818`, écart 1 « la carte reste gris clair… fond neutre teinté nuit ») vise l'écran
  « Atelier — Toit (sombre) » et l'atelier seul. ACAL2042 (l. 1888) vise le contour or et dit « le site public (calque non monté) :
  inchangé ». `viewerOnly.ts:557` (dalle `0xb9bfca` de la visionneuse publique, aucun `dark` dans le fichier) n'entre dans **aucune**
  des deux clauses : ne pas le traiter est conforme.
- **Défaut de test (règle 3 du brief)** : le seul test du chemin de l'écran passe par `appendOtherZones` avec un pan B SANS
  `renderPlan` (`S3D` l. 2385-2393), donc par `buildBareZoneRing` (l. 2289). L'appel l. 1896 (`buildZoneMeshes`), qui peint le pan
  ACTIF (`renderScene` l. 2508), le plus visible à l'écran, n'est tenu par aucun test. Le supprimer laisse les 3 cas verts (lecture :
  le cas 1 teste `creerTeintesDalle` seule, le cas 3 une racine nulle). Même chose pour `oublier` l. 1727 / 1748 : l'exclusion des
  pans sous photo n'est tenue que par l'unité `teintes.oublier`. NON VÉRIFIÉ par vitest.
- Le reste d'ACAL1828 (assombrir la photo de la carte, étape active, bouton, panneau) n'est pas touché. La tâche reste ouverte, avec
  sa preuve en direct due.

## Comptes
ok 3 (ACAL1504 test, ACAL1552 test, ACAL1330 second appel + test) · partiel 1 (ACAL1828) · non-fait 1 (texte d'ACAL1552 non amendé) ·
faux 0 · régression 0.

## NON COUVERT
- vitest / eslint non joués (lecture seule des tests front).
- Retraits réels de 645 et 1970 (aucune donnée dans le dépôt). Le moteur reçoit un `polygone` (`entreeMoteur.ts:433-445`), le test un
  `SurfaceRectangle` : l'équivalence n'est pas jouée.
- Sérialisation d'un pan quitté à l'étape Toit (`renderPlan.count` 0, ACAL1945) : pas d'écriture `panels: []` trouvée par lecture,
  non jouée.

## FACULTATIF
- `perf.py::optimiser_economique` (« MÊME résultat ») et la docstring de `moteur_service.py::MoteurCalepinage` (« le même optimum que le
  balayage au centimètre ») sont démentis à 0,35 m (56 contre 42). `optimum.optimiser` y déclare `optimal=True` à 42. Le bouton n'est
  pas touché (il prend l'économique), mais une tâche moteur est à ouvrir si `optimiser` / `calculer_optimum` en mode DP sert ailleurs.
- `origin/lot24/gris-3d` part de 7d53cca79 (fichier `cablageLot2.test.ts` en CRLF, test non durci) et ne contient pas 70bc442de
  (`git merge-base --is-ancestor` → non). Fusionner la tête d'outil-toit-2 avec elle ; sans conflit attendu, gris-3d ne touchant pas ce
  fichier.
- Un pan rouvert vide dit « Disposition du dossier rechargée — aucun panneau posé » au simple changement de pan : la phrase parle d'un
  rechargement. C'est la même phrase que pour un pan non vide (préexistante).

A REPRENDRE: 1. docs/audits/l5-calepinage/lot23/outil-toit-2.md:33-34 et docs/plans/PLAN_AUDIT_CALEPINAGE.md:1897 — amender le texte d'ACAL1552 comme dit plus haut (borne « ≥ 0,36 » et non « ≥ 0,35 », 0,35 ⇒ 56 par le bouton, rives `laterale_m` / `extremite_m` remises à l'endroit, 60 de 604 posés par le champ et non par « Remplir », cas 645 à 42 séparé du cas 1970 à 60) ; 2. apps/web/src/scripts/roofPro11/scene3d.test.ts (describe « ACAL1828 ») — ajouter un cas qui tient scene3d.ts:1896 (pan ACTIF via `renderScene`, ou pan voisin AVEC `renderPlan`) et l'exclusion photo de scene3d.ts:1727/1748 ; il doit rougir si l'appel `teintesDalle.poser` de la l. 1896 ou un `oublier` est retiré.
