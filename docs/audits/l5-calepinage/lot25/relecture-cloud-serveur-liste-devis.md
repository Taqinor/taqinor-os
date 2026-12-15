# Relecture adverse — cloud/serveur-liste-devis
Tête relue : 2f1b5f3e0f · base : origin/dev-lot25 2909ce1b8b · 2026-12-15
Tâches visées : ACAL2085 (liste des devis sous 2 s, nombre de requêtes borné). Ce n'est PAS une tâche « reste à payer » : la branche ne touche ni `vente`, ni `solde`, ni `vente_facturation`.
« Multiple merge bases » (19b2535bc8, a0f7a0acc3) : j'ai relu les 5 commits propres (d19e18d5fb, 04f777085b, e680565571, ac6bb1a4da, 2f1b5f3e0f), sans les 2 fusions.
J'ai aussi calculé l'effet réel de la fusion (`git merge-tree --write-tree origin/dev-lot25 <branche>` → 1b9034c6cd, sans conflit) : 11 fichiers, identiques à la tête de la branche.

## Exécuté
- `py_compile` sur les 11 fichiers : OK.
- `flake8 --max-line-length=120` (la règle de `scripts/ci_guards.py`) sur les 11 fichiers : 0 erreur.
- `git diff origin/dev-lot25 1b9034c6cd -- '*contract_samples*' '*golden*'` : vide → D-ACAL-242 respecté (aucun golden, contract_sample ni liste d'exceptions touché).
- Aucun mutant : tous les tests ajoutés (test_n, test_o, test_p, test_q dans `test_calx390_budgets_requetes.py`) demandent une base Postgres.

## Bloquant
aucun

## Lu et tenu pour juste (par lecture)
- Cloisonnement : chaque clé de mémoire porte la société.
  `lu_pour_la_page` : ('parametres_calepinage' | 'tou_pour' | 'fuseau_du_profil', société). `devis_de_la_page` écarte un devis d'une autre société.
  `_prelire_calepinages_de_la_page` passe par `calepinages_actifs(company)`, et `_piece_meteo_de_la_page` filtre `company=company`.
- `_prelire_calepinages_de_la_page` reprend la première marche de `_calepinage_du_devis_en_base` (actifs, `-created_at,-id`, le premier par devis).
- La pièce météo groupée suit le même ordre `-id`. Un calepinage qui porte des `meteo_retirees` repasse par la requête unitaire.
- `production_servie_seule` rend la projection de `resultat_calepinage(publication_croisee=False)`. Les étapes retirées (longueur de référence, écart devis, production devis, conception, simulation auto) ne touchent aucune clé que lisent `contrat_depuis_servi` ou `periode_partielle`. Celles-ci ne lisent que production, meteo, cascade, simule, simulation_perimee, motif et calcule_le, toutes projetées. `entree_electrique` n'est jamais rendue par `resultat_calepinage`, ni en détail ni en liste.
- `_lignes_du_kwc(lignes_prechargees=True)` lit les lignes préchargées par le viewset (`lignes__produit__fiche_technique`) : mêmes lignes, même ordre que la requête.
- Imports : la vue passe par `horaire.productible_pose.lignes_de_la_page`, et `ventes` ne lit que `calepinage.selectors` ou `selectors_devis`. Pas d'import de models croisé neuf.
- ac6bb1a4da (test_l sur une instance relue) : assertions inchangées, pas d'affaiblissement.

## Emboîtement avec lot25/reste-a-payer (question 3)
Aucun lien de code. La clé que l'écran lit, `vente.reste_a_payer_ttc`, est déjà servie par origin/dev-lot25 ET origin/main (`vente_facturation.py:628`, `_montants_vente`).
L'écran ne dépend donc pas du déploiement de cette branche. Les requêtes constantes du reste à payer et des avoirs relèvent de VNT68 (préchargement en lot `ventes_prechargees`, pas d'annotation), déjà sur la base.
Le test `test_yopsb13_devis_query_budget::test_ventes_en_lot_requetes_constantes` (10 contre 25 devis, `assertEqual` des comptes) rougirait par lecture si l'on retirait le lot ou le préchargement `factures__avoirs`. Non exécuté (base).

## Facultatif
- F1 : un BROUILLON résidentiel (règles ≥ 21/11) SANS calepinage direct garde sa recherche à la ligne.
  Le chemin est `diagnostic_base_de_production` → `_servi_du_brouillon` → `calepinage_du_devis` → `_calepinage_du_devis_en_base` : calepinage, puis variante, puis `get_devis_by_pk`, soit environ 3 requêtes par ligne (par lecture).
  La docstring le dit (« il garde la recherche d'aujourd'hui »), mais le titre du commit annonce « un nombre de requêtes constant par page ». test_q ne sème que des lignes conçues ; une page mêlant brouillons conçus et non conçus n'est pas mesurée.
- F2 : `DevisSerializer._display` refait `list(page)` et `devis_de_la_page(page)` à chaque ligne (O(n²) en Python, n ≤ 100). Pas de requête en plus.

## Non vérifié
- test_n, o, p et q, et le mutant « une lecture par ligne » annoncé rouge : base requise.
- Le temps de page sous 2 s (critère de la tâche) : aucune mesure en direct.
- Q5 (tri, filtre, export) : le reste à payer n'est ni triable ni filtrable. L'export xlsx des devis (`dataimport/exports_view.py::_devis_rows`) ne sert aucun reste. Il n'y a donc pas d'incohérence possible ; la pagination calcule le lot page par page.
PRÊTE
