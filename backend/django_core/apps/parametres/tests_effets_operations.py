"""Preuve que les réglages Opérations (stock, terrain, SAV) changent le
comportement. ``EFFETS`` nomme le test qui le prouve, ``MORTS`` les réglages
sans lecteur en production."""
import datetime
from decimal import Decimal
from unittest import mock

from django.test import TestCase
from django.utils import timezone

from apps.crm.models import Client
from apps.installations import field_capture, field_services, services as inst_services
from apps.installations.models import (
    ChecklistEtapeModele, ChecklistTemplate, ConsommationLigne,
    FicheInterventionTemplate, Intervention, MaterielConsommation, Projet,
    RegleApprobationAchat, SafetyChecklistSlot, ShotListSlot, StageModele,
    TypeInterventionPlan,
)
from apps.installations.tests_ch2_gates import auth, make_company, make_installation, make_user
from apps.parametres.models import CompanyProfile

EFFETS = {
    'CompanyProfile.escompte_pct_defaut': (
        'apps.parametres.tests_effets_operations.ProfilEffetsTests.test_escompte_par_defaut_repris_sur_la_'
        'facture'),
    'CompanyProfile.escompte_jours_defaut': (
        'apps.parametres.tests_effets_operations.ProfilEffetsTests.test_escompte_par_defaut_repris_sur_la_'
        'facture'),
    'CompanyProfile.credit_hold_retard_jours': (
        'apps.parametres.tests_effets_operations.ProfilEffetsTests.test_retard_tolere_avant_blocage_credit'),
    'CompanyProfile.overage_seuil_pct': (
        'apps.parametres.tests_effets_operations.ProfilEffetsTests.test_seuil_de_depassement_materiel'),
    'CompanyProfile.tolerance_ecart_reglement': (
        'apps.ventes.tests.test_xfac13_abandon_creance.XFAC13AbandonCreanceTests.test_auto_writeoff_under_'
        'tolerance_on_payment'),
    'CompanyProfile.revue_factures_active': (
        'apps.ventes.tests.test_xfac18_revue_facture.XFAC18RevueFactureTests.test_flag_on_commercial_cannot_'
        'emit_own_facture'),
    'CompanyProfile.factures_immuables': (
        'apps.ventes.tests.test_zfac1_remettre_brouillon.TestRemettreBrouillon.test_remettre_brouillon_'
        'immutabilite_active_refuse'),
    'CompanyProfile.credit_hold_actif': (
        'apps.ventes.tests.test_facturer_complet.FacturerVenteEndpointVNT31.test_override_credit_passe_le_'
        'blocage_credit'),
    'CompanyProfile.arrondi_caisse': (
        'apps.ventes.tests.test_zfac11_arrondi_caisse.ArrondiCaisseEncaissementTests.test_cash_payment_'
        'rounds_and_traces_ecart'),
    'CompanyProfile.dgi_export_actif': 'apps.ventes.tests.test_dgi.TestToggleOffInvisible.test_endpoints_work_when_on',
    'CompanyProfile.dgi_transmission_actif': (
        'apps.ventes.tests.test_xfac29_dgi_transmission.TestMockProviderTransmission.test_mock_transmission_'
        'succeeds_via_service'),
    'CompanyProfile.dgi_transmission_provider': (
        'apps.ventes.tests.test_xfac29_dgi_transmission.TestMockProviderTransmission.test_mock_transmission_'
        'succeeds_via_service'),
    'CompanyProfile.taux_horaire_sav': (
        'apps.ventes.tests.test_settings.LecturesMoteurSansCreationTests.test_main_d_oeuvre_du_ticket_sav'),
    'CompanyProfile.exiger_acompte_avant_planification': (
        'apps.installations.tests_acht_machine_etats.MachineEtatsChantierTests.test_acht1500_saut_arrete_par_'
        'l_acompte_rien_ecrit'),
    'CompanyProfile.methode_reservation_stock': (
        'apps.installations.tests_zstk11_methode_reservation_stock.TestMethodeReservationManuelle.test_'
        'creation_chantier_ne_seme_pas_automatiquement'),
    'CompanyProfile.jours_alerte_peremption': (
        'apps.stock.test_zstk2_expiration_alerts_task.TestFenetreConfigurable.test_fenetre_elargie_inclut_un_'
        'lot'),
    'CompanyProfile.reserver_stock_bc': (
        'apps.facturation.tests.test_afac_bc_machine_etats.BcMachineEtatsTests.test_toggle_on_reservation'),
    'CompanyProfile.stock_lots_series_actif': (
        "frontend/src/pages/stock/PilotageStock.test.jsx::masque la colonne Lot du registre quand la société "
        "l'a désactivée"),
    'CompanyProfile.signature_client_obligatoire': (
        'apps.installations.tests_ez7_signature_obligatoire.TestSignatureObligatoire.test_reglage_on_sans_'
        'signature_bloque'),
    'CompanyProfile.securite_obligatoire_avant_demarrage': (
        'apps.installations.tests_field_sync.CheckinStatutSurSiteTests.test_refus_de_garde_garde_l_arrivee'),
    'CompanyProfile.default_installer': (
        'apps.installations.tests.TestDefaultInstaller.test_default_installer_used_when_configured'),
    'CompanyProfile.heure_depart_depot': (
        'apps.installations.tests_journee_terrain.JourneeTerrainTests.test_demain_chantier_et_a_charger'),
    'AchatsParametres.bloquer_paiement_conformite_expiree': (
        'apps.stock.test_xpur1_conformite_fournisseur.TestPaiementGate.test_gate_on_blocks_payment_when_'
        'expired'),
    'AchatsParametres.ras_tva_actif': (
        'apps.stock.test_wir26_achats_parametres_ecran.TestRasTvaBoutEnBoutViaEcran.test_toggle_via_api_'
        'applique_la_retenue_au_paiement_suivant'),
    'AchatsParametres.tolerance_prix_pct': (
        'apps.stock.test_ntp2p9_tolerance_categorie.TestDefautSocieteSansOverride.test_sans_ligne_categorie_'
        'retombe_sur_defaut_societe'),
    'AchatsParametres.seuil_deviation_prix_pct': (
        'apps.stock.test_xpur13_prix_bcf.TestCheckPrixLigneBcfDeviation.test_ecart_au_dessus_du_seuil_leve_'
        'warning'),
    'AchatsParametres.einvoicing_entrant_actif': (
        'apps.stock.test_xpur26_einvoicing_entrant.TestDepuisUblEndpoint.test_endpoint_cree_brouillon_quand_'
        'flag_actif'),
    'AchatsParametres.bloquer_stock_perime': (
        'apps.stock.test_xstk6_lot_entrepot.TestGardePerime.test_sortie_lot_perime_autorisee_si_flag_off'),
    'AchatsParametres.stock_negatif_autorise': (
        'apps.stock.test_xstk8_stock_negatif.TestGuardHelper.test_resultat_negatif_autorise_si_flag_actif'),
    'AchatsParametres.relance_bcf_actif': (
        'apps.stock.test_wir26_achats_parametres_ecran.TestAchatsParametresApi.test_relance_bcf_activee_par_'
        'l_ecran_propose_une_relance'),
    'AchatsParametres.budget_departement_actif': (
        'apps.stock.test_ntp2p4_budget_departement.BudgetActifTests.test_soumission_hors_budget_refusee_400'),
    'AchatsParametres.onboarding_fournisseur_obligatoire': (
        'apps.stock.test_ntp2p7_onboarding_fournisseur.OnboardingObligatoireTests.test_sans_dossier_le_bcf_'
        'est_refuse'),
    'AchatsParametres.heure_coupure_vagues': (
        'apps.stock.test_ntwms12_liberation_vagues.TestLiberationAutoHeure.test_creee_apres_la_coupure_'
        'attend_le_lendemain'),
    'AchatsParametres.seuil_approbation_transfert': (
        'apps.stock.test_gestes_camionnette.ChargerTests.test_le_seuil_d_approbation_refuse_encore'),
    'AchatsParametres.purge_brouillon_jours': (
        'apps.stock.test_ntp2p35_purge_brouillon_jours.PurgeBrouillonJoursTests.test_une_valeur_configuree_'
        'est_respectee'),
    'AchatsParametres.sod_stricte': (
        'apps.installations.tests_fg312_approbation_bcf.TestApprobation.test_sod_createur_ne_peut_approuver_'
        'son_bcf'),
    'AchatsParametres.tolerance_prix_absolu_mad': (
        'apps.parametres.tests_effets_operations.StockEffetsTests.test_tolerance_absolue_du_rapprochement'),
    'ParametresNegoce.consignation_activee': (
        'apps.stock.test_ntdst30_parametres_negoce.Ntdst31ActivationModulaireTests.test_consignation_'
        'desactivee_renvoie_403_meme_a_un_admin'),
    'ParametresNegoce.atp_horizon_jours': (
        'apps.parametres.tests_effets_operations.StockEffetsTests.test_horizon_de_disponibilite'),
    'RegleCodeBarres.priorite': (
        'apps.stock.test_zstk12_nomenclature_code_barres.TestPrioriteRegles.test_regle_priorite_plus_basse_'
        'gagne'),
    'RegleCodeBarres.motif': (
        'apps.stock.test_zstk12_nomenclature_code_barres.TestPrioriteRegles.test_regle_priorite_plus_basse_'
        'gagne'),
    'RegleCodeBarres.encode': (
        'apps.stock.test_zstk12_nomenclature_code_barres.TestPrioriteRegles.test_regle_priorite_plus_basse_'
        'gagne'),
    'RegleCodeBarres.est_regex': (
        'apps.parametres.tests_effets_operations.StockEffetsTests.test_regle_code_barres_en_expression_'
        'reguliere'),
    'KitProduit.composants': 'apps.parametres.tests_effets_operations.StockEffetsTests.test_composition_du_kit',
    'RegleApprobationAchat.priorite': (
        'apps.installations.tests_ntp2p2_approbation_achat.ArbitrageRegleApprobationAchatTests.test_regle_la_'
        'plus_prioritaire_gagne'),
    'RegleApprobationAchat.chantier': (
        'apps.installations.tests_ntp2p2_approbation_achat.ArbitrageRegleApprobationAchatTests.test_regle_'
        'ciblee_chantier_bat_la_generique'),
    'RegleApprobationAchat.actif': (
        'apps.installations.tests_ntp2p2_approbation_achat.ArbitrageRegleApprobationAchatTests.test_regle_'
        'inactive_ignoree'),
    'RegleApprobationAchat.nombre_approbateurs': (
        'apps.installations.tests_ntp2p2_approbation_achat.ApprobationAchatSequentielleTests.test_les_deux_'
        'etapes_validees_approuvent_la_demande'),
    'RegleApprobationAchat.niveau_approbation': (
        'apps.installations.tests_ntp2p2_approbation_achat.ApprobationAchatSequentielleTests.test_palier_et_'
        'approbateurs_distincts'),
    'RegleApprobationAchat.montant_min': (
        'apps.installations.tests_ntp2p2_approbation_achat.ApprobationAchatSequentielleTests.test_demande_'
        'sous_le_seuil_nest_pas_soumise_a_approbation'),
    'RegleApprobationAchat.autorise_depassement_budget': (
        'apps.stock.test_ntp2p4_budget_departement.BudgetActifTests.test_derogation_par_regle_approbation_'
        'laisse_passer'),
    'RegleApprobationAchat.montant_max': (
        'apps.parametres.tests_effets_operations.ApprobationAchatEffetsTests.test_montant_maximum'),
    'RegleApprobationAchat.programme': (
        'apps.parametres.tests_effets_operations.ApprobationAchatEffetsTests.test_programme_cible'),
    'EtapeApprobationAchat.niveau_approbation': (
        'apps.installations.tests_ntp2p2_approbation_achat.ApprobationAchatSequentielleTests.test_palier_et_'
        'approbateurs_distincts'),
    'ChecklistTemplate.type_installation': (
        'apps.installations.tests.TestChecklistTemplates.test_template_auto_selected_by_type'),
    'ChecklistTemplate.niveau_tension': (
        'apps.installations.tests_ciq611_template_ci.TemplateCITest.test_template_par_niveau_choisi_en_'
        'premier'),
    'ChecklistTemplate.actif': (
        'apps.installations.tests.TestChecklistTemplates.test_inactive_typed_template_falls_back_to_default'),
    'ChecklistTemplate.ordre': 'apps.parametres.tests_effets_operations.ChecklistEffetsTests.test_ordre_des_modeles',
    'ChecklistEtapeModele.photo_obligatoire': (
        'apps.installations.tests_cht23_gates_configurables.TestGatePhotosMinimumConfigurable.test_checklist_'
        'photo_obligatoire_manquante_bloque_avant_le_comptage'),
    'ChecklistEtapeModele.cle': (
        'apps.parametres.tests_effets_operations.ChecklistEffetsTests.test_etapes_copiees_du_modele'),
    'ChecklistEtapeModele.libelle': (
        'apps.parametres.tests_effets_operations.ChecklistEffetsTests.test_etapes_copiees_du_modele'),
    'ChecklistEtapeModele.ordre': (
        'apps.parametres.tests_effets_operations.ChecklistEffetsTests.test_etapes_copiees_du_modele'),
    'ChecklistEtapeModele.capture_serie': (
        'apps.parametres.tests_effets_operations.ChecklistEffetsTests.test_etapes_copiees_du_modele'),
    'ChecklistEtapeModele.actif': (
        'apps.parametres.tests_effets_operations.ChecklistEffetsTests.test_etapes_copiees_du_modele'),
    'ChecklistEtapeModele.template': (
        'apps.parametres.tests_effets_operations.ChecklistEffetsTests.test_etapes_copiees_du_modele'),
    'StageModele.bloquant': 'apps.installations.tests_ch2_gates.GateApiTests.test_avancer_etape_bloque_puis_passe',
    'StageModele.exige_tests': 'apps.installations.tests_ch2_gates.GateApiTests.test_avancer_etape_bloque_puis_passe',
    'StageModele.statut_legacy': 'apps.installations.tests_ch2_gates.GateApiTests.test_avancer_etape_bloque_puis_passe',
    'StageModele.checklist_pct_min': (
        'apps.installations.tests_cht23_gates_configurables.TestGateChecklistPourcentageConfigurable.test_'
        'pct_80_passe_a_4_sur_5'),
    'StageModele.exige_checklist': (
        'apps.installations.tests_cht23_gates_configurables.TestGateChecklistPourcentageConfigurable.test_'
        'defaut_100_bloque_a_4_sur_5'),
    'StageModele.photos_min': (
        'apps.installations.tests_cht23_gates_configurables.TestGatePhotosMinimumConfigurable.test_photos_'
        'min_3_bloque_a_2_photos'),
    'StageModele.exige_photos': (
        'apps.installations.tests_cht23_gates_configurables.TestGatePhotosMinimumConfigurable.test_checklist_'
        'photo_obligatoire_manquante_bloque_avant_le_comptage'),
    'StageModele.exige_dossier': (
        'apps.installations.tests_ch2_gates.GateBlockingServiceTests.test_gate_dossier_bloque_puis_autorise'),
    'StageModele.exige_hse': 'apps.installations.tests_ciq623_hse.HseMinimalTest.test_societe_amorcee_etape_exige_hse',
    'StageModele.actif': 'apps.installations.tests_ch1_stages.SeedStagesTests.test_stages_actifs_filtre_les_inactives',
    'StageModele.exige_pack': (
        'apps.parametres.tests_effets_operations.EtapesChantierEffetsTests.test_exigence_pack_de_remise'),
    'StageModele.exige_series': (
        'apps.parametres.tests_effets_operations.EtapesChantierEffetsTests.test_exigence_numeros_de_serie'),
    'StageModele.exige_materiel': (
        'apps.parametres.tests_effets_operations.EtapesChantierEffetsTests.test_exigence_materiel'),
    'StageModele.cle': (
        'apps.parametres.tests_effets_operations.EtapesChantierEffetsTests.test_cle_libelle_et_ordre_de_l_'
        'etape'),
    'StageModele.libelle': (
        'apps.parametres.tests_effets_operations.EtapesChantierEffetsTests.test_cle_libelle_et_ordre_de_l_'
        'etape'),
    'StageModele.ordre': (
        'apps.parametres.tests_effets_operations.EtapesChantierEffetsTests.test_cle_libelle_et_ordre_de_l_'
        'etape'),
    'SafetyChecklistSlot.niveau_tension': (
        'apps.installations.tests_ciq624_consignes_ci.ConsignesCITest.test_consigne_mt_seulement_sur_'
        'chantier_mt'),
    'SafetyChecklistSlot.actif': (
        'apps.parametres.tests_effets_operations.TerrainEffetsTests.test_consignes_de_securite_copiees'),
    'SafetyChecklistSlot.cle': (
        'apps.parametres.tests_effets_operations.TerrainEffetsTests.test_consignes_de_securite_copiees'),
    'SafetyChecklistSlot.libelle': (
        'apps.parametres.tests_effets_operations.TerrainEffetsTests.test_consignes_de_securite_copiees'),
    'SafetyChecklistSlot.ordre': (
        'apps.parametres.tests_effets_operations.TerrainEffetsTests.test_consignes_de_securite_copiees'),
    'ShotListSlot.obligatoire': (
        'apps.installations.tests_aud324_n1_dispatch.DispatchN1Tests.test_pas_de_carte_photos_sans_creneau_'
        'obligatoire'),
    'ShotListSlot.cle': 'apps.parametres.tests_effets_operations.TerrainEffetsTests.test_liste_des_photos',
    'ShotListSlot.libelle': 'apps.parametres.tests_effets_operations.TerrainEffetsTests.test_liste_des_photos',
    'ShotListSlot.phase': 'apps.parametres.tests_effets_operations.TerrainEffetsTests.test_liste_des_photos',
    'ShotListSlot.ordre': 'apps.parametres.tests_effets_operations.TerrainEffetsTests.test_liste_des_photos',
    'ShotListSlot.actif': 'apps.parametres.tests_effets_operations.TerrainEffetsTests.test_liste_des_photos',
    'FicheInterventionTemplate.type_intervention': (
        'apps.installations.tests_zfsm1_fiche_template.TestFicheReleveMaterialisation.test_fiche_endpoint_'
        'none_without_matching_template'),
    'FicheInterventionTemplate.actif': (
        'apps.parametres.tests_effets_operations.TerrainEffetsTests.test_gabarit_de_fiche_actif'),
    'TypeInterventionPlan.libelle_contexte': (
        'apps.installations.tests_agr605_checklist_pompage.PlanInterventionsPompageTests.test_creer_'
        'interventions_standard_agricole'),
    'TypeInterventionPlan.type_intervention_cle': (
        'apps.installations.tests_agr605_checklist_pompage.PlanInterventionsPompageTests.test_creer_'
        'interventions_standard_agricole'),
    'TypeInterventionPlan.type_installation': (
        'apps.parametres.tests_effets_operations.TerrainEffetsTests.test_plan_d_interventions_par_type_et_'
        'ordre'),
    'TypeInterventionPlan.ordre': (
        'apps.parametres.tests_effets_operations.TerrainEffetsTests.test_plan_d_interventions_par_type_et_'
        'ordre'),
    'KitOutillage.actif': (
        'apps.parametres.tests_effets_operations.TerrainEffetsTests.test_kit_outillage_preselectionne'),
    'KitOutillage.type_intervention': (
        'apps.parametres.tests_effets_operations.TerrainEffetsTests.test_kit_outillage_preselectionne'),
    'KitOutillage.ordre': (
        'apps.parametres.tests_effets_operations.TerrainEffetsTests.test_kit_outillage_preselectionne'),
    'SavSlaSettings.sla_resolution_days': (
        'apps.sav.tests_fg81_fg90.TestSavSlaSettings.test_sla_due_at_computed_at_ticket_creation'),
    'SavSlaSettings.sla_par_priorite': 'apps.sav.tests_fg81_fg90.TestSavSlaSettings.test_days_for_uses_par_priorite',
    'SavSlaSettings.sla_jours_ouvres': 'apps.sav.tests_xsav5.XSAV5WorkingDaysSlaTest.test_on_saute_le_weekend',
    'SavSlaSettings.sla_heures_ouvrees_actif': (
        'apps.sav.tests_ntsrv11.NTSRV11ReglagesTest.test_compute_sla_due_at_en_heures_ouvrees'),
    'SavSlaSettings.sla_warning_days': (
        'apps.sav.tests_xsav6.XSAV6PreAlertEscalationTest.test_pre_alerte_j_moins_x_au_technicien'),
    'SavSlaSettings.escalade_activee': (
        'apps.sav.tests_xsav6.XSAV6PreAlertEscalationTest.test_escalade_au_tier_responsable_apres_violation'),
    'SavSlaSettings.sla_breach_enabled': (
        'apps.sav.tests_asav57_sla_interrupteur.SlaInterrupteurTests.test_echeance_sans_notification'),
    'SavSlaSettings.affectation_auto_sav': (
        'apps.sav.tests_xsav9.XSAV9AffectationAutoTest.test_on_affecte_le_technicien_le_moins_charge'),
    'SavSlaSettings.auto_cloture_jours': (
        'apps.sav.tests_xsav24.XSAV24AutoClotureTest.test_sous_le_delai_pas_de_cloture'),
    'SavSlaSettings.recidive_fenetre_jours': (
        'apps.sav.tests_xfsm15.XFSM15RecidiveTest.test_fenetre_configurable_a_zero_desactive'),
    'SavSlaSettings.notifications_client_sav': (
        'apps.sav.tests_xsav4.XSAV4NotificationsClientTest.test_off_par_defaut_aucune_notification'),
    'SavSlaSettings.textes_client': (
        'apps.sav.tests_xsav4.MessagesClientD1D18Test.test_quatre_textes_jamais_la_nuit_ni_a_un_oppose_ni_vides'),
    'SavSlaSettings.delais_garantie_marques': (
        'apps.sav.tests_asav37_dates_rma.DossierFabricantTests.test_delais_par_marque_sans_casse_ni_accents'),
    'SavSlaSettings.horaires_ouvres': 'apps.parametres.tests_effets_operations.SavEffetsTests.test_heures_ouvrees',
    'SavSlaSettings.sla_response_days': (
        'apps.parametres.tests_effets_operations.SavEffetsTests.test_delai_de_premiere_reponse'),
    'SavSlaSettings.generation_auto_visites': (
        'apps.parametres.tests_effets_operations.SavEffetsTests.test_generation_automatique_des_visites'),
    'SavSlaSettings.visites_avance_jours': (
        'apps.parametres.tests_effets_operations.SavEffetsTests.test_generation_automatique_des_visites'),
    'SavSlaSettings.suivre_tous_tickets_sav': (
        'apps.parametres.tests_effets_operations.SavEffetsTests.test_suiveurs_de_tous_les_tickets'),
    'SavSlaSettings.worksheets_maintenance_actifs': (
        'apps.parametres.tests_effets_operations.SavEffetsTests.test_feuilles_de_maintenance'),
    'SavSlaSettings.csat_detaille_actif': (
        'apps.parametres.tests_effets_operations.SavEffetsTests.test_enquete_de_satisfaction_detaillee'),
    'MonitoringSettings.auto_create_ticket': (
        'apps.monitoring.tests.TestUnderperformance.test_underperf_flag_without_auto_ticket'),
    'MonitoringSettings.underperf_threshold_pct': (
        'apps.parametres.tests_effets_operations.MonitoringEffetsTests.test_seuil_de_sous_performance'),
    'MonitoringConfig.provider': 'apps.monitoring.tests.TestSwappableProvider.test_sync_imports_then_idempotent',
    'MonitoringConfig.expected_annual_kwh': (
        'apps.monitoring.test_ciq643_sans_attendu_invente.TestSansAttenduInvente.test_expected_recent_none_'
        'sans_reference'),
    'MonitoringConfig.enabled': (
        'apps.parametres.tests_effets_operations.MonitoringEffetsTests.test_connecteur_active_avec_'
        'identifiants'),
    'MonitoringConfig.credentials': (
        'apps.parametres.tests_effets_operations.MonitoringEffetsTests.test_connecteur_active_avec_'
        'identifiants'),
}

