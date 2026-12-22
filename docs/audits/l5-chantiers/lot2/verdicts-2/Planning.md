# Planning — seconde passe : PROCHE (passe 1 : PROCHE)

/planification, 1440×900. Pile chl5, sha e83a4ced0, rev_directeur, date du serveur 22/12. 0 erreur de console, 0 réponse 4xx/5xx. La fenêtre d'accueil (« Plus tard ») n'est pas comptée. Captures `preuve-2/Planning-reel.png` et `Planning-geste-autres-vues.png` (le clic sur « Autres vues » par getByRole('button') a expiré, probablement un `<details>` ; l'écran est resté inchangé).

## Écarts restants
| n° | type | mesure | où / code probable |
|---|---|---|---|
| 1 | a | Les cases libres disent « Aucun chantier » (22 fois) au lieu de « Libre » (0 fois). | `PlanificationPage.jsx` (case vide) |
| 2 | a | Quand le texte d'une carte passe à la ligne, la ligne suivante commence par « · » (« Mohammedia / · Pose · 120 kWc », « Fès / · Raccordement / · 6,6 kWc »). Les noms sont coupés (« Coopérative Ag… », « Ferme Aït Lahc… »). | carte de la grille / PlanificationPage.jsx |
| 3 | a | La grille défile à l'intérieur (pl-grille 668 px visibles pour 866 de contenu ; colonne de côté 796 pour 921). | `.pl-grille`, `.pl-cote` |
| 4 | a | Le sélecteur Semaine / Mois / Carte est remplacé par « Autres vues ». L'en-tête n'a ni recherche, ni « Tout est à jour », ni « Nouveau chantier ». | en-tête du planning |
| 5 | a | « À placer » n'a ni poignée, ni cadenas, ni la phrase « Glissez… » (qui ne s'affiche que si `placables.length > 0`). | `PlanificationPage.jsx:1241` |
| 6 | a | La charge s'écrit « jours · 7 interventions ». La légende n'a que 2 entrées. La carte de conflit nomme « Youssef Technicien » (un compte). Villa Idrissi n'apparaît nulle part. | colonne de côté |
| 7 | d | Pas de ligne météo. | — |

## Sort des écarts de la passe 1
Libellés d'équipe qui se chevauchent : **réglé** (plus vu). Légende hors de l'écran : **réglé** (visible à y=860). « Libre » : **non fait**. Points en début de ligne : **non fait**. Sélecteur de vues : **non fait**. Défilement interne : **non fait**.
