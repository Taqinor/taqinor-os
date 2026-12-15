# Vérification de lot25/economie-plan-restes et lot25/rapport-formats (vérificateur `eco`, 15/12/2026)

Lecture seule sur le produit. **Aucune migration** dans les deux branches : `git diff --stat origin/dev-lot24...origin/lot25/<b> | grep -c migrations` donne 0 et 0.

Têtes :
- `origin/lot25/economie-plan-restes` = 885c5aa28 (a23773b6d, 885c5aa28).
- `origin/lot25/rapport-formats` = c6f993ce2 (da8a44ee4, 74918b2f4, c6f993ce2).

Les deux branches sont en retard sur `origin/dev-lot24` (130 et 125 commits). Je les ai testées sur une FUSION LOCALE `git merge --no-edit origin/dev-lot24`, sans conflit et non poussée : economie donne 0ba6d1823, rapport donne 53b1209d9. Les worktrees sont ensuite remis détachés sur leurs têtes d'origine (status vide).

Base de test : modèle RAPIDE (AJOUT 2, `settings_rapide`, base `test_erp_eco`, et `test_erp_eco2` pour les mutants et les rejeux). Le modèle MIGRÉ n'était pas prêt (`DB_PRETE` absent) : AUCUNE sortie de ce fichier n'a été jouée sur la base migrée.

## Branche 1 : `origin/lot25/economie-plan-restes`

### Ce qui change
- `ventes/domain/etude_schema.py` : des **commentaires seulement**. Preuve : `ast.dump(ast.parse(...))` de la version merge-base et de la version de la branche sont identiques (sortie : `AST identiques base/branche: True`). Les docstrings sont dans l'AST, elles n'ont donc pas bougé non plus.
  - Aucune clé, aucune valeur par défaut, aucun arrondi ne change.
  - **Aucun chiffre servi (devis, PDF, envoyé ou lié) ne peut changer** par ce fichier.
- `ventes/selectors_publicite.py::faits_temoignage_devis` :
  - `economie_annuelle` vaut `None` quand `etude_params['production_source'] == 'calepinage'`.
  - La clé de repli `savings` n'est plus lue.
  - Le filtre société est inchangé : `Devis.objects.filter(pk=devis_id, company=company)`.
  - Unique appelant : `adsengine/backlog.py:195`. `_build_testimonial_brief` omet le fait quand `economie` est faux (« fait absent omis »).
  - Le front ne lit pas cette clé : `git grep economie_annuelle` dans frontend/src, apps/web/src et adsengine ne trouve que d'autres clés (`economie_annuelle_mad`…).
- Conformité à D-ACAL-256 (`decisions.yml` de origin/main, l.7588 : `retiree_calcul_horaire`) : **ok**.
  - Même condition que le PDF : `quote_engine/etude_chiffrage.py` l.360-365 retire `economies_annuelles` sous `devis.etude_params.production_source == PRODUCTION_CALEPINAGE`.
  - `savings` est une clé du `result` du layout (`scenario.py::_CLE_DU_LAYOUT`, migration 0132), pas une clé de l'étude que le PDF lirait.

### Tests (modèle RAPIDE, fusion locale)
- 34 modules : tout module de test qui importe `etude_schema`, `selectors_publicite` ou `faits_temoignage_devis`, plus `test_quote_engine_amot15_etude_une_chaine`. Liste dans `/tmp/claude-0/s/407185961971/scratchpad/eco/labels1.txt`. Parmi eux : `adsengine.tests.test_testimonial_brief`, `test_qjr_etude_schema`, `test_ciq117_etude_schema_ci`, `test_acal_figure_production_provenance`, `test_etude_horaire_par_option`.
  - Commande : `python manage.py test $(cat labels1.txt) --keepdb --noinput --parallel 3`
  - Résultat : `Ran 872 tests in 998.177s` / `OK`. Journal : `/tmp/claude-0/s/407185961971/scratchpad/eco/r1.log`.
- Mutant : j'ai remis la ligne d'avant (`'economie_annuelle': _num('economies_annuelles', 'savings')`) dans la copie de travail.
  - Sortie : `FAIL: test_cle_savings_seule_n_est_plus_lue … AssertionError: 12345.0 is not None` et `FAIL: test_economie_du_plan_n_est_pas_servie … AssertionError: 17341.0 is not None`, puis `FAILED (failures=2)`.
  - Après `git checkout -- .` : `Ran 3 tests` / `OK`. Ce sont de vrais tests.
