# Critique de `origin/lot24/outil-toit-2`, suite : `aaf8c7025` et `7be71a60a` (ACAL1330), lot 24

Seuls ces deux commits sont jugés. Lecture par `git show` ; tests lancés sur une copie `git archive` de `apps/web` de la
branche dans le scratchpad (config vitest minimale, sans le projet Astro), mutants appliqués à la copie puis rétablis
(`cmp` → identique). Abrégé : `B` = `origin/lot24/outil-toit-2`, `RT` = `apps/web/src/scripts/roof-tool-pro11.ts`.

## Bloquant

### J1 — JUSTESSE — `RT:2661` (changer de pan) : même défaut, non traité ; un pan enregistré vide est re-pavé
- `RT::loadArea` (`:2597`, ligne `:2661` sur B) : `if (geo?.panels?.length) layoutEditor.hydrateLayout(...)`. Un pan NON actif
  enregistré `panels: []` n'est donc pas rejoué ; `layoutState` vient d'être remis à `null` (`:2632`) et `recalc()` pave le
  pan sur son objectif. Cet objectif est gardé : `cible.ts::compteEnregistre` rend `neededPanels` quand
  `neededAuto === false` et `neededPanels > 0` (c'est le cas du test de la lane : `neededPanels: 5, neededAuto: false,
  panels: []`).
- Effet : choisir ce pan dans la liste montre N panneaux au lieu de 0, et un « Enregistrer » écrit cette pose
  (`prefill.ts::serializeLayout`, pan actif : `count = layoutOptimalCount`, `live = null` faute de `layoutState`). C'est
  contraire à D-ACAL-75 (« rejouer ») et à « le document n'est jamais réécrit par un simple chargement » (ACAL1330).
- La lane le signale ; je CONFIRME par lecture de code. Non rejoué (pas de banc de l'outil complet). Piste :
  `layoutEditor.rejouerPoseEnregistree(geo)` à cet endroit (sans `nouveauDocument`, l'historique couvre tous les pans).

### T1 — TEST — `aaf8c7025` : le test ne casse pas si le câblage est neutralisé
- Le message du commit dit : « échoue si l'appel disparaît ou si un test « a des panneaux » revient ». Le test
  (`cablageLot2.test.ts`, « l'hydratation referme le tracé… ») lit le TEXTE de `RT` par `indexOf`.
- Base : `npx vitest run --config scratch.vitest.config.mjs src/scripts/roofPro11/cablageLot2.test.ts -t ACAL1330` →
  `Tests 6 passed | 21 skipped`.
- Mutant 1 (le test « a des panneaux » revient, sur le nouvel appel) :
  `if (posed?.panels?.length) layoutEditor.rejouerPoseEnregistree(posed, true);` → `6 passed`.
  La garde `not.toContain('if (posed?.panels?.length) layoutEditor.hydrateLayout(')` ne couvre que l'ANCIENNE chaîne.
- Mutant 2 (appel mis en commentaire) : `// layoutEditor.rejouerPoseEnregistree(posed, true);` → `6 passed`.
- Mutant 3 (`close(Boolean(posed?.panels?.length))`, ancienne forme laissée en commentaire) → `6 passed`.
- Une SUPPRESSION de la ligne ferait échouer le test (`indexOf` → -1). Je ne l'ai pas lancée.
- Attendu : un test qui casse sur le mutant 1 au moins (assertion sur le code sans commentaires, ou test de comportement
  par `applyDevisHydration` avec un document `panels: []`).

## Constats par question

1. `aaf8c7025` : le câblage est juste, le test est partiel (T1).
   - Chemin de l'ERP : `B:frontend/src/features/calepinage/atelier/useAtelierBoot.js:552` → `hydrate: { devis: payload }`
     → `RT:1853` `opts.hydrate?.devis ? applyDevisHydration(...)`. Un lead qui porte un `roof_layout` passe aussi par là
     (`RT::applyHydration`, `:1968`). Le site public ne passe aucun `hydrate` (`git grep hydrate B -- apps/web/src/pages
     apps/web/src/components` → rien) : son comportement ne change pas.
   - Pose non vide : `layoutEditor.ts::rejouerPoseEnregistree` (`:1760-1785`) appelle
     `hydrateLayout(geo.panels, geo.origin, mode, nouveauDocument)`, avec les mêmes arguments qu'avant (`mode` free/lattice,
     `true`). `close(Array.isArray(...))` vaut `close(Boolean(length))` quand il y a des panneaux. Aucune régression du
     cas courant.
   - Pose vide : `close(true)` → `poserRetraitsPuisRecalculer(..., planRejoue)` saute les retraits de la société (ACAL562,
     comme voulu). Puis l'occupation est vidée, l'historique effacé, `hydrated = true`, le message « aucun panneau posé,
     comme enregistré », et l'écart est DIT. Même précondition `ctx.layoutPlan` que `hydrateLayout`.
   - Géométrie sans tableau `panels` (pan jamais pavé) : `close(false)` et `rejouer` → `false`, comme avant.
