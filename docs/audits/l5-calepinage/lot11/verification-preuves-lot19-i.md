# Vérification des preuves R24 (lot 19-i) — 2026-12-05

Vérificateur indépendant, en lecture seule. Repo : worktree `calepinage-l5-lot-11-22be67` (dev-lot19, 9484cbe58).
Trace jugée : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R24.md` (non suivie par git au moment de la vérification), combinée aux traces antérieures des mêmes tâches : `preuves-R16.md`, `R17.md`, `R18.md`, `R19.md`, `R23.md` (et `R8.md` pour ACAL686), et aux gestes manquants listés dans `verification-preuves-lot19-e.md` et `-f.md`.

Les sorties et les captures ont été ouvertes sous `C:/dev/taqinor-pile-revue/tmp/preuves/R24/` (et `R16/`, `R17/`, `R18/`, `R23/`). Les textes des tâches viennent de `docs/plans/PLAN_AUDIT_CALEPINAGE.md`, aux lignes 924 (495), 962 (686), 1012 (859), 1118 (562), 1126 (572), 1211 (714) et 1322 (874). Pour chaque tâche, j'ai lu le « fini quand », la « Preuve en direct » et le Given/Then.

**Règles appliquées**
- **D-ACAL-183** (`docs/audits/decisions.yml` l.6738, `reponse: preuve_ecran_plus_test_nomme`). Chaque clause du « fini quand » et de la « Preuve en direct » doit être vue à l'écran. Un test NOMMÉ ne couvre qu'une clause impossible à rejouer à l'écran, et la preuve principale doit être à l'écran. Une phrase lue seulement dans le DOM ou l'API, sans capture qui la montre, ne suffit pas. Les autres clauses du Then sont notées en réserve.
- **D-ACAL-182.** Le relecteur peut écrire les réglages société et le catalogue de la pile de revue. Une clause sautée faute de réglage est donc rejouable.
- **Simulation.** La simulation dépasse le délai sur cette pile. Le balayage `s859.out` (`[]`) montre qu'aucun des 200 calepinages n'a d'écart PVcalc mesuré. Une clause qui exige un écart mesuré n'est donc pas rejouable aujourd'hui.

**AUCUN TEST N'A ÉTÉ EXÉCUTÉ PAR MOI.** Les tests cités existent (Grep). Qu'ils passent n'est PAS vérifié.

## Fichiers cités : présence, contenu, md5
- **Présence :** tous les fichiers cités par R24 existent et aucun n'est vide (`ls -la`). Le plus petit est `s859.out`, qui contient `[]` (2 octets, voulu).
- **md5 :** les 24 captures R24 ont toutes des md5 distincts, en particulier :
  - `572_01` ≠ `_02` ≠ `_03` ≠ `_04` ;
  - `495_01` à `_05` ;
  - `714_02` ≠ `_03` ≠ `_04` ;
  - `562_02_trace_pente2` ≠ `562_04_trace_apres_plat`.
  Aucune paire n'est identique.
- **Captures relues par moi :**
  - R24 : `572_03`, `572_04`, `495_01`, `495_04`, `714_03`, `714_04` et `686_01` ;
  - R16 : `572_masse_avec` ;
  - R17 : `c4_obs`.
- **Contre-vérification de lot19-e :** `R17/c4_obs.png`, qui fondait la clause « sans réglage » d'ACAL714 dans lot19-e, NE MONTRE PAS la carte d'accès solaire. Le panneau de droite affiche la face du pan et les obstacles, avec le toast « Obstacle ajouté ». La phrase « Retrait proposé : aucun seuil réglé… » n'existe que dans le texte DOM de `R18/ACAL714_a.out`, sur un pan qui n'a aucun module (« Ombrage par module : non calculé (aucun module posé sur ce pan) »), et aucune capture ne la montre.
- **R16 `a859.out` :** il ne contient ni « Plan de masse », ni « pièce(s) à fournir », ni 409 (grep vide). La clause « dossier » qu'affirme R16 ne repose donc sur AUCUN fichier : la trace dit elle-même que la capture a été « écrasée ».

## Synthèse

| id | traces | verdict | clause par clause | manque / geste exact |
|---|---|---|---|---|
| ACAL572 | R16 + R24 | **COCHABLE** | **(1) « Bande de rive 1,2 m — notice K2 » retrouvée après rechargement :**<br>- `572_03` (relue) : champ « Largeur de la bande de rive (m) » = 1.2, source « notice K2 » ;<br>- `a572.out` : `apres reload ["1.2","notice K2"]` et « Réglages de lestage enregistrés. ».<br>**(2) Section `zones` de vent intacte :**<br>- `zones` peuplée AVANT la saisie (PUT `R24-A`, deux paramètres sourcés, `572_lestage_avant.json`) ;<br>- après la saisie à l'écran : `zones octet pour octet: true ; zone_par_defaut: true` ;<br>- `572_lestage_apres.json` = avant + `zones_de_pose` seulement.<br>C'est le geste que demandait lot19-e.<br>**(3) `#lestage-<clé>` ouvre la ligne :** `572_04` (relue) montre le champ encadré en tête d'écran ; `deeplink {"focus":true,"haut":124}`.<br>**Preuve en direct, « Masse & lestage ne change pas » :** R16, `572_masse_avec.png` (relue) et la comparaison de texte. | **Réserves :**<br>- La section `zones` a été écrite par PUT. C'est voulu : sa saisie est hors périmètre (CALX361).<br>- La clause du Then « valeur sans source refusée sous sa ligne » n'a été rejouée par aucune trace.<br>- Remise en état : `lestage {}` relu identique. |
| ACAL495 | R24 | **COCHABLE** | **Bande créée À L'ÉCRAN avec largeur et source :**<br>- `a495.mjs` remplit nature INTERDITE, côté nord, 1.2 et la source ;<br>- `zt_apres` : `genre: bande`, sans `forme`, `largeur_m 1.2`, source « Arrêté n° 2026-14, art. 7 (essai R24) ».<br>**Sans source :** refus sous « Source ». `495_01` (relue) montre le message rouge juste sous le champ Source.<br>**Atelier rouvert ⇒ « Gabarit réglementaire » la propose, puis pose :**<br>- `495_04` (relue) : liste « Bande coupe-feu R24 — Arrêté n° 2026-… », bouton « Poser une zone depuis ce gabarit » et toast « Zone « Bande coupe-feu R24 » posée (…) » ;<br>- après « Enregistrer », `GET layout/` (`495_layout_apres.json`) porte `exclusionZones[0]` INTERDITE et sourcée ;<br>- j'ai recalculé les sommets : bande d'environ 1,19 m (Δlat 1,07e-5°) sur environ 54,7 m (Δlng 5,69e-4° à 30°), ce qui colle à l'arête nord de 55,0 m du grand pan.<br>**Suppression :** `495_05` ; `zones_types` est identique à la sauvegarde (`RESTAURATION.out`). | **Réserves :**<br>- « Sans largeur ⇒ refus sous Largeur de la bande » n'est pas rejoué, et aucun test nommé ne le couvre (Grep : seuls `sans source : le refus se pose sous « Source »` l.153 et `polygone : lecture seule…` l.168 existent).<br>- La bande n'est pas distinguable sur la capture au zoom de `495_04` ; c'est le layout servi qui la situe. |
| ACAL714 | R18 + R24 (+R17) | NON COCHABLE | **(2) Avec seuil 0,6 :** vu. `714_03`, puis `714_04` (relue) :<br>- « dont 12 sous le seuil de votre société (60 %) » ;<br>- « Modules visés : nº12 … nº5 » et le bouton « Retirer ces modules » ;<br>- après le clic : 45 → 33 panneaux dans l'en-tête, et le toast « 12 module(s) retiré(s) ».<br>Les modules visés sont bien ceux sous 60 % : les 3 restants ont une moyenne de 76,6 % et un maximum de 79,1 %, donc un minimum ≥ 71,6 %.<br>L'obstacle de 8 m donne « 0 module sous le seuil » et `btn: 0` (`a714b.out`).<br>**(1) Sans réglage, AUCUN retrait et la carte reste : NON VU À L'ÉCRAN.**<br>- `R17/c4_obs.png` ne montre pas la carte (voir plus haut) ;<br>- `R18/ACAL714_a.out` n'est qu'un texte DOM, sur un pan sans module, où l'absence de proposition est triviale.<br>**Preuve en direct, « saisir 0,6 dans Réglages simulation » :** le seuil a été posé par PUT (`m714.mjs`, comme en R18), et non depuis l'écran. | **Geste :**<br>1. Sur la copie 489, seuil vide, poser le même obstacle de 30 m et capturer la carte d'accès (moyenne, minimum, maximum) avec « Retrait proposé : aucun seuil réglé par votre société (Réglages › simulation) », sans bouton.<br>2. Saisir 0,6 dans Réglages › simulation À L'ÉCRAN, rouvrir l'atelier et capturer la proposition.<br>3. Remettre le seuil à vide. |
| ACAL686 | R8 + R24 | NON COCHABLE | **Avec norme ⇒ bandeau vide :** vu en R8 (`ACAL686_02_onglet_schema.png`, d'après lot19-e ; je ne l'ai pas relue).<br>**Sans norme ⇒ le bandeau nomme les 4 organes et « Norme électrique » :**<br>- dans le DOM, OUI : `a686.out` donne la phrase complète ;<br>- **à l'écran, NON** : `686_01` (relue) coupe la planche à droite. On lit seulement « …aucune norme électrique r », « (disjoncteur AC, compteur de production, TGBT, compteur du ». Le réglage « Norme électrique », « compteur du réseau » et « Côté alternatif non dessiné » ne sont pas visibles.<br>Dans le doute : NON COCHABLE. | **Geste (une capture) :** norme vidée, capturer le bandeau ENTIER. Utiliser « Exporter en PNG », le plein écran ou un défilement de la planche, puis remettre la norme.<br>La troncature de mise en page est hors périmètre de la tâche ; le texte, lui, doit être vu. |
| ACAL562 | R18 + R24 | NON COCHABLE | **Vus :**<br>- à la fermeture d'un pan en pente, l'égout reçoit 0,40 `societe` (`562_layout_apres_pente.json`, area-5 : 3 `inconnue` + `egout 0.4 societe`) ;<br>- un toit plat neuf reçoit 4 rives à 0,30 `societe` (area-7).<br>**NON vu :** le « fini quand » lui-même, un pan à 4 arêtes (2 rives, 1 faîtage, 1 égout) avec 3 retraits distincts. Cette clause est rejouable : `edgesUi.ts::setEdgeType` (l.239–246) pose le retrait société du nouveau type.<br>**« Arête déjà saisie intacte » :** l'atelier n'a aucun champ de saisie du retrait (texte de la tâche), donc la clause n'est pas rejouable à l'écran. Elle est couvrable par `apps/web/src/scripts/roofPro11/edges.test.ts` « une arête au retrait saisi reste intacte ; une arête inconnue n'en reçoit aucun et est comptée » (l.263).<br>**Défaut révélé (voir plus bas) :** area-6 (`562_layout_apres_plat.json`). | **Geste :**<br>1. Tracer un pan en pente.<br>2. Dans l'étape Toit, typer ses arêtes : 2 rives, 1 faîtage, 1 égout.<br>3. Lire à l'écran 0,30 / 0,30 / 0,20 / 0,40 marqués société, et enregistrer.<br>4. Relire `layout/`.<br>5. Remettre `degagements`.<br>Voir aussi le défaut 1. |
| ACAL874 | R19 + R23 + R24 | NON COCHABLE | **R23 (je n'ai pas relu ses captures, seulement vérifié qu'elles existent) :** élévation de tension 0,656 %, marge, puissance injectée, chutes DC et AC, sections et longueurs, chacune avec un « ? » qui cite la valeur.<br>**R24 :** seuil de déséquilibre réglé à 5. Pourtant `a874d.out` donne « Déséquilibre entre phases : — » et la bulle dit « valeur non publiée ».<br>**Jamais vus :**<br>- le déséquilibre avec une valeur ;<br>- une alerte non bloquante citant son motif (R23 : « NON vu »).<br>Ces deux clauses sont rejouables (catalogue et atelier). | **Geste :**<br>1. Faire une copie à ≥ 2 onduleurs monophasés sur un raccordement triphasé, puis lire le « ? » du déséquilibre avec sa valeur.<br>2. Provoquer une alerte non bloquante dans Verdict électrique et lire son « ? ».<br>3. Remettre en état. |
| ACAL859 | R10 + R16 + R23 + R24 | NON COCHABLE | **(1) Tolérance ⇒ « à régler » :** non rejouable aujourd'hui (aucun écart mesuré, `s859.out`). Couvrable par `backend/django_core/apps/calepinage/tests/test_pret_a_envoyer.py::ControlesDuResultatTest::test_ecart_hors_tolerance_saisie_a_regler` (l.692), dont la classe commence l.675.<br>**(2) Dossier incomplet nommé :** NON VU dans aucun fichier.<br>- R16 : capture écrasée, et `a859.out` ne contient pas « Plan de masse » ;<br>- R24 : seulement le 409 « Le pays de votre société n'est pas renseigné… » (`a859b.out`, `a859_get.out`).<br>Clause rejouable (D-ACAL-182). La preuve principale manque donc à l'écran. | **Geste :**<br>1. Poser `imagerie.pays` et déposer un gabarit jetable à une pièce obligatoire.<br>2. Ouvrir « Prêt à envoyer ? » et capturer « Pièces du dossier réglementaire — 1 pièce(s) à fournir », qui nomme « Plan de masse ».<br>3. Sauver `pret-a-envoyer/` dans un fichier.<br>4. Remettre le pays et supprimer le gabarit.<br>La tâche deviendra alors COCHABLE AVEC TEST NOMMÉ (`test_ecart_hors_tolerance_saisie_a_regler`). |

