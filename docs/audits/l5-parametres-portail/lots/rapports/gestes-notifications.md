# Chaque notification « à faire » : où l’on arrive, ce qu’on y fait

73 types qui demandent un geste sont envoyés aujourd’hui, par 113 liens. Chaque ligne : lien servi, arrivée, et le test vert pendant lequel ce type est envoyé (un par type, pas par lien).
« Terminé » et « Reporter » sont dans la cloche pour tous, sauf les échéances calculées ; une approbation s’y décide, une citation sur un prospect s’y répond.

| Arrivée | Liens | Sens |
|---|---|---|
| Dans la cloche | 5 | Le geste se fait sans quitter la page |
| Sur l’élément, là où agir | 53 | Fiche, onglet ou ligne surlignée avec son bouton |
| Sur la fiche, pas à l’endroit | 13 | Bonne fiche, onglet à ouvrir |
| Une liste | 36 | Élément à chercher |
| Pas la bonne page | 6 | Aucun lien, ou un écran qui ne montre pas l’objet |

**Corrigés ici : six liens**, rejoués à 1440 et 390 px (`gestes-arrivees-390.png`) : matériel du chantier, achats à revoir, activité reportée,
bon de commande, lots périmés, approbation reportée. Les autres partent d’un autre module, ou attendent un paramètre que sa page ne lit pas encore :
une demande « Arriver sur le geste » dans chaque page `demandes-notifications-<propriétaire>.md`. Arrivées des autres modules : lues dans le code, pas rejouées à l’écran.

