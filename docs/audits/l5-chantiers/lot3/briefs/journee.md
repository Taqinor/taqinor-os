# Chantiers L5, lot 3 — brief du lot `journee` : Ma journée (téléphone 390×844)

Règle d'ancrage (mot pour mot) : « Before reporting progress, audit each claim against a tool result from this session.
Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say
so with the output. »

LIS D'ABORD, en entier : `docs/audits/l5-chantiers/lot3/BRIEF-LOT3.md` (règles communes), puis
`docs/audits/l5-chantiers/lot3/DECISIONS-2312.md` et `docs/audits/l5-chantiers/lot3/TACHES.md`.

- Type : écran. Modèle attendu : sonnet (sous-agents : modèle explicite).
- Ta branche : `lane/l5ch3-journee`, partie de `origin/dev-l5-chantiers-lot3`.
- Tes tâches : ACHT1341, ACHT1342, ACHT1521 (R5-3, côté Ma journée).
- Maquette à ouvrir : `docs/audits/l5-chantiers/maquettes/<Écran>.dc.html` et `maquettes/captures/<Écran>.png` pour TelJournee.
- Contrats que tu lis (temps B) : `origin/lane/l5ch3-srv-terrain`.

## Fichiers que tu possèdes (et leurs tests) — rien d'autre
- `frontend/src/pages/interventions/MaJourneePage.jsx`
- `frontend/src/styles/chantiers/67-ma-journee.css`
- `frontend/src/features/installations/terrain/BarreJournee.jsx`
- `frontend/src/features/installations/terrain/ManqueMateriel.jsx`
- `frontend/src/features/installations/TourneeStops.jsx`
- `frontend/src/features/installations/TourneeStops.helpers.js`

## Ce que tu ne touches pas
Tout fichier d'un autre lot (voir `TACHES.md` et les autres briefs de `lot3/briefs/`), le gel K10, `test_regime.py`, les plans, `docs/openapi-schema.yml`. Aucun fichier Python : si une donnée manque, c'est un lot serveur qui la sert.

## Ta mission
C'est l'écran le PLUS LOIN de la maquette : commence par l'écart 1 (le contenu fait 946 px pour 844 visibles ; dans la
maquette tout tient sans défiler ; « Il me manque du matériel » passe sous le bouton doré ; le pli « Carte et liste du
jour » n'existe pas dans la maquette : il doit rester JOIGNABLE sans prendre de place au premier écran, rien n'est
supprimé).

R5-3 (ACHT1521) : `MaJourneePage.jsx` vers la ligne 250,
`pastille = surSite || stop.statut === 'en_route' ? 'Maintenant' : 'Prochaine intervention'`. Quand la journée de
l'intervention est terminée (retour au dépôt enregistré), la carte ne propose plus « Continuer le chantier » et la
pastille dit l'état terminé, comme la Fin de journée dit « Journée terminée ». Cherche tous les lecteurs de cet état
dans tes fichiers.

Temps B (clés du lot `srv-terrain`) : heure de départ du dépôt de demain (« Départ du dépôt à 07:30 »), lien « Voir la
liste » de « À charger demain matin », contact du site (« Appeler le client », seulement si le serveur le sert).

## Écarts mesurés au lot 2 — `lot2/verdicts-2/TelJournee.md` (pile réelle, sha e83a4ced0)
Lis aussi le fichier entier (contexte, captures `lot2/preuve-2/`).

| n° | type | mesure | où / code probable |
|---|---|---|---|
| 1 | a | Le contenu déborde de la vue : `.layout-content` fait 946 px de haut pour 844 visibles. Le bouton « Il me manque du matériel » (y 686 à 734) passe sous le bouton doré « Continuer le chantier » (y 716 à 772) : 18 px sont cachés. Le pli « Carte et liste du jour » (y 752, 52 px), absent de la maquette, est entièrement caché. Dans la maquette, tout tient sans défiler. | bas / `MaJourneePage.jsx` (pli l.593), `67-ma-journee.css` `.ch-journee__manque` `.ch-journee__plus` |
| 2 | a | Le libellé de la carte « Check-list du chantier · 2 points cochés aujourd'hui » s'étale sur 2 lignes (286×42). La maquette tient sur une ligne (« Check-list du jour »). La carte gagne environ 20 px. | carte du haut / `MaJourneePage.jsx::ChantierEnCours` |
| 3 | a | La ligne « Check-list du chantier » s'étale sur 2 lignes (136×48, en 16 px). La maquette dit « Check-list », sur une ligne. | À faire / `.ch-journee__libelle` |
| 4 | a | « Demain mercredi 23 · Usine Atlas Plast, jour 4 sur 4 » s'étale sur 2 lignes (280×45). La maquette tient sur une ligne. | Ensuite |
| 5 | a (état) | La pastille dit « Prochaine intervention » et le bouton « Continuer le chantier » s'affiche, alors que la Fin de journée de cette même intervention dit « Journée terminée ». C'est R5-3 du rejeu 5, qui reste. | carte du haut / `MaJourneePage.jsx:250` |
| 6 | c | « À charger demain matin » affiche « à renseigner » en italique, sans le lien « Voir la liste ». Il n'y a pas non plus de « Départ du dépôt à 07:30 », car `heure_depart_depot` vaut null. | Ensuite |
| 7 | b/c | Pas de bouton « Appeler le client » (contact du site non servi). « Tout est envoyé » au lieu de « 3 à envoyer ». 0 photo, 100 sur 222. | données |

## Fini
Chaque écart du tableau est fermé dans un commit poussé avec son test, ou dit « gardé » / « attend le contrat » avec sa raison ; eslint et vitest verts sur tes fichiers, sorties citées ; ton rapport dans `docs/audits/l5-chantiers/lot3/rapports/journee.md`, poussé. Le verdict FIDÈLE est rendu plus tard par un relecteur neuf sur la pile réelle : dis ce qui reste « à juger à l'écran ».
