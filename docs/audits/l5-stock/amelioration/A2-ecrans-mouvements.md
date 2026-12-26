# A2 — Mouvements (bureau), TelCharger et TelRendre (téléphone) : cahier de dessin, version 2

Sources : décisions de Reda et règles communes (`A2-DECISIONS.md`), `A1-mouvements.md`, `A1-manques.md`, relecture 1,
réponses R29 et R31. « R29-01 » veut dire le point 1 du fichier R29 : un résumé de recherche, pas une citation vérifiée.
« Avis » : mon jugement, sans point à l'appui. Tous les chiffres sont des **exemples**. Les touches sont comptées à la main,
jamais mesurées avec des utilisateurs.

---

## 0. Chiffres et mots communs aux trois planches

### 0.1 Le circuit, en une ligne
Dépôt → **Charger** (déplacement) → camionnette → **Posé** (sort du stock) ; ce qui reste → **Rendre** (déplacement) → dépôt.
« Sortir » reste pour ce qui quitte la société sans passer par une camionnette (dépannage, vente au comptoir).

### 0.2 Où est le matériel (lundi 28 décembre, 08:40)

| Article (nom court unique) | En tout | Au dépôt | Camionnette Hamza | Après « Charger » 5 articles pour Villa Idrissi, au dépôt | Après « Rendre » d'Usine Atlas Plast, au dépôt |
|---|---|---|---|---|---|
| Panneau Jinko 710 Wc | 148 | 136 | 12 | 126 | sans changement |
| Onduleur Huawei 6 kW | 5 | 5 | 0 | 4 | sans changement |
| Rail aluminium 4,20 m | 210 | 204 | 6 | 196 | 204 + 6 = 210 |
| Crochet de toit pour tuile | 260 | 260 | 0 | 236 | sans changement |
| Câble solaire 6 mm² noir | 640 m | 600 m | 40 m | 540 m | 600 + 40 = 640 m |

Le total de la société ne change ni en chargeant ni en rendant. Les deux dernières colonnes sont deux gestes séparés, chacun
compté depuis 08:40. **Correction du brouillon** : il écrivait 202 rails et 580 m. C'était oublier les 6 rails et les 40 m
encore dans la camionnette Hamza : ils sont comptés dans 210 et 640, mais ne sont pas au dépôt.

### 0.3 Usine Atlas Plast, Équipe Hamza (sert au journal et à TelRendre)

| Article | Chargé samedi 26 à 07:50 | Posé samedi 26 à 17:20 | À rendre |
|---|---|---|---|
| Panneau Jinko 710 Wc | 20 | 20 | 0 |
| Rail aluminium 4,20 m | 40 | 34 | 6 |
| Câble solaire 6 mm² noir | 120 m | 80 m | 40 m |

Les 12 panneaux de la camionnette Hamza sont une réserve d'équipe chargée lundi à 08:32. Ils ne viennent pas de ce chantier
et ne sont donc pas « à rendre ».

### 0.4 Point à trancher par le coordinateur : Hôtel Al Kasbah
Les données disent « 24 panneaux et 40 connecteurs, déjà chargé » (Équipe Karim). Depuis la décision de Reda n° 1, un
matériel chargé reste compté dans « En stock ». Or la règle 14 fixe 136 au dépôt + 12 camionnette Hamza = 148 : il n'y a
**aucune place** pour les 24 de Karim. J'ai suivi la règle 14, et **aucune de mes planches ne montre ce chargement**.
Correction que je conseille, à faire partout ou nulle part :
- panneaux « 112 au dépôt · 12 camionnette Hamza · 24 camionnette Karim · 148 en tout » ;
- connecteurs « 280 au dépôt · 40 camionnette Karim · 320 en tout » ;
- chez moi, seule la phrase « 126 resteront au dépôt » devient « 102 resteront au dépôt », et une ligne s'ajoute au journal :
  « 08:12 · Chargement · Hôtel Al Kasbah · dépôt → camionnette Karim · 24 et 40 déplacés ».

### 0.5 Mots et icônes, les mêmes sur les trois planches

| Mot | Icône | Couleur du mot et de l'icône | Quantité écrite |
|---|---|---|---|
| Chargement | camion | bleu nuit | « 12 déplacés », sans signe |
| Retour | depot | bleu nuit | « 12 déplacés », sans signe |
| Posé | maison | bleu nuit | « − 34 » |
| Sortie | haut (à ajouter aux icônes : flèche « bas » retournée) | bleu nuit | « − 1 » |
| Entrée | telecharger | vert | « + 4 » |
| Casse | alerte | brique | « − 1 » |
| Annulation | retour | gris foncé | l'inverse de la ligne annulée |

« Retour » ne porte jamais l'icône « retour », gardée pour « Annuler » (relecture n° 20). Boutons : « Rendre » ; listes :
« Retour ». Jamais « réservé », « transfert », « rebut » ni « bon de sortie » pour un chargement.

