# Aujourd'hui — FIDÈLE (jugement à l'aveugle : PROCHE, corrigé, voir plus bas)

Relecteur neuf FIDELITE4b, lot 4 tour 2. Pile `chl5` (front 5261), commit b13448bbf3, horloge du navigateur au vendredi 25/12/2026 10:30 (+01:00). Jugement rendu à l'aveugle, avant toute lecture de `verdicts-1/`. Captures dans `docs/audits/l5-chantiers/lot4/preuve-2/`. « simulé » = réponse de lecture remplacée dans le navigateur, toute écriture bloquée.
Colonne « Se ferme sans le fondateur ? » : oui, ou le numéro de la décision ouverte.

Maquette : `maquettes/captures/Main.png`. Captures : `Aujourdhui-reel.png`, `Aujourdhui-dir.png`.

Même structure, mêmes positions. L'écart restant tient aux lignes d'équipe et au bas de la liste.

## Écarts de fidélité

| n° | Où | Maquette | Écran réel | Mesure | Se ferme sans le fondateur ? |
|---|---|---|---|---|---|
| 1 | Équipe en route | « arrivée vers 09:20 » à droite | « En route · attendue depuis 09:00 » sur une troisième ligne à gauche | place et texte | oui |
| 2 | Points d'une équipe | « Client prévenu à 08:30 », « Essai de débit » | « 2 points à faire » | le détail est remplacé par un compte | oui |
| 3 | Bas de « À régler » | liste entière | « ↓ 3 lignes plus bas », puis bande vide | y 752 à 820 | oui |
| 4 | Bandeau | sans | « 4 à régler » en plus | ajout | oui |

## Déjà tranché par le fondateur (ne compte pas)

À encaisser = tranches échues (ACHT1530).

## Écarts de données (ne comptent pas)

9 lignes au lieu de 4, cartes d'équipes en plus, montants, Kasbah en retard de 2 jours sans véhicule. Avec la longueur de la maquette, le point 3 disparaît sans doute : non vérifié.

## À ne pas casser

Le bouton doré sur la première ligne et la hiérarchie des trois colonnes.

## Pas pu juger

L'écran avec exactement 4 lignes.

## Correction du verdict

À l'aveugle : PROCHE. Rejoué ensuite avec quatre points à régler (simulé, `duo-sim-Aujourdhui.png`) : la bande vide et « ↓ 3 lignes plus bas » disparaissent (écart 3). L'écart 2 vient de la donnée : la réponse du serveur ne contient aucune heure de client prévenu ici. L'écart 1 vient d'une équipe en retard sur son heure, cas que la maquette ne montre pas ; le texte plus long passe dessous. L'écart 4 est un ajout qui rend le total juste (15 = 10 + 4 + 1). Reste deux nuances sans gravité : 1 et 4. Verdict rendu : FIDÈLE.

## Sort des écarts du tour 1 (lu après le jugement)

| Écart du tour 1 | Sort | Preuve |
|---|---|---|
| T12-AU-4 liste coupée, la 7e ligne touche le pied | fermé : la liste dit « ↓ 3 lignes plus bas » et défile | `Aujourdhui-reel.png` |
| L4-X-1 heure 09:30 ici, 10:30 ailleurs | fermé : 09:30 sur Aujourd'hui, Chantiers, Fiche, Matériel et Planning ; c'est l'heure juste, le Maroc étant à GMT depuis le 20/09/2026 | `*-reel-geo.json` |

Régression : aucune.
