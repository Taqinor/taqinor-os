# Relecture adverse — cloud/champ-trace-serveur
Tête relue : 76a2546ce8 · base : origin/dev-lot25 bdcd40f2b9 (base de fusion dd5d4f37b0, fusion propre `merge-tree`) · 2026-12-15
Tâches visées : reprise des bloquants du champ au sol tracé (relecture-lot25-champ-trace, -champ-trace-3d, -reprises-o B1).

## Exécuté
- Cas de mesure : champ tracé 40 m E x 12 m N et rectangle non tracé 20 x 10, azimuts 90/135/270/180. « Ancien plan » = réponse du vrai moteur Python avec la demande de origin/main 19b2535bc8. « Nouveau plan » = demande de la branche. Scripts et sorties dans scratchpad/cts/m/.
- Demande : sur main, le contour part toujours tel quel, sans marqueur. Sur la branche, le champ tracé est tourné à 90/135/270 avec `repereTables: 'rangees'`, pas à 180. Le rectangle n'est jamais tourné ni marqué (correctif `useAtelierBoot.js::demanderPlanSurfaceDepuis`, `estSurfaceTracee`). La demande ModeTerrain est identique à celle de l'atelier.
- Coins de table hors contour (16 cas = ancien/nouveau x tracé/rectangle x 4 azimuts) :

| lecteur | ancien tracé | nouveau tracé | ancien rect. | nouveau rect. |
|---|---|---|---|---|
| 2D `ModeTerrain.helpers.js::vueDuChamp` | 0 | 0 | 0 | 0 |
| 3D `poseSurfaces.ts::construireMaillagesPose` | 0 | 0 | 0 | 0 |
| 3D via `public_views.py::_safe_roof_layout` | 0 | 0 | 0 | 0 |
| `planche.py::_surfaces_de_pose` (SVG) | 0 | 0 | 0 | 0 |
| `export_dxf.py::_surfaces_de_pose` | 0 | 0 | 0 | 0 |

  Planche et DXF re-mesurés aussi sur l'arbre fusionné avec dev-lot25 (90 et 135) : 0. Cotes imprimées : 40,00 m x 12,00 m (tracé, ancien et nouveau), 20,00 x 10,00 m (rectangle). Axe des tables en 3D, nouveau tracé : 90° → [0,1], 135° → [0.71,0.71], 270° → [0,-1]. L'ancien plan garde [1,0].
- Repère : un marqueur `engine.repereTables = 'rangees'`, sans migration. Sans marqueur, tous les lecteurs gardent l'identité, donc l'ancien dessin au bit près. Preuve : empreintes sha256 `EMPREINTES_AVANT_LOT25`, qui passent aussi contre planche.py/export_dxf.py de dd5d4f37 (M10).
- Ancien plan réenregistré sans recalcul : engine identique dans les 16 cas. « À recalculer » est affiché seulement pour l'ancien tracé à 90/135/270 (`champARecalculer`, testid `cal-terrain-a-recalculer`).
- Recalcul (vrai moteur, module fictif 720 Wc, `pans_poses::_pan_de_surface`) :
  - ancien tracé : 136 modules = 97,92 kWc à tous les azimuts ;
  - nouveau 90/270 : 126 modules = 90,72 kWc ;
  - nouveau 135 : 90 modules = 64,80 kWc ;
  - rectangle : 34 modules = 24,48 kWc, inchangé.
  
  Les chiffres changent donc seulement au recalcul volontaire.
- Devis envoyé : la branche ne touche pas le verrou. `layout.py` (CAL207) appelle `verifier_ecriture_autorisee` avant d'écrire le roof_layout, avec le commentaire « devis lié envoyé ⇒ lecture seule (409) ». Lu, pas exécuté. Les anciens documents sans marqueur se rendent au bit près.
- Une règle ou quatre copies ?
  - Côté Python, une seule : `services/repere_tables.py::retour_carte` / `coins_de_table`, partagée par la planche, le DXF et le tableur (`etendue`).
  - Il y a en tout trois implémentations de la même règle : Python, TS `poseSurfaces.ts::retourCarte`, JS `vueDuChamp`. « À recalculer » existe en 3 copies (TS, JS, Python inutilisée). Elles sont alignées par les tests, pas partagées.
