# Tous les chantiers (vue par étape) : tour 3

Tête servie 8a8f175c96, jour figé jeudi 24/12/2026 10:30, 1440 × 900. Captures : `lot3/preuve-3/Chantiers-*.png`.
La première partie a été écrite AVANT d'ouvrir `verdicts-2/Chantiers.md`.

## Verdict : PROCHE

À l'arrivée, l'écran se superpose à la maquette : en-tête, rail, titre, filtres, six colonnes, Clôturé, cartes et textes tombent à 0,5 px près, avec les mêmes ombres.
Ce qui le sépare de FIDÈLE : une phrase coupée, un défilement parasite de 12 px, un message de refus affiché deux fois l'un sur l'autre, une fenêtre « Passer outre » qui se répète, une recherche qui exige l'accent, et quelques textes.

## Ce que j'ai mesuré

| Élément | Résultat |
|---|---|
| Colonnes | 193,3 × 704 à y = 146, identiques ; tête 14 px puis ligne 12 px, mêmes positions |
| Cartes | 177,3 de large, 145 ou 162 de haut, identiques |
| Ombres | carte `0 4px 12px rgba(12,19,53,.07)`, filtre, en-tête, rail : identiques |
| Milliers | « 82 320 », « 117 000 », « 774 000 » : corrects |
| Dates | jour nommé (« sam. 26 déc. »), non coupées |
| Équipe | nommée sur Usine Atlas (« Équipe Hamza »), lettre et nom lu sur les autres |
| Console, réseau | aucune erreur hors les 409 attendus du glisser |

## Points demandés

- **Glisser refusé, Directeur** : la carte reste, comptes et montants inchangés, avant et après Annuler. Le lecteur d'écran dit « passage à « Matériel commandé » en cours d'enregistrement », jamais « déplacée ». Passe-outre annulé, jamais confirmé.
- **Glisser refusé, Responsable** : refus clair, sans « Passer outre » ; annonce « Boulangerie Nour reste à l'étape « Signé » ». Mais le message sort en double (A3).
- **Montants avec un filtre ou une recherche** : ils restent, libellés « DH dus sur l'étape ». Correct : c'est bien le montant de l'étape entière.
- **Technicien** : il ne voit que son chantier (Usine Atlas). Carte sans `aria-disabled`, elle s'ouvre à la touche Entrée. Aucun montant à l'écran ; dans toutes les réponses lues du tableau et de la fiche (17 appels), aucune valeur de vente, d'achat ni de marge (`a_encaisser_ttc` = null).
- **École Al Manar** : « Livraison du matériel à encaisser » est juste (114 000 DH de livraison dus avant les 19 000 DH de solde) ; la fiche dit « Facturer : Livraison du matériel ».
- **Carte et fiche, 13 chantiers** :

| Chantier | Carte | Fiche : prochaine action | Même sujet | État |
|---|---|---|---|---|
| Boulangerie Nour, El Amrani | Acompte attendu | Demander l'acompte | oui | ambre / À l'heure |
| Omar Tazi | Pose jeu. 24 déc., acompte non reçu | Demander l'acompte | oui | **rouge / « À l'heure » vert** |
| Ferme Aït Lahcen | Pose lun. 28 déc., acompte non reçu | Demander l'acompte | oui | **rouge / « À l'heure » vert** |
| Riad Fassi | Pose sam. 26 déc., acompte non reçu, 2 articles manquent | Demander l'acompte | oui (les 2 articles n'y sont pas) | **rouge / « À l'heure » vert** |
| Villa Idrissi | Pose jeu. 24 déc., équipe à choisir | Choisir l'équipe de pose | oui | ambre / À l'heure |
| Youssef Bennani | client à confirmer | Confirmer la pose avec Youssef Bennani | oui | ambre / À l'heure |
| Usine Atlas, Al Kasbah | Pose jour 2 sur 4 ; Pose en cours, suite dim. 27 | Terminer la pose | oui | vert / À l'heure |
| Omar Chraibi | Réception à faire | Fixer la réception avec le client | oui | ambre / À l'heure |
| Coopérative Agdal | Mise en service aujourd'hui | Mise en service aujourd'hui | oui | vert / À l'heure |
| École Al Manar | Livraison du matériel à encaisser | Facturer : Livraison du matériel | oui | ambre / À l'heure |
| Villa Tazi | Solde à encaisser | Facturer : Solde | oui | ambre / À l'heure |

Sur le RETARD, les deux écrans sont d'accord : « En retard 0 » ici, « À l'heure » partout en fiche. Mais Omar Tazi reste rouge ici et vert en fiche : le rouge veut dire « à régler », la fiche ne reprend pas cette alerte.

## Liste exacte et complète de ce qui sépare de FIDÈLE

### (a) Forme ou comportement à corriger dans l'écran

