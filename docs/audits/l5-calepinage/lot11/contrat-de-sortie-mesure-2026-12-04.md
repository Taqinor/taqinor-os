# Contrat de sortie L5 calepinage — mesure du 04/12/2026

Mesure en lecture seule du contrat `docs/audits/l5-calepinage/contrat-de-sortie.md` (K1 à K17), sur la branche
`dev-lot11` (tête `916e5dec9`, PR #1588). Première mesure complète du contrat. Aucun fichier du produit n'a été modifié.
La pile privée de revue n'a pas servi : aucune mesure ne demandait de lire son API, et elle sert `e28b882c6`, sans le lot 11.

Instruments employés (tous joués ou lus dans cette session) :
- **Registre** `docs/audits/l5-calepinage/registre/` (604 constats, 1 525 événements), calculé par un script jetable
  (lecture seule, BOM toléré). Chaîne : constat → `consolidation` (`retenu`, `tache`) → `contre-verification` sur la tâche.
- **CI de la PR** : run `47355712243` sur `916e5dec9` (terminé, **échec** : voir la remarque R1).
- **Suite complète la plus récente qui contient le lot 10** : run `47340846725` (« Release verify (full suite) »), job
  `e2e-full` terminé en échec, sur `842b20f8b`. Ce commit contient `e28b882c6` ; par rapport à lui, il ne change que la CI et
  `e2e/lead-pro-capture.spec.js`. Il ne contient PAS le lot 11.
- **Dernier nocturne programmé** : run `47263193194` sur `0ff5d6003`, AVANT la fusion du lot 10. Il sert seulement de comparaison.
- Commandes locales : `node --test src/features/calepinage/langageVisuel.test.mjs` ;
  `python -m unittest apps.calepinage.tests.test_parcours_pa2` ; `python scripts/check_acceptation.py`.

## Tableau

| K | ce qu'elle mesure | seuil | valeur mesurée | verdict | commande / source |
|---|---|---|---|---|---|
| K1 | constats S1-S2 ouverts | 0 | **157**. Tour 2 : 45 S1-S2 `retenu` dont la tâche n'a aucune contre-vérification `ok` (4 S1 : T2-F2-DOCS-a-005, T2-F2-GESTES-004, T2-F2-POSE-a-009, T2-F2-SIMU-a-005). Tours 3 à 6 : 112 S1-S2 (9 S1) sans AUCUNE consolidation (aucun événement `consolidation` après le tour 2). | ECHOUE | script registre : constats S1/S2 → dernier `consolidation` → `contre-verification` de `tache` |
| K2 | constats S3 ouverts par écran | ≤ 3 par écran | 318 S3 ouverts (non écartés, sans contre-vérification `ok`). Rangés sur la liste fermée par mots-clés de `ecran` (approximatif) : Résultats 59, Documents 56, Panneaux 42, Toit 42, Électrique 19, Téléphone (relevé) 15, Montrer au client 5, Tablette 2, Liste 2, Démarrage rapide 2, Schéma 1 ; hors liste 73. **7 écrans au-dessus de 3** | ECHOUE | même script, rangement par expressions régulières sur le champ `ecran` |
| K3 | corrections contre-vérifiées par un relecteur neuf | ≥ 85 % `ok`, 0 `regression` | 572 tâches contre-vérifiées, dernier verdict : 334 `ok` (**58,4 %**), 206 `partiel`, 19 `non-fait`, 12 « non essayé », **1 `regression`** (ACAL510, dernier verdict = `regression`) | ECHOUE | script registre, étape `contre-verification`, dernier verdict par tâche |
| K4 | rendement du tour par relecteur | ≤ 1/3 du tour 1 | tour 6 : 16 constats / 1 relecteur = **16,0** ; tour 5 : 37 / 2 = 18,5 ; tour 4 : 245 / 12 = 20,4. Base du tour 1 : 136 / 5 = 27,2 (seuil 9,1). Base reprise de `T1/B1, F1, S1, S2, T1.md` (25 + 32 + 27 + 25 + 27), car les fichiers `T1-*.jsonl` ne sont pas au registre. Avec la base du tour 2 prise au registre (10,9, seuil 3,6), la mesure échoue aussi. | ECHOUE | script registre (constats par tour et par relecteur) + `T1/*.md` |
| K5 | parcours critique lead → … → documents, 3/3 vert | 3 passages sur 3, sur l'instrument puis en CI | CALX386 (« atelier → simulation → électrique → documents → devis → retour CRM ») et CAL221 verts UNE fois par run : PR `916e5dec9`, `842b20f8b`, `0ff5d6003`. Ce sont trois builds différents. Aucun 3/3 sur un même build ; aucun passage sur l'instrument. CALX386 ne trace pas le toit ni les panneaux depuis le lead. | NON MESUREE | logs des jobs `e2e-shard` (PR) et `e2e-full` (47340846725, 47263193194) |
| K6 | étapes et saisies jusqu'au résultat complet ; contrôles du 1er écran ≤ base | ≤ 5 étapes ; 0 saisie technique obligatoire ; ≤ base | `calepinage-mesures-ecran.spec.js` ACAL385 : **`controles_visibles` 37 > base 34**, sur `842b20f8b` et sur `0ff5d6003`. ACAL1286+1293 rouge aussi : la base (34) dépasse le plafond de la maquette (33). ACAL478 (budget du mode guidé) n'a pas tourné (mode série). Étapes = 5 : repris de la base committée, non re-mesuré. Saisies techniques : non mesuré. | ECHOUE | job `e2e-full` du run 47340846725, échecs 14 et 15 |
| K7 | mesures d'écran (beauté) | 0 classe héritée ; aucun texte < 12 px ; cibles ≥ 44 px ; atelier suit le thème | 3 critères sur 4 joués sur la tête : la garde « un seul langage visuel » passe 9/9 (ACAL479, 0 classe héritée ; ACAL438, aucun texte < 12 px ; ACAL1823, thème). Cibles ≥ 44 px : non mesuré. La spec de mesures est rouge avant d'arriver à `cibles_sous_44px`. La base committée porte `cibles_sous_44px: 7` (repris, non re-mesuré). | NON MESUREE | `node --test src/features/calepinage/langageVisuel.test.mjs` (9 pass, 0 fail) |
| K8 | jugement par paires contre les maquettes | 0 ÉLOIGNÉ, ≥ 10/13 FIDÈLE, 2 relecteurs aveugles | Aucun jugement joué. Dernier relevé du registre (tour 3, UN relecteur, B3) : 0 FIDÈLE, 6 PROCHE, 6 ÉLOIGNÉ, 2 non comparés. Repris, non re-mesuré. | NON MESUREE | registre, événements `fidelite-maquette` |
| K9 | violations axe automatiques | 0 | `calepinage-a11y.spec.js` : 4/4 verts (clair et sombre, liste et atelier), donc **0 violation**, sur `842b20f8b` (main + lot 10). Au nocturne `0ff5d6003`, d'avant le lot 10 : 1 violation `color-contrast` (serious) sur `.cliste-compteur` en sombre. La spec n'est pas jouée par la CI de la PR : le lot 11 (qui touche `RailGuide.jsx`, `onglets.js`, `ToitureDesign.jsx`) n'est pas mesuré. | PASSE (sur `842b20f8b`) | job `e2e-full` du run 47340846725 |
| K10 | goldens d'ACAL382-383 inchangés sauf changement nommé | inchangés | CI de la PR `916e5dec9` : `GoldenTroisProjetsTest.test_les_trois_projets_rejouent_leur_golden` ok (ACAL382) ; `tests/userJourneyPro11.test.ts` 38 tests ok (ACAL383, `web-build-test`). Le diff du lot 11 (`e28b882c6...HEAD`) ne touche aucun fichier golden. Changements de golden depuis le 22/11 : ACAL1672, ACAL2037, ACAL982, ACAL1655, chacun nommé par sa tâche. | PASSE | logs des jobs `backend-tests-shard` et `web-build-test` du run 47355712243 ; `git log bfb859c90..HEAD -- …/golden_simulation/` ; `git diff --name-only e28b882c6...HEAD` |
| K11 | critique adverse du diff serveur, par vague + finale | 0 bloquant | Ni jouée ni lue. Aucune critique du diff serveur du lot 11 n'est présente dans `lot11/`. | NON MESUREE | `ls docs/audits/l5-calepinage/lot11/` |
| K12 | reste estimé (Chapman) | rapporté seulement | Aucun calcul dans le dépôt (le mot « Chapman » n'apparaît que dans le contrat). Le registre ne marque pas les constats communs à deux relecteurs sur les écrans centraux. | NON MESUREE | grep « chapman » dans `docs/audits/l5-calepinage` |
| K13 | promesses du complément servies | 100 % | **0 / 17 tenues (0 %)** : les 17 promesses sont `a_venir`. La garde est verte parce que `A_VENIR_MAX = 17` le permet. | ECHOUE | `python -m unittest apps.calepinage.tests.test_parcours_pa2` (4 OK) + comptage de `parcours/promesses_complement.json` |
| K14 | délai d'interaction, glissé de 500 modules | ≤ 200 ms | **360 ms** (médiane de 3 : 352 / 384 / 360) sur `842b20f8b` ; 392 ms au nocturne `0ff5d6003`. Mesuré sur le runner de CI, pas sur une pile au repos. La spec plafonne elle-même à 500 ms. | ECHOUE | ligne `[ACAL440]` du job `e2e-full`, runs 47340846725 et 47263193194 |
| K15 | écart moteur ↔ PVGIS et ↔ pvlib publié, seuil de régression | publié + seuil | Publié dans `apps/calepinage/donnees/banc_validation.json` (ACAL474, 20/11, pvlib 0.16.1) : écart annuel contre PVcalc de 8,19 à 10,63 %, contre pvlib de −0,07 à +0,01 %, sur 4 sites. Seuil = gel au pas d'arrondi publié. `BancQuatreSitesTest` vert sur la CI de la PR `916e5dec9`. | PASSE | log `backend-tests-shard` du run 47355712243 ; `apps/calepinage/tests/test_calx195_validation.py::BancQuatreSitesTest` |
| K16 | tâches « code livré, preuve en direct due » | 0 sans verdict ; chaque `ok` couvert | `check_acceptation.py` sort en code 0 grâce à la dette gelée. ACAL : 549 tâches cochées à preuve, **263 couvertes, 286 en dette**. Plans : **577** lignes ACAL `- [BLOCKED: code livré … preuve en direct due`. Plus 127 tâches du lot 10 non cochées (repris de `lot11/preuves-a-jouer.md`, en cours de preuve). | ECHOUE | `python scripts/check_acceptation.py` ; grep `^- \[BLOCKED: code livr` sur `docs/plans/PLAN_AUDIT_*.md` |
| K17 | rouges de la suite complète qui lisent le calepinage | 0 | **18 rouges** sur `842b20f8b` : visuel ×2, tactile ×4 (ACAL988, ACAL1813), mesures-écran ×2, studio ×3 (ACAL402, coque), atelier-téléphone ×4 (ACAL482, 1745, 1807, 1812), horizon ACAL521 ×2, monkey calepinage ×1. 16 rouges au nocturne `0ff5d6003`. Sur la liste du 22/11 : ACAL440 (perf), `test_calx389` et `test_calx328` sont verts ; ACAL521 et monkey restent rouges. | ECHOUE | job `e2e-full` des runs 47340846725 et 47263193194 |

**Compte : 3 PASSE (K9, K10, K15), 9 ECHOUE (K1, K2, K3, K4, K6, K13, K14, K16, K17), 5 NON MESUREE (K5, K7, K8, K11, K12).**

## Ce qu'il faut pour faire passer chaque mesure ECHOUE ou NON MESUREE

- **K1** : consolider au registre les 112 constats S1-S2 des tours 3 à 6 (aucun ne l'est). Faire contre-vérifier par un
  relecteur neuf les 45 tâches du tour 2 restées `partiel`, `non-fait` ou sans verdict, à commencer par les 4 S1. Si les
  corrections ont été prouvées hors du registre (traces de lot), le registre ne le sait pas : il faut les y verser.
- **K2** : même consolidation pour les S3. Puis ramener Résultats, Documents, Panneaux, Toit, Électrique, Téléphone (relevé)
  et Montrer au client à 3 S3 ouverts au plus chacun. Le rangement par écran devient fiable si chaque constat porte un champ
  `ecran` pris dans la liste fermée.
- **K3** : contre-vérifier à nouveau les 206 `partiel` et les 19 `non-fait`, et traiter la régression ACAL510 jusqu'à `ok`.
  Il faut atteindre au moins 486 `ok` sur 572.
- **K4** : faire un tour de relecture neuf à au moins 2 relecteurs, avec un rendement ≤ 9,1 constats par relecteur
  (base du tour 1), et verser les constats du tour 1 au registre pour que la base soit lue au même endroit.
- **K5** : faire passer la spec du parcours guidé de bout en bout (lead, tracé du toit, panneaux, électrique, résultat
  complet, devis, documents) 3 fois de suite sur l'instrument (`--repeat-each=3`), puis en CI sur le même build.
- **K6** : ramener `controles_visibles` à la base 34 au plus (37 mesurés), et la base elle-même sous le plafond de la
  maquette (33). Laisser tourner ACAL478 (budget du mode guidé, ≤ 5 étapes) et compter les saisies techniques obligatoires.
- **K7** : faire passer ACAL385 pour que la spec de mesures atteigne `cibles_sous_44px`, puis viser 0 cible sous 44 px
  (la base committée en tolère 7).
- **K8** : deux relecteurs aveugles jugent les 13 écrans contre la maquette v2, avec l'accord rapporté. Il faut ≥ 10 FIDÈLE
  et 0 ÉLOIGNÉ. Le dernier relevé en avait 6 ÉLOIGNÉ.
- **K9** : rejouer `calepinage-a11y.spec.js` sur le lot 11 (suite complète sur `dev-lot11` ou après sa fusion), le lot
  touchant le rail guidé et l'atelier.
- **K11** : une critique adverse neuve du diff serveur du lot 11 (`e28b882c6...916e5dec9`, côté `backend/`), verdict
  0 bloquant, versée dans `lot11/`.
- **K12** : deux relecteurs sur les deux écrans centraux (Atelier — Toit, Atelier — Résultats), même build, constats
  communs marqués. Puis publier N = (n+1)(K+1)/(k+1) − 1 sous forme de fourchette.
- **K13** : servir les 17 promesses de `parcours/promesses_complement.json` (statut `tenue` + oracle résolu) et baisser
  `A_VENIR_MAX` jusqu'à 0.
- **K14** : ramener la pire interaction du glissé de 500 modules sous 200 ms, mesurée par `calepinage-perf.spec.js` sur
  une pile au repos (le runner de CI donne 360 ms).
- **K16** : jouer la preuve en direct des 577 tâches ACAL « code livré » et des 127 du lot 10, avec un enregistrement
  d'acceptation PASS pour chaque `ok`, jusqu'à vider la dette ACAL (286).
- **K17** : réparer ou requalifier les 18 rouges calepinage de la suite complète, puis un nocturne vert sur le calepinage.

## Remarques hors contrat (constatées pendant la mesure)

- **R1 — CI de la PR #1588 rouge sur `916e5dec9`** (run 47355712243 : `ci-gate` en échec). Échecs qui lisent le calepinage :
  - backend `apps.calepinage.tests.test_api_raccordement.RaisonCourteDuVerdictTest.test_le_courant_dit_quelle_grandeur_est_comparee` (ERROR) ;
  - vitest `atelier/PanneauVersions.test.jsx` (ACAL23, « restauration confirmée → GET layout/ relu… ») ;
  - vitest « T4-U4-007 — Régler sur Dossier électrique… » ;
  - vitest « Lot 11 — une étape « fait » qui garde des points à régler n'est jamais dite « fait » » ;
  - `getLeadPhotoToit is not a function` dans les logs vitest ;
  - aussi en échec : `stage-names`, `frontend-static`, `frontend-lint`, `backend-lint(-fast)`.

  Ces échecs n'ont pas été diagnostiqués ici.
- **R2 — le registre n'est plus tenu après la consolidation du tour 2.** 0 événement `consolidation` pour les 364
  constats des tours 3 à 6. K1 à K3 lus au registre sont donc des bornes hautes de ce qui reste ouvert, pas une preuve que
  ces constats ne sont pas corrigés.
- Non couvert : aucune mesure sur appareil réel, aucune semaine simulée, rien en production. La pile de revue n'a pas été
  utilisée. Aucun build du front n'a été lancé : le poids du bundle ne fait pas partie du contrat.
