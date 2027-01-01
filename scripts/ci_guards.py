#!/usr/bin/env python3
"""SOLMVP54 (21/09/2026) — les gardes hote de `stage-names` et `backend-lint-fast`
tournent EN PARALLELE, dans UN SEUL processus runner, au lieu d'une etape GitHub
Actions chacune.

POURQUOI. Mesure sur le run 35601218482 (main, apres le merge SOLMVP) :
`stage-names` = 3 min 07 s pour 42 etapes `run:` executees l'une apres l'autre,
chacune un processus Python de 0,5 a 23 s ; `backend-lint-fast` = 2 min 04 s pour
45 etapes. Sur un runner a 4 vCPU, trois coeurs dormaient pendant que la garde
courante tournait. Ces gardes sont des analyses STATIQUES independantes (aucune
n'ecrit dans le depot, aucune ne depend du resultat d'une autre) : elles se
parallelisent sans changer leur verdict. Ce runner lance N gardes a la fois
(N = nombre de coeurs), capture la sortie de chacune, et la rejoue dans un bloc
`::group::` par garde, avec un tableau des durees a la fin.

CE QUI NE CHANGE PAS. La LISTE des gardes (nom, commande, repertoire) vit ici,
dans `GARDES`, une seule fois — c'est la meme liste que ci.yml portait etape par
etape, transposee telle quelle le 21/09/2026 (41 + 44 commandes, puis 44 + 44
avec les gardes CALX56/57 arrivees sur main le meme jour). Les deux
`pip install` de preparation restent des etapes ci.yml (elles doivent PRECEDER
les gardes et `scripts/ci_fast_gate_steps.py` les connait). `scripts/preflight.ps1`
continue de voir chaque garde individuellement : `ci_fast_gate_steps.py` DEVELOPPE
l'etape `python scripts/ci_guards.py <job>` en ses entrees (une par garde), donc
un preflight vert implique toujours un job vert, et une garde ajoutee ICI est
reprise par preflight sans rien recopier. `scripts/tests/test_ci_guards.py`
verifie que chaque commande pointe sur un script/module existant, qu'aucune n'est
en double, que ci.yml appelle bien ce runner, et que le developpement preflight
rend une entree par garde.

REGLE POUR AJOUTER UNE GARDE : une ligne dans `GARDES[<job>]`, jamais une etape
`run: python scripts/check_*.py` dans ci.yml (elle tournerait en serie, hors du
tableau des durees — et ce serait une seconde liste a tenir).

Usage
-----
    python scripts/ci_guards.py <job> [--jobs N] [--only MOTIF] [--list]

    <job>      stage-names | backend-lint-fast
    --jobs N   processus simultanes (defaut : nombre de coeurs, au moins 2)
    --only     n'executer que les gardes dont le nom ou la commande contient MOTIF
    --list     imprimer les gardes (nom, repertoire, commande) et sortir

Code de sortie : 0 si toutes les gardes passent, 1 sinon (les gardes en echec
sont nommees en fin de sortie avec leur code). Une commande introuvable ou un
plantage du runner lui-meme est un echec, jamais un vert silencieux.
"""
from __future__ import annotations