MORTS = {
    'CompanyProfile.comptabilite_auto_ecritures': 'Aucun lecteur hors modèle et test des montants ; absent des écrans.',
    'CompanyProfile.mode_garde_habilitation': 'Aucun lecteur hors modèle et libellé du journal ; absent des écrans.',
    'CompanyProfile.stock_colisage_actif': (
        'Chargé par useStockFlags mais aucun écran ne le consomme ; visible dans Paramètres, Stock.'),
    'CompanyProfile.stock_scan_actif': (
        'Chargé par useStockFlags mais aucun écran ne le consomme ; visible dans Paramètres, Stock.'),
    'CompanyProfile.ocr_serie_provider': (
        'Fournisseur sans implémentation : toute valeur donne le même résultat ; visible dans Sécurité '
        'terrain.'),
    'CompanyProfile.transcription_provider': (
        'Fournisseur sans implémentation : toute valeur donne le même résultat ; visible dans Sécurité '
        'terrain.'),
    'CompanyProfile.photo_qa_provider': (
        'Ne change qu’un drapeau d’une route que le frontend n’appelle jamais ; visible dans Sécurité '
        'terrain.'),
    'AchatsParametres.tolerance_quantite_pct': (
        'Aucun lecteur en production ; visible sur la page des paramètres achats.'),
    'AchatsParametres.rapprochement_3voies_auto': 'Aucun lecteur hors modèle ; absent des écrans.',
    'AchatsParametres.plafond_notes_frais_actif': 'Son sélecteur n’est appelé que par un test.',
    'ParametresNegoce.van_sales_active': 'Aucun lecteur, l’API refuse la saisie (400) ; absent des écrans.',
    'ParametresNegoce.seuil_alerte_rfa_pct': 'Aucun lecteur, l’API refuse la saisie (400) ; absent des écrans.',
    'ParametresNegoce.heures_tournee_defaut': 'Aucun lecteur, l’API refuse la saisie (400) ; absent des écrans.',
    'ParametresNegoce.seuil_alerte_marge_pct': 'Aucun lecteur, l’API refuse la saisie (400) ; absent des écrans.',
    'ParametresNegoce.cout_rupture_jour_mad': 'Aucun lecteur, l’API refuse la saisie (400) ; absent des écrans.',
    'KitProduit.is_archived': 'Lu seulement par exploser_kit_par_id, sans appelant en production ; absent des écrans.',
}

