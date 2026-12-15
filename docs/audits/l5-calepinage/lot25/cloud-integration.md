# Lot 25 — session cloud d'intégration (15/12/2026)

État : EN COURS (tests Django : base de test encore en construction) — mis à jour après chaque étape.
Branche : `dev-lot25`, partie de `origin/lot24/ci-serveur` 287b75c5c6 ; la PR 1662 a été fusionnée pendant la session
(`origin/main` 19b2535bc8), `main` est plié dans `dev-lot25` : les gardes « --base origin/main » ne voient plus que le lot 25.

## 1. Machine
- Base : OUI. Postgres 16 installé sur la machine + `postgresql-16-pgvector` 0.6.0 (apt), Redis local, Python 3.11
  (`requirements-dev.txt`), variables de la CI (`backend-tests-shard`). Pas de Docker (démon absent).
- MinIO : NON (hôte de téléchargement refusé par le réseau de la session). Un test qui écrit dans MinIO ne peut pas passer ici.
- `pwsh` absent : `scripts.tests.test_nightly_qa_scripts::test_message_suit_le_journal_du_serveur` échoue ici pour
  cette seule raison (« pwsh introuvable ») — rouge de machine, pas du lot.
- Frontend : `npm ci` fait dans `frontend` et `apps/web` (verrous inchangés par le lot 25).
- Première construction de la base de test : rejeu complet des migrations, environ 70 min sur 4 cœurs.

## 2. Plis (tous `git merge --no-ff`, poussés un par un)
| # | Branche | Commit de pli | Conflit |
|---|---|---|---|
| 1 | lot25/defauts-rejeux | 494c855c88 | non |
| 2 | lot25/presentation-mesure | b8e2a654ee | non |
| 3 | lot25/liste-devis-3 | a2a2118871 | non |
| 4 | lot25/rapport-formats | 029ac0e0e8 | non |
| 5 | lot25/listes-a-blanc-2 | ee346083d9 | non |
| 6 | lot25/pvgis-hors-ligne | 92a09f6b74 | non |
| 7 | lot25/production-par-pan (contient resultats-lisibles) | 67bc9a65db | non |
| 8 | lot25/points-a-completer (contient bouton-resynchro, simulation-resynchro) | voir historique | OUI, 2 blocs < 15 lignes dans `CoqueAtelier.jsx`, résolus à la main en gardant les deux intentions (pose modifiée publiée + enregistrement relu du serveur, lot 24 ; bouton du haut « devis en cours », ACAL935) ; eslint propre sur le fichier |
| 9 | lot25/economie-plan-restes | 6fff79a411 | non |
| 10 | lot25/serveur-lent | a2cd784e09 | non |
| 11 | lot25/schema-chaines (contient electrique-lisible) | 189815638e | non |
| 12 | lot25/pans-poses | e19fe36d88 | non |
| 13 | lot25/types-ecrans | 82b3416d26 | non |
| 14 | lot25/clavier-carte | f3a2f8bd4e | non |
| 15 | lot25/outil-toit-5 (contient outil-toit-4) | d7d53daa46 | non |
| 16 | lot25/vue-3d (contient ombre-toit) | a86407e221 | non |
| 17 | lot25/liste-documents | 27ee0ea2dc | non |
| 18 | lot25/specs-bout-en-bout | 4c9b636b7b | non |
| 19 | lot25/documents | 0a3494a67c | non |
| + | cloud/integration-serveur (correction : `lire_pans` découpée) | 2778bf2db0 | non |
| + | origin/dev-lot24 (2 commits de plan, ACAL2086-2088) | e217f9a9e5 | OUI, plan : deux ajouts au même endroit (groupe ACAL2075-2083 du lot 25, tâches ACAL2086-2088), les deux gardés dans cet ordre |
| 11 bis | lot25/schema-chaines, 3 commits arrivés après le premier pli (5fb6e25a43, 1de6b36c4d, ac4f2c4e18) | bb9b689f75 | non |
| 14 bis | lot25/clavier-carte, 1 commit arrivé après (63890ddd92) | 15df375c1a | non |
| + | origin/main (PR 1662 fusionnée) | voir historique | non |

Branches contenues vérifiées par `git merge-base --is-ancestor` : resultats-lisibles, bouton-resynchro,
lot24/simulation-resynchro, electrique-lisible, outil-toit-4, lot24/ombre-toit, listes-a-blanc.

