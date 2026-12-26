# A1 — Ce que le brouillon n'a pas du tout

Lane « manques ». Je ne critique pas les douze écrans : je cherche ce qui n'y est pas.

**Comment lire ce fichier**
- « Point » = une ligne des fichiers `recherche/R*.md`. C'est un résumé de recherche, jamais une citation vérifiée.
- R18 à R25 portent des identifiants (R24-49). Pour R1 à R17, « R4-28 » veut dire « R4, ligne n° 28 ».
- Je sépare deux paquets : « utilisateurs et forums » (y compris les points de forum dont l'auteur n'est pas précisé)
  et « éditeurs, guides et articles ». Ce tri est le mien, fait à la lecture des lignes.
- Un nombre de points n'est PAS un nombre de personnes : plusieurs points viennent d'un même fil,
  et un thème plus cherché a plus de points.
- « avis » = mon opinion, sans point à l'appui.
- État de l'ERP : lu dans `inventaire/I1`, `I2`, `I3`, complété par des recherches de mots dans le code. « Pas trouvé »
  veut dire que ma recherche n'a rien donné, pas que c'est prouvé absent. Aucun écran n'a été exécuté.
- Les incohérences entre écrans sont dans `maquettes/RELECTURE-1.md` : je les cite, je ne les refais pas.

## 0. Le constat principal

**Le contrat exige des parcours que le brouillon ne dessine pas.** `contrat-de-sortie.md` ferme la liste des écrans aux
douze de la maquette. Mais ses propres critères demandent plus :

| Critère du contrat | Ce qu'il demande | Dans les douze écrans |
|---|---|---|
| K5 | le retour du reste après un chantier | aucun écran ; la tuile « Rendre » renvoie à l'accueil du téléphone (RELECTURE-1 n° 15) |
| K5 et K6 | retrouver un numéro de série jusqu'au chantier, en 2 gestes au plus | la Fiche ne montre que les numéros encore en stock |
| K6 | charger une camionnette : 3 gestes, puis 1 par article | « Transférer » existe, un article à la fois ; pas de chargement |
| K6 | entrée sans commande : 3 gestes, puis 1 par article suivant | un panneau « Entrée » sur ordinateur, rien au téléphone |

Tant que la liste reste fermée à douze, ces critères ne peuvent pas être jugés sur une maquette.
**Il faut trancher : ouvrir la liste (je propose quatre écrans, voir 1.0) ou retirer ces parcours du contrat.**
Ouvrir la liste est un changement du contrat : la décision revient au fondateur.

## 1. Les parcours sans écran

### 1.0 Résumé

| Parcours | Points utilisateurs / autres | ERP aujourd'hui | Recommandation |
|---|---|---|---|
| Retour de chantier | 16 / 13 | partiel | **nouvel écran** (téléphone) « Rendre » |
| Camionnettes et recharge | 50 / 12 | partiel | **nouvel écran** (téléphone) « Charger » + vue « Lieux » dans Produits |
| Numéro de série vers la garantie | 14 / 19 | partiel | **nouvel écran** « Un numéro » (les deux tailles) |
| Démarrage et premier import | 27 / 4 | partiel | **nouvel écran** guidé, sous « Plus » |
| Retour au fournisseur, réclamation | 13 / 16 | existe | partie d'Achats |
| Réglage des alertes | 20 / 8 | partiel | partie de la Fiche et de Produits |
| Câble, tourets et restes | 25 / 7 | partiel | partie de la Fiche et de TelSortie |
| Petites fournitures non comptées | 17 / 1 | pas trouvé | partie de la Fiche |
| Batteries : recharge et dates | 3 / 8 | partiel | partie de la Fiche et d'Aujourd'hui |
| Matériel commandé pour un chantier | 6 / 8 | partiel | partie d'Achats et de Réception |
| Demande de matériel du technicien | 2 / 3 | existe, hors Stock | partie de l'accueil du téléphone |
| Équivalents quand un article manque | 5 / 3 | existe (compatibilités) | partie de la Fiche |
| Vol, écarts, départ d'un salarié | 7 / 8 | partiel | partie d'Inventaire |
| Kits par installation | 7 / 6 | existe | éditeur hors périmètre ; une ligne dans la Fiche |
| Échéances de paiement | 8 / 3 | existe | hors périmètre ; garder le lien |
| Livraison directe au chantier | 3 / 0 | pas vérifié | à chercher encore |
| Stock en dépôt chez un tiers | 0 / 4 | existe | hors périmètre, sous « Plus » |
| Panneaux qui perdent de la valeur | 0 / 12 | pas vérifié | hors périmètre |

