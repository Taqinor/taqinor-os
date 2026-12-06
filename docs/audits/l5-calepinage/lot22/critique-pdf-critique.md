# Critique du pli « Fold lot22/pdf-critique » (9020b2704) — vérificateur, 06/12/2026

Lecture seule, worktree d'intégration `dev-lot22`. Commits : 222d270c4, 28278df4c, bbdbb11c5, fca8503ed.
AUCUN test Django lancé (Django absent du poste : `python -c "import django"` -> `ModuleNotFoundError`). Ce qui a tourné :

| Commande | Résultat |
|---|---|
| `python -m py_compile` des 6 fichiers produit modifiés | OK |
| `bash -n scripts/auto-deploy.sh` | OK |
| `lint-imports` (backend/django_core) | `Contracts: 22 kept, 0 broken.` |
| `python -m unittest -v scripts.tests.test_auto_deploy.AutoDeployTests.test_retour_arriere_efface_les_cles_en_service_du_cycle` | `Ran 1 test in 314.468s OK` |
| `python -m unittest -v -f scripts.tests.test_auto_deploy` | arrêt au 1er test : ERROR `test_backend_reste_sur_l_ancien_code_le_deploy_echoue [nul]` — `FileNotFoundError … \nul\bin` : « nul » est un nom de périphérique réservé sous Windows ; test du 18/11 (`git blame` 6d1b65dac1), étranger au pli |
| harnais `est_processus_serveur` (fonction extraite par `ast`, 23 argv) | voir § 1a |
| harnais `theme.warranties_for` / `drapeau_garanties_option_rendue` (modules factices pour `lignes_classement`, `logo`, `utils.options`) | voir § 3 |
| simulation de la ligne `DELETE` du retour arrière (psql factice, `sh -c` réel) | voir § 2 |

## Verdicts par commit