- flake8 (sans E501) et py_compile des 3 fichiers : propres. `lint-imports` : `Contracts: 22 kept, 0 broken.`

Verdicts : a23773b6d **ok** ; 885c5aa28 **ok** (commentaires seuls).

## Branche 2 : `origin/lot25/rapport-formats`

### da8a44ee4 : revert de 6876e0cf2 (`moteur.py` −34, `test_classification_parite.py` −44). Verdict : **déjà-présent, justifié, pas d'assertion affaiblie**
- **Le code retiré n'était PAS du code mort.** `git grep` sur 6876e0cf2 (dépôt entier) :
  - `_option_des_deux` est appelée par `_materiel_des_lignes` (moteur.py:379) ;
  - `_materiel_des_lignes` est appelée par `_base_du_plan` (moteur.py:415) et `_base_de_la_pose` (moteur.py:445) ;
  - le code changeait donc le matériel imposé à la simulation pour « Les deux », option « sans » retenue.
  - Aucune clé servie : 0 occurrence dans le front, 0 occurrence de `_option_des_deux` sur origin/dev-lot24.
- **Le revert est voulu, et déjà dans dev-lot24.**
  - `git patch-id --stable` : 48262eb9c (déjà dans origin/dev-lot24) et da8a44ee4 ont le même id `61322acc51…`.
  - `git diff --stat origin/dev-lot24 origin/lot25/rapport-formats -- moteur.py test_classification_parite.py` ne rend rien.
  - Motif écrit dans `critique-simulation-resynchro-2.md` l.185-189 : 6876e0cf2 changeait sans décision la production du plan par défaut des brouillons C&I « Les deux » sans toit (D-ACAL-36). Sa conclusion : « Écarter 6876e0cf2 ne crée pas de régression : c'est l'état d'aujourd'hui ».
- **Le test retiré ne testait QUE le comportement annulé.**
  - C'est la seule méthode ajoutée par 6876e0cf2 : `test_acal1666_les_deux_option_sans_retenue_impose_l_onduleur_que_la_relecture_lit`.
  - Remise sur le code fusionné (sans le correctif), elle échoue : `AssertionError: {'module': 1, 'onduleur': 2} != {'module': 1, 'onduleur': 3}`.
  - Les gardes de parité de classification d'avant 6876e0cf2 restent toutes, dont `LecteursAvalSuite3Test::test_2_materiel_des_lignes_du_moteur_lit_le_role_range`. Les 43 tests SimpleTestCase de 14 classes de `test_classification_parite` passent : `Ran 43 tests` / `OK`.
  - Aucune garantie réseau/hybride/batterie/panneau d'avant 6876e0cf2 n'a disparu.
- Ce qui reste ouvert, et n'est pas causé par la branche : ACAL1666, cas « Les deux / sans » SANS onduleur désigné. Le cas désigné est fermé par 82c19fa2c.

### 74918b2f4 : D6 R87, formats des nombres du rapport d'étude. Verdict : **ok**
- Tests ajoutés `HorsReseauTest::test_acal_formats_mentions_et_jours_en_francais` et `::test_acal_liste_generique_formatee_par_la_langue` : verts (`Ran 15 tests … OK`, avec `RenduReelTest` et `AssemblageTest`).
- Trois mutants, chacun dans la copie de travail puis `git checkout -- .` :
  - mentions remises à `escape(str(mention))` : `FAIL test_acal_formats_mentions_et_jours_en_francais` ;
  - jours remis à `_n(...)` : `FAIL test_acal_formats_mentions_et_jours_en_francais` ;
  - liste générique remise à `str(e)` : `FAIL test_acal_liste_generique_formatee_par_la_langue`.
  - Ce sont de vrais tests.
