# Preuves en direct R69 : Fixation, ombrière, plan de pose

Relecteur neuf, nuit du 2026-12-05 au 06. Pile de revue seulement (front http://127.0.0.1:5251, API :8041), compte
`anon_admin`. Code servi : `main` `702c2e3f5`. Scripts, captures, réponses, PDF : `C:/dev/taqinor-pile-revue/tmp/preuves/R69/`.

Règles de la nuit appliquées : chaque script Playwright bloque (abandon + journal) toute requête non-GET dont l'URL contient
`simul`, `generer` ou `devis` (`lib.mjs::start`, journal `net` de chaque `*.json`) ; aucun réglage société ni fiche
catalogue modifiés ; aucun devis créé ; aucun « Simuler » / « Générer le devis » cliqué.

## Objets nommés par la mission : absents de cette pile

`GET calepinage/calepinages/<id>/` → 404 pour 1959, 1970, 1983, 1948 et 1979 (`g1.json`). La pile compte 584 calepinages
(ids 1 à 616) ; un balayage par GET de leurs documents (`g4.json`) donne les équivalents utilisés plus bas :
- toit + champ au sol + ombrière, déjà simulés : 402 et 368 (pan de toit 5 panneaux + sol + ombrière) ;
- aucun toit plat de 12 modules : monté sur MES objets (voir « Objets créés »).

## Tableau

| id | verdict | clauses vues, texte lu | capture / réponse | reproduction d'un DEFAUT |
|---|---|---|---|---|
| ACAL579 | PROUVÉE pour toutes les clauses jouées ; 2 clauses NON-JOUÉES (pas de 1,15 m, visionneuse client) | voir § ACAL579 | `j1d.json`, `j1d_*.png` | — |
| ACAL1717 | PROUVÉE sauf la consigne de société (NON-JOUÉE : aucune consigne posée, réglage société interdit) | voir § ACAL1717 | `pdf/bandeaux.txt`, `pdf/long.txt`, `pdf/long-617-pose_p1.png`, `pdf/plan-pose-617_p1.png` | — |
| ACAL1718 | DEFAUT S2 (repères P1 et P15 superposés ; un poteau compté deux fois) | voir § ACAL1718 | `pdf/zoom.json`, `pdf/zoom-507-0.png`, `pdf/plan-pose-507_p2.png`, `pdf/plan-pose-480_p2.png` | calepinage 507, GET `plan-pose.pdf`, page 2 |
| ACAL1518 | NON-JOUÉE (aucun système de fixation au catalogue société ; en saisir un est interdit) — seul vu : le bouton du classeur reste dans sa carte | voir § ACAL1518 | `j2_5_fixation.png`, `j2.json` `fixation` | — |
| ACAL1534 | NON-JOUÉE en partie : carte « Plan de lestage / PDF » vue avec « Aperçu » et « Télécharger » désactivés + motif ; aperçu, mention de source et zone Coin non jouables | voir § ACAL1534 | `j2_6_documents.png`, `j2.json` `lestage` | — |
| ACAL2048 | PROUVÉE (calepinage 402 : feuille « Avancé » ouverte, résumé « 49 panneaux · 34,79 kWc » = barre « 49 panneaux · 34,79 kWc ») ; clause « sans surface de pose comptée » NON-JOUÉE | voir § ACAL2048 | `j5_2_guide_avance.png`, `j5_402.json`, `j3_resume.txt`, `j4_resume.txt` | — |
| ACAL1671 | PROUVÉE côté résultat servi (557, 544 : thermique appliquée, ligne `dos_isole`, mention « par défaut — à confirmer ») ; la mention n'est pas lue à l'écran (à vérifier) | voir § ACAL1671 | `g12.txt`, `therm.txt`, `j7_557_therm.png`, `j7_resume.txt` | — |

## ACAL579 — triangles de pied à la portée saisie (calepinage 617, MON objet, lead 1889)

Montage : toit plat 18 × 4 m tracé sur 617, Expert → Panneaux → « Personnaliser la disposition », Portrait, châssis 1 × 12
(source « Relevé R69 »), cible 12 ⇒ en-tête « 12 panneaux · … kWc », un châssis de 12 modules contigus (`j1d_4_cible12.png`).
Comptage des triangles : pas de GPU ; un script d'init intercepte l'affectation de `instanceMatrix` de chaque
`InstancedMesh` (`window.__ims`), comptes lus dans l'ordre [panneaux, boîtiers, rails, montants, traverses, platines,
socles] : un triangle = 1 rail + 1 montant + 1 traverse + 2 platines + 2 socles (`j1d.json`, clé `ims`).