### 1.1 Retour de chantier — nouvel écran
- Appui. Utilisateurs et forums, 16 points : R3-15, 49, 55, 64 ; R12-02 ; R14-59 ; R15-85, 86, 88 ; R17-34 ; R18-34 ; R20-36, 37, 40 ; R24-89, 92. Éditeurs, guides et articles, 13 points : R4-57 ; R12-05, 12 ; R15-75, 90 ; R18-35, 41 ; R20-39, 41 ; R24-90, 91 ; R25-87, 92.
- ERP : **partiel**. Le serveur sait valider un retour (`installations/services.py::valider_retour_materiel`,
  `installations/views/retour_materiel.py`). Je n'ai trouvé aucun appel à cette route dans `frontend/src`.
- Dans le brouillon : Aujourd'hui dit « Retour de l'Équipe Hamza à ranger · 2 articles » ; Mouvements a un filtre « Retours »,
  mais son panneau de saisie n'offre que Entrée, Sortie, Transfert. On voit donc des retours que personne ne peut saisir.
- Recommandation : **nouvel écran de téléphone « Rendre »**. On part de ce qui est sorti pour ce chantier, on ne corrige que
  ce qui revient (R3-49, « rendre le même panier en une fois »). Trois états par ligne : bon, abîmé, chute de câble (avis).
  Le magasinier confirme l'arrivée (R3-15, des statuts qui suivent le retour).
- Raison : le contrat l'exige, et un reste non rendu fait racheter ce qu'on a déjà (R20-41, éditeur solaire).
- À ne pas oublier : le retour doit être rattaché au chantier d'origine, sinon son coût est faux (R18-35, R20-40).

### 1.2 Camionnettes et recharge — nouvel écran, plus une vue
- Appui. Utilisateurs et forums, 50 points : R1-67 ; R3-09, 10, 79, 80, 81 ; R4-04, 07, 08, 10, 12, 16, 18, 24, 25, 26, 28, 30, 61, 62, 67, 68 ; R6-31 ; R10-71, 73, 74, 78 ; R12-35, 42, 43, 48, 56, 57, 58 ; R18-01, 07, 08, 09, 11, 39, 55, 56, 58, 76 ; R20-22, 23, 25, 27 ; R25-50, 52. Éditeurs, guides et articles, 12 points : R4-84 ; R12-86 ; R14-67, 88, 102 ; R18-04, 06, 38, 57, 60 ; R20-32 ; R25-47. Points contraires, 3 : R4-73 ; R10-72 ; R18-59.
- ERP : **partiel**. La camionnette est un lieu (`stock/models.py::EmplacementStock`), avec des seuils bas et haut par lieu, et
  une liste de suggestions de recharge. Les fonctions `getVanStockAReapprovisionner` et `creerTransfertVanStock` sont dans
  `frontend/src/api/stockApi.js`, sans écran qui les appelle. Aujourd'hui un transfert prend 10 gestes par produit (I2).
- Dans le brouillon : la camionnette n'apparaît qu'en texte (« 12 chez Hamza »). On ne peut pas ouvrir une camionnette
  pour voir ce qu'elle contient, ni savoir ce qui lui manque.
- Recommandation : (a) dans Produits, un choix de lieu : Tous, Dépôt, Camionnette Hamza, Camionnette Karim ;
  (b) **nouvel écran de téléphone « Charger la camionnette »** : la liste courte de ce qui manque, déjà remplie, à confirmer.
- Raison : premier thème en nombre de points. Trois demandes nettes : recharger depuis le dépôt (R3-9), sans refaire les
  transferts à la main (R3-10, R12-57), et laisser le technicien voir son contenu (R3-80).
- Garder petit : le stock par camionnette a peu de sens quand tout part d'un dépôt commun (R4-73, R10-72). Si les équipes de
  Taqinor chargent chantier par chantier, « Préparer la sortie » suffit presque. **À demander au dépôt avant de dessiner.**
- Le papier : des utilisateurs veulent un bon imprimable pour un transfert et une étape d'arrivée (R8-12, 13, 14).

### 1.3 Du numéro de série à la garantie — nouvel écran
- Appui. Utilisateurs et forums, 14 points : R6-12, 14, 15, 16, 18 ; R12-59, 60, 63, 64 ; R16-08, 09, 10 ; R24-26, 27. Éditeurs, guides et articles, 19 points : R12-66, 67, 68, 69, 70, 85 ; R16-45, 47 ; R20-44 ; R24-23, 25, 28, 29, 30, 31, 32, 33, 34, 35.
- ERP : **partiel**. `SerieEntrepot`, la recherche `tracer` et la durée de garantie par produit (`Produit.garantie_mois`) existent.
  La recherche est réservée aux responsables et prend 4 gestes (I2).
