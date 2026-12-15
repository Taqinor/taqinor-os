# Critique — lot 24 `economie-plan` (commit 05316de4c, `origin/lot24/economie-plan`)

Lecture seule, dépôt `suspicious-pasteur-9b857a`, après `git fetch -q origin`. Django n'est pas installé sur l'hôte : AUCUN test n'a été joué. Tout ce qui suit vient de la lecture du code (`git show 05316de4c`, `git show origin/lot24/economie-plan:<fichier>`, `git grep`). Le diff `lot23/economie-arrondi...lot24/economie-plan` compte 409 fichiers parce qu'il contient la fusion de main (3970a9932). Seul le commit 05316de4c (11 fichiers) est jugé ici.

## Constats bloquants

### B1. La CI va rougir : `test_pv42_boucle_electrique.py` fige encore l'économie du plan
- Où : `apps/ventes/tests/test_pv42_boucle_electrique.py::UnLayoutSansGeometrieNeBougePas::test_le_devis_est_celui_d_hier`, ligne 370. Le test compare `etude_params` à un dict EXACT qui contient `'economies_annuelles': 7000`.
- Pourquoi il rougit : `_devis` appelle `services.build_devis_from_layout` avec `layout_sans_geometrie()`, dont `result` vaut `{'annualKwh': 8000, 'savings': 7000}` (ligne 98). Le chemin passe par `creation_calepinage.py:1362` (`layout=stored_layout`), puis `pipeline.cles_etude_de_composition` (`cles.update(cles_etude_du_layout(...))`), puis `etude_schema.cles_etude_du_layout`, qui n'écrit plus `economies_annuelles` (diff, etude_schema.py:551). Le dict réel n'a donc plus la clé et l'égalité exacte échoue.
- La lane ne l'a pas vu : elle a mis à jour pv18, bascule_3d et bascule_resync, mais pas pv42 (`git log -3 -- test_pv42_boucle_electrique.py` : dernier commit 60418223f, antérieur au lot).
- À faire : retirer `'economies_annuelles': 7000` du dict attendu, avec la mention lot 24. C'est exactement le chemin retiré, donc le test ne perd rien.

## Constats de justesse (non bloquants pour la CI)

### J1. Une économie NON marquée peut être retirée : la marque est lue sur la copie que le builder vient lui-même de marquer
- `etude_chiffrage.py:365` teste `(devis_etude_override or {}).get("production_source") == 'calepinage'`.
- Or `devis_etude_override` est `_stored` (`builder.py:1480`), une COPIE sur laquelle le builder POSE lui-même `production_source = 'calepinage'` (`builder.py:1449-1452`) dès qu'il complète `production_annuelle` à partir de `result.annualKwh` (règles corrigées, production stockée absente).
- Cas concerné : étude stockée `{economies_annuelles: X}` SANS marque et SANS `production_annuelle`, plus un layout qui porte `annualKwh`.
  - Avant le lot : la production était complétée, le bloc `if etude.get("production_annuelle")` s'ouvrait et X était imposé (`elif`, :663-674).
  - Après le lot : X est retiré.
- Le message du commit dit le contraire (« une saisie non marquée reste imposée »). Le test de la lane, `test_economie_saisie_reste_imposee_malgre_le_layout`, ne couvre pas ce cas : il stocke `production_annuelle: 12000`.
- Atteignabilité : aucun écrivain actuel ne crée une économie non marquée (voir Q1). Seules des données anciennes sont concernées, et leur nombre n'a pas été mesuré.
- À faire : lire la marque sur le bloc STOCKÉ (`devis.etude_params`), pas sur la copie, et ajouter un test du cas ci-dessus.

### J2. Le retrait dans le builder n'est protégé par aucun test (le mutant annoncé « rouge » survit)
- Le docstring de `test_economie_du_layout_n_ecrase_pas_le_bloc_horaire` dit, cas (2) : « remettre `savings` dans la boucle du builder ⇒ `_ECO` imposée, rouge ». C'est faux, et voici pourquoi.
- Dans le cas (2), le layout n'a pas d'`annualKwh` et l'étude n'a pas de production. Avec le mutant, le builder remet `_stored['economies_annuelles'] = 16500`. Mais l'imposition se trouve DANS `if etude.get("production_annuelle"):` (:623 puis :650-674), donc rien n'est imposé. `eco_s_ann`, `eco_a_ann`, `roi_*` et `savings_model` sont identiques au témoin : le test reste vert.
- Effet client réel du mutant : `data['etude']['economies_annuelles'] = 16500` (`builder.py:1840`, `"etude": etude`) est imprimé par la carte `lg_eco_annuelles` de la page étude (`legacy_etude.py:524`, `:601`). C'est un second chiffre, et le test ne regarde pas cette valeur.
- Quand le layout porte `annualKwh` (tests roof_pipeline et documents v2), le mutant est masqué par le retrait de :365, puisque le builder pose la marque sur la copie. Le retrait du builder n'est donc gardé par aucun test.
- À faire : dans le cas (2), ajouter `assertNotIn('economies_annuelles', data['etude'])` (ou une égalité avec `temoin['etude']`).

