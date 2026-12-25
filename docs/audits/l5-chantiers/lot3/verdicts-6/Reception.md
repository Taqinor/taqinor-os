# Réception — verdict du 6e tour (relecteur neuf)

Pile locale `127.0.0.1:5261`, tête `3d3e6c5a89`, base neuve. Écran « Réception » vu au téléphone (390×844), à la taille de la maquette (1180×820) et à 1440.
Profils : responsable, directeur, deux techniciens. Chantiers : 73, 75, 76, 77, 81, 82. Captures : `../preuve-6/Reception-*.png`.

## Verdict : PROCHE

Aucun point majeur. « Lever » et « Retirer » confirment tout de suite, les champs sont encadrés et placés avant « Ajouter », la liste ne coupe plus une ligne en deux, le montant n'est lisible nulle part pour le technicien.
Il reste 6 points moyens : 4 fermables par le code (dont le procès-verbal, qui affirme encore des faits non enregistrés) et 2 qui demandent une décision de Reda.
Un des moyens est nouveau : pour cacher le montant, l'écran cache au technicien toute la réserve ; il ne sait plus quoi réparer.

## Ce qui sépare de FIDÈLE

### Moyen

| Id | Ce qu'on voit | Attendu | Preuve | Fermeture |
|---|---|---|---|---|
| RC6-1 (RC5-8) | Tous les procès-verbaux ouverts (73, 75, 76, 77, 81) affirment « Les travaux sont terminés et votre installation fonctionne », « l'installation est conforme […] et fonctionne », « Les notices et les fiches techniques sont remises au Client ce jour », alors que l'acte porte « Mise en service : Date à porter » et l'écran « 0 sur 5 ». Vrai aussi pour 81, seulement signé, sans pose | L'acte n'affirme que ce qui est coché ou daté ; le reste dit « à renseigner » | `pv76-avec-p1`, `pv-responsable-75-p2`, `pv-responsable-81-p1` | fermable par le code (serveur) |
| RC6-2 (RC5-3) | Une réserve ajoutée sans date ni responsable ne se corrige pas : la carte n'a que « Lever » et « Retirer » | « Modifier », comme la maquette | `ajoutee-76-390`, `cote-a-cote-1180` | fermable par le code (route serveur à créer) |
| RC6-3 (RC5-5) | L'écran dit « onglet Jalons » ; le bouton ouvre la fiche sur « Aperçu », où aucun onglet « Jalons » ne se voit (seulement un bouton « Ouvrir les jalons ») | La fiche s'ouvre sur « Jalons » | `fiche-ouverte-1180` | fermable par le code |
| RC6-4 (nouveau) | Technicien, réserve « Onduleur à refixer, retenue de 900 DH » : la carte, le fil et son procès-verbal disent seulement « [montant réservé au bureau] ». « Onduleur à refixer » est perdu, alors que la réserve est confiée à son équipe et qu'il a le bouton « Lever ». Dans le fil, trois lignes identiques « [montant réservé au bureau] » après la levée et l'ajout de la photo | Cacher le montant seul : « Onduleur à refixer, [montant réservé au bureau] » | `planche-technicien-73`, `ouverte-technicien-reception73`, `pv73-technicien-ouverte-p1` | fermable par le code (serveur) |
| RC6-5 (RC5-6) | Toucher une case de « Remis au client » ne fait rien et ne dit rien | Case cochable, ou pastille qui ne ressemble pas à une case | clic rejoué, même page ; `responsable-75-1180` | demande une décision de Reda |
| RC6-6 (RC5-7) | « Identifiants de l'application, à créer avec le client » sans « Créer maintenant » ni phrase disant où les créer | Le bouton, ou la phrase | `cote-a-cote-1180` | demande une décision de Reda |

### Mineur

| Id | Ce qu'on voit | Preuve | Fermeture |
|---|---|---|---|
| RC6-7 (nouveau, contrepartie de RC5-4) | À 1180, avec le bandeau rouge, la liste ne montre plus qu'UNE pièce (73 et 81 en responsable), deux en directeur ou technicien sur 73 qui en compte 15, avec une bande blanche de 37 à 47 px juste dessous. Seule une ombre dit qu'il y a une suite | `photo-73-1180`, `responsable-81-1180`, `directeur-73-1180` | fermable par le code |
| RC6-8 (nouveau) | À 390, l'amorce du champ est coupée : « Ajouter une réserv » | `planche-lever-390` | fermable par le code |
| RC6-9 (RC5-14) | Fil : « Réserve ajoutée (Recette) » pour une réserve notée ici, « (Réception) » pour les autres | `fiche-ouverte-1180` | fermable par le code |
| RC6-10 (RC5-17) | « Omar Chraibi » sans « M. » (civilité non servie, dit la lane) ; à 1180, « Ajouter une réserve » sans « : ce qui reste à faire », alors que la place y est | `cote-a-cote-1180` | fermable par le code |
| RC6-11 (RC5-18) | « Dicter » absent, « Ajouter » à la place | `cote-a-cote-1180` | demande une décision de Reda |
| RC6-12 (RC5-19) | « Le client est prévenu quand elle est levée » absent (exact tant que rien ne part) | `cote-a-cote-1180` | demande une décision de Reda |
| RC6-13 (RC5-20) | « Deux temps : le procès-verbal est préparé… » au lieu de « Après la signature : le client reçoit son dossier… » | `cote-a-cote-1180` | demande une décision de Reda |
| RC6-14 (RC5-21) | « Notice simple d'utilisation » et « Numéros de série » absents de la liste | `cote-a-cote-1180` | demande une décision de Reda |