- Dans le brouillon : la Fiche liste les numéros en stock. Dès que la pièce est posée, elle disparaît de l'écran. Or c'est là
  que la question arrive : « quel onduleur, posé quand, chez qui ? » (R20-44, éditeur solaire).
- Recommandation : **nouvel écran « Un numéro »**, ouvert par le scan ou par « Chercher » : la pièce, son chantier, la date de
  pose, la facture d'achat, la photo de l'étiquette, un bouton « Préparer la demande au fabricant ».
- Raison : les fabricants demandent la série, la date de mise en service, des photos ou la facture (R12-66, R12-68).
- **Attention, chiffre à risque.** Le brouillon affiche « garantie jusqu'en 2036 » pour une pièce encore en stock. La date de
  départ dépend du fabricant : mise en service (R12-66 la demande) ou date de production (R24-53, pour des batteries).
  I3 interdit une garantie inventée. Tant que la règle n'est pas connue : écrire « 10 ans, à partir de la mise en service »
  seulement si le papier du fabricant le dit, sinon ne rien écrire.
- Ajouter « garantie enregistrée chez le fabricant : oui / non » : R24-32 et R24-34 (un éditeur, un article).

### 1.4 Démarrage et premier import — nouvel écran
- Appui. Utilisateurs et forums, 27 points : R4-50, 51, 52, 54, 55 ; R7-20, 22 ; R8-17, 23, 24 ; R17-42 ; R23-02, 03 ; R25-23, 27, 31, 33, 34, 35, 36, 37, 38, 40, 41, 42, 43, 84. Éditeurs, guides et articles, 4 points : R17-102 ; R25-32, 39, 81.
- ERP : **partiel**. L'import existe (`ExcelImport.jsx`, `dataimport/services.py::_commit_raw`). Pour l'inventaire de départ,
  `createInventaireSession` n'a pas d'appel trouvé hors de `stockApi.js`.
- Dans le brouillon : rien. Aucun écran ne montre un module vide, ni comment on le remplit la première semaine.
- Recommandation : **nouvel écran guidé sous « Plus »**, en quatre temps : les articles, les lieux, le comptage de départ, les
  seuils. Avec un aperçu avant d'écrire (R25-19, vendeur) et une annulation du lot entier (R25-81, vendeur).
- Raison : c'est là que des gens abandonnent ou faussent tout : six mois de saisie (R4-50), import accepté mais quantités
  vides (R25-33, R25-37), « zéro » confondu avec « pas compté » (R23-3).

### 1.5 Retour au fournisseur et réclamation — partie d'Achats
- Appui. Utilisateurs et forums, 13 points : R12-62 ; R16-37, 38, 39, 43 ; R19-25, 26, 31, 32, 33, 38 ; R21-81 ; R24-67. Éditeurs, guides et articles, 16 points : R19-20, 21, 22, 23, 24, 34, 35, 36, 37 ; R24-61, 62, 63, 64, 65, 66, 68.
- ERP : **existe** : retours (`/stock/retours-fournisseur`), avoirs, mise à l'écart. Je n'ai pas vu de suivi de l'âge d'un dossier.
- Dans le brouillon : une phrase dans Réception (« Les 2 panneaux abîmés partent en réclamation »). Où vont-ils ensuite ?
  Aucun écran ne montre une réclamation ouverte. R19 (« Ce qui ressort », n° 4) dit que ce parcours est le plus mal servi.
- Recommandation : dans Achats, une quatrième partie **« Réclamations »** : fournisseur, articles, photos, jours écoulés, ce qu'on
  attend (remplacement, avoir, remboursement : R19-34), « Relancer ». Et une ligne dans Aujourd'hui quand cela traîne.
- Raison : le mal vient de l'attente (remplacement au-delà de 30 jours, R16-37 ; échange refusé, R16-38).
- Dans TelReception, avant la signature : « Avez-vous écrit le dégât sur le bon ? » (R19-20, 21, 22 ; R24-61, 62).

