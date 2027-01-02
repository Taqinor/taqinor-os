# Les 128 types de notification

98 types sont envoyés par le code d'aujourd'hui, 30 ne le sont plus (liste à la fin). Chaque ligne vient d'un
enregistrement : les tests ont tourné avec un relevé de chaque envoi (type, lien, fonction, destinataire), et la dernière
colonne nomme un test, vert, pendant lequel cet envoi a eu lieu.

- **Page ouverte** : l'adresse servie par la cloche. « sinon » : la page du type, quand l'envoi n'a pas de lien ou que la
  personne ne peut pas ouvrir le premier. Si elle ne peut ouvrir ni l'une ni l'autre, la ligne arrive sans lien.
- **Droit exigé** : sans lui, la notification n'est pas créée. « Aucun : la ligne la concerne » : on la prévient toujours de ce
  qu'on lui confie, décide ou répond.
- La règle de chaque écran est dans `apps/notifications/contract_samples/acces_ecrans.json`. `ChacunOuvreSaPageTests` la compare à la réponse du
  serveur pour 13 rôles fournis et 2 comptes sans rôle ; `AnnoncesPage.test.jsx` la compare au routeur.

## Prospects et relances

| Notification | Qui la reçoit | Droit exigé | Page ouverte | Test |
|---|---|---|---|---|
| Nouveau lead assigné (`lead_assigned`) | La personne à qui le prospect, l'activité ou la relance est confié | Voir les prospects | `/crm/leads?lead=…` · sinon `/crm/leads` | `crm.tests_qw6_speed_to_lead.RoundRobinOwnerTests.test_rotates_after_assignment` |
| Compte à réactiver (`compte_a_reactiver`) | Le responsable par défaut (commande manuelle, éteinte : D-ENF15-DORMANTS) | Voir les prospects | `/crm?id=…` · sinon `/crm` | `crm.tests_crx27_notifications_dediees.MuterLeadAssignedNeCoupePlusLaDormance.test_la_dormance_notifie_malgre_lead_assigned_coupe` |
| Lead non contacté (SLA) (`lead_non_contacte`) | Le responsable du prospect et son supérieur ; l'équipe de garde pour la file « À prendre » | Voir les prospects | `/crm/leads?lead=…` · sinon `/crm/leads` | `crm.tests_ylead14_sla_recycling.RecyclerLeadsCommandTests.test_deassign_after_second_threshold` |
| Nouveau lead site web (`lead_new`) | Les personnes liées au prospect et le Directeur ; le responsable professionnel pour un site commercial ou industriel | Voir les prospects | `/crm/leads?lead=…` · `/crm/parrainage?parrain=…` · `/crm/payloads-site-web` · sinon `/crm/leads` | `crm.tests_fiche_exemple.VraiLeadEntrantTests.test_site_web` |
| Lead chaud non contacté (escalade) (`hot_lead_unread`) | Le responsable du prospect, puis son supérieur | Voir les prospects | `/crm/leads?lead=…` · sinon `/crm/leads` | `notifications.tests_qx31_hot_leads.Qx31HotLeadEscalationTests.test_hot_lead_unread_escalates` |
| Client souhaite être contacté (`client_contact_request`) | Le responsable du prospect (ou l'auteur du devis) et son supérieur | Voir les ventes | `/crm/leads?lead=…` · `/ventes/devis` · `/ventes/devis?devis=…` | `ventes.tests.test_qj27_contact_request.ContactRequestRecipientsTests.test_notifies_owner_and_supervisor` |
| Rappel téléphonique demandé (`lead_callback_requested`) | Le responsable du prospect et son supérieur | Voir les prospects | `/crm/leads?lead=…` · sinon `/crm/leads` | `crm.tests_qw4_callback_sla.NotifyLeadCallbackRequestedTests.test_phone_ok_lead_notifies_owner` |
| Rappel demandé non actionné (SLA) (`lead_callback_sla_breach`) | Le responsable du prospect et son supérieur | Voir les prospects | `/crm/leads?lead=…` · sinon `/crm/leads` | `crm.tests_qw4_callback_sla.EscaladerRappelsDemandesCommandTests.test_escalates_callback_sla_breach_once` |
| Lead Meta rattrapé par le pull (webhook muet) (`lead_rattrape`) | La direction | Voir les prospects | `/crm/leads?lead=…` · sinon `/crm/leads` | `notifications.tests_notif_liens_wir176.ChacunOuvreSaPageTests.test_un_prospect_meta_rattrape_previent_la_direction` |
| Relances du jour à faire (`relance_due`) | Le responsable de chaque relance | Voir les prospects | `/crm/cockpit` · sinon `/crm/relances` | `crm.tests_fiche_exemple.ChiffresTests.test_digest_des_relances` |
| Nouveau lead non touché (objectif dépassé) (`premier_contact_depasse`) | Le responsable du prospect, puis son supérieur | Voir les prospects | `/crm/leads` · `/crm/leads?lead=…` | `crm.tests_mry17_notifications.EscaladePremierContactTests.test_escalade_apres_lobjectif` |
| Bilan hebdomadaire des relances (`crm_bilan_hebdo`) | La direction | Voir les prospects | `/crm/cockpit` | `crm.tests_mry21_kpi_cadences.BilanHebdoTests.test_le_bilan_part_a_la_direction` |
| Nouvelle demande depuis un appareil déjà connu (`visiteur_appareil_partage`) | Les personnes liées au prospect et le Directeur | Pouvoir ouvrir la page | `/crm/leads?lead=…` · sinon `/crm/visiteurs` | `crm.tests_visites_externes.TestAccrocheWebhookLead.test_alerte_rouge_quand_lappareil_sert_deja_un_autre_lead` |
| Appareil suivant plusieurs prospects (concurrent suspecté) (`visiteur_concurrent_suspecte`) | Les personnes liées aux prospects concernés et le Directeur | Pouvoir ouvrir la page | `/crm/leads?lead=…` · `/crm/visiteurs?appareil=…` · sinon `/crm/visiteurs` | `crm.tests_visites_externes.TestAlerteConcurrent.test_signal_ip_est_libelle_prudemment` |

## Devis et signatures

| Notification | Qui la reçoit | Droit exigé | Page ouverte | Test |
|---|---|---|---|---|
| Devis accepté (`devis_accepted`) | Les personnes liées au devis et le Directeur | Voir les ventes | `/crm/leads?lead=…` · `/ventes/devis?devis=…` · sinon `/ventes/devis` | `notifications.tests_signals.TestNotificationProducers.test_devis_accepted_notifies_creator` |
| Proposition ouverte par le client (`devis_opened`) | Les personnes liées au prospect et le Directeur ; l'auteur si le devis n'a pas de prospect | Voir les ventes | `/crm/leads?lead=…` · `/crm/visiteurs?lead=…` · `/ventes/devis?devis=…` · sinon `/ventes/devis` | `crm.tests_qj2_seller_notifications.NotifyDevisOpenedTests.test_company_scoped` |
| Réponse email du client sur un devis (`devis_reply`) | Le responsable du prospect, sinon l'auteur du devis | Voir les ventes | `/ventes/devis?devis=…` · sinon `/ventes/devis` | `ventes.tests.test_qx36_inbound_email.Qx36InboundEmailTests.test_reply_lands_on_devis_chatter` |
| Relance de devis à faire (`devis_nudge_due`) | L'auteur du devis, sinon l'équipe de décision | Voir les ventes | `/ventes/devis?devis=…` · sinon `/ventes/devis` | `ventes.tests.test_facture_relances_devis_opposition.NudgeOppositionTests.test_brouillon_vise_le_contact_du_lead` |
| Avis du supérieur demandé sur un devis (`devis_superior_contact_requested`) | Le supérieur de qui suit le devis | Voir les ventes | `/ventes/devis?devis=…` · sinon `/ventes/devis` | `ventes.tests.test_qj28_contacter_superieur.ContacterSuperieurTests.test_writes_devis_chatter_note` |
| Devis expiré (`devis_expired`) | Les personnes liées au devis, sinon le Directeur | Voir les ventes | `/ventes/devis?devis=…` · sinon `/ventes/devis` | `notifications.tests_qx12_devis_links.Qx12DevisLinkTests.test_expired_notification_link_lands` |

## Chantiers et interventions

| Notification | Qui la reçoit | Droit exigé | Page ouverte | Test |
|---|---|---|---|---|
| Chantier à installer (`chantier_due`) | Le responsable du chantier, sinon le Directeur | Voir les chantiers | `/chantiers?id=…` · sinon `/chantiers` | `notifications.tests.SweepTaskTests.test_sweep_chantier_due_suit_la_date_de_pose` |
| Incident QHSE critique (`incident_critical`) | Les responsables (rappel d'un produit) | Voir le stock | `/stock/entrepot/qualite` | `notifications.tests_notif_liens_wir176.ChacunOuvreSaPageTests.test_chaque_emetteur_du_stock_atteint_la_bonne_personne` |
| Nouveau chantier assigné (`chantier_assigne`) | Le technicien du chantier | Voir les chantiers | `/chantiers?id=…` · sinon `/chantiers` | `notifications.tests_notif_liens_wir176.ChantierAssigneLinkTests.test_link_lands_on_chantiers_with_id` |
| Intervention assignée (`intervention_assignee`) | Le technicien de l'intervention | Aucun : la ligne la concerne | `/interventions?id=…` · sinon `/interventions` | `installations.tests_cht9_intervention_assignee.TestAffectationALaCreation.test_technicien_affecte_est_notifie` |
| Intervention replanifiée (`intervention_replanifiee`) | Le technicien de l'intervention ; les responsables pour un retard vu par GPS | Aucun : la ligne la concerne | `/interventions?id=…` · sinon `/interventions` | `notifications.tests_notif_liens_wir176.InterventionReplanifieeLinkTests.test_link_lands_on_interventions_with_id` |
| Intervention annulée (`intervention_annulee`) | Le technicien et l'équipe | Aucun : la ligne la concerne | `/interventions?id=…` · sinon `/interventions` | `notifications.tests_notif_liens_wir176.InterventionAnnuleeLinkTests.test_link_lands_on_interventions_with_id` |
| Matériel du chantier confirmé (`chantier_materiel_confirme`) | Le responsable du chantier | Aucun : la ligne la concerne | `/chantiers?id=…` · sinon `/chantiers` | `ventes.tests.test_cht15_confirmer_notifie_chantier.TestConfirmerNotifieResponsableChantier.test_confirmation_notifie_le_bon_responsable` |
| Dossier en retard (échéance dépassée) (`dossier_echeance_depassee`) | Le propriétaire du dossier | Aucun : la ligne la concerne | aucun (pas de page) | `notifications.tests_ntwfl18_dossier_echeance.DossierEcheanceDepasseeNotifTests.test_dossier_en_retard_notifie_le_proprietaire` |
| Calibration d'outil proche (`outillage_calibration_proche`) | Le Directeur | Pouvoir ouvrir la page | `/outillage` | `outillage.tests_acht75_notification_calibration.NotificationCalibrationTests.test_calibrer_notifie` |
| Nouveau lien de suivi demandé (`chantier_lien_demande`) | La personne qui répond du chantier | Voir les chantiers | `/chantiers?id=…` · sinon `/chantiers` | `notifications.tests_n1_report_heures_ouvrees.DemandeDeLienLeSamediTests.test_tache_tout_de_suite_notification_a_l_ouverture` |

## Facturation

| Notification | Qui la reçoit | Droit exigé | Page ouverte | Test |
|---|---|---|---|---|
| Facture en retard (`facture_overdue`) | Le créateur de la facture, sinon le Directeur | Voir les ventes | `/ventes/factures?facture=…` · sinon `/ventes/factures` | `notifications.tests_notif_liens_wir176.SweepLinkTests.test_facture_overdue_link_lands_on_ventes_factures` |
| Facture intégralement réglée (`facture_payee`) | Les personnes liées au devis, sinon le créateur de la facture | Voir les ventes | `/ventes/factures?facture=…` · sinon `/ventes/factures` | `notifications.tests_notif_liens_wir176.FacturePayeeBonCommandeLinkTests.test_facture_payee_link_lands_on_ventes_factures` |
| Bon de commande créé (`bon_commande_cree`) | L'équipe de décision | Pouvoir ouvrir la page | `/ventes/bons-commande` | `notifications.tests_notif_liens_wir176.FacturePayeeBonCommandeLinkTests.test_bon_commande_cree_link_lands_on_ventes_bons_commande` |
| Tranche d'échéancier à facturer (`tranche_a_facturer`) | L'équipe de décision | Voir les ventes | `/chantiers?id=…` · sinon `/chantiers` | `notifications.tests_notif_liens_wir176.TrancheAFacturerLinkTests.test_link_lands_on_chantiers_with_id` |

## Service après-vente

| Notification | Qui la reçoit | Droit exigé | Page ouverte | Test |
|---|---|---|---|---|
| Garantie bientôt expirée (`warranty_expiring`) | Le Directeur | Voir le SAV | `/equipements` | `notifications.tests.SweepTaskTests.test_sweep_warranty_expiring_emits_for_in_service_equipment` |
| Visite de maintenance due (`maintenance_due`) | Le Directeur | Voir le SAV | `/sav/contrats` | `notifications.tests.SweepTaskTests.test_sweep_maintenance_due_emits_for_due_contrat` |
| Ticket SAV ouvert (`sav_ticket_opened`) | Le technicien du ticket, sinon le Directeur | Voir le SAV | `/sav?id=…` · sinon `/sav` | `notifications.tests_notif_liens_wir176.SavSignalLinkTests.test_ticket_opened_link_lands_on_sav_with_id` |
| Ticket SAV proche de son délai (`sav_ticket_breaching`) | Le technicien du ticket, puis l'équipe de décision | Voir le SAV | `/sav?id=…` · sinon `/sav` | `notifications.tests.SweepTaskTests.test_sweep_sav_breaching_emits_for_old_open_ticket` |
| Activité SAV à échéance (`sav_activite_due`) | La personne chargée de l'activité | Voir le SAV | `/crm` · `/sav?id=…` · sinon `/sav` | `notifications.tests_notif_liens_wir176.SweepLinkTests.test_sav_activite_due_link_lands_on_sav_with_id` |
| Mise à jour sur un ticket suivi (`sav_ticket_followed_update`) | Les personnes qui suivent le ticket | Voir le SAV | `/sav?id=…` · sinon `/sav` | `sav.tests_zsav9.ZSAV9TicketFollowerTest.test_suiveur_notifie_a_la_note` |
| Visites préventives générées automatiquement (`sav_visites_auto_generees`) | Les responsables | Voir le SAV | `/sav/contrats` | `sav.tests_yserv5.YSERV5GenerationAutoTest.test_on_genere_visites_avance_et_notifie` |
| Ticket SAV résolu (`sav_ticket_resolu`) | Le technicien du ticket, sinon le Directeur | Voir le SAV | `/sav?id=…` · sinon `/sav` | `notifications.tests_notif_liens_wir176.SavSignalLinkTests.test_ticket_resolu_link_lands_on_sav_with_id` |
| Équipement SAV remplacé (`sav_equipement_remplace`) | Le Directeur | Voir le SAV | `/sav?id=…` · sinon `/equipements` | `notifications.tests_notif_liens_wir176.SavSignalLinkTests.test_equipement_remplace_link_lands_on_sav_with_ticket_id` |
| Rapport O&M envoyé au client (`monitoring_rapport`) | Le Directeur | Pouvoir ouvrir la page | `/production/rapports` | `monitoring.tests_asav68_email_rapport.EmailRapportTests.test_envoi_ok` |
| Sous-performance détectée sur un système (`monitoring_sous_performance`) | Le Directeur | Pouvoir ouvrir la page | `/production` | `monitoring.tests_asav70_fin_episode.FinEpisodeTests.test_ouverture_notifie_les_responsables_une_fois` |
| Demande ou dépôt du client (portail) (`portail_demande_client`) | L'équipe de décision, pour qui peut lire la demande | Pouvoir ouvrir la page | `/portail/administration?onglet=demandes-ticket` · `/portail/administration?onglet=documents-client` · sinon `/portail/administration` | `portail.tests.test_aud525_demandes_sav_client.AUD525DemandesSavClientTests.test_demande_et_depot_notifient_l_interne` |
| Demande portail sur un contrat de maintenance (`sav_demande_contrat_portail`) | L'équipe de décision | Voir le SAV | `/sav/contrats` | `sav.tests_ntprt16_mes_contrats.DemandePortailContratMaintenanceTests.test_demande_a_sa_propre_cle` |
| Ticket SAV confié (`sav_ticket_assigne`) | Le technicien à qui le ticket est confié | Voir le SAV | `/sav?id=…` · sinon `/sav` | `notifications.tests_signals.TicketConfieTests.test_l_assigne_est_prevenu_avec_le_lien_du_ticket` |

## Stock et achats

| Notification | Qui la reçoit | Droit exigé | Page ouverte | Test |
|---|---|---|---|---|
| Stock bas (`stock_low`) | Le Magasinier et le Directeur | Voir le stock | `/stock` | `stock.test_ntwms42_surcapacite.Ntwms42TacheTests.test_regle_stock_low_respectee` |
| Lot bientôt périmé (`stock_expiration_soon`) | Le Directeur | Voir le stock | `/stock` | `notifications.tests_vx209_notify_humain.SweepStockExpirationSoonTests.test_lot_expiring_soon_with_stock_emits` |
| Document fournisseur bientôt expiré (`supplier_doc_expiring`) | Les responsables des achats | Voir le stock | `/stock/fournisseurs/conformite` | `stock.test_ntp2p20_documents_fournisseur_expirants.TestNotification.test_notifie_le_responsable_configure` |
| Bon de commande fournisseur en retard (`bcf_late`) | Les responsables des achats | Voir le stock | `/stock/bons-commande-fournisseur` | `stock.test_audv04_ecran_achats.TestAlerteBcfEnRetardBuyer.test_notifie_et_idempotent_meme_jour` |
| Bon de commande fournisseur annulé (`bcf_cancelled`) | Le créateur du bon de commande fournisseur | Voir le stock | `/stock/bons-commande-fournisseur` | `notifications.tests_notif_liens_wir176.ChacunOuvreSaPageTests.test_chaque_emetteur_du_stock_atteint_la_bonne_personne` |
| Brouillon de relance BCF proposé (`bcf_relance_proposee`) | Les responsables des achats ; l'acheteur d'une consultation | Voir le stock | `/stock/bons-commande-fournisseur` | `stock.test_wir26_achats_parametres_ecran.TestAchatsParametresApi.test_relance_bcf_activee_par_l_ecran_propose_une_relance` |
| Demande d'achat décidée (`da_decidee`) | Le demandeur ; le responsable du chantier | Aucun : la ligne la concerne | `/chantiers/demandes-achat` · `/chantiers/demandes-achat?da=…` | `notifications.tests_notif_liens_wir176.DaDecideeLinkTests.test_approuver_link_ouvre_la_demande` |
| Demande d'achat en attente (SLA) (`da_soumise_stale`) | L'équipe de décision | Pouvoir ouvrir la page | `/chantiers/demandes-achat?da=…` · sinon `/chantiers/demandes-achat` | `installations.tests_vx213_handoff_aval.TestDaSoumiseStaleSweep.test_d_da_soumise_stale_relance_les_managers` |
| Nouvelle candidature fournisseur (`fournisseur_candidature`) | Les administrateurs | Voir le stock | `/stock/fournisseurs` | `notifications.tests_notif_liens_wir176.ChacunOuvreSaPageTests.test_chaque_emetteur_du_stock_atteint_la_bonne_personne` |

## Messages et annonces

| Notification | Qui la reçoit | Droit exigé | Page ouverte | Test |
|---|---|---|---|---|
| Nouveau message (`chat_message`) | La personne qui suit le calepinage annoté, celle qu'on accompagne en prise en main, le commercial qu'on relance | Aucun : la ligne la concerne | `/calepinage/…` · `/crm/relances` · `/prise-en-main/suivi/…` | `onboarding.tests.test_prise_en_main_gestion.GestionTests.test_mot_et_relance` |
| Vous avez été mentionné (`chat_mention`) | La personne mentionnée | Aucun : la ligne la concerne | `/crm/leads?lead=…` | `records.tests.TestComments.test_mention_emits_chat_mention_event_type` |
| Récapitulatif (`digest`) | Chaque personne, pour ce qui la concerne ; les responsables pour les contrôles et alertes d'indicateurs | Aucun : la ligne la concerne | `/notifications` · `/publicite/cockpit` · `/publicite/regles` · `/publicite/tableau-de-bord` | `notifications.tests.DigestTaskTests.test_digest_scoped_per_company` |
| Nouvelle annonce interne (`annonce_published`) | Les personnes visées par l'annonce | Aucun : la ligne la concerne | `/annonces?annonce=…` · sinon `/annonces` | `notifications.tests_xkb5_annonces.AnnonceSweepTests.test_annonce_due_is_published_and_notifies_targets` |
| Relance lecture obligatoire (`annonce_read_reminder`) | Les personnes visées qui n'ont pas lu | Aucun : la ligne la concerne | `/annonces?annonce=…` · sinon `/annonces` | `notifications.tests_xkb6_lecture_obligatoire.ReminderSweepTests.test_reminder_never_creates_fake_lecture_row` |
| Nouveauté produit (`product_announcement`) | Les comptes visés par l'annonce produit | Aucun : la ligne la concerne | aucun (pas de page) | `adminops.tests.tests_ntadm18_annonces.AnnoncesProduitTests.test_editeur_publie_et_tous_les_tenants_sont_notifies` |
| Fenêtre de maintenance annoncée (`maintenance_window_announced`) | Les administrateurs | Être administrateur | aucun (pas de page) | `core.tests.test_ntobs22_fiabilite_permissions_matrix.Ntobs22PermissionsMatrixTest.test_annuler_fenetre_systeme_par_superuser_est_200` |

## Documents et approbations

| Notification | Qui la reçoit | Droit exigé | Page ouverte | Test |
|---|---|---|---|---|
| Approbation demandée (`approval_requested`) | Les responsables qui peuvent décider cette demande | Pouvoir décider | `/approbations?source=automation` · `/approbations?source=ged` · `/approbations?source=installations` · `/approbations?source=workflow` | `automation.tests.ApprovalRequestTests.test_chaque_geste_previent_qui_doit_agir` |
| Approbation décidée (`approval_decided`) | Le demandeur | Aucun : la ligne la concerne | `/approbations?source=automation` · `/approbations?source=ged` · `/stock/bons-commande-fournisseur?ref=…` · sinon `/approbations` | `automation.tests.ApprovalRequestTests.test_chaque_geste_previent_qui_doit_agir` |
| Relance d'approbation (`approval_reminder`) | Les responsables qui peuvent décider ; la personne chargée d'une pièce ou d'une relance de document | Pouvoir décider | `/approbations` | `ged.tests.test_xged15_chatter_document.PlanificationTests.test_echeance_du_jour_local` |
| Approbation escaladée (`approval_escalated`) | Les responsables qui peuvent décider cette demande | Pouvoir décider | `/approbations?source=automation` · sinon `/approbations` | `reporting.tests_approbations.TestVx218NiveauEscalade.test_niveau_escalade_escalade_after_sweep` |
| Demande de signature bientôt expirée (`ged_signature_expiration_proche`) | L'auteur de la demande de signature | Aucun : la ligne la concerne | `/ged` | `ged.tests.test_zged14_relance_emetteur.ServiceTests.test_notifie_emetteur_demande_proche_expiration` |
| Favoris pointant vers des éléments supprimés (`uxviews_favoris_obsoletes`) | Le propriétaire des favoris | Aucun : la ligne la concerne | `/dashboard` | `uxviews.tests.NTUX30DigestFavorisObsoletesTests.test_favori_mort_notifie_le_proprietaire_une_seule_fois` |
| Vue d'équipe modifiée (`uxviews_vue_equipe_modifiee`) | Les personnes qui utilisent la vue | Aucun : la ligne la concerne | `/dashboard` | `uxviews.tests.NTUX39EcranRecentEtNotificationTests.test_modifying_team_view_filters_notifies_recent_viewers_not_the_whole_company` |
| Export de vos données prêt (`export_reversibilite_pret`) | Le demandeur de l'export | Aucun : la ligne la concerne | téléchargement du fichier · sinon `/parametres/export-reversibilite` | `stock.tests_aprf34_export_mouvements_async.ExportMouvementsAsyncTests.test_au_dela_du_seuil_202_et_job` |
| Travail de fond interrompu (`travail_de_fond_echoue`) | Le demandeur du travail | Aucun : la ligne la concerne | `/parametres/etat-dependances` | `core.tests.test_ntobs7_export_historique.ExportRunLifecycleTest.test_export_orphelin_passe_en_echec_et_previent` |

## Tâches et rendez-vous

| Notification | Qui la reçoit | Droit exigé | Page ouverte | Test |
|---|---|---|---|---|
| ⏰ De retour (`snooze_reveil`) | La personne qui a mis l'élément en veille | Aucun : la ligne la concerne | `/approbations` · `/crm/leads?lead=…` · sinon `/activites` | `records.tests_vx210_reveil_snooze.Vx210EventTriggerReveilTests.test_client_reply_wakes_before_due_date` |
| Rappel de rendez-vous / visite réservée (`appointment_reminder`) | Le responsable du prospect, son supérieur et le technicien du rendez-vous | Aucun : son propre agenda | `/crm/leads/…` · `/visites/…` · sinon `/calendrier` | `crm.tests_qj20_appointments.TestDispatchReminder.test_reminder_sent_sets_flag` |
| Tâches : plan du jour (`taches_plan_du_jour`) | Le propriétaire des tâches | Aucun : la ligne la concerne | `/taches/aujourdhui` | `taches.tests.test_balayage.BalayageTests.test_plan_du_matin_marqueur_et_notification_une_seule_fois` |
| Tâches : bilan du soir (`taches_bilan_soir`) | Le propriétaire des tâches | Aucun : la ligne la concerne | `/taches/aujourdhui?ouvrir=bilan` · `/taches/revue` · sinon `/taches/aujourdhui` | `taches.tests.test_balayage.BalayageTests.test_bilan_du_soir_envoye_dans_la_fenetre` |
| Tâches : relance (`taches_relance`) | Le propriétaire des tâches | Aucun : la ligne la concerne | `/taches/aujourdhui` | `taches.tests.test_balayage.BalayageTests.test_rappels_de_la_meme_minute_groupes` |
| Tâches : rappel (`taches_rappel`) | Le propriétaire des tâches | Aucun : la ligne la concerne | `/taches/aujourdhui` · `/taches/aujourdhui?tache=…` · `/taches/reglages/iphone` | `taches.tests.test_balayage.BalayageTests.test_rappels_de_la_meme_minute_groupes` |

## Administration

| Notification | Qui la reçoit | Droit exigé | Page ouverte | Test |
|---|---|---|---|---|
| Alerte de sécurité (`security_alert`) | Le titulaire du compte ; le Directeur pour un accès d'urgence ou une connexion suspecte ; les administrateurs pour une archive ou un lien suspect | Aucun : la ligne la concerne | `/admin/users` · `/mes-appareils` | `ged.tests.test_ntdoc9_signature_publique_durcie.ReutilisationSuspecteTests.test_une_seule_alerte_par_fenetre` |
| Changement de sécurité (`security_change`) | Le titulaire du compte | Aucun : la ligne la concerne | `/parametres?onglet=securite_compte` | `notifications.tests_ntsec30_security_change` |
| Demande de session support (`impersonation_requested`) | Les administrateurs | Être administrateur | `/admin/impersonation` | `adminops.tests.tests_ntadm22_impersonation.ImpersonationApiTests.test_demande_creee_par_le_support` |
| Webhook désactivé automatiquement (`api_webhook_desactive`) | Le Directeur | Pouvoir ouvrir la page | `/parametres?onglet=api` | `publicapi.tests_ntapi11_webhook_auto_disable.Ntapi11WebhookAutoDisableTests.test_desactivation_notifie_ladmin_du_tenant` |
| Seuil de quota atteint (`usage_quota_seuil_franchi`) | Les administrateurs | Être administrateur | `/parametres/limites-usage` | `core.tests.test_ntobs13_usage_quota_alerts.NotifierSeuilsUsageTest.test_crossing_100_percent_after_80_notifies_again` |
| Fêtes mobiles à saisir (`fetes_mobiles_a_saisir`) | Les administrateurs | Être administrateur | `/parametres?onglet=notifications` | `notifications.tests_nti18n37_rappel_fetes_mobiles.SaisieIncompleteTests.test_saisie_partielle_notifie_encore` |
| Alerte du moteur de publicité (`adsengine_alert`) | Les responsables | Voir la publicité | `/publicite/approbations` · `/publicite/regles` · `/publicite/tableau-de-bord` · sinon `/publicite/cockpit` | `adsengine.tests.test_aacq_alertes_dedup.AlertesDedupTests.test_alerte_seule_dedupliquee` |
| Crédit SLA recalculé (`sla_credit_recalcule`) | Les administrateurs | Être administrateur | `/parametres/sla` | `core.tests.test_ntobs25_recalcul_sla_perimes.RecalculerSlaPerimesTest.test_notifie_le_recalcul_d_un_credit_decide` |
| Incohérence détectée (audit de cohérence) (`coherence_violation`) | Les administrateurs | Être administrateur | `/ventes/devis` | `ventes.tests.test_coherence_moteur.TestNotification.test_violation_a_sa_propre_cle` |
| Audit Trust Center expiré (`trust_center_audit_expire`) | Les administrateurs | Être administrateur | aucun (pas de page) | `core.tests.test_ntobs34_trustcenter_alerte.AlerteExpirationTests.test_marquee_seulement_si_notifiee` |
| Administration : à traiter (`admin_alerte`) | Les administrateurs ; l'auteur d'un environnement d'essai | Être administrateur | `/admin/users` · sinon `/parametres` | `adminops.tests.test_ntadm8_sieges.QuotaAlertReceiverTests.test_couper_le_recapitulatif_laisse_passer_l_alerte` |
| Paramètres : changement ou contrôle (`reglages_info`) | Les responsables des réglages | Aucun : la ligne la concerne | `/parametres` | `parametres.tests_nti18n51_traductions_manquantes.NotificationHebdoTests.test_cinquante_occurrences_donnent_une_notification_en_tete` |

## Visites techniques

| Notification | Qui la reçoit | Droit exigé | Page ouverte | Test |
|---|---|---|---|---|
| Visite technique validée (feu vert) (`visite_terrain_validee`) | Le commercial de la visite | Aucun : la ligne la concerne | `/visites/…` · sinon `/visites` | `visites.tests.test_visite_terrain.CablageRetourLeadTests.test_le_chatter_du_feu_vert_nest_pas_double` |
| Visite technique à refaire (`visite_terrain_a_refaire`) | Le commercial de la visite | Aucun : la ligne la concerne | `/visites/…` · sinon `/visites` | `visites.tests.test_montants_reserves.EcritureTests.test_renvoi_par_le_technicien_responsable` |
| Visite technique assignée (`visite_terrain_assignee`) | La personne à qui la visite est confiée | Aucun : la ligne la concerne | `/visites/…` · sinon `/visites` | `visites.tests.test_visite_terrain.ReplanifierAssistantTests.test_la_date_et_l_assigne_changent_en_un_seul_geste` |
| Retour de visite technique (`visite_retour_terrain`) | Le responsable du prospect | Aucun : la ligne la concerne | `/crm/leads/…` · `/crm/leads?lead=…&onglet=visite` · sinon `/visites` | `visites.tests.test_visite_cadence_terrain.TerminerPublieLeRetourTests.test_t2_02_le_responsable_apprend_que_le_devis_final_l_attend` |
| Visite technique à valider (`visite_terrain_a_valider`) | Les personnes qui relisent les visites | Pouvoir ouvrir la page | `/visites/…` · sinon `/visites/revue` | `crm.tests_retour_visite_suite.NotificationSuiteReelleTests.test_reterminer_apres_renvoi_ne_double_rien` |

## Portail client

| Notification | Qui la reçoit | Droit exigé | Page ouverte | Test |
|---|---|---|---|---|
| Jalon de chantier atteint (`portail_jalon_chantier_atteint`) | Le client (compte portail) | Son compte portail | `/portail/client/chantiers` | `installations.tests_cht11_sync_jalon_portail.TestSynchroniserJalonPortailDirect.test_jalon_notifie_le_compte_portail` |
| Mise à jour de votre ticket (`portail_ticket_maj`) | Le client (compte portail) | Son compte portail | `/portail/client/sav` | `sav.tests_xsav4.XSAV4NotificationsClientTest.test_transition_notifie_le_compte_portail` |

## Types que personne n'envoie (30)

Gardés en base pour l'historique et masqués dans les réglages (`SANS_EMETTEUR`) ; un test relit les sources et refuse un oubli : `projet_retard`, `flotte_budget_depassement`, `flotte_zone_alerte`, `flotte_dtc_critique`, `post_social_rappel`, `nps_promoteur`, `contrat_signe`, `projet_statut_change`, `paie_rib_divergence`, `paie_run_pret`, `paie_echeance_rappel`, `idea_vote`, `innovation_campagne`, `feedback_digest`, `feedback_starred`, `education_reinscription_relance`, `idea_received`, `idea_retenue`, `idea_realisee`, `veille_ao_nouveaux_avis`, `veille_ao_alarme_silence`, `transport_etape_retard`, `scm_previsions_generees`, `scm_cycle_sop_ouvert`, `caisse_ecart_anormal`, `scm_ecart_prevision_important`, `consentement_retire_traite`, `api_taux_erreur_eleve`, `portail_devis_pret`, `portail_facture_echue`.
