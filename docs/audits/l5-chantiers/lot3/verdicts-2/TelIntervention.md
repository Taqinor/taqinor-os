# « Sur le toit » (téléphone, Technicien) — jugement du tour 2

Relecteur neuf. Pile d'essai, tête 1c6d99e04c, `rev_technicien`, intervention 4 (Usine Atlas Plast), 390×844, jour 24/12/2026.
Maquette : `maquettes/captures/TelIntervention.png`. Réel : `preuve-2/TelIntervention-reel.png` (suivi GPS accepté et sécurité signée à l'écran, donc même état que la maquette).

## Verdict : PROCHE

La forme est posée à 1 ou 2 px près sur tout l'écran. Il reste des écarts de texte et de tuile, mineurs et nommés.
Mais un geste échoue gravement : une photo prise sans réseau fait disparaître l'écran (défaut G1).

## Mesures (réel / maquette, en px)

| Bloc | Réel | Maquette |
|---|---|---|
| En-tête | haut. 64 | 64 |
| Carte des étapes faites | 12,104 · 366×100 | 12,104 · 366×101 |
| Carte de l'étape en cours | 12,212 · 366×410 | 12,213 · 366×410 |
| Tuiles photo | 110×62, y 282 et 350 | 110×62, y 283 et 351 |
| Cases de la check-list | 48×48, y 450 et 502 | 48×48, y 451 et 503 |
| Scanner | 250,562 · 116×48 | 250,563 · 116×48 |
| Étapes à venir | y 630, haut. 102 | y 631, haut. 101 |
| Pied, micro, bouton doré | 390×104, 56×56, 300×56 | identiques |

## Écarts

| N° | Type | Réel / maquette | Où |
|---|---|---|---|
| E1 | a | Les 12 libellés de sécurité mis bout à bout puis coupés : « EPI portés (casque, gants, chaussures, harnais si h… » / « Harnais, ligne de vie, balisage » | sous-titre Sécurité |
| E2 | a | Compteur ajouté : « 12 prises  5 sur 6 » / « 4 sur 6 ». Deux nombres côte à côte, on ne sait pas lequel compte | ligne Photos demandées |
| E3 | a | « suivante » 13 px à côté de l'appareil photo, au-dessus du libellé / 12 px, seul, dessous. Avec « Tableau électrique (après) », quatre lignes remplissent la tuile bord à bord | tuile suivante |
| E4 | a | Chevron ajouté après « 6 / 11 » : le compteur recule de 14 px (x 317 / 331) | ligne Check-list |
| E5 | a | Pastille d'envoi : texte et nuage bleu nuit rgb(12,19,53) / brun rgb(91,74,18), nuage doré. Hors ligne, « 1 à envoyer » de la ligne Photos est gris / brun | en-tête, ligne Photos |
| E6 | a | Le nuage ambre posé sur la tuile qui attend l'envoi n'a jamais été vu : la grille disparaît hors ligne (G1) | tuile en attente |
| D1 | b | « 96 / 222 appareils » / « 96 / 216 panneaux » : 216 panneaux + 6 onduleurs. L'unité « appareils » est juste | Numéros de série |
| D2 | b | « Arrivée déclarée, sans position » / « Position enregistrée une fois, à l'arrivée » : le semis n'a pas de position | Arrivée |
| D3 | b | Noms des photos et des points (Toiture avant pose, Coffret DC…) / (Fixations, Serrage des rails…) | tuiles, check-list |

## Défauts de geste

**Grave**
- **G1. Une photo prise sans réseau efface l'écran.** Gestes : ouvrir Sur le toit, couper le réseau, « Prendre la photo suivante », choisir la photo. Le message « Photo en file, envoi automatique au retour du réseau » passe (capture 50), puis tout l'écran devient « Cette intervention n'est pas dans votre journée. Ma journée » (capture 51). Au retour du réseau, rien ne revient et la photo ne part pas : 120 s d'attente mesurées (capture 52). Elle ne part (201) qu'en quittant l'écran par « Ma journée ». Vu dans deux passages sur trois, dont un avec une horloge qui tourne normalement. Dans le troisième passage (rapide), la grille et la check-list ont disparu à la place (captures 16 et 17), et la photo est partie seule. Attendu : l'écran reste, la tuile porte « à envoyer », l'envoi part seul. La phrase du pied « Tout est gardé sur le téléphone, même sans réseau » est donc contredite sous les yeux du technicien.

**Moyen**
- **G2. Onglet « Fiche » vide.** Tout le détail > Fiche : page entièrement blanche, sans un mot, encore après 6 s (capture 41).
- **G3. Mêmes photos montrées deux fois.** Tout le détail > Photos : les 6 photos sans nom sont sous « Sans emplacement » puis encore sous « Hors créneau » ; 18 vignettes pour 12 photos (capture 56).
- **G4. Après rechargement, « 1 à envoyer » et « Tout est envoyé » en même temps** (capture 26). Vu une fois.
- **G5. Les photos prises hors ligne perdent leur position.** Photos 155, 157 et 158 enregistrées sans position alors que le téléphone la donnait ; 153, 154 et 156, prises en ligne, l'ont.
- **G6. Consommation pré-remplie au prévu** : « Utilisé » vaut 216 panneaux alors que 96 sont posés ; et « Installation et mise en service × 1 » y figure comme du matériel (capture 40, Consommation).

**Mineur**
- G7. « Prendre la photo suivante » ouvre l'appareil photo alors que la sécurité n'est pas signée et que Pose est « à venir ».
- G8. Toucher « Arrivée » quitte l'écran pour une page à 12 onglets, où Trajet propose encore « Départ dépôt » et « Check-in (arrivée) », déjà faits.
- G9. L'onglet Signature laisse signer le client tous les jours, alors que l'écran dit « Le dernier jour seulement » (non utilisé).
- G10. Dates des vignettes coupées : « 24/12/20… » (onglet Photos).

## Ce qui marche

- « Valider la consommation » n'est PAS proposé au Technicien ; l'onglet dit que la validation se fait au bureau.
- Aucun montant ni prix d'achat à l'écran ni dans les réponses reçues par l'écran. Seul reste le réglage général `/parametres/` (tarif ONEE 1,750 par kWh), qui n'est ni un prix de vente ni un prix d'achat.
- Photo en ligne : 201, vignette et coche vertes ; les compteurs suivent, et une photo refaite ne compte qu'une fois.
- Check-list : cocher et décocher (200), « Voir tout » lisible (capture 31).
- Relevé d'un numéro : 96 à 97 sur 222, « Onduleur 1/6 », puis suppression et retour à 96 (captures 34 à 36).
- Suivi GPS et sécurité : acceptés et signés à l'écran, sans erreur.

## Données changées sur la pile d'essai

Suivi GPS accepté ; 12 points de sécurité cochés et consignes signées ; photos 153 à 158 ajoutées ; Coffret DC coché puis décoché (retour à 6/11) ; numéro ESSAI-L5-OND-1 ajouté puis supprimé.

## Sort des écarts du tour 1 (ouvert après avoir écrit ce qui précède)

| Tour 1 | Sort | Constat |
|---|---|---|
| Écran vu derrière une simulation | RÉGLÉ | suivi accepté et sécurité signée à l'écran : étape 3 réelle |
| 1. Libellés de photos coupés | RÉGLÉ | libellés entiers, (avant) et (après) se distinguent ; mais ils remplissent la tuile (E3) |
| 2. « 96 / 222 » sans unité | RÉGLÉ | « 96 / 222 appareils » |
| 3. Couleurs pâles | RÉGLÉ | « suivante » rgb(90,73,31), titres des étapes 4 et 5 rgb(46,52,81) |
| 4. Icône Scanner | RÉGLÉ | code-barres |
| 5. « En cours » en Archivo, check-list à x 86 | NON FAIT | toujours Archivo ; libellés à x 86 / 84 |
| 6. Sous-titre Sécurité coupé | NON FAIT | même coupe (E1) |
| 7, 8. Données | sans objet (b) | vignettes jugées cette fois : bonnes |
| G1. « Valider la consommation » | RÉGLÉ | absent |
| G2. Décocher impossible | RÉGLÉ | « Voir tout » décoche (200) |
| G3. Retour du téléphone saute l'écran | RÉGLÉ | revient à Sur le toit |
| G4. Corbeilles de 16 px, liste sans fin | PARTIEL | corbeilles 44×48, nommées ; feuille toujours longue de 8176 px, 96 lignes dépliées |
| G5. Cases étroites | RÉGLÉ | 48×48 dans Réserves et Préparation |
| G6. « Check-in » doré après l'arrivée | PARTIEL | plus de bouton doré ; mais Départ et Check-in, déjà faits, sont toujours proposés |
| G7. « 216.00 », installation comme article | PARTIEL | « 216 » ; « Installation et mise en service » toujours listé |
| G8. « Chargement la fiche… » | RÉGLÉ | plus vu ; mais l'onglet Fiche reste vide (G2) |

Hors ligne, le tour 1 avait noté une coche gardée et un message clair. La PHOTO prise hors ligne, non essayée alors, efface l'écran (G1) : défaut nouveau à nos yeux, pas forcément nouveau dans le produit.
