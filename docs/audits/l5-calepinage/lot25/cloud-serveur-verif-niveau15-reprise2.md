# Vérification adverse : cloud/serveur-niveau15, reprise 2 (3e83a6a3c1..7f8c226e30)

Copie de travail : `git archive` de la tête 7f8c226e30 dans /tmp/claude-0/s/407185961971/scratchpad/v15r2. Le worktree de la lane n'a pas été touché.
Base de test : clone `erp_v15n` (settings_rapide), lancée par /tmp/claude-0/s/407185961971/scratchpad/v15r2o/t.sh. Pas de Docker, pas de suite complète.
Les références et montants plus bas viennent tous de fixtures fictives (DEV-V2…, DEV-V15W…). Aucun devis réel.

## Rejeu demandé
- Commande : `t.sh apps.ventes.tests.test_acal_dryrun_niveau_15_seul apps.ventes.tests.test_acal_dryrun_inclinaison_20 apps.ventes.tests.test_acal_dryrun_pdf_lot10 apps.parametres.tests_pvgis_profils`
  - Sortie : `Ran 105 tests in 13.345s` / `OK` (journal : v15r2o/rejeu.txt).
- flake8 avec la configuration du dépôt (scripts/ci_guards.py:751, `--max-line-length=120 --exclude=migrations,parked`) sur les 3 fichiers de commande : rc=0, aucune sortie.

## Q1 : sur le vrai moteur, un devis dont la lecture client change est-il compté « change » ? Verdict : ok
Méthode, test jetable `test_verif15r2.py`, sans aucune doublure du rendu :
- Le PDF réel passe par `builder.generate_premium_devis_pdf(pk, {'pdf_mode': full|onepage}, persist=False)`, rendu par WeasyPrint, texte extrait par fitz.
- La page publique réelle passe par `/api/django/public/proposal/<token>/data/`.
- Je fais le diff au niveau N, puis au niveau 15, plus un témoin au niveau N (freeze_time). Ensuite la commande est lancée avec `--ids <pk> --detail`.

Résultats :
- Niveaux 3, 5 et 10 (mention de validité) :
  - Diff : le PDF complet passe de « Valable jusqu'au … » à « Validité : jusqu'au … · prix révisable au-delà ». La version une page est identique.
  - Commande : CHANGE, avec « texte du document [seulement : document complet] » et rendu_validite_date_seule.
  - Résultat : ok.
