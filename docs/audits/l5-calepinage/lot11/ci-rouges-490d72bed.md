# CI rouge sur 490d72bed (PR 1597) — erreur exacte -> plus petite correction

Source : journaux des jobs du run 47443752391 (API actions/jobs/<id>/logs ; `gh run view --log-failed` refuse tant que le run tourne). Verdicts TEST/PRODUIT = lecture des traces, NON rejoués en local (aucun test lancé).
Etat : rouges = backend-lint (agrégat), backend-lint-fast, backend-tests-shard 0,1,2,3,5,6,7, bandit, semgrep, stage-names, web-build-test. Verts : shard 4, vitest 1-4, frontend-*, openapi, rls, e2e, fuzz 0-7. api-fuzz/e2e/shard 4 verts.

## backend-lint : agrégat, rouge parce que backend-lint-fast est rouge. Rien d'autre.
## backend-lint-fast
Flake8 VERT. Seule garde en échec : `python scripts/check_money_monodevise.py --check` -> « docs/currency-audit.md a dérivé de la source » (82 modèles argent, 77 sans devise). Correction : `python scripts/check_money_monodevise.py --write`, commiter docs/currency-audit.md. Cause probable : `ventes.models` modifié (+5 lignes, bascule 15) ; non vérifié lequel.

## bandit / semgrep (même cause)
`backend/django_core/apps/ventes/migrations/0165_regles_calcul_niveau_15.py` lignes 34-35, 39 (bandit B608 Medium, 39:16), 49 (B608, 49:24), 54 : SQL construit par f-string avec `TABLE_MONTES` (CREATE TABLE IF NOT EXISTS / SELECT devis_id ... / DROP TABLE). semgrep `semgrep.no-formatted-raw-sql` : 3 constats bloquants (l.34-35, 49, 54). bandit : 120 Medium au total, échec sur ce fichier.
Commits : ce53ab923 / ad83d8969 (bascule 15, migration 0165).
Correction minimale : constante littérale sans f-string (la table est une constante : écrire les trois requêtes en chaînes complètes littérales) ; sinon `# nosec B608` + `# nosemgrep: semgrep.no-formatted-raw-sql` avec la raison (nom de table constant).

## stage-names (5 gardes en échec, sous-étape = ci_guards)
1. `codemap_fingerprint.py --check` : CODEMAP périmée (attendu 78c2c41a…, stocké 6d7339c5…). -> `python scripts/codemap_fingerprint.py --write` après régénération de docs/CODEMAP.md.
2. `check_forme_code.py --base origin/main` : [FICHIER_MUR] calepinage/services/electrique.py (3931 lignes) : +2 lignes logiques nettes > budget 0 (aucune tâche cochée ne cite ce chemin). Cause : l'import + `@au_niveau_du_devis` ajoutés (commit 43f420ec1, ACAL921 point C). -> citer le chemin exact sur une tâche cochée, ou sortir le décorateur ailleurs.
3. `check_tests_source_regex.py` : themeAtelier.test.mjs (frontend/src/features/calepinage/) lit un source de prod par motif (ATST53), hors allowlist. Commit 60a36ba90 (ACAL1977, jeton --cal-carte-fond). -> écrire un test qui exécute, ou allowlister avec date AAAA-MM-JJ + id tâche.
4. `test_check_tests_source_regex ...test_main_sur_le_vrai_depot_est_vert` : `1 != 0`, simple conséquence du 3.
5. `check_test_placement.py` : apps/web/src/scripts/roofPro11/statutPanVide.test.ts, fichier de test neuf sans « Nouveau fichier car : » (commit f34a3aef8, ACAL1966). -> ajouter la mention sur la tâche cochée ou ranger le test dans motifPanVide.test.ts.
Pas d'échec check_acceptation ni ownership dans le journal (non listés).

## web-build-test
`apps/web/src/scripts/roofPro11/statutPanVide.test.ts:13` « pan 3 × 1,5 m, retrait 0,8 m : la pastille dit « aucun anneau posable » » : attendu contenir 'aucun anneau posable', reçu « Aucun module : le retrait de rive (0,80 m de chaque côté) ne laisse que 0,00 m sur 1,50 m de large. Élargissez le tracé. ». Le produit (f34a3aef8, statutPanVide.ts cite la cause mesurée) a changé, le test non : TEST obsolète. -> mettre l'attendu à « Aucun module : le retrait de rive ». 1 seul test rouge.

