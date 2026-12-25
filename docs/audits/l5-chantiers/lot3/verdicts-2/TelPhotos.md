# « Fin de journée » (téléphone, Technicien) — jugement du tour 2

Relecteur neuf. Pile d'essai, tête 1c6d99e04c, `rev_technicien`, intervention 4 (Usine Atlas Plast), 390×844, jour 24/12/2026.
Maquette : `maquettes/captures/TelPhotos.png`. Réel : `preuve-2/TelPhotos-reel.png` (3 photos choisies, mot écrit, chantier nettoyé) ; l'état « en attente du réseau » de la maquette est joint par `preuve-2/TelPhotos-11-*`.

## Verdict : PROCHE

Même ordre, mêmes blocs, mêmes gestes. Il manque le troisième chiffre (« sur site »), et le bas de l'écran est repoussé : le bandeau réseau passe sous le pied.
Les gestes de choix sont bons. Trois défauts comptent : la position reste relevée après la fin de journée, le mot écrit se perd, et l'écran rouvert ne dit plus que la journée est terminée.

## Mesures (réel / maquette, en px)

| Bloc | Réel | Maquette |
|---|---|---|
| En-tête | 12,10 · 366×56 ; titre x 72 | 12,10 · 366×56 ; titre x 70 |
| Aujourd'hui | y 74, haut. 195,5 | y 78, haut. 196 |
| Pour le client | y 277,5, haut. **296** | y 282, haut. **238** |
| Tuiles photo | 103,3×66, y 361,5 et 435,5 | 103,3×66, y 366 et 440 |
| Un mot pour demain | y **581,5**, haut. 112 | y **528**, haut. 112 |
| Bandeau réseau | y **701,5**, haut. 56 à 60 | y **648**, haut. 56 |
| Pied, bouton | y 720 ; 16,732 · 358×56 | identiques |
| Page entière | 890 | 844 |

## Écarts

