# Liste des leads : captures « maquette à gauche, écran construit à droite »

Données inventées des deux côtés (celles de la maquette à gauche, un jeu fictif du même genre à droite).
L'écran construit est monté avec une API simulée, sans préférence de colonnes enregistrée, pas sur un vrai
serveur ni sur un vrai téléphone. Images en double densité.

| Image | Ce qu'elle montre | Verdict |
|---|---|---|
| `01-tableau-1440.png` | Le tableau à 1440 × 900, deuxième ligne survolée pour montrer les gestes. | PROCHE |
| `02-rangee-de-vues.png` | Gros plan de la rangée de vues. | PROCHE |
| `03-par-etape-1440.png` | « Par étape » à 1440 × 900 : « Devis expiré », liseré rouge des cartes qui stagnent, rappel dépassé avec sa date. | PROCHE |
| `04-telephone-390.png` | La liste au téléphone, 390 × 844. | PROCHE |
| `05-barre-de-selection.png` | Trois lignes cochées. La maquette n'a pas cet état : à gauche, son tableau sans coche. | PROCHE (le tableau seul est comparable) |
| `06-panneau-de-filtres.png` | Le panneau « Filtres » ouvert. | PROCHE |
| `07-creation-courte.png` | La création courte (« Saisie express »). La maquette n'a pas ce formulaire : à gauche, son menu « ⋯ » qui porte l'entrée. | ÉLOIGNÉ (rien à quoi comparer le formulaire) |
| `08-effacer-les-filtres.png` | Construit seulement : étape « Contacté » et recherche « Exemple » posées sous « À traiter », puis après « Effacer les filtres » : filtre et recherche effacés, on reste sur « À traiter ». | sans maquette |
| `09-tableau-1440-sombre.png` | Le tableau à 1440 × 900 avec l'ERP en thème sombre. | sans maquette (elle n'a que le clair) |
| `10-telephone-390-sombre.png` | La liste au téléphone, 390 × 844, en thème sombre. | sans maquette |

Règle en thème sombre : la liste suit le thème de l'ERP (ses jetons sont reportés sur ceux de l'ERP dans `styles/lead/30-board-lb.css`), et chaque couleur de sens y a sa teinte sombre lisible ; le clair ne change pas.

## Écarts VOULUS (décisions du fondateur)

- Le menu et le bandeau de l'ERP sont gardés (au téléphone : en-tête et barre d'onglets).
- La colonne « Actions » est affichée par défaut (au repos à l'ordinateur, seule la croix se voit).
- La marque « Devis expiré » est gardée sur la carte.
- (28/12) Au téléphone, une seule ligne de gestes : WhatsApp, Appeler et « ⋯ » ; « Marquer perdu » (la croix) est dans le menu « ⋯ », avec « Annuler » sur son formulaire. À l'ordinateur, la colonne « Actions » ne change pas.
- (28/12) « Dernier contact » n'est plus affichée d'emblée (le serveur ne sert pas la date) ; « Colonnes » permet de l'ajouter et un choix déjà enregistré qui la montre est gardé.
- (28/12) La carte « Par étape » reste sans score, étiquettes, montant ni ancienneté, comme la maquette.
- (28/12) La « Saisie express » est gardée telle quelle ; elle sera redessinée avec la fiche.

## Nombres des vues pendant une recherche

Image 08 : sous une recherche, les vues ne montrent volontairement aucun nombre, parce que la recherche suspend la vue choisie et porte sur toute la liste : un nombre par vue ne serait pas celui qu'on obtient en cliquant (rien à corriger).

## Écarts restants

- Tableau : « Suivi par » réduit aux initiales ; 14 lignes entières à 1440 au lieu de 17 ; un rappel dépassé passe sur deux rangs (action, puis date : ligne de 46 px au lieu de 38). À 1366, « Karim Illustratif-Benexemple » est coupé (nom complet en infobulle).
- Tableau : le pied garde « Grouper ». Si l'utilisateur ajoute « Dernier contact », la colonne reste un tiret (la liste ne sert aucune date) et, à 1366, des noms et des villes sont coupés.
- En-tête : ni « Ctrl K » ni « Tout est à jour ».
- Rangée de vues : « Plus tard » et « Mes leads » passent dans « Autres listes ».
- Par étape : environ 4 cartes entières par colonne au lieu de 5 ; colonnes plus étroites. La pastille de retard et l'action tiennent sur une ligne (pastille et icône du devis resserrées) ; la date d'un rappel dépassé et « Aujourd'hui · action » passent encore sur deux lignes, et la ligne ville · type · kWc est parfois abrégée.
- Téléphone : 5 leads entiers au lieu de 8 (lignes de 75 à 77 px ; la place restante est prise par l'en-tête de l'ERP, la barre d'onglets et la réserve du bouton flottant « Nouveau lead »).
- Filtres : la maquette liste des rubriques à sous-menus, le construit montre cinq champs et « Plus de filtres ».

## Dépendances

- « Fiches masquées : Froid, Signé » n'a pas de nombre : il viendra avec la route des compteurs du serveur (`leads/compteurs`), pas encore branchée.
