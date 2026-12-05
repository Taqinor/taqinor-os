# Preuves R25 — 2026-12-05 (pile de revue, compte anon_admin)

Captures, scripts, sorties : `C:/dev/taqinor-pile-revue/tmp/preuves/R25/`. Montage : copie « Preuve-R25 copie 470 » (calepinage 488 ; un seul pan, 6 panneaux, 4,29 kWc), copie du 470, lead de test 1762. Aucun devis envoyé, aucun réglage société écrit. Tests nommés trouvés par Grep, non exécutés par moi.

## Durée de chaque simulation (une à la fois, copie 488)

| # | job | état du document au lancement | durée (sondage 15 s) | issue | fichiers |
|---|---|---|---|---|---|
| S1 | 586 | sans charge ; fiche module : garantie 10 ans 91,5, 25 ans 84,8, sous-chaînes 3 | 95 s | aboutie | s1.out, S1_log.txt, S1_resultat.json, S1_lecture.out |
| S2 | 589 | charge « véhicule » avec `deja_dans_les_factures` = true ; fiche + dégradation 0,4 / 1,0 | 81 s | aboutie | s2.out, S2_log.txt, S2_resultat.json, S2_lecture.out |
| S3 | 591 | même charge, `deja_dans_les_factures` = false | 79 s | aboutie | s3.out, S3_log.txt, S3_resultat.json, S3_lecture.out |
| S4 | 593 | obstacle de 3 m posé à l'écran, accès solaire par bande (6 valeurs, 6 × 3 bandes), fiche sous-chaînes 3 | 173 s | aboutie (limite de coupure 170 s dépassée de peu d'après le sondage, `done` 100 %) | s4.out, S4_log.txt, S4_resultat.json, S4_lecture.out |

4 simulations sur 8 permises. Remarque S1 : la charge n'avait pas pu être écrite (409 « document modifié », mon jeton If-Match) ; S1 sert donc de base sans charge.

## Verdicts

