# A1 : améliorer les deux accueils du Stock

Écrans : **Main** (« Aujourd'hui », bureau, 1440 x 900) et **TelAccueil** (téléphone, 390 x 844).
Je n'ai modifié aucun écran ni aucun code. Tout est à décider ou à redessiner par d'autres.

**Comment lire.** « Point R21-01 » veut dire : ligne 01 du fichier de recherche R21. Un point est un résumé
de moteur de recherche, pas une citation vérifiée à la source. « Avis » : c'est mon jugement, aucun point ne l'appuie.
« Mesuré » : je l'ai compté ou calculé dans le fichier source de l'écran. Les défauts déjà relevés par
RELECTURE-1 sont cités par leur numéro, sans être refaits.

**En une phrase.** L'idée est bonne (une liste de choses à faire, à la place d'un mur de chiffres), mais les deux
écrans montrent d'abord ce qui part demain, avant ce qui arrive ou ce qui est en retard aujourd'hui. Leurs chiffres
ne s'ouvrent pas, et ils ne sont dessinés que pour une journée où tout va bien.

---

## 1. Main, « Aujourd'hui » au bureau

### 1.1 Ce que la recherche confirme

1. Une liste d'actions, pas des compteurs : points R21-45, R21-11, R21-06, R15 n° 1, R15 n° 2.
   Aujourd'hui l'écran ouvre sur quatre cartes, neuf boutons et quatre autres cartes ; rien n'y dit quoi faire ce matin.
2. Peu de blocs sur l'accueil : points R21-07, R21-09, R9 P44, R9 P46, R13-23.
3. « À commander » présent dès l'accueil : point R6 n° 29 ; dire quoi, combien et quand : R11 n° 86 ;
   regrouper par fournisseur : R15 n° 81, R15 n° 83.
4. « Ce qui arrive » présent et daté, séparé de ce qu'on possède : points R21-12, R15 n° 30, R15 n° 33, R15 n° 43.
5. « Disponible » mis en avant, égal à ce qu'on a moins ce qui est promis : points R15 n° 21, R15 n° 24, R15 n° 25, R22-017.
6. Un dessin par article : points R1 n° 5, R9 P4, R22-060 (ce dernier vient d'un éditeur de logiciel).
7. La recherche d'abord, le scan en plus : points R1 n° 11, R1 n° 49, R1 n° 51, R14 n° 15.
8. Un mot avec chaque couleur (« En retard de 4 jours », « Tout est là ») : points R22-048, R22-046, R9 P99.

### 1.2 Ce qui MANQUE

| Quoi | Où sur l'écran | Points | Serveur |
|---|---|---|---|
| Le retard en premier. La pompe en retard de 4 jours est sous la livraison du jour | haut de la colonne « Ce qui arrive » | R21-01, R15 n° 2 | **existe** : `en-retard/` ; le nombre de jours n'est pas donné, à calculer |
| Chaque chiffre ouvre ses lignes (57, 4, 3, puis 5, 4, 0) | carte Santé et bloc de réponse | R15 n° 18, R21-33, R21-47 | **partiel** : les lignes sous le seuil existent ; pas de filtre ni de compteur dans la liste des produits |
| Le calcul de la quantité proposée : disponible, seuil, promis, en route. L'écran Achats le montre, pas celui-ci | chaque ligne « À commander » | R11 n° 5, R11 n° 84, R11 n° 99, R11 n° 101 | **existe** pour l'administrateur seulement : `a-reapprovisionner/` rend disponible, en commande et seuil |
| Une quantité modifiable sur place | même ligne | R19-89 | **partiel** : la création de commande existe ; accepter une quantité changée n'est pas vérifié |
| Dire « non » à une proposition, et que ce soit retenu | menu de la ligne « À commander » | R19-92, R21-56 | **à construire** (aucune route trouvée dans I1) |
| Livré mais pas encore rangé | sous « Ce qui arrive » | R15 n° 4 | **partiel** : des suggestions de rangement existent par réception, pas une liste du jour |
| Les demandes venues du terrain | sous « Ce qui part » | R21-89, R21-93, R15 n° 73, R3 n° 13 | **existe** : `demandes_terrain` dans `chantiers/materiel/` |
| Les camionnettes à recharger | sous « Ce qui part » | R3 n° 9, R3 n° 10, R4 n° 8 | **partiel** : `suggestions-reappro/` existe, réservé à l'administrateur |
| Chantier prêt mais matériel pas encore promis | carte du chantier | R15 n° 19 | **partiel** : la route du matériel par chantier donne les états ; ce cas précis n'est pas vérifié |
| Les 7 jours à venir, en une ligne | bas de « Ce qui part » | R21-03 | **existe** : `poses_7_jours` |
| Qui s'en occupe, et ce qui n'est à personne | chaque ligne | R21-02, R21-71 | **à construire** |
| De quand datent les chiffres | bandeau, près de la date | R21-08, R21-48, R21-75 | **à construire** : aucune route unique pour cet écran |
| Quantité en dessous de zéro, à vérifier | première ligne des exceptions | R15 n° 6 | **partiel** : la liste des produits peut rendre un disponible négatif ; aucun filtre |
| Batteries stockées à recharger | exception, seulement si une date approche | R24-50, R24-52, R24-55 | **à construire** (aucune route trouvée dans I1) |

Attention au serveur : il n'existe **aucune route « Aujourd'hui »** pour le stock, **ni de route « à recevoir »** (I1 §4) :
la colonne « Ce qui arrive » est donc à construire. Le contrat demande deux
secondes au plus (K14) : il faudra une route qui rassemble, ou des blocs qui s'affichent l'un après l'autre
(points R21-49, R21-52, R21-53).

### 1.3 Ce qui est EN TROP ou risqué

1. **Deux recherches l'une au-dessus de l'autre** (bandeau et grand bloc bleu). Une seule suffit (avis, appuyé par le
   point R9 P45 sur les accueils trop chargés).
2. **Le bloc bleu répond à une question que personne n'a posée** : « onduleur huawei 6 » est écrit d'avance. L'état vide,
   celui de chaque matin, n'est pas dessiné. Ce bloc occupe 776 x 226 points, la meilleure place de l'écran (mesuré).
3. **« Valeur au coût moyen 684 500 DH »**. Trois risques. Les quantités actuelles sont des valeurs de départ, pas un
   comptage (I3 §2, note sous la ligne 33), donc le montant serait faux. Le prix d'achat est réservé (NE PAS CHANGER 6
   et 7). Rien ne dit qui le voit (RELECTURE n° 7). Éviter les chiffres de vitrine : point R21-10 (un site
   de conseil). R15 (conséquence 2) juge aussi que la valeur va ailleurs, sans source d'usager.
