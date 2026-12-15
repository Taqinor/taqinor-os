# Critique 2 (adverse) — cloud/serveur-liste-devis, incrément e680565571..2f1b5f3e0f (ACAL2085)

Vérificateur en lecture seule. Worktree de la lane NON touché. Aucune référence de devis réelle, aucun montant,
aucun nom de client : les lignes sont désignées par les références de démo `CRIT-2085-0xx` (société A,
semis `crit-ld/scripts/crit_liste.py::Seed`) et `CRIT2-MIX-0xx` (société B, semis `crit2/scripts/crit2.py::SeedB`).

Arbres d'expérience (copies `git archive`, dans `/tmp/claude-0/s/407185961971/scratchpad/crit2/`) :
- `head` = 2f1b5f3e0f (tête de la branche) ; `e680` = e680565571 (avant l'incrément) ;
- `base` = wt-base HEAD d194537e62 (référence demandée) ; `e680q` = e680565571 + le fichier de test de la tête.
Bases : `test_erp_crit2` (expériences, semis A + B persistés) et `test_erp_crit2t` (modules de test), toutes deux
modèle **RAPIDE** (`clone-db.sh crit2` / `crit2t` → « OK … (modele RAPIDE) », `settings_rapide`). Base MIGRÉE : inexistante.
Scripts hors produit : `crit2/scripts/crit2.py` (SeedB, Dump2, Fuite), `crit2/scripts/comparer2.py` ; sorties dans `crit2/out/`.
Commun : `. env.sh ; export DB_NAME=erp_crit2 PYTHONPATH=<rapide>:<crit-ld/scripts>:<crit2/scripts> DJANGO_SETTINGS_MODULE=settings_rapide`.

## Mécanisme (lu dans le code de la tête)
- `calepinage/selectors.py::_PAGE` = `contextvars.ContextVar(default=None)` ; `page_de_liste()` le pose et le remet par
  `_PAGE.reset(jeton)` dans un `finally` ; ouvert seulement par `ventes/views/devis.py:379-381::DevisViewSet.list`
  (`with lignes_de_la_page(): return super().list(...)` : `serializer.data` est évalué DANS le bloc).
- Clés : `('parametres_calepinage'|'fuseau_du_profil'|'tou_pour', pk société)`, `(société, pk devis)`, `(société, label, pk)` ;
  `lu_pour_la_page` sert `copy.deepcopy`, `devis_lu_par_la_page` et la pièce météo `copy.copy`.
- Vidage : `oublier_lignes_lues` (post_save/post_delete Calepinage, CalepinageVariante, ParametresCalepinage) vide aussi `_PAGE`.
- Production (`docker-compose.prod.yml:130-136`) : gunicorn WSGI `--workers 3 --threads 4` (donc gthread) ; Celery en
  processus séparés ; aucun Django ASGI (le service uvicorn est `fastapi_ia`). Un ContextVar est propre à chaque fil :
  le mécanisme est sûr pour ce mode, à condition que le `finally` remette le bloc — prouvé ci-dessous, y compris sur un fil réutilisé.

## Point 1 — fuites : OK (aucun défaut)
Commande (tête) : `CRIT2_FUITE=…/out/fuite.jsonl python manage.py test crit2.Fuite --keepdb --noinput` →
« Ran 5 tests in 30.958s » « OK » — base RAPIDE. Journal `crit2/out/fuite.jsonl` :
- (a) même processus, page A (25 lignes) puis page B (18 lignes), fuseaux A/B rendus différents : page B == page B
  servie sans mémoire de page (mutant de test_q) : `b_egal_b_seule: true`, A idem (`a_egal_a_seule`, `a2_egal: true`) ;
  clés lues pendant la page B : uniquement société 26 (B) ; `lectures_de_A_pendant_B: []` ; après chaque page
  `{'page': None, 'lignes': None, 'en_liste': False, 'productible_seul': False}` ; dans UN bloc, `devis_lu_par_la_page(devis A, B)`
  = None, `calepinage_du_devis(devis A, B)` = None, fuseaux `('Africa/Casablanca', 'Europe/Paris')`, réglages A et B = lecture directe.
- (b) page, puis archivage du calepinage de MIX-002 et péremption de MIX-016 (`update`, SANS signal), puis page : lignes
  changées = exactement `MIX-002, MIX-016`, et la nouvelle page == page sans mémoire (`p2_egal_neutre: true`).
  Réglages du calepinage écrits par `update` entre deux blocs : `{}` → `{'crit2': 'nouveau'}` ; fuseau
  `Africa/Casablanca` → `Asia/Tokyo` ; barème TOU (lecture `tou_pour` espionnée) : `hc`,`hc` (même bloc) puis `hp` (bloc suivant).
- (c) `DevisListeSerializer.to_representation` lève à la 4e ligne : réponse « statut 500 », bloc ouvert au moment de
  l'exception (`page_ouverte_au_moment: true`), puis état tout à None/False et page suivante == page de référence ;
  fil de pool réutilisé (`ThreadPoolExecutor(1)`, exception puis requête normale) : `[[true, true], [true, true]]`.
- (d) après une liste dans le même fil : détail 200, `/proposal` 500 (MinIO absent : `EndpointConnectionError
  localhost:9000`, environnement), `GET …/resultat/` 200, tâche Celery `calepinage.simuler.apply()` SUCCESS :
  23 appels des lecteurs de page, `apres_sous_page: []` (aucun ne voit le bloc) ; deux `parametres_de_societe` hors page = 2 requêtes.
- (e) deux fils dont les blocs sont ouverts EN MÊME TEMPS (barrière) : T1 lit `T1,T1`, T2 lit `T2,T2` ; un fil lancé
  depuis un bloc voit `None` ; ASGI simulé (`asyncio.gather` de deux `sync_to_async`, entrelacés) : `R1,R1` / `R2,R2`.

## Point 2 — égalité des chiffres : OK, 0 écart
Commandes, dans chaque arbre `head`, `e680`, `base` : `CRIT_SORTIE=… python manage.py test crit_liste.Dump --keepdb --noinput`
(« Ran 1 test in 2.135s / 2.910s / 3.142s » « OK ») et `CRIT2_SORTIE=… python manage.py test crit2.Dump2 --keepdb --noinput`
(« Ran 1 test in 6.720s / 8.279s / 9.499s » « OK ») — base RAPIDE ; puis `comparer_crit.py` et `comparer2.py`.
- Page A de 25 lignes (poses fraîches servies, 13 brouillons nourris par la pose, lignes à deux options) :
  base→tête **25 lignes, 3730 champs, 0 écart** (218 → 37 requêtes) ; e680→tête 0 écart (146 → 37).
- Page MÉLANGÉE B (18 lignes : sans calepinage, archivé, périmé, deux variantes du MÊME calepinage (MIX-007/008),
  V1 remplacée sans calepinage qui retrouve celui de sa V2 (MIX-009→010), leads sans ville (MIX-002/003/008/017),
  pièces météo : ajoutée après simulation, comptée dans l'empreinte, à la corbeille, d'une AUTRE société sur le même
  object_id, retirée via `meteo_retirees`) : base→tête **18 lignes, 2719 champs, 0 écart** (225 → 47) ; e680→tête 0.
- Pagination `page_size=6` : pages 1/2/3 = 6/6/6 lignes, 912/909/898 champs, 0 écart (page 4 : 404 des deux côtés) ;
  `forme=complete` 4435 champs 0 écart ; tri `reference` / `-reference` sur A et B : 0 écart.
- Lecture groupée vs unitaire (SQL capturé, page B, tête vs e680) :
  groupée `WHERE archive_le IS NULL AND company_id = 26 AND devis_id IN (…18…) ORDER BY created_at DESC, id DESC` (+ JOIN société
  du `select_related`) ; unitaire `… AND devis_id = 147 ORDER BY created_at DESC, id DESC LIMIT 1`. Même `calepinages_actifs(company)`
  (`_CONDITION_ACTIF = {'archive_le__isnull': True}` seul ; aucune exclusion « corbeille » pour un calepinage, ni avant ni après),
  premier par devis = même ordre. Pièce météo groupée : mêmes filtres (company, content_type, `meteo/%`, NOT IN corbeille,
  `ORDER BY id DESC`), `object_id IN (…)` ; la ligne à `meteo_retirees` garde la requête unitaire (`NOT IN (5)`), visible dans le SQL.

## Point 3 — objets partagés : OK
- `lu_pour_la_page` sert une copie PROFONDE (réglages, fuseau, grille TOU) ; devis et pièce météo : `copy.copy`.
- Grep des mutations en place (`.sort( .pop( .update( setdefault ] = setattr`) dans `empreinte_de_la_selection`,
  `kwc_des_lignes`, `panneaux_et_watt_lu`, `heures_tarif_societe` : aucune (sortie vide).
- Test d'ordre (tête) : A `reference` vs `-reference` : 25 lignes, 0 écart ; B : 1 ligne en écart, MIX-010, champs
  `vente.versions[].*` seulement (aucun chiffre) — DÉJÀ PRÉSENT à l'identique sur `base` et `e680` (comparer2, « 1 écart »
  sur les deux), donc hors incrément (voir FACULTATIF).

