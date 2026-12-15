# Relecture adverse — origin/cloud/budget-detail (suite)

Tête relue : a00dbf85e9 (celle attendue) · suite de 69728f47ac, relue PRÊTE · base : origin/dev-lot25 d93a29e34b · 15/12/2026
Historique non réécrit : 69728f47ac est un ancêtre de la tête (`merge-base --is-ancestor` OK). Base de fusion unique avec dev-lot25 : 69728f47ac.
Commits relus (2, documentation seulement) :
- d373063ebe : rapport final de la branche.
- a00dbf85e9 : passage complet arrêté sans verdict.
Diff : un seul fichier, `docs/audits/l5-calepinage/lot25/cloud-budget-detail.md` (+19 −23). Aucun code, aucun test.

## Exécuté
- `git diff --stat 69728f47ac..origin/cloud/budget-detail` : seulement le rapport .md.
  - Aucun golden, aucune liste d'exceptions, aucun `contract_samples`, aucun budget de requêtes (D-ACAL-242 respectée).
- `git merge --no-commit --no-ff origin/dev-lot25` dans l'arbre jetable : « Automatic merge went well », aucun conflit, puis abandon.
  - dev-lot25 ne touche pas ce fichier depuis 69728f47ac (`git diff --stat` vide).
- flake8, py_compile, eslint, vitest : sans objet (aucun fichier .py, .js ou .jsx changé). Aucun mutant possible (rien d'exécutable).
- Faits du rapport vérifiés dans git :
  - 4b0fadec7e, 64ed3d060e, cbfe0cff99 et 69728f47ac sont dans origin/dev-lot25 ; 3117c1741b existe et est dans dev-lot25.
  - Le test `…test_ecriture_avalee_comptee_rendu_incomplet` vient de 4d87e97581 (`git log -S`).
  - a381619a79 est sur `origin/cloud/budget-detail-c` et change l'assertion, comme le rapport le dit.
  - `BackgroundJobsBell.jsx` et `suiviSimulation.js` existent.
- `node --test calepinageApi.golden.test.mjs e2eHooks.test.mjs` :
  - sur la tête de la branche : 2 rouges (`moteur.resultat` avec `silencieuxExpiration`, `cal-*` hors contrat). Conforme au rapport.
  - sur origin/dev-lot25 d93a29e34b : 21 réussis, 0 rouge. Ces deux rouges y sont déjà résolus.
- Dépôt public : aucun montant, aucune adresse. Le prénom de l'ancienne version est retiré.
- Arbre jetable retiré (`git worktree remove --force`), dépôt principal non modifié.

## Bloquant
aucun

## Facultatif
- F1 (mineur, rapport) : `cloud-budget-detail.md` § « Plafond du détail » attribue la mémoire de lecture (`detail_lu_une_fois`, `lead_lu`) à 64ed3d060e.
  - Elle est dans 4b0fadec7e (`git log` : « perf(calepinage) : le détail lit le lead… »).
  - 64ed3d060e est le refactor `ventes/selectors.py::get_devis_by_pk(avec_signature)`, que le nouveau rapport ne mentionne plus.
  - L'en-tête annonce « les trois commits de code », alors qu'il y en a quatre (4b0fadec7e, 64ed3d060e, cbfe0cff99, 69728f47ac).
  - Erreur de traçabilité dans un document interne, sans effet sur le code ni sur un client. À corriger d'une ligne au prochain passage.
- F2 : la section « Rouges vus sur mon ancienne tête de dev-lot25 » peut être fermée pour les deux tests node : ils sont verts sur d93a29e34b (voir Exécuté). Les gardes `check_forme_code`, `check_test_placement` et `check_tests_source_regex` n'ont pas été rejouées ici.
- Les lignes du rapport dépassent 200 colonnes (jusqu'à 395). Aucune garde ne s'applique : `check_audit_dossier` ne vise que les dossiers marqués `dossier-v3`.
- Repris de la fiche précédente : aucun test sans base ne fige la mémoire (société dans la clé, remise à zéro, copie des réglages).

## Non vérifié
- Les décomptes donnés par le rapport (22 requêtes, 29 tests, 91 tests, 806 tests) : pas de Postgres ici.
- L'arrêt du passage complet de 24 886 tests : simple déclaration, rien à rejouer.
- Les gardes Python citées en F2.
PRÊTE
