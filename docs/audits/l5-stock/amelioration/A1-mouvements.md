# A1 — Mouvements (bureau) et TelSortie (téléphone)

Ce que la recherche confirme, ce qui manque, ce qui est de trop, et les changements à dessiner.

**Comment lire ce document**

- « R14-102 » veut dire : le point 102 du fichier R14. Ce sont des résumés rendus par un moteur de recherche, pas des citations vérifiées.
- « I2 § 3 » : l'inventaire de l'ERP d'aujourd'hui, partie 3. « relecture n° 9 » : le constat 9 de `../maquettes/RELECTURE-1.md`, que je ne refais pas.
- « avis » : c'est mon jugement, sans point à l'appui.
- État du serveur : **existe**, **partiel**, **à construire**. Je l'ai contrôlé en lisant le code, sans rien exécuter.
- Les phrases d'écran proposées (« Il n'y en a que 4 au dépôt ») sont des exemples : leurs chiffres et leurs noms sont à remplacer par ceux de la maquette.
- Les nombres de touches sont comptés à la main sur les écrans et les captures. Personne ne les a mesurés avec de vrais utilisateurs, et la recherche n'a trouvé aucune mesure de ce genre.

---

## 0. À trancher avant de redessiner : que fait vraiment la « sortie de la veille » ?

Ce sujet touche les deux écrans, et il peut rendre les chiffres faux.

Le brouillon prépare la veille le matériel de Villa Idrissi et dit « Valider la sortie ». Aujourd'hui, le serveur connaît trois autres moments où le matériel d'un chantier sort du stock :

| Moment | Ce que fait le serveur | Où, dans le code |
|---|---|---|
| L'équipe déclare ce qu'elle a posé, le bureau valide | Sort la quantité posée, depuis la camionnette si l'intervention en a une | `installations`, `validate_consommation` |
| Le chantier passe à « Installé » | Sort tout ce qui est encore réservé | `installations`, `consume_reservations` |
| La facture est émise | Sort ce que la vente n'a pas encore sorti | `ventes/domain/facturation_ops.py` |

Une sortie saisie à la main dans Mouvements **ne solde pas la réservation** du chantier. À la lecture du code :

- « Promis » resterait affiché alors que le matériel est parti ;
- « Disponible » baisserait donc deux fois (une fois par la sortie, une fois par la réservation restée ouverte) ;
- le matériel pourrait sortir une seconde fois au passage à « Installé », ou à la validation de la pose si le chantier n'a pas de devis ;
- si la référence est mal tapée (elle est libre), le serveur ne peut plus rapprocher les deux sorties.

La recherche décrit un chemin plus sûr, en deux temps : **du dépôt à la camionnette, puis de la camionnette au chantier au moment de la pose** (R14-102, chez un éditeur qui parle de solaire ; R3-13 ; R18-06 ; R25-49). Charger la camionnette est un transfert : le total de la société ne bouge pas, « Promis » non plus. La vraie sortie se fait à la pose.

**Proposition** : le geste de la veille s'appelle « Charger la camionnette ». Le mot « sortie » est réservé au matériel qui quitte vraiment la société (posé, vendu au comptoir, jeté). Si Reda préfère garder une vraie sortie la veille, il faudra d'abord faire solder la réservation par le serveur : **à construire**.

---

## 1. Écran Mouvements (bureau)

### 1.1 Ce que la recherche confirme

- **Plusieurs articles, une seule validation.** Le « panier » est aimé : R3-47, R3-48, R10-18. L'article par article est détesté : R10-45.
- **La liste vient du chantier**, on corrige au lieu de ressaisir : R10-73, R10-78, R18-13, R14-103.
- **Une sortie sans créer de commande** : R25-14, R25-15, R8-8, R8-11.
- **Le motif demandé une fois pour tout le bon** : R8-10 (devoir le ressaisir par produit est détesté).
- **Un document par sortie** (« Bon de sortie ») : R3-16, R8-12, R8-13, R8-53.
- **« Annuler » visible sur un bon, sans effacer l'histoire** : R25-81, R25-87, R20-101.
- **Chaque ligne dit qui, quand, d'où vers où, et ce qu'il reste** : R20-94, R18-25. C'est ce qui manque aux outils où l'écart reste introuvable (R2-25, R2-32).
- **Un mot à côté de chaque icône et de chaque couleur** : R9-P86, R22-048, R22-052.
- **« Il en restera… » avant de valider** : le dépassement se voit avant le refus. Un blocage sec est mal vécu (R6-34, R5-60).

