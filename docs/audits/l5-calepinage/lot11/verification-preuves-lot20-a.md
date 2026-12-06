# Vérification des preuves R26 (lot 20-a) — 2026-12-05

Vérificateur indépendant, en lecture seule. Repo : worktree `calepinage-l5-lot-11-22be67`.
Trace jugée : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R26.md` (ACAL693, 722, 724, 974, 874), non suivie par git.
Traces combinées : `preuves-R22.md`, `preuves-R23.md`, `preuves-R25.md`, et les gestes manquants de `verification-preuves-lot19-h.md`.
Sorties lues : `C:/dev/taqinor-pile-revue/tmp/preuves/R26/` (et `R22/` pour le cas « champ de garantie absent »).

Textes des tâches : `docs/plans/PLAN_AUDIT_CALEPINAGE.md`, l.967 (693), 1219 (722), 1221 (724), 1322 (874), 1366 (974) ; et l.1709 (ACAL1549, pour 974).

**Règles appliquées**
- **D-ACAL-183.** Chaque clause est vue à l'écran ou sur un résultat servi neuf. Un test NOMMÉ ne couvre qu'une clause réellement non rejouable. Existence vérifiée par Grep.
- **D-ACAL-182.** Le catalogue et les réglages société de la pile de revue peuvent être écrits. Une clause qui n'exige que cela est rejouable.
- « Prouvée avec réserve » = NON COCHABLE, sauf si la réserve est fausse.

**AUCUN TEST N'A ÉTÉ EXÉCUTÉ PAR MOI.** Les tests cités existent (Grep, numéros de ligne plus bas). Qu'ils passent n'est PAS vérifié.

## Fichiers, md5, résultats
- **Présence.** `ls -la R26/` : tous les fichiers cités existent. Un seul est vide : `servi874_desequilibre.out` (0 o). La trace le dit elle-même.
- **Captures.** `md5sum *.png` : les 33 PNG ont des md5 tous différents, y compris `aff_*` et `affD_*`, `carte_SC` et `carte_SD`, `ob_avant` et `ob_apres`, et `974_1` à `974_4`.
- **Simulations.** Ce sont quatre résultats distincts. Les md5 des `*_resultat.json` diffèrent, ainsi que `calcule_le` et `hash_entree` :

  | sim | calcule_le | hash_entree |
  |---|---|---|
  | SA | 16:57:51 | ed3c… |
  | SB | 17:03:11 | 127a… |
  | SC | 17:10:28 | 30d9… |
  | SD | 17:15:23 | 3794… |

- **SC sans état final.** `SC.out` finit sur `simule=true … job=running 90%`, sans « done ». Le résultat lu est néanmoins servi (`simule=true`) et distinct des autres.
- **`aff.out` écrasé.** Il est daté de 17:12 et porte l'affectation de SD (6 modules à « oui »). La pose des drapeaux de SC n'a plus de sortie texte. Elle est attestée par les captures `aff_*.png` (17:07) et par le serveur : SC `modules_equipes` = [area-2#4, area-2#5].
- **Bandes écrites par l'atelier.** L'obstacle de 12 m est tracé à l'écran par `ob.mjs` (souris, hauteur, « Enregistrer le calepinage »). Les bandes 6×3 sont relues dans `layout` (`ob.out`).

## Synthèse

| id | verdict | clause par clause | manque / geste exact |
|---|---|---|---|
| ACAL693 | **NON COCHABLE** | **Écran : la question est mal posée.** La tâche N'EXIGE PAS l'écran Résultats. Sa « Preuve en direct » dit « revue de données sans écran : `GET resultat/` » et son « Hors périmètre » dit « l'écran (ACAL710) ». La lecture sur le résultat servi est donc la bonne.<br>**Vu, SA neuve** (`SA_lecture.out`) : `duree_de_vie` porte toutes les clés du Then. Valeurs : `horizon_annees` 25, `source_horizon` « reglage », `produit_horizon` "", `motif_omission` "", et `garantie` {91,5 ; 84,8 ; produit "" ; motif ""}, égales à la fiche écrite (`prep3.out` « fiche 200 91.5/84.8/3/0.40/1.00 »). La projection compte 25 lignes ; l'année 25 a un facteur 0,894, conforme à 1 − 0,01 − 24×0,004.<br>**Vu, champ absent** : R22 `g1_404_resultat.json` porte `pct_*` null et le motif « Non renseigné : « FicheTechnique.garantie_pct_a_10_ans », « FicheTechnique.garantie_pct_a_25_ans » ». Ce résultat est servi le jour même mais n'est pas relancé par le relecteur.<br>**Échantillons.** `duree_de_vie` figure dans `calepinage_simulation.json` (4 occurrences) et dans `calepinage_resultat.json` (3) ; `"projection"` y figure aussi (4 / 3).<br>**NON vu : « plusieurs modèles de garanties différentes ⇒ null + motif ».** La trace dit « un seul module », ce qui n'établit pas que la clause est non rejouable. `simulation.py` l.762-766 (ACAL264) construit `fiches_modules` à partir du module par défaut ET de chaque pan qui porte un autre module, et des calepinages à deux modèles existent sur la pile (`preuves-P42.md` l.19 : « deux modèles, 33 modules »). La clause est donc rejouable, et `DureeDeVieTest::test_paires_differentes_aucune_retenue` (l.246) ne suffit pas. | Sur une copie où un pan porte un AUTRE module du stock que le module par défaut, écrire des garanties différentes sur les deux fiches (D-ACAL-182). Simuler, puis lire `pct_a_10_ans` et `pct_a_25_ans` à null avec le motif « garanties différentes entre modèles : aucune n'est retenue ». Mettre les mêmes valeurs sur les deux fiches et lire la paire commune. Restaurer. |
| ACAL722 | **COCHABLE AVEC TEST NOMMÉ** : `test_acal_etape_diodes.py::ChaineAffineeParBande::test_exemple_a_trois_bandes_rend_9_09_pour_cent` (l.66) | **Vu, calcul par bande sur SA, SB et SC neuves** (`*_etapes.out`) :<br>• l'entrée publie `granularite` « bande », `sous_chaines_par_module` 3, le seuil cité, `excedent_par_bande_pct`, les bornes reprises, la source « fiche » et une référence ;<br>• le résultat est borné : `bornee` true, avec 6,0838 ramené à 5,3135 en SB et à 1,3927 en SC ;<br>• la perte de l'étape est non nulle en **SC** : 1,393 %, 7915,603 → 7805,364 kWh. **Correction de la trace** : en SB, la perte de `diodes` vaut 0 (`perte_pct` 0, `facteur_applique` 1), parce que les deux bornes y sont égales (5,3135) et déjà appliquées par `mismatch_ombrage`.<br>**Vu, bandes au-dessus du seuil ⇒ 0** : en SA, avec le seuil 0,6, `excedent_par_bande_pct` vaut 0. C'est l'analogue vivant du cas [1;1;0,9]. Test `::test_bande_a_0_9_ne_coute_rien` (l.85).<br>**Vu, cas d'omission** : sans fiche ou sans bande, l'étape est omise et non comptée (R22, R25 S1). `mismatch_ombrage` omise ⇒ `diodes` omise en nommant le seuil (R25 S4).<br>**Exemple 9,09 % : bien non constructible, mais le motif donné est faux.** Grep ne trouve aucune règle « 3 modules minimum par chaîne ». Le minimum est une fenêtre propre au couple module / onduleur (`chaines.py` l.1986-1997 : `longueur_min` dérivée de `mppt_v_min` et de la tension de démarrage). La vraie raison est ailleurs : les bandes sont calculées par l'atelier par lancer de rayon (`ob.mjs` → `solarAccess.bandes`). Aucune géométrie ne peut fixer exactement [1;1;1] et [1;1;0,5]. Le test l.66 vérifie exactement ces bandes : 9,0909 %, borne haute 9,0909 et facteur 0,909091. | — |
| ACAL724 | **NON COCHABLE** | **Vu.** SB, sans drapeau : excédent 5,313 % sur les deux bornes, modules dérivés #4 et #5. SC, #4 et #5 équipés : `modules_equipes` [#4, #5], `sans_contrainte` false, `chaines_sans_contrainte` [], excédent 0 / 1,393 %. Une chaîne mi-équipée garde donc une perte entre les deux. SD, 6 équipés : `sans_contrainte` true, `chaines_sans_contrainte` avec la raison, excédent 0 / 0, carte absente (`carte_SD.out` « cartes=0 »).<br>**La Preuve en direct est jouée et ÉCHOUE.** Elle demande : « deux modules marqués optimiseur, simuler : la carte d'ACAL712 n'apparaît plus pour une chaîne dont le module ombré est équipé ». En SC, les deux modules ombrés et dérivés de SB sont équipés, et la carte reste : « perte de la chaîne entre 4,4 % et 5,8 % » (`carte_SC.out`, `carte_SC.png`).<br>SD ne remplace pas ce geste. Une chaîne ENTIÈREMENT équipée était déjà exemptée par l'ancien code (`_chaines_sans_contrainte`). SD ne distingue donc pas la règle d'ACAL724.<br>Le cœur de la tâche n'est pas vu : un module ombré équipé ne perd plus rien SANS que la chaîne soit exemptée.<br>**Défaut révélé (jumeau non mis à jour).** `etapes/diodes.py::_affiner_chaine` ignore `modules_equipes`. En SC, son `excedent_par_bande_pct` vaut 6,0838, comme en SB : les bandes des modules équipés y sont mises hors chaîne. La perte affinée est alors ramenée à la borne HAUTE (1,393 %, soit 110,239 kWh retirés) au lieu de 0. Avec la règle de 724, les modules non équipés ont tous leurs bandes ≥ 0,95, et la dérivation égale la valeur linéaire. ACAL724 cite ACAL722 comme jumeau. | 1. Sur la copie 490, garder le seuil 0,95 et équiper à l'écran les 5 modules d'accès < 1. Seul le module d'accès 1 reste non équipé.<br>2. Simuler, puis lire : `sans_contrainte` false, `chaines_sans_contrainte` [], excédent 0 / 0, et l'absence de la carte ACAL712.<br>3. Restaurer.<br>Les exemples chiffrés (40 %, 8,70 %, 1,0 / 1,0 / 0,5) peuvent rester aux tests `test_calx168_mismatch_ombrage.py` l.333 et l.347 : les accès viennent du lancer de rayon.<br>Avant de cocher, corriger `diodes.py` (modules équipés) ou faire arbitrer ce point. |
| ACAL974 | **COCHABLE** | **Vu, proposition** (R23 `974_avec_noct`, R26 `t974.out` [1_proposition]) : « Proposée — à confirmer : 4,18 °C / 72,59 °C (TMY + NOCT de la fiche) » et le bouton « Utiliser ces températures ».<br>**Vu, le bouton** remplit 4,18 / 72,59 sans enregistrer (R23 « serveur inchangé : true » ; R26 « champs temperature apres utiliser »).<br>**Vu, la mention** : avec une mention, « Température du site non établie : saisissez-la », sans bouton (R23 `974_sans_tmy`).<br>**Vu (R26, geste manquant de lot19-h)** : saisie 7 / 66, « Enregistrer », rechargement complet (`page.reload`). `noct_c` vaut TOUJOURS 45 : sa remise ne se fait qu'après la lecture, dans le `finally` de `t974.mjs`. Résultat : champs 7 / 66, proposition [], 0 bouton (`974_4_apres_rechargement.png`, relue). Les champs sont modifiables : saisie manuelle.<br>**La clause « tirée de PVGIS (avec le `detail`) » est remplacée, pour le cas NOCT**, par ACAL1549 (l.1709). Son Then donne mot pour mot la ligne affichée « … (TMY + NOCT de la fiche) » pour ce même montage (`noct_c` 45, 4,18 / 72,59). Le code est conforme (`SaisiesElectriques.jsx` l.182).<br>**Remise** : `noct_c` null, relu null. | — |
| ACAL874 | **NON COCHABLE** | **Vu en R23** : élévation, marge, puissance injectée, chutes DC et AC, sections, longueurs, chacune avec un « ? » qui cite la valeur servie (lot19-h).<br>**Vu en R26** : en triphasé, l'écran affiche « Déséquilibre entre phases : 100,00 % ». Son « ? » dit « Écart de puissance injectée entre les phases du raccordement : 100 %… » (`874r26_raccordement_3.png`, relue). L'alerte non bloquante « Ratio DC/AC… » a un « ? » qui cite « 0,86, sous le seuil bas de 1,00 réglé par la société (… 1,35 au plus) » (`874r26_verdict_q9.png`, relue).<br>**NON vu, la valeur SERVIE du déséquilibre.** `servi874_desequilibre.out` est vide. `srv2.mjs` cherchait dans `evaluer-electrique/`, alors que l'écran lit `calepinageApi.calepinages.raccordement(id)` → `calcul.desequilibre_pct` (`Raccordement.jsx` l.262 et 431-434).<br>**Citation inexacte, alerte.** La trace cite « seuil bas 1 » dans `servi874.out`, qui ne le contient pas : il ne porte que `valeur` 0,858, `borne` 1,35 et `seuil_alerte` 1,5. Le seuil 1 vient de `SAUVEGARDE_COMPLETE.json` (`seuil_bas_dc_ac` valeur 1). Le `detail` servi de l'alerte, que le « ? » insère (`explications.json` `electrique.alerte_non_bloquante` : `{detail}`), n'a pas été relu par l'API.<br>**La réserve « chaînes déséquilibrées » est FAUSSE comme clause.** Le texte de la tâche dit « déséquilibre entre phases ». Seul le libellé du réglage société dit « entre chaînes » (voir les défauts). | Sur la copie 490 (encore en 3 phases) :<br>1. `GET` du raccordement lu par l'écran. Relever `calcul.desequilibre_pct` et le comparer aux 100 % de l'écran et du « ? ».<br>2. `POST evaluer-electrique/`. Relever le `detail` de l'alerte « Ratio DC/AC » et le comparer mot pour mot à la bulle.<br>3. Sauver les deux sorties, non vides. |

## COCHABLE
- **ACAL974** : `preuves-R26.md` (`t974.out`, `974_1_proposition.png`, `974_4_apres_rechargement.png`) et `preuves-R23.md` (`974_avec_noct`, `974_apres_utiliser`, `974_sans_tmy`, `a974.out`, `a974b.out`). Le libellé NOCT est conforme à ACAL1549 (l.1709).
- **ACAL722**, avec test nommé : `preuves-R26.md` (`SA_etapes.out`, `SB_etapes.out`, `SC_etapes.out`, `SA_resultat.json`, `SC_resultat.json`, `ob.out`), `preuves-R25.md` (S1, S4) et `preuves-R22.md` (sans fiche). Test nommé : `test_acal_etape_diodes.py::ChaineAffineeParBande::test_exemple_a_trois_bandes_rend_9_09_pour_cent` (l.66). Existence vérifiée ; exécution NON vérifiée.

## NON COCHABLE

| id | geste manquant |
|---|---|
| ACAL693 | Deux modèles aux garanties différentes : simuler, puis lire `pct_*` null et le motif « garanties différentes ». |
| ACAL724 | Équiper tous les modules ombrés sauf celui d'accès 1, puis voir la carte disparaître sans exemption de chaîne. Corriger d'abord le jumeau `diodes.py`. |
| ACAL874 | Relire par l'API `calcul.desequilibre_pct` et le `detail` de l'alerte Ratio DC/AC. |

## Restauration (`RESTAURATION.out`, lu)
- **Réglages société** : `PUT simulation` → 200. Les 13 sections sont « IDENTIQUE », « cles en plus apres: [] », et `annees_exploitation`, `modele_degradation`, `seuil_derivation_acces` sont absentes : [false, false, false].
- **Fiche 274** : `PATCH` → 200. Seul `date_mise_a_jour` diffère. Les six champs sont null (garanties, sous-chaînes, dégradations, `noct_c`).
- **Fiche 256** : aucune différence.
- **Restent, en objets d'essai** : le lead 1764 et la copie 490, avec le raccordement en 3 phases, 6 kVA et une limite de 3 %, plus les drapeaux d'optimiseur des 6 modules. Aucun devis n'est envoyé.

## Défauts d'écran et de produit réels révélés
1. **`etapes/diodes.py::_affiner_chaine` ignore les modules équipés d'optimiseur.** En SC, il retire 1,393 % (110 kWh) au lieu de 0 : la P50 servie est sous-estimée. C'est un jumeau qu'ACAL724 n'a pas mis à jour (`SC_etapes.out`).
2. **`diodes.py::appliquer`, motif faux sur une chaîne exemptée.** Une chaîne `sans_contrainte` est sautée, puis le motif dit « Champ manquant : bandes d'accès solaire » alors que les bandes existent (`SD_etapes.out`).
3. **Carte ACAL712 en SC.** Elle propose « poser un optimiseur sur ces modules » alors que le serveur sert `modules_ombres` [] et que les modules dérivés sont déjà équipés (`carte_SC.png`).
4. **Carte « Accès solaire » : nombre de modules faux.** « moyenne du pan … sur 13 module(s) » pour un pan de 6 (`ob.out`, déjà vu en R25).
5. **Verdict « Équilibrage entre les phases » : mauvais libellé.** Il demande de régler « Seuil de déséquilibre entre chaînes » pour un écart entre PHASES (`v874.log`).
6. **Erreurs console.** Deux erreurs 403 à chaque ouverture (`errs 2`). Non investiguées.

**Observation de la trace FAUSSE.** Les « textes parasites dans la bulle du ? » sont un artefact du script : le sélecteur `[role=status]` de `t874.mjs` les attrape. La bulle capturée (`874r26_raccordement_3.png`) n'en contient pas.

## Non couvert
- Aucun test exécuté.
- Captures non ouvertes : `874r26_cheminement_*`, `874r26_raccordement_0..2`, `874r26_verdict`, `_q0..q8`, `affD_*`, `aff_avant*`, `aff_selection`, `ob_*`, `974_1..3`, `carte_SD.png`. Je me suis appuyé sur leurs sorties texte.
- La règle d'apparition de la carte ACAL712 (seuil d'excédent) n'est pas lue dans le code.
- L'état final de la copie 490 n'est pas relu indépendamment.

## Remarques OPTIONNELLES
- **`simulation.py` l.764 : fiche du module par défaut toujours comptée.** La fiche du module par défaut entre TOUJOURS dans `fiches_modules`, même si aucun pan ne le pose. Une garantie « commune à toutes les fiches » peut donc tomber à cause d'un module non posé. Cas hypothétique, non joué.
- **SC.** Le job est relu à 90 % `running` avec `simule=true`. À sonder jusqu'à `done` pour une trace nette.
