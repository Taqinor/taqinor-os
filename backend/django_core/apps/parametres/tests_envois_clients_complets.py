"""La page « Ce que vos clients reçoivent » est-elle complète ?

Le test lit le programme EN MARCHE, jamais son texte source : toutes les tâches
enregistrées, les modèles d'e-mail, les actions d'automatisation et les avis
destinés aux comptes clients. Chacun est soit rattaché à un envoi du registre
``envois_clients.ENVOIS``, soit classé ici « n'écrit pas au client ». Un
nouveau venu est NOMMÉ dans l'échec.

Ce que ce test NE VOIT PAS :
* un e-mail ajouté directement dans une vue ou un service existant (sans
  nouvelle tâche, modèle, action ni avis) ;
* un nouvel envoi ajouté dans une tâche déjà classée ;
* une tâche classée ici à tort : le classement a été fait à la main, en lisant
  chaque tâche.
Il ne remplace donc pas la relecture d'une modification qui écrit au client."""
from types import SimpleNamespace
from unittest import mock

from django.test import SimpleTestCase
from django.utils.module_loading import import_string

from apps.automation.models import ActionType
from apps.notifications.types_evenements import EventType
from apps.parametres import envois_clients
from apps.parametres.models_email import EmailTemplate
from erp_agentique.celery import app

#: Tâches qui n'écrivent jamais au client (ménage, calculs, avis à l'équipe).
TACHES_SANS_CLIENT = frozenset("""
adminops.cloner_sandbox adminops.perimer_demandes_impersonation
adminops.purger_config_packages_anciens adminops.purger_evenements_usage
adminops.purger_sandbox_expires adminops.rappeler_sandbox_a_expirer
adminops.recalculer_health_score_tenants
adsengine.autopause_blast_radius adsengine.backfill_complet
adsengine.check_attribution_quality adsengine.daily_ads_digest
adsengine.decay_assumptions_weekly adsengine.emit_capi_signatures
adsengine.evaluate_guardrails adsengine.evaluate_optimization_rules
adsengine.evaluate_quarter_hourly adsengine.flag_dead_branches_weekly
adsengine.flag_stale_assets adsengine.generate_creative_variants
adsengine.generate_grounded_variants adsengine.generate_weekly_brief
adsengine.purge_expired_mirrors adsengine.rollup_insights_monthly
adsengine.run_active_flightplans adsengine.run_daily_reconciliation
adsengine.run_reward_divergence_check adsengine.sync_breakdowns_weekly
adsengine.sync_insights_daily adsengine.veille_etape
adsengine.watch_graph_version_eol
authentication.desactiver_comptes_dormants
authentication.purger_societes_demo_expirees
authentication.seed_demo_company_wizard
calepinage.balayer calepinage.calculer calepinage.juger_simulations
calepinage.preparer_rapport calepinage.recalculer_pose
calepinage.relancer_moteur calepinage.simuler
core.assurer_alertes_fiabilite_kpi core.balayer_travaux_orphelins
core.beat_heartbeat core.dispatch_outbox core.dump_database
core.ensure_partitions core.escalate_workflow_sla
core.executer_exports_planifies core.export_reversibilite_tenant
core.generer_sla_mensuel core.notifier_dossiers_echeance_depassee
core.notifier_fenetres_maintenance core.notifier_seuils_usage
core.purge_backups core.purge_idempotency_records
core.purger_donnees_fiabilite core.recalculer_couverture_i18n
core.recalculer_sla_perimes core.restore_drill core.run_retention
core.scan_live_isolation core.snapshot_tenant_usage
core.verifier_fraicheur_trust_center
crm.appointment_reminders crm.assembler_photos_toit crm.attribuer_leads_echus
crm.bilan_hebdo_relances crm.chercher_emprise_toit
crm.escalader_premier_contact crm.escalader_rappels_demandes
crm.notifier_relances_dues crm.poser_reveils_saisonniers
crm.reancrer_relances_demo crm.recalculer_scores_obsoletes
crm.recycler_leads_non_travailles crm.snapshot_forecast_hebdo
crm.sync_odoo_leads crm.traiter_chaine_acceptation
ged.lire_le_texte_du_pdf ged.migrer_pieces_jointes
ged.notifier_emetteurs_expiration_signature
ged.notifier_planifications_echues ged.purge_corbeille_echue
ged.relancer_demandes_document_dues ged.verifier_integrite_archives
identity.revoke_expired_break_glass
installations.alerter_poses_depassees
installations.generer_interventions_recurrentes
installations.meteo_planning_j3 installations.purger_demandes_achat_brouillon
installations.purger_positions_gps installations.relancer_rfq_en_attente
installations.signaler_interruptions_gps
monitoring.balayage_quotidien
notifications.daily_digest notifications.envoyer_apres_retouches
notifications.purge_notifications_anciennes
notifications.rappel_fetes_mobiles notifications.reveiller_snoozes
notifications.sweep_daily notifications.sweep_hot_leads
notifications.weekly_digest
outillage.calibrations_a_echeance
parametres.notifier_traductions_manquantes_hebdo
parametres.purge_audit_retention parametres.purger_traductions_orphelines
portail.deposer_document_ged
publicapi.deliver_webhook publicapi.expirer_jobs_bloques
publicapi.process_bulk_export_job publicapi.process_bulk_import_job
publicapi.retry_webhook_deliveries
reporting.controle_integrite reporting.evaluate_kpi_alertes
reporting.recalcul_nocturne_onboarding
sav.scan_auto_cloture_quotidien sav.scan_sla_breaches_quart_heure
sav.scan_sla_pre_alerts_and_escalations_quotidien
semantic.detecter_anomalies_metriques statuspage.rafraichir_composants
stock.alerter_surcapacite_zones stock.expiration_alerts
stock.export_mouvements_xlsx stock.generer_comptages_tournants
stock.liberer_vagues_planifiees stock.notifier_bcf_en_retard_buyer
stock.notifier_documents_conformite_expirants
stock.notifier_documents_fournisseur_expirants stock.recompute_reordering
stock.relancer_bcf_en_retard
taches.balayer taches.nocturne trash.purger_corbeille_transverse
uxviews.digest_favoris_obsoletes_hebdo
ventes.audit_coherence_nuit ventes.build_async_export
ventes.calculer_ecretage_onduleur ventes.check_overdue_factures
ventes.devis_a_facturer_reminder ventes.devis_automatique_depuis_lead
ventes.devis_followup_nudges ventes.engagement_followup_engine
ventes.expire_stale_devis ventes.generate_devis_pdf
ventes.generate_facture_pdf ventes.poll_inbound_mailboxes
ventes.ranger_totaux_affiches ventes.relancer_conception
ventes.rendre_pdf_signe ventes.resync_devis_apres_produit_modifie
ventes.simulate_bankable_study ventes.suivre_la_conception
visites.assembler_photos_toit
""".split())

