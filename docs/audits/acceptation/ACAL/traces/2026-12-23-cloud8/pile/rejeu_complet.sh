#!/bin/bash
# Rejeu complet sans modèle : lance chaque spec ACAL de preuve l'une après l'autre sur UNE pile, puis écrit un tableau
# (tâche, étape, vert / rouge, première ligne d'erreur). On ne lit que le tableau et, pour un rouge, sa trace.
# usage : rejeu_complet.sh <arbre> <url du front> <base> <port redis> <sha joué> <dossier de sortie> [specs…]
ARBRE=$1; URL=$2; BASE=$3; REDIS=$4; SHA=$5; SORTIE=$6; shift 6
SPECS=${*:-acal11 acal12 acal13 acal14 acal15 acal16 acal17 acal18 acal19 acal20 acal21 acal22 acal23}
mkdir -p "$SORTIE"; cd "$ARBRE/frontend" || exit 2
export E2E_ACCEPTATION=1 E2E_BASE_URL=$URL ACCEPTATION_SHA=$SHA
export E2E_DJANGO_EXEC="env -C ${DJANGO:-$ARBRE/backend/django_core} DB_NAME=$BASE REDIS_PORT=$REDIS"
for s in $SPECS; do
  [ -f e2e/acceptation/$s.spec.js ] || continue
  CMD="npx playwright test --project=acceptation e2e/acceptation/$s.spec.js --trace on --reporter=list --output=$SORTIE/res-$s"
  { echo "\$ ACCEPTATION_SHA=$SHA E2E_BASE_URL=$URL $CMD"; date -u +"début %FT%TZ"; } > "$SORTIE/$s.txt"
  $CMD 2>&1 | sed 's/\x1b\[[0-9;]*m//g' >> "$SORTIE/$s.txt"; echo "exit ${PIPESTATUS[0]}" >> "$SORTIE/$s.txt"
done
python3 - "$SORTIE" <<'PY'
import re, sys, glob, os
d = sys.argv[1]; lignes = ['| Tâche | Étape | Verdict | Première ligne d\'erreur | Spec |', '|---|---|---|---|---|']
for f in sorted(glob.glob(d + '/acal*.txt')):
    t = open(f, encoding='utf-8', errors='replace').read(); spec = os.path.basename(f)[:-4]
    erreurs = {m.group(1): m.group(2).strip() for m in re.finditer(r'›\s+(\S+) — [^\n]*─+\n+\s*(?:Error|TimeoutError): ([^\n]*)', t)}
    for m in re.finditer(r'^\s+([✓✘])\s+\d+ \[acceptation\] › [^›]*› (?:[^›]*› )?(\S+) — ([^(\n]*)', t, re.M):
        ok, etape, taches = m.group(1) == '✓', m.group(2), m.group(3).strip()
        lignes.append(f"| {taches} | {etape} | {'vert' if ok else 'ROUGE'} | {'' if ok else erreurs.get(etape, '?')[:140]} | {spec} |")
open(d + '/TABLEAU.md', 'w', encoding='utf-8').write('\n'.join(lignes) + '\n')
print(len(lignes) - 2, 'étapes ;', sum('ROUGE' in l for l in lignes), 'rouges')
PY
touch "$SORTIE/FINI"
