# Chantiers L5, lot 3 — brief du lot `aujourdhui` : Aujourd'hui (1440×900)

Règle d'ancrage (mot pour mot) : « Before reporting progress, audit each claim against a tool result from this session.
Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say
so with the output. »

LIS D'ABORD, en entier : `docs/audits/l5-chantiers/lot3/BRIEF-LOT3.md` (règles communes), puis
`docs/audits/l5-chantiers/lot3/DECISIONS-2312.md` et `docs/audits/l5-chantiers/lot3/TACHES.md`.

- Type : écran. Modèle attendu : sonnet (sous-agents : modèle explicite).
- Ta branche : `lane/l5ch3-aujourdhui`, partie de `origin/dev-l5-chantiers-lot3`.
- Tes tâches : ACHT1402, ACHT1900 / ACHT1901 / ACHT1904 (affichage).
- Maquette à ouvrir : `docs/audits/l5-chantiers/maquettes/<Écran>.dc.html` et `maquettes/captures/<Écran>.png` pour Main.
- Contrats que tu lis (temps B) : `origin/lane/l5ch3-srv-syntheses`.

## Fichiers que tu possèdes (et leurs tests) — rien d'autre
- `frontend/src/features/installations/ecrans/AujourdhuiChantiers.jsx`
- `frontend/src/styles/chantiers/64-aujourdhui.css`
- `frontend/src/features/installations/MeteoTerrainCard.jsx`

## Ce que tu ne touches pas
Tout fichier d'un autre lot (voir `TACHES.md` et les autres briefs de `lot3/briefs/`), le gel K10, `test_regime.py`, les plans, `docs/openapi-schema.yml`. Aucun fichier Python : si une donnée manque, c'est un lot serveur qui la sert.

## Ta mission
Forme : les trois panneaux du bas s'arrêtent à y=800 au lieu d'environ 883 (bande vide de 85 px) ; le lien « Voir
le planning » est bleu nuit au lieu du bleu lien de la maquette (jeton, pas de couleur en dur).

Temps B (contrat sur `lane/l5ch3-srv-syntheses`), décisions de Reda du 23/12 :
- ACHT1900 : indisponibilités d'équipe (« Équipe Karim : véhicule au garage jusqu'à lundi 21 ») là où la maquette les
  montre ;
- ACHT1901 : météo à risque (« Pluie annoncée mardi 22 à Fès : l'électricité du Riad Fassi est à revoir »), bureau
  seulement ;
- ACHT1904 : « Client sans nouvelle depuis N jours » dans « À régler maintenant », avec « Donner des nouvelles ».
« Nouveau chantier » : GARDÉ absent (D-CHL5-12).

## Écarts mesurés au lot 2 — `lot2/verdicts-2/Main.md` (pile réelle, sha e83a4ced0)
Lis aussi le fichier entier (contexte, captures `lot2/preuve-2/`).

| n° | type | mesure | où / code probable |
|---|---|---|---|
| 1 | a | Les trois panneaux du bas (À régler 516×520, Sur le terrain 441×520, 7 prochains jours 327×520, tous en y=280) s'arrêtent à y=800, contre environ 883 dans la maquette. Il reste une bande vide d'environ 85 px au bas de l'écran. | `64-aujourdhui.css` `.ch-auj__panneau` (hauteur) |
| 2 | a | Le lien « Voir le planning » est bleu nuit rgb(12,19,53), pas bleu lien comme dans la maquette. | `64-aujourdhui.css:162` `.ch-auj__lien-action`, `AujourdhuiChantiers.jsx:205` |
| 3 | d | « Nouveau chantier » est absent. | — |
| 4 | d/b | Pas de météo. « 0 équipe sortie ». | données |

## Fini
Chaque écart du tableau est fermé dans un commit poussé avec son test, ou dit « gardé » / « attend le contrat » avec sa raison ; eslint et vitest verts sur tes fichiers, sorties citées ; ton rapport dans `docs/audits/l5-chantiers/lot3/rapports/aujourdhui.md`, poussé. Le verdict FIDÈLE est rendu plus tard par un relecteur neuf sur la pile réelle : dis ce qui reste « à juger à l'écran ».
