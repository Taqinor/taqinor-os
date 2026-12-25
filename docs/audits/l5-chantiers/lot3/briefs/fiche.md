# Chantiers L5, lot 3 — brief du lot `fiche` : Fiche du chantier (dialogue /chantiers?id=, 1440×900)

Règle d'ancrage (mot pour mot) : « Before reporting progress, audit each claim against a tool result from this session.
Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say
so with the output. »

LIS D'ABORD, en entier : `docs/audits/l5-chantiers/lot3/BRIEF-LOT3.md` (règles communes), puis
`docs/audits/l5-chantiers/lot3/DECISIONS-2312.md` et `docs/audits/l5-chantiers/lot3/TACHES.md`.

- Type : écran. Modèle attendu : sonnet (sous-agents : modèle explicite).
- Ta branche : `lane/l5ch3-fiche`, partie de `origin/dev-l5-chantiers-lot3`.
- Tes tâches : ACHT1401, ACHT1902 (coche du responsable « le client a confirmé »), ACHT1903 (relecture des 3 photos par le bureau).
- Maquette à ouvrir : `docs/audits/l5-chantiers/maquettes/<Écran>.dc.html` et `maquettes/captures/<Écran>.png` pour Fiche.
- Contrats que tu lis (temps B) : `origin/lane/l5ch3-srv-fiche`, `origin/lane/l5ch3-srv-terrain`.

## Fichiers que tu possèdes (et leurs tests) — rien d'autre
- frontend/src/pages/installations/InstallationDetail.jsx (plus de 2 000 lignes : il ne grossit pas, extrais)
- `frontend/src/features/installations/fiche/FicheChantier.jsx`
- `frontend/src/features/installations/fiche/FilChantier.jsx`
- `frontend/src/features/installations/fiche/PretAPoser.jsx`
- `frontend/src/features/installations/fiche/ArgentChantier.jsx`
- `frontend/src/features/installations/fiche/ClientChantier.jsx`
- `frontend/src/features/installations/fiche/dates.js`
- `frontend/src/styles/chantiers/62-fiche.css`
- `frontend/src/features/installations/coque/BandeauChantier.jsx`
- `frontend/src/features/installations/coque/ProchaineAction.jsx`
- `frontend/src/features/installations/coque/FriseEtapes.jsx`
- `frontend/src/pages/installations/ChantierGateTimeline.jsx`

## Ce que tu ne touches pas
Tout fichier d'un autre lot (voir `TACHES.md` et les autres briefs de `lot3/briefs/`), le gel K10, `test_regime.py`, les plans, `docs/openapi-schema.yml`. Aucun fichier Python : si une donnée manque, c'est un lot serveur qui la sert.

## Ta mission
L'écran le plus proche de la maquette. Forme : lignes de « Prêt à poser » au pas de 27 px (30 aujourd'hui).

Le fil : les lignes « Réservation INST-STD soldée par … » viennent du serveur (ACHT1505, `srv-fiche`) ; ton écran n'a
rien à réécrire, il affiche ce qui est servi. Les auteurs « par <courriel> » suivent D-CHL5-25 (prénom et nom, sinon
courriel) : c'est le semis qui n'a pas de noms (ACHT1506).

ACHT1902 (temps B, `srv-terrain`) : le point « Le client a confirmé » de « Prêt à poser » (servi par le serveur) et le
geste du responsable pour cocher une confirmation reçue par téléphone ; la prochaine action « Confirmer la date avec le
client » vient du serveur (`prochaine_action`), l'écran ne la calcule pas.

ACHT1903 (temps B, `srv-terrain`) : le bureau relit les 3 photos choisies par le technicien (accepter, retirer) avant
qu'elles paraissent sur la page du client ; puis « Prévenir le client » en un toucher WhatsApp par le lien que le
serveur bâtit (derrière `peut_contacter`), aucun envoi automatique.

Clés du temps B (`srv-fiche`) : « dépensé à ce jour », pourcentage de la prochaine échéance, date de chaque étape
atteinte, « suivi par », note d'accès, puissance de l'onduleur.

## Écarts mesurés au lot 2 — `lot2/verdicts-2/Fiche.md` (pile réelle, sha e83a4ced0)
Lis aussi le fichier entier (contexte, captures `lot2/preuve-2/`).

| n° | type | mesure | où / code probable |
|---|---|---|---|
| 1 | a | Le fil d'activité contient encore 6 lignes système « Réservation INST-STD soldée par DEV-L5-01 (1 déjà sorti(s) par la vente). », écrites en jargon de stock et répétées, sous le pli. Les auteurs affichent 11 fois « par demo_admin@taqinor.local » (une adresse, pas un nom). | fil / fiche chantier (activité) |
| 2 | a | Lignes de « Prêt à poser » au pas de 30 px contre 27 px dans la maquette. | bloc Prêt à poser |
| 3 | c | « dépensé à ce jour : à renseigner », prochaine échéance sans pourcentage, Signé sans date, Réceptionné et Clôturé sans indication. | Argent, étapes |
| 4 | c | La carte client n'a ni « suivi par » ni note d'accès. « 1 onduleur » sans puissance. | carte client |
| 5 | d | « Prochaine action : Poser le 25 déc. / Ouvrir le planning » au lieu de « Confirmer la date avec le client » (ACHT1902). | héros |

## Fini
Chaque écart du tableau est fermé dans un commit poussé avec son test, ou dit « gardé » / « attend le contrat » avec sa raison ; eslint et vitest verts sur tes fichiers, sorties citées ; ton rapport dans `docs/audits/l5-chantiers/lot3/rapports/fiche.md`, poussé. Le verdict FIDÈLE est rendu plus tard par un relecteur neuf sur la pile réelle : dis ce qui reste « à juger à l'écran ».
