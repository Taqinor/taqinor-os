# Chantiers L5, lot 3 — brief du lot `planning` : Planning de la semaine (/planification, 1440×900)

Règle d'ancrage (mot pour mot) : « Before reporting progress, audit each claim against a tool result from this session.
Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say
so with the output. »

LIS D'ABORD, en entier : `docs/audits/l5-chantiers/lot3/BRIEF-LOT3.md` (règles communes), puis
`docs/audits/l5-chantiers/lot3/DECISIONS-2312.md` et `docs/audits/l5-chantiers/lot3/TACHES.md`.

- Type : écran. Modèle attendu : sonnet (sous-agents : modèle explicite).
- Ta branche : `lane/l5ch3-planning`, partie de `origin/dev-l5-chantiers-lot3`.
- Tes tâches : ACHT1404, ACHT1900 (saisie et affichage), ACHT1901 (ligne météo), ACHT1902 (carte « à confirmer par le client »).
- Maquette à ouvrir : `docs/audits/l5-chantiers/maquettes/<Écran>.dc.html` et `maquettes/captures/<Écran>.png` pour Planning.
- Contrats que tu lis (temps B) : `origin/lane/l5ch3-srv-syntheses`, `origin/lane/l5ch3-srv-terrain`.

## Fichiers que tu possèdes (et leurs tests) — rien d'autre
- `frontend/src/pages/installations/PlanificationPage.jsx`
- `frontend/src/styles/chantiers/66-planning.css`
- `frontend/src/features/installations/PosePrevueField.jsx`

## Ce que tu ne touches pas
Tout fichier d'un autre lot (voir `TACHES.md` et les autres briefs de `lot3/briefs/`), le gel K10, `test_regime.py`, les plans, `docs/openapi-schema.yml`. Aucun fichier Python : si une donnée manque, c'est un lot serveur qui la sert.

## Ta mission
Forme : « Libre » dans une case vide (22 « Aucun chantier » aujourd'hui) ; plus de « · » en début de ligne quand le
texte d'une carte passe à la ligne ; noms non coupés ; la grille et la colonne de côté tiennent sans défilement interne
(668 px visibles pour 866 ; 796 pour 921) ; le sélecteur Semaine / Mois / Carte de la maquette (les « Autres vues »
d'aujourd'hui restent joignables ; Carte seulement si le serveur sert des positions, ACHT1511) ; en-tête avec recherche
et « Tout est à jour » ; « À placer » avec poignée, cadenas et la phrase « Glissez… ». « Nouveau chantier » : GARDÉ
absent.

Temps B (contrat sur `lane/l5ch3-srv-syntheses`) :
- ACHT1900 (décision de Reda du 23/12) : le responsable SAISIT une indisponibilité d'équipe (équipe, du, au, motif) et
  la grille la montre (hachures et libellé de la maquette) ;
- ACHT1901 : la ligne météo de la maquette (pluie annoncée ou vent > 40 km/h, pose ou électricité), bureau seulement ;
- ACHT1527 : charge de la semaine chiffrée, conflit nommé par une personne, légende complète.
ACHT1902 (contrat sur `lane/l5ch3-srv-terrain`) : la carte « à confirmer par le client » de la maquette.

## Écarts mesurés au lot 2 — `lot2/verdicts-2/Planning.md` (pile réelle, sha e83a4ced0)
Lis aussi le fichier entier (contexte, captures `lot2/preuve-2/`).

| n° | type | mesure | où / code probable |
|---|---|---|---|
| 1 | a | Les cases libres disent « Aucun chantier » (22 fois) au lieu de « Libre » (0 fois). | `PlanificationPage.jsx` (case vide) |
| 2 | a | Quand le texte d'une carte passe à la ligne, la ligne suivante commence par « · » (« Mohammedia / · Pose · 120 kWc », « Fès / · Raccordement / · 6,6 kWc »). Les noms sont coupés (« Coopérative Ag… », « Ferme Aït Lahc… »). | carte de la grille / PlanificationPage.jsx |
| 3 | a | La grille défile à l'intérieur (pl-grille 668 px visibles pour 866 de contenu ; colonne de côté 796 pour 921). | `.pl-grille`, `.pl-cote` |
| 4 | a | Le sélecteur Semaine / Mois / Carte est remplacé par « Autres vues ». L'en-tête n'a ni recherche, ni « Tout est à jour », ni « Nouveau chantier ». | en-tête du planning |
| 5 | a | « À placer » n'a ni poignée, ni cadenas, ni la phrase « Glissez… » (qui ne s'affiche que si `placables.length > 0`). | `PlanificationPage.jsx:1241` |
| 6 | a | La charge s'écrit « jours · 7 interventions ». La légende n'a que 2 entrées. La carte de conflit nomme « Youssef Technicien » (un compte). Villa Idrissi n'apparaît nulle part. | colonne de côté |
| 7 | d | Pas de ligne météo. | — |

## Fini
Chaque écart du tableau est fermé dans un commit poussé avec son test, ou dit « gardé » / « attend le contrat » avec sa raison ; eslint et vitest verts sur tes fichiers, sorties citées ; ton rapport dans `docs/audits/l5-chantiers/lot3/rapports/planning.md`, poussé. Le verdict FIDÈLE est rendu plus tard par un relecteur neuf sur la pile réelle : dis ce qui reste « à juger à l'écran ».
