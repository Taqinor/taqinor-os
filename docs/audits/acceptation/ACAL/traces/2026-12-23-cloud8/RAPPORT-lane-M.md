# Lane M — rapport (code joué 235d6c3b2a, front 4175, base erp_m3)
Spec neuf : /tmp/claude-0/s/596478613946/scratchpad/wm3/frontend/e2e/acceptation/acal23.spec.js (eslint 0 ; check_test_determinism sort en 1 sur d'autres fichiers, aucune ligne acal23). Rien commité, aucun fichier produit touché.

| Tâche | Rejeu existant | Parcours | Non joué | Ligne Playwright |
|---|---|---|---|---|
| ACAL700 | rouge (focus) | DÉFAUT ; toutes les autres clauses affirmées | société neuve / réglages société | ✘ 2 P81.resultat-incomplet — ACAL700 (38.0s) |
| ACAL935 | rouge (compte « n'a pas pu être lu », non reproduit ensuite) | DÉFAUT (mots différents) | sans matériel : aucun devis créé ; cadre « indéterminé » | ✘ 3 P81.a-completer-sans-materiel (32.4s) ; ✘ 4 P81.a-completer (1.8m) |
| ACAL792 | vert | PROUVÉE (SoC max 80 contre 100, recouvrement 409, max 3, part 60 / plafond 3,5 relus, 44 px) | rien | ✓ 5 P81.fenetres-batterie — ACAL792 (2.2m) |
| ACAL813 | vert | PROUVÉE (juillet, écart kWh, appliquer puis enregistrer : base 15/150, 44 px, téléphone) | rien | ✓ 2 P81.optimiser-mois — ACAL813 (45.7s) |
| ACAL815 | vert | PARTIEL | valeur « 2,4 m³/h » (série bouchonnée) | ✓ 7 P81.pompage-reservoir — ACAL815 (30.2s) |
| ACAL1314 | vert | PROUVÉE hors fidélité visuelle (non jugée) | verdict « FIDÈLE » à la maquette | ✓ 2 P81.montrer-client — ACAL1314 (1.9m) |
| ACAL1280 | vert | PARTIEL | clavier de la tuile de choix : `Tuile` n'est employée par aucun écran | ✓ 3 P81.pieces-coque — ACAL1280 (1.5m) |

Défauts
- 700. Promis : « Renseigner » ouvre le champ visé. Vu : le focus va à `pf-nom`, pas à `pf-ft-tcpmax`. Code : `features/calepinage/production/ResultatIncomplet.jsx::ficheDuPanneau` rend `/stock?produit=<id>` sans champ ; `pages/stock/StockList.jsx` (~l.1071) pose `setChampInitial(null)` à cette arrivée ; `ProduitForm.jsx` sait pourtant recevoir `champInitial`.
- 935. Promis : cadre du devis et résumé de l'affectation disent la même phrase. Vu (bureau et téléphone) : résumé « À compléter : 3 points », cadre « À compléter : 5 points (toutes les étapes) ». Écart apparemment voulu (commit 02b77c0646) : à arbitrer. `BoutonDevis.jsx::titreCarte`, `electrique/etatVerdict.js`, `AffectationChaines.jsx`.

Observations (non diagnostiquées)
- 813 : sur la fixture = exemple `champ_sol_sud.json` (24 modules, terrain 1000 m²), « Appliquer pour ce mois » puis enregistrer donne 188 panneaux à la réouverture ; le message ne parle que d'inclinaison et d'azimut. Peut venir de la fixture ; à vérifier.
- 935 sans matériel : message « La pose ne peut pas être simulée : le devis attend son chiffre », donc le cas « sans matériel » de la fiche ne mène à aucun devis.
- 700 : rédaction « N perte(s) manquante(s) » au lieu de la phrase de la fiche (L62A-G2-05).
- « Calcul de la conception du lead en cours » reste affiché sur cette pile ; `generer-devis` répond alors 409 (question ACAL2091), déclaré attendu dans 935 et 1314 puis confirmé.

Réserves : les lignes 700, 935, 792, 815 viennent du run n2 ; le fichier a été retouché ensuite (pour 935 : 409 déclaré attendu ; aide `calepinageSimule` élargie) sans les rejouer. 813 : run n3 ; 1280 : n4 ; 1314 : n5. PVGIS bouchonné : aucun chiffre de production jugé. Le proxy a refusé des appels sortants à power.larc.nasa.gov (403) pendant les runs ; non contourné.
Données : 0 lead, calepinage, produit, devis « cloud8-M » restant dans erp_m3 ; `mode_meteo` / `fenetre_annees` laissés. Captures : 39 `P81-*.png` dans wm3/docs/audits/acceptation/ACAL/captures/. Fiches de run (ACAL/2026-12-2x-*, qa-explorer) retirées. Logs : laneM/n2..n5.log.