| id | verdict | clauses vues / test nommé | fichiers |
|---|---|---|---|
| ACAL779 | PROUVÉE | Base S1 : `consommation.total_kwh` 6123,717, `charges` []. S2 (charge véhicule 40 km/j, 18 kWh/100 km, 22-23 h, `deja_dans_les_factures` true) : la simulation aboutit, `total_kwh` 6123,717 identique à la base, `charges` [], `total_charges_kwh` 0, aucune levée ; avertissement servi dans `consommation.avertissements` ET dans `avertissements` : « La charge n°1 (vehicule) est déjà comprise dans les factures : elle est ignorée pour ne pas être comptée deux fois (décochez la case pour l'ajouter). » S3 (même charge, drapeau false) : `total_kwh` 8753,157, `total_charges_kwh` 2629,44, charge publiée, aucun avertissement de ce type (comportement d'aujourd'hui). Geste d'écran de la case : déjà prouvé en R20. Test voisin : `test_conso_charges_additionnelles.py::…::test_deja_dans_les_factures_n_ajoute_aucune_energie`. Charge écrite par l'API (corps = celui de l'écran, R20). | S1_lecture.out, S2_lecture.out, S3_lecture.out |
| ACAL693 | PROUVÉE (garantie) ; horizon non joué | S1 : fiche module écrite (garantie 91,5 / 84,8), `production.duree_de_vie.garantie` = {pct_a_10_ans 91,5, pct_a_25_ans 84,8, motif "", produit ""} : égale la fiche, lue sur un résultat simulé neuf. `production.projection` présente (1 ligne, année 1). Sans modèle de dégradation, `horizon_annees` null et `motif_omission` « Aucun modèle de dégradation choisi … Non renseigné : « Modèle de dégradation pluriannuelle » » (S2, fiche avec dégradation 0,4 / 1,0 ; S1 : motif « La fiche du module ne porte pas sa dégradation … ») ; le modèle est un réglage société (non écrit) : tableau pluriannuel et horizon NON joués. Le motif est repris à l'écran (Résultats, capture h3_resultats.png). Moitié « sans fiche » : déjà vue en R22. Plusieurs modèles de garanties différentes : non joué (un seul module). Test : `test_calx178_vieillissement.py::DureeDeVieTest`. | S1_lecture.out, S2_lecture.out, h3_resultats.png |
| ACAL722 | PARTIELLE | Joué : fiche `sous_chaines_par_module` = 3 + accès par bande dans le document (S4, 6 modules × 3 bandes) : `diodes` omise, perte null, motif « L'étape « dispersion d'ombrage » est omise, les diodes qui la raffinent le sont aussi : Aucun seuil d'accès solaire de dérivation n'est saisi pour cette société … Champ manquant : « Seuil d'accès solaire sous lequel un module est dérivé de sa chaîne » » (clause « si `mismatch_ombrage` est omise, `diodes` l'est aussi en nommant `seuil_derivation_acces` »). Sans fiche / sans bande (S1, S2) : motif « Les diodes se calculent par sous-chaînes … aucun forfait n'est appliqué à leur place. » Non joué : l'exemple à 9,09 % (chaînes 1,0 / 0,8333, bandes [1 1 1] et [1 1 0,5]) : exige `seuil_derivation_acces` = 0,6, réglage société absent de `GET calepinage/parametres/` (section simulation), écriture interdite à ce relecteur. Test : `test_acal_etape_diodes.py::test_exemple_a_trois_bandes_rend_9_09_pour_cent`, `::test_sans_seuil_omise_en_le_nommant_et_comptee`. | S4_lecture.out, S1_lecture.out, x6.out |
| ACAL724 | NON JOUÉE | La clause (chaîne 1,0 / 1,0 / 0,5 avec le module à 0,5 équipé : excédents 0 %) exige le même seuil société `seuil_derivation_acces` (sinon `mismatch_ombrage` est omise : motif lu en S4, « Aucun seuil d'accès solaire de dérivation n'est saisi … »). Écriture société interdite ; aucune simulation de la clause. Tests : `test_calx168_mismatch_ombrage.py::…::test_un_module_equipe_sur_trois_ne_perd_plus_rien`, `::test_chaine_mi_equipee_garde_une_perte_entre_les_deux`, `::test_produit_du_document_equipe_tout_sauf_les_lignes_false`. À rejouer quand le seuil est saisi. | S4_lecture.out, x6.out |

## Observation hors tâches (finding)
- Carte « Accès solaire (année entière) » (Expert > Panneaux, `#rp9-solar-access`) : « moyenne du pan 98,7 % sur 13 module(s) » alors que le pan porte 6 panneaux (en-tête « 6 panneaux · 4,29 kWc », API : 6 panneaux, 6 valeurs d'accès, moyenne des 6 valeurs ≈ 97,6 %). Vue après saisie de l'obstacle (h1.out), à la réouverture (h2.out) et sur la capture de la carte (`h3_carte_acces.png`), 3 fois. Nombre de modules faux visible à l'utilisateur. Capture avant/après obstacle différentes (md5 b245… / 3674…).

## Autres observations
- Les quatre simulations de cette pile ont abouti en 79 à 173 s sur un pan de 6 panneaux (les essais précédents R18/R20/R22 sur 16 à 46 panneaux échouaient).
- Écran Résultats : P50 7 428 kWh après obstacle (7 580 kWh avant) ; la ligne « Aucun modèle de dégradation choisi » est affichée sous le graphique.

## Objets créés et remise en état
- Lead 1762 « Preuve-R25 … », calepinage 488 (copie du 470, non supprimable).
- Catalogue : fiche technique 274 (module 1165). Avant (sauvegarde `fiche274_AVANT.json`) : garantie 10 ans, garantie 25 ans, sous-chaînes, dégradation annuelle, dégradation année 1 tous null. Écrit : 91,5 / 84,8 / 3 / 0,4 / 1,0. Remis à null et relu : identique (seul `date_mise_a_jour` diffère) : `RESTAURATION.out`.
- Aucun réglage société, aucun devis.
