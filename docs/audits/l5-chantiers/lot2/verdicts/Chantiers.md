# Chantiers — « Tous les chantiers », vue Par étape (1440×900), relecteur neuf du lot 2

Pile `chl5` (assemblage 4380e184c), compte `rev_directeur`, Chromium 1440×900, fr-FR, Africa/Casablanca, horloge figée
au lundi 21/12/2026 10:30. Maquette : `maquettes/Chantiers.dc.html` + `captures/Chantiers.png`.
Preuves : `lot2/preuve/Chantiers-reel.png`, `Chantiers-reel-entier.png` (page 900 px, aucun défilement). Captures des
gestes (C-*, C2-*) et mesures (j1.json, j2.json, api-rev_directeur.json) dans le scratchpad du relecteur.

## Verdict : PROCHE

La structure est celle de la maquette : en-tête du module, titre « 13 chantiers en cours », 5 filtres de 44 px,
sélecteur de vue à droite (38 px, comme la maquette), 6 colonnes + Clôturé replié, pied « Glisser une carte… » et
légende. Les filtres et la recherche marchent et les compteurs suivent. Écarts nommés ci-dessous ; trois se voient tout
de suite : pas de « Nouveau chantier » (gated), une ligne d'état de carte qui répète le nom de la colonne au lieu de
dire ce qui reste à faire, et le filtre « Mes chantiers » qui reste actif sous « Tous ».

## Écarts

