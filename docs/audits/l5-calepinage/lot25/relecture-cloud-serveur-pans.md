# Relecture adverse — cloud/serveur-pans
Tête relue : 602d8ad1e8 · base : origin/dev-lot25 52a0ba6958 · 15/12/2026
Tâches visées : ACAL1003 + D-ACAL-267 (« la planche imprime le vrai nombre et dit que les positions
ne sont pas enregistrées »). Commits ac1b991ee1, 2e8b62df63, 56944cfb21, 602d8ad1e8.

## Exécuté
- `git merge-tree --write-tree origin/dev-lot25 origin/cloud/serveur-pans` : sortie 0, sans conflit.
  Aucune migration, aucun golden, aucune liste d'exceptions, aucun `contract_samples` (D-ACAL-242 respecté).
  Aucun fichier touché par la branche n'a bougé entre l'ancienne base 2909ce1b8b et 52a0ba6958.
- flake8 (options CI) : 0 erreur. py_compile : OK.
- Tests sans base (cal171_planche, generer_devis_portes, cal178_dxf, parite_compte_modules,
  calx310_plan_cablage, calx359, calx335) : 140 tests OK. Les classes à base sont sautées.
- Mutants, tous au ROUGE puis restaurés (worktree propre) :
  M1 consigne interne imprimée par défaut : 11 échecs. M2 `_comptes_du_devis` vide : 21 échecs + 5 erreurs.
  M3 fixation muette dans le cas mixte : 7 échecs. M4 DXF sans calque POSITIONS_MANQUANTES : 1 échec.
- Script sans base : la planche d'un pan sans positions et celle d'un cas mixte impriment
  « Pan … : 12 modules ». C'est le vrai nombre, celui du devis.
- Plan de câblage sans chaîne : il refuse avec `PlanCablageRefuse` et un message clair, sans « 0 » muet.

## Constats (lecture)
- Appelant réel : `views/sorties.py` passe `interne=True` sur planche.pdf, planche.svg et les plans
  de l'atelier. Les pièces client n'ont pas la consigne « Rouvrir l'atelier et enregistrer. »
  `planche.py::_bandeau_svg` ne l'imprime que si `interne`.
- Le DXF n'est servi que sur la route atelier. La nomenclature de fixation avec consigne va seulement
  à l'écran atelier et à l'export tableur, pas au devis. `_lignes_par_pan` : aucune fuite.
- Anciens enregistrements : le compte passe par `modules_pans.pans_de_toit_du_devis` →
  `ventes/domain/geometrie.py::pans_du_document`, dont la priorité est panels > count > result.count.
  Toutes les anciennes formes sont lues. Si les comptes ne collent pas aux zones, la liste est vide et on retombe sur l'existant.
- Devis déjà envoyé : la branche ne touche pas au calcul du devis. `_planche_calepinage` garde son
  empreinte fondée sur `layout_hash`. Seul du texte s'ajoute, à partir de la conception figée.
  Le nombre de panneaux et la production d'un devis envoyé ne changent pas.
- Cloisonnement : aucun nouveau queryset. Les vues restent filtrées par la société de l'utilisateur.
- Le test à base `test_cal174_endpoints_planche` rougirait d'après la lecture si la vue ne passait pas
  `interne=True`. Non exécuté (pas de base).

## Bloquant
Aucun.

## Facultatif
- F1 (conformité partielle au texte d'ACAL1003) : le plan demandait un cas dans
  `test_acal_parite_compte_modules.py` (« planche, DXF, plan de câblage, devis : même compte »).
  Ce fichier n'est pas touché. Les cas sont dans test_cal171_planche et test_acal_generer_devis_portes,
  et la parité de pose repose sur ACAL984 (base). Le défaut est couvert, mais pas à l'endroit demandé.
- F2 La mention « positions non enregistrées » s'applique aussi aux pans `existant`, que la fixation exclut.
- F3 `_comptes_du_devis` apparie les pans aux zones par longueur seulement, pas par identifiant.

## Non vérifié
- Les tests à base n'ont pas été exécutés. Aucun rendu PDF réel ouvert, aucune donnée de production.

PRÊTE