## backend-tests-shard (0)
Pas d'échec d'assertion nommé : le runner parallèle meurt (`multiprocessing.pool.MaybeEncodingError`) car un sous-test a levé « Budget de requêtes dépassé : 27 requêtes exécutées, plafond 25 » (une autre variante : 16 pour 15) ; l'exception n'est pas sérialisable. Le test fautif n'est pas identifiable dans le journal (la trace commence par SELECT authentication_customuser). Les journaux voisins sont CRM/adsengine/Calepinage (N+1 `CustomUser.company`, `Calepinage.client/devis/responsable`). A faire : rejouer le shard 0 en local pour nommer le test. Non résolu.

## Shards backend par CAUSE (échecs nommés)
### A. Bascule 15 : goldens de conception (TEST : à regénérer) — shard 6, ~50 tests
test_conception_lead.py `FigeageDevisAutoTests._figer` (l.856), `MoteurUniqueTests._parite` (l.1251/1262), `PariteStockeeTests._parite_stockee` (l.2538) ; 21 goldens apps/ventes/tests/golden/conception/*.json (agr_pompe_*, ci_*, journal_*, res_*).
Champs qui diffèrent, par le journal (la sortie ne liste que des chemins, jamais d'écart chiffré) :
- tous les goldens : `$.champs_devis.regles_calcul : 14 -> 15` seul (28 cas res_*, journal_*).
- ci_* (commercial, deux_options, fiches_completes, industriel, taille_souhaitee) : en plus `$.etude_params.etude_ci.hypotheses` (liste inclinaison_deg/azimut_deg/source_production PVGIS/estimation) et `$.blocs.etude_ci.hypotheses` côté stocké ; la valeur de l'hypothèse est coupée dans le journal.
- agr_pompe_courbe / agr_pompe_existante : `$.etude_params.production.plan_irradiation (ajoutée)` ; `$.blocs.production.plan_irradiation (ajoutée)` côté stocké.
Aucun chemin de production kWh / économie / prix n'apparaît dans les diffs des goldens ; MAIS l'ordre de grandeur en % n'est pas dans les journaux (non mesuré ; pour le mesurer il faut rejouer en local). Verdict : changement attendu du niveau 15 ; TEST/golden à régénérer, sauf `plan_irradiation` ajouté à vérifier avec le fondateur.
### B. Bascule 15 : « plan par défaut refusé » (PRODUIT ou fixtures) — shard 6, 22 tests
`Tuples differ: ('complet', {'production_plan_par_defaut': 'plan par défaut refusé : Choisissez le mode météo : année type ou plusieurs années.'}) != ('complet', {})` (test_conception_lead.py:1318 et _parite:1251) ; test_suppositions_* : `plan_par_defaut_non_simule: 'calepinage'` en plus. Au niveau 15 le moteur exige un mode météo, les fixtures n'en posent pas. Le test attend `{}` : décider PRODUIT (refus voulu ? alors fixtures + goldens) ou défaut manquant.
### C. Crash `TypeError: 'NoneType' object is not iterable` (PRODUIT, régression probable) — shard 2 (6 tests amot62 `DesignationGardeLesDeuxOptionsTests`) et shard 6 (3 tests `RelanceEnTacheTests`/`BrouillonsSuiventLaConceptionTests`)
Pile : moteur.py:_calculer -> pose_reelle -> pose_pour_moteur.py:79 -> layout.py enveloppe -> simulation.py:797 `construire_contexte` -> consommation.py:1388 `document_avec_conso_de_la_conception` : `dict(conso, courbe24=courbe24, ..., saisons={'mois': facteurs})` où `facteurs` est None. Un devis neuf au 15 plante au lieu de refuser. A corriger dans consommation.py (garde None) ; pas le test.
### D. Devis ENVOYE qui change (à examiner : règle « devis envoyé inchangé »)
- shard 1 `test_l_choix_avec_sld` (3 tests « envoyé le 1er décembre garde son schéma / ancien dessin octet pour octet ») : obtient « Compteur SRM » au lieu de « Compteur ONEE » ; SVG viewBox 872x624 vs 1040x516. Le test fabrique un Devis sans niveau : `regles_au_moins(devis, niveau)` est vrai car le défaut du modèle est maintenant 15 (`_ouvert_aux_nouveaux_rendus`, regles_calcul.py:~232). Probablement TEST (fixture à poser à 14) ; un vrai devis envoyé le 1/12 a 14 par la migration 0165 — à confirmer en base.
- shard 5 `test_quote_engine_amot14_cle_pdf_options.EmpreintePhrasesProfilTests.test_envoye_avant_la_coupure_donnees_et_fichier_intacts` : `'phrases_profil_ouvertes' unexpectedly found` : même mécanisme (fixture au défaut 15).
- shard 6 `ChainesInegalesDuDevisTest` (test_pv41_conception_electrique.py:525 et :86) « envoyé avant la coupure garde le calcul d'avant » : chaînes 12 vs 7, vmp_froid 543.7 vs 317.1 : même mécanisme probable. `PeremptionParUnReglageSocieteTest.test_l_empreinte_d_un_dossier_fixe_est_inchangee` : empreinte différente (64330216… vs 394cdd83…) : idem à vérifier.
- shard 2 `test_split_devis_public.test_digests_identiques` : digests data_standard / data_confiance changent (même cause probable).
Dans tous : à vérifier qu'un Devis réel envoyé en base garde 14 ; sinon PRODUIT.
### E. Face / azimut (ACAL921 point C, `face_saisie_du_devis`, `lecture_de_face`, `au_niveau_du_devis`) — shard 1 (5 tests `test_acal_compte_surfaces_pose_partout`), shard 2 (`test_acal_pans_du_document.test_site_mixte_somme` 90.0 != 180.0), shard 6 (`BalayageAppelsPvgisTest.test_optimum_grille_et_forme_du_contrat` 150.0 != 180.0 ; `PoseReelleTests` deux tests : `pose_du_calepinage` appelé alors qu'il ne devrait pas l'être ; `..._niveau_15` 0.7125 vs 0.7268)
Azimuts lus 90 au lieu de 180 (ou 180 au lieu de 270 pour le niveau 14). Les tests créés par le lot 12 supposent un niveau explicite ; la doublure prend 15. Le niveau 14 doit lire 270 (`test_niveau_14_lecture_d_avant_inchangee` : 180.0 != 270.0) : si le test pose bien 14, c'est PRODUIT. Non tranché sans rejouer.
### F. Tests ajoutés lot 12 (TEST)
- GrandeurUnique / ACAL982 (shard 7 `test_acal_verdict_unique`, 2 tests + `test_golden_trois_projets.ExemplesDeBibliothequeTest.test_se_simulent`) : `KeyError: (20.0, -90.0)` à test_golden_trois_projets.py:91 `_transport` : la table de séries ne contient pas l'angle est/ouest à 20°/-90 (les fichiers ajoutés sont *_est_15 / *_ouest_15). Fixture manquante : TEST. `GoldenTroisProjetsTest` (l.208) : liste d'écarts « champ_sol_sud … cascade » à regénérer.
- GardeAnneeMoyenne (shard 2) `test_politique_pertes_pvgis.test_aucun_litteral_de_perte_en_dur` : « test_acal_annee_moyenne.py:739: 'kwh_apres': avant - ecrete, 'perte_kwh': ecrete, 'perte_pct': 0.757, » : littéral de perte en dur dans le test ajouté (64f5ebe29). TEST : calculer la valeur.
- shard 7 `test_services_surface.test_la_surface_publique_est_exacte` : `([], ['face_saisie_du_devis','lecture_de_face']) != ([], [])` : exports ajoutés à ventes/services.py sans mise à jour de la liste attendue. TEST.
- shard 3 `test_acal_ecart_devis.test_figure_non_imprimee_jamais_dite_imprimee` : `False != True : ({'production_source': 'calepinage'}, {'regles_calcul': 1})`. Non analysé plus loin.
- shard 5 `test_calx5_simulation.SimulationAutomatiqueTest` (9 : « Expected 'delay' to have been called once. Called 0 times », `0 != 1`, 2 ERROR) : la simulation auto n'est plus déclenchée. Commit probable 0ae9cddb9 (pompage sans onduleur) et/ou tasks.py time-limit. PRODUIT à vérifier (le déclenchement manque), non tranché.
- shard 5 `test_devis_auto.test_conception_a_jour_aucun_noyau_appele` : `491 not less than 450` (l.836) : compteur dépassé (taille ou requêtes, non lu).
- shard 2 `test_acal_ombrage_etude_devis...balayage_du_stockage_ombre_au_niveau_5` (niveau 4 et 5) : `TypeError '>' NoneType/float` l.263, `perte` est None : non tranché.

## Non couvert
Shards 1 et 2 lus par résumé ; shard 0 non nommé ; aucun rejeu local ; écarts en % des goldens non disponibles (journaux sans valeurs) ; check_acceptation / ownership absents du journal stage-names.