## Point 4 — test_q et test_l : OK
- `test_q` rejoué sur `e680q` (code e680565571 + fichier de test de la tête) :
  `python manage.py test …LignesLuesUneFoisTest.test_q_… …test_l_… --keepdb --noinput` → « AssertionError: 231 != 59 »,
  « Ran 2 tests in 5.674s » « FAILED (failures=1) » ; tête : « Ran 2 tests in 4.813s » « OK » — base RAPIDE.
  Compte : `CaptureQueriesContext(connection)` autour de `self.api.get(...)` = TOUTES les requêtes de la page ;
  `assertEqual(len(capture_25…), len(capture_5…))` = égalité stricte ; mutant intégré ≥ 25 requêtes de plus, mêmes lignes.
- `test_l` : diff ligne à ligne contre `origin/lot25/liste-devis-3` (= e680, même md5 du corps) : +4 lignes (commentaire +
  `ligne = Calepinage.objects.get(pk=pivot.pk)`), `resultat_servi(pivot)` → `resultat_servi(ligne)` ; AUCUNE assertion
  modifiée. Rouge d'origine sur e680 : « AssertionError: 0 not greater than or equal to 1 », « Ran 1 test in 0.374s »
  « FAILED » ; test corrigé sur le CODE e680 (`e680q`) : vert → défaut du test, pas du code.
  Explication exacte : `calepinage/services/devis_retenu.py::_lire_conception` relit `getattr(calepinage, _MEMOIRE_CONCEPTION)`
  et fait `setattr(calepinage, _MEMOIRE_CONCEPTION, (cle, valeur))` — mémoire SUR l'instance.

