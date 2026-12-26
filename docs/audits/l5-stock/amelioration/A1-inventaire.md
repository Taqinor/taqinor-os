# Amélioration, tour 1 : Inventaire (bureau) et TelComptage (téléphone)

Lu en entier : R10, R14, R20, R23. Les autres recherches : la partie « Ce qui ressort » et des recherches de mots. Lu aussi : le contrat de sortie, I1, I2, I3, la synthèse, les deux maquettes (image et source) et le code du serveur qui concerne le comptage.

Comment lire :
- « point R20-80 » veut dire : ligne 80 du fichier R20. Tous ces points viennent de résumés de moteur de recherche, pas de pages ouvertes. Ils donnent une direction, pas une preuve.
- « avis » veut dire : je le pense, aucun point ne le soutient.
- « existe / partiel / à construire » parle du serveur. Je l'ai lu dans le code, je n'ai rien exécuté.
- `../maquettes/RELECTURE-1.md` a déjà relevé les erreurs de cohérence. Je les cite, je ne les refais pas.

## 0. Trois constats du serveur qui changent le dessin

Ils touchent les deux écrans. Sans décision, la maquette promet une chose fausse.

**A. « Attendu » n'est pas le nombre de l'endroit compté.** Le serveur compare toujours au stock TOTAL de l'article (`quantite_stock`), même quand le comptage porte sur un seul endroit (`installations/views/comptage.py`, ajout d'une ligne ; `stock/services.py::theorique_a_la_saisie`). Exemple : 148 panneaux, dont 136 au dépôt et 12 dans la camionnette. On compte 136 au dépôt : l'écran annonce un écart de −12 alors que tout est juste. Le comptage « Camionnette Hamza », montré en bas de l'écran Inventaire, ne peut donc pas marcher aujourd'hui. Les quantités par emplacement et par casier sont pourtant tenues (`stock/models.py::StockEmplacement`, le dépôt principal étant « total moins les autres » ; `installations/models_bin_location.py::BinAffectation`). De plus, un écart appliqué change seulement le total (`appliquer_ecart_inventaire`) : un manque trouvé dans une camionnette serait retiré au dépôt. État : **à construire** (comparer à l'endroit, corriger l'endroit). La recherche dit la même chose : compter par article sans l'endroit est détesté (point R6-7).

**B. « Les sorties faites pendant le comptage sont prises en compte » devient faux sans réseau.** L'attendu est pris au moment où le nombre ARRIVE au serveur. Raisonnement sur un exemple : stock 9, Omar compte 8 sans réseau ; une sortie de 2 est notée ailleurs, le stock passe à 7 ; le téléphone envoie le 8. Écart calculé : +1. Vrai écart : −1. Il faut garder l'heure du comptage sur le téléphone et comparer au stock de cette heure-là. État : **à construire**. Cela respecte l'esprit de « NE PAS CHANGER » n° 3 (écart = compté moins stock au moment de la saisie) : la saisie, c'est quand Omar tape, pas quand le réseau revient. **À faire confirmer par le propriétaire.**

**C. Il y a deux mécaniques de comptage, et aucune ne suffit seule.**

| | Séances d'inventaire (`stock`) | Séances de comptage (`installations`) |
|---|---|---|
| Endroit compté | non | oui |
| « Pas encore compté » possible | non, le nombre est obligatoire | oui |
| Deux personnes en même temps | non : chaque enregistrement efface et refait toutes les lignes | oui, sur des lignes différentes |
| Raison par écart | non, une seule raison pour tout | non |
| Qui a compté chaque ligne, à quelle heure | non | non |
| Compter / valider séparés | non, tout est réservé à l'administrateur | oui, responsable compte, administrateur termine |
| Écran qui s'en sert aujourd'hui | pas d'écran qui crée une séance | aucun appel trouvé |

La deuxième colonne est la bonne base pour ces deux écrans. À réunir sans perdre l'historique (I1).

# ÉCRAN 1 : INVENTAIRE (bureau)

## 1.1 Ce que la recherche confirme