| geste | lu | triangles |
|---|---|---|
| 12 modules, aucune portée | — | 13 (`[12,12,13,13,13,26,26]`, `j1d_5_3d_sans_portee.png`) |
| « 0 » | sous le champ : « Portée entre pieds (m) : un nombre supérieur à 0. » | 13 (`j1d_6_zero.png`) |
| « 2,4 » sans source | « Source de la portée : dites d'où elle vient (notice du système…). » | 13 (`j1d_7_sans_source.png`) |
| « 2,4 » + « Notice R69 » | aucune erreur | 13 — cohérent : pas réel 1,323 m (seul module du catalogue, 1,303 m de large), k = max(1, ⌊2,4 ÷ 1,323⌋) = 1 |
| « 2,7 » + « Notice R69 » | aucune erreur | 7 (`[12,12,7,7,7,14,14]`, `j1d_9_27.png`) = ⌈12 ÷ 2⌉ + 1, la règle de la tâche |
| « Enregistrer le calepinage », rouvrir le dossier | champ relu « 2,7 » / « Notice R69 » (`j1d_11b_champ_relu.png`) ; document : `zones[].porteeEntrePieds = {valeurM: 2.7, source: "Notice R69"}` | 7 (`j1d_12_rouvert_3d.png`) |
| vider le champ | — | 13 (`j1d_13_vide.png`) |
| vider les deux champs, « Enregistrer le calepinage », rouvrir (`j2.mjs`) | document : clé `porteeEntrePieds` ABSENTE de la zone (`j2.json` `docPortee`, `docCles`) ; rouvert : champs « » / « » | 13 (`[12,12,13,13,13,26,26]`, `j2_3_enregistre.png`, `j2_4_rouvert.png`) |

