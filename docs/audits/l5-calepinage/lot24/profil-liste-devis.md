# Profil — liste des devis lente (ACAL866), pile de revue l5t

Lecture seule. Pile locale seulement (API 127.0.0.1:8041, conteneur `l5t-django`, code servi `b41ddcea3` = main
SANS `origin/lot24/liste-devis`). Aucune écriture en base (chaque rejeu dans `transaction.atomic()` + `SET TRANSACTION
READ ONLY` + rollback), aucun conteneur touché. **Mesure pessimiste** : un autre agent simule un calepinage sur la même
pile (`l5t-django` à 86 % CPU, load 5,6 sur 8 cœurs au moment de la mesure : `docker stats`, `/proc/loadavg`) ; les
temps varient de ±20 % d'un passage à l'autre. Aucun montant, nom ni référence ci-dessous.

Données de la pile : 631 devis visibles (`count` de l'API) ; 639 calepinages en base dont 26 devis liés directement ;
colonne `calepinage_calepinage.resultat` (jsonb) = 364 Ko en moyenne compressés (`pg_column_size`), ligne max 647 Ko.
Ces calepinages ont été créés par les relecteurs/agents après l'import : la proportion de devis « conçus » sur la page 1
(14 / 25) n'est PAS forcément celle de la production.

## 1. Appel réel de l'écran (curl, cookie de session `anon_admin`)

Paramètres de l'écran : `frontend/src/pages/ventes/DevisList.jsx:403-410` → `{page, page_size: 25, actifs: 1}`
(`showSuperseded` = `false` par défaut, l. 379), tri par défaut, forme légère.

| Requête | HTTP | time_total |
|---|---|---|
| page=1, page_size=25, actifs=1 (×3) | 200 | 29,68 s · 23,72 s · 26,93 s |
| page=2, page_size=25, actifs=1 | 200 | 11,53 s |
| page=1, page_size=50, actifs=1 | 200 | 26,58 s |
| page=1, page_size=25 (sans actifs) | 200 | 23,07 s |

Page 50 ≈ page 25 : le coût n'est pas proportionnel au nombre de lignes, il suit le nombre de lignes PORTÉES PAR UNE
CONCEPTION (les 25 premières en contiennent 14, les suivantes presque aucune ; page 2 = 11,5 s).

## 2. Rejeu de la vue dans le conteneur

`DevisViewSet.as_view({'get':'list'})` + `APIRequestFactory(HTTP_HOST='127.0.0.1')` + `force_authenticate(anon_admin)`,
sous `CaptureQueriesContext` et `cProfile`, à l'intérieur de `core.request_cache.request_scope()` (le middleware
`core.request_cache.RequestConfigCacheMiddleware` est actif en HTTP, `erp_agentique/settings/base.py:417` ; sans lui le
shell surcompte : 849 requêtes au lieu de 474). Script : scratchpad `prof.py` (hors dépôt).

| Passage (page 1, 25 lignes sauf mention) | total | requêtes | SQL | Python (≈ total − SQL) |
|---|---|---|---|---|
| scope requête, à chaud | 21,46 s | 474 | 5,47 s | 15,99 s |
| idem sous cProfile | 28,10 s | 469 | 4,63 s | 23,47 s |
| scope + bloc `servi_lu_une_fois` (cœur de la branche lot24) | 17,13 s | 469 | 4,72 s | 12,41 s |
| page 2 | 8,46 s | 206 | 2,90 s | 5,56 s |
| page 1, taille 50 | 24,48 s | 662 | 5,29 s | 19,19 s |

SQL ≈ 20-25 % du temps ; Python ≈ 75-80 %. Le temps SQL lui-même est concentré sur une forme (ci-dessous).

### 10 formes SQL les plus répétées (page 1, scope requête)
| n | temps | forme |
|---|---|---|
| 50 | 0,10 s | `SELECT 1 FROM stock_produit JOIN stock_fichetechnique … type_fiche = ? AND NOT is_archived` (exists) |
| 40 | 0,21 s | `SELECT ventes_devis.* WHERE id = ?` (relecture unitaire du devis, `ventes/selectors.py::get_devis_by_pk` 39×) |
| 39 | 0,10 s | `SELECT calepinage_parametrescalepinage.*` |
| 28 | **1,68 s** | `SELECT calepinage_calepinage.*` (ligne complète, `resultat` compris) |
| 28 | 0,07 s | `SELECT parametres_tariffsettings.*` |
| 26 | 0,09 s | `SELECT stock_produit.*` |
| 26 | 0,07 s | `SELECT stock_fichetechnique.*` |
| 18 | 0,07 s | `SELECT crm_lead.*` |
| 18 | 0,03 s | `SELECT crm_client.*` |
| 16 | **0,81 s** | `SELECT calepinage_calepinage.*` (seconde forme) |