### 1.6 Réglage des alertes — partie de la Fiche et de Produits
- Appui. Utilisateurs et forums, 20 points : R1-28, 48 ; R6-21, 22 ; R8-48 ; R11-77, 80, 81, 82 ; R21-56, 57, 58, 59, 60, 61, 62, 67, 69, 70, 82. Éditeurs, guides et articles, 8 points : R11-103 ; R16-92 ; R21-65, 74, 76, 77, 85, 86.
- ERP : **partiel**. Seuil par produit, quantité à recommander, seuils par lieu et par saison existent ; plusieurs formules (I1).
- Dans le brouillon : la Fiche affiche « seuil 3 », sans moyen de le changer. Tout l'écran Aujourd'hui en dépend pourtant.
- Recommandation : toucher « seuil 3 » ouvre trois réglages : prévenir à, commander par, ne plus prévenir. « Pas de seuil » et
  « seuil zéro » sont deux choses (R21-60). Dans Produits, changer plusieurs seuils d'un coup (R21-62).
- Un seul message par jour, groupé (R21-82), effacé quand le stock remonte (R21-67). Raison : des alertes auxquelles on ne croit pas sont ignorées (R11-80), et le système abandonné (R11-81, 82).

### 1.7 Câble, tourets et restes — partie de la Fiche et de TelSortie
- Appui. Utilisateurs et forums, 25 points : R1-70 ; R4-39, 40 ; R12-37, 38, 50, 51, 52, 53 ; R16-01, 02, 03, 04, 05, 06, 07 ; R20-46, 47 ; R24-69, 70, 71, 72, 73, 74 ; R25-30. Éditeurs, guides et articles, 7 points : R20-41, 48, 49 ; R24-75, 76, 77, 79. Points contraires, 1 : R20-24.
- ERP : **partiel**. Conditionnement en touret et découpe existent au serveur ; pas d'écran de découpe trouvé. La quantité en
  stock est un nombre entier (`Produit.quantite_stock`) ; pas de champ trouvé pour la longueur restante d'un touret.
- Dans le brouillon : le câble est un article comme un autre, avec une somme de mètres.
- Recommandation : sur la Fiche d'un câble, remplacer le chiffre unique par la **liste des tourets** : « Touret 1 : 80 m, touret 2 :
  35 m » (forme, pas des chiffres réels). À la sortie, on choisit le touret et les mètres. Cela touche aussi le serveur.
- Raison : 100 m ne se servent pas avec deux restes de 50 m (R24-69) ; la somme ne dit pas le nombre de tourets (R16-6).
- Rester simple : une petite perte de câble est acceptée par un entrepreneur (R20-24). Les bouts courts ne se comptent pas
  (R12-52 conseille de les vider) ; la longueur limite est à fixer par Taqinor (avis).

### 1.8 Petites fournitures non comptées — partie de la Fiche
- Appui. Utilisateurs et forums, 17 points : R4-01, 02, 03, 33, 41, 42 ; R10-76 ; R12-39, 40 ; R16-55, 58 ; R18-49, 50, 51 ; R20-24 ; R25-53, 54. Éditeurs, guides et articles, 1 point : R18-54. Points contraires, 1 : R20-28.
- ERP : **pas trouvé** : aucune option « ne pas compter cet article » vue.
- Dans le brouillon : la question n'est posée nulle part.
- Recommandation : sur la Fiche, « Comment suivre cet article ? » : à la pièce, au mètre, **ou non compté**. Un article non compté
  n'a pas de chiffre : jamais « 0 », seulement « il y en a » ou « à racheter », d'un toucher au dépôt (R4-3 : vérifier « en quantité suffisante »).
- Raison : compter vis et colliers prend trop de temps (R4-1, R12-39) et peut coûter plus que cela ne rapporte (R4-33).

### 1.9 Batteries : recharge et dates — partie de la Fiche et d'Aujourd'hui
- Appui. Utilisateurs et forums, 3 points : R24-57, 59, 60. Éditeurs, guides et articles, 8 points : R24-50, 51, 52, 53, 54, 55, 56, 58.
- ERP : **partiel**. Les lots avec date de fin existent (`LotEntrepot`) ; pas de champ trouvé pour la prochaine recharge.
- Dans le brouillon : rien. Une batterie qui dort est montrée comme un panneau.
- Recommandation : un bloc « Au dépôt depuis le… · à recharger avant le… » sur la Fiche, et une ligne dans Aujourd'hui.
- Raison : peu de points d'utilisateurs, mais les fabricants cités sont d'accord : ne pas recharger fait perdre la garantie
  (R24-51, R24-55). Un article cher peut mourir sur l'étagère (R24-59).
- **Aucun délai à écrire dans la maquette** : les points parlent souvent de six mois, mais pour des marques précises. Il faut lire
  le manuel des modèles que Taqinor pose. Les points ne disent rien d'une règle commune.

