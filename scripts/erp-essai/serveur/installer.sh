#!/usr/bin/env bash
# ERP d'essai — INSTALLATION UNIQUE : réseau, volumes, base restaurée depuis la copie d'essai du portable,
# fichiers, puis premier code. Usage : bash installer.sh <sha>
# Attend dans $P/arrivage/ : base.dump, minio.tar.gz, code-<sha>.tar.gz, front-<sha>.tar.gz ; et $P/essai.env.
set -u
. "$(dirname "$0")/commun.sh"
SHA=${1:?usage : installer.sh <sha>}
A=$P/arrivage
[ -f "$ENVF" ] && [ -f "$A/base.dump" ] || { echo "il manque $ENVF ou $A/base.dump"; exit 1; }
deploiement_en_cours && { echo "Un deploiement du vrai ERP est en cours : rien n'est fait."; exit 1; }
docker network inspect $NET >/dev/null 2>&1 || docker network create $NET >/dev/null
for v in essai-pgdata essai-miniodata; do docker volume inspect $v >/dev/null 2>&1 || docker volume create $v >/dev/null; done
if [ ! -f "$P/etat/fichiers" ] && [ -f "$A/minio.tar.gz" ]; then
  docker run --rm -v essai-miniodata:/d -v "$A:/a:ro" redis:7.4-alpine tar -xzf /a/minio.tar.gz -C /d && touch "$P/etat/fichiers"
fi
existe essai-redis || creer_redis >/dev/null
existe essai-db || creer_db >/dev/null
existe essai-minio || creer_minio >/dev/null
attendre_db; sleep 3; attendre_db
if [ ! -f "$P/etat/base" ]; then
  chrono restauration sh -c "docker exec -i essai-db pg_restore -U l5t_user -d l5t --no-owner --exit-on-error < '$A/base.dump'" > "$LOG/restauration.log" 2>&1 \
    || { echo "restauration en echec : $LOG/restauration.log"; exit 1; }
  touch "$P/etat/base"
fi
bash "$P/rebatir.sh" "$SHA"