---

## Mouvements (bureau, pour le magasinier et le gérant)

**But.** Voir ce qui a bougé et faire bouger du matériel sans quitter la liste. Question : « Qu'est-ce qui a bougé, par qui,
où est-ce allé, et comment je charge la camionnette de demain ? »

### Contenu, zone par zone (1440 × 900)

**Bandeau** : `[[bandeau:Mouvements|Lundi 28 décembre · 7 lignes depuis ce matin]]`, **sans bouton** : le panneau est déjà
ouvert. Quand il est fermé, le bouton bleu nuit « Nouveau mouvement » revient. `[[rail:Mouvements]]`.

**Zone utile** : gauche 120, droite 16, haut 88, bas 16, soit 1304 × 796. Deux cartes blanches : **journal** 808 de large,
écart 16, **panneau** 480. Marge intérieure 16 en haut et en bas : 764 px utiles dans chaque carte.
Cinq tailles de texte : 20 titre, 16 chantier, 14 texte, 13 aide, 12 lieu et étiquettes.

#### A. Journal (gauche, 808 px ; 776 utiles)

1. **Pastilles**, 44 px : « Tout » (active, bleu nuit) · « Chargements » · « Retours » · « Posé et sorties » · « Entrées » ·
   « Casse et corrections ». Les mêmes gestes que dans le panneau. Écart 8.
2. **Filtres**, 44 px, boutons blancs à contour, avec la flèche « bas » : « Période : 7 derniers jours » · « Chantier : tous » ·
   « Personne : toutes » · « Article : tous ». À droite, bouton gris papier « Exporter » (icône telecharger). Écart 8.
3. **En-tête de tableau figé**, 32 px, 12 px gris foncé `#4a5072`, sur les colonnes ci-dessous. « Heure » porte une petite
   flèche « bas » : du plus récent au plus ancien ; les autres titres se touchent pour trier.

| Colonne | Largeur | Contenu |
|---|---|---|
| Heure (figée) | 44 | 13 px |
| Geste | 112 | icône 16 + mot |
| dessin | 40 | vignette 32 |
| Article, et d'où vers où | 254 | nom 14 px demi-gras ; dessous le lieu, 12 px gris foncé |
| Par | 66 | prénom |
| Quantité | 104 | à droite |
| En tout après | 76 | à droite, chiffres de même largeur |
| (sans titre) | 80 | bouton texte « Annuler », zone de 44 px |

4. **Lignes de 44 px.** Titres de jour de 32 px sur gris papier.

**« Aujourd'hui, lundi 28 »** (7 lignes)

| Heure | Geste | Article | D'où vers où | Par | Quantité | En tout après | Fin de ligne |
|---|---|---|---|---|---|---|---|
| 08:32 | Chargement | Panneau Jinko 710 Wc | Dépôt → camionnette Hamza, réserve | Omar | 12 déplacés | 148 | Annuler |
| 07:55 | Casse | Rail aluminium 4,20 m | Dépôt, rail plié | Omar | − 1 | 210 | Annuler |
| 07:46 | Retour | Crochet de toit pour tuile | Camionnette Karim → dépôt | Karim | 12 déplacés | 260 | Annuler |
| 07:38 | Sortie | Coffret DC 2 entrées | Dépannage, Boulangerie Nour | Omar | − 1 | 9 | Annuler |
| 07:35 | Annulation | Variateur VEICHI 5,5 kW | Annule la ligne de 07:33 | Omar | + 1 | 3 | (vide) |
| 07:33 | Sortie | Variateur VEICHI 5,5 kW | Saisie deux fois | Omar | − 1 | 2 | « Annulée à 07:35 » |
| 07:30 | Sortie | Variateur VEICHI 5,5 kW | Dépannage, Ferme Ouled Saïd | Omar | − 1 | 3 | Annuler |

Les lignes 07:35 et 07:33 sont reliées par un trait fin de 2 px à gauche. La ligne 07:33 est en gris foncé, son « − 1 » barré ;
rien n'est effacé.

**« Samedi 26, avant-hier »** (un groupe de 4 lignes, puis 1)
- 17:20, titre du groupe : icône maison, « Posé · Usine Atlas Plast · 3 articles », puis « Dit par Hamza · Validé par Omar », à
  droite « Voir le bon » et « Annuler ». Dessous, trois lignes **sans répéter** l'heure, le geste, la personne ni le lieu :
  Panneau Jinko 710 Wc « − 20 » et « 148 » ; Rail aluminium 4,20 m « − 34 » et « 211 » ; Câble solaire 6 mm² noir « − 80 m » et
  « 640 m ».
- 16:40 · Entrée · Batterie Dyness 5,12 kWh · Atlas Solaire → dépôt · Omar · « + 4 » · « 8 » · Annuler.

