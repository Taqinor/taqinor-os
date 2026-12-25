# Tous les chantiers — verdict final de fidélité (lot 4)

Pile `chl5`, commit 5a71bb799a, horloge figée au vendredi 25/12/2026, maquette `Chantiers 1440×900` à sa taille exacte. Écrit à l'aveugle, avant lecture de `verdicts-1` et `verdicts-2`.

- **Sur les données du semis : PROCHE**
- **Sur un état amené à celui de la maquette (simulé : réponses GET remplacées dans le navigateur, rien en base) : PROCHE**

Seuil appliqué partout : FIDÈLE = chaque bloc de la maquette est là, à sa place (2 px près, hors longueur des textes servis), sans élément manquant ni clé non servie ; PROCHE = écarts nommés et mineurs. Les écarts de données et les décisions déjà prises par le fondateur (D-CHL5-11, 12, 14, 24) ne comptent pas.

État simulé : les 12 chantiers de la maquette dans leurs 7 colonnes, 23 clôturés.

Captures (`lot4/preuve-final/`) : `Chantiers-reel`, `sim-Chantiers`, `cote-sim-Chantiers`, `jeu-vue-Liste`, `jeu-vue-Carte`, `jeu-planche`.

## Ce qui sépare encore de la maquette

| # | Où, quoi, combien | Cause | Se ferme comment |
|---|---|---|---|
| 1 | Type du client : « Industriel / Commercial » au lieu de « Commerce » ou « Industrie », et la puissance passe à côté de la ville (« Marrakech · 37 kWc »). | clé non servie | D-CHL5-49 |
| 2 | Pompage : « Agricole (pompage) · 7 kWc » au lieu de « Pompage agricole · 7,5 CV ». | clé non servie | D-CHL5-49 |
| 3 | « Matériel à commander » sur 2 lignes au lieu d'une ; les cartes de « Signé » sont 8 px plus hautes, « Boulangerie Nour » descend de 8 px. | forme | sans le fondateur : laisser la ligne prendre la largeur jusqu'au rond (la maquette y tient) |
| 4 | Lien « Tableau complet » en plus dans la légende. | ajout du produit | D-CHL5-50 |

## Écarts de données seulement (ne comptent pas)

15 cartes au lieu de 12, deux alertes sur certaines cartes, dernière carte de « Signé » coupée au bas, Clôturé 0, « complet » au lieu de « 14 / 14 », « Crochets 3 demandés » non simulé, pastille verte ou ambre de « Prêt à poser » (niveau que j'ai servi).

## Gestes joués

Filtres En retard (1), Matériel manquant (1), Prêts à poser (1), Mes chantiers (0), Tous (15) ; vues Liste et Carte. Aucune erreur. Sur la carte, le fond reste gris sur ce poste (seul le point et « 14 chantiers sans position » s'affichent) : fond de carte externe, à vérifier ailleurs.

## Sort des écarts du tour 2 (lu après le jugement ci-dessus, verdict inchangé)

Verdict du tour 2 : PROCHE.

| Écart du tour 2 | Sort | Preuve |
|---|---|---|
| 1. « DH à encaisser » dans chaque colonne | données (ACHT1530) : avec les montants de la maquette, mêmes sous-titres | `cote-sim-Chantiers` |
| 2. Types longs | encore là, D-CHL5-49 | `cote-sim-Chantiers` |
| 3. « Tableau complet » | encore là, D-CHL5-50 | `cote-sim-Chantiers` |
| 4. Texte vert en 600 au lieu de 700 | fermé : aucun écart de graisse mesuré sur ces textes | `sim-Chantiers-geo.json` |

Régression : aucune.
