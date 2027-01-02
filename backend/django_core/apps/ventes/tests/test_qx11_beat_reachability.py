"""QX11 — garde de joignabilité du beat.

Le mode de défaillance DOMINANT du dépôt : une tâche périodique BÂTIE et TESTÉE
mais jamais ajoutée à ``beat_schedule`` — elle ne tourne donc jamais en prod
(ex. ZFAC12 « accepté mais jamais facturé »). Ce test échoue si un nouveau
``@shared_task`` périodique apparaît sans être planifié NI explicitement
listé comme « à la demande ».
"""
import re
import pathlib

from django.test import SimpleTestCase

BACKEND_ROOT = pathlib.Path(__file__).resolve().parents[3]

# Tâches délibérément DÉCLENCHÉES À LA DEMANDE (jamais périodiques) OU
# planifiées par une autre tâche/lane — chacune justifiée.
ON_DEMAND_ALLOWLIST = {
    # VT9 (10/09/2026) — assemblage des photos du toit d'une visite terrain :
    # déclenché à la demande depuis l'action ``visites/{id}/assembler-photos/``
    # (``.delay()`` dans le viewset ; jamais périodique — un assemblage
    # n'existe que parce qu'un commercial vient de finir ses photos).
    'visites.assembler_photos_toit',
    # VTA3 (12/09/2026) — ANCIEN nom de la MÊME tâche, conservé comme ALIAS
    # délégant dans ``apps/crm/tasks.py`` le temps d'une fenêtre de
    # déploiement : des messages portant ce nom peuvent encore dormir dans
    # Redis au moment de la bascule, et un worker neuf qui ne le connaîtrait
    # plus les rejetterait en silence (la visite resterait « assemblage en
    # cours » pour toujours). À retirer avec l'alias, au prochain groupe.
    'crm.assembler_photos_toit',
    # Lecture du texte d'un PDF déposé en GED : mise en file par
    # ``ged/texte_pdf.py`` (``.delay()`` à l'arrivée d'une version) ; jamais
    # périodique — il n'y a rien à lire sans nouveau fichier.
    'ged.lire_le_texte_du_pdf',
    # AUTO-PIPELINE (26/08/2026) — devis automatique depuis un lead du tunnel :
    # déclenché à l'ARRIVÉE DU WEBHOOK (``apply_async`` dans
    # ``crm/webhooks.py`` via ``ventes.services.planifier_devis_automatique_
    # pour_lead``, uniquement sur ``created=True`` ; idempotent 4 couches,
    # opt-in société ``devis_auto_depuis_tunnel``) — jamais périodique : un
    # devis auto n'existe que parce qu'un client vient de dessiner son toit.
    'ventes.devis_automatique_depuis_lead',
    # ERR-ACCEPTATION-PDF-SIGNE-SYNCHRONE (28/10/2026) — exemplaire SIGNÉ rendu
    # après le commit d'une acceptation (``transaction.on_commit`` dans
    # ``domain/pdf_signe.py``) : jamais périodique, une signature le déclenche.
    'ventes.rendre_pdf_signe',
    # ADEV139 (D-ACAL-97) — relance de la conception rangée : mise en file par
    # les abonnés de ``lead_entrees_modifiees`` / ``pose_enregistree`` et par le
    # filet d'empreinte de la lecture ; jamais périodique.
    'ventes.relancer_conception',
    # ADEV147 (relecture E4 M2) — suivi des brouillons d'un lead, mis en file
    # après chaque version rangée de sa conception ; jamais périodique.
    'ventes.suivre_la_conception',
    # Fondateur 04/12/2026 (D1) — écrêtage de l'onduleur vendu, mis en file après un
    # changement de lignes ou une simulation enregistrée ; jamais périodique.
    'ventes.calculer_ecretage_onduleur',
    # ENG18 — génération de variantes créatives : déclenchée à la demande
    # depuis la bibliothèque créative (jamais périodique).
    'adsengine.generate_creative_variants',
    # APRF34 (09/10/2026) — export xlsx des mouvements de stock au-delà du
    # seuil ``should_async_export`` : soumis par la vue via ``core.jobs.submit``
    # (jamais périodique — un export n'existe que parce qu'un utilisateur l'a
    # demandé).
    'stock.export_mouvements_xlsx',
    # NT-24 — envois différés d'une notification regroupée : mis en file par
    # ``notifications/regroupement.py`` (``apply_async`` avec ``countdown``,
    # après commit) ; jamais périodique — il n'existe que pour une ligne touchée.
    'notifications.envoyer_apres_retouches',
    # ACEL65 — dépôt GED d'un document téléversé par le client du portail :
    # confié après commit par le récepteur ``post_save`` (``transaction.
    # on_commit`` dans ``portail/receivers.py``) ; jamais périodique — un
    # dépôt n'existe que parce qu'un client vient de téléverser un document.
    'portail.deposer_document_ged',
    # PUB16 — génération de variantes ANCRÉES (FactTable) : déclenchée à la
    # demande depuis l'endpoint de génération IA (``.delay()`` dans une action
    # de viewset, key-gated GEN_ENV_KEY ; jamais périodique).
    'adsengine.generate_grounded_variants',
    # FIXPUB3 — rattrapage COMPLET « tout l'historique » (insights + breakdowns
    # + créatifs + leads) : déclenché à la demande depuis l'endpoint
    # ``campaigns/backfill-complet/`` (``.delay()`` dans une action de viewset ;
    # jamais périodique — les synchros récurrentes sont, elles, planifiées).
    'adsengine.backfill_complet',
    'adsengine.veille_etape',
    # NTADM10 — création d'un environnement sandbox : orchestrée à la demande
    # depuis l'endpoint ``adminops/sandbox/creer/`` (jamais périodique ; la
    # purge NTADM11 et le rappel NTADM35 sont, eux, planifiés dans le beat).
    'adminops.cloner_sandbox',
    # NTAPI14/15/43 — traitement d'un job bulk de l'API publique : déclenché à
    # la demande par ``POST /api/public/exports/`` / ``/imports/`` /
    # ``jobs/<id>/relancer/`` (``.delay()`` dans ``bulk._dispatch_export`` /
    # ``_dispatch_import``, avec repli INLINE si le broker est injoignable ;
    # jamais périodique — un job bulk n'existe que sur demande d'un client).
    'publicapi.process_bulk_export_job',
    'publicapi.process_bulk_import_job',
    # AOF — module Appels d'offres. Le SEUL job périodique du module est
    # ``ao.rappeler_echeances`` (rappels de remise des plis / ouverture / fin
    # de validité), bien planifié au beat à 6 h 30 et routé vers `scheduled`.
    # Les cinq tâches ci-dessous sont, elles, des travaux LOURDS déclenchés par
    # une action utilisateur — chacune passe par ``core.jobs.submit`` +
    # ``BackgroundJob`` (jamais une file maison), donc suivie et rejouable ;
    # les planifier périodiquement referait un calcul que personne n'a demandé.
    #
    # AOF61 — calepinage d'une toiture : soumis par l'endpoint de calcul
    # (``submit(KIND_CALEPINAGE, …)`` dans ``calepinage_views.py``).
    'ao.calculer_calepinage',
    # AOF — ingestion d'un support de plan (rastérisation/normalisation) :
    # soumise par ``ingestion_tasks.lancer_ingestion_plan``
    # (``submit(KIND_INGESTION_PLAN, …)``), à l'ajout d'un ``PlanSource``.
    'ao.ingerer_plan',
    # AOF15 — (re)génération de l'échéancier d'un AO, IDEMPOTENTE : variante
    # asynchrone de ``services.generer_echeancier_ao``, appelée à la demande
    # après une création ou une prorogation. Le chemin synchrone du service
    # reste le chemin nominal ; la tâche n'est jamais périodique (c'est le
    # beat ``ao.rappeler_echeances`` qui surveille les dates au quotidien).
    'ao.generer_echeancier',
    # AOF153 — production du pack de dossier (9 pièces + planches + fusion +
    # ZIP) : bien trop lourde pour une requête HTTP, déclenchée à la demande et
    # IDEMPOTENTE par empreinte de contexte (un double-clic ne produit jamais
    # deux packs). Périodiser reviendrait à refabriquer des pièces figées.
    'ao.produire_pack',
    # AOF160 — classeur DIRECTEUR de rentabilité (xlsx) : export lourd à la
    # demande, ``visibilite='directeur'`` (exclu de tout manifeste de dépôt),
    # distribué par URL signée courte. Jamais périodique.
    'ao.produire_rentabilite_xlsx',
    # CAL23 — calcul de calepinage HORS budget synchrone : soumis à la demande
    # par ``core.jobs.submit(KIND_CALEPINAGE, …)`` depuis
    # ``apps/calepinage/views/moteur.py`` quand le coût estimé dépasse le
    # budget. Un job n'existe que si quelqu'un a envoyé un relevé : périodiser
    # recalculerait des toitures que personne n'a demandées.
    'calepinage.calculer',
    # CALX5 — simulation de production d'un calepinage : soumise à la
    # demande par ``POST calepinages/<pk>/simuler/``
    # (``apps/calepinage/views/simulation.py``), jamais par beat.
    'calepinage.simuler',
    # ACAL2019 — relance forcée du moteur unique par le bouton « Simuler » au
    # niveau de règles 15 (``services/simulation_auto.soumettre_relance_du_moteur``),
    # soumise à la demande, jamais par beat.
    'calepinage.relancer_moteur',
    # Lot 40 (D-ACAL-279) — « Tout recalculer » des réglages société : une tâche par
    # calepinage, soumise à la demande (``services/simulation_auto.relancer_pour_tout_recalculer``),
    # jamais par beat.
    'calepinage.recalculer_pose',
    # ACAL468 — balayage inclinaison × azimut d'un pan : soumis à la demande
    # par ``POST calepinages/<pk>/balayage/`` (``core.jobs.submit`` depuis
    # ``apps/calepinage/views/balayage.py``), jamais par beat.
    'calepinage.balayer',
    # ACAL2174 — mise en page du rapport d'étude hors requête : soumise à la
    # demande par ``GET calepinages/<pk>/rapport-etude.pdf/`` (``core.jobs.submit``
    # depuis ``services/documents/preparation_rapport.py``), jamais par beat.
    'calepinage.preparer_rapport',
    # ACAL421 (D-ACAL-35, 21/11) — recherche de l'emprise du bâtiment sur
    # OpenStreetMap : soumise à la demande par ``POST crm/leads/<id>/roof-footprint/recherche/``
    # (``core.jobs.submit`` depuis ``apps/crm/roof_views.py``), jamais par beat.
    'crm.chercher_emprise_toit',
    # NTAI17 — traitement IA d'une pièce GED (classification + extraction) :
    # déclenché À LA DEMANDE au dépôt du document (``.delay()`` depuis le
    # receiver ``ai_governance.receivers``, après commit), jamais périodique —
    # un job n'existe que si quelqu'un a déposé une pièce.
    'ai_governance.traiter_document_ai_job',
    # NTAI21 — transcription d'un appel commercial : déclenchée À LA DEMANDE au
    # téléversement de l'enregistrement (``.delay()`` après commit dans
    # ``conversation_ai.viewsets``), jamais périodique — un appel n'existe que
    # si quelqu'un a déposé son audio.
    'conversation_ai.transcrire_appel',
    # NTOBS6/NTOBS7 — export de RÉVERSIBILITÉ d'un tenant (ZIP complet, CSV
    # par dataset) : déclenché À LA DEMANDE par le POST direction de
    # ``core.export_registry`` (``.delay()`` puis 202 Accepted, suivi par un
    # ``ExportReversibiliteRun``). Jamais périodique — personne ne veut
    # reconstruire chaque nuit l'archive complète de chaque société.
    'core.export_reversibilite_tenant',
    # AACQ97 (décision fondateur 08/10/2026, D-AACQ — « Odoo MANUEL, l'ERP
    # fait foi ») — les deux lectures Odoo planifiées ont été RETIRÉES du
    # beat (`crm-sync-odoo-leads`, `adsengine-emit-capi-signatures`, voir
    # ``erp_agentique/celery.py``) : ces tâches ne se lancent plus qu'à la
    # main, sur demande. Décision consignée, pas une dette : ne pas les
    # replanifier sans nouvel accord du fondateur.
    'crm.sync_odoo_leads',
    'adsengine.emit_capi_signatures',
    # AMSG73 (D-AMSG-1) — relances de signataires d'UNE société, reprises à
    # l'ouverture de sa fenêtre des messages : posée par le balayage planifié
    # ``ged.signature_relances_expiration`` (``apply_async(eta=…)``), jamais
    # périodique en elle-même.
    'ged.relancer_signataires_societe',
}


