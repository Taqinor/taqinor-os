# Ma journée — verdict final de fidélité (lot 4)

Pile `chl5`, commit 5a71bb799a, horloge figée au vendredi 25/12/2026, maquette `TelJournee 390×844` à sa taille exacte. Écrit à l'aveugle, avant lecture de `verdicts-1` et `verdicts-2`.

- **Sur les données du semis : PROCHE**
- **Sur un état amené à celui de la maquette (simulé : réponses GET remplacées dans le navigateur, rien en base) : PROCHE**

Seuil appliqué partout : FIDÈLE = chaque bloc de la maquette est là, à sa place (2 px près, hors longueur des textes servis), sans élément manquant ni clé non servie ; PROCHE = écarts nommés et mineurs. Les écarts de données et les décisions déjà prises par le fondateur (D-CHL5-11, 12, 14, 24) ne comptent pas.

État simulé : un seul arrêt aujourd'hui, 14 photos, 5 points restants, 96 sur 216, départ du dépôt 07:30, 60 panneaux et 4 rails à charger.

Captures (`lot4/preuve-final/`) : `TelJournee-reel`, `cote-TelJournee`, `sim-TelJournee`, `cote-sim-TelJournee`.

## Ce qui sépare encore de la maquette

| # | Où, quoi, combien | Cause | Se ferme comment |
|---|---|---|---|
| 1 | Semis : dès qu'il y a un second arrêt dans la journée, la carte sombre passe de 212 à 185 px, les lignes « À faire » de 61 à 49 px, et tout remonte (« Itinéraire » −29 px, « Numéros de série » −70 px, « Ensuite » −78 px), alors qu'environ 55 px restent vides sous « Ensuite ». | forme : le mode serré s'applique même quand la place existe | sans le fondateur : ne resserrer que si le contenu dépasse réellement |
| 2 | État simulé : « 60 panneaux mono 550W, 4 rails aluminium » passe sur 2 lignes, la seconde est à moitié cachée par le bouton « Il me manque du matériel » (la maquette tient sur une ligne : « 60 panneaux, 4 rails »). | forme : noms de catalogue entiers | sans le fondateur : nom court par famille d'article, ou une ligne avec points de suspension |
| 3 | « Départ du dépôt à 07:30 » n'apparaît jamais avec de vraies données ; je ne l'ai qu'en simulation. | clé non servie | D-CHL5-51 (heure de départ du dépôt) |
| 4 | « Suivi actif » en plus à droite de « À faire sur ce chantier ». | information de position | D-CHL5-53 et 54 |

## Écarts de données seulement (ne comptent pas)

« Tout est envoyé » au lieu de « 3 à envoyer » (file vide), « sam. 26 » pour « samedi 19 », « Usine Atlas Plast », 96 sur 222.

## Gestes joués

Ouverture de l'écran et retour. Le retour à cet écran hors ligne a donné une page blanche dans mon script, après un rechargement complet provoqué par lui : non prouvé, « à vérifier ».

## Sort des écarts du tour 2 (lu après le jugement ci-dessus, verdict inchangé)

Verdict du tour 2 : PROCHE.

| Écart du tour 2 | Sort | Preuve |
|---|---|---|
| 1. « Tout est envoyé » en jaune avec nuage | fermé : pastille blanche, coche verte | `cote-sim-TelJournee` |
| 2. Départ du dépôt absent | encore là, D-CHL5-51 | `TelJournee-reel` |
| 3. « Suivi actif » | encore là, D-CHL5-54 | `cote-sim-TelJournee` |
| Variante serrée, 55 px blancs (rangée dans les données au tour 2) | encore là ; je la compte comme forme, car la place vide suffirait | `cote-TelJournee` |

Régression : aucune. La ligne « À charger » à moitié cachée n'était pas relevée au tour 2.
