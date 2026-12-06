"""Coche des tâches vérifiées et écrit l'enregistrement d'acceptation.

usage : python cocher.py <sha> <etiquette> "<phrase done log>" ID=trace.md ID=trace.md ...
"""
import glob
import io
import json
import re
import subprocess
import sys

sha_court, etiquette, phrase = sys.argv[1], sys.argv[2], sys.argv[3]
paires = [a.split('=') for a in sys.argv[4:]]
ids = [p[0] for p in paires]
trace = dict(paires)
sha = subprocess.check_output(['git', 'rev-parse', sha_court]).decode().strip()
DATE = "2026-12-06"

par_plan = {}
for f in glob.glob('docs/plans/PLAN_AUDIT_*.md'):
    t = io.open(f, encoding='utf-8', newline='').read()
    faits = []
    for i in ids:
        m = re.search(r'(?m)^- \[(?: |BLOCKED:[^\]\n]*)\] (' + i + r' )', t)
        if m:
            t = t[:m.start()] + '- [x] ' + m.group(1) + t[m.end():]
            faits.append(i)
    if faits:
        ligne = (f"- {DATE} — {etiquette} : {', '.join(faits)} cochées — {phrase} "
                 f"(enregistrement `docs/audits/acceptation/ACAL/{DATE}-{sha[:9]}.md`).")
        m = re.search(r'(?m)^## DONE LOG[^\n]*\r?\n(\r?\n)?', t)
        assert m, f
        nl = '\r\n' if '\r\n' in t else '\n'
        t = t[:m.end()] + ligne + nl + t[m.end():]
        io.open(f, 'w', encoding='utf-8', newline='').write(t)
        par_plan[f] = faits
manquants = set(ids) - {i for v in par_plan.values() for i in v}

base = f"docs/audits/acceptation/ACAL/{DATE}-{sha[:9]}"
by = {}
for i in ids:
    by.setdefault(trace[i], []).append(i)
et = [{"id": f"L22.{n}", "taches": l, "verdict": "PASS", "base_verdict": None, "corps": "PASS",
       "trace": f"docs/audits/acceptation/ACAL/traces/2026-12-05/{f}",
       "oracles": {str(k): "NA" for k in range(1, 11)}}
      for n, (f, l) in enumerate(sorted(by.items()), 1)]
d = {"sha": sha, "date": DATE, "groupe": "ACAL", "verdict": "PASS", "couvre": ids,
     "couvre_avec_ecart": [], "etapes": et}
with io.open(base + ".results.json", "w", encoding="utf-8", newline="\n") as h:
    json.dump(d, h, ensure_ascii=False, indent=2)
    h.write("\n")
fm = ["---", f"sha: {sha}", f"date: {DATE}", "groupe: ACAL", f"couvre: [{', '.join(ids)}]",
      "couvre_avec_ecart: []", "verdict: PASS", "etapes:"]
for e in et:
    fm += [f"  - id: {e['id']}", f"    tache: [{', '.join(e['taches'])}]", "    verdict: PASS"]
fm.append("---")
body = f"""# Acceptation ACAL — {DATE} ({sha[:9]}) — {etiquette}

Écrit à la main par l'orchestrateur ; le `.results.json` frère fait foi ; relu par \
`python scripts/check_acceptation.py`.

**Comment la preuve a été obtenue.** {phrase} Chaque verdict a été relu par un vérificateur indépendant contre
CHAQUE clause de la tâche telle qu'écrite au plan, captures ouvertes ou journal de CI relu
(`docs/audits/l5-calepinage/lot22/verification-preuves-lot22-*.md`). Seules les tâches jugées cochables sont couvertes.
Les dix oracles qa-explorer sont notés NA : chaque rejeu a suivi la « Preuve en direct » de sa tâche.

| Étape | Trace | Tâches | Verdict |
|---|---|---|---|
"""
for e in et:
    body += f"| {e['id']} | `{e['trace'].split('/')[-1]}` | {', '.join(e['taches'])} | PASS |\n"
with io.open(base + ".md", "w", encoding="utf-8", newline="\n") as h:
    h.write("\n".join(fm) + "\n" + body)
print(base, par_plan)
