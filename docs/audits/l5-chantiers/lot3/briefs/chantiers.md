# Chantiers L5, lot 3 — brief du lot `chantiers` : Tous les chantiers : vue Par étape, Liste, Calendrier (1440×900)

Règle d'ancrage (mot pour mot) : « Before reporting progress, audit each claim against a tool result from this session.
Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say
so with the output. »

LIS D'ABORD, en entier : `docs/audits/l5-chantiers/lot3/BRIEF-LOT3.md` (règles communes), puis
`docs/audits/l5-chantiers/lot3/DECISIONS-2312.md` et `docs/audits/l5-chantiers/lot3/TACHES.md`.

- Type : écran. Modèle attendu : sonnet (sous-agents : modèle explicite).
- Ta branche : `lane/l5ch3-chantiers`, partie de `origin/dev-l5-chantiers-lot3`.
- Tes tâches : ACHT1400, ACHT1522 (calendrier), ACHT1500 (geste du Directeur à l'écran), ACHT1904 (ligne « sans nouvelle » sur la carte si servie).
- Maquette à ouvrir : `docs/audits/l5-chantiers/maquettes/<Écran>.dc.html` et `maquettes/captures/<Écran>.png` pour Chantiers.
- Contrats que tu lis (temps B) : `origin/lane/l5ch3-srv-syntheses`, `origin/lane/l5ch3-srv-regles`.

## Fichiers que tu possèdes (et leurs tests) — rien d'autre
- `frontend/src/pages/installations/InstallationsPage.jsx`
- `frontend/src/pages/installations/views/KanbanView.jsx`
- `frontend/src/pages/installations/views/ListView.jsx`
- `frontend/src/pages/installations/FilterBar.jsx`
- `frontend/src/styles/chantiers/63-tous-les-chantiers.css`
- `frontend/src/features/installations/coque/Carte.jsx`

## Ce que tu ne touches pas
Tout fichier d'un autre lot (voir `TACHES.md` et les autres briefs de `lot3/briefs/`), le gel K10, `test_regime.py`, les plans, `docs/openapi-schema.yml`. Aucun fichier Python : si une donnée manque, c'est un lot serveur qui la sert.

## Ta mission
Écart 2 d'abord : « Liste » ouvre encore l'ANCIEN écran. La liste de la maquette se construit dans `ListView.jsx` ;
l'ancien écran et ses gestes (Exporter Excel, Calendrier, Entonnoir) restent joignables (rien n'est supprimé), mais plus
comme vue « Liste ». Vue « Carte » : seulement si le serveur sert des positions (ACHT1511, `srv-syntheses`), sinon omise.

ACHT1522 : `InstallationsPage.jsx:112`, le calendrier lit encore `date_pose_prevue` ; il doit lire la date de pose
unique servie (celle que lisent la liste et la fiche). Cherche tous les lecteurs de `date_pose_prevue` dans tes fichiers.

ACHT1500 (décision de Reda du 23/12, D-CHL5-21) : quand le Directeur glisse une carte vers une étape non voisine, le
refus est marqué « passer outre », le dialogue COMMUN s'ouvre (`core/passe_outre.py` côté serveur, le dialogue commun
côté écran, jamais réécrit ici) et, s'il valide, le saut se fait. Tout autre profil garde le refus en clair, sans
requête. Temps B : contrat sur `lane/l5ch3-srv-regles`.

Écart 1 (phrase d'état utile par carte) : la phrase vient du serveur (ACHT1512, `srv-syntheses`) ; ton écran l'affiche,
il ne la calcule pas. Écart 4 (Ctrl K, recherche) : lot `transverse`, pas toi. Écart 6 « Nouveau chantier » : GARDÉ
(D-CHL5-12), ne construis rien.

## Écarts mesurés au lot 2 — `lot2/verdicts-2/Chantiers.md` (pile réelle, sha e83a4ced0)
Lis aussi le fichier entier (contexte, captures `lot2/preuve-2/`).

| n° | type | mesure | où / code probable |
|---|---|---|---|
| 1 | a | La ligne d'état des cartes répète souvent la colonne au lieu de dire l'état utile : « tout va bien : Signé » (Boulangerie, El Amrani), « Installé » (Omar Chraibi, que l'écran Aujourd'hui dit « installé depuis 9 jours, réception pas encore faite »). Dans Réceptionné, l'en-tête annonce « 40 000 DH à encaisser » mais les cartes disent « tout va bien ». La maquette donne une phrase utile par carte (« Acompte reçu, matériel à commander », « Réception à faire », …). | cartes / `pages/installations/views/KanbanView.jsx` (ligne d'état) |
| 2 | a | « Liste » ouvre l'ancien écran (titre « Chantiers 13 », Exporter Excel, Par étape / Liste / Kanban / Calendrier, menus déroulants, Entonnoir) au lieu de la liste de la maquette. Il n'y a pas de vue « Carte » : 0 bouton Carte. | bascule de vue / `InstallationsPage` |
| 3 | a | « Industriel / Commercial · 16 kWc » : « kWc » passe seul à la ligne (carte de 171 px de large, hauteur 159 contre 143 pour ses voisines). | carte / KanbanView |
| 4 | a | En-tête : pas de « Ctrl K », une icône de grille d'applications en plus, recherche à x=903 au lieu d'environ 700. | `AppShell` / en-tête |
| 5 | a | Les colonnes Planifié et Installé n'ont pas de sous-titre. « Sur le toit » au lieu de « Sur le toit cette semaine ». | têtes de colonnes |
| 6 | d | « Nouveau chantier » est absent (0 bouton, GATED ACHT1905). | — |
| 7 | a (à vérifier) | Le rail n'affiche pas de badge sur « Matériel » ici, alors que les écrans Aujourd'hui et Matériel affichent « 1 ». | rail |

## Fini
Chaque écart du tableau est fermé dans un commit poussé avec son test, ou dit « gardé » / « attend le contrat » avec sa raison ; eslint et vitest verts sur tes fichiers, sorties citées ; ton rapport dans `docs/audits/l5-chantiers/lot3/rapports/chantiers.md`, poussé. Le verdict FIDÈLE est rendu plus tard par un relecteur neuf sur la pile réelle : dis ce qui reste « à juger à l'écran ».
