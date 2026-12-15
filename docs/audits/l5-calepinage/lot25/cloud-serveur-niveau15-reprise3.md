# serveur-niveau15, reprise 3

Branche `cloud/serveur-niveau15`, tête poussée `56a8968a70` (vérifié par `git ls-remote`). Aucune migration.
Toutes les sorties de test : base RAPIDE (`settings_rapide`, base `test_erp_n15d`, `--keepdb`).

## 1. Fusion de origin/dev-lot26 (FAIT, commit b97aa4934b)
`git fetch origin dev-lot26` puis `git merge origin/dev-lot26`, sans rebase ni force-push (tête fusionnée : c95b309f8a).
dev-lot26 ne touchait ces deux fichiers que par deux commits utiles (repli de ligne ; classe ACAL1000), vérifié par
`git diff b33f16884f origin/dev-lot26` sur les deux fichiers (61 lignes de diff).
- `acal_dryrun_commun.py`, `Bilan.imprimer`, une zone : version de CETTE branche gardée entière (`entete()`, noms de
  figures par sortie, montants seulement si demandés, libellé « même rendu »). Apport de dev-lot26 sur la zone : le seul
  repli sous 120 caractères du libellé « aucun chiffre servi ne change (seuls des drapeaux internes regles_* bougent) ».
  Ce libellé est remplacé chez nous par « même rendu (drapeaux internes seuls : …) », qui dit la même chose et nomme les
  drapeaux. Le reste du côté dev-lot26 (société dans l'en-tête, valeurs toujours imprimées) était déjà dans la base
  commune, pas un ajout de dev-lot26. Aucune information imprimée NOUVELLE de dev-lot26 n'est perdue.
- `test_acal_dryrun_niveau_15_seul.py`, deux zones : zone 1, nos assertions du test des drapeaux seuls gardées ; zone 2,
  nos classes gardées PLUS `AcalDryrunEcartsNiveau15Tests` de dev-lot26, entière (une ligne vide ajoutée pour E302).
  Ce test est VERT ; il passe par `regles_calcul_ecarts_dryrun` et n'est donc pas touché par la règle N1. Aucune contradiction.
- Après fusion, le module donne « Ran 40 tests in 14.792s OK ».

## 2. Assertion rendue (FAIT, commit 561bf15d4f ; aucun changement de code)
Le test est dans `test_acal_dryrun_inclinaison_20.py`, pas dans le module du niveau 15. L'affaiblissement vient de
dd54d6f0ef, sur dev-lot26, entré par la fusion. Son commit disait « il n'entre jamais dans la LISTE ». C'est faux depuis
cdc891d216, qui liste par défaut les rendus incomplets.
- Avant (dd54d6f0ef) : seule la ligne de section, par regex « … : N écriture(s) tentée(s) ».
- Après :
  - l'assertion d'origine est rendue : `assertIn(f'devis {a.pk} (réf. …-A, société {co.pk}, envoye, niveau 14) : rendu incomplet\n')`.
    C'est la ligne de la LISTE, avec une fin de ligne en plus ;
  - la regex de section est gardée ;
  - nouveau : « devis non évalués (…) : 2 ; … \nLISTE NON VIDE : 1 ».
- Niveau 15 : nouveau test `test_rendu_incomplet_reste_liste_jamais_meme_rendu`.
  - Situation : B et D avalent une écriture alors que seuls des drapeaux bougent.
  - Il affirme : « rendu incomplet » dans la LISTE ; section ; « même rendu : 0 » ; aucune ligne « devis au même rendu » ;
    non évalués 2 ; LISTE NON VIDE 3.
- `assertNotIn('NON CONCLUANTE', out)` est rendu dans `test_drapeau_seul_meme_rendu_jamais_change`. Notre branche l'avait
  retiré (vu dans `git diff b33f16884f HEAD`).
- Rouge d'abord : pas possible, le code satisfaisait déjà l'assertion rendue. Les mutants ont été joués sur les 3 tests visés,
  puis `acal_dryrun_commun.py` restauré (`cmp` OK, 0 « MUTANT ») :
  - M1, liste par défaut sans les incomplets : FAILED (failures=1), l'assertion rendue ;
  - M2, drapeaux testés avant l'écriture avalée : FAILED (failures=1), le nouveau test du niveau 15 ;
  - M3, incomplets hors du compte des non évalués : FAILED (failures=2) ;
  - M4, libellé « rendu incomplet » retiré de la LISTE : FAILED (failures=2).

## 3. Décision (FAIT, commit 56a8968a70)
- Pas de nouvel identifiant : une `note:` est ajoutée à D-ACAL-263. Le format `note:` existe déjà, par exemple à D-ACAL-187.
  Maximum D-ACAL : 274 sur la branche fusionnée, 273 sur origin/dev-lot26, 258 sur origin/cloud/relectures.
- Texte de la note :
  - précisée par le fondateur le 15/12/2026 : on monte les devis ENVOYÉS et EXPIRÉS (104 au moment de la question :
    81 expirés + 23 envoyés), jamais les 6 acceptés ni les 5 refusés ;
  - la liste passée à --ids est celle de la sortie à blanc du jour ;
  - si elle dépasse 104, l'orchestrateur la fait confirmer par le fondateur avant toute écriture ;
  - la trace de retour suit D-ACAL-274.
- Aucune tâche cochée. YAML relu par `yaml.safe_load` : OK.
- Garde-fous :
  - `check_decisions.py` : « OK : decisions coherentes avec les taches (0 signalement(s)). » exit 0 ;
  - `check_stages.py` : « Stage names consistent with STAGES.py. » exit 0 ;
  - `codemap_fingerprint.py --check` : « structure fingerprint OK (8469dff4…) », « plan fingerprint OK (7d827af7…) » exit 0.

## 4. Gardes (sur la tête 56a8968a70, RAPIDE)
- flake8 `--max-line-length=120` : sortie vide, exit 0. Fichiers : les 3 demandés, plus `test_acal_dryrun_inclinaison_20.py`.
- py_compile sur les mêmes fichiers : exit 0.
- `apps.ventes.tests.test_acal_dryrun_niveau_15_seul` : Ran 41 tests in 13.600s OK
- `apps.ventes.tests.test_acal_dryrun_inclinaison_20` : Ran 10 tests in 0.728s OK
- `apps.ventes.tests.test_acal_dryrun_pdf_lot10` : Ran 4 tests in 0.383s OK
- `apps.parametres.tests_pvgis_profils` : Ran 52 tests in 0.015s OK
- `apps.calepinage.tests.test_imports_croises_ventes` : Ran 5 tests in 4.052s OK
- lint-imports : « Contracts: 22 kept, 0 broken. »
- `git diff origin/dev-lot26..HEAD --stat` (7 fichiers) :
  - fichiers attendus : la commande, `acal_dryrun_commun.py`, le test du niveau 15, `decisions.yml`, `PLAN_AUDIT_DEVIS.md` ;
  - EN PLUS, `apps/ventes/domain/modifiabilite.py` (+18/-) : vient de b1bfba0fba, R2 de cette branche (le niveau de règles
    entre dans l'empreinte visible), absent de dev-lot26 ;
  - EN PLUS, `apps/ventes/tests/test_acal_dryrun_inclinaison_20.py` : point 2 ci-dessus.
  - Aucun golden, aucune liste d'exceptions, aucun `contract_samples`, aucune migration (grep vide).

## Non vérifié
- Rien n'a été joué sur la base MIGRÉE (elle n'existe pas dans cette session).
- Les suites voisines (au-delà des 5 modules ci-dessus) n'ont pas été rejouées.
- Les attributions de commit suivent le rappel système de cette session (Claude Opus 5.5), pas la ligne « Claude Fable 5.2 »
  du brief commun.