AUJ = datetime.date.today()


def regler(company, **champs):
    profil = CompanyProfile.get(company=company)
    for nom, valeur in champs.items():
        setattr(profil, nom, valeur)
    profil.save()


def modifier(obj, **champs):
    for nom, valeur in champs.items():
        setattr(obj, nom, valeur)
    obj.save()
    return obj


def intervention(company, **champs):
    champs.setdefault('type_intervention', 'pose')
    return Intervention.objects.create(
        company=company, installation=make_installation(company), **champs)


class ProfilEffetsTests(TestCase):
    def setUp(self):
        self.company = make_company()
        self.admin = make_user(self.company, 'admin')
        self.api = auth(self.admin)
        self.client_obj = Client.objects.create(company=self.company, nom='Effets')

    def test_escompte_par_defaut_repris_sur_la_facture(self):
        for pct, jours in ((Decimal('2.00'), 10), (Decimal('3.50'), 21)):
            regler(self.company, escompte_pct_defaut=pct, escompte_jours_defaut=jours)
            r = self.api.post('/api/django/ventes/factures/', {
                'client': self.client_obj.id, 'taux_tva': '20.00'}, format='json')
            self.assertEqual(r.status_code, 201, r.data)
            self.assertEqual(Decimal(r.data['escompte_pct']), pct)
            self.assertEqual(r.data['escompte_jours'], jours)

    def test_retard_tolere_avant_blocage_credit(self):
        from apps.facturation.models import Facture, LigneFacture
        from apps.stock.models import Produit
        from apps.ventes.domain.recouvrement import CreditHoldError, verifier_credit_hold

        facture = Facture.objects.create(
            company=self.company, client=self.client_obj, reference='FAC-EFFETS-1',
            statut='emise', date_echeance=AUJ - datetime.timedelta(days=10))
        produit = Produit.objects.create(
            company=self.company, nom='Panneau', sku='EFF-CH', prix_vente=Decimal('100'))
        LigneFacture.objects.create(
            facture=facture, produit=produit, designation='Panneau', quantite=1,
            prix_unitaire=Decimal('100'), taux_tva=Decimal('20'))
        regler(self.company, credit_hold_actif=True, credit_hold_retard_jours=30)
        verifier_credit_hold(self.client_obj)
        regler(self.company, credit_hold_retard_jours=5)
        with self.assertRaises(CreditHoldError):
            verifier_credit_hold(self.client_obj)

    def test_seuil_de_depassement_materiel(self):
        cons = MaterielConsommation.objects.create(
            company=self.company, intervention=intervention(self.company))
        ConsommationLigne.objects.create(
            company=self.company, consommation=cons, designation='Câble',
            quantite_prevue=10, quantite_utilisee=12)
        for seuil, lignes in ((Decimal('10'), 1), (Decimal('50'), 0)):
            regler(self.company, overage_seuil_pct=seuil)
            self.assertEqual(len(field_capture.consommation_overage(cons)), lignes)