### J3. Devis signé électroniquement : aucun garde (question 2)
- Le retrait de :365 et celui du builder (:1443) ne dépendent ni de `_corrige`, ni de `regles_au_moins`, ni d'une signature. Aucune lecture de `signe_avant_retrait_reel`, `_ouvert_hors_signature_anterieure` ou `devis.signature` dans le diff.
- Un devis déjà envoyé, aux règles 1 (`not _corrige`, branche `int()` :650-661) ou plus récentes, change donc de chiffre au re-rendu. D-ACAL-181 l'autorise pour les devis envoyés. En revanche, D-ACAL-181 et D-ACAL-194 disent « signés électroniquement intouchés », et la maison l'applique par un garde de rendu (`regles_calcul.py::_ouvert_hors_signature_anterieure`). Ici, il n'y en a pas.
- Ce qui est touché :
  - (a) une économie stockée marquée `calepinage` : le comptage en production donne 0 (donnée du brief, non revérifiée ici) ;
  - (b) le chemin du rendu, à savoir un `roof_layout.result.savings` non nul sans économie stockée, que le builder complétait. Ce cas n'est PAS couvert par le comptage annoncé.
- À faire : compter les devis `statut='accepte'` avec une `DevisSignature` et `roof_layout->'result'->>'savings'` non nul et non zéro. Si le nombre vaut 0, aucune action. Sinon, poser le garde de signature ou faire trancher le fondateur. La preuve elle-même (`models_preuves.py:48`, `signed_pdf_sha256`) n'est pas réécrite, mais le PDF re-rendu ne correspondrait plus à cette empreinte.

## Réponses aux 6 contestations

1. **Écrivains de `etude_params['economies_annuelles']`** (`git grep` dans tout `backend/django_core/apps`, hors tests et migrations : 41 lignes, toutes dans `ventes`, aucune dans une autre app). Verdict : **ok**, avec la réserve J1.
   - Surcharges : `overrides.py:142`, dans `CHAMPS_DERIVES`, refus annoncé en 400.
   - PATCH de l'étude : `etude_schema.fusionner` → `cles_refusees_pour`. La clé est `DERIVEE`, de propriétaire `CALEPINAGE` (`etude_schema.py:279`), donc tout autre propriétaire lève `ValueError`. La conversion en 400 par la vue n'a pas été relue.
   - Corps brut du devis : en lecture seule (`serializers.py`, docstring QJR67).
   - Copies, V2, gammes : la clé est purgée (`etudes.py:612`, `CLES_DERIVEES_NON_COPIEES`).
   - Création automatique, agricole et C&I : `etude_initiale` ne porte que `puissance_kwc` et `toiture` (`creation_calepinage.py:120-127`). `creation_auto_agricole` n'apparaît pas dans le grep, et `saisies_economie_pompage` est une autre clé.
   - Écrivains `proprietaire=CALEPINAGE` : `pipeline.py:766` et `resynchronisation.py:1345` passent par `cles_etude_du_layout`, désormais sans économie (le retrait ACAL912 est gardé, à `None`). `scenario.py:343` et `modifiabilite.py:1181` écrivent d'autres clés.
   - Conclusion : après le lot, plus AUCUN écrivain ne crée cette clé. Seules les données anciennes la portent.
2. **Devis déjà envoyé ou signé** : **partiel**, voir J3. Aucun garde de signature.
3. **Tests modifiés**, un par un :
   - `ciq117::test_residentiel_inchange` : **ok**, l'égalité 240005 était la copie retirée (seul défaut : le nom « inchange » ne dit plus vrai).
   - `ciq117::test_lot23_economie_synchronisee_arrondie_jamais_tronquee` : **ok**, l'arrondi de la production reste vérifié.
   - `ciq117::test_lot23_pipeline_ecrit_l_economie_arrondie` : **ok**.
   - `ciq117::test_pipeline_residentiel_ecrit_comme_avant` : **ok**.
   - `pv18_sync_layout` (12000) : **ok**.
   - `qjr_bascule_3d` (9200 et 8000) : **ok**.
   - `qjr_bascule_resync` (12000) : **ok**.
   - `quote_engine_documents::TestLayoutV2NeBougePasLeDocument` (10083 devient v2 == v1, plus un témoin) : **ok**, c'est exactement le chemin du builder.
   - `roof_pipeline::TestQ5BuilderGuard` (8000 devient after == before, plus un témoin) : **ok**.
   - Aucun ne protégeait un comportement à garder. Mais l'oubli de pv42 rend la CI rouge (B1), et le nouveau test amot15 ne garde pas le builder (J2).
