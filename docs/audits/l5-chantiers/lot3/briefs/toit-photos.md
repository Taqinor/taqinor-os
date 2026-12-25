# Chantiers L5, lot 3 — brief du lot `toit-photos` : Sur le toit et Fin de journée (téléphone 390×844)

Règle d'ancrage (mot pour mot) : « Before reporting progress, audit each claim against a tool result from this session.
Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say
so with the output. »

LIS D'ABORD, en entier : `docs/audits/l5-chantiers/lot3/BRIEF-LOT3.md` (règles communes), puis
`docs/audits/l5-chantiers/lot3/DECISIONS-2312.md` et `docs/audits/l5-chantiers/lot3/TACHES.md`.

- Type : écran. Modèle attendu : sonnet (sous-agents : modèle explicite).
- Ta branche : `lane/l5ch3-toit-photos`, partie de `origin/dev-l5-chantiers-lot3`.
- Tes tâches : ACHT1407, ACHT1408, ACHT1521 (R5-3, côté Sur le toit : plus de « Fin de journée — à venir » quand la journée est terminée), ACHT1903 (côté technicien).
- Maquette à ouvrir : `docs/audits/l5-chantiers/maquettes/<Écran>.dc.html` et `maquettes/captures/<Écran>.png` pour TelIntervention, TelPhotos.
- Contrats que tu lis (temps B) : `origin/lane/l5ch3-srv-terrain`.

## Fichiers que tu possèdes (et leurs tests) — rien d'autre
- `frontend/src/features/installations/InterventionCapturePanels.jsx`
- `frontend/src/features/installations/InterventionFieldExecution.jsx`
- `frontend/src/features/installations/terrain/FinDeJournee.jsx`
- `frontend/src/styles/chantiers/68-sur-le-toit.css`
- `frontend/src/styles/chantiers/69-fin-de-journee.css`
- `frontend/src/pages/installations/ChantierPhotos.jsx`
- `frontend/src/pages/installations/ChantierChecklist.jsx`

## Ce que tu ne touches pas
Tout fichier d'un autre lot (voir `TACHES.md` et les autres briefs de `lot3/briefs/`), le gel K10, `test_regime.py`, les plans, `docs/openapi-schema.yml`. Aucun fichier Python : si une donnée manque, c'est un lot serveur qui la sert.

## Ta mission
Deux écrans, deux tableaux d'écarts ci-dessous. L'état de la maquette de « Sur le toit » est l'étape 3 « Pose et
photos » dépliée (photos demandées, check-list, Scanner) : le relecteur du lot 2 n'a pas pu la juger. Compare TOI-MÊME
cette étape au HTML de la maquette et ferme ses écarts de forme.

ACHT1903, côté technicien (décision de Reda du 23/12) : en Fin de journée, le bloc « Pour le client : choisissez 3
photos, relues par le bureau » de la maquette `TelPhotos.dc.html`. Le technicien choisit au plus 3 photos du jour ; le
bureau les relit avant qu'elles paraissent ; rien n'est envoyé automatiquement. C'est du temps B : contrat sur
`lane/l5ch3-srv-terrain`.

Autres clés du temps B (`srv-terrain`) : « jour N sur M » dans l'en-tête des deux écrans, `panneaux_poses`, la ligne
« Chantier nettoyé, photo prise ».

## Écarts mesurés au lot 2 — `lot2/verdicts-2/TelIntervention.md` (pile réelle, sha e83a4ced0)
Lis aussi le fichier entier (contexte, captures `lot2/preuve-2/`).

| n° | type | mesure | où / code probable |
|---|---|---|---|
| 1 | a | Les icônes bouclier des consignes sont écrasées : elles font de 8 à 16 px de large pour 16 px de haut, selon la longueur du texte (EPI 10, Protections 8, Toiture 8, Extincteur 16). Le début du texte bouge donc d'une ligne à l'autre, ce qui se voit. | étape 2 / `InterventionCapturePanels.jsx:784` `<ShieldCheck className="size-4 …">` sans `shrink-0` |
| 2 | a | Le sous-titre de l'en-tête dit « Pose » seul. La maquette dit « Pose · jour 2 sur 4 », et Ma journée affiche bien « jour 3 sur 4 ». | en-tête |
| 3 | a | Le lien « Tout le détail de l'intervention » est en plus (bas de la capture entière). Il n'est pas dans la maquette. | sous l'étape |
| 4 | b | 12 consignes industrielles : la carte de l'étape 2 dépasse une hauteur d'écran (page entière 1566 px), et les étapes 3 à 5 sont sous le pli. Arrivée 04:44, « 2 sur 5 aujourd'hui ». | données |

## Écarts mesurés au lot 2 — `lot2/verdicts-2/TelPhotos.md` (pile réelle, sha e83a4ced0)
Lis aussi le fichier entier (contexte, captures `lot2/preuve-2/`).

| n° | type | mesure | où |
|---|---|---|---|
| 1 | d | Le bloc « Pour le client » (3 photos) est absent (GATED ACHT1903 ; 0 photo ce jour). Il laisse un grand vide blanc entre la carte « Tout est envoyé. » et le pied (visible sur la capture, non mesuré au pixel). | milieu |
| 2 | a/c | L'en-tête dit « Usine Atlas Plast » sans « · jour 3 sur 4 », alors que le pied dit « Jour 3 sur 4 : l'intervention reste ouverte… ». | en-tête |
| 3 | c | « à renseigner » sous « panneaux posés » (`panneaux_poses` vaut null). | Aujourd'hui |
| 4 | c | La ligne « Chantier nettoyé, photo prise » est absente. | lignes |
| 5 | a | « Numéros de série relevés aujourd'hui : 0 » est marqué d'un rond vide, qui se lit comme une tâche à faire. La maquette n'a que des coches. | lignes |
| 6 | b | 0 photo, « 0 h 00 sur site » (arrivée et retour sont tous deux à 04:44, écrits par les rejeux), 100 sur 222. | données |

## Fini
Chaque écart du tableau est fermé dans un commit poussé avec son test, ou dit « gardé » / « attend le contrat » avec sa raison ; eslint et vitest verts sur tes fichiers, sorties citées ; ton rapport dans `docs/audits/l5-chantiers/lot3/rapports/toit-photos.md`, poussé. Le verdict FIDÈLE est rendu plus tard par un relecteur neuf sur la pile réelle : dis ce qui reste « à juger à l'écran ».