L'enregistrement relance une simulation côté serveur : aucune simulation demandée de ma part. Journal `net` : aucune
requête bloquée.
NON-JOUÉES : « 12 modules au pas de 1,15 m, portée 2,4 m ⇒ 7 » (le seul module du catalogue de la pile donne un pas de
1,323 m ; fiche catalogue interdite — la même règle est vue à 2,7 m) ; « la vue publique du devis montre toujours 13 »
(617 n'a aucun devis, aucun calepinage lié à un devis ne porte de portée ; créer un devis est interdit).
Les deux captures 3D (`j1d_9b_27_3d.png`, `j1d_13b_vide_3d.png`) sont trop serrées pour compter à l'œil : le compte vient
de l'état de la scène, pas de l'image.

## ACAL1717 — titre, consigne et source des pieds repliés dans le bandeau

Geste : GET `plan-pose.pdf` de 617, 402, 480, 491, 507 ; puis titre LONG posé sur MON calepinage 617 (PATCH `titre`
= « Preuve-R69 Villa Essaouira deux pans titre long 48 », 50 caractères, rendu ensuite à vide : `g10.json`, `g11.json`)
et GET du plan de pose, de la planche et du plan de toiture. Mesure PyMuPDF de chaque ligne (`scripts/bandeau.py`,
`scripts/long.py`) ; pages rendues à 110 dpi et regardées.
- Titre long : 4 lignes à 14,17 pt « Plan de pose — » / « Preuve-R69 Villa » / « Essaouira deux pans » / « titre long 48 »,
  x1 max 1 071,0 pt < 1 190,6 pt ; idem planche (3 lignes) et plan de toiture (4 lignes). Le titre se lit entier : oui
  (`pdf/long-617-pose_p1.png`).
- Ligne des onduleurs repliée : « Onduleur hybride Deye 5kW Monophasé » / « ×1 2 MPPT », x1 1 110,9 ; « Emplacement des
  onduleurs non relevé » / « — à définir sur site. ».
- Source des pieds repliée : « Pieds de châssis : 7 (portée saisie » / « 2,7 m — Notice R69) » (617) ; « Pieds de châssis :
  15 (portée saisie » / « 2,4 m — notice R32) » (507).
- Aucune ligne hors feuille sur les 17 pages des 6 PDF (x0 ≥ 0 et x1 ≤ largeur ; `pdf/long.txt`, `pdf/bandeaux.txt`).
NON-JOUÉE : la consigne de la société (aucune consigne posée sur la société de la pile : aucune ligne de consigne dans les
6 PDF ; la poser est un réglage société, interdit). Le plan de câblage n'est pas une pièce servie par `sorties/` de 617
(13 pièces listées, `g9.json`) : non téléchargé.

## ACAL1718 — repères de poteaux de l'ombrière

Geste : GET `plan-pose.pdf` de 480 (ombrière 1 : entraxe 2,5 m, section 0,20 m) et 507 (ombrière 1 : entraxe 3 m,
section 0,10 m), page 2 (feuille de l'ombrière) ; mesures des mots `P<n>` et des disques (`scripts/zoom.py`,
`pdf/zoom.json`) ; rendus 110 dpi et zooms 300 dpi regardés.
- Corps : tous les repères à 9,07 pt (≥ 9) — 14 sur 480, 15 sur 507. Vu.
- Symbole : un disque (5,67 pt) par repère, 14 sur 480, 15 sur 507, le repère à côté, décalé vers l'extérieur. Vu.
- Trait du contour : aucun repère traversé (bas de 480 : `pdf/zoom-480-1.png` ; tous les côtés : `plan-pose-480_p2.png`,
  `plan-pose-507_p2.png`). Vu.
- **Aucun chevauchement entre repères : FAUX sur 507.** Les disques P1 et P15 ont le même centre (76,5 ; 90,7) et les textes
  « P1 » (x 60,0-70,7) et « P15 » (x 54,9-70,7) sont imprimés l'un sur l'autre : on lit « PP15 » au coin haut gauche
  (`pdf/zoom-507-0.png`). Le bandeau dit « Poteaux : 15 (entraxe saisi 3 m, section 0,10 m) » alors que 14 positions
  distinctes sont dessinées : le contour fait 2 × (12,40 + 8,60) = 42 m = 14 × 3 m, et le poteau de départ est compté
  une seconde fois en fermant le tour. 480 (33,4 m, pas multiple de 2,5 m) n'a pas le défaut.
  Gravité S2 : quantité de poteaux fausse sur le document de l'équipe terrain, et deux repères illisibles.
  Reproduction : calepinage 507, GET `/api/django/calepinage/calepinages/507/plan-pose.pdf/`, page 2, coin haut gauche.
  Cause lue (code servi) : `backend/django_core/apps/calepinage/services/fixation.py::_positions_appuis` — la marche du
  contour fermé ajoute un appui tant que `distance < longueur` ; quand le périmètre est un multiple exact du pas, le reste
  flottant laisse passer un dernier appui au point de départ (aucune tolérance de fermeture). Même fonction pour la
  nomenclature (`_grandeur_poteaux`) : le compte de la nomenclature est probablement faux aussi (à vérifier, non vu).

## ACAL1518 — choix du système de fixation, « Appliquer », quantité 13,24 m

Geste (`j2.mjs`, calepinage 617) : Expert → onglet « Fixation ». Lu (`j2.json` `fixation`, `j2_5_fixation.png`) :
« Choix du système — Aucun système n'est appliqué. Aucun système de fixation n'est saisi. Saisir un système », puis deux
fois la même phrase « Aucun système de fixation n'est saisi dans le catalogue de la société : la nomenclature de fixation
n'est pas calculée… » (sous « Choix du système » et sous « Nomenclature de fixation »).
- Liste des systèmes, « Appliquer », ligne « 13,24 m » : NON-JOUÉES — le catalogue société de la pile n'a aucun système
  de fixation et en saisir un est interdit cette nuit.
- Vu : « Télécharger le classeur (nomenclature incluse) » reste dans sa carte (bouton x 1104-1360 dans la colonne
  1087-1377, `j2.json` `ctrls`).

## ACAL1534 — plan de lestage dans Documents

Geste (`j2.mjs`, 617) : Expert → onglet « Documents ». Lu (`j2.json` `lestage`, `j2_6_documents.png`) : la carte
`cal-doc-sorties-carte-plan_lestage_pdf` « Plan de lestage · PDF » porte « Aperçu » et « Télécharger », tous deux
désactivés, avec un motif (`cal-doc-sorties-motif-plan_lestage_pdf`) : aucun système de fixation.
- « Aperçu ouvre le PDF » et « la source dite en une phrase » : NON-JOUÉES (aucune pièce de lestage possible sans système
  de fixation société).
- Zone « Coin » : NON-JOUÉE (réglage société interdit).
- Vu au passage sur le même écran : « Note de calcul : simulation périmée … depuis le calcul du 06/12/2026 » (après MON
  enregistrement de 617 ; aucune simulation demandée).

## ACAL2048 — résumé de la feuille « Avancé » = barre (calepinage 402, toit 5 + sol 28 + ombrière 16)

402 n'est pas à moi : scripts en LECTURE SEULE (toute requête non-GET vers `calepinages/402/` abandonnée ; journal `net`
vide dans `j3`, `j4`, `j5`). Le résultat servi de 402 (GET `resultat/`, `res_402.json`) donne trois pans : « Zone 1 »
5 modules, « Champ au sol » 28, « Ombrière » 16.
Geste (`j5.mjs`) : ouvrir 402 (mode Guidé), cliquer « Avancé » (rail gauche, `cal-rail-avance`). La feuille « Avancé »
s'ouvre à droite (`j5_2_guide_avance.png`). Lu côte à côte sur la même capture :
- barre d'en-tête (`cal-projet-sous-titre`) : « 49 panneaux · 34,79 kWc · 1 onduleur 5 kW » ;
- résumé de la feuille (`cal-resume-atelier`, x 924, y 714) : « 49 panneaux · 34,79 kWc · P50 … kWh/an (simulation) ».
Le « 5 panneaux · 3,55 kWc » du constat R5B-N2 ne subsiste qu'à sa place légitime : la ligne de la zone de toit
« Zone 1 · 5 panneaux · 3,55 kWc » dans la liste des zones (`j5_402.json` `li`).
Persistance : trois ouvertures (`j3`, `j4`, `j5`) donnent le même résumé ; rien n'est écrit.
NON-JOUÉE : « sans surface de pose comptée, il dit le `result` servi » (pas de calepinage de ce genre identifié sans
écrire).
À vérifier : en mode Expert, deux clics sur « Avancé » (`j3`, `j4`) n'ont ouvert aucune feuille (`dialogs` vide,
`j4_2_avance.png`) ; en Guidé elle s'ouvre (`j5`). Délai ou mode : non tranché, rejoué une fois seulement.

