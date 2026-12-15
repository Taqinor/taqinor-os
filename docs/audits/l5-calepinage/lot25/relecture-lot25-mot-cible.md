# Relecture adverse — lot25/mot-cible
Tête relue : d4739176a8 · base : origin/dev-lot25 2909ce1b8b · 15/12/2026
Tâches visées : constat (a) de verdicts-R96 (« 60 posés / 60 cible » alors que 60 est le nombre à poser, pas une cible servie) ;
D-ACAL-155 (« Panneaux à poser » ≠ « Cible »). Le commit ne porte aucun identifiant ACAL.
Aucun golden, aucune liste d'exceptions, aucun `contract_samples` touché (`git diff --stat`).
## Exécuté
- apps/web : `vitest run optimizer.test.ts layoutEditorHydratePV27.test.ts layoutEditor.test.ts` : 3 fichiers, 221/221 ;
  `tsc -p tsconfig.check.json` rc 0 (apps/web n'a pas de config eslint : eslint sort sur le message de migration).
- Mutant (remettre « cible » aux deux endroits : `affichageErp.ts::texteSurDevis` et `panExistant.ts::noteEcartPoseRelue`) : ROUGE (9 tests).
- Mutant (`direEcartALaPose` force `'cible'`) : ROUGE (4 tests). Le cas avec cible servie garde « 16 posés / 7 cible (Factures du lead) » : pas d'affaiblissement.
- Appelants de production lus : tous passent par `direEcartALaPose` (layoutEditor.ts l. 1757 et 1786 ; optimizer.ts l. 1131 et 1134).
- `frontend/.../constructeur.js` ne lit pas le mot « cible » : pas de dépendance cassée côté ERP.
## Bloquant
- B1 (jumeau oublié, même défaut R96) — `apps/web/src/scripts/roofPro11/layoutEditor.ts` l. 266 :
  `renommerDt($('rp9-layout-cover'), opts?.chiffrage !== undefined ? 'Posés ÷ cible' : null)`. La valeur affichée en face
  (l. 1346) divise par `cibleOuABesoin(ctx, watt)` = `cibleDeLAtelier(...)?.panneaux ?? ctx.neededPanels` (affichageErp.ts l. 108).
  Sans cible servie, l'atelier ERP affiche donc « Posés ÷ cible » calculé sur le NOMBRE À POSER : exactement le mot que la
  branche retire ailleurs. L'utilisateur lit encore « cible » pour un chiffre qui n'en est pas une, sur le même écran.
## Facultatif
- `frontend/.../EtapePanneaux.test.jsx` l. 542 : fixture '13 posés / 13 cible — il reste de la place…' encore à l'ancien mot
  (l'assertion ne dépend pas du mot, donc le test reste vert ; à réaligner pour ne pas figer l'ancien libellé).
- `affichageErp.ts` l. 120 : le commentaire documente encore « N posés / M cible ».
- Commit sans identifiant ACAL : traçabilité du constat R96 (a) à ajouter dans le message ou le plan.
## Non vérifié
- Rendu réel de l'atelier (ERP et site public) non ouvert ; PDF : `git grep "posés /\|cible" services/rapport` ne trouve que des clés sans rapport (`chute_dc_cible_pct`…), aucune des deux phrases.
A REPRENDRE:
- B1 `layoutEditor.ts` l. 266 : « Posés ÷ cible » doit suivre la même règle (« cible » seulement si une cible est servie, sinon « à poser »).
