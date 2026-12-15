# Critique — `origin/lot24/liste-devis` (tête 089f10c65), ACAL866 (b) liste des devis 20,7 s

Lecture seule. Diff : `git diff origin/main...origin/lot24/liste-devis` = 2 fichiers, +101 lignes
(`apps/ventes/views/devis.py` +58, `apps/ventes/tests/test_yopsb13_devis_query_budget.py` +43), 1 commit 089f10c65.
**Django non installé : aucun test joué.** Seul outil exécuté : `lint-imports` sur un `git archive` de la branche.
Note : le mémo vit dans `apps/ventes/horaire/productible_pose.py` (pas `quote_engine/horaire/`), même app que la vue.

## 1. Justesse des chiffres — ok (par lecture, cas par cas)

Condition posée (`views/devis.py::_poser_poses_absentes`) : devis de la page, `company_id == user.company.pk`, statut
brouillon, `superseded_by_id` vide, `regles_au_moins(devis, REGLES_POSE_REELLE_2111)`, ET pk absent de
`calepinages_actifs(company).filter(devis__in=…)` ∪ `calepinages_actifs(company).filter(variantes__devis__in=…)`.
Chemin réel : `productible_pose.py::_servi_du_brouillon` → `calepinage/selectors_devis.py::productible_pose_servi` →
`selectors.py::_calepinage_lisible_pour_devis` → `selectors.py::calepinage_du_devis` (l. 709) : `None` dès que
`calepinage_du_devis` rend `None`.

| Cas | `calepinage_du_devis` | `_poser_poses_absentes` | Verdict |
|---|---|---|---|
| Calepinage archivé seul | `calepinages_actifs` l'exclut (`archive_le__isnull`) → `None` | même sélecteur → posé `None` | identique |
| Devis porté par une variante | `_variante_du_devis` (variante.company=company, calepinage actif) → trouvé | `variantes__devis__in` sur actifs, SANS filtre société de la variante → exclu (plus large) | identique (doute ⇒ chemin unitaire) |
| V1 remplacée (`superseded_by`) | suit la chaîne vers V2 | exclue des candidats | identique (chemin unitaire) |
| V2 sans lien propre | la chaîne ne remonte jamais vers V1 → `None` | posé `None` | identique |
| Lié par le lead seulement | `calepinage_du_devis` ne lit jamais le lead → `None` | posé `None` ; `_base_du_plan_rangee` (ADEV155) reste calculé APRÈS le mémo dans `diagnostic_base_de_production` (lit `etude_params`, aucune requête) | identique |
| Niveau < 15 | `diagnostic_base_de_production` sort avant `_servi_du_brouillon` | exclu | sans effet |
| Non brouillon | `_base_rangee` (bloc figé), jamais le servi | exclu | sans effet |
| Brouillon C&I niveau 15 | `base_etude_ci` → même `_servi_du_brouillon` ; le servi ne dépend pas du marché | posé `None` si sans conception | identique |
| Lecture en échec | — | `except` → `return` sans rien poser | chemin unitaire |

Clé posée `(pk, company.pk)` = clé lue `(devis.pk, devis.company.pk)` puisque `company_id == company.pk` est exigé.
`setdefault` sur un mémo vide (pagination avant sérialisation) : n'écrase rien. Aucun chiffre de liste ne peut
différer du document par ce correctif. `_comparer_au_document` lit `build_quote_data` hors bloc : comparaison
indépendante du mémo.

## 2. Fuite du mémo — ok

`productible_pose.py::_SERVI_MEMO` = `contextvars.ContextVar(default=None)` ; `servi_lu_une_fois` fait
`set({})` puis `reset(jeton)` dans un `finally` (exception comprise). `DevisViewSet.list` ouvre le bloc autour de
`super().list()`, qui évalue `serializer.data` (ReturnList, avide) dedans ; le rendu ultérieur ne relit pas le mémo.
Clé `(devis.pk, company.pk)` ; candidats bornés à `request.user.company`. Un worker Celery n'entre jamais dans
`list` ; hors bloc, `memo is None` ⇒ la fonction sort. Aucune relecture possible par une autre requête ou société.
`DevisViewSet` n'hérite pas d'`ETagListMixin` (aucun `etag` dans `views/devis.py`) : pas de `list` concurrente.

## 3. Frontière — ok (lint) ; réserve de conception

