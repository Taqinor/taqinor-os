# Réception — verdict du 7e tour (relecteur neuf)

Pile locale `127.0.0.1:5261`, tête `ff56ad77f1`. Écran « Réception » vu au téléphone (390×844), à la taille de la maquette (1180×820) et à 1440.
Profils : responsable, directeur, deux techniciens. Chantiers : 73, 74, 75, 76, 77, 81, 82. Captures : `../preuve-7/Reception-*.png`.

## Verdict : PROCHE

Aucun point majeur. Le procès-verbal n'affirme plus que l'installation fonctionne ni que les notices sont remises, et le technicien lit de nouveau ce qu'il doit réparer sur l'écran.
Il reste 5 points moyens, tous fermables par le code. Un est une régression : à la taille tablette, la liste des pièces à remettre est vide pour le responsable quand le bandeau rouge s'affiche.
Dans le procès-verbal ouvert par le technicien, les réserves qui portent un montant n'ont plus aucun texte utile.

## Ce qui sépare de FIDÈLE

### Moyen

| Id | Ce qu'on voit | Attendu | Preuve | Fermeture |
|---|---|---|---|---|
| RC7-1 (reste de RC6-4) | Procès-verbal ouvert par le technicien (73) : l'encadré des réserves porte trois lignes identiques « Mention portant un montant : non reproduite dans cette version. », avec « avec les réserves ci-dessous » coché. Ni défaut, ni date, ni responsable. L'écran, lui, dit bien « Onduleur à refixer, retenue de [montant réservé au bureau] » | Le défaut, sa date et son responsable, sans le montant : « Onduleur à refixer (à lever avant le 15 janv.) » | `pv73-technicien-ouverte-p1`, à comparer à `pv73-responsable-montant-p1` | fermable par le code (serveur) |
| RC7-2 (RC6-7, régression) | À 1180×820, responsable, chantiers 73, 81 et 82 (bandeau rouge « La réception n'est pas encore possible ») : « Remis au client aujourd'hui · 0 sur 5 » et aucune pièce dessous. La zone mesure 0 px de haut et ne défile pas. Au 6e tour il en restait une | Au moins trois lignes entières, ou une liste qui défile | `planche-liste-vide-1180`, `levee-73-1180` | fermable par le code |
| RC7-3 (RC6-2) | Aucun « Modifier » : une réserve notée avec une faute, sans date ou sans responsable ne se corrige pas. Il faut la retirer et la refaire | « Modifier », comme la maquette | `ajoutee-76-390`, `cote-a-cote-1180` | fermable par le code (route serveur à créer) |
| RC7-4 (RC6-3) | L'écran dit « onglet Jalons ». Le lien porte bien `onglet=jalons`, mais la fiche s'ouvre sur l'aperçu, sans onglet Jalons visible, seulement un bouton « Ouvrir les jalons » | La fiche s'ouvre sur « Jalons » | `fiche-depuis-reception-1180` | fermable par le code |
| RC7-5 (nouveau dans mes relevés) | Au téléphone, toucher « Lever » fait remonter la page tout en haut, même si on annule (rejoué deux fois : 476 px avant, 0 ensuite). Après la levée, « Réserve levée. » est à 1 162 px, hors de l'écran de 844 px : on ne la voit pas, et il faut redescendre à la réserve suivante. Même chose pour « Retirer » | La page reste où elle était, la confirmation se voit | `planche-saut-390`, `levee-73-390`, `retiree-instant-390` | fermable par le code |

### Mineur

| Id | Ce qu'on voit | Preuve | Fermeture |
|---|---|---|---|
| RC7-6 (nouveau) | « Identifiants de l'application : […] demandez-la au bureau » s'affiche aussi au responsable et au directeur, qui sont le bureau | `cote-a-cote-1180`, `directeur-75-1180` | fermable par le code |
| RC7-7 (nouveau) | Chantier 74 à 1180 : la 4e ligne, « Procès-verbal de recette pompage », est coupée en deux et son état se lit « manq… » | `planche-74-et-75bas-1180` | fermable par le code |
| RC7-8 (RC6-9) | Fil : « Réserve ajoutée (Recette) » pour une réserve notée ici, « (Réception) » pour les autres | `fiche-depuis-reception-1180`, `technicien-fiche73-fil` | fermable par le code |
| RC7-9 (reste de RC6-10) | « Omar Chraibi » sans « M. » | `cote-a-cote-1180` | fermable par le code (civilité à servir) |
| RC7-10 (RC6-11) | « Dicter » absent, « Ajouter » à la place | `cote-a-cote-1180` | demande une décision de Reda |
| RC7-11 (RC6-12) | « Le client est prévenu quand elle est levée » absent (exact tant que rien ne part) | `cote-a-cote-1180` | demande une décision de Reda |
| RC7-12 (RC6-13) | « Deux temps : le procès-verbal de réception est préparé… » au lieu de « Après la signature : le client reçoit son dossier par WhatsApp… » | `cote-a-cote-1180` | demande une décision de Reda |
| RC7-13 (RC6-14) | « Notice simple d'utilisation » et « Numéros de série » absents de la liste | `cote-a-cote-1180` | demande une décision de Reda |
| RC7-14 (reste de RC6-6) | « Créer maintenant » absent ; une phrase le remplace | `cote-a-cote-1180` | demande une décision de Reda |

Écarts à garder : « Lever » et « Retirer » (à côté du futur « Modifier ») ; « 1 onduleur » et « pose le … » dans l'en-tête ; « Tout est enregistré » sans « sur la tablette » ; les tirets au lieu des cases.

## Sort des points du 6e tour : 4 RÉGLÉ, 2 PARTIEL, 7 NON FAIT, 1 RÉGRESSION

| Point | Sort | Ce que j'ai vu |
|---|---|---|
| RC6-1 | RÉGLÉ | Procès-verbaux de 73, 74, 75, 76, 77 et 81 : « En signant, vous constatez […] que le travail prévu au contrat a été réalisé ». « Fonctionne » et « notices remises » n'existent plus que comme cases non cochées ; « Mise en service : Date à porter ». `pv-responsable-75-p1`, `pv-responsable-81-p1` |
| RC6-2 | NON FAIT | RC7-3 |
| RC6-3 | NON FAIT | RC7-4 |
| RC6-4 | PARTIEL | Réglé sur la carte et le fil (`ouverte-technicien-reception73`, `technicien-fiche73-fil`). Pas dans le procès-verbal : RC7-1 |
| RC6-5 | RÉGLÉ | Un tiret et l'état en toutes lettres ; plus rien ne ressemble à une case |
| RC6-6 | RÉGLÉ | La phrase dit que la création ne se fait pas ici. Reste : RC7-6, RC7-14 |
| RC6-7 | RÉGRESSION | De mineur à moyen : RC7-2 |
| RC6-8 | RÉGLÉ | « Ajouter une réserve » entier à 390. `planche-saut-390` |
| RC6-9 | NON FAIT | RC7-8 |
| RC6-10 | PARTIEL | « Ajouter une réserve : ce qui reste à faire » entier à 1180 ; « M. » manque |
| RC6-11 à RC6-14 | NON FAIT | RC7-10 à RC7-13, décisions |

## Les 15 points en retard du 2e tour : 5 RÉGLÉ, 2 PARTIEL, 8 NON FAIT

- RÉGLÉ : E9 (plus de fausses cases), E12 et E13 (signature et bouton doré à la hauteur de la maquette, 661 px pour le bouton), G2 (mêmes montants partout), G12 (plus de « sur la tablette »).
- PARTIEL : G4 (date et responsable se saisissent, ne se corrigent pas), E10 (une phrase, pas de bouton).
- NON FAIT : E3, E5, E7, E14, G9, G11 ; et E4, E16, à garder.
- Hors de ces 15 : E11 (liste de droite), réglé au 6e tour, est à refaire pour 73, 81 et 82 (RC7-2) ; G8 reste réglé.

## Contrôles demandés

| Contrôle | Résultat | Preuve |
|---|---|---|
| Le procès-verbal n'affirme plus « fonctionne » ni « notices remises » | **Bon**, six chantiers. À savoir : 73 et 81, pas encore posés, donnent un projet qui dit que l'entreprise « a achevé les travaux » ; l'écran refuse la réception avant « Installé » | `pv-responsable-81-p1` |
| « Modifier » une réserve | **Absent** | RC7-3 |
| Technicien : « Onduleur à refixer, retenue de [montant réservé au bureau] » | **Bon** sur la carte et le fil, ouverte puis levée | `ouverte-technicien-reception73`, `technicien-fiche73-fil` |
| Procès-verbal du technicien sans « [montant réservé au bureau] » | **Bon** (0 fois), mais les réserves y sont illisibles : RC7-1 | `pv73-technicien-ouverte-p1` |
| **Essentiel** : réserve finissant par une date entre parenthèses | **Bon.** Imprimée en entier sur 76 et 75, « avec les réserves » coché, « sans réserve » non coché. Levée (76) : elle disparaît, aucune case cochée. Retirée (75) : il reste les deux d'origine | `pv76-avant-p1`, `pv76-avec-p1`, `pv76-apres-levee-p1`, `pv75-avec-p1`, `pv75-apres-p1` |
| Échéancier = encadré (75) | **Bon.** 16 200 + 8 100 = 24 300 DH partout. 77 : 133 000 ; 74 : 105 000 | `pv-responsable-75-p2` |
| « Lever » et « Retirer » disent ce qu'ils ont fait | **Bon à 1180**, message immédiat et durable. Au téléphone il est écrit hors de vue : RC7-5 | `levee-73-1180`, `levee-73-390` |
| Hors ligne avec photo | **Bon.** Texte, date, responsable et photo gardés, envoyés une seule fois par « Réessayer » | `hors-ligne-390`, `ajoutee-75-390-entier` |
| Technicien hors équipe | « Chantier introuvable », 404 partout | `ouverte-technicien2-reception73` |

## Hors de cet écran, à passer au relecteur des droits

- **Fuite de montant, fiche du chantier 73, technicien.** Sous l'adresse : « T7-acces : badge chez le gardien, retenue de 900 DH, avance DH 900, reste 4 500 à encaisser · T7-horaires : 8 h à 17 h, gardien 900 DH ». Texte d'un autre relecteur, mais lu en clair avec le compte technicien. `technicien-fiche73-acces`

## ACHT1405 : NON TENUE À L'ÉCRAN

- Tenu : hauteur de 820 px ; plus de « Émettre » ; message après « Lever » ; plus de fausses cases ; version sans montant du technicien.
- Pas tenu : « Modifier », liste des pièces à 1180 (73, 81, 82), « Créer maintenant », « Dicter », promesse après la signature.
- Non vu : la zone après signature, car je ne signe rien.

## À ne pas casser

- La réserve imprimée avec sa date et son responsable, et les coches qui suivent.
- La même somme dans l'échéancier, l'encadré et l'écran.
- L'acte qui n'affirme que ce qui est coché ou daté.
- Le masque qui ne cache que le montant sur la carte et dans le fil.
- Les fenêtres « Lever » et « Retirer » qui citent la réserve exacte ; « Retirer » refuse sans motif.
- La reprise hors ligne, photo comprise, sans doublon.
- « Aucune autre réserve » allume l'étape 3 et sa carte ; « Faire signer · 1 sur 2 » liste ce qui manque.
- À 1180, signature et bouton doré à moins de 4 px de la maquette ; aucun débordement à 390.

## Pas essayé / à vérifier

- Signature, « Continuer », état signé, envoi au client : interdits. Je n'ai donc pas vu si un technicien peut faire signer la version de RC7-1.
- « Générer le pack de remise » : pas touché, il écrirait des pièces.
- La grille des 6 contrôles de la maquette : aucun chantier vu n'a d'essai saisi. La carte Réserves commence donc plus haut ; je ne le compte pas.
- Pas rejoué : une photo ajoutée à une réserve déjà enregistrée (doute du 6e tour).

## Données changées et restées dans la base

- **Chantier 76** : réserve « Tableau AC à étiqueter (à faire avant le 15/01/2027) » ajoutée puis levée.
- **Chantier 75** : réserve « Essai relecteur tour 7 : cache-câble à poser (à faire avant le 15/01/2027) » ajoutée avec une photo d'essai, puis retirée, motif « Essai de relecture, saisie par erreur ».
- **Chantier 73** : réserves « Onduleur à refixer, retenue de 900 DH » et « Coffret AC à fermer, reste 4 500 à encaisser » ajoutées puis levées (HTTP 200, `levee-73-1180` affiche « 2 levées »).
- Les lignes de journal de ces gestes. Seules mes propres réserves ont été levées ou retirées. Rien signé, rien émis, rien envoyé, aucun fichier du produit modifié.
