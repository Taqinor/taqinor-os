#!/usr/bin/env bash
# Auto-déploiement Taqinor OS — LA SEULE SÉQUENCE DE DEPLOY, VERSIONNÉE ICI.
#
# ── Pourquoi ce fichier est dans le dépôt (04/08/2026) ──────────────────────
# Il vivait UNIQUEMENT sur le serveur (`/opt/autodeploy/auto-deploy.sh`, créé le
# 16/06). Il n'était donc ni relu, ni sauvegardé, ni versionné — alors qu'il
# pilote la production à chaque fusion. Si le serveur tombait, il était perdu.
#
# ── UNE séquence, deux déclencheurs (ADCG1, 10/11/2026) ─────────────────────
# Le timer systemd `taqinor-autodeploy` le lance ~chaque minute ; le deploy
# MANUEL (`scripts/deploy-prod.ps1`) n'embarque plus sa propre copie : il
# installe CE script depuis `origin/main` dans /opt/autodeploy/ puis lance
# `systemctl start taqinor-autodeploy.service`. Avant, deux copies divergeaient
# (le manuel ne redémarrait pas django quand seul le frontend était reconstruit ;
# l'auto sautait six étapes du manuel). Toute étape du deploy vit ICI.
#
# ── Ce qu'il fait ───────────────────────────────────────────────────────────
# Ne déploie QUE si main a bougé depuis le dernier déploiement. Verrou flock
# (jamais deux déploiements simultanés), journal horodaté (une ligne par
# déploiement), et saut du rebuild pour les commits purement docs/markdown.
#
# Sortie détaillée (build docker, migrations…) -> journalctl -u taqinor-autodeploy
# Résumé horodaté propre                       -> /opt/autodeploy/deploy.log
#
# ATTENTION : `set -uo pipefail` mais PAS `set -e` (choix d'origine, conservé) —
# chaque étape est testée explicitement via `|| ok=0`. Toute variable doit être
# initialisée avant usage, sinon `set -u` fait sortir le script.
set -uo pipefail

REPO=/opt/taqinor-os
STATE=/opt/autodeploy
LOG="$STATE/deploy.log"
LAST="$STATE/last_deployed_commit"
LOCK="$STATE/deploy.lock"
COMPOSE="docker compose -f docker-compose.yml -f docker-compose.prod.yml"

log() { echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] $*" >> "$LOG"; }

mkdir -p "$STATE"

# Verrou non bloquant : si un déploiement tourne déjà, on sort sans rien faire.
# Mesuré le 04/08 : deux deploys simultanés -> le dernier arrivé réécrit
# l'étiquette avec son image, même s'il porte du code plus vieux.
exec 9>"$LOCK"
flock -n 9 || exit 0

# -ZeroDowntime du deploy manuel (NTPLT57, opt-in) : drapeau lu puis effacé —
# ADCG108 : AVANT les sorties précoces, jamais laissé au deploy suivant du minuteur.
ZERO_DOWNTIME=0
if [ -f "$STATE/zero_downtime" ]; then
  ZERO_DOWNTIME=1
  rm -f "$STATE/zero_downtime"
fi
rien_a_deployer() { [ "$ZERO_DOWNTIME" = "1" ] && log "zéro-coupure demandée, rien à déployer : drapeau effacé"; exit 0; }

cd "$REPO" || { log "ERREUR: dépôt $REPO introuvable"; exit 1; }