### 1.10 Matériel commandé pour un chantier précis — partie d'Achats et de Réception
- Appui. Utilisateurs et forums, 6 points : R3-91 ; R15-63, 64 ; R19-30 ; R24-100, 103. Éditeurs, guides et articles, 8 points : R12-83, 87 ; R15-67, 68 ; R20-42, 43 ; R24-101, 102.
- ERP : **partiel**. Le serveur sait réserver au chantier ce qui vient d'arriver (`reserver_stock_recu_pour_chantier`).
  L'écran `/chantiers/materiel` suit déjà ce matériel : I3 (§ 4) demande de ne pas le doubler.
- Dans le brouillon : la commande dit « stock bas » ; elle ne dit jamais « pour la Villa Idrissi ».
- Recommandation : le nom du chantier sur la ligne de commande ; à la réception, « **À mettre de côté pour…** ».
- Raison : suivre les chantiers qui attendent est décrit comme un problème ouvert (R24-100). Pas de nouvel écran : l'autre existe.

### 1.11 Demande de matériel par le technicien — partie de l'accueil du téléphone
- Appui. Utilisateurs et forums, 2 points : R3-13, 14. Éditeurs, guides et articles, 3 points : R14-76 ; R21-89, 93.
- ERP : **existe hors du Stock** (`installations/views/demande_achat.py`, `demandes_terrain`).
- Dans le brouillon : l'accueil du téléphone est celui d'Omar, le magasinier. Le technicien n'a pas le sien.
- Recommandation : un bouton « **Demander** » dans l'accueil du technicien ; la demande tombe dans « Ce qui part ».
- Raison : sinon la demande passe par message, hors de toute commande (R21-89, source tierce).

### 1.12 Équivalents — partie de la Fiche
- Appui. Utilisateurs et forums, 5 points : R24-42, 43, 45, 46, 49. Éditeurs, guides et articles, 3 points : R24-44, 47, 48.
- ERP : **existe** : l'action `compatibilites` sur le produit (I1). Pas dans le brouillon.
- Recommandation : quand le disponible est à zéro, une ligne « Peut remplacer : … ». Seulement des équivalents choisis par une
  personne, jamais calculés : le remplacement dépend du champ (R24-42) et de l'onduleur pour les batteries (R24-49).

### 1.13 Vol, écarts et départ d'un salarié — partie d'Inventaire
- Appui. Utilisateurs et forums, 7 points : R18-12, 14, 15, 17, 18, 19 ; R23-60. Éditeurs, guides et articles, 8 points : R16-22, 23, 24 ; R23-57, 58, 59, 61, 62.
- ERP : **partiel** : comptage et motifs existent ; je n'ai pas vu de comptage lié à une personne.
- Dans le brouillon : une ligne d'historique (« Camionnette Hamza, 7 décembre »), sans moyen de lancer ce comptage.
- Recommandation : dans Inventaire, « **Compter une camionnette** », proposé quand elle change de main (R12-43). Un écart appartient
  à un lieu, jamais à un nom affiché à tous (avis). Pas de classement des techniciens.

### 1.14 Kits par installation — hors périmètre, sauf une ligne
- Appui. Utilisateurs et forums, 7 points : R3-65 ; R24-80, 81, 82, 83, 84, 85. Éditeurs, guides et articles, 6 points : R16-46 ; R17-74, 75 ; R24-86, 87, 88.
- ERP : **existe** (`stock/views/kit.py`, écran `/stock/kits`). Le contrat range les kits sous « Plus ».
- Recommandation : laisser l'éditeur de kits où il est. Ajouter une ligne : « **On peut en monter 4 — il manque les brides** »
  (exemple de forme, pas un chiffre réel).