- **A1, moyen. Riad Fassi : la phrase est coupée.** « Pose sam. 26 déc., acompte non reçu, 2… ». Le fait coupé est justement celui de la maquette (« 2 articles manquent »). Il ne se lit qu'au survol. Clôturé déplié, il disparaît entièrement. « Manque 2 » en pied limite la perte. Preuve : `Chantiers-reel.png`.
- **A2, moyen. Le tableau défile de 12 px.** La zone fait 808 px dans 796. Un tour de molette remonte le titre (y 97 vers 85) et coupe le haut des filtres et du sélecteur de vue ; à 800 et 768 px de haut, le même dépassement de 12 px existe. Preuve : `Chantiers-glisser-apres-annuler-responsable.png` (même position de défilement, atteinte après le glisser).
- **A3, moyen. Responsable : le refus s'affiche deux fois, l'un sur l'autre.** Le bandeau rouge et une bulle en bas à droite portent la même phrase ; la bulle recouvre la fin du bandeau, son bouton « Fermer » et la légende. Le lecteur d'écran l'entend aussi deux fois. Preuve : `Chantiers-glisser-refus-responsable.png`.
- **A4, moyen. « Passer outre » se répète encore.** Un seul bloc de 9 lignes : « inscrit à l'historique du chantier » puis « inscrit au journal d'activité » ; « aucun bon de commande envoyé » puis « sans bon de commande fournisseur envoyé » ; « vous pouvez le passer outre » redit le titre ; « Matériel commandé » trois fois. Le titre est aussi collé au bord haut de la fenêtre. Attendu : la raison, la conséquence, la trace, une phrase chacune. Preuve : `Chantiers-glisser-refus-directeur.png`.
- **A5, moyen. La recherche exige l'accent.** « kenitra » donne 0 sur 13, « Kénitra » donne École Al Manar. « bennani », « CHT-202612-0010 » et « 0010 » marchent. Quelqu'un qui tape vite conclut que le chantier n'existe pas. Rejoué deux fois. Preuve : `Chantiers-recherche-directeur.png` et `t3-chantiers/j4-rev_directeur.json`.
- **A6, mineur. Réceptionné sans pastille d'équipe.** École Al Manar et Villa Tazi n'ont rien, alors qu'ailleurs l'équipe absente a un cercle pointillé ; la maquette montre H et Y. L'absence d'équipe vient du jeu, l'absence de cercle vient de l'écran.
- **A7, mineur. Lien « Tableau complet »** en pied, absent de la maquette. Il ouvre l'ancien tableau, d'un autre style. À garder seulement si Reda le nomme.
- **A8, mineur. Libellés** : « Professionnel » au lieu de « Commerce » ou « Industrie » ; « Agricole (pompage) » au lieu de « Pompage agricole » ; « Matériel 6 / 6 » au lieu de « Matériel complet » quand rien ne manque.
- **A9, mineur. Lecteur d'écran** : la carte est annoncée « draggable » (anglais) et pendant le glisser elle est nommée par sa référence, pas par le client.

### (b) Données du jeu

- **B1.** Hôtel Al Kasbah n'est pas en retard (reprise dim. 27) : « En retard 0 », pas de carte « En retard de 2 jours ». `DONNEES.md` annonce 1 retard.
- **B2.** « Prêts à poser 0 » (maquette 1), 13 chantiers au lieu de 12, Clôturé 0 au lieu de 23, ordre des cartes, noms « Youssef Bennani » et « Omar Chraibi » au lieu de « Villa… », puissances de Riad Fassi et de Villa Tazi.
- **B3.** Omar Tazi n'a ni type ni puissance : la carte perd sa troisième ligne.
- **B4.** Signé, Matériel commandé et En cours affichent un montant là où la maquette a une phrase : ces étapes portent des échéances dues dans le jeu. Sans montant, l'écran affiche bien les phrases de la maquette (vu en Technicien).
- **B5.** Villa Idrissi a une pose aujourd'hui sans équipe ; la maquette dit « Prêt à poser, date à fixer ».

### (c) Clé non servie par le serveur

- **C1.** Recherche par numéro de série : l'invite dit « Client, ville ou référence », sans « ou numéro de série ».
- **C2.** Pompage en CV (« 7,5 CV ») : seul le kWc est affiché.
- **C3.** « Crochets 3 demandés » : une demande de matériel du terrain n'arrive pas sur la carte ; le jeu ne la porte que dans une note.

### (d) Décision de Reda

- **D1.** « Nouveau chantier » absent : écart gardé (D-CHL5-12).
- **D2.** À trancher : la fiche doit-elle reprendre l'alerte rouge de la carte (Omar Tazi, Ferme Aït Lahcen, Riad Fassi) au lieu d'un « À l'heure » vert seul ?
- **D3.** À trancher : Villa Idrissi, pose AUJOURD'HUI sans équipe, est ambre, alors qu'Omar Tazi sans acompte est rouge, y compris pour une pose du 30.

## Hors de cet écran, vu en passant

- **H1.** Commercial (`rev_commercial`) : `/chantiers` s'ouvre sans rail, sans en-tête, collé au coin haut gauche, avec « Aucun chantier ». Aucun moyen visible de repartir. Preuve : `Chantiers-commercial.png`.
- **H2.** Fiche d'École Al Manar, réceptionnée : « Prêt à poser ? 3 sur 4 », « équipe à choisir ».

