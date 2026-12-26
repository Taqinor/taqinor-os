# Amélioration 2, écrans du comptage : Inventaire et TelComptage (26/12/2026)

Comment lire ce dossier
- « point R30-17 » veut dire : ligne 17 du fichier R30. Ce sont des résumés de recherche, pas des citations.
- « avis » veut dire : choix de l'auteur, aucun point ne le soutient.
- « règle 8 » renvoie aux 14 règles communes de `A2-DECISIONS.md`.
- Serveur : le code a été lu, jamais exécuté. Tous les chiffres, dates et noms sont des exemples.
- Largeurs de texte estimées, pas mesurées : la capture tranche.

## Ce que les deux écrans partagent

**Moment dessiné.** Lundi 28 décembre 2026. Téléphone : 08:39, Omar recompte le coffret DC, retrouve 8 et n'a pas encore
appuyé. Bureau : 08:40, une minute après. Omar a gardé 8, Reda a choisi les deux raisons et s'apprête à appliquer.
Aux deux moments : 9 articles comptés sur 12, 2 écarts (recompter un article ne change pas le total de 9).

**Les 12 articles, dans l'ordre de marche.** Même ordre et mêmes segments sur les deux écrans.

| Segment | Article | Emplacement | Attendu | Compté | Écart | Par qui, à quelle heure |
|---|---|---|---|---|---|---|
| 1 | Onduleur réseau Huawei 6 kW | B1 | 5 | 5 | aucun | Omar, 08:06 |
| 2 | Onduleur hybride Deye 12 kW | B1 | 3 | 3 | aucun | Omar, 08:07 |
| 3 | Variateur VEICHI 5,5 kW | B2 | 3 | 4 | 1 de plus | Omar, 08:10 |
| 4 | Batterie Dyness 5,12 kWh | B2 | 8 | 8 | aucun | Omar, 08:15 |
| 5 | Coffret AC 63 A | B3 | 0 | 0 | aucun, étagère vide | Omar, 08:20 |
| 6 | Coffret DC 2 entrées | B3 | 9 | 8 | il en manque 1 | Omar, 08:22, puis 08:39 |
| 7 | Disjoncteur DC 16 A | B4 | 24 | 24 | aucun | Omar, 08:25 |
| 8 | Disjoncteur AC 32 A | B4 | 18 | 18 | aucun | Omar, 08:27 |
| 9 | Parafoudre DC 1000 V | B4 | 12 | 12 | aucun | Omar, 08:29 |
| 10 | Sectionneur DC 32 A | B5 | caché | pas encore | | |
| 11 | Compteur d'énergie triphasé | B5 | caché | pas encore | | |
| 12 | Compteur d'énergie monophasé | B5 | caché | pas encore | | |

Le brouillon écrivait 10, 4 et 6 dans « Attendu » sur les lignes 10 à 12 : à retirer, l'attendu reste caché avant la saisie.

**La bande de 12 segments.** Un seul dessin pour les deux écrans, l'état se lit à la forme autant qu'à la couleur :
- compté, sans écart : plein `#1e7a57` ;
- compté, avec écart (3e et 6e) : plein `#c2410c`, avec un trait blanc vertical de 2 px au milieu ;
- pas encore compté (10e à 12e) : blanc, contour `#656b8c` de 1,5 px ;
- article ouvert (6e, au téléphone seulement) : en plus, un contour `#0c1335` de 2 px, décalé de 2 px.

**Un pictogramme par sens.** Manque : triangle vers le bas, brique `#c2410c`. Surplus : triangle vers le haut, `#5b4a12`.
Compté sans écart : coche `#1e7a57`. Pas encore : cercle vide `#656b8c`. La flèche courbe est réservée à « Annuler » ;
« Recompter » s'écrit en mot seul. Le brouillon utilisait la même flèche pour trois sens.

---

## Inventaire (bureau, pour Reda, le gérant, qui valide)

**But.** Expliquer les écarts trouvés par Omar dans l'allée B, puis corriger le stock d'un geste.
Question : « Qu'est-ce qui ne tombe pas juste, pourquoi, et est-ce que je corrige ? »
Question de second rang, en tête : « Quel lieu n'a pas été compté depuis longtemps ? »

### Contenu, zone par zone

Cadre 1440 × 900. Zone utile : de x 120 à 1424, de y 88 à 884, soit 1304 × 796.
Hauteurs : lieux 76 + espace 16 + bloc du bas 704 = 796.
Cinq tailles de texte : 24 (titre du bandeau), 18, 14, 13, 12. Chiffres de même largeur, alignés à droite.

