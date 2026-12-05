# Vérification des preuves R18 et R20 (lot 19-f) — 2026-12-05

Vérificateur indépendant, en lecture seule. Repo : worktree `calepinage-l5-lot-11-22be67` (dev-lot19, 4de522d6d).
Traces jugées :
- `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R18.md`
- `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R20.md`

Les sorties et les captures ont été ouvertes sous `C:/dev/taqinor-pile-revue/tmp/preuves/R18|R20/`. Les textes des tâches viennent de `docs/plans/PLAN_AUDIT_CALEPINAGE.md`, aux lignes 1175, 1193, 1184, 1170, 1220, 1221, 1211, 1118, 924, 1454, 1457, 1459, 776, 784 et 988.

**Règles appliquées**
- **D-ACAL-183.** Chaque clause du « fini quand » doit être vue à l'écran ou dans la sortie servie, ou couverte par un test NOMMÉ. Le test nommé ne compte que si la clause n'est pas rejouable à l'écran.
- **D-ACAL-182.** Le relecteur peut écrire les réglages société et le catalogue de la pile de revue. Une clause sautée faute de produit au catalogue ou de réglage est donc rejouable, et la tâche est PAS COCHABLE.
- **Fidélité.** Pour ACAL1295, 1298 et 1300, PROCHE n'est pas FIDÈLE. D-ACAL-179 et D-ACAL-190 ne couvrent pas ces trois tâches : D-ACAL-179 vise 1727, 1958, 1803 et 1986, et D-ACAL-190 vise 1282 à 1285. Aucune décision « écran fait foi » (D-ACAL-195 à 200) ne les vise non plus.

**UN SEUL TEST A ÉTÉ EXÉCUTÉ PAR MOI :** `cd frontend && node --test src/features/calepinage/langageVisuel.test.mjs`, qui donne 9 pass et 0 fail. Les autres tests cités existent (Grep). Qu'ils passent n'est PAS vérifié.

## Fichiers cités : présence et contenu
- Tous les fichiers cités par R18 et R20 existent et aucun n'est vide.
- **Paires identiques octet pour octet (md5)**, qui ne prouvent donc pas deux états :
  - `ACAL678_01.png` = `ACAL678_02.png`
  - `ACAL678_03.png` = `ACAL678_04.png`
  - `a6_elec_clair.png` = `a6_elec_clair_bas.png`
  - `a6_elec_sombre.png` = `a6_elec_sombre_bas.png`
  - `mq_Electrique_clair.png` = `mq_Electrique_sombre.png` : la maquette sombre n'a pas été rendue.
- **R20 `a7.json` :** la mesure DOM du panneau « Postes de pertes » cherche `cal-panneau-postes-pertes`, un testid absent de `frontend/src/features/calepinage/atelier/PanneauPertes.jsx`. La mesure est donc vide. Les textes cités par la trace ne sont pas dans `a7.json`, seulement sur les captures.
- **R20 `a9*.json` :** le bloc vaut `[]`. Le bloc de refus n'apparaît que sur les captures.

## Synthèse