Écarts à garder : « Lever » et « Retirer » (à côté du futur « Modifier ») ; « 1 onduleur » et « pose le … » dans l'en-tête ; « Tout est enregistré » sans « sur la tablette ».

## Sort des points du 5e tour : 10 RÉGLÉ, 0 PARTIEL, 11 NON FAIT, 0 RÉGRESSION

| Point | Sort | Ce que j'ai vu |
|---|---|---|
| RC5-1 | RÉGLÉ | « Réserve levée. » et « Réserve retirée. » affichés au premier relevé, moins de 0,1 s après le clic pour « Lever » (76 à 390, 73 à 1180), encore là 8 s après ; tout de suite aussi pour « Retirer » (75) ; compteur et étape 2 suivent. `planche-lever-390`, `planche-retirer-390`, `levee-73-1180` |
| RC5-2 | RÉGLÉ | Deux champs encadrés, fond blanc, avant « Ajouter ». `saisie-76-390` |
| RC5-3 | NON FAIT | RC6-2 |
| RC5-4 | RÉGLÉ | Lignes entières sur 73, 75, 76, 81, avec une ombre. Contrepartie : RC6-7 |
| RC5-5 | NON FAIT | RC6-3 |
| RC5-6 | NON FAIT | RC6-5, décision |
| RC5-7 | NON FAIT | RC6-6, décision |
| RC5-8 | NON FAIT | RC6-1 |
| RC5-9 | RÉGLÉ | Étape 3 en cours : barre foncée, « 0 sur 5 · 5 manquent » entier. `aucune-autre-1180` |
| RC5-10 | RÉGLÉ | Pictogramme seul dans la vignette à 390 |
| RC5-11 | RÉGLÉ | « Ajouter » à côté de la photo |
| RC5-12 | RÉGLÉ | Coche vers x 82, message d'échec vers x 80, titre à x 97. `planche-technicien-73`, `echec-entete-390` |
| RC5-13 | RÉGLÉ | « Version sans montant » sans point. `planche-technicien-73` |
| RC5-14 | NON FAIT | RC6-9 |
| RC5-15 | RÉGLÉ | « Signer ici » et sa ligne à la hauteur de la maquette (y 606 et 624). `cote-a-cote-1180` |
| RC5-16 | RÉGLÉ | Boutons à 12 px |
| RC5-17 | NON FAIT | RC6-10 |
| RC5-18 à RC5-21 | NON FAIT | RC6-11 à RC6-14, décisions |

## Les 15 points en retard du 2e tour : 4 RÉGLÉ, 1 PARTIEL, 10 NON FAIT

- RÉGLÉ : E12 (signature à y 553), E13 (bouton doré à y 661), G2 (mêmes montants partout), G12 (plus de « sur la tablette »).
- PARTIEL : G4 (date et responsable se saisissent, ne se corrigent pas).
- NON FAIT : E3, E5, E7, E9, E10, E14, G9, G11, et E4, E16 à garder.
- Les partiels d'alors : E8 et G7 inchangés, bons. E11 et G8 passent à RÉGLÉ (liste en lignes entières ; un seul bloc entouré, barre 3 allumée).

## Contrôles demandés

