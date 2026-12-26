# Amélioration 2 : Achats, Reception, TelReception, Demarrage

Cahier pour le dessinateur (version 2 de `../maquettes/BRIEF-ECRANS.md`). Écrit le 26/12/2026.

**Lire d'abord ceci.**
- Tous les noms, dates et nombres sont des **exemples**. Ceux qui viennent de `../maquettes/BRIEF-MAQUETTES.md` ne changent pas.
  J'ai ajouté des exemples marqués **(ajouté)** : ils ne doivent apparaître nulle part ailleurs avec une autre valeur.
- Les codes « R19-55 » renvoient à des résumés de recherche, pas à des citations vérifiées. « Avis » = mon avis.
- Serveur : « code lu » = lu dans le code le 26/12/2026, jamais exécuté. « selon A1 » ou « selon I1 / I3 » = repris d'un autre dossier.
- Aucun écran n'a été dessiné ni mesuré : les hauteurs ci-dessous sont des additions, à vérifier à la capture.
- Bureau : zone utile 1304 × 796 (gauche 120, haut 88). Téléphone : 390 de large, 780 utiles au-dessus des onglets.
- Tailles de texte. Bureau, cinq : 24 (grands nombres), 20 (titres), 15 (noms, boutons), 13 (texte), 12 (petites notes).
  Téléphone, quatre : 20, 18, 15, 13.
- Noms courts, identiques sur mes quatre écrans : Panneau Jinko 710 Wc, Onduleur Deye 12 kW, Onduleur Huawei 6 kW,
  Batterie Dyness 5,12 kWh, Câble 6 mm² noir, Coffret AC 63 A, Crochet pour tuile, Pompe OSP 7,5 CV, Variateur VEICHI 5,5 kW.

---

## Achats (bureau, pour le gérant et toute personne qui a le droit de commander)

**But.** Commander ce qui manque sans refaire les calculs, et savoir où en est chaque commande partie.
**Question :** « Que dois-je commander aujourd'hui, et qu'est-ce qui n'est pas encore arrivé ? »

### Contenu, zone par zone
`[[bandeau:Achats|2 commandes à préparer · 3 en route|Nouvelle commande]]` et `[[rail:Achats]]`.
Deux colonnes : gauche 720, espace 16, droite 568 (720 + 16 + 568 = 1304).

**Colonne gauche, « À commander »** (28 de titre + 12 + 372 + 12 + 372 = 796)
- Titre 20 « À commander » ; à droite, 13 : « 4 articles, 2 fournisseurs ».
- Deux cartes blanches de 372 de haut, marge intérieure 16 en haut et en bas, 24 sur les côtés (672 utiles).
  Dans chaque carte : en-tête 44, titres de colonnes 20, deux lignes de 84, total 40, espace 10, boutons 52.
  Compte : 16 + 44 + 20 + 168 + 40 + 10 + 52 + 16 = 366, il reste 6.
- Colonnes d'une ligne : dessin 44, espace 10, article 186, quatre nombres de 54 chacun (216), espace 8, quantité 156
  (moins 44, champ 68, plus 44), espace 8, bouton « points » 44. Total 672.
- Titres des colonnes, 12, légende : « Article », « Disponible », « Seuil », « Promis », « En route », « À commander ».
  Les nombres sont alignés à droite, chiffres de même largeur. Le bouton − et le bouton + ont un contour visible.

*Carte 1 : Électro Casa* (en premier, car il en manque déjà)
- En-tête : « Électro Casa » (15, gras) ; dessous, 13 : « livre en 2 jours · 10 livraisons sur 10 à l'heure ».
- Ligne `[[v:coffret:44]]` « Coffret AC 63 A ». Dessous, brique, avec `[[i:alerte:14]]` : « il en manque 2 » ; puis 12 :
  « Riad Fassi, Boulangerie Nour ». Nombres : **0** · 4 · 2 · 0. Quantité **10**. Dessous, 12 : « 10 × 620 = 6 200 DH ».
- Ligne `[[v:cable:44]]` « Câble 6 mm² noir ». Dessous, 12, sur deux lignes : « il manque 440 m, vendu par rouleau de 500 m ».
  Nombres : **160** · 300 · 480 · 0, avec « m » en gris. Quantité **500** m. Dessous : « 500 × 8,50 = 4 250 DH ».
- Total : « Total » à gauche ; à droite « 10 450 DH » (24) ; juste à côté, 12 : « visible par vous seulement ».
- Boutons : **doré**, 460 de large, 52 de haut : « Relire et envoyer : 10 coffrets, 500 m de câble ». À côté, papier avec contour,
  202 de large : « Garder en brouillon ». C'est le SEUL bouton doré de l'écran.

*Carte 2 : Atlas Solaire*
- En-tête : « Atlas Solaire » ; « livre en 5 jours · 9 livraisons sur 10 à l'heure ».
- Ligne `[[v:onduleur:44]]` « Onduleur Huawei 6 kW ». Dessous, 12 : « sous le seuil ». Nombres : **1** · 3 · 4 · 0.
  Quantité **5**. « 5 × 7 850 = 39 250 DH ».
- Ligne `[[v:batterie:44]]` « Batterie Dyness 5,12 kWh ». « sous le seuil ». Nombres : **2** · 4 · 6 · 0. Quantité **6**.
  « 6 × 9 900 = 59 400 DH ».
- Total « 98 650 DH », « visible par vous seulement ».
- Boutons : « Relire et envoyer » en papier avec contour bleu nuit (pas doré) ; « Garder en brouillon ».

Le bouton « points » de chaque ligne ouvre : « Pas cette fois », « Choisir un autre fournisseur », « Changer le seuil »,
« Ne plus proposer cet article ». Le menu est fermé sur la planche.

Calcul de contrôle (il explique les quantités ; ne pas l'écrire à l'écran) : deux fois le seuil, moins le disponible, moins l'en route.
Coffret 8 − (−2) = 10 ; câble 600 − 160 = 440, arrondi à 500 ; Huawei 6 − 1 = 5 ; batterie 8 − 2 = 6. Le coffret affiche 0 en
« Disponible » et le manque en mots : 0 en stock, 2 promis.

