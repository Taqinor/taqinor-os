# ci-compteur — reprise (B1, alerte, relecture)

Branche cloud/ci-compteur, partie de 43e777578c. Aucune migration. Aucun golden, liste d'exceptions ni contract_samples touché.
Base de test : RAPIDE (settings_rapide, --keepdb), base test_erp_cpt2 (aucune base partagée).
Env : `. scratchpad/env.sh && export DB_NAME=erp_cpt2 PYTHONPATH=scratchpad/rapide DJANGO_SETTINGS_MODULE=settings_rapide`, puis `cd backend/django_core`.

## B1 — une seule définition (QJR200) — ARRÊTÉ : UN GOLDEN BOUGE, CODE NON COMMITÉ
- Approche : `moteur_ci/composition.py` doit rester pur (garde AST `test_ciq115...GardeAstTests.test_module_pur` : aucun `apps.*`).
  Un premier essai (déplacer `_panier_sert_huawei` vers `solar_classification` et l'importer) cassait cette garde : abandonné, fichiers revenus.
  Retenu : `sans_smart_meter_huawei_orphelin(..., *, est_smart_meter, panier_sert_huawei)` reçoit LES prédicats du noyau
  (`utils.options._is_smart_meter` = `solar_classification.is_smart_meter`, `utils.options._panier_sert_huawei`), injectés par
  `domain/etude_ci_batterie._dimensionner`. Supprimés : `est_smart_meter_huawei`, `panier_sert_huawei`, `_texte_huawei` (seconde définition).
  Seuls les adaptateurs de texte restent dans composition.py ; ils lisent ce que le devis écrira : classement = désignation client
  (`nom_client`) + nom de l'article ; marque = désignation + marque + nom (comme `texte_classement` / `texte_marque`) ; panier = lignes
  qui iront au devis (article tarifé, hors « à chiffrer après visite »).
- Test retourné (correction demandée par l'orchestrateur) : `test_compteur_sans_marque_huawei_reste_compose` remplacé par
  `test_compteur_sans_marque_ou_d_une_autre_marque_n_est_plus_compose` (sous-tests : compteur sans marque, compteur d'une autre marque ;
  composé avant, absent après, alerte présente, et `retirer_accessoires_huawei` du noyau le retire aussi sur les mêmes textes).
  Ajout base : `test_smart_meter_sans_marque_ou_deye_apercu_egal_devis` (aperçu = devis pour AVEC et SANS, coût = somme des lignes).
- Rouge (ancien code de production 43e777 + nouveaux tests, dans une copie) : `Ran 36 tests in 12.289s FAILED (failures=4)` (les 4 sous-tests ci-dessus).
- Vert (code B1) : test_ciq302 `Ran 36 tests in 12.290s OK` ; test_ciq115 `Ran 44 tests in 0.100s OK` ; test_ciq107 `Ran 15 tests in 0.301s OK` ;
  test_qjr200_panier_accessoires_noyau `Ran 8 tests in 0.480s OK` ; flake8 + py_compile propres ; lint-imports `Contracts: 22 kept, 0 broken.`
- Mutants (TestDCiq29ReglePure, 6 tests, tous vus rouges) : M1 sans le `return` panier Huawei → failures=2 ; M2 `_panier_sert_huawei`
  `return False`→`continue` → failures=1 ; M3 adaptateur marque = marque de l'article seule → failures=1 ; M4 ancienne règle étroite
  (compteur « Huawei » seulement) → failures=2.
- Totaux avant/après (base origin/dev-lot25 vs branche, 9 cas : compteur Huawei / sans marque / autre marque × deux / sans / avec) :
  total TTC, scénario, totaux par option (sans_batterie, avec_batterie) IDENTIQUES dans les 9 cas. Ne changent, dans les 3 cas « deux » :
  l'aperçu AVEC (Smart Meter retiré), son coût, et la variante de la ligne Smart Meter au devis ('' → 'sans').
- ARRÊT : `test_conception_lead` sur le code B1 : `Ran 214 tests in 526.394s FAILED (failures=3)`, tous sur le golden
  `apps/ventes/tests/golden/conception/ci_commercial_deux_options.json`, clé `$.lignes[14].variante : '' -> 'sans'`
  (FigeageDevisAutoTests.test_commercial_deux_options_batterie, MoteurUniqueTests.test_parite_ci_commercial_deux_options,
  PariteDevisDepuisConceptionTests.test_parite_depuis_conception_ci_commercial_deux_options).
  Lecture (lue dans le golden) : option SANS = onduleur réseau Huawei (variante 'sans') ; option AVEC = onduleur hybride d'une autre
  marque (variante 'avec') ; ligne 14 = « Smart Meter » sans marque, commune (''). L'ancienne règle étroite (« Huawei » dans le texte du
  compteur) ne la voyait pas ; la règle unique QJR200 la voit orpheline dans AVEC et la réserve à SANS. Totaux par option identiques
  avant/après (mesuré, ci-dessus), ce qui est cohérent avec un retrait déjà fait par le noyau au calcul (non vérifié ligne à ligne
  sur ce golden). Golden NON touché.
  Code B1 laissé NON COMMITÉ dans le worktree (3 fichiers : moteur_ci/composition.py, domain/etude_ci_batterie.py,
  tests/test_ciq302_option_servie_ci.py) ; copie du diff : scratchpad/cpt2-b1.patch.
  Décision attendue : régénérer le golden `ci_commercial_deux_options` (une clé) ou exclure ce panier de la règle.
  Le diff B1 a été recalé sur le commit du point 2 (scratchpad/cpt2-b1-sur-p2.patch) puis ré-appliqué NON COMMITÉ. Vérifié dans cet
  état : test_ciq302 + test_ciq115 + test_qjr200 `Ran 88 tests in 10.913s OK`, flake8 propre, lint-imports `22 kept, 0 broken`.

## Point 2 — code interne retiré de l'alerte — FAIT, commit 6dae082b22, poussé (43e777578c..6dae082b22)
- `moteur_ci/composition.py` : le message de COMPTAGE_HUAWEI_NON_COMPOSE ne contient plus « (D-CIQ-29) ».
- Test : `test_panier_deye_perd_le_smart_meter_huawei_et_ses_alertes` + `assertNotRegex(message, r'\b(D-)?[A-Z]{2,}-?\d+')`.
- Rouge (code non corrigé) : `Ran 35 tests in 6.251s FAILED (failures=1)` (« Regex matched: 'D-CIQ-29' »). Vert : `Ran 35 tests in 5.766s OK`.
- Mutant : un autre code interne remis dans le texte (« (QJR200) ») → TestDCiq29ReglePure `Ran 6 tests FAILED (failures=1)`.
- flake8 + py_compile propres. Aucun golden ne contient ce message (grep des goldens : rien).
- Rejeu sur l'état commité (avant ré-application de B1) : test_conception_lead + test_ciq302_option_servie_ci +
  test_qjr200_panier_accessoires_noyau → `Ran 257 tests in 563.535s OK`.

## Point 3 — autres points de la relecture
- Aucun autre point BLOQUANT dans la relecture (seul B1). Facultatifs (jumeau dongle wifi, option « sans », lecture panier mixte) :
  non triviaux, non traités ; la lecture du panier mixte est couverte par le code B1 non commité.

## Gardes
- lint-imports : `Contracts: 22 kept, 0 broken.` (commité et état B1).
- test_imports_croises_ventes : `Ran 5 tests in 3.071s FAILED (failures=1)`, 26 fichiers pour un plafond de 25. Même échec sur
  origin/dev-lot25 (`Ran 5 tests in 3.060s FAILED (failures=1)`) : antérieur, aucun import `apps.calepinage` ajouté par cette lane.

## Non vérifié
- Suites complètes (CI) ; base migrée (seule la base RAPIDE a servi) ; front non concerné.
- test_split_devis_solar : 4 échecs vus pendant l'essai abandonné (fichiers revenus depuis), non rejoué sur l'état final ni sur la base.