| n° | type | mesure | où |
|---|---|---|---|
| 1 | d | « Nouveau chantier » absent (GATED ACHT1905). | en-tête, à droite |
| 2 | a | Ni « Ctrl K » dans le champ ni « numéro de série » dans le placeholder (« Client, ville ou référence ») ; une icône « Toutes les applications » (44×44, x=22) en plus à gauche. Recherche « REVUE-L2-OND-0001 » (n° relevé sur l'Usine) → 0 chantier. | en-tête |
| 3 | a | Ligne d'état des cartes Installé / Réceptionné / Signé = le nom de la colonne (« Installé », « Réceptionné », « Signé », point vert) au lieu de l'état utile de la maquette (« Réception à faire, posé il y a 8 jours », « Solde à encaisser », « 1 réserve ouverte », « Acompte attendu »). Villa Tazi (solde 21 000 DH semé) et École Al Manar (1 réserve ouverte semée) ont donc le point VERT « tout va bien ». | colonnes Signé, Installé, Réceptionné |
| 4 | c | « DH à encaisser » seulement sous Réceptionné (« 40 000 DH à encaisser ») : `synthese/` sert `a_encaisser_ttc` = null pour Planifié et Installé (maquette : 24 800 et 36 800). | en-têtes de colonnes |
| 5 | a | Badge « 2 » du rail Matériel absent alors que `synthese/` sert `badge_materiel: 1`. | rail |
| 6 | a | Vue « Carte » absente (Par étape / Liste seulement). « Liste » ouvre toujours l'ANCIEN écran (titre 40 px « Chantiers 0 », Exporter Excel, Par étape/Liste/Kanban/Calendrier, listes déroulantes, « Art. 33 », puces de statut) (C-liste.png), et le choix semble retenu : dans j1, après « Liste », deux `goto /chantiers` n'ont plus montré « chantiers en cours » en 15 s (à confirmer par une capture). | sélecteur de vue |
| 7 | a | En cours : sous-titre « Sur le toit » (maquette « Sur le toit cette semaine ») ; Planifié et Installé sans sous-titre. | en-têtes |
| 8 | a | Type long « Industriel / Commercial · 16 kWc » : « kWc » seul sur une 2e ligne (Boulangerie, Usine, Al Kasbah, Al Manar). Maquette « Commerce · 16 kWc » sur une ligne. | cartes |
| 9 | a | Usine Atlas Plast (en cours, jour 2 sur 4) : « Pose prévue le 21 déc. » au lieu de « Pose jour 2 sur 4 · Équipe Hamza ». | En cours |
| 10 | b | 13 et non 12 chantiers ; Omar Tazi en plus ; « Youssef Bennani », « Omar Chraibi » (nom du client) au lieu de « Villa Bennani / Chraibi » ; Villa Idrissi « Pose prévue le 21 déc. » alors que DONNEES dit « sans date » ; Clôturé 0. | partout |
| 11 | b | Al Kasbah sans « reprise mar. 22 » (cause null servie). | En cours |

## Gestes (rev_directeur)

- Filtres : En retard → Al Kasbah ; Matériel manquant → Riad Fassi ; Prêts à poser → 4 ; titre « N chantier(s) affiché(s) sur 13 en cours » et compteurs de colonne qui suivent. Recherche « Bennani », « Fès », « CHT-202612-0008 » → 1 carte chacune. Ouvrir la carte Bennani → `/chantiers?id=69` (fiche en dialogue). 0 erreur console, 0 réponse 4xx/5xx.
- **Défaut G1 (rejoué 2 fois, j1 et j2)** : après « Mes chantiers », toucher « Tous » ne retire pas « Mes chantiers » : les deux puces restent pressées (aria-pressed true, fond rgb(12,19,53)) et le titre dit « 0 chantier affiché sur 13 en cours » sous « Tous 13 » surligné (C2-tous-apres-mes.png). Une recherche faite ensuite (« Fès ») rend 0 sans dire pourquoi (C-s-fes.png). Le filtre « Mes chantiers » passe aussi à la vue Liste (bouton doré, « Aucun chantier »).
- **Défaut G2** : « Prêts à poser 4 » compte Usine Atlas Plast et Hôtel Al Kasbah, déjà EN COURS, dont l'un « En retard de 2 jours » (C-f-Pr_ts_poser.png ; `synthese/.prets_a_poser`).
- **Défaut G3** : recherche sans résultat (« zzzz ») : colonnes vides à « 0 », aucune phrase « aucun chantier ne correspond ».
- Une fenêtre « Bienvenue chez Taqinor » (Commencer / Plus tard) couvre l'écran à la 1re ouverture de chaque nouveau navigateur, même après « Plus tard » dans une session précédente (C-00-bienvenue.png) : hors module, à signaler.

## Sort des écarts du lot 1 (Chantiers-T2)

| lot 1 | sort |
|---|---|
| T1-2 recherche / Ctrl K / « Tout est à jour » / « Nouveau chantier » | partiel : « Tout est à jour · 10:30 » présent (sans coche) ; Ctrl K non indiqué ; « Nouveau chantier » gated |
| T1-3 vues, Liste = ancien écran | non fait : Carte absente, Liste = ancien écran (écart 6) |
| T1-4 Clôturé déplié vide et muet | non jugeable : 0 clôturé semé |
| T1-6 badge Matériel, point vert | partiel : point vert réglé ; badge non fait alors que servi (écart 5) |
| N1 compteurs qui ignorent le filtre | réglé |
| N3 champ de recherche 21 px | réglé (input 328×44) |
| N4 « client à confirmer » sur cartes posées | réglé (plus vu) |

## Annonces de la lane (`fid/bureau-a-lane.md`), vérifiées à l'écran

- « DH à encaisser retiré avec filtre, servi sans filtre » : vrai, mais sans filtre il n'est servi que pour Réceptionné (écart 4).
- « Point vert tout va bien » : vrai (C-01).
- « Tout est à jour · HH:MM » : vrai.
- « Badge Matériel hors lane (coque) » : le serveur le sert déjà (`badge_materiel: 1`) ; l'écran ne l'affiche pas.
- « Vue Carte omise faute de coordonnées » : confirmé à l'écran (absente).

## À vérifier
- Le titre d'onglet « Chantiers — Tous les chantiers » annoncé par la lane (non relevé).
- Le glisser d'une carte (non joué : il change l'étape d'un chantier semé).

## Téléphone, 390×844, `rev_technicien` (tactile)
Preuves : `lot2/preuve/Chantiers-technicien-390-arrivee.png`, `Chantiers-technicien-390.png`, `Chantiers-technicien-390-defile.png`.
- **À la première ouverture (navigateur neuf), `/chantiers` montre l'ANCIEN écran en Liste.** On y voit le titre « Chantiers 1 », « 1 nouveau(x) chantier(s) », Par étape / Liste / Kanban / Calendrier, 4 listes déroulantes, « Art. 33 », « Mes chantiers », 3 choix d'annulés, 7 puces de statut et « Entonnoir ». Le seul chantier commence tout en bas, à y≈750 sur 844 (arrivee.png). Le technicien voit donc des filtres avant son chantier.
- Après « Par étape » : la nouvelle vue s'affiche (titre « 1 chantier en cours », 5 filtres). Le tableau `cte-board` fait 1565 px de large dans une fenêtre de 345 px et défile de côté. La 1re colonne visible est « Signé 0 », vide ; l'unique chantier (Usine Atlas Plast) est dans la 4e colonne, « En cours ». Il faut glisser de côté environ 780 px pour le voir, et rien n'indique qu'il est là. On lit, mais on cherche.
- Le texte « Glisser une carte… » n'est **plus affiché** sur le téléphone (0 occurrence de « gliss »). La légende « à régler / à surveiller / tout va bien » reste.
- Aucun montant (DH) n'est visible pour le technicien sur Tous les chantiers, Aujourd'hui, Matériel et Planning (j5.json, j6.json). 0 erreur console, 0 réponse 4xx/5xx.
- Le filtre « Prêts à poser 1 » compte Usine Atlas Plast, qui est « Sur le toit » (G2). La carte dit « Pose prévue le 21 déc. » pour un chantier commencé.
- À vérifier : le texte de la vue Liste (DOM) donne « Pose prévue 20/12/2026 » pour la même Usine, alors que la carte Par étape dit « 21 déc. ». La ligne n'a pas été vue à l'écran : la carte est restée hors champ, dans un conteneur à défilement interne.
