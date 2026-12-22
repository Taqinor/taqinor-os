# Matériel — seconde passe : PROCHE (passe 1 : PROCHE)

/chantiers/materiel, 1440×900. Pile chl5, sha e83a4ced0, rev_directeur, date du serveur 22/12. 0 erreur de console, 0 réponse 4xx/5xx. La fenêtre d'accueil (« Plus tard ») n'est pas comptée. Captures `preuve-2/Materiel-reel.png` et `-reel-entier.png` (1440×1151).

## Écarts restants
| n° | type | mesure | où / code probable |
|---|---|---|---|
| 1 | a | La carte « À commander maintenant » s'étire à la hauteur de la liste. Le bouton doré « Préparer la commande (2 articles) » tombe à y=931, sous le pli de 900, avec un grand blanc au-dessus. La page fait 1151 px contre 900. Dans la maquette, l'action principale est visible sans défiler. | `MaterielChantiers.jsx:344` `.mat-bouton-or` (colonne de droite, alignement) |
| 2 | a + données | « À charger demain matin » est à y=1067, sous le pli, et dit « Aucun chargement prévu. » alors que demain est Usine jour 4 (affiché par Ma journée et le Planning). | colonne de droite |
| 3 | a | La phrase du héros passe sur 2 lignes, et ses pastilles sont larges. | héros |
| 4 | a | Le fond du corps rgb(246,248,252) diffère du beige de la coque quand on défile. | `body` / CSS de la page |
| 5 | a | En-tête sans « Ctrl K ». | en-tête |
| 6 | a (cohérence) | Villa Idrissi : « Lun. 21 · équipe à choisir · Fixer la date », alors que le Planning ne la montre nulle part. | liste |
| 7 | d | « Nouveau chantier » est absent. | — |

## Sort des écarts de la passe 1
El Amrani et Boulangerie : **réglé** (« Complet, attend l'acompte »). Omar Tazi sans équipe : **réglé** (« Hamza Chef »). Bouton doré sous le pli : **non fait** (931). Chargement de demain : **non fait**. Villa Idrissi incohérente : **non fait**.
