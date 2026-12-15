# ci-compteur — reprise 2 (B1 commité, golden recapturé sur UNE clé, fusion pli-2)

Branche cloud/ci-compteur, worktree scratchpad/wt-ci-compteur. Aucune migration. Base de test : RAPIDE (settings_rapide, --keepdb),
bases test_erp_cpt3 et test_erp_cpt3b (clones rapides, aucune base partagée). Aucune liste d'exceptions ni contract_samples
modifié PAR CETTE LANE (la fusion de pli-2 apporte ses propres changements, voir point 5).

## Commits
- ea15001cb6 ACAL1231 (D-CIQ-29) : une seule définition du Smart Meter orphelin, celle du noyau QJR200 — poussé (6dae082b22..ea15001cb6).
- c69d67e53f fusion de origin/lot25/pli-2 (38715537ce) — sans conflit. Poussé (ea15001cb6..c69d67e53f).

## 1. Relecture du correctif B1 (git diff == scratchpad/cpt2-b1-verif.patch : `cmp` → IDENTIQUE)
- Une seule définition : `sans_smart_meter_huawei_orphelin(..., *, est_smart_meter, panier_sert_huawei)` reçoit
  `utils.options._is_smart_meter` et `utils.options._panier_sert_huawei` (injectés par `etude_ci_batterie._dimensionner`).
  `est_smart_meter_huawei`, `panier_sert_huawei`, `_texte_huawei` supprimés. Module `moteur_ci/composition.py` reste pur.
- Lecture panier Huawei = celle du noyau (`_panier_sert_huawei` : onduleurs du panier, le moindre non-Huawei → False ; aucun → False).
- Mono-option « avec » : la règle n'est appliquée que si `sans_compteur_orphelin=(choix == LES_DEUX)` (inchangé).
  Preuve : test existant `test_option_avec_seule_garde_son_compteur_total_inchange` (compteur Huawei) + AJOUT
  `test_option_avec_seule_garde_tout_smart_meter_total_inchange` (sous-tests compteur sans marque / Deye : compteur au devis,
  aperçu = panier du devis, `option_totaux` = somme, coût aperçu = somme). Et comparaison des totaux (point 3) : cas `*|avec`
  sans AUCUNE clé changée.