5. **Pied**, 36 px : à gauche « Voir par article ou par mois » (lien) ; à droite « Lignes serrées » (icône reglages, choix
   actuel ; l'autre choix est « Lignes aérées »).

*Hauteurs* : 44 + 8 + 44 + 8 + 32 + (32 × 2) + (12 lignes × 44 = 528) + 36 = **764**. Tout juste plein.
*Suite en descendant (non visible, pour les autres planches)* : samedi 11:15 Retour, Connecteur MC4, la paire, camionnette
Youssef → dépôt, 20 déplacés, 320 en tout ; samedi 07:50 Chargement, Usine Atlas Plast, 3 articles, dépôt → camionnette Hamza :
20 panneaux (168 en tout), 40 rails (245), 120 m de câble (720 m).
*Contrôle des rails* : 245 − 34 = 211, puis − 1 cassé = 210. *Variateur* : 4, 3, 2, 3. *Câble* : 720 − 80 = 640.

#### B. Panneau « Charger une camionnette » (droite, 480 px ; 440 utiles)

1. **Titre**, 44 px : « Charger une camionnette » (20 px) ; à droite lien « Déclarer une casse » (13 px, zone de 44 px) puis
   croix 44 × 44, nom lu « Fermer ».
2. Écart 8. **Quatre choix** en une rangée, 48 px, 4 × 110 : « Charger » (camion, actif bleu nuit) · « Sortir » (haut) ·
   « Rendre » (depot) · « Recevoir » (telecharger).
3. Écart 8. **Carte bleu nuit**, 84 px, texte blanc : icône camion 24 ; « Villa Idrissi, Mohammedia » (16 px) ; « Dépôt →
   camionnette de l'Équipe Youssef · pose mardi 29 » (13 px) ; à droite bouton contour blanc « Changer », 44 px.
   Juste dessous, 24 px (13 px) : « Commencé par Omar au téléphone : 3 prêts sur 5. Ici, on finit la liste. »
4. Écart 8. **Cinq lignes de 56 px** : dessin 36, nom 14 px, dessous en 13 px « … resteront au dépôt », champ de quantité
   88 × 44 (contour visible, chiffre à droite), croix 44 pour retirer la ligne.

| Article | Quantité | Dessous |
|---|---|---|
| Panneau Jinko 710 Wc | 10 | 126 resteront au dépôt |
| Onduleur Huawei 6 kW | 1 | 4 resteront au dépôt |
| Rail aluminium 4,20 m | 8 | 196 resteront au dépôt |
| Crochet de toit pour tuile | 24 | 236 resteront au dépôt |
| Câble solaire 6 mm² noir | 60 m | 540 m resteront au dépôt |

   Sous l'onduleur, une rangée de 44 px en retrait : icône scan, « Numéro de série : HW6K-2611-0412 » et le lien « Changer ».
5. Écart 8. Deux boutons gris papier de 44 px, 216 chacun, écart 8 : « Ajouter un article » (plus) · « Scanner un article » (scan).
6. Écart 8. **« Remis à »**, 44 px : étiquette à gauche, choix « Youssef » avec flèche « bas ». Pas de motif : le chantier le dit déjà.
7. Écart 8. Phrase de 40 px (13 px, deux lignes) : « Le total ne change pas. Le matériel sortira du stock à la pose. »
8. Écart 8. **Bouton doré**, 56 px, toute la largeur : icône coche, « **Charger 5 articles** ».

*Hauteurs* : 44 + 8 + 48 + 8 + 84 + 24 + 8 + (5 × 56 + 44 = 324) + 8 + 44 + 8 + 44 + 8 + 40 + 8 + 56 = **764**. Tout juste plein.

### Les trois autres choix du panneau (un clic remplace la carte et la liste)
- **Sortir** : « Pour » propose Dépannage, Vente au comptoir, Atelier, ou un chantier ; champ « Référence » ; phrase « Ce matériel
  quitte le stock tout de suite. » ; doré « Sortir 1 article ». Si l'on choisit un chantier dont la pose est à venir, une ligne
  propose « Charger plutôt la camionnette ».
- **Rendre** : d'abord les camionnettes qui ont quelque chose à rendre (« Équipe Hamza · Usine Atlas Plast · 2 articles »), puis
  le même contenu que TelRendre ; doré « Rendre 2 articles ».
- **Recevoir** : d'abord « Recevoir une commande » (« Atlas Solaire · 72 panneaux, 2 onduleurs · aujourd'hui ») qui ouvre
  l'écran `Reception` ; dessous, en discret, « Entrée sans commande », avec une raison obligatoire.

### États
**Dessiné** : panneau ouvert, liste juste, rien encore validé, avec la paire « ligne annulée / annulation » dans le journal.

**États à dessiner plus tard**
- Après validation : bande verte en tête du panneau « Camionnette de Youssef chargée · 5 articles », avec « Annuler », « Voir le
  bon », « Charger une autre camionnette » ; le groupe paraît en tête du journal.