→ 44 lectures de la ligne calepinage complète pour 14 calepinages (≈ 3 par ligne conçue) = 2,5 s de SQL, puis le
décodage JSON de `resultat` : `json.decoder.raw_decode` 9 094 appels, **5,55 s tottime** (1ʳᵉ fonction en temps propre),
`compiler.apply_converters` 6,12 s cumulé.

### 15 fonctions les plus coûteuses (temps cumulé, page 1 sous cProfile, 28,04 s)
| appels | cumulé | par appel | fonction |
|---|---|---|---|
| 25 | 25,61 s | 1,02 s | `ventes/quote_engine/builder.py:2610 display_totals` (← `serializers.py:660 get_total_affiche` → `:646 _display`) |
| 25 | 25,61 s | 1,02 s | `quote_engine/builder.py:493 build_quote_data` |
| 25 | 23,47 s | 0,94 s | `quote_engine/etude_chiffrage.py:333 chiffrer_etude` |
| 25 | 23,31 s | 0,93 s | `etude_chiffrage.py:288 _productible_canonique` (appelé l. 455) |
| 25 | 23,31 s | 0,93 s | `ventes/horaire/productible_pose.py:161 diagnostic_base_de_production` |
| 16 | 22,64 s | 1,42 s | `productible_pose.py:143 _servi_du_brouillon` |
| 16 | 22,59 s | 1,41 s | `calepinage/selectors_devis.py:118 productible_pose_servi` |
| 14 | 19,86 s | 1,42 s | `calepinage/services/electrique.py:1687 resultat_calepinage` (via `selectors.py:1590 resultat_servi`) |
| 38 | 16,08 s | 0,42 s | `calepinage/services/pret_a_envoyer.py:70 enveloppe` |
| 14 | 13,77 s | 0,98 s | `calepinage/services/electrique.py:1348 conception_du_calepinage` |
| 14 | 12,50 s | 0,89 s | `calepinage/services/electrique.py:1074 resoudre_materiel` |
| 34 | 11,66 s | 0,34 s | `calepinage/services/equipements.py:224 materiel_de_la_conception` |
| 14 | 10,99 s | 0,79 s | `ventes/selectors_conception.py:49 conception_courante` |
| 14 | 10,06 s | 0,72 s | `selectors_conception.py:274 _perimee` → `:238 _empreinte_des_entrees` |
| 28 | 6,62 s | 0,24 s | `calepinage/selectors.py:437 calepinage_detail` (via `ventes/selectors_calepinage.py:115`) |

Suivent : `conception/porte_calepinage.py:406 designations_du_calepinage` 14× 5,81 s ; `conception/moteur.py:150
consommation_imposee` 14× 3,00 s ; `calepinage/selectors.py:709 calepinage_du_devis` 16× 2,32 s ;
`calepinage/services/simulation.py:573 empreinte_simulation` 14× 1,37 s.

### Chiffrage et simulation par ligne
- `build_quote_data` → `chiffrer_etude` : **1 fois par ligne** (25/25), 0,94 s par appel en moyenne.
- `productible_pose_servi` : 16 fois (une par brouillon de niveau ≥ 15), 1,41 s par appel ; dont
  `resultat_calepinage` 14 fois (une par brouillon porté par une conception), **1,42 s par appel = 71 % du temps total**.
- Aucune simulation horaire n'est RELANCÉE : `_simulation_servie` 14× 0,38 s cumulé, `etat_simulation_automatique`
  14× 0,09 s. Le coût est la RELECTURE : recalcul de l'empreinte des entrées de la conception (`_perimee`, 0,72 s/ligne),
  résolution du matériel, désignations, consommation imposée, et ~3 chargements de la ligne calepinage avec son
  `resultat` JSON (~0,4-0,5 s/ligne de SQL + décodage).
