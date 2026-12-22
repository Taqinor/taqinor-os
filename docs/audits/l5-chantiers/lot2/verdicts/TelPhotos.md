# TelPhotos — « Fin de journée » (téléphone 390×844), relecteur neuf du lot 2

On arrive par « Plus », puis « Fin de journée », ce qui ouvre `/ma-journee/fin-de-journee/4`. Compte `rev_technicien`, horloge figée au 21/12/2026 à 10:30.
Preuves : `lot2/preuve/TelPhotos-reel.png` et `-reel-entier.png`.

## Verdict : PROCHE

L'écran suit l'ordre de la maquette :
- la date « Lun. 21 déc. » ;
- les chiffres du jour ;
- les lignes cochées ;
- « Tout est envoyé. » ;
- « Un mot pour demain » avec « Dicter » ;
- le doré « Terminer la journée ».

Deux choses l'écartent de la maquette : des clés non servies, et un cadre décalé de 36 px.

## Écarts

| n° | type | mesure | où |
|---|---|---|---|
| 1 | a | Le cadre `div.ch-coque` / `.ch-fin` fait 354 px de large au lieu de 390 : une bande vide de 36 px reste à droite, au fond de la page (x 354-390). Les cartes et « Terminer la journée » vont de x=16 à 338, soit 16 px à gauche et 52 px à droite. | toute la page |
| 2 | d | Le bloc « Pour le client » (3 photos) et la phrase « Le client reçoit… » sont absents : GATED ACHT1903. Ils laissent environ 210 px de vide (y 522 à 735). | milieu |
| 3 | c | « Panneaux posés » affiche « à renseigner » (`panneaux_poses` vaut null). | chiffres du jour |
| 4 | c | La troisième stat (« sur site 8h10 ») est absente (`duree_sur_site_min` vaut null). | chiffres du jour |
| 5 | c | Pas de ligne « Chantier nettoyé, photo prise ». | lignes |
| 6 | c / a | Pas de « jour 2 sur 4 » ; il est pourtant affiché par « Ma journée ». | en-tête |
| 7 | a | Deux lignes redisent le même chiffre : « Check-list du chantier : 6 sur 11 », marquée d'un rond vide, puis « Check-list du jour : 6 sur 11 ». Le rond vide se lit comme une tâche à faire. | lignes |
| 8 | a | La sous-ligne du doré dit « Enregistre votre retour au dépôt et le mot pour demain. » au lieu de la phrase « Le client reçoit… ». Ce changement suit du GATED. | bas |
| 9 | b | 6 photos au lieu de 14. « Numéros de série relevés aujourd'hui : 96 », « Au total : 96 sur 222 » (capturé avant le relevé de test du relecteur). | lignes |

## Gestes

- L'écran s'ouvre sans erreur, sans défilement, sans 4xx/5xx, et la console n'a pas d'erreur.
- « Terminer la journée » n'a PAS été touché. C'est une écriture qui clôt la journée de l'intervention 4 sur la pile commune ; le geste n'est pas joué, donc les écarts A et B du lot 1 ne sont pas revérifiés.

## Sort des écarts du lot 1 (TelPhotos-T2)

| écart lot 1 | sort |
|---|---|
| A constat « envoyée » en forme de bouton | non vérifié (« Terminer » non joué) ; « Tout est envoyé. » est bien un texte dans une carte |
| B le mot pour demain disparaît | non vérifié (geste non joué) |
| C total des séries en rond vide | réglé (« Au total : 96 sur 222 numéros relevés »). Un rond vide reste pourtant sur « Check-list du chantier » (écart 7) |
| D vide sous « Tout est envoyé. » | non fait : environ 210 px, conséquence du GATED ACHT1903 |
| 6 « Dicter » sans libellé | réglé (56 px, libellé) |

## « Restes » de la lane (`fid/tel-lane.md`, ACHT1408)

- « Pour le client » GATED ACHT1903 : confirmé (d).
- `panneaux_poses` null affiché « à renseigner » : confirmé (c).
- « Chantier nettoyé » clé manquante : confirmé (c).
- « jour 2 sur 4 » clé manquante : mal classé, l'information est affichée par « Ma journée ».
- Non signalée par la lane : la bande de 36 px à droite (écart 1).