- Au-delà du disponible (3 onduleurs demandés : 1 promis à ce chantier, 1 libre) : sous la ligne, en brique avec icône alerte,
  « Il n'en reste qu'un de libre : les autres sont promis à Riad Fassi, Villa Bennani et Villa El Amrani. » ; « Mettre 2 » ;
  marque « à vérifier » ; le bouton reste actif : « Charger 5 articles, 1 à vérifier ».
- Au-delà de ce que compte le dépôt (6 onduleurs) : « Le dépôt en compte 5. », « Mettre 5 », « Recevoir une commande » ; passe
  aussi, « à vérifier ».
- Sans numéro de série : « Série à compléter », sans bloquer.
- Quantité mise à zéro : ligne grisée, « Ne part pas » ; le compte du bouton baisse.
- Plusieurs camionnettes ont l'article : « 136 au dépôt · 12 camionnette Hamza », avec choix du départ.
- Un autre vient de charger la même liste : « Karim a chargé cette liste à 08:41 » et « Voir » ; la saisie reste là.
- Gros chargement au-delà de la limite de la société : « À faire approuver », pas une erreur.
- Annulation refusée : « Impossible : 4 de ces 12 panneaux sont déjà posés. »
- Vide : « Rien n'a bougé sur cette période. » et « Voir 30 jours ».
- Liste pas chargée : « Les mouvements ne sont pas arrivés. Réessayer. » Jamais un zéro à la place.
- Droit manquant : « Exporter » gris avec « Demandez le droit d'exporter au gérant ».

### Pourquoi
- Charger est un déplacement, la pose seule retire : **décision de Reda n° 1**, R29-01, R29-10 à R29-12, R14-102.
- Dépassement accepté mais signalé : **décision de Reda n° 4**.
- Un seul geste pour cinq articles, liste venue du chantier : R3-47, R3-48, R10-73, R14-103.
- « Annuler » par mouvement inverse, visible et lié : R25-80, R25-81, R25-87, R20-99, R20-101, R29-13 à R29-16.
- Casse séparée d'une correction : R20-95, R20-97.
- Qui, quand, d'où vers où : R20-94, R18-25 ; « Remis à » : R29-21 à R29-24.
- Filtres visibles plutôt que cachés : R22-014 ; mot à côté de l'icône : R22-052, R22-048.
- Série demandée au chargement : R20-44. Lignes serrées et pied : avis.

