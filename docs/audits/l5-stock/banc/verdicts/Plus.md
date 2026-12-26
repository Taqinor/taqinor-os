# Relecture adverse : Plus (bureau 1440 × 900) et la coque

**Verdict : PROCHE.** Le dessin est à la planche ; les liens, non : hors gérant, « Plus » montre des lignes qui refusent ou n'ouvrent rien.
Lu sur `dc7b26fb87` puis `a52c73638b` (la branche a avancé pendant la relecture ; `vues.js`, `plus/`, `coque/`, `module.config.jsx`, CSS 73 et 74 sont identiques entre les deux).
Banc : `deborde`, `petits`, `basses`, `erreurs` vides, `dores` = 0, page 1440 × 900.

## Mesures (Playwright, planche et réel, 1440 × 900)
Les 100 textes de la planche sont dans le réel, mot à mot, avec la même taille, graisse, couleur et police, et à ± 1,5 px. Un texte en plus : « Toutes les applications ».
| Zone | Planche | Réel | Avis |
|---|---|---|---|
| Recherche (bandeau) | à droite, 360 × 44 | même taille, 179,6 px plus à gauche | dû au bouton « Toutes les applications » (165,6 × 44 + 14 d'écart) |
| Carte « Stock chez les autres » | haut 172 | 169 | 3 px, sans effet visible |
| Carte « Vous cherchez » | haut 256 | 254 | 2 px, pas un écart |

**Le décalage de la recherche : accepté, non bloquant.** Le cadre de l'ERP a disparu ; ce lien est la sortie du module vers `/apps`, à garder. La planche ne le dessine pas : à faire valider ou à dessiner.

## Défauts bloquants (liens de « Plus »)
Rôles : droits du registre de la branche ; Magasinier : droits du banc. Lignes dans `frontend/src/features/stock/vues.js`.
1. **Codes-barres ouvre le mauvais onglet** (l. 140), pour tous ceux qui voient la ligne. `/parametres?onglet=donnees` ne contient rien sur les codes-barres ; l'outil est dans `StockSection.jsx:101`, onglet `stock`. Rendu : `?onglet=stock` le montre. Correction : `?onglet=stock`.
2. **Prévisions et articles qui dorment** (l. 126), montré à tous. Le serveur réserve les quatre rapports à l'administrateur (`apps/stock/views/produit.py:1094-1167`, `IsAdminRole`). Rendu Magasinier : « Réservé à l'administrateur » dans toutes les cartes. Même garde pour Commercial et Technicien. Correction : `roles: A`.
3. **Étiquettes** (l. 97), montré à tous. L'écran dit « cochez les articles dans la liste » ; 0 case à cocher pour Commercial, Commercial responsable, Technicien et Magasinier. Le serveur réserve l'action à l'administrateur (`produit.py`, repli `IsAdminRole` de `get_permissions`) ; `Produits.jsx` le dit déjà (`peutEtiqueter`). Correction : `roles: A`.
4. **Démarrage guidé** (l. 88), montré à tous. Rendu Magasinier : « Ajout d'articles réservé. Votre compte ne peut pas ajouter d'articles. » Même garde (`useCanCreateProduit`) pour Technicien et Commercial. Correction : même garde sur la ligne.
5. **Importer un tableur** (l. 89) : le Commercial responsable voit la ligne (palier) mais n'a pas `stock_modifier` ; `StockList.jsx` n'ouvre rien et n'explique rien. Correction : garde `stock_modifier`, ou mener au Démarrage guidé, qu'il peut utiliser.
6. **Paiements** (l. 108) : Commercial responsable et Technicien responsable n'ont ni `achats_payer` ni `prix_achat_voir` ; `PeutLirePaiementsFournisseur` les refuse. Rendu avec un 403 simulé : « Impossible de charger les paiements » sous des totaux à 0,00 MAD. Le lien existait déjà dans l'ancien menu. Correction : l'un des deux droits sur la ligne.

Donc, pour Magasinier, Technicien et Commercial, 3 lignes sur 5 (2, 3, 4) ne servent à rien. Le menu d'outils de `Produits.jsx::outils` reprend les lignes du catalogue de `groupesOuverts` : 2, 3 et 5 s'y répètent.

## Défauts non bloquants
7. **Fiches à compléter** (l. 98) : `ouvrir=fiches` n'est lu nulle part ; on arrive sur le catalogue ordinaire, sans filtre ni phrase. Le bandeau « Kit pompage chiffrable » et « Pompage à compléter » y sont, comme toujours.
8. **Saisons** (l. 127) : « Pour régler un seuil… ouvrez la fiche » s'affiche aussi à qui ne peut que lire (`ProfilsSaisonniersSection`, `canWrite`).
9. **Recherche, après une panne** (`RechercheStock.jsx:35-49, 62`) : « Réessayez » ne se fait pas. Entrée : 0 appel ; il faut changer le texte. Correction : relancer sur Entrée ou un bouton « Réessayer ».
10. **Recherche, Entrée avant la réponse** (l. 62) : la frappe est perdue (« huawei » + Entrée tout de suite : on reste sur la page ; il faut refaire Entrée). Gêne la douchette, qui envoie Entrée aussitôt.
11. **Recherche, clavier** : les flèches ne font rien ; Tab parcourt les résultats, mais la liste reste ouverte quand on en sort (elle ne se ferme qu'au clic dehors ou à Échap).
12. **« Vous cherchez »** (`PlusStock.jsx:11-16`) est fixe : « dans Achats », « dans Inventaire » même si le rail ne les montre pas (Technicien, Commercial ; Directeur pour Inventaire, voir plus bas).
13. **Magasinier** : aucun lien vers Dépôt organisé, Lots, Rappels, Déposé chez un client (entrées de `module.config.jsx` en responsable/admin), alors que `5e1b416640` y fait suivre `stock_magasin` aux gestes. Le serveur de cette branche lui refuse encore une partie (`IsResponsableOrAdmin`). À trancher.
14. **1180 et Magasinier** : la colonne 2 est vide, la moitié droite du haut reste blanche (`74-plus-l5.css`, colonnes fixes).

## Recherche : ce qui marche (rendu)
1 lettre : rien. Résultat : dessin, nom, référence, puis « Chercher le numéro de série ». 30 articles : 6 montrés et « 24 autres articles correspondent : précisez la recherche. » Vide : « Aucun article ne porte « SN-9 » », Entrée ouvre `/stock/numero?n=SN-9`.
Entrée ouvre `/stock/produits/2` et vide le champ. Échap ferme (et vide). Panne 500 : phrase claire, pas de second message.

## Autres tailles (Directeur et Magasinier)
1180 × 820, 1024 × 768 : 2 colonnes, rien ne déborde, rail collé au défilement, cibles ≥ 44 px. 800 × 1100 : seul le sous-titre est coupé (« … »).
390 × 844 et 360 × 740 : une colonne, rien ne déborde, 4 onglets, « Plus » allumé, « Toutes les applications » au bas, 16 px au-dessus des onglets. Aucune planche ne dessine cet écran.

## Liens et anciens outils
Les 38 lignes du Directeur mènent chacune à une route existante (cliquées une à une). Aucune entrée de l'ancien menu ne manque dans les routes.
`/stock/receptions-fournisseur` n'a aucun lien dans le code lu, ni dans la lane achats au moment de la lecture : l'écran Achats doit le porter.

## Dépend d'autres lanes
- **ASTK282 (`121bffbfe5`)** : `stock_magasin` n'est pas au registre de cette branche, donc le rail du Directeur n'a pas « Inventaire ». À fusionner avant ou avec cet écran.
- Écrans encore vides à la fin de la lecture : Achats, Mouvements, Inventaire. Fiche et Numéro sont arrivés pendant la relecture ; non relus ici.

## Non vérifié
Vrai serveur (réponses simulées, gardes lues dans le code). Dans mon banc, Prévisions (Directeur) et Quais plantaient avec une réponse vide de forme fausse ; Quais s'affiche avec la bonne forme, Prévisions du Directeur n'a pas été rendu avec de vraies données. Suite de tests non jouée.

## Optionnel
Une croix bleue du navigateur apparaît dans le champ de recherche rempli.

## Passe 2 (après `b70d34282f`) : FIDÈLE
Le verdict PROCHE et les défauts ci-dessus sont ceux de la passe 1. Planche recapturée : 100 textes sur 100, à 1,5 px près ; seul le bouton de sortie s'ajoute.
- **1 à 6 : ok**, rendus avec les droits du registre (Directeur, Administrateur, Commercial responsable, Commercial, Technicien responsable, Technicien, Responsable, Admin Ventes) et ceux du banc (Magasinier). Prévisions du Directeur s'affiche, avec des rapports vides.
- **Menu d'outils de Produits : ok** pour 6 rôles, mêmes gardes.
- **7 : partiel, non bloquant.** Filtre et phrase bons (2 articles sans prix, 2 montrés). Sans `prix_vente_voir` (Technicien, Technicien responsable), le serveur retire le prix : la ligne ouvre encore le catalogue ordinaire, sans phrase. Correction : `perm: 'prix_vente_voir'` sur la ligne (`vues.js`). Et quand aucun article ne manque de prix, « Ces articles n'ont pas de prix de vente » s'affiche au-dessus de « Aucun résultat ».
- **9, 10, 12 : ok. 11 : ok pour Tab**, flèches assumées. 8, 13 : inchangés. 14 : assumé.
- **`stock_magasin` n'est toujours PAS au registre** (`apps/roles/permissions_registre.py` : 0 occurrence ; seulement dans des exemples de contrat). Avec les droits réels, le Directeur n'a pas « Inventaire » dans le rail ; la capture le montre car le banc lui donne ce droit. ASTK282 reste à fusionner.
