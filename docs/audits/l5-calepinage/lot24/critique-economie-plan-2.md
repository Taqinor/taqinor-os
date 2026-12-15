# Critique 2 — lot 24 `economie-plan`, commits de reprise (tête 463eb8dcc)

Lecture seule de `suspicious-pasteur-9b857a`, après `git fetch -q origin`. Les fichiers de la branche ont été extraits par `git show origin/lot24/economie-plan:<fichier>` dans le scratchpad. Django n'est pas sur l'hôte : AUCUN test Django n'a été joué.

Seule exécution : `python -I -m py_compile` sur etude_chiffrage.py, builder.py, test amot15 et test pv42 de la branche, sortie `COMPILE_OK`.

Commits relus par `git show` : 1ece67663, 90416c20e, d2182eabc et 463eb8dcc. Diff du lot : `git diff --stat origin/main...origin/lot24/economie-plan`, 15 fichiers.

## Constats bloquants
Aucun.

## Verdicts sur la critique 1
- **B1 (pv42) — ok.** 1ece67663 retire `'economies_annuelles': 7000` du dict attendu. L'égalité reste exacte et `assertNotIn('economies_annuelles', etude)` est ajouté (`test_pv42_boucle_electrique.py:366`). Le test n'est pas affaibli : la clé retirée est affirmée absente.
- **J1 — ok.** Code : `etude_chiffrage.py::chiffrer_etude:370-372` lit `getattr(devis, "etude_params", None) or {}`. Seul appelant de production : `builder.py::build_quote_data:1525` (`git grep "chiffrer_etude("` : 1 appel, plus un test de structure). Le test ajouté est `test_economie_saisie_sans_production_reste_imposee`. La lane l'annonce « rouge avant ce commit ». La lecture le confirme si `_corrige` est vrai : le builder pose la marque sur la copie à `builder.py:1448-1452`, et `regles_calcul` vaut 15 par défaut (`models.py`). Ce rouge n'a pas été exécuté.
- **J2 — ok.** d2182eabc ajoute `assertNotIn('economies_annuelles', data_lu['etude'])` au cas (2), dont l'étude rangée est `{'scenario'}` seule, sans marque ni production.
  - Sous le mutant, le builder remet `_stored['economies_annuelles']`.
  - `chiffrer_etude` ne le retire pas : pas de marque rangée, et `:353` ne vaut que pour le C&I.
  - Le bloc `:626-691` ne s'ouvre pas : pas de production.
  - La clé atteint donc `data['etude']`, et l'assertion la détecte quelle que soit la valeur recalée.
- **463eb8dcc (docstring) — ok.** Docstring seule (`pipeline.py:758-764`).
- **J3 (signés) — partiel, réserve.** Le comptage « 0 » de la lane n'est pas mesuré dans cette session (voir Q4).

## Q1 — 90416c20e, cas par cas
Lecture de `b_ec.py:347-372`, `:616-691` et `:786` ; `builder.py:1389-1482` ; `etude_schema.py:520-557`.

- **(a) Économie venue du plan, marque `calepinage` rangée → retirée.**
  - `:370` lit la marque rangée et retire la clé de la copie `etude`.
  - Le bloc `:656` / `:669` ne l'impose pas. `:688` ne la réécrit pas, et `:786` donne `savings_model ≠ 'etude'`.
  - Couvert par le cas (1) d'amot15 (`rangee`).
- **(b) Économie saisie, sans marque, plan avec `annualKwh` → gardée.**
  - La marque rangée est absente, donc rien n'est retiré.
  - Si la production rangée est absente, le builder la complète et pose la marque sur la COPIE (`:1446-1452`). La copie ne sert plus qu'à `_prod_du_calepinage` (`:622-625`), qui écarte la production collée, pas l'économie.
  - L'économie est imposée par `:669-685` (règles corrigées) ou `:656-668` (règles d'origine).
  - Couvert par les deux tests « saisie » d'amot15. C'est le comportement de `origin/main` restauré : 05316de4c seul la retirait.