**1. Bandeau (haut 56) et menu**
- `[[bandeau:Inventaire|Lundi 28 décembre · chiffres de 08:40|Compter un autre lieu]]`. Le bouton du bandeau est simple, pas doré.
- `[[rail:Inventaire]]`.

**2. Les lieux (y 88 à 164, haut 76)** : sept tuiles sur une seule ligne, deux groupes.
- Dépôt : 4 tuiles de 160. Camionnettes : 3 tuiles de 200. Espace de 8 dans un groupe, de 24 entre les deux groupes.
  Somme : 4 × 160 + 3 × 200 + 5 × 8 + 24 = 1304.
- Tuile : marge 12, rayon 14, fond blanc. Ligne 1 : pictogramme `depot` ou `camion` de 18 et le nom (14, gras). Ligne 2 : dernier
  comptage (13). Ligne 3 : ancienneté (12, `#656b8c`). Toute la tuile s'ouvre au clic.

| Tuile | Ligne 1 | Ligne 2 | Ligne 3 |
|---|---|---|---|
| 1 | Allée A1 | 14 déc., 1 écart | il y a 14 jours |
| 2 | Allée A2 | 14 déc., aucun écart | il y a 14 jours |
| 3, choisie | Allée B | En cours, 9 sur 12 | Omar, depuis 08:05 |
| 4 | Allée C | 30 nov., 2 écarts | il y a 28 jours |
| 5 | Camionnette Hamza | 7 déc., aucun écart | il y a 21 jours |
| 6 | Camionnette Youssef | 7 déc., aucun écart | il y a 21 jours |
| 7 | Camionnette Karim | Jamais comptée | à compter en premier |

- Tuile choisie : fond `#0c1335`, textes blancs, pictogramme `#e2b54a`.
- Tuile 7 : cercle vide devant « Jamais comptée ». Pas de brique : ce n'est pas un manque.
- Origine : allée A1 et camionnette Hamza viennent du brouillon. A2, C, Youssef et Karim sont des exemples ajoutés ici.

**3. Le tableau (x 120 à 1020, y 180 à 884, 900 × 704)** : une carte blanche, rayon 20, marge intérieure de 20 à gauche et à droite.
Hauteurs : titre 52 + en-têtes 28 + 12 lignes de 52 (624) = 704. Rien ne défile dans cet exemple.

Titre (haut 52), de gauche à droite, largeur 860 :
- « Allée B, dépôt » (18, gras), largeur 130 ;
- les 12 segments, chacun 20 × 10, espace 4, largeur 284 ;
- sur deux lignes, largeur 140 : « 9 sur 12 comptés » (14, gras) et « par Omar, en pièces » (12) ;
- bouton simple « Compter les 3 restants ici », 210 × 44, fond `#f5f4f0`, contour `#656b8c` ;
- 3 espaces de 32. Somme : 130 + 284 + 140 + 210 + 96 = 860.

En-têtes (12, `#4a5072`), chacun triable, une petite flèche sur le tri en cours (Emplacement) :

| Colonne | Largeur | Contenu |
|---|---|---|
| Article | 330 | dessin ou photo de 40, nom (14, gras) ; colonne figée |
| Emplacement | 90 | B1 à B5 (14) |
| Attendu | 80 | nombre (14), à droite |
| Compté | 80 | nombre (18, gras), à droite |
| Écart | 130 | forme et mot (13, gras) ; dessous, la raison choisie (12) |
| État | 150 | forme et mot (13) ; dessous, qui et quand (12) |

Somme : 330 + 90 + 80 + 80 + 130 + 150 = 860.

Les lignes :
- Sans écart (1, 2, 4, 5, 7, 8, 9) : Écart « aucun » (gris). État : coche, « Compté », dessous « Omar, 08:06 » (heures du tableau commun).
  Ligne 5, sous « aucun » : « étagère vide ».
- Ligne 3 : Écart, triangle vers le haut, « 1 de plus », dessous « Retour pas noté ». État : « Écart expliqué », dessous « Omar, 08:10 ».
- Ligne 6 : Écart, triangle vers le bas, « il en manque 1 » en brique, dessous « Sortie pas notée ». État : « Écart expliqué »,
  dessous « Omar, 08:39, 2e compte ».
- Lignes 3 et 6 : fond `#fbf6e6`. Aucune coche verte.
- Lignes 10 à 12 : filet du haut en pointillés. Les colonnes Attendu, Compté et Écart sont réunies (290) :
  « Attendu montré après le comptage » (13, `#656b8c`). État : cercle vide, « Pas encore compté ».