def _all_shared_task_names():
    names = set()
    for base in ('apps', 'core'):
        root = BACKEND_ROOT / base
        for p in root.rglob('*.py'):
            txt = p.read_text(encoding='utf-8', errors='ignore')
            for m in re.finditer(
                    r"@shared_task\(name=['\"]([^'\"]+)['\"]", txt):
                names.add(m.group(1))
    return names


def _scheduled_task_names():
    beat = (BACKEND_ROOT / 'erp_agentique' / 'celery.py').read_text(
        encoding='utf-8')
    return set(re.findall(r"'task':\s*'([^']+)'", beat))


class Qx11BeatReachabilityTests(SimpleTestCase):
    def test_every_shared_task_is_scheduled_or_allowlisted(self):
        names = _all_shared_task_names()
        scheduled = _scheduled_task_names()
        missing = sorted(names - scheduled - ON_DEMAND_ALLOWLIST)
        self.assertEqual(
            missing, [],
            'Ces @shared_task ne sont NI planifiés NI dans '
            'ON_DEMAND_ALLOWLIST — ils ne tourneront jamais : ' + str(missing))

    def test_headline_ventes_reminders_are_scheduled(self):
        scheduled = _scheduled_task_names()
        self.assertIn('ventes.pre_echeance_reminders', scheduled)
        self.assertIn('ventes.devis_a_facturer_reminder', scheduled)

    def test_beat_schedule_imports_and_is_nonempty(self):
        from erp_agentique.celery import app
        self.assertGreater(len(app.conf.beat_schedule), 30)

    def test_passages_frequents_expirent(self):
        """ACEL4 — une entrée sans heure ni jour expire après sa période (pas de rafale)."""
        from celery.schedules import crontab
        from erp_agentique.celery import app
        frequentes = 0
        for nom, entree in app.conf.beat_schedule.items():
            s = entree['schedule']
            if not isinstance(s, crontab) or (
                    s.hour != set(range(24)) or s.day_of_week != set(range(7))
                    or s.day_of_month != set(range(1, 32))):
                continue
            frequentes += 1
            periode = 3600 // len(s.minute)
            expires = (entree.get('options') or {}).get('expires')
            self.assertTrue(expires and 0 < expires <= periode,
                            f'{nom} : expires={expires}, période={periode}')
        self.assertGreaterEqual(frequentes, 27)

    def test_rapports_programmes_passent_chaque_heure(self):
        """ACEL1 — les rapports programmés passent à chaque heure pile de 6 h à 23 h."""
        from erp_agentique.celery import app
        entrees = [e for e in app.conf.beat_schedule.values()
                   if e['task'] == 'reporting.email_saved_reports']
        self.assertEqual(len(entrees), 1)
        self.assertEqual(entrees[0]['schedule'].hour, set(range(6, 24)))
        self.assertEqual(entrees[0]['schedule'].minute, {0})
        expires = (entrees[0].get('options') or {}).get('expires')
        self.assertTrue(expires and 0 < expires <= 3600, expires)

    def test_visibility_timeout_depasse_toute_limite_dure(self):
        """ACEL7 — aucun message d'une tâche planifiée n'est re-livré pendant qu'elle tourne."""
        from django.conf import settings
        from erp_agentique.celery import app
        app.loader.import_default_modules()
        visibilite = settings.CELERY_BROKER_TRANSPORT_OPTIONS['visibility_timeout']
        for nom, entree in app.conf.beat_schedule.items():
            tache = app.tasks.get(entree['task'])
            limite = getattr(tache, 'time_limit', None) or settings.CELERY_TASK_TIME_LIMIT
            self.assertLess(limite, visibilite / 1.1, f"{nom} : {limite} s")
