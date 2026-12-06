# Critique de la lane `lot23/atelier-react` (06/12)

Périmètre : `git log origin/dev-lot23..origin/lot23/atelier-react` = `b5359b377`, `47040633d`, `1861a2c71`, `ca4e636e9`, `6248ebef4`
(base = `origin/dev-lot23` = `87f1ef3d2`). Lu par `git diff origin/dev-lot23...origin/lot23/atelier-react` et `git show <branche>:<chemin>` ;
aucun checkout. Vitest NON lancé (il faudrait le front entier de la lane : jugé par lecture). Le contrat des repères a été exécuté
sur un `git archive` de `features/calepinage` (lane et base) dans le bloc-notes, par `node --test e2eHooks.test.mjs`.

## Bloquants

1. RÈGLE (bloque) — `ca4e636e9` ajoute un repère hors contrat. `PlanImporteCalage.jsx:355` pose `data-testid="cal-calage-calque-manquant"`,
   absent de `E2E_HOOKS.md` et de `e2eHooks.test.mjs::ALL_HOOKS` (`git show origin/lot23/atelier-react:frontend/src/features/calepinage/e2eHooks.test.mjs | grep -c calque-manquant` → 0).
   Preuve exécutée : lane → `✖ aucun data-testid="cal-*" hors contrat … AssertionError: hooks hors contrat : cal-calage-calque-manquant (PlanImporteCalage.jsx)` ;
   base `dev-lot23` → `ℹ pass 3 ℹ fail 0`. Le message de commit dit « eslint propre », il ne dit pas que le contrat a été relancé.
   Correction : ajouter le repère à `ALL_HOOKS` (groupe PlanImporteCalage) et à `E2E_HOOKS.md` dans le même commit.

2. JUSTESSE (bloque, partiel) — `b5359b377` ACAL1504 ne couvre pas le lead sans facture tant que la carte n'est pas choisie.
   `EtapePanneaux.jsx:350-357::motifMaxSansChiffre` ne lit la cause que dans `besoin.note` (`causeDuToitVide`, regex `/Aucun module : ([^.]+)/`, l. 256).
   Or `apps/web/src/scripts/roofPro11/optimizer.ts:651-659::syncNeedControl`, quand `ctx.neededPanels` vaut 0 (lead sans facture, aucune carte
   choisie), écrit `'Indiquez votre facture pour dimensionner le nombre de panneaux.'` (l. 658) et sort. `data-tiennent` est pourtant posé
   juste avant (l. 648-650) : `besoin.tiennent === 0`, donc la carte retombe sur « … avec les réglages actuels. », la phrase exacte du défaut
   vu en direct (`docs/audits/acceptation/ACAL/traces/2026-12-06/preuves-R91.md:34-40`). Le commit le reconnaît (« servie … dès que la carte est
   choisie ; sinon la phrase de repli reste »). Les deux tests posent une note « 400 nécessaires » / « 6 nécessaires », c'est-à-dire l'état
   où la carte est déjà choisie : ils ne jouent pas le cas d'origine. Je n'ai PAS établi dans quel des deux états était la trace R91.
   La phrase de repli dit désormais « avec les réglages actuels » au lieu de nommer le retrait. ACAL1504 = partiel tant que la cause n'est
   pas servie dans cet état (par exemple via `data-tiennent` ou un attribut dédié de la cause, écrit avant le `return` de la l. 659).

## Verdicts par point

- ACAL1504 : partiel (bloquant 2). La cause affichée est du français mesuré (`motifPanVide.ts:87-136`), jamais un `code`. La regex coupe au
  premier point : les nombres sont formatés avec une virgule (`fr(...)`), donc pas de troncature sur les causes actuelles. La cause
  « inconnue » (`Aucun module posé — …`) ne correspond pas et l'écran retombe sur la phrase de repli : c'est voulu. Note vide ou absente :
  `?? ''` puis `null`, donc la phrase de repli.
- ACAL1705 : ok. `CarteDevisCree.jsx:13-18` : l'effet dépend du seul `amenerA` ; le compteur `creations` (`BoutonDevis.jsx:322`) repart de 0
  au remontage, alors que `retour` persiste (`useIssueRetenue`) : au rechargement, la carte s'affiche sans scroll ni vol de focus.
  `scrollIntoView?.`/`focus?.` sont gardés. Il y a `tabIndex={-1}` et `role="status"`. Le test peut échouer (espion sur le prototype et
  `activeElement`), mais il ne joue ni remontage ni rendu suivant : la propriété « une seule fois » n'est prouvée que par lecture.
- ACAL1443 : ok. `commun/SelecteurFichier.jsx` est identique, ligne pour ligne, à l'ancien `SelecteurPlan` (diff l. 203-225 contre 382-403).
  Les deux appels de `PlanImporteCalage` gardent `id`, `testId`, `accept` et le libellé. `cal-photo-calage-monde` est conservé
  (`PhotoSiteCalage.jsx:600`). L'entrée `sr-only` reste dans l'ordre de tabulation (ce n'est pas `hidden`) et il y a
  `peer-focus-visible:ring-2` sur le bouton. Le test de PhotoSiteCalage peut échouer (classe, `for`, nom affiché).
- « Proposer ce contour » sans calque : ok sur le fond (`role="alert"`, sous le champ, effacé au choix, `aria-invalid`), mais il bloque sur
  la RÈGLE 1. Le test passe par le vrai composant (compte d'appels `importerPlan`).
- ACAL866 (a) : affirmations exactes. `features/ventes/module.config.jsx:153-156` ne déclare que `/ventes/devis`, `/action-requise` et `/nouveau` ;
  `router/index.jsx:679,683` ne déclare que `/ventes/devis/:id/3d` et `/design` ; `path: '*'` l. 719 ; `AtelierCoque.jsx:29`
  → `/ventes/devis/${devisId}` sans route (`git grep "devis/:id" origin/lot23/atelier-react -- frontend/src` : 3 occurrences, aucune `/ventes/devis/:id` nue).

Compte : ok 3 (ACAL1705, ACAL1443, constat ACAL866a) ; partiel 1 (ACAL1504) ; ok sur le fond mais règle cassée 1 (`ca4e636e9`).

## FACULTATIF

- `ca4e636e9` : avant, « Proposer » sans calque ne « faisait » pas « rien » : il ré-envoyait le fichier sans calque (`envoyerPlan`, l. 141-154,
  second `importerPlan`). Le nouveau refus est meilleur ; le message de commit est inexact.
- Le `<span role="alert">` est DANS le `<label>` du `<select>` : son texte entre dans le nom accessible du champ tant qu'il est affiché.
  `aria-describedby` serait plus propre.
- La cause « aucun anneau posable — … » (`motifPanVide.ts:90,98`), déjà servie avant la lane et désormais plus visible, emploie
  « anneau », un mot du code (`ringENU`) : à dire en clair (« aucune surface posable »).
- `PhotoSiteCalage` : `SelecteurFichier` reçoit sans `invalide` quand `erreurCalage` refuse le fichier.

A REPRENDRE: ca4e636e9 b5359b377