## ACAL1671 — perte thermique d'un toit affleurant avec le profil de départ

Calepinages DÉJÀ simulés trouvés par GET (aucune simulation demandée cette nuit pour eux) : 557 et 544 (toit en pente,
15 modules, `flush`), simulés le 06/12 par d'autres. GET `resultat/` (`g12.txt`, `res_557.json`, `scripts/therm.py` →
`therm.txt`) : étape `thermique` (rang 12) APPLIQUÉE, `motif_omission` vide, `provenance` « societe », paramètres
Uc 15 / Uv 0 = ligne `dos_isole` du profil, `entree.mention` : « par défaut — à confirmer : pose « integre » lue sur le
document, ligne « dos_isole » de la table société (D-ACAL-84). », perte 12,5 %. Relu trois fois (g12, g13, écran) :
identique.
Écran (`j7.mjs`, 557, Résultats → « Voir les 26 étapes », `j7_557_therm.png`, `j7_resume.txt`) : « Chaleur − 11,7 % » et
« Chaleur des panneaux 12,5 % ». La mention « par défaut — à confirmer » n'apparaît PAS dans la cascade dépliée ; le pied
de carte dit seulement « échauffement selon la pose » parmi « 13 réglages [qui] utilisent des valeurs publiées ».
« Voir les sources » non ouvert : la présence de la mention à l'écran reste à vérifier (la tâche est « backend seul »).
Le calepinage 1983 nommé par la tâche n'existe pas sur la pile (404, `g12.txt`).

