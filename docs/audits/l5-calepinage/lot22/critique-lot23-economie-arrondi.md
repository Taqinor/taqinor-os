# Critique de la lane `lot23/economie-arrondi` (lecture seule, 06/12/2026)

Commits jugés : `41a2256b0` (constat), `c8a4c4426` (correction), `07eae6af0` (jumeaux) — `git log --oneline --no-merges origin/dev-lot23..origin/lot23/economie-arrondi`.
Périmètre du diff (`git diff --stat origin/dev-lot23...origin/lot23/economie-arrondi`) : `etude_schema.py`, `etude_chiffrage.py`, `montants.py`, `pricing.py`, `test_ciq117_etude_schema_ci.py`, le constat. Aucun golden ni `contract_samples` modifié.
Django n'est pas installé sur l'hôte : AUCUN test Django n'a tourné. Seul `montants.py` a été chargé par chemin (`python -c`, importlib).

## 1. `pricing.py:1323-1328` — `round(x)` → `entier_annuel(x)` : IDENTIQUE (aucun constat)
- Type réel : `prod`, `eco_sans`, `eco_avec` sont TOUJOURS des `float`, convertis plus haut : `pricing.py:1243-1246` (`float(annuel.get(...) or 0)`), gardés `> 0` (`:1252`, `:1262`). Aucun `Decimal`, aucun `None` n'atteint la ligne. `float(float)` est l'identité, `int(int)` aussi.
- Mesure (`python -c`, `f=lambda x:int(round(float(x)))`) : 2.5→2/2, 3.5→4/4, -2.5→-2/-2, 12968.5→12968/12968, 17340.6→17341/17341, 1e300 et 2**53+1.0 égaux ; NaN (passe la garde `<= 0`) : `ValueError` des deux côtés ; inf : `OverflowError` des deux côtés.
- Le piège `Decimal` (ex. `Decimal('1.49999999999999999999')` : `round`→1, via `float`→2) n'existe pas ici : la conversion `float` précède déjà l'arrondi.

## 2. `etude_schema.py:551` — re-synchronisation d'un devis envoyé / accepté
- Ce que fait le code : `resynchronisation.py:340-346` (docstring) et `:499-509` (`_refus_resynchro(verrou)` → `gel_par_statut`, `:101`) : brouillon mis à jour, ENVOYÉ resynchronisé sur place (QJR557, autorisé par D-ACAL-181), ACCEPTÉ / refusé / expiré → `SyncLayoutError` (409). `pipeline.ecrire_etude_params` (`pipeline.py:755,807`) ne sert qu'à la création. La synchronisation ne peut donc PAS changer l'économie rangée d'un devis accepté.
- Effet réel aujourd'hui : nul pour l'atelier actuel — `savingsMad` n'est écrit par aucun appelant (`git grep -n savingsMad origin/lot23/economie-arrondi -- apps/web/src frontend/src` : seulement `prefill.ts:435,1136` et l'homonyme sans rapport `estimatorBrainV2.ts`), donc `result.savings` est `null` et la clé n'est pas écrite.
- Classement : aucun constat bloquant.

