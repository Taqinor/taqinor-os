# Tri F-a : première moitié de la liste F de inventaire-restes.md

62 identifiants (62 sur 125 triés, de ACAL384 à ACAL1548). Aucun n'est coché au plan (toutes les lignes `[BLOCKED`).

| Case | Compte |
|---|---|
| V | 0 |
| D | 10 |
| G | 4 (aucun SIMULE) |
| T | 4 |
| S | 0 |
| N | 44 |

## V

## D
ACAL515 | D | verdicts-R67.md:25 | `siteRotation.ts::pivoterSite` compte la pose auto comme posée, donc « retirez la pose avant de pivoter » est impossible à l'écran ; décision aussi attendue : abandonner la pose auto et re-paver au pivot ?
ACAL554 | D | verdicts-R67.md:21 | `layoutEditor.ts::hydrateLayout` fait history.clear()/workshopHistory.clear() au report, d'où « Rien à annuler »
ACAL574 | D | verdicts-R67.md:24 | `roof-tool-pro11.ts::penteRefusee` / `panVerrouille.ts::refuserGestePente` ne testent pas `existant` : inclinaison/azimut écrits sur un pan existant, production change (chiffre faux)
ACAL584 | D | verdicts-R68.md:27 | `alignementRangees.ts::monterAlignementRangees` : « Gauche » n'agit pas mais annonce « Rangées alignées » (D7) ; D8 Ctrl+Z après enregistrement sans effet
ACAL710 | D | verification-preuves-lot22-a.md:28 | `LigneSurLaDuree.jsx` l.44 et l.68 arrondissent la garantie 84,9 à 85 % (formatNumber decimals 0)
ACAL935 | D | verdicts-R42-R48-R61.md:26 | `BoutonDevis.jsx::manquantesElectriques` : 541 refus 409 sans état, 538 sans « À compléter : 2 points » ; résumé à chaud 6 vs rail 4 (`views/electrique.py`)
ACAL942 | D | verdicts-R42-R48-R61.md:27 | `services/documents/__init__.py::inventaire_des_documents` : seule « Note de calcul » porte le motif neuf, `a_resultat` vrai pour tout résultat non vide
ACAL1503 | D | verdicts-R68.md:23 | `retraitsSociete.ts::poserRetraitsSurPanActif` : retour anticipé, retraits de la table société non posés (D3)
ACAL1527 | D | verdicts-R67.md:21 | même cause que ACAL554 ; la copie profonde prévue ne la traite pas
ACAL1528 | D | verdicts-R67.md:20 | `freeMode.ts::freeGeomFrom` : à la réouverture, empreinte du grid re-pavé, orientation re-choisie, panneaux libres chevauchés (chiffre/dessin faux)

## G
ACAL404 | G | verification-preuves-lot22-g.md:30 | test nommé ok, mais relecture indépendante de 100 % des URL introuvable : la consigner ligne par ligne
ACAL701 | G | verification-preuves-lot22-g.md:31 | seconde lecture indépendante de 100 % des URL non consignée : la faire et la consigner
ACAL1280 | G | verification-preuves-lot22-g.md:33 | ajouter assertions 44 px / focus visible / tailles de texte dans Rail.test.jsx, ou mesurer sur la pile
ACAL1425 | G | verification-preuves-lot22-b.md:36 | rejouer sur HEAD : lire largeur/profondeur d'un contour tracé et relire roof_layout avant/après (pas de simulation)

## T
ACAL547 | T | verdicts-R74.md:195 | DÉCISION fondateur : la carte « Couvre le besoin » extrapole à 9 panneaux/110 %, absente du tableau (par conception)
ACAL1253 | T | verdicts-R76.md:17 | SANS RÉSERVE mais amender le texte : provenance « copie de l'original » vs « explicite » + `onduleur_repris` (D-ACAL-205)
ACAL1411 | T | verification-preuves-lot22-d.md:43 | arbitrer le libellé : « Comparaison à faire à la main : deux pans » vs serveur `MOTIF_PANS_A_RAPPROCHER` ; trace antérieure au code
ACAL1434 | T | verdicts-R41-R83.md:21 | SANS RÉSERVE après amendement du Then (écrans sans message sous le champ gardent le toast ; Retraits par arête suit l'option) ; texte proposé donné

## S
(aucun)

## N
ACAL384 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL385 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL423 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL508 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL521 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL595 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL636 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL699 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL704 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL723 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL724 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL729 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL737 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL754 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL760 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL764 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL767 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL774 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL813 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL835 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL847 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL878 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL884 | N | verdicts-R77.md:38 (cité hors périmètre d'ACAL883) | jamais jugée par un verdict
ACAL885 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL895 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL913 | N | verdicts-R56.md:31 (NON-JOUEE, hors liste) | jamais jugée par un verdict
ACAL994 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL1194 | N | verdicts-R56.md:31 (NON-JOUEE, hors liste) | jamais jugée par un verdict
ACAL1249 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL1252 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL1296 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL1299 | N | verdicts-R60.md:32 (DEFAUT dans la trace, non jugé) | jamais jugée par un verdict
ACAL1302 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL1305 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL1312 | N | verification-preuves-lot22-e.md:8 (cité comme remplacé par ACAL1835, non jugé) | jamais jugée par un verdict
ACAL1313 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL1314 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL1318 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL1349 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL1421 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL1439 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL1519 | N | verdicts-R74.md:224 (simple renvoi) | jamais jugée par un verdict
ACAL1538 | N | aucun verdict trouvé | jamais jugée par un verdict
ACAL1548 | N | aucun verdict trouvé | jamais jugée par un verdict