## Autres défauts croisés

- **X1 (S2) — 402 : la chaleur n'est comptée que sur le pan de toit, la cascade affiche 1,3 % pour tout le calepinage.**
  GET `calepinage/calepinages/402/resultat/` (`res_402.json`, `therm.txt`) : `ombrage.par_pan` — « Zone 1 » (5 modules)
  thermique 12,5 % (ligne `dos_isole`) ; « Champ au sol » (28) et « Ombrière » (16) : thermique OMISE, motif « La fiche du
  panneau ne porte ni NOCT ni coefficient d'échange Uc : la perte thermique ne peut pas être calculée. » ; la cascade
  globale publie pourtant `thermique` appliquée, 1,292 %, sans motif. Écran (`j7_402_therm.png`) : « Chaleur − 1,2 % »,
  « Chaleur des panneaux 1,3 % », aucune mention d'omission pour 44 modules sur 49. Attendu : le sol et l'ombrière sont
  des poses sur châssis (D-ACAL-84 : châssis → `pose_libre`, Uc 29) ou, à défaut, l'omission dite sur la ligne globale.
  Le chiffre « Chaleur 1,3 % » vu par l'utilisateur est faux pour ce calepinage. Cause probable (lue, non prouvée) :
  le contexte par pan (`services/simulation.py`, `contexte_plan['plans'] = [avec_site]`) des pans TERRAIN/OMBRIERE ne
  porte ni `type_pose` ni `flush`, donc `services/etapes/thermique.py::_genre_de_pose` rend `None` et aucune ligne
  société n'est prise ; l'agrégat global somme les pans sans reporter l'omission.
- **X2 (S4) — Fixation (617) : la même phrase « Aucun système de fixation n'est saisi dans le catalogue de la société … »
  imprimée deux fois**, plus « Aucun système de fixation n'est saisi » au-dessus (`j2_5_fixation.png`).
- Observations sans gravité retenue : bandeau du plan de pose, « ×1 2 MPPT » replié de façon ambiguë
  (`pdf/bandeaux.txt`) ; titre « Calepinage (copie) (copie) » replié en « Calepinage (copie) / (copie) » ; 402 porte
  le bandeau « Brouillon d'un autre poste » d'un autre relecteur (non touché).

## Objets créés (à nettoyer)

- lead 1889, calepinage 617 (mes seuls objets). Sur 617 : plusieurs enregistrements de pose (toit plat 18 × 4 m,
  12 modules, châssis 1 × 12) ; portée entre pieds posée puis retirée (document final sans `porteeEntrePieds`) ; titre
  posé (long) puis remis à vide (nom relu « Calepinage #617 ») ; brouillons supprimés (`DELETE …/617/brouillon/`).
  Chaque enregistrement lance de lui-même une simulation côté serveur : aucune simulation demandée de ma part.
- Aucun devis, aucun réglage société, aucune fiche catalogue touchés.

## Journal des requêtes bloquées

Aucune requête bloquée : les journaux `net` de `j1d`, `j2`, `j3`, `j4`, `j5`, `j6`, `j7` ne contiennent aucune ligne
`BLOQUE` ni `BLOQUE-LECTURE` (seuls `POST reporting/vitals/` et, sur 617, les écritures de pose/brouillon listées plus
haut).
