# CI PR 1635 (run 47639842592) — lanes front et web (lecture seule)
Journaux: C:/Users/kasri/AppData/Local/Temp/claude/s/966809459046/scratchpad/ci1635/ (v1full.c, v2.c, static.c, web.c)
frontend-lint = agrégat: échoue seulement parce que frontend-static et frontend-vitest-shard échouent.

| # | job | test | attendu / reçu | cause |
|---|-----|------|----------------|-------|
| 1 | vitest (1) | features/calepinage/__tests__/course_soleil.test.jsx > ACAL74 « source libre (lue sur le permis) » | « 7.5 m » / « 7,5 m » | DÉJÀ CONNU |
| 2 | vitest (1) | features/calepinage/documents/PanneauDocuments.test.jsx:962 « deux colonnes : Prêt à envoyer ? … » | titres attendus [Toit, Panneaux — 3 bons, Électrique — 3 bons, Résultats — 2 bons] / reçus [Toit, Panneaux — 2 bons, Électrique — 3 bons, Résultats — 3 bons] | (b) |
| 3 | vitest (2) | pages/ventes/ToitureDesign.golden.test.jsx:141 « mode devis : DOM + journal du builder » | journal initRoofToolPro8: attendu setReferenceContourVisible(true) puis serializeLayout ; reçu serializeLayout puis setReferenceContourVisible(true) (ordre inversé, fin de journal) | (d) |
| 4 | static | node --test src/**/*.test.mjs : « not ok 481 aucun data-testid="cal-*" hors contrat » (e2eHooks.test.mjs:1039) ; 4578 pass / 1 fail. Seule étape en échec (« tests de logique pure »). | 11 repères hors contrat: cal-devis-regler, cal-devis-etat (BoutonDevis, CarteDevisCree), cal-pose-erreur-autre, cal-pan-dimensions, cal-toit-pente-revenir, cal-compte-reessayer, cal-elec-pose-changee, cal-periode-meteo, cal-sur-non-raccordes, cal-periode-meteo-resultat | DÉJÀ CONNU |
| 5 | web-build-test | apps/web/tests/tunnelCarte.test.ts:252 « WAUD1 build présent : le worker référencé par le chunk MapLibre existe » | expect(chunk).toBeTruthy() reçu undefined (aucun dist/client/_astro/maplibre-gl.*.js). 1 fail / 10426, 358 fichiers verts. Pas d'erreur astro check/tsc. | (e?) non élucidé |

## Causes
A. 2 tests (course_soleil, e2eHooks): connus.
B. PanneauDocuments « 3 bons »/« 2 bons »: le groupement « Prêt à envoyer ? » a changé, Résultats a gagné 1 contrôle et Panneaux en a perdu 1. Commit probable: cb2d70d30 (R81 : « Ombrage proche chiffré », « kWh déclaré », « Hypothèses de consommation » rangés sous Résultats) — changement VOLONTAIRE, test existant non mis à jour (il n'a pas été touché dans origin/main..HEAD). Catégorie (b). Fichier: documents/PanneauDocuments.test.jsx ligne 962 (lignes ~960-962 aussi: « 9 contrôles sur 10 » passe encore). Le commit ac26a43bc (rail) est à vérifier en second.
C. Golden ToitureDesign: la fin du journal du builder en mode devis a deux entrées permutées (setReferenceContourVisible / serializeLayout). Le seul commit touchant le golden dans la plage ajoute une attente de relecture (waitFor cal-toit-soleil, commit 465f6437b « goldens toiture ») — la capture dépend de la minuterie 500 ms de useEtatToit; ordre vraisemblablement instable ou changé par une correction du lot. Catégorie (d), à régénérer ou stabiliser; non prouvé lequel.
D. web tunnelCarte WAUD1: apps/web a 70 fichiers modifiés dans le lot (roofPro11/*, BarreSoleil.astro, visionneuseSoleil.ts, roof.ts) mais aucun fichier de config build ni de dépendance maplibre. Le test saute si dist/client/_astro est absent; il y est présent sans chunk maplibre-gl.*.js (nom de chunk changé par le découpage Rollup ?). NON vérifié localement (pas de build lancé). main est vert (3 derniers runs CI success). Hypothèse: un import ajouté par le lot change le nommage/découpage du chunk MapLibre.

Non couvert: aucun build ni test relancé; cause D non prouvée; B: commit désigné par recherche de texte, pas par bisect.
