PAS PRÊT : à la tête refusionnée `13f685e580`, la suite de l'outil de toit, le frontend calepinage et `ci_guards.py` tournent encore (le conteneur a redémarré en cours de route) ; ce fichier passera à « PRÊT À JUGER » dès qu'ils sont verts.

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
| Fusions | `origin/lot69/integration-83`, puis `origin/main` `235d6c3b2a` → `13f685e580` | conflits : `empreinte_livrable.py` (7 de main, 9 à nous), `alignementRangees.test.ts` (les deux côtés), `CODEMAP.md` (main) |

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

## Exécuté à `13f685e580`

- Django, 825 tests ciblés (planche, plan de pose, câblage, chaînes, numéros, exports, chantier, empreinte) sur la
  vraie base : OK, code 0. Un premier passage a rendu 5 erreurs, redis étant tombé au redémarrage du conteneur ;
  relancé redis, repassé vert.
- `garde_rendu.py` : `VERSION_RENDU 9 : 1746c14d17…`, code 0.
- `lint-imports` : 22 contrats tenus, code 0. `ci_guards.py backend-lint-fast` : son seul échec était
  `lint-imports` absent du conteneur (code 127) ; relance en cours avec l'outil installé.
- En cours : `roofPro11` + parcours, `npm run check`, frontend calepinage, `e2eHooks`, `ci_guards.py` (deux lots),
  forme, placement.

## En cours (lanes)

- Atelier, marges : note de pose qui garde l'ancien compte après changement de marge ; « Retraits appliqués »
  absent à la réouverture ; alignement « Gauche » à 1,3 m du bord à vérifier.
- Plan de pose imprimé : ligne du versant ouest coupée (pose est-ouest), étiquettes tassées aux coins, étiquette
  d'obstacle sur un module.
