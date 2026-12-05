# Vérification des preuves R23 et R25 (lot 19-h) — 2026-12-05

Vérificateur indépendant, en lecture seule. Repo : worktree `calepinage-l5-lot-11-22be67`.
Traces jugées :
- `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R23.md` (ACAL520, 974, 874, 1299), committée avec « traces R22, R23 » (9484cbe58).
- `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R25.md` (ACAL779, 693, 722, 724), non suivie par git au moment de la vérification.

Traces lues en plus :
- `preuves-R22.md` et `verification-preuves-lot19-g.md`, pour 693 et 722.
- `verification-preuves-lot19-e.md`, pour 520 et 974.
- `preuves-R20.md`, pour le geste d'écran de la case de 779.

Les textes des tâches viennent de `docs/plans/PLAN_AUDIT_CALEPINAGE.md` :

| id | ligne |
|---|---|
| ACAL693 | 967 |
| ACAL779 | 988 |
| ACAL520 | 1097 |
| ACAL722 | 1219 |
| ACAL724 | 1221 |
| ACAL874 | 1322 |
| ACAL974 | 1366 |
| ACAL1299 | 1458 |

Les huit sont encore `[BLOCKED]`. Pour chacune, j'ai lu le « fini quand », le Given/Then et la « Preuve en direct ».

**Règles appliquées**
- **D-ACAL-183.** La preuve principale est vue à l'écran ou dans la sortie servie. Un test NOMMÉ ne couvre qu'une clause NON rejouable. J'ai vérifié par Grep que chaque test cité existe et qu'il couvre exactement cette clause.
- **D-ACAL-182** (`decisions.yml` l.6727, réponse `modifier_librement`). Le catalogue et les réglages société de la pile de revue peuvent être écrits. Une clause sautée « faute de réglage société » est donc rejouable, et le test ne suffit pas.
  - Les traces R23 et R25 ont refusé d'écrire les réglages société (« consigne du fondateur, un autre relecteur s'en charge »). Ce choix ne change pas la règle.
  - Le registre `backend/django_core/apps/calepinage/services/parametres_cles.py` déclare bien les trois réglages. Ils manquent dans `GET parametres` (`x6.out`) seulement parce qu'ils ne sont pas réglés :
    - `annees_exploitation` (l.109 / 298) ;
    - `modele_degradation` (l.116 / 303, enum lineaire / exponentiel) ;
    - `seuil_derivation_acces` (l.141 / 315).
- **Simulation : la prémisse du lot 19-g est tombée.** Le lot 19-g acceptait un test nommé pour toute clause exigeant une simulation neuve, parce que la simulation dépassait le délai (R22). En R25, quatre simulations ont abouti sur la copie 488 (6 panneaux) :

  | simulation | job | durée |
  |---|---|---|
  | S1 | 586 | 95 s |
  | S2 | 589 | 81 s |
  | S3 | 591 | 79 s |
  | S4 | 593 | 173 s |

  Ce sont bien quatre résultats distincts : les `calcule_le` (16:14:55, 16:16:34, 16:18:04, 16:22:48) et les `hash_entree` diffèrent tous. Une clause qui demande une simulation est donc rejouable aujourd'hui.

**AUCUN TEST N'A ÉTÉ EXÉCUTÉ PAR MOI.** Le Python par défaut n'a pas Django. Les tests cités existent (Grep, voir plus bas). Qu'ils passent n'est PAS vérifié.

## Fichiers cités : présence, contenu, md5
- **Présence.** Tous les fichiers cités par R23 et R25 existent sous `C:/dev/taqinor-pile-revue/tmp/preuves/R23|R25/`, et aucun n'est vide (`ls -la`).
- **Captures R23.** Les 25 PNG ont des md5 tous différents.
- **Captures R25.** Les PNG ont des md5 différents :

  | capture | md5 |
  |---|---|
  | `h1_avant` | b245… |
  | `h1_apres` | 3674… |
  | `h2` | 9bf4… |
  | `h3_carte_acces` | 4772… |
  | `h3_resultats` | 3cb6… |