Annulation de `6876e0cf2` : vérifiée après CHAQUE pli (le correctif de l'annulation `48262eb9c4` se retire
proprement de l'arbre, `git apply -R --check`) — elle tient, y compris après `points-a-completer` et `rapport-formats`
(qui porte la seconde annulation `da8a44ee4`).

PAS pliées (pas finies, aucun rapport ni message reçu) : `lot25/une-version-de-pose`, `lot25/forme-toit`,
`lot25/groupe-a3`, `lot25/resultats-ecran`, `lot25/entete-devis` (toutes présentes sur origin à 16:40 UTC).
Branches déjà pliées à re-vérifier avant la PR : toute branche de la liste qui reçoit encore des commits
(`schema-chaines` et `clavier-carte` ont avancé pendant la session).

## 3. Gardes de la CI rejouées (`scripts/ci_guards.py`)

### `backend-lint-fast` (59 gardes)
58 vertes au premier passage ; flake8 rouge sur 9 lignes de plus de 120 caractères (commandes à blanc du lot 25) :
CORRIGÉ (3a9dea7de9, lignes repliées, aucun texte changé ; flake8 rejoué vert sur ces fichiers).
NON REJOUÉ en entier depuis cette correction.

### `stage-names` (196 gardes), dernière passe sur 15df375c1a puis gardes rouges rejouées une à une
Vertes : 189, plus `check_stages.py` (rouge seulement à cause des arbres de travail des lanes de cette session,
retirés ; rejoué vert), `check_duplicats_litteraux.py` (corrigé, voir plus bas) et `codemap_fingerprint.py --check`
(empreinte de structure rafraîchie après les derniers plis, comme le commit d194537e62 du lot 24).

ROUGES RESTANTS, tous du lot 25, tous à trancher par l'orchestrateur (cette session ne coche pas de tâche et ne
modifie ni golden ni liste) :

