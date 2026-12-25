# Réception — PROCHE

Relecteur neuf FIDELITE4b, lot 4 tour 2. Pile `chl5` (front 5261), commit b13448bbf3, horloge du navigateur au vendredi 25/12/2026 10:30 (+01:00). Jugement rendu à l'aveugle, avant toute lecture de `verdicts-1/`. Captures dans `docs/audits/l5-chantiers/lot4/preuve-2/`. « simulé » = réponse de lecture remplacée dans le navigateur, toute écriture bloquée.
Colonne « Se ferme sans le fondateur ? » : oui, ou le numéro de la décision ouverte.

Maquette : `maquettes/captures/Reception.png`. Captures : `sim-Reception.png`, `sim-Reception-modifier.png`, `sim-Reception-remise.png`, `sim-Reception-remise-defile.png` (simulés), `Reception-reel.png` (réel).

Même structure en deux colonnes, quatre étapes, réserves, remise, signature (simulé : 6 essais, une réserve, remise ; aucun acte signé). C'est l'écran où il reste le plus de détails.

## Écarts de fidélité

| n° | Où | Maquette | Écran réel | Mesure | Se ferme sans le fondateur ? |
|---|---|---|---|---|---|
| 1 | Garanties remises | « 25 ans », « 10 ans » | « à renseigner » à droite, même quand la garantie est cochée remise ; seule la garantie de pose montre sa durée (« 3 ans ») | 2 lignes sur 3 | oui |
| 2 | Liste remise | tout visible | six lignes visibles, « Numéros de série » coupé par le fondu, la suite cachée ; bande vide dessous | coupe à y 410, vide de 418 à 444 | oui |
| 3 | Compte de la remise | « 4 sur 5 » simple | « 4 sur 4 » et « En plus, hors compte : 2 pièces facultatives remises sur 2. » | une phrase en plus | oui |
| 4 | Ce que nous avons vérifié | cinq constats client (panneaux fixés, étanchéité, onduleur en service, production visible, chantier nettoyé) et une photo | lignes de la fiche d'essais (« Documents du dossier 3 sur 3 présents · Conforme ») | texte des lignes, photo absente | oui |
| 5 | Fin de vérification | « fini à 11:52 » | « essais du 23 déc. » | texte | oui |
| 6 | Réserve | un bouton « Modifier » | « Lever », « Retirer », « Modifier » | 3 boutons contre 1 | oui |
| 7 | Saisie d'une réserve | « Photo », « Dicter » | « Photo », « Ajouter » grisé | un bouton | D-CHL5-42 |
| 8 | Sous la réserve | « Le client est prévenu quand elle est levée » | absent | une phrase | D-CHL5-43 |
| 9 | Identifiants de l'application | « Créer maintenant » | « Pas encore créés, à faire ailleurs. » sans bouton | un bouton | D-CHL5-46 |
| 10 | Sous le bouton doré | le dossier part au client par WhatsApp | « Deux temps : le procès-verbal… Reste à régler… » | texte | D-CHL5-44 |
| 11 | Sous la remise | rien | « Générer le pack de remise », « Voir le procès-verbal » | 2 liens en plus | oui |

## Déjà tranché par le fondateur (ne compte pas)

Une réserve n'empêche pas de signer.

## Écarts de données (ne comptent pas)

« Omar Chraibi » sans civilité, aucun essai saisi dans le semis, aucune pièce remise sur les 15 chantiers (seul un dossier réseau l'est sur 79 et 80).

## À ne pas casser

« Modifier cette réserve » s'ouvre bien ; la zone de signature et le bouton doré sont à 3 ou 5 px de la maquette.

## Pas pu juger

La signature elle-même (interdite).

## Sort des écarts du tour 1 (lu après le jugement)

| Écart du tour 1 | Sort | Preuve |
|---|---|---|
| 1. « Réserves » 22 px trop bas | fermé : y 473, comme la maquette, trois rangs de lignes | `sim-Reception.png` |
| 2. « essais du … » au lieu de « fini à 11:52 » | encore là | `sim-Reception.png` |
| 3. Zéros inutiles | fermé : « 0,8 Ω », « 12 MΩ » | `sim-Reception.png` |
| 4. « à droite » manquant | fermé | `sim-Reception-remise.png` |
| 5. Sujets du contrôle | encore là | `sim-Reception.png` |
| Points 42, 43, 44, 46 | encore là, décisions ouvertes | `sim-Reception-remise.png` |

Vu à ce tour seulement : la liste remise coupée après six lignes, et « à renseigner » en face de garanties cochées. Le tour 1 rangeait la seconde dans les données ; une garantie cochée remise l'affiche toujours. Régression prouvée : aucune (je n'ai pas la liste complète au tour 1).
