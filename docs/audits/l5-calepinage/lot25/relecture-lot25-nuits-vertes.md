# Relecture adverse — lot25/nuits-vertes
Tête relue : 0098cff831 · base : origin/dev-lot25 7d89e9b08b (une seule base commune 2909ce1b8b) · 2026-12-15
Tâches visées : ACAL1286, ACAL1293 (via la fusion de lot25/spec-mesures-v2, 23629e67dd, absente de dev-lot25), ACAL385, ACAL1276, CIQ424 (temps 3), test schéma du dossier (ACAL163)
Fusion 5a0367233b : propre (`git show --cc` vide). 5 commits non-fusion relus un par un.

## Exécuté
- `npx eslint` sur les 2 specs : 0 erreur. `flake8 --max-line-length=120` (règle de `scripts/ci_guards.py`) sur le test Python : 0.
- `npx playwright test --list` : les 2 specs se chargent (21 cas).
- Playwright avec Chrome local, sans pile : « ACAL1293: PLAFOND_MAQUETTE = contrôles de maquettes-v2 » VERT (35).
  Mutant PLAFOND 35 → 34 : ROUGE (« Expected: 34, Received: 35 »).
- Même chose, « ACAL1286+ACAL1293: la base tient sous la maquette v2 » : ROUGE, `mode_guide.controles_premier_ecran` 36 > 35
  (la base n'est pas relevée : ce contrôle de nuit reste rouge après la branche).
- Compte des tailles de texte des maquettes (script jetable, même rendu) : v1 = 5, v2 = 7 (comme verdicts-R94.md).
- `node --test mobile-foundation + menu.layout` : 21 verts ; `vitest run src/components/layout` : 21 fichiers, 164 verts.
- Logique de l'assertion PDF (Python -I) : ancien `assertIn` faux sur « PV toiture\nsud ACAL163 », nouveau vrai ;
  nouveau faux si un mot change ou si l'ordre change.

## Bloquant
- B1 — test affaibli sur une décision mal lue. `frontend/e2e/calepinage-mesures-ecran.spec.js::CLES` et
  `::PLAFOND_MAQUETTE` (commit 23629e67dd, fusionné ici) : `tailles_texte_distinctes` sort de la liste comparée
  au cliquet ACAL385 (base 4) et le plafond « ≤ 6 tailles de texte » est supprimé, au motif de D-ACAL-244.
  Or D-ACAL-244 parle des tailles de FICHIERS, fonctions et poids des pages (« fichiers, fonctions, poids des pages »)
  et dit en toutes lettres qu'elle ne touche « NI les autres gardes (… tests) ». Aucune décision ne retire les tailles
  de texte : ACAL1286 exige toujours « 6 tailles de texte », ACAL385 les mesure, l'amendement D-ACAL-271 ne change que
  les contrôles (33 → 35). Si la v2 fait foi (D-ACAL-233), le plafond juste est 7 (mesuré ci-dessus), pas aucun ;
  et le cliquet se relève par `CAL_MESURES_ECRIRE=1`, jamais en retirant la clé. Pour le voir : `git show 23629e67dd`,
  lignes `CLES` et `- expect(base.tailles_texte_distinctes…)`.

## Changements d'attendu, un par un
- Plafond contrôles 33 → 35 : le NOUVEAU est juste (ACAL1293 amendé le 15/12, D-ACAL-271, mesuré 35). Liste
  `SANS_PENDANT_V2` = { « montrer au client » : ACAL1809 } : nouvelle, exactement celle du texte d'ACAL1293.
- Série → « default » (39704551a8) : aucune assertion touchée, aucun `beforeAll` ni état partagé entre cas (grep),
  `workers: 1`, `fullyParallel: false` : plus de cas joués, pas moins. Le vrai défaut est corrigé aussi :
  `amorcerSession(page)` était collé dans un commentaire à la base (ligne 303 de 2909ce1b8b).
- Schéma PDF (9562e1b8f3) : comparaison aux espaces normalisés ; le libellé reste exigé entier et dans l'ordre. Juste.
- CIQ424 temps 3 (0098cff831) : l'ANCIEN attendu (« société » servie, réponse avec ICE) suit le texte d'origine de
  CIQ424 (3), mais il est dépassé : `crm/questionnaire.py` (base) ne sert « societe » qu'à un lead sans raison
  sociale, règle confirmée par le fondateur le 08/12 (ICE facultatif) et le 09/12 (TVA), `docs/claude-memory/
  questionnaire-client-l5.md`. Le NOUVEAU est juste : 400 « Section non demandée sur ce lien », rien d'écrit ;
  l'écriture de l'ICE par réponse reste couverte côté serveur (`tests_ciq412_questionnaire_pro.py` l. 274).
- Coquille 769-900 px (8bfeab0206) : vrai correctif CSS, copie du repli ≤ 768 px ; la loupe de `GlobalSearch.jsx`
  déplie le champ quelle que soit la largeur ; l'en-tête est `sticky` (ancre de la surimpression). Pas de test affaibli.

## Facultatif
- F1 : le texte d'ACAL1286 dit toujours « 33 contrôles et 6 tailles » : à amender avec ACAL1293 (verdicts-R94 le demandait).
- F2 : aucun test automatique hors zoom.spec ne rougirait si le repli 769-900 px était retiré.
- F3 : « nuits vertes » : le cas « la base tient sous la maquette v2 » reste rouge tant que la base (34/36) n'est pas relevée sur la pile.

## Non vérifié
- Specs sur la pile (ACAL385, cas « pendant v2 » d'ACAL1293, CIQ424, zoom.spec) et test Python du schéma (base Postgres) : non joués.
- Indépendance réelle des 10 cas « sur la pile » : vue par lecture seulement.

A REPRENDRE:
- B1 remettre `tailles_texte_distinctes` dans `CLES` et un plafond de tailles de texte (7 d'après la v2, ou décision du fondateur) ; retirer la citation de D-ACAL-244.
