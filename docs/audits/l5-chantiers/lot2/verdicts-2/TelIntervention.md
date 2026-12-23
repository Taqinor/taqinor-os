# TelIntervention (Sur le toit) — seconde passe : PROCHE (passe 1 : PROCHE)

URL `/ma-journee/sur-le-toit/5`, rev_technicien, 390×844. `/4` n'est plus dans la journée au 22/12. Captures `preuve-2/TelIntervention-reel.png` et `-reel-entier.png` (1566 px). 0 erreur de console, 0 réponse 4xx/5xx.
État semé : jour 3, l'étape 2 « Sécurité » est en cours avec 12 consignes, et la maquette montre l'étape 3 « Pose et photos ». **Non jugé** : la forme de l'étape « Pose et photos » dépliée (photos demandées, check-list, Scanner), parce qu'il faudrait signer les consignes, ce qui est une écriture interdite.

## Écarts restants
| n° | type | mesure | où / code probable |
|---|---|---|---|
| 1 | a | Les icônes bouclier des consignes sont écrasées : elles font de 8 à 16 px de large pour 16 px de haut, selon la longueur du texte (EPI 10, Protections 8, Toiture 8, Extincteur 16). Le début du texte bouge donc d'une ligne à l'autre, ce qui se voit. | étape 2 / `InterventionCapturePanels.jsx:784` `<ShieldCheck className="size-4 …">` sans `shrink-0` |
| 2 | a | Le sous-titre de l'en-tête dit « Pose » seul. La maquette dit « Pose · jour 2 sur 4 », et Ma journée affiche bien « jour 3 sur 4 ». | en-tête |
| 3 | a | Le lien « Tout le détail de l'intervention » est en plus (bas de la capture entière). Il n'est pas dans la maquette. | sous l'étape |
| 4 | b | 12 consignes industrielles : la carte de l'étape 2 dépasse une hauteur d'écran (page entière 1566 px), et les étapes 3 à 5 sont sous le pli. Arrivée 04:44, « 2 sur 5 aujourd'hui ». | données |

## Sort des écarts de la passe 1
1 cases de 18×44 : **réglé**, ce sont des carrés de 48 px. 2 « Signer les consignes » en 12 px : **réglé** (48 px de haut, 15 px / 600 ; pâle tant que tout n'est pas coché). 3 « Pose » sans jour : **non fait**. 4 : données. 5 geste Photos vers Sécurité : non rejoué. 6 « Tout le détail » : **non fait**.
