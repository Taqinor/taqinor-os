#!/usr/bin/env bash
# ERP d'essai du serveur — SERT UN AUTRE CODE. Usage : bash livrer.sh [<commit ou ref>]  (défaut origin/main)
# L'écran est construit ICI dans un conteneur Linux (Windows confond Journal.jsx et journal.js), le code
# serveur est construit SUR LE SERVEUR. Aucune donnée n'est rechargée ; seules les nouvelles migrations passent.
# Ne rien livrer pendant qu'un relecteur se sert de l'ERP d'essai, ni pendant un déploiement du vrai ERP.
set -u
export MSYS_NO_PATHCONV=1
REPO=C:/dev/taqinor-os; REF=${1:-origin/main}
T=C:/dev/taqinor-pile-revue/serveur-essai/tmp; K="-i $HOME/.ssh/taqinor_hetzner -o ConnectTimeout=15"; H=root@178.105.192.116
SHA=$(git -C "$REPO" rev-parse --short=9 "$REF") || { echo "ref inconnue : $REF (faire git fetch)"; exit 1; }
rm -rf "$T"; mkdir -p "$T"
git -C "$REPO" archive --format=tar.gz -o "$T/code-$SHA.tar.gz" "$SHA" backend/django_core STAGES.py || exit 1
NV=$(git -C "$REPO" show "$SHA:.github/workflows/ci.yml" | grep -m1 node-version | grep -oE '[0-9]+' | head -1)
git -C "$REPO" archive --format=tar "$SHA" frontend apps/web STAGES.py | docker run --rm -i --memory 4g \
  -v essai-npm-cache:/root/.npm -v "$T:/sortie" -e VITE_E2E=1 -e VITE_PUBLIC_SITE_URL=http://site-public.invalid \
  -e VITE_API_URL= -e VITE_SENTRY_DSN= -e VITE_VAPID_PUBLIC_KEY= -e NODE_OPTIONS=--max-old-space-size=2400 \
  node:${NV:-22}-slim sh -c 'mkdir /src && cd /src && tar -x && cd frontend && npm ci --no-audit --no-fund >/sortie/npm.log 2>&1 \
  && npx vite build --outDir /src/front-dist --emptyOutDir >/sortie/vite.log 2>&1 && cd /src && tar -czf /sortie/front.tar.gz front-dist' \
  || { echo "construction de l'ecran en echec : $T/vite.log"; exit 1; }
scp -q $K "$T/code-$SHA.tar.gz" $H:/opt/taqinor-essai/arrivage/ && scp -q $K "$T/front.tar.gz" $H:/opt/taqinor-essai/arrivage/front-$SHA.tar.gz || exit 1
ssh $K $H "bash /opt/taqinor-essai/rebatir.sh $SHA"
