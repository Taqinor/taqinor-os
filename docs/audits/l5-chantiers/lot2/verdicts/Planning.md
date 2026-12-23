# Planning (1440×900), relecteur neuf du lot 2

Pile `chl5` (assemblage 4380e184c), compte `rev_responsable`, horloge figée au 21/12/2026 10:30.
Maquette : `maquettes/captures/Planning.png`.
Preuves : `lot2/preuve/Planning-reel.png` et `Planning-reel-entier.png` (page de 963 px, donc 63 px à faire défiler ; la
légende est sous la ligne de flottaison). Le scratchpad contient j3.json, j4.json, api-j4.json et P-clic-carte.png.

## Verdict : PROCHE (avec un défaut de mise en page visible)

On retrouve la semaine du 21 décembre avec ses flèches, la grille équipes × 6 jours, le conflit en carte noire avec
« Régler le conflit de mercredi » en doré, puis « À placer » et « Charge de la semaine ». Ce que l'on remarque en
premier :
- les libellés d'équipe se chevauchent dans la 2e et la 3e bande de la grille ;
- le sélecteur Semaine / Mois / Carte et la ligne météo sont absents ;
- aucune carte « À placer » n'est plaçable, si bien que le glisser et sa poignée ne sont pas jugeables avec ces données.

## Écarts

| n° | type | mesure | où |
|---|---|---|---|
| 1 | a | **Libellés d'équipe qui se chevauchent** (relevé DOM, j4.json `planEquipes`) : « Équipe Karim » occupe x=128, y=532–553, et l'avatar « Y » d'Équipe Youssef occupe x=128, y=530–564. « Hamza Chef » occupe y=755–776, et l'avatar « S » de Solo Poseur y=753–787. À l'écran on lit « e Karim » et « a Chef ». Les lignes de jours ne s'alignent pas sur les libellés : la bande Karim/Youssef tient en une seule hauteur, les cellules « Marrakech · Pose · 37 kWc » d'Al Kasbah (jeu., ven.) sont rognées sans nom de client, et la carte « Omar Tazi » est coupée en haut. | colonne Équipes, 2e et 3e bandes |
| 2 | a | Le sélecteur Semaine / Mois / Carte est absent et remplacé par « Autres vues » (`<details>`) en haut à droite. La lane le dit : il n'y a ni vue mois ni coordonnées. | tête de grille |
| 3 | d | Ligne « Météo sur les sites » absente (GATED ACHT1901). « Nouveau chantier » et la recherche sont absents de l'en-tête. | en-tête, grille |
| 4 | a | Villa Idrissi n'apparaît nulle part : ni dans la grille, ni dans « À placer ». Matériel la date pourtant « Lun. 21 », et Aujourd'hui la compte dans « Prêts à poser · date fixée » (voir Materiel.md, écart 2). Dans la maquette, c'est LA carte prête de « À placer ». | À placer |
| 5 | b | Les 2 cartes « À placer » (El Amrani, Boulangerie) affichent « Attend l'acompte · Se place dès que l'acompte est en règle. » (`prete: false`). Aucune poignée, aucun `draggable`, et pas de phrase « Glissez une carte sur un jour libre de la grille. » (0 occurrence). | À placer |
| 6 | a | Légende réduite à 2 entrées et placée sous la ligne de flottaison (y=940). | bas de grille |
| 7 | a | Le conflit propose « Décaler Riad Fassi au jeudi 24 décembre avec Youssef Technicien ». « Youssef Technicien » n'est le nom d'aucune équipe de la grille. | carte noire |

## Gestes
- Le geste demandé, ouvrir « Planifier » sur une carte « À placer » sans valider, **n'est pas jouable ici** : aucune carte n'a de bouton « Planifier », puisque les deux attendent l'acompte (`planBoutons = []`). Le titre de carte est un lien vers `/chantiers?id=78` (j4.json `carteTag`). Le même dialogue « Planifier la pose » a été ouvert depuis Matériel et depuis Aujourd'hui, puis fermé par Échap : voir Materiel.md et Main.md.
- 0 erreur console, 0 réponse 4xx/5xx, aucun montant affiché.
- En technicien, la grille dit « 3 équipes », contre « 5 équipes » pour le responsable (T-plan.png, j5.json).

## Annonces de la lane (`fid/bureau-b-lane.md`, ACHT1404), vérifiées
- « carte prête draggable + poignée + aide Glissez… » : **non vérifiable** avec ces données, faute de carte prête ; à rejouer avec un chantier prêt sans date.
- « Se place dès que … est en règle. » : vrai, sur les deux cartes.
- « N3 padding du dialogue » : vrai (boîte à y=256, titre à y=277, dialogue ouvert depuis Aujourd'hui).
- « Semaine / Mois / Carte absents » : vrai.

## Sort des écarts du lot 1 (Planning-T2)
| lot 1 | sort |
|---|---|
| N1 bande d'onglets en trop | réglé (« Autres vues ») |
| N2 sélecteur Semaine / Mois / Carte | non fait (clé manquante annoncée) |
| N3 titre du dialogue collé | réglé |
| N4 météo | gated |
| N5 équipes, hachures | 5 équipes, mais les libellés se chevauchent (écart 1) |

## À vérifier
- Le contenu ouvert de « Autres vues » : le clic sur `<summary>` n'a pas donné de capture lisible.
- Le glisser-déposer sur une case libre (aucune carte prête).
