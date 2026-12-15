# Critique lot 25 (f) — listes à blanc ACAL2059 / 2061 / 2065 et économie du plan (témoignage)

Vérificateur en lecture seule, 15/12/2026. Dépôt lu : `suspicious-pasteur-9b857a` après `git fetch -q origin`, lecture par `git show` / `git grep` sur
`origin/lot25/listes-a-blanc` (82b44711c, 754d110ed, f75d4b50e) et `origin/lot25/economie-plan-restes` (a23773b6d, 885c5aa28).
Django absent de l'hôte, Docker arrêté : AUCUN test exécuté, AUCUNE commande lancée. Tout ce qui suit vient de la lecture du code ;
ce qui dépend de l'exécution est marqué NON VÉRIFIÉ.

## A) `origin/lot25/listes-a-blanc`

Fichiers (git diff --stat origin/main...) : `apps/ventes/management/acal_dryrun_commun.py` (+258), `management/commands/acal_dryrun_{inclinaison_20,pdf_lot10,niveau_15_seul}.py`, 3 tests.

### A1. Lecture seule garantie dans le chemin du rendu — ok (avec deux restes hors base, FACULTATIF)
- `acal_dryrun_commun.py::lecture_seule` : `transaction.atomic()` + `SET TRANSACTION READ ONLY` (PostgreSQL) + `set_rollback(True)` dans un `finally`. `::rendre_sans_ecrire` : un `atomic()` (point de sauvegarde) par devis, annulé d'office.
- Écritures en base dans le chemin : `git grep` de `.save(|.update(|objects.create|get_or_create|bulk_|.delay(|apply_async|on_commit|storage.save` sur `quote_engine/`, `etude.py`, `etude_horaire.py`, `domain/inclinaison*`, `domain/etude*` : AUCUNE occurrence dans `quote_engine/`. Écriture trouvée plus bas : `parametres/models_tariff.py::TariffSettings._charger` → `get_or_create(company=…)`, appelée par `etude_horaire.py::_reglages_tarifaires` (l.1784-1811) et `parametres/selectors.py::residential_tranches_for` (l.276-281), toutes deux sous `except Exception` (repli dégradé). Sous READ ONLY, pour une société SANS ligne `TariffSettings`, l'INSERT est refusé DANS le point de sauvegarde de `get_or_create` (la transaction reste utilisable), l'erreur est avalée, le rendu suit la grille nationale. Effet : identique pour avant / témoin / après, donc la comparaison reste juste ; le chiffre absolu peut différer du rendu de production pour cette société seulement. Le devis n'est PAS compté « impossible ». FACULTATIF.
- Celery : aucun `.delay`/`apply_async` dans `quote_engine/` ; les `on_commit` éventuels tombent avec le rollback. Fichiers : `tempfile` n'apparaît que dans `builder.py::generate_premium_devis_pdf` (l.2806, 2933) et `generate_devis_premium.py::_render_premium_pdf` (l.4001), qu'aucune des trois commandes n'appelle (elles s'arrêtent à `build_quote_data` / `render_html_for` / `agricole.pages.build_html`). Aucun PDF rangé, aucun MinIO.
- Hors base, restes : cache système PVGIS (`parametres/pvgis_profils.py::_cache_ecrire` l.1276, verrou `cache.add` l.1540, `ventes/etude.py` l.242/270) et APPEL RÉSEAU PVGIS possible (`urlopen` l.1305) quand une série à 20° n'est pas en cache (ACAL2061). Le cache est nommé dans la docstring, l'appel réseau ne l'est pas. Données publiques, sans effet sur un devis. FACULTATIF.
- Mémos posés sur l'instance (`calepinage_options.py` l.926 `_MEMO_CAPACITE`, `dimensionnement_devis.py` l.222 `_MEMO_PLAFOND_PHYSIQUE`) : géométrie et contenance seulement, sans dépendance à l'angle ni au niveau. `inclinaison_residentielle.py::plan_de_la_passe` remet l'attribut en sortie. Aucun mémo ne fige avant → après.

### A2. `SET TRANSACTION READ ONLY` et le point de sauvegarde par rendu — ok (sémantique PostgreSQL, NON EXÉCUTÉ)
- PostgreSQL (`check_transaction_read_only`) ne refuse que le passage EN lecture-écriture (« must be set before any query », « inside a read-only transaction ») ; le passage EN lecture seule est accepté à tout moment : après une première requête, et dans une sous-transaction.
- Dans un `TestCase` (déjà en transaction), le `atomic()` de `lecture_seule` est un SAVEPOINT. Le `SET TRANSACTION` y est local, et `ROLLBACK TO SAVEPOINT` (le `set_rollback`) remet la valeur précédente. Le test suivant et le teardown ne restent donc pas en lecture seule. CI = PostgreSQL (`settings/base.py` l.487, `.github/workflows/ci.yml`). Je ne vois pas de rouge en CI, mais aucun test n'a été lancé : NON VÉRIFIÉ.
- En production, le `atomic()` extérieur est une vraie transaction : READ ONLY y est posé au premier ordre, et les savepoints par rendu l'héritent.