`cd <archive>/backend/django_core && lint-imports` → `Contracts: 22 kept, 0 broken.`
ventes importe `apps.calepinage.selectors.calepinages_actifs` (sélecteur, autorisé). Réserve : ventes filtre
ensuite le queryset sur les champs du modèle calepinage (`devis`, `variantes__devis`, related_name vérifié
`calepinage/models` l. 368) : la règle « devis porté par une conception » est RECOPIÉE hors de
`calepinage_du_devis`. Un changement futur de ce sélecteur (ex. lien par lead) ne la suivrait pas, et le test ne
le verrait pas (§4). Mieux : un sélecteur `calepinage.selectors.devis_portes_par_une_conception(company, ids)` à
côté de `calepinage_du_devis`.

## 4. Test `test_brouillons_residentiels_niveau_15_requetes_constantes` — partiel

- Échouerait sans le correctif : oui (lecture). Sans pose, chaque brouillon ajouté relit
  `calepinage_du_devis` : 1 requête calepinage + 1 `_variante_du_devis` + 1 `get_devis_by_pk` (`Devis.objects.filter(pk).first()`)
  ⇒ +30 requêtes entre 2 et 12 lignes.
- Compare aux chiffres du document : oui, mais seulement `lignes[:2]`, et uniquement des brouillons SANS
  calepinage (`_seed_residentiels`, `lead=False`) : le cas où poser `None` ne peut PAS diverger. Le côté dangereux
  (brouillon avec calepinage actif direct, porté par une variante, calepinage archivé, V1 remplacée) n'est jamais
  mis dans la même page : une condition trop large dans `_poser_poses_absentes` (ex. oubli des variantes)
  resterait verte.

## 5. Reste avoué et temps — non prouvé

- Pagination active : `core/pagination.py::StandardPagination` (50 par défaut, plafond 200) ; l'écran envoie
  `page_size: 25` (`frontend/src/pages/ventes/DevisList.jsx:90` `TAILLE_PAGE_DEVIS = 25`).
- Requêtes restantes par brouillon AVEC conception, une fois par requête grâce au mémo : lien direct ≈ 2
  (`calepinage_du_devis` + `get_devis_by_pk`) + ce que lit `resultat_servi` ; variante ≈ 4–5 (calepinage manqué,
  variante, `variante_portant_le_devis`, `get_devis_by_pk`…). Borne haute ≈ 125 requêtes pour 25 lignes toutes
  conçues ; ≈ 2 requêtes fixes pour une page sans conception.
- 20,7 s sur une page de 25 ≈ 0,8 s par ligne : trois requêtes par ligne ne l'expliquent pas ; le gain probable
  vient surtout du bloc `servi_lu_une_fois` (avant, chaque lecteur du servi — prix, entrées, étude, carte A/B —
  relisait la conception et recalculait `productible_pose_du_calepinage`). Aucun profil ni chronométrage sur la
  copie de production dans la branche : « passe sous 20 s » n'est ni démontré ni réfuté ici.

## FACULTATIF

- Course négligeable : un calepinage créé entre `paginate_queryset` et la sérialisation de la même requête n'est
  pas vu (la ligne affiche la ville jusqu'au rechargement suivant).
- `views/devis.py` lit l'attribut privé `productible_pose._SERVI_MEMO` (même app) ; une fonction publique
  `poser_servis_absents(cles)` dans `productible_pose` serait plus propre.
- Un bloc `servi_lu_une_fois` imbriqué (ex. `creation_auto.py:317`) remplacerait le mémo de la page : aucun appel
  de ce genre dans `list` aujourd'hui.

A REPRENDRE: 1. `apps/ventes/tests/test_yopsb13_devis_query_budget.py` après l. 505 : ajouter une page MIXTE (brouillon niveau 15 avec calepinage actif direct, brouillon porté par une variante, brouillon à calepinage archivé, V1 remplacée) et comparer CHAQUE ligne à `_comparer_au_document`, en plus du compte de requêtes. 2. ACAL866 : produire un chronométrage de la liste des devis telle que l écran la demande (`page=1, page_size=25, actifs=1`) sur la copie de production avant de clore (le code ne prouve pas le passage sous 20 s). 3. (souhaité) déplacer le prédicat de `views/devis.py::_poser_poses_absentes` (filtres `devis__in` / `variantes__devis__in`) dans `apps/calepinage/selectors.py` à côté de `calepinage_du_devis`.
