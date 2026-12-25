# Chantiers L5, lot 3 — brief du lot `client` : Page publique de suivi du client (390×844) et aperçu « Ce que voit le client »

Règle d'ancrage (mot pour mot) : « Before reporting progress, audit each claim against a tool result from this session.
Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say
so with the output. »

LIS D'ABORD, en entier : `docs/audits/l5-chantiers/lot3/BRIEF-LOT3.md` (règles communes), puis
`docs/audits/l5-chantiers/lot3/DECISIONS-2312.md` et `docs/audits/l5-chantiers/lot3/TACHES.md`.

- Type : écran. Modèle attendu : sonnet (sous-agents : modèle explicite).
- Ta branche : `lane/l5ch3-client`, partie de `origin/dev-l5-chantiers-lot3`.
- Tes tâches : ACHT1406, ACHT1902 (côté client), ACHT1903 (affichage des photos relues).
- Maquette à ouvrir : `docs/audits/l5-chantiers/maquettes/<Écran>.dc.html` et `maquettes/captures/<Écran>.png` pour TelClient.
- Contrats que tu lis (temps B) : `origin/lane/l5ch3-srv-terrain`, `origin/lane/l5ch3-srv-fiche`.

## Fichiers que tu possèdes (et leurs tests) — rien d'autre
- `frontend/src/features/installations/client/SuiviClient.jsx`
- `frontend/src/pages/installations/InterventionSuiviPublicPage.jsx`
- `frontend/src/styles/chantiers/70-suivi-client.css`
- `frontend/src/features/installations/fiche/ApercuClient.jsx`

## Ce que tu ne touches pas
Tout fichier d'un autre lot (voir `TACHES.md` et les autres briefs de `lot3/briefs/`), le gel K10, `test_regime.py`, les plans, `docs/openapi-schema.yml`. Aucun fichier Python : si une donnée manque, c'est un lot serveur qui la sert.

## Ta mission
Page PUBLIQUE, sans compte : aucune donnée de prix, jamais. Le bloc « Votre intervention » (une seule ligne
« Technicien : <compte> ») n'est pas dans la maquette : le client ne lit pas un nom de compte.

Décisions du 23/12 : la phrase « Nous vous écrivons à chaque étape » reste OMISE (D-CHL5-24) ; un lien expiré garde la
page neutre sans marque (D-CHL5-16, rien à construire).

ACHT1902, côté client (temps B, contrat sur `lane/l5ch3-srv-terrain`) : le héros de la maquette, « Confirmer cette
date » et « Proposer une autre date ». Confirmer enregistre la confirmation ; proposer une autre date crée une tâche
pour le responsable (c'est le serveur qui la crée) et le dit au client en mots simples.

Autres clés du temps B : salutation avec civilité et nom, prénom et téléphone du conseiller au pied (contrat sur
`lane/l5ch3-srv-fiche`), ligne des garanties et « Dernières nouvelles » (`srv-terrain`), les 3 photos relues par le
bureau. Le grand vide de 250 px se ferme quand ces blocs existent ; s'ils ne sont pas servis, le bloc est omis et le
pied remonte (pas de vide).

## Écarts mesurés au lot 2 — `lot2/verdicts-2/TelClient.md` (pile réelle, sha e83a4ced0)
Lis aussi le fichier entier (contexte, captures `lot2/preuve-2/`).

| n° | type | mesure | où / code probable |
|---|---|---|---|
| 1 | a (suite de c/d) | Grand vide d'environ 250 px entre la carte « Vos documents » (bas vers y=522) et le pied (y=775). « Dernières nouvelles » (d) et la ligne des garanties (c) manquent. | bas |
| 2 | a | Un bloc « Votre intervention », absent de la maquette, contient une seule ligne : « Technicien : Youssef Technicien ». Le client lit le nom d'un compte (b), dans un bloc ajouté. | `InterventionPublicPages` (suivi_client) |
| 3 | c | « Bonjour » seul, sans le nom du client. | héros |
| 4 | b/c | Le pied dit « TAQINOR Démo, votre installateur », pas le prénom du conseiller. La marque « TAQINOR DÉMO » vient de la société de démo. | pied |
| 5 | b | « Arrivée prévue lundi 21 décembre », alors que nous sommes le 22. « Matériel commandé · 21 déc. » est daté après « Pose · 18 déc. ». | héros, étapes |
| 6 | décision | La phrase « Nous vous écrivons à chaque étape… » est omise. | — |

## Fini
Chaque écart du tableau est fermé dans un commit poussé avec son test, ou dit « gardé » / « attend le contrat » avec sa raison ; eslint et vitest verts sur tes fichiers, sorties citées ; ton rapport dans `docs/audits/l5-chantiers/lot3/rapports/client.md`, poussé. Le verdict FIDÈLE est rendu plus tard par un relecteur neuf sur la pile réelle : dis ce qui reste « à juger à l'écran ».