### Ce que cela demande au serveur
- Déplacer un article du dépôt à une camionnette : **existe** (`stock/services.py::transfer_stock`, le total ne change pas).
- Déplacer cinq articles d'un coup, tout ou rien : **à construire**.
- Rattacher un chargement à un chantier, à une équipe, à « Remis à » : **à construire** (seule une note libre existe).
- Une seule liste chargements + autres gestes : **partiel**. Les deux sont rangés à part, et l'écran actuel les lit séparément.
- « En tout après » : **existe** pour entrées, sorties et casse ; **à construire** pour chargements et retours.
- Accepter au-delà du lieu ou du disponible, avec la liste « à vérifier » : **à construire** (le serveur refuse aujourd'hui au-delà du lieu).
- Annuler en un geste, avec lien entre les deux lignes : **à construire**. Un mouvement ne se modifie ni ne s'efface : à garder.
- Numéro de série attaché au chargement : **partiel** (selon A1 : les séries existent, pas leur lien au mouvement).
- Filtres période et article : **existent** ; chantier et personne : **à construire**.
- Exporter sous droit : **existe** (`stock_export`) ; les chargements ne sont pas dans ce fichier : **à construire**.
- Casse avec motif : **existe** ; bon imprimable d'un chargement groupé : **partiel** (selon A1, un bon par transfert).
- Renvoi d'un même envoi sans doublon : **existe**. Rôle Magasinier : **à construire**.

### Gestes
Charger cinq articles : **aujourd'hui** 10 touches par article (I2, parcours i), soit 50 ; par « Saisir mouvement »,
36 et sans chantier (compte d'A1). **Ici 4** : Mouvements, Nouveau mouvement, chantier (les poses de demain en tête), « Charger
5 articles » ; plus 1 ou 2 pour la série. Une correction de quantité ajoute 1 touche.

### Changements de l'amélioration 1

| N° | Proposition | Sort |
|---|---|---|
| 1 | Quatre choix et « Déclarer une casse » | Repris ; le lien est à côté du titre et non dessous, faute de hauteur |
| 2 | Sous-titre du trajet et « Le total ne change pas » | Repris (« pour Villa Idrissi » est le titre de la carte) |
| 3 | État d'après la validation | Repris, à dessiner plus tard |
| 4 | « Annuler » par ligne et paire liée | Repris, dessiné |
| 5 | Déplacés sans signe, « Casse » | Repris |
| 6 | « Reste en tout » | Repris autrement : « En tout après », plus clair pour un déplacement qui ne change rien (avis) |
| 7 | Ligne en dépassement, « Mettre 5 », « Recevoir une commande » | Repris autrement : avertit et laisse passer (décision n° 4) ; pas sur la planche, car tout est là pour Villa Idrissi |
| 8 | Série sous l'onduleur | Repris, déjà choisie |
| 9 | Rangée de filtres, Exporter, « Voir par article ou par mois » | Repris ; ce lien va au pied |
| 10 | Moins de répétitions, lignes serrées, « Remis à » | Repris ; dans le journal d'une pose, « Dit par » et « Validé par » |

Autres défauts relevés par A1 : bouton en double, motif inutile, « s'annule en un geste » promis trop tôt, entrée libre trop
facile, genres qui ne se correspondent pas : **corrigés**. La recherche du bandeau promet le numéro de série, qui n'est **pas
encore cherché** ici : à construire avec `Numero`. Relecture 1 : n° 9 (« au dépôt » écrit), n° 11 (noms uniques), n° 20 : corrigés.

---

## TelCharger (téléphone, pour le magasinier et le technicien de ce chantier)

**But.** Charger la camionnette pour un chantier en une seule validation. Question : « Qu'est-ce que je mets dans la
camionnette, et qu'est-ce qui reste à charger ? »

### Contenu, zone par zone (390 × 844, marges 16, 358 utiles)
Tailles : 20 titre, 18 quantité, 15 nom et boutons, 13 aide.

1. **En-tête, 12 à 76** : bouton retour carré blanc 48 × 48 (icône gauche, contour visible, mène à TelAccueil). À droite :
   « Charger la camionnette » (20 px), « Villa Idrissi, Mohammedia » (15 px demi-gras), « Équipe Youssef · pose mardi 29 » (13 px).
2. **État d'envoi, 82 à 106** : icône nuage + « Tout est envoyé · chiffres de 08:40 » (13 px, gris foncé).
3. **114 à 162** : à gauche « 3 prêts sur 5 » (15 px demi-gras) ; à droite bouton blanc à contour, 176 × 48, icône coche, « Tout est prêt ».
4. **Liste, 170 à 582**, sur une bande blanche de bord à bord (390, contenu à 16 des bords), filet entre les lignes : cinq lignes de 72 px et une rangée de série de 52 px
   (360 + 52 = 412). Dans chaque ligne : dessin 40 (une image, ne se touche pas), 8, nom sur deux lignes et aide (144), 10,
   bouton-champ de quantité 64 × 48 à contour visible, 8, bouton d'état 84 × 48.

| Ordre | Article | Aide sous le nom | Quantité | État |
|---|---|---|---|---|
| 1 | Panneau Jinko 710 Wc | 126 au dépôt après | 10 | **Prêt** |
| 2 | Rail aluminium 4,20 m | 196 au dépôt après | 8 | **Prêt** |
| 3 | Crochet de toit pour tuile | 236 au dépôt après | 24 | **Prêt** |
| 4 | Onduleur Huawei 6 kW | 4 au dépôt après | 1 | **Pas encore** |
| 5 | Câble solaire 6 mm² noir | 540 m au dépôt après | 60 m | **Pas encore** |

   « Prêt » : fond vert clair, icône coche, texte vert foncé. « Pas encore » : fond blanc, contour gris foncé, sans icône.
   Rangée de série, sous l'onduleur : « Série à donner » (13 px), bouton blanc « Scanner la série » (150 × 48), bouton blanc
   « Autrement » (96 × 48).
5. **590 à 638**, deux boutons blancs de 175 × 48, écart 8 : « Scanner un article » (scan) · « Chercher par nom » (loupe).
6. **Pied blanc fixe, 646 à 780** : « 2 restent à charger : onduleur, câble » (15 px demi-gras) ; « Ils gardent leur place dans
   cette liste. » (13 px) ; **bouton doré** 358 × 56, icône camion : « **Charger 3 articles** ».
   *Hauteurs* : 12 + 20 + 18 + 12 + 56 + 16 = 134.
7. `[[onglets:Mes chargements]]`, 780 à 844.

**Quand on touche** : la quantité ouvre par le bas un grand pavé de chiffres, avec − et + de 56 px et « m » pour le câble ;
« Autrement » propose « Taper le numéro », « Prendre une photo », « Continuer sans ». Scanner la série met l'onduleur à
« Prêt » du même coup. « Tout est prêt » met les cinq à « Prêt » : l'onduleur garde alors la marque « Série à compléter ».
Aucun prix, nulle part.

### États
**Dessiné** : 3 prêts sur 5, pour montrer que le bouton dit ce qui part et ce qui reste.
C'est l'état annoncé par `Main` et `TelAccueil` (« 3 prêts sur 5 »). Le panneau du bureau montre l'autre fin possible : la même liste,
complétée puis chargée en une fois.

**États à dessiner plus tard**
- Après validation : « Camionnette chargée · 3 articles », « 2 restent à charger », « Annuler », « Voir le bon », « Retour à l'accueil ».
- Reprise : « Commencé par Karim, 3 sur 5 · Reprendre ».
- Sans réseau : « Sans réseau : gardé sur le téléphone », et le bouton marche ; puis « 1 à envoyer ».
- Refusé au retour du réseau : « 1 à corriger : connecteurs », avec « Corriger » et « Abandonner » ; ne disparaît jamais seul.
- Au-delà du disponible : mêmes phrases qu'au bureau, marque « à vérifier », jamais bloqué.
- Article à zéro (Riad Fassi, coffret AC 63 A) : « il en manque 1 », l'article reste à charger.
- Rien de prêt : bouton gris « Aucun article prêt ».
- Déjà chargé par un autre : « Karim a chargé cette liste à 08:41 » et « Voir ».
- Code inconnu : « Code inconnu », puis « Chercher par nom » et « Réessayer ».
- Étiquette illisible ou local sombre : lampe, saisie du numéro, photo.
- Plusieurs chantiers à charger : la liste des chargements, par date de pose, avant cet écran.
- Aucun : « Rien à charger pour toi. »
- Touret entamé : choisir le touret et sa longueur (plus tard, avec le suivi des tourets).

### Pourquoi
- Mot « Charger » et effet : **décision de Reda n° 1**, R29-01, R29-04. Droits : **décision n° 2**. Jamais bloqué : **décision n° 4**.
- Valider seulement ce qui est pris, geste nommé, le reste garde un sort : R29-37 à R29-42.
- « Tout est prêt » : R14-59. Une validation pour toute la liste : R14-51, R3-48. Liste préparée par chantier : R31-61 à R31-63.
- État d'envoi et refus gardé : R29-25 à R29-30. « Annuler » : R29-13, R25-80.
- Bouton d'état avec un mot : R22-051, R22-052 ; contours visibles : R14-94 ; pavé de chiffres : R10-62 ; grandes cibles : R14-93.
- Série sans blocage : R14-52 (obliger donne de mauvaises données), R24-14, R24-15 ; contre-avis : R25-45, R14-17. Les points se contredisent, le choix est un avis.

### Ce que cela demande au serveur
- Liste d'un chantier et case « chargé » par ligne : **existe** (`cocher-materiel`), mais réservée au responsable et sans effet sur le stock.
- « Tout est chargé » : **existe**, mais exige toutes les lignes **et l'outillage** : **à changer** pour un chargement en deux fois.
- Déplacement groupé dépôt → camionnette de l'équipe : **à construire** (un article à la fois aujourd'hui). La camionnette d'une intervention : **existe**.
- Se souvenir de ce qui reste à charger, et de qui a commencé : **à construire**.
- Droit du technicien sur SON chantier seulement, rôle Magasinier : **à construire**.
- Série donnée par le technicien : **partiel** (selon A1, réservée au responsable) ; « Série à compléter » : **à construire**.
- Envoi gardé sur le téléphone : **partiel** (selon A1, la file commune existe, pas pour le Stock). Pas de doublon au renvoi : **existe**.
- Accepter « à vérifier », annuler, bon à montrer : **à construire**.

### Gestes
**Aujourd'hui** : 36 par la page Mouvements ouverte au téléphone, sans chantier ni série (compte d'A1), ou 50 par « Transférer » ; le
technicien ne peut pas finir seul. **Ici 4 ou 5** : ouvrir, « Tout est prêt », série (1 ou 2), « Charger 5 articles ». Article
par article : 1 touche chacun en plus de l'ouverture et de la validation.

