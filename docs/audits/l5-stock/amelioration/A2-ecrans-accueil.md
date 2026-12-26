# A2 : accueil (Main, TelAccueil, TelAccueilTech, Plus)

Remplace, pour ces quatre écrans, `../maquettes/BRIEF-ECRANS.md`. Le lecteur de ce fichier dessine : il n'invente ni texte,
ni chiffre, ni bouton.

**Lu** : BRIEF-A2, A2-DECISIONS, A1-accueil, A1-manques, R26, R31, RELECTURE-1, les images et sources du brouillon 0, I1, I2, I3,
le contrat de sortie. `V1-constats-serveur.md` n'existe pas encore : rien ici ne s'appuie dessus.

**Moment dessiné, le même pour les quatre écrans** : lundi 28 décembre 2026, 08:40, dépôt de Casablanca, premier comptage
terminé. Toutes les personnes, sociétés et quantités sont des exemples.

**Conventions**
- « » entoure un texte exact. Tout ce qui est hors « » est une consigne et ne se dessine pas.
- Tailles : 24 px pour le titre de carte principal, 20, 17, 14, 13. Jamais plus de cinq par écran.
- Les points Rxx sont des résumés de recherche, pas des citations vérifiées à la source.
- « Doré » : fond `#e2b54a`, texte `#0c1335`. Un seul par écran. « Contour » : fond blanc, bord visible, texte bleu nuit.
- Un état se dit toujours par une forme, un mot et une couleur ensemble.

---

## Main (bureau, « Aujourd'hui », pour le gérant)

**But** : en dix secondes, savoir ce qui coince, ce qui se passe aujourd'hui et ce qu'il faut décider.
**Question** : « Qu'est-ce que je dois régler ce matin ? »

### Contenu, zone par zone

Cadre 1440 × 900. Zone utile : gauche 120, haut 88, largeur 1304, hauteur 796.

**1. Bandeau** : `[[bandeau:Aujourd'hui|Lundi 28 décembre · chiffres de 08:40|]]` et `[[rail:Aujourd'hui]]`. Pas de bouton dans le
bandeau. Sa recherche est la seule de l'écran.

**2. Carte de gauche, « À faire, par urgence »** : x 120, y 88, largeur 800, hauteur 796, marge intérieure 20.
Titre « À faire, par urgence » (20 px, 40 de haut). Puis trois groupes : un intertitre de 28 px de haut (14 px, gras), puis des
lignes de 88 px. Chaque ligne : dessin de 56 px, titre (17 px, gras), une phrase (14 px), le geste à droite (44 px de haut). La phrase peut
tenir sur deux lignes.

| Groupe | Dessin | Titre | Phrase | À droite |
|---|---|---|---|---|
| « En retard » (brique, icône alerte) | pompe | « 1 pompe OSP 7,5 CV, chez Pompes du Sud » | « Attendue jeudi 24 : 4 jours de retard. » | bouton contour « Relancer » |
| « Aujourd'hui » | panneau et onduleur | « Livraison d'Atlas Solaire » | « 72 panneaux Jinko 710 Wc, 2 onduleurs Deye 12 kW. Omar reçoit. » | bouton contour « Voir la livraison » |
| « Aujourd'hui » | icône camion | « Charger pour Villa Idrissi, Mohammedia » | « Pose demain, Équipe Youssef. Commencé par Omar : 3 articles prêts sur 5. » | bouton contour « Voir le chargement » |
| « Aujourd'hui » | rail et câble | « Retour de l'Équipe Hamza à ranger » | « Usine Atlas Plast : 6 rails, 40 m de câble. Omar s'en occupe. » | rien |
| « Demain et après » | icône coche, vert | « Hôtel Al Kasbah, Marrakech » | « Mardi 29, Équipe Karim. Déjà chargé. » | mot vert « Chargé » avec la coche |
| « Demain et après » | coffret | « Riad Fassi, Fès : il manque 1 coffret AC » | « Pas encore commandé. Commandé ce matin, il arriverait mercredi 30, le jour du départ. » | mot brique « Il en manque 1 » avec l'alerte |
| « Demain et après » | crochet | « Livraison de Métal Toiture » | « Mercredi 30 : 200 crochets de toit pour tuile. » | rien |

Hauteurs : 20 + 40 + 3 × 28 + 7 × 88 + 20 = 780, pour 796 disponibles.

**3. Carte de droite, en haut, « À commander »** : x 936, y 88, largeur 488, hauteur 548, marge 20.
- Titre « À commander » (20 px), dessous « 4 articles. On remonte à deux fois le seuil. » (13 px). 52 de haut.
- Intertitre « Électro Casa · livre en 2 jours » (14 px gras, 28 de haut).
  - Câble (84 de haut) : « Câble solaire 6 mm² noir » ; « 160 m disponibles, seuil 300 m, 0 en route » ; « Il manque 440 m, vendu par
    rouleau de 500 m » ; à droite « 500 m ».
  - Coffret (64 de haut) : « Coffret AC 63 A » ; « Il en manque 2, seuil 4, 0 en route » (« Il en manque 2 » en brique) ; à droite « 10 ».