import argparse
import os
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# (nom affiche, commande shell, repertoire de travail relatif a la racine du depot)
GARDES = {
    'stage-names': [
        ('Check ancres d aide de la prise en main : ancres et chemins reels (PEM8)',
         'python scripts/check_ancres_aide.py',
         '.'),
        ('Tests de la garde des ancres d aide (PEM8)',
         'python -m unittest scripts.tests.test_check_ancres_aide -v',
         '.'),
        # APRF29 — tout appel fetchAllPages( transmet page_size à sa requête (ou exception datée).
        ('Check fetchAllPages sans taille de page (page_size, APRF29)',
         'python scripts/check_fetchallpages_taille_page.py',
         '.'),
        ('Test the fetchallpages-taille-page checker itself (APRF29)',
         'python -m unittest scripts.tests.test_check_fetchallpages_taille_page -v',
         '.'),
        ('Tests des crochets api-fuzz : le fuzzeur ne se verrouille jamais dehors (ENF1b)',
         'python -m unittest scripts.tests.test_fuzz_hooks -v',
         '.'),
        ('Garde mojibake du guide utilisateur : aucune ligne Ã/â€/Â, UTF-8 valide (ACAL334)',
         'python -m unittest scripts.tests.test_reparer_mojibake -v',
         '.'),
        ('Tests nginx : no-store sur l API seulement, en-tetes de securite herites (ADEP5)',
         'python -m unittest scripts.tests.test_nginx_cache_control -v',
         '.'),
        ('Tests nginx : X-Forwarded-Proto amont relaye seulement depuis un pair de confiance (ASEC52)',
         'python -m unittest scripts.tests.test_nginx_asec52_forwarded_proto -v',
         '.'),
        ('Tests nginx : login de l admin Django en login_limit (ASEC47)',
         'python -m unittest scripts.tests.test_nginx_asec47_admin_login -v',
         '.'),
        ('Tests Caddy : IP Cloudflare crue seulement avec le secret de relais du Worker (ADEP103)',
         'python -m unittest scripts.tests.test_caddyfile_adep103_relais -v',
         '.'),
        ('Tests de la sequence de deploy unique (auto-deploy.sh au banc, ADCG1)',
         'python -m unittest scripts.tests.test_auto_deploy -v',
         '.'),
        ('Tests de l installation du serveur (unites systemd versionnees, ADCG96)',
         'python -m unittest scripts.tests.test_installer_serveur -v',
         '.'),
        ('Check date du jour en UTC : plus de nouveau toISOString().slice(0, 10) (ADEV73)',
         'python scripts/check_date_jour_utc.py',
         '.'),
        ('Tests de la garde date du jour UTC (ADEV73)',
         'python -m unittest scripts.tests.test_check_date_jour_utc -v',
         '.'),
        ('Tests symboles du moteur sans lecteur (AMOT75)',
         'python -m unittest scripts.tests.test_check_services_appeles_constantes -v',
         '.'),
        ('Check echeances reglementaires du moteur (AMOT74 : rouge 30 j avant chaque fin de validite)',
         'python scripts/check_echeances_reglementaires.py',
         '.'),
        ('Tests de la garde echeances reglementaires (AMOT74)',
         'python -m unittest scripts.tests.test_check_echeances_reglementaires -v',
         '.'),
        ('Check garde de contact : touche / wa.me / e-mail passent par peut_contacter (ACRM50)',
         'python scripts/check_garde_contact.py',
         '.'),
        ('Tests de la garde de contact (ACRM50)',
         'python -m unittest scripts.tests.test_check_garde_contact -v',
         '.'),
        ('Check repli TVA : plus de taux_tva or <non nul> dans ventes (AMOT73)',
         'python scripts/check_taux_tva_repli.py',
         '.'),
        ('Tests de la garde repli TVA (AMOT73)',
         'python -m unittest scripts.tests.test_check_taux_tva_repli -v',
         '.'),
        ('Tests check_naive_datetime : cles d exception par contenu (ADEP25)',
         'python -m unittest scripts.tests.test_check_naive_datetime -v',
         '.'),
        ('Tests check_money_fields : cles d exception par contenu (ADEP25)',
         'python -m unittest scripts.tests.test_check_money_fields -v',
         '.'),
        ('Tests de la garde determinisme des tests (ADEP24)',
         'python -m unittest scripts.tests.test_check_test_determinism -v',
         '.'),
        # ADEP21 - modules de tests jamais executes jusque-la (PyYAML seul suffit).
        ('Tests celery tasks (ADEP21)',
         'python -m unittest scripts.tests.test_check_celery_tasks -v',
         '.'),
        ('Tests garde CVE HIGH/CRITICAL (ENF12)',
         'python -m unittest scripts.tests.test_check_cve_severite -v',
         '.'),
        ('Tests gardes CVE de dependency-audit.yml bloquantes (pipefail, ADCG62)',
         'python -m unittest scripts.tests.test_dependency_audit_workflow -v',
         '.'),
        ('Tests garde score de mutation (ENF12)',
         'python -m unittest scripts.tests.test_check_mutation_score -v',
         '.'),
        ('Tests budgets Lighthouse (ENF12)',
         'python -m unittest scripts.tests.test_check_lighthouse -v',
         '.'),
        ('Tests exceptions permanentes signees (ENF14)',
         'python -m unittest scripts.tests.test_exceptions_permanentes -v',
         '.'),
        ('Tests db invariants (ADEP21)',
         'python -m unittest scripts.tests.test_check_db_invariants -v',
         '.'),
        ('Tests fk scoping m2m (ADEP21)',
         'python -m unittest scripts.tests.test_check_fk_scoping_m2m -v',
         '.'),
        ('Tests money monodevise (ADEP21)',
         'python -m unittest scripts.tests.test_check_money_monodevise -v',
         '.'),
        ('Tests on_delete (ADEP21)',
         'python -m unittest scripts.tests.test_check_on_delete -v',
         '.'),
        ('Tests stage names (ADEP21)',
         'python -m unittest scripts.tests.test_check_stages -v',
         '.'),
        ('Tests litteraux de stages (ADEP21)',
         'python -m unittest scripts.tests.test_check_stages_litteraux -v',
         '.'),
        ('Tests extraction i18n (ADEP21)',
         'python -m unittest scripts.tests.test_extract_i18n_strings -v',
         '.'),
        ('Tests plan_lanes (ADEP21)',
         'python -m unittest scripts.tests.test_plan_lanes -v',
         '.'),
        ('Tests plan_lanes append-only (ADEP21)',
         'python -m unittest scripts.tests.test_plan_lanes_append_only -v',
         '.'),
        ('Tests plan_progress (ADEP21)',
         'python -m unittest scripts.tests.test_plan_progress -v',
         '.'),
        ('Tests runner de gardes + inverse branchement (ADEP12/21) (ADEP21)',
         'python -m unittest scripts.tests.test_ci_guards -v',
         '.'),
        ('Check filtre de chemins ci.yml : lectures croisees frontend (ADEP13)',
         'python scripts/check_filtre_chemins_ci.py',
         '.'),
        ('Tests de la garde filtre de chemins (ADEP13)',
         'python -m unittest scripts.tests.test_check_filtre_chemins_ci -v',
         '.'),
        # ADEP12 - gardes qui lisent frontend/ : ici (job non gate), pas dans backend-lint-fast.
        ('Platform-kernel guards (check_platform — ARC8/26/11/6)',
         'python scripts/check_platform.py',
         '.'),
        ('Tests des bases gelees de check_platform (ADCG77)',
         'python -m unittest scripts.tests.test_check_platform -v',
         '.'),
        ('Test the market-mode parity checker itself (QJR231)',
         'python -m unittest scripts.tests.test_check_modes_marche -v',
         '.'),
        ('Check market-mode enumeration parity (QJR231)',
         'python scripts/check_modes_marche.py',
         '.'),
        ('Check for new source-regex tests (QJR239)',
         'python scripts/check_tests_source_regex.py',
         '.'),
        ('Test the source-regex checker itself (QJR239)',
         'python -m unittest scripts.tests.test_check_tests_source_regex -v',
         '.'),
        ('Check .dockerignore : aucun motif racine-seul non justifie (ADEP4)',
         'python scripts/check_dockerignore.py',
         '.'),
        ('Tests de la garde .dockerignore (ADEP4)',
         'python -m unittest scripts.tests.test_check_dockerignore -v',
         '.'),
        ('Check parite image de prod <-> environnements CI (ADEP2)',
         'python scripts/check_parite_image_ci.py',
         '.'),
        ('Tests de la garde parite image/CI (ADEP2)',
         'python -m unittest scripts.tests.test_check_parite_image_ci -v',
         '.'),
        ('Check pipeline stage names against STAGES.py',
         'python scripts/check_stages.py',
         '.'),
        # L5F-301 — lit frontend/ : ici (job non gate), pas dans backend-lint-fast.
        ('Check libelles des raisons de mise au Froid serveur = ecran (L5F-301)',
         'python scripts/check_raisons_froid.py',
         '.'),
        ('Tests de la garde des raisons de mise au Froid (L5F-301)',
         'python -m unittest scripts.tests.test_check_raisons_froid -v',
         '.'),
        ('Check module registry <-> frontend consistency (ODX21)',
         'python scripts/check_modules.py',
         '.'),
        ('Check apps parquées (SOLMVP53 — aucun import/FK/url/beat vers une app sortie)',
         'python scripts/check_parked_apps.py',
         '.'),
        ('Tests de la garde apps parquées (SOLMVP53)',
         'python -m unittest scripts.tests.test_check_parked_apps -v',
         '.'),
        ('Check front<->back API contract (aucun appel vers une route inexistante)',
         'python scripts/check_api_contract.py',
         '.'),
        ('Test the API-contract checker itself',
         'python -m unittest scripts.tests.test_check_api_contract -v',
         '.'),
        ('Check routes crm appelees (ACRM49 - aucune route servie sans appelant)',
         'python scripts/check_routes_appelees.py',
         '.'),
        ('Test the routes-appelees checker itself (ACRM49)',
         'python -m unittest scripts.tests.test_check_routes_appelees -v',
         '.'),
        ('Check API response shapes (aucun mock ne contredit le serveur)',
         'python scripts/check_api_shapes.py',
         '.'),
        ('Test the API-shapes checker itself',
         'python -m unittest scripts.tests.test_check_api_shapes -v',
         '.'),
        ('Check paramètres de requête frontend ⊆ schéma OpenAPI (ENF D1 : aucun ?x= non déclaré)',
         'python scripts/check_frontend_query_params.py',
         '.'),
        ('Tests de la garde paramètres de requête frontend (ENF D1)',
         'python -m unittest scripts.tests.test_check_frontend_query_params -v',
         '.'),
        ('Docs calepinage cohérentes avec le code (ACAL333)',
         'python -m unittest scripts.tests.test_docs_calepinage_coherentes -v',
         '.'),
        ("Check parité tunnel <-> webhook CRM (aucune clé perdue à l'arrivée)",
         'python scripts/check_lead_webhook_parite.py',
         '.'),
        ('Test the lead-webhook parity checker itself (QJR230)',
         'python -m unittest scripts.tests.test_check_lead_webhook_parite -v',
         '.'),
        ('Check OpenAPI response shapes (aucun agrégat ne se déclare « un objet »)',
         'python scripts/check_openapi_shapes.py',
         '.'),
        ('Test the OpenAPI-shapes checker itself (PACT7)',
         'python -m unittest scripts.tests.test_check_openapi_shapes -v',
         '.'),
        ('Check listes de choix à source déclarée (PACT159)',
         'python scripts/check_choices_declares.py',
         '.'),
        ('Test the declared-choices checker itself (PACT159)',
         'python -m unittest scripts.tests.test_check_choices_declares -v',
         '.'),
        ('Check miroirs du vocabulaire de rôles (STKCAT2)',
         'python scripts/check_roles_mirror.py',
         '.'),
        ('Check écrans atteignables (aucun écran livré hors du menu)',
         'python scripts/check_ecrans_atteignables.py',
         '.'),
        ('Test the reachable-screens checker itself',
         'python -m unittest scripts.tests.test_check_ecrans_atteignables -v',
         '.'),
        # ADOC38 — classe « liste lue sur la page 1 » (fetchAllPages obligatoire).
        ('Check listes paginées lues en entier (aucune lecture de la page 1, ADOC38)',
         'python scripts/check_liste_page1.py',
         '.'),
        ('Test the page-1-list checker itself (ADOC38)',
         'python -m unittest scripts.tests.test_check_liste_page1 -v',
         '.'),
        # ENF22 / D-ENF22-BLE001 — except large : journalise ou re-lève, jamais silencieux.
        ('Check except larges journalisants (aucun handler silencieux, ENF22)',
         'python scripts/check_except_larges.py',
         '.'),
        ('Test the broad-except checker itself (ENF22)',
         'python -m unittest scripts.tests.test_check_except_larges -v',
         '.'),
        # ENF23 — tout saut de test = condition d'environnement signée (ENF14).
        ('Check tests sautés = environnement signé (ENF23)',
         'python scripts/check_tests_sautes_environnement.py',
         '.'),
        ('Tests de la garde des tests sautés (ADCG82)',
         'python -m unittest scripts.tests.test_check_tests_sautes_environnement -v',
         '.'),
        # AACQ77 — écrans publicité : pas de liste lue sur la page 1, pas d'échec avalé.
        ('Check écrans publicité (page 1 / échec de chargement avalé, AACQ77)',
         'python scripts/check_adsengine_ecrans.py',
         '.'),
        ('Tests du generateur de clauses audit_tache (AMET80-82)',
         'python -m unittest scripts.tests.test_audit_tache -v',
         '.'),
        ('Test the adsengine-screens checker itself (AACQ77)',
         'python -m unittest scripts.tests.test_check_adsengine_ecrans -v',
         '.'),
        # APAR63 — une seule voie d'écriture des notifications (notify/notify_many).
        ('Check point unique d ecriture des notifications (APAR63)',
         'python scripts/check_notify_point_unique.py',
         '.'),
        ('Test the notify-single-point checker itself (APAR63)',
         'python -m unittest scripts.tests.test_check_notify_point_unique -v',
         '.'),
        # ADOC147 — aucune route portail self-service sans ecran (porte bloquante).
        ('Check surfaces portail sans écran (route mes-*/mon-*/ma-*/client/* sans appelant, ADOC147)',
         'python scripts/check_portail_surfaces.py',
         '.'),
        ('Test the portal-surfaces checker itself (ADOC147)',
         'python -m unittest scripts.tests.test_check_portail_surfaces -v',
         '.'),
        # AANA30 — le role Postgres de l'agent SQL reste restreint (liste blanche).
        ('Test the SQL-agent Postgres role provisioning (AANA30)',
         'python -m unittest scripts.tests.test_agent_sql_role -v',
         '.'),
        # CALX56/57 (lots CALX merges le 21/09/2026 pendant la construction de ce
        # runner — PR #706/#708) : chemins parametres atteignables, et services
        # backend livres sans appelant (passif fige dans
        # scripts/services_appeles_allow.txt). Ici pour la meme raison que
        # check_ecrans_atteignables : un consommateur peut disparaitre depuis
        # n'importe ou, seul le job non gate les voit.
        ('Test the parameterized-path reachability rule (CALX56)',
         'python -m unittest scripts.tests.test_check_ecrans_parametres -v',
         '.'),
        ('Check services appelés (aucun service livré sans appelant)',
         'python scripts/check_services_appeles.py',
         '.'),
        ('Check acceptation : taches cochees a preuve executable couvertes ou en dette (AMET88)',
         'python scripts/check_acceptation.py',
         '.'),
        ('Tests de la garde d acceptation (AMET88)',
         'python -m unittest scripts.tests.test_check_acceptation -v',
         '.'),
        ('Check parcours : tables PA* valides (declencheur, entree, checkpoint, '
         'regle aval, symboles, portes) (AMET98)',
         'python scripts/check_parcours.py',
         '.'),
        ('Tests de la garde des parcours et du rejeu (AMET98)',
         'python -m unittest scripts.tests.test_check_parcours -v',
         '.'),
        ('Test the orphan-service checker itself (CALX57)',
         'python -m unittest scripts.tests.test_check_services_appeles -v',
         '.'),
        # CALX250 (lot 4, 21/09/2026) — aucun seuil électrique sans source :
        # un littéral numérique NEUF de core/electrique/*.py ou des services
        # électriques de calepinage sans commentaire de provenance fait échouer
        # la CI ; passif gelé dans scripts/seuils_electriques_exceptions.txt.
        ('Check seuils électriques (aucun seuil sans source, CALX250)',
         'python scripts/check_seuils_electriques.py',
         '.'),
        ('Test the electrical-threshold-source checker itself (CALX250)',
         'python -m unittest scripts.tests.test_check_seuils_electriques -v',
         '.'),
        ('Check tâches de plan (aucune ne commande du travail mort)',
         'python scripts/check_taches_cablage.py',
         '.'),
        ('Check tâches mixtes (une moitié livrée ne peut pas être cochée)',
         'python scripts/check_plan_taches_mixtes.py',
         '.'),
        ('Test the mixed-task checker itself (PACT12)',
         'python -m unittest scripts.tests.test_check_plan_taches_mixtes -v',
         '.'),
        ('Test the plan-task wiring checker itself',
         'python -m unittest scripts.tests.test_check_taches_cablage -v',
         '.'),
        ('Check duplicata littéral >= 6 lignes (ACAL345, base décroissante)',
         'python scripts/check_duplicats_litteraux.py',
         '.'),
        ('Test the literal-duplicate checker itself (ACAL345)',
         'python -m unittest scripts.tests.test_check_duplicats_litteraux -v',
         '.'),
        # OWN (02/10/2026) — chaque fichier a UN propriétaire (docs/ownership.yml),
        # chaque tâche reste dans le plan du sien ; multi-propriétaires → plan
        # transverse. C'est ce qui rend les sessions « work on the plan <x> »
        # parallèles sans collision.
        ('Check propriété des fichiers (OWN — un propriétaire par fichier, tâches routées)',
         'python scripts/check_ownership.py',
         '.'),
        ('Check registre des audits (unites.yml <-> dossiers, AMET91)',
         'python scripts/audit_registre.py --check',
         '.'),
        ('Tests du registre des audits (AMET91)',
         'python -m unittest scripts.tests.test_audit_registre -v',
         '.'),
        ('Test the file-ownership checker itself (OWN)',
         'python -m unittest scripts.tests.test_check_ownership -v',
         '.'),
        # ADEP108 (D-ACAL-97) — un seul moteur : aucun nouvel appel des cinq noyaux hors
        # d'apps/ventes/conception/ et d'une liste figée qui ne fait que rétrécir.
        ('Check one engine (ADEP108 — no new call of the five design kernels)',
         'python scripts/check_moteur_unique.py',
         '.'),
        ('Test the one-engine checker itself (ADEP108)',
         'python -m unittest scripts.tests.test_check_moteur_unique -v',
         '.'),
        ('Check no raw JSON / bare error object is shown to the user (EZ16)',
         'python scripts/check_frontend_errors.py',
         '.'),
        ('Test the anti-jargon checker itself (EZ16)',
         'python -m unittest scripts.tests.test_check_frontend_errors -v',
         '.'),
        ('Check test determinism (no sleeps / unfrozen live-clock assertions)',
         'python scripts/check_test_determinism.py',
         '.'),
        ('Check tenant distinctness (a "second tenant" in a test must be a real second row)',
         'python scripts/check_test_tenant_distinctness.py',
         '.'),
        ('Test the tenant-distinctness checker itself',
         'python -m unittest scripts.tests.test_check_test_tenant_distinctness -v',
         '.'),
        ('Check heavy tests carry a @tag (WOW5 — keep the fast tier fast)',
         'python scripts/check_test_tags.py',
         '.'),
        ('Check no app has both tests.py and tests/ (ERR-QAH-CRM-TESTS-MASQUES — package silently shadows the module)',
         'python scripts/check_test_package_shadow.py',
         '.'),
        ('Test the test-package-shadow checker itself',
         'python -m unittest scripts.tests.test_check_test_package_shadow -v',
         '.'),
        ('Check invariant registry (docs/invariants.md still points at real tests)',
         'python scripts/check_invariants.py',
         '.'),
        ('Tests registre des invariants : fichier absent = rouge (ADCG81)',
         'python -m unittest scripts.tests.test_check_invariants -v',
         '.'),
        ('Tests des baux plan_claims (ADCG85, ADCG86), du crochet garde_agents et du registre des verdicts',
         'python -m unittest scripts.tests.test_plan_claims -v',
         '.'),
        ('Check CODEMAP structural fingerprint',
         'python scripts/codemap_fingerprint.py --check',
         '.'),
        # L4 assistant (21/11/2026) — la carte de l'ERP servie a l'assistant suit
        # le code : un ecran, une action ou un droit ajoute sans la regenerer = rouge.
        ('Check carte de l ERP de l assistant a jour (menus, ecrans, actions, droits)',
         'python scripts/assistant_carte_erp.py --check',
         '.'),
        ('Tests de la carte de l ERP de l assistant (couverture, fraicheur)',
         'python -m unittest scripts.tests.test_assistant_carte_erp -v',
         '.'),
        ('Tests empreinte CODEMAP : montee de version seule (ADCG65)',
         'python -m unittest scripts.tests.test_codemap_fingerprint -v',
         '.'),
        ('Check dossier d audit v3 : 6 regles du gabarit (AMET92)',
         'python scripts/check_audit_dossier.py',
         '.'),
        ('Check plafonds METHODE (450) et SKILL d audit (80) (ADCG78)',
         'python scripts/check_audit_dossier.py --methode',
         '.'),
        ('Tests du lint de dossier (AMET92)',
         'python -m unittest scripts.tests.test_check_audit_dossier -v',
         '.'),
        ('Check for unsafe migration DDL patterns (YOPSB4)',
         'python scripts/check_safe_migrations.py',
         '.'),
        ('Test the safe-migrations checker itself (YOPSB4)',
         'python -m unittest scripts.tests.test_check_safe_migrations -v',
         '.'),
        ('Validate docs/BUILD_ORDER.yml (SCA5 — acyclic DAG, parseable thresholds, no orphaned plan prefix)',
         'python scripts/check_build_order.py',
         '.'),
        ('Test the BUILD_ORDER.yml checker itself (SCA5)',
         'python -m unittest scripts.tests.test_check_build_order -v',
         '.'),
        ('Check écritures Odoo (règle',
         'python scripts/check_odoo_writes.py',
         '.'),
        ('Test the Odoo-writes checker itself (CRX11)',
         'python -m unittest scripts.tests.test_check_odoo_writes -v',
         '.'),
        ('Test the testdb-cache safety guard itself (WOW8 — a wrong DELTA verdict false-greens a stale schema)',
         'python -m unittest scripts.tests.test_ci_testdb_manifest_diff -v',
         '.'),
        ('Test the backend-test shard split itself (WOW-CI2 — completude du decoupage)',
         'python -m unittest scripts.tests.test_ci_shard -v',
         '.'),
        ('Test the frontend-test lane split itself (WOW-CI4 — completude du decoupage)',
         'python -m unittest scripts.tests.test_ci_frontend_shard -v',
         '.'),
        ('Check frontend test-runner coverage (ERR-QAH-CI-TESTS-JS-JAMAIS-EXECUTES — '
         'aucun *.test.* sous frontend/src ramasse par ZERO lanceur)',
         'python scripts/check_frontend_test_runner_coverage.py',
         '.'),
        ('Test the frontend test-runner coverage checker itself '
         '(ERR-QAH-CI-TESTS-JS-JAMAIS-EXECUTES)',
         'python -m unittest scripts.tests.test_check_frontend_test_runner_coverage -v',
         '.'),
        ('Tests du lanceur de sondes (AMET93)',
         'python -m unittest scripts.tests.test_sonde -v',
         '.'),
        ('Test the ci.yml changes filter itself (AUD826 — scripts/ est une surface backend)',
         'python -m unittest scripts.tests.test_ci_changes_filter -v',
         '.'),
        ('Check query-budget test coverage (endpoints "enforced" doivent avoir un test de budget)',
         'python scripts/check_query_budgets.py',
         '.'),
        ('Test the query-budgets checker itself (AUD831)',
         'python -m unittest scripts.tests.test_check_query_budgets -v',
         '.'),
        # CALX329 (lot 6, 23/09/2026) — meme famille que check_ecrans_
        # atteignables/check_services_appeles : un document DECLARE dans
        # SPEC_PIECES/PIECES_PRODUITES/l'inventaire `documents` du
        # calepinage doit avoir un RENDU (le defaut de CALX309 — 4 pieces
        # declarees, 2 rendues, invisible avant qu'un humain ouvre l'ecran).
        ('Check documents calepinage (un document déclaré a un rendu, CALX329)',
         'python scripts/check_documents_calepinage.py',
         '.'),
        ('Test the declared-document-renders checker itself (CALX329)',
         'python -m unittest scripts.tests.test_check_documents_calepinage -v',
         '.'),
        # CALX381 (lot 8, 23/09/2026) — meme famille que check_services_appeles/
        # check_ecrans_atteignables : rapport_backend_sombre.py ecarte EXPRES
        # les sous-routes @action de son perimetre (« une @action n'est pas
        # une ressource ») — angle mort total sur les 71 @action calepinage,
        # dont 21 sans aucun consommateur au 23/09/2026.
        ('Check actions calepinage consommées (aucune @action sans appelant, CALX381)',
         'python scripts/check_calepinage_actions_consommees.py',
         '.'),
        ('Test the calepinage-actions-consumed checker itself (CALX381)',
         'python -m unittest scripts.tests.test_check_calepinage_actions_consommees -v',
         '.'),
        # CALX383 (lot 8, 23/09/2026) — le registre atelier/onglets.js (CALX1)
        # n'obligeait mecaniquement aucun onglet a porter un test ; mesure :
        # 5 des 27 onglets (panneaux « Site » anterieurs a CALX1) n'en ont
        # aucun, passif gele dans onglets_calepinage_sans_test_allow.txt.
        ('Check onglets calepinage testés (un onglet du rail arrive avec son test, CALX383)',
         'python scripts/check_onglets_calepinage_testes.py',
         '.'),
        ('Check decisions : aucune tache conditionnelle sur une decision repondue (AMET94)',
         'python scripts/check_decisions.py',
         '.'),
        ('Tests de la garde decisions (AMET94)',
         'python -m unittest scripts.tests.test_check_decisions -v',
         '.'),
        ('Test the onglets-tested checker itself (CALX383)',
         'python -m unittest scripts.tests.test_check_onglets_calepinage_testes -v',
         '.'),
        # CALX384 (lot 8, 23/09/2026) — meme discipline que lestage.py:85
        # NOMBRES_DE_FORME (CAL163), etendue a tout le paquet services/ (130
        # modules) : ZERO exception (mesure : la discipline est deja tenue a
        # 100% des lors qu'un commentaire `#:` couvre le BLOC CONTIGU qu'il
        # introduit, pas seulement la ligne suivante).
        ('Check provenance constantes calepinage (aucune constante numérique nue, CALX384)',
         'python scripts/check_calepinage_provenance_constantes.py',
         '.'),
        ('Test the constants-provenance checker itself (CALX384)',
         'python -m unittest scripts.tests.test_check_calepinage_provenance_constantes -v',
         '.'),
        # CALX385 (lot 8, 23/09/2026) — check_api_shapes.py s'abstient EXPRES
        # de la question « ce contrat a-t-il un consommateur cote client ? »
        # (principe anti-faux-positif) : un contrat a moitie morte peut donc
        # vivre indefiniment sans qu'aucune garde ne le remarque — exactement
        # l'incident du 03/08/2026 que PACT10 devait fermer.
        ('Check contrats calepinage deux moitiés (aucun contrat à une seule moitié, CALX385)',
         'python scripts/check_contrats_calepinage_deux_moities.py',
         '.'),
        ('Test the two-halves-contract checker itself (CALX385)',
         'python -m unittest scripts.tests.test_check_contrats_calepinage_deux_moities -v',
         '.'),
        # CALX372 (lot 7, 24/09/2026) — la frontière du module calepinage :
        # aucun import NEUF de apps.ao / apps.ged (D-CALX 2) ni de
        # apps.visites.models (la porte est apps.visites.selectors). Base
        # MESURÉE : 4 imports apps.ged fonction-locaux, 0 apps.ao (SOLMVP15).
        ('Check frontière calepinage (aucun import neuf ao/ged/visites.models, CALX372)',
         'python scripts/check_frontiere_calepinage.py',
         '.'),
        ('Check ancres des taches v3 : fichier::symbole resolu, jamais fichier:ligne nu (AMET83)',
         'python scripts/check_ancres_taches.py',
         '.'),
        ('Tests de la garde des ancres (AMET83)',
         'python -m unittest scripts.tests.test_check_ancres_taches -v',
         '.'),
        ('Check format des lignes ERR-PROD : Signature, test rouge dans le module existant (BPQ13)',
         'python scripts/check_err_prod.py',
         '.'),
        ('Tests de la garde ERR-PROD (BPQ13)',
         'python -m unittest scripts.tests.test_check_err_prod -v',
         '.'),
        ('Test the calepinage-frontier checker itself (CALX372)',
         'python -m unittest scripts.tests.test_check_frontiere_calepinage -v',
         '.'),
        # QAH11 (28/09/2026) — les scripts de la QA de nuit ne tournent pas en
        # CI (Docker Desktop + planificateur Windows + claude -p) : on verrouille
        # leurs garde-fous dans le TEXTE (jamais --force, jamais d'URL prod,
        # kill switch lu avant tout, schtasks /Create /F).
        ('Test des garde-fous des scripts de QA de nuit (QAH11)',
         'python -m unittest scripts.tests.test_nightly_qa_scripts -v',
         '.'),
        # Instantanés anonymisés de prod (qa_export_anonymise) : CONFIDENTIELS,
        # ignorés par .gitignore — cette garde refuse un `git add -f`.
        ('Check aucun instantané anonymisé suivi par git (var/anon, *.anon.json.gz)',
         'python scripts/check_no_anon_snapshot.py',
         '.'),
        # ATST52 — la garde elle-même : neutraliser `offending()` ou avaler un
        # échec de `git ls-files` rougit ce module.
        ('Tests de la garde des instantanés anonymisés (ATST52)',
         'python -m unittest scripts.tests.test_check_no_anon_snapshot -v',
         '.'),
        # 30/09/2026 (PR #743) — deux apps définissaient `export_anonymise` :
        # Django n'en exécute qu'une, l'autre est masquée sans erreur.
        ('Check aucun nom de commande de gestion partagé entre deux apps',
         'python scripts/check_command_collisions.py',
         '.'),
        # CAD177 (28/09/2026) — `release-verify.yml` a echoue chaque nuit
        # pendant 12 nuits sans qu'aucun signal n'alerte. Le job
        # `alert-on-repeated-failure` de ce workflow appelle
        # `scripts/nightly_alert_gate.py` pour decider s'il doit ouvrir une
        # issue GitHub ; cette garde ne teste QUE la decision pure (aucun
        # docker/GH API requis).
        ('Test the nightly alert-gate decision (CAD177)',
         'python -m unittest scripts.tests.test_nightly_alert_gate -v',
         '.'),
        ('Tests ordre des etapes du nocturne release-verify (build avant vitest, ADCG68)',
         'python -m unittest scripts.tests.test_release_verify_workflow -v',
         '.'),
        ('Tests scenarios Locust : page dans les bornes, client avec e-mail (ADCG73)',
         'python -m unittest scripts.tests.test_locustfile -v',
         '.'),
        # ACAL317 - seul l'atelier réécrit le document entier (C-ACAL-044).
        ('Check écrivains du layout calepinage (aucun écran hors atelier, ACAL317)',
         'python scripts/check_calepinage_ecrivains_layout.py',
         '.'),
        # AMET85/86 - forme du code (C20) sur le diff : exige le clone complet (fetch-depth: 0).
        ('Check forme du code sur le diff (C20, AMET85)',
         'python scripts/check_forme_code.py --base origin/main',
         '.'),
        ('Test the forme du code (C20, AMET85) checker itself',
         'python -m unittest scripts.tests.test_check_forme_code -v',
         '.'),
        ('Test the écrivains du layout calepinage (aucun écran hors atelier, ACAL317) checker itself',
         'python -m unittest scripts.tests.test_check_calepinage_ecrivains_layout -v',
         '.'),
        # ACAL321 - écrivain unique de Calepinage.resultat (C-ACAL-055).
        ('Check écrivain unique de Calepinage.resultat (ACAL321)',
         'python scripts/check_resultat_ecrivain_unique.py',
         '.'),
        ('Test the écrivain unique de Calepinage.resultat (ACAL321) checker itself',
         'python -m unittest scripts.tests.test_check_resultat_ecrivain_unique -v',
         '.'),
        # ACAL322 - saisies électriques admises branchées des deux côtés.
        ('Check saisies électriques branchées (lecteur backend + écrivain d écran, ACAL322)',
         'python scripts/check_saisies_electriques_branchees.py',
         '.'),
        ('Test the saisies électriques branchées (lecteur backend + écrivain d écran, ACAL322) checker itself',
         'python -m unittest scripts.tests.test_check_saisies_electriques_branchees -v',
         '.'),
        # ACAL341 - plus de test squelette (skip inconditionnel + NotImplementedError).
        ('Check tests squelettes (skip inconditionnel, ACAL341)',
         'python scripts/check_tests_skips_inconditionnels.py',
         '.'),
        ('Test the tests squelettes (skip inconditionnel, ACAL341) checker itself',
         'python -m unittest scripts.tests.test_check_tests_skips_inconditionnels -v',
         '.'),
        # ACAL343 - le document de référence roof_layout_v2 porte toutes les clés racine, chacune avec un écrivain.
        ('Check clés du document roof_layout_v2 (exemple + écrivain, ACAL343)',
         'python scripts/check_calepinage_cles_document.py',
         '.'),
        ('Test the clés du document roof_layout_v2 (exemple + écrivain, ACAL343) checker itself',
         'python -m unittest scripts.tests.test_check_calepinage_cles_document -v',
         '.'),
        # ACAL348 - chaque route GET du calepinage est décrite par un contract_samples.
        ('Check routes GET calepinage sous contrat (ACAL348)',
         'python scripts/check_calepinage_routes_sous_contrat.py',
         '.'),
        ('Test the routes GET calepinage sous contrat (ACAL348) checker itself',
         'python -m unittest scripts.tests.test_check_calepinage_routes_sous_contrat -v',
         '.'),
        # ADEP27 - mêmes verdicts des gardes quand le dépôt vit sous build/, dist/ ou parked/.
        ('Test the gardes à dépôt déplacé (ADEP27) checker itself',
         'python -m unittest scripts.tests.test_gardes_depot_deplace -v',
         '.'),
        # ADEP14 - sortie unittest du nightly FastAPI : aucun skip, plancher 218.
        ('Test the verificateur de sortie unittest (ADEP14) checker itself',
         'python -m unittest scripts.tests.test_verifier_sortie_unittest -v',
         '.'),
        # ADEP6 - aucun Dockerfile ni requirements orphelin.
        ('Test the dockerfiles construits (ADEP6) checker itself',
         'python -m unittest scripts.tests.test_dockerfiles_construits -v',
         '.'),
        # ADEP29 - check_get_or_create en lecture seule, cles de contenu.
        ('Test the get_or_create en lecture seule (ADEP29) checker itself',
         'python -m unittest scripts.tests.test_check_get_or_create -v',
         '.'),
        # ADEV72 - les proxys proposition-* relaient chaque clé obligatoire du contrat.
        ('Check proxys relayant le contrat (ADEV72)',
         'python scripts/check_proxy_relaie_contrat.py',
         '.'),
        ('Test the proxys relayant le contrat (ADEV72) checker itself',
         'python -m unittest scripts.tests.test_check_proxy_relaie_contrat -v',
         '.'),
        # AGNR41 - champs du générateur de devis sans consommateur.
        ('Check champs ecran sans consommateur (AGNR41)',
         'python scripts/check_champs_ecran_sans_consommateur.py',
         '.'),
        ('Test the champs ecran sans consommateur (AGNR41) checker itself',
         'python -m unittest scripts.tests.test_check_champs_ecran_sans_consommateur -v',
         '.'),
        # APAR65 - aucun page_size frontend au-dessus du plafond serveur sans suivre next.
        ('Check page_size front sous le plafond serveur (APAR65)',
         'python scripts/check_page_size_front.py',
         '.'),
        ('Check placement des tests : aucun fichier de test neuf nomme par id de tache (AMET84)',
         'python scripts/check_test_placement.py --base origin/main',
         '.'),
        ('Tests de la garde de placement des tests (AMET84)',
         'python -m unittest scripts.tests.test_check_test_placement -v',
         '.'),
        ('Check polices PDF : aucun @font-face au nom d une police systeme de l image (APDF51)',
         'python scripts/check_pdf_polices.py',
         '.'),
        ('Tests de la garde polices PDF (APDF51)',
         'python -m unittest scripts.tests.test_check_pdf_polices -v',
         '.'),
        ('Test the page_size front sous le plafond serveur (APAR65) checker itself',
         'python -m unittest scripts.tests.test_check_page_size_front -v',
         '.'),
        # ALEA43 - UNE seule definition de « en retard » (controle_suivi.py).
        ('Check retard de touche defini en un seul endroit (ALEA43)',
         'python scripts/check_retard_unique.py',
         '.'),
        ('Test the retard-unique checker itself (ALEA43)',
         'python -m unittest scripts.tests.test_check_retard_unique -v',
         '.'),
        # ACAL2062 - un refus du calepinage se dit en clair : ni numéro d'erreur, ni nom technique (D-ACAL-228).
        ('Check refus du calepinage en clair (ni numéro ni nom technique, ACAL2062)',
         'python scripts/check_calepinage_refus_clairs.py',
         '.'),
        ('Test the refus du calepinage en clair (ACAL2062) checker itself',
         'python -m unittest scripts.tests.test_check_calepinage_refus_clairs -v',
         '.'),
    ],
    'backend-lint-fast': [
        ('Check binaires de sous-processus <-> paquets de l\'image de prod (ADEP1)',
         'python scripts/check_binaires_image.py',
         '.'),
        ('Tests de la garde binaires/image (ADEP1)',
         'python -m unittest scripts.tests.test_check_binaires_image -v',
         '.'),
        ('Byte-compile on prod Python (catches 3.11-only SyntaxErrors, incl. in flake8-noqa files)',
         'python -m compileall -q backend/django_core/apps backend/django_core/erp_agentique backend/fastapi_ia',
         '.'),
        ('Lint backend (flake8)',
         'flake8 backend --max-line-length=120 --exclude=migrations,parked',
         '.'),
        ('Lint imports (import-linter contracts — M3)',
         'lint-imports',
         'backend/django_core'),
        ('Test the CRM no-foreign-views import contract (ALEA41)',
         'python -m unittest scripts.tests.test_importlinter_crm_vues -v',
         '.'),
        ('Check on_delete completeness/justification (YDATA1/3)',
         'python scripts/check_on_delete.py',
         '.'),
        ('Check financial-target on_delete sweep (YDATA2)',
         'python scripts/check_on_delete.py --financial',
         '.'),
        ('Check multi-tenant company-FK completeness (YDATA4)',
         'python scripts/check_company_fk.py',
         '.'),
        ('Test the company-FK checker itself (ATST41)',
         'python -m unittest scripts.tests.test_check_company_fk -v',
         '.'),
        ('Check money fields are DecimalField (YDATA6)',
         'python scripts/check_money_fields.py',
         '.'),
        ('Check money DecimalField max_digits/decimal_places (YDATA7)',
         'python scripts/check_money_fields.py --decimal-places',
         '.'),
        ('Check money rounding convention — no new round() on money (YDATA8/QJR4)',
         'python scripts/check_money_rounding.py',
         '.'),
        ('Test the money-rounding checker itself (QJR4)',
         'python -m unittest scripts.tests.test_check_money_rounding -v',
         '.'),
        ('Check statut read_only on state-machine models (AUD515)',
         'python scripts/check_machine_etats_statut_readonly.py',
         '.'),
        ('Test the state-machine statut checker itself (AUD515)',
         'python -m unittest scripts.tests.test_check_machine_etats_statut_readonly -v',
         '.'),
        ('Test the state-machine statut checker on Meta.exclude (ASEC46)',
         'python -m unittest scripts.tests.test_check_machine_etats_statut_readonly_exclude -v',
         '.'),
        ('Check override-registry write sites — no unregistered override write (QJR6)',
         'python scripts/check_override_registry.py',
         '.'),
        ('Test the override-registry checker itself (QJR6)',
         'python -m unittest scripts.tests.test_check_override_registry -v',
         '.'),
        ('Check for naive datetime / DateField timestamps (YDATA10/11)',
         'python scripts/check_naive_datetime.py',
         '.'),
        # ADEP26 — une ligne d'allowlist dont le fichier n'existe plus rougit la garde concernée.
        ('Test allowlists sans ligne morte (fichier absent, ADEP26)',
         'python -m unittest scripts.tests.test_allowlists_orphelines -v',
         '.'),
        # ACRM51 — toute lecture « devis accepté / envoyé » du CRM passe par la version en vigueur.
        ('Check lecture de devis sans version en vigueur (is_active, ACRM51)',
         'python scripts/check_version_en_vigueur.py',
         '.'),
        ('Test the version-en-vigueur checker itself (ACRM51)',
         'python -m unittest scripts.tests.test_check_version_en_vigueur -v',
         '.'),
        # ACRM54 — toute @action crm à écritures multiples est atomique.
        ('Check actions crm multi-ecritures atomiques (ACRM54)',
         'python scripts/check_actions_atomiques.py',
         '.'),
        ('Test the actions-atomiques checker itself (ACRM54)',
         'python -m unittest scripts.tests.test_check_actions_atomiques -v',
         '.'),
        # APRF28 — tout export XLSX/ZIP est borné (should_async_export / ids) ou en exception datée.
        ('Check exports non bornes (should_async_export, APRF28)',
         'python scripts/check_exports_bornes.py',
         '.'),
        ('Test the exports-bornes checker itself (APRF28)',
         'python -m unittest scripts.tests.test_check_exports_bornes -v',
         '.'),
        # ADOC79 — une seule primitive de lecture d'IP (core.throttling.ip_de_requete).
        ('Check lecture d IP hors primitive (ip_de_requete, ADOC79)',
         'python scripts/check_ip_primitive.py',
         '.'),
        ('Test the IP-primitive checker itself (ADOC79)',
         'python -m unittest scripts.tests.test_check_ip_primitive -v',
         '.'),
        ('Check Celery task signatures — no new unsafe task signature (YDATA14)',
         'python scripts/check_celery_tasks.py',
         '.'),
        ('Check scheduled management commands (AUD231)',
         'python scripts/check_commandes_planifiees.py',
         '.'),
        ('Test the scheduled-commands checker itself (AUD231)',
         'python -m unittest scripts.tests.test_check_commandes_planifiees -v',
         '.'),
        ('Check get_or_create/update_or_create — no new unguarded call (YDATA15)',
         'python scripts/check_get_or_create.py',
         '.'),
        ('Mono-devise MAD — montant+devise ensemble, registre a jour, 0 constat (YDATA22/ENF13)',
         'python scripts/check_money_monodevise.py --check',
         '.'),
        ('Invariants DB — 0 ecart CheckConstraint, registre a jour (YDATA19/ENF13)',
         'python scripts/check_db_invariants.py --check',
         '.'),
        ('Check read-modify-write locking on shared counters (YDATA16)',
         'python scripts/check_read_modify_write.py',
         '.'),
        ('Test the read-modify-write checker itself (YDATA16)',
         'python -m unittest scripts.tests.test_check_read_modify_write -v',
         '.'),
        ('Check MouvementStock passe par son service unique (AUD223)',
         'python scripts/check_mouvement_stock_service.py',
         '.'),
        ('Test the MouvementStock-service checker itself (AUD223)',
         'python -m unittest scripts.tests.test_check_mouvement_stock_service -v',
         '.'),
        ('Check fan-outs beat scopés aux sociétés actives (AUD415)',
         'python scripts/check_beat_active_companies.py',
         '.'),
        ('Test the beat-active-companies checker itself (AUD415)',
         'python -m unittest scripts.tests.test_check_beat_active_companies -v',
         '.'),
        ('Check unique constraints are tenant-scoped (YDATA18)',
         'python scripts/check_unique_scoping.py',
         '.'),
        ('Test the unique-scoping checker itself (YDATA18)',
         'python -m unittest scripts.tests.test_check_unique_scoping -v',
         '.'),
        ('Check migration safety — 3-step constraints + name drift (YDATA20)',
         'python scripts/check_migration_safety.py',
         '.'),
        ('Test the migration-safety checker itself (YDATA20)',
         'python -m unittest scripts.tests.test_check_migration_safety -v',
         '.'),
        ('Check multi-tenant view isolation (YDATA21)',
         'python scripts/check_tenant_isolation.py',
         '.'),
        ('Test the tenant-isolation checker itself (YDATA21)',
         'python -m unittest scripts.tests.test_check_tenant_isolation -v',
         '.'),
        ('Check viewset tenant base vs model scope (AUD834)',
         'python scripts/check_viewset_model_scope.py',
         '.'),
        ('Test the viewset-model-scope checker itself (AUD834)',
         'python -m unittest scripts.tests.test_check_viewset_model_scope -v',
         '.'),
        ('Check @action permissions are never silently overridden (AUD421)',
         'python scripts/check_action_permission_override.py',
         '.'),
        ('Test the action-permission checker itself (AUD421)',
         'python -m unittest scripts.tests.test_check_action_permission_override -v',
         '.'),
        ('Check write routes are never guarded by the tier alone (ADRG79)',
         'python scripts/check_palier_seul.py',
         '.'),
        ('Test the tier-only write-route checker itself (ADRG79)',
         'python -m unittest scripts.tests.test_check_palier_seul -v',
         '.'),
        ('Check cross-app FK serializer scoping (AUD601)',
         'python scripts/check_fk_scoping.py',
         '.'),
        ('Test the FK-scoping checker itself (AUD601)',
         'python -m unittest scripts.tests.test_check_fk_scoping -v',
         '.'),
        # ADEP20 - toute clé de réglage lue est déclarée dans erp_agentique/settings.
        ('Check reglages lus declares (ADEP20)',
         'python scripts/check_settings_declares.py',
         '.'),
        ('Test the reglages lus declares (ADEP20) checker itself',
         'python -m unittest scripts.tests.test_check_settings_declares -v',
         '.'),
        # AFAC94 - aucun lien client relatif hors constructeur d'URL absolue.
        ('Check liens client absolus (AFAC94)',
         'python scripts/check_liens_client_absolus.py',
         '.'),
        ('Test the liens client absolus (AFAC94) checker itself',
         'python -m unittest scripts.tests.test_check_liens_client_absolus -v',
         '.'),
        # ADCG9 - le validateur du proxy (Caddyfile + nginx.conf) rougit sur une
        # config invalide ; le vrai docker tourne dans l'etape ci.yml dediee.
    ],
}