#: Rapports programmés par une personne, aux adresses qu'elle a saisies : ce
#: n'est pas un message de l'application aux clients.
TACHES_DESTINATAIRES_SAISIS = frozenset({
    'reporting.email_saved_reports', 'reporting.envoyer_rapports_planifies'})

#: Modèles envoyés quand une personne clique, ou jamais envoyés.
GABARITS_SANS_ENVOI_AUTOMATIQUE = frozenset({
    'devis', 'facture', 'notification', 'envoi_devis'})

#: L'action ``send_email`` écrit au client (une ligne par règle) ; une boucle
#: peut la contenir. Les autres créent une tâche, un champ, un ticket…
ACTIONS_QUI_ECRIVENT = frozenset({'send_email', 'for_each'})
ACTIONS_SANS_ENVOI = frozenset({
    'send_whatsapp', 'send_sms', 'create_activity', 'assign_record',
    'set_field', 'create_sav_ticket', 'create_custom_record', 'wait',
    'server_action'})

#: Avis « portail » que rien n'envoie aujourd'hui, ou destinés à l'équipe.
AVIS_SANS_CLIENT = frozenset({
    'portail_devis_pret', 'portail_facture_echue', 'portail_demande_client'})


def _declares(champ):
    return {nom for envoi in envois_clients.ENVOIS
            for nom in getattr(envoi, champ)}


def _taches_du_programme():
    app.loader.import_default_modules()
    planifiees = {e['task'] for e in app.conf.beat_schedule.values()}
    # Une tâche fabriquée par un autre test de la suite n'est pas un envoi.
    return planifiees | {
        nom for nom, tache in app.tasks.items()
        if not nom.startswith('celery.') and 'tests' not in tache.__module__}


def ecarts():
    """``{famille: (non déclarés, déclarés qui n'existent plus)}``."""
    familles = {
        'tâches': (_taches_du_programme(),
                   _declares('taches') | TACHES_SANS_CLIENT
                   | TACHES_DESTINATAIRES_SAISIS
                   | set(envois_clients.TACHES_AUTOMATISATION)),
        "modèles d'e-mail": (set(EmailTemplate.Cle.values),
                             _declares('gabarits')
                             | GABARITS_SANS_ENVOI_AUTOMATIQUE),
        "actions d'automatisation": (
            set(ActionType.values), ACTIONS_QUI_ECRIVENT | ACTIONS_SANS_ENVOI),
        'avis aux comptes clients': (
            {v for v in EventType.values if v.startswith('portail_')},
            _declares('evenements') | AVIS_SANS_CLIENT),
    }
    return {famille: (sorted(reel - connu), sorted(connu - reel))
            for famille, (reel, connu) in familles.items()
            if reel != connu}


