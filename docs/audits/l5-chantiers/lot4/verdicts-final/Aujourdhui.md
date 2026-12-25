# Aujourd'hui — verdict final de fidélité (lot 4)

Pile `chl5`, commit 5a71bb799a, horloge figée au vendredi 25/12/2026, maquette `Main 1440×900` à sa taille exacte. Écrit à l'aveugle, avant lecture de `verdicts-1` et `verdicts-2`.

- **Sur les données du semis : PROCHE**
- **Sur un état amené à celui de la maquette (simulé : réponses GET remplacées dans le navigateur, rien en base) : PROCHE**

Seuil appliqué partout : FIDÈLE = chaque bloc de la maquette est là, à sa place (2 px près, hors longueur des textes servis), sans élément manquant ni clé non servie ; PROCHE = écarts nommés et mineurs. Les écarts de données et les décisions déjà prises par le fondateur (D-CHL5-11, 12, 14, 24) ne comptent pas.

État simulé : 12 chantiers, 5 lignes à régler, 3 équipes, 86 400 DH à encaisser.

Captures (`lot4/preuve-final/`) : `Aujourdhui-reel`, `Aujourdhui-reel-dir`, `jeu-aujourdhui-bas`, `sim-Aujourdhui`, `cote-sim-Aujourdhui`.

## Ce qui sépare encore de la maquette

| # | Où, quoi, combien | Cause | Se ferme comment |
|---|---|---|---|
| 1 | « À régler maintenant », semis (9 lignes, 595 px de contenu pour 414 visibles) : la liste s'arrête à y=751 par une bande grise dure en pleine carte, puis 70 px blancs jusqu'au filet du pied (y=821). La place vide suffirait à une ligne de plus ; la bande se lit comme un défaut d'affichage. Même coupure dans l'état simulé à 7 lignes (y≈728). | forme | sans le fondateur : laisser la liste aller jusqu'au pied, ou poser le pied sous la dernière ligne entière |
| 2 | « dont 11 à l'heure, 4 à régler et 1 en retard » : « 4 à régler » n'est pas dans la maquette. | ajout du produit | sans le fondateur : le retirer si l'on veut le texte exact ; le compte est juste |
| 3 | Ligne « À encaisser : 3 tranches dues, 86 400 DH / Voir le détail » en plus dans la liste. | ajout du produit | sans le fondateur : la carte « À encaisser » le dit déjà ; à garder si voulu |
| 4 | Équipe en route : « En route · attendue depuis 09:20 » sur sa propre ligne au lieu d'être à droite du nom ; carte +3 à +5 px. | texte plus long | sans le fondateur : raccourcir |
| 5 | Pied « Une ligne disparaît dès qu'elle est réglée… » sur 2 lignes quand la liste déborde (+16 px). | place prise par « ↓ 3 lignes plus bas » | rien à faire |

## Écarts de données seulement (ne comptent pas)

15 chantiers au lieu de 12, 9 lignes au lieu de 4, 5 cartes de terrain au lieu de 3, 1 384 420 DH, pastille 1 au lieu de 2. « pas encore payées » au lieu de « facturées » : D-CHL5-11. « Nouveau chantier » : D-CHL5-12. « Voir les manques » au lieu de « Commander les manques » : profil responsable en simulation.

## Gestes joués

« ↓ 3 lignes plus bas » : la liste descend jusqu'à la dernière ligne et le lien devient « ↑ Revenir en haut ». Aucune erreur. L'heure « 09:30 » pour un poste à 10:30 est juste : le produit applique l'heure GMT du Maroc.

## Sort des écarts du tour 2 (lu après le jugement ci-dessus, verdict inchangé)

Verdict du tour 2 : FIDÈLE après correction (PROCHE à l'aveugle).

| Écart du tour 2 | Sort | Preuve |
|---|---|---|
| 1. Équipe en route sur sa propre ligne | encore là | `Aujourdhui-reel-dir`, `cote-sim-Aujourdhui` |
| 2. « 2 points à faire » | partiel : « Client prévenu à 08:30 » s'affiche quand l'heure est servie ; le nom du point reste un compte | `cote-sim-Aujourdhui` |
| 3. Bande vide sous la liste | encore là dès que la liste déborde (9 lignes au semis, 7 en simulation) | `Aujourdhui-reel-dir` |
| 4. « 4 à régler » | encore là | `Aujourdhui-reel-dir` |

Régression : aucune. Je maintiens PROCHE : la bande grise et les 70 px vides sont ce que l'utilisateur voit sur des données ordinaires ; le tour 2 ne les levait qu'avec quatre lignes.
