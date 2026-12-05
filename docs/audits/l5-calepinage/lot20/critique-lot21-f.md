# Critique lot 21 — f (branches `resultats-grille-2`, `ecrans-relecteurs-3` ; trace preuves-R37 / ACAL593)

Critique indépendante, lecture seule. Sans montant ni nom de client. Non committé.
Branches lues : `origin/lot21/resultats-grille-2` = 4c6c630d0, `origin/lot21/ecrans-relecteurs-3` = 4574da09b.
Tests backend joués sur un extrait `git archive` de 4574da09b, venv `.venv_test`, `PYTHONTZPATH=""`, classes sans base seulement. Vitest NON joué (pas de node_modules dans les arbres jetables).

## A. `resultats-grille-2` (A-1 à A-4 de critique-lot21-c + « moins de 0,1 % »)

| point | verdict | preuve |
|---|---|---|
| A-1 ligne « Devis lié » quand la conception est incomplète | ok (reste OPTIONNEL) | `frontend/src/features/calepinage/EtapeResultats.jsx::DevisSansEcart` : la garde `!lie` retirée ; la ligne s'affiche avec le motif serveur, rien si motif vide. `services/ecart_devis.py::_ecart_devis_et_motif` rend `''` sans `devis_id` ou quand l'écart est servi : pas de fausse ligne sans devis lié. Test réécrit (« conception incomplète ⇒ Devis lié : motif ») et cas motif vide gardé en `it` séparé : pas d'affaiblissement. |
| A-2 note D-ACAL-187 rétrécie par 202 (tuile PVGIS) | ok | note ajoutée à la décision et à la mémoire. |
| A-3 journal du plan ACAL1297 / ACAL1302 | ok | deux lignes datées « Aucune case cochée » ; aucune tâche réécrite, aucune case cochée. |
| A-4 `e2e/calepinage-maquettes.libelles.json` | ok (non joué) | « Écart avec PVGIS » passé de `attendus` à `acceptes_absents` avec raison. |
| « moins de 0,1 % » | ok | `pct > 0 && pct < 0.05` ⇒ « moins de 0,1 % », 0 reste « 0,0 % » ; test ajouté. |

OPTIONNEL A :
- `EtapeResultats.jsx::DevisSansEcart` : la ligne lit « Devis lié : Écart au devis non calculé : … » (préfixe redondant), et ne NOMME pas le devis (D-ACAL-203 « une ligne le nomme ») : sans conception, `production_devis` (`services/electrique.py:1959`, `presentation_compacte.py:154`) et `ecart_devis` peuvent être absents, donc aucune référence n'est servie. Correction possible côté serveur : servir la référence du devis lié dans le motif ou un champ dédié.
- La ligne s'affiche aussi quand `total_modules === 0`.

## B. `ecrans-relecteurs-3` (6 commits)

### BLOQUANT B-1 — régression : test du contrat de fixation rouge
- Commit f7212964d ajoute une ligne « Vis de rangée » (`quantite` 6, règle « rangées en portrait × 3 », manquant « Rangée(s) mixte(s)… ») dans `backend/django_core/apps/calepinage/contract_samples/calepinage_fixation_bom.json` (`exemple.lignes`).
- `apps/calepinage/tests/test_calx359_bom_fixation.py::LignesDeFixationTest::test_rejoue_exactement_l_exemple_committe` rejoue `_lignes_de_fixation(composants_du_contrat(), grandeurs(), …)` et exige l'égalité avec `CONTRAT['exemple']['lignes']` ; `composants_du_contrat` n'a que 5 composants, aucune grandeur de rangée mixte.
- Sortie : `FAIL: test_rejoue_exactement_l_exemple_committe … AssertionError: Lists differ … Second list contains 1 additional elements.` / `Ran 7 tests … FAILED (failures=1)` ; sur le lot de 12 libellés : `Ran 79 tests … FAILED (failures=1)`.
- L'exemple montre une ligne que le service ne produit pas sur les données du contrat : le contrat ment et la CI est rouge.
- Correction : `test_calx359_bom_fixation.py::composants_du_contrat` + `grandeurs` (ajouter le composant vis de rangée et une grandeur de rangée mixte pour que la ligne soit rejouée), OU sortir la ligne de `exemple.lignes` vers une clé non rejouée dans `calepinage_fixation_bom.json`. Le relâchement de `test_calx335_contrat_fixation_bom` (exactement une ligne approchée) reste alors valable.

