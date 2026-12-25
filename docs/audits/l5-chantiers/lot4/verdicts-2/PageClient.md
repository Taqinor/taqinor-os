# Page du client — PROCHE

Relecteur neuf FIDELITE4b, lot 4 tour 2. Pile `chl5` (front 5261), commit b13448bbf3, horloge du navigateur au vendredi 25/12/2026 10:30 (+01:00). Jugement rendu à l'aveugle, avant toute lecture de `verdicts-1/`. Captures dans `docs/audits/l5-chantiers/lot4/preuve-2/`. « simulé » = réponse de lecture remplacée dans le navigateur, toute écriture bloquée.
Colonne « Se ferme sans le fondateur ? » : oui, ou le numéro de la décision ouverte.

Maquette : `maquettes/captures/TelClient.png`. Captures : `PageClient-69-iv10-390.png`, `-360.png`, `PageClient-73-iv4-390.png`, `PageClient-74-iv7-390.png` (réels), `sim-PageClient-390.png`, `sim-PageClient-360.png` (simulés), `duo-sim-PageClient.png`. Aucune erreur HTTP ni console.

Forme à la maquette à 390 et 360 px (chantier 69 réel, et simulé avec nouvelles, conseillère et dates). Les écarts sont trois textes ; deux attendent le fondateur.

## Écarts de fidélité

| n° | Où | Maquette | Écran réel | Mesure | Se ferme sans le fondateur ? |
|---|---|---|---|---|---|
| 1 | Documents | « Reçu de l'acompte · 18 600 DH » | « Reçu de l'acompte · 11 déc. » | montant absent ; à 360 px la ligne passe sur deux lignes | D-CHL5-47 |
| 2 | Documents | « Garanties et notices : remises le jour de la réception » | absent | une ligne | D-CHL5-48 |
| 3 | Nouvelles | photos à côté du texte de la nouvelle | photos sur leur propre ligne datée « Photos de votre chantier » | rangées de documents +3 et +7 px | D-CHL5-59 pour les photos montrées |
| 4 | Interlocutrice | « votre conseillère » | « suit votre dossier » | texte | oui |

## Déjà tranché par le fondateur (ne compte pas)

« Nous vous écrivons à chaque étape » retiré (D-CHL5-24).

## Écarts de données (ne comptent pas)

Chantier 69 : ni nouvelle, ni date, ni interlocutrice, « Bonjour Youssef ». La nouvelle « Votre pose est planifiée. » attend D-CHL5-58. « Matériel commandé · 14 déc. » contre « reçu le 15 déc. ».

## À ne pas casser

La pastille d'étape entière, les vignettes de 44 px, le bouton d'appel, la tenue à 360 px.

## Pas pu juger

Rien.

## Sort des écarts du tour 1 (lu après le jugement)

| Écart du tour 1 | Sort | Preuve |
|---|---|---|
| Point médian en tête de ligne à 360 px | fermé : « 11 déc. » seul sur sa ligne | `duo-docs.png` |
| Icône du reçu différente | fermé | `duo-docs.png` |
| 73 à 360 px : 15 px de défilement | fermé : 740 pour 740 | `PageClient-73-iv4-360-geo.json` |
| 70 : « Bonjour, » sans prénom | encore là (interventions 8 et 9) | `PageClient-70-iv8-390.png` |
| Titre « ERP Agentique » au chargement | fermé : « Votre installation solaire », puis « Suivi de votre intervention » environ 0,5 s, puis « Suivi de votre installation · TAQINOR Démo » | relevé du titre |
| « Garanties et notices » | encore là, D-CHL5-48 | `duo-docs.png` |

Régression : aucune.
