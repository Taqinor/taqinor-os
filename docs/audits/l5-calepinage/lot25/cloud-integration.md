# Lot 25 — session cloud d'intégration (15/12/2026)

État : EN COURS — mis à jour après chaque étape. Branche : `dev-lot25` (base `origin/lot24/ci-serveur` 287b75c5c6,
qui contient `dev-lot24` ; la PR 1662 n'était pas fusionnée au départ).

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
| + | cloud/integration-serveur (correction, voir § 4) | 2778bf2db0 | non |

Branches contenues vérifiées par `git merge-base --is-ancestor` : resultats-lisibles, bouton-resynchro,
lot24/simulation-resynchro, electrique-lisible, outil-toit-4, lot24/ombre-toit, listes-a-blanc.

Annulation de `6876e0cf2` : vérifiée après CHAQUE pli (le correctif de l'annulation `48262eb9c4` se retire
proprement de l'arbre, `git apply -R --check`) — elle tient, y compris après `points-a-completer` et `rapport-formats`
(qui porte la seconde annulation `da8a44ee4`).

PAS pliées (pas finies) : `lot25/une-version-de-pose`, `lot25/forme-toit` (présentes sur origin) ;
`lot25/groupe-a3`, `lot25/resultats-ecran`, `lot25/entete-devis` (absentes d'origin au moment du relevé).

## 3. Gardes (`scripts/ci_guards.py stage-names`, 196 gardes)
189 vertes. Rouges, comparés à la base `lot24/ci-serveur` rejouée dans un arbre à part :

### Rouges apportés par le lot 25
1. `check_tests_source_regex.py` (et son test `test_main_sur_le_vrai_depot_est_vert`) :
   `frontend/src/features/calepinage/electrique/barreActionsBureau.test.mjs` (commit 050e95c983) lit un CSS et
   l'asserte par motif. En correction (lane écrans).
2. `check_duplicats_litteraux.py` : bloc `168ce4f856c0`, 6 lignes de balises fermantes identiques entre
   `apps/web/src/pages/proposition/[...token].astro` et `BandeauProvenanceProduction.jsx` (commit 52194ca223).
   En correction (lane écrans).
3. `codemap_fingerprint.py --check` : empreinte de structure à rafraîchir (attendu après les plis ; à faire en dernier).
4. `check_forme_code.py --base origin/main` — fonction neuve `lire_pans` de 68 lignes : CORRIGÉ (491ca2927d,
   découpe sans changement de comportement ; la garde ne la cite plus).
5. `check_forme_code.py` — fichiers de 2 000 lignes et plus que le lot 25 fait grossir. NON corrigé ici : la garde
   demande « lignes nettes attendues ≤ N » sur une tâche COCHÉE qui cite le chemin exact, et cette session ne coche rien.
   À justifier par l'orchestrateur (lignes logiques nettes mesurées contre `origin/main`, lot 24 + lot 25) :
   | Fichier | Total | dont lot 24 | Commits du lot 25 |
   |---|---|---|---|
   | apps/web/src/scripts/roofPro11/layoutEditor.ts | +56 (budget ACAL1330 : 27) | +30 | 9cf0d90159 (ACAL1528), 4dd9d196c6 (D5) |
   | apps/web/src/scripts/roofPro11/optimizer.test.ts | +186 | +53 | 9c7360e9d9, 062427952f |
   | apps/web/src/scripts/roofPro11/optimizer.ts | +19 | +3 | 9c7360e9d9, 062427952f |
   | apps/web/src/scripts/roofPro11/scene3d.ts | +64 | +51 | 6d3dda43f5 (ACAL2042) |
   | apps/web/src/scripts/roofPro11/zones.test.ts | +140 | +96 | 6c747dbc45 (P2) |
   | backend/django_core/apps/calepinage/views/calepinages.py | +1 (passe à 2 012 lignes) | 0 | 601c778de2 (ACAL2056) |
   | frontend/.../etapes/EtapeResultats.test.jsx | +86 | +71 | c61c016fa2 |
   | frontend/.../production/PanneauProduction.test.jsx | +67 | +51 | 593634132a, b33cc765d5 (ACAL1617) |
6. `check_test_placement.py --base origin/main` — 8 fichiers de test neufs du lot 25 :
   - `apps/ventes/tests/test_acal_dryrun_inclinaison_20.py` (ACAL2061), `test_acal_dryrun_niveau_15_seul.py`
     (ACAL2065), `test_acal_dryrun_pdf_lot10.py` (ACAL2059) : commandes NEUVES ; aucun module existant ne teste de
     commande voisine (preuve de la lane : sur `origin/main`, seuls `test_acal_orientation_pose.py`,
     `test_acal_pans_du_document.py`, `test_acal102_backfill.py` appellent une commande à blanc, chacun avec sa
     propre fonction). RESTE ROUGE : il faut « Nouveau fichier car : » avec le chemin sur ces trois tâches (orchestrateur).
   - `clavierEcran.test.ts`, `refleterTypeDeToit.test.ts`, `EtapeElectrique.carteOnduleur.test.jsx`,
     `barreActionsBureau.test.mjs`, `CartePostesPertes.test.jsx` : en cours (lane écrans).

### Rouges déjà présents sur la base `lot24/ci-serveur` (cités, non corrigés ici)
- `check_forme_code.py` : 9 constats de fichiers de 2 000 lignes et plus (colonne « dont lot 24 » ci-dessus, plus
  `test_calx5_simulation.py` +100 et `EtapePanneaux.test.jsx` +150, que le lot 25 ne touche pas).
- `check_test_placement.py` : `usePlanALEntreeDEtape.test.jsx`, `FicheDevisParId.test.jsx`.

### Rouges de machine
- `test_nightly_qa_scripts` (pwsh absent). `check_forme_code` / `check_test_placement` étaient rouges « clone
  superficiel » au premier passage : corrigé par `git fetch --unshallow`, rejoués ensuite.

## 4. Tests
- Django (`apps.calepinage apps.ventes core apps.parametres`, 24 852 tests, mêmes options que la CI) : EN COURS
  (construction de la base).
- vitest `frontend` (tout) : EN COURS. vitest `apps/web` : PAS ENCORE LANCÉ.
- `scripts/ci_guards.py backend-lint-fast` : EN COURS.
- eslint sur les fichiers changés, `vite build` : PAS ENCORE JOUÉS.

## 5. Non vérifié à ce stade
Tout le § 4 ; les specs Playwright (`frontend/e2e`) ne sont pas jouées (pas de pile complète ici) ; rien n'a été
regardé à l'écran.
