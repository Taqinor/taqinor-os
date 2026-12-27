#!/usr/bin/env bash
# ERP d'essai — SERT UN NOUVEAU CODE : nouvelle image, nouvelles migrations seulement, nouvel écran.
# Aucun rechargement de données. Usage : bash rebatir.sh <sha>
# Attend dans $P/arrivage/ : code-<sha>.tar.gz (backend/django_core + STAGES.py) et front-<sha>.tar.gz (front-dist/).
set -u
. "$(dirname "$0")/commun.sh"
SHA=${1:?usage : rebatir.sh <sha>}
A=$P/arrivage
[ -f "$A/code-$SHA.tar.gz" ] && [ -f "$A/front-$SHA.tar.gz" ] || { echo "il manque $A/code-$SHA.tar.gz ou $A/front-$SHA.tar.gz"; exit 1; }
deploiement_en_cours && { echo "Un deploiement du vrai ERP est en cours : rien n'est fait, relancer apres."; exit 1; }
NEW=$P/code-$SHA
rm -rf "$NEW" && mkdir -p "$NEW" && tar -xzf "$A/code-$SHA.tar.gz" -C "$NEW" || { echo "extraction du code en echec"; exit 1; }
attendre_ram 1500 || exit 1
chrono build-django docker build -t essai-django:$SHA "$NEW/backend/django_core" > "$LOG/build-django.log" 2>&1 \
  || { echo "construction en echec : $LOG/build-django.log (essai laisse tel quel)"; exit 1; }
# Serveur et worker arrêtés pendant la migration (jamais de code neuf sur un schéma ancien).
for c in essai-celery essai-django; do existe $c && docker rm -f $c >/dev/null; done
docker tag essai-django:$SHA $IMG
echo "$NEW" > "$P/code-courant"; echo "$SHA" > "$P/code-courant-sha"; W=$NEW
existe essai-redis || creer_redis >/dev/null; existe essai-db || creer_db >/dev/null; existe essai-minio || creer_minio >/dev/null
for c in essai-redis essai-db essai-minio; do tourne $c || docker start $c >/dev/null; done
attendre_db
chrono migrate django_run --name essai-migrate $IMG python manage.py migrate --noinput > "$LOG/migrate.log" 2>&1 \
  || { echo "migration en echec : $LOG/migrate.log — serveur d'essai NON relance"; exit 1; }
django_run --name essai-init-roles $IMG python manage.py init_roles > "$LOG/init_roles.log" 2>&1
rm -rf "$P/front-dist.neuf" && mkdir -p "$P/front-dist.neuf" && tar -xzf "$A/front-$SHA.tar.gz" -C "$P/front-dist.neuf" --strip-components=1 \
  && rm -rf "$P/front-dist.ancien" && { [ -d "$P/front-dist" ] && mv "$P/front-dist" "$P/front-dist.ancien"; mv "$P/front-dist.neuf" "$P/front-dist"; } \
  || { echo "pose de l'ecran en echec"; exit 1; }
existe essai-front && docker rm -f essai-front >/dev/null
touch "$P/etat/installe"
bash "$P/lancer.sh"
# Ménage : on garde le code et l'image en service, plus la précédente.
ls -dt "$P"/code-*/ 2>/dev/null | tail -n +3 | xargs -r rm -rf
docker images essai-django --format '{{.Tag}} {{.CreatedAt}}' | grep -v '^courant ' | sort -k2 -r | tail -n +3 | awk '{print "essai-django:"$1}' | xargs -r docker rmi >/dev/null 2>&1
rm -f "$A/code-$SHA.tar.gz" "$A/front-$SHA.tar.gz"
exit 0