class StockEffetsTests(TestCase):
    def setUp(self):
        from apps.stock.models import BonCommandeFournisseur, Fournisseur, Produit

        self.company = make_company()
        self.fournisseur = Fournisseur.objects.create(company=self.company, nom='F')
        self.produit = Produit.objects.create(
            company=self.company, nom='Onduleur', sku='EFF-OND',
            prix_vente=Decimal('200'), prix_achat=Decimal('100'))
        self.bcf = BonCommandeFournisseur.objects.create(
            company=self.company, reference='BCF-EFFETS-1',
            fournisseur=self.fournisseur,
            statut=BonCommandeFournisseur.Statut.ENVOYE,
            date_confirmee_fournisseur=AUJ + datetime.timedelta(days=10))

    def _ligne(self, **champs):
        from apps.stock.models import LigneBonCommandeFournisseur

        return LigneBonCommandeFournisseur.objects.create(
            bon_commande=self.bcf, produit=self.produit, quantite=10,
            prix_achat_unitaire=Decimal('100'), **champs)

    def test_tolerance_absolue_du_rapprochement(self):
        from apps.stock.models import (
            AchatsParametres, FactureFournisseur, LigneReceptionFournisseur,
            ReceptionFournisseur,
        )
        from apps.stock.services import evaluer_rapprochement_3_voies

        ligne = self._ligne()
        reception = ReceptionFournisseur.objects.create(
            company=self.company, reference='REC-EFFETS-1', bon_commande=self.bcf,
            statut=ReceptionFournisseur.Statut.CONFIRME, date_reception=AUJ)
        LigneReceptionFournisseur.objects.create(
            reception=reception, ligne_commande=ligne, produit=self.produit,
            quantite=10)
        facture = FactureFournisseur.objects.create(
            company=self.company, reference='FF-EFFETS-1', bon_commande=self.bcf,
            fournisseur=self.fournisseur, montant_ht=Decimal('1050'),
            montant_tva=Decimal('210'), montant_ttc=Decimal('1260'))
        reglages = AchatsParametres.for_company(self.company)
        for absolu, statut in ((Decimal('100'), 'normale'), (Decimal('0'), 'exception')):
            modifier(reglages, tolerance_prix_pct=Decimal('0'),
                     tolerance_prix_absolu_mad=absolu)
            self.assertEqual(evaluer_rapprochement_3_voies(facture), statut)

    def test_horizon_de_disponibilite(self):
        from apps.stock.models import ParametresNegoce
        from apps.stock.selectors_negoce import atp_produit

        self._ligne()
        reglages = ParametresNegoce.get(self.company)
        for jours, attendu in ((3, None), (30, self.bcf.date_confirmee_fournisseur)):
            modifier(reglages, atp_horizon_jours=jours)
            res = atp_produit(self.company, self.produit, aujourdhui=AUJ)
            self.assertEqual(res['disponible_le'], attendu and attendu.isoformat())

    def test_regle_code_barres_en_expression_reguliere(self):
        from apps.stock.models import NomenclatureCodeBarres, RegleCodeBarres
        from apps.stock.selectors import resolve_via_nomenclature

        nomenclature = NomenclatureCodeBarres.objects.create(
            company=self.company, nom='N', actif=True)
        regle = RegleCodeBarres.objects.create(
            nomenclature=nomenclature, motif=r'\d{3}$', encode='lot')
        for est_regex, trouve in ((False, False), (True, True)):
            modifier(regle, est_regex=est_regex)
            self.assertEqual(
                resolve_via_nomenclature(self.company, '123') is not None, trouve)

    def test_composition_du_kit(self):
        from apps.stock.models import KitComposant, KitProduit

        kit = KitProduit.objects.create(company=self.company, nom='Kit')
        composant = KitComposant.objects.create(
            kit=kit, produit=self.produit, quantite=2)
        api = auth(make_user(self.company, 'admin'))
        for quantite in (2, 5):
            modifier(composant, quantite=quantite)
            r = api.get(f'/api/django/stock/kits/{kit.id}/exploser/')
            self.assertEqual(r.status_code, 200, r.data)
            self.assertEqual(float(r.data['lignes'][0]['quantite']), quantite)


