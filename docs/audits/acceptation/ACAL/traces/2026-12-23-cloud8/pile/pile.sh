#!/usr/bin/env bash
# Pile de preuve cloud8 (23/12/2026) : montée dans un conteneur cloud SANS docker.
# Postgres 16 local (pgvector par apt), Redis local, S3 = moto_server (dl.min.io refusé par le réseau de la session),
# Django par gunicorn, deux workers Celery, front `vite preview` (build VITE_E2E=1), PVGIS bouchonné (bouchon_pvgis.py).
# Usage : pile.sh <dossier de travail hors dépôt>   (après `migrate`, voir README.md du même dossier)
set -euo pipefail
S="$1"; ICI="$(cd "$(dirname "$0")" && pwd)"; RACINE="$(cd "$ICI/../../../../../../.." && pwd)"
. "$S/env.sh"
echo "import sys; sys.path.insert(0, '$ICI'); import bouchon_pvgis" > "$S/venv/lib/python3.11/site-packages/zz_bouchon_pvgis.pth"
cd "$RACINE/backend/django_core"
python - <<'PY'
import boto3
s3 = boto3.client('s3', endpoint_url='http://localhost:9000', aws_access_key_id='erp_admin',
                  aws_secret_access_key='erp_minio_password', region_name='us-east-1')
for b in ('erp-pdf', 'erp-uploads'):
    try: s3.create_bucket(Bucket=b)
    except Exception as e: print('bucket', b, e)
PY
python manage.py seed_demo
python manage.py seed_catalogue
nohup gunicorn erp_agentique.wsgi:application --bind 127.0.0.1:8000 --workers 6 --timeout 180 --worker-class sync > "$S/gunicorn.log" 2>&1 &
nohup celery -A erp_agentique worker -l info -Q default,scheduled,bulk,interactive,celery --concurrency 3 > "$S/celery.log" 2>&1 &
cd "$RACINE/frontend"
E2E_PROXY=1 E2E_API_TARGET=http://127.0.0.1:8000 nohup npm run preview -- --port 4173 --strictPort > "$S/preview.log" 2>&1 &
for i in $(seq 1 60); do
  code=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8000/api/django/admin/login/ || true)
  [ -n "$code" ] && [ "$code" != "000" ] && break; sleep 2
done
echo "Django HTTP $code"; touch "$S/PILE_PRETE"
