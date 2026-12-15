# Critique de `origin/lot24/outil-toit-3` (tête 8f2383ba4), 15/12/2026

Commits relus (`git log --oneline origin/lot24/outil-toit-2..origin/lot24/outil-toit-3`) : 385dea0aa, 09d44afcb, 928c9c741, 8f2383ba4.
Diff : 10 fichiers, +181 / -8 (`git diff --stat`). Code lu sur `git show origin/lot24/outil-toit-3:<fichier>`.

## Tests rejoués (sortie exécutée)
Montage : `git archive origin/lot24/outil-toit-3 apps/web backend/django_core/apps/calepinage | tar -x` dans le scratchpad, jonction
`node_modules` -> `C:\dev\taqinor-nm-lot24\frontend\node_modules` (retirée ensuite par `cmd /c rmdir`), config vitest minimale (sans le
projet Astro). Le `tsconfig.json` de apps/web (qui étend `astro/tsconfigs/strict`, absent des modules du frontend) a été écarté dans la copie.

- `vitest run zones.test.ts jeuReglages.test.ts optimizer.test.ts matrix.test.ts allerRetourDocument.test.ts` :
  **Test Files 5 passed (5), Tests 319 passed (319)**.
- Deux échecs de premier passage, tous deux dus à l'environnement : (a) `Racine du dépôt introuvable` / `ENOENT ... services/gabarits.py`
  (3 tests de parité qui lisent le serveur : seul apps/web était extrait) ; (b) `allerRetourDocument.test.ts` importe `ajv/dist/2020`.
- **`ajv` : c'est l'environnement, pas la branche.** `apps/web/package-lock.json` (branche) hisse `node_modules/ajv` en **8.20.0** ;
  les modules du frontend hissent `ajv` **6.14.0** (pas de `dist/2020`), la 8.20.0 n'y est que sous `workbox-build/node_modules/ajv`.
  L'import existe tel quel sur `origin/main` (`git grep "ajv/dist/2020" origin/main`) ; la branche ne touche ni ce test ni les
  `package*.json` d'apps/web (`git diff --stat origin/main...origin/lot24/outil-toit-3 -- <ces fichiers>` : vide). Avec un alias
  vitest vers la 8.20.0 imbriquée, le fichier passe.
- eslint et tsc : **NON VÉRIFIÉ** (non joués ici non plus).

## Mutants (chaque correctif retiré d'une copie, fichier remis ensuite ; `ls *.orig` vide après)
| Mutant | Résultat |
|---|---|
| M1 `jeuReglages.ts` l.125 : `CLES_REPORT` sans `roofType` ni `pitchDeg` | rouge : 3 tests (jeuReglages ACAL554, zones ACAL1527, zones D2 n°2). Le même mutant contre les tests de `outil-toit-2` : **150 passed** (il survivait avant 385dea0aa). |
| M2 `setRoofType` appelle `appliquerTypeDeToit(t)` sans garde | rouge : `zones.test.ts::D1 … > garde de câblage : setRoofType passe par gesteTypeDeToit avant toute écriture` |
| M3 superposition de `renderAreasPanel` réduite aux sommets | rouge : `zones.test.ts::D2 … > le tableau par pan lit la pente et la face VIVES du pan actif …` |
| M4 `snapshotActiveAreaGeometry()` avant la photo retiré | rouge : `zones.test.ts::D2 … > Appliquer puis Confirmer depuis un AUTRE pan actif, puis ↶ …` |
| M5 `matrix.ts` ne transmet plus `setbackM` | rouge : `matrix.test.ts::ACAL549 — renderMatrixRow transmet le retrait uniforme réellement posé` |
| M6 `optimizer.ts` l.742 remis à `null` | rouge : `optimizer.test.ts::ACAL1504 … > renderConfig (ligne de la matrice) : un pan vidé par le retrait uniforme de 0,80 m NOMME le retrait …` |

Les quatre commits ont chacun un test qui rougit sans leur correctif.