1. `check_forme_code.py --base origin/main` — 10 fichiers de 2 000 lignes et plus qui grossissent (lignes logiques
   nettes du lot 25 seul) ; la garde veut « lignes nettes attendues ≤ N » sur une tâche cochée citant le chemin exact :
   | Fichier | Lignes nettes | Commits |
   |---|---|---|
   | apps/web/src/scripts/roof-tool-pro11.ts | +8 | 63890ddd92, 6845b68238, 96120e5809, d2e61cc23c (ACAL1422) |
   | apps/web/src/scripts/roofPro11/layoutEditor.ts | +26 | 9cf0d90159 (ACAL1528), 4dd9d196c6 (D5) |
   | apps/web/src/scripts/roofPro11/obstaclesUi.ts | +5 | 63890ddd92 |
   | apps/web/src/scripts/roofPro11/optimizer.test.ts | +133 | 9c7360e9d9, 062427952f |
   | apps/web/src/scripts/roofPro11/optimizer.ts | +16 | 9c7360e9d9, 062427952f |
   | apps/web/src/scripts/roofPro11/scene3d.ts | +13 | 6d3dda43f5 (ACAL2042) |
   | apps/web/src/scripts/roofPro11/zones.test.ts | +44 | 6c747dbc45 (P2) |
   | backend/django_core/apps/calepinage/views/calepinages.py | +1 (2 012 lignes) | 601c778de2 (ACAL2056) |
   | frontend/.../etapes/EtapeResultats.test.jsx | +15 | c61c016fa2 |
   | frontend/.../production/PanneauProduction.test.jsx | +16 | 593634132a, b33cc765d5 (ACAL1617) |
   (La fonction neuve `lire_pans` de 68 lignes est CORRIGÉE : 491ca2927d, découpe à l'identique, la garde ne la cite plus.)

2. `check_test_placement.py --base origin/main` — 8 fichiers de test neufs sans « Nouveau fichier car : » :
   - `apps/ventes/tests/test_acal_dryrun_inclinaison_20.py` (ACAL2061), `test_acal_dryrun_niveau_15_seul.py` (ACAL2065),
     `test_acal_dryrun_pdf_lot10.py` (ACAL2059) : commandes NEUVES ; sur `main`, aucun module ne teste de commande
     voisine (seuls `test_acal_orientation_pose.py`, `test_acal_pans_du_document.py`, `test_acal102_backfill.py`
     appellent une commande à blanc, chacun pour sa propre fonction). Rien déplacé.
   - `apps/web/src/scripts/roofPro11/refleterTypeDeToit.test.ts` : teste un module NEUF du lot. Rien déplacé.
   - `apps/web/src/scripts/roofPro11/clavierEcran.test.ts` (16 tests) : monte ensemble `createMapDraw` et
     `createLayoutEditor` ; ni `mapDraw.test.ts` ni `layoutEditor.test.ts` n'est un accueil cohérent. Rien déplacé.
   - `frontend/.../production/CartePostesPertes.test.jsx` : le seul module qui rend déjà ce composant est
     `PanneauProduction.test.jsx` (2 078 lignes, ne doit pas grossir). Rien déplacé.
   - `frontend/.../electrique/EtapeElectrique.carteOnduleur.test.jsx` : un déplacement vers
     `VerdictElectrique.test.jsx` (1 808 lignes après, 102 tests verts) a été fait puis ANNULÉ, parce que la lane
     `schema-chaines` écrit encore dans ce fichier (conflit à chaque pli). Le déplacement reste possible à la fin du lot :
     il est sur la branche `cloud/integration-ecrans`, commit 3df987773c.
   - `frontend/.../electrique/barreActionsBureau.test.mjs` : voir le point 3.

3. `check_tests_source_regex.py` (et son test `test_main_sur_le_vrai_depot_est_vert`) :
   `barreActionsBureau.test.mjs` (050e95c983) lit `56-coque-responsive.css` et l'asserte par motif. NON corrigé.
   Une proposition existe sur `cloud/integration-ecrans`, commit 9950283603 : mesure par `boundingBox()` dans
   `frontend/e2e/calepinage-maquettes.spec.js` + suppression du fichier. Elle N'EST PAS pliée : cette spec ne tourne qu'à
   la demande (`CAL_MAQUETTES_SORTIE`) et se saute si la barre est absente ; remplacer un test joué en CI par une spec
   jamais jouée affaiblit la preuve. À décider : accepter cette spec (et la jouer), ou une entrée datée de la liste.

### Rouge de machine
`scripts.tests.test_nightly_qa_scripts::test_message_suit_le_journal_du_serveur` : « pwsh introuvable » (pas de
PowerShell ici). Les 45 autres tests du module passent ou se sautent.

## 4. Tests

### Frontend (`frontend/`)
- vitest complet (passe sur 0a3494a67c, 37 min) : 1 125 fichiers verts sur 1 127, 12 974 tests verts, 2 rouges :
  `ToitureDesign.calepinage.test.jsx` (H1 et ACAL1801) attendaient `zoomMax: 22` ; fd4625261e (ACAL1422, lot 25) a porté
  le plafond à 24 en ne mettant à jour que `useAtelierBoot.test.js`. Verts sur la base du lot 24 (94/94), donc apportés
  par le lot 25. CORRIGÉ (0354654e05) : les deux assertions lisent `ZOOM_MAX_CADRAGE_ATELIER`, comme
  `EtapeToit.test.jsx` ; fichier rejoué : 94/94.
  (Le « 2e fichier rouge » de cette passe était un fichier déplacé pendant qu'elle tournait.)
- Après les plis suivants, rejoués : `src/features/calepinage/electrique/` + `atelier/coque/` : 16 fichiers, 580 tests verts.
  Le vitest COMPLET n'a pas été rejoué sur la tête finale.
- `npm run lint` : 1 erreur au premier passage (`ligneCalculSansModele` exportée d'un fichier de composant) ; la lane
  `schema-chaines` a livré la même correction (ac4f2c4e18), la mienne est annulée ; rejoué sur 15df375c1a : 0 erreur.
- `npm run check-hex`, `check-dockerfile-context`, `check-no-alert-parametres` : verts. `npm run build` (vite) : vert.
  `npm run check-bundle-budget` : vert (4 162 Ko gzippés sur 6 000, 639 morceaux). Joués sur 0354654e05.
- `node --test "src/**/*.test.mjs"` : 4 585 verts, 2 ROUGES du lot 25, NON corrigés (golden et contrat, à trancher) :
  a. `src/api/calepinageApi.golden.test.mjs` (SPL291) : `moteur.resultat` passe maintenant
     `config: {silencieuxExpiration: true}` (fb81836a1a, branche `serveur-lent`) ; l'instantané attend `config: null`.
     Le test dit « si c'est voulu, régénérer l'instantané dans le même commit » : la lane ne l'a pas fait.
  b. `src/features/calepinage/e2eHooks.test.mjs` (garde anti-invention) : `data-testid="cal-devis-signe"` dans
     `BoutonDevis.jsx` (39ae40ba3e / ba24d9598b, ACAL2056) n'est pas déclaré dans la liste des crochets du contrat.
  Les deux sont verts sur la base du lot 24 (19/19).

### Site (`apps/web/`)
- `npm run check` (tsc + types Astro) : vert (rejoué sur 15df375c1a). `npm run build` (astro) : vert.
- vitest complet (sur 0354654e05) : 364 fichiers, 10 767 tests verts une fois le site construit (les 18 rouges de la
  première passe, `tests/seo-pages.test.ts` et `tests/seo-dist.test.ts`, lisaient un `dist/` absent : rejoués après
  `npm run build`, 147/147). Après le pli de `clavier-carte` : `src/scripts/roofPro11/` rejoué, 60 fichiers, 1 948 tests verts.

### Django
`manage.py test apps.calepinage apps.ventes core apps.parametres --exclude-tag=pdf --exclude-tag=slow --parallel 4
--keepdb` (24 852 tests trouvés) : EN COURS — la base de test se construit (rejeu des migrations, lent sur cette machine).
Aucun résultat à ce stade. Lancé sur 0a3494a67c : les fichiers Python changés depuis (pans_poses.py, lignes repliées)
seront rejoués à part.

## 5. Non vérifié
- Tests Django (voir ci-dessus) ; les lanes `pdf` et `slow` ; les tests qui écrivent dans MinIO.
- `backend-lint-fast` en entier après la correction flake8 ; vitest complet du frontend et de `apps/web` sur la tête finale.
- Aucune spec Playwright (`frontend/e2e`, `apps/web`), aucun écran regardé : pas de pile complète ici.
- La spec e2e proposée (9950283603) n'a jamais été jouée.
- Les cinq branches non finies ne sont pas pliées.

## 6. Commit de tête
Voir `git log -1 origin/dev-lot25` (ce fichier est poussé après chaque étape ; dernière tête de code vérifiée : 0d17b484c0).