### Changements de l'amélioration 1

| N° | Proposition | Sort |
|---|---|---|
| 1 | Nom de l'écran ; « Valider le chargement » | Nom repris ; bouton **écarté** au profit de « Charger 3 articles » (règle commune 4) |
| 2 | Dire ce qui part et ce qui reste | Repris : « 2 restent à charger », plus juste que « ne partent pas » |
| 3 | « Tout est prêt » | Repris |
| 4 | Ligne d'état en trois versions | Repris avec les trois textes de la règle 5 ; « à corriger » est un état de plus |
| 5 | Écran d'après | Repris, à dessiner plus tard |
| 6 | « Prêt / Pas encore » devient le bouton | Repris |
| 7 | − et + à 48 px, nom éloigné, pavé | Repris autrement : − et + (56 px) sont dans le pavé. Sur la ligne ils ne tiennent pas avec le nom et l'état ; la liste est juste le plus souvent. Coût : 1 touche de plus pour corriger de 1 |
| 8 | Trois façons de donner la série, « Série à compléter » | Repris : « Scanner » direct, le reste sous « Autrement » |
| 9 | « Scanner » et « Chercher par nom » | Repris, « Scanner un article » pour ne pas confondre avec la série |
| 10 | Écran jumeau « Rendre » | Repris : TelRendre |

