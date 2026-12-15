# File des lanes — calepinage L5 (15/12/2026, ~14:50 UTC)

Poste : 21 Go libres, processeur à 100 % avec 9 agents (tests d'écran) : remplir surtout avec des lanes sans tests lourds.

## En cours
| Lane | Branche | Fichiers |
|---|---|---|
| Lot 24, rouges CI serveur et gardes | lot24/ci-serveur | backend, docs/plans, scripts |
| Lot 24, rouges CI écrans | lot24/ci-ecrans | frontend/src, apps/web |
| Points à compléter, devis signé | lot25/points-a-completer | BoutonDevis, RailGuide |
| Une seule version de pose, 401 | lot25/une-version-de-pose | simulationFraiche, EtapePanneaux |
| Production par pan, « 98.0 % » | lot25/production-par-pan | PanneauProduction (mise en page), services/hors_reseau |
| Clavier de la carte, F1 et F2 | lot25/clavier-carte | mapDraw, clavier, layoutEditor |
| Listes à blanc, pourcentages | lot25/listes-a-blanc-2 | ventes/management |
| Critique outil-toit-5 | — | critique-lot25-g.md |
| Critique résultats, rapport | — | critique-lot25-h.md |

## Prêtes ensuite (dans l'ordre)
1. Critique lot25/electrique-lisible (ab8243cc7) + y jouer vitest et eslint (jamais joués).
2. lot25/vue-3d : visionneuse publique et jupe du toit en pente (départ lot24/ombre-toit). Coupée avant de partir.
3. Chiffres doublés à l'écran (53/55 %, 17 971/17 970) : après critique-lot25-h.
4. En-tête « non enregistré : N panneaux » (projet.js::sousTitrePose) : après points-a-completer.
5. Toast « La connexion a expiré » : phrase vraie pour un serveur lent (axios.js, apiError.js, 5 tests).
6. Branche d'intégration du lot 25 : plier les branches critiquées.

## Attend Docker
R87 (4 tâches), R88, R90, R78, R79, R80 ; essai des listes à blanc ; mesure de la liste des devis.

## Attend une décision de [nom masqué]
Onduleur de la base commune ; brouillon resté orange ; ACAL1280 ; ACAL1523 ; ACAL1540 ; liste niveau 15 ; terrain « Enregistrer » ; trois pans à 9 cm.
