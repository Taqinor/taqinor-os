# Lane ci-ete-reprise : relecture B1 + B2 (ACAL1230, D-CIQ-28)

Aucune migration. Aucun golden, aucune liste d'exceptions, aucun contract_samples modifié.
Branche `cloud/ci-ete`, partie de f79ea712c0 ; commits 4f189d929e (B1) puis 32f92f5474 (B2), poussés tous les deux (`git push origin HEAD:cloud/ci-ete`).
Fichiers touchés : `apps/ventes/domain/etude_ci.py`, `apps/ventes/tests/test_ciq118_etude_ci_preview.py`, `apps/ventes/management/commands/acal_dryrun_ete_ci.py` (nouveau).
Toutes les sorties de test ci-dessous sont jouées sur le modèle RAPIDE (bases test_erp_ete2 et test_erp_ete2b, `--keepdb`).

## B1 — fait (4f189d929e)
Règle (`etude_ci.ete_de_la_fiche_lu`) : sans devis ou statut brouillon ⇒ l'été est lu, même si l'étude était déjà rangée (V+1 de révision comprise).
Envoyé, accepté, refusé, expiré ⇒ l'étude rangée garde sa règle : trace D-CIQ-28 ⇒ lue ; rangée avant ou aucune étude ⇒ règle d'avant.
Pourquoi pas « non-brouillon ⇒ toujours la règle d'avant » : un brouillon rangé AVEC l'été puis envoyé repasserait à l'hiver au recalcul forcé, donc un envoyé bougerait. Le mutant M2 le prouve.
Pas de drapeau stocké nécessaire : le statut plus la trace existante suffisent. Aucune migration.
Alerte « Facture d'été non prise en compte » à tort quand l'été égale l'hiver :
- brouillon : réglé par le statut ;
- brouillon rangé puis envoyé : réglé en posant la trace `SOURCE_ETE_LUE` dès que l'été de la fiche est lu, même s'il est égal à l'hiver (avant : seulement si la série variait).
Tests :
- `test_brouillon_range_avant_l_ete_garde_ses_chiffres` est réaligné en `test_brouillon_range_avant_l_ete_prend_l_ete_au_recalcul`. C'est la correction d'un test faux demandée par l'orchestrateur, dite dans le commit.
- L'assertion du message ACAL1227 est gardée, sur la V1 envoyée du test de révision.
- Ajoutés : `test_brouillon_range_avec_l_ete_puis_envoye_ne_bouge_plus` (été 7000 et été = hiver) et `test_envoye_revise_la_v_plus_1_brouillon_prend_l_ete` (révision par `reviser_devis`).
- Les tests sur devis envoyé (`test_etude_rangee_garde_son_rendu_champ_par_champ`, `test_devis_envoye_sans_etude_rangee_reste_sur_l_hiver`) sont intacts.
- Remarque : dans le test « puis envoyé », l'hypothèse `base_production` d'ACAL1195 est retirée de la comparaison. Elle ne sert qu'aux brouillons de niveau ≥ 15 (`productible_pose.base_etude_ci`), n'a pas de lien avec l'été, et disparaît à l'envoi dès qu'on force un recalcul. C'est un comportement antérieur, que je n'ai pas modifié.
- ROUGE (code f79ea712c0, tests neufs) : `python manage.py test apps.ventes.tests.test_ciq118_etude_ci_preview.EteDeLaFicheDciq28 --keepdb --noinput` → « Ran 9 tests … FAILED (failures=2) » :
  - `test_brouillon_range_avant_l_ete_prend_l_ete_au_recalcul` ;
  - `test_brouillon_range_avec_l_ete_puis_envoye_ne_bouge_plus` (cas été = hiver : alerte facture_ete_non_lue apparue).