## Point 5 — détail, simulation, PDF hors bloc : OK
- Requêtes par appel, e680 → tête et base → tête (Dump2) : détail des 18 devis B « toutes égales », 4517 champs 0 écart ;
  `GET …/resultat/` des 14 calepinages « toutes égales », 22880 champs 0 écart ; une simulation (enregistrée puis annulée)
  35 = 35 requêtes, résultat égal.
- Modules voisins : voir « Modules » ci-dessous.

## Point 6 — gardes : OK
- `lint-imports` (tête, backend/django_core) : « Contracts: 22 kept, 0 broken. »
- `python -I -m unittest discover -s apps/calepinage/tests -p test_imports_croises_ventes.py -t .` : « Ran 5 tests » « OK »
  (tête, e680, base).
- `flake8 --max-line-length=120` sur les 9 fichiers : aucune sortie ; `py_compile` OK.

## Modules voisins (point 5) — 25 modules importeurs du code modifié, tête ET e680565571
Liste : `crit2/out/mods.txt` (fuseau, météo fichier ×3, réglages société ×2, TOU/batterie ×2, selectors, budgets CALX390,
imports croisés, archivage, variante, révision, simulation ×2 ; ventes : calepinage_du_devis, qjr410, qjr225, amot9, yopsb13,
selector_calepinage, scenario_familles, qjr306, composition_source_unique). Base `test_erp_crit2t`, modèle RAPIDE :
`python manage.py test $(cat mods.txt) --keepdb --noinput --parallel 3`
- tête : « Ran 562 tests in 219.768s » « FAILED (failures=14) » ;
- e680565571 : « Ran 561 tests in 203.105s » « FAILED (failures=15) ».
Diff des ensembles d'échecs : seul `test_l` en plus sur e680 (corrigé par l'incrément) ; les 14 communs sont
`test_acal_meteo_fichier_fournisseur` (4) et `test_acal_meteo_fichier_retrait` (10) : `POST …/meteo-fichier/` →
« 500 non géré … EndpointConnectionError », « Could not connect to the endpoint URL: "http://localhost:9000/erp-pdf" »
= ENVIRONNEMENT (pas de MinIO), identiques sur la référence. Aucune régression attribuable à l'incrément.

