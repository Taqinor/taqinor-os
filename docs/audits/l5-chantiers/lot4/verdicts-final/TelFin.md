# Fin de journée — verdict final de fidélité (lot 4)

Pile `chl5`, commit 5a71bb799a, horloge figée au vendredi 25/12/2026, maquette `TelPhotos 390×844` à sa taille exacte. Écrit à l'aveugle, avant lecture de `verdicts-1` et `verdicts-2`.

- **Sur les données du semis : PROCHE**
- **Sur un état amené à celui de la maquette (simulé : réponses GET remplacées dans le navigateur, rien en base) : FIDÈLE**

Seuil appliqué partout : FIDÈLE = chaque bloc de la maquette est là, à sa place (2 px près, hors longueur des textes servis), sans élément manquant ni clé non servie ; PROCHE = écarts nommés et mineurs. Les écarts de données et les décisions déjà prises par le fondateur (D-CHL5-11, 12, 14, 24) ne comptent pas.

État simulé : 52 panneaux, 31 photos, 8 h 10, 11 sur 11, 148 séries sur 216, 3 photos choisies, un mot tapé. « Terminer la journée » n'a jamais été touché.

Captures (`lot4/preuve-final/`) : `TelFin-reel`, `cote-TelFin`, `sim-TelFin`, `sim-TelFin-mot`, `cote-sim-TelFin`.

## Ce qui sépare encore de la maquette

| # | Où, quoi, combien | Cause | Se ferme comment |
|---|---|---|---|
| 1 | Semis : 0 photo choisie sur 3, 6 points sur 11, photo de nettoyage absente ; mêmes blocs, mêmes positions (2 px). | état du semis | une donnée d'essai en fin de journée |
| 2 | Sous-titre « Le bureau les relit avant de les montrer au client. » sur 2 lignes au lieu de « avant l'envoi. » sur 1 ; les vignettes ne bougent pas. | rédaction | sans le fondateur : raccourcir la phrase |
| 3 | Pied : « Le client verra les photos relues par le bureau. » au lieu de « Le client reçoit : étape, 3 photos, heure de retour demain. » | rédaction ; l'heure de retour n'est pas servie | sans le fondateur : dire au moins « étape et 3 photos » ; l'heure dépend de D-CHL5-51 |
| 4 | Carte jaune : « Le mot pour demain partira avec « Terminer la journée ». » ; la phrase « 3 photos partiront dès qu'il y a du réseau » n'a pas été provoquée sur cet écran. | état hors ligne non atteint | à vérifier |

## Écarts de données seulement (ne comptent pas)

Noms des vignettes (Structure, Panneaux…), « 148 séries relevées sur 216 ».

## Gestes joués

Choix de 3 photos et saisie du mot dans l'état simulé ; écritures bloquées. Aucune erreur.

## Sort des écarts du tour 2 (lu après le jugement ci-dessus, verdict inchangé)

Verdict du tour 2 : PROCHE.

| Écart du tour 2 | Sort | Preuve |
|---|---|---|
| 1. Check-list dite deux fois | fermé : « Check-list du jour : 11 sur 11 » | `cote-sim-TelFin` |
| 2. « 148 sur 216 appareils relevés » | partiel : « 148 séries relevées sur 216 », même sens | `cote-sim-TelFin` |
| 3. Libellés +2,5 px | fermé à 2 px près (−2 px) | `sim-TelFin-mot-geo.json` |
| 4. Bandeau du mot saisi | encore là ; la phrase du bas tient sur une ligne avec réseau | `cote-sim-TelFin` |

Régression : aucune. D-CHL5-4 couvre les phrases « avant de les montrer au client » et « photos relues par le bureau » : elles ne comptent donc pas comme écarts.