- **ACAL520, pans non verrouillés.** `cmp 520_area-3_avant.json 520_area-3_apres.json` et `cmp 520_area-4_avant.json 520_area-4_apres.json` ne sortent rien : les fichiers sont identiques. C'est attendu (clause « octet pour octet »).
- **Captures relues par moi :**
  - R23 : `974_avec_noct`, `974_apres_utiliser`, `974_sans_tmy`, `874_raccordement_injectee`, `1299_06_apres_raccorder`, `1299_07_rechargement`, `1299_08_maquette` ;
  - R25 : `h3_carte_acces`, `h3_resultats`.
- **Sorties JSON relues :**
  - R23 : `a520.out`, `a974.out`, `a974b.out`, `a874.json`, `a874b.json`, `a1299c.json` ;
  - R25 : `S1..S4_resultat.json`, `s1.out`, `prep1.out`, `x6.out`, `h1/h2/h3.out`, `RESTAURATION.out`.

## Synthèse

| id | trace | verdict | clause par clause | manque / geste exact |
|---|---|---|---|---|
| ACAL520 | R23 (+ lot19-e, R17, R3) | **COCHABLE** | Les trois gestes refusés avec « Pan 1 verrouillé… », Pan 2 éditable et le déverrouillage qui rétablit étaient déjà acceptés au lot 19-e. Les deux clauses manquantes sont vues en R23 (`a520.out`). Le verrou survit à l'enregistrement : « Enregistré à 16:44 », `area-2 verrouille=true`, cadenas actif après rechargement. Un pan non signalé reste identique octet pour octet : area-3 (455 o) et area-4 (2904 o) identiques, confirmé par `cmp`. Remise en état faite. | — |
| ACAL974 | R23 (+ lot19-e) | **NON COCHABLE** | Vu à l'écran (`974_avec_noct`) : la proposition servie « Proposée — à confirmer : 4,18 °C / 72,59 °C (TMY + NOCT de la fiche) » et le bouton « Utiliser ces températures ». Vu : le clic remplit 4,18 / 72,59 sans enregistrer (`974_apres_utiliser`, « serveur inchangé : true »). Vu : sans TMY, « Température du site non établie : saisissez-la. », aucun bouton (`974_sans_tmy`, `a974b.out`). NON vu : « une saisie enregistrée n'est jamais remplacée ». Cette clause est rejouable et n'est couverte que par le test `SaisiesElectriques.test.jsx` l.162 « ACAL974 : une saisie enregistrée n'est jamais remplacée, aucune proposition ». | Copie 482 avec la fiche 256 à `noct_c` 45 : saisir 4,18 / 72,59, ENREGISTRER, recharger. Voir les valeurs gardées et aucune ligne « Proposée » ni bouton. Capture, puis remise de `noct_c` à null. (Le lot 19-e n'avait pas listé ce geste.) |
| ACAL874 | R23 | **NON COCHABLE** | Vu, chaque « ? » citant la valeur servie (`a874.json`, `a874b.json`) : élévation 0,656 %, marge 2,344 %, chutes DC 0,959 % et AC 0,656 %, longueurs 25 m / 30 m, sections 6 / 16 mm², puissance injectée 5,263 kVA (`874_raccordement_injectee.png`). NON vu, déséquilibre entre phases : la valeur reste « — ». Le motif donné par la trace (« faute de seuil société ») est FAUX. Le script `a874.mjs` remplit « Phases du branchement » = 1, donc le raccordement est monophasé, et `raccordement.py` l.887–895 rend alors `desequilibre_pct` None avec `MOTIF_RESEAU_MONOPHASE`. Le seuil ne concerne que le verdict, pas la valeur. NON vu : une alerte non bloquante avec sa valeur. | Copie 482 : mettre « Phases du branchement » à 3, recharger Raccordement et lire le « ? » du déséquilibre, qui doit citer `desequilibre_pct` servi. Provoquer une alerte non bloquante (verdict non conforme, par exemple marge ou limite réglée bas) et lire son « ? ». Captures, puis remise. |
| ACAL1299 | R23 | **NON COCHABLE** | Vu : l'écriture de l'affectation (`a1299c.json`). Avant, la source est automatique et les modules 25–32 vont en chaîne 1. Après « Modifier une chaîne », 26/27/28 vont en chaîne 2 avec la source « affectation manuelle ». « Raccorder automatiquement », confirmé par « Confirmer : effacer l'affectation manuelle », remet la source automatique et la chaîne 1. L'état est relu identique après rechargement. Vu : la pastille, la barre et la légende (`1299_07`). NON vu : le verdict FIDÈLE d'un relecteur frais, exigé par la « Preuve en direct ». La trace refuse elle-même de le prononcer et liste les écarts : pas d'imagerie, câbles ni onduleur, « Prêt à envoyer ? » avant le bloc Onduleur, bandeau jaune. La pastille « Câble côté panneaux 25 m » voisine « Longueur inconnue de la simulation » : il faut établir que les 25 m ne sont pas inventés. | Sur le calepinage 1 de la pile de recette, avec imagerie, capture 1440×900 dans l'état de la maquette `maquettes/Electrique.dc.html`, côte à côte, puis verdict FIDÈLE d'un relecteur frais. Sinon, arbitrage écrit du fondateur sur les écarts listés. |
| ACAL779 | R25 (+ R20) | **COCHABLE AVEC TEST NOMMÉ** : `test_conso_charges_additionnelles.py::DejaDansLesFacturesTest::test_case_decochee_ou_absente_inchangee` (l.161) | La case cochée à l'écran est déjà prouvée en R20. Le corps écrit en R25 par `setCharge` (`lib.mjs`) est copié de la copie 476 écrite à l'écran (véhicule, 40 km/j, 18 kWh/100 km, fenêtre 22–23 h). Avec `deja_dans_les_factures` = true, aucune énergie n'est ajoutée : en S2, `total_kwh` 6123,717 est égal à la base S1, `charges` [] et `total_charges_kwh` 0. La simulation aboutit (job 589). Un avertissement nomme la charge : « La charge n°1 (vehicule) est déjà comprise dans les factures… », dans `consommation.avertissements` et `avertissements`. Avec false, la charge compte (S3 : 8753,157, charges 2629,44, sans avertissement). La clause « false ou absente ⇒ inchangé octet pour octet » n'est pas rejouable contre le code d'avant. Le test l.161 la couvre (`assertEqual` absente == décochée). | Réserve : l'avertissement est lu dans la sortie servie, pas à l'écran. Son affichage relève d'ACAL780, hors périmètre. |
| ACAL693 | R25 (+ R22, lot19-g) | **NON COCHABLE** | Vu : la « Preuve en direct » sur une simulation neuve. En S1, `production.duree_de_vie.garantie` vaut `pct_a_10_ans` 91,5 et `pct_a_25_ans` 84,8, égaux à la fiche écrite (`prep1.out` « patch 200 91.5 84.8 3 »). Vu : le cas sans fiche en R22, et le motif « Aucun modèle de dégradation choisi… » à l'écran (`h3_resultats.png`). NON vu, alors que le Given l'exige : `simulation.annees_exploitation` saisi, un horizon et une source issus du `tableau_pluriannuel`, une projection pluriannuelle. En R25, `horizon_annees` est null et la projection n'a qu'une ligne. C'est rejouable (réglages société, D-ACAL-182, et la simulation aboutit). Le lot 19-g l'avait couvert par `DureeDeVieTest`, mais sa prémisse « simulation non rejouable » est tombée. Plusieurs modèles avec des garanties différentes : non joué. | Écrire les réglages société `simulation.annees_exploitation` = 25 (avec source) et `simulation.modele_degradation` = `lineaire`. Fiche 274 : dégradation 0,4 / 1,0 et garanties 91,5 / 84,8. Simuler la copie 488. Lire `horizon_annees` 25, `source_horizon`, `motif_omission` "" et une projection de N lignes. Restaurer. Pour plusieurs modèles : un deuxième module sur un deuxième pan si l'atelier le permet ; sinon `test_calx178_vieillissement.py::DureeDeVieTest::test_paires_differentes_aucune_retenue` (l.217+) peut couvrir cette clause seule. |
| ACAL722 | R25 (+ R22, lot19-g) | **NON COCHABLE** | Vu : sans fiche, l'étape est omise (R22). Vu en S1, simulation neuve : sans bandes, `diodes` est omise et non comptée (`a_renseigner` = ['niveau_irradiance']). Vu en S4 : `mismatch_ombrage` omise entraîne `diodes` omise, et le motif nomme le champ « Seuil d'accès solaire sous lequel un module est dérivé de sa chaîne » (`seuil_derivation_acces`). NON vu, alors que c'est la preuve principale : l'étape diodes calculée à la granularité des bandes. Il manque le réglage société `seuil_derivation_acces`, rejouable (D-ACAL-182). Ceci renverse le lot 19-g. | Écrire `simulation.seuil_derivation_acces` = 0,6 avec source. Remettre la fiche 274 à `sous_chaines_par_module` 3. Garder l'obstacle et les bandes 6×3 de la copie 488, puis simuler. Lire l'étape `diodes` (perte non nulle et calcul par bande) et `mismatch_ombrage` calculée. Restaurer. L'exemple exact à 9,09 % peut alors rester au test `test_acal_etape_diodes.py::ChaineAffineeParBande::test_exemple_a_trois_bandes_rend_9_09_pour_cent` (l.66) : le serveur impose un minimum de 3 modules, donc une chaîne de 2 n'est pas constructible. |
| ACAL724 | R25 | **NON COCHABLE** | Non joué : aucune simulation de la clause. Le blocage cité est le même seuil société, qui est rejouable. Les tests `test_calx168_mismatch_ombrage.py::test_un_module_equipe_sur_trois_ne_perd_plus_rien` (l.333), `::test_chaine_mi_equipee_garde_une_perte_entre_les_deux` (l.347) et `::test_produit_du_document_equipe_tout_sauf_les_lignes_false` (l.354) existent, mais ne suffisent pas pour une clause rejouable. | Avec le seuil écrit (voir 722), poser à l'écran les drapeaux d'optimiseur (ACAL725) sur les modules ombragés de la copie 488, puis simuler. Lire l'excédent de `mismatch_ombrage` (0 % pour une chaîne dont le module faible est équipé, perte intermédiaire pour une chaîne mi-équipée) et constater que la carte ACAL712 disparaît. Restaurer. |

## COCHABLE
- **ACAL520** : `preuves-R23.md`, avec `a520.out`, `520_area-3_*` et `520_area-4_*`. Les autres clauses sont prouvées par `verification-preuves-lot19-e.md` (R17, R3).
- **ACAL779** (avec test nommé) : `preuves-R25.md` (S1, S2 et S3 `_resultat.json`) et `preuves-R20.md` (geste de la case). Test nommé : `test_conso_charges_additionnelles.py::DejaDansLesFacturesTest::test_case_decochee_ou_absente_inchangee`, existence vérifiée, exécution non vérifiée.

## NON COCHABLE

| id | geste manquant |
|---|---|
| ACAL974 | Une saisie enregistrée n'est jamais remplacée, à rejouer à l'écran. |
| ACAL874 | Déséquilibre en triphasé et alerte non bloquante, chacun avec son « ? ». |
| ACAL1299 | Verdict FIDÈLE d'un relecteur frais sur la pile de recette. |
| ACAL693 | Horizon et projection avec réglages société. |
| ACAL722 | Étape diodes calculée avec `seuil_derivation_acces`. |
| ACAL724 | Optimiseurs avec seuil, et simulation. |

## Défauts d'écran réels révélés
1. **Carte « Accès solaire (année entière) » : nombre de modules faux.** Elle affiche « moyenne du pan 98,7 % sur 13 module(s) » alors que le pan porte 6 panneaux et 6 valeurs servies `[0.9344, 0.9642, 0.9795, 0.9875, 0.9924, 1]`, dont la moyenne vaut environ 97,6 %. Vu dans R25 `h1.out`, `h2.out`, `h3.out` et `h3_carte_acces.png`. Le texte est produit par `apps/web/src/scripts/roofPro11/shadingUi.ts::renderSolarAccess` (l.1233–1256, `s.count` et `s.average` de `solarAccess()`). Cause racine non investiguée.
2. **Raccordement monophasé : le motif d'omission du déséquilibre est faux.** Il dit « le déséquilibre est publié, aucun verdict… Réglez « Seuil… » » alors que la valeur est « — ». La vraie raison (réseau monophasé) est masquée (`a874b.json`). En cause : `backend/django_core/apps/calepinage/services/raccordement.py::_verdict_desequilibre` (l.976–983) prend `MOTIF_SANS_SEUIL_DESEQUILIBRE` dès que le seuil est None et ignore le motif monophasé reçu.
3. **Bulle de raccordement tronquée.** Après « Raccorder automatiquement », la bulle « Chaînes formées, mais à revoir : Rapport de puissance… » se pose sur la note « Imagerie satellite indisponible » et coupe « kW de l'onduleur ». Le panneau droit reste sur l'éditeur (R23 `1299_06_apres_raccorder.png`).
4. **« Modifier une chaîne » : sélection multiple sans indice.** Deux clics simples ne retiennent qu'un module, et aucun indice à l'écran ne dit qu'il faut Shift-clic ou glisser (observation R23 ; je n'ai pas vu de capture dédiée).
5. **Erreurs console.** Deux erreurs 403 à chaque ouverture (`a1299c.json` « errs », ainsi que les sorties a520 et a974). Non investiguées.