- Aucune case de saisie : cet écran est celui de la validation. Un clic sur une ligne ouvre son détail (à dessiner plus tard).

**4. Les écarts (x 1036 à 1424, y 180 à 884, 388 × 704)** : une carte blanche, rayon 20, marge 16, largeur utile 356.

| Bloc | Hauteur |
|---|---|
| marge du haut | 16 |
| titre et sous-titre | 48 |
| espace | 8 |
| carte du manque | 250 |
| espace | 10 |
| carte du surplus | 250 |
| espace | 10 |
| bouton doré | 52 |
| espace | 6 |
| deux lignes de légende | 34 |
| marge du bas | 16 |
| **Total** | **700**, il reste 4 |

- Titre (18, gras) : « 2 écarts, 2 raisons choisies ». Sous-titre (13) : « Compté par Omar, à valider par vous ».
- Chaque carte : fond `#f5f4f0`, rayon 14, marge 12, largeur utile 332.
  Hauteur : 12 + tête 44 + 8 + raisons 96 + 8 + titre des mouvements 16 + 3 lignes de 18 (54) + 12 = 250.
- Tête : dessin de 36 ; nom (14, gras), dessous « B3, attendu 9, compté 8 » (13) ; à droite, l'écart (13, gras).
- Raisons : deux rangées de 44, espace 8. Bouton non choisi : fond blanc, contour `#656b8c`. Choisi : fond `#0c1335`, texte
  blanc, coche. Ces deux raisons sont le choix de Reda ; à l'ouverture, aucune n'est cochée.

Carte 1, **Coffret DC 2 entrées** : « B3, attendu 9, compté 8 » ; à droite, triangle vers le bas, « il en manque 1 » en brique.
- Raisons : « **Sortie pas notée** » (choisie), « Cassé », « Perdu ou volé » ; puis « Rangé ailleurs », « Je ne sais pas ».
- « Ses 3 derniers mouvements » (12, gras), puis (12) :

| Quand | Quoi | Combien | Reste |
|---|---|---|---|
| 28 déc., 07:38 | Sortie, Boulangerie Nour | −1 | 9 |
| 24 déc., 15:10 | Sortie, Usine Atlas Plast | −2 | 10 |
| 21 déc., 11:20 | Entrée, Électro Casa | +6 | 12 |

Carte 2, **Variateur VEICHI 5,5 kW** : « B2, attendu 3, compté 4 » ; à droite, triangle vers le haut, « 1 de plus » en `#5b4a12`.
- Raisons : « **Retour pas noté** » (choisie), « Réception mal notée » ; puis « Rangé ailleurs », « Je ne sais pas ».
- « Ses 3 derniers mouvements » :

| Quand | Quoi | Combien | Reste |
|---|---|---|---|
| 28 déc., 07:30 | Sortie, Ferme Ouled Saïd | −1 | 3 |
| 22 déc., 14:05 | Sortie, Ferme Ouled Saïd | −1 | 4 |
| 8 déc., 10:30 | Entrée, Pompes du Sud | +3 | 5 |

Calculs : 12 − 2 = 10, puis 10 − 1 = 9 ; 5 − 1 = 4, puis 4 − 1 = 3. Les lignes du 28 décembre sont celles du brouillon de
Mouvements ; les quatre autres sont des exemples ajoutés ici (le 8 décembre est la livraison citée dans le cahier des achats).

**Le seul bouton doré** (356 × 52, 14 gras) : « **Appliquer les 2 écarts** ». Dessous (13, deux lignes) :
- « Coffret DC −1, variateur +1. »
- « Les 3 articles pas encore comptés ne changent pas. »

Après le clic (annoncé ici, dessiné plus tard) : « Enregistré, 2 articles corrigés · Annuler », et le comptage reste ouvert pour les 3 restants.
Aucun montant en DH sur cet écran.

### État à montrer dans la planche
Comptage en cours, 9 sur 12, deux écarts avec leur raison choisie, bouton doré allumé.

