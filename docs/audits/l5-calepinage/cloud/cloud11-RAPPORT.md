# Cloud 11 « fin de liste » — rapport (branche `lot69/cloud11-fin-de-liste`, partie de main 235d6c3b2a)

État au 24/12/2026, premier tour : sept lanes lancées, AUCUNE n'a encore rendu. Rien n'est coché par cette session.
Ce fichier est réécrit à chaque fin de tour.

## Lanes en cours (aucun résultat encore : rien ci-dessous n'est prouvé)
| Lane | Tâches | Modèle |
|---|---|---|
| 1 | ADEV46 (test nommé absent sur main, sélecteur présent), ADEV116 | sonnet |
| 2 | ADEV163 (neuf lecteurs des lignes d'une option) | sonnet |
| 3 | ACAL2060 (coupures 4 et 7 à l'instant réel du déploiement ; question `RETRAIT_COUPURES_LE` à instruire) | opus |
| 4 | Défauts d'écran relevés par cloud8 : ACAL2158, ACAL2146 (b, c), ACAL2164, ACAL2166 | sonnet |
| 5 | ACAL2159 (champ au sol à 25° lu 20° par l'étude), ACAL2150 (vérification) | sonnet |
| 6 | ACAL2178 (restes : « Resynchroniser » sans issue, question encore posée, pompe non comparée) | opus |
| 7 | ACAL2167 (recul), ACAL1917, ACAL1641 (reste) | sonnet |

## Constats de l'orchestrateur (lus sur le dépôt, exécutés par git grep, pas par test)
- `origin/lot69/integration-85` est 303 commits devant main et corrige déjà ACAL2150 (`rapport/production.py` : `if pct != 0`) et ACAL2160 (phrase du mode Expert) : non refaits ici.
- Toujours présents sur main ET sur integration-85 : ACAL2158 (`PompagePanel.jsx` l. 776, kW sans virgule), ACAL2146 (b) (`agent_actions.py` : « corrigé en place »), ADEV116 (`dashboard_view.py` et `reports.py` lisent `devis_en_jeu`).
- `origin/lot21/coupures-goldens` (ACAL2060) n'est pas fusionnée dans main.

## Laissées de côté (GATED ou hors de portée d'une session cloud) — questions exactes
- ACAL2147, ACAL2148 : « La liste des devis dont le chiffre change (commande `lister_devis_deux_productions`, ACAL2149) a-t-elle été montrée à Reda, et dit-il de construire ? » (la commande se lance sur la production : hors session cloud).
- ACAL1001 : « Reda a-t-il lu la liste des écarts sortie par ACAL1000 sur une copie de ses devis ? »
- ACAL921 : « Reda a-t-il lu la liste sortie par `acal_dryrun_azimut_surfaces --dry-run` ? »
- ADEV66 : module parqué (`frontend/parked/features/credit/`), à reprendre à son déparquage : aucune question.
- ACAL464 : deux champs de fiche module absents du stock (coefficient de température de Isc, nombre de cellules) : à router au plan stock.
- ACAL765 : facteur d'émission du réseau marocain daté et sourcé : recherche documentaire, pas une question.
- ACAL2144, ACAL2155 : preuve à l'écran en attente de PVGIS (jamais appelé d'ici).
- Tâches « acceptation en direct » (ACAL351, 490, 1031, 1254, 1327, 1449, 1554, 1673, 1757, 1841, 1975, 2028, 2029, 2035, 2052) : jouées par l'orchestrateur du poste, pas par une lane.
