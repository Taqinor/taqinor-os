# Chantiers (Kanban) — seconde passe : PROCHE (passe 1 : PROCHE)

/chantiers, 1440×900. Pile chl5, sha e83a4ced0, rev_directeur, date du serveur 22/12. 0 erreur de console, 0 réponse 4xx/5xx. La fenêtre d'accueil (« Plus tard ») n'est pas comptée. Captures `preuve-2/Chantiers-reel.png` et `Chantiers-geste-liste.png`.

## Écarts restants
| n° | type | mesure | où / code probable |
|---|---|---|---|
| 1 | a | La ligne d'état des cartes répète souvent la colonne au lieu de dire l'état utile : « tout va bien : Signé » (Boulangerie, El Amrani), « Installé » (Omar Chraibi, que l'écran Aujourd'hui dit « installé depuis 9 jours, réception pas encore faite »). Dans Réceptionné, l'en-tête annonce « 40 000 DH à encaisser » mais les cartes disent « tout va bien ». La maquette donne une phrase utile par carte (« Acompte reçu, matériel à commander », « Réception à faire », …). | cartes / `pages/installations/views/KanbanView.jsx` (ligne d'état) |
| 2 | a | « Liste » ouvre l'ancien écran (titre « Chantiers 13 », Exporter Excel, Par étape / Liste / Kanban / Calendrier, menus déroulants, Entonnoir) au lieu de la liste de la maquette. Il n'y a pas de vue « Carte » : 0 bouton Carte. | bascule de vue / `InstallationsPage` |
| 3 | a | « Industriel / Commercial · 16 kWc » : « kWc » passe seul à la ligne (carte de 171 px de large, hauteur 159 contre 143 pour ses voisines). | carte / KanbanView |
| 4 | a | En-tête : pas de « Ctrl K », une icône de grille d'applications en plus, recherche à x=903 au lieu d'environ 700. | `AppShell` / en-tête |
| 5 | a | Les colonnes Planifié et Installé n'ont pas de sous-titre. « Sur le toit » au lieu de « Sur le toit cette semaine ». | têtes de colonnes |
| 6 | d | « Nouveau chantier » est absent (0 bouton, GATED ACHT1905). | — |
| 7 | a (à vérifier) | Le rail n'affiche pas de badge sur « Matériel » ici, alors que les écrans Aujourd'hui et Matériel affichent « 1 ». | rail |

## Sort des écarts de la passe 1
Phrase d'état de la carte Usine : **partiel**, elle dit « Pose prévue le 22 déc. » mais pas « jour 3 sur 4 · Équipe Hamza ». Lignes d'état qui répètent la colonne : **non fait**. Liste / Carte : **non fait**. kWc qui passe à la ligne : **non fait**. Ctrl K et recherche : **non fait**. Nouveau chantier : GATED.
