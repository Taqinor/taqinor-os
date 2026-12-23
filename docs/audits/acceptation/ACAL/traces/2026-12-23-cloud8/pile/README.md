# Pile de preuve cloud8 — 23/12/2026

Pile réelle montée dans une session cloud sans docker, pour jouer les specs `frontend/e2e/acceptation/acal11..14.spec.js`.

| Brique | Ce qui tourne | Écart avec la pile de revue |
|---|---|---|
| Base | Postgres 16 local, `pgvector` par apt, `max_locks_per_transaction=2048`, `manage.py migrate` complet (2 424 migrations) | aucun |
| Données | `seed_demo` + `seed_catalogue` seulement | aucune donnée de client, pas le vrai `.env` (variables de la CI e2e, `env.sh`) |
| Stockage | `moto_server` (S3) sur :9000, buckets `erp-pdf` et `erp-uploads` | remplace MinIO : `dl.min.io` refusé par le réseau de la session |
| Serveur | gunicorn 6 workers, `settings.dev`, Redis local, un worker Celery sur toutes les files | pas de nginx, pas de beat |
| Front | `npm run build` (`VITE_E2E=1`, sans service worker) servi par `vite preview` :4173, proxy `/api/django` | même montage que le job e2e de la CI |
| Ensoleillement | `bouchon_pvgis.py` : toute URL de `re.jrc.ec.europa.eu` reçoit une réponse figée (enregistrements `tests/fixtures_pvgis/`, Casablanca 2020) | AUCUN appel à PVGIS ; les chiffres de production ne prouvent aucun chiffre |
| Réseau sortant | fermé (MapTiler, Overpass, IGN, PVGIS refusés) | la carte boote sur son fond de repli local |

Ordre : Postgres + Redis + `moto_server`, venv Python 3.11 (`requirements-dev.txt` + `moto[server]`), `migrate`, puis `pile.sh <dossier de travail>`.
Les chemins de `env.sh` sont ceux de la session (dossier de travail hors dépôt).
