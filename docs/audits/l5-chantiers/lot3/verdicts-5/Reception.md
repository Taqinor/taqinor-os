# Réception — verdict du 5e tour (relecteur neuf)

Pile locale `127.0.0.1:5261`, tête `5ff2fc0376`. Écran « Réception » vu au téléphone (390×844), à la taille de la maquette (1180×820) et à 1440.
Profils : responsable, directeur, technicien. Chantiers : 73, 75, 76, 77. Captures : `../preuve-5/Reception-*.png`.

## Verdict : PROCHE

Plus aucun point majeur : une réserve à échéance s'imprime dans le procès-verbal et « sans réserve » n'est pas coché ; les montants sont les mêmes partout.
Il reste des points moyens : « Lever » n'est confirmé par aucun message, les champs « Responsable » et « À lever avant le » ne ressemblent pas à des champs et ne se corrigent plus après l'ajout, et la liste des pièces est coupée au milieu d'une ligne à 1180.
À 1180, la carcasse est au pixel près (en-tête, étapes, colonne de droite, zone de signature, bouton doré, hauteur 820), sauf « Signer ici », 7 à 8 px trop bas.

## Ce qui sépare de FIDÈLE

### Moyen

| Id | Ce qu'on voit | Attendu | Preuve | Fermeture |
|---|---|---|---|---|
| RC5-1 | « Lever » ne dit rien : ni message, ni changement immédiat. Vu deux fois (chantier 76, à 390 et à 1180 ; surveillé jusqu'à 3 s après la fin de la relecture). Pendant la relecture (3 s, jusqu'à 12,6 s une fois sous charge sur « Retirer »), la réserve est encore « Ouverte », boutons gris, et l'en-tête dit « Tout est enregistré ». « Retirer » est muet aussi ; « Ajouter », lui, confirme | « Réserve levée : … », et la réserve marquée levée tout de suite | `levee-instant-390`, `levee-1180` | fermable par le code |
| RC5-2 | « Qui la lève » et la date n'ont ni cadre ni fond : on ne voit pas que ce sont des champs. À 390, ils sont SOUS « Ajouter » : on valide avant de les voir | Champs encadrés, placés avant « Ajouter » | `champs-390`, `saisie-76-1180` | fermable par le code |
| RC5-3 | Une réserve ajoutée sans date ni responsable ne se corrige plus (pas de « Modifier ») : il faut la retirer et la ressaisir | « Modifier », comme la maquette | `ajoutee-76-390-entier` | fermable par le code |
| RC5-4 | À 1180, la liste « Remis au client » coupe une ligne en deux : « Fiches techniques » (75), « Schéma » (76, 77, 73 technicien), « Garantie de pose » (73 directeur) | Un nombre entier de lignes, ou un repère qu'il y en a d'autres | `cote-a-cote-1180`, `technicien-73-1180`, `directeur-73-1180` | fermable par le code |
| RC5-5 | L'écran dit « onglet Jalons », le bouton ouvre la fiche sur « Aperçu » | La fiche s'ouvre sur « Jalons » | `fiche-ouverte-1180` | fermable par le code |
| RC5-6 | Toucher une case de la liste ne fait rien et ne dit rien, alors que c'est un dessin de case à cocher | Case cochable, ou pastille d'état qui ne ressemble pas à une case | `cases-1180` | demande une décision de Reda |
| RC5-7 | « Identifiants de l'application, à créer avec le client » sans le bouton « Créer maintenant » : rien à faire depuis l'écran | Le bouton, ou une phrase qui dit où les créer | `cote-a-cote-1180` | demande une décision de Reda |
| RC5-8 | Le procès-verbal affirme « notices et fiches techniques remises ce jour » et « votre installation fonctionne » alors que l'écran dit « 0 sur 5 » et que l'acte dit « Mise en service : Date à porter » | Un texte d'acte qui suit l'état réel | `pv-responsable-75-p1`, `pv-responsable-75-p2` | demande une décision de Reda |

### Mineur

