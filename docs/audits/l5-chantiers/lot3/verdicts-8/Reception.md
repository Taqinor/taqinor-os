# Réception — verdict du 8e tour (relecteur neuf)

Pile locale `127.0.0.1:5261`, tête servie `af9c55eb59`, base neuve, jeudi 24/12/2026. Écran vu à la taille de la maquette (1180×820) et au téléphone (390×844).
Profils : responsable, directeur, technicien. Chantiers : 73, 74, 75, 76, 77, 81, 82. Captures : `../preuve-8/Reception-*.png`.

## Verdict : PROCHE

Un point majeur : à la taille de la maquette, la carte « Remis au client aujourd'hui » n'affiche plus aucune pièce, y compris sur le chantier de la maquette (75). Au 7e tour, seuls 73, 81 et 82 étaient touchés.
Trois points moyens restent : pas de « Modifier », la fiche s'ouvre toujours sur « Aperçu » au lieu de « Jalons », et la page remonte toute seule au téléphone.
Le procès-verbal du technicien redevient lisible.

## Ce qui sépare de FIDÈLE

### Majeur

| Id | Ce qu'on voit | Attendu | Preuve | Fermeture |
|---|---|---|---|---|
| RC8-1 (RC7-2, régression élargie) | À 1180×820, chantiers 75, 73, 77, 81 et 82 : « Remis au client aujourd'hui · 0 sur 5 », puis environ 144 px de blanc. Même chose pour le directeur, le responsable et le technicien (73). Les 7 lignes (15 sur 73) existent, mais la vue qui les contient a une hauteur de 0 px (hauteur maximale calculée : 0 px). La molette ne les fait pas apparaître. Vide aussi à 1280×800 et 1366×768 (75 et 73), et sur 73 à 1440×900. Seul 74 montre sa liste | Les pièces, comme la maquette : au moins trois lignes entières, et les autres en faisant défiler | `cote-a-cote-1180`, `planche-liste-vide-1180`, `liste-75-1180-molette` | fermable par le code |

### Moyen

| Id | Ce qu'on voit | Attendu | Preuve | Fermeture |
|---|---|---|---|---|
| RC7-3 | Aucun « Modifier », ni sur 75 ni sur 73 avec trois réserves : seulement « Lever » et « Retirer ». Une faute, une date ou un responsable ne se corrigent pas | « Modifier », comme la maquette | `cote-a-cote-1180`, `trois-73-390-entier` | fermable par le code (route serveur) |
| RC7-4 | « Ouvrir la fiche du chantier » mène à `/chantiers?id=75&onglet=jalons`, mais la fiche reste sur « Aperçu ». Rejoué trois fois, deux à 1180 et une à 390, jusqu'à trois secondes d'attente : « Jalons » n'est pas choisi. Il faut encore toucher « Ouvrir les jalons » | La fiche s'ouvre sur « Jalons », que l'écran annonce | `ouvrir-fiche-75-1180`, `ouvrir-fiche-75-390` | fermable par le code |
| RC7-5 | Au téléphone, toucher « Lever » ou « Retirer » remonte la page en haut (374 px avant, 0 ensuite), même si on annule. La réserve touchée passe de 250 à 624 px. La confirmation n'était visible que parce qu'il restait peu de réserves : « Réserve levée. » s'affiche à 817 px sur 844 avec deux réserves encore ouvertes. Avec une de plus, elle sortirait de l'écran (déduit, pas vu) | La page reste où elle était | `defile-lever-avant-390`, `defile-lever-apres-390`, `planche-390` | fermable par le code |

### Mineur