4. **Goldens** : **ok**.
   - Entrées du moteur : `test_moteur_golden_build_quote_data.py:83` (`economies_annuelles: 98000`) et `test_moteur_golden_legacy.py:135` (`21851`). Le grep ne trouve ni `production_source`, ni `roof_layout`, ni `savings` dans ces deux fichiers, donc ils ne passent pas par les chemins retirés.
   - Échantillons de contrat : `proposal_data.json:1093` et `:2471` sont des `mode_kpis` C&I ; `paliers_batterie.json` et `conception_lead.json` sont d'autres tables.
5. **Jumeaux** :
   - Page publique (`public_views.py:1215` et `:1943`), portail (`selectors_portail.py:201`), une page, PDF complet, `selectors_calepinage.py::economie_imprimee_du_devis` : tous passent par `build_quote_data`. **ok**.
   - `apps/web/.../proposition/[...token].astro` lit `savingsHeadline(data)` sur cette charge utile. **ok**.
   - `figures.py:806` lit `kpis` C&I (moteur C&I). **ok**.
   - Vue client du calepinage : aucun `savings` dans `frontend/src/features/calepinage/client` ni dans `production`. **ok**.
   - Agricole : aucun lecteur de `economies_annuelles` dans `quote_engine/agricole`. C&I : déjà retiré à :353. **ok**.
   - `selectors_publicite.py:299::faits_temoignage_devis` (brief de témoignage publicitaire, via adsengine) lit encore `etude_params['economies_annuelles']` puis `['savings']` STOCKÉS. C'est un second chiffre possible pour une économie ancienne marquée `calepinage`. Avec le comptage à 0 et plus aucun écrivain, il est dormant. **FACULTATIF**.
6. **`entier_annuel`** : **confirmé**. `etude_chiffrage.py:650` : `if eco and not _mode_ci and not _corrige:` → `int()` (:653). `:663` : `elif eco and not _mode_ci:`, n'est atteint que si `_corrige` est vrai, et c'est là que s'applique `entier_annuel` (:666). Le « :653 » du brief est la ligne de `int()`, pas celle de l'arrondi.

## FACULTATIF
- `etude_schema.py:279` : `economies_annuelles` déclarée propriété de `CALEPINAGE` alors qu'elle n'a plus d'écrivain ; mettre à jour la note du schéma.
- `scenario.py:280` (`_CLE_DU_LAYOUT['economies_annuelles']`) et le paramètre `cle='economies_annuelles'` de `figure_production_du_devis` n'ont plus d'appelant (`git grep "figure_production_du_devis("` : builder:1457, qui ne boucle plus que sur la production, selectors:187 et selectors_calepinage:602).
- `ciq117::test_residentiel_inchange` : nom à revoir.
- L'atelier interne (`InspecteurBuilder.jsx`, `rp9-reco-savings`) montre encore l'économie de l'outil au vendeur. C'est un écran interne, non client.

A REPRENDRE: 1) apps/ventes/tests/test_pv42_boucle_electrique.py:370 — retirer `'economies_annuelles': 7000` du dict attendu (sinon la CI est rouge). 2) apps/ventes/quote_engine/etude_chiffrage.py:365 — lire `production_source` sur `devis.etude_params` stocké, pas sur la copie `devis_etude_override` marquée par builder.py:1452 ; ajouter un test « économie non marquée sans production + layout annualKwh ⇒ imposée ». 3) apps/ventes/tests/test_quote_engine_amot15_etude_une_chaine.py, cas (2) — asserter l'absence de `economies_annuelles` dans `data['etude']` (sinon le retrait du builder n'est gardé par aucun test). 4) Mesurer en base les devis signés électroniquement avec `roof_layout.result.savings` non nul. Si le nombre est supérieur à 0, poser un garde de signature à etude_chiffrage.py:365 et builder.py:1443 ou faire trancher le fondateur (D-ACAL-194 : signés intouchés).