- Intertitre « Atlas Solaire · livre en 5 jours » (28 de haut).
  - Onduleur (64) : « Onduleur réseau Huawei 6 kW » ; « 1 disponible, seuil 3, 0 en route » ; à droite « 5 ».
  - Batterie (64) : « Batterie Dyness 5,12 kWh » ; « 2 disponibles, seuil 4, 0 en route » ; à droite « 6 ».
- Ligne calme (44 de haut, 13 px, icône camion) : « 3 autres sont bas, mais déjà en route : onduleur Deye, pompe OSP, crochet de toit. »
- **Bouton doré** pleine largeur, 48 px : « Relire les 2 commandes ». Dessous, 13 px : « Rien ne part sans vous. Vous pouvez tout modifier. »

Dessin de 44 px devant chaque article ; nom en 14 px gras, calcul en 13 px, quantité en 20 px Archivo.
Hauteurs : 20 + 52 + 28 + 84 + 64 + 28 + 128 + 44 + 56 + 28 + 16 = 548.

**Calculs** (cible = deux fois le seuil, moins le disponible, moins ce qui est en route) :
câble 600 − 160 = 440, arrondi au rouleau : 500 ; coffret 8 + 2 manquants = 10 ; onduleur 6 − 1 = 5 ; batterie 8 − 2 = 6.

**4. Carte de droite, en bas, « À vérifier »** : x 936, y 652, largeur 488, hauteur 232, marge 16.
- Titre « À vérifier » (20 px, 36 de haut).
- Ligne 1 (68 de haut, toute la ligne se touche, flèche à droite) : « Comptage de l'allée B : 2 écarts » ; « 9 articles comptés sur 12, par
  Omar. À valider quand il aura fini. »
- Ligne 2 (68, se touche) : « Demande de l'Équipe Youssef » ; « 1 coffret AC pour Boulangerie Nour. Déjà compris dans les 10 à commander. » (deux lignes permises)
- Ligne calme (28, 13 px, coche) : « Aucune sortie à vérifier. »

Hauteurs : 16 + 36 + 2 × 68 + 28 + 16 = 232. Carte 3 + espace + carte 4 : 548 + 16 + 232 = 796.

**Commandes visibles, hors menu et recherche commune : 6** (Relancer, Voir la livraison, Voir le chargement, Relire les 2 commandes,
les deux lignes « À vérifier »). Avec la recherche : 7, la limite du contrat K7.

**Où mène chaque geste** : Relancer → message prêt à relire, puis « Relancée le … par … » ; Voir la livraison → `Reception` ;
Voir le chargement → `Mouvements`, panneau « Charger une camionnette » ; Relire les 2 commandes → `Achats` ; comptage → `Inventaire` ;
demande → la demande, avec « Commander » ou « Refuser ».

### États à montrer dans la planche
Dessiné : le matin chargé ci-dessus.

États à dessiner plus tard :
- Premier comptage pas fini : la carte « À commander » cède la place à « 12 articles comptés sur 64. Les quantités seront sûres quand tout sera
  compté. » et au bouton doré « Continuer le démarrage ». Aucun chiffre de santé.
- Rien à régler : « Rien à régler ce matin. » et la prochaine date connue. Aucun bouton doré.
- Recherche : article trouvé, article à zéro (« 0 en stock »), article inconnu (« Aucun article à ce nom »), numéro de série (ouvre `Numero`).
- Commandes parties : « Partie par WhatsApp à 08:52, par Reda » ou « Pas partie : à renvoyer ».
- Sortie au-delà du disponible : ligne « À vérifier » avec qui, quand, quel chantier, combien.
- Une carte ne se charge pas : « À commander n'a pas pu se charger · Réessayer ». Les autres cartes restent.
- Droit manquant : « Vous n'avez pas accès aux commandes. » Jamais une carte vide ni un zéro.
- Plus de cinq lignes à vérifier : cinq lignes, puis « Voir les 3 autres ».
- Batterie à recharger bientôt ; livraison reçue mais pas rangée ; réclamation qui traîne chez un fournisseur.

### Pourquoi
- Ranger par urgence, les retards d'abord : R21-01, R26-01 à 07, A1 changement 1.
- Une liste par jour, sans pastille sur chaque article : R26-08 à 13.
- Des exceptions courtes, pas des totaux : R21-06. La valeur du stock n'y est jamais : règle commune 10.
- Dire qui s'en occupe : R26-18 à 27.
- Calcul écrit sous chaque proposition, correction par un humain : R19-89, R19-92.
- Les articles bas mais déjà en route sont nommés, pour éviter une seconde commande : avis.
- Doré sur « Relire les 2 commandes » et non sur la première ligne : c'est la seule décision que le gérant est seul à prendre, et le Riad Fassi en
  dépend. Relancer un fournisseur ou recevoir peut se faire par un autre. Avis.