- Tests de la branche :
  - Django sans base (`test_acal_planche_surfaces_pose` + `Lot25RepereTablesPublie`) : 22 OK ;
  - vitest frontend (ModeTerrain, useAtelierBoot) : 80/80 ;
  - node --test (surfacePose, e2eHooks) : 22/0 ;
  - vitest apps/web poseSurfaces.test.ts : 93/93.
- Lint : py_compile OK (6 fichiers) ; flake8 rc=0 (E501 préexistants exclus) ; eslint rc=0 (9 fichiers). tsc apps/web rc=2, mais l'environnement de types est incomplet (`astro:content`, `three` sans types) : aucune erreur sur les lignes du diff.
- Mutants, tous tués (arbre restauré après chacun) :
  - Python. M1 `retour_carte` → None : 15 FAIL + 1 ERROR. M2 liste blanche sans marqueur : 1 ERROR.
  - TS. M3 `retourCarte` revenu à la règle `kind==='sol'` : 4 FAIL. M4 `engineDepuisReponseMoteur` sans marqueur : 2 FAIL. M9a `champARecalculer` toujours faux : 2 FAIL.
  - JS. M5 rectangle tourné : 1 FAIL. M5b réponse jamais marquée : 3 FAIL. M6 2D tourne sans marqueur : 2 FAIL. M7 `blocMoteur` sans marqueur : 5 FAIL. M7b `reponseDepuisSurface` perd le marqueur : 1 FAIL. M8 ModeTerrain ne passe pas le marqueur : 7 FAIL. M9b « à recalculer » 2D toujours faux : 1 FAIL.

## Bloquant
- B1 — D-ACAL-242 : la branche modifie `backend/django_core/apps/calepinage/contract_samples/roof_layout_v2.schema.json`. Le commit 76a2546ce8 ajoute `$defs/posePlanMoteur/properties/repereTables` (enum ["rangees"], +7 lignes). Le brief est clair : tout changement dans contract_samples est BLOQUANT. Ce changement est en plus inutile : `posePlanMoteur.additionalProperties` vaut True, et le marqueur valide déjà sans ce morceau (vérifié en exécution).
- B2 — Garde CI `scripts/check_services_appeles.py` en échec (rc=1) sur la branche. Deux fonctions nouvelles n'ont aucun appelant hors des tests : `services/repere_tables.py::est_a_recalculer` (l.80) et `services/repere_tables.py::vers_repere_rangees` (l.30). Sur l'arbre fusionné, la garde signale 3 fonctions : ces 2, plus `suppositions.py::cible_fiche_du_lead`, déjà présente dans dev-lot25.

## Facultatif
- Il reste trois copies de la règle du repère et de « à recalculer » (TS, JS, Python). Une dérive future ne serait vue que par les tests miroirs.
- Le recalcul d'un ancien champ tracé change le nombre de modules et la puissance (136 → 126 ou 90 ici). L'écran dit « à recalculer », mais ne dit pas que la puissance va changer.

## Non vérifié
- Le refus 409 réel sur un devis envoyé (chemin lu, non exécuté sans base). Le comportement de `_verdict_verrou` selon chaque statut de devis.
- Le rendu PDF final de la planche (seul le SVG de `_corps_feuille_surface` est mesuré). L'e2e navigateur. Le tableur n'est vérifié que par les tests de la branche et le mutant M1.

A REPRENDRE:
- B1 : retirer le morceau `repereTables` de `contract_samples/roof_layout_v2.schema.json` (D-ACAL-242), ou le faire acter par une décision.
- B2 : brancher ou supprimer `repere_tables.py::est_a_recalculer` et `vers_repere_rangees`, pour que `check_services_appeles.py` repasse au vert.