- VERT : même commande + `FactureEteNonLueAcal1227` → « Ran 10 tests in 2.730s OK ».
- Mutants (classe EteDeLaFicheDciq28, 9 tests), tous rouges :
  - M1 brouillon décidé par la trace (code d'avant) → FAILED (failures=1), test_brouillon_range_avant… ;
  - M2 statut seul (émis ⇒ toujours l'hiver) → FAILED (failures=1), test_…puis_envoye_ne_bouge_plus ;
  - M3 trace seulement si la série varie → FAILED (failures=1), même test ;
  - M4 répéter l'hiver → FAILED (failures=4).
- Preuve inter-arbres (`/tmp/claude-0/s/407185961971/scratchpad/preuve_ete2.py`, dérivé de preuve_acal1230.py, base test_erp_ete2) :
  - phase 1 sur wt-base25 (2909ce1b8b) : 8 devis C&I rangés par le code de la base, sur la feuille facture_hiver_mad ;
  - phase 2 sur la branche : rendu seul, rafraîchi, recalcul forcé ;
  - les 7 devis émis n'ont aucun écart sur 128 clés, et leur étude rangée est identique après le recalcul forcé (True) ;
  - les 7 cas : envoyé été déclaré, envoyé été = hiver, envoyé coché sans montant, accepté, refusé, expiré, envoyé non coché ;
  - le brouillon rangé par la base : rendu seul et rafraîchi sans écart ; au recalcul forcé, écarts economie_ci… et étude changée (False). C'est attendu (D-CIQ-28).
  - Sortie complète : `/tmp/claude-0/s/407185961971/scratchpad/preuve_ete2_phase2.log`.

## B2 — fait (32f92f5474)
Commande : `python manage.py acal_dryrun_ete_ci [--company ID]`. Une seule option : `--company` (entier, identifiant de société ; défaut : toutes).
- Critère : devis commercial / industriel, lead « Été différent », étude rangée sur `facture_hiver_mad` sans trace D-CIQ-28 (`_trace_ete`).
- Rangement par statut : brouillon = « changerait au prochain recalcul de l'étude » ; envoye / accepte / refuse / expire = « ne bouge pas (règle d'avant gardée), listé pour information ».
- Les devis sans étude rangée sont seulement comptés par statut.
- Nature : mois d'été / trace seule (été = hiver) / alerte seule (coché sans montant).
- Sortie : identifiant interne, société, nature, comptes. Jamais de montant, de référence ni de nom client.
- Lecture seule : `connection.execute_wrapper` refuse toute requête autre qu'un SELECT (patron d'`acal_dryrun_toit_plat` sur origin/cloud/toit-plat). Aucun calcul rejoué, aucun réseau. Pas d'`.iterator()`, qui ferait un DECLARE CURSOR.
- Lead lu par la clé étrangère du devis (`lead__…`, sans import de crm), comme l'étude C&I (`getattr(devis, 'lead')`).
Tests : dans `test_ciq118_etude_ci_preview.py`, classe EteDeLaFicheDciq28. Aucun module de test des commandes à blanc n'est commun : ils visent chacun leur commande.
- Le test de liste vérifie : brouillon, envoyé et accepté listés ; déjà-D-CIQ-28, sans été et sans étude non listés ; toutes les requêtes capturées sont des SELECT ; table Devis identique ; ni 7000, ni 5000, ni « Hôtel », ni référence dans la sortie ; `--company` d'une autre société → rien.
- Un second test vérifie le refus d'un UPDATE.
- ROUGE (commande absente) : « ModuleNotFoundError … acal_dryrun_ete_ci … Ran 1 test … FAILED (errors=1) ».
- VERT : `… EteDeLaFicheDciq28 --keepdb --noinput` → « Ran 11 tests in 3.219s OK ».
- Mutants, tous rouges :
  - garde SELECT retirée → FAILED (errors=1). C'est une erreur et non un échec : l'UPDATE passe, puis la sortie plante ; le CommandError attendu n'est pas levé ;
  - trace ignorée → FAILED (failures=1) ;
  - `--company` ignoré → FAILED (failures=1) ;
  - statut écrasé en brouillon → FAILED (failures=1).

## Gardes et rejeux
- flake8 (E501 ignoré) sur les 3 fichiers : rc=0. py_compile : rc=0.
- `lint-imports` : « Contracts: 22 kept, 0 broken ».
- `apps.calepinage.tests.test_imports_croises_ventes` : « Ran 5 tests … FAILED (failures=1) » (26 > 25). C'est identique sur wt-base25 avec la même base (« Ran 5 tests … FAILED (failures=1) »). La liste des fichiers de ventes qui citent apps.calepinage est identique base / branche (diff vide) : aucun import ajouté.
- `python manage.py test apps.ventes.tests.test_ciq118_etude_ci_preview --keepdb --noinput` (test_erp_ete2b) → « Ran 67 tests in 12.762s OK ». Le proxy a refusé une connexion vers re.jrc.ec.europa.eu (PVGIS) pendant le module, qui reste vert.
- `python manage.py test apps.ventes.tests.test_conception_lead --keepdb --noinput --parallel 3` (test_erp_ete2) → « Ran 214 tests in 240.369s » puis « OK » (RAPIDE, base test_erp_ete2, --parallel 3)

## Non vérifié
- Le PDF lui-même (WeasyPrint) et l'écran : seulement `build_quote_data` et l'étude rangée.
- Le rejeu en direct R4-03 (hôtel 117) : pas de production ici.
- La commande à blanc n'a pas été jouée sur une base réelle : seulement dans les tests.
- La base MIGRÉE n'existe pas dans cette session ; tout est joué sur la base RAPIDE.
- Pas de suite complète ni de frontend.
- Commit : le brief demande la ligne « Claude Fable 5.2 ». J'ai suivi le rappel système (Claude Opus 5.5 + Claude-Session), comme la lane précédente.