- Raison : la gêne citée est de ne pas voir si un kit est disponible (R24-80, 81), pas de mal l'éditer.
  Le petit article oublié arrête la pose : 18 brides manquantes, deux équipes renvoyées (R17-75, anecdote d'éditeur).

### 1.15 Échéances de paiement — hors périmètre, garder le lien
- Appui. Utilisateurs et forums, 8 points : R11-28, 29 ; R23-48, 49, 50, 51, 52, 53. Éditeurs, guides et articles, 3 points : R23-54, 55, 56.
- ERP : **existe** : factures et paiements ont leurs écrans ; un échéancier existe au serveur, sans appel trouvé côté stock.
- Dans le brouillon : « Factures à payer cette semaine : 2 » mène à un lien vide (`#factures`).
- Recommandation : relier aux écrans existants ; montrer chèque ou traite et sa date. Pas de nouvel écran dans le Stock.
- Raison : R23 dit que ce sujet « touche les achats plus que le stock ». Le lien vide, lui, est à réparer.

### 1.16 Les autres, en bref
- **Étiquettes** (10 / 0) : le serveur sait en faire (I1) et Réception en parle. Manque : réimprimer une seule étiquette depuis
  la Fiche, et choisir le format. Rien ne dit quelle imprimante possède Taqinor.
- **Livraison directe au chantier** (3 / 0) : le matériel ne passe pas par le dépôt. Où compte-t-on ? À chercher (question 5).
- **Stock en dépôt chez un tiers** (0 / 4, aucun utilisateur) : existe (`/stock/negoce/consignations`), rester sous « Plus ».
- **Panneaux qui perdent de la valeur** (0 / 12, aucun utilisateur) : sujet de distributeur. Le filtre « Sans mouvement depuis 6 mois »
  suffit (avis).
- **Changer plusieurs articles d'un coup** (3 / 3) : à prévoir dans Produits, avec un aperçu avant d'enregistrer.

## 2. Le menu et les rôles

### 2.1 Les cinq vues de l'ordinateur : à garder
- **Aujourd'hui** : bien appuyée. Une liste de choses à faire plutôt qu'un mur de chiffres (R21-1, 11, 45 ; contre les chiffres :
  R21-9, 10, 42, 43, 44). Prudence : changer un accueil connu a fâché des utilisateurs de Shopify (R21-30, 31).
- **Produits, Achats, Mouvements, Inventaire** : cinq entrées sont fixées par K7. Aucun point ne demande un menu plus long ; un
  utilisateur se plaint de « trop de pages » (R18-80).
- Je ne propose donc **aucune sixième entrée**. Les camionnettes vont dans Produits, les réclamations dans Achats.
- **« Mouvements »** : c'est le mot le moins sûr. R8 conseille « entrée, sortie » plutôt que « mouvement » seul. « Entrées et sorties »
  est plus clair, mais plus long : à essayer au dépôt.
- **« Plus »** : lien cassé (RELECTURE-1 n° 6) et contenu jamais dessiné. Il doit recevoir : démarrage et import, kits, étiquettes,
  consignations, casiers, réglages. **Dessiner son contenu est un manque à part entière** : le contrat y range tout le reste.

### 2.2 Les quatre onglets du téléphone : bons pour une personne sur deux
- **Accueil** et **Chercher** : à garder. Le téléphone doit permettre des gestes entiers (R10-77, R4-65).
- **« Mes sorties »** : juste pour un technicien. Pour le magasinier, qui prépare pour les autres, « Mouvements du jour » serait plus
  vrai (avis).
- **Le même onglet ne convient pas aux deux métiers** : l'accueil doit changer selon le rôle. R5-66 et R5-67 décrivent un écran
  réduit à ce que fait l'employé ; R4-67 aime la liste envoyée chaque matin à chaque technicien.

| Rôle | Accueil du téléphone | Déjà dans le brouillon |
|---|---|---|
| Magasinier | Sortir, Recevoir, Rendre, Compter | oui (Omar), sauf l'écran « Rendre » |
| Technicien | mes chantiers du jour, ma camionnette, Demander, Rendre | **non** |
| Commerciale | Chercher : disponible, sinon date d'arrivée | **non** |
| Gérant | ce qui bloque, ce qui attend son accord | **non** au téléphone |

### 2.3 Qui voit quoi
État lu dans I1. **L'ERP n'a pas de rôle « magasinier » ni « responsable achats »** : les rôles de base sont Directeur,
Administrateur, Technicien responsable, Technicien, Commercial responsable, Commercial. Omar n'existe donc pas encore.

| | Gérant | Magasinier (à créer) | Technicien | Commerciale |
|---|---|---|---|---|
| Quantités et dates | oui | oui | oui | oui (mais pas depuis un devis, I2) |
| Prix d'achat, valeur du stock | oui | **à trancher** | non | non, jamais |
| Prix de vente | oui | non (avis) | non | oui |
| Sortir, rendre, transférer | oui | oui | son chantier, sa camionnette | non |
| Recevoir une livraison | oui | oui | non, sauf responsable | non |
| Liste « À commander » | oui | **à ouvrir** : réservée aux administrateurs (I1) | non | non |
| Envoyer une commande | oui | prépare, le gérant envoie (avis) | non (R21-93) | non |
| Compter | oui | oui | sa camionnette | non |
| Valider un écart | oui | petits écarts seulement (avis) | non | non |

- **Compter et valider sont deux gestes** (R20-87, 88, 89, 91 ; R3-17, 18). Le brouillon ne dit pas qui a le droit de valider
  un écart, ni ce qui se passe quand il est gros.
- **Limiter qui commande** : R4-35, R4-36, R18-14, R18-15. Le bouton « Préparer les 2 commandes » ne dit pas qui a le droit.
- **Un droit manquant doit se dire** : un commercial obtenait une liste vide au lieu d'un refus (R21-97). Écrire « Vous n'avez pas
  accès aux prix d'achat », jamais « 0 DH » ni une liste vide.
- **« Valeur au coût moyen 684 500 DH »** sur Aujourd'hui : à masquer selon le rôle (déjà dit :
  RELECTURE-1 n° 4 et 7). Ce qui manque : le dessin de la version sans prix.