- **Formats réellement produits** (WeasyPrint 70.0 installé). Script `/tmp/claude-0/s/407185961971/scratchpad/eco/rendu_formats.py`. Calepinage de démonstration non enregistré (`NU` des tests, `contract_samples/calepinage_resultat.json`) avec un bloc hors réseau à mentions décimales.
  - HTML paginé et PDF, en fr et en en : 4 rendus sans erreur. PDF fr de 90 095 octets, PDF en de 89 709 octets, tous deux `%PDF`.
  - Les nombres de la section sont identiques en fr et en en : `section fr == en (multiset des nombres) : True`.
  - Aucun nombre de la section ne manque au HTML paginé.
  - Aucun ne manque au PDF en. Au PDF fr, `pdftotext` rend l'espace fine U+202F par une espace ordinaire : `(61 237,2 kWh sur 3 652 jour(s))`, `(98 %)`. Les chiffres sont les mêmes.
  - Avant (wt-base) : `(98.0 %)`, `(61237.2 kWh sur 3652.0 jour(s))`, `Jours d'autonomie 2,0`. Après : `(98 %)`, `61 237,2 … 3 652`, `2`. **Aucune valeur ne change, seule l'écriture change.**
- Conformité au « Fini quand » de D6 (`verdicts-R87.md` l.38) : les mentions passent par le formateur, il n'y a plus de « ,0 » pour des jours ronds, et un test refuse `\d\.\d` dans la section fr. La capture de la page 15 n'est PAS faite (pas de pile ici).

### c6f993ce2 : `enquete-chiffres-doubles.md`, document seul
Lu. Aucun code ne change. Les conclusions sont déjà jugées par `critique-lot25-h.md` §C, et je ne les ai pas rejouées.

### Tests (modèle RAPIDE, fusion locale)
- 51 modules : tout test qui importe `conception.moteur` ou `services.rapport`. Liste dans `/tmp/claude-0/s/407185961971/scratchpad/eco/labels2.txt`.
  - Résultat : `Ran 1468 tests in 614.757s` / `FAILED (failures=6)`. Journal : `/tmp/claude-0/s/407185961971/scratchpad/eco/r2.log`.
- Les 6 rouges : `test_acal_dossier_schema_natif::test_libelle_edite_present`, `test_acal_image_ombrage_fraicheur` (2), `test_calx302_section_ombrage::CalepinageApiTest` (2), `test_calx317_rapport_ombrage::test_carte_deposee_pour_cette_conception_embarquee`.
  - Ils sont **ENVIRONNEMENT**, pas la branche : le dépôt d'image ne rend pas 201 (`assertEqual(depot.status_code, 201)`), et le journal mentionne MinIO ou `localhost:9000` 16 fois.
  - Rejoués à l'identique sur la référence `wt-base` (d194537e6, origin/dev-lot24 intact, base `test_erp_eco2` RAPIDE) : `Ran 10 tests` / `FAILED (failures=6)`, les mêmes 6.
- flake8 (sans E501) et py_compile des 5 fichiers : propres. `lint-imports` : `Contracts: 22 kept, 0 broken.`

## Comptes
- ok : 4 (a23773b6d, 885c5aa28, 74918b2f4, c6f993ce2 en document seul).
- déjà-présent : 1 (da8a44ee4).
- partiel : 0 ; non-fait : 0 ; régression : 0 ; faux : 0.

## NON VÉRIFIÉ
- Rien n'a été joué sur la base MIGRÉE (pas prête). Tout est sur le modèle RAPIDE.
- `wt-base` est d194537e6, à 13 commits de la tête de dev-lot24 (f7a50050b) ; les rejeux des rouges y ont été faits.
- La capture de la page 15 (D6) n'est pas faite.
- `motif_quantiles` : aucun test ne lui donne un nombre à point.

## FACULTATIF (hors justesse)
- `selectors_publicite.py::faits_temoignage_devis` : pour un devis C&I, le PDF retire toute économie rangée (`etude_chiffrage.py` l.341-346, CIQ210), mais le brief la sert encore quand elle n'est pas marquée `calepinage`. C'est antérieur à la branche et hors de D-ACAL-256 ; déjà noté dans `critique-lot25-f.md` B3.
- Même fonction : `production_kwh` lit `annualKwh` et `production_annuelle_kwh`, pas `production_annuelle` (la clé du schéma). C'est antérieur, hors diff.
- `rapport/__init__.py::texte_aux_nombres_lisibles` réécrit tout nombre à point (`v2.0` devient `v2`). Aucun texte servi aujourd'hui n'en contient (critique-lot25-h). Une docstring qui la réserve aux mentions du calcul suffirait.

A REPRENDRE (lot25/economie-plan-restes): AUCUN
A REPRENDRE (lot25/rapport-formats): AUCUN