- **(c) Économie saisie, puis calepinage resynchronisé.**
  - `resynchronisation.py::_appliquer_cles_etude:305-311` fait un `etude.update(cles)` et retire les clés à `None`.
  - Avec une surface de pose, `etude_schema.py:538` rend les trois clés à `None`, et l'économie rangée est EFFACÉE. Cette ligne est du contexte inchangé dans le diff : c'est un comportement antérieur au lot, que le lot n'aggrave pas.
  - Sans surface de pose et avec `annualKwh`, la resynchro pose la marque `calepinage` et laisse l'économie saisie rangée. Au rendu, `:370` la retire.
  - Sur `origin/main`, la même resynchro ÉCRASAIT déjà la saisie par `int(result.savings)` dès que le plan portait `savings`.
  - Différence réelle du LOT, et non de 90416c20e : 05316de4c lisait la copie, qui porte alors la même marque. Elle ne touche que le sous-cas « plan avec `annualKwh` mais SANS `savings` » : avant, la saisie était imposée ; maintenant, elle est retirée.
  - Ce sous-cas suppose une économie saisie. Or `economies_annuelles` est `DERIVEE`, propriété de `CALEPINAGE` (`etude_schema.py:279`), donc aucun écrivain actuel n'en crée hors calepinage (critique 1, Q1). Il ne concerne que des données anciennes, non mesurées.
  - Réserve, non bloquant.
- **(d) `etude_params` vide ou `None`.** `(getattr(...) or {})` ne retire rien. La copie `dict(devis.etude_params or {})` (`:1430`, `:1482`) ne contient pas la clé, et le builder ne la remet plus (`:1443`, production seule). Rien à imprimer : ok.
- **(e) C&I et agricole.**
  - C&I : retrait inconditionnel à `:348-353`, antérieur au lot. La branche `:370` est redondante et sans effet.
  - Agricole : ce n'est pas `_mode_ci` (`MARCHES_CI = commercial, industriel`). `cles_etude_du_layout` le traite comme le résidentiel (marque comprise), donc la même règle s'applique : l'économie marquée est retirée et la saisie gardée. Cohérent, ok.
- **(f) Aperçu, ou devis non rangé.**
  - `devis_etude_override` est TOUJOURS dérivé de `devis.etude_params` dans `build_quote_data` lui-même (`:1430` et `:1482`). Aucun appelant ne passe de surcharge : `chiffrer_etude` n'a qu'un appelant.
  - Sur un devis non enregistré ou modifié en mémoire, `getattr` lit le même attribut en mémoire que la copie. Aucune divergence nouvelle.
  - Un objet sans `etude_params` lèverait déjà à `:1430` / `:1482`.
  - Appels de production de `build_quote_data` : 24 lignes (`git grep`, hors tests), tous avec une instance de devis.

## Q2 — tests que la CI ferait rougir
- `git grep` de `'savings':` / `savings=` dans les tests backend : 39 fichiers.
- Croisement avec `economies_annuelles|eco_s_ann|eco_a_ann|['savings']` : 41 lignes dans 10 fichiers. Toutes sont des `assertNotIn`, des parités entre deux voies (`acal_resync_parite:171`), des tests mis à jour par la lane, ou une règle de migration pure (`acal102_backfill`).
- Croisement « marque `calepinage` + économie rangée » sur les 54 fichiers de test qui citent la clé :
  - `acal_resync_parite:184` : `assertNotIn` ACAL912 ;
  - `ciq117:218` : retrait ACAL912 ;
  - `figures_parite:490` : production seule, pas d'économie ;
  - `amot15` : à jour.
- `acal_verdict_unique::test_chiffrage_egal_devis` compare la conception à l'économie imprimée. Le devis vient de `build_devis_auto`, sans layout `savings` : non touché.
- `savings_model`, `eco_s_monthly`, `roi_s` dans les fichiers à layout `savings` : seulement amot15 et une parité.
- Goldens `test_moteur_golden_*` : 0 occurrence de `roof_layout|savings|production_source`. Snapshot `test_quote_engine_snapshot.py:134` : entrée sans `roof_layout`.
- Contract samples `proposal_data.json:1093/2107/2471` : `mode_kpis` C&I. `paliers_batterie`, `conception_lead` : autres tables.
- Je ne trouve aucun test qui rougira. NON VÉRIFIÉ par exécution : la CI tranche.

