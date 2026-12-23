# CI run 50914814992 (PR #1719, tete 177b4ce070) - echecs par job

## stage-names (4 gardes en ECHEC, ci_guards code 1)
1. Check CODEMAP structural fingerprint (`python scripts/codemap_fingerprint.py --check`): docs/CODEMAP.md is stale; expected f121ccb1...bad3, stored 6e856fcd...5385. Remede: `python scripts/codemap_fingerprint.py --write`.
2. Check for new source-regex tests (QJR239) (`scripts/check_tests_source_regex.py`): `frontend/src/pages/installations/views/KanbanView.vx192.test.jsx - NOUVEAU test qui lit un source de production et l'asserte par motif (ATST53)`.
3. Test the source-regex checker itself (QJR239): meme cause; `FAIL: test_main_sur_le_vrai_depot_est_vert (scripts.tests.test_check_tests_source_regex.CheckTestsSourceRegexTests)` AssertionError: 1 != 0.
4. Check placement des tests (AMET84) (`check_test_placement.py --base origin/main`): `frontend/e2e/installations-a11y.spec.js : fichier de test neuf sans « Nouveau fichier car : »`.
(Les « ECHEC : 1 bloc(s) de code COPIE » du log sont des sorties attendues de tests unitaires du garde duplicats, pas des echecs.)

## backend-lint-fast
Un seul constat: `backend/django_core/apps/installations/serializers.py:577:121: E501 line too long (126 > 120 characters)` (flake8 backend --max-line-length=120). backend-lint = agregat de ce job.

## frontend-vitest-shard (1)
1 test (287/288 fichiers OK): `src/features/installations/InterventionFieldExecution.materiel.test.jsx:199` > SurLeToit - telephone « Sur le toit » (ACHT1350) > « cinq étapes dans l'ordre ; un seul bouton or ». toHaveTextContent attendu `148 / à renseigner`, recu `Numéros de série148 / 21652 aujourd'hui Scanner` (data-compteur="series").
(Bruit non fatal: `getLeadPhotoToit is not a function` dans TraceToitClient, logs; non designe comme echec.)

## backend-tests-shard (0): 2 ERROR (7275 tests)
- test_requetes_du_total_independantes_du_nombre_d_arrets (apps.installations.tests_journee_terrain.JourneeTerrainTests)
- test_total_des_series_attendues_par_arret_comme_l_endpoint (idem)
Meme cause: psycopg2 NotNullViolation `null value in column "prix_vente" of relation "stock_produit"`, via `_nomenclature` (tests_journee_terrain.py:198, appelee ligne 233) qui cree un Produit sans prix_vente (test ACHT1414).

## backend-tests-shard (3): 1 ERROR (7196 tests)
- test_le_routage_trace_sa_source (apps.ged.tests.test_adoc_garde_visibilite.GardePrixVenteDocumentsRoutes), test_adoc_garde_visibilite.py:349: UniqueViolation `ged_routage_co_source_unique` Key (company_id, source)=(526, ventes_facture) already exists (RoutageDocumentaire.objects.create double).

## backend-tests-shard (5): 1 FAIL (6991 tests)
- test_meme_verdict_que_par_devis_et_requetes_constantes (apps.installations.tests_prochaine_action.AcompteEnLotTests), tests_prochaine_action.py:438 `assertEqual(n_trois, n_un)`: AssertionError: 10 != 9 (requetes SQL: 3 devis = 10, 1 devis = 9).

## backend-tests-shard (6): 2 FAIL (7686 tests)
- test_budget_de_la_liste_identique_a_deux_tailles (apps.installations.test_regime.ChantiersListeBlocsDetailTests), test_regime.py:417 assertEqual(petit, grand): AssertionError: 37 != 72.
- test_liste_pente_nulle_chantiers_complets_5_et_25 (idem): AssertionError: 140 not less than or equal to 1 : (59, 199).
Cause commune probable (shards 5 et 6): nombre de requetes de la liste/prochaine action des chantiers dependant de la taille (N+1) dans apps/installations. (Inference, non verifiee dans le code.)

## e2e-shard (2): 1 echec / 5 passes
- frontend/e2e/installations-a11y.spec.js:25 `A11Y-INSTALL-1: /chantiers sans violation sérieuse ou critique`, ligne 27 `await expect(page.getByRole('main').first()).toBeVisible()`: element(s) not found, timeout 15000ms apres `page.goto('/chantiers')` (15.9 s). Le bruit « Potential n+1 query detected on Installation.company » apparait dans les logs Django du meme shard.