class ApprobationAchatEffetsTests(TestCase):
    def setUp(self):
        from apps.installations.models import DemandeAchat, DemandeAchatLigne

        self.company = make_company()
        self.demande = DemandeAchat.objects.create(
            company=self.company, reference='DA-EFFETS-1', objet='Effets')
        DemandeAchatLigne.objects.create(
            demande=self.demande, designation='Article', quantite=1,
            prix_estime=Decimal('5000'))
        self.regle = RegleApprobationAchat.objects.create(
            company=self.company, libelle='R', nombre_approbateurs=1)

    def _retenue(self):
        return inst_services.resoudre_regle_approbation_achat(self.demande)

    def test_montant_maximum(self):
        modifier(self.regle, montant_max=Decimal('1000'))
        self.assertIsNone(self._retenue())
        modifier(self.regle, montant_max=Decimal('10000'))
        self.assertEqual(self._retenue(), self.regle)

    def test_programme_cible(self):
        projet = Projet.objects.create(company=self.company, nom='P')
        modifier(self.regle, programme=projet)
        self.assertIsNone(self._retenue())
        modifier(self.demande, programme=projet)
        self.assertEqual(self._retenue(), self.regle)


class ChecklistEffetsTests(TestCase):
    def setUp(self):
        self.company = make_company()

    def _chantier(self):
        return modifier(make_installation(self.company),
                        type_installation='residentiel')

    def _modele(self, nom, ordre):
        return ChecklistTemplate.objects.create(
            company=self.company, nom=nom, ordre=ordre,
            type_installation='residentiel')

    def _etape(self, modele, cle, **champs):
        champs.setdefault('libelle', cle.upper())
        return ChecklistEtapeModele.objects.create(
            company=self.company, template=modele, cle=cle, **champs)

    def test_ordre_des_modeles(self):
        a, b = self._modele('A', 1), self._modele('B', 2)
        chantier = self._chantier()
        self.assertEqual(inst_services.template_for_installation(chantier), a)
        modifier(b, ordre=0)
        self.assertEqual(inst_services.template_for_installation(chantier), b)

    def test_etapes_copiees_du_modele(self):
        a, b = self._modele('A', 1), self._modele('B', 2)
        self._etape(a, 'x', ordre=2)
        self._etape(a, 'y', ordre=1, libelle='Relevé', capture_serie=True)
        self._etape(a, 'z', ordre=3, actif=False)
        self._etape(b, 'autre')
        items = inst_services.ensure_checklist_items(self._chantier())
        self.assertEqual(
            [(i.cle, i.libelle, i.ordre, i.capture_serie) for i in items],
            [('y', 'Relevé', 1, True), ('x', 'X', 2, False)])


