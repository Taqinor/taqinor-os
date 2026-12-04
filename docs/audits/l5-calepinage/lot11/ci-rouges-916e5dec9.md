# CI rouges du head 916e5dec9 (run 47355712243, encore in_progress a la lecture)
Journaux : scratchpad (gh api .../actions/jobs/<id>/logs). Agregats backend-lint / frontend-lint / stage-names : consequences, rien d'autre.

## backend-lint-fast (etape : "Lint backend (flake8)" seule en echec, 3 lignes ; import-linter et check_*.py OK)
- calepinage/services/raisons_verdicts.py:55:121 E501 (125>120) -> d8320399b (lane electrique 4/5)
- calepinage/services/rapport/__init__.py:521:52 E272 -> f7a750966 (Pompage D-ACAL-178)
- calepinage/tests/test_api_raccordement.py:115:53 F821 undefined name 'libelle' -> 41acb18ca (T4-X9-002; blame de la ligne) ; d8320399b touche aussi le fichier

## frontend-static (etape tests node:test ; 3 "not ok", AUCUN autre)
- not ok 454 budget.test.mjs:158 CAL224 : VariantesCompare doit etre lazy dans atelier/onglets.js -> affb96dfd (lane poids, fusion D-ACAL-177) [connu]
- not ok 3678 DevisGeneratorOffgrid.test.mjs:30 [connu] ; not ok 3685 :73 [connu] -- aucun commit de la branche sur ce test (git log vide)

## frontend-vitest-shard (1) : PanneauVersions.test.jsx > ACAL23 restauration confirmee
- Unable to find [data-testid="cal-versions-restaurer-2"]. Aucun commit de branche sur ce test ni sur PanneauVersions.jsx ; suspect : affb96dfd (onglets.js fusionne) -- hypothese non verifiee
## frontend-vitest-shard (2) : electrique/VerdictElectrique.test.jsx > T4-U4-007 « Regler » ouvre « Verdict »
- Unable to find [data-testid="calx249-panneau"]. Aucun commit de branche sur le test ; suspect : affb96dfd ou lane electrique -- hypothese non verifiee
## frontend-vitest-shard (3) : atelier/Rail.test.jsx > Lot 11 « fait » qui garde des points a regler
- Unable to find text "1 à régler". Rail.test.jsx touche par b48684c05 (lane electrique 1/5) -> probable regression de cette lane (test neuf du lot)

## Instable / etranger ?
Aucun echec etranger a la branche. Les shards (1) et (2) : 1 seul test chacun, testid de panneau introuvable (meme motif) -> pas de preuve d'instabilite, a rejouer localement.

## Suite (jobs en echec ajoutes : backend-tests-shard (1) 145120141558, stage-names 145119810703)
### backend-tests-shard (1) : 6915 tests, 1 ERROR (+1 expected failure), rien d'autre
- ERROR apps.calepinage.tests.test_api_raccordement.RaisonCourteDuVerdictTest.test_le_courant_dit_quelle_grandeur_est_comparee -> NameError: name 'libelle' is not defined (test_api_raccordement.py:115). Meme cause que le F821 de flake8 ; commit d8320399b (lane electrique 4/5) touche le fichier, 41acb18ca introduit la ligne.
### stage-names (garde ci_guards, 3 gardes en echec sur 196)
- codemap_fingerprint --check : "docs/CODEMAP.md is stale: the structure fingerprint changed but the map was not refreshed." expected 55cb2667... stored c5a42612... Commande : regenerer docs/CODEMAP.md puis `python scripts/codemap_fingerprint.py --write`. Cause : structure de la branche changee (non attribue a un commit unique).
- check_forme_code.py --base origin/main : 3 C20 FICHIER_MUR (budget 0, aucune tache cochee ne cite le chemin) : apps/web/tests/estimatorRuntimePro10Pro11.test.ts +10 lignes (12930ed2e PROD-B1a) ; backend/.../calepinage/services/chaines.py +7 (916e5dec9, 0621fd266, 1feff8a5a) ; frontend/src/pages/ventes/DevisGenerator.jsx +1 (1960fcc1e).
- check_onglets_calepinage_testes.py : "ECHEC : aucune entree lue dans atelier/onglets.js. Soit le registre a change de forme..." Le chemin reel est frontend/src/features/calepinage/atelier/onglets.js ; aucun commit de branche sur ce fichier ni sur le script (git log vide) -> la garde lit une forme que le registre n'a plus (suspect : b40b77953 « panneauxAtelier toujours lazy », ou fusion affb96dfd ; non verifie).
- Autres gardes (check_stages, check_ownership, check_acceptation, check_api_shapes) : OK.
