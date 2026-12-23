# Banc de test cloud — lot 73

État au 22/12/2026, 23 h 59 UTC. Tête testée : `e88a097a` = `lot69/base-73b` (`e5151fc3`) + `lot69/ci73-serveur` fusionnée.

## État des tâches

| Tâche | État |
|---|---|
| T1 — tests Django | Environnement monté sans Docker (PostgreSQL 16 + pgvector, Redis, MinIO). La base rejoue ses 2 423 migrations : 1 196 faites à 00 h 45. AUCUN test Django exécuté avec base à cette heure. |
| T2 — vitest | FINI, tout vert sur machine propre (détail ci-dessous). Une lane cherche sous charge CPU la cause des rouges du portable. |
| T3 — note « relancer la simulation » | Poussée : `lot69/cloud-note-relance` @ `72b0f1e5d0`. Tests avec base NON rejoués (attendent T1). |
| T4 — gardes hôte | Voir ci-dessous. |

## T2 — vitest (tête `e88a097a`, 2 workers)

- `frontend` : `npx vitest run --maxWorkers=2` → 1 150 fichiers, 14 391 tests, 0 rouge, 0 sauté, 2 281 s.
- `apps/web` : même commande (après `npm run check` et `npm run build`, verts) → 366 fichiers, 11 313 tests, 0 rouge, 288 s.
- `node --test e2eHooks.test.mjs themeAtelier.test.mjs` → 128 / 128.
- Cas du portable, tous verts en suite complète puis 3 fois seuls (0 rouge sur 3) : `ToitureDesign.test.jsx` ACAL1661 (« ouverture puis onglets », « course comprise ») et ACAL945 (« délai dépassé », 6,8 s en suite complète) ; `EtapeSchema` ACAL2077 ; `cablageHooks2.test.ts` ACAL1641 ; dossier `apps/web/src/scripts/roofPro11` entier (62 fichiers, 2 438 tests).
- `villeStatut is not a function` (LeadWorkspaceCreate) : absent du journal ; aucune section « Unhandled Errors ». À noter : la config vitest du frontend porte `dangerouslyIgnoreUnhandledErrors: true`. Le journal contient d'autres `TypeError … is not a function` venant de doublures partielles (`getLeadPhotoToit`, `getRelanceEtapesLead`), sans test rouge.
- Conclusion provisoire : les rouges du portable ne se reproduisent pas sans charge. Vrai défaut ou test fragile : pas encore tranché, lane en cours sous charge.

## T3 — une seule vérité pour « relancer la simulation »

Branche `lot69/cloud-note-relance` @ `72b0f1e5d0` (un commit, 2 fichiers : `services/etapes/autoconsommation.py`, `tests/test_conso_couv_auto.py`).

- Cause : `relire_les_taux_a_la_conception` écrivait la note sur le seul NUMÉRO de version de la conception ; l'écran juge la fraîcheur sur l'EMPREINTE de la consommation (`motif_conso_de_la_conception_changee`). Conception recalculée avec la même consommation → écran « Prêt », rapport « relancer ».
- Règle : la note perd son injonction et ne s'écrit plus que pour un bloc rangé sans empreinte (non comparable). Consommation réellement changée → la simulation est périmée, l'écran le dit déjà.
- Ajout à relire par l'orchestrateur : une VARIANTE (sans lead à elle) est maintenant comparée avec le lead de son calepinage, donc périmée comme lui. Non vérifié : qu'une variante périmée est bien relancée seule (le motif dit « la simulation est refaite »).
- Exécuté : 3 modules sans base, 133 tests verts ; les 2 tests visés rouges sur l'ancien produit. NON exécuté : les 26 modules liés qui demandent la base.

## T4 — gardes hôte (sur `e88a097a`)

Verts : `check_test_placement --base origin/main`, `check_tests_source_regex`, `check_frontend_errors`, `check_api_shapes`, `check_resultat_ecrivain_unique`, `check_ownership`, `check_taches_cablage`, `check_ancres_taches`.

Rouges (les deux sont traités par une lane du portable, non corrigés ici) :

- `check_forme_code --base origin/main` : `frontend/src/pages/ventes/ToitureDesign.jsx`, 2 007 lignes, +30 lignes logiques nettes (budget 0).
- `check_services_appeles` : `backend/django_core/apps/calepinage/services/garde_rendu.py:139` `empreinte_du_rendu` sans appelant hors test (commit `d316c30d`).

`eslint` du frontend (`npm run lint`) : vert.

Pas encore exécutés : `flake8`, `lint-imports`.