4. **« 57 articles sur 64 sans souci »** : même risque avant le premier comptage. La phrase rassure sans preuve.
5. **La barre ment un peu** : les largeurs sont 57, 5 et 6 alors que les nombres sont 57, 3 et 4 (mesuré).
   NE PAS CHANGER 32 demande qu'un compteur soit égal au total réel ; la barre doit suivre.
6. **« Commandé aujourd'hui, il arrive à temps »** est faux (RELECTURE n° 5) et heurte NE PAS CHANGER 23 : « commandé »
   exige une commande envoyée. Des usagers racontent une commande crue partie et jamais envoyée : points R19-55 à R19-58.
7. **Dix commandes visibles** hors du menu de gauche, pour sept au plus dans le contrat (K7) (mesuré).
8. **« Préparer les 2 commandes »** mène à Achats, où Électro Casa se crée et s'envoie d'un geste, mais Atlas Solaire
   demande encore « Préparer la commande ». Le même mot « préparer » désigne donc deux étapes différentes (mesuré).
9. **« Préparer la sortie · 5 articles »** n'a pas de destination au bureau : c'est un bouton sans lien (mesuré).
10. **Matériel par chantier** : le calcul appartient au module Chantiers (I3 §4). Lire sa route et y renvoyer, ne pas
    recalculer.
11. **Page « Plus » absente** (RELECTURE n° 6). Or rien ne doit disparaître, seulement changer de place (NE PAS CHANGER 29).

### 1.4 Facilité

**Gestes**

| Tâche | Aujourd'hui (I2 §3) | Brouillon | Cible (K6) | Comment couper encore |
|---|---|---|---|---|
| « On l'a ? » | 2 + frappe | 1 + frappe | 1 | curseur déjà dans la recherche à l'ouverture : 0 + frappe (avis) |
| Voir ce qui manque | 2 ou plus | 0 | 0 | atteint |
| Commander | 3 à 4 **par produit**, et « Envoyer » n'envoie rien | environ 4 **pour deux fournisseurs** ; l'envoi d'Atlas Solaire n'est pas dessiné | 2 par fournisseur | un bouton par fournisseur, qui ouvre directement la commande à relire |
| Recevoir, tout conforme | 6 | 3 | 2 | « Tout est arrivé comme commandé » vaut validation, avec « Annuler » ensuite |
| Relancer un fournisseur | aucun compte fait | 1, suite non dessinée | aucune | montrer le message avant l'envoi, garder une trace (point R19-63) |

