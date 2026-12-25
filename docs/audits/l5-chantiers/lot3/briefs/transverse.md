# Chantiers L5, lot 3 — brief du lot `transverse` : Transverse : coque, pages « Plus », test instable, garde des formes

Règle d'ancrage (mot pour mot) : « Before reporting progress, audit each claim against a tool result from this session.
Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say
so with the output. »

LIS D'ABORD, en entier : `docs/audits/l5-chantiers/lot3/BRIEF-LOT3.md` (règles communes), puis
`docs/audits/l5-chantiers/lot3/DECISIONS-2312.md` et `docs/audits/l5-chantiers/lot3/TACHES.md`.

- Type : écran et outils. Modèle attendu : sonnet (sous-agents : modèle explicite).
- Ta branche : `lane/l5ch3-transverse`, partie de `origin/dev-l5-chantiers-lot3`.
- Tes tâches : ACHT1523, ACHT1524, ACHT1525, ACHT1993.
- Maquette à ouvrir : `docs/audits/l5-chantiers/maquettes/<Écran>.dc.html` et `maquettes/captures/<Écran>.png` pour Chantiers (pour la coque).

## Fichiers que tu possèdes (et leurs tests) — rien d'autre
- `frontend/src/features/installations/coque/EnteteModule.jsx`
- `frontend/src/features/installations/coque/RailChantiers.jsx`
- `frontend/src/features/installations/coque/CoqueChantiers.jsx`
- `frontend/src/features/installations/coque/contexteCoque.js`
- `frontend/src/styles/chantiers/61-coque.css`
- `frontend/src/features/installations/module.config.jsx`
- frontend/e2e/helpers.js (ECRANS_PLEIN_ECRAN)
- frontend/e2e/fumee-ecrans.partition.js (si la fumée l'exige)
- `frontend/src/features/calepinage/atelier/PoseReelle.test.jsx`
- scripts/check_api_shapes.py et ses tests (ACHT1993)

## Ce que tu ne touches pas
Tout fichier d'un autre lot (voir `TACHES.md` et les autres briefs de `lot3/briefs/`), le gel K10, `test_regime.py`, les plans, `docs/openapi-schema.yml`. Aucun fichier Python : si une donnée manque, c'est un lot serveur qui la sert.

## Ta mission
ACHT1525 — coque (vu sur Chantiers, Matériel, Planning) : l'en-tête de la maquette porte « Ctrl K » dans la
recherche et la recherche est vers x=700 (903 aujourd'hui) ; une icône de grille d'applications est en plus ; le badge
« Matériel » du rail s'affiche sur Aujourd'hui et Matériel (« 1 ») mais pas sur Chantiers : il doit être le même partout
(une seule source). Compare `EnteteModule` et `RailChantiers` au HTML de `Chantiers.dc.html`.

ACHT1523 (décision de Reda du 23/12) : les pages du menu « Plus » (Demandes d'achat, Approvisionnement, Interventions…)
montrent deux navigations. Elles passent en plein cadre avec le rail des Chantiers. Au lot 2 un essai a cassé la fumée
des écrans et a été annulé : CHAQUE page passée en plein cadre est ajoutée à
`frontend/e2e/helpers.js::ECRANS_PLEIN_ECRAN` (marqueur + raison, comme les entrées existantes), sous 768 px la coquille
de l'app reste. Lis d'abord comment `/chantiers` est déclaré plein cadre et fais pareil ; liste dans ton rapport chaque
route passée. Tu peux toucher les fichiers de page de ces routes UNIQUEMENT pour leur enveloppe (pas
`PlanificationPage.jsx`, `InstallationsPage.jsx`, `MaJourneePage.jsx`, `InstallationDetail.jsx`, qui ont un lot).

ACHT1524 : `PoseReelle.test.jsx` tombe parfois (« 1,5 » lu « 1.5 », dépendance à la locale) : rends-le déterministe sans
affaiblir l'assertion ; lance-le 20 fois (`npx vitest run … ` en boucle) et cite le résultat.

ACHT1993 : la branche `origin/lane/l5ch2-divers-acht1993-bloque` porte le correctif de la garde ; il signalerait 20
écarts dans des fichiers d'autres propriétaires. Pars de ce correctif (`git cherry-pick` de ses commits utiles), lance
`python scripts/check_api_shapes.py` et, pour CHACUN des 20 écarts : soit c'est un vrai défaut de forme (liste-le avec
le fichier et son propriétaire dans `docs/ownership.yml`, ne le corrige que si la correction est une déclaration
mécanique sans changement de comportement), soit la garde se trompe (corrige la garde). Fini = la garde passe sur
l'arbre entier avec le correctif, ou la liste exacte de ce qui reste, fichier par fichier, avec son propriétaire.

## Fini
Chaque écart du tableau est fermé dans un commit poussé avec son test, ou dit « gardé » / « attend le contrat » avec sa raison ; eslint et vitest verts sur tes fichiers, sorties citées ; ton rapport dans `docs/audits/l5-chantiers/lot3/rapports/transverse.md`, poussé. Le verdict FIDÈLE est rendu plus tard par un relecteur neuf sur la pile réelle : dis ce qui reste « à juger à l'écran ».
