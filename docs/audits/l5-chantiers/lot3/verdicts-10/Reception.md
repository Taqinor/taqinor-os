# Réception — verdict du 10e tour (relecteur neuf)

Pile locale `127.0.0.1:5261`, tête servie `306cc47fd` (dossier servi et fichiers de l'index comparés), base neuve, jeudi 24/12/2026. Écran vu à la taille de la maquette (1180×820) et au téléphone (390×844).
Profils : responsable, directeur, technicien. Chantiers : 73, 74, 75, 76, 77, 81, 82. Captures : `../preuve-10/Reception-*.png`. Verdict repris point par point : `verdicts-8/Reception.md` (pas de verdict 9 pour cet écran).

## Verdict : PROCHE

Le point majeur du 8e tour (liste des pièces vide) est réglé, et la signature et le bouton doré sont à leur place. Plus aucun majeur.
Trois points moyens séparent encore de FIDÈLE : pas de « Modifier », la fiche s'ouvre sur « Aperçu » au lieu de « Jalons », et au téléphone la page remonte en haut après un « Lever » ou un « Retirer » confirmé.

## Ce qui sépare de FIDÈLE

### Majeur

Aucun.

### Moyen

| Id | Ce qu'on voit | Attendu | Preuve | Fermeture |
|---|---|---|---|---|
| RC7-3 | Aucun « Modifier », ni sur 75 ni sur 73 avec quatre réserves : seulement « Lever » et « Retirer ». Une faute, une date ou un responsable ne se corrigent pas | « Modifier », le geste de la maquette | `cote-a-cote-1180`, `quatre-73-390-entier` | fermable par le code (route serveur à créer) |
| RC7-4 | « Ouvrir la fiche du chantier » mène à `/chantiers?id=75&onglet=jalons`, mais l'onglet choisi reste « Aperçu » (3 s d'attente, à 1180 et à 390). L'écran vient de dire « onglet Jalons » | La fiche s'ouvre sur « Jalons » | `ouvrir-fiche-75-1180`, `ouvrir-fiche-75-390` | fermable par le code (page des chantiers) |
| RC7-5 (partiel) | À 390, après un « Lever » ou un « Retirer » **confirmé**, la page va en haut et y reste : 374, 606, 402 et 400 px avant, 0 après. Six fois sur six, responsable et technicien. Qui lève plusieurs réserves doit redescendre à chaque fois. **Annulé** : la page revient à sa place en 0,7 s, après un aller-retour visible en haut. À 1180 rien ne bouge | La page reste où elle était | `planche-lever-390`, `lever-technicien-390` | fermable par le code |

### Mineur

