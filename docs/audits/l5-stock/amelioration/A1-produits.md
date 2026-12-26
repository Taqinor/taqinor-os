# A1 — Produits, Fiche, TelProduit : ce que la recherche demande encore (26/12/2026)

Trois écrans relus : **Produits** et **Fiche** (bureau), **TelProduit** (téléphone). Rien n'est redessiné.

Comment lire :
- « point R22-17 » = le point 17 du fichier R22. Tous les points sont des **résumés de moteur de recherche**, pas des
  citations vérifiées. « F9 », « B4 » = les familles de `SYNTHESE.md`.
- Serveur : **existe** / **partiel** / **à construire**. Source : `inventaire/I1-serveur.md`, puis lecture du code
  quand I1 ne tranchait pas (le nom du code est alors donné).
- « avis » = mon jugement, sans point pour l'appuyer.
- « Relecture n° … » = remarque de `RELECTURE-1.md`, citée sans être refaite.

**À régler d'abord, car les trois écrans en dépendent.** Le mot « Disponible » n'a pas une seule formule sur le serveur :
- la liste des produits calcule : en stock − mis de côté (quarantaine) − promis, et le résultat peut être négatif ;
- l'alerte de stock bas calcule : en stock − promis, sans la quarantaine ;
- le calcul de date possible (`atp_produit`) ne descend jamais sous 0 ;
- le prévisionnel (`forecast_produit`) appelle « disponible » le stock physique, sans rien retirer.

Pour l'onduleur Huawei, le même mot pourrait donc valoir 1 à un endroit et 5 à un autre. C'est ce que les gens
reprochent : points R5-15, R16-81, R15-59, R17-79 (F3). Une seule formule doit être retenue avant la maquette.

---

## 1. Produits (bureau)