États à dessiner plus tard
- À l'ouverture : aucune raison choisie, titre « 2 écarts à expliquer », lignes « Écart à expliquer », bouton éteint avec « Il manque 2 raisons ».
- Écarts appliqués : « Enregistré, 2 articles corrigés · Annuler », lien « Voir les 2 mouvements ».
- Tout est compté : 12 sur 12 ; appliquer ferme aussi le comptage.
- Aucun écart : « Tout tombe juste », bouton doré « Terminer le comptage ».
- Compter au bureau : le même tableau avec des cases de 44, « pièces » écrit après, la touche Entrée descend, attendu caché avant la saisie.
- Lieu pas commencé : date du dernier comptage, nombre d'articles, bouton doré « Compter ce lieu ».
- Avant de commencer : « 2 sorties préparées ne sont pas encore validées ici », avec leur lien.
- Mouvement après le comptage : sur la ligne, « Sortie de 2 après le comptage, l'écart reste juste ».
- Quantité ailleurs (allée A1) : attendu 136, dessous « 12 dans la camionnette Hamza ».
- Camionnette : mêmes colonnes, « Emplacement » disparaît, « 12 sur 64 comptés » si on la compte par morceaux.
- Détail d'une ligne : historique des comptes, « Demander un nouveau compte ».
- Gros écart : nouveau compte demandé avant d'appliquer ; le seuil est réglé par le gérant.
- Deux personnes : « Omar a compté 8 à 08:39. Garder 8 ou prendre 9 ? »
- Article hors liste : « Ajouter un article », attendu « 0 ici ».
- Nombre à virgule refusé : le dire sous la case, avant l'envoi.
- Déjà appliqué par quelqu'un d'autre : « Déjà appliqué par Reda à 08:41 », bouton éteint.
- Erreur au moment d'appliquer : « Rien n'a changé dans le stock », raisons et nombres gardés, « Réessayer ».
- Annuler après d'autres mouvements : prévenir, montrer les mouvements inverses avant de confirmer.
- Abandonner le comptage : confirmation, rien ne change dans le stock.
- Personne sans le droit d'appliquer : « Envoyer pour validation » à la place du bouton doré.
- Tout premier comptage : « 12 articles comptés sur 64 » et un lien vers le démarrage guidé.

### Pourquoi
- Lieux en tête, dépôt et camionnettes ensemble : décision de Reda n° 1 ; points R6-7, R20-77. La tuile à la place d'une ligne : avis.
- Compter et valider séparés : décision de Reda n° 2, règle 8 ; points R20-85, R20-88, R20-89, R20-90.
- Aucune raison cochée d'avance, bouton éteint sinon : règle 8 ; points R20-84, R20-97.
- Raisons selon le sens : points R30-14, R30-15, R30-19 ; « Je ne sais pas » : point R30-17. La recherche ne donne qu'un appui partiel.
- Mouvements près de l'écart, chercher avant de corriger : points R20-60, R20-84, R26-52.
- « Pas encore compté » n'est pas zéro : points R23-03, R26-37, R25-43.
- Attendu caché puis montré : règle 8 ; points R30-23, R30-28. Aucun avis de compteur trouvé : à essayer avec le magasinier.
- Appliquer sans attendre les 3 derniers : avis, tiré de la mission (Reda valide). Le texte sous le bouton évite l'erreur du point R25-43.
- Compte refait par Omar visible : point R20-80. Au-delà d'un seuil, une autre personne serait préférable (points R20-83, R30-25).
- Qui et quand sur chaque ligne : point R20-93 ; règle 6.
- Couleur, forme et mot : point R22-048 ; première colonne figée : point R22-025 ; règle 12.
- Pas de valeur en DH : règles 13 et 14, relecture n° 3 et 7.

### Ce que cela demande au serveur
| Besoin | État |
|---|---|
| Un comptage rattaché à un lieu, « pas encore compté » distinct de zéro | existe (`installations/models_comptage.py::SessionComptage`, `ComptageLigne`) |
| Un comptage rattaché à une allée | à construire : le comptage ne connaît que l'emplacement entier ; allées et casiers existent à part (`models_bin_location.py`) |
| Attendu DU LIEU compté | à construire : aujourd'hui c'est le total de la société (`stock/services.py::theorique_a_la_saisie`) |
| Corriger le stock DU LIEU compté | à construire : l'écart s'applique au total, sans lieu (`appliquer_ecart_inventaire`). Déduit de la lecture : le manque d'une camionnette serait retiré au dépôt |
| Dernier comptage de chaque lieu, avec date et nombre d'écarts | partiel : comptages et statuts existent, pas la date de fin ni le résumé par lieu |
| Une raison par écart, selon le sens | à construire |
| Qui a compté chaque ligne, à quelle heure, combien de fois | à construire |
| Les 3 derniers mouvements d'un article | partiel : le journal existe, pas affiché ici |
| Appliquer 2 écarts et garder le comptage ouvert | à construire : `terminer` applique puis ferme tout |
| N'appliquer qu'une fois, même après deux clics | existe pour la fermeture ; à refaire pour une application partielle |
| Droit d'appliquer réservé à l'administrateur | existe (`terminer`, `IsAdminRole`) ; à ne pas élargir |
| Rôle Magasinier qui compte sans appliquer et sans voir de prix | à construire |
| Annuler un comptage appliqué, en une fois | partiel, selon A1 : le mouvement inverse existe, pas l'annulation groupée |
| Un écran branché sur ces comptages | à construire : les appels sont écrits dans `frontend/src/api/installationsApi.js`, aucun autre fichier ne les utilise |