#: TP-48 — l'essai qui coupe chaque envoi et vérifie que rien ne part.
ESSAIS_COUPURE = {
    'facture_impayee': (
        'apps.facturation.tests.test_afac_relance_echec_envoi.'
        'RelanceEchecEnvoiTests',
        'test_relance_coupee_par_la_societe_garde_niveau_et_date'),
    'releve_mensuel': (
        'apps.ventes.tests.test_xfac25_releve_mensuel.XFAC25ReleveMensuelTests',
        'test_releve_coupe_par_la_societe'),
    'rappel_rendez_vous': (
        'apps.installations.tests_xfsm6_rappel_rdv.TestRappelRdvJ1',
        'test_rappel_coupe_par_la_societe_ni_email_ni_brouillon'),
    'devis_accepte': (
        'apps.ventes.tests.test_qjr134_acceptation_atomique.'
        'LaConfirmationVaAuxDeuxParties',
        'test_confirmation_coupee_par_la_societe'),
    'livraison': (
        'apps.installations.tests_xstk22_livraison_client.'
        'TestNotificationTransit',
        'test_livraison_coupee_par_la_societe_rien_ne_part'),
    'etape_chantier': (
        'apps.installations.tests_revue_chantier_reception.'
        'PortailDocumentsRemiseTests',
        'test_avis_d_etape_coupe_par_la_societe'),
    'document_a_signer': (
        'apps.ged.tests.test_xged2_multi_signataires.RelancesTests',
        'test_rappels_coupes_par_la_societe'),
    'accuse_whatsapp': (
        'apps.adsengine.tests.test_whatsapp_ack.AccuseHorsHeuresTests',
        'test_accuse_coupe_par_la_societe_rien'),
}


class InterrupteursProuvesTests(SimpleTestCase):
    def test_chaque_interrupteur_a_son_essai_de_coupure(self):
        """Un interrupteur sans essai pourrait être un faux bouton."""
        self.assertEqual(
            set(ESSAIS_COUPURE), set(envois_clients.TITRES_COUPABLES))
        for cle, (classe, essai) in ESSAIS_COUPURE.items():
            self.assertTrue(hasattr(import_string(classe), essai), cle)

    def test_seuls_les_codes_et_liens_demandes_restent_sans_arret(self):
        """D-PP-39 — la liste de ce qui n'a pas d'interrupteur ici, et rien
        d'autre : les réponses que la personne demande elle-même, et les deux
        envois qui ont déjà leur arrêt (0 jour, réglages du SAV)."""
        self.assertEqual(
            {e.cle for e in envois_clients.ENVOIS if not e.interrupteur},
            {'facture_avant_echeance', 'suivi_sav', 'code_signature_devis',
             'code_lecture_devis', 'code_document', 'lien_mot_de_passe'})


class ListeCompleteTests(SimpleTestCase):
    def test_chaque_envoi_possible_est_declare(self):
        self.assertEqual(ecarts(), {}, (
            'À déclarer dans envois_clients.ENVOIS si le client reçoit '
            "quelque chose, sinon à classer dans ce test."))

    def test_rien_n_est_a_la_fois_envoye_et_classe_sans_client(self):
        self.assertFalse(_declares('taches') & TACHES_SANS_CLIENT)
        self.assertFalse(
            _declares('gabarits') & GABARITS_SANS_ENVOI_AUTOMATIQUE)
        self.assertFalse(_declares('evenements') & AVIS_SANS_CLIENT)

    def test_une_tache_nouvelle_non_declaree_est_nommee(self):
        _taches_du_programme()
        promo = SimpleNamespace(__module__='apps.ventes.tasks')
        with mock.patch.dict(app.tasks, {'ventes.promo_clients': promo}):
            self.assertEqual(
                ecarts(), {'tâches': (['ventes.promo_clients'], [])})

    def test_un_envoi_retire_du_registre_est_nomme(self):
        sans_rappel = tuple(e for e in envois_clients.ENVOIS
                            if e.cle != 'rappel_rendez_vous')
        with mock.patch.object(envois_clients, 'ENVOIS', sans_rappel):
            self.assertEqual(ecarts(), {
                'tâches': (['installations.rappel_rdv_j1'], []),
                "modèles d'e-mail": (['rappel_rdv'], [])})
