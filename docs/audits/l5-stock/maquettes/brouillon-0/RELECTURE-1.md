# Relecture 1 des 12 maquettes Stock (26/12/2026)

Méthode : les 12 captures regardées, le texte des 12 sources lu, chaque calcul refait en Python. Les 12 `.dc.html` reconstruits dans une copie
sont identiques à ceux du dossier. `capturer.cjs` rejoué dans cette copie sur les 12 écrans : `dehors: []`, `petits: []`, `cibles: []`,
`dores: 1` partout ; `coupe` ne liste que de grands chiffres (Main, Produits, Fiche), sans texte coupé à l'image.

## 1. Constats (5 S1, 4 S2, 11 S3)

| N° | Écran | Gravité | Constat (texte exact vu) | Correction proposée |
|---|---|---|---|---|
| 1 | TelComptage, contre Inventaire | S1 | Les 3 articles « pas encore comptés » ne sont pas les mêmes. Téléphone, « Ensuite » : Onduleur réseau Huawei 6 kW, Onduleur hybride Deye 12 kW, Coffret AC 63 A. Bureau : ces trois-là sont « Compté » (5, 3 et 0), et restent Sectionneur DC 32 A, Compteur d'énergie triphasé, Compteur d'énergie monophasé. | Dans TelComptage, mettre les 3 articles du bureau : Sectionneur DC 32 A, Compteur d'énergie triphasé, Compteur d'énergie monophasé, tous en B5, avec les dessins de Inventaire. |
| 2 | TelComptage, contre Inventaire | S1 | Emplacements contradictoires : Deye « B2 » au téléphone et « B1 » au bureau ; Coffret AC « B4 » au téléphone et « B3 » au bureau. | Réglé par la correction 1. Si ces articles restent au téléphone : Deye B1, Coffret AC B3. |
| 3 | Inventaire | S1 | « Valeur des écarts −1 240 DH » n'est expliqué nulle part et son signe est invraisemblable : les écarts sont −1 Coffret DC et +1 Variateur VEICHI, donc −1 240 voudrait dire qu'un coffret DC coûte 1 240 DH de plus qu'un variateur 5,5 kW (le coffret AC est à 620 DH dans Achats). Le chiffre vient du brief. | Afficher le détail et le bon signe, par exemple « Coffret DC −1 × 460 = −460 DH », « Variateur +1 × 1 700 = +1 700 DH », total « +1 240 DH » (prix unitaires d'exemple, à choisir). Corriger aussi le brief. |
| 4 | Achats | S1 | Prix d'achat affichés sans dire qui les voit : « 10 × 620 = 6 200 DH », « 500 × 8,50 = 4 250 DH », « 5 × 7 850 = 39 250 DH », « 6 × 9 900 = 59 400 DH » et les deux totaux. La Fiche porte bien « visible par vous seulement ». | Ajouter une fois, à droite du titre « À commander » : « prix visibles par vous seulement ». |
| 5 | Main, contre Achats et Produits | S1 | « 1 coffret AC. Commandé aujourd'hui, il arrive à temps. » se lit comme une commande faite, alors que le coffret est « À commander » avec 0 en route. De plus, avec « livre en 2 jours », il arrive mercredi 30, le jour même du départ pour Fès : « à temps » n'est pas garanti. | « 1 coffret AC, pas encore commandé. Commandé ce matin, il arriverait mercredi 30, le jour du départ. » |
| 6 | Les 7 écrans de bureau | S2 | Le menu de gauche « Plus » pointe vers `Plus.dc.html`, qui n'existe pas (`construire.py`, `VUES`). | Le faire pointer vers `Main`, comme l'onglet « Plus » du téléphone pointe vers `TelAccueil`, puis reconstruire. |
| 7 | Main, Inventaire | S2 | Valeurs tirées du prix d'achat sans la mention de qui les voit : « Valeur au coût moyen 684 500 DH » et « Valeur des écarts −1 240 DH » (règle 9 : « le prix d'achat et la valeur »). Classé S2 car aucun prix unitaire n'est montré. | Ajouter sous chaque montant « visible par vous seulement », comme dans la Fiche. |
| 8 | Reception | S2 | « Chaque article commandé est retrouvé », en vert avec une coche, est faux : 1 onduleur Deye n'est pas arrivé (« 1 à recevoir » juste dessous). | « Le compte est juste, 1 onduleur encore attendu ». |
| 9 | Mouvements, TelSortie | S2 | Panneaux : « il en restera 126 » part des 136 du dépôt, mais Produits et le brief disent 148 « En stock », et 148 − 10 = 138. Rien ne dit au lecteur que 126 ne compte que le dépôt. | « il en restera 126 au dépôt » (sur toutes les lignes, ou au moins sur les panneaux). |
| 10 | Reception | S3 | La phrase « Sinon, corrigez seulement ce qui diffère. » est placée AVANT le bouton « Tout est arrivé comme commandé » : « Sinon » ne renvoie à rien. | La mettre après le bouton, ou écrire « Corrigez seulement ce qui diffère. » |
| 11 | TelSortie, un peu Mouvements | S3 | Les noms changent : « Panneau Jinko 710 » (sans Wc), « Rail alu 4,20 m », « Crochet pour tuile », « Câble 6 mm² noir » ; Mouvements, panneau de droite : « Panneau Jinko 710 Wc », « Onduleur Huawei 6 kW ». | Un seul nom court par article, le même partout : « Panneau Jinko 710 Wc », « Rail aluminium 4,20 m », etc. |
| 12 | TelSortie | S3 | « Onduleur Huawei 6 kW » finit à environ 6 px du bouton « − » : la ligne paraît tassée. | Passer le nom sur deux lignes, ou resserrer le bloc − 1 +. |
| 13 | TelSortie | S3 | « Série : scanner ou choisir » fait 44 px de haut ; la règle du téléphone est 48 (les 44 px ne sont accordés par le brief d'écran qu'aux boutons − et +). | Hauteur 48 px. |
| 14 | TelAccueil | S3 | Dans les 4 tuiles, le mot (« Sortir », « Recevoir », « Rendre », « Compter ») touche presque le carré de l'icône. | 4 à 6 px de plus entre l'icône et le mot. |
| 15 | TelAccueil | S3 | « Rendre » et « Retour de l'Équipe Hamza » mènent à `TelAccueil`, donc à la page où l'on est déjà. | Sans écran « Rendre » dans la liste, viser `TelSortie`, ou assumer et le noter sur le canevas. |
| 16 | TelProduit, TelSortie, contre TelReception, TelComptage | S3 | Bouton retour : flèche nue sur les deux premiers, carré blanc avec ombre sur les deux autres. | Prendre partout le carré blanc de 48 px. |
| 17 | TelReception, contre Reception | S3 | Onduleur Deye, « Abîmé » 0 : tout le sélecteur est en brique au téléphone, neutre au bureau ; un zéro n'est pas une alerte. | Neutre à 0, brique à partir de 1, comme au bureau. |
| 18 | TelComptage, contre Inventaire | S3 | Même donnée, deux habits : l'écart −1 du Coffret DC est ambre au téléphone, brique au bureau ; « Emplacement » au téléphone, « Place » au bureau. | Brique pour un manque sur les deux écrans, et « Emplacement » partout. |
| 19 | Fiche, TelProduit | S3 | Un cinquième mot à côté de « Promis » : « réservé Villa Idrissi » et « Réserver pour un chantier » (textes demandés par le brief d'écran, mais contraires à la règle 2). | « promis à Villa Idrissi » et « Promettre à un chantier », ou garder par décision écrite. |
| 20 | Fiche, Mouvements, Inventaire, Produits | S3 | Icônes à double sens : la même flèche courbe dit « Retour », « Annuler » et « Recompter » ; « Sortie » est un camion dans Fiche et Produits, une flèche vers le haut dans Mouvements. Dans Produits, l'étiquette lue à voix haute dit « 1 disponibles ». | Une icône par sens ; « 1 disponible », « 0 disponible ». |

### Calendrier : rien à corriger
Calculé en Python : lundi 28 décembre, jeudi 24 (4 jours avant, « En retard de 4 jours » juste), samedi 26 (« avant-hier » juste), mardi 29, mercredi 30
(« dans 2 jours » juste), lundi 4 janvier 2027. Les dates sans jour écrit (12 novembre, 7 et 14 décembre) sont cohérentes avec le brief.

### Calculs refaits, justes
- Main : 57 + 3 + 4 = 64.
- Achats : 6 200 + 4 250 = 10 450 ; 39 250 + 59 400 = 98 650.
- Reception et TelReception : 70 + 2 + 0 = 72 ; 1 + 1 = 2 ; 148 + 70 = 218 ; 52 + 70 = 122 ; 3 + 1 = 4 ; 70 + 1 = 71 étiquettes.
- Fiche, soldes : 8, 6, 6, 5, 3, 4, 5.
- Mouvements : panneaux 148 puis 136 ; connecteurs 360 puis 320 ; 7 lignes visibles + 2 = 9 mouvements ; coffret DC à 9 et variateur à 3 avant le début
  du comptage (08:05), comme les quantités attendues dans Inventaire.
- Sortie Villa Idrissi : 126, 4, 202, 236, 580 m, identiques au bureau et au téléphone.
- Produits : barres 17, 25, 27, 50, 40, 65, 75 % conformes à disponible / seuil, le seuil étant au milieu.

## 2. Cohérence article par article
« = » : identique au brief sur tous les écrans cités. Ordre des chiffres : en stock / promis / disponible / en route / seuil.

| Article | Brief | Écrans où il est vu | Résultat |
|---|---|---|---|
| Panneau Jinko 710 Wc, PAN-JK-710 | 148 / 96 / 52 / 72 aujourd'hui / 40 ; A1, dont 12 chez Hamza | Produits, Reception (148, 52, A1), Mouvements (136 au dépôt + 12), TelSortie, Main, Achats, TelAccueil et TelReception (72, A1) | = ; « il en restera 126 » sans « au dépôt » (n° 9) |
| Onduleur réseau Huawei 6 kW, OND-HW-6K | 5 / 4 / 1 / 0 / 3 ; allée B ; Atlas Solaire, 5 jours ; à commander 5 | Main, Produits, Fiche, Achats, Mouvements (reste 4), Inventaire (B1, compté 5), TelProduit, TelSortie (reste 4), TelComptage (B1) | Chiffres = ; compté au bureau, « pas encore » au téléphone (n° 1) |
| Onduleur hybride Deye 12 kW, OND-DY-12K | 3 / 1 / 2 / 2 aujourd'hui / 2 ; allée B | Main, Produits, Achats, Reception (3 vers 4), TelAccueil, TelReception, Inventaire (B1, compté 3), TelComptage (B2) | Chiffres = ; état et emplacement contradictoires (n° 1, 2) |
| Batterie Dyness 5,12 kWh, BAT-DN-5K | 8 / 6 / 2 / 0 / 4 ; à commander 6 | Main, Produits, Achats, Mouvements (reste 8), Inventaire (B2, 8) | = |
| Câble solaire 6 mm² noir, CAB-6N | 640 m / 480 / 160 / 0 / 300 ; allée C ; à commander 500 m ; Électro Casa, 2 jours | Main, Produits, Achats, Mouvements (640, reste 580), TelSortie (580) | = |
| Coffret AC 63 A, COF-AC-63 | 0 / 2 / 0, manque 2 / 0 / 4 ; à commander 10 | Main, Produits, Achats, Inventaire (B3, compté 0), TelComptage (B4) | Chiffres = ; état et emplacement contradictoires (n° 1, 2) ; « Commandé aujourd'hui » sur Main (n° 5) |
| Rail aluminium 4,20 m, STR-R42 | 210 / 84 / 126 / 0 / 60 ; A2 | Produits, Mouvements (210, reste 202), TelSortie (202) | = |
| Connecteur MC4, CON-MC4 | 320 / 120 / 200 / 0 / 100 ; allée C | Produits, Mouvements (320) | = |
| Pompe OSP 7,5 CV, PMP-OSP-75 | 1 / 1 / 0 / 1 en retard de 4 jours / 1 | Main, Produits (allée C), Achats | = ; l'allée C n'est pas dans le brief, sans contradiction |
| Variateur VEICHI 5,5 kW, VAR-VE-55 | 3 / 1 / 2 / 0 / 1 ; allée B | Produits, Mouvements (3), Inventaire (B2, attendu 3, compté 4) | = |
| Coffret DC 2 entrées, COF-DC-2 | 9 / 3 / 6 / 0 / 4 ; allée B | Produits, Mouvements (9), Inventaire et TelComptage (B3, attendu 9, compté 8) | = |
| Crochet de toit pour tuile, FIX-TUI | 260 / 140 / 120 / 200 mercredi 30 / 150 ; A2 | Main, Produits, Achats, Mouvements (260, reste 236), TelSortie (236) | = |

| Commande ou chantier | Écrans | Résultat |
|---|---|---|
| CF-0031 Atlas Solaire, 72 panneaux et 2 Deye, aujourd'hui | Main, Achats, Reception, TelAccueil, TelReception | = |
| CF-0028 Pompes du Sud, 1 pompe, jeudi 24 | Main, Produits, Achats | = |
| CF-0033 Métal Toiture, 200 crochets, mercredi 30 | Main, Produits, Achats | = |
| Villa Idrissi, mardi 29, Équipe Youssef, 5 articles | Main, Produits, Fiche, Mouvements, TelAccueil, TelProduit, TelSortie | = |
| Riad Fassi, mercredi 30, Équipe Karim | Main, Produits, Fiche, TelProduit | = |
| Hôtel Al Kasbah, mardi 29, Équipe Karim, déjà chargé | Main, Mouvements (24 panneaux, 40 connecteurs) | = |
| Villa Bennani, lundi 4 janvier ; Villa El Amrani, pas de date | Produits, Fiche, TelProduit | = |
| Retour Équipe Hamza, 6 rails et 40 m de câble | Main (2 articles), TelAccueil | = |
| Comptage allée B, 9 sur 12, 2 écarts | Main, Inventaire, TelAccueil, TelComptage | Compteurs = ; articles restants différents (n° 1) |

## 3. Verdict par écran
Le lien « Plus » (n° 6) touche tout le bureau et se corrige une seule fois dans `construire.py` ; il ne change pas les verdicts ci-dessous.

| Écran | Verdict | À reprendre |
|---|---|---|
| Main | À CORRIGER | 5, 7 |
| Produits | PRÊT | détail 20 |
| Fiche | PRÊT | détails 19, 20 |
| Achats | À CORRIGER | 4 |
| Reception | À CORRIGER | 8, 10 |
| Mouvements | À CORRIGER | 9, 11, 20 |
| Inventaire | À CORRIGER | 3, 7, 18 |
| TelAccueil | PRÊT | détails 14, 15 |
| TelProduit | PRÊT | détails 16, 19 |
| TelSortie | À CORRIGER | 9, 11, 12, 13, 16 |
| TelReception | PRÊT | détail 17 |
| TelComptage | À CORRIGER | 1, 2, 18 |

## 4. Non vérifié
Contraste des couleurs non mesuré ; rendu dans le canevas de design (`support.js`) non ouvert ; prix d'exemple non comparés au marché.

## 5. Facultatif
- TelSortie : dire ce que fait « Valider la sortie » quand 2 articles ne sont pas prêts et que la série manque.
- Achats : 7 850 DH est le « prix d'achat moyen » de la Fiche ; une commande utiliserait plutôt le dernier prix du fournisseur.
- Reception : montrer aussi le disponible du Deye (2 vers 3), comme pour les panneaux.
