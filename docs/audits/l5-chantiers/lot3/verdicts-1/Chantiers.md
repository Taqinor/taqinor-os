# Verdict tour 1 : « Tous les chantiers » (Par étape, Liste, Carte)

**Verdict : PROCHE.** Structure, en-tête, rail, pastilles, colonnes, cartes et phrases d'état sont ceux de la maquette. Restent des écarts de forme nommés (le plus visible : le fond bleuté de la zone centrale), quatre clés non servies et un défaut de geste grave : le menu « Plus » s'ouvre derrière les colonnes.

Conditions : pile eea8a886a9, 1440×900, horloge figée au jeudi 24/12/2026 10:30, `rev_responsable` puis `rev_technicien`. Aucune écriture tentée. Aucun HTTP 4xx/5xx ; seules erreurs de console : les tuiles de carte (la pile n'a pas internet).
Captures : `../preuve-1/Chantiers-*.png` (référence : `Chantiers-reel.png`).

## Écarts

| N° | Type | Mesure (réel / maquette) | Où |
|---|---|---|---|
| E1 | a | Fond rgb(238,241,248) bleuté / rgb(245,244,240) crème ; rectangle visible 108,88, 1316×796. La fiche, elle, est crème | 3 vues, tous profils |
| E2 | a | « à surveiller » : texte rgb(138,106,18) / (91,74,18) ; anneau (226,181,74) / (201,154,43) | cartes, Liste, légende |
| E3 | a | Carte 171,3 px à x119 / 177 à x116 ; 1re carte y217 / 214 ; titre de colonne x125 y167 / x124 y163 ; colonnes hautes de 698 / 704 ; ombre des cartes coupée net, d'où un rectangle plus sombre sous la dernière carte | Par étape |
| E4 | a | « Industriel / Commercial · 16 kWc » sur 2 lignes / « Commerce · 16 kWc », « Industrie · 120 kWc » sur une | 4 cartes, Liste |
| E5 | a | « Tout est à jour » sans la coche | en-tête |
| E6 | a | Champ de recherche haut de 44 / 40 | en-tête |
| E7 | a | Pied « Matériel 5 / 5 », « 4 / 4 » en vert sur des chantiers Signé / « Matériel à commander » ; « 6 / 6 » / « complet » ; « Manque 2 » : seul le 2 est rouge / toute la mention | pied des cartes |
| E8 | a | Phrases jusqu'à 3 lignes : « Installé depuis 8 jours, réception pas encore faite » / « Réception à faire, posé il y a 8 jours » ; dates sans jour de semaine (« 26 déc. » / « lundi 21 ») ; « Pose jour 2 sur 4 » sans « · Équipe Hamza » | cartes |
| E9 | a | École Al Manar : « Solde à encaisser » malgré la réserve ouverte du semis / « 1 réserve ouverte » ; Coopérative Agdal : « Installé depuis 3 jours, réception pas encore faite » / « Mise en service aujourd'hui » | Installé, Réceptionné |
| E10 | a | Lien ajouté « Tableau complet : export Excel, actions groupées, calendrier » (354 px, gras souligné) : la légende passe à x784–1048 / 1155–1420 | bas d'écran |
| E11 | a | Pastille vide « Équipe à choisir » sur des chantiers déjà réceptionnés (École Al Manar, Villa Tazi) / initiale de l'équipe | Réceptionné, Liste |
| E12 | a | Liste (pas de maquette) : aucun en-tête de colonne ; pose dite deux fois en deux formats (« 28 déc. » et « 28/12/2026 ») ; badge « Nouveau » étiré sur 225 px (Technicien) | Liste |
| E13 | a | Carte (pas de maquette) : épingle grise pour Omar Tazi, qui est « à régler », au-dessus d'une légende rouge / ambre / vert | Carte |
| E14 | c | Confirmation de la date par le client : aucune clé dans la liste, alors que la fiche la porte (« Le client a confirmé : en attente », « Noter l'appel », vu sur Omar Tazi). Bennani « Pose prévue le 28 déc. » en vert / « client à confirmer » en ambre | Planifié |
| E15 | c | Recherche par numéro de série : non lue par `q` ; le champ dit « Client, ville ou référence » | en-tête |
| E16 | c | Puissance de pompe en CV : « 7 kWc » / « 7,5 CV » | pompage |
| E17 | c | `a_encaisser_ttc` nul pour Planifié et Installé / « 24 800 DH », « 36 800 DH à encaisser ». Seul Réceptionné porte un montant (40 000 DH) | têtes de colonne |
| E18 | d | « Nouveau chantier » absent : décision de Reda, non compté | en-tête |

Différences de données (b), non comptées : 13 chantiers contre 12, 0 clôturé contre 23, noms, dates, équipes, Omar Tazi sans type ni puissance.

États de la maquette non atteints avec ce semis :
- « En retard de 2 jours » : Kasbah a une pose replanifiée au 27/12, et la règle serveur ne la compte plus en retard. `DONNEES.md` annonce pourtant 1 retard. Pour le voir : déplacer une pose au passé, puis la remettre.
- « Client sans nouvelle depuis N jours » : clé servie (seuil 7), liste vide. Aucune écriture permise ne vieillit un échange.
- « Client à confirmer » : rien à voir tant que E14 n'est pas servie.

## Sort des écarts du lot 2

| Écart du lot 2 | Sort |
|---|---|
| 1. Une phrase d'état utile par carte | partiel : phrases là ; manquent équipe, réserve, mise en service, confirmation client |
| 2. Vues Liste et Carte | réglé (ancien écran gardé sous « Tableau complet ») |
| 3. « kWc » orphelin | réglé (le secteur long tient encore sur 2 lignes : E4) |
| 4. En-tête | réglé, sauf la coche (E5) |
| 5. Sous-titres de colonnes | réglé |
| 6. « Nouveau chantier » | décision, non compté |
| 7. Badge Matériel | réglé |

## Défauts de geste

- **G1, grave. Le menu « Plus » du rail s'ouvre derrière les colonnes.** Par étape, clic sur « Plus » : 10 entrées sur 11 sont couvertes (Toutes les applications, Ma journée, Demandes d'achat, Approvisionnement, Import & douane, Interventions, Suivi GPS, Atelier, Paramétrage des kits, Production) ; seule « Outillage » dépasse. Rejoué deux fois. En « Liste », le même menu est entier. Captures `geste-plus`, `geste-plus-liste`.
- **G2, moyen. Pas d'ouverture de fiche au clavier en « Par étape ».** Entrée et Espace sur une carte la saisissent pour la glisser ; l'adresse reste `/chantiers`. Le lecteur d'écran entend « Carte CHT-202612-0012 déplacée sur la colonne Signé. » alors que rien n'a bougé. Capture `geste-clavier-entree`.
- **G3, moyen. Les pastilles bougent sous la souris.** Dès qu'un filtre est actif, le titre s'allonge (« 0 chantier affiché sur 13 en cours ») et les pastilles glissent de 109 px (x341 à x450). Sur résultat vide, le tableau descend de 52 px (y146 à y198).
- **G4, mineur. Aucun signe d'attente sur « Mes chantiers ».** Réponse ralentie de 4 s : la pastille est active mais l'ancienne liste reste, comptée comme filtrée. Pour le responsable, l'écran annonce brièvement « 13 chantiers affichés sur 13 » avant le bon résultat, 0.
- **G5, mineur. « Tableau complet » est mémorisé.** À la visite suivante, `/chantiers` ouvre l'ancien écran, sans la recherche d'en-tête, sans « Tout est à jour » et sans « Carte ». Capture `geste-tableau-retour`.
- **G6, mineur. Le refus d'un glisser s'efface vite** (4 s d'après le code) et dit « entonnoir ». Capture `geste-glisser-refuse`.
- **G7, mineur. Clic sur une épingle** : la fiche s'ouvre aussitôt, et une bulle « Ouvrir la fiche » s'ouvre en même temps, sans utilité (vue au premier passage ; la capture `geste-carte-epingle` finale montre la fiche ouverte).
- **G8, moyen. Le tableau et la fiche se contredisent.** Omar Tazi : carte en rouge « Pose prévue le 24 déc., acompte non reçu » ; sa fiche, ouverte juste après, affiche « ✓ À l'heure » en vert. Captures `reel`, `geste-carte-epingle`.

Ce qui marche : compteurs exacts (retard 0, manquant 1, prêts 1, « Mes chantiers » 0 pour le responsable et 1 pour le technicien, conforme aux affectations) ; recherche Fès, atlas, CHT-202612-0006 ; message clair sur « zzzz » ; « Tous » remet tout à zéro ; Clôturé se déplie ; glisser Signé vers Installé refusé en clair, sans requête ; carte, ligne et épingle ouvrent la bonne fiche ; retour arrière correct ; Ctrl K place le curseur dans la recherche.

## Technicien

Un chantier (Usine Atlas Plast), « Carte » absente, **aucun montant** en Par étape, Liste et Tableau ; `a_encaisser_ttc` nul partout dans la réponse. Restent les mots « Acompte, puis commande » et « Solde, puis clôture » sous des colonnes vides, sans chiffre. Captures `technicien`, `technicien-liste`, `technicien-tableau`.

## Non essayé ou à vérifier

- Non essayé : glisser accepté vers l'étape voisine (il écrirait), « Passer outre » du directeur, largeur téléphone.
- À vérifier : fond de carte réel (pas d'internet sur la pile) ; Ctrl K pressé pendant un rechargement a ouvert une fois la palette générale, non reproduit au rejeu.