**Colonne droite, « En route »** (28 + 12 + trois cartes de 146 + deux espaces de 10 = 498 ; espace 16 ; bas 282 ; total 796)
- Titre 20 « En route » ; à droite, 13 : « 3 commandes envoyées ». Rangées par urgence. Chaque carte, de haut en bas : nom et état 24,
  contenu 18, preuve d'envoi 18, boutons 44, avec marges et espaces 42 (14 + 4 + 4 + 6 + 14) = 146.
- **1. Pompes du Sud** · CF-0028. État à droite, brique, `[[i:alerte:14]]` « En retard de 4 jours ».
  « 1 pompe OSP 7,5 CV · prévue jeudi 24 décembre ».
  « Envoyée mardi 8 par courriel, par Reda · confirmée » (ajouté) ; à la suite « pas encore relancée ».
  Boutons : « Relancer » (bleu nuit), « Recevoir » (papier).
- **2. Atlas Solaire** · CF-0031. État vert, `[[i:camion:14]]` « Attendue aujourd'hui ».
  « 72 panneaux Jinko, 2 onduleurs Deye ». « Envoyée lundi 21 par courriel, par Reda · confirmée » (ajouté).
  Bouton : « Recevoir » (bleu nuit).
- **3. Métal Toiture** · CF-0033. État gris foncé, `[[i:horloge:14]]` « Envoyée ». « 200 crochets pour tuile · prévue mercredi 30 ».
  « Envoyée mardi 22 par WhatsApp, par Reda · le fournisseur n'a pas encore confirmé » (ajouté).
  Boutons : « Il a confirmé, pour le… » (papier, contour), « Recevoir » (papier).
- La frise à quatre mots disparaît. Un petit trait de quatre points reste à gauche de l'état, sans mots.

**Bas de la colonne droite** : deux cartes de 276 × 222, espace 16 (276 + 16 + 276 = 568), espace 12, bande de 48 (222 + 12 + 48 = 282).
- *Réclamations* (ajouté en entier). Titre 15 « Réclamations · 1 ouverte ». « Pompes du Sud ». « 1 variateur VEICHI refusé à la livraison du
  8 décembre, 2 photos ». Puis « On attend un avoir depuis 20 jours ». « Relancée lundi 21 par WhatsApp ». Bouton papier « Relancer ».
  L'article est reparti avec le camion : il ne change ni « En stock » (3) ni « En route » (0) du variateur.
- *Factures à payer*. Titre 15. « 48 300 DH » (24). « 2 factures cette semaine ». « La plus proche : mardi 29 » (ajouté).
  12 : « visible par vous seulement ». Bouton papier « Voir les factures ».
- Bande : trois boutons papier de 44 : « Brouillons : aucun », « Fournisseurs : 4 », « Commandes reçues ».

**L'écran d'après « Relire et envoyer »** (panneau à droite, 568 de large, à dessiner plus tard ; textes déjà fixés)
- « Commande pour Électro Casa », les deux lignes, le total, « Livrer à : dépôt de Casablanca · Changer » (un chantier est possible),
  « Envoyer par : Courriel · WhatsApp » (un seul choisi, celui réglé pour ce fournisseur), l'aperçu du bon.
- Doré : « Envoyer par courriel ». Ensuite, la carte passe dans « En route » : « Envoyée lundi 28 à 08:52 par courriel, par Reda ».
- Par WhatsApp : « WhatsApp est ouvert avec le message prêt. L'avez-vous envoyé ? », boutons « Oui, envoyée » et « Pas partie ».

### État à montrer dans la planche
Le matin ordinaire décrit ci-dessus : un manque, un retard, une livraison du jour, une commande non confirmée.

### États à dessiner plus tard
- Le panneau « Relire et envoyer », puis la carte « Envoyée ».
- « Pas partie » : brique, « Pas partie : le courriel a été refusé · Réessayer ». La commande reste dans « Brouillons ».
- Rien à commander : « Rien à commander. Prochaine livraison : aujourd'hui, Atlas Solaire. »
- Avant la fin du premier comptage : « 12 articles comptés sur 64. Les propositions viendront après. » et « Reprendre le démarrage ».
- Article sans fournisseur : carte « Sans fournisseur », bouton « Choisir ». Article sans prix : « prix à demander », pas de 0 DH.
- Fournisseur sans courriel ni téléphone : dit sur la carte, avant le geste.
- Quantité mise à 0 : ligne grisée, sortie du total ; toutes à 0 : bouton éteint.
- Commande qui demande un accord : le bouton devient « Demander l'accord ».
- Une autre personne l'a déjà créée : « Déjà envoyée par Reda à 08:41 ».
- Sans le droit de voir les prix : ni prix, ni total, ni carte des factures.
- « Reçue en partie » : « 2 panneaux et 1 onduleur encore attendus », et « Ne plus attendre le reste » dans le menu.
- Réception commencée et pas validée : « Commencée par Omar, 1 article sur 2 · Reprendre », sur la carte de la commande.
- Trop peu de livraisons : « 2 livraisons, trop peu pour juger ». Aucune réclamation : « Aucune réclamation ouverte ».
- Fournisseur qui a un montant minimum : « il manque … DH pour atteindre son minimum ».

### Pourquoi
- Proposer par fournisseur et laisser corriger : R11-16, R11-83, R11-2, R19-89.
- Quatre nombres alignés au lieu d'une phrase : R11-58, R11-102, R22-031, R22-032 ; règle 11.
- « Relire et envoyer », un seul canal, preuve d'envoi : R19-55 à R19-58, R19-68. Aucun canal préféré trouvé pour le Maroc (R28, question 2) :
  il se règle par fournisseur.
- « En route » ne compte que ce qui est envoyé, brouillons à part : règle 1, R28-37, R28-38.
- « Pas cette fois » : R19-92, R21-56, R21-62. Arrondi écrit : R19-86 à R19-90.
- Relancer et « Il a confirmé » : R19-39, R19-49. Écran resserré : R28-43 (un seul avis).
- Réclamations : R16-37, R16-38, R19-31 à R19-34. Rien trouvé sur l'âge à partir duquel relancer : on montre les jours, sans alerte.
- Noms des chantiers sous la ligne : R24-100. Ponctualité dans la carte et non dans une colonne : R19-42, R19-47 ; place : avis.