### Points durs demandés
| point | verdict | preuve |
|---|---|---|
| heure du test pompage sous tzdata épinglée | ok | `test_calx297_rapport_etude.PompageTest` vert ; heure attendue dérivée par `astimezone(TZ_METIER)` (même expression que `_instant_lisible`) ; venv tzdata 2026.4, `requirements.txt` 2026.6 : `2026-11-21 10:15:00+00:00` ⇒ 10:15 ; le décalage est gardé par `apps/crm/tests_cad30_tzdata_ramadan.py`. |
| avertissements omis pour clé technique | ok (aucune réserve importante cachée) | `services/rapport/pompage.py::_avertissement_lisible` / `_RESERVES` / `_CLE_TECHNIQUE` : 5 marqueurs traduits ; les autres phrases (volume nul, PVGIS indisponible, motifs de production, alertes de `views/pompage.py`) passent telles quelles. Seuls omis : textes à snake_case/formule sans marqueur (repli `str(alerte)` d'un dict ; nom de produit à `_` dans « pas de prix renseigné », cas limite). |
| refus 400 de `valeurs_attendues` | ok | `views/commissioning.py::valeurs_attendues` : 400 seulement si UN des deux paramètres est donné ; seul appelant `frontend/src/api/installationsApi.js::valeursAttendues` (via `ReprendreValeursAttendues.jsx`) n'envoie aucun paramètre ⇒ 200 inchangé ; aucun appelant mobile. Test `ValeursAttenduesRecetteTest` (base) NON joué. |
| anciens littéraux de `core/pompage/champ.py` | ok (jumeau périmé OPTIONNEL) | aucun lecteur ne compare par égalité ; anciens textes restés dans `apps/ventes/contract_samples/etude_pompage_preview.json` l.608 et l.779, contrat comparé par jeux de clés seulement (`test_agr121`). |
| aucun prix dans le PDF | ok | grep prix/cout/marge/montant dans `rapport/pompage.py` : seul « Aucun montant » (docstring). |
| tests affaiblis | ok | `test_agr115` : `assertEqual` ⇒ `startswith` + `assertIn` des champs nommés (équivalent) ; `assertNotIn('1 607,2')` déplacé dans un nouveau test sur données équivalentes ; `test_calx335` relâché de façon bornée (exactement une ligne approchée). |

Verts (même extrait, `PYTHONTZPATH=""`) : `test_calx297_rapport_etude.PompageTest`, `test_calx335_contrat_fixation_bom`, `test_calx359_bom_fixation.TablesPoteauxPiedsTest`, `core.tests.test_agr115_champ_chaines` : `Ran 65 tests … OK`.

### À CORRIGER B-2 (léger)
- `services/rapport/pompage.py::_RESERVES` : en `en`, seules 5 réserves sont traduites ; les autres (volume nul, PVGIS indisponible, motifs de production, alertes d'écran) s'impriment en français dans un PDF anglais. Correction : ajouter leurs marqueurs à `_RESERVES` ou traduire à la source.

OPTIONNEL B :
- `services/fixation.py` : le repli « Portée entre pieds non saisie (porteeEntrePieds) … » ne se déclenche en production que si `pans` est vide (`_pieds_demandes` passé l.711 et l.744) ; il peut alors être faux si une portée est saisie.
- Test d'heure B-1 partiellement tautologique (même expression que le code) ; la justesse tz repose sur tests_cad30.
- Aucune couverture de la traduction `en` de « calculée ».
- `etude_pompage_preview.json` l.608 / l.779 : anciens motifs de `champ.py` à rafraîchir.

## C. ACAL593 (trace preuves-R37)
Pièces lues dans `C:/dev/taqinor-pile-revue/tmp/preuves/R37` : r1.out, r2.mjs, r2.out, 593_01 et 593_04.
- Rayon vide refusé sous le champ en le nommant, rien posé : r1.out + 593_01.
- Ancre 2 m + texte, listée avec « Retirer » ; `reperesChantier` (type ancre_antichute, rayonM 2) absent de l0 (18 clés), présent en l1 (19 clés) : r1.out. Gestes par l'écran.
- Réouverture : cercle pointillé centré, ≈ 2 m à l'échelle du pan (593_04), texte et rayon gardés (r2.out).
- Le repère suit le recentrage, recentrage CLIQUÉ à l'écran (`acal-derive-recentrer`) : delta épingle = delta repère ≈ 0,01°, écart lng ≈ 3e-11 ; bandeau 1 ⇒ 0 (r2.out). Ferme l'écart de lot19-c / rejeu-C2.
- Clauses non rejouables à l'écran (rayon nul/négatif sans rayon, « aucun repère ⇒ aucune clé » à l'octet, `layout_hash` inchangé / `empreinte_document` changé) couvertes par tests nommés lus : `apps/web/src/scripts/roofPro11/reperesChantier.test.ts` (l.39, l.46, l.55), `prefill.roundtrip.test.ts` l.540, `backend/django_core/apps/calepinage/tests/test_acal_garde_empreintes.py::GardeEmpreintesTest::test_chaque_cle_du_schema_est_classee` (`CLASSEMENT_RACINE['reperesChantier'] = DOCUMENT`), `test_acal_derive_repere.py` l.430. Ces tests n'ont PAS été joués dans cette session.
- Erreur de la trace : elle attribue `layout_hash` inchangé à reperesChantier.test.ts ; le test qui le garde est `test_acal_garde_empreintes.py::GardeEmpreintesTest::test_chaque_cle_du_schema_est_classee`.

## Verdicts
- `resultats-grille-2` : **FUSIONNABLE** (A-1 à A-4 et « moins de 0,1 % » ok ; reste OPTIONNEL sur `EtapeResultats.jsx::DevisSansEcart`). Vitest non joué : à faire passer en CI.
- `ecrans-relecteurs-3` : **BLOQUÉ** tant que `test_calx359_bom_fixation.py::LignesDeFixationTest::test_rejoue_exactement_l_exemple_committe` est rouge ; correction dans `contract_samples/calepinage_fixation_bom.json` (exemple.lignes) ou `test_calx359_bom_fixation.py::composants_du_contrat` / `grandeurs`. Puis À CORRIGER léger : `services/rapport/pompage.py::_RESERVES` (traduction `en`).
- ACAL593 : **COCHABLE AVEC TEST NOMMÉ** (preuve principale vue à l'écran, recentrage compris ; clauses non rejouables gardées par `test_acal_garde_empreintes.py::GardeEmpreintesTest::test_chaque_cle_du_schema_est_classee` et `reperesChantier.test.ts`, à citer à la place de l'attribution erronée de la trace).