Boîtier de communication de l'onduleur (deuxième série) et état « Pas trouvé » : **écartés de la planche** ; le premier est à
construire et ne concerne pas chaque pose, « Pas encore » couvre le second. Relecture 1 : n° 9, 11, 12 (10 px entre le nom et la
cible), 13 (48 px), 16 (retour carré blanc) et la remarque sur « Valider » : corrigés.

---

## TelRendre (téléphone, pour le magasinier et le technicien qui rapporte)

**But.** Remettre au dépôt ce qui revient d'un chantier, sans rien ressaisir. Question : « Qu'avait-on chargé, qu'est-ce qui est
posé, et combien revient ? »

### Contenu, zone par zone (390 × 844, marges 16, 358 utiles)
Tailles : 20 titre, 18 quantité, 15 nom et boutons, 13 aide.

1. **En-tête, 12 à 76** : retour carré blanc 48 × 48 vers TelAccueil. « Rendre du matériel » (20 px), « Usine Atlas Plast » (15 px
   demi-gras), « Équipe Hamza · posé samedi 26 » (13 px).
2. **État d'envoi, 82 à 106** : « Tout est envoyé · chiffres de 08:40 ».
3. **Bilan, 114 à 230**, carte blanche, marge 8 : quatre colonnes, l'article (142), « Chargé » (66), « Posé » (62), « À rendre » (72,
   demi-gras). Titres de 22 px, trois lignes de 26 px : 16 + 22 + 78 = 116.

| | Chargé | Posé | À rendre |
|---|---|---|---|
| Panneaux | 20 | 20 | 0 |
| Rails | 40 | 34 | **6** |
| Câble | 120 m | 80 m | **40 m** |

   Le « 0 » reste neutre, sans couleur.
4. **Deux cartes blanches de 180 px**, écart 10 : de 240 à 420, puis de 430 à 610. Chacune, marge 12 :
   - rangée 44 px : dessin 44, nom (15 px demi-gras), dessous « Se range : allée A2 » (rails) ou « Se range : allée C » (câble), 13 px ;
   - rangée 48 px : « Combien reviennent ? » (15 px) et dessous « 6 au plus » (13 px) ; à droite − 48 × 48, champ 56 × 48 « **6** »,
     + 48 × 48, écarts 8 (168 en tout). Le + est éteint : on est au plafond.
     Pour le câble : « Combien de mètres ? », « 40 m au plus », et un seul champ 168 × 48 « **40 m** » qui ouvre le pavé de chiffres ;
   - rangée 48 px, deux boutons de 163 : « **Bon** » (choisi : fond vert clair, icône coche) et « **Abîmé** » (contour, icône alerte).
   *Hauteurs* : 12 + 44 + 8 + 48 + 8 + 48 + 12 = 180.
5. **618 à 666** : bouton blanc 358 × 48, icône plus : « Un autre article revient ».
6. **Pied blanc fixe, 674 à 780** : « 6 rails et 40 m de câble reviennent au dépôt. » (15 px) ; **bouton doré** 358 × 56, icône coche :
   « **Rendre 2 articles** ». *Hauteurs* : 10 + 20 + 8 + 56 + 12 = 106.
7. `[[onglets:Accueil]]`, 780 à 844.

**Règle de saisie** : la quantité « à rendre » est proposée, mais « Bon » ou « Abîmé » n'est **jamais** choisi d'avance. Ce choix
est le geste qui dit « j'ai vu cet article ». Un article sans choix n'est pas rendu : il reste « à rendre » dans la
camionnette, et le bouton dit « Rendre 1 article ». Aucun prix.

### États
**Dessiné** : les deux articles vus, tous deux « Bon », prêt à valider.

**États à dessiner plus tard**
- À l'ouverture : rien de choisi, bouton gris « Dites l'état de chaque article ».
- Après validation : « 2 articles rendus · Annuler », « À ranger : 6 rails en A2, 40 m de câble en C », « Usine Atlas Plast : rien à rendre ».
- Abîmé : « Combien sur les 6 ? », photo proposée, « Mis de côté, ne compte plus comme disponible ».
- Il en revient moins (4 rails sur 6) : « Où sont les 2 autres ? » : encore dans la camionnette, posés, perdus, je ne sais pas (« à vérifier »).
- Il en revient plus (8 rails) : « Il n'en restait que 6 à rendre. » ; passe avec « à vérifier », et propose « Corriger le posé ».
- Pose pas encore déclarée : colonne « Posé » avec « pas encore dit », plafond = chargé, retour possible.
- Article jamais chargé pour ce chantier (« Un autre article revient ») : passe, « à vérifier ».
- Plusieurs retours : « Quel chantier ? », le plus ancien en tête.
- Rien à rendre : « Tout ce qui a été chargé est posé. »
- Déjà rendu par un autre : « Omar a rendu ce matériel à 08:41 » et « Voir ».
- Rendu par un technicien : « Rendu par Hamza, à ranger » paraît chez le magasinier.
- Sans réseau, à envoyer, à corriger : comme TelCharger.
- Chute de câble : « Trop courte pour servir ? », avec la longueur minimale réglée par la société (plus tard, avec les tourets).