### Ce que cela demande au serveur
- Proposition par fournisseur : **partiel**. Elle existe, réservée à l'administrateur, et choisit le prix le plus bas (selon A1 et I1).
- « En route » sans les brouillons : **à construire**. Aujourd'hui les brouillons sont comptés (code lu : `stock/selectors.py::quantite_en_commande_produit`).
- Envoi par courriel : **existe**. Date, canal et personne écrits sur la commande : **à construire** (tâche ACHT1960, selon A1).
- WhatsApp : **partiel**. Le serveur prépare le message et marque la commande « envoyée » AVANT que la personne appuie sur Envoyer
  (code lu : `bon_commande_fournisseur.py::whatsapp`). La question « L'avez-vous envoyé ? » est **à construire**.
- Date confirmée par le fournisseur : **existe** (code lu : `date_confirmee_fournisseur`).
- Nombre de relances : **existe** ; date et canal de la dernière relance : **à construire** (code lu : `nb_relances` seulement).
- Livrer à un autre dépôt ou directement au chantier : **existe** (code lu : `emplacement_destination`, `chantier_livraison`).
- Noms des chantiers sous une ligne : **partiel** ; les promesses existent (selon I1), la liste est à servir avec la proposition.
- Arrondi au conditionnement : **partiel**. « Pas cette fois », « Ne plus proposer », minimum du fournisseur, « Ne plus attendre le reste » : **à construire**.
- Réclamation avec ce qu'on attend, jours et photos : **à construire** ; les retours et avoirs existent (selon A1).
- État « Reçue en partie » : **à construire** ; il n'y a que brouillon, envoyé, reçu, annulé (code lu), les quantités reçues par ligne suffisent à le calculer.

### Gestes
| Parcours | Aujourd'hui (I2) | Ici |
|---|---|---|
| Commander chez un fournisseur | 3 à 4 par article, sans envoi réel | 3 depuis le menu (Achats, Relire et envoyer, Envoyer) ; 2 depuis « Aujourd'hui » s'il offre « Relire et envoyer » |
| Relancer un retard | non compté | 2, plus l'envoi |
| Recevoir une commande non prévue ce jour | 6 | 4 (Achats, Recevoir, Tout est arrivé, Valider) |

La cible du contrat (2 au plus par fournisseur) n'est donc tenue qu'à partir de « Aujourd'hui ».

### Changements proposés par l'amélioration 1
| Changement | Sort | Raison ou forme |
|---|---|---|
| A1 Recevoir sur toute commande envoyée | repris | bleu nuit pour celle du jour |
| A2 preuve d'envoi, « Pas partie » | repris | « Pas partie » : plus tard |
| A3 à confirmer ou en retard, « Il a confirmé » | repris | |
| A4 dernière relance | repris | commandes et réclamations |
| A5 « Pas cette fois », « Ne plus proposer » | repris | menu « points » de la ligne |
| A6 arrondi expliqué | repris | texte de la règle 11 |
| A7 minimum du fournisseur | repris autrement | plus tard : aucun minimum dans les données |
| A8 autre fournisseur | repris | même menu |
| A9 dernier prix payé | repris autrement | seulement quand il change, dans « Relire » : la carte est pleine |
| A10 brouillons à part | repris | bande du bas |
| A11 « Reçue en partie » | repris | plus tard : aucune ce matin-là |
| A12 « Ne plus attendre le reste » | repris | plus tard, menu de la carte |
| A13 échéance des factures | repris | |
| A14 rappel avant la date | repris autrement | « Relancer » reste possible avant la date ; rien n'est proposé seul (avis : trop d'alertes) |
| « Créer et envoyer » promet trop | repris | « Relire et envoyer » |
| Délai écrit deux fois, colonne Fournisseurs | repris | colonne retirée, page gardée |
| « 4 sur 10 » avec trop peu de livraisons | repris | plus tard |
| Mention près des prix (relecture 4) | repris | aux deux totaux et aux factures |
| Proposition réservée à l'administrateur | repris | besoin serveur : ouvrir au droit de commander |
| « Préparer la commande » | repris | même mot sur les deux cartes |
| Explications en colonnes | repris | |
| Frise : état présent et prochain | repris autrement | quatre points sans mots, l'état est écrit |
| Barres de couleur des fournisseurs | écarté | la colonne n'existe plus |
| Aperçu du bon | repris | dans « Relire et envoyer » |
| Coffret « commandé aujourd'hui » (relecture 5) | repris | reste « à commander » |
| « Plus » sans page (relecture 6) | repris | planche `Plus`, faite ailleurs |
| Cas limites 1.4 (zéro, sans fournisseur, sans courriel, accord, deux personnes, rien à commander) | repris | plus tard |
| Annuler un envoi : retenir le départ quelques secondes | écarté | « Relire » joue ce rôle ; un départ retenu ferait douter de l'envoi (avis) |
| Partie « Réclamations » (manques 1.5) | repris | carte |
| Seuils : prévenir à, commander par, ne plus prévenir (manques 1.6) | repris autrement | « Changer le seuil » ouvre la Fiche ; plusieurs à la fois : Produits |
| Nom du chantier sur la ligne (manques 1.10) | repris | sans refaire `/chantiers/materiel` |
| Livraison directe au chantier (manques 1.16) | repris | « Livrer à », dans « Relire » |

---

## Reception (bureau, pour le magasinier Omar et le gérant)

**But.** Écrire ce qui est vraiment arrivé, et décider tout de suite du sort des abîmés.
**Question :** « Qu'est-ce qui est arrivé, qu'est-ce qui manque encore, et que nous doit le fournisseur ? »

### Contenu, zone par zone
`[[bandeau:Recevoir la livraison|Commande CF-0031 · Atlas Solaire · commencée par Omar au téléphone à 08:52|]]` et `[[rail:Achats]]`.
Colonnes : 904 + 16 + 384 = 1304. L'heure 08:52 est ajoutée ; elle est la même au téléphone.

**Bande du haut, à gauche** (904 × 72, blanche, marges 14 et 16)
- « Achats » avec `[[i:gauche:18]]`, 110 × 44, papier : le retour.
- Champ 300 × 44, avec ce texte gris dans le champ : « Numéro du bon de livraison (facultatif) ».
- `[[i:photo:18]]` « Photo du bon », 160 × 44, papier avec contour.
- À droite, 13 : « Brouillon gardé à 08:54 » (ajouté).

**Carte « Ce qui est arrivé »** (904 × 708, marges 20 et 24, 856 utiles)
- Titre 20 « Ce qui est arrivé ». À droite, bouton 44, fond blanc, contour bleu nuit : `[[i:coche:18]]` « Tout est arrivé comme commandé ».
  Sous le titre, 13 : « Comptez, puis écrivez ce que vous avez compté. » (la phrase « Sinon, corrigez… » disparaît)
