# Matériel — verdict final de fidélité (lot 4)

Pile `chl5`, commit 5a71bb799a, horloge figée au vendredi 25/12/2026, maquette `Materiel 1440×900` à sa taille exacte. Écrit à l'aveugle, avant lecture de `verdicts-1` et `verdicts-2`.

- **Sur les données du semis : PROCHE**
- **Sur un état amené à celui de la maquette (simulé : réponses GET remplacées dans le navigateur, rien en base) : FIDÈLE**

Seuil appliqué partout : FIDÈLE = chaque bloc de la maquette est là, à sa place (2 px près, hors longueur des textes servis), sans élément manquant ni clé non servie ; PROCHE = écarts nommés et mineurs. Les écarts de données et les décisions déjà prises par le fondateur (D-CHL5-11, 12, 14, 24) ne comptent pas.

État simulé : 5 jours de pose, les 5 lignes de la maquette, 3 articles à commander, 60 panneaux et 4 rails à charger, en directeur.

Captures (`lot4/preuve-final/`) : `Materiel-reel`, `Materiel-reel-dir`, `sim-Materiel`, `cote-sim-Materiel`, `jeu-commande`.

## Ce qui sépare encore de la maquette

| # | Où, quoi, combien | Cause | Se ferme comment |
|---|---|---|---|
| 1 | Semis : 9 chantiers à venir ; la liste s'efface à la cinquième ligne avec une pastille « Déjà sur le chantier : 2 ↓ ». Le bloc « Déjà sur le chantier » de la maquette n'est donc pas visible sans défiler. | quantité du semis | rien à faire |
| 2 | Semis : 6 jours de pose au lieu de 5, tuiles plus étroites et sans point (« Ven 25 » pour « Ven. »). | quantité du semis | rien à faire |
| 3 | Ligne « Dossier réseau (loi 82-21) à renseigner » en plus sur presque chaque chantier du semis (+18 px par ligne). | règle 82-21 | D-CHL5-41 |
| 4 | État simulé : le nom de catalogue « câble solaire 6 mm² » ajoute une ligne au Riad Fassi (+8 puis +18 à +20 px pour les lignes du dessous) ; l'équipe de Bennani passe sous le nom. | longueur des noms servis | rien à faire, tout reste visible |

## Écarts de données seulement (ne comptent pas)

« 3 crochets de toit, demande du chantier » au lieu de « demandés par l'équipe ce matin », « Coffret AC 25 A », dates. En responsable, « Commander est réservé… » remplace le bouton : règle de droits.

## Gestes joués

« Préparer la commande (2 articles) » ouvre bien la relecture par fournisseur, fermée sans créer de bon. Aucune erreur.

## Sort des écarts du tour 2 (lu après le jugement ci-dessus, verdict inchangé)

Verdict du tour 2 : FIDÈLE après correction.

| Écart du tour 2 | Sort | Preuve |
|---|---|---|
| 1. Tuiles de jours centrées | données : à 5 jours, elles sont celles de la maquette | `cote-sim-Materiel` |
| 2. Ligne 82-21 | encore là, D-CHL5-41 | `Materiel-reel-dir` |
| 3. Pastille flottante | données : absente à 5 chantiers | `cote-sim-Materiel` |
| À vérifier : colonne de droite 36 px plus large | non reproduit : elle est à sa place | `sim-Materiel-geo.json` |
| Pas jugé : « Liste de chargement » | jugé : présent, à la maquette | `cote-sim-Materiel` |

Régression : aucune.