| Contrôle | Résultat | Preuve |
|---|---|---|
| **Essentiel** : réserve finissant par une date entre parenthèses | **Bon.** 76, sans date ni responsable : imprimée, « avec les réserves » coché, « sans réserve » non coché, « délai de levée à convenir ». 75, avec date et responsable : imprimée avec les deux, mêmes coches. Rien signé | `pv76-avec-p1`, `pv75-avec-p1` |
| La même, levée ou retirée | Levée (76) : plus dans l'aperçu, aucune case cochée. Retirée (75) : il reste les deux d'origine | `pv76-apres-levee-p1`, `pv75-apres-p1` |
| Échéancier = encadré (75) | **Bon.** 16 200 + 8 100 = 24 300 DH dans la frise, l'encadré, l'article 2 et l'écran. 77 : 133 000 | `pv-responsable-75-p2` |
| « Lever » et « Retirer » disent ce qu'ils ont fait | **Bon** | RC5-1 |
| L'acte n'affirme que ce qui est coché ou daté | **Mauvais** | RC6-1 |
| Technicien : le montant ne se lit nulle part | **Bon, aucune fuite trouvée.** Réserve ouverte puis levée, avec photo : Réception, fiche et fil, ma journée, sur le toit, fin de journée, aujourd'hui, liste, PDF du procès-verbal, texte de la photo ; environ 120 réponses réseau par passage, plus 10 lectures directes sur le chantier et l'intervention. Prix du masque : RC6-4 | `planche-technicien-73`, `planche-technicien-autres` |
| Technicien hors équipe | « Chantier introuvable », 404 partout | `ouverte-technicien2-fiche73` |
| 81, client opposé | Sur cet écran : ni appel ni WhatsApp. Le motif n'y est pas écrit ; il ne manque pas, l'écran n'offre aucun contact avant l'émission | `responsable-81-1180` |

## ACHT1405 : NON TENUE À L'ÉCRAN

- Tenu : hauteur de 820 px ; plus de « Émettre » ; message après « Lever » ; version sans montant du technicien ; pas de bandeau à référence interne ni de « Tout le détail » sur l'écran Réception (« Tout le détail » reste un bouton de la fiche du chantier).
- Pas tenu : « Modifier », cases inertes, « Créer maintenant », « Dicter », promesse après la signature. La lane les dit « laissés » ou « bloqués », en attente d'une route ou de Reda : ils ne sont ni levés ni gardés par décision.
- Non vu : la zone après signature, car je ne signe rien.

## À ne pas casser

- La réserve imprimée dans l'aperçu avec sa date et son responsable, et les coches qui suivent.
- La même somme dans la frise, l'encadré, l'article 2 et l'écran.
- La confirmation immédiate de « Lever » et « Retirer », et les fenêtres qui citent la réserve exacte.
- « Retirer » refuse sans motif et ne perd rien.
- Hors ligne : la saisie reste, « Réessayer » a envoyé texte, date et responsable, une seule fois.
- « Aucune autre réserve » allume l'étape 3 et sa carte, et dit la suite.
- La fenêtre « Faire signer la réception · 1 sur 2 », qui liste ce qui manque ; le refus clair avant « Installé ».
- À 1180 : hauteur 820, colonne de droite, signature et bouton doré à la place de la maquette.
- Aucun montant pour le technicien, écran, PDF et réseau.

## Pas essayé / à vérifier

- Signature, « Continuer », état signé, envoi au client : interdits. Donc pas vu non plus si l'envoi WhatsApp de l'acte prévient pour un client opposé (81) ; la lane écrit que cet avertissement a été retiré du lot.
- « Générer le pack de remise » : pas touché, il écrirait des pièces.
- Reprise hors ligne AVEC photo : pas rejouée ce tour (erreur de mon script).
- La grille des 6 contrôles de la maquette : aucun chantier vu n'a d'essai saisi ; la carte Réserves commence donc plus haut, je ne le compte pas.
- À vérifier : une photo ajoutée à une réserve existante n'apparaissait pas encore 5 s après, sous « Tout est enregistré » ; elle est là au rechargement. Vu une fois (`photo-73-1180`, `photo-relue-73-responsable`).
- À vérifier : un envoi de photo échoué puis un autre geste réussi : l'en-tête redit que tout va bien et « Réessayer » disparaît, photo non enregistrée. Vu une fois, échec provoqué par mon script.
- À vérifier : montant pour le technicien dans un ticket SAV ou une note dictée née de la réserve : aucun créé.
- À vérifier : le fil du 75 dit « Date de pose réelle : jeudi 24 décembre », l'en-tête « pose le mercredi 16 déc. » (peut venir de la base d'essai).

## Données changées et restées dans la base

- **Chantier 76** : réserve 4 « Tableau AC à étiqueter (à faire avant le 15/01/2027) » ajoutée puis levée ; il affiche « 1 levée ».
- **Chantier 75** : réserve 5 « Essai relecteur tour 6 : cache-câble à poser (à faire avant le 15/01/2027) » ajoutée puis retirée, motif « Essai de relecture, saisie par erreur » ; il affiche « 1 retirée ».
- **Chantier 73** : réserve 6 « Onduleur à refixer, retenue de 900 DH » ajoutée, puis levée, avec une photo d'essai (une capture d'écran) ; il affiche « 1 levée ».
- Les lignes de journal de ces gestes. Seules mes propres réserves ont été levées ou retirées. Rien signé, rien émis, rien envoyé, aucun fichier du produit modifié.