2. `7be71a60a` : ok, avec une limite sur les données anciennes (pas un défaut de la tâche).
   - Document ancien : avant `f042b7441` (ACAL1916, 2026-12-04), `serializeLayout` écrivait la géométrie de TOUT pan qui
     avait une grille calculée (`- if (g && g.grid.panels.length)`, `git show f042b7441 -- prefill.ts`). Un pan JAMAIS
     pavé (mode devis, 0 posé) enregistré avant cette date porte donc `panels: []` : il est maintenant classé
     « enregistré vide » et se rouvre vide, alors qu'avant il était classé vierge et re-pavé. Les données ne permettent pas
     de séparer ces deux cas. Rouvrir vide avec l'écart dit est conforme à D-ACAL-75 : je ne compte pas de défaut. À dire
     au fondateur si des calepinages d'avant le 04/12 n'ont jamais été pavés.
   - Pose vidée à la main : depuis PV27 l'occupation vivante est écrite (`live` → `[]`), donc `panels: []`. Aucun mauvais
     classement trouvé. Les documents d'avant PV27 n'ont pas été vérifiés.
   - Plusieurs pans dont un seul posé : `documentVierge` → `false` avant comme après. Rien ne change.
   - Appelants : `tailleAutoPermise` est lu par `RoofToolApi.tailleAutoPermise` (`RT:4222`), donc par
     `EtapePanneaux.jsx:303` (`g.besoin(cible)`), seul appelant hors tests. Il sert aussi à `tailleAutoEnVigueur`, qui ne
     change que le texte de la note. Ce n'est PAS le seul re-pavage automatique : `RT:2661` (J1) n'est pas gardé par lui.
     Ce déclencheur exige aussi `etat.max`, et `poseMax` vaut faux quand il y a 0 panneau : sur un document rejoué vide, il
     ne pouvait déjà plus se déclencher après `aaf8c7025`. `7be71a60a` est une seconde garde, cohérente.
3. Tests de `7be71a60a` : ils passent (dans les `6 passed`). Le test « chemin de chargement réel » sérialise puis classe le
   document. Il ne charge rien : son titre en dit plus que ce qu'il fait (FACULTATIF).

## Facultatif
- Mutant 3 : `indexOf` trouve aussi le texte dans un commentaire. Toute assertion sur le texte du fichier source devrait
  retirer les commentaires avant de chercher.
- Renommer le test « chemin de chargement réel » en « document sérialisé après tout retiré ».

A REPRENDRE: 1. apps/web/src/scripts/roof-tool-pro11.ts:2661 — rejouer la pose enregistrée du pan sélectionné (`layoutEditor.rejouerPoseEnregistree(geo)`), vide comprise, avec un test « pan non actif enregistré à 0 → 0 à la sélection » ; 2. apps/web/src/scripts/roofPro11/cablageLot2.test.ts (test « l'hydratation referme le tracé… ») — faire échouer le test quand l'appel est gardé par `if (posed?.panels?.length)` ou mis en commentaire (assertion sur le code sans commentaires, ou test de comportement).