class EtapesChantierEffetsTests(TestCase):
    def setUp(self):
        self.company = make_company()
        inst_services.seed_stages(self.company)
        self.chantier = make_installation(self.company)

    def _raisons(self, **exigences):
        stage = StageModele(company=self.company, cle='e', libelle='E', **exigences)
        return inst_services.stage_gate_status(self.chantier, stage)['raisons']

    def test_exigence_pack_de_remise(self):
        self.assertEqual(self._raisons(exige_pack=False), [])
        self.assertIn('Pack de remise', self._raisons(exige_pack=True)[0])

    def test_exigence_numeros_de_serie(self):
        modele = ChecklistTemplate.objects.create(
            company=self.company, nom='S', type_installation='residentiel')
        ChecklistEtapeModele.objects.create(
            company=self.company, template=modele, cle='s', libelle='S',
            capture_serie=True)
        modifier(self.chantier, type_installation='residentiel')
        self.assertEqual(self._raisons(exige_series=False), [])
        self.assertIn('série', self._raisons(exige_series=True)[0])

    def test_exigence_materiel(self):
        manque = [{'designation': 'Rail', 'manque': 2}]
        with mock.patch('apps.stock.services.compute_besoin_materiel',
                        return_value=manque):
            self.assertEqual(self._raisons(exige_materiel=False), [])
            self.assertIn('Rail', self._raisons(exige_materiel=True)[0])

    def test_cle_libelle_et_ordre_de_l_etape(self):
        StageModele.objects.filter(company=self.company).delete()
        a = StageModele.objects.create(
            company=self.company, cle='a', libelle='Étape A', ordre=2)
        b = StageModele.objects.create(
            company=self.company, cle='b', libelle='Étape B', ordre=1)
        self.assertEqual(inst_services.stages_actifs(self.company), [b, a])
        etat = inst_services.stage_gate_status(self.chantier, a)
        self.assertEqual((etat['cle'], etat['libelle'], etat['ordre']),
                         ('a', 'Étape A', 2))
        modifier(a, ordre=0)
        self.assertEqual(inst_services.stages_actifs(self.company), [a, b])