| Notification | Lien | Arrivée | Test |
|---|---|---|---|
| Nouveau lead assigné (`lead_assigned`) | /crm/leads?lead=id | Sur l’élément, là où agir | `crm.tests_qw6_speed_to_lead.RoundRobinOwnerTests.test_rotates_after_assignment` |
| Nouveau lead assigné (`lead_assigned`) | /crm/leads?lead=id (activité assignée) | Sur la fiche, pas à l’endroit | `crm.tests_qw6_speed_to_lead.RoundRobinOwnerTests.test_rotates_after_assignment` |
| Nouveau lead assigné (`lead_assigned`) | /crm, /chantiers, /sav (activité sur client/chantier/ticket) | Une liste | `crm.tests_qw6_speed_to_lead.RoundRobinOwnerTests.test_rotates_after_assignment` |
| Nouveau lead assigné (`lead_assigned`) | aucun (autre objet) -> repli /crm/leads | Une liste | `crm.tests_qw6_speed_to_lead.RoundRobinOwnerTests.test_rotates_after_assignment` |
| Lead non contacté (SLA) (`lead_non_contacte`) | /crm/leads?lead=id | Sur l’élément, là où agir | `crm.tests_ylead14_sla_recycling.RecyclerLeadsCommandTests.test_deassign_after_second_threshold` |
| Nouveau lead sans premier contact (`premier_contact_depasse`) | /crm/leads?lead=id | Sur l’élément, là où agir | `crm.tests_mry17_notifications.EscaladePremierContactTests.test_escalade_apres_lobjectif` |
| Nouveau lead sans premier contact (`premier_contact_depasse`) | /crm/leads (résumé de plusieurs leads) | Une liste | `crm.tests_mry17_notifications.EscaladePremierContactTests.test_escalade_apres_lobjectif` |
| Nouveau lead site web (`lead_new`) | /crm/leads?lead=id | Sur l’élément, là où agir | `crm.tests_fiche_exemple.VraiLeadEntrantTests.test_site_web` |
| Nouveau lead site web (`lead_new`) | /crm/payloads-site-web | Une liste | `crm.tests_fiche_exemple.VraiLeadEntrantTests.test_site_web` |
| Nouveau lead site web (`lead_new`) | /crm/parrainage?parrain=id | Une liste | `crm.tests_fiche_exemple.VraiLeadEntrantTests.test_site_web` |
| Lead chaud pas encore contacté (`hot_lead_unread`) | /crm/leads?lead=id | Sur l’élément, là où agir | `notifications.tests_qx31_hot_leads.Qx31HotLeadEscalationTests.test_hot_lead_unread_escalates` |
| Rappel téléphonique demandé (`lead_callback_requested`) | /crm/leads?lead=id | Sur l’élément, là où agir | `crm.tests_qw4_callback_sla.NotifyLeadCallbackRequestedTests.test_phone_ok_lead_notifies_owner` |
| Rappel demandé, pas encore fait (`lead_callback_sla_breach`) | /crm/leads?lead=id | Sur l’élément, là où agir | `crm.tests_qw4_callback_sla.EscaladerRappelsDemandesCommandTests.test_escalates_callback_sla_breach_once` |
| Lead Meta arrivé en retard (`lead_rattrape`) | /crm/leads?lead=id | Sur l’élément, là où agir | `notifications.tests_notif_liens_wir176.ChacunOuvreSaPageTests.test_un_prospect_meta_rattrape_previent_la_direction` |
| Compte à réactiver (`compte_a_reactiver`) | /crm?client=id -> /crm?id=id | Sur l’élément, là où agir | `crm.tests_crx27_notifications_dediees.MuterLeadAssignedNeCoupePlusLaDormance.test_la_dormance_notifie_malgre_lead_assigned_coupe` |
| Client souhaite être contacté (`client_contact_request`) | /crm/leads?lead=id | Sur l’élément, là où agir | `ventes.tests.test_qj27_contact_request.ContactRequestRecipientsTests.test_notifies_owner_and_supervisor` |
| Client souhaite être contacté (`client_contact_request`) | /ventes/devis?devis=id (virement déclaré ; déclin sans lead) | Sur l’élément, là où agir | `ventes.tests.test_qj27_contact_request.ContactRequestRecipientsTests.test_notifies_owner_and_supervisor` |
| Client souhaite être contacté (`client_contact_request`) | /ventes/devis?devis=id (visite demandée) | Sur la fiche, pas à l’endroit | `ventes.tests.test_qj27_contact_request.ContactRequestRecipientsTests.test_notifies_owner_and_supervisor` |
| Client souhaite être contacté (`client_contact_request`) | /ventes/devis (sans id ; devis sans lead) | Une liste | `ventes.tests.test_qj27_contact_request.ContactRequestRecipientsTests.test_notifies_owner_and_supervisor` |
| Avis du supérieur demandé sur un devis (`devis_superior_contact_requested`) | /ventes/devis?devis=id | Sur l’élément, là où agir | `ventes.tests.test_qj28_contacter_superieur.ContacterSuperieurTests.test_writes_devis_chatter_note` |
| Relance de devis à faire (`devis_nudge_due`) | /crm/leads?lead=id (« Devis à envoyer ») | Sur la fiche, pas à l’endroit | `ventes.tests.test_facture_relances_devis_opposition.NudgeOppositionTests.test_brouillon_vise_le_contact_du_lead` |
| Relance de devis à faire (`devis_nudge_due`) | /ventes/devis?devis=id | Sur l’élément, là où agir | `ventes.tests.test_facture_relances_devis_opposition.NudgeOppositionTests.test_brouillon_vise_le_contact_du_lead` |
| Relances du jour à faire (`relance_due`) | /crm/cockpit (résumé du jour) | Une liste | `crm.tests_fiche_exemple.ChiffresTests.test_digest_des_relances` |
| Relances du jour à faire (`relance_due`) | /crm/leads?lead=id (« Visite sans retour ») | Sur la fiche, pas à l’endroit | `crm.tests_fiche_exemple.ChiffresTests.test_digest_des_relances` |
| Devis accepté (`devis_accepted`) | /crm/leads?lead=id (« Acompte non reçu à J+14 ») | Sur l’élément, là où agir | `notifications.tests_signals.TestNotificationProducers.test_devis_accepted_notifies_creator` |
| Devis accepté (`devis_accepted`) | /crm/leads?lead=id (« Facture d'acompte à émettre ») | Sur la fiche, pas à l’endroit | `notifications.tests_signals.TestNotificationProducers.test_devis_accepted_notifies_creator` |
| Devis accepté (`devis_accepted`) | /ventes/devis?devis=id ou /ventes/devis/id -> ?devis= | Sur l’élément, là où agir | `notifications.tests_signals.TestNotificationProducers.test_devis_accepted_notifies_creator` |
| Devis accepté (`devis_accepted`) | /ventes/devis/id -> ?devis= (« Lien de parrainage prêt ») | Sur la fiche, pas à l’endroit | `notifications.tests_signals.TestNotificationProducers.test_devis_accepted_notifies_creator` |
| Devis expiré (`devis_expired`) | /ventes/devis?devis=id | Sur l’élément, là où agir | `notifications.tests_qx12_devis_links.Qx12DevisLinkTests.test_expired_notification_link_lands` |
| Réponse du client par e-mail (`devis_reply`) | /ventes/devis?devis=id | Sur la fiche, pas à l’endroit | `ventes.tests.test_qx36_inbound_email.Qx36InboundEmailTests.test_reply_lands_on_devis_chatter` |
| Incohérence détectée (audit de cohérence) (`coherence_violation`) | aucun -> repli /ventes/devis | Une liste | `ventes.tests.test_coherence_moteur.TestNotification.test_violation_a_sa_propre_cle` |
| Facture en retard (`facture_overdue`) | /ventes/factures?facture=id | Sur l’élément, là où agir | `notifications.tests_notif_liens_wir176.SweepLinkTests.test_facture_overdue_link_lands_on_ventes_factures` |
| Facture en retard (`facture_overdue`) | aucun -> repli /ventes/factures (« adresse e-mail à corriger ») | Une liste | `notifications.tests_notif_liens_wir176.SweepLinkTests.test_facture_overdue_link_lands_on_ventes_factures` |
| Nouvelle demande depuis un appareil déjà connu (`visiteur_appareil_partage`) | /crm/leads?lead=id | Sur la fiche, pas à l’endroit | `crm.tests_visites_externes.TestAccrocheWebhookLead.test_alerte_rouge_quand_lappareil_sert_deja_un_autre_lead` |
| Concurrent possible (`visiteur_concurrent_suspecte`) | /crm/visiteurs?appareil=id (signal fort) | Sur l’élément, là où agir | `crm.tests_visites_externes.TestAlerteConcurrent.test_signal_ip_est_libelle_prudemment` |
| Concurrent possible (`visiteur_concurrent_suspecte`) | /crm/leads?lead=id (signal IP, 1er lead) | Sur la fiche, pas à l’endroit | `crm.tests_visites_externes.TestAlerteConcurrent.test_signal_ip_est_libelle_prudemment` |
| Retour de visite technique (`visite_retour_terrain`) | /crm/leads?lead=id&onglet=visite | Sur l’élément, là où agir | `visites.tests.test_visite_cadence_terrain.TerminerPublieLeRetourTests.test_t2_02_le_responsable_apprend_que_le_devis_final_l_attend` |
| Retour de visite technique (`visite_retour_terrain`) | /crm/leads/id -> ?lead= (« Devis final à cocher ») | Sur la fiche, pas à l’endroit | `visites.tests.test_visite_cadence_terrain.TerminerPublieLeRetourTests.test_t2_02_le_responsable_apprend_que_le_devis_final_l_attend` |
| Rappel de rendez-vous / visite réservée (`appointment_reminder`) | /crm/leads/id -> ?lead= | Sur l’élément, là où agir | `crm.tests_qj20_appointments.TestDispatchReminder.test_reminder_sent_sets_flag` |
| Rappel de rendez-vous / visite réservée (`appointment_reminder`) | /visites/id (technicien) | Sur l’élément, là où agir | `crm.tests_qj20_appointments.TestDispatchReminder.test_reminder_sent_sets_flag` |
| Visite technique assignée (`visite_terrain_assignee`) | /visites/id | Sur l’élément, là où agir | `visites.tests.test_visite_terrain.ReplanifierAssistantTests.test_la_date_et_l_assigne_changent_en_un_seul_geste` |
| Visite technique à refaire (`visite_terrain_a_refaire`) | /visites/id | Sur l’élément, là où agir | `visites.tests.test_montants_reserves.EcritureTests.test_renvoi_par_le_technicien_responsable` |
| Visite technique validée (`visite_terrain_validee`) | /visites/id | Sur l’élément, là où agir | `visites.tests.test_visite_terrain.CablageRetourLeadTests.test_le_chatter_du_feu_vert_nest_pas_double` |
| Visite technique à valider (`visite_terrain_a_valider`) | /visites/id | Sur la fiche, pas à l’endroit | `crm.tests_retour_visite_suite.NotificationSuiteReelleTests.test_reterminer_apres_renvoi_ne_double_rien` |
| Chantier à installer (`chantier_due`) | /chantiers?id=id | Sur l’élément, là où agir | `notifications.tests.SweepTaskTests.test_sweep_chantier_due_suit_la_date_de_pose` |
| Chantier à installer (`chantier_due`) | aucun -> repli /chantiers (« Risque météo ») | Une liste | `notifications.tests.SweepTaskTests.test_sweep_chantier_due_suit_la_date_de_pose` |
| Nouveau chantier assigné (`chantier_assigne`) | /chantiers?id=id | Sur l’élément, là où agir | `notifications.tests_notif_liens_wir176.ChantierAssigneLinkTests.test_link_lands_on_chantiers_with_id` |
| Nouveau lien de suivi demandé (`chantier_lien_demande`) | /chantiers?id=id | Sur la fiche, pas à l’endroit | `notifications.tests_n1_report_heures_ouvrees.DemandeDeLienLeSamediTests.test_tache_tout_de_suite_notification_a_l_ouverture` |
| Matériel du chantier confirmé (`chantier_materiel_confirme`) | /chantiers?id=…&onglet=materiel | Sur l’élément, là où agir (corrigé) | `notifications.tests_notif_liens_wir176.LiensVersUnEcranTests.test_la_fiche_s_ouvre_a_l_onglet_du_geste` |
| Tranche à facturer (`tranche_a_facturer`) | /chantiers?id=id | Sur la fiche, pas à l’endroit | `notifications.tests_notif_liens_wir176.TrancheAFacturerLinkTests.test_link_lands_on_chantiers_with_id` |
| Intervention assignée (`intervention_assignee`) | /interventions?id=id | Sur l’élément, là où agir | `installations.tests_cht9_intervention_assignee.TestAffectationALaCreation.test_technicien_affecte_est_notifie` |
| Intervention replanifiée (`intervention_replanifiee`) | /interventions?id=id | Sur l’élément, là où agir | `notifications.tests_notif_liens_wir176.InterventionReplanifieeLinkTests.test_link_lands_on_interventions_with_id` |
| Intervention replanifiée (`intervention_replanifiee`) | /planification/suivi-gps (alerte GPS hors zone) | Une liste | `notifications.tests_notif_liens_wir176.InterventionReplanifieeLinkTests.test_link_lands_on_interventions_with_id` |
| Demande d'achat décidée (`da_decidee`) | /chantiers/demandes-achat?da=id | Sur l’élément, là où agir | `notifications.tests_notif_liens_wir176.DaDecideeLinkTests.test_approuver_link_ouvre_la_demande` |
| Demande d'achat décidée (`da_decidee`) | /chantiers/demandes-achat (sans id) | Une liste | `notifications.tests_notif_liens_wir176.DaDecideeLinkTests.test_approuver_link_ouvre_la_demande` |
| Demande d'achat décidée (`da_decidee`) | /chantiers?id=…&onglet=materiel | Sur l’élément, là où agir (corrigé) | `notifications.tests_notif_liens_wir176.LiensVersUnEcranTests.test_la_fiche_s_ouvre_a_l_onglet_du_geste` |
| Demande d'achat en attente de décision (`da_soumise_stale`) | /chantiers/demandes-achat?da=id | Sur l’élément, là où agir | `installations.tests_vx213_handoff_aval.TestDaSoumiseStaleSweep.test_d_da_soumise_stale_relance_les_managers` |
| Bon de commande créé (`bon_commande_cree`) | /ventes/bons-commande?q=référence | Sur l’élément, là où agir (corrigé) | `notifications.tests_notif_liens_wir176.FacturePayeeBonCommandeLinkTests.test_bon_commande_cree_link_lands_on_ventes_bons_commande` |
| Stock bas (`stock_low`) | aucun ou stock-reappro-/stock-surcapacite- -> /stock | Une liste | `stock.test_ntwms42_surcapacite.Ntwms42TacheTests.test_regle_stock_low_respectee` |
| Lot bientôt périmé (`stock_expiration_soon`) | /stock/lots-entrepot | Une liste (corrigé) | `notifications.tests_vx209_notify_humain` |
| Document fournisseur bientôt expiré (`supplier_doc_expiring`) | aucun ou stock-doc-fournisseur- -> /stock/fournisseurs/conformite | Une liste | `stock.test_ntp2p20_documents_fournisseur_expirants.TestNotification.test_notifie_le_responsable_configure` |
| Bon de commande fournisseur en retard (`bcf_late`) | aucun -> repli /stock/bons-commande-fournisseur | Une liste | `stock.test_audv04_ecran_achats.TestAlerteBcfEnRetardBuyer.test_notifie_et_idempotent_meme_jour` |
| Relance fournisseur à envoyer (`bcf_relance_proposee`) | stock-relance-bcf-id-date -> liste BCF | Une liste | `stock.test_wir26_achats_parametres_ecran.TestAchatsParametresApi.test_relance_bcf_activee_par_l_ecran_propose_une_relance` |
| Relance fournisseur à envoyer (`bcf_relance_proposee`) | /chantiers/consultations -> /chantiers/approvisionnement (RFQ) | Une liste | `stock.test_wir26_achats_parametres_ecran.TestAchatsParametresApi.test_relance_bcf_activee_par_l_ecran_propose_une_relance` |
| Nouvelle candidature fournisseur (`fournisseur_candidature`) | /stock/fournisseurs | Une liste | `notifications.tests_notif_liens_wir176.ChacunOuvreSaPageTests.test_chaque_emetteur_du_stock_atteint_la_bonne_personne` |
| Incident critique (`incident_critical`) | aucun -> repli /stock/entrepot/qualite | Une liste | `notifications.tests_notif_liens_wir176.ChacunOuvreSaPageTests.test_chaque_emetteur_du_stock_atteint_la_bonne_personne` |
| Calibration d'outil proche (`outillage_calibration_proche`) | aucun -> repli /outillage | Une liste | `outillage.tests_acht75_notification_calibration.NotificationCalibrationTests.test_calibrer_notifie` |
| Ticket SAV confié (`sav_ticket_assigne`) | /sav?id=id | Sur l’élément, là où agir | `notifications.tests_signals.TicketConfieTests.test_l_assigne_est_prevenu_avec_le_lien_du_ticket` |
| Ticket SAV ouvert (`sav_ticket_opened`) | /sav?id=id | Sur l’élément, là où agir | `notifications.tests_notif_liens_wir176.SavSignalLinkTests.test_ticket_opened_link_lands_on_sav_with_id` |
| Ticket SAV proche de son délai (`sav_ticket_breaching`) | /sav?id=id ou /sav/tickets/id -> ?id= | Sur l’élément, là où agir | `notifications.tests.SweepTaskTests.test_sweep_sav_breaching_emits_for_old_open_ticket` |
| Activité SAV à échéance (`sav_activite_due`) | /sav?id=id | Sur l’élément, là où agir | `notifications.tests_notif_liens_wir176.SweepLinkTests.test_sav_activite_due_link_lands_on_sav_with_id` |
| Activité SAV à échéance (`sav_activite_due`) | /crm/clients -> /crm (« Proposer le contrat d'entretien ») | Une liste | `notifications.tests_notif_liens_wir176.SweepLinkTests.test_sav_activite_due_link_lands_on_sav_with_id` |
| Garantie bientôt expirée (`warranty_expiring`) | /equipements | Une liste | `notifications.tests.SweepTaskTests.test_sweep_warranty_expiring_emits_for_in_service_equipment` |
| Visite de maintenance due (`maintenance_due`) | /sav/contrats | Une liste | `notifications.tests.SweepTaskTests.test_sweep_maintenance_due_emits_for_due_contrat` |
| Demande portail sur un contrat de maintenance (`sav_demande_contrat_portail`) | /sav/contrats | Une liste | `sav.tests_ntprt16_mes_contrats.DemandePortailContratMaintenanceTests.test_demande_a_sa_propre_cle` |
| Sous-performance détectée sur un système (`monitoring_sous_performance`) | aucun -> repli /production | Une liste | `monitoring.tests_asav70_fin_episode.FinEpisodeTests.test_ouverture_notifie_les_responsables_une_fois` |
| Approbation demandée (`approval_requested`) | /approbations?source=workflow\|automation\|installations\|ged | Dans la cloche | `automation.tests.ApprovalRequestTests.test_chaque_geste_previent_qui_doit_agir` |
| Approbation demandée (`approval_requested`) | aucun -> repli /approbations (demandes ad hoc) | Une liste | `automation.tests.ApprovalRequestTests.test_chaque_geste_previent_qui_doit_agir` |
| Relance d'approbation (`approval_reminder`) | /approbations?source=automation\|workflow | Dans la cloche | `ged.tests.test_xged15_chatter_document.PlanificationTests.test_echeance_du_jour_local` |
| Relance d'approbation (`approval_reminder`) | aucun -> repli /approbations (pièce GED manquante ; relance planifiée) | Pas la bonne page | `ged.tests.test_xged15_chatter_document.PlanificationTests.test_echeance_du_jour_local` |
| Approbation sans réponse depuis longtemps (`approval_escalated`) | lien de la demande /approbations?source= | Dans la cloche | `reporting.tests_approbations.TestVx218NiveauEscalade.test_niveau_escalade_escalade_after_sweep` |
| Demande de signature bientôt expirée (`ged_signature_expiration_proche`) | aucun -> repli /ged | Une liste | `ged.tests.test_zged14_relance_emetteur.ServiceTests.test_notifie_emetteur_demande_proche_expiration` |
| Votre nom est cité (`chat_mention`) | /crm/leads?lead=id (note de lead) | Dans la cloche | `records.tests.TestComments.test_mention_emits_chat_mention_event_type` |
| Votre nom est cité (`chat_mention`) | /crm/leads?lead=id (mention/suivi records) | Dans la cloche | `records.tests.TestComments.test_mention_emits_chat_mention_event_type` |
| Votre nom est cité (`chat_mention`) | /crm, /chantiers, /sav | Une liste | `records.tests.TestComments.test_mention_emits_chat_mention_event_type` |
| Votre nom est cité (`chat_mention`) | aucun (autre objet ; type SANS_PAGE) | Pas la bonne page | `records.tests.TestComments.test_mention_emits_chat_mention_event_type` |
| Annonce à lire : rappel (`annonce_read_reminder`) | /annonces?annonce=id | Sur l’élément, là où agir | `notifications.tests_xkb6_lecture_obligatoire.ReminderSweepTests.test_reminder_never_creates_fake_lecture_row` |
| Ligne reportée, de retour (`snooze_reveil`) | /crm/leads?lead=…&onglet=activites | Sur l’élément, là où agir (corrigé) | `notifications.tests_notif_liens_wir176.LiensVersUnEcranTests.test_la_fiche_s_ouvre_a_l_onglet_du_geste` |
| Ligne reportée, de retour (`snooze_reveil`) | /crm, /chantiers, /sav, ou aucun -> /activites | Une liste | `records.tests_vx210_reveil_snooze.Vx210EventTriggerReveilTests.test_client_reply_wakes_before_due_date` |
| Ligne reportée, de retour (`snooze_reveil`) | /approbations?source=… | Une liste (corrigé) | `notifications.tests_notif_liens_wir176.FacturePayeeBonCommandeLinkTests.test_une_approbation_reportee_revient_dans_sa_file` |
| Tâches : relance (`taches_relance`) | /taches/aujourdhui | Sur l’élément, là où agir | `taches.tests.test_balayage.BalayageTests.test_rappels_de_la_meme_minute_groupes` |
| Tâches : relance (`taches_relance`) | /taches/aujourdhui (motif « projet négligé ») | Une liste | `taches.tests.test_balayage.BalayageTests.test_rappels_de_la_meme_minute_groupes` |
| Tâches : rappel (`taches_rappel`) | /taches/aujourdhui?tache=id (une tâche) | Sur l’élément, là où agir | `taches.tests.test_balayage.BalayageTests.test_rappels_de_la_meme_minute_groupes` |
| Tâches : rappel (`taches_rappel`) | /taches/aujourdhui (plusieurs tâches) ; /taches/reglages/iphone (essai) | Sur l’élément, là où agir | `taches.tests.test_balayage.BalayageTests.test_rappels_de_la_meme_minute_groupes` |
| Export de vos données prêt (`export_reversibilite_pret`) | /api/django/core/export-reversibilite/... -> /parametres/export-reversibilite | Sur l’élément, là où agir | `stock.tests_aprf34_export_mouvements_async.ExportMouvementsAsyncTests.test_au_dela_du_seuil_202_et_job` |
| Export de vos données prêt (`export_reversibilite_pret`) | /api/django/stock/mouvements/telecharger-export/token/ | Sur l’élément, là où agir | `stock.tests_aprf34_export_mouvements_async.ExportMouvementsAsyncTests.test_au_dela_du_seuil_202_et_job` |
| Dossier en retard (`dossier_echeance_depassee`) | aucun (SANS_PAGE) | Pas la bonne page | `notifications.tests_ntwfl18_dossier_echeance.DossierEcheanceDepasseeNotifTests.test_dossier_en_retard_notifie_le_proprietaire` |
| Demande ou dépôt du client (portail) (`portail_demande_client`) | /ventes/factures?facture=id | Sur l’élément, là où agir | `portail.tests.test_aud525_demandes_sav_client.AUD525DemandesSavClientTests.test_demande_et_depot_notifient_l_interne` |
| Demande ou dépôt du client (portail) (`portail_demande_client`) | /portail/administration?onglet=demandes-ticket\|documents-client | Une liste | `portail.tests.test_aud525_demandes_sav_client.AUD525DemandesSavClientTests.test_demande_et_depot_notifient_l_interne` |
| Alerte de sécurité (`security_alert`) | /mes-appareils?alerte=id | Sur l’élément, là où agir | `ged.tests.test_ntdoc9_signature_publique_durcie.ReutilisationSuspecteTests.test_une_seule_alerte_par_fenetre` |
| Alerte de sécurité (`security_alert`) | /admin/users (anomalie, bris de glace) | Une liste | `ged.tests.test_ntdoc9_signature_publique_durcie.ReutilisationSuspecteTests.test_une_seule_alerte_par_fenetre` |
| Alerte de sécurité (`security_alert`) | /admin/users (plusieurs comptes dormants désactivés) | Une liste | `ged.tests.test_ntdoc9_signature_publique_durcie.ReutilisationSuspecteTests.test_une_seule_alerte_par_fenetre` |
| Alerte de sécurité (`security_alert`) | aucun (intégrité GED ; SANS_PAGE) | Pas la bonne page | `ged.tests.test_ntdoc9_signature_publique_durcie.ReutilisationSuspecteTests.test_une_seule_alerte_par_fenetre` |
| Demande d'accès de l'assistance (`impersonation_requested`) | /admin/impersonation | Sur l’élément, là où agir | `adminops.tests.tests_ntadm22_impersonation.ImpersonationApiTests.test_demande_creee_par_le_support` |
| Connexion externe arrêtée (`api_webhook_desactive`) | /parametres/api -> /parametres?onglet=api | Sur l’élément, là où agir | `publicapi.tests_ntapi11_webhook_auto_disable.Ntapi11WebhookAutoDisableTests.test_desactivation_notifie_ladmin_du_tenant` |
| Seuil de quota atteint (`usage_quota_seuil_franchi`) | aucun -> repli /parametres/limites-usage | Sur l’élément, là où agir | `core.tests.test_ntobs13_usage_quota_alerts.NotifierSeuilsUsageTest.test_crossing_100_percent_after_80_notifies_again` |
| Travail de fond interrompu (`travail_de_fond_echoue`) | aucun -> repli /parametres/etat-dependances | Pas la bonne page | `core.tests.test_ntobs7_export_historique.ExportRunLifecycleTest.test_export_orphelin_passe_en_echec_et_previent` |
| Audit Trust Center expiré (`trust_center_audit_expire`) | aucun (SANS_PAGE) | Pas la bonne page | `core.tests.test_ntobs34_trustcenter_alerte.AlerteExpirationTests.test_marquee_seulement_si_notifiee` |
| Fêtes mobiles à saisir (`fetes_mobiles_a_saisir`) | aucun -> repli /parametres?onglet=notifications | Sur l’élément, là où agir | `notifications.tests_nti18n37_rappel_fetes_mobiles.SaisieIncompleteTests.test_saisie_partielle_notifie_encore` |
| Alerte du moteur de publicité (`adsengine_alert`) | /publicite/{approbations\|tableau-de-bord\|campagnes\|regles} | Une liste | `adsengine.tests.test_aacq_alertes_dedup.AlertesDedupTests.test_alerte_seule_dedupliquee` |
| Alerte du moteur de publicité (`adsengine_alert`) | /publicite/connexion | Sur l’élément, là où agir | `adsengine.tests.test_aacq_alertes_dedup.AlertesDedupTests.test_alerte_seule_dedupliquee` |
| Administration : à traiter (`admin_alerte`) | /admin/users (quota de sièges) | Sur l’élément, là où agir | `adminops.tests.test_ntadm8_sieges.QuotaAlertReceiverTests.test_couper_le_recapitulatif_laisse_passer_l_alerte` |
| Administration : à traiter (`admin_alerte`) | /admin/sandbox (bac à sable expirant) | Sur l’élément, là où agir | `adminops.tests.test_ntadm8_sieges.QuotaAlertReceiverTests.test_couper_le_recapitulatif_laisse_passer_l_alerte` |