1. Compter par endroit, pas article par article : point R6-7, feuille triée par emplacement point R6-45.
2. S'arrêter et reprendre le même comptage (« Continuer plus tard ») : points R10-70, R6-11.
3. Rien ne change tant que les écarts ne sont pas acceptés : points R10-68, R20-86.
4. Appliquer seulement l'écart, pas remplacer le stock : points R10-69, R7-38.
5. Montrer « Pas encore » au lieu d'un zéro : points R7-36, R7-37, R23-03, R25-43. C'est le meilleur choix de l'écran.
6. Recompter seulement les lignes avec écart : points R6-1, R6-2, R20-83.
7. Demander une raison pour chaque écart, à choisir et non à écrire : points R20-93, R20-95, R8-10, R24-105.
8. Compter un petit lot (12 articles) plutôt que tout le dépôt : points R20-67, R20-75.
9. Dire qui a compté et quand : points R10-67, R20-93.

## 1.2 Ce qui MANQUE

| Quoi | Où sur l'écran | Points | Serveur |
|---|---|---|---|
| L'attendu DE L'ENDROIT compté, avec « 12 autres dans la camionnette Hamza » dessous s'il y en a | colonne « Attendu » | R6-7, R20-15 | à construire (constat A) |
| Les 3 derniers mouvements de l'article à côté de l'écart (« hier 16:40, sortie de 1, Hamza ») | dans chaque carte d'écart, à droite | R20-60, R20-84, R20-35, R5-9 | partiel : le journal existe, pas l'affichage ici |
| Des raisons qui disent la cause : « Sortie pas notée », « Retour pas noté », « Réception mal notée », « Rangé ailleurs », « Cassé », « Perdu ou volé », « Je ne sais pas » | boutons de raison | R20-10, R20-14, R20-23, R20-39, R20-95, R20-97, R5-57, R24-107 | à construire (une seule raison par séance aujourd'hui) |
| Qui a compté CHAQUE ligne et à quelle heure | sous le nombre compté, petit texte de 12 px | R10-67, R20-93 | à construire |
| « Compté par Omar, à valider par … » : deux noms, deux rôles | bandeau du haut | R20-85, R20-88, R20-90 | partiel (constat C) |
| L'écran de départ de « Nouveau comptage » : choisir l'endroit, puis commencer | non dessiné | R14-27, R6-45 | partiel |
| Quoi compter ensuite : endroits classés par « compté il y a … », articles chers et articles souvent faux en tête | bas de page, à la place de la simple liste « Comptages précédents » | R20-77, R16-55, R16-59, R6-6 | partiel : les dates de séance existent, le classement par écarts passés non |
| Un rappel avant de commencer : « 2 sorties préparées pas encore validées touchent cet endroit » avec un lien | écran de départ | R20-76, R20-14, R20-72 | partiel : lien avec le comptage non trouvé |
| Un article trouvé sur l'étagère mais absent de la liste | bouton discret « Ajouter un article » sous le tableau | R20-64, R7-35 | existe pour l'ajout d'une ligne ; écran à faire |
| Annuler un comptage déjà appliqué, en un geste, par des mouvements inverses visibles | fiche d'un comptage précédent | R20-99, R23-06, R25-81, R17-96 | partiel : le mouvement inverse existe, pas l'action groupée |
| L'unité à côté du nombre (pièces, mètres) | colonnes « Attendu » et « Compté » | R20-46, R20-50 | existe (`unite_stock`), mais nombres entiers seulement |
| L'état après « Appliquer » : combien d'articles corrigés, bouton « Annuler », lien vers les mouvements | remplace le panneau de droite | R25-80 | existe pour les mouvements |

## 1.3 Ce qui est EN TROP ou risqué

1. **Raisons choisies d'avance.** « Casse » et « Trouvé » sont déjà cochées. Un clic sur le bouton doré et une cause inventée entre dans l'historique. Contre : points R20-13, R20-84. À retirer.
2. **Raisons impossibles.** « Casse » et « Perte ou vol » sont proposées pour un +1 ; « Trouvé » pour un −1. Un écart en trop ne vient jamais d'une casse. La liste doit dépendre du sens de l'écart. Points R20-95, R20-97.
3. **« Erreur de saisie » ne dit pas laquelle.** À remplacer par « Sortie », « Retour » ou « Réception ». Point R20-97.
4. **« Valeur des écarts −1 240 DH ».** Nombre sans origine et au signe douteux : voir RELECTURE-1 n° 3 et n° 7. C'est un montant d'achat : « NE PAS CHANGER » n° 6 demande qu'il DISPARAISSE sans le droit, jamais un zéro. Un avis déplore au contraire un coût visible trop tard (point R10-47) : le garder pour qui a le droit, sous le titre, avec une ligne « visible par vous seulement ».
5. **L'attendu visible par défaut.** Les points ne sont pas d'accord entre eux :
   - pour cacher : R20-78, R10-63 (recopier sans compter) et R20-81 (nombre rempli d'avance) ;
   - pour montrer : R20-80 (alerte immédiate, on recompte sur place) et R20-82 (certains articles suivis) ;
   - défaut de cacher jusqu'au bout : l'écart n'apparaît qu'à la fin, trop tard (R20-79) ;
   - la sortie la mieux soutenue : **caché avant la saisie, montré juste après si c'est différent**. Le téléphone le fait déjà. Le bureau doit faire pareil, et l'interrupteur devient inutile pour celui qui compte.
6. **Bouton doré « Appliquer les 2 écarts » alors qu'il reste 3 articles.** Omar compte encore. Rien ne dit si le comptage se ferme. Point R25-43 (comptage inachevé), et point R9-P92 (bouton qui ne fait pas ce qu'on croit).
7. **« Compté » avec une coche verte sur une ligne qui a un écart.** La colonne « État » dit que tout va bien, la colonne voisine dit le contraire. Points R9-P31, R22-048.
8. **« Les sorties faites pendant le comptage sont prises en compte. »** Faux pour un envoi tardif (constat B). Ne pas l'écrire tant que ce n'est pas construit.
9. **Comptages déjà remplis avec le bon nombre.** Pas dans la maquette, mais dans le serveur (`stock/services_wms.py::generer_comptages_tournants`). Un tel comptage s'afficherait « tout compté, aucun écart » sans que personne ait compté. Contre : point R20-81. Ne pas brancher tel quel.

## 1.4 Facilité

**Compte des gestes**

| | Aujourd'hui (I2 § 3 f) | Maquette | Proposé |
|---|---|---|---|
| Arriver au comptage | 3 touches (Produits, catégorie, « Inventaire ») | menu + « Nouveau comptage » + choix de l'endroit (non dessiné) : 3 au moins | 2 : menu, puis « Compter » sur la ligne de l'endroit |
| Par article juste | 1 champ | 1 champ, puis viser la case suivante | 1 champ, touche Entrée descend seule |
| Par article avec écart | 1 champ, aucune raison propre | 1 champ + 1 raison | pareil, avec les derniers mouvements sous les yeux |
| Finir | 1 | 1 | 1 |
| **Total** | **4 + 1 par produit** | **4 + 1 par produit + 1 par écart** | **3 + 1 par produit + 1 par écart** |

Le contrat (K6) vise « 2 + 1 par produit » au plus. Un comptage neuf fait 3 : un geste de trop. Un comptage déjà en cours fait 2 (menu, puis « Appliquer ») si l'écran l'ouvre directement : c'est ce que montre la maquette, à garder.

**Enlever des gestes**
- Entrée = valider et descendre à l'article suivant. Point R9-P93 (clics en plus pour ajuster) ; détail « avis ».
- « Même raison pour les 2 » quand plusieurs écarts ont la même cause. Point R8-10.
- Proposer la raison la plus probable à partir des mouvements, sans la cocher. Points R20-60, R20-35 ; « avis » pour la forme.

**Cas à dessiner**

| Cas | Ce que l'écran doit montrer | Points |
|---|---|---|
| Compté = 0 | « 0, étagère vide » écrit en mots, jamais confondu avec la case vide | R23-03, R7-36 |
| Article hors liste | « Ajouter un article » : recherche, puis attendu « 0 ici » | R20-64, R7-35 |
| Nombre avec virgule (7,5 m) | refusé par le serveur : le dire sous la case, avant l'envoi | R20-46 |
| Erreur à l'application | rien n'est changé, l'écran le dit, les nombres restent dans les cases | R10-68, R23-04 |
| Deux personnes | « Omar compte cet article » ; une ligne changée ailleurs se met à jour seule | R10-67, R10-44, R10-46, R20-09 |
| Déjà appliqué par un autre | « Déjà appliqué par … à … », bouton éteint | serveur : existe |
| Annuler avant la fin | « Abandonner ce comptage », avec confirmation : rien ne change dans le stock | serveur : existe pour un brouillon |
| Sans le droit d'appliquer | bouton « Envoyer pour validation » à la place de « Appliquer » | R20-85, R20-88, R20-89 |
| Sans le droit aux prix d'achat | la ligne de valeur n'existe pas | NE PAS CHANGER 6 |
| Technicien | aucun prix de vente ; décider s'il peut compter sa camionnette | NE PAS CHANGER 9, R12-43 |
| Gros écart | recompte demandé avant d'appliquer ; seuil réglé par le propriétaire, aucun seuil universel | R20-83, R20-95 |

## 1.5 Beauté

**À améliorer**
- Les cases de saisie font 36 px de haut : sous les 44 px du contrat (K8). Lignes de 46 px : passer à 52 px.
- La bande des 12 segments ne montre pas où sont les écarts ; le téléphone le fait. Même dessin partout, et au même endroit : les écarts sont en 3e et 6e place ici, 5e et 9e sur le téléphone. Point R13-57.
- Segment vide : contraste de 1,27 pour 1 avec le fond (calculé sur les couleurs de la source). On le devine à peine. Lui donner un contour. Points R9-P83, R9-P87, R22-048.
- « −1 » en brique ici, en ambre sur le téléphone : RELECTURE-1 n° 18, points R13-57 et R13-58.
- La même flèche courbe sert à trois choses : RELECTURE-1 n° 20, point R22-053.
- Quand la liste dépasse l'écran, garder l'en-tête et le nom de l'article visibles. Points R22-025, R22-027, R13-22.
- Chiffres de même largeur dans les colonnes, alignés à droite. Points R22-031, R22-032, R22-057, R13-108.
- Photo de 32 px seulement pour les articles qui se ressemblent (coffrets, onduleurs). Points R9-P4, R22-061. Elle aide, mais n'empêche pas l'erreur (point R22-062). Le champ existe (`Produit.photo`).

**Déjà bien, à ne pas bouger**
- La ligne pointillée avec « reste tel quel » : la meilleure trouvaille. État dit par la forme ET le mot (R22-048).
- Un seul bouton doré, posé près de ce qu'il change.
- « 9 comptés sur 12 » en toutes lettres.
- Écarts à droite, tableau à gauche : on voit la cause et la liste ensemble. Points R13-21, R9-P31.
- Peu de couleurs. Point R13-24. Un avis préfère l'air et les grands textes (R22-011), d'autres la densité (R22-005) : la hauteur de 52 px reste entre les deux.

## 1.6 Les dix changements à faire (Inventaire)

1. Afficher dans « Attendu » la quantité de l'endroit compté, avec le reste de l'article écrit dessous (« 12 dans la camionnette Hamza »).
2. Retirer toute raison cochée d'avance et laisser « Appliquer » éteint, avec le motif écrit à côté, tant qu'une raison manque.
3. Remplacer les raisons par deux listes selon le sens : pour un manque « Sortie pas notée, Cassé, Perdu ou volé, Rangé ailleurs, Je ne sais pas » ; pour un surplus « Retour pas noté, Réception mal notée, Rangé ailleurs, Je ne sais pas ».
4. Ajouter dans chaque carte d'écart les 3 derniers mouvements de l'article, avec jour, sens, quantité et nom.
5. Cacher l'attendu avant la saisie, le montrer après, et supprimer l'interrupteur de cet écran.
6. Écrire sur la fin du travail ce qui reste : tant qu'il manque des articles, le bouton doré dit « Continuer le comptage (3 restants) » et « Appliquer les 2 écarts maintenant » passe en bouton simple avec « les 3 autres ne changent pas ».
7. Remplacer la coche verte « Compté » par « Écart à expliquer » sur les lignes concernées, et marquer ces lignes dans la bande des 12 segments.
8. Dessiner l'écran de départ : liste des endroits, date du dernier comptage, nombre d'articles, un bouton « Compter » par ligne, et l'avis sur les sorties pas encore validées.
9. Porter les cases à 44 px, les lignes à 52 px, avec l'unité écrite après le nombre et la touche Entrée qui descend.
10. Montrer « Valeur des écarts » seulement avec le droit, avec un nombre recalculé et son explication ; sinon la ligne disparaît.

# ÉCRAN 2 : TELCOMPTAGE (téléphone)

## 2.1 Ce que la recherche confirme

1. Un article à la fois, grand nombre, − et + de 64 px : points R14-93, R14-95, R10-62.
2. L'attendu n'apparaît qu'après la saisie, et seulement s'il est différent : points R20-80, R10-63, R20-81.
3. Recompter tout de suite, devant l'étagère : points R20-80, R7-63.
4. Le scan est offert, jamais obligé : points R14-15, R10-55, R10-56.
5. Une liste dans l'ordre des emplacements (« Ensuite ») : points R6-45, R14-16.
6. « Finir plus tard » : points R10-70, R6-11.
7. « Ce qui n'est pas compté ne change pas. » : points R7-36, R23-03.
8. Aucun prix sur le téléphone : brief des maquettes, règle 9.
9. Le comptage au téléphone est attendu (points R2-49, R5-64), et le comptage réservé au téléphone est détesté (point R6-3) : avoir les deux écrans est juste.

## 2.2 Ce qui MANQUE

| Quoi | Où sur l'écran | Points | Serveur |
|---|---|---|---|
| L'état d'envoi : « Tout est envoyé » / « 2 à envoyer » / « Enregistré sur le téléphone » | sous le titre, toujours visible | R20-61, R20-63, R10-09, R10-15, R10-32, R14-53 ; brief règle 10 | partiel : la file d'envoi existe, le comptage n'y est pas branché |
| L'heure du comptage gardée avec le nombre | invisible, sauf « compté à 09:12 » dans la liste | R20-16, R23-02 | à construire (constat B) |
| « Étagère vide : 0 » comme bouton à part | sous le grand nombre | R23-03, R7-36 | existe (0 accepté) ; écran à faire |
| « Pas compté, passer » comme choix distinct | à côté | R7-37, R25-43 | existe dans une des deux mécaniques |
| L'unité sous le nombre : « pièces », « mètres » | sous le « 8 » | R20-46, R20-50 | existe, entiers seulement |
| Pour le câble : « rouleaux pleins » + « reste en mètres » | variante de la carte | R20-46, R20-47, R20-48 | partiel : le facteur existe, pas dans le comptage |
| Un article trouvé, absent de la liste | « Autre article sur cette étagère » | R20-64, R7-35 | existe pour l'ajout ; écran à faire |
| Code inconnu au scan | message + « Chercher par le nom » ; créer l'article reste au bureau | R23-42, R14-15 | existe : le serveur répond « inconnu » |
| Compter les onduleurs par numéro de série, plus tard | variante de la carte | R20-44, R20-82, R6-5 | à construire ; pas de numéro trouvé dans les modèles de `stock` |
| Le choix de l'endroit avant de commencer | non dessiné | R14-27, R6-45 | partiel |
| La fin : résumé « 12 comptés, 2 écarts, envoyés à … » | dernier écran, non dessiné | R20-85, R20-86 | partiel |
| Revenir sur l'article précédent | flèche à gauche de la bande, ou toucher la liste | R25-80 | existe (la ligne reste modifiable) |

## 2.3 Ce qui est EN TROP ou risqué

1. **Deux validations pour un seul écart.** « Garder 8 » puis « Article suivant ». Et rien ne dit ce que fait le bouton doré si l'on n'a choisi ni « Recompter » ni « Garder ». Points R9-P92, R14-50, R14-51.
2. **« Saisir au clavier » ne sert qu'à dire que le 8 se touche.** Le nombre est déjà une case de saisie, mais sans bord. Lui donner un bord et retirer le lien. Points R14-94, R14-32, R22-044.
3. **« Article introuvable sur l'étagère » a deux sens.** Il n'y en a plus (zéro), ou je ne le trouve pas (pas compté). L'un crée un écart, l'autre non. Points R23-03, R7-36.
4. **« Le système en attendait 9 ».** Même problème que le constat A : 9 en tout, ou 9 sur l'étagère B3 ?
5. **« Recompter » ne dit pas ce qu'il efface.** Il doit vider le nombre, pas garder le 8 sous les yeux. Points R20-81, R20-83.
6. **Emplacement et ordre différents du bureau** : RELECTURE-1 n° 1, 2 et 18.
7. **Onglet « Accueil » allumé pendant un comptage** : on peut sortir d'un geste sans savoir si c'est gardé. Point R17-97 (données perdues à la fermeture). « avis » pour la forme : cacher les onglets pendant le comptage.
8. **Un écran de téléphone trop chargé** est un reproche connu (point R23-43). Tout ajout de la table 2.2 doit remplacer un élément : voir la section 2.6.

## 2.4 Facilité

**Compte des gestes**

| | Aujourd'hui, au téléphone | Maquette | Proposé |
|---|---|---|---|
| Arriver | 5 (menu, Produits, catégorie, « Actions », « Inventaire ») | « Compter » + choix de l'endroit (non dessiné) : 2 | 2 : « Compter », puis l'endroit ; ou scan de l'étiquette d'étagère |
| Article juste | 1 champ | 1 champ + « Article suivant » = 2 | 1 champ + bouton doré = 2 ; ou scan de l'article suivant = 1 |
| Article avec écart | 1 champ | 1 champ + « Garder 8 » + « Article suivant » = 3 | 1 champ + « Garder 8 et continuer » = 2 |
| Finir | 1 | non dessiné | 0 : le dernier article envoie tout et montre le résumé (« avis ») |

Contrat K6 : « 2 + 1 par produit » au plus. **Ni la maquette ni ma proposition ne l'atteignent** si l'on compte le bouton doré comme une touche : il reste 2 par article juste. Deux façons d'y arriver : la touche de validation du clavier passe à l'article suivant, ou le scan du suivant enregistre le précédent. À faire préciser : K6 compte-t-il le bouton ?

**Enlever des gestes**
- Scanner l'article suivant enregistre le précédent : 1 geste au lieu de 2. « avis » (question 8) ; compter au lecteur est réclamé (point R2-49).
- Le clavier de chiffres s'ouvre tout seul pour les grandes quantités ; − et + restent pour corriger. Toucher « + » 136 fois est impossible. Points R10-62, R14-32.
- Ne pas demander la raison sur le téléphone : elle se choisit au bureau par celui qui valide. Points R20-85, R20-89, R14-50. Offrir seulement une note libre facultative. « avis » pour la note.
- Petite visserie : ne pas la mettre dans les listes à compter. Points R4-33, R4-47, R4-49.
- Saisie par la voix : un vendeur la vante (points R25-90, R25-91), aucun avis d'utilisateur. Ne pas faire.

**Cas à dessiner**

| Cas | Ce que l'écran doit montrer | Points |
|---|---|---|
| Quantité nulle | bouton « Étagère vide : 0 », puis « Le système en attendait 9 » | R23-03 |
| Article ou code inconnu | « Code inconnu », chercher par le nom, ou continuer | R23-42, R14-15 |
| Article d'une autre étagère | « Cet article est rangé en C2. Le compter ici ? » | R20-64, R20-15 |
| Sans réseau | pas d'erreur : « Enregistré sur le téléphone, 2 à envoyer » | R20-63, R10-15 |
| Réseau revenu, envoi rejoué | compté une seule fois | R20-61, R20-62 ; contrat K13 |
| Envoi refusé | l'article reste dans « à renvoyer », avec la raison en mots simples | R20-63 |
| Téléphone fermé en plein comptage | reprise au même article, nombres gardés | R17-97, R10-70 |
| Deux personnes, même article | « Omar a compté 8 à 09:12. Remplacer par 9 ? » ; aujourd'hui le dernier écrase | R10-67, R20-09 |
| Annuler | revenir à l'article d'avant ; abandonner le comptage reste au bureau | R25-80 |
| Droits | sans droit de compter : la tuile « Compter » n'est pas là ; aucun prix pour personne | NE PAS CHANGER 6 et 9 |
| Magasinier | compte sans pouvoir appliquer ; rôle à décider (décision D4 en attente) | R20-85, R20-88 |

## 2.5 Beauté

**À améliorer**
- Les boutons − et + sont gris clair sur carte blanche : 1,21 pour 1. « Recompter » sur la bande jaune : 1,12 pour 1. (Calculé sur les couleurs de la source.) Le texte se lit, mais le bord du bouton disparaît au soleil. Mettre un contour de 1,5 px bleu nuit atténué. Points R14-94, R13-88, R22-044, R9-P83.
- Le nombre « 8 » doit ressembler à une case : bord et fond. Points R14-94, R22-044.
- Segments d'écart dorés dans la bande : 2,34 pour 1 avec le fond. Ajouter une marque de forme (point ou trait), pas seulement une couleur. Points R22-048, R22-049.
- L'emplacement « B3 » est l'information que l'on cherche en marchant : le mettre avant le nom, en grand. Points R14-16, R6-45 ; la taille est un « avis ».
- Une photo de l'article dans la carte, si elle existe. Points R9-P4, R22-061, R22-066. Sans photo : rien, pas de dessin de remplacement (point R22-068).
- Passage à l'article suivant sans effet long. Points R22-077, R22-081.

**Déjà bien, à ne pas bouger**
- − 8 + en 64 px, au centre du pouce. Points R14-93, R13-86, R13-87.
- La bande jaune qui parle comme une personne : « Le système en attendait 9. Recomptez, ou gardez 8. »
- « Ce qui n'est pas compté ne change pas. » juste sous le bouton.
- « Ensuite », limité à 3 lignes : on sait où marcher, sans liste sans fin.
- Un seul bouton doré, en bas, large.

## 2.6 Les dix changements à faire (TelComptage)

1. Quand il y a un écart, le bouton doré devient « Garder 8 et continuer », et la bande jaune ne garde que « Recompter ».
2. Mettre sous le titre une ligne d'état d'envoi avec trois textes : « Tout est envoyé », « 2 à envoyer », « Sans réseau : gardé sur le téléphone ».
3. Remplacer « Article introuvable sur l'étagère » par deux boutons de 48 px côte à côte : « Étagère vide : 0 » et « Passer, pas compté ».
4. Donner un bord à la case du nombre, écrire l'unité dessous et supprimer le lien « Saisir au clavier ».
5. Écrire « Le système en attendait 9 sur B3 », ou « au dépôt » si le casier n'est pas suivi, jamais le total de tous les endroits.
6. Faire que « Recompter » vide le nombre et montre la case prête à remplir.
7. Entourer −, + et « Recompter » d'un contour visible au soleil.
8. Reprendre exactement les articles, emplacements et écarts du bureau, et placer les écarts aux mêmes segments de la bande.
9. Dessiner trois états de plus : choix de l'endroit au départ, code inconnu au scan, et fin « 12 comptés, 2 écarts, envoyés pour validation ».
10. Dessiner la variante « câble » : une case « rouleaux pleins », une case « reste en mètres », le total calculé dessous.

## 3. Ce que les deux écrans doivent partager

- Même liste, mêmes emplacements, mêmes écarts, même mot : « Place » ou « Emplacement », pas les deux (RELECTURE-1 n° 18).
- Même règle pour l'attendu : caché avant, montré après.
- Téléphone : compter. Bureau : expliquer et appliquer. Celui qui compte n'applique pas seul (points R20-85, R20-88). Dans une très petite équipe, la même personne peut faire les deux : le permettre, mais l'écrire dans l'historique. « avis ».
- Un comptage appliqué ne se modifie plus : on le corrige par un mouvement visible (points R20-99, R20-101 ; « NE PAS CHANGER » n° 1).

## 4. Questions restées sans réponse (à chercher au tour suivant)

1. « inventory count app offline sync stock moved while counting timestamp » : comment les logiciels traitent une sortie faite entre le comptage sans réseau et son envoi ?
2. « cycle count reason codes list small warehouse most used » : quelles raisons d'écart les petites équipes utilisent vraiment, et combien avant que tout le monde choisisse la première ?
3. « blind count vs visible quantity recount immediately user review » : qui a essayé « caché avant, montré après », et qu'en disent les compteurs ?
4. « counting partial cable reel remaining length inventory electrician » : comment compte-t-on un rouleau entamé sans le dérouler (poids, repères sur la gaine, estimation) ?
5. « two people counting same location inventory app conflict overwritten count » : que doit voir la deuxième personne ?
6. « van stock count technician weekly phone how long » : combien de temps un technicien accepte-t-il de passer à compter sa camionnette ?
7. « undo posted inventory count adjustment » : qui annule un comptage appliqué par erreur, et par quel geste ?
8. « scan next item auto save previous count mobile inventory » : le passage automatique à l'article suivant est-il aimé, ou source d'erreurs ?

## 5. Ce que je n'ai pas vérifié

- Je n'ai lancé ni serveur, ni application, ni test. Les états « existe / partiel / à construire » viennent de la lecture du code.
- « Aucun écran n'appelle les séances de comptage » vient d'une recherche de noms dans `frontend/src` : un appel sous un autre nom m'aurait échappé.
- L'exemple du constat B est un raisonnement sur le code, pas un essai.
- Les contrastes sont calculés à partir des couleurs écrites dans les sources, pas mesurés sur un téléphone au soleil.
- Les gestes « non dessinés » sont estimés au minimum possible.
