# Lot 23 — économie annuelle TRONQUÉE à la synchronisation : constat (lecture, 06/12/2026)

Source : critique `lot22/critique-lot23-chiffrage-devis.md`, constat « JUSTESSE » ; constat `lot23/chiffrage-devis.md`, « Étape 2 ». Les chemins ci-dessous sont sous `backend/django_core/apps/ventes/` (et non `apps/calepinage/` comme l'écrit la critique : `etude_schema.py`, `pipeline.py` et `resynchronisation.py` sont des modules de `ventes/domain/`).

## 1. D'où vient `result.savings` ? PAS du bloc `annuel` que sert le chiffrage
- Écrivain unique : `domain/etude_schema.py:520-547`, `cles_etude_du_layout`, appelé par `domain/pipeline.py:807` (création depuis le calepinage) et `domain/resynchronisation.py:1189` (resynchronisation). Il lit `intention.layout['result']` (`pipeline.py:800`) ou le `result` du layout resynchronisé.
- Ce `result` est celui du DOCUMENT sérialisé par l'atelier : `apps/web/src/scripts/roofPro11/prefill.ts:1136` et `:1147` (`result: { panels, kwc, annualKwh, savings }`), avec `savings = meta.savingsMad` (`prefill.ts:435`, « Économies annuelles (MAD) affichées. Ni recalculées ni inventées ici »).
- AUCUN appelant du dépôt ne passe `savingsMad` : `grep savingsMad` sur `apps/web/src` et `frontend/src` ne trouve que la déclaration et la lecture de `prefill.ts` (et un homonyme sans rapport dans `lib/estimatorBrainV2.ts`). Le pont `roof-tool-pro11.ts:4226-4249` (`serializeLayout`) relaie la `meta` de l'appelant, et `ToitureDesign.jsx:648,839` appelle `serializeLayout(null, { engagerNumeros: true })`. `git log -S savingsMad` sur ces fichiers ne montre que l'introduction (`3d505d704`, PV13). Donc un layout enregistré par l'atelier actuel porte `savings: null`, et la synchronisation n'écrit PAS `economies_annuelles`.
- Le chemin reste vivant pour tout layout stocké ou posté qui porte un `result.savings` numérique (layout ancien, client d'API, fixtures de test : `tests/test_ciq117_etude_schema_ci.py:123`, `tests/test_acal102_backfill.py:27`).
- Ce chiffre n'est donc PAS l'économie de la conception. L'écran du calepinage affiche l'économie du bloc horaire de la conception (`conception/valeurs.py:88-92`, `domain/chiffrage_conception.py:72-74`, arrondie par `fmtMad = fmt(Math.round(n))`, `roofPro11/dom.ts:18`). `result.savings` est une valeur portée par le document, d'une autre provenance (outil de toiture ou appelant).

## 2. Ce que le rendu en fait
- `quote_engine/builder.py:1430-1457` : si l'étude n'a pas la clé, elle est posée à `int(round(brut × recalage))` (`:1444`). Si l'étude l'a et que `production_source == 'calepinage'`, elle est RECALCULÉE par `domain/scenario.py:figure_production_du_devis` (`int(round(brut × kWc lignes / kWc layout))`, `scenario.py:326-327`). La troncature de la synchronisation est alors écrasée par une valeur arrondie.
- La troncature atteint le PDF quand ce recalcul n'a pas lieu : `production_source` différent de `calepinage` (layout avec `savings` sans `annualKwh` : `etude_schema.py:541-546` pose l'économie sans la provenance), layout sans `savings` au rendu (`offres_tailles.py:1986` le retire) alors que l'étude garde la valeur, ou devis sans `roof_layout` (`builder.py:1390`).
- `quote_engine/etude_chiffrage.py:606` puis `:635` (règles d'origine, `not _corrige`) ou `:646` (règles corrigées) : `eco = int(etude["economies_annuelles"])`. Sur le chemin corrigé, `calculate_savings_roi(economie_imposee=eco)` pose `economie_opt1 = economie_opt2 = int(round(eco))` (`pricing.py:1799-1803`) : UNE économie imposée aux DEUX options, à la place de `eco_sans` / `eco_avec` du bloc horaire (`pricing.py:1323-1325`, `round()` au pair).

## 3. Écart maximal écran / PDF
- Par la seule troncature : strictement moins de 1 MAD sur la valeur brute, soit 1 MAD au plus sur l'entier imprimé (17340,6 → 17340 imprimé, 17341 affiché).
- Mais la source diffère : quand `economies_annuelles` vient de `result.savings`, le PDF imprime une économie qui n'est pas celle du bloc horaire que l'écran arrondit, et l'impose aux deux options. L'écart n'a alors AUCUNE borne liée à l'arrondi : il vaut |`savings` du layout (recalé ou non) − `eco_<option>` du bloc horaire|, plus 1 MAD de troncature. Je ne l'ai pas mesuré sur un devis réel (aucune base ici). Ce volet relève de la provenance, pas de l'arrondi : hors de cette lane, à ouvrir en tâche.
- Pour l'atelier actuel, le chemin est dormant (`savings: null`, § 1).

## 4. Toutes les conversions en entier sur ce chemin (`git grep -n "int(\|round("`)
| Lieu | Valeur | Mode |
|---|---|---|
| `domain/etude_schema.py:543` | production du layout | ARRONDIT, `int(round(float()))`, au pair |
| `domain/etude_schema.py:546` | économie du layout | **TRONQUE**, `int()` |
| `quote_engine/etude_chiffrage.py:267` | somme mensuelle de kWh | ARRONDIT, `round()`, au pair |
| `quote_engine/etude_chiffrage.py:608` | production SAISIE de l'étude → `roi["prod_kwh"]` | **TRONQUE**, `int()` (le schéma admet un `float` : `etude_schema.py:251`) |
| `quote_engine/etude_chiffrage.py:635` | économie de l'étude, règles d'origine | **TRONQUE**, `int()` |
| `quote_engine/etude_chiffrage.py:643` | série mensuelle de cette économie | ARRONDIT, `round()`, au pair |
| `quote_engine/etude_chiffrage.py:646` | économie de l'étude, règles corrigées | **TRONQUE**, `int()` |
| jumeaux hors des deux fichiers : `builder.py:1444`, `scenario.py:326-327`, `pricing.py:1323-1325`, `pricing.py:1803` | production / économie | ARRONDISSENT, `round()`, au pair |

Correction (étape 2) : les quatre `int()` qui tronquent passent par une seule fonction, `round()` au pair, celle du bloc horaire.

## 5. Étape 2 faite : la fonction partagée
- `quote_engine/montants.py`, `entier_annuel(valeur) = int(round(float(valeur)))`. Module stdlib seul, déjà importé par `pricing` et `etude_chiffrage` ; `etude_schema` l'importe dans la fonction (même app `ventes`, aucune frontière d'app franchie ; `lint-imports` : 22 contrats tenus, 0 rompu).
- Appelants : `etude_schema.py:548` (production) et `:551` (économie) ; `etude_chiffrage.py:612` (production saisie, règles corrigées) et `:653` (économie de l'étude, règles corrigées) ; `pricing.py` (`prod_kwh`, `eco_sans`, `eco_avec` du bloc horaire, résultat identique : ces trois valeurs y sont déjà des `float`, `pricing.py:1243-1246`).
- Test : `ventes/tests/test_ciq117_etude_schema_ci.py`, `LayoutParMarcheTest.test_lot23_*` (17340,6 → 17341 ; 17340,4 → 17340 ; par `cles_etude_du_layout` et par `pipeline.ecrire_etude_params`). Django n'est pas installé sur l'hôte : la CI tranchera. Harnais autonome (`montants.py` et `etude_schema.py` chargés par chemin) : AVANT 17340,6 → 17340 (rouge), APRÈS 17340,6 → 17341 et 17340,4 → 17340 (vert).

## 6. Étape 3 : les jumeaux après correction (`git grep -n "int(\|round(\|entier_annuel("`)
| Lieu | Mode | Verdict |
|---|---|---|
| `etude_schema.py:548`, `:551` | `entier_annuel` | arrondi, corrigé |
| `etude_chiffrage.py:268` | `round()` au pair | déjà juste (même mode) |
| `etude_chiffrage.py:612` | `entier_annuel` si `_corrige`, sinon `int()` | voir ci-dessous |
| `etude_chiffrage.py:640` | `int()` | reste TRONQUÉ, voir ci-dessous |
| `etude_chiffrage.py:648` | `round()` au pair | déjà juste |
| `etude_chiffrage.py:653` | `entier_annuel` | arrondi, corrigé |

Ce qui reste tronqué, et pourquoi c'est juste : `etude_chiffrage.py:613` et `:640` ne s'exécutent que sur un devis aux RÈGLES D'ORIGINE (`not _corrige`, `regles_calcul = 1`, `domain/regles_calcul.py:520-527` : seules les lignes marquées 1 en base). La règle de la maison pour ces devis est « nouveaux rendus seulement » (décision fondateur 08/10/2026, `quote_engine/montants.py:11-18`) : le client relit au chiffre près ce qu'il a reçu. Changer leur arrondi modifierait un document déjà envoyé. Et la synchronisation écrit désormais un entier : sur ces deux lignes, `int()` d'une valeur synchronisée ne change plus rien. Seule une valeur flottante déjà stockée, sur un devis ancien, garde sa troncature d'hier.

Hors de ces deux fichiers, les jumeaux arrondissent déjà au pair : `builder.py:1444`, `scenario.py:326-327`, `pricing.py:1803`. Je ne les ai pas branchés sur `entier_annuel`, car ils sont hors du périmètre de la lane et donnent le même résultat. Pour n'avoir qu'une fonction partout, il suffira de les y brancher dans une tâche dédiée.

Ce qui n'est PAS réglé ici (§ 3) : quand `economies_annuelles` vient de `result.savings`, le PDF impose une économie qui n'est pas celle du bloc horaire de l'écran, et l'impose aux deux options. C'est un écart de provenance, sans borne, et l'arrondi n'y peut rien. À ouvrir en tâche.