- Colonnes : Article 268, Commandé 80, Déjà reçu 80, En bon état 156, Abîmé 156, Reste 76, cinq espaces de 8
  (268 + 80 + 80 + 156 + 156 + 76 + 40 = 856). Titres de colonnes, 12 : « Article », « Commandé », « Déjà reçu », « En bon état », « Abîmé », « Reste à recevoir ».
- **Ligne 1, 88** : `[[v:panneau:52]]` « Panneau Jinko 710 Wc », « PAN-JK-710 ». Commandé **72** en gris. Déjà reçu **0**. En bon état **70**.
  Abîmé **2** (brique, avec le mot dans le titre de colonne et `[[i:alerte:14]]`). Reste **2**.
  Dessous, 13, vert foncé avec `[[i:coche:14]]` : « 70 en bon état + 2 à remplacer = 72 commandés ».
- **Bloc « Que fait-on des 2 abîmés ? », 236**, fond brique très pâle, marge 16, coins 16 :
  titre 15 (22) ; trois rangées de 44, espacées de 8, chacune avec un libellé de 120 à gauche ; une phrase (20).
  Compte : 16 + 22 + 10 + 44 + 8 + 44 + 8 + 44 + 10 + 20 + 10 = 236.
  - « Où sont-ils ? » : « Repartis avec le camion », **« Gardés à part au dépôt »** (choisi : fond bleu nuit, coche).
  - « On attend » : **« Un remplacement »** (choisi), « Un avoir », « Un remboursement », « À décider ».
  - « Preuves » : deux vignettes de panneau fendu 44 × 44 ; « Ajouter une photo » ; deux champs de 200 : « JK-EXEMPLE-01 » (ajouté) et
    « Numéro du 2e panneau », vide, texte gris.
  - Phrase 13, avec `[[i:crayon:14]]` : « Avant de signer, écrivez le dégât sur le bon du livreur. »
- **Ligne 2, 88** : `[[v:onduleur:52]]` « Onduleur Deye 12 kW », « OND-DY-12K ». Commandé **2** en gris, Déjà reçu **0**, En bon état **1**,
  Abîmé **0** (neutre), Reste **1**. Dessous : « 1 en bon état + 1 encore attendu = 2 commandés ».
- **Bande 56**, papier : `[[i:etiquette:18]]` « Numéro de l'onduleur reçu : **DY12K-2612-0087** » et le bouton « Changer ».
- Sous le tableau, lien-bouton de 44 : `[[i:plus:16]]` « Autre chose est arrivé ».
- Compte : 20 + 44 + 20 + 12 + 20 + 8 + 88 + 236 + 12 + 88 + 56 + 12 + 44 + 20 = 680 ; il reste 28 à répartir.
- Les champs s'ouvrent **vides**. Les nombres ci-dessus ont été tapés par Omar.

**À droite, « Ce que cela change »** (384 × 578, marge 20)
- Titre 20 « Ce que cela change ». 12 : « Rien n'entre en stock avant de valider. »
- Bloc panneaux (184) : dessin 40 et nom ; trois lignes de 36, ancien nombre pâle, flèche, nouveau nombre 24 :
  « En stock 148 → 218 », « Disponible 52 → 122 », « En route 72 → 2 ». Dessous, 13 : « 206 au dépôt, allée A1 · 12 camionnette Hamza ».
- Bloc onduleur (184) : « En stock 3 → 4 », « Disponible 2 → 3 », « En route 2 → 1 ». Dessous : « 4 au dépôt, allée B ».
- Encadré 72 : « 2 panneaux à réclamer à Atlas Solaire. Ils sont à part : ni en stock, ni disponibles. Aucun message ne part tout seul. »
- Ligne 36 : `[[i:imprimer:16]]` « 1 étiquette à imprimer : l'onduleur ».
- Compte : 20 + 26 + 12 + 184 + 184 + 12 + 72 + 12 + 36 + 20 = 578.

**À droite en bas, valider** (384 × 202, marge 20)
- 13, deux lignes (40) : « La commande restera reçue en partie : 2 panneaux et 1 onduleur encore attendus. »
- **Doré**, 56, pleine largeur : « Valider : 70 panneaux, 1 onduleur ». Seul bouton doré.
- Papier, 44 : « Garder en brouillon ». Compte : 20 + 40 + 12 + 56 + 10 + 44 + 20 = 202. Et 578 + 16 + 202 = 796.

**Contrôle des nombres.** 148 + 70 = 218 ; 136 + 70 = 206 ; 206 + 12 = 218 ; 218 − 96 = 122 ; 4 − 1 = 3.
**Règle du reste.** Remplacement : les 2 restent à recevoir et en route. Avoir ou remboursement : reste 0. À décider : le reste écrit
« 2 à décider » et ils ne comptent pas dans « En route ».

### État à montrer dans la planche
Deux abîmés, un onduleur manquant, tout est rempli, prêt à valider.

### États à dessiner plus tard
- À l'ouverture : champs vides, attendu en gris, bouton doré éteint avec « Écrivez ce qui est arrivé ».
- « Tout est arrivé comme commandé » alors que des nombres sont déjà écrits : « Remplacer vos nombres par ceux de la commande ? »
- Livraison conforme : « Valider : 72 panneaux, 2 onduleurs ».
- Après validation : « Reçu : 70 panneaux, 1 onduleur. Enregistré · Annuler » ; l'annulation écrit un mouvement inverse, visible et lié.
- Trop reçu : « 8 en trop : garder ou rendre ? », sous la ligne.
- « Autre chose est arrivé » : chercher l'article, écrire la quantité, garder ou rendre.
- Numéro manquant : « 1 numéro manquant, à compléter plus tard ». Numéro déjà en stock : dit à côté du champ.
- Deuxième livraison : « Déjà reçu 1 », reste calculé avec.
- Déjà validée par quelqu'un : « Omar l'a déjà validée à 08:58 », avec ses nombres.
- Commande liée à un chantier : « À mettre de côté pour Villa Idrissi ». Livraison directe : « Livré au chantier, n'entre pas au dépôt ».
- Dégât découvert plus tard : « Signaler un abîmé » depuis la commande reçue.
- Article vendu en rouleaux : « 5 rouleaux de 100 m = 500 m ». Référence du fournisseur sous la nôtre.
- Prix différent sur le papier : « Signaler un prix différent », seulement avec le droit de voir les prix.
- Tout à 0 : bouton éteint. Plus de cinq articles : le tableau défile, la colonne de droite ne bouge pas.

