#!/usr/bin/env bash
# ERP d'essai — DÉMARRE (ou redémarre ce qui est arrêté). Ne touche qu'aux objets essai-*.
set -u
. "$(dirname "$0")/commun.sh"
[ -f "$P/etat/installe" ] || { echo "Pas encore installe : bash $P/installer.sh"; exit 1; }
existe essai-redis || creer_redis >/dev/null
existe essai-db || creer_db >/dev/null
existe essai-minio || creer_minio >/dev/null
for c in essai-redis essai-db essai-minio; do tourne $c || docker start $c >/dev/null; done
attendre_db
attendre_ram 900 || exit 1
if existe essai-django; then tourne essai-django || docker start essai-django >/dev/null; else creer_django >/dev/null; fi
if existe essai-celery; then tourne essai-celery || docker start essai-celery >/dev/null; else creer_celery >/dev/null; fi
if existe essai-front; then tourne essai-front || docker start essai-front >/dev/null; else creer_front >/dev/null; fi
attendre_sante
echo "ecran : $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:$FPORT/)   API sans connexion : $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:$FPORT/api/django/auth/me/)"
controle_tour0
echo "code servi : $(cat "$P/code-courant-sha" 2>/dev/null)   (127.0.0.1:$FPORT sur le serveur, a joindre par tunnel SSH)"