- Niveau 5, arrondi d'affichage, cas de 8 kWc dont le prix par kWc tombe sur ,5 :
  - Diff sur la version une page : « 9 762 MAD/kWc » devient « 9 763 MAD/kWc » (banker's → ROUND_HALF_UP, `legacy_onepage.py:265`).
  - Commande : CHANGE, avec « texte du document [seulement : document complet, une page] » et « changent par sortie : document complet 1, une page 1, page publique 1 ».
  - Résultat : ok.
- Niveaux 12 et 13, facture « après » par `regles_pose_reelle` (étude horaire aux valeurs fractionnaires) :
  - Diff : le PDF complet passe de « ≈ 10 200 MAD/an » à « ≈ 10 195 MAD/an », et `annual_after` change dans la page publique.
  - Commande : CHANGE, avec rendu_synthese.annual_after [page publique] et texte du document [document complet].
  - Résultat : ok.
- Les diffs du témoin sont vides partout.
- Aucun « même rendu » à tort n'a été trouvé. Pas de cas minimal à fournir.

## Q2 : un diff de rendu vide sort-il « même rendu » ? Verdict : ok
- Devis de base aux niveaux 12 et 14 : diff PDF (complet et une page) vide. Le diff public ne contient que `empreinte_contenu` et `quote.regles_*`, que apps/web ne lit pas (grep). Commande : MEME_RENDU.
- Étude horaire au niveau 14 : diff vide, commande MEME_RENDU.
- Test de la lane `test_a_blanc_vrai_rendu_drapeaux_seuls_meme_rendu` : passe (rejeu ci-dessus).

## Q3 : ce qui est comparé. Verdict : ok pour la classification, avec des angles morts FACULTATIFS
Angle mort exécuté :
- Sous le niveau 8, la vue publique calcule elle-même `monthly_consumption` et `courbes_journalieres` (public/payload_economie.py:138, public/payload_horaire.py:170). La commande ne les compare pas.
- Ces deux champs bougent bien dans le diff public réel aux niveaux 3 et 5.
- C'est masqué parce que tout devis sous le niveau 11 change déjà par la validité. Les seuils côté vue sont tous ≤ 8 (grep : 3, 5, 7, 8), donc aucun devis de niveau 12 à 14 ne peut être caché ainsi. FACULTATIF.

Étiquette fausse :
- `rendu_validite_date_seule` est attribué à « page publique » (`acal_dryrun_niveau_15_seul.py::valeurs_publiques`, l.223). Le test de la lane fige d'ailleurs « [seulement : page publique] ».
- Or la vue publique ne sert pas `date_seule` : grep public_views.py et public/*.py ne trouve que `date_validite`. La pastille est lue par le document (residential/cover.py:46, ci/couverture.py:95).
- Le compte « change » reste juste, puisque le texte du document change lui aussi (cas exécuté ci-dessus). FACULTATIF : libellé de sortie inexact.

Autres points, lus seulement (Non vérifié par exécution) :
- `rendu_synthese.eco_mensuelles_total` est comparé alors que la page publique ne le sert pas (elle ne sert que pct_cut, annual_before, annual_after et coverage). L'effet possible est un faux « change », ce qui est prudent. FACULTATIF.
- C&I : seul le palier de densité 0 du premier passage HTML est comparé. Une différence de palier, la troncature des CGV ou `_sans_graphiques` sans texte différent échapperait. Hypothétique.
- `texte_lu` compte les fragments (Counter) sans tenir compte de leur ordre. Une simple permutation n'est pas vue. Hypothétique.
- `_embed_roof_render` et la planche de calepinage ne sont pas rendus par la commande.
- Seul le dernier lien public est comparé.
- Une erreur de renderer autre qu'Unsupported est classée « rendu impossible », alors que la production retombe sur le legacy. C'est prudent : le devis est non évalué.

## Q4 : `--appliquer --ids` et garanties après la fusion pli-2. Verdict : ok, un défaut connu toujours là (FACULTATIF)
- « Même rendu » monte : `test_meme_rendu_monte_avec_la_liste_relue` passe dans le rejeu. Dans Q2c, les deux devis montent puis reviennent, toutes colonnes égales, avec +4 lignes d'historique.
- Commande : `t.sh apps.ventes.tests.test_verif15r.Q2Q3Q4Q6 apps.ventes.tests.test_verif15r.Q8Suite apps.ventes.tests.test_verif15r.Q2dSuite`
  - Sortie : `Ran 16 tests` / `FAILED (failures=2)` (v15r2o/q4.txt).
- Ce qui passe :
  - Q2a, même transaction : un échec du journal annule l'update, et un échec de l'update n'écrit aucun journal.
  - Q2b : le retour se fait depuis l'historique sans fichier, et une autre société est refusée.
  - Q2c/e : le retour arrière est à blanc par défaut, sans aucune écriture ni modification du fichier.
  - Q3 : refus global si un id est inexistant ou déjà au 15 ; l'autre devis reste au niveau 12.
  - Q4 : une signature posée entre le tri et le verrou donne « changé entre-temps, non touché ».
  - Q6 : seules `regles_calcul` et DevisActivity bougent, sans aucun rendu.
  - Q8 : la suite de production tourne.
- Les 2 échecs sont le même test `test_q2d_fichier` (hérité dans Q2dSuite), le défaut F-a déjà relevé au tour d'avant :
  - Après un retour arrière SANS `--sauvegarde`, une nouvelle montée écrase `monte_le` de l'entrée du fichier.
  - Sortie : `AssertionError: '…19:39:14.586876+00:00' != '…19:39:14.570674+00:00' : monte_le de la 1re montée écrasé`.
  - La trace de référence (D-ACAL-274) est l'historique en base, et le fichier n'est qu'une copie. FACULTATIF.

## Q5 : fusion pli-2 et `Bilan.imprimer`. Verdict : ok
- pli-2 sur acal_dryrun_commun.py (merge-base 4d1cf990b9..b33f16884f) : 6+/3−, de l'habillage de lignes seulement (aide de `--reseau`/`--detail`, ligne avant -> après).
- `git show --cc 29052f49a4` : la seule résolution porte sur cet habillage plus `_par_sortie`, qui reprend la même expression. `git diff 3e83a6a3c1 29052f49a4 -- acal_dryrun_commun.py` ne montre que ces trois blocs. Rien n'est perdu (le filtre `if montants` est gardé).
- Tests pli-2 qui passent par acal_dryrun_commun : test_acal_dryrun_inclinaison_20 et test_acal_dryrun_pdf_lot10 (les seuls autres consommateurs, grep des commandes). Ils sont OK dans le rejeu à 105.
- Non vérifié : test_ciq118_etude_ci_preview et calepinage/test_traduction_layout, qui citent un nom acal_dryrun_* mais n'importent pas commun.

## Q6 : diff des tests et fichiers figés. Verdict : ok
- `git diff 3e83a6a3c1..7f8c226e30 -- …/test_acal_dryrun_niveau_15_seul.py` : 131+/53− (v15r2o/tests.diff), avec 21 lignes d'assert retirées et 29 ajoutées.
- Les retraits correspondent à la réécriture demandée :
  - les libellés « effet non mesuré » et « aucune valeur rendue ne change » disparaissent ;
  - les tests B1 « drapeau = change » sont réécrits en « même rendu », avec un mutant décrit ;
  - les noms de figures gagnent le suffixe de sortie ;
  - la ligne 217 n'est qu'un commentaire déplacé.
- Aucune assertion n'a été affaiblie hors de ce périmètre. Le test réel ajoute même des vérifications de texte non vide, de référence lue et de synthèse calculée.
- Commits propres (`git diff --name-only 29052f49a4 7f8c226e30`) : les 3 fichiers de la commande et des tests, decisions.yml et PLAN_AUDIT_DEVIS.md. Aucun golden, contract_samples, liste d'exceptions ni migration.
- Les contract_samples et goldens calepinage arrivent par la fusion. `git diff --stat b33f16884f 7f8c226e30 --` sur ces fichiers est vide : ils sont identiques à pli-2.

## Q7 : docs. Verdict : ok, un reste FACULTATIF
- D-ACAL-274 : réponse `historique_du_devis`, « ligne de l'historique du devis, écrite dans la même transaction… le fichier de sauvegarde n'en est qu'une copie ; SANS migration ni table dédiée ; la montée reste une commande lancée après relecture de la liste à blanc. À confirmer par le fondateur ».
- L'identifiant est unique : 1 occurrence à la tête, 0 sur origin/dev-lot25, lot25/pli-2 et main. Le YAML se charge (706 décisions, aucun doublon).
- ACAL2065, étape 2 : amendé dans le même sens (« --appliquer --ids <liste relue> », « trace de retour = ligne de l'historique… fichier de sauvegarde en copie, SANS migration »). La case reste `- [ ]`.
- C'est cohérent avec le code : même transaction (Q2a), relecture par `--retour-arriere` sans fichier (Q2b), retour à blanc par défaut (Q2c).
- FACULTATIF : la ligne `Files:` de la tâche cite encore `migrations/0NNN_regles_calcul_niveau_15_anciens_devis.py` et le tag `(SCHEMA)`, ce qui contredit « aucune migration n'est ajoutée ». Le commit dit avoir laissé les tags volontairement.

## Non vérifié
- Les rendus réels C&I et agricole (seul le résidentiel a été exécuté sur le vrai moteur).
- Le palier de densité C&I, l'ordre des fragments et les images du toit et de la planche (lus seulement).
- Les tests ciq118 et traduction_layout.
- Toute base réelle ou de production.

A REPRENDRE: AUCUN
