# TelIntervention — « Sur le toit » (téléphone 390×844), relecteur neuf du lot 2

On arrive par « Continuer le chantier » depuis « Ma journée ». L'écran est `/ma-journee/sur-le-toit/4`, intervention 4, Usine Atlas Plast, compte `rev_technicien`. L'horloge est figée au 21/12/2026 à 10:30.

Preuves :
- `lot2/preuve/TelIntervention-reel.png` et `-reel-entier.png` ;
- dans le scratchpad du relecteur : T-etape3, T-detail, T-photo, H-photos, G-detail-check.

## Verdict : PROCHE (le cœur de la maquette, l'étape « Pose et photos », n'a pas pu être vu : à vérifier)

Ce qui est conforme :
- la structure : bandeau (nom et « Tout est envoyé »), barre de progression « 2 sur 5 aujourd'hui », étape faite « Arrivée 09:12 », étape en cours encadrée, étapes à venir repliées ;
- le bas fixe, avec la phrase « Tout est gardé sur le téléphone… », le micro et le doré « Prendre la photo suivante ».

Mais avec le semis, l'étape en cours est « 2 Sécurité » : 12 consignes, non signées. L'étape 3 « Pose et photos » est « à venir » et ne se déplie pas au toucher (T-etape3 : 0 « Photos demandées »).

On ne voit donc à l'écran ni la grille de photos, ni la check-list, ni les numéros de série, ni « Scanner », alors que c'est le contenu de la maquette. Pour les atteindre, il faut appuyer sur « Signer les consignes », un acte que le relecteur ne signe pas.

## Écarts

| n° | type | mesure | où |
|---|---|---|---|
| 1 | a | Les cases des consignes sont des `button role=checkbox` de 18×44. Vides, elles se lisent comme des barres verticales blanches, pas comme des cases (H-photos). La cible fait 18 px de large. Il en va de même pour les cases du chargement dans « Tout le détail » (18×48, G-detail-check). | étape Sécurité |
| 2 | a | « Signer les consignes » est en texte de 12 px sur un doré pâle (44 px de haut). | fin de l'étape 2 |
| 3 | c / a | Le sous-titre de l'en-tête dit « Pose » seul, sans « jour 2 sur 4 ». La lane parle de clé manquante, mais `jour_chantier` est servi pour « Ma journée », qui l'affiche. | en-tête |
| 4 | b | L'état est incohérent : 6 photos et une check-list à 6 sur 11 sont semées, alors que la sécurité n'est pas signée. « Arrivée déclarée, sans position ». | étapes |
| 5 | a (geste) | « Photos du jour (6 prises) », touché depuis « Ma journée », mène ici sur l'étape Sécurité. Aucune photo n'est visible (H-photos). | entrée de l'écran |
| 6 | a | Le lien « Tout le détail de l'intervention » (221×48) est toujours là. Il ouvre une page de bureau à 14 onglets (Préparation, Trajet, Sécurité, Fiche, Plan, Photos, N° de série, Consommation, Notes vocales, Réserves, Signature, Outils…). L'onglet « Fiche » est vide de contenu ; « Confirmer « Tout est chargé » » y apparaît en doré pâle. | bas de page |

## Gestes

Aucun appel HTTP en 4xx ou 5xx. Console : seulement des avertissements.

- « Prendre la photo suivante » ouvre le sélecteur de fichier. Aucun envoi n'a été fait.
- L'étape 4 « Fin de journée » mène à `/ma-journee/fin-de-journee/4`.
- « Tout le détail » s'ouvre sur place avec « < Sur le toit ».

## Sort des écarts du lot 1 (TelIntervention-T2)

| écart lot 1 | sort |
|---|---|
| A lien « Tout le détail » qui quittait l'écran | partiel : il s'ouvre sur place avec un retour, mais c'est toujours une page de bureau (écart 6) |
| B visionneuse dans un nouvel onglet | non vérifié : aucune photo n'est visible dans l'état semé |
| C « tout est gardé » contre la note vocale | non vérifié (hors ligne non joué) |
| D champs du volet séries | réglé, vu dans la feuille de « Ma journée » : 48 px, 16 px, « Choisir une photo » (G-series-avant) |
| E toast sous le bandeau | non vérifié ici. Dans « Ma journée », le toast « N° de série enregistré. » se pose en haut (G-series-apres) |
| F étape 4 sans issue | réglé |

## « Restes » de la lane (`fid/tel-lane.md`, ACHT1407)

- « jour 2 sur 4 : clé manquante `jour_pose` » : mal classé. L'information est servie à « Ma journée » (« pose, jour 2 sur 4 ») ; c'est cet écran qui ne la reprend pas.
- « Unité « panneaux » omise » : non vu, l'étape 3 est fermée.

## À vérifier

Après la signature de la sécurité, sur une pile où l'on peut la signer, vérifier :
- la grille des photos demandées ;
- la check-list cochable ;
- les séries et le « Scanner » ;
- la visionneuse.