## Remise en état R24 (`RESTAURATION.out`, `restore.mjs` relus)
- `put 200`, `restore 200`. 13 sections sur 14 sont identiques à `SAUVEGARDE.json` (16:11, avant la première écriture) : lestage, zones_types, simulation, electrique_societe, norme_electrique, etc.
- **Une seule différence :** `degagements` vaut `{}` avant et `{"retraits_par_arete":[]}` après. `restore.mjs` met à `null` les clés absentes de la sauvegarde, et le service la normalise en `[]`.
- **Équivalence vérifiée :** `apps/web/src/scripts/roofPro11/retraitsSociete.ts::lireTableRetraits` rend une table vide dans les deux cas (`liste` absente ou `[]`). Aucun retrait n'est posé. L'écart est accepté.
- **Restent sur la pile, hors réglages :**
  - les leads 1760, 1761 et 1763 ;
  - les copies 486, 487 et 489 ;
  - le cos φ de la copie 487 ;
  - un brouillon serveur de la copie 489 (bandeau « Brouillon d'un autre poste »).

## Liste finale des tâches COCHABLES
- ACAL572 : `preuves-R24.md` (zones peuplées, rechargement, lien profond) + `preuves-R16.md` (Masse & lestage inchangé)
- ACAL495 : `preuves-R24.md`

## Tâches NON COCHABLES (5)
ACAL714, ACAL686, ACAL562, ACAL874 et ACAL859. Les gestes exacts sont dans la synthèse.

## Défauts d'écran réels révélés
1. **Retrait société faux après un changement de type de toit.** Après « en pente » → « toit plat », area-6 garde sur une arête devenue RIVE le retrait de l'ÉGOUT (0,40, marqué `societe`), alors que la table donne 0,30 pour la rive. Les 3 autres rives n'en reçoivent aucun (`562_layout_apres_plat.json`).
   - Cause lue dans le code : `apps/web/src/scripts/roofPro11/edges.ts::fusionnerAretesSaisies` (l.103–112) reporte `retraitM` et `retraitOrigine: 'societe'` sur le nouveau type déduit, sans le reposer. Son jumeau `edgesUi.ts::setEdgeType` (l.239–246), lui, le repose.
   - Constat dans le layout servi, pas sur une capture.
2. **Proposition de retrait périmée.** Après « Retirer ces modules », le bloc « Proposition — retirer les 12 module(s) … » et son bouton restent affichés avec les mêmes chiffres, alors que l'en-tête dit 33 panneaux et que « Ombrage par module » dit déjà « 3 module(s) sur 3 » (`714_04`, `a714d.out`). La ligne « moyenne du pan 42,3 % sur 15 module(s) » est elle aussi périmée. Fichier probable : `apps/web/src/scripts/roofPro11/shadingUi.ts::renderSolarAccess`.
3. **Planche du schéma unifilaire coupée à droite** dans le panneau latéral : le bandeau rouge sans norme est illisible au-delà d'environ 50 caractères par ligne (`686_01`).
4. **Panneau latéral de l'étape Panneaux qui déborde à droite** : « Zone préféré[e] », la liste « Gabarit réglementaire » et « Interdite — retirée du posable — le compte baisse » sont coupés (`495_04`).
5. **« ? » du déséquilibre trompeur** : il dit « valeur non publiée » alors que le seuil société est réglé, sans dire pourquoi la valeur manque. R24 l'attribue à un calepinage à un seul onduleur ; je n'ai pas vérifié cette cause (`a874d.out`).
6. **Brouillon « d'un autre poste »** proposé à l'ouverture des copies alors que c'est le même compte qui travaille (déjà vu en R8).

## Non couvert
- Je n'ai exécuté aucun test.
- Je n'ai pas relu les captures R23 d'ACAL874, ni `874_desequilibre_seuil.png`, `562_*.png`, `572_01/02`, `495_02/03/05`, `714_02` et R8 `ACAL686_02`.
- Je n'ai pas vérifié la cause « un seul onduleur » du déséquilibre absent.

## Remarques OPTIONNELLES
- R16 `572_masse_avec.png` : avec la bande de rive saisie, la carte « Feuille de lestage » dit « Aucun paramètre de lestage n'a été saisi ». C'est exact pour les dix paramètres globaux, mais ambigu pour l'utilisateur.
- Les scripts de preuve devraient toujours capturer l'état « sans réglage » avec le même obstacle que l'état « avec réglage » (cas d'ACAL714).
