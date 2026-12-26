# Page du client — verdict final de fidélité (lot 4)

Pile `chl5`, commit 5a71bb799a, horloge figée au vendredi 25/12/2026, maquette `TelClient 390×844` à sa taille exacte. Écrit à l'aveugle, avant lecture de `verdicts-1` et `verdicts-2`.

- **Sur les données du semis : PROCHE**
- **Sur un état amené à celui de la maquette (simulé : réponses GET remplacées dans le navigateur, rien en base) : PROCHE**

Seuil appliqué partout : FIDÈLE = chaque bloc de la maquette est là, à sa place (2 px près, hors longueur des textes servis), sans élément manquant ni clé non servie ; PROCHE = écarts nommés et mineurs. Les écarts de données et les décisions déjà prises par le fondateur (D-CHL5-11, 12, 14, 24) ne comptent pas.

État simulé : pose planifiée à confirmer, étape 3 sur 7, deux nouvelles, trois documents, conseillère Salma.

Captures (`lot4/preuve-final/`) : `PageClient-{69-iv10,69-iv11,73-iv4,73-iv5,73-iv6,74-iv7}-{390,360}`, `cote-PageClient-iv10`, `sim-PageClient-{390,360}`, `cote-sim-PageClient`, `cote-telephones-reste`.

## Ce qui sépare encore de la maquette

| # | Où, quoi, combien | Cause | Se ferme comment |
|---|---|---|---|
| 1 | Troisième ligne de « Vos documents » : « Panneaux : 25 ans · Onduleur : 10 ans » au lieu de « Garanties et notices : remises le jour de la réception » ; absente sur le semis. | contenu à trancher | D-CHL5-48 |
| 2 | « Reçu de l'acompte · 11 déc. » sans le montant (maquette : 18 600 DH). | montant volontairement absent du lien public | D-CHL5-47 et 57 |
| 3 | Lignes de documents 49 px au lieu de 45 ; « Télécharger » +4 puis +8 px, texte du reçu +7 px, dernière ligne +10 px ; le bloc finit vers 745 px au lieu de 733. Étapes +2 px. | forme | sans le fondateur : hauteur de ligne à 45 px |
| 4 | Semis (69) : aucune date devant « Devis signé » et « Matériel commandé », pas de bloc « Dernières nouvelles » ; les documents remontent de 111 px. | données non saisies | un semis avec dates et photos relues |
| 5 | Entreprise (74) : « Bonjour » seul, sans nom ; l'étape 5 passe sur 2 lignes. | forme mineure | sans le fondateur : « Bonjour » suivi du nom de la société |
| 6 | À 360×740 : « Confirmer cette date » et les étapes tiennent sans coupure ; dans l'état simulé le reçu est à moitié sous la barre du bas, la page défile. | hauteur du téléphone | rien à faire |

## Écarts de données seulement (ne comptent pas)

« TAQINOR DÉMO », dates, « TAQINOR Démo, votre installateur » quand aucune conseillère n'est affectée. « Nous vous écrivons à chaque étape » est retiré par décision (D-CHL5-24).

## Gestes joués

Six liens clients ouverts en 390 et 360 px, sans compte. Aucun 4xx/5xx, aucune erreur console. Rien n'a été confirmé ni demandé au nom d'un client.

## Sort des écarts du tour 2 (lu après le jugement ci-dessus, verdict inchangé)

Verdict du tour 2 : PROCHE.

| Écart du tour 2 | Sort | Preuve |
|---|---|---|
| 1. Montant de l'acompte | encore là, D-CHL5-47 | `cote-sim-PageClient` |
| 2. Garanties et notices | encore là, D-CHL5-48 : autre texte quand les durées sont servies, rien sinon | `cote-sim-PageClient` |
| 3. Photos sur leur propre ligne | fermé : à côté du texte de la nouvelle | `cote-sim-PageClient` |
| 4. « suit votre dossier » | fermé : « votre conseillère » | `cote-telephones-reste` |
| Documents +3 et +7 px | encore là : +3 à +8 px, dernière ligne +10 | `sim-PageClient-390-geo.json` |
| 70 : « Bonjour, » sans prénom | non remesuré sur 70 ; sur 74 (entreprise) « Bonjour » seul, sans virgule | `cote-telephones-reste` |

Régression : aucune.