def gardes_de(job: str, only: str | None = None) -> list[tuple[str, str, str]]:
    """Les gardes du job, filtrees par `only` (sous-chaine du nom ou de la commande)."""
    if job not in GARDES:
        raise SystemExit(
            f"ci_guards: job inconnu '{job}' — jobs connus : {', '.join(sorted(GARDES))}"
        )
    rows = GARDES[job]
    if only:
        rows = [r for r in rows if only in r[0] or only in r[1]]
        if not rows:
            raise SystemExit(f"ci_guards: aucune garde de '{job}' ne contient '{only}'")
    return list(rows)


def _executer(garde: tuple[str, str, str], repo_root: str = REPO_ROOT) -> dict:
    """Lance UNE garde, sortie capturee ; ne leve jamais (un plantage = echec)."""
    nom, commande, wd = garde
    env = dict(os.environ)
    env.setdefault("PYTHONIOENCODING", "utf-8")
    env.setdefault("PYTHONUNBUFFERED", "1")
    debut = time.monotonic()
    try:
        proc = subprocess.run(
            commande, shell=True, cwd=os.path.join(repo_root, wd), env=env,
            stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        )
        code, sortie = proc.returncode, proc.stdout.decode("utf-8", errors="replace")
    except Exception as exc:  # noqa: BLE001 — un runner qui plante est un rouge, pas un vert (D-ENF22-BLE001)
        code, sortie = 99, f"ci_guards: impossible de lancer la garde ({exc!r})\n"
    return {"nom": nom, "commande": commande, "wd": wd, "code": code,
            "sortie": sortie, "duree": time.monotonic() - debut}


