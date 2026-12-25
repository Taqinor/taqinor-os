PRÊT À JUGER 0362cfd8a0



# Cloud 4 — rapport de fin de tour (`lot69/cloud4b-suite`)

Détail complet, constat par constat : `docs/audits/l5-calepinage/CLOUD4B-SUITE.md` (et `CLOUD4-OBSTACLES.md` pour la
branche précédente, entrée au lot 80).

## Fait (poussé)

| Sujet | Commits | État |
|---|---|---|
| Numérotation des panneaux sans trou, une source par côté, parité atelier / serveur | `8c9d82eee7`, `e75fb72abb`, `dcca42de72`, `2555d297da` | exécuté |
| (a) documents du chantier : mêmes numéros que le plan | `481a92cd10` | exécuté (rouge « n°2, n°3, n°13, n°24 » → « du n°1 au n°4 ») |
| (b) version de rendu | `dd49d4b7f7` | `VERSION_RENDU` 9, empreinte refigée après chaque fusion |
| (c) un pan câblé garde ses numéros, l'écran le dit | `a170ccaf45`, `2715291feb` | exécuté ; le rouge du test d'écran de la phrase n'a pas été vu |
| « Aligner les rangées » : propriété sur 200 toits, deux causes corrigées | `048c1a632a`, `bf7f4edd4d`, `73d9d14811` | exécuté (280 échecs / 518 → 0 / 516) |
| Annuler après « Retirer un panneau » | `949129b217` | tenait déjà ; test ajouté |
| Fusions | `origin/lot69/integration-83`, puis `origin/main` `235d6c3b2a` (`13f685e580`) | conflits : `empreinte_livrable.py` (7 de main, 9 à nous), `alignementRangees.test.ts` (les deux côtés), `CODEMAP.md` (main) |

## Non fait

- **Retrait latéral + acrotère : rien d'aligné.** Aucune règle écrite ; trois écarts atelier / serveur mesurés
  (plus grand contre somme : 15 × 10 portrait 30 / 20 panneaux ; acrotère ignoré en bout de rangée au serveur ; axes
  latéral / extrémité croisés dans `entreeMoteur.ts::rivesDe`). Les fichiers à changer (`apps/web/src/lib/`,
  `backend/django_core/core/calepinage/`) sont hors des dossiers que le fondateur a donnés à cette lane. Le test de
  parité sur 50 toits n'est pas écrit.
- Tâches ACAL ouvertes du terrain (tri en lecture seule, 17 retenues) : aucune à construire. 4 semblent déjà
  faites (ACAL2172, 2162, 2161, 1720 — à vérifier avant coche), 11 sont des preuves à l'écran, 2 attendent le
  fondateur (ACAL487, ACAL1026). ACAL1330, cochée, est dite partielle par le journal du lot 7 (non vérifié).
- Pavage des toits en L : pas touché (attend le lot 81 dans `main`).
- Rien de cette branche n'est joué en navigateur ni regardé sur un PDF.

## Questions pour le fondateur

1. Retrait latéral et retrait d'acrotère saisis ensemble : le plus grand des deux, ou la somme ? Et cette lane
   peut-elle modifier `apps/web/src/lib/` et `core/calepinage/` pour aligner ?
2. Panneaux : « sans trou » partout, y compris sur un pan câblé, ou numéros gardés dès qu'un pan est câblé
   (construit) ? Une conception avec chaînes a tous ses pans câblés : « sans trou » ne s'y voit donc presque plus.
   D-ACAL-315 (fondateur) parle des CHAÎNES ; D-ACAL-341 et 361 (orchestrateur, à confirmer) disent « repères
   stables » et « invariant si câblé ». D-ACAL-341 contredit « sans trou » sur un pan non câblé avec retrait.

## Exécuté à `e56056ad11` (après fusion de `origin/main` `f0d34ca399`) — un seul contrôle, codes de retour

Conflits de la fusion : `empreinte_livrable.py` (8 de main gardée, la nôtre reste 9, empreinte refigée
`5b7476e42e…`), `test_acal_empreinte_livrable.py` (attend 9), `optimizer.ts` (imports de main + `retraitsDuPavage`),
`CODEMAP.md` (main).

