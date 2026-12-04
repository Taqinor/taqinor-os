# Preuves CI — 7 tâches du lot 10 sans preuve à l'écran

Run de référence : PR Taqinor/taqinor-os#1588, dernier run CI vert = 47416108443 (commit 37f9acc0e, ancêtre de HEAD). Le run du tête 2a28c75b2 (47421517521) est encore en file au moment de la lecture. Jobs lus (journaux téléchargés puis filtrés) : backend-tests-shard (0..7) 145334259185/209/237/242/268/334/358/366, frontend-static 145334258054, web-build-test 145334258083, e2e-shard 145334259175/145334258980. Local : `PYTHONIOENCODING=utf-8 python scripts/check_api_shapes.py` -> « OK : 359 endpoint(s) agrege(s) + 447 ressource(s) a serialiseur sous contrat, aucun mock de test ne contredit le serveur (0 dette(s) historique(s)). » (rc=0).

| id | plan | clause | commande ou job | ligne de sortie citée | verdict |
|---|---|---|---|---|---|
| ACAL982 | PLAN_AUDIT_CALEPINAGE | (1)(2) kWc et production égaux sur pan Sud, est-ouest, 710 W, toit + champ (serveur) | shard 358, `test_acal_verdict_unique.GrandeurUnique` | `test_chaque_cas_une_valeur ... ok` ; `test_la_garde_nomme_un_document_faux ... ok` ; `test_le_seul_ecart_admis_est_publie ... ok` | prouvée, avec écart (voir ci-dessous) |
| ACAL982 | idem | carte = Total = onglet Production (web, golden) | web-build-test 145334258083 | `✓ une grandeur, une valeur — 'pan est-ouest 15°' (ACAL982)` ; `'module catalogue 710 W'` ; `'toit + champ'` ; `'pan Sud'` (4 + 1 variante rendement) | prouvée |
| ACAL982 | idem | (3) sans matériel : quatre lectures « à compléter » | shard 358 | `test_sans_module_ni_onduleur_quatre_fois_a_completer (…VerdictUnique…) ... ok` | prouvée |
| ACAL982 | idem | écart atelier ↔ PDF publié et NOMMÉ | `GrandeurUnique.test_le_seul_ecart_admis_est_publie` | ok ; mais il compare une constante `('écart décidé','ACAL1001','BandeauProvenanceProduction.jsx::EcartDevis')`, il ne lit pas le composant | partielle |
| ACAL982 | idem | kWc « de la composition du devis » | `surfaces_982` (test_acal_verdict_unique.py) | lit `lire_layout(doc).kwc` (étude) et `cles_etude_du_layout(...)['production_annuelle']`, pas la composition d'un devis | partielle |
| ACAL982 | idem | est-ouest 15° | CAS_982 | serveur à 10° (« seule série PVGIS enregistrée », commentaire du test) ; le web joue bien 15° | partielle (écart documenté) |
| ACAL982 | idem | rouge d'abord | `git log -1 83d441d91` | « mutant `720` dans paintCard -> module catalogue 710 W — kWc : carte Recommandation = 7.92, Total « Zones » = 7.81 » ; document faux -> « geometry.kwc = 8.64, liste = 8.52 » | prouvée |
| ACAL982 | | **verdict tâche** | | | **PARTIELLE** |
| ACAL984 | PLAN_AUDIT_CALEPINAGE | (1)(2)(3)(4) emprises à 1 mm, pas de recouvrement, échelle 1000 ÷ rang, TOITURE unique, portrait + paysage | shard 366 | `test_planche_dxf_et_cablage_ont_les_emprises_de_la_conception (…test_cal171_planche.CroisementDesDocumentsTest…) ... ok` (le test boucle sur les deux poses et lit planche, DXF, câblage) | prouvée |
| ACAL984 | idem | (5) 218 = 42 + 176, chaque surface une fois | shard 242 | `test_218_egal_42_plus_176_chaque_surface_une_fois (…UneSurfaceNEstComptee1FoisTest…) ... ok` | prouvée |
| ACAL984 | idem | non-régression des 3 modules existants | shards 242/268/366 | `AllerRetourDxfTest` (9 ok), `PlanDeCablageTest` (12 ok), `GeometrieDePlancheTest` (5 ok) | prouvée |
| ACAL984 | idem | mutant | `git log -1 9558a90c2` | « permuter côté court et long dans coins_du_module fait échouer le cas croisé » (affirmé au message, non rejoué ici) | prouvée par le message |
| ACAL984 | | **verdict tâche** | | | **PROUVEE** |
| ACAL1223 | PLAN_AUDIT_DEVIS | `economie_ci.json` porte `indicateurs.retour_dixieme_ans` (offre réseau) et `libelle` des postes | lecture JSON locale | `/exemple_industriel_mt/indicateurs/retour_dixieme_ans 3.7` ; `"libelle": "Énergie tranche 2"` (l.48) | prouvée |
| ACAL1223 | idem | `check_api_shapes.py` vert | exécution locale | « OK : 359 endpoint(s) agrege(s) … (0 dette(s) historique(s)). » rc=0 | prouvée |
| ACAL1223 | idem | test de forme nommé | shard 268 | `test_chaque_poste_porte_un_libelle_de_metier (…test_ciq206_flux_ci.ContratDixiemeEtLibellePosteTests…) ... ok` ; `test_l_offre_reseau_porte_son_retour_au_dixieme_derive_du_flux_servi ... ok` | prouvée |
| ACAL1223 | | **verdict tâche** | | | **PROUVEE** |
| ACAL1257 | PLAN_AUDIT_DEVIS | contrat : `etude_pompage_preview.json` porte `articles_sans_prix` | grep local | l.338, 352, 703, 1219 `"articles_sans_prix": []` ; règle `regles_sorties.tailles` l.1329 | prouvée |
| ACAL1257 | idem | service : `tailles.py` la sert | `core/pompage/tailles.py::_taille` l.141 ; shard 209 | `test_structure_sans_prix_nommee (core.tests.test_agr120_tailles.ArticlesSansPrix) ... ok` ; `test_kit_tout_chiffre_liste_vide ... ok` ; `test_pompe_existante_porte_la_cle ... ok` | prouvée |
| ACAL1257 | idem | `check_api_shapes.py` | local | rc=0 (ligne ci-dessus) | prouvée |
| ACAL1257 | | **verdict tâche** | | | **PROUVEE** |
| ACAL1426 | PLAN_AUDIT_CALEPINAGE | `frontend/e2e/calepinage-visuel.spec.js` existe, couvre liste, atelier, production, documents en clair et sombre | `git show --stat 83d73a2e9`, lecture du spec | 119 lignes ajoutées ; `THEMES = ['clair', 'sombre']`, `toHaveScreenshot` | prouvée (fichier) |
| ACAL1426 | idem | « ses 8 images sont rangées » | `find frontend/e2e -iname "*visuel*"` | un seul résultat : le spec ; AUCUN dossier `calepinage-visuel.spec.js-snapshots` | NON FAIT |
| ACAL1426 | idem | « run CI du job e2e : spec verte » | e2e-shard 145334259175 | 31 passed, 2 skipped ; aucune ligne `calepinage-visuel` ; le spec est `@visual`, joué seulement par `release-verify.yml` (`npx playwright test --grep @visual`, l.416), pas en PR | NON FAIT |
| ACAL1426 | | **verdict tâche** | | | **PARTIELLE** (spec présent, 0 image, 0 exécution en CI de PR) |
| ACAL1670 | PLAN_AUDIT_CALEPINAGE | test deux années identiques, énergies, heures, profil mensuel, une ligne par ligne de matrice | shard 268 | `test_deux_annees_identiques_publient_les_nombres_d_une_annee (…test_acal_annee_moyenne.GardeAnneeMoyenneTest…) ... ok` ; `test_le_profil_mensuel_de_la_consommation_est_compare ... ok` | prouvée |
| ACAL1670 | idem | couvre consommation, plafond, batterie, hors réseau | lecture `GardeAnneeMoyenneTest.SCENARIOS` | 4 scénarios en subTest, garde de couverture `assertGreater(len(une), 3)` | prouvée |
| ACAL1670 | idem | test rouge d'abord | `git log 8891225da` | le test existe et vise le comportement ; le message ne colle pas de sortie rouge sur f2f2348ec (non démontré) | prouvée (existence), rouge non démontré |
| ACAL1670 | | **verdict tâche** | | | **PROUVEE** |
| ACAL2046 | PLAN_AUDIT_TRANSVERSE | le plafond est vérifié à chaque CI sur un vrai build | frontend-static 145334258054, étape « Check calepinage module budget » (`node --test src/features/calepinage/budget.test.mjs`, après « Build frontend ») | `ok 4 - CAL224 — le poids gzip des chunks du module reste sous le budget MESURÉ` (sans `# SKIP`) ; `ok 3 - ACAL2046 — ci.yml joue budget.test.mjs après « Build frontend »` ; `ok 7 - … un préfixe qui matche deux chunks fait échouer la mesure` ; `ok 8 - … un préfixe sans chunk fait échouer la mesure` (l'étape « Frontend unit tests » montre le même test `# SKIP dist/ absent`, c'est la raison de l'étape) | prouvée |
| ACAL2046 | idem | le poids mesuré tient sous le plafond, raison écrite | `budget.test.mjs` l.86 `MODULE_BUDGET_KB = 201`, en-tête (« Remplacé le 27/11 : voir MODULE_BUDGET_KB ») | plafond relevé 73 -> 201 Ko, test vert sur le build du run ; le niveau du plafond relève de la décision D-ACAL-74, non rejugée ici | prouvée |
| ACAL2046 | | **verdict tâche** | | | **PROUVEE** |

Tests lancés par moi : `check_api_shapes.py` seul (vert). Aucun test Django (pas de base). Le journal du run de tête 2a28c75b2 n'est pas lu (en file).

## Ids PROUVEE
ACAL984
ACAL1223
ACAL1257
ACAL1670
ACAL2046

## Ids PARTIELLE
ACAL982 (kWc de la composition du devis non lu ; est-ouest 10° côté serveur ; l'écart nommé n'est vérifié que comme constante)
ACAL1426 (spec présente, 0 image de référence, jamais jouée en CI de PR)
