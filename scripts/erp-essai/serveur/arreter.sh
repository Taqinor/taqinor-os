#!/usr/bin/env bash
# ERP d'essai — ARRÊTE tout (les données restent). Ne touche qu'aux objets essai-*.
set -u
. "$(dirname "$0")/commun.sh"
for c in essai-front essai-celery essai-django essai-minio essai-redis essai-db; do
  tourne $c && docker stop $c >/dev/null && echo "arrete : $c"
done
echo "ERP d'essai arrete. Redemarrer : bash $P/lancer.sh"