# ── GARDE CONTRE UNE COPIE ANCIENNE DU DEPLOY MANUEL (incident 18/11/2026) ──
# Un `deploy-prod.ps1` d'avant le 10/11 (ADCG1), lancé depuis un dossier local
# pas à jour, embarque sa propre séquence : `git reset --hard origin/main` puis
# build, sans redémarrer Django quand seul le front est reconstruit — Django a
# servi le code de la veille et 47 % des appels sont tombés. On ne maîtrise que
# le serveur : ce crochet git y refuse tout déplacement de HEAD ou d'une branche
# de /opt/taqinor-os hors de CETTE séquence (variable posée ci-dessous). La
# vieille copie meurt donc à son `git reset` (sous `set -e`), avant tout build,
# avec la consigne. `git fetch`, `git show`, `git log` restent libres. Contourner
# à la main (geste conscient) : TAQINOR_SEQUENCE_DEPLOY=1 git …
export TAQINOR_SEQUENCE_DEPLOY=1
installer_garde_git() {
  local dossier
  dossier=$(git rev-parse --git-path hooks 2>/dev/null)
  [ -n "$dossier" ] || dossier=.git/hooks
  mkdir -p "$dossier" && cat > "$dossier/reference-transaction" <<'GARDE'
#!/bin/sh
# Posé par scripts/auto-deploy.sh (incident 18/11/2026) — ne pas modifier ici.
[ "$1" = prepared ] || exit 0
[ "${TAQINOR_SEQUENCE_DEPLOY:-}" = 1 ] && exit 0
zero=0000000000000000000000000000000000000000
refus=0
while read -r ancien neuf ref; do
  case "$ref" in HEAD|refs/heads/*) ;; *) continue ;; esac
  [ "$ancien" = "$zero" ] || [ "$ancien" = "$neuf" ] || refus=1
done
[ "$refus" = 0 ] && exit 0
cat >&2 <<'MSG'
REFUS : /opt/taqinor-os n'avance que par la séquence de deploy du serveur.
Votre copie de scripts/deploy-prod.ps1 est ANCIENNE (avant le 10/11/2026) : rien n'a été modifié.
À faire : sur votre PC, `git pull` sur main, puis relancer `powershell -File scripts/deploy-prod.ps1`.
MSG
exit 1
GARDE
  chmod +x "$dossier/reference-transaction"
}
installer_garde_git || log "AVERTISSEMENT: garde git (reference-transaction) non posée"

# ADCG12 — trace d'un ÉCHEC dans le journal des problèmes (Redis erp:deploys_en_echec, lu par
# apps/reporting/journal_problemes.py::_deploys_en_echec), best-effort. ADCG110 : un fetch
# en échec y est consigné UNE fois par série (marqueur effacé au fetch revenu), sha = déployé.
signaler_echec() {
  $COMPOSE exec -T redis redis-cli LPUSH erp:deploys_en_echec \
      "{\"ts\": $(date +%s), \"sha\": \"$SHORT\", \"etape\": \"$ETAPE\"}" >/dev/null 2>&1 \
    && $COMPOSE exec -T redis redis-cli LTRIM erp:deploys_en_echec 0 49 >/dev/null 2>&1
  return 0
}
FETCH_KO="$STATE/fetch_en_echec"
if ! git fetch origin main --quiet; then
  log "ERREUR: git fetch a échoué"
  if [ ! -f "$FETCH_KO" ]; then
    SHORT=$(git rev-parse --short "$(cat "$LAST" 2>/dev/null)" 2>/dev/null || true)
    ETAPE=fetch; signaler_echec; touch "$FETCH_KO"
  fi
  exit 1
fi
rm -f "$FETCH_KO"
NEW=$(git rev-parse origin/main)
OLD=$(cat "$LAST" 2>/dev/null || echo "")

# Rien de neuf -> sortie silencieuse (pas de bruit dans le journal).
[ "$NEW" = "$OLD" ] && rien_a_deployer
# ADCG3 — un commit déjà en ÉCHEC n'est pas rejoué à chaque minute (reset, build,
# redémarrages, migrate sans fin) : seul un nouveau commit ou le deploy manuel
# (qui efface cet état) le relance.
ECHEC_COMMIT="$STATE/commit_en_echec"
[ "$NEW" = "$(cat "$ECHEC_COMMIT" 2>/dev/null)" ] && rien_a_deployer

SHORT=$(git rev-parse --short "$NEW")

# Changement purement docs/markdown ? (*.md / *.markdown, ou sous docs/ HORS
# docs/meryem/) -> on rafraîchit l'arbre de travail mais on saute
# rebuild/migration/restart/préchauffage. ADCG7 : `.txt` n'est PAS de la doc
# (requirements*.txt reconstruit une image) et docs/meryem/** est publié dans la
# GED par publier_documents_meryem : tous deux exigent un deploy complet.
DOCS_ONLY=0
CHANGES=""
if [ -n "$OLD" ] && git cat-file -e "${OLD}^{commit}" 2>/dev/null; then
  CHANGES=$(git diff --name-only "$OLD" "$NEW" || echo "")
  NONDOC=$( { echo "$CHANGES" | grep -vE '(\.(md|markdown)$)|(^docs/)'; \
              echo "$CHANGES" | grep -E '^docs/meryem/'; } || true)
  [ -z "$NONDOC" ] && DOCS_ONLY=1
fi

if [ "$DOCS_ONLY" = "1" ]; then
  git reset --hard "$NEW" || { log "ERREUR: git reset --hard $SHORT a échoué"; exit 1; }
  log "DEPLOY $SHORT — docs/markdown uniquement : rebuild ignoré"
  echo "$NEW" > "$LAST"
  rm -f "$ECHEC_COMMIT"
  exit 0
fi

# ── CONSTRUCTION SÉLECTIVE (04/08/2026) ─────────────────────────────────────
# En production le code backend est MONTÉ par-dessus /app (bind vérifié sur le
# conteneur). La couche `COPY . /app/` des images Django/FastAPI est donc
# IGNORÉE à l'exécution : les reconstruire à chaque commit de code ne change
# RIEN à ce qui tourne. Le FRONTEND, lui, compile dans son image (aucun
# montage) : il se reconstruit dès que son code bouge.
# EN CAS DE DOUTE -> tout reconstruire. Un déploiement lent est bénin ; un
# déploiement qui livre une image périmée ne l'est pas.
A_CONSTRUIRE=""
TOUT=0
# ── PIÈGE DU TUBE (18/11/2026) — NE PAS REMETTRE `echo "$CHANGES" | grep -q` ──
# `grep -q` sort au PREMIER chemin trouvé ; `echo`, qui écrit encore, meurt
# alors de SIGPIPE, et `pipefail` rend le test FAUX alors que le motif est là.
# Liste plus longue que le tampon d'un tube (64 Ko) : toujours ; plus courte :
# parfois. Vu en production : « le backend a-t-il bougé ? » a répondu NON sur un
# lot de 737 fichiers — fastapi_ia jamais redémarré, nginx pas reconstruit, sous
# un « DEPLOY — OK ». La liste est donc donnée à grep SANS tube.
lot_contient() { grep -qE "$1" <<<"$CHANGES"; }
# Le code BACKEND a-t-il bougé ? Monté en bind, seul un restart le charge
# (cf. piège n° 2 plus bas). Diff impossible -> on suppose que oui.
BACKEND_TOUCHE=0
if [ -z "$CHANGES" ] || lot_contient '^backend/'; then
  BACKEND_TOUCHE=1
fi
if [ -z "$CHANGES" ]; then
  TOUT=1   # commit précédent inconnu ou diff impossible : on ne parie pas.
else
  if lot_contient '^backend/django_core/(Dockerfile|requirements.*\.txt)$'; then
    A_CONSTRUIRE="$A_CONSTRUIRE django_core"
  fi
  if lot_contient '^backend/fastapi_ia/(Dockerfile|requirements.*\.txt)$'; then
    A_CONSTRUIRE="$A_CONSTRUIRE fastapi_ia"
  fi
  # ADCG10 : apps/web/worker/ est copié par frontend/Dockerfile.prod.
  if lot_contient '^(frontend/|apps/web/src/|apps/web/worker/|package(-lock)?\.json)'; then
    A_CONSTRUIRE="$A_CONSTRUIRE frontend"
  fi
  if lot_contient '^backend/minio/'; then   # ADCG10 : build: ./backend/minio
    A_CONSTRUIRE="$A_CONSTRUIRE minio"
  fi
  if lot_contient '(nginx)'; then
    A_CONSTRUIRE="$A_CONSTRUIRE nginx"
  fi
  if lot_contient '^docker-compose(\.prod)?\.yml$'; then
    TOUT=1
  fi
fi
# Filet : une image attendue absente (cache purgé, machine neuve) -> sauter la
# construction ferait tenter un `pull` d'une image qui n'existe nulle part.
for IMG in erp-agentique-django_core erp-agentique-fastapi_ia \
           erp-agentique-frontend erp-agentique-nginx; do
  docker image inspect "$IMG" >/dev/null 2>&1 || TOUT=1
done

# Avant construction : seulement les images dangling (sans effet sur le cache
# de build, borné après le build — incident « no space left » du 2026-07-10).
echo "Espace disque avant build :"; df -h / | tail -1
docker image prune -f || true
# FILET « container name already in use » (incident 02/08/2026) : un conteneur
# lent à s'arrêter a déjà été RENOMMÉ <hash>_<nom> par compose ; s'il survit, la
# recréation échoue. On retire ces survivants renommés — jamais un conteneur sain.
ORPHELINS=$(docker ps -a --format '{{.Names}}' | grep -E '^[0-9a-f]{12}_erp-agentique-' || true)
if [ -n "$ORPHELINS" ]; then
  echo "Conteneurs renommés par un arrêt raté, on les retire : $ORPHELINS"
  echo "$ORPHELINS" | xargs -r docker rm -f || true
fi

ok=1
RIEN_CONSTRUIT=0
# ADCG12 — l'étape en cours (posée tant que tout va bien : après un échec, elle
# nomme l'étape fautive) ; sa trace Redis : signaler_echec, plus haut.
ETAPE=arbre
etape() { [ "$ok" = "1" ] && ETAPE="$1"; return 0; }
# ── ADCG109 — ARBRE DE CONSTRUCTION SÉPARÉ ──────────────────────────────────
# /opt/taqinor-os est MONTÉ dans django_core, les celery et fastapi_ia : l'avancer
# avant build + migrate rendait le code neuf visible aux processus EN MARCHE (un
# import tardif charge le fichier neuf contre un schéma non migré). Build,
# `migrate --check` et `migrate` tournent sur un arbre git séparé au commit neuf
# (même projet compose par `name:`, .env du serveur relié) ; /opt/taqinor-os
# n'avance qu'à l'étape `code`, juste avant `up -d`. Arbre retiré en fin de cycle.
ARBRE="$STATE/arbre"
COMPOSE_NEUF="docker compose -f $ARBRE/docker-compose.yml -f $ARBRE/docker-compose.prod.yml"
retirer_arbre() { git worktree remove --force "$ARBRE" >/dev/null 2>&1; rm -rf "$ARBRE"; git worktree prune; }
retirer_arbre
trap retirer_arbre EXIT
if git worktree add --detach "$ARBRE" "$NEW" && ln -sfn "$REPO/.env" "$ARBRE/.env"; then
  [ ! -f "$REPO/frontend/.env" ] || cp -p "$REPO/frontend/.env" "$ARBRE/frontend/.env" || ok=0
else
  log "ERREUR: arbre de construction $ARBRE au commit $SHORT impossible"; ok=0
fi
etape build
if [ "$ok" != "1" ]; then
  :
elif [ "$TOUT" = "1" ]; then
  log "DEPLOY $SHORT — début (rebuild complet)"
  $COMPOSE_NEUF build || ok=0
elif [ -n "$A_CONSTRUIRE" ]; then
  log "DEPLOY $SHORT — début (rebuild ciblé :$A_CONSTRUIRE)"
  # shellcheck disable=SC2086
  $COMPOSE_NEUF build $A_CONSTRUIRE || ok=0
else
  log "DEPLOY $SHORT — début (code seul : aucune image à reconstruire)"
  RIEN_CONSTRUIT=1
fi

# GARDE DB (incident 2026-07-10) : un fichier bind-monté (postgresql.conf) qui
# change ne recrée pas db ; si la base ne répond pas, on redémarre db (relit la
# conf montée) et on ré-attend. `-h db` teste le LISTENER TCP (la socket locale
# répond même quand Postgres n'écoute que sur localhost).
wait_db() {
  for _ in $(seq 1 30); do
    $COMPOSE exec -T db pg_isready -h db -q 2>/dev/null && return 0
    sleep 3
  done
  return 1
}
etape attente_db
if [ "$ok" = "1" ] && ! wait_db; then
  log "AVERTISSEMENT: db injoignable après 90 s -> restart db"
  $COMPOSE restart db || ok=0
  [ "$ok" = "1" ] && { wait_db || ok=0; }
fi

# ADCG2 — `migrate` AVANT tout redémarrage ou recréation : l'image juste
# construite (`run --rm --no-deps`, code monté) migre la base PUIS le code neuf
# est servi (docs/online-migrations.md). Un migrate en échec ne redémarre rien.
# ADCG93 — des migrations en attente ? Dump (core/backup.py, `dump_database`)
# AVANT de migrer ; un dump en échec = pas de migrate. Un seul dump par commit
# (marqueur) : un migrate qui échoue puis est retenté ne remplit pas le disque.
etape dump
if [ "$ok" = "1" ] \
   && ! $COMPOSE_NEUF run --rm --no-deps django_core python manage.py migrate --check >/dev/null 2>&1 \
   && [ "$(cat "$STATE/dump_avant_migrate" 2>/dev/null)" != "$NEW" ]; then
  if $COMPOSE exec -T django_core python manage.py dump_database; then
    echo "$NEW" > "$STATE/dump_avant_migrate"
  else
    log "AVERTISSEMENT: dump avant migrate en échec -> migrate non lancé"; ok=0
  fi
fi
etape migrate
if [ "$ok" = "1" ]; then
  $COMPOSE_NEUF run --rm --no-deps django_core python manage.py migrate --noinput || ok=0
fi
# ADCG109 — le code neuf devient visible aux conteneurs ICI, build et migrate passés.
etape code
if [ "$ok" = "1" ]; then
  git reset --hard "$NEW" || { log "ERREUR: git reset --hard $SHORT a échoué"; ok=0; }
fi

# ADCG19 — le commit servi rejoint l'environnement des services Django
# (core/health.py::sha_deploye -> health/ready `dernier_demarrage.sha`). La
# valeur change à chaque commit : `up -d` recrée ces quatre services ; le restart
# RESTART_BACKEND plus bas ne redémarre donc que ce qui n'a PAS été recréé.
export DEPLOYED_SHA="$NEW"

# ── PHOTO DES CONTENEURS AVANT `up -d` (04/12/2026) ─────────────────────────
# Un service dont l'identifiant de conteneur change à `up -d` vient d'être
# RECRÉÉ : processus neuf, code neuf. Le redémarrer quelques secondes plus tard
# ne livre rien et coûtait 201 s à CHAQUE deploy (51 sur 51 depuis le 13/11,
# journal du serveur) : dans les trois conteneurs Celery le premier processus
# est Celery lui-même, Linux ignore SIGTERM tant qu'il n'a pas posé son
# gestionnaire (fin du démarrage, ~28 s en production), et le signal de ce
# restart arrivait ~17 s après la création — Docker attendait donc tout le
# `stop_grace_period` (200 s) puis tuait un worker qui avait accepté des
# tâches entre-temps (au moins 34 le 04/12). Reproduit en local sur des
# conteneurs jetables. Les 13 deploys du 13/11 au 04/12 sans ce restart (image
# du frontend seule reconstruite) ont tous fini « OK ».
SERVICES_BACKEND="django_core celery_worker celery_worker_interactive celery_beat fastapi_ia"
id_conteneur() { { $COMPOSE ps -q "$1" 2>/dev/null || true; } | head -n1; }
photo_conteneurs() { local s; for s in $SERVICES_BACKEND; do echo "$s=$(id_conteneur "$s")"; done; }
# Les services backend que `up -d` n'a PAS recréés depuis la photo donnée :
# identifiant inchangé, ou illisible — le doute redémarre, comme avant.
non_recrees() {
  local s avant apres
  for s in $SERVICES_BACKEND; do
    avant=$(printf '%s\n' "$1" | sed -n "s/^$s=//p")
    apres=$(id_conteneur "$s")
    if [ -z "$apres" ] || [ "$apres" = "$avant" ]; then printf '%s ' "$s"; fi
  done
}
PHOTO=""
[ "$ok" != "1" ] || PHOTO=$(photo_conteneurs)
etape up
if [ "$ok" = "1" ]; then
  # Lot 22 — à partir d'ici le code neuf peut SERVIR : une clé « en service »
  # (apps/ventes/selectors_deploiement.py) posée après cet instant l'a été par lui.
  DEBUT_SERVICE=$(date -u '+%Y-%m-%d %H:%M:%S+00')
  $COMPOSE up -d --remove-orphans || ok=0
fi

# ADCG10 — backend/db/postgresql.conf est MONTÉ et lu au seul démarrage : on le
# recharge (pg_reload_conf) ; un réglage qui exige un redémarrage est SIGNALÉ,
# jamais appliqué par un redémarrage automatique de db.
etape postgresql_conf
if [ "$ok" = "1" ] && lot_contient '^backend/db/postgresql\.conf$'; then
  psql_db() { $COMPOSE exec -T db sh -c "psql -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -tAc \"$1\""; }
  psql_db "SELECT pg_reload_conf()" || ok=0
  if [ "$(psql_db "SELECT count(*) FROM pg_settings WHERE pending_restart" | tr -d '[:space:]')" != "0" ]; then
    log "AVERTISSEMENT : postgresql.conf exige un redémarrage de db"
  fi
fi

# ── PIÈGE DE LA CONSTRUCTION SAUTÉE — NE PAS RETIRER ────────────────────────
# Quand aucune image n'est reconstruite, aucune ne change d'identifiant, donc
# `up -d` ne recrée AUCUN conteneur (compose compare la config et l'image, pas
# le contenu d'un bind-mount). Or gunicorn tourne SANS --reload en production :
# le code fraîchement récupéré resterait dans le dossier monté sans jamais être
# chargé. Le déploiement serait RAPIDE ET INERTE — pire que lent, parce qu'il
# annonce « OK » sans rien livrer.
# ── PIÈGE N° 2 — LA CONSTRUCTION CIBLÉE QUI SAUTE LE BACKEND (07/09/2026) ──
# Quand SEUL le frontend est reconstruit alors que du code backend a bougé
# (le cas ordinaire d'un lot complet : écran + API), l'image Django n'a pas
# changé, `up -d` ne recrée pas django_core : gunicorn servait l'ANCIEN code
# (route neuve en 404) sous un « DEPLOY — OK » (fusion 2873e029). Le backend
# est donc redémarré dès que son code a bougé SANS que son image ait été
# reconstruite — une image reconstruite est, elle, recréée par `up -d`.
RESTART_BACKEND=0
if [ "$RIEN_CONSTRUIT" = "1" ]; then
  RESTART_BACKEND=1
elif [ "$TOUT" != "1" ] && [ "$BACKEND_TOUCHE" = "1" ] \
     && ! echo " $A_CONSTRUIRE " | grep -q ' django_core '; then
  RESTART_BACKEND=1
fi
etape restart
if [ "$ok" = "1" ] && [ "$RESTART_BACKEND" = "1" ]; then
  # Seuls les services que `up -d` n'a pas recréés (voir la photo plus haut) :
  # d'ordinaire `fastapi_ia` seul, qui ne porte pas DEPLOYED_SHA.
  A_REDEMARRER=$(non_recrees "$PHOTO")
  if [ -n "$A_REDEMARRER" ]; then
    # shellcheck disable=SC2086
    $COMPOSE restart $A_REDEMARRER || ok=0
  fi
fi

# D-27/11-7 — range le total affiché des devis (cache de l'en-tête de la liste :
# sans lui, la liste recalcule et met ~13 s). APRÈS migrate et APRÈS up/restart :
# c'est le code DÉPLOYÉ qui range. BEST-EFFORT : n'écrit que les deux colonnes de
# cache, idempotent ; un échec est journalisé et ne fait JAMAIS échouer le deploy
# (pas de `|| ok=0`). Sans délai imposé : aucune durée mesurée de cette commande.
etape ranger_totaux
if [ "$ok" = "1" ]; then
  $COMPOSE exec -T django_core python manage.py ranger_totaux_affiches \
    || log "AVERTISSEMENT: ranger_totaux_affiches en échec"
fi

etape showmigrations
if [ "$ok" = "1" ]; then
  # AANA64 — rôle Postgres lecture seule de l'agent SQL (idempotent, mot de passe
  # lu du .env serveur). Non bloquant : sans lui, l'agent SQL est désactivé.
  COMPOSE_CMD="$COMPOSE" bash backend/db/provision_sql_agent_ro.sh \
    || log "AVERTISSEMENT: provisionnement sql_agent_ro en échec"
  # WOW26 — TOUTES les migrations appliquées (un up -d partiel laissait des
  # migrations en attente + un 502 silencieux).
  # ADCG4 : un showmigrations en échec est un échec (jamais compté « 0 en attente »).
  PLAN_MIG=$($COMPOSE exec -T django_core python manage.py showmigrations --plan 2>/dev/null) \
    || { log "AVERTISSEMENT: showmigrations en échec"; ok=0; }
  UNAPPLIED=$(printf '%s\n' "$PLAN_MIG" | grep -c '\[ \]' || true)
  if [ "$UNAPPLIED" != "0" ]; then
    log "AVERTISSEMENT: migrations non appliquées restantes : $UNAPPLIED"
    ok=0
  fi
fi
if [ "$ok" = "1" ]; then
  etape init_roles
  $COMPOSE exec -T django_core python manage.py init_roles          || ok=0
  # Publie (versionné) le Guide de Meryem/Protocole de rappel/Carte one-page
  # dans la GED — best-effort : docs/meryem/ absent ou inchangé ne doit jamais
  # faire échouer un déploiement.
  # ACEL6 — société désignée (refus dès 2 sociétés sans --company) ; échec journalisé.
  $COMPOSE exec -T django_core python manage.py publier_documents_meryem \
      --company "${SEED_COMPANY_SLUG:-taqinor-demo}" \
    || log "AVERTISSEMENT: publier_documents_meryem en échec (guide GED non publié)"
  # 04/12/2026 — refait les PDF rangés des actes émis ou signés dont le RENDU a
  # changé (cadre de la société rempli seul, plus de « Signature et cachet ») : le
  # contenu figé ne bouge pas, la GED et l'espace du client reçoivent le PDF
  # refait. Idempotent (un PDF au niveau n'est pas refait), best-effort.
  $COMPOSE exec -T django_core python manage.py rafraichir_pdfs_actes \
    || log "AVERTISSEMENT: rafraichir_pdfs_actes en échec (PDF des actes non refaits)"
  # PVOND (18/08/2026) — ré-applique les fiches catalogue (strictement additif :
  # ne touche jamais un prix ni une quantité). Non bloquant.
  $COMPOSE exec -T django_core python manage.py seed_catalogue \
      --company-slug "${SEED_COMPANY_SLUG:-taqinor-demo}" \
    || log "AVERTISSEMENT: seed_catalogue en échec (fiches catalogue non rafraîchies)"
  # nginx garde l'ancienne adresse de django après recréation -> 502 sinon.
  etape nginx
  $COMPOSE restart nginx                                            || ok=0
  # Caddyfile est un bind mount : reload explicite (zéro coupure), inoffensif sinon.
  # ADCG8 — validée AVANT le reload ; un refus (validation ou reload) est un ÉCHEC.
  etape caddy
  if $COMPOSE exec -T caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile; then
    $COMPOSE exec -T caddy caddy reload --config /etc/caddy/Caddyfile || ok=0
  else
    log "AVERTISSEMENT: Caddyfile invalide (caddy validate)"; ok=0
  fi
  # PRÉCHAUFFAGE OBLIGATOIRE : construit les caches de polices (fontconfig) et
  # importe matplotlib/weasyprint -> évite le gel à froid du premier rendu PDF.
  $COMPOSE exec -T django_core python - <<'PYEOF' || log "AVERTISSEMENT: préchauffage en échec (app servie, mais premier PDF lent)"
import time; t0 = time.time()
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from weasyprint import HTML
HTML(string='<p>warmup</p>').write_pdf('/tmp/warmup.pdf')
fig, ax = plt.subplots(); ax.plot([1, 2]); fig.savefig('/tmp/warmup.png'); plt.close(fig)
print('prechauffage PDF/graphiques: %.1fs' % (time.time() - t0))
PYEOF
fi

# ── CONTRÔLE DE SANTÉ (ADCG4) — rouge quand il ne s'exécute pas ─────────────
# 1. Sonde interne (core/health.py) : sortie ∈ {ok, degraded}, sinon ÉCHEC (un
#    `exec` en échec rendait une chaîne vide, prise pour un succès).
# 2. Le CHEMIN SERVI : `health/ready` à travers Caddy (--resolve sur 127.0.0.1),
#    200 exigé en ≤ 5 essais à 6 s (503 si db down ou beat arrêté ; le seuil beat
#    BEAT_HEARTBEAT_STALE_SECONDS = 15 min dépasse la durée d'un redémarrage).
sante_interne() {
  $COMPOSE exec -T django_core python -c "import django, os; os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'erp_agentique.settings.prod'); django.setup(); from core import health; print(health.overall_status(health.check_services()))" 2>/dev/null | tail -n 1 | tr -d '\r'
}
URL_SANTE="${URL_SANTE:-https://api.taqinor.ma/api/django/core/health/ready/}"
HOTE_SANTE=${URL_SANTE#https://}; HOTE_SANTE=${HOTE_SANTE%%/*}
etape sante
if [ "$ok" = "1" ]; then
  STATUT=$(sante_interne)
  case "$STATUT" in
    ok|degraded) ;;
    *) log "AVERTISSEMENT: sonde de santé interne « ${STATUT:-vide} »"; ok=0 ;;
  esac
fi
etape sante_http
if [ "$ok" = "1" ]; then
  CODE_HTTP=""
  for _ in 1 2 3 4 5; do
    CODE_HTTP=$(curl -sS -o /dev/null -w '%{http_code}' --resolve "$HOTE_SANTE:443:127.0.0.1" \
                "$URL_SANTE" 2>/dev/null || true)
    [ "$CODE_HTTP" = "200" ] && break
    sleep "${PAUSE_SANTE:-6}"
  done
  [ "$CODE_HTTP" = "200" ] || { log "AVERTISSEMENT: health/ready HTTP ${CODE_HTTP:-aucune réponse}"; ok=0; }
fi

# ── LE BACKEND SERT-IL LE COMMIT DÉPLOYÉ ? (incident 18/11/2026) ──────────
# Un health/ready à 200 ne dit pas QUEL code Django sert : le 18/11, le front du
# jour tournait et Django servait la veille (route neuve en 404, 47 % de pages
# nues de gunicorn). Le maître gunicorn pose au démarrage le marqueur
# `dernier_demarrage` avec DEPLOYED_SHA (core/health.py::sha_deploye ; un
# `python -c` du deploy n'en pose plus) : il doit porter $NEW, sinon Django n'a
# pas redémarré sur le code neuf.
sha_servi() {
  curl -sS --resolve "$HOTE_SANTE:443:127.0.0.1" "$URL_SANTE" 2>/dev/null | tr -d ' \n\r' \
    | sed -n 's/.*"dernier_demarrage":{[^}]*"sha":"\([0-9a-f]*\)".*/\1/p'
}
etape commit_servi
if [ "$ok" = "1" ]; then
  SHA_SERVI=""
  for _ in 1 2 3 4 5; do
    SHA_SERVI=$(sha_servi)
    [ "$SHA_SERVI" = "$NEW" ] && break
    sleep "${PAUSE_SANTE:-6}"
  done
  if [ "$SHA_SERVI" != "$NEW" ]; then
    log "AVERTISSEMENT: Django ne sert pas le commit déployé (health/ready dernier_demarrage.sha = « ${SHA_SERVI:-nul} », attendu $SHORT) : il n'a pas redémarré sur le code neuf. À faire : relancer scripts/deploy-prod.ps1 depuis un dossier à jour (git pull sur main) ; si cela revient, voir docs/production.md « Le backend sert-il le commit déployé ? »"
    ok=0
  fi