| id | trace | verdict | clause par clause | manque / geste exact |
|---|---|---|---|---|
| ACAL647 | R18 | **COCHABLE** | **Seuil vide** (`ACAL647_01_seuil_vide.png`) : ni phrase, ni bouton.<br>**Seuil 0,988, source « saisie »** (`_02_seuil_saisi.png`, relue) : « 6 modules ombrés pourraient recevoir un optimiseur » et le bouton « Les équiper ».<br>**Après le clic** (`_03_equipes.png`) : plus de phrase, et les modules sont marqués « oui ».<br>**Serveur** (`ACAL647_a.out`) : le GET de `affectation_manuelle` montre `optimiseur:true`, avec chaîne, MPPT et onduleur conservés. | **Réserves (non bloquantes) :**<br>- Le seuil a été posé par PUT API, pas depuis l'écran Réglages.<br>- La sortie GET est coupée à 400 caractères : on voit 3 modules sur 6. |
| ACAL678 | R18 | PAS COCHABLE | **Vu par l'API seulement :** l'alerte « Chaîne 1 : boucle de 9,8 m² … » est dans `ACAL678_a.out` (evaluer-electrique).<br>**Liste d'alertes de l'atelier :** l'alerte est absente. `ACAL678_01` = `_02` et `_03` = `_04` (md5), et `678_c` est identique avec et sans limite.<br>**Onglet Verdict** (`ACAL678_limite3_Verdict.png`, relu) : on y voit seulement la ligne ACAL685 « — au-dessus ».<br>**Non vus :**<br>- le libellé « Surface maximale d'une boucle de chaîne » en m² dans les Réglages ;<br>- le verdict « alerte » avec `publiable` inchangé. | **Défaut d'écran à corriger d'abord :** l'alerte de boucle doit figurer dans la liste de `AffectationChaines`.<br>**Puis rejouer :**<br>1. Régler la limite à 3 m² depuis l'écran Réglages et lire le libellé.<br>2. Cliquer sur « Raccorder ».<br>3. Lire l'alerte dans la liste.<br>4. Lire le verdict « alerte » et `publiable` inchangé. |
| ACAL664 | R18 | PAS COCHABLE | **Avant le PATCH :** `non_verifiable`, « la fiche ne publie ni début ni pente ».<br>**Après le PATCH** (début 30, pente 2), sur `ACAL664_01_verdict.png` (relu) : ok, « 41 °C : 3,9 kW (77 %) ». Le chiffre est cohérent avec `core/electrique/onduleurs.py::puissance_a_temperature` pour T ≈ 41,4 °C sur 5 kW.<br>**Non vu :** la valeur exacte de T2m. | **Geste :**<br>1. Fixer début = 50 et lire 100 %.<br>2. Lancer un cas sans température d'air pour lire le motif « température d'air non connue » (`services/declassement_onduleur.py` l.58–64), ce qui est rejouable.<br>3. Remettre la fiche en état. |
| ACAL636 | R18 | PAS COCHABLE | Aucun tronçon : le tracé n'a pas été exécuté (organe non posé). | **Geste :**<br>1. Poser l'onduleur ou l'organe sur le pan, puis « Proposer le tracé ».<br>2. Comparer la section avec un facteur de regroupement de 0,8, puis sans facteur.<br>3. Remettre en état. |
| ACAL723 | R18 | PAS COCHABLE | Non jouée, faute d'un optimiseur au catalogue. D-ACAL-182 permet d'en créer un. | **Geste :**<br>1. Créer un produit optimiseur.<br>2. Marquer 2 modules.<br>3. Simuler et lire l'effet.<br>4. Supprimer le produit. |
| ACAL724 | R18 | PAS COCHABLE | La simulation (job 574) n'a jamais fini (`sim.log`, environ 430 s). Seul « Les équiper » est vu. | Faire aboutir une simulation sur la pile, puis lire la clause de résultat. |
| ACAL714 | R18 | PAS COCHABLE | **Seuil vide :** « Retrait proposé : aucun seuil réglé… » est vu (le texte existe dans `apps/web/src/scripts/roofPro11/shadingUi.ts:680`).<br>**Seuil 0,6 :** stocké par PUT.<br>**Non vus :** la ligne « Retrait proposé » et le bouton « Retirer ces modules ». | **Geste :**<br>1. Dessiner un obstacle qui ombre des modules sous 60 %.<br>2. Lire « Retirer ces modules », qui ne doit viser que ces modules.<br>3. Remettre en état. |
| ACAL562 | R18 | PAS COCHABLE | Seule la partie API est vue : PUT de `retraits_par_arete`, puis relecture. La clause est rejouable à l'écran, donc le test nommé `test_retrait_societe_reduit_le_compte_moteur` ne suffit pas. | **Geste :**<br>1. Tracer un pan.<br>2. Lire les retraits marqués « société ».<br>3. Vérifier qu'une arête déjà saisie reste intacte. |
| ACAL495 | R18 | PAS COCHABLE | Les deux corps envoyés par PUT étaient invalides : nature « obstacle », puis côté « droit ». La validation est vue, mais aucun gabarit n'a été créé ni appliqué. | **Geste :**<br>1. Créer une bande valide, par exemple nature INTERDITE, côté nord, 1,2 m, avec une source.<br>2. L'appliquer depuis « Gabarit réglementaire » dans l'atelier.<br>3. Lire la zone sur le pan.<br>4. Remettre en état. |
| ACAL1295 | R20 | PAS COCHABLE | **Écart :** PROCHE, et aucune décision ne couvre l'écart.<br>**Défaut vu :** dans `a3.json`, après le clic sur « Au mieux », on lit `auto=false` et `landscape=true`.<br>**Sens de pose :** il est sous la ligne de flottaison à 900 px (`a5_panneaux_clair_haut.png`, relue), poussé par « Retirer un panneau ». | Corriger « Au mieux » et la position de « Sens de pose », puis refaire la capture comparée à `mq_Panneaux_*`. |
| ACAL1298 | R20 | PAS COCHABLE | **Écart :** PROCHE.<br>**Non vus :**<br>- l'alerte d'ombre ;<br>- la pastille à 4 chiffres.<br>**Non joué :** le changement de panneau. | **Geste :**<br>1. Jouer le changement de panneau.<br>2. Lire l'alerte d'ombre et la pastille.<br>3. Obtenir FIDÈLE. |
| ACAL1300 | R20 | PAS COCHABLE | **Écart :** PROCHE.<br>**Non joué :** « Voir » n'a pas été cliqué.<br>**Défaut vu :** l'ordre est inversé par rapport à la maquette.<br>**Maquette sombre :** non rendue (md5 identique à la maquette claire). | Corriger l'ordre, cliquer sur « Voir », rendre la maquette sombre et comparer. |
| ACAL428 | R20 | **COCHABLE AVEC TEST NOMMÉ** | **Postes de pertes :** vu en clair et en sombre (`a7_postes_clair.png` et `a7_postes_sombre.png`, relues). Aucun bloc blanc n'apparaît dans la partie visible.<br>**Autres onglets :** vus dans lot17-f.<br>**Clause « aucune classe héritée nulle part »** (non rejouable à l'écran) : couverte par `frontend/src/features/calepinage/langageVisuel.test.mjs` « ACAL479 : aucune classe héritée du site public, nulle part, sans exception ». **Je l'ai exécuté : 9/9 pass.** | **Réserves :**<br>- La mesure DOM de `a7.json` est vide (testid absent).<br>- Seul le haut du panneau est visible sur les captures. |
| ACAL432 | R20 | PAS COCHABLE | Le refus 400 « Approbation » n'a pas été joué. Dans `a9.json`, le bloc vaut `[]`. | **Geste :**<br>1. Mettre `presets.approbation_exigee` à vrai (D-ACAL-182).<br>2. Cliquer sur « Générer le devis ».<br>3. Lire « Approbation » dans `cal-devis-refus`.<br>4. Remettre en état. |
| ACAL779 | R20 | PAS COCHABLE | Le job de simulation 568 est resté « perimee ». | **Restent à lire :** l'aboutissement de la simulation, l'absence d'énergie ajoutée et l'avertissement nommé. |