- Aucun appel n'est répété pour une même ligne : 16 `_servi_du_brouillon` pour 16 brouillons concernés.

## 3. Conclusion

**(b) un calcul Python par ligne**, aggravé par du SQL lourd par ligne (pas un N+1 de petites requêtes) :
pour afficher `total_affiche` / `nb_options`, `serializers.py:646 _display` lance le moteur complet du document
(`builder.py:2610 display_totals` → `build_quote_data`, même avec `_totaux_seuls=True`), dont `chiffrer_etude`
(`etude_chiffrage.py:455 _productible_canonique`) relit, pour chaque brouillon conçu, tout le résultat servi du
calepinage (`calepinage/services/electrique.py:1687 resultat_calepinage`) — y compris le contrôle de péremption de la
conception (`ventes/selectors_conception.py:238 _empreinte_des_entrees`) et le décodage du jsonb `resultat` (~364 Ko
compressés par ligne, lu ~3 fois). Le temps est donc proportionnel au nombre de lignes conçues de la page (~1,4 s
chacune), pas au nombre de requêtes.

**Correctif `origin/lot24/liste-devis` : gain non significatif.** Mesuré : son bloc `servi_lu_une_fois` autour de la
vue donne 469 requêtes au lieu de 469-474 et 17,1 s contre 21,5 s, écart dans le bruit de la pile chargée (le même
passage sans bloc a donné 19,8 s à 28,1 s). Raison : le servi n'est déjà lu qu'UNE fois par ligne (16 appels pour 16
brouillons), le mémo n'a rien à dédupliquer. `_poser_poses_absentes` (non rejoué : code de branche non servi) ne vise que
les brouillons de niveau 15 SANS conception : ici 2 lignes (16 − 14) × `calepinage_du_devis` 0,145 s ≈ **0,3 s au plus**
sur 21 s. Il ne touche pas les 14 lignes conçues qui font ~20 s.

**Pour passer nettement sous 2 s par page** (par ordre d'effet) :
1. `ventes/quote_engine/etude_chiffrage.py::chiffrer_etude` (l. 455) — sur le chemin liste (`_totaux_seuls=True`), ne
   pas appeler `_productible_canonique` / `productible_pose.base_de_production` si `display_total`,
   `display_total_multi` et `nb_options` n'en dépendent pas. À PROUVER d'abord : test de parité sur les 631 devis de la
   pile (totaux liste avec et sans le court-circuit = totaux du document `build_quote_data` complet, au centime). Effet
   attendu : −20 s sur la page 1 mesurée (≈ 1,5-2 s restants : page 2 sans conception = 8,5 s dont ~5 s de Python
   moteur ⇒ point 3 nécessaire aussi).
2. Si les totaux dépendent de la pose réelle : un chemin « liste » dans `calepinage/services/electrique.py::
   resultat_calepinage` qui lit le résultat rangé sans `resoudre_materiel` → `selectors_conception.py::_perimee`
   (0,72 s/ligne : la péremption n'a rien à faire dans une lecture de liste), et des lectures de
   `calepinage_calepinage` avec `.defer('resultat')` là où le JSON n'est pas lu (`calepinage/selectors.py:437
   calepinage_detail`, 28×), plus un mémo par requête de la ligne calepinage (44 chargements pour 14 calepinages).
3. Reste ~0,3-0,4 s/ligne de moteur hors étude (page 2 : 25 lignes, 206 requêtes, 8,5 s) : `display_totals` devrait
   lire les totaux rangés du devis (`total_ttc` / totaux d'options) pour les devis non brouillons (figés), et ne
   rejouer le moteur que pour les brouillons — ou ranger le `display_total` à l'enregistrement du brouillon. Décision
   règle #4 (chiffre affiché = document) à trancher par le fondateur.

## Non couvert
- `_poser_poses_absentes` de la branche non exécuté (code non servi sur la pile ; gain borné par calcul ci-dessus).
- Pas de mesure sur une pile au repos ; pas de mesure de production (interdit). La part de devis conçus de la
  production peut différer.
- La synthèse d'en-tête (`/ventes/devis/synthese/`, appelée en parallèle par l'écran) n'a pas été mesurée.