## À vérifier (non prouvé)

- Ce que le lecteur d'écran dit au Directeur juste après Annuler : non enregistré, et je n'ai pas voulu refaire un glisser.
- La vue Carte a un fond gris uni avec un seul repère (`Chantiers-vue-carte.png`) : l'instrument n'a peut-être pas accès aux fonds de carte. 12 chantiers sur 13 n'ont pas de position (jeu).
- Recherche par numéro de série réel : non essayée, faute d'un numéro connu.

## Ce qui est bon et ne doit pas bouger

Géométrie et ombres ; montants d'étape gardés sous filtre avec un libellé juste ; carte qui ne bouge jamais tant que le serveur n'a pas accepté ; refus sans « Passer outre » pour le Responsable ; Technicien sans aucun montant ; contour de focus net au clavier ; message clair quand un filtre ne trouve rien ; Clôturé dépliable avec lien vers les chantiers clôturés.

## Données

- Je n'ai rien modifié. Mes seules écritures : trois PATCH d'étape sur Boulangerie Nour (id 79), tous refusés en 409.
- Écart à la consigne : le glisser en Directeur a été fait DEUX fois au lieu d'une. La première fois, mon script n'a pas capturé la fenêtre.
- L'accueil « Bienvenue » a été fermé par « Plus tard ».
- Pendant ma relecture, un AUTRE relecteur (compte Responsable) a déplacé Omar Tazi du 24 au 30 décembre et de Hamza à Karim. La carte et la fiche ont suivi ensemble. D'où deux dates selon les captures.

## Sort des écarts du tour 2 (ouvert après avoir écrit tout ce qui précède)

| Tour 2 | Sort | Ce que j'ai vu au tour 3 |
|---|---|---|
| F1 têtes de colonnes | RÉGLÉ | mesures identiques à la maquette |
| F2 hauteur des colonnes / pied | RÉGLÉ | 704 px, pied à 0,5 px près |
| F3 ombres | RÉGLÉ | identiques, y compris le bouton « Déplier » et le sélecteur « Par étape » |
| F4 séparateur des milliers | RÉGLÉ | « 82 320 » |
| F5 libellés de type | PARTIEL | « Professionnel », « Agricole (pompage) » : lisibles, mais pas les mots de la maquette (A8) |
| F6 phrase coupée | PARTIEL | deux lignes, Chraibi entier ; Riad Fassi encore coupé « … 2… » (A1) |
| F7 date coupée | RÉGLÉ | jour nommé, entier |
| F8 équipe | RÉGLÉ | « · Équipe Hamza » |
| F9 mise en service du jour | RÉGLÉ | « Mise en service aujourd'hui » |
| F10 rond vide sur Réceptionné | PARTIEL | le rond trompeur a disparu, mais il n'y a plus de pastille du tout (A6) |
| F11 « Tableau complet » | NON FAIT | toujours là, absent de la maquette (A7) |
| F12 nuances de graisse / police | PARTIEL | « posé » en 600 au lieu de 700, initiale en Hanken au lieu d'Archivo : mesurable, invisible à l'œil |
| F13 École Al Manar | PARTIEL | la carte nomme maintenant la bonne échéance (livraison) ; « 1 réserve ouverte » n'est toujours pas montrée (C4) |
| F14, F15 clés non servies | NON FAIT | voir classe (c) |
| F16, F17 | DÉCISIONS | tenues |
| D1 fenêtre « Passer outre » | NON FAIT | toujours un seul bloc répétitif de 9 lignes (A4) |
| D2 annonce d'un déplacement refusé | RÉGLÉ | « … en cours d'enregistrement », jamais « déplacée » (glisser à la souris) |
| D3 | RÉGLÉ | |
| D4 montants sous filtre | RÉGLÉ | ils restent, « DH dus sur l'étape » |
| École, mot « Solde » trompeur | RÉGLÉ | |
| Omar Tazi rouge sur la carte, « À l'heure » vert sur la fiche | NON FAIT | même contradiction ; aussi la Ferme et Riad Fassi |
| Agdal, « équipe à choisir » dans « Prêt à poser ? » | NON REVÉRIFIÉ | je n'ai pas relu ce bloc à ce tour |

Régression : aucune prouvée. A2, A3, A5 et A9 n'étaient pas signalés au tour 2 ; je ne peux pas dire s'ils sont nouveaux ou s'ils avaient échappé.

### Ajout à la classe (c)
- **C4** : « 1 réserve ouverte » de l'École Al Manar n'apparaît pas sur sa carte. Omission de ma première liste, reprise du tour 2.

### Complément clavier (essayé après coup, Directeur)
Espace saisit la carte (« Carte CHT-202612-0012 au-dessus de la colonne Signé. »), Échap annule (« Déplacement de la carte CHT-202612-0012 annulé. »), aucune écriture envoyée, la page ne change pas. L'aide en français est servie. Reste A9 : référence au lieu du nom du client. Le dépôt au clavier dans une autre colonne n'a pas été essayé.