| N° | Type | Réel / maquette | Où |
|---|---|---|---|
| E1 | c | Deux chiffres au lieu de trois : « 8 h 10 sur site » absent. La durée servie est vide tant que le retour n'est pas noté, alors que l'arrivée (08:12) est connue : le technicien ne la voit donc pas avant de terminer | Aujourd'hui |
| E2 | a | Bouton « Voir les 6 autres photos » (326×48) et consigne sur 2 lignes : le bas descend de 53 px. Le bandeau réseau commence à y 701 et le pied à y 720 : 18 px visibles sur 56, il faut faire défiler pour savoir si tout est parti | bas de l'écran |
| E3 | a | Étiquettes de 95×32 sur 2 lignes, coupées (« Tableau élec… (avant) », « Vue d'ensemble… », « Onduleur installé et… »), qui couvrent la moitié de la photo / pastilles de 22 px d'un mot ou deux. Difficile de choisir une photo qu'on voit à moitié | tuiles |
| E4 | a | « Check-list : 6 sur 11 · 6 cochés aujourd'hui » / « Check-list du jour : 11 sur 11 » ; « Au total : 96 sur 222 numéros relevés » / « Au total : 148 sur 216 posés, séries relevées ». La coche verte reste devant une check-list à 6 sur 11 | Aujourd'hui |
| E5 | a | Accord et sens : « 1 envoi partiront dès qu'il y a du réseau » / « 3 photos partiront dès qu'il y a du réseau » | bandeau réseau |
| E6 | a | « Chantier nettoye », sans accent | étiquette de photo |
| E7 | a | Décalages : titre +2 px, sections -4 px, lignes à x 58 / 60 | en-tête, listes |
| D1 | b | 96 panneaux, 13 photos (6 du semis, 7 de moi), jeu. 24 déc. ; photos du semis sans nom | partout |
| K1 | d | « Le bureau les relit avant de les montrer au client » et « Le client verra les photos relues par le bureau » / « avant l'envoi » et « Le client reçoit : étape, 3 photos, heure de retour demain ». Aucun envoi automatique (ACHT1903) | consigne, pied |

## Défauts de geste

**Grave**
- **G1. La position du technicien est encore relevée après la fin de sa journée.** Journée terminée à 03:35:03. En rouvrant « Ma journée », la page affiche « Suivi actif » (capture 20) et envoie une position rattachée à l'intervention 4 : 03:35:21, puis de nouveau 03:36:24 (serveur 201, relevés 3 et 4). Vu trois fois. Attendu : arrêt du suivi à la fin de la journée (`DECISIONS-2312.md`, ligne 52).

**Moyen**
- **G2. Le mot pour demain se perd.** Écrire le mot, toucher Retour, revenir : champ vide, sans avertissement. Même chose après un rechargement (capture 08).
- **G3. L'écran rouvert ne dit plus que la journée est terminée.** Après « Terminer », le retour est clair (« Journée terminée, envoyée », bouton éteint, mot relu). Rouvert, « Terminer la journée » est de nouveau actif et doré, le champ est vide, et le mot envoyé n'est plus montré ; seule une petite ligne dit « Retour au dépôt enregistré à 03:35 » (capture 21). On croit que le mot n'est pas parti et on termine une deuxième fois.
- **G4. « Sur le toit » après la fin** : toujours « 3 sur 5 aujourd'hui », Pose « En cours », « Prendre la photo suivante » en or ; seule la ligne Fin de journée est cochée à 03:35 (capture TelIntervention-60).

**Mineur**
- G5. « Terminer la journée » part au premier toucher, sans question, et aucun retour en arrière n'est offert sur l'écran.
- G6. L'ordre choisi n'est pas gardé : choisi Toiture 1, Tableau 2, Onduleur 3 ; après rechargement, Onduleur 1, Toiture 2, Tableau 3 (captures 07 et 08).
- G7. Le compteur « photos » reste à 12 après l'envoi de la 13e, jusqu'à la réouverture (captures 12 et 13).
- G8. Hors ligne, « Connexion perdue. Vérifiez le réseau, puis réessayez » s'affiche en même temps que « Rien n'est perdu ».

## Ce qui marche

- Choix des photos : 1, 2, 3 ; la quatrième est refusée avec « Au plus 3 photos pour le client : retirez-en une d'abord » ; retirer puis remettre marche (200 à chaque fois).
- Photo « chantier nettoyé » prise sans réseau : l'écran RESTE, la ligne passe à « Chantier nettoyé, photo prise », l'envoi part seul en 0,3 s au retour du réseau (201), le mot en cours est gardé.
- Compteur de photos juste à chaque ouverture : 11, 12, puis 13.
- Après la fin : « Ma journée » affiche « Usine Atlas Plast : journée terminée » et passe au chantier suivant.
- Aucun acte signé, aucun montant ni prix d'achat, à l'écran comme dans les réponses. L'intervention reste ouverte.

## À vérifier

- « Dicter » : le bouton devient un micro barré, sans un mot d'explication (capture 07). Mon navigateur n'a pas de micro ; à revoir sur un vrai téléphone.
- Heures : l'écran montre l'heure du serveur en temps universel (08:12 pour 08:12 UTC), alors que ce navigateur, réglé sur Casablanca, donne 09:12. À trancher : choix voulu ou décalage d'une heure.
- « sur site » après la fin : la durée reste vide ici, car la fin (03:35, heure réelle du serveur) précède l'arrivée semée (08:12). Non jugeable sur ce semis.

## Données changées sur la pile d'essai

Photos client choisies : 158, 157, 156. Photo 159 « chantier nettoyé » ajoutée. Mot pour demain enregistré en note du chantier 73 (note 138). Retour au dépôt noté : journée du 24/12 terminée pour l'intervention 4. Cinq positions GPS d'essai (1 à 5).

## Sort des écarts du tour 1 (ouvert après avoir écrit ce qui précède)

Le tour 1 n'avait jugé qu'un rendu simulé. Voici ce que montre la vraie pile.

| Tour 1 | Sort | Constat |
|---|---|---|
| 1. Bandeau d'état sous le pied | NON FAIT, plus marqué | page 890 / 844 ; bandeau à y 701 (tour 1 : 668), à cause de « Voir les autres photos » |
| 2. Carte « Un mot » de 132 px | RÉGLÉ | 112 px |
| 3. Rond « Dicter » | RÉGLÉ | rond beige 60 px, libellé dedans |
| 4. Phrase du pied | RÉGLÉ | « Le client verra les photos relues par le bureau. » (gardé, K1) |
| 5. Lignes de check-list et de total | NON FAIT | même texte (E4) |
| 6. « sur site » trop bas | non jugeable | chiffre jamais affiché ici |
| 7. Consigne « montrer au client » | gardé (d) | K1 |
| 8. Durée sur site absente avant la fin | NON FAIT (c) | toujours vide (E1) |
| 9. Ligne « photo à prendre » | RÉGLÉ | « Chantier nettoyé : prendre la photo », sur une ligne |
| G1. Choix hors ligne contradictoire | RÉGLÉ | « Choix non enregistré : pas de réseau, ou serveur injoignable. Refaites-le avec du réseau. » ; le choix d'avant reste (captures 30 et 31) |
| G2. « Voir les 1 autres photos » | non rejoué | 5, 6 et 7 autres : justes ; le cas à une seule photo n'a pas été atteint |
| G3. Le refus pousse la page | RÉGLÉ | le message remplace la consigne, même hauteur |
| Mot perdu au rechargement | NON FAIT | confirmé (G2) |
| Mot relu à la réouverture | NON FAIT en réel | le tour 1 simulé montrait « Mot laissé pour demain » ; ici, champ vide (G3) |
| Rangs échangés après rechargement | NON FAIT | confirmé (G6) |

Suivi GPS (G1) : troisième relevé vu à 03:37:35, encore à l'ouverture de « Ma journée » après la fin (serveur 201). Cinq positions d'essai en tout.
