# Lot 27 — tests manquants du second tour de verdicts (tests seulement)

Source : `cloud/lot26-verdicts-2`, `docs/audits/l5-calepinage/lot26/verdicts-2.md`, lignes « TEST À ÉCRIRE ». Branche : `claude/laughing-bell-2c79d3` (pas de branche nouvelle), partie de `origin/dev-lot26` à 7b05115999. Un commit et un push par tâche. Aucun code produit, golden, `contract_samples`, liste d'exceptions ni plan modifié ; aucune coche ; aucune PR.

## État

- 15 lignes « TEST À ÉCRIRE » lues (fichier relu après le premier paquet : ACAL820, 835, 847, 851 s'y sont ajoutées). 14 tests écrits, chacun vu rouge sous un mutant exécuté puis annulé, fichier entier vert avant le commit.
- 1 non écrit : **ACAL835**. La clause (« consommation absente : le motif de l'omission est repris ») et le mutant qui survit (`raise refus(bloc.get('motif_absence') or …)` remplacé par `raise refus(None or …)`) vivent dans `cible_couverture.py::lire_socle`, réservé à la session `cloud/lot27-defauts`.
- Aucun défaut révélé par ces tests : aucun test honnête n'est resté rouge sur le code actuel.

## Tests écrits

| tâche | commit | module |
|---|---|---|
| ACAL967 | 9e42baa2f5 | `frontend/src/features/calepinage/atelier/DiffVersions.test.jsx` |
| ACAL1508 | a24a41aea9 | `backend/django_core/apps/calepinage/tests/test_calx235_sld_dxf.py` |
| ACAL1439 | af7ea319ac | `frontend/src/features/calepinage/BoutonDevis.test.jsx` |
| ACAL437 | 1c18f6bcf7 | `frontend/src/features/calepinage/atelier/Rail.test.jsx` |
| ACAL1298 | 2f7b96d783 | `frontend/src/features/calepinage/ComparerModules.test.jsx` |
| ACAL1300 | cd876148ca | `frontend/src/features/calepinage/atelier/Rail.test.jsx` |
| ACAL546 | d39c75f3b3 | `apps/web/src/scripts/roofPro11/matrix.test.ts` |
| ACAL551 | 37605e650b | `apps/web/src/scripts/roofPro11/layoutEditor.test.ts` |
| ACAL1407 | 443339a286 | `apps/web/src/scripts/roofPro11/shadingUi.test.ts` |
| ACAL1501 | 5a3f40557e | `apps/web/tests/userJourneyPro11.suite.test.ts` |
| ACAL1523 | 7b824ee770 | `apps/web/src/scripts/roofPro11/optimizer.test.ts` |
| ACAL820 | 2cf5aca880 | `frontend/src/features/calepinage/pompage/PompagePanel.test.jsx` |
| ACAL847 | 3ffb889b8f | `frontend/src/features/calepinage/atelier/EcartMesures.test.jsx` |
| ACAL851 | e4b55c36c2 | `apps/web/src/scripts/roofPro11/panStats.test.ts` |

## Vérifié sur la branche repliée

- Site public : 6 fichiers, 410 tests verts (avec un `node_modules` réel ; sous un `node_modules` lié, vite refuse l'import `?url` et il faut une config à `server.fs.strict=false`).
- Frontend : 6 fichiers, 300 tests verts, eslint propre. Django : `test_calx235_sld_dxf` 29 verts.
- `scripts/check_duplicats_litteraux.py` et `scripts/check_tests_source_regex.py` : code de sortie 0.
- Non vérifié : la CI (aucune PR), eslint sur `apps/web` (pas de configuration exploitable), les suites entières, tout écran en direct.

## Écarts avec le verdict, à savoir

- ACAL1407 : la clause n'est pas atteignable dans `userJourneyPro11.suite.test.ts` (le boot du site n'a aucun module posé, l'accès solaire y est nul) ; le test est dans `shadingUi.test.ts`, au montage réel de l'outil d'ombrage. Le mutant cité par le verdict était déjà tué ; le mutant exécuté est un autre (`activeShadeEntries()` vidé).
- ACAL1439 : le refus servi joué est un 409 simple et non l'exemple « périmé », qui ouvre un autre flux que l'encadré de conflit.
- ACAL1508 : le mutant exécuté renomme le titre du coffret au lieu de retirer le bloc ; la même assertion tombe.
- ACAL1298 : `EtapePanneaux.test.jsx` dépasse 2 000 lignes ; le test est dans le module voisin `ComparerModules.test.jsx`.

## Détail par tâche

Gardes (racine du worktree) : check_duplicats_litteraux.py -> "OK : 130 bloc(s) duplique(s), tous dans la base de dette" ; check_tests_source_regex.py -> OK. eslint : non exécuté avec succès (erreur de configuration de l'outil, voir l'en-tête de sortie), NON VÉRIFIÉ.
Vitest : ACAL1407/ACAL1501 lancés avec une config temporaire hors dépôt (scratchpad/vc-p.mjs, server.fs.strict=false) à cause de « Denied ID ... maplibre-gl.css?url » ; les autres avec la config du dépôt.

## ACAL546 — d39c75f3b3 — écrit
matrix.test.ts::ACAL546 — les puces d'objectif sont rangées au-dessus du tableau. Mutant matrix.ts:158 insertBefore(host, firstChild) -> appendChild(host) : rouge « expected '' to be 'rp9-cible' », 1 failed | 31 passed. Vert : 32/32.
## ACAL551 — 37605e650b — écrit
layoutEditor.test.ts::ACAL551 — revenir sur une position valide en plein glissé efface la silhouette AVANT le relâchement. Mutant layoutEditor.ts:2440 peindreSilhouette(map, null) -> void 0 : rouge « expected [[dur],[]] to have a length of 3 but got 2 ». Vert 80/80. (Une première version sans l'assertion de longueur survivait au mutant : corrigée avant commit.)
## ACAL1407 — 443339a286 — écrit, mais dans shadingUi.test.ts (pas la suite)
Dans la suite userJourneyPro11 la clause n'est pas atteignable : le boot site n'a aucun module posé (layoutPlan nul), `shadingUi.solarAccess()` rend null (« Accès solaire : non calculé »), l'Api n'expose pas solarAccess ; même après « Créer le toit » + clic de ligne. Test ajouté au montage réel createShadingUi : shadingUi.test.ts::ACAL1407 — ombre de 30 m... poteau 8 m (assertions accès solaire >= 0,95, égal au poteau seul, > accès sous l'ombre, écart avec la perte dite < 0,02). Mutant shadingUi.ts:1265 activeShadeEntries() -> [] : rouge (1 failed). Le mutant du verdict (l.1073 facteur 0,28) était déjà tué par l'assertion existante 1-facteur < 0,05 ; il n'agit pas sur l'accès. Vert 123/123.
## ACAL1501 — 5a3f40557e — écrit
userJourneyPro11.suite.test.ts::ACAL1501 — assertions ajoutées au test existant : avant le rendement valeur différente et data-source-prod contient « table par latitude », après contient « PVGIS ». Mutant optimizer.ts:922 libellé table par latitude -> libellé PVGIS : rouge « expected '(production PVGIS au GPS exact)' to contain 'table par latitude' ». Vert 7/7.
## ACAL1523 — 7b824ee770 — écrit
optimizer.test.ts::ACAL1523 — la pose dessinée par l'outil porte des paires de rangs écartées de 0,03 m (poser() renvoie désormais aussi rangs et tiltDeg). Mutant estimatorBrainV2Blocs.ts pasV = profondeur + jeu -> profondeur : rouge « expected 1.3e-8 to be close to 0.03 ». Vert 147/147.

- ACAL437 (1c18f6bcf7): Rail.test.jsx::ACAL437 — le contenu réel remplace le squelette… : ajout d'un `act` + setTimeout(0) avant la lecture URL/onglet. Mutant Rail.jsx (MutUrl après <Composant>, useEffect setParametres({onglet:'documents'})) -> rouge « expected '?onglet=documents' to be '?onglet=production' ». Fichier entier 110/110 vert.
- ACAL1298 (2f7b96d783): ComparerModules.test.jsx::ACAL1298 — avec 2 panneaux à l’ombre, l’alerte suit « Sens de pose »… (EtapePanneaux.test.jsx fait 2067 lignes : test dans le module voisin, helper monterPoseEnregistree étendu par `ombre`). Mutant EtapePanneaux.jsx l.799 AlerteOmbre remontée en tête de cal-pan -> rouge « l’alerte d’ombre précède « Sens de pose » ». Fichier 15/15 vert.
- ACAL1300 (commit suivant, voir git log): Rail.test.jsx::ACAL1300 — lit cal-etape-electrique-ecran, cal-elec-onduleur, cal-elec-schema-voir dans cal-panneau-etape. Mutant parcoursGuide.js l.155 P_EtapeElectrique -> P_FichesIncompletes -> rouge « Unable to find … cal-etape-electrique-ecran ». Fichier 110/110 vert.
Gardes: check_duplicats_litteraux OK, check_tests_source_regex OK, eslint propre. Mutants restaurés par git checkout.

## ACAL967
frontend/src/features/calepinage/atelier/DiffVersions.test.jsx::ACAL967 — les deux cellules Avant et Après portent chacune leur empreinte entière en infobulle. Mutant DiffVersions.jsx l.178 (title avant -> undefined) puis l.181 (apres): rouge "expected [ Array(1) ] to have a length of 2 but got 1" (les deux), checkout fait. Vert 8/8, eslint ok.

## ACAL1508
backend/django_core/apps/calepinage/tests/test_calx235_sld_dxf.py::ExportDxfTest::test_acal1508_le_texte_du_dxf_porte_l_onduleur_et_les_coffrets. Mutant core/electrique/schema.py l.275 "Coffret DC" -> "Boite": rouge "AssertionError: 'Coffret DC' not found in ...". Vert 29 tests OK (module entier), flake8 propre. SHA a24a41aea9. Capture 1440x900 non faite (écran).

## ACAL1439
frontend/src/features/calepinage/BoutonDevis.test.jsx::ACAL1439 (jumeau) — resynchronisation refusée par une réponse SERVIE... Mutant delaiReseau.js l.106 retrait de err.response: rouge "expected 4 to be 3". Vert 113/113, eslint ok. Refus servi = 409 detail simple (pas PERIME, dont le flux relit l'aperçu). SHA: af7ea319ac

## ACAL820 — écrit, 2cf5aca880
frontend/src/features/calepinage/pompage/PompagePanel.test.jsx::ACAL820 … > vmp_sous_bus (exemple du contrat) : ligne cal-pompage-appoint trouvée DANS cal-pompage-groupe-champ_solaire (within, toBe(ligne)).
Mutant : PompagePanel.jsx l.652, VerdictAppoint sorti du fieldset (avant PompesParVariateur) -> rouge "Unable to find an element by: [data-testid="cal-pompage-appoint"]" (1 failed | 47 passed). checkout fait. Vert : PompagePanel + EcartMesures 54/54 ; eslint OK.

## ACAL847 — écrit, 3ffb889b8f
frontend/src/features/calepinage/atelier/EcartMesures.test.jsx : beforeEach mockImplementation(code === 'calepinage_approuver'), cas « sans le droit » : code !== 'calepinage_approuver'.
Mutant : EcartMesures.jsx l.25 'calepinage_approuver' -> 'calepinage_voir' -> rouge (6 failed, ex. "Unable to find acal847-champ-1"). checkout fait. Vert 6/6 (inclus dans 54/54) ; eslint OK.

## ACAL851 — écrit, e4b55c36c2
apps/web/src/scripts/roofPro11/panStats.test.ts::ACAL851 — un pan avec module (8 × 0,71) et un pan sans module (6 × 0,72 du solveur) : Total kWc = 10 (totalDe généralisé : area-3 sans module, cible kwc-total).
Mutant : zones.ts l.597 `: r?.kwc ?? 0` -> `: 0` -> rouge "expected '5,68 kWc' to be '10 kWc'" (1 failed | 20 passed). checkout fait. Vert 21/21.
Réserve : eslint lancé dans apps/web = erreur de config eslint (non lié, pas de config là) ; non vérifié.

## ACAL835 — NON ÉCRIT : fichier réservé à une autre session
Clause : « consommation absente : refus nommé, motif de l'omission repris » ; mutant : cible_couverture.py::lire_socle `raise refus(bloc.get('motif_absence') or bloc.get('motif') or …)` -> `raise refus(None or …)` survit. Le test visé (test_conso_couv_auto.py::…test_le_socle_stocke_est_lu_ou_refuse_en_nommant_le_champ) exige de muter cible_couverture.py : interdit.

Gardes (racine du worktree) : check_duplicats_litteraux OK (130 blocs, tous en base de dette) ; check_tests_source_regex OK.