class TerrainEffetsTests(TestCase):
    def setUp(self):
        self.company = make_company()

    def test_consignes_de_securite_copiees(self):
        SafetyChecklistSlot.objects.create(
            company=self.company, cle='eff_b', libelle='B', ordre=902)
        SafetyChecklistSlot.objects.create(
            company=self.company, cle='eff_a', libelle='A', ordre=901)
        SafetyChecklistSlot.objects.create(
            company=self.company, cle='eff_off', libelle='Off', actif=False)
        signoff = field_capture.ensure_safety_signoff(intervention(self.company))
        vus = [(i.cle, i.libelle, i.ordre)
               for i in signoff.items.filter(cle__startswith='eff_').order_by('ordre')]
        self.assertEqual(vus, [('eff_a', 'A', 901), ('eff_b', 'B', 902)])

    def test_liste_des_photos(self):
        def creer(cle, **champs):
            return ShotListSlot.objects.create(
                company=self.company, cle=cle, libelle=cle.upper(), **champs)

        creer('apres', phase='apres', ordre=1)
        creer('avant2', phase='avant', ordre=2)
        creer('avant1', phase='avant', ordre=1)
        creer('off', phase='avant', ordre=0, actif=False)
        url = (f'/api/django/installations/interventions/'
               f'{intervention(self.company).id}/photos/')
        r = auth(make_user(self.company, 'admin')).get(url)
        self.assertEqual(r.status_code, 200, r.data)
        miens = {'avant1', 'avant2', 'apres', 'off'}
        vus = [(phase, p['cle'], p['libelle'])
               for phase, groupe in r.data['groupes'].items() for p in groupe
               if p['cle'] in miens]
        self.assertEqual(vus, [('avant', 'avant1', 'AVANT1'),
                               ('avant', 'avant2', 'AVANT2'),
                               ('apres', 'apres', 'APRES')])

    def test_gabarit_de_fiche_actif(self):
        gabarit = FicheInterventionTemplate.objects.create(
            company=self.company, nom='F', type_intervention='pose')
        interv = intervention(self.company)
        self.assertEqual(field_services.fiche_template_for(interv), gabarit)
        modifier(gabarit, actif=False)
        self.assertIsNone(field_services.fiche_template_for(interv))

    def test_plan_d_interventions_par_type_et_ordre(self):
        for type_inst, cle, ordre in (('residentiel', 'pose', 2),
                                      ('residentiel', 'visite_technique', 1),
                                      ('industriel', 'mise_en_service', 0)):
            TypeInterventionPlan.objects.create(
                company=self.company, type_installation=type_inst,
                type_intervention_cle=cle, ordre=ordre)
        chantier = modifier(make_installation(self.company),
                            type_installation='residentiel')
        r = auth(make_user(self.company, 'admin')).post(
            f'/api/django/installations/chantiers/{chantier.id}'
            f'/creer-interventions-standard/', {}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual([i['type_intervention'] for i in r.data['created']],
                         ['visite_technique', 'pose'])

    def test_kit_outillage_preselectionne(self):
        from apps.outillage.models import KitOutillage

        a = KitOutillage.objects.create(
            company=self.company, nom='A', type_intervention='pose', ordre=1)
        b = KitOutillage.objects.create(
            company=self.company, nom='B', type_intervention='pose', ordre=2)
        interv = intervention(self.company)

        def retenu():
            return field_services._kit_for_intervention(interv)

        self.assertEqual(retenu(), a)
        modifier(b, ordre=0)
        self.assertEqual(retenu(), b)
        modifier(b, actif=False)
        self.assertEqual(retenu(), a)
        modifier(a, type_intervention='autre')
        self.assertIsNone(retenu())


class SavEffetsTests(TestCase):
    def setUp(self):
        from apps.sav.models import SavSlaSettings

        self.company = make_company()
        self.admin = make_user(self.company, 'admin')
        self.api = auth(self.admin)
        self.client_obj = Client.objects.create(company=self.company, nom='SAV')
        self.sla = SavSlaSettings.get(self.company)

    def _ticket(self, objet='a'):
        from apps.sav.models import Ticket

        r = self.api.post('/api/django/sav/tickets/', {
            'client': self.client_obj.id, 'type': 'correctif',
            'description': f'Panne {objet}'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        return Ticket.objects.get(pk=r.data['id'])

    def test_heures_ouvrees(self):
        from apps.sav.services import compute_sla_due_at

        modifier(self.sla, sla_heures_ouvrees_actif=True,
                 sla_par_priorite={'normale': {'resolution_heures': 4}})
        lundi = datetime.date(2026, 6, 1)
        for horaires, echeance in (
                ({}, lundi),
                ({'jours': [5], 'debut': '08:00', 'fin': '18:00'},
                 datetime.date(2026, 6, 6))):
            modifier(self.sla, horaires_ouvres=horaires)
            self.assertEqual(
                compute_sla_due_at(self.company, None, 'normale', lundi), echeance)

    def test_delai_de_premiere_reponse(self):
        from apps.sav.services import compute_sla_reponse_due_at

        jour = datetime.date(2026, 6, 1)
        for jours in (3, 9):
            modifier(self.sla, sla_response_days=jours, sla_jours_ouvres=False)
            self.assertEqual(
                compute_sla_reponse_due_at(
                    self.company, self.client_obj, 'normale', jour),
                jour + datetime.timedelta(days=jours))

    def test_generation_automatique_des_visites(self):
        from apps.sav.models import ContratMaintenance, Ticket
        from apps.sav.tasks import generer_visites_dues_quotidien

        contrat = ContratMaintenance.objects.create(
            company=self.company, client=self.client_obj,
            installation=make_installation(self.company),
            date_debut=timezone.localdate() - datetime.timedelta(days=360))
        dans = (contrat.prochaine_visite() - timezone.localdate()).days

        def generes(auto, avance):
            modifier(self.sla, generation_auto_visites=auto,
                     visites_avance_jours=avance)
            generer_visites_dues_quotidien()
            return Ticket.objects.filter(company=self.company).count()

        self.assertGreater(dans, 0)
        self.assertEqual(generes(False, dans + 1), 0)
        self.assertEqual(generes(True, 0), 0)
        self.assertEqual(generes(True, dans + 1), 1)

    def test_suiveurs_de_tous_les_tickets(self):
        from apps.sav.models import TicketFollower

        suiveur = make_user(self.company)
        for liste, attendu in (([], False), ([suiveur], True)):
            self.sla.suivre_tous_tickets_sav.set(liste)
            ticket = self._ticket(f'suivi {attendu}')
            self.assertIs(TicketFollower.objects.filter(
                ticket=ticket, user=suiveur).exists(), attendu)

    def test_feuilles_de_maintenance(self):
        url = f'/api/django/sav/tickets/{self._ticket().id}/worksheet/'
        for actif, code in ((False, 409), (True, 404)):
            modifier(self.sla, worksheets_maintenance_actifs=actif)
            self.assertEqual(self.api.get(url).status_code, code)

    def test_enquete_de_satisfaction_detaillee(self):
        ticket = self._ticket()
        ticket.share_token = 'effets-jeton-csat'
        ticket.save(update_fields=['share_token'])
        url = f'/api/django/public/sav/ticket/{ticket.share_token}/'
        for actif in (False, True):
            modifier(self.sla, csat_detaille_actif=actif)
            r = auth(self.admin).get(url)
            self.assertEqual(r.status_code, 200, r.data)
            self.assertIs(r.data['csat_detaille_actif'], actif)


class MonitoringEffetsTests(TestCase):
    def setUp(self):
        self.company = make_company()
        self.chantier = modifier(make_installation(self.company),
                                 puissance_installee_kwc=Decimal('5'))

    def test_connecteur_active_avec_identifiants(self):
        from apps.monitoring.models import MonitoringConfig
        from apps.monitoring.providers import get_provider

        for cle in ('fusionsolar', 'solaredge'):
            connecteur = get_provider(cle)
            with mock.patch.object(type(connecteur), '_fetch', return_value=['ok']):
                for identifiants, actif, attendu in (
                        ({}, True, []), ({'k': 'v'}, False, []),
                        ({'k': 'v'}, True, ['ok'])):
                    config = MonitoringConfig(credentials=identifiants, enabled=actif)
                    self.assertEqual(
                        connecteur.fetch_recent(self.chantier, config), attendu)

    def test_seuil_de_sous_performance(self):
        from apps.monitoring import services
        from apps.monitoring.models import (
            MonitoringConfig, MonitoringSettings, ProductionReading,
        )

        MonitoringConfig.objects.create(
            company=self.company, installation=self.chantier,
            expected_annual_kwh=Decimal('3650'))
        jour = timezone.localdate()
        ProductionReading.objects.create(
            company=self.company, installation=self.chantier, date=jour,
            period_days=30, energy_kwh=Decimal('180'))
        reglages = MonitoringSettings.get(self.company)
        for seuil, signale in ((Decimal('20'), False), (Decimal('2'), True)):
            modifier(reglages, underperf_threshold_pct=seuil)
            res = services.evaluate_underperformance(self.chantier, today=jour)
            self.assertIs(res['underperforming'], signale, res)