| Id | Ce qu'on voit | Preuve | Fermeture |
|---|---|---|---|
| RC5-9 | À 1180, l'étape 3 quand elle est en cours est coupée : « En cours · 0 sur 5 · 5 ma… » ; sa barre reste grise (seul un halo la signale) | `aucune-autre-1180` | fermable par le code |
| RC5-10 | À 390, « Ajouter une photo » déborde de sa vignette de 56 px, sans pictogramme | `ajoutee-75-390` | fermable par le code |
| RC5-11 | À 390, « Ajouter » est seul sur sa ligne | `champs-390` | fermable par le code |
| RC5-12 | À 390, la coche de l'état (« Tout est enregistré ») et le message d'échec sont collés au bord gauche (x 22, titre à x 97) | `technicien-73-390`, `retour-ligne-390` | fermable par le code |
| RC5-13 | Technicien à 390 : « Version sans montant · » finit par un point qui ne sépare rien, le lien passant à la ligne | `technicien-73-390-entier` | fermable par le code |
| RC5-14 | Journal : une réserve notée ici s'inscrit « Réserve ajoutée (Recette) », à côté de « (Réception) » pour les autres | texte du journal relevé par script, sans capture dédiée | fermable par le code |
| RC5-15 | « Signer ici » et sa ligne 7 à 8 px plus bas que la maquette (libellé y 608 contre 601, ligne 632 contre 624) | `cote-a-cote-1180` | fermable par le code |
| RC5-16 | Rayon des boutons 11 px contre 12 | mesure | fermable par le code |
| RC5-17 | « Omar Chraibi » sans « M. » ; amorce « Ajouter une réserve » sans « : ce qui reste à faire » | `cote-a-cote-1180` | fermable par le code |
| RC5-18 | « Dicter » absent, remplacé par « Ajouter » | `cote-a-cote-1180` | demande une décision de Reda |
| RC5-19 | « Le client est prévenu quand elle est levée » absent (exact tant que rien n'est envoyé) | `cote-a-cote-1180` | demande une décision de Reda |
| RC5-20 | Sous le bouton doré : « Deux temps : le procès-verbal est préparé… » au lieu de « Après la signature : le client reçoit son dossier… » | `cote-a-cote-1180` | demande une décision de Reda |
| RC5-21 | Pièces « Notice simple d'utilisation » et « Numéros de série » absentes de la liste | `cote-a-cote-1180` | demande une décision de Reda |

Écarts à garder, à dire « gardé » dans le registre : « Lever » / « Retirer » à la place de « Modifier » (décision ACHT1528 pour « Retirer ») ; « 1 onduleur » et « pose le … » dans l'en-tête, plus précis que la maquette ; « Tout est enregistré » sans « sur la tablette ».

## Contrôles demandés

| Contrôle | Résultat | Preuve |
|---|---|---|
| **Essentiel** : réserve finissant par une date entre parenthèses | **Bon.** 76, « Tableau AC à étiqueter (à faire avant le 15/01/2027) » sans date ni responsable : imprimée, « avec les réserves » coché, « sans réserve » non coché, titre « délai de levée à convenir ». 75, avec date et responsable : imprimée avec les deux, mêmes coches. Rien signé | `pv76-avec-p1`, `pv75-avec-p1` |
| La même réserve, une fois levée ou retirée | Levée (76) : elle quitte l'aperçu, aucune case cochée d'avance. Retirée (75) : il reste les deux réserves d'origine | `pv76-apres-levee-p1`, `pv75-apres-p1` |
| Échéancier du procès-verbal = encadré (75) | **Bon.** 16 200 (reste de la livraison) + 8 100 (solde) = 24 300 DH dans l'échéancier, l'encadré, l'article 2 et l'écran. 77 : 114 000 + 19 000 = 133 000 partout | `pv-responsable-75-p1`, `pv-responsable-77-p1` |
| Message après « Lever » | **Absent** (RC5-1) | `levee-1180` |
| Technicien sans montant | **Bon.** 0 « DH » à l'écran et dans le PDF du chantier 73 | `pv-technicien-73-p1` |

## Sort des points du 4e tour

RC4-1 à RC4-13 : **5 RÉGLÉ, 4 PARTIEL, 4 NON FAIT, 0 RÉGRESSION.**

| Point | Sort | Ce que j'ai vu |
|---|---|---|
| RC4-1 | RÉGLÉ | La réserve à date finale s'imprime, « sans réserve » non coché |
| RC4-2 | RÉGLÉ | Date et responsable imprimés ; sans date, « délai de levée à convenir » |
| RC4-3 | PARTIEL | Les deux champs existent, mais peu visibles et sans correction après coup (RC5-2, RC5-3) |
| RC4-4 | RÉGLÉ | Hors ligne dit en clair ; texte et photo gardés ; « Réessayer » a envoyé réserve, date, responsable et photo |
| RC4-5 | NON FAIT | Cases inertes (RC5-6, décision) |
| RC4-6 | RÉGLÉ | « 0 sur 5 · 5 manquent » = 5 lignes obligatoires, le facultatif est hors compte |
| RC4-7 | PARTIEL | Bord net à 1440 ; encore coupé à 1180 (RC5-4) |
| RC4-8 | NON FAIT | « Créer maintenant » absent (RC5-7, décision) |
| RC4-9 | NON FAIT | Fiche ouverte sur « Aperçu » (RC5-5) |
| RC4-10 | RÉGLÉ | « Passez aux documents remis. » |
| RC4-11 | PARTIEL | Plus rien de coupé à 390 ; étape 3 coupée à 1180 (RC5-9) |
| RC4-12 | PARTIEL | Cartes 172 à 194 px au lieu d'environ 300, page 75 de 2 145 px contre 2 357 ; « Ajouter » seul, vignette qui déborde (RC5-10, RC5-11) |
| RC4-13 | NON FAIT | Texte de l'acte inchangé (RC5-8, décision) |

Points de forme du 4e tour : RÉGLÉ : l'écart de 48 px dans la colonne de droite ; « Réserve notée » affichée quand la liste est à jour. NON FAIT : Dicter, « Le client est prévenu… », point orphelin, coche au bord, rayon, barre grise de l'étape 3.

Les 15 points en retard du 2e tour : **4 RÉGLÉ, 1 PARTIEL, 10 NON FAIT.**
RÉGLÉ : E12, E13, G2, G12. PARTIEL : G4. NON FAIT : E3, E4 (à garder), E5, E7, E9, E10, E14, E16 (à garder), G9, G11.
Les partiels d'alors : E8 et G7 RÉGLÉ ; E11 et G8 encore PARTIEL.

## ACHT1405 : NON TENUE À L'ÉCRAN

Tenu : hauteur de 820 px, plus de « Émettre », vocabulaire et version sans montant du technicien.
Pas tenu : aucun message après « Lever » (T2-4) ; écarts encore visibles sans raison « gardé » nommée (Dicter, promesse après la signature, point orphelin).
Non vu : la zone après signature (T2-1), car je ne signe rien.

## À ne pas casser

- La réserve imprimée dans l'aperçu avec sa date et son responsable, et les coches qui suivent.
- La même somme dans l'échéancier, l'encadré, l'article 2 et l'écran.
- La reprise hors ligne : rien n'est perdu, « Réessayer » envoie tout, photo comprise.
- « Retirer » refuse sans motif, puis garde la réserve barrée avec date, auteur, motif et photo.
- Les 4 étapes mènent à la bonne carte à 390 ; « Aucune autre réserve » fait passer à la suite.
- Les refus clairs : signature impossible avant « Installé », chantier hors portée en 404, avis du directeur.
- La fenêtre « Faire signer · 1 sur 2 » qui liste ce qui manque avant de continuer.

## Pas essayé / à vérifier

- Signature, « Continuer », état signé, levée ou retrait après signature : interdits par la consigne.
- « Générer le pack de remise » : pas touché, il écrirait des pièces.
- La grille des 6 contrôles de la maquette : aucun des chantiers vus n'a d'essai saisi. C'est aussi pourquoi la carte Réserves commence plus haut (326 contre 452) ; je ne le compte pas comme un défaut.
- À vérifier : la fenêtre de signature demande de traduire les réserves en arabe ; je n'ai pas vu où le faire.
- À vérifier : photo ajoutée sur une réserve déjà notée.

## Données changées et restées dans la base

- **Chantier 76** : deux réserves ajoutées puis levées, « Tableau AC à étiqueter (à faire avant le 15/01/2027) » et « Essai relecteur tour 5 : étiquette à poser, à lever ». Il affiche « 2 levées » (0 avant) et l'étape 2 « Fait · toutes levées », plus des lignes de journal.
- **Chantier 75** : une réserve ajoutée (Équipe Youssef, 15/01/2027, photo grise d'essai, pièce jointe 153) puis retirée, motif « Essai de relecture, saisie par erreur ». Il affiche « 1 retirée » ; la photo et les lignes de journal restent.
- Rien signé, rien émis, rien envoyé, aucun fichier du produit modifié.