### Pourquoi
- Écran voulu : **décision de Reda n° 3** ; droits : **décision n° 2** ; retour = déplacement vers le dépôt : **décision n° 1**, règle 2.
- Partir de ce qui a été chargé : le reste ne revient jamais tout seul (R20-39), un retour se rattache à son chantier (R20-40), le
  panier entier se rend en une fois (R3-49), un papier distinct existe pour le matériel rapporté (R29-22).
- Le bilan : l'application avertit de ce qui a été chargé et pas consommé (R29-03) ; sinon les restes dorment dans la
  camionnette et on rachète (R20-41).
- Le technicien peut le faire lui-même : R3-15. État avec un mot et une forme : R22-048, R22-051, R22-052.
- État jamais choisi d'avance : avis, dans l'esprit de la règle 7 (rien n'est rempli d'avance à la réception).
- Mètres au pavé : R10-62. Suivi des tourets plus tard : R29-32, R29-35, R31-46 à R31-48.

### Ce que cela demande au serveur
- **Retour d'un chantier : à changer avant de brancher cet écran.** Le retour actuel (`installations/services.py::valider_retour_materiel`)
  **ajoute** la quantité au total de la société, et son plafond est « sorti moins déjà rendu ». Pour du matériel seulement chargé, il
  gonflerait le stock (210 deviendrait 216 rails) ou refuserait. Il faut un déplacement camionnette → dépôt. Le modèle existe
  déjà pour les livraisons : `valider_retour_livraison`, qui déplace sans toucher au total.
- Bilan chargé / posé / à rendre par chantier : **à construire** (le posé existe, le chargé par chantier non).
- Plafond « chargé moins posé moins déjà rendu », dépassement « à vérifier » : **à construire**.
- La pose sort du stock depuis la camionnette : **existe** (`validate_consommation`), si l'intervention porte une camionnette.
- État « bon / abîmé », photo, matériel abîmé mis de côté : **à construire** pour un retour de chantier.
- Droit de rendre pour le technicien et le Magasinier : **à construire** (réservé au responsable aujourd'hui).
- Mètres entiers seulement au stock : **existe**. Allée de rangement : **partiel** (selon A1, les casiers existent).
- Envoi gardé, annulation, « Rendu par Hamza, à ranger » : comme TelCharger, **à construire**.

### Gestes
**Aujourd'hui** : aucun écran ne fait ce geste ; je n'ai trouvé aucun appel au retour de chantier dans l'interface. **Ici 4** pour deux
articles quand les quantités sont justes : ouvrir « Rendre », état du premier, état du second, « Rendre 2 articles ». Soit
2 touches plus 1 par article. Avec l'état choisi d'avance ce serait 2, mais on validerait sans regarder.

### Changements proposés pour cet écran

| Origine | Proposition | Sort |
|---|---|---|
| A1-mouvements, TelSortie n° 10 | Articles chargés, plafond, bon ou abîmé, une validation | Repris |
| A1-manques 1.1 | Partir de ce qui est sorti pour le chantier, corriger seulement ce qui revient | Repris, avec « chargé » au lieu de « sorti » |
| A1-manques 1.1 | Bon, abîmé ou chute | Repris autrement : deux choix ; la chute attend les tourets |
| A1-manques 1.1 | Le magasinier confirme l'arrivée | Repris autrement : le retour compte tout de suite et paraît « à ranger » ; attendre une confirmation bloquerait le terrain. À confirmer par Reda |
| A1-manques 1.7 | Choisir le touret, ignorer les petites chutes | **Écarté pour l'instant** : le serveur ne suit pas les tourets un par un |
| Relecture n° 15 | « Rendre » ramenait à l'accueil | Corrigé : la tuile mène ici |
| Relecture n° 16, 20 | Retour carré blanc, une icône par sens | Corrigé |

---

## Ce qui reste incertain
1. Hôtel Al Kasbah (0.4) : garder la règle 14, ou passer à 112 / 12 / 24. À trancher avant de dessiner Produits, Fiche et TelProduit.
2. Pour Reda : qui contrôle l'état du matériel rendu, et un retour fait par un technicien compte-t-il tout de suite ? La recherche n'a rien trouvé (R29, question 7).
3. Les mots de l'équipe (« charger », « rendre ») sont à faire lire au dépôt : la recherche n'a rien trouvé (R29, question 8).
4. Les états « selon A1 » n'ont pas été relus dans le code par moi ; les autres l'ont été, par lecture seule, sans rien exécuter.
5. Icônes : j'ai suivi `A2-ecrans-produits.md` (Entrée = telecharger, Retour = depot). `A2-ecrans-accueil.md` met encore l'icône « retour » sur
   « Rendre », et `A2-ecrans-produits.md` garde le mot « Rendu » là où j'écris « Retour » : à unifier par le coordinateur.
6. L'icône « haut » manque dans la trousse de dessin.
