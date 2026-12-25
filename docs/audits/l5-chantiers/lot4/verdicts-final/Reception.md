# Réception — verdict final de fidélité (lot 4)

Pile `chl5`, commit 5a71bb799a, horloge figée au vendredi 25/12/2026, maquette `Reception 1180×820` à sa taille exacte. Écrit à l'aveugle, avant lecture de `verdicts-1` et `verdicts-2`.

- **Sur les données du semis : PROCHE**
- **Sur un état amené à celui de la maquette (simulé : réponses GET remplacées dans le navigateur, rien en base) : PROCHE**

Seuil appliqué partout : FIDÈLE = chaque bloc de la maquette est là, à sa place (2 px près, hors longueur des textes servis), sans élément manquant ni clé non servie ; PROCHE = écarts nommés et mineurs. Les écarts de données et les décisions déjà prises par le fondateur (D-CHL5-11, 12, 14, 24) ne comptent pas.

État simulé : étape 2 « Réserves » en cours, 6 essais sur 6, 1 réserve ouverte, 15 numéros de série sur 15, solde 24 300 DH.

Captures (`lot4/preuve-final/`) : `Reception-reel`, `sim-Reception`, `sim-Reception-entier`, `cote-sim-Reception`.

## Ce qui sépare encore de la maquette

| # | Où, quoi, combien | Cause | Se ferme comment |
|---|---|---|---|
| 1 | « Étanchéité des passages de toit » et « Production visible par le client » disent toujours « À renseigner » : aucune donnée n'existe pour elles. Dans le même cadre l'en-tête affiche « 6 sur 6 » en vert et l'étape 1 « Fait · 6 sur 6 » : l'écran se contredit, et ces deux lignes ne peuvent jamais être remplies. | clé non servie ; le compte porte sur les essais, pas sur les lignes affichées | migration nécessaire pour les deux constats ; sans le fondateur : en attendant, écrire « 6 essais sur 6 » |
| 2 | Semis (chantier 75) : aucun essai saisi, le cadre des vérifications est vide avec « Ouvrir la fiche du chantier », l'étape 1 est en cours et les réserves remontent de 126 px. | état du semis | un semis avec les essais saisis |
| 3 | Bouton « Ajouter » au lieu de « Dicter » dans les réserves (« Photo » +18 px). | dictée absente ici | D-CHL5-42 |
| 4 | « Identifiants de l'application » : « Pas encore créés, à faire ailleurs. » au lieu de « Créer maintenant », ligne +48 px. | geste non ouvert | D-CHL5-46 |
| 5 | « Documents remis » compte « 4 sur 4 » et marque la notice et les numéros de série « facultatif » ; la maquette compte « 6 sur 7 · 1 manque ». Notice −17 px, numéros −19 px. | règle de remise | D-CHL5-45 |
| 6 | « Le client est prévenu quand elle est levée » absent sous la réserve. | non fait | D-CHL5-43 |
| 7 | Texte sous la signature : « Deux temps : le procès-verbal… » au lieu de « Après la signature : le client reçoit son dossier… » | à trancher | D-CHL5-44 |
| 8 | En plus : « Générer le pack de remise », « Voir le procès-verbal », « Signature de la réception », « Voir les essais ». | fonctions réelles | rien à faire, elles tiennent dans le cadre |
| 9 | « Tout est enregistré » au lieu de « … sur la tablette » et « 2 à envoyer ». | état hors ligne non essayé ici | à vérifier |

## Écarts de données seulement (ne comptent pas)

Nom « Omar Chraibi », dates, « Équipe Youssef », essais du 25 déc.

## Gestes joués

Écran ouvert et défilé. Aucun acte signé, aucune réserve ajoutée.

## Sort des écarts du tour 2 (lu après le jugement ci-dessus, verdict inchangé)

Verdict du tour 2 : PROCHE.

| Écart du tour 2 | Sort | Preuve |
|---|---|---|
| 1. Durées des garanties « à renseigner » | fermé : 25, 10 et 3 ans | `cote-sim-Reception` |
| 2. Liste remise coupée après six lignes | fermé dans l'état simulé ; sur le semis, « Encore 3 pièces plus bas » annonce la suite | `cote-sim-Reception`, `Reception-reel` |
| 3. « En plus, hors compte… » | fermé : phrase retirée ; le compte reste « 4 sur 4 » (D-CHL5-45) | `cote-sim-Reception` |
| 4. Lignes d'essais au lieu des constats du client, photo absente | partiel : les six constats et la photo sont là, mais deux ne peuvent pas être remplis | `cote-sim-Reception` |
| 5. « essais du … » | encore là | `cote-sim-Reception` |
| 6. Trois boutons sur la réserve | fermé : « Modifier » seul | `cote-sim-Reception` |
| 7, 8, 9, 10 | encore là : D-CHL5-42, 43, 46, 44 | `cote-sim-Reception` |
| 11. Deux liens en plus | encore là, sans gêne | `cote-sim-Reception` |

Régression : une contradiction nouvelle, née de la fermeture partielle du point 4 : « 6 sur 6 » vert au-dessus de deux lignes « À renseigner ».
