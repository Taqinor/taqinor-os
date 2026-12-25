# Planning — verdict final de fidélité (lot 4)

Pile `chl5`, commit 5a71bb799a, horloge figée au vendredi 25/12/2026, maquette `Planning 1440×900` à sa taille exacte. Écrit à l'aveugle, avant lecture de `verdicts-1` et `verdicts-2`.

- **Sur les données du semis : PROCHE**
- **Sur un état amené à celui de la maquette (simulé : réponses GET remplacées dans le navigateur, rien en base) : PROCHE**

Seuil appliqué partout : FIDÈLE = chaque bloc de la maquette est là, à sa place (2 px près, hors longueur des textes servis), sans élément manquant ni clé non servie ; PROCHE = écarts nommés et mineurs. Les écarts de données et les décisions déjà prises par le fondateur (D-CHL5-11, 12, 14, 24) ne comptent pas.

État simulé : semaine du 28/12, 3 équipes, conflit lundi, Équipe Youssef en congé vendredi. La seconde carte « Proposé ici » et « Équipe Karim (Équipe Karim) » viennent de mon remède simulé, pas du produit.

Captures (`lot4/preuve-final/`) : `Planning-reel-21`, `Planning-reel-28`, `sim-Planning`, `cote-sim-Planning`, `jeu-conflit`, `jeu-planning-suiv`, `jeu-planche`.

## Ce qui sépare encore de la maquette

| # | Où, quoi, combien | Cause | Se ferme comment |
|---|---|---|---|
| 1 | Rangée météo : ni ciel ni température par jour (« Soleil · 19° ») ; seules la pluie et les « positions à renseigner » se lisent. | clé non servie | D-CHL5-40 |
| 2 | Carte du conflit plus haute : bouton « Régler le conflit » +45 px, « À placer » +37 px, titre 15 px au lieu de 17 ; « Glissez une carte sur un jour libre » finit coupée au bas de sa carte dans l'état simulé. | forme : texte du remède plus long | sans le fondateur : raccourcir le remède (« Déplace aussi… » en une ligne) |
| 3 | « Proposé ici » tient sur 1 jour avec « Valider », la maquette l'étend sur les jours de la pose ; texte serré sur 5 à 6 lignes. | forme | sans le fondateur : étendre la carte sur la durée proposée |
| 4 | « Attend le matériel » sans « : pas encore commandé ». | rédaction | sans le fondateur : ajouter la raison |
| 5 | Charge : « · 4 avec le Riad Fassi » absent ; une ligne « Véhicule au garage lun. 28 » en plus au ras du bas. | forme mineure | sans le fondateur : une ligne |
| 6 | En plus : « Autres vues », légende « Conflit », icônes de calendrier, « jours 1 à 2 », « Retirer ». | fonctions réelles | rien à faire |
| 7 | Semis (21/12) : dimanche travaillé donc 7 colonnes, 5 lignes au lieu de 3 ; dernière ligne coupée au bas, « Glissez une carte… » hors de vue. | quantité du semis | rien à faire |

## Écarts de données seulement (ne comptent pas)

4 équipes au 28/12 au lieu de 3, dates, « Riad Fassi · Raccordement ».

## Gestes joués

« Régler le conflit » ouvre « Replanifier la pose » avec date et technicien proposés, refermé sans valider ; semaine suivante. Aucune erreur.

## Sort des écarts du tour 2 (lu après le jugement ci-dessus, verdict inchangé)

Verdict du tour 2 : PROCHE.

| Écart du tour 2 | Sort | Preuve |
|---|---|---|
| 1. Ciel et température | encore là, D-CHL5-40 | `Planning-reel-28` |
| 2. Charge non alignée à droite | fermé : toutes les lignes finissent à x=1406 | `Planning-reel-28-geo.json` |
| 3. « À placer » coupé | partiel : entier et aide visible la semaine du 28 ; la semaine du 21, trois cartes et demie puis « + 2 autres à voir plus bas » | `cote-Planning-colonne` |
| 4. « daté ou non » | fermé : « 1 prêt à poser, sans date » | `cote-Planning-colonne` |
| 5. Proposition sans raison | partiel : « Matériel arrivé » s'affiche, la météo non | `jeu-planche` |
| 6. « Indisponibilité » et « Autres vues » | partiel : la première est rangée dans la seconde | `Planning-reel-28` |
| 7. « Le client n'est pas prévenu automatiquement » | encore là, exact à ce jour | `jeu-conflit` |
| 8. Icônes, légende « Conflit » | encore là, sans gêne | `cote-sim-Planning` |

Régression : aucune. Réserve : dans l'état simulé, une partie de la longueur du remède vient de ma donnée (« Équipe Karim (Équipe Karim) »).