fi

# NTPLT57 — bascule SANS coupure (opt-in, drapeau du deploy manuel) : scale à 2
# (l'ancien sert toujours), attente de la santé du neuf, recharge nginx, retour à
# 1. Le neuf non sain -> redescente à 1, ECHEC (l'ancien n'a jamais cessé de servir).
etape zero_downtime
if [ "$ok" = "1" ] && [ "$ZERO_DOWNTIME" = "1" ]; then
  $COMPOSE up -d --no-deps --no-recreate --scale django_core=2 django_core || ok=0
  ZD_OK=0
  for _ in $(seq 1 30); do
    ZD_STATUS=$(sante_interne)
    if [ -n "$ZD_STATUS" ] && [ "$ZD_STATUS" != "down" ]; then ZD_OK=1; break; fi
    sleep 3
  done
  [ "$ZD_OK" = "1" ] && $COMPOSE restart nginx
  $COMPOSE up -d --no-deps --scale django_core=1 django_core || ok=0
  $COMPOSE restart nginx || ok=0
  [ "$ZD_OK" = "1" ] || { log "AVERTISSEMENT: bascule sans coupure annulée (nouveau conteneur non sain)"; ok=0; }
fi

if [ "$ok" = "1" ]; then
  echo "$NEW" > "$LAST"
  rm -f "$ECHEC_COMMIT"
  # AUTO-MISE À JOUR : la copie de référence est celle du dépôt. On l'installe
  # pour le PROCHAIN cycle — jamais en cours de route (on ne se réécrit pas
  # sous les pieds). Le déploiement manuel l'installe aussi, ce qui amorce le
  # mécanisme la première fois.
  if [ -f "$REPO/scripts/auto-deploy.sh" ] \
     && ! cmp -s "$REPO/scripts/auto-deploy.sh" "$STATE/auto-deploy.sh"; then
    cp "$REPO/scripts/auto-deploy.sh" "$STATE/auto-deploy.sh" \
      && chmod +x "$STATE/auto-deploy.sh" \
      && log "auto-deploy.sh mis à jour depuis le dépôt (actif au prochain cycle)"
  fi
  # NETTOYAGE POST-BUILD (succès seulement) : cache de build BORNÉ à 8 Go — les
  # couches du build qui vient de tourner survivent, le vieux cache part.
  docker image prune -f || true
  docker builder prune -f --keep-storage=8g || true
  log "DEPLOY $SHORT — OK"
  exit 0
