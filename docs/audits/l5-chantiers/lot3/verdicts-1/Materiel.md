# Matériel — lot 3, tour 1 : PROCHE (lot 2 : PROCHE)

`/chantiers/materiel`, 1440×900, pile locale (sha eea8a886a9 donné par la mission, non vérifié). Jour semé jeudi 24/12/2026, horloge 10:30. Profils : `rev_responsable`, puis `rev_directeur` (seul des deux à avoir le bouton d'achat), `rev_technicien`, `rev_commercial`. 0 erreur de console, 0 réponse 4xx/5xx. Aucune donnée métier écrite.
Captures : `preuve-1/Materiel-*.png`, toutes regardées.

Structure, hiérarchie, couleurs des cartes, lignes et proportions sont celles de la maquette ; la page tient enfin en 900 px. Restent des écarts de forme nommés, une clé non servie et une contradiction avec la fiche.

## Écarts

| n° | type | mesure (réel / maquette) | où |
|---|---|---|---|
| 1 | a | Pas de touche « Ctrl K » dans le champ. Elle existe sur Aujourd'hui, Planning et Tous les chantiers : Matériel est le seul des quatre à ne pas l'avoir. | en-tête |
| 2 | a | Champ de recherche 380×44 px en 16 px / 380×40 en 14 px. Texte visiblement plus gros que sur Aujourd'hui et Planning. | en-tête |
| 3 | a | Pastilles « ! manque » : signe et mot gris rgb(199,204,227) / or ; « ! » collé au mot. Le manque ne ressort plus que par le contour. | bandeau, Sam. 26 et Lun. 28 |
| 4 | a | « Déjà sur le chantier » sous le pli de la carte : liste de 502 px visibles pour 760. Rien n'indique qu'il faut défiler ; Boulangerie Nour, Hôtel Al Kasbah et Usine Atlas Plast sont invisibles à l'arrivée. En partie type b : 7 chantiers à venir semés contre 4. | carte « Par chantier » |
| 5 | a | « Ouvrir la fiche » / « Liste de chargement » (Youssef Bennani), alors que le geste servi est `imprimer_chargement`. | liste |
| 6 | a | Mots : « jours où une pose commence : 1 complet » / « jours de pose, 3 prêts » ; « complet » / « prêt » ; « × 1 unité » / « × 1 » ; « 1 unité de coffret AC 25 A » / « 1 coffret AC » (ligne Riad Fassi sur 2 lignes) ; « rangé pour Équipe Hamza » / « rangé pour l'Équipe Hamza ». | bandeau, liste, à commander |
| 7 | a | « Équipe Hamza · Usine Atlas Plast — Mohammedia » sur 2 lignes / « Équipe Hamza — Usine Atlas Plast » sur 1. | à charger demain |
| 8 | a | Ferme Aït Lahcen, en attente de livraison : tuile neutre « Lun. 28 » / tuile dorée « liv. 22 ». Ici une date de pose est semée (en partie type b). | liste |
| 9 | c | `demande` toujours nulle : pastille « Demande », « 3 crochets demandés par l'équipe ce matin » et « Voir la demande » ne peuvent pas apparaître. | déjà sur le chantier |
| 10 | c | `note` toujours nulle (« électricité mar. 22 »). | liste |
| 11 | b | `a_charger.equipes[0].lignes` vide : « 60 panneaux · 4 rails » et « Imprimer la liste de chargement » absents ; l'écran dit « liste de chargement à préparer ». Il faudrait une préparation de matériel sur l'intervention d'Usine Atlas Plast du 25/12. | à charger demain |
| 12 | b | Pas d'article « Crochets de toit » manquant ; 3 jours de pose au lieu de 5 ; 5 chantiers complets (noms sur 3 lignes). | bandeau, cartes |
| 13 | d | « Nouveau chantier » absent (D-CHL5-12) : place vide à droite de l'en-tête. | en-tête |

État de la maquette non joint : aucune des écritures permises au brief de rejeu ne prépare une liste de chargement (écart 11) ni ne crée une demande servie ici (écart 9). Le bouton d'impression n'a donc pas pu être jugé.

## Défauts de geste et de cohérence

| id | gravité | gestes, vu, attendu |
|---|---|---|
| MAT-1 | haute | Ligne « Ferme Aït Lahcen » : **3 / 5 articles, En route**, pompe et variateur attendus le 27. « Donner des nouvelles » ouvre sa fiche : « Prêt à poser ? » coche en vert **« Matériel complet 5 / 5 »**, et la pastille du fil dit « Matériel 0 / 2 ». Trois chiffres pour le même matériel ; la fiche dit prêt ce qui n'est pas livré. Attendu : 3 / 5 partout. `Materiel-geste-nouvelles.png` |
| MAT-2 | moyenne | Villa Idrissi, tuile « Jeu. 24 », manque seulement l'équipe : le bouton dit « Fixer la date » et ouvre « Planifier la pose » avec la **date vide** et « Garder le technicien actuel » alors qu'il n'y en a pas. Il faut ressaisir une date déjà fixée. Attendu : « Choisir l'équipe », date préremplie. `Materiel-fixer-date.png` |
| MAT-3 | moyenne | Recherche « cablerie » sans accent : rien, alors que « Câblerie » trouve l'article. Et « Câblerie » trouve l'article de Riad Fassi mais la liste dit « Aucun chantier ne correspond ». `Materiel-recherche-fournisseur.png` |
| MAT-4 | moyenne | Directeur, « Préparer la commande (2 articles) » : le dialogue ne montre **ni quantité ni fournisseur**, alors qu'il annonce « un bon par fournisseur » ; seul le nom du chantier est en gras. Titre collé au bord haut (1 px, marge intérieure haute 0) et bouton principal bleu pâle rgb(238,242,251), plus effacé qu'« Annuler ». Fermé par « Annuler », rien créé. `Materiel-directeur-dialogue.png` |
| MAT-5 | basse | « Donner des nouvelles » ouvre seulement la fiche ; aucun message n'y est proposé, il faut trouver « WhatsApp » en bas à droite. |
| MAT-6 | à trancher | Commercial : `/chantiers/materiel` renvoie « Accès refusé (403) » (vu deux fois : délai dépassé, puis capture). D-CHL5-10 dit qu'il voit « à charger » seulement. `Materiel-commercial.png` |

Le Responsable n'a pas le bouton doré : « Commander est réservé aux personnes qui ont le droit d'acheter. » Règle de droit, dite clairement ; la carte garde environ 160 px de blanc.

## Technicien (D-CHL5-10) : tenu
Bureau et téléphone 390×844 : seulement « À charger demain matin » (Équipe Hamza, Usine Atlas Plast, jour 3 sur 4) et une phrase qui explique la vue réduite. Le serveur n'envoie que `date` et `a_charger`. Aucun prix ni montant, pas de débordement. Sur téléphone, le titre de la barre du haut est coupé (« Matér… »).

## Sort des écarts du lot 2

| lot 2 | sort | preuve |
|---|---|---|
| 1 bouton doré sous le pli, page 1151 px | réglé | page 900 px ; bouton y 589 à 641 (Directeur) |
| 2 « À charger » sous le pli et vide | réglé | titre y 725 ; « Pose, jour 3 sur 4 », comme le Planning |
| 3 phrase du bandeau sur 2 lignes, pastilles larges | réglé | 1 ligne ; pastilles 83 px |
| 4 fond du corps bleuté | partiel | `body` toujours rgb(246,248,252), invisible à 1440×900 ; visible au téléphone |
| 5 « Ctrl K » | non fait | écart 1 |
| 6 Villa Idrissi absente du Planning | réglé | jeu. 24, « Sans équipe » dans le Planning ; reste MAT-2 |
| 7 « Nouveau chantier » | gardé absent (d) | |

## À vérifier
- Sur Aujourd'hui, les tests du produit disent que « Donner des nouvelles » propose un message WhatsApp ; non vu à l'écran, donc la différence avec Matériel (MAT-5) reste à confirmer.
- Fenêtre basse (moins de 760 px de haut) : fond bleuté au défilement, non essayé.
- Impression de la liste de chargement : non jouable avec les données semées.
