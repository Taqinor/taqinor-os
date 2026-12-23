# Corrections cloud 2 — lot 73 (calepinage L5)

Session cloud de corrections du produit. Base de toutes les branches : `lot69/base-73b` à `e5151fc3`.
Aucune PR, aucune fusion, aucun déploiement, aucune tâche cochée.

## État (mis à jour après chaque tâche)

| Tâche | Branche | SHA de tête | État |
|---|---|---|---|
| T1 rapport PDF lent | `lot69/cloud2-rapport-rapide` | — | en cours |
| T2 ville inconnue | `lot69/cloud2-ville-inconnue` | — | en cours |
| T3 câbles, niveau de règles | `lot69/cloud2-cables-niveau` | — | en cours |
| T4 chaleur, statuts refusé / expiré / remplacé | `lot69/cloud2-chaleur-statuts` | — | en cours |
| T5 tâches ouvertes du plan | `lot69/cloud2-acal<n>` | — | tri en cours (56 lignes `[ ]`) |

## Environnement de test de cette session

Monté à la main comme le job CI `backend-tests` (pas de Docker dans ce conteneur) : Python 3.11 + `requirements-dev.txt`,
Postgres 16 + pgvector (`max_locks_per_transaction=2048`), Redis, MinIO (compilé depuis les sources, `dl.min.io` étant
fermé) avec les deux buckets, base de test migrée à froid puis clonée une fois par agent ; `npm ci` dans `frontend`.

À noter : T1 à T4 ont été lancées ensemble (consigne de l'orchestrateur du portable, huit agents). T3 et T4 peuvent
toutes deux toucher `apps/calepinage/services/simulation.py` (lignes différentes) : conflit possible à l'assemblage.