### 1.2 Ce qui manque

| Quoi | Où sur l'écran | Points | Serveur |
|---|---|---|---|
| « Charger une camionnette » distinct de « Sortir » | Premier choix du panneau | R14-102, R3-13, R18-06 | **Existe** : transfert, un article à la fois ; plusieurs articles d'un coup : **à construire** |
| « Rendre du matériel » | Quatrième choix du panneau | R3-15, R3-49, R20-39, R4-57, R18-34 | **Partiel** : retour par chantier, plafonné à « sorti moins déjà rendu », mais réservé au responsable |
| « Casse ou perte », avec son motif | Panneau, à part | R20-95, R20-97 | **Existe** : déclaration de rebut, motif obligatoire. La route des sorties la refuse, il faut appeler l'autre |
| Réponse après « Valider » : « Enregistré · Annuler » | Bas du panneau | R25-80 | **À construire** : aucune annulation en un geste ; seul le mouvement inverse, ressaisi, existe |
| « Annuler » sur les lignes seules | Fin de ligne | R25-88, R20-102 | **À construire** |
| Lien entre l'erreur et sa correction | « Annulé par… », « Annule… » | R25-81, R20-99 | **À construire** : aucun champ pour ce lien |
| Numéro de série de l'onduleur | Sous la ligne onduleur | R20-44, R6-16 | **Partiel** : les séries existent, mais un mouvement n'en porte pas |
| Remis à qui, en plus de saisi par | Panneau, puis journal | R3-19, R3-32, R18-25 | **À construire** : seul l'auteur de la saisie est gardé |
| Une période, un filtre article | Barre au-dessus de la liste | R22-014 (filtres cachés : plus lent) | **Existe** |
| Filtres chantier et personne | Même barre | R18-20, R3-32 | **À construire** (la personne est enregistrée, le chantier n'est qu'un texte libre) |
| Exporter | En haut à droite, discret | R23-73, R17-98 | **Existe**, sous le droit `stock_export`. L'enlever retirerait une fonction |
| La note et la référence | Détail en ouvrant la ligne | R20-94 | **Existe** |
| Une sortie sans chantier | Champ « Pour » : dépannage, comptoir, atelier | R25-14, R8-8 | **Partiel** : possible, avec une référence libre |
| Quoi faire si le stock manque | Sur la ligne en cause | R5-60, R20-57 | **Partiel** : le refus dit combien il y a, pas quoi faire |

La vue groupée d'aujourd'hui (par article, type, mois ou lieu) n'est plus sur l'écran. Je n'ai pas de point qui la réclame ; mais la règle « ranger, pas retirer » (I2 § 2, ligne 29) impose de dire où elle va. Un lien « Voir par article ou par mois » suffit (avis).

### 1.3 Ce qui est en trop, faux ou risqué

