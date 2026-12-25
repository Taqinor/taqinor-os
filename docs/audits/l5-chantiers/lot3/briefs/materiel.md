# Chantiers L5, lot 3 — brief du lot `materiel` : Matériel (1440×900)

Règle d'ancrage (mot pour mot) : « Before reporting progress, audit each claim against a tool result from this session.
Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say
so with the output. »

LIS D'ABORD, en entier : `docs/audits/l5-chantiers/lot3/BRIEF-LOT3.md` (règles communes), puis
`docs/audits/l5-chantiers/lot3/DECISIONS-2312.md` et `docs/audits/l5-chantiers/lot3/TACHES.md`.

- Type : écran. Modèle attendu : sonnet (sous-agents : modèle explicite).
- Ta branche : `lane/l5ch3-materiel`, partie de `origin/dev-l5-chantiers-lot3`.
- Tes tâches : ACHT1403.
- Maquette à ouvrir : `docs/audits/l5-chantiers/maquettes/<Écran>.dc.html` et `maquettes/captures/<Écran>.png` pour Materiel.
- Contrats que tu lis (temps B) : `origin/lane/l5ch3-srv-syntheses`.

## Fichiers que tu possèdes (et leurs tests) — rien d'autre
- `frontend/src/features/installations/ecrans/MaterielChantiers.jsx`
- `frontend/src/styles/chantiers/65-materiel.css`
- `frontend/src/pages/installations/ChantierApprovisionnement.jsx`

## Ce que tu ne touches pas
Tout fichier d'un autre lot (voir `TACHES.md` et les autres briefs de `lot3/briefs/`), le gel K10, `test_regime.py`, les plans, `docs/openapi-schema.yml`. Aucun fichier Python : si une donnée manque, c'est un lot serveur qui la sert.

## Ta mission
Écart 1 d'abord : la carte « À commander maintenant » s'étire à la hauteur de la liste ; le bouton doré « Préparer
la commande » tombe à y=931, sous le pli de 900 ; la page fait 1151 px pour 900. Dans la maquette l'action principale se
voit sans défiler et la page tient en 900.

Écart 2 et écart 6 (« Aucun chargement prévu » alors que demain est Usine jour 4 ; Villa Idrissi datée ici et absente
du Planning) : la DONNÉE vient du serveur (ACHT1513, `srv-syntheses`) ; ton écran affiche ce qui est servi et place
« À charger demain matin » au-dessus du pli. Écart 5 (Ctrl K) : lot `transverse`. « Nouveau chantier » : GARDÉ absent.
D-CHL5-10 confirmé : technicien et commercial sans droit d'achat ne voient que « à charger ».

## Écarts mesurés au lot 2 — `lot2/verdicts-2/Materiel.md` (pile réelle, sha e83a4ced0)
Lis aussi le fichier entier (contexte, captures `lot2/preuve-2/`).

| n° | type | mesure | où / code probable |
|---|---|---|---|
| 1 | a | La carte « À commander maintenant » s'étire à la hauteur de la liste. Le bouton doré « Préparer la commande (2 articles) » tombe à y=931, sous le pli de 900, avec un grand blanc au-dessus. La page fait 1151 px contre 900. Dans la maquette, l'action principale est visible sans défiler. | `MaterielChantiers.jsx:344` `.mat-bouton-or` (colonne de droite, alignement) |
| 2 | a + données | « À charger demain matin » est à y=1067, sous le pli, et dit « Aucun chargement prévu. » alors que demain est Usine jour 4 (affiché par Ma journée et le Planning). | colonne de droite |
| 3 | a | La phrase du héros passe sur 2 lignes, et ses pastilles sont larges. | héros |
| 4 | a | Le fond du corps rgb(246,248,252) diffère du beige de la coque quand on défile. | `body` / CSS de la page |
| 5 | a | En-tête sans « Ctrl K ». | en-tête |
| 6 | a (cohérence) | Villa Idrissi : « Lun. 21 · équipe à choisir · Fixer la date », alors que le Planning ne la montre nulle part. | liste |
| 7 | d | « Nouveau chantier » est absent. | — |

## Fini
Chaque écart du tableau est fermé dans un commit poussé avec son test, ou dit « gardé » / « attend le contrat » avec sa raison ; eslint et vitest verts sur tes fichiers, sorties citées ; ton rapport dans `docs/audits/l5-chantiers/lot3/rapports/materiel.md`, poussé. Le verdict FIDÈLE est rendu plus tard par un relecteur neuf sur la pile réelle : dis ce qui reste « à juger à l'écran ».