## Verdicts
1. Fuite mémoire (requêtes, sociétés, exception, détail/proposal/Celery, fils/ASGI) : OK.
2. Égalité des chiffres : OK — page A 25 lignes / 3730 champs / 0 écart ; page mélangée 18 lignes / 2719 champs / 0 écart ;
   pages 2-3, tris, forme complète, détail (4517 champs), résultat (22880 champs), simulation : 0 écart. SQL groupé = unitaire.
3. Objets partagés / ordre : OK (seul écart d'ordre préexistant, sans chiffre, identique sur base et e680).
4. test_q (rouge 231 != 59 sans l'incrément, toutes les requêtes, égalité stricte) et test_l (préparation seule) : OK.
5. Détail / simulation / PDF hors bloc : OK au nombre de requêtes près (détail, résultat, simulation) ; PDF non mesuré (MinIO).
6. Gardes : OK.

« aucun chiffre servi ne change » = **PROUVÉ** (sur les cas semés ci-dessus, base RAPIDE).
Mémorisation = **SÛRE** (ContextVar remis en `finally`, société dans chaque clé, copies servies, gunicorn gthread).

## NON couvert
- Base MIGRÉE (inexistante dans cette session) ; données de production ; temps de réponse réels.
- `/proposal` (PDF) : 500 faute de MinIO, nombre de requêtes non comparé ; dépôt météo réel par l'API (MinIO) — la
  lecture groupée des pièces est couverte par des lignes `Attachment` semées directement (5 cas), pas par un dépôt.
- La divergence « B » de la lane (étapes sautées qui lèvent au détail) : hors de cet incrément, non rejouée.

## FACULTATIF (hors justesse)
- Budget « constant » seulement pour les lignes à calepinage DIRECT : page mélangée B, 6 lignes par page →
  21 / 43 / 26 requêtes (p2 porte les deux variantes et la V1 remplacée, relues ligne à ligne par le repli
  `_calepinage_du_devis_en_base`). La tâche dit « borné » ; test_q ne sème que des calepinages directs.
- Dans UN même bloc, une écriture sans signal (`QuerySet.update`, ou `CompanyProfile`/`TariffSettings`, non câblés)
  n'est pas revue (`reglages` 4e lecture = valeur d'avant l'`update`) ; sans effet : la liste est un GET qui n'écrit rien.
- Préexistant (base d194537e62 et e680 aussi) : `vente.versions` d'une V2 dépend de l'ordre de la page
  (tri `reference` : 2 versions, `-reference` : 1) — aucun chiffre, hors incrément.

A REPRENDRE: AUCUN