### Pourquoi
- Attendu en gris, champs vides, « Tout est arrivé » : règle 7 ; la recherche est partagée entre préremplir et compter à l'aveugle (R28, question 1).
- Bloc des abîmés et choix de l'issue : R19-31 à R19-37, R28-21 à R28-28 ; aucune issue n'est cochée d'avance.
- Photo et numéro pour les abîmés seulement : R28-22, R28-29 à R28-36 ; pas 70 lectures pour 70 panneaux.
- Réserve sur le bon, sans délai chiffré : R19-20, R24-62 ; le délai légal marocain n'a pas été vérifié (R28, question 3).
- « Déjà reçu » : R7-3, R6-73. Trop reçu : R19-08. Autre article : R19-28.
- Bon de livraison facultatif, jamais bloquant : R19-84, R28-51, R28-56.
- Annuler dans le message de succès : R25-80, R25-81. Étiquettes d'après ce qui est reçu : R7-15.
- Le nom « bon d'entrée » existe dans les offres d'emploi marocaines (R31-49 à R31-53). Je garde « Recevoir la livraison », plus clair (avis).

### Ce que cela demande au serveur
- Recevoir en partie, brouillon, annuler, quantité déjà reçue : **existe** (code lu : `ReceptionFournisseur`, `quantite_recue`, `annuler`).
- Abîmé, où il est, ce qu'on attend, photos : **à construire**. `LigneReceptionFournisseur` n'a aucun de ces champs (code lu).
- Trop reçu : **à construire**. Le serveur garde le plus petit des deux nombres sans rien dire (code lu : `confirm_reception_fournisseur`).
- Reste ramené à 0 après avoir ou remboursement : **à construire** (même besoin que « Ne plus attendre le reste »).
- Autre article que ceux commandés : **à construire** (la ligne exige une ligne de commande, code lu).
- Numéro et photo du bon : **à construire** ; seule une note libre existe (code lu).
- Numéros de série : **existe** ; un numéro déjà en stock est refusé (code lu).
- Entrée dans un lieu, livraison directe au chantier : **existe** (code lu). Mise de côté pour le chantier d'origine : **existe** (`reserver_stock_recu_pour_chantier`, corps non lu).
- Brouillon commencé au téléphone et repris au bureau, avec le nom : **à construire** ; le brouillon existe, sa reprise n'a pas été vérifiée.
- Garder l'abîmé à part sans passer par un retour : **à construire** ; un retour fournisseur retire du stock (code lu : `RetourFournisseur`).

### Gestes
| Parcours | Aujourd'hui (I2) | Ici |
|---|---|---|
| Livraison conforme | 6 | 3 depuis « Aujourd'hui » (Recevoir, Tout est arrivé, Valider), 4 depuis le menu |
| Deux abîmés | impossible à dire | en plus : 2 appuis « Abîmé », 2 choix, les photos |

**À trancher par Reda.** Le contrat vise 2 gestes au plus. La règle 7 (rien de prérempli) en impose 3. Pour descendre à 2 : quand rien n'est encore
écrit, le bouton doré pourrait dire « Tout est arrivé : valider 72 panneaux, 2 onduleurs ». Je ne l'ai pas mis dans la planche.

### Changements proposés par l'amélioration 1
| Changement | Sort | Raison ou forme |
|---|---|---|
| Quantités déjà remplies à l'ouverture (changement 1) | écarté | la règle 7 dit que rien n'est prérempli |
| « Abîmé + 1 » baisse « En bon état », le nombre ouvre le clavier, bouton qui dit tout | repris | |
| B1 « Déjà reçu » | repris | colonne |
| B2 trop reçu, B3 autre chose | repris | bouton visible ; message plus tard |
| B4 bon de livraison | repris | bande du haut |
| B5 issue, B6 refusé ou gardé, B7 réserve | repris | un seul bloc |
| B8 chantiers débloqués | repris autrement | plus tard : CF-0031 ne porte aucun chantier |
| B9 Annuler | repris | plus tard, écran d'après |
| B10 prix différent | repris autrement | plus tard, avec le droit ; la ligne « prix inchangé » disparaît |
| B11 brouillon visible | repris | ici et sur la carte d'Achats |
| B12 disponible du Deye | repris | 2 → 3 |
| Supprimer « Le compte » (et relecture 8) | repris | une phrase par ligne |
| Reste selon le choix | repris | |
| « à réclamer » et non « partent » | repris | |
| 71 étiquettes | repris | 1, l'onduleur |
| « Tout est arrivé » n'efface pas sans demander | repris | plus tard |
| Retour et « Garder en brouillon » | repris | |
| « Sinon, corrigez… » (relecture 10) | repris | phrase remplacée |
| Zéro neutre (relecture 17), noms courts (relecture 11) | repris | |
| Trois zones au lieu de sept | repris autrement | quatre, avec la bande du bon |
| Bouton « Tout est arrivé » qui semble éteint | repris | contour bleu nuit |
| Série sur sa propre bande | repris | |
| Cas limites 2.4 | repris | plus tard |
| Correction après validation | repris | seul chemin : Annuler et refaire |

---

## TelReception (téléphone, pour le magasinier Omar, au pied du camion)

**But.** Compter et signaler la casse avant que le camion parte.
**Question :** « Est-ce que tout est là, et est-ce en bon état ? »

### Contenu, zone par zone
Largeur utile 358 (marges 16). Aucun prix. `[[onglets:Accueil]]`. Les positions sont comptées depuis le haut.
- **10 à 58** : bouton retour, carré blanc de 48, `[[i:gauche:22]]` ; titre 20 « Livraison Atlas Solaire » ; dessous 13 « Commande CF-0031 · 2 articles ».
- **62 à 80** : 13, vert avec `[[i:coche:14]]` « Tout est envoyé » ; puis, gris, « · chiffres de 08:52 ».
- **88 à 136** : deux boutons de 48, contour bleu nuit, texte 13 sur deux lignes : `[[i:photo:20]]` « Photo du bon (facultatif) » (132) et
  `[[i:coche:20]]` « Tout est arrivé comme commandé » (218), espace 8.