## 1. 385dea0aa — ACAL554 : verdict « avec test nommé » ? **ok**
Texte de la tâche (`docs/plans/PLAN_AUDIT_CALEPINAGE.md`, l.1115), clause par clause :
- `moduleId`, `roofType`, `pitchDeg`, `facingAzimuthDeg` pris de A, `facingManual` suit : asserté (moduleId, facing, facingManual existaient ; **roofType `'flat'` et pitchDeg `0` ajoutés**, cibles posées en `pitched` 22° / 30°, donc l'assertion n'est pas vraie par défaut). M1 le prouve.
- Source sans module => cible au module par défaut : `jeuReglages.test.ts` « une source sans module remet la cible au module par défaut ».
- Pose et résultat effacés : `result` / `renderPlan` null asserté.
- Activation par « Voir », A ré-activé, une photo, ↶ rend l'état d'avant : `zones.test.ts::ACAL554 / ACAL1527 …` (chemin du bouton) et, pour le type de toit, `zones.test.ts::ACAL1527 … > annuler le report rend le module d'origine des pans cibles` qui asserte maintenant `roofType` `['flat','flat','flat']` après report puis `['flat','pitched','pitched']` après `editor.undo()` ; le test D2 n°2 (chemin du bouton « Appliquer » puis « Confirmer ») asserte aussi `['flat','pitched','pitched']` après ↶.
- Un seul pan => pas de bouton : déjà couvert (R92a).
- Refus d'un module hors catalogue : toujours non asserté ; R92a l'a déjà classé hors du « fini quand ».
La seule réserve de R92a (« ou ajouter l'assertion `expect(x.roofType).toBe('flat')` au test cité ») est levée.
**Test nommé** : `apps/web/src/scripts/roofPro11/jeuReglages.test.ts::ACAL554 — appliquer les réglages d’un pan à d’autres pans > copie moduleId et CLES_JEU sauf neededAuto, garde la géométrie, efface la pose, liste les pans réglés à la main` ; pour le retour : `apps/web/src/scripts/roofPro11/zones.test.ts::ACAL1527 — annuler le report rend le module d'origine des pans cibles > annuler le report rend le module d'origine des pans cibles`.

## 2. 09d44afcb — type de toit refusé sur un pan existant : **ok** (les contestations sont fausses ; un défaut d'écran PRÉ-EXISTANT est noté plus bas)
- **Message** : `refuserGestePente` (`panVerrouille.ts` l.20) dit `motifPanVerrouille(...) ?? motifPanExistant(...)`. `panExistant.ts::motifPanExistant` (l.131-133) :
  « Zone N : pan existant (déjà posé) — ses modules ne se modifient pas ; décochez « Pan existant » pour le modifier ». **Il ne parle pas de « pente »** :
  la contestation est fausse. Le nom `refuserGestePente` est interne et n'atteint pas l'écran. La phrase nomme le pan, la cause et le remède,
  sans code ni nom technique (D-ACAL-228) ; c'est la phrase déjà acceptée sans réserve pour pente, azimut, pivot, cotes et module (R92a, ACAL574).
  Elle ne nomme pas le champ « type de toit » : voir FACULTATIF.
- **Retour de l'écran après le refus** : `remettre` = `opts.roofType ? opts.roofType.set(roofType) : syncRoofTypeChips()` (`roof-tool-pro11.ts::setRoofType` l.2301-2307).
  ERP (`frontend/.../useAtelierBoot.js` : `initRoofToolPro8` appelé sans `roofType`) : branche de repli, `syncRoofTypeChips` remet
  `aria-pressed` sur `roofType`, qui est inchangé. Page publique (`toiture-3d-pro-11.astro` l.1181-1187, avec le sélecteur) : `roofTypeSelect.ts::set` passe
  `current` à la valeur d'avant, `sync()` les puces, puis renotifie `setRoofType(roofType)`, qui sort tout de suite (`roofType === t`). Les puces reviennent.
  Le commentaire « sans notifier de changement » est inexact (il notifie, sans effet). La fermeture `remettre` n'est pas exercée par un test (les tests passent `vi.fn()`).
- **Hydratation** : elle ne passe PAS par `setRoofType`. `appliquerHydratation`/`applyDevisHydration` écrivent `roofType = a.roofType` (l.2117) ;
  `loadArea` aussi (l.2607) ; la restauration d'annulation passe par `ctx.roofType = s.roofType` (`layoutEditor.ts::applyWorkshopSnapshot`).
  Le seul autre appel, `setRoofType(opts.roofType.get())` (l.3654), s'exécute à la fin du corps synchrone d'`initRoofToolPro8`, AVANT l'hydratation,
  qui vit dans le rappel de chargement de la carte (l.1853). Les pans par défaut ne sont alors pas existants. Le chargement d'un document n'est donc pas refusé à tort.
  `git grep setRoofType` ne donne que les l.2301, 3654, 3655 et 3658.

## 3. 928c9c741 — D2 : **ok**
- **Valeurs vives d'un autre pan ?** Non. La superposition (`zones.ts::renderAreasPanel` l.622) ne s'applique qu'à la ligne `a.id === ctx.activeAreaId`.
  Chaque changement de pan actif écrit d'abord `activeAreaId`, puis les valeurs vives, sans redessin entre les deux. Lu :
  - `selectArea` puis `loadArea` (l.2753 puis 2604-2609) : `layoutEditor.poseLibreAuPanActif` (l.614-625) ne redessine pas ;
  - l'hydratation (l.2113-2119), la découpe (l.1201-1203 : `loadArea` avant `renderAreasPanel`), la suppression (l.2772) et le contour (l.4273) ;
  - l'annulation : `applyWorkshopSnapshot` pose les valeurs vives et `activeAreaId` venant de la MÊME photo.
  Cas « Ajouter une zone » (l.2688) : le pan neuf garde un moment les curseurs du pan quitté. C'est pourtant ce que `prefill.ts::serializeLayout`
  (l.941-960, `isActive ? ctx.roofType : a.roofType`) écrira pour lui : la ligne dit ce que le document enregistrera, pas une valeur étrangère.
- **La resynchronisation avant la photo change-t-elle ce que ↶ rétablit ?** Pas pour le document. La photo (`layoutHistory.ts::photoAtelierDepuisCtx`)
  porte déjà `roofType`, `pitchDeg`, `facingAzimuthDeg` et `activeAreaId` vifs, et `serializeLayout` lit les valeurs vives du pan actif.
  Avant le commit, ↶ rendait des curseurs justes et un enregistrement périmé (seul l'affichage, et le pan rouvert, en souffraient). Après, les deux concordent.
  `snapshotActiveAreaGeometry` (l.536-548) n'écrit que les champs que `selectArea` aurait écrits juste après. Le chemin d'avant le réécrivait déjà
  sans condition pour la source (l.1023). Un pan intact y reçoit ses propres valeurs : aucune perte.
  Défaut voisin PRÉ-EXISTANT, non introduit : voir « Hors commits ».

## 4. 8f2383ba4 — ACAL549, cause du pan vide sur une ligne de la matrice : **ok**
- `undefined` à la place des retraits par catégorie est **juste**. `matrix.ts::renderMatrixRow` (l.247-262) pave par
  `packConfig(ring, lat, { family, tiltDeg, azimuthDeg, obstructions, setbackM })`, SANS `setbacksM`. Le pavage a donc réellement employé le seul
  retrait uniforme (`PERIMETER_SETBACK_M` = 0,5 m, ou 0). `retraitApplique(undefined, s)` donne `min(resolveSetbacks(undefined, s))` = `s`.
  Le chemin vivant (`optimizer.ts` l.919) passe `setbacksForMargin(w.margin)` parce que `paveDuGagnant` (l.841-856) pave AVEC `setbacksM` :
  chaque chemin cite ce qu'il a passé au pavage. Ligne « marge retirée » (0) : `causeDuPanVide` ne cite le retrait que si `retraitM > 0`
  (`motifPanVide.ts` l.93). Aucun zéro n'est donc écrit.
- **Autres appelants** : `git grep "renderConfig("` (hors tests) ne donne que `matrix.ts:262`, via `roof-tool-pro11.ts:1288`. Il n'existe aucun autre appelant
  qui dirait encore « obstacles et zones » à tort.

## Hors commits : défauts PRÉ-EXISTANTS vus en lisant (ni introduits ni corrigés ici ; à classer par l'orchestrateur)
- P1 (page publique seulement) : `roofTypeSelect` se désynchronise de l'outil. `loadArea` (l.2607 puis l.2653) et l'hydratation posent `roofType` et
  appellent `syncRoofTypeChips`, sans jamais `opts.roofType.set`. Le sélecteur garde alors son `current` d'avant. Exemple :
  page partie en « plat », « Voir » un pan en pente. Un clic sur « Toit plat » tombe dans `t === current`, `sync()` seulement : les puces montrent « plat »,
  le pan reste en pente, aucun message, aucun refus. L'écran et le document se contredisent, que le pan soit existant ou non. Lu au code, non joué.
  L'ERP n'est pas touché (pas de sélecteur).
- P2 : la photo d'atelier (`photoAtelierDepuisCtx`) ne porte ni `facingManual` vif, ni `neededPanels`, ni `neededAuto`. Après ↶ d'un report lancé depuis un pan
  non source, le pan actif rendu garde dans `ctx` ces trois valeurs de la SOURCE (dernier `loadArea`). Le premier « Voir » suivant les écrit
  dans son enregistrement (`selectArea` : `selectionSansChangement` échoue, puis `snapshotActiveAreaGeometry`). Cela touche la clause « annuler rend l'état d'avant pour
  tous les pans » d'ACAL554, sur ces champs. Lu au code, non joué ; le test D2 n'asserte pas ces champs.

## FACULTATIF
- La phrase du refus ne nomme pas le champ (« le type de toit ») ; elle est commune à sept gestes. Une variante par geste serait plus précise (D-ACAL-228 « dans quel champ »).
- Le test « garde de câblage » de D1 lit le TEXTE de `roof-tool-pro11.ts` (`indexOf`) : il tient le câblage mais pas son comportement. La fermeture `remettre` (puces) n'est pas exercée.
- `roof-tool-pro11.ts` l.2304 : le commentaire de `setRoofType` dit « sans notifier », alors que `roofTypeSelect.set` notifie (sans effet).

## Non couvert
eslint et tsc non joués. Aucun geste à l'écran (pas de pile de revue). Les défauts P1 et P2 ne sont pas reproduits par un test.

A REPRENDRE: AUCUN