| Id | Ce qu'on voit | Preuve | Fermeture |
|---|---|---|---|
| RC10-1 (reste de RC8-3) | Procès-verbal du technicien : « 900 DH retenus : goulotte à refermer… » s'imprime « : goulotte à refermer… », ligne qui commence par deux-points. « Retenue de 900 DH tant que… » devient « Tant que… », sans rien qui dise qu'un montant a été ôté. À l'écran la mention « [montant réservé au bureau] » y est | `planche-pv73` | fermable par le code ; si la mention doit aussi figurer sur l'acte : attend Reda |
| RC10-2 (reste de RC8-1) | Deux lignes de pièces visibles sur 7 (75, 81, 82) ou sur 15 (73, 77), la maquette en montre six ; sur 75 il reste environ 36 px de blanc dessous | `cote-a-cote-1180` | fermable par le code |
| RC10-3 | Réserve avec photo, envoi de la photo coupé : l'écran dit « Le dernier geste n'est pas enregistré » et vide le champ, sans montrer la réserve, pourtant créée (retrouvée à l'ouverture suivante). Coupure provoquée par mon outil | `err-f` | fermable par le code |
| RC10-4 | Sur 73 à 1180×820, le bouton « Faire signer la réception » (inactif) est coupé par le bas de la carte | `quatre-73-1180` | fermable par le code |
| RC8-5 (reste) | « Dossier réglementaire loi 82-21 » et « PV de mise sous tension » restent dans la carte tournée vers le client | `responsable-77-390-entier` | fermable par le code (libellés) |
| RC7-8 | Fil : « Réserve ajoutée (Recette) » pour une réserve notée ici ; celles de la base disent « (Réception) » | `fil-73-1180` | fermable par le code |
| RC7-9 | « Omar Chraibi » sans « M. » | `cote-a-cote-1180` | fermable par le code (civilité à servir) |
| RC7-10 | « Ajouter » à la place de « Dicter » | `cote-a-cote-1180` | attend Reda |
| RC7-11 | « Le client est prévenu quand elle est levée » absent | `cote-a-cote-1180` | attend Reda |
| RC7-12 | « Deux temps : le procès-verbal… » au lieu de « Après la signature : le client reçoit son dossier par WhatsApp… » | `cote-a-cote-1180` | attend Reda |
| RC7-13 | « Notice simple d'utilisation » et « Numéros de série » absents de la liste | `responsable-75-390-entier` | attend Reda |
| RC7-14 | « Créer maintenant » absent, une phrase le remplace | `cote-a-cote-1180` | attend Reda |

Écarts à garder : « Lever » et « Retirer » (à côté du futur « Modifier ») ; « 1 onduleur » et « pose le … » dans l'en-tête ; « Tout est enregistré » sans « sur la tablette » ; les tirets au lieu des cases.

## Sort des points du 8e tour

| Point | Sort | Ce que j'ai vu |
|---|---|---|
| RC8-1 (majeur) | RÉGLÉ | À 1180×820, la liste fait 96 px, deux lignes entières, sur 75, 73, 77, 81 et 82 ; 144 px, trois lignes, sur 74. On lit « Garantie des panneaux · à renseigner », « Garantie de l'onduleur · à renseigner ». La molette mène jusqu'à la dernière ligne partout. Directeur (75, 76) et technicien (73) : pareil. Reste RC10-2. `planche-listes-1180` |
| RC8-2, E12, E13 | RÉGLÉ | Sur 75 : signature à 553 px, bouton doré à 661 px, comme la maquette. `cote-a-cote-1180` |
| RC7-1, RC8-3 | RÉGLÉ pour le défaut | Les réserves qui commencent par un montant s'impriment avec leur défaut : version du bureau mot pour mot ; version du technicien avec le coffret et la goulotte, date et responsable. Reste RC10-1. `planche-pv73` |
| RC8-4 | RÉGLÉ | À 390, « 1 levée · 2 retirées » passe à la ligne, dans la marge. `planche-lever-390` |
| RC8-5 | PARTIEL | « Certificat des essais de l'installation », la norme en petit dessous ; deux libellés restent |
| RC7-5 | PARTIEL | Annulation et message réglés ; remontée après confirmation non |
| RC7-3, RC7-4, RC7-8, RC7-9 | NON FAIT | Voir plus haut |
| RC7-10 à RC7-14 | NON FAIT | Décisions de Reda |
| RC7-6, RC7-7 | toujours RÉGLÉ | Phrase juste selon le profil ; 74 à trois lignes entières |

Points du 2e tour : E9, G2, G12 toujours réglés ; E12, E13 et E11 réglés de nouveau ; G4 et E10 partiels ; E3, E5, E7, E14, G9, G11 non faits ; E4 et E16 à garder. Aucune régression vue.

## Contrôles demandés

| Contrôle | Résultat | Preuve |
|---|---|---|
| Règle du 24/12 (technicien) | **Bon à l'écran.** Il lit les quatre réserves entières, seul le montant devient « [montant réservé au bureau] », sur la carte et dans le fil. Aucun « 900 DH » sur 7 écrans ni dans 120 réponses du serveur. Sur le PDF : RC10-1 | `ouverte-technicien-*` |
| Le procès-verbal n'affirme que ce qui est coché | **Bon** (73, 75) : cases vides, « Date à porter » | `pv73-responsable-quatre-p1`, `pv-responsable-75-p1` |
| Réserve finissant par une date | **Bon.** Imprimée entière, « avec les réserves » coché, « sans réserve » vide | `planche-pv73` |
| Échéancier = encadré = écran (75) | **Bon.** 16 200 + 8 100 = 24 300 DH | `pv-responsable-75-p2` |
| Confirmations « Lever » et « Retirer » | **Bon.** Elles citent la réserve exacte ; « Retirer » refuse sans motif et dit quoi faire ; « Réserve levée. » toujours visible | `planche-lever-390`, `retiree-coffr-1180` |
| Hors ligne avec photo | **Bon.** Texte et photo gardés, une seule réserve avec sa photo après « Réessayer » | `hors-ligne-photo-390`, `ajout-technicien-390` |
| « Faire signer la réception » | **Bon** jusqu'à la fenêtre « 1 sur 2 », qui liste ce qui manque. Arrêté là | `dialogue-signer-75-1180` |
| « Aucune autre réserve » | **Bon.** L'écran annonce la suite | `aucune-autre-75-1180` |
| Chantier hors de l'équipe du technicien (75) | **Bon.** « Introuvable ou vous n'y avez pas accès » | `technicien-75-1180` |
| Page à 1180×820 et 390 | **Bon.** 820 px de haut ; rien ne déborde à 390, aucune cible sous 44 px | `responsable-75-390-entier` |

## ACHT1405 : NON TENUE À L'ÉCRAN

- Tenu : page de 820 px, positions de la maquette, liste des pièces lisible, message après « Lever », version du technicien.
- Pas tenu : « Modifier » (code) ; « Créer maintenant », « Dicter » et la promesse après signature (attendent Reda).
- Pas vu : l'état signé, car je ne signe rien.

## À ne pas casser

- La liste des pièces qui défile jusqu'au bout, et les positions 553 / 661 sur 75.
- La réserve imprimée avec son défaut, sa date et son responsable, et la bonne case cochée.
- La même somme dans l'échéancier, l'encadré et l'écran.
- Le masque du technicien à l'écran.
- Les confirmations qui citent la réserve, le refus sans motif, le message toujours visible.
- La reprise hors ligne avec photo, sans doublon ; le retour à la place après « Annuler ».

## Pas essayé / à vérifier

- Signature, « Continuer », état signé, envoi au client : interdits.
- « Générer le pack de remise » : pas touché, il écrirait des pièces.
- La grille des 6 contrôles : aucun chantier n'a d'essai saisi et un essai ne s'efface pas.
- Procès-verbaux de 74, 76, 77, 81 et 82 : pas ouverts.
- Photo ajoutée à une réserve déjà enregistrée : pas rejouée.
- RC10-3 : ce que fait « Réessayer » après une photo coupée, pas suivi jusqu'au bout.
- Une fois, le message après un premier ajout était au-dessus de l'écran ; pas revu au second essai.

## Données changées et restées dans la base

- **Chantier 73** (aucune réserve avant), sept réserves ajoutées par moi, toutes refermées. Levées : « Onduleur à refixer, retenue de 900 DH », « Capot du coffret DC à revisser » (deux fois, une avec photo), « Vis du rail à resserrer » (avec photo). Retirées, motif « Essai de relecture » : « Retenue de 900 DH tant que le coffret AC n'est pas fermé », « 900 DH retenus : goulotte à refermer… », « Tableau AC à étiqueter… ».
- Deux photos d'essai et les lignes de journal de ces gestes. Le chantier affiche donc « 4 levées · 3 retirées », sans réserve ouverte.
- Aucune réserve d'origine touchée. Rien signé, émis, envoyé ni supprimé ; aucun fichier du produit modifié.
