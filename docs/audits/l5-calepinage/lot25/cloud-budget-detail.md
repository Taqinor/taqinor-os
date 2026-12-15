# Lot 25 — `cloud/budget-detail` (session cloud, 15/12/2026)

État : EN COURS (mis à jour à chaque étape). Branche partie de `origin/dev-lot25` bdcd40f2b9. Rien écrit dans `dev-lot25`.

## 1. Plafond du détail d'un calepinage — CORRIGÉ (commit de la branche : « perf(calepinage) : le détail lit le lead… »)
- Mesuré sur bdcd40f2b9 : 26 requêtes pour un plafond de 25. Le même lead lu 3 fois (`views/calepinages.py::_lead_objet`,
  `selectors.py::contexte_geographique`, `consommation.py::_lire_lead` appelé par `facture_du_lead_lue`) ; `parametres_de_societe` 2 fois.
- Correction : `selectors.detail_lu_une_fois(detail_calepinage, …)` ouvre une mémoire le temps du détail (`retrieve`) ; `lead_lu` et
  `parametres_de_societe` y passent. Hors du détail, chaque lecture reste faite à chaque appel. Aucune logique de
  `facture_du_lead_lue` ni d'`empreinte_simulation` touchée, aucune empreinte changée, `docs/query-budgets.yml` inchangé.
- Mesuré après : 22 requêtes. `test_calx390_budgets_requetes` + `test_api_detail` : 29 tests, OK.
- NON couvert : `views/bibliotheque.py:302` appelle aussi `detail_calepinage` (réponse d'une création) sans la mémoire.
- Second commit : `ventes/selectors.py::get_devis_by_pk(avec_signature)` ramené à 0 ligne nette (ce fichier de 2 000 lignes et plus
  ne grossit plus à cause de ma correction précédente 52a0ba6958).

## 2. Modules de test Django touchés par le lot (28 modules, 806 tests, en série sur ma base)
4 rouges, tous DÉJÀ rouges sur bdcd40f2b9 sans mes commits (rejoués sur un arbre à part) :
1. `test_acal_consommation_proposee.FactureDuLeadDansLaSimulationTest` : 2 tests, le bloc attendu vaut None. Diagnostic en cours (`cloud/budget-detail-a`).
2. `test_acal_refus_simulation…test_acal1629_balayage_meteo_indecise_dit_la_fenetre` : le refus porte « meteo.gi_w_m2 : » en préfixe. En cours (`-b`).
3. `test_acal_dryrun_inclinaison_20…test_ecriture_avalee_comptee_rendu_incomplet` : la ligne « rendu incomplet » manque. En cours (`-c`).

## 3. En cours
Tous les tests de `apps.calepinage`, `apps.ventes`, `core`, `apps.parametres` (24 886 tests, hors `pdf` et `slow`), en série. Pas de résultat encore.

## 4. Limites de la machine
Pas de MinIO ni de PVGIS (réseau fermé) : les tests qui en dépendent ne sont pas jugés ici. Le lanceur `--parallel` de Django
s'arrête au premier échec non sérialisable : tout est joué en série sur des copies de la base.

Message à la session du poste impossible depuis ici (il faudrait un accord de Reda) : ce fichier est le canal.
