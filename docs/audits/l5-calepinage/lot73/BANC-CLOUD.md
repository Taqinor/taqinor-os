# Banc de test cloud — lot 73

État au 22/12/2026, 23 h 59 UTC. Tête testée : `e88a097a` = `lot69/base-73b` (`e5151fc3`) + `lot69/ci73-serveur` fusionnée.

## En cours

| Tâche | État |
|---|---|
| T1 — tests Django | Environnement en montage (PostgreSQL 16 + pgvector, Redis, MinIO installés ; migrations de la base de test en cours). Aucun résultat encore. |
| T2 — vitest | `frontend` en cours d'exécution (2 workers). `apps/web` ensuite. Aucun résultat encore. |
| T3 — note « relancer la simulation » | Lane en cours sur `lot69/cloud-note-relance` (pas encore poussée). |
| T4 — gardes hôte | Partiel, voir ci-dessous. |

## T4 — gardes hôte (sur `e88a097a`)

Verts : `check_test_placement --base origin/main`, `check_tests_source_regex`, `check_frontend_errors`, `check_api_shapes`, `check_resultat_ecrivain_unique`, `check_ownership`, `check_taches_cablage`, `check_ancres_taches`.

Rouges (les deux sont traités par une lane du portable, non corrigés ici) :

- `check_forme_code --base origin/main` : `frontend/src/pages/ventes/ToitureDesign.jsx`, 2 007 lignes, +30 lignes logiques nettes (budget 0).
- `check_services_appeles` : `backend/django_core/apps/calepinage/services/garde_rendu.py:139` `empreinte_du_rendu` sans appelant hors test (commit `d316c30d`).

Pas encore exécutés : `flake8`, `lint-imports`, `eslint` (attendent l'environnement).