def _afficher(res: dict, gh: bool) -> None:
    etat = "OK   " if res["code"] == 0 else "ECHEC"
    titre = f"{etat} {res['duree']:5.1f}s  {res['nom']}"
    print(f"::group::{titre}" if gh else f"===== {titre}")
    suffixe = f"   (cd {res['wd']})" if res["wd"] not in (".", "") else ""
    print(f"$ {res['commande']}{suffixe}")
    if res["sortie"].strip():
        print(res["sortie"].rstrip("\n"))
    if res["code"] != 0:
        print(f"ci_guards: code de sortie {res['code']}")
    if gh:
        print("::endgroup::")
    sys.stdout.flush()


def run_guards(gardes: list[tuple[str, str, str]], jobs: int,
               repo_root: str = REPO_ROOT, gh: bool | None = None) -> list[dict]:
    """Execute les gardes en parallele ; rend la liste des resultats en ECHEC.

    Les blocs sont imprimes au fil des fins d'execution (progression visible
    dans un journal long) ; le tableau final, lui, est trie par duree decroissante
    pour designer la prochaine garde a optimiser.
    """
    if gh is None:
        gh = bool(os.environ.get("GITHUB_ACTIONS"))
    resultats: list[dict] = []
    t0 = time.monotonic()
    with ThreadPoolExecutor(max_workers=max(1, jobs)) as pool:
        futurs = {pool.submit(_executer, g, repo_root): g for g in gardes}
        for futur in as_completed(futurs):
            res = futur.result()
            resultats.append(res)
            _afficher(res, gh)
    mur = time.monotonic() - t0
    echecs = [r for r in resultats if r["code"] != 0]
    print()
    print(f"ci_guards: {len(resultats)} garde(s), {jobs} processus, "
          f"temps de mur {mur:.1f}s, somme des durees "
          f"{sum(r['duree'] for r in resultats):.1f}s")
    print("  les plus longues :")
    for r in sorted(resultats, key=lambda r: -r["duree"])[:8]:
        print(f"    {r['duree']:6.1f}s  {r['nom']}")
    if echecs:
        print()
        print(f"ci_guards: {len(echecs)} garde(s) en ECHEC :")
        for r in sorted(echecs, key=lambda r: r["nom"]):
            print(f"  - {r['nom']}  (code {r['code']})  $ {r['commande']}")
            if gh:
                print(f"::error title=Garde en echec::{r['nom']} — code {r['code']}")
    sys.stdout.flush()
    return echecs


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("job", choices=sorted(GARDES))
    parser.add_argument("--jobs", type=int, default=max(2, os.cpu_count() or 2))
    parser.add_argument("--only", default=None)
    parser.add_argument("--list", action="store_true")
    args = parser.parse_args(argv)
    gardes = gardes_de(args.job, args.only)
    if args.list:
        for nom, commande, wd in gardes:
            print(f"[{wd}] {nom}\n    $ {commande}")
        return 0
    print(f"ci_guards: {args.job} — {len(gardes)} garde(s) sur {args.jobs} processus")
    sys.stdout.flush()
    return 1 if run_guards(gardes, args.jobs) else 0


if __name__ == "__main__":
    raise SystemExit(main())
