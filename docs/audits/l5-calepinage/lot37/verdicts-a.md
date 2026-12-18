# Lot 37 — preuves par test, écrans Toit et Panneaux, groupe A

Tests lancés ici : `npx vitest run` dans `apps/web` (jonction vers un `node_modules` voisin ; pour les bancs qui importent une feuille de style de la carte, config temporaire non commitée avec `server.fs.strict=false`). Aucune case du plan n'est cochée.

| Tâche | Verdict | `fichier::test` | Exécuté ici | Remarque |
|---|---|---|---|---|
| ACAL434 | prouvée par test ajouté | `apps/web/tests/userJourneyPro11.test.ts::ACAL434 — « ▶ Lecture jour » fait croître l’heure du soleil…` | oui (2 passés) | minuteurs simulés ; `boot()` reçoit un paramètre `reducedMotion` (défaut inchangé). L'ombre portée 3D reste à ACAL1820. |
| ACAL470 | prouvée par test ajouté | `apps/web/tests/userJourneyPro11.test.ts::ACAL470 — un objectif tapé fixe le plus petit N…` (ajout : 97 % de la production de 3 panneaux ⇒ 3, sans marge) | oui | échouerait avec une marge de 10 % |
| ACAL546 | prouvée par test ajouté | `apps/web/src/scripts/roofPro11/matrix.test.ts::ACAL546 — les puces d’objectif sont posées AU-DESSUS du tableau…` | oui (33 passés) | rendu sur vrai toit plat : reste P5 |
| ACAL851 | prouvée par test ajouté | `apps/web/src/scripts/roofPro11/zones.test.ts::ACAL851 — pan au module 710 W + pan sans module…` | oui | Total = 7,1 + 3,6 = 10,7 kWc |
| ACAL515 | prouvée par test ajouté | `apps/web/src/scripts/roofPro11/cablageLot2.test.ts::ACAL515 — « Pivoter le site » par le champ, le bouton et le vrai Annuler` (2 tests) | oui (9 passés) | clic réel, refus sous `#rp9-site-erreur`, Annuler réel de `layoutEditor`. Tailles ≥ 44 px : P5. |
| ACAL551 | prouvée par test ajouté | `apps/web/src/scripts/roofPro11/layoutEditor.test.ts::ACAL551 — revenir sur une position valide après un obstacle efface la silhouette AVANT le relâchement` | oui (17 passés) | l'assistant `glisser` rend aussi `peinturesAvantRelachement` |
| ACAL717 | prouvée par test ajouté | `shadingUi.test.ts::ACAL717 — courbe « direct perdu »…` et `courbeDirectPerdu.test.ts::ACAL717 — une heure sans soleil coupe le tracé…` | oui | voir remarque 1 |
| ACAL1340 | prouvée par test ajouté | `apps/web/src/scripts/roofPro11/shadingUi.test.ts::ACAL1340 — la couleur d’un module peinte sur la carte suit la palette…` | oui | rampe atelier ≠ rampe du site au même accès |
| ACAL1620 | à voir à l'écran (non prouvée) | aucun test commité | non | essai dans `userJourneyPro11.suite.test.ts` : après réouverture d'un toit plat 10 × 7 m avec obstacle 3 × 3 × 8 m, `#rp9-solar-access` dit « non calculé (aucun module posé sur ce pan) » (le banc ne repave peut-être pas la pose). Mesure à l'écran : rouvrir le calepinage de la fiche (T-ACAL1620) et lire l'accès (attendu ≈ 95,7 %) sans toucher à la hauteur. À défaut, le banc doit poser les 6 panneaux avant de rouvrir. |
| ACAL1404 | non traitée (plafond d'appels) | — | non | reste : `rouvrir(doc)` avec `existant: true` dans `userJourneyPro11.test.ts` |
| ACAL1298 | non traitée (plafond d'appels) | — | non | reste : ordre des blocs dans `EtapePanneaux.test.jsx` |
| ACAL1804 | non traitée (plafond d'appels) | — | non | reste : rendre `ToitureDesign.calepinage.test.jsx::ACAL1804` autonome (rouge seul d'après la fiche, non revérifié) |

Remarque 1 (ACAL717) : la phrase de la courbe commence par le mois en minuscule (« décembre (jour milieu de mois) : … ») ; le test l'accepte telle quelle. Une majuscule serait une retouche de `courbeDirectPerdu.ts::phraseDirectPerdu`, non faite (le test existant attend « Décembre » avec un libellé fourni).
