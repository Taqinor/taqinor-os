# Vérification des preuves R27 (lot 20-c) — 2026-12-05

Vérificateur indépendant, en lecture seule. Repo : worktree `calepinage-l5-lot-11-22be67`.
Trace jugée : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R27.md` (non suivie par git).
Pièces lues : `C:/dev/taqinor-pile-revue/tmp/preuves/R27/`, plus `R19/a686.json`, `R19/a686_01.png`, `R22/b4_expert.txt`, `R24/s859.out` et `R26/S{A,B,C,D}_resultat.json`.
Code servi par la pile : `C:/dev/taqinor-pile-revue/code-555d628df` (pointeur `code-courant`). Pour `setEdgeType`, j'ai comparé ce code au worktree avec `diff` : il est identique.
Textes des tâches : `docs/plans/PLAN_AUDIT_CALEPINAGE.md`, l.1126 (572), 924 (495), 1211 (714), 962 (686), 1012 (859), 1121 (565), 1118 (562).

**Règles appliquées**
- **D-ACAL-183.** Chaque clause doit être vue à l'écran ou sur un résultat servi. Un test NOMMÉ ne remplace qu'une clause réellement impossible à rejouer.
- **D-ACAL-182.** Les réglages et le catalogue de la pile peuvent être écrits. Une clause qui n'exige que cela est rejouable.
- « Prouvée avec réserve » = NON COCHABLE, sauf si la réserve est fausse.

**AUCUN TEST N'A ÉTÉ EXÉCUTÉ PAR MOI.** J'ai vérifié par Grep que les tests cités existent, avec leur ligne. Je n'ai PAS vérifié qu'ils passent.

## Réserves antérieures sur ACAL572 et ACAL495 (`verification-preuves-lot19-i.md`, l.34-35)
- **ACAL572.** Réserve : « la clause du Then "valeur sans source refusée sous sa ligne" n'a été rejouée par aucune trace ».
  - **LEVÉE par R27.** `572_refus_sans_source.png` (relue) montre le message en rouge juste sous « Largeur de la bande de rive (m) ».
  - Le message vient du serveur. Le toast le cite sous sa forme de chemin, « Zones de pose.largeur bande rive m : … ». Le texte est celui de `services/lestage_zones.py` l.68.
  - `a572_495.out` : `lestage_avant "{}"` = `lestage_apres "{}"`.
- **ACAL495.** Réserve : « "Sans largeur ⇒ refus sous Largeur de la bande" n'est pas rejoué, et aucun test nommé ne le couvre ».
  - **LEVÉE par R27.** `495_refus_sans_largeur.png` (relue) montre « « Largeur de la bande » est obligatoire : aucune valeur par défaut n'est supposée. » sous le champ « Largeur de la bande (m) ».
  - Le texte est celui du serveur : `services/zones_reglementaires.py` l.120.
  - `zt_avant` = `zt_apres` = `{}`.
- **Pourtant, aucune des deux n'est cochable sans réserve.** En relisant TOUTES les clauses, j'ai trouvé dans chacune une autre clause du Then, rejouable, que lot19-i n'avait pas relevée et qu'aucune trace ne montre (voir la synthèse).

## Synthèse

| id | verdict | clause par clause (pièces ouvertes) | manque / geste exact |
|---|---|---|---|
| ACAL572 | **NON COCHABLE** | **Vus :**<br>- (R16 et R24, selon lot19-i) saisie, rechargement, `zones` intactes, lien profond, onglet Masse & lestage inchangé ;<br>- (R27) refus sans source sous sa ligne, avec le message du serveur.<br>**Jamais vu :** « sans `calepinage_gerer` lecture seule ». Grep de « lecture / gerer / commercial » dans les traces R* pour ACAL572 : 0 ligne.<br>**Cette clause est rejouable :**<br>- la pile a des comptes Commercial, Commercial responsable, Technicien et Technicien responsable (`comptes.txt`, rôles seulement) ;<br>- écrire un réglage de la société est réservé à `calepinage_approuver` (`apps/calepinage/permissions.py`, l.95-104), « à zéro titulaire par défaut hors Directeur/Administrateur » (l.39-45). | **Geste (une capture) :** se connecter en `anon_commercial` ou `anon_tech`, ouvrir `/calepinage/reglages#lestage`, puis capturer les champs désactivés sans le bouton « Enregistrer le lestage ».<br>Si ce compte ne peut pas ouvrir la page, la clause n'est pas rejouable. La tâche devient alors COCHABLE AVEC TEST NOMMÉ : `frontend/src/features/calepinage/reglages/ReglagesSimulation.test.jsx::« sans le droit de gérer : lecture seule, aucun bouton »` (l.1312, dans `describe('ACAL572 …')` l.1231). |
| ACAL495 | **NON COCHABLE** | **Vus :**<br>- (R24, selon lot19-i) une bande créée à l'écran, l'aller-retour, le refus sans source, la pose depuis « Gabarit réglementaire » après réouverture ;<br>- (R27) le refus sans largeur sous « Largeur de la bande ».<br>**Jamais vu :** « une entrée de genre `polygone` s'affiche en lecture seule (« contour tracé dans l'atelier »), supprimable ». Grep de `polygone` dans les traces : seul `preuves-P43.md` sort, et il porte sur ACAL1404.<br>**Cette clause est rejouable :** déposer une entrée polygone dans `zones_types` par PUT, ce que D-ACAL-182 permet. | **Geste (une capture) :**<br>1. Prendre un instantané, puis faire un PUT `zones_types` avec une entrée `genre: polygone` valide.<br>2. Ouvrir Réglages › Gabarits d'obstacle › Zones réglementaires : capturer la ligne en lecture seule « contour tracé dans l'atelier » avec son bouton Supprimer et sans champ éditable.<br>3. Remettre en état.<br>Test existant, qui ne suffit pas tant que la clause est rejouable : `ReglagesGabaritsObstacle.test.jsx` l.168. |
| ACAL714 | **COCHABLE SANS RÉSERVE** | **Sans seuil :**<br>- `a714.out` donne `seuil_avant "null"` ;<br>- `714_1_sans_seuil.png` (relue) montre la carte avec la moyenne 61,2 %, le minimum 33,8 % et le maximum 82,7 %, puis la ligne « Retrait proposé : aucun seuil réglé par votre société (Réglages › simulation) » ;<br>- `btn: 0`. Des modules étaient donc sous 60 % (minimum 33,8 %) sans qu'aucun retrait soit proposé.<br>**Seuil saisi À L'ÉCRAN :** `714_3_reglages_enregistre.png` (relue) montre 0.6, « Réglage société » et la référence. `seuil_apres` = `{valeur 0.6, source societe}`.<br>**Avec seuil, atelier rouvert :** `714_4_avec_seuil.png` (relue) montre :<br>- « dont 4 sous le seuil de votre société (60 %) » ;<br>- la proposition « Modules visés : nº2, nº3, nº4, nº5 » ;<br>- le bouton « Retirer ces modules » (`btn: 1`).<br>**Les modules visés sont bien sous CE seuil.** Je l'ai recalculé : (15 × 64,2 − 11 × 75,3) / 4 ≈ 33,7 %, ce qui correspond au minimum de 33,8 %. Les 4 modules sont donc tous au minimum, sous 60 %.<br>**Remise en état :** `RESTAURATION.out`, `simulation: true`. | — |
| ACAL686 | **COCHABLE SANS RÉSERVE** | **Sans norme :**<br>- `a686_a.out` : `norme_servie {"norme":null}` ;<br>- `686_e_planche_svg_entiere.png` (relue) est la planche exportée par le produit (`calepinage-497-schema-unifilaire.svg`, `a686e.out`).<br>Le bandeau se lit en entier : « choisissez-la dans « Norme électrique » des réglages… Côté alternatif non dessiné (disjoncteur AC, compteur de production, TGBT, compteur du réseau) : il dépend de la norme. »<br>On ne voit que des blocs panneaux, coffret DC, onduleur et terre : aucun bloc AC, aucun calibre.<br>**Avec norme, bandeau vide :**<br>- `R19/a686_01.png` (relue) : côté AC dessiné (TGBT, compteur de production, compteur ONEE), aucun bandeau en bas de planche ;<br>- `R19/a686.json` : 0 occurrence de « non calculés » ou « Côté alternatif ».<br>**Remise en état :** `norme_electrique: true`. | — |
| ACAL859 | **COCHABLE AVEC TEST NOMMÉ** | **Dossier incomplet nommé :**<br>- `859_pret_a_envoyer.png` (relue) montre « Pièces du dossier réglementaire — 1 pièce(s) à fournir » et « Régler dans Documents » ;<br>- `859_bulle_plan_de_masse.png` (relue) : la bulle nomme « Plan de masse » ;<br>- `859_pret.json` et `u859.out` : `dossier_pieces` vaut `a_regler`, avec `cause "Plan de masse"`.<br>**Tolérance ⇒ « à régler » : NON rejouée.** `ecart_pvgis` = `info` « Non comparé ». **La trace dit « PROUVÉE » : c'est trop dire.**<br>**Pourquoi cette clause ne se rejoue pas :** les 4 simulations de la pile (R26 SA, SB, SC, SD) portent toutes `validation.motif` « Écart non mesuré : le délai de la simulation était atteint avant la réponse de PVcalc ». R24 `s859.out` = `[]`.<br>**Ombrage omis ⇒ à régler :** vu ailleurs, `P27/e289.json` donne « Ombrage proche chiffré Omis… Régler dans Résultats ». Je l'ai lu par grep, sans ouvrir de capture. | **Test :** `backend/django_core/apps/calepinage/tests/test_pret_a_envoyer.py::ControlesDuResultatTest::test_ecart_hors_tolerance_saisie_a_regler`.<br>- La classe est à la l.675, le test à la l.692.<br>- Il porte la clause : `hors_tolerance` + `tolerance_pct 5.0` ⇒ `a_regler`, et `dans_la_tolerance` ⇒ `ok`. |
| ACAL565 | **COCHABLE SANS RÉSERVE** | **Le PDF sort :**<br>- les 4 paramètres ont été saisis À L'ÉCRAN et relus (`r565.out`, « Réglages de lestage enregistrés. ») ;<br>- le système `toit_plat_leste` a été créé (`s565.out`, 201) ;<br>- `565_3_documents_bouton.png` (relue) : carte « Plan de lestage — PDF — Aperçu / Télécharger » ;<br>- `t565.out` : un fichier téléchargé, `…plan-lestage.pdf`.<br>**Le PDF lui-même (ouvert) :**<br>- format A3 paysage : MediaBox 1190,55 × 841,89 pt ;<br>- contour, modules en trois teintes avec légende, lest inscrit sur chaque module hors centre : 4 × 30 kg et 5 × 15 kg ;<br>- totaux par zone : 6 + 5 + 4 = 15 modules, 75 + 120 = 195 kg ;<br>- mention « valeurs saisies par …, référence … — non calculées » avec les quatre sources ;<br>- aucun montant.<br>**Refus motivé sinon :** `R22/b4_expert.txt` donne « Paramètre(s) de lestage non saisi(s) : … (Réglages › Lestage) » sur la carte.<br>**Remise en état :** `lestage: true`, `catalogue_identique: true`. | — |
| ACAL562 | **NON COCHABLE : défaut produit confirmé** | **Vus :**<br>- `p562b.out` et `562_layout_fermeture.json` : à la fermeture, l'égout reçoit 0,4 `societe` et 3 arêtes `inconnue` n'en reçoivent aucun ;<br>- la ligne d'état le dit, d'après la trace (je n'ai pas ouvert `562_3`).<br>**Non obtenu : le « fini quand ».** `562_layout_aretes_typees.json`, area-5 : faîtage et deux rives sont `manuel: true` **sans `retraitM`**, et seul l'égout a 0,4. `p562e.out` relit le même état. | Corriger le produit (voir le défaut 1), puis rejouer : typer 2 rives et 1 faîtage, lire 0,3 / 0,3 / 0,2 / 0,4 `societe`, relire `layout/`.<br>« Arête saisie intacte » : l'atelier n'a pas de champ pour saisir un retrait, la clause n'est donc pas rejouable. Elle est couvrable par `apps/web/src/scripts/roofPro11/edges.test.ts` « une arête au retrait saisi reste intacte ; … » (l.263). |

## Défaut produit confirmé
1. **ACAL562 : sur un pan en pente, le « fini quand » ne peut pas être atteint à l'écran.**
   - **Ce que fait le code.** `apps/web/src/scripts/roofPro11/edgesUi.ts::setEdgeType` (l.239-246, code de la pile = worktree) ne pose le retrait de la société du nouveau type que si l'arête portait DÉJÀ un retrait `retraitOrigine === 'societe'` (`if (entree.retraitOrigine === 'societe') { … }`).
   - **Pourquoi la déduction ne suffit pas.** `apps/web/src/scripts/roofPro11/edges.ts::deduceEdgeDetails` (commentaire l.340-355) ne produit JAMAIS `rive` sur un pan en pente : « tout le reste reste 'inconnue' ».
   - **Conséquence.** Les arêtes `inconnue` n'ont aucun retrait à la fermeture (`retraitsSociete.ts::poserRetraitsSociete`, l.43-46). Les retaper en rive ou en faîtage laisse donc `manuel: true` sans `retraitM` : c'est ce que montre l'area-5 de `562_layout_aretes_typees.json`. « 2 rives, 1 faîtage, 1 égout ⇒ 3 retraits distincts » est donc inatteignable, alors que la tâche dit que `setEdgeType` « pose celui du nouveau type ».
   - **Le test passe quand même.** `edges.test.ts` l.255 injecte les types déduits `[egout, rive, faitage, rive]`, un état que la déduction ne produit pas pour un pan en pente.
   - **Qui est touché.** L'installateur qui type ses arêtes à la main n'obtient aucun retrait de rive ni de faîtage : la pose des panneaux ignore ces dégagements de la société.

## Ce que je n'ai pas couvert
- L'exécution des tests cités.
- ACAL565 :
  - les autres motifs de refus (« système non lesté », « aucun module ») : seul « paramètre non saisi » est vu ;
  - `views/sorties.py::porte_execution` (l.579), non exercé.
- Les captures `562_*` autres que les JSON et `.out`.
- R16 et R24 de 572 et 495 : je ne les ai pas rouverts, je reprends le jugement de lot19-i pour ces parties.

## Remarques FACULTATIVES (hors verdict)
- **ACAL714.** Les deux passages (avec et sans seuil) ne donnent pas le même résultat : moyenne 61,2 contre 64,2 %, maximum 82,7 contre 83,5 %. En effet, `a714.mjs` redessine l'obstacle à la souris à chaque passage. Les deux passages restent probants séparément.
- **ACAL565.** La trace trouve peu claire la phrase finale « … — non calculées. ». C'est pourtant exactement la forme qu'exige la tâche : ce n'est pas un défaut.
- **À vérifier, non jugé.** Dans `859_bulle_plan_de_masse.png`, « Le devis portera : … onduleur … 10kW Triphasé », alors que l'en-tête de la même copie dit « 1 onduleur 5 kW » et que le schéma montre un 5 kW monophasé. Si ce texte décrit le devis remis au client, l'écart est visible du client. Je n'en ai pas cherché la source.

## Listes finales
- **COCHABLES SANS RÉSERVE :** ACAL714, ACAL686, ACAL565.
- **AVEC TEST NOMMÉ :** ACAL859 = `backend/django_core/apps/calepinage/tests/test_pret_a_envoyer.py::ControlesDuResultatTest::test_ecart_hors_tolerance_saisie_a_regler`.
- **NON COCHABLES :**
  - ACAL572 : une capture en lecture seule ;
  - ACAL495 : une capture d'une entrée polygone ;
  - ACAL562 : défaut produit.
- **Défauts produit confirmés :** ACAL562, `apps/web/src/scripts/roofPro11/edgesUi.ts::setEdgeType` (l.239-246), avec `edges.ts::deduceEdgeDetails`.
