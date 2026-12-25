PAS PRÊT : `origin/main` f0d34ca399 vient d'être fusionné (tête e56056ad11) ; le contrôle complet de cette tête tourne, résultat à suivre. Le code jugé « prêt » avant la fusion était 34e300b03a.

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

## Exécuté à `34e300b03a` (codes de retour)

- Django, 886 tests ciblés sur la vraie base (planche, plan de pose, câblage, chaînes, numéros, exports, chantier,
  empreinte, dégagements, légende) : OK, 0. flake8 (services + tests touchés) : 0.
- `garde_rendu.py` : `VERSION_RENDU 9 : 41a013664f…`, 0.
- Outil de toit `roofPro11` + parcours : 63 fichiers, 2 774 verts, 0. `npm run check` : 56 gelées, plafond 114, 0.
- `check_forme_code`, `check_test_placement`, `check_duplicats_litteraux` : 0.
- `ci_guards.py backend-lint-fast` : 0 (avec `lint-imports` installé dans le conteneur ; 22 contrats tenus).
  `ci_guards.py stage-names` : 1 — UNE garde en échec, due au conteneur et non à la branche :
  `scripts.tests.test_nightly_qa_scripts` (« pwsh introuvable : ce test ne se saute jamais », PowerShell absent
  ici ; 45 autres tests de ce module passent ; la branche ne touche aucun fichier de `scripts/`). À rejouer sur le
  poste ou en CI.
- À `13f685e580` seulement (les 9 commits suivants ne touchent pas le frontend) : vitest frontend calepinage 0,
  `e2eHooks` 3/3.
- Par les lanes, non rejoué par l'orchestrateur : PDF d'un calepinage de démonstration regardé (page du pan :
  « Cheminée » hors des modules ; A3 regardée avant le dernier commit seulement).
- Seulement lu / raisonné : aucun essai en navigateur sur cette branche ; pas de build du frontend ; M3 sur toit
  plat ; pose concave et autres formats de feuille non regardés ; la sonde des 3 000 grilles (P2) n'a pas été
  relancée après P3 et le pointillé concave.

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
