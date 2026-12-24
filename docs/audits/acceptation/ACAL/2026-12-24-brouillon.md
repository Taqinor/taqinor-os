---
sha: brouillonf0000000000000000000000000000000
date: 2026-12-24
groupe: ACAL
couvre: [ACAL2088, R104-9]
couvre_avec_ecart: []
verdict: FAIL
etapes:
  - id: P75.rejeu-report
    tache: [ACAL2088]
    verdict: FAIL
  - id: P75.rejeu-cadrage
    tache: [ACAL2088]
    verdict: FAIL
  - id: L74.R104-9-APRES-ENREGISTREMENT
    tache: [R104-9]
    verdict: FAIL
---

# Acceptation ACAL — 2026-12-24 (brouillon)

Produit par `frontend/e2e/acceptation/_enregistrement.js` (AMET90) ; le `.results.json` frère fait foi ;
relu par `python scripts/check_acceptation.py`. Oracles = qa-explorer 1-10 (`_format.md`).

| Étape | Tâches | Verdict | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | Trace |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| P75.rejeu-report | ACAL2088 | FAIL | PASS | PASS | PASS | PASS | NA | NA | NA | PASS | NA | NA | docs/qa-explorer/captures/2026-12-24/ACCEPTATION-ACAL-P75.rejeu-report.jpg |
| P75.rejeu-cadrage | ACAL2088 | FAIL | PASS | PASS | PASS | FAIL | NA | NA | NA | PASS | NA | NA | docs/qa-explorer/captures/2026-12-24/ACCEPTATION-ACAL-P75.rejeu-cadrage.jpg |
| L74.R104-9-APRES-ENREGISTREMENT | R104-9 | FAIL | PASS | PASS | PASS | PASS | NA | NA | NA | PASS | NA | NA | docs/qa-explorer/captures/2026-12-24/ACCEPTATION-ACAL-L74.R104-9-APRES-ENREGISTREMENT.jpg |

- P75.rejeu-report : erreur : expect(received).toEqual(expected) // deep equality
- P75.rejeu-cadrage : erreur : page.goto: net::ERR_ABORTED at http://localhost:4173/calepinage/910 ; oracle 4 — dialogue natif beforeunload : 
- L74.R104-9-APRES-ENREGISTREMENT : erreur : état d’enregistrement écrit
- NON COUVERTS (aucune étape) : R105-7, ACAL2178, P102-01, P102-12