**Cas limites**

- **Quantité nulle.** Non dessiné. Écrire « 0 disponible » puis la suite utile : « 5 en route, prévus mercredi 30 » ou
  « rien en route : commander ».
- **Article inconnu.** Non dessiné. Garder le texte tapé, proposer les noms proches, puis « Créer cet article » pour qui
  en a le droit. La recherche doit trouver les codes, les chiffres et les débuts de mots : points R21-94 à R21-99.
- **Sans réseau.** Non dessiné au bureau. Garder les derniers chiffres avec leur heure, griser les envois (avis,
  dans l'esprit du point R21-48).
- **Un bloc en erreur.** Ne pas laisser un bloc tourner sans fin : point R21-53. Les autres colonnes restent, le bloc dit
  « pas chargé, réessayer ». Ne jamais afficher zéro à la place.
- **Rien à faire.** Non dessiné. Une phrase courte par colonne, sans image : point R22-070.
- **Annuler.** Aucune annulation dessinée après « Relancer » ou une réception. Mettre « Annuler » dans le message de
  réussite : points R25-80, R25-81. Le serveur sait déjà annuler une réception confirmée (I1). Pour le stock,
  annuler est un mouvement inverse, jamais un effacement (NE PAS CHANGER 1).
- **Deux personnes en même temps.** Rien n'est prévu. Deux clics sur « Recevoir la livraison » doivent donner une seule
  réception et la phrase « déjà reçue par Omar à 9 h 10 ». Le serveur refuse déjà un double envoi de la même demande
  sur certaines routes (I1) ; je n'ai pas vérifié ce cas précis.
- **Droits.** Sans le droit de commander, « À commander » perd son bouton doré et ses quantités à commander. Sans le droit
  de voir le prix d'achat, la valeur **disparaît** : ne jamais afficher 0 DH. Commander, réceptionner et payer
  restent trois droits (NE PAS CHANGER 8). Aujourd'hui, `chantiers/materiel/` ne rend que la date et la liste à charger
  à qui n'a pas ces droits : l'écran du magasinier dépend donc de la décision D4 (rôle « Magasinier »).
  Masquer un bloc hors des droits se fait ailleurs (point R15 n° 10), mais un résultat vide sans raison trompe
  (point R21-97) : écrire pourquoi.

### 1.5 Beauté

**Ce qui est bien et ne doit pas bouger**

- Fond clair, un seul bouton doré, peu de couleurs : la beauté est surtout retenue, régularité et vitesse (R22, « Ce qui
  ressort » ; R13-24).
- Chiffres à largeur fixe : posé pour tous les écrans dans `construire.py`, ligne 93 (mesuré ; points R13-108, R22-057).
- Lisibilité : tous les couples de couleurs testés dépassent 4,5 ; le plus faible au bureau est 4,71, brique sur beige (mesuré).
- L'orange pour le stock bas, repère déjà connu : point R13-30. Un mot avec chaque icône du menu : points R9 P86, R22-052.

**À corriger**

- **Neuf tailles de texte** (12, 13, 14, 15, 16, 20, 22, 26, 46) (mesuré). R13 (conséquence 3) en conseille
  trois ou quatre ; points R13-24 et R13-74. Garder 12, 14, 18, 26 et une seule grande taille.
- **Le vide en bas des trois colonnes**, alors que des lignes utiles manquent : points R22-001, R22-012, R13-71.
  Avis contraire honnête : le point R22-011 défend l'air. Remplir par des lignes utiles, jamais par des chiffres.
- **Le bloc bleu pèse plus que le travail du jour.** L'œil va à un onduleur d'exemple, pas à la pompe en retard (avis,
  appuyé par le point R13-65 sur les accueils sans ordre).
- **« Relancer » et « Scanner » font 40 points de haut**, le contrat en veut 44 (K8) (mesuré).
- **Trois poids de boutons mélangés** : doré, foncé, contour. Un doré pour la première tâche, contour pour le reste (avis).
- **Aucune animation gratuite** : points R22-077, R22-080.

---

## 2. TelAccueil, l'accueil du téléphone

### 2.1 Ce que la recherche confirme

1. Peu de choix et de grandes cibles : points R13-86, R13-87, R14 n° 50, R14 n° 93, R9 P97. Tuiles de 171 x 104 (mesuré).
2. Un écran simple, compris en quelques secondes : points R1 n° 63, R1 n° 117, R14 n° 96.
3. Une liste du matin, avec le chantier et son matériel : points R4 n° 67, R15 n° 2.
4. L'état d'envoi toujours visible (« Tout est envoyé ») : points R1 n° 9, R1 n° 71, R14 n° 53.
5. Des dessins et des icônes pour dépendre moins du texte : points R14 n° 105, R23-63.
6. Le scan proposé, jamais obligé : points R14 n° 15, R1 n° 51.
7. Un accueil réduit pour le dépôt, différent du bureau : points R5 n° 66 (annonce d'auteur), R5 n° 67.

### 2.2 Ce qui MANQUE

| Quoi | Où sur l'écran | Points | Serveur |
|---|---|---|---|
| L'ordre du temps : en retard, aujourd'hui, demain. La carte bleue montre une sortie de **demain** avant la livraison du jour | « À faire maintenant » | R21-01, R15 n° 2 | **partiel** : sorties à charger, oui ; livraisons attendues, aucune route dédiée |
| Une sortie sans chantier (dépannage, vente au comptoir, casse) | premier choix après « Sortir » | R25-14, R8 n° 4, R8 n° 8, R8 n° 11 | **existe** : une sortie simple passe par les mouvements ; le motif n'est pas vérifié |
| Le choix du chantier quand il y en a plusieurs | après « Sortir » | R4 n° 67 | **existe** : `a_charger` |
| Un vrai écran pour rendre du matériel, avec bon état ou abîmé | tuile « Rendre » | R15 n° 75, R15 n° 88, R15 n° 89, R20-39, R17 n° 34 | **partiel** : I1 cite des retours et des rebuts ; leur usage depuis un chantier n'est pas vérifié. Aucun écran source « Rendre » dans le brouillon |
| « 2 à envoyer » et « 1 envoi refusé » | pastille du haut | R14 n° 71, R1 n° 9 | **non vérifié** : je n'ai pas regardé la file d'attente du téléphone |
| « Annuler » après une sortie ou une réception | message de réussite | R25-80, R25-81, R8 n° 26 | **partiel** : par mouvement inverse |
| Les demandes du terrain à préparer | ligne de la liste | R21-89, R3 n° 14, R15 n° 73 | **existe** : `demandes_terrain`, selon les droits |
| Recharger une camionnette | ligne de la liste, quand il manque quelque chose | R3 n° 9, R4 n° 8 | **partiel** : réservé à l'administrateur |
| Qui a pris la tâche | sous le titre de chaque ligne | R21-02, R21-71 | **à construire** |

### 2.3 Ce qui est EN TROP ou risqué

1. **La même tâche a trois entrées** : tuile « Sortir · 1 à préparer », carte bleue Villa Idrissi, bouton doré « Préparer la
   sortie » (mesuré). La carte, la plus grande, est la seule qui ne réagit pas au toucher.
2. **La tuile « Rendre » ramène au même écran** (RELECTURE n° 15), alors qu'elle annonce « 1 retour ».
3. **La tuile « Sortir » saute droit dans un seul chantier.** Qui vient prendre trois connecteurs n'a pas de porte. Si
   c'est difficile, le mouvement ne sera pas saisi : points R14 n° 51, R14 n° 100, R18-04.
4. **« Compter · 9 sur 12 »** peut disparaître chez Omar : aujourd'hui, les comptages sont réservés à l'administrateur
   (I1 §4), et leur clôture doit le rester (NE PAS CHANGER 4). Dépend de D4.
5. **« Bonjour Omar »** prend une ligne sans rien apprendre (avis). À réduire, pas à supprimer.
6. **Le mot de la tuile touche l'icône** (RELECTURE n° 14).

### 2.4 Facilité

**Gestes**

| Tâche | Aujourd'hui (I2 §3) | Brouillon | Cible (K6) | Comment couper encore |
|---|---|---|---|---|
| « On l'a ? » | 3 + frappe | 1 + frappe, puis 1 pour ouvrir | 1 | écrire le disponible dans la liste des résultats : plus rien à ouvrir |
| Sortir pour un chantier | impossible pour le technicien ; sinon 8 | 2 + un toucher par article | 3 hors quantités | « Tout est prêt » en un toucher, puis corriger seulement ce qui manque |
| Sortir sans chantier | 8 | non dessiné | aucune | chercher, quantité, « Sortir » : 3 |
| Recevoir, tout conforme | 6 | 3 | 2 | comme au bureau |
| Rendre | aucun compte fait | impossible, l'écran tourne en rond | aucune | proposer la liste de ce qui était sorti, cocher ce qui revient |

« Tout sélectionner » est demandé pour les transferts (point R14 n° 59). Réserve : c'est plus rapide, mais moins sûr qu'un contrôle article par article. Le point R22-062 dit
que le vrai contrôle est le scan. Garder les numéros de série obligatoires là où ils le sont.

**Cas limites**

- **Quantité nulle.** Au dépôt, l'article peut être dans la main alors que l'écran dit zéro. Bloquer pousse à ne rien
  saisir ; laisser passer crée du stock sous zéro. Les points divergent : un logiciel laisse sortir à zéro
  (R14 n° 75), un autre montre ces lignes en rouge (R15 n° 6), un usager demande comment l'interdire (R17 n° 71). Proposition (avis) : laisser sortir, et créer une ligne « à vérifier » au bureau.
  À trancher par le fondateur.
- **Article inconnu.** Permettre « Pas trouvé, prendre une photo », traité plus tard au bureau (avis).
- **Sans réseau.** Seul l'état heureux est dessiné. Dessiner aussi « Sans réseau · 2 à envoyer » et « 1 envoi refusé ».
- **Erreur de saisie.** « Annuler » dans le message de réussite, assez longtemps pour des mains occupées (avis).
- **Deux personnes en même temps.** Omar et un collègue préparent la même sortie : montrer « commencée par Karim, 3 sur
  5 ». Aucun retour d'usager trouvé sur ce cas.
- **Droits.** Pas de prix sur ce téléphone : c'est respecté sur l'écran (mesuré). Pour un technicien, l'accueil doit montrer
  **ses** chantiers et **sa** camionnette, pas les livraisons. Dépend de D5 (peut-il valider sa sortie ?).

### 2.5 Beauté

**Ce qui est bien et ne doit pas bouger**

- Quatre tuiles égales avec icône et mot : points R9 P86, R22-052. Mêmes places tous les jours : points R9 P54, R9 P98.
- La recherche en haut, 56 points de haut, et la barre du bas à quatre entrées (mesuré).
- Les dessins de 56 points dans la carte : on reconnaît le matériel sans lire (points R9 P4, R14 n° 105).
- Le texte clair sur bleu foncé, très lisible : 11,4 (mesuré).

**À corriger**

- **Neuf tailles de texte** (13, 14, 15, 16, 17, 18, 19, 21, 24) (mesuré). Quatre suffisent : 14, 16, 18, 24 (points R13-24, R13-74).
- **La pastille « Tout est envoyé » est le texte le moins lisible** : 4,63 (mesuré). C'est permis, mais faible en plein soleil :
  point R13-88. Vert plus foncé, et un bord visible autour des boutons (point R14 n° 94).
- **Deux blocs forts se disputent l'œil** : la carte bleue et le bouton doré disent la même chose. En faire un seul.
- **Le brun et l'orange ne suffisent pas à dire « en retard »** : toujours le mot avec (points R22-046, R22-048).

---

## 3. Les dix changements à faire, classés

1. **Les deux écrans : ranger par urgence.** Dans chaque liste, placer d'abord « En retard », puis « Aujourd'hui », puis
   « Demain » ; au téléphone, la livraison Atlas Solaire passe avant Villa Idrissi, et le bouton doré suit la première ligne.
   (R21-01, R15 n° 2)
2. **Main : rendre chaque chiffre touchable.** « 4 à commander », « 3 bas », En stock, Promis et En route ouvrent la liste
   exacte des lignes comptées. La barre part avec « sans souci » (changement 4) ; si elle reste, proportions 57 / 3 / 4. Le total de la liste ouverte est
   égal au chiffre touché ; les listes utiles restent visibles sans toucher. (R15 n° 18, R21-33, R17 n° 79, R21-44)
3. **Main : une seule recherche.** Supprimer celle du bandeau, réduire le bloc bleu à une ligne de recherche vide et prête, qui
   s'ouvre avec la réponse quand on tape ; dessiner les états vide, trouvé, zéro et inconnu. (R9 P45, R1 n° 11)
4. **Main : retirer la valeur et la phrase « sans souci ».** À leur place, au plus cinq exceptions réelles : à vérifier, demandes du
   terrain, camionnettes à recharger, livré pas rangé, batteries à recharger. (R21-06, R21-10, R15 n° 4 ; I3 §2)
5. **Main : dire vrai sur les commandes.** Remplacer « Commandé aujourd'hui » par le texte proposé en RELECTURE n° 5, et
   n'employer que cinq états : pas commandé, envoyé, confirmé, en retard, reçu. (R19-49, R19-55)
6. **Main : montrer le calcul dans « À commander ».** Sous chaque article : « 1 disponible, seuil 3, 0 en route », une quantité
   modifiable, et un menu « Ne plus me le proposer ». (R11 n° 84, R19-89, R19-92)
7. **TelAccueil : une seule entrée par tâche.** Les tuiles ouvrent un geste libre (chantier **ou** sans chantier) ; la liste
   ouvre une tâche précise, et c'est la carte elle-même qu'on touche. (R25-14, R8 n° 4)
8. **TelAccueil : dessiner « Rendre ».** La tuile ouvre la liste de ce que l'équipe avait pris, avec bon état ou abîmé pour chaque
   article. (R15 n° 75, R20-39)
9. **Les deux écrans : dessiner les mauvais jours.** Sans réseau, envoi refusé, bloc non chargé, rien à faire, déjà fait par un
   collègue, avec l'heure des chiffres et « Annuler » après chaque réussite. (R21-48, R21-53, R25-80)
10. **Les deux écrans : une version par rôle, et plus calme.** Dessiner la vue du gérant, du magasinier et du technicien ; passer de neuf
    à cinq tailles de texte au plus ; porter « Relancer » et « Scanner » du bureau à 44 points. (R5 n° 67, R13-74, K8)

« Qui s'en occupe » n'est pas dans les dix : les points R21-02 et R21-71 l'appuient, mais tout est à construire au
serveur, et je n'ai trouvé aucun usager à deux dans un petit dépôt. À décider après la réponse à la question 4.

### Décisions du fondateur dont ces écrans dépendent

- D3 (une seule formule de « disponible ») : sans elle, 1, 2 et 4 seraient calculés de plusieurs façons (I1 §2).
- D4 (rôle « Magasinier ») et D5 (le technicien valide sa sortie) : sans elles, le changement 10 ne peut pas être dessiné.
- D6 (« Envoyer » envoie vraiment) : sans elle, le changement 5 reste faux.
- Nouvelle : à zéro, bloquer la sortie, ou la laisser passer avec « à vérifier » ?

---

## 4. Questions restées sans réponse

Écrites pour être cherchées telles quelles.

1. « warehouse manager small contractor first thing every morning routine what do you check » : la vraie matinée d'un responsable
   de dépôt chez un installateur.
2. « low stock alert ignored too many notifications what actually works WhatsApp vs email small business » : quelles alertes
   sont suivies d'un geste.
3. « gestion de stock WhatsApp magasinier Maroc application dépôt avis » : usagers marocains, WhatsApp ou message du téléphone.
4. « two storekeepers same picking list conflict who takes the order small warehouse app » : comment deux personnes se
   partagent les tâches sans se marcher dessus.
5. « warehouse app home screen task list vs menu tiles users prefer handheld » : tuiles de gestes ou liste de tâches.
6. « inventory software first week no initial count wrong stock how to start using anyway » : que montrer avant le premier comptage.
7. « application magasinier arabe darija icônes ne lit pas le français entrepôt » : langue et icônes au dépôt.
8. « negative stock allow or block small trade business which one worked » : bloquer à zéro ou laisser sortir.

---

## 5. Limites de ce travail

- J'ai lu R1, R15, R17 et R21 en entier ; les autres fichiers par leur synthèse et par recherche de mots.
- « Existe / partiel / à construire » vient de I1. Je n'ai lancé ni le serveur ni aucun test.
- Les gestes du brouillon sont comptés sur les fichiers sources, pas avec de vrais usagers.
- La recherche n'a trouvé ni usager marocain ou francophone parlant d'un accueil ou d'alertes de stock, ni avis de Reddit.
- Plusieurs points viennent d'éditeurs de logiciels (dont R22-060) : ils appuient, ils ne prouvent pas.