- **144 à 576, carte panneaux** (432, marge 12 en haut et en bas, 14 sur les côtés, 330 utiles)
  - 44 : `[[v:panneau:44]]` « Panneau Jinko 710 Wc » (15) ; dessous 13, gris : « commandé 72 ».
  - 66 : deux groupes de 160 côte à côte, espace 10. Libellé 13 (18), puis − 48, nombre 64, + 48.
    « En bon état » **70** ; « Abîmé » **2** (brique, `[[i:alerte:14]]` devant le mot). Nombres 18, soulignés d'un trait : ils se touchent.
  - 18 : « 70 en bon état + 2 abîmés = 72 comptés ».
  - 256 : bloc brique très pâle « Que fait-on des 2 abîmés ? » (15) ; marge 12.
    - 48 : « Repartis avec le camion » | **« Gardés à part »** (choisi, bleu nuit, coche).
    - 48 : deux vignettes de 48, puis `[[i:photo:20]]` « Photo » et `[[i:scan:20]]` « Numéro : 1 sur 2 ».
    - 48 : « On attend : à décider » avec, à droite, « Choisir ».
    - 36 : « Avant de signer, écrivez le dégât sur le bon du livreur. »
    - Compte : 12 + 20 + 8 + 48 + 8 + 48 + 8 + 48 + 8 + 36 + 12 = 256.
  - Compte de la carte : 12 + 44 + 8 + 66 + 6 + 18 + 10 + 256 + 12 = 432.
- **584 à 656, carte onduleur, repliée** (72) : `[[v:onduleur:48]]` « Onduleur Deye 12 kW » ; 13 : « 1 reçu, 1 encore attendu · DY12K-2612-0087 » ;
  `[[i:bas:20]]` pour ouvrir. Si la ligne dépasse, passer le numéro sur une troisième ligne de 13.
- **656 à 704** : bouton sans fond, 48 : `[[i:plus:18]]` « Autre chose est arrivé ».
- **712 à 768** : **doré**, 56, pleine largeur : « Valider : 70 panneaux, 1 onduleur ». Seul bouton doré, toujours collé en bas.

Même livraison qu'au bureau : ici Omar laisse « à décider » ; le bureau montre la suite, quand le remplacement est choisi.
Tant qu'il n'y a pas d'abîmé, la carte ne montre qu'« En bon état » et le bouton « Signaler un abîmé ».

### État à montrer dans la planche
Deux panneaux abîmés signalés, un onduleur manquant, tout est envoyé.

### États à dessiner plus tard
- La liste des livraisons attendues : Atlas Solaire aujourd'hui, Pompes du Sud en retard de 4 jours, Métal Toiture mercredi 30 ; puis « Pas dans la liste ? ».
- À l'ouverture : nombres vides, attendu en gris, bouton éteint.
- Carte onduleur ouverte : « En bon état 1 », numéro, « Changer » ; « Écrire le numéro à la main » si la lecture échoue.
- Après validation : grande coche, « Reçu : 70 panneaux, 1 onduleur », « À ranger : allée A1 · allée B », « Annuler ».
- « Sans réseau : gardé sur le téléphone » et « 2 à envoyer ».
- Conflit : « Le bureau a déjà validé cette livraison. Vous : 70. Bureau : 72. » ; rien ne s'ajoute, on choisit.
- Trop reçu : « 8 en trop : garder ou rendre ? ».
- Appareil photo interdit : on peut valider sans photo, « photo manquante » est écrit.
- Application fermée au milieu : « Vous en étiez là, à 08:54 ».
- Personne sans le droit de recevoir : pas de tuile ; dans la commande, « Prévenir le magasinier ».
- Plus de deux articles : la liste défile sous le bouton doré.

### Pourquoi
- Une carte par article, grandes cibles, peu de mots, dessins : R13-86, R14-93, R9-4, R28-47 à R28-49 (français court, dessin et symbole).
- Bloc des abîmés, photo sur place : R19-21, R12-72, R28-21, R28-22, R28-50. Phrase avant signature : R19-20, R24-64.
- Photo du bon facultative, gardée sans réseau : R28-51, R28-54, R28-55.
- État d'envoi réel : règle 5, R23-69. Numéro à la main : R24-14, R24-15. Annuler : R25-80. Contours nets : R14-94.
- Le magasinier reçoit : décision de Reda n° 2.

### Ce que cela demande au serveur
- Les mêmes besoins que `Reception` (abîmé, issue, photos, trop reçu, autre article).
- Droit de recevoir : **existe** (`achats_receptionner`, selon I1) ; rôle Magasinier sans prix : **à construire** (décision n° 2).
- Un envoi rejoué ne compte pas deux fois : **partiel** (selon A1) ; file gardée sur le téléphone : **jamais jouée** (selon I3).
- Photos gardées sans réseau puis envoyées : **à construire** ou à vérifier. Conflit entre téléphone et bureau, avec les deux comptes : **à construire**.

### Gestes
| Parcours | Aujourd'hui (I2) | Ici |
|---|---|---|
| Livraison conforme | 6, au bureau | 3 (tuile Recevoir, Tout est arrivé, Valider) ; même question à trancher que `Reception` |
| Deux abîmés avec photos | impossible | en plus : « Signaler un abîmé », 1 appui « + », 1 choix, 2 photos ; « Signaler » compte le premier |

### Changements proposés par l'amélioration 1
| Changement | Sort | Raison ou forme |
|---|---|---|
| Quantités déjà remplies | écarté | règle 7 |
| « Abîmé + 1 », clavier au toucher, bouton qui dit tout | repris | |
| C1 liste des livraisons | repris | plus tard |
| C2 photo du bon | repris | sans numéro à taper sur le téléphone |
| C3 réserve avant de signer | repris | |
| C4 état d'envoi | repris autrement | sous le titre (règle 5), pas au-dessus du bouton |
| C5 trop reçu, autre chose | repris | message plus tard, bouton visible |
| C6 après validation, Annuler | repris | plus tard |
| C7 numéro à la main | repris | plus tard, carte ouverte |
| C8 langue | repris autrement | français court et dessins ; autre langue non décidée |
| Nombre qui n'a pas l'air de se toucher | repris | trait sous le nombre |
| « Scanner un autre » | repris | « Changer » |
| Phrase fixe sur le réseau | repris | retirée |
| « Prévenir le responsable » sans le droit | repris autrement | « Prévenir le magasinier », plus tard |
| « Signaler un abîmé » replié | repris | ouvert sur la planche, car il y a 2 abîmés |
| Contours pour le soleil, bouton qui semble éteint | repris | |
| Retour blanc 48 (relecture 16), zéro neutre (relecture 17) | repris | |
| Photo proposée au premier abîmé | repris | |
| Cas limites 3.4 | repris | plus tard |