- « Aucune sortie à vérifier » : décision de Reda n° 4 (on laisse passer, donc l'écran dit où cela se voit).

### Ce que cela demande au serveur
- Une seule réponse pour tout l'écran « Aujourd'hui » : **à construire**.
- Commandes en retard : **existe** (`bons-commande-fournisseur/en-retard/`) ; nombre de jours : **à construire**.
- Livraisons attendues par jour : **à construire**.
- Chantiers à charger, équipe, lignes : **existe** (`installations/chantiers/materiel/`).
- Articles à commander et quantité : **existe** (`produits/a-reapprovisionner/`, cible moins disponible moins en commande) ; aujourd'hui les
  brouillons comptent comme « en commande » : **partiel**, ne garder que les commandes envoyées.
- Arrondi au rouleau : **partiel** (les conditionnements existent ; leur usage dans cette proposition n'a pas été trouvé).
- Délai du fournisseur et date d'arrivée estimée : **non vérifié**.
- Demandes de l'équipe : **existe** pour le gérant (`demandes_terrain`) ; « déjà compris dans les 10 » : **à construire**.
- « Commencé par Omar, 3 sur 5 » : **à construire**.
- Écarts d'un comptage en cours : **partiel** (sessions d'inventaire réservées à l'administrateur).
- Retour à ranger : **partiel** (validation d'un retour côté serveur, aucun écran ne l'appelle).
- Liste « à vérifier » : **à construire**.

### Gestes
- Savoir ce qui manque : **0** (aujourd'hui 2 touches et une frappe).
- Commander chez deux fournisseurs : 1 (Relire) + 1 envoi par fournisseur = **3 en tout** (aujourd'hui 3 à 4 par article, sans envoi réel). L'envoi
  dépend de l'écran `Achats`.
- Relancer un retard : **2** (Relancer, envoyer).

### Changements de A1
| A1 | Sort | Raison |
|---|---|---|
| 1. Ranger par urgence, doré sur la première ligne | Repris autrement | Ordre repris ; le doré va à la seule décision réservée au gérant |
| 2. Chaque chiffre ouvre ses lignes | Repris en partie | Avec plus de sept commandes, l'écran dépasse K7. Les lignes d'articles s'ouvrent dans `Achats` |
| 3. Une seule recherche | Repris autrement | On garde celle du bandeau, au même endroit partout, et on retire le grand bloc bleu |
| 4. Retirer la valeur et « sans souci », cinq exceptions au plus | Repris | Deux exceptions vraies ce matin ; les autres sont dans les états |
| 5. Dire vrai sur les commandes | Repris | « Pas encore commandé », envoi réel dans les états |
| 6. Montrer le calcul, quantité modifiable, « ne plus proposer » | Repris autrement | Calcul ici ; modification et « Pas cette fois » dans `Achats` |
| 7, 8. Tuiles et « Rendre » | Sans objet au bureau | Voir TelAccueil |
| 9. Mauvais jours | Repris en états | Une seule image par planche |
| 10. Cinq tailles, boutons de 44 px | Repris | « Relancer » à 44 px |
| Manques : livré pas rangé, batteries, réclamation qui traîne | Repris en états | Aucun cas dans les données d'exemple |
| Manque : camionnettes à recharger | Écarté | Le chargement se fait par chantier ; le fonds permanent est petit (R31-61 à 66) |
| Manque : chantier prêt, matériel pas promis | Écarté ici | Cela se règle dans Chantiers |
| Manque : sept jours à venir | Repris en partie | « Demain et après » montre les départs et livraisons connus |
| Manque : qui s'en occupe, heure des chiffres | Repris | « Omar reçoit », « chiffres de 08:40 » |
| Un seul message par jour (R21-82) | Écarté de l'écran | C'est un réglage d'envoi, pas un dessin |

**Relecture 1** : n° 5 corrigé (« Pas encore commandé… »), n° 6 (l'écran Plus existe), n° 7 (valeur retirée).

---

## TelAccueil (téléphone, pour le magasinier)

**But** : lancer le bon geste sans chercher, le plus pressé d'abord.
**Question** : « Je commence par quoi ? »

### Contenu, zone par zone
Cadre 390 × 844, marges de 16, largeur utile 358. Magasinier : Omar.

1. **En-tête**, y 16 à 68 : « Bonjour Omar » (20 px) ; dessous, icône nuage et « Tout est envoyé · chiffres de 08:40 » (14 px, vert foncé `#1e7a57` pour
   l'icône, texte `#4a5072`).
2. **Recherche**, y 80 à 132 : champ de 250 × 52 « Article ou numéro de série », puis bouton contour de 100 × 52, icône et mot « Scanner » (14 px).
3. **Quatre tuiles**, deux par deux, 173 × 72, écart 12 : y 144 à 216 et 228 à 300. Dessin ou icône à gauche (36 px), 10 px d'écart, puis le mot
   (17 px gras) et une ligne (13 px).
   - « Charger » ; « chantier ou non » (icône camion)
   - « Recevoir » ; « commande ou non » (icône boîte)
   - « Rendre » ; « bon ou abîmé » (icône retour)
   - « Compter » ; « 9 sur 12 » (icône liste)
4. **Titre** « À faire, par urgence » (17 px gras), y 314 à 340.
5. **Cinq lignes de 68 px**, y 344 à 684, séparées par un filet. Dessin de 40 px, titre (17 px), phrase (14 px), flèche à droite.
   Toute la ligne se touche.

| Dessin | Titre | Phrase |
|---|---|---|
| pompe | « Pompe OSP 7,5 CV » | « En retard de 4 jours · le bureau relance » (« En retard de 4 jours » en brique, icône alerte) |
| panneau | « Recevoir Atlas Solaire » | « Aujourd'hui · 72 panneaux, 2 onduleurs » |
| icône camion | « Charger Villa Idrissi » | « Pose demain · 3 prêts sur 5 » |
| rail | « Ranger le retour de Hamza » | « Aujourd'hui · 6 rails, 40 m de câble » |
| coffret | « Riad Fassi » | « Mercredi 30 · il manque 1 coffret AC » (« il manque 1 » en brique) |

6. **Bouton doré**, y 704 à 760, 358 × 56 : « Recevoir Atlas Solaire ».
7. **Onglets** : `[[onglets:Accueil]]`, y 780 à 844.

Largeur des tuiles : 16 + 173 + 12 + 173 + 16 = 390. Hauteur des lignes : 344 + 5 × 68 = 684. Tailles : 20, 17, 14, 13. Aucun prix.

**Règle du bouton doré** : il porte la première ligne que le magasinier peut faire lui-même. Le retard de la pompe se relance au bureau, donc le
doré va à la livraison. Il change quand la livraison est reçue.

**Où mène chaque geste** : Charger → choix « Pour un chantier » ou « Sans chantier : dépannage, comptoir » puis `TelCharger` ; Recevoir → les
livraisons attendues, puis « Sans commande », puis `TelReception` ; Rendre → `TelRendre` ; Compter → `TelComptage` ; lignes et doré → le même écran,
déjà rempli ; pompe et Riad Fassi → détail à lire.

### États à montrer dans la planche
Dessiné : tout est envoyé, matin chargé.

États à dessiner plus tard :
- Envoi en attente : « 2 à envoyer » ; sans réseau : « Sans réseau : gardé sur le téléphone ».
- Envoi refusé : « 1 geste refusé · Voir », avec la raison et ce qui reste à faire. Rien n'est perdu.
- Juste après un geste : « Enregistré · Annuler ».
- Déjà pris : « commencé par Karim, 3 sur 5 · Reprendre ». Jamais un verrou sans issue.
- Déjà fait par un collègue : « Reçu par Karim à 09:10 ».
- Rien à faire : « Rien de prévu aujourd'hui. » Les tuiles restent, pas de bouton doré.
- Plus de cinq lignes : « Voir les 3 autres ».
- Premier comptage pas fini : « 12 articles comptés sur 64 », doré « Continuer le comptage ».

### Pourquoi
- Garder les quatre tuiles ET une liste courte : la recherche ne tranche pas entre les deux (R26, question 5). À essayer avec le vrai magasinier.
- Tuile = geste libre, ligne = tâche précise : une simple sortie ne doit pas exiger un document (R25-14).
- « Charger » : décision de Reda n° 1. « Rendre » et l'état bon ou abîmé : décision n° 3, R20-39.
- Dessin réel et mot court : R26-39 à 43.
- État d'envoi et heure des chiffres : R21-48. « Annuler » après le geste : R25-80.
- Pas de message d'erreur bloquant à zéro : décision n° 4, R26-44 à 53.

### Ce que cela demande au serveur
- Rôle Magasinier (reçoit, charge, sort, rend, compte, sans prix) : **à construire**.
- Liste du jour rangée par urgence pour ce rôle : **à construire**.
- Chantiers à charger : **existe** ; « 3 prêts sur 5 » et qui a commencé : **à construire**.
- Charger d'un coup plusieurs articles vers une camionnette : **partiel** (transfert existant, un article à la fois à l'écran).
- Retour à ranger : **partiel**. Comptage ouvert au magasinier : **à construire** (aujourd'hui administrateur seul).
- File d'envoi du téléphone pour les gestes de stock : **non vérifié**.

### Gestes
- Savoir si on l'a : **1** et la frappe, ou 1 scan (aujourd'hui 3 et la frappe).
- Recevoir une commande conforme : **2** (doré, valider ; aujourd'hui 6).
- Charger un chantier : 1 (ligne) + 1 par article + 1 (valider) ; aujourd'hui 10 par article transféré.
- Compter : 1 pour reprendre.

### Changements de A1
| A1 | Sort | Raison |
|---|---|---|
| 1. Ordre par urgence, livraison avant Villa Idrissi, doré sur la première ligne | Repris | Première ligne faisable par lui |
| 2. Chiffres qui s'ouvrent | Repris | Toute ligne se touche |
| 3. Une seule recherche | Repris | Un champ, un scan, les deux facultatifs |
| 4. Pas de valeur | Repris | Aucun prix au téléphone |
| 5. Dire vrai sur les commandes | Repris | « le bureau relance » : ce n'est pas son geste |
| 6. Calcul des commandes | Sans objet | Le magasinier ne commande pas |
| 7. Une entrée par tâche, carte bleue retirée | Repris | La carte et le bouton disaient la même chose |
| 8. « Rendre » réel | Repris | Ouvre `TelRendre` |
| 9. Mauvais jours | Repris en états | Une image par planche |
| 10. Cinq tailles, « Scanner » assez grand | Repris | Quatre tailles, bouton de 52 px |
| Réduire « Bonjour Omar » | Repris | 20 px |

**Relecture 1** : n° 14 corrigé (10 px entre dessin et mot), n° 15 (« Rendre » ouvre son écran).

---

## TelAccueilTech (téléphone, pour le technicien)

**But** : savoir ce qu'il emporte, le charger, et dire ce qui manque, sans voir ni prix ni gestion.
**Question** : « J'ai tout pour demain ? »

### Contenu, zone par zone
Cadre 390 × 844, marges de 16. Technicien : Youssef.

1. **En-tête**, y 16 à 68 : « Bonjour Youssef » (20 px) ; dessous, icône nuage et « Tout est envoyé · chiffres de 08:40 » (14 px).
2. **Recherche**, y 80 à 132 : champ de 250 × 52 « Est-ce qu'on l'a ? » ; bouton contour de 100 × 52 « Scanner ».
3. **Carte « Aujourd'hui »**, y 144 à 240 (96 de haut, marge 12) : « Aujourd'hui » (13 px, 18) ; « Boulangerie Nour » (17 px gras, 24) ;
   « Visite avant la pose : rien à charger. » (14 px, 20).
4. **Carte « Demain »**, y 252 à 524 (272 de haut, marge 12) :
   - « Demain, mardi 29 » (13 px, 18)
   - « Villa Idrissi, Mohammedia » (17 px gras, 24)
   - « Commencé par Omar : 3 prêts sur 5. Tout est là. » (14 px, 26)
   - cinq lignes de 36 px, dessin de 28 px, texte en 14 px, état à droite :
     - « 10 panneaux Jinko 710 Wc » : coche verte et « Prêt »
     - « 1 onduleur Huawei 6 kW » : rond vide et « À prendre »
     - « 8 rails aluminium 4,20 m » : « Prêt »
     - « 24 crochets de toit pour tuile » : « Prêt »
     - « 60 m de câble 6 mm² noir » : « À prendre »
   - Hauteurs : 12 + 18 + 24 + 26 + 5 × 36 + 12 = 272. Les lignes se lisent, elles ne se touchent pas ici.
5. **Deux boutons contour**, 173 × 64, y 536 à 600 : « Rendre » (icône retour) ; « Demander au bureau » (icône message, deux lignes de texte permises, 14 px gras).
6. **Ligne « Votre demande »**, y 612 à 676, se touche : « Votre demande : 1 coffret AC » (14 px gras) ; « Pour Boulangerie Nour · reçue par le bureau, pas encore
   commandé » (13 px, deux lignes si besoin).
7. **Bouton doré**, y 704 à 760, 358 × 56 : « Reprendre le chargement · 2 à prendre ».
8. **Onglets** : `[[onglets:Accueil]]`, y 780 à 844.

Aucun prix, aucune livraison, aucun fournisseur, aucun chantier d'une autre équipe.

**Où mène chaque geste** : doré → `TelCharger` pour Villa Idrissi (il valide seulement le chargement de ses chantiers) ; Rendre → `TelRendre`, avec ses
chantiers seulement ; Demander → article, quantité, chantier déjà rempli, puis « Envoyée au bureau » ; recherche → `TelProduit`, sans prix.

### États à montrer dans la planche
Dessiné : rien à charger aujourd'hui, chargement de demain commencé par un collègue.

États à dessiner plus tard :
- Il manque quelque chose : « Il manque 1 coffret AC · Demander au bureau » dans la carte du chantier.
- Tout est chargé : « Chargé par Youssef à 16:20 ». Le doré devient « Rendre du matériel » après la pose.
- Aucun chantier : « Aucun chantier aujourd'hui ni demain. » Recherche, Rendre et Demander restent.
- Sans réseau : « Sans réseau : gardé sur le téléphone ». La demande au bureau le dit clairement si elle n'est pas partie.
- Demande refusée : la raison du bureau, en une phrase.
- Droit manquant : « Vous ne pouvez pas valider ce chargement : il est à l'Équipe Karim. »
- Sa camionnette : ce qu'elle contient, une fois les lieux séparés à l'écran.

### Pourquoi
- Le technicien valide le chargement de son chantier et rend ; aucun prix : décision de Reda n° 2.
- Charger par chantier, geste principal : R31-61 à 66, R14-102.
- Il demande, il ne commande pas : R21-89, R21-93. La demande a un retour visible, sinon il rappelle au téléphone : avis.
- « Commencé par Omar » plutôt qu'un verrou : R26-18 à 27.
- Un droit manquant se dit : R21-97.
- « Ma camionnette » n'est pas dessinée : un contenu inventé brouillerait le partage 136 au dépôt et 12 chez Hamza. Avis.

### Ce que cela demande au serveur
- Ses chantiers à charger, chacun dans sa portée : **existe** (`a_charger`, seule partie servie au technicien).
- Chantiers du jour sans rien à charger : **partiel** (dans « Ma journée », pas dans cette réponse).
- Valider le chargement de son chantier : **à construire** (droit et geste groupé).
- Rendre : **partiel** côté serveur, aucun écran.
- Demander : **partiel**. L'écran « Il me manque du matériel » et la route existent, mais l'écriture est gardée par `IsResponsableOrAdmin` : un technicien
  sans droit d'écriture sur ce module est refusé. Le droit est à ouvrir pour lui.
- Suivi de sa demande (« reçue », « commandée ») : **partiel**, les états existent ; leur lecture par le technicien n'est pas vérifiée.

### Gestes
- Finir le chargement de demain : 1 (doré) + 2 articles + 1 (valider) = **4, dont 2 hors articles** (aujourd'hui impossible pour lui ; cible 3).
- Savoir si on l'a : **1** et la frappe.
- Demander : 1 (Demander) + 1 (article) + 1 (envoyer) = **3**, quantité à part.
- Rendre : 1 pour ouvrir.

### Changements de A1
| A1 | Sort | Raison |
|---|---|---|
| 1. Ordre par urgence | Repris autrement | Deux jours, dans l'ordre du calendrier |
| 2, 3. Chiffres et recherche | Repris | Une recherche ; le détail est dans `TelCharger` |
| 4, 5, 6. Valeur, commandes, calcul | Sans objet | Le technicien ne voit ni prix ni fournisseur |
| 7. Une entrée par tâche | Repris | Un doré, deux boutons |
| 8. « Rendre » | Repris | Décision n° 2 |
| 9. Mauvais jours | Repris en états | Une image par planche |
| 10. Une version par rôle | Repris | Cet écran |
| Manques : mes chantiers, Demander, Rendre | Repris | Tous à l'écran |
| Manque : ma camionnette | Reporté en état | Voir Pourquoi |

---

## Plus (bureau, pour le gérant)

**But** : retrouver ce qui sert rarement, sous un nom que tout le monde comprend.
**Question** : « Où est passé ce que j'avais avant ? »

### Contenu, zone par zone
Cadre 1440 × 900, zone utile 1304 × 796.

**1. Bandeau** : `[[bandeau:Plus|Ce qui sert de temps en temps. Rien n'a été supprimé.|]]` et `[[rail:Plus]]`.

**2. Quatre colonnes** de 314 px, écart 16 (4 × 314 + 3 × 16 = 1304), à partir de y 88. Chaque groupe est une carte : titre (17 px gras) dans 44 px,
puis des lignes de 48 px, puis 12 px de marge basse. Chaque ligne se touche : nom (14 px gras), explication (13 px), flèche. Espace entre deux cartes : 16.
« Cadenas » : icône bouclier et mot « Réservé » à droite.

**Colonne 1**

« Démarrer et importer » (4 lignes)
- « Démarrage guidé » : « Reprendre une étape, quand vous voulez »
- « Importer un tableur » : « Articles et quantités d'un coup »
- « Lire un document fournisseur » : « À partir d'une photo ou d'un fichier »
- « Sortir la liste » : « Vos articles dans un tableur »

« Articles » (8 lignes)
- « Catégories et marques » : « Ranger les articles par famille »
- « Kits » : « Plusieurs articles vendus ensemble »
- « Unités d'achat » : « Rouleau, carton, palette »
- « Étiquettes » : « À imprimer et à coller »
- « Fiches à compléter » : « Ce qui manque avant un devis »
- « Fiches techniques » : « Les documents des fabricants »
- « Remplacer un article » : « Quand un modèle n'existe plus »
- « Articles archivés » : « Les revoir ou les remettre »

**Colonne 2**

« Fournisseurs et factures » (7 lignes)
- « Fournisseurs » : « Coordonnées, délais, historique »
- « Papiers des fournisseurs » : « Ce qui est à jour ou expiré »
- « Modèles de commande » : « Pour ce que vous rachetez souvent »
- « Factures » : « Reçues, à payer, payées »
- « Paiements » : « Ce qui a été réglé, et quand »
- « Retours et avoirs » : « Matériel rendu au fournisseur »
- « Remises de fin d'année » : « Ce que le fournisseur vous doit »

« Dépôt organisé » (6 lignes)
- « Vue du dépôt » : « Ce qui attend, d'un coup d'œil »
- « Casiers » : « Où chaque article est rangé »
- « Poste de scan » : « Enchaîner les gestes au lecteur »
- « Préparation groupée » : « Plusieurs chantiers en un passage »
- « Quais et rendez-vous » : « Les camions attendus »
- « Colis et expéditions » : « Ce qui part par transporteur »

**Colonne 3**

« Qualité et pertes » (3 lignes)
- « Lots et dates » : « Ce qui périme en premier »
- « Rappels et mises de côté » : « Un lot à retirer ou à bloquer »
- « Pertes de la période » : « Casse, vol, erreurs »

« Prévoir » (2 lignes)
- « Prévisions et articles qui dorment » : « Ce qui part vite, ce qui ne part pas »
- « Saisons » : « Un seuil différent selon le mois »

« Stock chez les autres » (2 lignes)
- « Déposé chez un client » : « À vous, mais chez lui »
- « Accès pour un dépôt extérieur » : « Un lien, son solde seulement », cadenas « Réservé »

**Colonne 4**

« Valeur du stock », avec sous le titre « Visible par vous seulement » (13 px) (titre : 60 px de haut ; 3 lignes ; aucun montant à l'écran)
- « Valeur aujourd'hui ou à une date » : « Par lieu, au coût moyen »
- « Valeur de fin d'année » : « Figée pour vos comptes »
- « Corriger un coût moyen » : « Avec une trace de la correction »

« Réglages » (3 lignes)
- « Réglages des achats » : « Validation et habitudes de commande »
- « Codes-barres » : « Comment lire ceux de vos fournisseurs »
- « Qui a le droit de quoi » : « Gérant, magasinier, technicien »

Carte claire sans flèche, « Vous cherchez… » (17 px, 44 de haut), quatre phrases de 14 px, 40 px chacune, 12 de marge basse :
- « Commandes et réceptions : dans Achats. »
- « Transferts, entrées, sorties : dans Mouvements. »
- « Comptages : dans Inventaire. »
- « Un numéro de série : dans la recherche, en haut. »

**Hauteurs** (une carte = 44 + 48 par ligne + 12) : colonne 1 : 248 + 16 + 440 = 704. Colonne 2 : 392 + 16 + 344 = 752. Colonne 3 : 200 + 16 + 152 + 16 + 152 = 536.
Colonne 4 : (60 + 144 + 12 = 216) + 16 + 200 + 16 + (44 + 160 + 12 = 216) = 664. Toutes sous 796.

**Bouton doré : aucun.** Rien ici n'est à faire aujourd'hui ; un bouton doré mentirait. Tailles : 17, 14, 13, plus le bandeau.

### États à montrer dans la planche
Dessiné : l'écran complet du gérant, premier comptage terminé.

États à dessiner plus tard :
- Premier comptage pas fini : « Démarrage guidé » porte « 12 articles comptés sur 64 » et le bouton doré « Continuer ».
- Magasinier : les groupes « Valeur du stock », « Fournisseurs et factures » et « Réglages » disparaissent ; une ligne dit « Le gérant voit d'autres rubriques. »
- Rubrique ouverte par un ancien lien sans le droit : « Réservé au gérant. »
- Une rubrique porte un chiffre seulement s'il demande un geste (« 2 papiers expirés »).
- Au téléphone, l'onglet « Plus » : aucune planche n'est prévue, à décider.

### Pourquoi
- Ranger, jamais supprimer : D-ASTK-4 et le point « ne pas changer » n° 29.
- « Trop de pages à parcourir » est un reproche connu : R18-80. D'où un seul endroit et des groupes.
- Pas de champ de recherche ici : une seule recherche dans le logiciel, et les 38 lignes tiennent sans dérouler. Avis.
- Pas de sixième entrée au menu : A1-manques et K7.
- Dire où sont passés les écrans repris ailleurs : avis.

### Où va chaque écran existant
Les 27 entrées du menu actuel, dans l'ordre :

| Aujourd'hui | Demain | Où |
|---|---|---|
| Produits | Produits | menu |
| Catégories & marques | Catégories et marques | Plus, Articles |
| Fournisseurs | Fournisseurs | Plus, Fournisseurs et factures |
| Mouvements | Mouvements | menu |
| Conformité fournisseurs | Papiers des fournisseurs | Plus, Fournisseurs et factures |
| Commandes fournisseur | Achats | menu |
| Modèles de commande | Modèles de commande | Plus, Fournisseurs et factures |
| Réceptions fournisseur | Réception, ouverte depuis Achats | menu |
| Factures fournisseur | Factures | Plus, Fournisseurs et factures |
| Retours fournisseur | Retours et avoirs | Plus, Fournisseurs et factures |
| Paiements fournisseur | Paiements | Plus, Fournisseurs et factures |
| Import OCR | Lire un document fournisseur | Plus, Démarrer et importer |
| Lots (FEFO) | Lots et dates ; numéro de série dans la recherche | Plus, Qualité et pertes |
| Inventaires annuels | Valeur de fin d'année | Plus, Valeur du stock |
| Revalorisations | Corriger un coût moyen | Plus, Valeur du stock |
| Conditionnements | Unités d'achat | Plus, Articles |
| Nomenclatures (kits) | Kits | Plus, Articles |
| Tableau de bord entrepôt | Vue du dépôt | Plus, Dépôt organisé |
| Casiers | Casiers | Plus, Dépôt organisé |
| Poste scanner | Poste de scan | Plus, Dépôt organisé |
| Picking | Préparation groupée ; comptages tournants dans Inventaire | Plus, Dépôt organisé |
| Quais et rendez-vous | Quais et rendez-vous | Plus, Dépôt organisé |
| Expéditions | Colis et expéditions | Plus, Dépôt organisé |
| Qualité et rappels | Rappels et mises de côté | Plus, Qualité et pertes |
| Consignation | Déposé chez un client | Plus, Stock chez les autres |
| Remises arrière (RFA) | Remises de fin d'année | Plus, Fournisseurs et factures |
| Dépôts tiers (3PL) | Accès pour un dépôt extérieur | Plus, Stock chez les autres |

Ce qui n'avait pas d'entrée de menu :

| Aujourd'hui | Demain |
|---|---|
| Pilotage : ruptures et commandes proposées | Aujourd'hui et Achats |
| Pilotage : prévisions, rotation | Prévisions et articles qui dorment |
| Pilotage : dates de péremption | Lots et dates |
| Fiches à compléter avant devis | Fiches à compléter |
| Valorisation, valeur à une date | Valeur aujourd'hui ou à une date |
| Pertes de la période | Pertes de la période |
| Transférer | Mouvements, « Charger une camionnette » |
| Inventaire physique, sessions d'inventaire (Paramètres) | Inventaire |
| Profils saisonniers | Saisons, et la fiche de l'article |
| Archivés, export, import, étiquettes et cartes | Articles archivés, Sortir la liste, Importer un tableur, Étiquettes |
| Scanner | la recherche du bandeau |
| Règles de codes-barres | Codes-barres |
| Calcul d'un kit (Paramètres) | Kits |
| Remplacement de composant (Paramètres) | Remplacer un article |
| Fiches techniques (Paramètres) | Fiches techniques |
| Paramètres, Achats | Réglages des achats ; l'original reste dans Paramètres |
| Fiche complète d'un fournisseur et ses liens | Fournisseurs, en ouvrant un fournisseur |
| Pages publiques (borne du quai, dépôt extérieur, lien fournisseur) | Inchangées, hors menu |

Les interrupteurs des relances restent dans Paramètres. « Matériel » reste dans Chantiers.

### Ce que cela demande au serveur
- Écrans existants : **existe**, ils sont seulement renommés et regroupés. Les anciennes adresses doivent continuer à répondre.
- « Démarrage guidé » et son avancement : **à construire**.
- « Qui a le droit de quoi » : **partiel** (les rôles existent, le Magasinier non).
- Saisons et prévisions en pages à part : **partiel** (elles vivent aujourd'hui dans la fiche et dans un panneau).

### Gestes
- Ouvrir une rubrique rare : **2** (Plus, la rubrique). Aujourd'hui 1, mais dans un menu de 27 entrées ; ou 2 quand c'est caché dans un panneau.

### Changements de A1
| A1 | Sort | Raison |
|---|---|---|
| Contenu de « Plus » : démarrage et import, kits, étiquettes, consignations, casiers, réglages | Repris et complété | Les 27 entrées et les panneaux cachés ont une place |
| Pas de sixième entrée de menu | Repris | K7 |
| Droit manquant dit clairement (R21-97) | Repris en état | Magasinier et ancien lien |
| 4. Aucune valeur affichée | Repris | Le groupe mène aux montants, il n'en montre pas |
| 10. Cinq tailles, cibles de 44 px | Repris | Trois tailles, lignes de 48 px |
| Autres changements (1, 2, 3, 5 à 9) | Sans objet | Écran de rangement, sans tâche du jour |

**Relecture 1** : n° 6 corrigé, l'entrée « Plus » a maintenant son écran.

---

## À régler avec les autres écrans

1. **Conflit de chiffres.** Le matériel chargé reste à la société (décision n° 1). Or l'Hôtel Al Kasbah est « déjà chargé » avec 24 panneaux et 40 connecteurs.
   Ces 24 panneaux devraient donc être dans la camionnette de Karim, alors que l'exemple dit 136 au dépôt + 12 chez Hamza = 148. Deux sorties possibles :
   112 + 12 + 24 = 148, ou dire que ces 24 sont en plus. Même question pour le retour de Hamza (6 rails, 40 m de câble). Mes écrans n'affichent aucun partage
   par lieu : ils restent justes dans les deux cas.
2. **Villa Idrissi, 3 prêts sur 5** : panneaux, rails et crochets prêts ; onduleur et câble à prendre. Repris du brouillon 0 ; `TelCharger` et le panneau de
   `Mouvements` doivent montrer les mêmes.
3. **Comptage de l'allée B** : 9 sur 12, 2 écarts. `Inventaire` et `TelComptage` doivent montrer les mêmes.
4. **Demande de Youssef** : 1 coffret AC pour Boulangerie Nour, exemple ajouté ici ; c'est l'un des 2 coffrets déjà manquants, aucun chiffre ne bouge.
5. **« Visite avant la pose » chez Boulangerie Nour** : exemple ajouté ici. Le brouillon 0 de `Mouvements` y sort un coffret DC à 07:38.
6. **Bandeau commun** : sa recherche et son bouton font 40 px de haut dans `construire.py` ; la règle demande 44.
7. **Onglet « Plus » du téléphone** : aucun écran prévu ; il pointe aujourd'hui vers TelAccueil.