**Remise en état R18 :** confirmée par `RESTAURATION.out`. Les 14 sections sont identiques et `fiche_diff` ne diffère que par `date_mise_a_jour`.

## Liste finale des tâches COCHABLES
- ACAL647 : `preuves-R18.md`
- ACAL428 : `preuves-R20.md`, avec le test nommé `langageVisuel.test.mjs` « ACAL479 … » (exécuté, 9/9 pass)

## Tâches PAS COCHABLES (13)
- **R18 (7) :** ACAL678, 664, 636, 723, 724, 714 et 562.
- **R18, suite (1) :** ACAL495.
- **R20 (5) :** ACAL1295, 1298, 1300, 432 et 779.

Les gestes exacts sont dans la synthèse.

## Défauts d'écran réels révélés par les traces
1. **Alerte de boucle de câblage absente** de la liste d'alertes après « Raccorder ». Elle est pourtant servie par `evaluation_electrique` (`services/electrique.py` l.2259–2263). Fichier probable : `frontend/src/features/calepinage/plan/AffectationChaines.jsx::alertesDuRaccordement` / `verdict?.alertes`.
2. **« Au mieux » n'est jamais enfoncé** : le clic se résout en Paysage. Fichiers probables :
   - `frontend/src/features/calepinage/atelier/coque/etapes/EtapePanneaux.jsx::SENS_DE_POSE`, avec la valeur liée à `etat.orientation` (l.675) ;
   - `apps/web/src/scripts/roof-tool-pro11.ts`, l.3101 `effOrient`.
   La cause racine n'est pas confirmée.
3. **Deux messages contradictoires :** « Les équiper » enregistre aussitôt, alors que « Enregistrer l'affectation manuelle » reste grisé avec « aucune proposition manuelle en cours ». Fichier probable : `plan/AffectationChaines.jsx`.
4. **Sous-formulaire « Ajouter une charge à venir » sans style.** Fichier probable : `apps/web/src/scripts/roofPro11/chargesAvenir.ts`.
5. **« Sens de pose » sous la ligne de flottaison à 900 px**, poussé par « Retirer un panneau ». Fichier probable : `EtapePanneaux.jsx`.
6. **Pastille à 4 chiffres absente** (ACAL1297). Fichier probable : BuilderCarte.
7. **Étape Électrique éloignée de la maquette.** Fichier probable : `electrique/EtapeElectrique.jsx`. Écarts relevés :
   - l'ordre est inversé ;
   - les lignes bonnes sont repliées ;
   - un sélecteur Batterie a été ajouté ;
   - « Câble côté panneaux » manque ;
   - les pastilles de chaîne sont blanches au lieu de violettes.
8. **4 à 6 erreurs 403 en console** à chaque chargement de l'atelier (non étudiées).
9. **« dupliquer » renvoie 409** sur un lead qui a déjà un calepinage.

**Environnement :** sur la pile de revue, la simulation n'aboutit jamais (jobs 568 et 574). C'est ce qui bloque ACAL724 et ACAL779.

## Non couvert
- Je n'ai exécuté aucun test cité autre que `langageVisuel.test.mjs`.
- Je n'ai pas vérifié la valeur exacte de T2m pour ACAL664.
- Je n'ai pas confirmé la cause racine de « Au mieux » par exécution.

## Remarques OPTIONNELLES
- Pour ACAL647, poser le seuil depuis l'écran Réglages plutôt que par PUT renforcerait la preuve.
- Les scripts de preuve devraient refuser deux captures identiques (md5) quand elles sont censées montrer deux états.
- Ajouter le testid `cal-panneau-postes-pertes` à `PanneauPertes.jsx` rendrait la mesure DOM de R20 réelle.