## 2. Golden — recapture d'UNE clé avec l'accord de l'orchestrateur
Mécanisme du dépôt : `UPDATE_GOLDEN=1` (test_conception_lead `_golden`), joué sur le SEUL test
`FigeageDevisAutoTests.test_commercial_deux_options_batterie` → `Ran 1 test in 1.666s OK`. Diff obtenu (une ligne -/+, rien d'autre) :
```
--- a/backend/django_core/apps/ventes/tests/golden/conception/ci_commercial_deux_options.json
+++ b/backend/django_core/apps/ventes/tests/golden/conception/ci_commercial_deux_options.json
@@ -6028,7 +6028,7 @@
    "taux_tva": "20.00",
    "tva_base_legale": "",
    "type_ligne": "produit",
-   "variante": ""
+   "variante": "sans"
   },
   {
    "designation": "Logger",
```
(ligne `"ordre": 14`, désignation « Smart Meter » = `$.lignes[14]`). `git diff --stat` : 1 file, 1 insertion, 1 deletion.
Aucun montant du golden ne bouge (seule cette ligne change). Les 3 tests qui étaient rouges, rejoués sans UPDATE_GOLDEN :
`python manage.py test …FigeageDevisAutoTests.test_commercial_deux_options_batterie …MoteurUniqueTests.test_parite_ci_commercial_deux_options
…PariteDevisDepuisConceptionTests.test_parite_depuis_conception_ci_commercial_deux_options --keepdb` → `Ran 3 tests in 5.393s OK` (RAPIDE).

## 3. Totaux avant (wt-base25 = origin/dev-lot25 2909ce1b8b, non modifié) / après (ea15001cb6), même jeu, même base RAPIDE
Script scratchpad/cpt3_py/cpt3_totaux.py (copie du script de la lane précédente), sorties cpt3_py/avant.json, apres.json,
comparaison cpt3_py/compare.out. Montants = données synthétiques des fixtures de test, aucun client.
```
Huawei|deux        identiques=True  total_ttc=183900.00->183900.00  sans=183900.00->183900.00  avec=611400.00->611400.00  cles_changees=['apercu_avec', 'apercu_avec_cout', 'devis_lignes']
   devis_lignes - [('Smart Meter', '1.00', '1800.00', '')] + [('Smart Meter', '1.00', '1800.00', 'sans')]
Huawei|sans        identiques=True  total_ttc=183900.00->183900.00  sans=183900.00->183900.00  avec=183900.00->183900.00  cles_changees=[]
Huawei|avec        identiques=True  total_ttc=613500.00->613500.00  sans=613500.00->613500.00  avec=613500.00->613500.00  cles_changees=[]
sans_marque|deux   identiques=True  total_ttc=183900.00->183900.00  sans=183900.00->183900.00  avec=611400.00->611400.00  cles_changees=['apercu_avec', 'apercu_avec_cout', 'devis_lignes']
   devis_lignes - [('Smart Meter', '1.00', '1800.00', '')] + [('Smart Meter', '1.00', '1800.00', 'sans')]
sans_marque|sans   identiques=True  total_ttc=183900.00->183900.00  sans=183900.00->183900.00  avec=183900.00->183900.00  cles_changees=[]
sans_marque|avec   identiques=True  total_ttc=613500.00->613500.00  sans=613500.00->613500.00  avec=613500.00->613500.00  cles_changees=[]
Deye|deux          identiques=True  total_ttc=183900.00->183900.00  sans=183900.00->183900.00  avec=611400.00->611400.00  cles_changees=['apercu_avec', 'apercu_avec_cout', 'devis_lignes']
   devis_lignes - [('Smart Meter', '1.00', '1800.00', '')] + [('Smart Meter', '1.00', '1800.00', 'sans')]
Deye|sans          identiques=True  total_ttc=183900.00->183900.00  sans=183900.00->183900.00  avec=183900.00->183900.00  cles_changees=[]
Deye|avec          identiques=True  total_ttc=613500.00->613500.00  sans=613500.00->613500.00  avec=613500.00->613500.00  cles_changees=[]
```
Total du devis, scénario et totaux TTC par option identiques dans les 9 cas. Changent seulement, dans les cas « deux » :
l'aperçu AVEC (compteur retiré), son coût, et la variante de la ligne compteur ('' → 'sans'). (Le cas Huawei|deux change aussi car
la base dev-lot25 n'a pas du tout D-CIQ-29.)

## 4. Commit + push : ea15001cb6, `6dae082b22..ea15001cb6  HEAD -> cloud/ci-compteur`.

## 5. Fusion origin/lot25/pli-2 (38715537ce)
- `git merge origin/lot25/pli-2` : AUCUN conflit (merge automatique), commit c69d67e53f. Base de fusion 2909ce1b8b.
- pli-2 n'apporte aucune migration (`git diff --name-only 2909ce1b8b HEAD -- '*/migrations/*'` vide). Elle apporte ses propres
  changements à `calepinage/contract_samples/roof_layout_v2.schema.json` et `frontend/src/api/calepinageApi.golden.json` : ce sont
  ceux de pli-2, pas de cette lane. `git diff --stat origin/lot25/pli-2 HEAD` = 4 fichiers seulement (etude_ci_batterie.py,
  composition.py, golden ci_commercial_deux_options (2 +-), test_ciq302).
- flake8 (backend/django_core ; setup.cfg n'a pas de section [flake8]) sur les 3 fichiers Python de la branche :
  seulement des E501 (ne comptent pas) ; `flake8 --extend-ignore=E501 …` → rc=0. py_compile OK.
- lint-imports : `Contracts: 22 kept, 0 broken.`
- Tests après fusion (RAPIDE) :
  - apps.ventes.tests.test_ciq302_option_servie_ci : `Ran 37 tests in 16.641s OK`
  - apps.ventes.tests.test_qjr200_panier_accessoires_noyau : `Ran 8 tests in 0.683s OK`
  - apps.ventes.tests.test_ciq115_composition_ci : `Ran 44 tests in 0.167s OK`
  - apps.ventes.tests.test_ciq107_profils_charge : `Ran 15 tests in 0.303s OK`
  - apps.calepinage.tests.test_imports_croises_ventes : `Ran 5 tests in 4.371s OK` (VERT après fusion ; il était rouge sur dev-lot25 seul,
    26 > 25, d'après la reprise précédente : pli-2 l'a manifestement remis au vert ; non rejoué sur pli-2 seul puisqu'il n'est pas rouge).
  - apps.ventes.tests.test_conception_lead (base test_erp_cpt3b) : `Ran 215 tests in 550.125s OK`

## 6. Mutants (copie `git archive HEAD` dans scratchpad/cpt3-mut, script cpt3_py/mutants.sh)
- M0 témoin : TestDCiq29ReglePure `Ran 6 tests in 0.033s OK`.
- MA seconde définition étroite remise (« huawei » exigé dans marque/texte du compteur) : `Ran 6 tests FAILED (failures=2)`
  (sous-tests compteur sans marque et compteur Deye).
- MB compteur sans marque ignoré : `Ran 6 tests FAILED (failures=1)` (sous-test « Smart Meter C&I »).
- MC garde `sans_compteur_orphelin` retirée (règle appliquée en mono-option) : TestDCiq29ApercuEgalDevisCree `Ran 5 tests FAILED (failures=3)`
  (test existant mono « avec » + les 2 sous-tests du nouveau test).

## Non vérifié
- Base MIGRÉE (seule la base RAPIDE a servi) ; suites complètes (CI) ; frontend non concerné.
- test_split_devis_solar non rejoué.