| Id | Ce qu'on voit | Preuve | Fermeture |
|---|---|---|---|
| RC8-2 (régression d'E12 et E13) | Sur 75, la signature est à 565 px (maquette 553) et le bouton doré à 673 (maquette 661) : 12 px trop bas. La carte déborde d'autant et sa dernière ligne touche le bord. Sur 74, le bouton est bien à 661 | `cote-a-cote-1180`, `planche-fiche-74` | fermable par le code |
| RC8-3 (reste de RC7-1) | Procès-verbal du technicien : une réserve qui COMMENCE par le montant (« Retenue de 900 DH tant que le coffret AC n'est pas fermé ») devient « Réserve n° 2 — détail au dossier du chantier ». Date et responsable y sont, le défaut (le coffret) non. L'écran, lui, le dit | `pv73-technicien-ouverte-p1` | fermable par le code (serveur) |
| RC8-4 (nouveau) | À 390, « 2 réserves notées  2 levées · 1 retirée » sort de la marge et touche le bord de la carte | `compteur-reserves-390` | fermable par le code |
| RC8-5 (nouveau) | La carte tournée vers le client parle en jargon : « Certificat de recette IEC 62446-1 », « Dossier réglementaire loi 82-21 », « PV de mise sous tension » | `planche-390-entiers` | fermable par le code (libellés) |
| RC7-8 | Fil : « Réserve ajoutée (Recette) » pour mes trois réserves notées ici ; celles de la base disent « (Réception) » | `fil-73-1180`, `ouvrir-fiche-75-1180` | fermable par le code |
| RC7-9 | « Omar Chraibi » sans « M. » | `cote-a-cote-1180` | fermable par le code (civilité à servir) |
| RC7-10 | « Dicter » absent, « Ajouter » à la place | `cote-a-cote-1180` | décision de Reda : dictée sur cet écran, ou non |
| RC7-11 | « Le client est prévenu quand elle est levée » absent | `cote-a-cote-1180` | décision de Reda : prévenir le client, ou non |
| RC7-12 | « Deux temps : le procès-verbal de réception est préparé… » au lieu de « Après la signature : le client reçoit son dossier par WhatsApp… » | `cote-a-cote-1180` | décision de Reda : envoyer le dossier après signature, ou non |
| RC7-13 | « Notice simple d'utilisation » et « Numéros de série » absents de la liste (vue entière à 390) | `planche-390-entiers` | décision de Reda : ces pièces font-elles partie de la remise |
| RC7-14 | « Créer maintenant » absent ; une phrase le remplace | `cote-a-cote-1180` | décision de Reda : créer l'accès client d'ici, ou non |

Écarts à garder : « Lever » et « Retirer » (à côté du futur « Modifier ») ; « 1 onduleur » et « pose le … » dans l'en-tête ; « Tout est enregistré » sans « sur la tablette » ; les tirets au lieu des cases.

## Sort des points du 7e tour : 2 RÉGLÉ, 1 PARTIEL, 10 NON FAIT, 1 RÉGRESSION

| Point | Sort | Ce que j'ai vu |
|---|---|---|
| RC7-1 | PARTIEL | Trois réserves ouvertes, trois imprimées. « Onduleur à refixer (signalée le 24/12/2026 ; à lever avant le 15/01/2027 ; responsable : Équipe Hamza) », sans le montant. « Réserve n° 2 » est bien la deuxième. Reste RC8-3. `pv73-technicien-ouverte-p1`, à comparer à `pv73-responsable-trois-p1` |
| RC7-2 | RÉGRESSION | De trois chantiers à cinq, dont celui de la maquette : RC8-1 |
| RC7-3, RC7-4, RC7-5 | NON FAIT | Voir les moyens |
| RC7-6 | RÉGLÉ | Responsable et directeur lisent « La création ne se fait pas depuis cet écran. » ; seul le technicien lit « demandez-la au bureau ». `planche-liste-vide-1180` |
| RC7-7 | RÉGLÉ | 74 : trois lignes entières, « manque » entier, le reste en défilant. `planche-fiche-74` |
| RC7-8, RC7-9 | NON FAIT | Voir les mineurs |
| RC7-10 à RC7-14 | NON FAIT | Décisions de Reda |

## Les 15 points en retard du 2e tour : 3 RÉGLÉ, 2 PARTIEL, 8 NON FAIT, 2 RÉGRESSION

- RÉGLÉ : E9, G2, G12.
- RÉGRESSION : E12 et E13 (signature et bouton doré 12 px trop bas sur 75) : RC8-2.
- PARTIEL : G4 (date et responsable se saisissent, ne se corrigent pas), E10 (une phrase, pas de bouton).
- NON FAIT : E3, E5, E7, E14, G9, G11 ; et E4, E16, à garder.
- Hors de ces 15 : E11 (liste de droite) est de nouveau cassé, RC8-1.

## Contrôles demandés

| Contrôle | Résultat | Preuve |
|---|---|---|
| Points de recette dans les mots du client | **Pas vu.** Les sept chantiers ouverts affichent « aucun essai », et une recette saisie ne s'efface pas : je n'en ai pas créé | `directeur-76-1180`, `directeur-77-1180` |
| Montant caché au technicien | **Bon.** Aucun « 900 DH » sur 7 écrans (réception, fiche, ma journée, sur le toit, fin de journée, aujourd'hui, liste), ni dans 120 réponses du serveur, ni dans son procès-verbal | `ouverte-technicien-*`, `pv73-technicien-ouverte-p1` |
| Le procès-verbal n'affirme que ce qui est coché | **Bon** (73 et 75) : « fonctionne » et « notices » sont des cases vides, « Date à porter » | `pv-responsable-75-p1` |
| Réserve finissant par une date entre parenthèses | **Bon.** Imprimée en entier, « avec les réserves » coché, « sans réserve » vide | `pv73-responsable-trois-p1` |
| Échéancier = encadré = écran (75) | **Bon.** 16 200 + 8 100 = 24 300 DH | `pv-responsable-75-p2` |
| « Lever » et « Retirer » | **Bon à 1180**, message sous la liste. « Retirer » refuse sans motif et dit quoi faire. Au téléphone : RC7-5 | `levee-73-1180`, `retirer-sans-motif-390` |
| Hors ligne avec photo | **Bon.** Texte et photo gardés, une seule réserve après « Réessayer » | `hors-ligne-390`, `trois-73-390-entier` |
| « Faire signer la réception » | **Bon** jusqu'à la fenêtre « 1 sur 2 », qui liste ce qui manque. Arrêté là, rien envoyé | `dialogue-signer-75-1180` |
| Chantier hors de l'équipe du technicien (75) | **Bon.** « Introuvable ou vous n'y avez pas accès » | `technicien-75-1180` |

## ACHT1405 : NON TENUE À L'ÉCRAN

- Tenu : page de 820 px ; plus d'« Émettre » ; message après « Lever » ; plus de fausses cases ; version sans montant du technicien ; en-tête sans référence interne.
- Pas tenu : la liste des pièces à 1180×820 (RC8-1), « Modifier », « Créer maintenant », « Dicter », la promesse après signature. Les trois derniers attendent une décision.
- Pas vu : la suite de la signature, car je ne signe rien.

## À ne pas casser

- La réserve imprimée avec sa date et son responsable, et la bonne case cochée.
- La même somme dans l'échéancier, l'encadré et l'écran.
- Le masque du technicien : seul le montant disparaît sur la carte et dans le fil.
- Les fenêtres « Lever » et « Retirer », qui citent la réserve exacte.
- La reprise hors ligne, photo comprise, sans doublon.
- La liste de 74, et la liste entière à 390.
- « Aucune autre réserve », qui allume l'étape 3 et sa carte.

## Pas essayé / à vérifier

- Signature, « Continuer », état signé, envoi au client : interdits.
- « Générer le pack de remise » : pas touché, il écrirait des pièces.
- La grille des 6 contrôles de la maquette et ses mots : aucun chantier n'a d'essai. La carte Réserves commence donc plus haut ; je ne le compte pas.
- Procès-verbaux de 74, 81 et 82 : texte relu (montants, aucune case cochée), pages pas regardées ; ceux de 76 et 77 pas ouverts.
- Photo ajoutée à une réserve déjà enregistrée : pas rejouée.

## Données changées et restées dans la base

- **Chantier 73**, trois réserves ajoutées par moi : « Onduleur à refixer, retenue de 900 DH » et « Retenue de 900 DH tant que le coffret AC n'est pas fermé », puis levées ; « Tableau AC à étiqueter (à faire avant le 15/01/2027) », avec une photo d'essai, puis retirée, motif « Essai de relecture ».
- Les lignes de journal de ces gestes. Aucune réserve d'origine touchée. Rien signé, émis, envoyé ni supprimé ; aucun fichier du produit modifié.