else
  echo "$NEW" > "$ECHEC_COMMIT"
  signaler_echec
  log "DEPLOY $SHORT — ECHEC (commit non enregistré ; retenté au prochain commit ou par deploy-prod.ps1)"
  # ADCG5 — RETOUR ARRIÈRE EFFECTIF vers le dernier commit sain (le contenu de
  # last_deployed_commit, jamais `git rev-parse HEAD` déjà avancé) : code, mêmes
  # images reconstruites, conteneurs, redémarrage backend + nginx. Le SCHÉMA n'est
  # jamais rétrogradé (expand/contract, docs/online-migrations.md::BASCULE).
  if [ -n "$OLD" ] && git cat-file -e "${OLD}^{commit}" 2>/dev/null; then
    rb=1
    export DEPLOYED_SHA="$OLD"
    git reset --hard "$OLD" || rb=0
    if [ "$rb" = "1" ] && [ "$TOUT" = "1" ]; then
      $COMPOSE build || rb=0
    elif [ "$rb" = "1" ] && [ -n "$A_CONSTRUIRE" ]; then
      # shellcheck disable=SC2086
      $COMPOSE build $A_CONSTRUIRE || rb=0
    fi
    # ADCG107 — reset/reconstruction en échec : rien n'est relancé (image neuve + code
    # ancien = état mélangé) ; sinon Caddy recharge la config revenue (validée, ADCG8).
    if [ "$rb" = "1" ]; then
      # Même règle qu'à l'aller : on ne redémarre pas ce que `up -d` vient de recréer.
      PHOTO_RB=$(photo_conteneurs)
      $COMPOSE up -d --remove-orphans || rb=0
      # shellcheck disable=SC2046
      $COMPOSE restart $(non_recrees "$PHOTO_RB") nginx || rb=0
      # Lot 22 — l'ancien code sert de nouveau : une clé « en service » posée par le
      # code du cycle qui échoue (après DEBUT_SERVICE) est effacée, sinon l'ERP
      # croirait servi un retrait que le client ne voit pas. Le schéma, lui, reste.
      if [ -n "${DEBUT_SERVICE:-}" ] && ! $COMPOSE exec -T db sh -c "psql -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -tAc \"DELETE FROM core_idempotencykey WHERE cle LIKE 'en-service:%' AND created_at >= '$DEBUT_SERVICE'\""; then
        log "AVERTISSEMENT: clés « en service » du cycle en échec non effacées (core_idempotencykey, cle LIKE 'en-service:%', created_at >= $DEBUT_SERVICE) — à effacer à la main"
      fi
      if $COMPOSE exec -T caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile; then
        $COMPOSE exec -T caddy caddy reload --config /etc/caddy/Caddyfile || rb=0
      else
        rb=0
      fi
    fi
    if [ "$rb" = "1" ]; then
      log "ROLLBACK vers $(git rev-parse --short "$OLD") effectué"
    else
      log "ROLLBACK vers $(git rev-parse --short "$OLD") EN ÉCHEC — intervention manuelle"
    fi
  else
    log "ECHEC sans retour arrière (aucun commit sain)"
  fi
  exit 1
fi
