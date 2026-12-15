# Vérification adverse — reprise cloud/serveur-niveau15 (b1bfba0fba..3e83a6a3c1)
Copie relue : `git archive 3e83a6a3c1` dans /tmp/claude-0/s/407185961971/scratchpad/verif15r (le worktree de la lane n'a pas été touché : `git status --short` vide, HEAD 3e83a6a3c1).
Base : `clone-db.sh v15r rapide` (modèle RAPIDE). Tests jetables écrits dans MA copie : `apps/ventes/tests/test_verif15r.py`, `test_aaa_garde_reseau.py` (garde socket/DNS globale). Journal brut : /tmp/claude-0/s/407185961971/scratchpad/verif15r-sortie.txt.
Diff : 3 fichiers seulement (`git diff --stat` : acal_dryrun_commun.py, acal_dryrun_niveau_15_seul.py, test_acal_dryrun_niveau_15_seul.py) ; ni migration, ni golden, ni `contract_samples`, ni liste d'exceptions (`git show --name-only` des 6 commits).

## Rejeu demandé
`manage.py test apps.ventes.tests.test_acal_dryrun_niveau_15_seul apps.ventes.tests.test_acal_dryrun_inclinaison_20 apps.ventes.tests.test_acal_dryrun_pdf_lot10 apps.parametres.tests_pvgis_profils --keepdb` → `Ran 104 tests in 8.856s OK`. Rejoué sous garde réseau globale : `Ran 104 tests in 8.139s OK`, aucune tentative réseau notée.

## 1. B1 — ok
- Code : `commands/acal_dryrun_niveau_15_seul.py::comparer` rend les 3 sorties par `build_quote_data` (le builder de production) avec `{'pdf_mode':'full'}`, `{'pdf_mode':'onepage'}` et `public_views._opts_quote_data_public(lien)` (les options exactes de la page publique), et ajoute `validite.date_seule` et `renderer.synthese_economies`, les fonctions de production. `acal_dryrun_commun.py::Bilan.comparer` : tout drapeau `regles_*` qui bouge fait « changer » le devis, sauf `regles_validite_historique` ; grep : son seul lecteur est `validite.date_seule` (validite.py:13), dont la valeur est comparée.
- Exécuté, vrai moteur, un devis envoyé par niveau (`Q1VraiMoteur.test_par_niveau`, réglages société amorcés comme en production) : niveau 3 → `changent : 1`, figures `factures_mensuelles_exactes, regles_0411_historique, regles_arrondi_historique, …, regles_pose_reelle, …, rendu_validite_date_seule` ; niveau 5 → idem avec `regles_arrondi_historique` (arrondi affiché) ; niveau 10 → `regles_0411_historique, regles_pose_reelle, regles_sensibilites_historique, rendu_validite_date_seule` (pastille) ; niveau 12 → `regles_pose_reelle, regles_sensibilites_historique` (facture « après ») ; niveau 14 → `regles_pose_reelle`. Pour chaque niveau : `changent par sortie : document complet 1, une page 1, page publique 1` et `aucune valeur rendue ne change : 0`. Options vues par un espion sur `build_quote_data` : `full`, `onepage`, `full + share_token`.
- Sans les lignes de réglages de la société (base neuve), le devis sort « rendu incomplet (27 écritures tentées) » (INSERT sur `parametres_documenttemplates` et `parametres_tariffsettings`), compté « non évalué » et jamais « ne change pas » : la sortie reste honnête.

## 2. B2
- (a) ok. `monter_un_devis` : `update` et `_journaliser` sont dans le même `transaction.atomic`. Exécuté (`test_q2a_meme_transaction`) : un échec forcé du journal annule le niveau, et un échec forcé de l'update n'écrit aucun journal ; les deux états sont égaux à l'état d'avant.
- (b) ok. Exécuté (`test_q2b_historique_multiple`), sans le fichier : historique antérieur d'une autre origine ; montée 12→15 ; retour ; niveau mis à 9 ; remontée ; puis une ligne d'utilisateur au texte identique (ancienne valeur 3) et une ligne d'une autre société (ancienne valeur 2). À blanc : `niveau 15 -> 9`. Écrit : niveau 9. Un devis d'une autre société, monté par sa propre société puis ramené avec `--company` de la première : `introuvable dans cette société, non touché`, il reste à 15.
- (c) ok. `test_q2c_q2e` : `--retour-arriere` seul, puis avec `--sauvegarde` : devis, journal, horodatage et contenu du fichier identiques. Le test de la lane `test_retour_arriere_a_blanc_par_defaut` passe aussi.
- (d) partiel, FACULTATIF. Aucune entrée n'est jamais supprimée. Mais dans le cas où un retour a été fait SANS `--sauvegarde`, puis une remontée AVEC le fichier, `Sauvegarde.noter` ne crée pas de nouvelle entrée (pas de `retour_le`) et `marquer` écrase `monte_le` de la première montée (`test_q2d_fichier` : `'…18:41:18.207838' != '…18:41:18.186088'`). Si le niveau a changé entre-temps (9), le fichier garde 12. Le retour avec `--sauvegarde` refuse alors sans rien écrire (`le fichier de sauvegarde dit niveau 12, le journal du devis dit niveau 9 : non touché`), et sans le fichier il ramène à 9 (`test_q2d_fichier_perime`). L'échec est sûr, car la base fait foi.
- (e) ok. `test_q2c_q2e` : après montée puis retour, toutes les colonnes de tous les devis sont égales à l'état d'avant (date d'envoi et date de validité posées), et le journal compte 4 lignes de plus.

## 3. F1 — ok
`--appliquer` sans `--ids` est refusé : test de la lane `test_appliquer_exige_la_liste_relue` (montée et retour), aucun fichier créé. Liste refusée en bloc (`controler_liste_relue`) : statuts accepté, refusé et brouillon, signé, niveau 16, autre société (test de la lane) ; id inexistant → `devis 999999 : introuvable dans la société N`, rien d'écrit, aucun fichier (`test_q3`) ; devis mis à 15 à la main → `déjà au niveau 15 : rien à monter`, rien d'écrit. Chaque message nomme le devis et dit la raison, sans nom de champ (seules les options de la commande sont citées à l'opérateur). La relance après un échec partiel fonctionne : `test_echec_d_un_devis_isole_le_lot_continue_et_se_reprend` est vert, et la ligne 6 de Q8 donne « déjà monté … rien à faire ».

## 4. Changement entre le tri et le verrou — ok (test de signature manquant, FACULTATIF)
- Mutant 1 (filtre `statut__in=statuts` retiré sous verrou) : `test_statut_change_entre_le_tri_et_le_verrou` passe ROUGE (`devis 454 (envoye) : niveau 12 -> 15`). Le test est réel.
- Signature qui arrive entre-temps : le code la gère (`test_q4_signature_entre_tri_et_verrou` est vert : « changé entre-temps, non touché », aucun journal). Mutant 2 (contrôle de signature retiré sous verrou) : mon test passe rouge (`15 != 12`) mais les 38 tests de la lane restent VERTS. Aucun test de la lane ne couvre ce cas.

## 5. F3 / F6 — ok
`texte_montee` et `TEXTE_RETOUR` ne contiennent ni code ni nom technique (test de la lane `test_chatter_sans_code_interne_ni_nom_technique` vert). Le chatter affiche `field_label` « Règles de calcul » (frontend `ChatterTimeline.jsx:170`). La liste porte `devis <id> (réf. …, statut, niveau N)` sans montant ni société (`_entete_sans_montant`) ; aucun nom de client dans mes sorties (`grep -c "Client v15"` = 0). Références dans le diff : seulement des références fictives `DEV-ACAL2065-*` et `DEV-ACAL2065W-H` ; les messages de commit n'en ont aucune.

## 6. Effets de bord — ok
`test_q6_effets` (montée, retour puis montée, sous garde réseau) : seule la colonne `regles_calcul` change parmi toutes les colonnes de `Devis` ; signaux émis : seulement pre/post_save de `DevisActivity`, qui n'a aucun receveur actif (vérifié par `_live_receivers` : []) ; `build_quote_data` n'est jamais appelé ; aucune connexion réseau. Origine de la tentative PVGIS vue par la lane : NON REPRODUITE, ni à la tête ni dans l'état rouge F1 (commande de dedfdc0111 + tests de 63a7883f4b sous garde : `Ran 37 FAILED (failures=5)`, aucune tentative). Le chemin d'écriture ne rend rien. Seuls les tests au vrai moteur rendent hors `sans_reseau` (`AcalNiveau15EmpreinteTests._lire` et `_signer`, page publique et acceptation) : c'est l'origine probable, côté test et non côté commande. Non vérifié.

## 7. Tests affaiblis — ok
Lignes retirées (`git diff … -- '*tests*' | grep '^-'`, 50 lignes) : les deux tests visés (réécrits, plus stricts : `changent : 3`, référence exigée) ; le reste est mécanique (en-têtes avec `réf.` pour F6, `--ids`/`--appliquer` ajoutés aux appels pour F1/B2) ; `test_autre_societe_jamais_touchee` exige maintenant le refus nommé ET l'état inchangé. Le seul assert retiré sans équivalent explicite est `assertNotIn('NON CONCLUANTE')`, couvert par `endswith('LISTE NON VIDE : 3')`.

## 8. Suite de production — VALIDÉE telle quelle
Chaque ligne a été passée à `call_command` après `shlex.split` (`Q8Suite`, builder simulé, urlopen bloqué). Toutes sont acceptées, avec la sortie attendue :
1. `python manage.py acal_dryrun_niveau_15_seul --company <N>` (+ `--detail --limit K --statuts envoye,expire --ids <ids>` acceptés ; `--reseau` accepté : il AUTORISE l'appel à PVGIS en ligne).
3. `python manage.py acal_dryrun_niveau_15_seul --company <N> --appliquer --ids <ids> --sauvegarde <fichier.json> --confirmer-production` → `niveau 12 -> 15`, `devis montés au niveau 15 : 2`.
4. Étape 1 avec `--ids <ids>` → `déjà au niveau 15 ou plus : 2`, `LISTE VIDE` ; étape 3 relancée → `déjà monté au niveau 15 par cette commande, rien à faire`, `devis montés au niveau 15 : 0`.
5. `… --company <N> --retour-arriere --ids <ids> --sauvegarde <fichier.json>` (et `--retour-arriere` seul) → À BLANC, `devis qui reviendraient … : 2`, rien d'écrit.
6. `… --company <N> --retour-arriere --appliquer --ids <ids> --sauvegarde <fichier.json> --confirmer-production` → `devis revenus … : 2`.
Refusé comme annoncé : `--dry-run --appliquer`. Réserve d'usage (FACULTATIF) : si un retour a été fait un jour sans `--sauvegarde`, refaire l'étape 6 sans `--sauvegarde` (voir 2d).

## FACULTATIF
- F-a (2d) : quand un retour sans fichier est suivi d'une remontée avec le fichier, `monte_le` est écrasé et l'ancien niveau n'est pas noté ; l'annonce dit « 1 devis déjà montés » au lieu de l'historique réel.
- F-b (4) : aucun test de la lane pour une signature qui arrive entre le tri et le verrou (mutant 2 vert).
- F-c (1) : le PDF envoyé est rendu avec les `pdf_options` rangées (variante, étude, annexe) et `_embed_*`, qui ne sont pas comparées. Le risque est faible : tout drapeau `regles_*` qui bouge compte déjà. La page publique comparée est celle du DERNIER lien (`order_by('-pk')`), alors que `ShareLink.for_devis` prend le lien à l'expiration la plus lointaine.
- F-d : un devis monté par l'ancienne version de la commande (texte de chatter avec « ACAL2065 ») n'est pas reconnu par le retour (« aucune montée … non touché »). Sans effet si l'ancienne version n'a jamais tourné.

## Non vérifié
Origine de la tentative PVGIS de la lane (non reproduite) ; base MIGRÉE (seulement la base RAPIDE) ; vraies données ou production ; concurrence réelle à deux connexions (simulée par un appel dans la même transaction).

A REPRENDRE: AUCUN