- **Une personne nommée** tient le dépôt : R4-8, 9, 53. Le brouillon le suppose, l'ERP ne le permet pas encore.

## 3. Les mots

**Limite.** Aucun point ne vient d'un magasinier marocain. Les points français viennent surtout de Dolibarr et de Sage. Au travail la
darija domine à l'oral et les documents restent surtout en français (R23-63, article). Rien ne prouve qu'une version arabe soit demandée.

### 3.1 Les quatre mots de quantité

| Mot du brouillon | Ce que dit la recherche | Recommandation |
|---|---|---|
| **En stock** | courant ; les couples « en main / prévu » d'Odoo ne sont pas compris (R5-1, 2, 3, 6, 7) | garder ; préciser « au dépôt » ou « partout » (RELECTURE-1 n° 9) |
| **Promis** | je n'ai trouvé **aucun** point d'un utilisateur francophone avec ce mot. Sage dit « réservé » (R15-53) | le plus fragile des quatre : essayer « Réservé » |
| **Disponible** | en français, réel moins réservé (R15-53) ; demandé sur la fiche (R15-25) | garder ; écrire le calcul dessous |
| **En route** | rare en français ; les logiciels disent stock « à terme », « théorique » ou « virtuel » (R15-54, 56 ; R8-34, 52), moins clairs | garder, toujours avec une date |

- « Promis » contre « Réservé » : le brouillon emploie déjà les deux (RELECTURE-1 n° 19). « Promis » a un défaut de plus : une
  promesse peut être faite sans mettre de côté (avis). Mais K7 fixe « Promis » : **changer ce mot, c'est changer le contrat**.
  Compromis (avis) : colonne « Réservé », et sur la Fiche « Promis à : Villa Idrissi, 2 ».
- « En route » est faux quand la commande est un brouillon ou que rien n'est parti. Deux états à séparer : « commandé » et
  « en route » (avis). À rapprocher de K15 : une seule formule partout.

### 3.2 Les autres mots

| Mot du brouillon | Ce que dit la recherche | Recommandation |
|---|---|---|
| Entrée, Sortie, Transfert | mots des utilisateurs (R8-1, 4, 8, 12, 14, 30) | garder |
| Rendre / Retour | « retour » est le mot courant dans les points | bouton « Rendre », liste « Retours » |
| Correction | « correction de stock » se dit (R8-9, 27) | garder |
| Casse, Perte ou vol, Erreur de saisie, Trouvé | séparer perte attendue et vol est conseillé (R20-95) | garder ; « Perte » et « Vol » à part |
| Rebut | aucun point d'utilisateur français cherché ici | essayer « Jeté » ou « Cassé » (avis) |
| Seuil | « seuil de réappro » (R8-48) | « Prévenir à 3 » est plus parlant (avis) |
| Sous le seuil, stock bas | « rupture » est le mot courant pour zéro | garder « rupture » pour zéro seulement |
| Reste à recevoir | « reliquat », « solder » chez Dolibarr et Sage (R19-10, 11, 12, 18) | garder : plus simple que « reliquat » |
| Reçue en partie | « Reçu partiellement » (R19-7) | garder |
| Allée, Emplacement, Place | trois mots pour une chose (RELECTURE-1 n° 18) | un seul : « Place » (avis) |
| Rouleau, touret, chute | mots des points français (R16-1, 6 ; R12-50 à 53 traduits) | utiliser ces trois mots |

- Sur le papier : bon de livraison, bon d'entrée, bon de sortie, fiche de stock (R8-53, guide d'éditeur).

## 4. Les quinze ajouts et les questions ouvertes

