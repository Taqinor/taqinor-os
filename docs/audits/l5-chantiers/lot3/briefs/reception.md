# Chantiers L5, lot 3 — brief du lot `reception` : Réception sur tablette (/chantiers/reception, 1180×820)

Règle d'ancrage (mot pour mot) : « Before reporting progress, audit each claim against a tool result from this session.
Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say
so with the output. »

LIS D'ABORD, en entier : `docs/audits/l5-chantiers/lot3/BRIEF-LOT3.md` (règles communes), puis
`docs/audits/l5-chantiers/lot3/DECISIONS-2312.md` et `docs/audits/l5-chantiers/lot3/TACHES.md`.

- Type : écran. Modèle attendu : sonnet (sous-agents : modèle explicite).
- Ta branche : `lane/l5ch3-reception`, partie de `origin/dev-l5-chantiers-lot3`.
- Tes tâches : ACHT1405.
- Maquette à ouvrir : `docs/audits/l5-chantiers/maquettes/<Écran>.dc.html` et `maquettes/captures/<Écran>.png` pour Reception.
- Contrats que tu lis (temps B) : `origin/lane/l5ch3-srv-fiche`.

## Fichiers que tu possèdes (et leurs tests) — rien d'autre
- `frontend/src/features/installations/reception/ReceptionChantier.jsx`
- `frontend/src/features/installations/reception/pointsRecette.js`
- `frontend/src/styles/chantiers/71-reception.css`
- `frontend/src/features/installations/SignatureClientPanel.jsx`
- `frontend/src/features/installations/SignaturePad.jsx`

## Ce que tu ne touches pas
Tout fichier d'un autre lot (voir `TACHES.md` et les autres briefs de `lot3/briefs/`), le gel K10, `test_regime.py`, les plans, `docs/openapi-schema.yml`. Aucun fichier Python : si une donnée manque, c'est un lot serveur qui la sert.

## Ta mission
Forme d'abord : les deux panneaux défilent à l'intérieur (gauche 722 px visibles pour 930, « Ajouter une réserve »
invisible à y=948 ; droite 716 pour 826, la note « Deux temps… » coupée) ; la page fait 880 px pour 820. Dans la
maquette tout tient en 1180×820 sans défilement. En-tête : un seul tiret, date et équipe, « Tout est enregistré sur la
tablette / N à envoyer ». Réserves : la forme de la maquette (photo, pastille « en cours », la phrase « Une réserve
n'empêche pas de signer… »). « Remis au client » : les garanties avec leurs durées (réelles, servies ; sinon « à
renseigner »), la carte « Identifiants de l'application ». L'étape 1 sur une ligne. Rien n'est supprimé : « Générer le
pack de remise » reste joignable.

ACHT1528 (Reda, nuit du 23 au 24/12), temps B, contrat sur `lane/l5ch3-srv-fiche` : le bureau peut RETIRER une réserve saisie par erreur (confirmation en un geste, motif court), avant la signature du PV ; après signature le geste n'est offert qu'au Directeur ; le Technicien ne le voit pas. L'écran n'efface rien lui-même : il appelle la route servie.
D-CHL5-18 tient : aucun montant pour un profil sans le droit.

Temps B (contrat sur `lane/l5ch3-srv-fiche`) : date de pose et équipe dans l'en-tête, image de la signature après
signature, photo et mémo d'une réserve.

## Écarts mesurés au lot 2 — `lot2/verdicts-2/Reception.md` (pile réelle, sha e83a4ced0)
Lis aussi le fichier entier (contexte, captures `lot2/preuve-2/`).

| n° | type | mesure | où / code probable |
|---|---|---|---|
| 1 | a | Le panneau de gauche défile à l'intérieur (722 px visibles pour 930). « Ajouter une réserve » et « Aucune autre réserve » sont à y=948, invisibles sans défiler dans le panneau. | `.ch-reception__gauche` |
| 2 | a | Le panneau de droite défile aussi (716 pour 826). La note « Deux temps : … puis le client le signe ici » est coupée en bas (y 774 à 812, alors que le panneau finit vers 804). | `.ch-reception__droite`, `.ch-reception__note` |
| 3 | a | La page fait 880 px contre 820, avec une bande bleutée en bas. | coque de la page |
| 4 | a | En-tête « Réception — Omar Chraibi — Rabat » (deux tirets), sans date ni équipe (c). Un petit « À l'heure » au lieu de « Tout est enregistré sur la tablette / 2 à envoyer ». | en-tête |
| 5 | a | Les réserves sont des boîtes grises sans photo, avec « Lever ». Pas de pastille « en cours », pas de la phrase « Une réserve n'empêche pas de signer… ». | liste des réserves |
| 6 | a | « Remis au client » est une liste de documents marqués « Manquant » (1 sur 6 prêt), au lieu des garanties avec leurs durées. Un « Générer le pack de remise » est en plus. La carte « Identifiants de l'application » manque. | panneau de droite |
| 7 | a | L'étape 1 s'étale sur 3 lignes. | étapes |
| 8 | c / b | Photo et Dicter sont absents. La recette est vide. | — |

## Fini
Chaque écart du tableau est fermé dans un commit poussé avec son test, ou dit « gardé » / « attend le contrat » avec sa raison ; eslint et vitest verts sur tes fichiers, sorties citées ; ton rapport dans `docs/audits/l5-chantiers/lot3/rapports/reception.md`, poussé. Le verdict FIDÈLE est rendu plus tard par un relecteur neuf sur la pile réelle : dis ce qui reste « à juger à l'écran ».