Un piège à ne pas brancher, selon A1 : `generer_comptages_tournants` crée des comptages déjà remplis avec le bon nombre.

### Gestes
| | Aujourd'hui (I2, § 3 f) | Version 2 |
|---|---|---|
| Valider un comptage fait par un autre, 2 écarts | pas de chemin : l'administrateur recompte tout | 4 : menu Inventaire, 2 raisons, « Appliquer » |
| Compter les 12 articles au bureau | 4 + 12 = 16, sans raison | 3 + 12 = 15 sans écart : menu, lieu ou « Compter », 12 cases, « Terminer » ; + 1 par écart |

« Inventaire » s'ouvre sur le comptage en cours s'il n'y en a qu'un. Le contrat (K6) demande 2 + 1 par produit : au bureau on est à
3 + 1 si « Terminer » compte pour un geste. L'objectif se tient au téléphone, voir plus bas.

### Les changements de l'amélioration 1

| Changement proposé | Suite | Raison ou forme |
|---|---|---|
| 1. Attendu du lieu, reste de l'article dessous | repris | la seconde ligne n'a rien à dire dans l'allée B ; visible dans l'état « allée A1 » |
| 2. Aucune raison cochée, « Appliquer » éteint sinon | repris | la planche montre l'instant après le choix ; l'ouverture est le premier état à dessiner ensuite |
| 3. Deux listes de raisons selon le sens | repris | textes identiques |
| 4. Les 3 derniers mouvements par écart | repris autrement | jour, sens, quantité et reste ; le nom de la personne ne tient pas, il est dans le détail |
| 5. Attendu caché puis montré, interrupteur retiré | repris | |
| 6. Doré « Continuer le comptage », « Appliquer » en simple | repris autrement | celui qui regarde valide : le doré est « Appliquer les 2 écarts », le simple « Compter les 3 restants ici » ; la phrase sur les 3 autres est gardée |
| 7. « Écart à expliquer » à la place de la coche, segments marqués | repris | devient « Écart expliqué » une fois la raison choisie |
| 8. Écran de départ : lieux, date, nombre d'articles, « Compter » | repris autrement | lieux et dates toujours en tête ; nombre d'articles et « Compter ce lieu » après le clic ; avis sur les sorties dans un état |
| 9. Cases de 44, lignes de 52, unité, touche Entrée | repris autrement | lignes de 52 dessinées ; les cases sont dans l'état « compter au bureau » |
| 10. Valeur des écarts avec le droit, sinon rien | écarté | la règle 14 interdit une valeur inventée ; aucun montant |
| Qui et quand par ligne ; « compté par, à valider par » | repris | |
| Quoi compter ensuite | repris autrement | l'ancienneté est sur chaque tuile ; pas de classement par prix ni par erreurs passées |
| Ajouter un article ; annuler un comptage ; après « Appliquer » | repris autrement | états à dessiner plus tard |
| Même raison pour les 2 | écarté ici | un manque et un surplus n'ont pas la même liste ; utile seulement pour deux écarts de même sens |
| Proposer la raison probable sans la cocher | écarté | influence le choix, aucun point sur la forme ; les mouvements suffisent |
| « Les sorties faites pendant le comptage sont prises en compte » à retirer | repris | phrase absente |
| Gros écart, deux personnes, virgule, erreur, abandon, sans droit | repris autrement | états à dessiner plus tard |
| « 0, étagère vide » en mots | repris | ligne 5 |
| Vraie photo si elle existe, plus grande que 32 | repris | 40 ; sinon le dessin |
| Contour du segment vide, pictogrammes distincts, chiffres alignés, en-têtes figés | repris | |
| Compter une camionnette (A1-manques, 1.13) | repris | trois tuiles ; proposer un comptage quand elle change de main (point R12-43) reste à construire |
| Le magasinier applique seul les petits écarts (A1-manques, 2.3) | écarté | contraire à la règle 8 : le gérant valide |
| Le technicien compte sa camionnette (A1-manques, 2.3) | écarté pour l'instant | absent de la réponse n° 2 de Reda ; à lui demander |
| « Place » comme mot (A1-manques, 3.2) | écarté | la relecture n° 18 retient « Emplacement » |

