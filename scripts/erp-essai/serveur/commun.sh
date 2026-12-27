# ERP d'essai — variables et fonctions communes (sourcé par les autres scripts).
# Tourne SUR LE SERVEUR, à côté du vrai ERP. Ne touche QU'AUX objets Docker préfixés essai-
# (réseau essai-net, volumes essai-*, images essai-django:*). Jamais au projet compose erp-agentique.
P=/opt/taqinor-essai
ENVF=$P/essai.env
NET=essai-net
IMG=essai-django:courant
IMG_MINIO=erp-agentique-minio:latest   # même Dockerfile que backend/minio, déjà construite par la production
FPORT=8250                             # écoute 127.0.0.1 seulement : on y entre par un tunnel SSH
LOG=$P/logs
mkdir -p "$LOG" "$P/etat"
W=$(cat "$P/code-courant" 2>/dev/null)
# Le noyau sacrifie l'essai AVANT la production si la mémoire manque.
OOM="--oom-score-adj 800"

existe() { docker container inspect "$1" >/dev/null 2>&1; }
tourne() { [ "$(docker container inspect -f '{{.State.Running}}' "$1" 2>/dev/null)" = true ]; }

ram_dispo_mo() { free -m | awk '/^Mem:/{print $7}'; }
# Une étape lourde n'est lancée que s'il reste de la marge pour la production.
attendre_ram() {
  local besoin=${1:-1500} n=0
  while :; do
    local m; m=$(ram_dispo_mo)
    [ "$m" -ge "$besoin" ] && { echo "memoire disponible : $m Mo"; return 0; }
    n=$((n+1)); [ $n -gt 20 ] && { echo "memoire disponible $m Mo < $besoin Mo apres 10 min : abandon"; return 1; }
    sleep 30
  done
}
# Jamais d'étape lourde pendant un déploiement du vrai ERP.
deploiement_en_cours() {
  [ "$(systemctl show taqinor-autodeploy.service -p ActiveState --value 2>/dev/null)" = active ] && return 0
  pgrep -f "auto-deploy.sh" >/dev/null 2>&1 && return 0
  return 1
}
chrono() {
  local tag=$1; shift; local t0; t0=$(date +%s)
  "$@"; local rc=$?
  echo "$(date '+%F %T') $tag rc=$rc duree=$(( $(date +%s)-t0 ))s" | tee -a "$LOG/durees.log"
  return $rc
}

django_run() {
  docker run --rm --network $NET --env-file "$ENVF" $OOM --memory 1300m --cpus 1.5 \
    -v "$W/STAGES.py:/opt/STAGES.py:ro" "$@"
}
creer_db() {
  local pw; pw=$(grep '^DB_PASSWORD=' "$ENVF" | cut -d= -f2)
  docker run -d --name essai-db --network $NET --network-alias l5t-db $OOM --memory 768m --cpus 1.0 \
    -e POSTGRES_DB=l5t -e POSTGRES_USER=l5t_user -e POSTGRES_PASSWORD="$pw" \
    -v essai-pgdata:/var/lib/postgresql/data --restart unless-stopped pgvector/pgvector:pg16
}
creer_redis() {
  docker run -d --name essai-redis --network $NET --network-alias l5t-redis $OOM --memory 96m --cpus 0.5 \
    --restart unless-stopped redis:7.4-alpine
}
creer_minio() {
  local pw; pw=$(grep '^MINIO_ROOT_PASSWORD=' "$ENVF" | cut -d= -f2)
  docker run -d --name essai-minio --network $NET --network-alias l5t-minio $OOM --memory 300m --cpus 0.5 \
    -e MINIO_ROOT_USER=l5tminio -e MINIO_ROOT_PASSWORD="$pw" -v essai-miniodata:/data \
    --restart unless-stopped $IMG_MINIO server /data --console-address ":9001"
}
creer_django() {
  docker run -d --name essai-django --network $NET --network-alias l5t-django $OOM --memory 1100m --cpus 1.5 \
    --env-file "$ENVF" -v "$W/STAGES.py:/opt/STAGES.py:ro" --restart unless-stopped \
    $IMG gunicorn erp_agentique.wsgi:application --bind 0.0.0.0:8000 --workers 2 --threads 3 --timeout 180
}
# Worker SANS beat et SANS la file « scheduled » : aucune tâche planifiée ne tourne sur l'essai.
creer_celery() {
  docker run -d --name essai-celery --network $NET $OOM --memory 1300m --cpus 1.0 \
    --env-file "$ENVF" -v "$W/STAGES.py:/opt/STAGES.py:ro" --restart unless-stopped \
    $IMG celery -A erp_agentique worker -l info -Q default,bulk,interactive --concurrency=1 --max-tasks-per-child=1
}
creer_front() {
  docker run -d --name essai-front --network $NET $OOM --memory 64m --cpus 0.5 \
    -p 127.0.0.1:$FPORT:80 -v "$P/front-dist:/usr/share/nginx/html:ro" \
    -v "$P/nginx.conf:/etc/nginx/conf.d/default.conf:ro" --restart unless-stopped nginx:alpine
}
attendre_db() { until docker exec essai-db pg_isready -U l5t_user -d l5t >/dev/null 2>&1; do sleep 2; done; }
attendre_sante() {
  local c=000
  for i in $(seq 1 60); do
    c=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:$FPORT/api/django/core/health/ready/)
    [ "$c" = 200 ] && { echo "sante API : 200"; return 0; }
    sleep 5
  done
  echo "sante API : $c (pas pret apres 5 min)"; return 1
}
# Garde : aucune vraie clé, aucun envoi réel, rien d'ouvert sur Internet, rien de partagé avec la production.
controle_tour0() {
  local ko=0
  docker exec essai-django env | grep -E '^[A-Z0-9_]*(KEY|TOKEN|SECRET)[A-Z0-9_]*=.' \
    | grep -vE '^(DJANGO_SECRET_KEY|FASTAPI_SECRET_KEY)=l5t-' | grep -vE '^(GPG_KEY|PUBLIC_MAPTILER_KEY)=' \
    | sed 's/=.*/=<non vide>/' | grep . && { echo "ARRET : variable a cle non vide"; ko=1; }
  [ "$(docker exec essai-django printenv EMAIL_BACKEND)" = django.core.mail.backends.console.EmailBackend ] || { echo "ARRET : backend d'envoi reel"; ko=1; }
  for c in essai-db essai-redis essai-minio essai-django essai-celery essai-front; do
    existe $c || continue
    [ "$(docker inspect -f '{{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{end}}' $c)" = "$NET " ] || { echo "ARRET : $c sur un reseau partage"; ko=1; }
    docker port $c 2>/dev/null | grep -v -- '-> 127\.0\.0\.1:' && { echo "ARRET : $c ecoute hors 127.0.0.1"; ko=1; }
  done
  for v in ASSISTANT_COPILOTE:aucun FASTAPI_INTERNAL_URL:http://127.0.0.1:9 WHATSAPP_ENABLED:0 CMI_ENABLED:0 ESIGN_ENABLED:0 VAPID_AUTOGENERATE:0 DB_HOST:l5t-db; do
    [ "$(docker exec essai-django printenv "${v%%:*}")" = "${v#*:}" ] || { echo "ARRET : ${v%%:*}"; ko=1; }; done
  docker ps -a --format '{{.Names}}' | grep -qE '^essai-.*beat' && { echo "ARRET : un beat existe"; ko=1; }
  [ $ko = 0 ] && echo "controle tour 0 : OK" || echo "CONTROLE TOUR 0 : ECHEC"
  return $ko
}