### Ce que la recherche confirme
- « Disponible » en colonne à part, à côté de « En stock » : points R22-17 (l'avoir retiré a fait survendre), R6-32,
  R6-64, R15-24.
- Les promis comptés dans l'alerte, pas le seul stock physique : point R11-101.
- « Bas mais en route » séparé de « À commander » : points R11-84, R11-99 (sinon on commande deux fois).
- L'état dit par une couleur, une forme ET un mot : points R22-46, R22-47, R22-48, R13-30.
- Nombres à droite, chiffres de même largeur : points R22-31, R22-57, R13-21, R13-108.
- Référence sous le nom : point R9-94. Dessin de l'article : points R9-4, R22-60, R22-61.
- Deux densités : points R22-4, R22-5, R22-6, R9-80. Filtres visibles, pas cachés dans un menu : point R22-14.
- Le panneau de droite montre le détail sans quitter la liste : point R13-20.

### Ce qui MANQUE
| Quoi | Où | Points | Serveur |
|---|---|---|---|
| Voir les 52 autres articles : « 12 sur 64 affichés » n'offre aucune suite | Pied du tableau | R22-19, R9-61, R13-103 | existe (pages de 50, 200 au plus) |
| Trier en cliquant un titre de colonne | Titres | R13-17, R22-41 (B13) | partiel : nom, en stock, prix, date ; **trier par Disponible ou par écart au seuil est à construire** |
| Titres et colonne « Article » qui restent en place | Tableau | R22-25, R22-27, R22-36, R13-22 | sans objet (affichage) |
| Le nombre sur « Promis à un chantier » et « Sans mouvement », ou aucun nombre partout | Pastilles | R22-14 ; NE PAS CHANGER 32 (total réel) | à construire ; aujourd'hui « sans mouvement » est réservé à l'administrateur |
| Pourquoi « 5 » : on vise 6, il en reste 1, rien en route | Sous « Commander 5 » | R11-2, R11-5, R11-9, R19-89 | existe (cible = 2 fois le seuil, ou cible réglée) |
| Pourquoi 500 m de câble quand il en manque 440 | Ligne et panneau du câble | R19-86, R19-87, R19-90 | partiel (le conditionnement par article existe, `ConditionnementProduit` ; son emploi dans la proposition n'est pas vérifié) |
| La plus grande longueur d'un seul tenant : « 160 m » peut être trois restes | Ligne « Câble solaire » | R24-69, R24-72, R24-73, R16-6, R20-48 | partiel (`LotEntrepot` garde la quantité restante par lot ; la liste des produits ne la montre pas) |
| « Bloqué » quand une partie du stock est mise de côté, sinon 5 − 4 ne donne pas 1 | Calcul du panneau | R15-59, R5-15, R5-60 | existe (déduit du calcul de la liste) |
| Un état « En retard » distinct de « En route » : la pompe a 4 jours de retard et l'état dit seulement « En route » | Colonne État | R13-57, R9-99, R22-51, R24-100 | partiel (date prévue connue ; l'état lui-même est à construire) |
| « Seuil non défini », différent d'un seuil à 0 | Face au seuil | R21-60, R11-77, R11-80 | à construire : le seuil est un nombre, 0 par défaut (`Produit.seuil_alerte`), rien ne distingue les deux |
| Cocher plusieurs lignes pour une seule commande par fournisseur | Début de ligne | R1-68, R11-83, R23-22, R9-94, R25-20 | partiel (la commande à plusieurs lignes existe, le geste non) |
| Trouver un article par son numéro de série ou son code-barres : le champ le promet déjà | Recherche | R21-95, R21-96, R21-98, R21-99 | partiel : la recherche produits lit nom, référence, description, famille ; série et code passent par d'autres routes |
| Chemin vers les kits, l'import et les archivés | Un seul menu « Plus d'actions » | R9-70, R9-98, R2-97 ; NE PAS CHANGER 29 | existe |

### Ce qui est EN TROP ou risqué
- **Zéro et négatif montrés de deux façons.** Coffret AC : « 0 » en brique et « il en manque 2 », alors que la liste du
  serveur donnerait −2. Pompe : « 0 » en couleur ordinaire. Choisir une règle unique. Points R15-31, R15-59, R22-51.
- **La barre « Face au seuil » est pleine à partir du double.** Rail 126 pour 60 et connecteur 200 pour 100 ont le même
  dessin. Elle répète aussi « Disponible » et « État ». La garder courte, ou la retirer en vue compacte. Points R13-54,
  R9-44, R9-90. À l'inverse, R13-19 aime un petit dessin dans la ligne : ce n'est donc pas à supprimer d'office.
- **« Livre en 5 jours »** ne doit apparaître que si le délai est saisi chez ce fournisseur (`PrixFournisseur`, champ
  `delai_livraison_jours`, qui peut être vide). Sinon : « délai non renseigné ». Point R24-100.
- **« Commander 5 » n'est pas pour tout le monde.** Il faut le droit de commander ; la liste d'aide au réassort est
  réservée à l'administrateur (I1 §5, piège 3). Le bouton doré peut donc mener à un refus. Point R12-19.
- **Le nom est un lien vers la fiche ; la ligne choisie, elle, remplit le panneau.** Rien ne le dit. Point R9-92 (bouton compris
  de travers).
- « 12 chez Hamza » sous « Où » : on ne sait pas si ces 12 sont dans les 148 (relecture n° 9).

### Facilité
Aujourd'hui = `inventaire/I2-ecrans.md` §3.

| Tâche | Aujourd'hui | Brouillon | On peut encore gagner |
|---|---|---|---|
| Savoir s'il en reste | 2 touches + saisie | 1 (« Produits ») si l'article est dans les 12, sinon saisie | Ceux à commander d'abord : déjà fait. Afficher le reste au défilement. |
| Commander un article | 3 à 4 par produit | 3 (Produits, ligne, Commander), **puis suite non dessinée** | Cocher 4 lignes puis « Commander » : un geste par article au lieu de trois. |
| Entrée ou sortie | 6 (entrée), 8 (sortie) + quantité | 3 + quantité + valider, **suite non dessinée** | Quantité dans le panneau, sans fenêtre de plus (R9-69, R9-93, R10-62). |
| Transférer | 10, un article à la fois | 3 + lieu + quantité, **suite non dessinée** | Proposer le lieu où l'article se trouve déjà. |

Cas particuliers absents du brouillon :
- **Quantité à zéro** : montrée, mais de deux façons (voir plus haut). « Sortie » sur 0 n'est pas prévue : R14-75, R6-25.
- **Article inconnu** : rien. Dire ce qui a été cherché, proposer « Effacer » et, si on a le droit, « Créer cet
  article » : R23-42, R22-69, R22-71.
- **Pas de réseau, chargement** : rien. Garder les chiffres déjà lus, avec leur heure, et ne pas recharger toute la page
  après un mouvement : R9-13, R9-14, R22-83.
- **Erreur** : dire la cause (promis, mauvais lieu, mis de côté), pas « stock insuffisant » : R5-60.
- **Annuler** : après « Entrée », « Sortie » ou « Transférer », laisser quelques secondes pour revenir en arrière. Le
  serveur ne sait pas effacer un mouvement : il faut poster le mouvement inverse. Points R8-26, R8-27, R2-50.
- **Deux personnes en même temps** : si le chiffre a changé depuis l'affichage, le dire avant d'enregistrer (le serveur
  refuse déjà deux modifications croisées d'une même fiche). Points R2-24, R2-25.
- **Droits** : sans droit d'export, « Exporter » reste gris avec sa raison (NE PAS CHANGER 10). Le prix d'achat n'est
  pas sur cet écran : bien.
### Beauté
- Une vraie photo quand elle existe, le dessin sinon, au même format et sans cadre vide : R22-61, R9-10, R9-18, R22-67.
  Une photo par article : **existe**. Un dessin par famille ne distingue pas deux onduleurs (avis).
- Le petit texte gris de la ligne choisie est trop pâle : contraste mesuré **4,2 pour 1** (gris `#656b8c` et brique
  `#c2410c` sur le bleu `#e2e7f8`), sous le repère courant de 4,5. Sur fond blanc il est à 5,2 : correct. R9-83, R9-87.
- Une ombre légère sous les titres figés (R22-26), pas de rayures en plus (R22-28, R22-30).

Déjà bien, à ne pas bouger :
- Peu de couleurs, quatre petites tailles de texte, un seul bouton doré, aucune animation : R13-24, R13-74, R22-77.
- 12 lignes visibles d'un coup : c'est ce qui fait accepter ou rejeter une refonte (R22-1, R22-12, R9-78 ; B4, B5).
### Les dix changements à faire (Produits)
1. Remplacer « 12 sur 64 affichés » par une liste qui continue au défilement, avec le vrai total « 64 articles ».
2. Écrire le calcul sous le bouton doré : « on vise 6, il en reste 1, rien en route », et laisser corriger le 5.
3. Montrer un manque partout pareil : le chiffre en brique et « il en manque 2 » ; un simple zéro reste neutre, partout.
4. Donner à la pompe l'état « En retard de 4 jours », avec sa forme et sa couleur, distinct de « En route ».
5. Rendre les titres cliquables pour trier, avec une flèche sur la colonne active, et les garder en haut au défilement.
6. Ajouter une case par ligne et, dès deux cases cochées, une barre « Commander les 3 articles, 2 fournisseurs ».
7. Sous le câble, ajouter « plus grande longueur : … m », ou « total, tous rouleaux » si les rouleaux ne sont pas saisis.
8. Expliquer tout arrondi : « il manque 440 m, vendu par rouleau de 500 m », ou proposer 440.
9. Mettre un nombre sur les cinq pastilles ou le retirer des deux qui ne pourront pas l'avoir.
10. Foncer le petit texte de la ligne choisie jusqu'à 4,5 pour 1 au moins, et accorder « 1 disponible » (relecture n° 20).
### Questions restées sans réponse (Produits)
1. avis logiciel stock « tri par quantité disponible » ou « sort by available » liste produits inventaire
2. stock négatif affichage « show negative available » ou zéro utilisateurs préfèrent inventory forum
3. reorder quantity explanation « why this quantity » buyers trust suggested order inventory review
4. wire reel remaining length per reel inventory software electricians « longest cut » display
5. low stock and late delivery status label inventory app « overdue purchase order » item list
6. bulk select items create purchase order multiple suppliers inventory app reviews

---

## 2. Fiche (bureau)

### Ce que la recherche confirme
- Tout l'article au même endroit, sans passer par des rapports : points R9-79, R5-49, R22-105.
- La phrase « 5 en stock − 4 promis = 1 disponible » : points R5-1 à R5-6, R15-37 (F3, S7).
- Le stock par lieu sur la fiche même : points R5-29, R5-30, R5-31.
- La liste des chantiers qui retiennent l'article : points R5-50, R6-63, R15-67 (F9).
- Libérer depuis la fiche : points R5-18, R5-20, R15-86.
- Les numéros de série en stock, un par un : points R5-27, R12-66, R12-67, R12-68 (F7).
- L'historique avec le solde après chaque mouvement : points R3-16, R2-25. Les soldes affichés (5, 4, 3, 5, 6, 6, 8)
  se suivent sans erreur.
- « Visible par vous seulement » à côté du prix d'achat : R12-19 et NE PAS CHANGER 6 à 9.

### Ce qui MANQUE
| Quoi | Où | Points | Serveur |
|---|---|---|---|
| Un accès rangé à ce que la fiche actuelle offre : caractéristiques, compatibilités, « Utilisé dans », en commande, prévisionnel | Une ligne d'onglets ou « Tout sur cet article » | R9-54, R9-70, R9-98, R22-54 ; NE PAS CHANGER 29 | existe |
| Modifier, dupliquer, archiver, étiquette, mettre au rebut | Menu « Autres actions » du bandeau | R2-12, R2-97, R25-41 ; NE PAS CHANGER 5 | existe (le rebut exige un motif) |
| Chaque numéro de série avec son état et son chantier ; un seul sur cinq en porte un, alors que quatre onduleurs sont promis | Bloc Numéros de série | R5-27, R12-63, R24-28 | existe (état, lieu, chantier) |
| Chercher ou scanner un numéro dans la liste | En tête du bloc | R1-51, R14-15, R10-55 | existe |
| Demander avant de libérer, dire l'effet, pouvoir revenir | « Libérer » | R5-14, R5-19, R24-94, R24-99 | partiel : la fonction existe (`release_reservations`), **aucune adresse ne l'ouvre à l'écran** |
| La liste « Promis à » elle-même, avec quantité et date par article | Bloc central | R5-50, R15-66 | à construire (rien ne la rend article par article ; « Utilisé dans » mêle aussi les promesses déjà finies) |
| « Prochaine arrivée : aucune commande » ou la date et le fournisseur | Sous « En route 0 » | R5-47, R24-100 (F8) | existe (`previsionnel`, `atp`) |
| Libérer un numéro déjà réservé | Badge « réservé Villa Idrissi » | R24-26, R24-27 | à construire |
| Pour une batterie : date de fabrication et prochaine recharge | Bloc Numéros de série | R24-50, R24-51, R24-52, R24-53, R24-55 | à construire (aucune de ces dates n'existe par numéro) |
| Filtrer l'historique par sens et par dates | En tête de l'historique | R22-109, R2-73 | existe |
| La pastille « Panneau par défaut » sur l'article concerné | Bandeau | NE PAS CHANGER 16 | existe |
| Les derniers comptages de l'article | Historique | R6-6 | partiel (les corrections sont dans le journal) |

### Ce qui est EN TROP ou risqué
- **« Garantie jusqu'en 2036 » par numéro : à retirer.** Le serveur connaît une durée par article, pas une date de fin par
  numéro. La fin dépend, selon le fabricant, de la fabrication ou de la mise en service, pas de la réception : points
  R24-53, R12-66, R12-69. Les durées 10 et 25 ans sont encore à trancher (tâche ASTK265) ; NE PAS CHANGER 15 interdit
  une garantie inventée. Écrire « garantie : 10 ans, à partir de la mise en service » seulement si c'est saisi ainsi.
- **« Libérer » en petit lien souligné, quatre fois, sans confirmation.** Un seul clic peut retirer le matériel d'un
  chantier. Point R24-99 : un clic de ce genre a annulé toute la commande. Point R5-19 : le logiciel re-réserve seul.
  Chez nous, préparer de nouveau le chantier repose les promesses : à dire à l'utilisateur.
- **« Annuler » sur la correction +1 du 21 décembre** : la ligne ne dit pas quel numéro a été retrouvé. L'annuler
  retirerait un onduleur sans savoir lequel. Points R6-12, R2-25. Et le mot « Annuler » cache un mouvement inverse, il
  n'efface rien (NE PAS CHANGER 1 ; R8-26, R8-29).
- **Cinq lignes de numéros presque vides**, hautes d'environ 73 px. Avec 136 panneaux, ce bloc devient inutilisable.
  Points R9-90, R13-71, R22-13.
- **« Nouveau mouvement » et « Commander 5 »** : le premier est vague (entrée, sortie, transfert, rebut ?). Point R9-92.

### Facilité
| Tâche | Aujourd'hui | Brouillon | On peut encore gagner |
|---|---|---|---|
| Savoir qui retient l'article | Onglet « Utilisé dans », sans quantité ni date | 0 geste de plus : visible | Grand progrès, à garder. |
| Trouver un numéro de série | 4 + saisie | 2, puis lecture à l'œil | Le champ du haut doit mener droit au numéro. |
| Donner le matériel d'un chantier à un autre | Non faisable à l'écran | 1 (Libérer), puis promettre ailleurs : **non dessiné** | Un seul geste « Donner à un autre chantier », au lieu des trois étapes de R5-20 et R15-86. |
| Commander | 3 à 4 | 1 depuis la fiche, **suite non dessinée** | Montrer la commande préparée avant tout envoi. |

Cas particuliers absents :
- **Rien de promis, aucun numéro, aucun mouvement** (article neuf) : une phrase chacun, sans dessin, car trois vides sur
  un même écran font du bruit (R22-70).
- **Numéros non suivis** (rail, câble) : le bloc disparaît ; pour le câble, il devient la liste des rouleaux (R24-76).
- **Compte des numéros différent du stock** (5 en stock, 4 numéros) : le dire franchement. R16-81, R5-15, F3.
- **Lieu tombé à zéro** : le garder affiché « 0 », avec son chemin complet : R2-40, R5-39.
- **Deux personnes** : si quelqu'un vient de libérer la même ligne, le dire et rafraîchir ce bloc seul.
- **Droits** : sans droit de voir les prix, la ligne « prix d'achat moyen » disparaît (jamais 0, jamais un cadenas avec
  un montant). Écrire et libérer sont réservés aux responsables pour les numéros et les chantiers : bouton gris et
  raison.
### Beauté
- Resserrer les numéros sur une ligne de 40 px environ, en colonnes alignées : numéro, état, lieu, reçu le. R13-18,
  R22-33, R22-110.
- Mettre une vraie photo dans la grande carte, où elle a la place : R9-17, R1-79, R22-67. Une photo : existe ;
  plusieurs : à construire.

Déjà bien, à ne pas bouger : la grande carte bleu nuit avec un seul grand chiffre ; la phrase du calcul en mots ; les
trois colonnes sans défilement ; l'historique en frise avec le solde ; le doré unique (B1, B6 ; R13-16).
### Les dix changements à faire (Fiche)
1. Retirer « garantie jusqu'en 2036 » des numéros et n'écrire que la durée saisie, avec son point de départ s'il est connu.
2. Transformer « Libérer » en vrai bouton, avec une question : « Rendre 1 onduleur au stock ? Villa Idrissi, le …, ne
   l'aura plus », puis « Revenir en arrière ».
3. Faire des numéros une liste serrée : numéro, état (libre, promis à …, sorti), lieu, date de réception, et un champ
   « chercher ou scanner ».
4. Ajouter une ligne d'accès : Caractéristiques, Compatibilités, Utilisé dans, En commande, Prévisions ; rien ne se perd.
5. Ajouter « Autres actions » dans le bandeau : modifier, dupliquer, étiquette, mettre au rebut, archiver.
6. Remplacer « Nouveau mouvement » par un choix clair : Entrée, Sortie, Transférer, comme dans Produits.
7. Sous « En route 0 », écrire « aucune arrivée prévue » ; sinon la date, la quantité et le fournisseur.
8. Dans l'historique, nommer le numéro touché par chaque ligne, et remplacer « Annuler » par « Corriger l'erreur », qui
   montre le mouvement inverse avant de l'écrire.
9. Remplacer « réservé Villa Idrissi » par « promis à Villa Idrissi », partout (relecture n° 19).
10. Pour une batterie, prévoir la place de « fabriquée le » et « à recharger avant le », marquée à construire.
### Questions restées sans réponse (Fiche)
1. unreserve stock confirmation message inventory « release reservation » undo users complaint
2. garantie onduleur Huawei FusionSolar date de début mise en service ou date de livraison installateur Maroc
3. serial number list design hundreds of serials item page inventory software usability
4. undo stock movement « reverse » versus « cancel » wording warehouse users confusion
5. inventory item detail page tabs versus single page user preference reviews
6. serial count does not match quantity on hand inventory software how displayed
7. lithium battery storage recharge reminder warehouse software installer « state of charge » date

---

## 3. TelProduit (téléphone)

### Ce que la recherche confirme
- Un seul grand chiffre, puis le détail : points R14-104, R23-43.
- La recherche écrite, qui ne dépend pas du scan : points R14-15, R14-38, R10-51.
- Dire où se trouve l'article, dépôt et camionnette : points R4-23, R12-45, R5-29 (F4).
- Montrer les chantiers qui le retiennent, pour ne pas appeler le dépôt : point R14-56.
- Gros boutons avec un mot : points R13-86, R14-93, R22-52, R9-86 (B14).
- Aucun prix : NE PAS CHANGER 6 à 9. Bien respecté.
- La camionnette à 0 reste affichée : point R2-40.

### Ce qui MANQUE
| Quoi | Où | Points | Serveur |
|---|---|---|---|
| Un bouton « Scanner » à côté du champ | Haut d'écran | R14-15, R10-55, R24-16 : les deux voies, jamais une seule | existe (`resolve`) |
| Plusieurs réponses à « onduleur huawei » : liste courte avec disponible et lieu | Après la recherche | R12-15, R12-17, R10-3, R2-73 | existe |
| « Rien trouvé » avec quoi faire ensuite | Après la recherche | R22-69, R21-94, R23-42 | existe (créer dépend des droits) |
| L'heure des chiffres et « hors réseau, lecture seule » | Sous le nom | R10-9, R14-53, R14-89, R12-6 (F13) | à construire |
| Avertir si « Sortir » prend une unité promise : 5 en stock, 1 seule libre | Au toucher de « Sortir » | R6-25, R14-75, R15-67 | partiel (les chiffres existent, le message non) |
| Le seuil : « sous le seuil de 3 » | Carte bleu nuit | R1-48 | existe |
| Les numéros de série : « 5 numéros, voir » | Sous « Où » | R24-28, R6-12 | existe en lecture |
| La suite de « + À commander » : qui reçoit la demande ? | Bandeau ambre | R11-83 | à construire (commander demande un droit que le technicien n'a pas) |

### Ce qui est EN TROP ou risqué
- **« Réserver pour un chantier » est le bouton doré, mais il n'a pas de serveur.** Aujourd'hui on réserve **toute la
  liste** d'un chantier (`reserver-stock`), pas un article choisi, et seul un responsable ou un administrateur le peut.
  Pour un technicien, l'action principale serait donc refusée. Points R12-16, R12-19. Le geste demandé sur le terrain
  est la sortie rattachée au chantier (F5 ; R12-41, R7-61) : c'est « Sortir » qui mérite l'or, sauf pour un responsable.
- **« Sortir » est gris et sans avertissement**, alors qu'il peut vider ce qui est promis à quatre chantiers.
- **Quatre lignes « Promis à » qui disent toutes « 1 »** remplissent l'écran jusqu'en bas. En montrer deux, puis « et 2
  autres ». Points R13-54, R9-90.
- **Les restes** : « Transférer » n'est pas « Rendre ». Rien ici pour rapporter un onduleur non posé. R15-89, R4-57.
- Flèche de retour nue (relecture n° 16) ; « Réserver » contre « Promis » (relecture n° 19).

### Facilité
| Tâche | Aujourd'hui | Brouillon | On peut encore gagner |
|---|---|---|---|
| Savoir s'il en reste | 2 touches + saisie, dans une fiche qui déborde sur téléphone | 1 (Chercher) + saisie | Scanner : 2 touches, sans saisie. Garder les dernières recherches (avis). |
| Sortir pour un chantier | 8, sans champ chantier ; le technicien ne peut pas finir | 2 + saisie, puis TelSortie | Arriver dans TelSortie avec l'article déjà ajouté et le chantier du jour proposé. |
| Promettre à un chantier | Tout le chantier d'un coup, au bureau | 1, **suite non dessinée** | Chantier, quantité 1 déjà remplie, valider. |

Cas particuliers absents :
- **0 disponible, mais 4 en stock** : l'écran le plus délicat. Écrire « Tout est promis » plutôt qu'un grand 0 nu, et dire
  à qui demander. R15-67, R5-60.
- **Article inconnu, code abîmé, faible lumière** : lampe, saisie, liste. R10-52, R10-53, R5-43, R14-15.
- **Hors réseau** : consultation seule d'abord ; une sortie gardée pour plus tard doit être visible « en attente ».
  R10-15, R24-5, R14-71.
- **Annuler** : comme au bureau (R2-50). **Double appui** : le serveur sait déjà ignorer un envoi répété si l'écran envoie sa clé (I1, piège 6). R2-24.
- **Petit téléphone, peu de données** : photo légère, chargée après les chiffres. R23-67, R23-68.
### Beauté
- L'écran est rempli jusqu'aux onglets : un peu d'air entre les blocs après avoir raccourci « Promis à » (R22-11, B5).
- Une petite photo dans la carte aide à vérifier qu'on tient le bon article : R14-105, R22-61, R22-66.
- Garder un texte secondaire foncé pour le soleil : R13-88, R7-60. Le gris clair sur bleu nuit est bon (11,4 pour 1
  mesuré), le texte ambre foncé aussi (8,0 pour 1).
- Bouton retour carré blanc de 48 px, comme les autres écrans du téléphone (relecture n° 16 ; R13-55).

Déjà bien, à ne pas bouger : le grand chiffre sur bleu nuit, en haut ; la phrase « Les 4 autres sont promis à des
chantiers » ; les deux tailles de petit texte seulement ; les onglets avec un mot.
### Les dix changements à faire (TelProduit)
1. Mettre « Sortir pour un chantier » en or pour le technicien ; laisser « Promettre à un chantier » au responsable, en gris.
2. Ajouter « Scanner » (48 px, avec le mot) à droite du champ de recherche.
3. Dessiner l'état « 0 disponible, 4 en stock » : « Tout est promis », la liste des chantiers et le prochain arrivage.
4. Avant une sortie qui prend une unité promise, écrire : « Il n'en reste qu'un de libre. Les autres sont promis à … ».
5. Dessiner la liste quand plusieurs articles répondent : nom, disponible, lieu, une ligne chacun.
6. Dessiner « Rien trouvé pour … », avec Scanner, Effacer et, selon les droits, Créer cet article.
7. Afficher l'heure des chiffres et, sans réseau, un bandeau « Hors réseau : chiffres de 8 h 40 » (heure d'exemple).
8. Réduire « Promis à » à deux lignes et « et 2 autres », pour laisser respirer le bas.
9. Remplacer « + À commander » par « Prévenir le bureau » pour qui n'a pas le droit de commander.
10. Reprendre le bouton retour blanc de 48 px et le mot « Promettre » au lieu de « Réserver ».
### Questions restées sans réponse (TelProduit)
1. technician inventory app « reserve » or « take » parts for job van stock field service review
2. warehouse app warning « reserved for another job » when picking stock override
3. offline inventory lookup last updated time field technician app complaint
4. ask office to reorder part from phone technician request low stock app review
5. mobile inventory search results list several matches quantity location design

---

## Ce que je n'ai pas vérifié
- Rien n'a été relancé (ni test, ni capture). Les gestes d'aujourd'hui viennent d'I2, je ne les ai pas refaits.
- « Suite non dessinée » : aucun des trois brouillons ne montre ce qui s'ouvre après un bouton ; mes comptes s'arrêtent là.
- Je n'ai pas vu d'adresse serveur qui annule un mouvement seul ; mon relevé dit « mouvement inverse », sans exclure mieux.
- Je n'ai pas vérifié si les rouleaux de câble sont réellement saisis en lots dans les données.