Relecture 1 : n° 2 (Deye en B1, coffret AC en B3), n° 3 et 7 (valeur retirée), n° 18 (brique pour un manque, « Emplacement »)
et n° 20 (un pictogramme par sens) sont corrigés.

---

## TelComptage (téléphone, pour Omar, le magasinier, qui compte)

**But.** Compter une étagère article par article, sans rien décider de la suite.
Question : « Combien j'en vois ici, et où je vais ensuite ? »

### Contenu, zone par zone

Cadre 390 × 844. Onglets en bas : 64. Zone utile : 780. Marges de 16, largeur 358.
Cinq tailles de texte : 44 (le nombre), 22 (l'emplacement), 18, 14, 13. Aucun prix, aucun montant.

| y | Haut | Zone |
|---|---|---|
| 8 à 56 | 48 | tête |
| 66 à 78 | 12 | bande de 12 segments |
| 84 à 102 | 18 | avancement |
| 112 à 448 | 336 | carte de l'article |
| 458 à 506 | 48 | deux boutons |
| 512 à 528 | 16 | légende |
| 540 à 558 | 18 | titre « Ensuite » |
| 560 à 704 | 144 | trois lignes de 48 |
| 712 à 768 | 56 | Scanner et bouton doré |
| 768 à 780 | 12 | marge |
| 780 à 844 | 64 | onglets |

**1. Tête.** À gauche « Allée B, dépôt » (18, gras) ; dessous, pictogramme `nuage` et « Tout est envoyé · 08:39 » (13). C'est l'état réel :
les 9 premiers comptes sont partis, celui qui est ouvert n'est pas encore gardé. À droite, bouton simple « Finir plus tard », 124 × 48.

**2. Bande.** 12 segments de 26 × 12, espace 4 : 12 × 26 + 11 × 4 = 356. Écarts en 3e et 6e ; le 6e est aussi l'article ouvert ;
10e à 12e vides. Dessous (13) : « 9 sur 12 comptés, 2 écarts ».

**3. Carte de l'article** (blanche, rayon 20, marge 14, largeur utile 330).
- y 126 à 206 : photo ou dessin `coffret` de 80. À droite, étiquette « B3 » (22, gras, blanc sur `#0c1335`, haut 32) suivie de « vous recomptez » (13) ;
  dessous « Coffret DC 2 entrées » (18, gras).
- y 216 à 234 : « Combien en voyez-vous ? » (14).
- y 242 à 314 : bouton « − » 64 × 72, case du nombre 178 × 72, bouton « + » 64 × 72, espaces de 12 (64 + 178 + 64 + 24 = 330).
  Case : fond blanc, contour `#0c1335` de 2 px, « 8 » (44, gras). Boutons : fond `#f5f4f0`, contour `#4a5072` de 1,5 px.
- y 318 à 336 : « pièces » (14), centré sous la case.
- y 346 à 434 : bande d'écart, 330 × 88, fond `#fbf6e6`, rayon 12, marge 10 :
  - à gauche, triangle vers le bas et « Il en manque 1 » (14, gras, brique) ;
  - dessous (13) : « Le système en attendait 9 sur B3. » puis « Même nombre qu'à 08:22. » ;
  - à droite, bouton « Recompter », 104 × 48, fond blanc, contour `#4a5072`. Il vide la case et cache de nouveau l'attendu.

**4. Deux boutons simples** de 173 × 48, espace 12 : « Étagère vide : 0 » et « Passer, pas compté » (14).
Dessous (13) : « Ce qui n'est pas compté ne change pas. »

**5. « Ensuite »** (14, gras), trois lignes de 48, sans aucune quantité :
- « B5 » · « Sectionneur DC 32 A »
- « B5 » · « Compteur d'énergie triphasé »
- « B5 » · « Compteur d'énergie monophasé »

Chaque ligne : emplacement à gauche (14, gras, largeur 40), dessin de 32, nom (14), filet fin entre les lignes. Toucher une ligne y va.

**6. Bas d'écran.** À gauche, bouton simple `scan` « Scanner », 100 × 56. À droite, **le seul bouton doré**, 246 × 56 (18, gras) :
« **Garder 8 et continuer** ». 100 + 12 + 246 = 358. Il enregistre 8, écrit l'heure et ouvre « Sectionneur DC 32 A ».

**7.** `[[onglets:Accueil]]` : Accueil, Chercher, Mes chargements, Plus.

### État à montrer dans la planche
Un écart vient d'être retrouvé une seconde fois : Omar garde 8, sans avoir à donner de raison.

États à dessiner plus tard
- Article neuf : case vide, attendu caché, « Scanner » à gauche, bouton doré éteint « Entrez un nombre ».
- Clavier de chiffres ouvert : le bouton doré reste au-dessus du clavier.
- Article juste : « C'est le bon compte », bouton doré « Garder 5 et continuer ».
- Un de plus : triangle vers le haut, « 1 de plus. Le système en attendait 3 sur B2. »
- Choisir le lieu : allées et camionnettes avec la date de leur dernier comptage, ou lecture de l'étiquette de l'étagère.
- À envoyer : « 2 à envoyer · 08:39 ».
- Sans réseau : « Sans réseau : gardé sur le téléphone », le comptage continue.
- Envoi refusé : l'article reste « à renvoyer », avec la raison en mots simples.
- Article suivant lu alors qu'un nombre est entré : « Article précédent : 8, enregistré · Revenir ».
- Article suivant lu sans nombre : rien n'est enregistré, « Coffret DC : pas compté ».
- Code inconnu : « Code inconnu », puis « Chercher par le nom » ou « Continuer ».
- Autre étagère : « Cet article est rangé en C2. Le compter ici ? »
- Article hors liste : « Autre article sur cette étagère ».
- Déjà compté par quelqu'un : « Omar a compté 8 à 08:22. Garder 8 ou prendre 9 ? » ; rien n'est choisi d'avance.
- Reprise : « Commencé par Omar, 9 sur 12 · Reprendre », au même article, nombres gardés.
- Mouvement après le compte : « Sortie de 2 après votre comptage ».
- Câble : « rouleaux pleins » et « reste en mètres », total dessous ; reste lu sur le dernier repère du câble ou pesé, marqué « estimé ».
- Fin : « 12 comptés, 2 écarts, envoyés à Reda pour validation ».
- Camionnette : même écran, le lieu remplace l'étagère ; un petit morceau à la fois.
- Onduleurs par numéro de série : plus tard.

### Pourquoi
- Un seul bouton pour garder et continuer : point R30-64 ; règle 4.
- Lire l'article suivant enregistre le précédent seulement si un nombre est entré : points R30-63, R30-64, avec la prudence des points R30-66, R30-67.
- « Étagère vide » distinct de « pas compté » : points R23-03, R26-37.
- Attendu caché, puis montré : règle 8 ; points R20-80, R30-23, R30-28 ; à essayer avec le magasinier.
- « Recompter » vide la case : points R20-81, R30-28. « Même nombre qu'à 08:22 » n'apparaît qu'après la nouvelle saisie : avis.
- Aucune raison demandée à Omar : décision de Reda n° 2 ; point R20-85.
- État d'envoi réel et heure : règle 5 ; points R20-61, R20-63.
- Heure du compte gardée au moment de la saisie : points R30-01, R30-03.
- Ne jamais écraser en silence : points R30-39, R30-41, R30-43, R30-45 ; règle 6.
- Emplacement en grand, avant le nom : point R26-43, et mêmes noms partout : point R14-16 ; la taille est un avis. Vraie photo : point R26-40.
- Contours visibles, 48 au moins : règle 12 ; point R14-94.
- Camionnette comptée par morceaux : point R30-50, écrit par un vendeur ; durée à mesurer sur place.
- Câble au repère ou au poids : points R30-31, R30-34, R30-37.
- Deux boutons côte à côte en bas : avis, pour gagner une ligne de hauteur.

### Ce que cela demande au serveur
| Besoin | État |
|---|---|
| Enregistrer un nombre par article, zéro compris | existe (`ComptageLigneViewSet`) |
| Attendu du lieu, envoyé seulement après la saisie | à construire : total de la société aujourd'hui, et la réponse contient toujours l'attendu |
| Heure de saisie du téléphone, et stock à cette heure | à construire : le stock est relevé à l'arrivée de l'envoi, donc faux après un travail sans réseau |
| File d'envoi sans réseau | partiel : elle existe pour les interventions, le comptage n'y est pas branché |
| Un envoi rejoué ne compte qu'une fois | partiel : renvoyer le même nombre ne l'ajoute pas, mais relève de nouveau l'attendu |
| Refuser un nombre périmé et montrer le conflit | à construire : le dernier envoi écrase le précédent |
| Garder les comptes successifs d'un article | à construire |
| Ordre des emplacements (B1 à B5) | partiel : l'ordre des casiers existe, pas dans le comptage |
| Envoyer pour validation | partiel : statuts planifié, en cours, terminé ; pas d'état « à valider » |
| Droit de compter pour le magasinier | à construire avec le nouveau rôle |
| Rouleaux et reste en mètres, nombres à virgule | à construire : nombres entiers seulement |

### Gestes
Convention de I2 : toucher un champ compte pour 1, la frappe n'est pas comptée.

| | Aujourd'hui (selon A1) | Version 2 |
|---|---|---|
| Arriver | 5 | 2 : « Compter », puis le lieu ; 1 pour reprendre un comptage |
| Article, avec ou sans écart | 1 champ | 1 si la case s'ouvre prête à écrire : le bouton doré, ou la lecture de l'article suivant ; 2 s'il faut toucher la case |
| Finir | 1 | 0 : le dernier article envoie tout |
| **12 articles** | **5 + 12 + 1 = 18** | **2 + 12 = 14** si la case s'ouvre prête, **2 + 24 = 26** sinon |

Le contrat (2 + 1 par produit) dépend donc d'une seule chose : la case doit s'ouvrir prête à écrire. À mesurer sur l'écran construit.

### Les changements de l'amélioration 1

| Changement proposé | Suite | Raison ou forme |
|---|---|---|
| 1. Doré « Garder 8 et continuer », la bande garde « Recompter » | repris | texte identique |
| 2. État d'envoi en trois textes | repris | avec l'heure ; deux textes sont dans les états |
| 3. « Étagère vide : 0 » et « Passer, pas compté » | repris | 48 de haut, côte à côte |
| 4. Bord du nombre, unité dessous, « Saisir au clavier » retiré | repris | |
| 5. « Le système en attendait 9 sur B3 » | repris | « au dépôt » si l'étagère n'est pas suivie |
| 6. « Recompter » vide le nombre | repris | et cache de nouveau l'attendu |
| 7. Contours sur −, + et « Recompter » | repris | |
| 8. Mêmes articles, emplacements et segments que le bureau | repris | tableau commun en tête de ce dossier |
| 9. Trois états : lieu, code inconnu, fin | repris autrement | un seul état par planche ; les trois sont dans la liste |
| 10. Variante du câble | repris autrement | dans la liste, avec « repère » ou « poids » et la marque « estimé » |
| Article hors liste ; autre étagère ; deux personnes | repris autrement | états à dessiner plus tard |
| Heure du compte gardée | repris | visible ici par « 08:22 » ; liste des comptes dans un état |
| Revenir à l'article précédent | repris autrement | par « Article précédent · Revenir » ; pas de flèche de plus sur cet écran chargé |
| « B3 » en grand avant le nom | repris | |
| Lire l'article suivant enregistre le précédent | repris autrement | seulement si un nombre est entré |
| Clavier de chiffres ouvert seul | repris autrement | état à dessiner ; condition du nombre de gestes |
| Pas de raison au téléphone | repris | |
| Note libre facultative | écarté | un élément de plus sur un écran déjà plein, aucun point à l'appui |
| Cacher les onglets pendant le comptage | écarté | les onglets sont communs à tous les écrans ; l'état d'envoi et la reprise évitent la perte |
| Pas de saisie par la voix | repris | absente |
| Petite visserie hors des listes | repris | aucune dans l'allée B |
| Vraie photo si elle existe, rien sinon | repris autrement | la maquette garde ses dessins, faute de vraies photos |
| Marque autre que la couleur sur les segments d'écart | repris | trait blanc |
| Compter par numéro de série | écarté pour l'instant | à construire, à voir avec l'écran Numero |
| Compter une camionnette (A1-manques, 1.13) | repris autrement | même écran, dans la liste des états |
| Un écart appartient à un lieu, pas à une personne (A1-manques) | repris | aucun classement ; le nom sert à savoir qui a compté |

Relecture 1 : n° 1 (« Ensuite » en B5), n° 2 (emplacements), n° 18 (manque en brique) et n° 20 (pictogrammes) sont corrigés.
Le n° 6 (lien « Plus ») concerne tous les écrans, pas ce dossier.

---

## À décider ou à vérifier
- Reda : le technicien peut-il compter sa propre camionnette ? Sa réponse n° 2 ne le dit pas.
- Reda : peut-il appliquer des écarts pendant qu'il reste des articles à compter ? Ce dossier suppose que oui.
- Si les cahiers de Mouvements ou d'Aujourd'hui changent les sorties de 07:30 et 07:38, corriger les mêmes lignes ici. Même chose
  pour le mot : si ce matériel est « chargé » dans une camionnette au lieu d'être « sorti », il reste compté dans le total, et la fiche doit suivre.
- Largeurs les plus justes, à contrôler sur la capture : première rangée de raisons du coffret (environ 328 sur 332), « Camionnette Youssef »
  dans sa tuile, « Omar, 08:39, 2e compte » dans 150.