| Contrôle | Code |
|---|---|
| `check_forme_code.py --base origin/main` | 0 |
| `check_test_placement.py --base origin/main` | 0 |
| `check_duplicats_litteraux.py` | 0 |
| `codemap_fingerprint.py --check` | 0 |
| `garde_rendu.py` (rien à refiger) | 0 |
| Django, modules ciblés sur la vraie base (planche, plan de pose, câblage, chaînes, numéros, exports, chantier, empreinte, dégagements, légende) | 0 |
| flake8 services + sélecteurs calepinage | 0 |
| vitest `roofPro11` + parcours | 0 |
| `npm run check` (apps/web) | 0 |
| vitest frontend calepinage + `ToitureDesign.golden.test.jsx` | 0 |
| `node --test "src/**/*.test.mjs"` (frontend) | 0 |
| eslint frontend calepinage | 0 |
| `ci_guards.py backend-lint-fast` | 0 |
| `ci_guards.py stage-names` | 1 — trois gardes rouges, lues une à une (ci-dessous) |

Les trois gardes rouges de `stage-names` à `e56056ad11` :
- `check_api_shapes.py` : VRAI défaut de la branche, corrigé à `0362cfd8a0`. `ParcoursDuPan.jsx` lisait
  `data.electrique.affectation` alors que le serveur répond `data.resultat.electrique` : le « Module n° » affiché
  n'aurait jamais reçu le numéro. Le test simulait la mauvaise forme. Rouge une fois le mock aligné, vert après
  correction ; `CheminementCables.test.jsx` 21 verts, eslint 0, `check_api_shapes.py` relancé seul : OK.
- `check_stages.py` : dû au conteneur. Les 143 lignes signalées sont TOUTES sous `.claude/worktrees/agent-*`
  (anciens arbres de travail des lanes, non suivis par git) ; aucune dans le dépôt.
- `scripts.tests.test_nightly_qa_scripts` : dû au conteneur (« pwsh introuvable », PowerShell absent).
À `0362cfd8a0`, `ci_guards.py stage-names` n'a pas été relancé en entier (34 minutes ici à cause des arbres de
travail) : seule la garde corrigée l'a été.

Non comparé par noms à `origin/main` : les suites ciblées sont vertes en entier, il n'y a pas d'échec à comparer.
Seulement lu / raisonné : aucun essai en navigateur sur cette branche ; pas de build du frontend ; la suite Django
complète n'est pas lancée (pas de MinIO ici).

## Tour 3 — restes repris (9 commits, test rouge vu pour chacun)

| Constat | Commit |
|---|---|
| M1 la note de pose gardait l'ancien compte après un changement de marge (« 14 panneaux posés » avec 15) | `aca20d6902` |
| M2 une pose rouverte en « Garder » ne redisait pas « Retraits appliqués » | `2e7908ce5f` |
| M3 alignement « Gauche » : pente 7,3 × 7, latéral 0 → 1,323 m du bord pour 0,50 annoncé ; après : 0,50 m, toujours 8 panneaux | `3c2364c970` |
| P1 plan de pose est-ouest : ligne du versant ouest coupée (519 > 408) | `6f048670af`, `690028aeb7` |
| P2 lettres N / S / E / O sur une cote aux coins (15 cas / 3 000 grilles → 0) | `e48c50e447` |
| P3 nom d'un obstacle sur un module voisin | `8db6b7932a`, `34e300b03a` (son message dit « empreinte refigée » : elle n'a pas bougé sur ce commit) |
| Obstacle concave sans pointillé de dégagement | `b3ec15b259` |

Restes vus, non touchés : la cause de M3 est aussi dans `apps/web/src/lib/phasePavage.ts` (hors périmètre : un
appelant hors `roofPro11` garde l'ancien départ ; un retrait d'extrémité inférieur à l'acrotère peut décaler de même
la première rangée, non mesuré) ; `gesteReglage.ts` ~153 : Annuler / Rétablir d'un retrait réécrit la note avec
`describeSetbacks` et son libellé additif ; page du pan : « O » et « E » posés sur leur trait de cote.