## Non couvert
- Aucun test exécuté (pas de Django dans le Python par défaut).
- Captures non ouvertes :
  - R23 : `874_cheminement_0..5`, `874_raccordement_0..3/final`, `1299_01..05` ;
  - R25 : `h1_avant`, `h1_apres`, `h2`, `x1.png`.
- État final de la copie 482 (R23) : non relu indépendamment. Il n'est connu que par la trace et `a1299c.json` (« reload » en automatique).
- Restaurations : la fiche 256 est relue null (`a974.out`, `a974b.out`) et la fiche 274 aussi (`RESTAURATION.out`, seule `date_mise_a_jour` diffère). Les leads orphelins 1756 à 1758 ne sont pas vérifiés.

## Remarques OPTIONNELLES
- **ACAL520 : dérive des coordonnées du pan verrouillé.** Le diff de `520_layout_avant` et `520_layout_apres` montre `cx` et l'origine des panneaux du pan verrouillé area-2 qui dérivent d'environ 1e-10 à l'enregistrement. La clause ne porte que sur les pans non signalés, donc ce n'est pas une non-conformité. À surveiller si une comparaison octet pour octet est un jour attendue sur le pan verrouillé.
- **ACAL1299 : pastille contradictoire.** « Câble côté panneaux 25 m » est affiché à côté de « Longueur inconnue de la simulation : la perte de ce câble y est supposée… » (`resumeRaccordement.js::provenanceLiaisonDc`, `source_dc` = 'defaut'). La lecture est ambiguë : 25 m saisi au tronçon, mais pas encore simulé.
- **ACAL974 / ACAL1549 : détail de calcul absent.** La proposition par NOCT n'affiche pas le détail servi (41,34 + (45 − 20) × 1000/800), alors que le cas PVGIS l'affiche (`SaisiesElectriques.jsx` l.181–182).
- **`h3_resultats` : ligne répétée.** « La météo est au pas de 60 min… × 8 » est répétée dans « Ce qui manque encore ».
- **R25 : charge écrite par l'API.** Pour ACAL779, la charge est écrite par l'API et la simulation lancée par l'API. C'est accepté parce que le corps est celui de l'écran (R20). Un rejeu entièrement à l'écran serait plus net.
