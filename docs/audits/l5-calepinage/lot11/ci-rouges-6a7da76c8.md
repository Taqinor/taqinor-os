# CI rouges, head 6a7da76c8 (run 47369584199, en cours au relevé)
Jobs en échec : 145169103825 backend-lint-fast, 145169103933 web-build-test, 145169104049 frontend-static (+ agrégats backend-lint, frontend-lint). Journaux : scratchpad <id>.log.

## backend-lint-fast : étape « Lint backend (flake8) » (seule étape rouge ; import-linter 21 kept, 0 broken)
- calepinage/services/planche_pan.py:350:121 E501 (127>120) ; :399:121 E501 (125>120) -> e1ebe3bc8, 34ea4dc0a
- calepinage/tests/test_cal211_plan_pose.py:812:5 E303 (2 lignes vides) ; :813:121 E501 (124) -> e1ebe3bc8, 34ea4dc0a
- calepinage/tests/test_parcours_guide_service.py:257:121 E501 (176) ; :258:28 E128 ; :258:121 E501 (386) ; :259:28 E128 -> 7737628db, 2608bdb40, eae51dc74

## frontend-static : node:test, 1 échec sur 4529 (472)
- features/calepinage/e2eHooks.test.mjs:1029 « aucun data-testid="cal-* » hors contrat » : hook hors contrat `cal-puce-non-raccordes` (atelier/coque/etapes/EtapePanneaux.jsx:545). Commit : 6bcaf59fe (hook ajouté sans entrée au contrat), aussi fedcd7f61/886ee317c (PROD-L11).
- eslint, check_bundle_budget : pas d'échec relevé (CAL224 sauté, dist absent).

## web-build-test (apps/web) : étape vitest, 1 échec sur 10191
- src/scripts/roofPro11/cibleAuto.test.ts:150 « ACAL1331 ... lead sans position ni contour : la cible est imposée au boot... » : `expected -1 to be greater than 0` (lastIndexOf('\n    return false;') introuvable dans le corps de la fonction). Commits : 6a7da76c8 (a ramené roof-tool-pro11.ts à croissance nulle, l'ancre `return false;` a disparu), f5948832f.

## Origine
Les 3 familles viennent de commits de la branche. Fusion 1e435d66a : diff vide sur ces fichiers (apps/web scripts, EtapePanneaux.jsx, calepinage backend), donc aucun échec arrivé par la fusion. Aucun échec étranger.