## Q3 — frontend et site public
- `git grep economies_annuelles` dans `frontend/src` et `apps/web/src`, hors tests :
  - `CarteConception.jsx:37` et `useConceptionEcran.js:161-162` : table de la CONCEPTION ;
  - `paliersBatterieClient.ts:72` : paliers ;
  - `proposition.ts:518` : type `paliers_batterie` ;
  - `proposition.ts:4372` : `mode_kpis` C&I ;
  - deux commentaires.
- Aucun lecteur de `etude.economies_annuelles` d'un devis.
- `savingsHeadline` (`proposition.ts:2306-2307`) lit `quote.eco_s_ann` / `eco_a_ann` et rend `null` si la valeur n'est pas positive : jamais NaN ni 0 DH.
- PDF : la carte `legacy_etude.py::_card_if:562-568` est OMISE quand la clé manque, jamais un tiret ni un 0. Ok.

## Q4 — « 0 économie rangée marquée calepinage » : réserve
- Le nombre vient de la lane. Il n'est pas mesuré dans cette session, et je ne joue pas la requête.
- Requête en lecture seule (PostgreSQL). Les tables `ventes_devis` et `ventes_devissignature` sont les noms Django par défaut, à confirmer :
```sql
SELECT
  count(*) FILTER (WHERE d.etude_params->>'production_source' = 'calepinage'
                     AND jsonb_typeof(d.etude_params->'economies_annuelles') = 'number') AS eco_rangee_marquee,
  count(*) FILTER (WHERE jsonb_typeof(d.etude_params->'economies_annuelles') = 'number'
                     AND coalesce(d.etude_params->>'production_source','') <> 'calepinage'
                     AND jsonb_typeof(d.roof_layout->'result'->'annualKwh') = 'number') AS eco_non_marquee_plan_annualkwh,
  count(*) FILTER (WHERE CASE WHEN jsonb_typeof(d.roof_layout->'result'->'savings') = 'number'
                         THEN (d.roof_layout->'result'->>'savings')::numeric <> 0 ELSE false END) AS plan_savings_non_nul,
  count(*) FILTER (WHERE CASE WHEN jsonb_typeof(d.roof_layout->'result'->'savings') = 'number'
                         THEN (d.roof_layout->'result'->>'savings')::numeric <> 0 ELSE false END
                     AND EXISTS (SELECT 1 FROM ventes_devissignature s WHERE s.devis_id = d.id)) AS signes_plan_savings
FROM ventes_devis d;
```
- Comment lire les colonnes :
  - `eco_rangee_marquee` : le cas (a), et (c) sans `savings`. Ces devis changent de chiffre au re-rendu.
  - `eco_non_marquee_plan_annualkwh` : le cas J1 que 90416c20e protège.
  - `signes_plan_savings` : critique 1, J3.

## Q5 — verdict
- La branche est pliable dans le lot : la CI reste juge des tests.
- Réserves non bloquantes : les comptages de Q4 ne sont pas mesurés, et le sous-cas (c) ne concerne que des données anciennes.

## FACULTATIF
- `etude_schema.py:252-257` : la note de `production_source` dit encore qu'elle est la provenance de `economies_annuelles`, « recopiées du layout ». Plus vrai depuis 05316de4c.
- Changement visible du client, conforme à la décision du fondateur : la carte « Économies annuelles » de la page étude (`legacy_etude.py:601`) disparaît d'un devis issu du calepinage. Elle n'est pas remplacée par le chiffre horaire, comme pour un devis sans étude saisie. L'économie horaire reste imprimée par `eco_s_ann` / `eco_a_ann`.
- `etude_chiffrage.py:370` : la marque rangée retire l'économie même aux règles d'origine (`not _corrige`). C'est la question J3 de la critique 1 (devis envoyés). Elle se mesure par la colonne `eco_rangee_marquee`, croisée avec `regles_calcul` et le statut.

A REPRENDRE: AUCUN