### A3. Un rendu qui tente d'écrire compte « impossible » sans casser les suivants — ok (si l'erreur remonte)
- `Bilan.comparer` : `rendre_sans_ecrire(lambda d=devis: comparateur(d))` dans `try/except Exception`. Le savepoint est annulé à la sortie en erreur, le devis va dans `impossibles`, la boucle continue.
- Si l'écriture est AVALÉE par le rendu, le devis n'est pas compté impossible (voir A1, `TariffSettings`). Une écriture avalée SANS point de sauvegarde laisserait le reste du rendu de ce devis en transaction avortée. Le savepoint de `rendre_sans_ecrire` la répare pour le devis suivant, mais la liste de ce devis-là ne serait pas fiable. Je n'ai trouvé aucun cas concret sur le chemin lu (le seul cas trouvé passe par `get_or_create`, qui a son savepoint). FACULTATIF.

### A4. Les devis signés électroniquement ne sont jamais rendus — ok
- Critère : `devis_du_perimetre` annote `Exists(DevisSignature.objects.filter(devis=OuterRef('pk')))`. C'est la ligne OneToOne `related_name='signature'` (`models.py` l.1487-1510), le critère « porte une `DevisSignature` / `devis.signature` » des textes ACAL2059 et ACAL2061. Une preuve remplacée (`DevisSignatureArchivee`) n'existe qu'à côté d'une seconde `DevisSignature` (`models_preuves.py` l.201-205).
- `Bilan.trier` range le devis signé dans `signes` AVANT `comparer` : il n'est jamais passé au moteur. Les tests `test_signe_jamais_candidat_ni_rendu` le vérifient sur `faux.call_args_list` (×3).

### A5. ACAL2061 `acal_dryrun_inclinaison_20` — PARTIEL
- Le pli fonctionne : `coupure_11_pliee` remplace `regles_calcul.inclinaison_20_ouverte`, que `angle_suppose_du_devis` appelle par son nom global dans le même module (`regles_calcul.py` l.612-616). `git grep` ne trouve aucun autre module qui importe `inclinaison_20_ouverte` par son nom. Les trois lecteurs (`inclinaison_etudes.py`, `inclinaison_residentielle.py`, `etude.py`) passent par `angle_suppose_du_devis`, donc par le pli.
- MANQUE (texte de la tâche, Then) : « avec référence, société, avant / après et l'écart en pourcentage ». La commande n'imprime avant → après que sous `--detail` (`Bilan.imprimer` l.249-251), et JAMAIS d'écart en pourcentage. Le fondateur doit trancher sur « jusqu'à environ 2 % » ; la liste n'en donne pas la mesure.

