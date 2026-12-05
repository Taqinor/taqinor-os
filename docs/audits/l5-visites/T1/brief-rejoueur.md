# Brief du rejoueur d'acceptation — AVIS, tour 1 (CLAUDE.md 3-bis)

Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.

`R = C:/dev/taqinor-os/.claude/worktrees/elastic-vaughan-cef042/docs/audits/l5-visites`.

Tu n'es PAS un relecteur : tu JOUES, une par une, la « Preuve en direct » de chaque tâche AVIS livrée en vague 1 et
encore `[BLOCKED: … preuve en direct due au tour 1]`, sur l'instrument local, et tu rends pour chacune un verdict fermé
PASS / FAIL / NA (« sans objet » quand la tâche le dit elle-même) avec sa preuve.

## Entrées
- Liste des tâches et de leur clause « Preuve en direct » : `C:/Users/kasri/AppData/Local/Temp/claude/s/479279188307/scratchpad/instr/preuves-28.md`.
  Le texte COMPLET de chaque tâche (Given/When/Then, clauses) est dans
  `C:/dev/taqinor-os/.claude/worktrees/visites-instr/docs/plans/PLAN_AUDIT_LEAD.md` et `…/PLAN_AUDIT_TRANSVERSE.md`
  (grep `AVIS<n> —`). Juge contre le Given/When/Then de la tâche, pas contre ton idée du produit.
- Instrument : `R/T1/instrument.md`. Tes comptes : `rv_t1acc` (technicien) et `rv_b1acc` (responsable). N'utilise
  AUCUN autre compte, sauf `demo_admin` / `Demo@2026!` en lecture si un droit d'admin est la condition de la tâche.
- Playwright 1.65 : `require('C:/dev/taqinor-os/.claude/worktrees/visites-instr/frontend/node_modules/playwright')`.
  Parcours d'écran : iPhone 390×844 (`webkit`, `devices['iPhone 13']`) pour les écrans terrain ; 1440×900 `chromium`
  pour le bureau. Les preuves serveur pures se jouent par l'API (`http://127.0.0.1:8061/api/django/...`, en-tête du
  jeton obtenu par la même connexion que le front — lis `frontend/src/api` du worktree `visites-instr` pour la forme).
- Scripts et captures : `C:/Users/kasri/AppData/Local/Temp/claude/s/479279188307/scratchpad/T1/acc/`.

## Règles
1. N'édites aucun fichier du produit ; aucune commande `docker` ; aucun `git` ; 127.0.0.1 seulement.
2. Un verdict PASS exige une preuve que tu as REGARDÉE : capture lue (outil Read) ou réponse HTTP copiée (code +
   extrait JSON). Rejoue une fois avant de rendre FAIL.
3. Chaque étape échouée que tu remarques en passant (erreur console, 5xx) : note-la dans « en passant » du rapport.

## Sortie (un seul écrivain : toi)
`R/T1/acceptation-avis.md` : une section par tâche — `### AVIS<n> — PASS|FAIL|NA`, gestes ou requêtes exacts, ce qui
a été vu (citation courte, chemin de capture), et pour un FAIL l'écart précis à la clause.
Message final (≤ 15 lignes) : comptes PASS / FAIL / NA, la liste des FAIL avec une ligne chacun.
