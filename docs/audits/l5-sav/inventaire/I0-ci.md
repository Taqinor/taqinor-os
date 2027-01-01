# I0 — Ce que la CI lit vraiment pour le SAV

Lecture seule. Source : `.github/workflows/ci.yml` (2637 lignes), `api-fuzz-full.yml`, et les API `gh api` du dépôt Taqinor/taqinor-os. Aucun test relancé.

## Tableau des jobs (PR vers main, ci.yml)

| Job | Lit le SAV ? | Ligne / preuve | État du dernier run main (53146017935, sha 6376250dd) |
|---|---|---|---|
| changes | — (détecte) | l.188 ; filtre `backend/`, `frontend/` ; l.341 : `sav/serializers.py` déclenche `frontend=true` | success |
| ci-image-check | non | l.530 | success |
| backend-lint-fast | non (garde globale) | l.625, `scripts/ci_guards.py` | skipped |
| backend-openapi | non | l.661 | skipped |
| backend-lint | non (agrège) | l.770 | success |
| bandit / semgrep / dependency-audit | non | l.829 / 860 / 890 | skipped |
| images-prod | non | l.903 | skipped |
| backend-testdb | — (dump) | l.1140 | skipped |
| backend-tests-shard (6 lanes) | **oui, en partie** : tous les modules de test découverts, `apps.sav` inclus par découpage automatique (`scripts/ci_shard.py`, `discover_units`). Pas de liste d'apps SAV. | l.1199 | skipped |
| backend-rls | non vérifié | l.1390 | skipped |
| fastapi-security | non | l.1464 | skipped |
| api-fuzz-pr (8 tranches) | **non vérifié**. Ne tourne que si `fuzz_owners` non vide ; `scripts/fuzz/api_fuzz_scope.py` ne contient aucune mention de `sav`. | l.1561, l.398 | skipped |
| frontend-static | non | l.1839 | skipped |
| frontend-vitest-shard (4) | **oui** : `vitest.config` inclut `src/**/*.{js,jsx}` ; les pages/features SAV sont couvertes si elles ont un test. | l.1925, vitest.config l.86 | skipped |
| frontend-lint | oui (lint de tout `frontend/`) | l.1980 | success |
| stage-names | non (gardes de forme, voir liste) | l.2004 | success |
| web-build-test | non (apps/web) | l.2048 | skipped |
| e2e-shard (2) | **en partie** : `sav.spec.js` est joué mais son seul test est `test.fixme` (non exécuté). `ux-saved-views.spec.js` n'est pas SAV. | l.2187 ; e2e/sav.spec.js l.9 | skipped |
| e2e (legacy) | non | l.2532 | success |
| ci-gate | agrège les jobs ci-dessus | l.2590 | success |

Le run main est un push post-file : `cache_seul` saute les lanes lourdes (voir l.469-475 et le commentaire « APRES-FILE »). Le vrai gate complet est le run `merge_group`, que je n'ai pas lu.

## Fuzz planifié (api-fuzz-full.yml)

`workflow_dispatch` et `schedule` seulement. Couvre la population entière des API à chaque run planifié. **Non vérifié** : que `/api/django/sav/` y figure réellement (le filtre par paquet n'a pas été lu dans le détail).

## Contrôles requis pour fusionner

- CLAUDE.md l.330 : « four required checks (backend-lint, backend-tests with MinIO, frontend-lint, stage-names) ». Cette liste est à jour ou non, je ne peux pas le dire.
- Ruleset « merge queue » sur main (API `rulesets`). Je n'ai pas pu lire les `required_status_checks` : `branches/main/protection` renvoie 403 (« Resource not accessible by integration »). Donc la liste exacte des contextes requis reste **non vérifiée**.

## Angles morts

1. Aucun filtre par app dans les tests Django : le SAV est protégé par découpage total, pas par un chemin dédié. Bon signe, mais le SAV n'a pas de ligne propre dans `ci.yml` (sauf `sav/serializers.py` pour le drapeau frontend).
2. `sav.spec.js` est un scaffold `test.fixme` : la CI est verte sans aucun parcours SAV joué de bout en bout.
3. api-fuzz-pr : non vérifié que le SAV y est couvert. À tester avant de compter dessus.
4. Le push sur main ne rejoue pas les lanes lourdes ; la preuve se lit sur le run `merge_group`, pas sur le dernier run `push`.
5. Gardes de lecture croisée (`check_filtre_chemins_ci.py`) : un fichier SAV lu par un test frontend hors `frontend/` ne déclenche pas forcément le frontend. Non vérifié pour le SAV.
6. Les runs planifiés (release-verify en cours au moment de la lecture, run 53127772047) ne bloquent pas une PR.

## Gardes à passer avant un push touchant le SAV

Lecture de l'en-tête seulement (rôle déduit des docstrings) :

- `check_forme_code.py` — forme du code sur le diff (fichier ≥ 2000 lignes, fonction neuve ≤ 60 lignes).
- `check_test_placement.py` — un nouveau fichier de test ne doit pas porter un id de tâche sans règle.
- `check_acceptation.py` — tâche cochée à preuve exécutable couverte par un PASS ou une dette gelée.
- `codemap_fingerprint.py` — empreintes SHA-256 de `docs/CODEMAP.md` (`--check`, dans `stage-names`).
- `check_api_contract.py` — tout chemin appelé par le frontend doit exister au backend.
- `check_ecrans_atteignables.py` — un écran livré doit être atteignable depuis le menu (SAV inclus).
- `check_filtre_chemins_ci.py` — fichiers hors `frontend/` lus par les tests frontend doivent déclencher `frontend`.
- `check_frontend_test_runner_coverage.py` — chaque `*.test.*` doit être pris par un runner.
- `check_ownership.py` — un propriétaire par fichier (`docs/ownership.yml`).
- `check_openapi_schema.py` (`--strict`) — schéma OpenAPI à jour si une API SAV change.
- `check_tenant_isolation.py`, `check_fk_scoping.py` — filtrage par société sur les querysets.
- `check_stages.py` — noms d'étapes depuis STAGES.py.
- `check_test_tags.py`, `check_tests_skips_inconditionnels.py` — pas de `skip` inconditionnel (le `test.fixme` du SAV est à surveiller).

Commande de référence, sans lire ce qui n'est pas demandé : `python scripts/ci_guards.py stage-names` (regroupe les gardes de `stage-names`). Non relancé ici.