| Commit | Verdict | Motif |
|---|---|---|
| 222d270c4 (instant réel, script de déploiement) | **BON AVEC RÉSERVE** | mécanisme juste ; réserves mineures R1-R3 ci-dessous, aucune bloquante |
| 28278df4c (onduleur de l'option rendue, niveaux 1-2, prédicat public) | **BON** | |
| bbdbb11c5 (panneaux, performance, batterie de l'option rendue) | **BON** | cas résiduel connu (deux onduleurs dans l'option rendue) inchangé, voir § 3 |
| fca8503ed (test de l'empreinte) | **BON** | test seul, assertions réelles |

**Peut partir en production tel quel : OUI, à deux conditions** : (1) le déploiement passe par `scripts/deploy-prod.ps1`
(qui installe `auto-deploy.sh` d'`origin/main` AVANT de lancer la séquence, `scripts/deploy-prod.ps1` l. 37-39), jamais
par la minuterie ni par une copie de `/opt/autodeploy/auto-deploy.sh` restée ancienne ; (2) les tests Django touchés
(`test_moteur_garanties_co2`, `test_regles_calcul_nouveaux_rendus`, `test_regles_calcul_rendu_origine`) passent en CI :
personne ne les a exécutés, ni la lane ni ce vérificateur.

## 1. Instant réel du retrait des coupures (222d270c4)

**(a) Qui « sert ».** `apps/ventes/selectors_deploiement.py::brancher_mise_en_service` délègue à
`core/health.py::est_processus_serveur` (prédicat DÉJÀ en production : `core/apps.py` l. 57-58, marqueur de démarrage).
Harnais (argv réels) : vrai pour `/usr/local/bin/gunicorn …`, `gunicorn/__main__.py`, `celery … worker`, `celery … beat`,
`manage.py runserver`, `uvicorn` ; faux pour `manage.py migrate --noinput`, `migrate --check`, `collectstatic`,
`ranger_totaux_affiches`, `init_roles`, `dump_database`, `showmigrations --plan`, `shell`, `test`, `-c` (python -c),
`-` (python -), `pytest`, `celery inspect ping`, `celery status`, `celery shell`.
Commandes `manage.py` lancées par `scripts/auto-deploy.sh` AVANT `up -d` : `migrate --check` (l. 281, `run --rm`),
`dump_database` (l. 283), `migrate --noinput` (l. 291) — toutes « non serveur ». Après `up -d` : `ranger_totaux_affiches`,
`showmigrations`, `init_roles`, `publier_documents_meryem`, `rafraichir_pdfs_actes`, `seed_catalogue`, `python -`
(préchauffage), `python -c` (santé) — toutes « non serveur ». `collectstatic` tourne dans la commande du conteneur
(`docker-compose.prod.yml` l. 130-131) puis `gunicorn` : seul gunicorn pose la clé. Le `healthcheck` du conteneur est un
`python -c` : faux. Aucun faux positif trouvé.
Fenêtre `etape code` (git reset, code monté) -> `up -d` : gunicorn tourne en `--preload` (`docker-compose.prod.yml`
l. 134) ; un worker recyclé (`--max-requests`) est forké du maître et ne réexécute pas `ready()` : pas de pose anticipée.

**(b) Le récepteur.** `selectors_deploiement.py::marquer_mise_en_service` : alias ≠ `default` ignoré (base `replica`
du routeur analytique) ; `bulk_create([...], ignore_conflicts=True)` = `INSERT … ON CONFLICT DO NOTHING` (course entre
workers : le premier gagne, aucune erreur d'unicité) ; `DatabaseError` (table absente, base en lecture seule, droit
refusé) avalée, journalisée en WARNING, réessayée à la connexion suivante ; après une pose réussie (ou une clé déjà
présente) `connection_created.disconnect(dispatch_uid=…)` : coût = un INSERT par processus serveur. Le signal part
dans `connect()` avant que `transaction.atomic` ne marque son bloc (Atomic.__enter__ appelle `get_autocommit()` d'abord) :
pas de transaction de requête cassée. Le rôle RLS `app_rls` a INSERT sur toutes les tables (`backend/db/rls_roles.sql`
l. 49). Le test `test_seul_un_processus_serveur_pose_la_cle_a_sa_premiere_connexion` couvre branchement, alias, pose,
débranchement.

**(c) Imports et purge.** `lint-imports` : 22 contrats tenus, 0 cassé ; `ventes -> core` (sens permis). Purge des clés :
la SEULE suppression de `IdempotencyKey` est `core/idempotent_task.py::_acquire_db`, filtrée `cle=key` (la clé de la
tâche qui s'exécute) et `created_at < now - ttl` ; aucune tâche ne purge la table en masse (Grep `IdempotencyKey` hors
tests : 3 fichiers). Une tâche dont la clé vaudrait `en-service:ventes.retrait_coupures` n'existe pas. Pas de défaut grave.

**(d) Sans clé.** `instant_retrait_coupures` -> `None` (rien en cache) ; `regles_calcul.py::_signe_electroniquement_avant_retrait`
rend alors `True` pour toute signature électronique : tout devis e-signé garde l'ancien schéma (coupures 4 et 7) et
l'ancienne bande de garanties ; un devis non e-signé prend le rendu neuf. Côté prudent.

**(e) Migration 0166 supprimée.** `git merge-base --is-ancestor 59823aa7b origin/main` -> « NOT in origin/main » ;
`git ls-tree origin/main …/ventes/migrations/` s'arrête à `0165_regles_calcul_niveau_15.py` ; aucune migration du dépôt
ne cite `0166_marque` (le seul `0166` trouvé est la dépendance `stock.0166` de `stock/0167`). La pile de revue sert
`main` : 0166 n'a pas pu y être appliquée (non vérifié en base, Docker hors périmètre). `origin/main` lu localement
(dernier commit 9c9ec4a65, 06/12 03:05 UTC), sans `fetch`.

## 2. Script de déploiement (`scripts/auto-deploy.sh`, +9 lignes)

- `DEBUT_SERVICE` posé à l'étape `up`, sous `ok=1`, juste avant `$COMPOSE up -d` : après `migrate` (l. 291) et
  `git reset` (l. 296). Juste.
- `DELETE` du retour arrière (l. 578) : simulé avec un `psql` factice -> argument reçu exactement
  `DELETE FROM core_idempotencykey WHERE cle LIKE 'en-service:%' AND created_at >= '2026-12-06 03:48:11+00'` ; psql en
  échec -> seulement `log "AVERTISSEMENT…"`, `rb` inchangé, le retour arrière continue (Caddy rechargé ensuite). Script
  sans `set -e` (`set -uo pipefail`, l. 28) ; `${DEBUT_SERVICE:-}` non posé (échec avant `up`) -> rien n'est effacé,
  sans erreur `set -u`. Table `core_idempotencykey` (modèle `core.models::IdempotencyKey`, app `core`), colonnes `cle`
  (`CharField unique`) et `created_at` (`TimestampedModel`, `auto_now_add`, posé aussi par `bulk_create`). La colonne est
  `timestamptz` : le littéral `+00` compare juste. Horloge commune hôte/conteneurs.
- Copie du serveur : `deploy-prod.ps1` l. 37-39 réinstalle `/opt/autodeploy/auto-deploy.sh` depuis `origin/main` avant
  `systemctl start` ; `docs/claude-memory/deploy-manuel-1711.md` l. 48 (commande de secours) fait de même ; la
  minuterie est éteinte. Le premier déploiement tourne donc avec le NOUVEAU script. Si jamais l'ancien tournait : pas
  d'effacement au retour arrière -> la clé du cycle raté resterait, l'instant serait trop tôt de la durée entre ce cycle
  et le suivant (devis e-signés dans cet intervalle traités « après » : rendu neuf à la régénération). Probabilité
  nulle avec la procédure écrite.
- Cas limite dit par la lane (devis e-signé entre `DEBUT_SERVICE` et un retour arrière) : après effacement, il compte
  « avant » au déploiement suivant -> régénéré à l'ancienne bande ; son exemplaire signé (`signed_pdf_key`) a été rendu
  par le code neuf et n'est jamais re-rendu (`domain/pdf_signe.py::_rendre_si_scelle`, idempotent). Le document signé
  ne change pas : bon côté. Dernière e-signature en production : 24/11 (`reponses-fondateur-0612-c.md`).
- Test `test_retour_arriere_efface_les_cles_en_service_du_cycle` : exécuté, OK (ordre : `git reset` ancien puis
  restart nginx puis DELETE ; rien d'effacé si migrate échoue ou si le déploiement réussit).

Réserves (mineures, non bloquantes) :
- **R1** `auto-deploy.sh` l. 578 : le DELETE s'exécute même si l'`up -d`/`restart` du retour arrière a échoué
  (`rb=0`) ; si le code neuf servait encore, ses processus garderaient l'instant en cache mémoire
  (`_CACHE`) pendant que la base n'a plus de clé. Cas déjà « intervention manuelle » (journal « ROLLBACK … EN ÉCHEC »).
- **R2** `selectors_deploiement.py::marquer_mise_en_service` : base non inscriptible -> un WARNING à CHAQUE nouvelle
  connexion (CONN_MAX_AGE 60 s) jusqu'au succès : bruit de journal, pas une panne.
- **R3** le test `test_seul_un_processus_serveur…` passe `['python', '-c']`, forme que `sys.argv` n'a jamais (réel :
  `['-c']`) ; le harnais confirme que `['-c']` est bien faux. Couverture affaiblie, pas un défaut produit.

## 3. Garanties du PDF (28278df4c, bbdbb11c5, fca8503ed)

- Source unique : `theme.py::_lignes_garanties` (document à une option ET drapeau `garanties_option_rendue` ->
  lignes de l'option rendue `_lignes_option_rendue`, sinon l'union) lue par `_lignes_onduleur` (niveaux ≥ 3) et par
  `warranties_for` avant onduleur niveaux 1-2, panneaux, performance, batterie. Jumeaux : `commercial/trust.py` et
  `industriel/trust.py` passent `theme.warranties_for(d)` à `ci/blocs.py::garanties_servies` ; `ci/synthese.py` l. 954
  lit `theme.warranties_for(data)` ; le legacy (`legacy_etude.py::garanties_onduleur_document`) lisait déjà la seule
  option rendue. Même source partout.
- Aucune durée inventée : harnais, toutes les durées imprimées viennent de `garantie_mois` / `garantie_production_mois`
  des lignes ; seules constantes : « Installation 2 ans » et le repli panneau Canadian Solar (existants, inchangés).
- Deux options : `drapeau_garanties_option_rendue` -> `{}` (harnais « DEUX » ; bande identique avec ou sans drapeau) ;
  `_lignes_garanties` rend `rows` : charge utile et chemin identiques à la production.
- Signé électroniquement avant l'instant : `rib_devis_final.py::drapeaux_rendu` passe
  `regles_calcul.py::signe_avant_retrait_reel` -> `{}` : charge utile sans clé, empreinte inchangée, union lue
  (harnais « signe {} » sur tous les cas). Le drapeau n'est posé que si la bande CHANGE (harnais « même bande » -> `{}`),
  donc `builder.py::empreinte_donnees_pdf` ne bouge que pour les PDF qui changent (test `fca8503ed`).
  `signed_pdf_key` : jamais re-rendu (idempotence `pdf_signe.py`), indépendamment du drapeau.
- Cas restant (option rendue à DEUX onduleurs de garanties différentes), harnais : niveaux ≥ 3 -> AUCUNE ligne Onduleur
  (omission, `_annees_onduleur` rend None) ; niveaux 1-2 -> la durée du PREMIER onduleur listé (10 ou 5 selon l'ordre),
  comme la production le faisait déjà sur l'union. Pas une régression ; pas couvert par la réponse n° 1 du fondateur.
- Tests modifiés, lignes `-` portant une assertion (`git diff 9020b2704^1 9020b2704`) :
  `test_moteur_garanties_co2.py` : `assertNotIn("— Onduleur", …garantie_onduleur_union=True)` retiré, remplacé par
  `drapeau(base, True) == {}` + `assertNotIn("— Onduleur", sans drapeau)` (équivalent au nouveau mécanisme) ;
  `test_regles_calcul_nouveaux_rendus.py` : assertions sur la migration 0166 retirées (objet supprimé), remplacées par
  `test_plus_de_migration_marque`, `test_cle_posee_une_seule_fois_la_premiere_gagne`, `test_seul_un_processus_serveur…` ;
  `assertIsNotNone(instant.tzinfo)` remplacé par `assertEqual(instant.utcoffset().total_seconds(), 0)` (plus fort) ;
  `test_regles_calcul_rendu_origine.py` : commentaires seuls retirés. Aucun test affaibli pour passer.

## 4. Ce que le client lit de différent (pour le fondateur)

Concerne les devis dont le document n'imprime qu'UNE des deux formules (avec batterie ou sans batterie), quand les deux
formules n'ont pas le même matériel. Rien ne change pour un devis qui imprime les deux formules, ni pour un devis accepté
signé en ligne avant la mise en service de cette version, ni quand la bande « Nos garanties » serait de toute façon la même.

1. Garantie de l'onduleur : avant, quand les deux formules avaient des onduleurs aux garanties différentes, la ligne
   « Onduleur » n'apparaissait pas ; après, elle apparaît avec la durée de l'onduleur de la formule imprimée, lue sur
   sa fiche. Sur les devis les plus anciens (anciennes règles de calcul), avant : la durée du premier onduleur trouvé,
   souvent celui de l'autre formule ; après : celui de la formule imprimée.
2. Garantie de la batterie : avant, un devis qui n'imprime que la formule SANS batterie pouvait afficher « Batterie
   … ans » (la batterie de l'autre formule) ; après, cette ligne disparaît.
3. Garanties des panneaux et de performance : avant, la durée du premier panneau trouvé (souvent celui de la formule
   sans batterie) ; après, celle du panneau de la formule imprimée.
4. Même bande sur les documents commercial et industriel (même lecture).
5. Déjà présent dans la même livraison (pli précédent, même règle de signature) : sur un devis ACCEPTÉ, « Validité :
   jusqu'au … » perd « prix révisable au-delà » ; un devis accepté signé en ligne avant la mise en service garde la
   mention complète.
6. Schéma électrique de l'annexe et mention du compteur de l'inverseur (coupures 4 et 7) : aucun changement de contenu
   dans ce pli ; seule change la date qui sépare les devis signés en ligne « avant » et « après » (désormais l'heure où
   la nouvelle version commence à servir, plus celle de la mise à jour de la base).

## 5. OPTIONNEL (hors constat)
- `theme.py::warranties_for` niveaux 1-2 : `_first_warranty` prend le premier onduleur porteur d'une durée même si
  un second diffère (comportement de production conservé) ; `_annees_onduleur` (niveaux ≥ 3) omet. Deux règles pour
  le même cas.
- `signe_avant_retrait_reel` exige `statut == 'accepte'` : un devis e-signé dont l'acceptation a été annulée prend le
  rendu neuf. Cohérent avec la docstring ; à confirmer si un tel devis peut exister.

## 6. Non couvert
- Tests Django : non exécutés (Django absent du poste).
- Suite complète `scripts/tests/test_auto_deploy.py` : non jouée en entier (un test ≈ 100-300 s sous Git Bash ; le sous-cas « nul » échoue sous Windows, antérieur au pli) ; seul le test ajouté par le pli a tourné, OK.
- État réel des bases (production, pile de revue) : non lu.
- `/proposal` et la route de téléchargement servant l'exemplaire signé plutôt qu'une régénération : non relu.