### 4.1 Les quinze ajouts, classés par appui
Rang = nombre de points d'utilisateurs et de forums, puis des autres. L'**ordre conseillé** est mon avis : il compte aussi ce que
le contrat exige et ce qu'un oubli coûte.

| Rang | Ajout | Où | Points utilisateurs / autres | Ordre conseillé (avis) |
|---|---|---|---|---|
| 1 | Charger la camionnette, et le choix du lieu | nouvel écran + Produits | 50 / 12 | 3 |
| 2 | Démarrage guidé, import avec aperçu et annulation | nouvel écran, sous « Plus » | 27 / 4 | 6 |
| 3 | Tourets un par un, avec la longueur restante | Fiche, TelSortie | 25 / 7 | 8 |
| 4 | Régler les seuils ; un seul message par jour | Fiche, Produits | 20 / 8 | 4 |
| 5 | Article « non compté » | Fiche | 17 / 1 | 9 |
| 6 | Rendre ce qui revient du chantier | nouvel écran | 16 / 13 | 1 |
| 7 | Un numéro : chantier, pose, garantie | nouvel écran | 14 / 19 | 2 |
| 8 | Réclamations suivies, avec leur âge | Achats, Aujourd'hui | 13 / 16 | 5 |
| 9 | Réimprimer une étiquette, choisir le format | Fiche | 10 / 0 | 15 |
| 10 | Compter une camionnette quand elle change de main | Inventaire | 7 / 8 | 13 |
| 11 | « On peut en monter combien ? » | Fiche | 7 / 6 | 12 |
| 12 | Le chantier sur la ligne de commande ; mettre de côté à l'arrivée | Achats, Réception | 6 / 8 | 7 |
| 13 | « Peut remplacer » | Fiche | 5 / 3 | 14 |
| 14 | Batteries : à recharger avant le | Fiche, Aujourd'hui | 3 / 8 | 10 |
| 15 | Accueil du technicien, avec « Demander » | TelAccueil | 2 / 3 | 11 |

Juste derrière, sans rang : séparer compter et valider (6 / 4), changer plusieurs articles d'un coup (3 / 3), le bon de transfert
imprimable (4 / 1), et le contenu de « Plus » (aucun point, mais nécessaire).

**Si l'on n'en garde que cinq** (avis) : Rendre, Un numéro, Charger la camionnette, réglage des seuils, Réclamations. Les trois premiers
sont déjà exigés par le contrat.

### 4.2 Questions à chercher au tour suivant
1. « retour chantier matériel non utilisé électricien logiciel stock avis » — en français : presque tous nos points sont anglais.
2. « solar installer warehouse leftover materials return process reddit » — un vrai dépôt solaire, pas un éditeur.
3. « Dyness battery storage recharge interval manual warranty », puis la même requête pour chaque marque que Taqinor pose.
4. « inverter warranty start date commissioning or shipment Huawei Deye Solis » — pour savoir quelle date afficher.
5. « livraison directe chantier fournisseur stock Dolibarr Sage réception sans passer par le dépôt ».
6. « stock réservé promis engagé commande client vocabulaire magasinier » — pour trancher « Promis » ou « Réservé ».
7. « gestion de stock câble touret longueur restante logiciel électricien » — en français, côté installateur.
8. « magasinier dépôt matériel électrique Maroc bon de sortie » — aucun utilisateur marocain à ce jour.
9. « inventory app onboarding first stock count small contractor gave up » — pourquoi on abandonne la première semaine.
10. « field technician van stock vs job staging solar crew » — charger la camionnette ou préparer par chantier ?

**Ce qu'aucune recherche ne dira.** Une demi-journée au dépôt répond aux questions 6, 8 et 10 (`SYNTHESE.md` le demande déjà).
Trois choses à demander : que dites-vous quand un article est gardé pour un client ? les camionnettes gardent-elles du stock le
soir ? où vont les restes de câble ?

## 5. Ce que je n'ai pas couvert
- De R1 à R17, seuls R4, R12 et R16 ont été lus en entier ; pour les autres, « Ce qui ressort » et des recherches de mots. De
  R18 à R25 : R18, R24 et R25 en entier. Un point utile a pu m'échapper.
- Aucun écran de l'ERP n'a été ouvert ni exécuté ; « partiel » et « existe » viennent d'I1, d'I2 et de recherches dans le code.
- Je n'ai ouvert aucune source d'origine : tous les points restent des résumés.
- Le tri entre utilisateurs et autres est discutable quand l'auteur n'est pas précisé (beaucoup de lignes de R4).