## 3. Drapeau `_corrige` dans `etude_chiffrage.py` : branché du seul côté corrigé (aucun constat)
- Production (`etude_chiffrage.py:612-613` sur la branche) : `entier_annuel(...) if _corrige else int(etude["production_annuelle"])` — le côté d'origine garde l'expression `int(etude["production_annuelle"])` au caractère près (diff, lignes `-`/`+`).
- Économie : la branche d'origine `if ... and not _corrige:` (`:637-649`) n'est PAS dans le diff (`int(etude["economies_annuelles"])`, `:640`, intact). Seule la branche `elif` (`:650-653`), atteinte uniquement quand `_corrige` est vrai (la première condition l'exclut), passe à `entier_annuel`.
- Effet de bord vérifié : sur une valeur déjà entière (tout ce qu'écrivent `cles_etude_du_layout` — hier `int()` —, `builder.py:1444` et `scenario.py:326-327` — `int(round())`), `entier_annuel` rend le même entier ; seul un flottant stocké (schéma `(int, float)`, `etude_schema.py:279`, propriétaire CALEPINAGE seul) change.

## 4. Goldens et tests à valeurs en dur : aucun trouvé, par lecture
- `git grep -ln "economies_annuelles\|savings" ... -- apps/ventes/tests apps/calepinage/tests` puis recherche des entrées NON entières : `git grep -nE "['\"]savings['\"]\s*:\s*-?[0-9]+\.[0-9]"` → seul le test ajouté par la lane (17340.6) ; `economies_annuelles … [0-9]+\.[0-9]` → seuls `contract_samples` (sorties, non touchées : 28088.0, 31500.0, et 98933.48 = `mode_kpis` du C&I, hors chemin car `not _mode_ci`) ; `production_annuelle … \.[0-9]` → `test_acal_verdict_unique.py:588` (10224.4 : `int` et `round` donnent 10224).
- Entrées des goldens moteur : `test_moteur_golden_build_quote_data.py:83` (`98000`) et `test_moteur_golden_legacy.py:135` (`21851`), entiers. Toutes les fixtures `savings` des tests calepinage / ventes sont entières (9200, 8000, 7000, 12000, 10000, `1200 * panneaux`, `test_acal_figure_production_provenance.py:49` `savings=7000`).
- Aucune valeur attendue issue d'une troncature trouvée. Non exécuté (pas de Django).

## 5. Les deux tests `test_lot23_*` (`test_ciq117_etude_schema_ci.py:153-186`)
- Bon module : `LayoutParMarcheTest` y teste déjà `es.cles_etude_du_layout` (`:134-148`, `test_residentiel_inchange`) et `pipeline.ecrire_etude_params` (`_ecrire`, `:140-151`).
- Rouges sur le code d'avant : `int(17340.6)` = 17340 ≠ 17341 attendu (`python -c` : `old int 17340`) ; le premier test importe en plus `entier_annuel`, absent avant (ImportError). Harnais par chemin sur `montants.py` de la branche : `[17341, 17340, 12968, 12970, 17341]` pour 17340.6, 17340.4, 12968.5, 12969.5, "17340.6" — conforme aux assertions. Exécution Django non faite.

## 6. Trouvaille « `savings` imposé aux deux options sans borne » : tient, préexistante, hors lane
- Vérifié : `pricing.py:1799-1805` — `if _eco_imposee > 0: economie_opt1 = economie_opt2 = int(round(_eco_imposee))`, sans comparaison au bloc horaire ; alimenté par `etude_chiffrage.py:653-656` (`calculate_savings_roi(..., economie_imposee=eco)`), `eco` venant de `etude["economies_annuelles"]`, elle-même posée depuis `result.savings` (`etude_schema.py:551`, `builder.py:1439-1456` via `scenario.py:figure_production_du_devis`).
- Défaut client aujourd'hui : DORMANT pour l'atelier actuel (aucun écrivain de `savingsMad`, § 2). VIVANT pour tout layout stocké ou posté par API qui porte un `result.savings` numérique ; leur nombre en base n'est pas mesurable ici (aucune base).
- Tâche à ouvrir : OÙ `pricing.py::calculate_savings_roi` (1799-1805) et `etude_chiffrage.py::chiffrer_etude` (650-666). QUAND un devis aux règles corrigées dont l'étude porte `economies_annuelles` venue de `result.savings` (provenance `calepinage`), surtout avec un bloc horaire valide. ATTENDU : l'économie de chaque option est celle de SA provenance traçable (bloc horaire `eco_sans` / `eco_avec`, `pricing.py:1327-1328`), une économie de layout n'étant imposée que si elle est réellement saisie. OBTENU : la valeur du layout (recalée au kWc) imposée aux deux options, écart non borné avec l'économie affichée par l'écran du calepinage. Commencer par compter en base les devis non brouillons avec `production_source='calepinage'` et `economies_annuelles` non nul.

## Classement
- JUSTESSE (bloque) : aucun.
- RÈGLE (bloque) : aucun.
- FACULTATIF :
  - F1. Le passage `int()` → arrondi côté corrigé (`etude_chiffrage.py:612,653`) n'est pas porté par un nouveau niveau `regles_calcul` : un devis ACCEPTÉ de niveau ≥ 2 dont l'étude porte un flottant à fraction ≥ 0,5 non recalé (provenance ≠ `calepinage`) verrait son PDF re-rendu (+1 MAD, `regles_calcul.py:19-23` : « rien n'est figé ») sans geste. Aucun écrivain actuel ne produit ce flottant (§ 3) ; non mesurable sans base. À confirmer par un comptage en base, pas à reprendre sur preuve.
  - F2. Jumeaux `builder.py:1444`, `scenario.py:326-327`, `pricing.py:1804` : même mode (`int(round())`), non branchés sur `entier_annuel` — le constat le dit (§ 6) ; un seul appel partout reste à faire.
  - F3. Tâche du § 6 à ouvrir (préexistante, hors lane).

A REPRENDRE: AUCUN