1. **Le signe « − » sur un transfert.** « Dépôt → Camionnette, −12 » laisse croire à une perte. Le total de la société ne change pas. Écrire « 12 déplacés ». Un transfert enregistré comme un ajustement est un défaut connu ailleurs (R7-40).
2. **« Correction » pour une casse.** La ligne « rail plié, Dépôt → Rebut » est une casse, et le serveur la distingue. Une correction, c'est un compte repris. Les mélanger cache les pertes (R20-95).
3. **« Reste au dépôt ».** Le serveur garde l'avant et l'après du **total de la société**, camionnettes comprises. Afficher ce chiffre sous « Reste au dépôt » serait faux dès qu'une camionnette est chargée. Soit on écrit « Reste en tout », soit le serveur l'enregistre par lieu (à construire).
4. **Les genres ne se correspondent pas.** Pastilles : Entrées, Sorties, Retours, Transferts, Corrections. Panneau : Entrée, Sortie, Transfert. On peut filtrer un retour, mais pas en créer un.
5. **« Nouveau mouvement » reste affiché alors que le panneau est ouvert.** Deux entrées pour un même geste (avis).
6. **Le motif quand le chantier est choisi.** « Pose du chantier » répète ce que dit déjà « Pour Villa Idrissi ». À demander seulement sans chantier, ou en cas de casse (avis, dans l'esprit de R14-50).
7. **La recherche promet « numéro de série ».** Aujourd'hui elle ne cherche que le nom, la référence du mouvement et la note. Ni la référence de l'article, ni la série. À construire, sinon retirer la promesse : une recherche qui ne trouve pas un article présent est détestée (R21-94, R21-97).
8. **« Une erreur s'annule en un geste. »** Phrase fausse tant que l'annulation n'est pas construite. Un bouton d'annulation qui ne change pas le stock a déjà déçu ailleurs (R20-100, R8-29).
9. **« Entrée » libre à côté de la réception.** Recevoir hors commande fait dériver le stock (R25-44). Le panneau doit d'abord proposer « Recevoir une commande ».
10. **Les lignes d'un groupe répètent** « Sortie », « Omar » et « Dépôt → Hôtel », déjà dits dans le titre du groupe (avis).
11. Relecture n° 9, n° 11 et n° 20 (phrase « il en restera », noms courts différents d'un écran à l'autre, même flèche courbe pour Retour, Annuler et Recompter) : à corriger aussi.

Rien ici ne montre un prix : c'est bien, et cela doit rester ainsi (I2 § 2, lignes 6, 7 et 9).

### 1.4 Facilité

**Gestes : cinq articles pour un chantier**

| | Aujourd'hui | Brouillon | Après les changements |
|---|---|---|---|
| Ouvrir Mouvements | 1 | 1 | 1 |
| Ouvrir la saisie | 1, à chaque article | 1 | 1 |
| Choisir le genre | 2, à chaque article | 0 ou 1 | 0 (« Charger » proposé d'office) |
| Choisir le chantier | impossible | environ 2 | 1 (chantiers de demain en tête) |
| Choisir l'article et la quantité | 3, à chaque article | 0 si la liste est juste | 0 |
| Enregistrer | 1, à chaque article | 1 | 1 |
| **Total** | **36** (1 + 5 × 7) | **5 ou 6** | **4** |

Le « 36 » part du comptage d'I2 § 3 pour un article (8 touches avec le menu) ; la multiplication est de moi. S'y ajoute, dans les trois cas, le numéro de série quand il y a un onduleur : 1 ou 2 touches.

**Comment en retirer encore**

- Un bouton « Charger » depuis la ligne du chantier, dans l'Accueil : le panneau s'ouvre déjà rempli (R4-67, R10-73).
- Dans le champ « Pour », proposer d'abord les chantiers de demain, puis les camionnettes.
- Après un scan, l'article s'ajoute tout seul à la liste (R3-63).

**Cas limites non traités**

| Cas | Ce que fait le serveur | Ce que l'écran doit montrer |
|---|---|---|
| Quantité nulle | Refuse zéro | La ligne se grise et dit « ne part pas » ; elle n'est pas envoyée |
| Plus que le stock | Refuse, en disant combien il y a | Le dire sur la ligne **avant** la validation, avec « Recevoir une commande » ou « Mettre 4 » |
| Assez en tout, pas assez au dépôt | Un transfert est refusé si le lieu de départ n'a pas assez | Nommer le lieu : « 4 au dépôt, 2 dans la camionnette de Karim » |
| Deux personnes en même temps | La seconde est refusée si le stock ne suffit plus | « Omar vient d'en sortir 24. Il en reste 6. » La liste saisie reste en place |
| Un article refusé sur cinq | Rien n'est prévu : pas d'envoi groupé | Décision : tout part, ou rien ne part. Je conseille « rien ne part » et la ligne en cause signalée (avis) |
| Article inconnu au scan | Répond « introuvable » | « Code inconnu » avec « Chercher par nom » |
| Quantité à virgule | N'accepte que des nombres entiers | Des mètres entiers pour le câble. Le manque de décimales gêne ailleurs (R25-30) |
| Grand transfert | Refusé au-delà d'un seuil réglé par la société, il faut une demande approuvée | « À faire approuver », pas une erreur |
| Réseau coupé | Un renvoi du même envoi ne crée pas de doublon | Garder la liste et réessayer (R3-76, R2-24) |
| Sans droit d'écriture ou d'export | Refuse | Bouton grisé avec sa raison, jamais une page d'erreur (I2 § 2, ligne 10) |
| Annuler après coup | Un mouvement ne se modifie et ne s'efface pour personne | Mouvement inverse. Si le matériel a déjà resservi, dire pourquoi c'est refusé |

### 1.5 Beauté

**Déjà bon, à ne pas bouger**

- Le titre du jour, puis les groupes par bon : on suit l'histoire sans chercher.
- Les chiffres alignés à droite, à largeur fixe (R13-21, R13-108, R22-031, R22-057).
- La petite image de l'article : elle aide à reconnaître (R9-P4, R22-061).
- Un seul bouton doré, qui dit ce qu'il enregistre : « Valider la sortie · 5 articles » (R9-P92, R9-P97).
- Le champ de quantité a l'air d'un champ (R9-P100).
- Le panneau à côté de la liste : on garde sa place (R13-20).

**À améliorer**

- **Plus de lignes visibles.** Neuf mouvements occupent presque tout l'écran. Trop de vide est le reproche le plus répété (R9-P78, R9-P90, R13-71, R22-001). Resserrer les lignes d'un groupe, et proposer un réglage « confort » ou « compact » (R9-P80, R22-004, R22-043).
- **En-tête figé** quand on descend (R22-027, R13-22).
- **Genres lisibles sans la couleur** : flèche vers le bas pour une entrée, vers le haut pour une sortie, double flèche pour un transfert, toujours avec le mot (R22-046, R22-048). Une même icône seulement recolorée est l'erreur courante (R22-048).
- **Pas de gris pâle** pour l'heure et le trajet (R9-P83).
- Après validation, la ligne nouvelle apparaît en tête, sans recharger toute la page (R9-P14) ni animation décorative (R22-077).

### 1.6 Les dix changements à faire, dans l'ordre

1. En haut du panneau, remplacer les trois choix par quatre : « Charger une camionnette » (choisi d'office), « Sortir », « Rendre », « Recevoir », avec un lien discret « Déclarer une casse » en dessous.
2. Pour « Charger une camionnette », écrire sous le titre « Dépôt → camionnette de l'équipe Youssef, pour Villa Idrissi » et, sous la liste, « Le total ne change pas. Le matériel sortira du stock à la pose. »
3. Dessiner l'état d'après la validation : « Camionnette chargée · 5 articles », avec « Annuler » et « Voir le bon ».
4. Mettre « Annuler » au bout de chaque ligne seule comme sur les groupes, et dessiner une paire « ligne annulée » et « annulation », toutes deux visibles et liées.
5. Écrire les transferts sans signe (« 12 déplacés »), et renommer la ligne du rail plié « Casse » au lieu de « Correction ».
6. Renommer la colonne « Reste au dépôt » en « Reste en tout », ou garder le nom et noter dans la marge que le serveur doit enregistrer le reste par lieu.
7. Dessiner une ligne en dépassement dans le panneau : quantité en rouge, icône et phrase « Il n'y en a que 5 au dépôt », avec « Mettre 5 » et « Recevoir une commande ».
8. Sous la ligne de l'onduleur, ajouter « Numéro de série : scanner ou choisir », comme au téléphone.
9. Au-dessus de la liste, ajouter une rangée « Période », « Chantier », « Personne », « Article », puis « Exporter » à droite (grisé avec sa raison sans le droit) et le lien « Voir par article ou par mois ».
10. Dans un groupe, retirer les répétitions et resserrer les lignes ; ajouter « Remis à Youssef » dans le titre du groupe, à côté de « Saisi par Omar ».

---

## 2. Écran TelSortie (téléphone)

### 2.1 Ce que la recherche confirme

- **La liste est déjà là, on coche** : R10-73, R14-103, R4-67.
- **Une seule validation pour toute la liste** : R3-48, R14-59, R14-104. Au-delà de quelques touches, on revient au papier (R14-51).
- **Le chantier est porté par l'écran**, sans rien à taper : R18-03, R25-47, R25-57.
- **La saisie au moment du geste**, pas le soir de mémoire : R14-17, R18-05, R25-46, R20-16.
- **Scanner ou chercher par nom**, au choix : R14-15, R10-55, R1-51.
- **Le numéro de série de l'onduleur demandé ici** : R20-44, R12-63.
- **Grandes cibles, une seule colonne, bouton du bas à portée de pouce** : R14-93, R13-86.
- **La promesse hors ligne** répond à une plainte très répétée : R14-53, R14-77, R3-05, R3-75.
- **Aucun prix à l'écran** : conforme à I2 § 2, ligne 9.

### 2.2 Ce qui manque

| Quoi | Où sur l'écran | Points | Serveur |
|---|---|---|---|
| L'état d'envoi : « Tout est envoyé » ou « 2 à envoyer » | Sous le titre, toujours visible | R14-65, R14-71, R2-23 | **À construire** pour cet écran : une file d'attente commune existe dans l'application, mais aucune page Stock ne s'en sert |
| « Tout est prêt » en une touche | Au-dessus de la liste | R14-59 (« tout sélectionner ») | **Partiel** : « tout chargé » existe, réservé au responsable, et ne bouge aucun stock |
| Que se passe-t-il si tout n'est pas prêt | Dans le bouton doré | R9-P92, R14-52 | **À construire** (règle à décider) |
| Taper la quantité | En touchant le chiffre | R10-62, R14-32, R13-89 | **Existe** pour le nombre ; seul l'écran manque |
| Rendre le matériel non posé | Bouton « Rendre », et un écran à lui | R3-15, R3-64, R20-39, R24-91 | **Partiel** : refusé aujourd'hui au technicien simple |
| Annuler juste après | Message qui suit la validation | R25-80 | **À construire** |
| Saisir la série autrement qu'en scannant | Dans la fenêtre de la série | R24-14, R24-15 | **Partiel** : l'écriture des séries est réservée au responsable |
| La deuxième série chez Huawei (le boîtier de communication) | Sous l'onduleur, seulement si utile | R24-18 (page d'éditeur) | **À construire** |
| Ce qui manque vraiment | Un troisième état : « Pas trouvé » | R24-88, R20-29 | **Partiel** : une case « manquant » existe dans la préparation |
| Le bon à montrer ou à envoyer | Après la validation | R3-60, R8-53 | **À construire** ; un bon imprimable n'existe que pour les transferts |

### 2.3 Ce qui est en trop ou risqué

1. **« Valider la sortie » est actif alors que 2 articles sur 5 ne sont pas prêts et que la série manque.** On ne sait pas ce qui part. C'est la plus grosse ambiguïté de l'écran.
2. **« Sortie » au lieu de « chargement »** : voir la partie 0.
3. **« Sans réseau, la sortie part dès qu'il revient. »** C'est une promesse. Si le stock a changé entre-temps, le serveur refusera, et l'équipe sera déjà partie. Il faut dessiner ce refus (R2-24 et R14-05 : doublons et comptes faux).
4. **L'image qui sert de case à cocher.** Rien ne dit qu'on peut la toucher. Une action se devine mieux avec un libellé (R22-052). C'est « Prêt / Pas encore » qui doit être le bouton.
5. **« Ajouter un article » avec une icône de scan.** Le mot et le dessin disent deux choses. Écrire « Scanner » (R9-P86).
6. **Les boutons − et + de 44 pixels** sont sous la règle des 48, et le nom de l'onduleur est à 6 pixels du « − » (relecture n° 12 et n° 13 ; R13-86, R14-93).
7. **60 mètres de câble au bouton +** : trop de touches si le nombre est faux (R14-32, R13-89).
8. **Rendre la série obligatoire** serait risqué : l'obligation seule donne de mauvaises données (R14-52), et on la contourne (R25-55, R10-55). À l'inverse, « plus tard » veut souvent dire « jamais » (R25-45, R14-17, dits par des vendeurs). Les deux avis se contredisent. Je propose de laisser partir, avec une marque visible « Série à compléter » (avis).
9. **Compter les vis et les colliers un par un** serait à éviter (R4-01, R12-39, R10-76). La liste montrée n'en contient pas : c'est bien.

### 2.4 Facilité

**Gestes : charger cinq articles, dont un onduleur**

| | Aujourd'hui | Brouillon | Après les changements |
|---|---|---|---|
| Ouvrir | 1 | 1 (« Préparer la sortie ») | 1 |
| Articles | 5 × 7 = 35 | jusqu'à 5 (« Prêt ») | 1 (« Tout est prêt ») |
| Numéro de série | impossible ici | 1 ou 2 | 1 ou 2 |
| Valider | compté plus haut | 1 | 1 |
| **Total** | **36, sans chantier ni série** | **8 ou 9** | **4 ou 5** |

« Aujourd'hui » reprend la page Mouvements du bureau, ouverte au téléphone : il n'existe pas d'écran fait pour ce geste. La page y est très longue et « Avant » s'y lit comme si c'était le mouvement (I2).

**Comment en retirer encore**

- Scanner la série de l'onduleur le marque « Prêt » en même temps : une touche de moins (dans l'esprit de R3-63).
- Garder « Prêt » pièce par pièce pour celui qui veut contrôler : « Tout est prêt » ne le remplace pas.
- Repère utile : un écran qu'on ne comprend pas en 30 secondes est sans doute trop compliqué (R14-96).

**Cas limites non traités**

| Cas | Ce que l'écran doit montrer |
|---|---|
| Quantité zéro | La ligne reste, barrée : « Ne part pas ». Le serveur refuse zéro, donc elle n'est pas envoyée |
| Plus que le dépôt | « Il n'y en a que 4 au dépôt » sur la ligne, tout de suite |
| Code inconnu | « Code inconnu », puis « Chercher par nom » et « Réessayer » (R10-51, R14-38) |
| Étiquette illisible ou local sombre | Lampe, saisie à la main, photo (R10-52, R24-15) |
| Pas de réseau | « 1 à envoyer » ; la liste est gardée même si l'application se ferme (R3-76) |
| Refus au retour du réseau | Une ligne rouge « 1 refusé : connecteurs, il en reste 10 », avec « Corriger » ; elle ne disparaît jamais toute seule |
| Double appui sur Valider | Un seul envoi : le serveur sait reconnaître un renvoi, l'écran doit lui passer la même clé (R2-24) |
| Deux personnes sur la même liste | « Karim a déjà chargé cette liste à 17 h 10 » au lieu d'un second chargement |
| Erreur vue après coup | « Annuler » dans le message, puis dans « Mes sorties » (R25-80) |
| Technicien sans droit | Aujourd'hui, un technicien simple ne peut ni cocher la préparation, ni rendre, ni écrire une série. **Il faut ouvrir ces droits, sinon l'écran ne marchera pas pour lui** |
| Bobine entamée | Dire la longueur du reste, pas seulement le total des mètres : deux restes de 50 ne font pas une longueur de 100 (R24-69, R16-06). À construire, plus tard |

### 2.5 Beauté

**Déjà bon, à ne pas bouger**

- Le chantier en grand, en haut : on sait pour qui on prépare.
- L'image, le nom, puis la quantité : l'ordre dans lequel on cherche en rayon (R9-P4, R22-063).
- Un seul bouton doré, large, en bas (R9-P97).
- « Prêt » écrit en toutes lettres à côté de sa couleur (R22-048).
- Peu de couleurs, fort contraste (R7-60, R9-P81).

**À améliorer**

- **Contours visibles** autour des boutons et des champs, pour le soleil (R14-94, R13-88).
- **« Prêt » et « Pas encore » bien différents** : fond plein avec une coche pour l'un, contour vide pour l'autre (R9-P99, R22-051). Garder la même forme sur tous les écrans (R13-57, R13-58).
- **Pas de gris pâle** pour « il en restera » (R9-P83).
- **Des écarts de 8 pixels au moins** entre deux cibles (le chiffre est un avis ; le besoin d'espace vient de R13-86).
- Pas d'animation au moment de cocher (R22-080) ; un court message suffit.
- La flèche de retour en carré blanc de 48 pixels, comme ailleurs (relecture n° 16).

### 2.6 Les dix changements à faire, dans l'ordre

1. Renommer l'écran « Charger la camionnette », sous-titre « Pour Villa Idrissi, Mohammedia · équipe Youssef · mardi 29 », et le bouton doré « Valider le chargement ».
2. Faire dire au bouton ce qui part : « Valider 3 articles », avec juste au-dessus « 2 ne partent pas : pas encore prêts ».
3. Ajouter au-dessus de la liste un grand bouton blanc « Tout est prêt ».
4. Ajouter sous le titre une ligne d'état fixe, dessinée dans trois versions : « Tout est envoyé », « 1 à envoyer », « 1 refusé, à corriger ».
5. Dessiner l'écran d'après : « Camionnette chargée · 3 articles », avec « Annuler », « Voir le bon » et « Retour à l'accueil ».
6. Faire du mot « Prêt / Pas encore » un vrai bouton de 48 pixels, et laisser l'image n'être qu'une image.
7. Passer − et + à 48 pixels, éloigner le nom, et ouvrir un grand pavé de chiffres quand on touche la quantité (en mètres pour le câble).
8. Pour l'onduleur, proposer « Scanner », « Taper le numéro » et « Prendre une photo », et montrer la marque « Série à compléter » si on continue sans.
9. Remplacer la rangée du bas de liste par deux boutons clairs : « Scanner » et « Chercher par nom ».
10. Dessiner l'écran jumeau « Rendre » : les articles chargés, « Combien reviennent ? » avec le plafond affiché, l'état « bon » ou « abîmé », et une seule validation (R3-49, R20-40).

---

## 3. Questions restées sans réponse (requêtes à lancer)

1. `van stock transfer vs job issue inventory double deduction installer software` — comment les autres évitent-ils de sortir deux fois, au chargement puis à la pose ?
2. `undo stock movement mobile app warehouse correct mistake after scan` — comment corrige-t-on une erreur au téléphone ? Rien trouvé à ce jour.
3. `bon de sortie matériel chantier modèle signature magasinier Maroc` — le papier utilisé au Maroc, ses champs, et qui signe.
4. `offline inventory app conflict insufficient stock when sync resumes` — que montre-t-on quand un envoi en attente est refusé ?
5. `câble au mètre sortie de stock touret entamé application mobile électricien` — comment note-t-on le reste d'une bobine ?
6. `pick list mobile "mark all as picked" partial pick confirm remaining UX` — que devient ce qui n'est pas prêt ?
7. `retour matériel chantier non utilisé procédure dépôt état bon abîmé chute électricien` — qui contrôle l'état, et quand ?
8. `magasinier OR installateur Maroc vocabulaire "sortie de stock" chargement camionnette darija` — quels mots l'équipe dit-elle vraiment ?

**À demander à Reda, car la recherche ne peut pas y répondre**

- La veille, le matériel est-il **chargé** dans la camionnette (il reste à la société) ou **sorti** pour de bon ?
- Un technicien simple a-t-il le droit de rendre du matériel et d'enregistrer un numéro de série tout seul ?