---

## Demarrage (bureau, pour le gérant, la première semaine)

**But.** Passer du tableur au stock vrai, en quatre étapes que l'on peut arrêter et reprendre.
**Question :** « Où en est la mise en route, et mon fichier est-il bon avant que rien ne soit écrit ? »

### Contenu, zone par zone
La planche montre un moment **antérieur** aux autres écrans : lundi 2 novembre 2026, 15:12 (ajouté). Ses quantités diffèrent donc exprès.
`[[bandeau:Démarrage guidé|Étape 1 sur 4 · lundi 2 novembre, 15:12|]]` et `[[rail:Plus]]`. Colonnes : 296 + 16 + 992 = 1304.

**À gauche, les quatre étapes** (carte 296 × 796, marge 20)
- Titre 20 « Mettre le stock en route » (deux lignes, 56). Puis quatre blocs de 128 ; chaque bloc : rond numéroté 32, titre 15, état 13, explication 13.
  1. « Vos articles ». État, bleu nuit, fond papier : `[[i:horloge:14]]` « En cours ». « 64 articles lus, rien n'est encore écrit. »
  2. « Vos lieux ». « Pas commencé ». « Le dépôt et les camionnettes. »
  3. « Premier comptage ». « Pas commencé ». « Lieu par lieu, en plusieurs fois si besoin. »
  4. « Seuils ». « Pas commencé ». « À partir de quand vous prévenir. »
- En bas, 13, sur 88 : « Vous pouvez vous arrêter à tout moment : chaque étape reprend là où vous l'avez laissée. »
- Compte : 20 + 56 + 16 + 512 + 84 (vide) + 88 + 20 = 796.

**À droite** (992 ; 132 + 16 + 268 + 16 + 260 + 16 + 88 = 796)

*1. Le fichier* (992 × 132, marge 20)
- À gauche (300) : `[[i:liste:20]]` « stock-depot.xlsx » (15, ajouté), 13 « lu à 15:12 », bouton 44 « Choisir un autre fichier ».
- Au milieu, trois nombres 24, chacun avec son mot 13 : « **64** articles lus », « **61** prêts » (vert, coche), « **3** à corriger » (brique, alerte).
- À droite (260), 13 : « 5 colonnes reconnues : nom, référence, marque, quantité, prix d'achat. 1 colonne laissée : rayon. » et le lien « Voir ».

*2. « 3 à corriger »* (992 × 268 : marge 16, titre 44, trois lignes de 64, marge 16)
- Titre 20 « 3 à corriger » ; à droite 13 « Corrigez ici, ou laissez-les pour plus tard. »
- Colonnes : « Ligne » 72, « Article » 250, « Ce qui bloque » 300, « Correction » 330 (bouton ou champ de 44).
  - Ligne **18** · « Câble 6 mm² noir » · « Quantité écrite « 900 m » : il faut un nombre seul. » · champ « 900 », unité « m », bouton « Accepter ».
  - Ligne **41** · « Rail aluminium 3,30 m » (ajouté) · `[[i:alerte:14]]` « Doublon : même référence que la ligne 40, STR-R42. » · champ « Nouvelle référence » et
    bouton « Même article ».
  - Ligne **52** · « Sans nom » · « Le nom manque. Référence : FIX-VIS-8. » (ajouté) · champ « Écrire le nom ».
- Le doublon est l'un des 3 : 61 + 3 = 64. Si l'on choisit « Même article », la ligne est retirée et le total devient 63.

*3. « 61 prêts »* (992 × 260 : titre 40, titres de colonnes 24, cinq lignes de 36, marge 16)
- Titre 20 « 61 prêts » ; à droite, bouton 44 « Voir les 61 ».
- Colonnes triables, la première reste fixe : « Article », « Référence », « Marque », « Quantité du tableur ».
  « Panneau Jinko 710 Wc · PAN-JK-710 · Jinko · 160 » ; « Onduleur Huawei 6 kW · OND-HW-6K · Huawei · 7 » ;
  « Onduleur Deye 12 kW · OND-DY-12K · Deye · 4 » ; « Batterie Dyness 5,12 kWh · BAT-DN-5K · Dyness · 10 » ;
  « Rail aluminium 4,20 m · STR-R42 · (vide) · 240 ». Quantités ajoutées. Le prix d'achat n'est pas montré.

*4. Valider* (992 × 88, marge 16)
- À gauche, 13, deux lignes : « Ces quantités seront « à compter » : le premier comptage dira la vérité. Vous pourrez annuler tout l'import tant qu'aucun de ses
  articles n'a servi. »
- À droite : papier 56 « Continuer plus tard » (190) ; **doré** 56 « Écrire les 61 articles prêts » (290). Seul bouton doré.

### Les étapes suivantes (textes fixés, à dessiner plus tard)
- **Après l'écriture** : « 61 articles écrits, 3 à corriger · Annuler l'import ». L'annulation dit ce qu'elle fera : « 61 articles retirés, quantités remises à zéro par un
  mouvement inverse. »
- **Étape 2, vos lieux** : « Dépôt de Casablanca » (lieu principal), « Camionnette Hamza », « Camionnette Youssef », « Camionnette Karim », « Ajouter un lieu ».
  Doré : « Garder ces 4 lieux ».
- **Étape 3, premier comptage** : « **12 articles comptés sur 64** » pour le dépôt, avec une barre ; une ligne par lieu : « Dépôt de Casablanca · commencé par Omar,
  12 sur 64 · Reprendre », « Camionnette Hamza · pas commencée ». Commencer par « les articles qui servent cette semaine ».
  Un article non compté dit « pas encore compté », jamais 0. La quantité du tableur est cachée avant la saisie, montrée après. Omar compte, Reda valide.
  Une camionnette part d'une liste vide : on y ajoute ce qu'on trouve. L'étape est finie quand tous les lieux sont validés.
