# L5 Stock, tour 0 : les écrans actuels

Aucun serveur réel. Les requêtes `/api/**` sont interceptées par Playwright (`page.route`) et servies avec des données d'exemple écrites dans `capture.mjs` (24 produits, 5 fournisseurs, 3 emplacements). Les chiffres affichés ne décrivent donc aucune réalité : seules la mise en page et l'interface comptent.

Relancer :

```
cd frontend && npm ci && npx vite --port 5199 --host 127.0.0.1   # dans un terminal
node docs/audits/l5-stock/captures/capture.mjs                    # dans un autre
```

Variables : `BASE`, `PREFIX` (défaut `avant`), `ONLY=stock,fiche-produit` (identifiants d'écran).

Mesures : « y » = ordonnée en px de la première ligne utile, au chargement, sans défiler. « boutons » = boutons visibles dans la fenêtre, dans le contenu ou le dialogue (barre latérale et barre du haut exclues). « hauteur » = hauteur totale à faire défiler.

## Bureau 1440×900

- `avant-stock-bureau` : deux en-têtes empilés (« Stock » puis « Produits en stock »), 4 tuiles, 10 boutons d'action sur deux rangs, puis le Pilotage ouvert par défaut. Aucun produit du catalogue à l'écran : la première ligne du catalogue est à y=4666 (5 hauteurs d'écran), page de 6612 px, 22 boutons. Les tableaux du Pilotage sont coupés à droite et les noms tiennent sur 4 à 5 lignes.
- `avant-catalogue-sans-pilotage-bureau` (après un clic sur « Pilotage ») : le bloc « Prêt pour les devis », déplié, prend la place. Le catalogue reste à y=1260, page de 3206 px, 14 boutons. Ses lignes « à compléter » viennent des données d'exemple (elles contredisent la tuile « Sans prix 0 »).
- `avant-fiche-produit-bureau` (action de ligne « Fiche produit ») : dialogue propre, 6 onglets, 9 boutons. « 1 bons de commande en cours » (accord faux). « BCF » non expliqué.
- `avant-nouveau-produit-bureau` : une seule longue colonne dans un dialogue, contenu de 2515 px pour environ 830 visibles. Prix de vente en bas du premier écran, boutons d'enregistrement hors écran. 13 champs visibles.
- `avant-inventaire-bureau` : saisie de 24 produits dans une fenêtre qui en montre 5. La dernière ligne visible est suivie du pied du dialogue. SKU cassés sur 2 lignes. 3 boutons.
- `avant-transferer-bureau` : formulaire, réappro par emplacement, historique et « Gérer les emplacements » dans le même dialogue. L'historique est coupé en milieu de ligne. 6 boutons.
- `avant-mouvements-bureau` : lisible. Première ligne à y=304, 28 boutons, page de 2141 px. La colonne « Par » est coupée à droite. Deux boutons d'export différents (« Exporter Excel » et « Exporter »).
- `avant-fournisseurs-bureau` : première ligne à y=267, 24 boutons. La colonne « Produits » est coupée. La colonne « Candidature » est vide (peut venir des données d'exemple).
- `avant-bons-commande-bureau` : lisible, première ligne à y=323, 29 boutons. Les lignes « Reçu » et « Brouillon » ont le même gris.
- `avant-bon-commande-dialogue-bureau` (BCF envoyé) : les lignes commandées arrivent après en-tête, incoterm et accusé, à y=691. La colonne « À recevoir » empile quantité, numéros de série, lot et date dans une cellule. Contenu de 1347 px, 13 champs visibles. Le format de date `mm/dd/yyyy` vient du navigateur sans écran, pas de l'application.
- `avant-receptions-bureau` : lisible, première ligne à y=267, 17 boutons. Le texte d'aide de la recherche est coupé. La liste n'est pas triée par numéro (ordre des données d'exemple).
- `avant-lots-entrepot-bureau` : deux outils (suggestion FEFO, traçabilité) passent avant la liste. Première ligne à y=579, 29 boutons (dont un « Sortir » par ligne). « FEFO » non traduit.
- `avant-entrepot-bureau` : 5 cartes, 2 boutons. Les cartes touchent le sous-titre (aucune marge). Titre de la barre du haut « Stock » seulement. « what-if » en anglais.
- `avant-scanner-bureau` : sobre, 4 boutons, 3 champs. Les onglets touchent le sous-titre. Le formulaire occupe toute la largeur et le reste de l'écran est vide.
- `avant-picking-bureau` : titre en anglais (« Picking »). Le formulaire « Nouvelle vague » passe avant la liste (première ligne à y=450) et les vagues sont entièrement dépliées (1226 px). Les boutons « Prélever » ne sont pas alignés avec leur champ. 10 boutons.
- `avant-casiers-bureau` : 3 tableaux et un formulaire empilés (1274 px), 11 boutons visibles. « reslotting » en anglais. « Supprimer » à côté de « Désactiver » sur chaque ligne. L'entrée active de la barre latérale est cachée sous « Toutes les apps ».

## Téléphone 390×844 (tactile)

- `avant-stock-telephone` : les 4 tuiles occupent tout le premier écran. « Nouveau produit » est à moitié sous la barre d'onglets. Première ligne de tableau (Pilotage) à y=1622, page de 17 208 px. La position de la première fiche du catalogue n'a pas été mesurée.
- `avant-fiche-produit-telephone` : **dialogue cassé**. Titre coupé et recouvert par la croix, sous-titre, onglets (2 visibles et demi sur 6), tableau et bouton du bas coupés à droite.
- `avant-mouvements-telephone` : titre de la barre tronqué (« Mouv… »). Chaque carte met en grand un nombre sans libellé (la quantité « Avant », 187), qui se lit comme le mouvement. Onglets sur 2 rangs, nom du produit tronqué. Page de 7006 px, 10 boutons.
- `avant-scanner-telephone` : tient sur un écran, 4 boutons, 3 champs. Aucun bouton visible pour scanner avec la caméra.
- `avant-receptions-telephone` : titre tronqué (« Réce… »). Même nombre sans libellé en grand (articles reçus). Environ 2 cartes et demie par écran, 6 boutons.

## Non rendu ou non vérifié

- Non photographiés : les entrées de la barre latérale hors liste demandée, le dialogue « Valorisation », « Pertes », l'import et le scanner caméra.
- 12 routes hors Stock sont servies vides (notifications, thème, paramètres, vues enregistrées, champs personnalisés, etc.).
- Sur `/stock`, la console affiche un avertissement React de clés en double (clé `undefined`). Cause non recherchée : elle peut venir des données d'exemple.
- Thème sombre et autres rôles non capturés (rôle admin avec les droits d'achat et de mouvement de stock).
