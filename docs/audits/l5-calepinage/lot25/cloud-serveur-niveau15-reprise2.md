# serveur-niveau15, reprise 2

Branche `cloud/serveur-niveau15`, tête `7f8c226e30` (poussée). Toutes les sorties de test : base RAPIDE (`settings_rapide`, base `test_erp_n15c`, `--keepdb`), via `bash /tmp/claude-0/s/407185961971/scratchpad/n15c-test.sh <module>`.

## N2 : fusion de origin/lot25/pli-2 (FAIT, commit 29052f49a4)
- Fusion sans rebase ni force-push (tête de pli-2 fusionnée : b33f16884f).
- Conflit unique : `acal_dryrun_commun.py::Bilan.imprimer`.
  - Gardé de la branche : référence imprimée par `entete()`, noms des figures par sortie (`_nom_figure`), montants seulement si demandés, libellé B1.
  - Gardé de pli-2 : son seul apport sur ce bloc, la ligne « avant -> après (écart en %) » repliée sous 120 caractères.
- Lignes de plus de 120 caractères repliées. Aucune assertion n'a changé : les chaînes attendues sont seulement coupées en deux littéraux.
- flake8 (`--max-line-length=120 --exclude=migrations,parked`) : sortie vide.
- Tests : `test_acal_dryrun_niveau_15_seul` et `test_acal_dryrun_inclinaison_20` → « Ran 48 tests in 8.185s OK » (RAPIDE).

## N1 : « change » = ce que le client lit (FAIT, commit 7cc821c10e)
- La commande rend les trois sorties par le même dispatch que la production, dans un seul `contextvars.copy_context().run` :
  - le document complet et la une page : leur texte HTML lu (nœuds de texte, empreintes d'images ; fragments instables écartés par un rendu témoin) ;
  - la page publique : les valeurs servies.
- Un drapeau `regles_*` ne compte jamais en soi :
  - s'il modifie une valeur rendue (facture après, arrondi, validité), le devis « change » par cette valeur ;
  - s'il bouge seul, le devis va dans une liste à part « même rendu », comptée, identifiants imprimés, avec une ligne de pied dédiée.
- La voie F7 (« drapeau mesuré ») est supprimée.
- Tests B1 « tout drapeau = change » réécrits à la demande de l'orchestrateur, comme le dit le commit :
  - (a) `test_drapeau_seul_meme_rendu_jamais_change` ;
  - (b) `test_drapeau_qui_change_une_valeur_rendue_compte_change`, en sous-tests facture après / arrondi / validité, qui changent ou non ;
  - `test_meme_rendu_monte_avec_la_liste_relue` ;
  - vrai moteur : `test_a_blanc_vrai_rendu_drapeaux_seuls_meme_rendu`.
- Devis « même rendu » passé dans `--ids` avec `--appliquer` : il MONTE au niveau 15. `controler_liste_relue` ne regarde pas la catégorie du dry-run, et le test `test_meme_rendu_monte_avec_la_liste_relue` le montre.
- Rouge d'abord : nouveaux tests joués contre l'implémentation de HEAD → « Ran 11 tests in 1.044s FAILED (errors=15) ». C'est un rouge STRUCTUREL (erreurs : `html_du_document` absent de HEAD), pas un échec d'assertion. Le rouge d'assertion vient des mutants.
- Mutant 1 (`Bilan.comparer` : `drapeaux = set()`, les drapeaux restent dans « change ») → « Ran 39 tests in 12.846s FAILED (failures=8) ». Échecs : (a), les cinq sous-tests de (b), montée du « même rendu », vrai moteur.
- Mutant 2 (commande : `TEXTE_DOCUMENT` jamais ajouté) → « Ran 39 tests in 11.931s FAILED (failures=6) ». Échecs, entre autres : (b) facture après et arrondi, (a).
- Les deux mutants sont restaurés, vérifié par `cmp` avec la copie de sûreté et 0 occurrence de « MUTANT ».
- Vert : « Ran 39 tests in 11.184s OK » (RAPIDE).
- flake8 (configuration à 120) sur les trois fichiers : vide. py_compile : 0.
- Limites :
  - seul le premier passage HTML est comparé (paliers de densité C&I non rejoués) ;
  - une erreur de renderer autre que `Unsupported` donne « rendu impossible », alors que la production se replie sur le legacy ;
  - `_economies_cumul_25_ans_publique` et les retraits de `proposal_data` ne sont pas reproduits ;
  - (b) n'est prouvé que par doublures : sur le vrai moteur, le devis ancré ne bouge que par des drapeaux (`regles_pose_reelle`, `regles_sensibilites_historique`), donc « même rendu ».

## B2 : décision et plan (FAIT, commit 7f8c226e30)
- Identifiant : D-ACAL-274.
  - Maximum D-ACAL-273 sur `origin/dev-lot25`, `origin/lot25/documents-2` et `origin/lot25/pli-2`.
  - D-ACAL-271 sur `origin/cloud/relectures`.
- Statut : réponse `historique_du_devis`. Source : « orchestrateur, … arbitrage pris par l'orchestrateur, à confirmer par le fondateur ». Tâches : [ACAL2065].
- ACAL2065 (`docs/plans/PLAN_AUDIT_DEVIS.md`) : étape 2, persistance, emplacement et code net amendés (historique du devis + fichier de sauvegarde en copie, sans migration ni table).
  - Aucune case cochée ; aucun identifiant ni tag changé.
  - La liste `Files:` et le tag `(SCHEMA)` citent encore le chemin de migration `0NNN_…` : laissés tels quels, puisque la consigne interdit de changer un tag. C'est à l'orchestrateur de décider.
- Garde-fous, tous à 0 :
  - `check_stages` : « Stage names consistent with STAGES.py. » ;
  - `codemap_fingerprint --check` : « structure fingerprint OK », « plan fingerprint OK » ;
  - `check_decisions` : « OK : decisions coherentes avec les taches (0 signalement(s)). » ;
  - `check_audit_dossier` : « Dossiers d'audit v3 conformes au gabarit. » ;
  - `check_ancres_taches` : 0 échec. Il signale toutefois que le clone est superficiel et que la garde est inopérante ;
  - `check_plan_taches_mixtes` : OK.

## Rejeu final (RAPIDE)
- test_acal_dryrun_niveau_15_seul : Ran 39 tests in 12.227s OK
- test_acal_dryrun_inclinaison_20 : Ran 10 tests in 0.982s OK
- test_acal_dryrun_pdf_lot10 : Ran 4 tests in 0.471s OK
- apps.parametres.tests_pvgis_profils : Ran 52 tests in 0.014s OK
- test_pvcompat_verdicts : Ran 45 tests in 0.317s OK
- test_ciq118_etude_ci_preview : Ran 67 tests in 14.045s OK
- apps.calepinage.tests.test_imports_croises_ventes : Ran 5 tests in 5.638s OK
- lint-imports (backend/django_core, venv du scratchpad) : « Contracts: 22 kept, 0 broken. »
- Pendant ce rejeu, le proxy a refusé deux connexions vers l'hôte PVGIS (403). Un des modules tente donc un appel réseau, puis passe quand même. Le module en cause n'est pas identifié.

## Commandes de production
Suite inchangée :
1. à blanc ;
2. relecture de la LISTE ;
3. `--appliquer --ids <liste> --sauvegarde <fichier> --company <id>` (plus `--confirmer-production`) ;
4. retour avec `--retour-arriere [--appliquer]`.

La seule nouveauté est une ligne de pied qui nomme les devis « même rendu », qui sont dans la LISTE et montent avec elle.
