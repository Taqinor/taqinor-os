PRÊT À JUGER 32b6d6d292 — `origin/main` `f0d34ca399` fusionné ; deux rouges restent, tous deux présents sur `origin/main` seul ou dus à cette machine (détail sous « Contrôles »).

# Cloud 6 — rapport de tour (25/12, après fusion des lots 82 et 83)

Branche `lot69/cloud6b-suite`, tête du code `32b6d6d292` (ce rapport est le seul commit au-dessus). Pas de PR, pas de fusion vers main, pas de déploiement, aucun accès production, rien de coché.

## 1. Fusion de `origin/main`

- `731d7681b7` : fusion de `f0d34ca399`, 21 fichiers en conflit résolus en gardant les deux côtés. Pris de main quand l'intention était la même : bouton terrain d'`EtapeToit.jsx`. `BandeauxAtelier.jsx` garde la position du bandeau « Lecture seule » de la branche et le `data-alerte-nom` de main (la prop `raisonLectureSeule` de main et ses textes de repli ne sont pas repris).
- Réparations dues à la fusion : `07b32d9c78` (montage de deux tests ACAL935 : main désactive « Générer le devis » sans panneau posé), `a636aae27a` (`BoutonDevis.jsx` : une attente de relecture du devis survivait à la fermeture de l'atelier ; test `ToitureDesign.calepinage` ACAL1437 rouge puis vert, fichiers de l'autre session non touchés), `32b6d6d292` (import en double dans un test de l'outil de toiture).
- Rendu : la branche ne modifie ni `apps/calepinage/documents/**`, ni `services/documents/**`, ni `services/rapport/**`, ni `empreinte_livrable.py`, ni `apps/ventes/quote_engine/**` (`git diff --stat origin/main HEAD` sur ces chemins : vide). `VERSION_RENDU` reste 8, aucun golden régénéré.

## 2. Contrôles (sortie = résumé du script, un seul passage chacun)

Sur `32b6d6d292`, arbre propre :

| Commande | Code | Sortie |
|---|---|---|
| `python scripts/check_forme_code.py --base origin/main` | 0 | |
| `python scripts/check_test_placement.py --base origin/main` | 0 | |
| `python scripts/check_tests_source_regex.py` | 0 | |
| `python scripts/check_api_shapes.py` | 0 | |
| `python scripts/codemap_fingerprint.py --check` | 0 | |
| `npx eslint` des fichiers du front modifiés contre main | 0 | |
| `node --test "src/**/*.test.mjs"` (bloc de frontend-static) | 0 | |
| `npx vitest run` (front entier, `ToitureDesign.golden.test.jsx` compris) | 0 | `Test Files 1167 passed (1167)` · `Tests 16534 passed (16534)` |

Sur `07b32d9c78` (deux commits plus tôt ; depuis, seuls `BoutonDevis.jsx`, `AtelierPanneaux.test.jsx` et un test d'`apps/web` ont changé, aucun fichier Python) :

| Commande | Code | Sortie |
|---|---|---|
| `python scripts/ci_guards.py backend-lint-fast` | 0 | |
| `python scripts/ci_guards.py stage-names` | 1 | un seul `ECHEC` : « Test des garde-fous des scripts de QA de nuit (QAH11) » — `pwsh introuvable` |
| `python scripts/check_openapi_schema.py` | 0 | |
| Django, 14 modules touchés (parité des prix complète, `test_acal_empreinte_livrable` = garde du rendu) | 1 | `Ran 666 tests` · `FAILED (failures=9)` |
| outil de toiture, `npx vitest run src/scripts/roofPro11 src/lib/roofConfig.test.ts` (copie hors dépôt) | 1 | 56 échecs, mêmes noms que main seul |

### Les « trois rouges qui ne viennent pas de cette branche », après fusion

1. **Schéma OpenAPI** : n'existe plus (code 0 sur la branche et sur `origin/main` seul).
2. **`test_pvcompat_verdicts…test_mettre_a_jour_le_brouillon_relit_la_pose_du_calepinage`** : n'existe plus (vert).
3. **`test_split_devis_public.DeplacementsTests.test_regions_deplacees_fideles`, 9 régions** : EXISTE sur `origin/main` seul. Commande, dans un arbre détaché sur `f0d34ca399` : `python manage.py test apps.ventes.tests.test_split_devis_public apps.ventes.tests.test_pvcompat_verdicts --keepdb --exclude-tag=pdf` → `Ran 81 tests` · `FAILED (failures=9)`, les 9 sur ce test. Non corrigé (pas de cette branche).
4. **QAH11 `pwsh introuvable`** : PowerShell absent de cette machine ; non rejoué sur main seul.
5. **Outil de toiture, 56 échecs** : mêmes comptes par fichier sur main seul (`alignementRangees` 5, `cablageHooks2` 1, `edgesUi` 11, `entreeMoteur` 17, `obstaclesUi` 22 ; `allerRetourDocument` ne se charge pas : `ajv/dist/2020` introuvable ; « Denied ID …maplibre-gl.css ») — environnement de ma copie, pas le code.

## 3. Découpage proposé (148 commits hors fusions, 178 fichiers contre main)

Mesuré par les fichiers touchés (`git log --grep` par préfixe de commit).

- **Paquet A — prix de la carte d'offre** : commits « PRIX-CARTE — » (21). Fichiers : `apps/ventes/domain/**` (6), `apps/ventes/offres_tailles.py`, `selectors_deploiement.py`, `views/**` (1), `contract_samples/**` (1), 3 fichiers de test, `frontend/src/pages/ventes/DevisOffresTailles.jsx` + test. AUCUN fichier commun avec le reste : indépendant.
- **Paquet B — un seul chiffre, fermeture, variantes** : commits « UN-CHIFFRE-* », « FERMETURE », « VAR-* », « TOIT-PLAT », « TEL-390 », « FUSION-* », « ci » (≈ 100). Fichiers : `frontend/src/features/calepinage/{atelier,production,dossiers}/**`, `BoutonDevis.jsx`, `apps/web/src/**` (13), `.github/workflows/ci.yml`, `docs/CODEMAP.md`.
- **Paquet C — étape Électrique et parcours** : commits « ELEC-* », « PRET-RATIO », « ACAL700 », « ACAL935 » (≈ 25). Fichiers : `frontend/src/features/calepinage/{electrique,plan,commun}/**`, `pages/stock/**`, `apps/calepinage/services/{pret_a_envoyer,tensions_chaines,controle_chaine,parcours_guide}.py` + tests et exemples de contrat.
- **B et C partagent 15 fichiers** (`BoutonDevis.jsx`, `atelier/Rail.jsx`, `electrique/{AvisSaisies,DecisionsElectriques,MaterielElectrique,VerdictElectrique}.jsx`, `plan/AffectationChaines.jsx`, `production/ResultatIncomplet.jsx` et leurs tests) : ordre A, puis B, puis C. Non prouvé : je n'ai appliqué aucun paquet seul.

## 4. Tâches faites (identifiant + sha)

- ACAL700 : `210b4bb443`, `954eaa19ba`, `7f70d16126`, `a34e768e52`.
- ACAL935 : `d331604a11`, `dbcffaec07`, `57eab05169`, `ccb424ec00`, `07b32d9c78`.
- Étape Électrique, blocs gardés : `ea86c82434`, `1d78dd2d15`, `77326e2ece`, `8735a6f148`, `98f14bdf9d`. Ratio : `553528a52b`, `6cf1873bec`.
- Revue du lot 80 : `d8b9a0723e`, `33f475f472`, `c84310df33`, `8fbdba54a9`, `7708b0af54`, `064d16fba1`, `6d792cafb3`, `d8844861d4`.
- Prix : câbles par villa `90d5bf3bd5` ; batterie verrouillée `dc3417438c`, `2c78954037` ; gardes `7a738d1217`, `b9f93562dc`.
- ACAL2160, ACAL2164, ACAL2166 : laissés aux autres sessions (reverts `96f861c3b6`, `b5c3a5cd90`).

## 5. Réserves

- Rien de ce tour ni de la fusion n'a été vu dans un navigateur.
- Non rejugés par un tiers : `90d5bf3bd5`, `2c78954037` (prix), `6d792cafb3`, `98f14bdf9d`, `d8844861d4` (écrans), la résolution des 21 conflits.
- `a636aae27a` : la course corrigée existe aussi dans le code de main ; le changement de la branche qui la révèle n'est pas identifié.
- ACAL2173 : contesté comme défaut de la spec (lu, pas exécuté).
- `ci_guards` et Django n'ont pas été rejoués sur la tête finale (deux commits sans fichier Python depuis).

## 6. À décider (fondateur)

1. Villas 12+12 : 24 → 22 → 24 ne rend pas le total de départ (panneaux en 10+14 ; un test existant fige cette répartition).
2. Un devis à villas déjà réglé affichera le prix corrigé des câbles à la prochaine lecture, même envoyé (déduit du code).
3. « Recalculer » sur un devis envoyé change aussitôt la carte vue par le client ; l'écran ne le dit pas au vendeur, rien n'est tracé.
4. Batterie verrouillée : refus en nommant la ligne, carte sans prix ; la taille réglée reste enregistrée après le refus.
5. `tension_froid`, `tension_chaud`, `courant_entree`, `orientation_mppt` servent encore l'onglet « schema » (test ACAL1506).
6. Au-delà de 12 chaînes, les couleurs se répètent.