- **Étape 4, seuils** : une ligne par article : « prévenir à », « commander par », « ne plus prévenir ». « Pas de seuil » et « seuil 0 » sont deux choix.
  Une proposition dit d'où elle vient (« d'après vos chantiers signés ») ; sans données : « à vous de dire », champ vide. On corrige plusieurs lignes à la fois.
- **Fini** : « Le stock est en route. 64 articles comptés. » L'entrée sur « Aujourd'hui » disparaît ; elle reste dans « Plus ».

### État à montrer dans la planche
L'étape 1, fichier lu, rien n'est écrit : 64 lus, 61 prêts, 3 à corriger.

### États à dessiner plus tard
- Avant le fichier : « Déposez votre tableur ici », « Télécharger un modèle », « Je n'ai pas de tableur : ajouter à la main ».
- Fichier illisible ou vide : « Ce fichier ne se lit pas. Essayez de l'enregistrer en .xlsx ou .csv. »
- Colonne non reconnue : « À quoi sert la colonne « Désignation » ? », une liste.
- Second import : « 58 articles existent déjà : ils ne seront pas touchés. » (exemple de forme), jamais de remplacement en silence.
- Fichier presque tout à zéro : « 60 articles sur 64 ont une quantité de 0. Est-ce voulu ? »
- Annulation refusée : « 2 articles ont déjà servi : on ne peut plus annuler tout l'import. », avec leurs noms.
- Repris par une autre personne : « Commencé par Reda, lundi à 15:12 · Reprendre ».
- Sans le droit de créer des articles : l'étape 1 se lit, elle ne s'écrit pas.
- Aucun article à corriger : le bloc 2 disparaît, l'aperçu montre dix lignes.

### Pourquoi
- Un écran guidé : manques 1.4 ; décision de Reda n° 3. Voir avant d'écrire : R25-19.
- Doublons dits avant : R25-27, R25-32. Nettoyer avant d'écrire : R25-40, R25-41.
- Quantités visibles tout de suite mais « à compter » : l'import « réussi » avec un stock vide revient souvent (R25-31, R25-33, R25-37), et l'on conseille de passer
  par un comptage (R25-34). Tenir les deux est mon avis.
- Un comptage par lieu : R25-35, R31-57. En plusieurs parts, sans rien perdre : R31-54, R31-55, R31-58. « Zéro » n'est pas « pas compté » : R23-02, R23-03, R25-43.
- Commencer par ce qui sert : R25-42. Annuler tout l'import par un mouvement inverse : R25-81, R25-84.
- Seuils sans invention : R11-80 à R11-82, R21-60, R21-62.

### Ce que cela demande au serveur
- Lire un tableur et montrer un aperçu sans écrire : **existe** (code lu : `dataimport/services.py::dry_run`), mais dix lignes seulement.
- Dire quelles lignes bloquent et pourquoi, avant d'écrire : **à construire**. L'aperçu les compte comme ignorées, sans les nommer, et ne compte pas les lignes
  sans nom (code lu : `_analyser_conflits`). Les raisons n'arrivent qu'après l'écriture.
- Doublon à l'intérieur du fichier : **à construire**. L'aperçu ne compare qu'aux articles déjà enregistrés ; la seconde ligne serait annoncée comme bonne, puis
  ignorée à l'écriture (déduit du code lu : `_doublon_produit`, non exécuté).
- Doublon avec un article déjà enregistré : **existe** ; la ligne est ignorée, rien n'est remplacé.
- Corriger une ligne à l'écran : **à construire**. Aujourd'hui on télécharge les lignes en échec et on renvoie un fichier.
- « 900 m » compris comme 900 : **à construire** ; refusé aujourd'hui, comme toute quantité à virgule (code lu : `_valider_ligne_produit`).
- Écrire les quantités avec un mouvement : **existe** (« Stock initial (import) ») ; la marque « à compter » et le lieu : **à construire**.
- Annuler tout l'import : **à construire**. Aucune annulation après coup trouvée, et le journal ne garde pas quel article chaque ligne a créé (code lu : `commit`).
  Un article qui a un mouvement s'archive, il ne se supprime pas (I3 n° 5) : « retirés » veut donc dire archivés.
- Lieux : **existe** (code lu : `EmplacementStock`). Comptage par lieu : **à construire** ; la ligne d'inventaire ne porte aucun lieu (code lu : `LigneInventaire`).
- Avancement par étape et par personne : **à construire**.
- Seuil par article et « commander par » : **existe** ; « pas de seuil » différent de 0 : **à construire** (code lu : 0 par défaut) ; proposition : **à construire**.

### Gestes
| Parcours | Aujourd'hui | Ici |
|---|---|---|
| Faire entrer le catalogue d'un tableur | non compté dans I2 | 3 après l'ouverture (choisir le fichier, l'ouvrir, « Écrire »), plus 1 à 2 par ligne à corriger |
| Reprendre une étape | impossible | 1 depuis « Aujourd'hui » tant que ce n'est pas fini |

### Changements proposés par l'amélioration 1
| Changement | Sort | Raison ou forme |
|---|---|---|
| Écran guidé sous « Plus » (manques 1.4) | repris | aussi depuis « Aujourd'hui » jusqu'au premier comptage |
| Quatre temps : articles, lieux, comptage, seuils | repris | |
| Aperçu avant d'écrire | repris | |
| Annulation de tout l'import | repris | seulement tant qu'aucun article n'a servi |
| « Zéro » différent de « pas compté » | repris | étape 3 |
| « Pas de seuil » différent de « seuil 0 », plusieurs à la fois (manques 1.6) | repris | étape 4 |
| Coller des lignes venues du tableur (R25-17, R25-26) | écarté | un second chemin pour la même chose ; le fichier suffit au départ (avis) |

---

## Ce qui reste incertain, pour les quatre écrans
1. Recevoir une livraison conforme prend 3 gestes, le contrat en vise 2 : Reda doit choisir entre la règle 7 et la cible.
2. Aucune source marocaine sur le canal d'envoi, le délai des réserves ou l'issue des abîmés.
3. Le coffret peut arriver au plus tôt mercredi 30, le jour prévu chez Riad Fassi : l'écran « Aujourd'hui » devrait le dire.
4. Les noms courts doivent être les mêmes dans les autres cahiers : je n'en ai vu aucun au moment d'écrire.
5. Les hauteurs sont calculées, pas mesurées ; les lignes les plus serrées sont l'article de 186 de large (Achats) et la carte onduleur (téléphone).