### A6. ACAL2059 `acal_dryrun_pdf_lot10` — ok, avec un manque mineur
- Candidats : `est_marque`, non signés. Trois rendus HTML en mémoire (marque lue, témoin, marque retirée de `etude_params` sur l'instance). Les lecteurs réels `legacy_onepage._totaux_et_historique` (l.149) et `agricole/pages.py` (l.547) lisent `data['etude']`, une copie de `devis.etude_params` (`builder.py` l.2515). Le retrait en mémoire atteint donc le rendu.
- Mineur (Then) : « ce qui change : adresse / téléphone / liste du point d'eau ». La commande nomme le DOCUMENT (« document une-page », « document agricole complet »), sans séparer l'adresse du téléphone.
- FACULTATIF : `html_une_page` n'appelle ni `poser_regles_du_rendu` ni `format_langue`, que `generate_premium_pdf` appelle (l.3505-3509). Le défaut touche avant et après de la même façon, donc la comparaison reste valable.

### A7. ACAL2065 `acal_dryrun_niveau_15_seul` — ok
- Le niveau 15 est posé en mémoire : `etat_en_memoire(devis, regles_calcul=15)` (setattr, puis restauration). `build_quote_data` lit le niveau sur l'instance (`regles_au_moins(devis, …)`, `calcul_corrige(devis)` l.493-517) et ne relit jamais le devis. La relecture `Devis.objects…get(pk=devis_id)` de `builder.py` l.2838 est dans `generate_premium_devis_pdf`, que la commande n'appelle pas. La commande n'appelle pas `rafraichir_etude_horaire_devis`.
- Then respecté : la liste porte TOUS les candidats (`liste=bilan.candidats`) avec référence, société, statut et niveau, plus les comptes par statut et par niveau, les « déjà au niveau 15 ou plus » et les signés.
- FACULTATIF : ACAL2063 et ACAL2064 (`@after`) sont encore ouverts sur `main` (`PLAN_AUDIT_MOTEUR.md` l.444 et 446, `[ ]`). La liste montrée au fondateur devra être rejouée après eux. Les brouillons sont candidats (choix « lecture la plus large », statut imprimé), alors que D-ACAL-181/185 nomme envoyés, acceptés, refusés et expirés.

### A8. `acal_dryrun_commun.py` placé dans `management/` — ok
- `apps/ventes/management/__init__.py` existe (`git ls-tree`), donc le module est importable sous `apps.ventes.management.acal_dryrun_commun`. Django ne cherche ses commandes que dans `management/commands/` : le module n'est pas pris pour une commande.

### A9. Tests — à la lecture, sans rouge attendu ; portée limitée (FACULTATIF)
- Les trois tests remplacent `build_quote_data`, et pour le PDF aussi les deux rendus HTML. Le vrai chemin de production n'est donc jamais rendu : rien ne prouve, par un test, que le vrai moteur change bien `prod_kwh` à 20° pour un devis envoyé sans production rangée. Il faut un essai réel, sur une copie, avant de montrer la liste : NON VÉRIFIÉ.
- `assertFalse(recalcul.called)` (niveau 15) ne garde que le mutant « la commande appelle elle-même `rafraichir_etude_horaire_devis` » : avec le moteur remplacé, aucun autre chemin ne peut l'appeler.
- `builder_qui_ecrit` sous PostgreSQL : l'UPDATE est refusé, le devis compte impossible, l'instantané ne bouge pas. Le test reste vert (il n'asserte pas les comptes).

## B) `origin/lot25/economie-plan-restes`

### B1. Contestation « on supprime à tort une économie horaire juste » — FAUX
- `etude_params['economies_annuelles']` est DÉRIVÉE, propriétaire CALEPINAGE (`etude_schema.py` l.281). Le navigateur ne peut plus l'écrire : refus 400 (`etude_schema.py` l.192, `serializers.py` l.1176-1190).
- Le moteur horaire n'écrit pas cette clé de premier niveau. `git grep` ne trouve qu'une seule affectation, `etude_chiffrage.py` l.689, sur la COPIE rendue `_etude_rendue`. L'économie horaire vit dans le bloc `etude_horaire`.
- Une économie rangée sur un devis marqué `production_source == 'calepinage'` vient donc d'une ancienne synchro du plan, puisque `cles_etude_du_layout` ne la range plus depuis le lot 24 (`etude_schema.py` l.520-560).
- Le PDF l'écarte déjà sous la MÊME condition (`etude_chiffrage.py` l.360-372). Le sélecteur s'aligne sur ce que voit le client.
- D-ACAL-256 (sur `origin/main`, `decisions.yml` l.7588-7598) : `retiree_calcul_horaire` ; « 0 devis concerné sur 619 » en production.
- Note : la branche n'est pas rebasée sur `main` (`merge-base --is-ancestor` faux) ; la décision citée n'y est donc traçable qu'après la fusion.

### B2. L'appelant supporte `None` — ok
- `adsengine/backlog.py::evaluate_testimonial_eligibility` (l.184-212) ne lit que `signed`.
- `::_build_testimonial_brief` (l.226-250) : `if economie:` OMET le fait (règle « fait absent omis, jamais 0 ») et renvoie `economie_annuelle: None`.
- `adsengine/tests/test_testimonial_brief.py` (l.59) remplace le sélecteur : non touché.

### B3. Tests ajoutés — ok à la lecture
- `test_pub_growth_selectors.py::FaitsTemoignageEconomieHoraireTests` : l'import `apps.ventes.selectors.faits_temoignage_devis` est réexporté (`selectors.py` l.34, l.1785) ; `Company`, `Client`, `Decimal`, `MONTH` sont importés (l.9-24).
- Les trois cas sont justes : marqué → None ; seule `savings` → None ; `saisie` → 15000.0. Le cas `saisie` est synthétique (aucun écrivain ne pose « saisie », `etude_schema.py` l.512-514) mais il exerce la branche non marquée.
- FACULTATIF, jumeau hors diff : pour le C&I, le PDF retire toute économie rangée (`etude_chiffrage.py` l.348-353, `_mode_ci`) mais le sélecteur la sert encore. C'est un comportement antérieur. Autre amélioration possible : lire l'économie du bloc `etude_horaire` plutôt que rendre None.

## Comptes
- ok : 10 (A1, A2, A3, A4, A6 hors mineur, A7, A8, B1 « faux », B2, B3). Partiel : 2 (A5, A6 mineur). Régression : 0. Non fait : 0.
- NON VÉRIFIÉ : exécution des tests (Django et Docker absents) ; rendu réel par `build_quote_data` sur des devis réels.

A REPRENDRE: 1. backend/django_core/apps/ventes/management/acal_dryrun_commun.py:249 (`Bilan.imprimer`) et commands/acal_dryrun_inclinaison_20.py — imprimer par défaut, pour ACAL2061, avant → après ET l'écart en pourcentage des figures numériques qui changent (prod_kwh, économies, retour), comme le demande le Then de la tâche ; 2. backend/django_core/apps/ventes/management/commands/acal_dryrun_pdf_lot10.py:93 (`comparer`) — mineur : nommer ce qui change (adresse / téléphone / liste du point d'eau), pas seulement le document.
