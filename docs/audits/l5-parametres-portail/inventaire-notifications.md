# Inventaire : module Notifications

Lu dans le code le 2027-01-01. Rien n'a été joué à l'écran ni testé. Aucun test lancé.

## Ce qu'une personne voit

Chemins à partir de `frontend/src/`. « Téléphone » = une règle pour petit écran a été vue dans le code.

| Écran | Route ou place | Fichier | Ce qu'on peut faire | États (vide / chargement / erreur) | Téléphone | Test |
|---|---|---|---|---|---|---|
| Cloche (onglets Activités, Échéances, Financier, Annonces) | en-tête, et coque des relances CRM | `components/layout/NotificationBell.jsx` | lire, ouvrir, marquer lu / non lu, tout marquer lu (avec annuler), aller aux réglages. Liste : 20 dernières | oui / oui / oui (et reprise après 3 échecs) | oui (feuille en bas sous 768 px) | oui (4 fichiers) |
| Aperçu d'un élément | dans la cloche : survol ou appui long | `features/queue/AttentionPeek.jsx` | voir un résumé, « Ouvrir » | sans objet | oui | oui |
| Préférences | `/parametres/notifications` (tous les rôles) | `pages/parametres/NotificationsPreferences.jsx` | pour chaque événement : App, E-mail, Push (WhatsApp grisé) ; enregistrement immédiat | pas d'état vide / oui / oui (retour arrière) | non (aucune règle petit écran vue pour `.np-table`) | oui (cas WhatsApp seulement, d'après le nom) |
| Activer le push sur cet appareil | carte dans les préférences | même fichier + `features/pwa/pushSubscribe.js` | activer / désactiver | messages « non pris en charge », « non configuré », « refusé » | non relu | non vérifié |
| Réglages société | `/parametres`, onglet « notifications » | `pages/parametres/NotificationsAdminSection.jsx` | règles de destinataires (par rôle), jours ouvrés et fériés, annonces internes, modèles WhatsApp | règles : vide + chargement ; fériés : pas de message vide | non vérifié | oui |
| Annonces internes | `/annonces` | `features/notifications/AnnoncesPage.jsx` | lire, « J'ai lu et compris » | oui / oui / oui | non vérifié | oui |
| Message d'accueil (plein écran) | à l'ouverture de l'ERP | `components/MessageAccueilModal.jsx` | lire, « Compris », suivre un chemin du texte | erreur silencieuse | oui (hauteur bornée) | oui |
| Écrire un message d'accueil | `/parametres/messages-accueil` (responsable, admin) | `features/parametres/MessagesAccueilPage.jsx` | créer, voir lu / non lu, supprimer un non lu | oui / oui / la liste tombe à vide sans message | non vérifié | oui |
| Réglages des messages de Tâches | réglages du module Tâches | `features/taches/reglages/Notifications.jsx` | heures du matin, 15 h, soir, revue, heure limite, titre sur écran verrouillé ; coupe-circuit admin | erreurs sous le champ | non vérifié | oui |
| Notification système (push) | téléphone ou ordinateur | `sw.js` | toucher pour ouvrir ; « Approuver / Refuser » sur une approbation | sans objet | c'est le cas d'usage | `features/pwa/serviceWorker.test.js` (contenu non relu) |

Onglet « Annonces » de la cloche = annonces **produit** (adminops). Page `/annonces` = annonces **internes** de la société. Deux choses différentes, même nom.

## Ce qui déclenche une notification

124 types (`apps/notifications/types_evenements.py::EventType`). 30 n'ont aucun émetteur trouvé.

Comment lire :
- « Qui reçoit » reprend le nom de la variable du code. Quand c'est `mgr`, `admin`, `managers`, `recipients` : en général les responsables ou admins, ou la règle de routage si elle existe. La règle exacte de chaque fichier n'a pas été relue.
- Règle par défaut : `services.py::resolve_recipients` = règles de routage actives, sinon responsables internes actifs. Seuls 23 types acceptent une règle (`EVENEMENTS_ROUTABLES`).
- Canaux = réglage par défaut. WhatsApp est proposé à côté mais n'envoie rien. « app » = la cloche.
- Désactivable : chaque personne a un interrupteur par type et par canal. Les types d'un module coupé peuvent être cachés (`module_map.py`).
- Émetteurs trouvés par lecture automatique du code (`apps`, `core`, `authentication`, hors tests). Un appel indirect peut manquer.

| Type | Libellé | Émetteur (dans apps/, ou core/) | Qui reçoit | Canaux par défaut | Désactivable |
|---|---|---|---|---|---|
| `lead_assigned` | Nouveau lead assigné | crm, notifications/signals.py | le responsable du lead | app, push | oui |
| `compte_a_reactiver` | Compte à réactiver | crm/management/commands/detecter_comptes_dormants.py | `owner` | app, push | oui |
| `lead_non_contacte` | Lead non contacté (SLA) | crm/management/commands/recycler_leads_non_travailles.py | `recipient` | app, push | oui |
| `lead_new` | Nouveau lead site web | crm/clients_pilotage.py, crm/leads_notifications.py | `managers`, `recipients` | app, push, e-mail | oui |
| `devis_accepted` | Devis accepté | crm, notifications/signals.py | non relu (arguments nommés) | app, push | oui |
| `devis_opened` | Proposition ouverte par le client | crm/cadence_signaux.py, crm/leads_notifications.py | `recipients` | app, push | oui |
| `devis_reply` | Réponse email du client sur un devis | ventes/inbound_email.py | `owner` | app, push | oui |
| `devis_nudge_due` | Relance de devis à faire | ventes/domain/recouvrement.py, ventes/scheduled.py | `dest`, `vendeur` | app, push | oui |
| `hot_lead_unread` | Lead chaud non contacté (escalade) | adsengine/alerts.py, notifications/sweeps.py | `owner`, `utilisateur` | app, push | oui |
| `client_contact_request` | Client souhaite être contacté | crm/cadence_signaux.py, ventes/domain/declin_client.py | `recipients`, `destinataires` | app, push | oui |
| `devis_superior_contact_requested` | Avis du supérieur demandé sur un devis | ventes/views/devis_envoi.py | `recipients` | app, push | oui |
| `lead_callback_requested` | Rappel téléphonique demandé | crm/cadence_signaux.py | `recipients` | app, push, e-mail | oui |
| `lead_callback_sla_breach` | Rappel demandé non actionné (SLA) | crm/management/commands/escalader_rappels_demandes.py | `recipients` | app, push, e-mail | oui |
| `lead_rattrape` | Lead Meta rattrapé par le pull (webhook muet) | adsengine/tasks.py | `utilisateurs_direction(compa` | app, push | oui |
| `relance_due` | Relances du jour à faire | crm/management/commands/notifier_relances_dues.py | `owner`, `responsable_defaut` | app, push, e-mail | oui |
| `premier_contact_depasse` | Nouveau lead non touché (objectif dépassé) | crm/management/commands/escalader_premier_contact.py | `responsable`, `superieurs` | app, push, e-mail | oui |
| `crm_bilan_hebdo` | Bilan hebdomadaire des relances | crm/management/commands/bilan_hebdo_relances.py | `destinataires` | app, push | oui |
| `chantier_due` | Chantier à installer | installations/tasks.py, notifications/sweeps.py | `responsable`, `mgr` | app, push | oui |
| `facture_overdue` | Facture en retard | notifications/sweeps.py, ventes/scheduled.py | `facture.created_by` | app, push | oui |
| `warranty_expiring` | Garantie bientôt expirée | notifications/sweeps.py | `mgr`, `owner` | app, push | oui |
| `maintenance_due` | Visite de maintenance due | notifications/sweeps.py | `mgr`, `owner` | app, push | oui |
| `stock_low` | Stock bas | installations/services.py, stock/tasks.py | `recipients`, `_recipients_reappro(company,` | app, push | oui |
| `stock_expiration_soon` | Lot bientôt périmé | notifications/sweeps.py, stock/tasks.py | `mgr`, `recipients` | app, push | oui |
| `sav_ticket_opened` | Ticket SAV ouvert | notifications/signals.py | `technicien` | app, push | oui |
| `sav_ticket_breaching` | Ticket SAV proche de son délai | notifications/sweeps.py, sav/tasks.py | `user`, `ticket.technicien_responsabl` | app, push | oui |
| `sav_activite_due` | Activité SAV à échéance | notifications/sweeps.py, sav/receivers.py | `taf.assigne`, `assigne` | app, push | oui |
| `sav_ticket_followed_update` | Mise à jour sur un ticket suivi | w0, sav/views.py | non relu | app, push | oui |
| `sav_visites_auto_generees` | Visites préventives générées automatiquement | sav/tasks.py | responsables SAV (non relu) | app, push | oui |
| `chat_message` | Nouveau message | calepinage/views/calepinages.py, onboarding/services_prise_en_main.py | `destinataire`, `cible` | app, push | oui |
| `chat_mention` | Vous avez été mentionné | records/services.py, records/views.py | `f.user`, `user` | app, push | oui |
| `digest` | Récapitulatif | adminops/receivers.py, adminops/tasks.py | `admins`, `env.cree_par` | app, push | oui |
| `annonce_published` | Nouvelle annonce interne | ged/management/commands/publier_documents_meryem.py, notifications/services.py | `recipients`, `user` | app, push | oui |
| `annonce_read_reminder` | Relance lecture obligatoire | notifications/services.py | `user` | app, push | oui |
| `approval_requested` | Approbation demandée | automation/services.py, installations/services.py | `user`, `recipients` | app, push | oui |
| `approval_decided` | Approbation décidée | automation/services.py, notifications/signals.py | `req.demandeur`, `requester` | app, push | oui |
| `approval_reminder` | Relance d'approbation | ged/services.py, notifications/services.py | `demande.utilisateur`, `planif.assigne_a` | app, push | oui |
| `approval_escalated` | Approbation escaladée | notifications/services.py | `admin` | app, push | oui |
| `supplier_doc_expiring` | Document fournisseur bientôt expiré | stock/services.py | `recipients` | app, push | oui |
| `bcf_late` | Bon de commande fournisseur en retard | stock/services.py | `recipients` | app, push | oui |
| `bcf_cancelled` | Bon de commande fournisseur annulé | stock/services.py | `bc.created_by` | app, push | oui |
| `bcf_relance_proposee` | Brouillon de relance BCF proposé | installations/tasks.py, stock/tasks.py | `acheteur`, `recipients` | app, push | oui |
| `projet_retard` | Retard planning projet | **aucun émetteur trouvé** | personne | app, push | oui |
| `flotte_budget_depassement` | Dépassement budget flotte | **aucun émetteur trouvé** | personne | app, push | oui |
| `flotte_zone_alerte` | Alerte géofencing véhicule | **aucun émetteur trouvé** | personne | app, push | oui |
| `flotte_dtc_critique` | Code défaut moteur critique (DTC) | **aucun émetteur trouvé** | personne | app, push | oui |
| `ged_signature_expiration_proche` | Demande de signature bientôt expirée | ged/services.py | `demande.created_by` | app, push | oui |
| `devis_expired` | Devis expiré | notifications/signals.py | `destinataire_actif(devis.cre` | app, push | oui |
| `incident_critical` | Incident QHSE critique | stock/services_wms.py | `destinataires` | app, push | oui |
| `post_social_rappel` | Post social à publier (rappel) | **aucun émetteur trouvé** | personne | app, push | oui |
| `nps_promoteur` | Client promoteur — proposer le parrainage | **aucun émetteur trouvé** | personne | app, push | oui |
| `facture_payee` | Facture intégralement réglée | notifications/signals.py | non relu (arguments nommés) | app, push | oui |
| `bon_commande_cree` | Bon de commande créé | notifications/signals.py | `recipients` | app, push | oui |
| `contrat_signe` | Contrat signé | **aucun émetteur trouvé** | personne | app, push | oui |
| `sav_ticket_resolu` | Ticket SAV résolu | notifications/signals.py | `technicien` | app, push | oui |
| `sav_equipement_remplace` | Équipement SAV remplacé | notifications/signals.py | `mgr` | app, push | oui |
| `projet_statut_change` | Statut de projet modifié | **aucun émetteur trouvé** | personne | app, push | oui |
| `monitoring_rapport` | Rapport O&M envoyé au client | monitoring/report.py | `recipients` | app, push | oui |
| `paie_rib_divergence` | Divergence RIB paie ↔ RH | **aucun émetteur trouvé** | personne | app, push | oui |
| `paie_run_pret` | Run de paie prêt (validé) | **aucun émetteur trouvé** | personne | app, push | oui |
| `paie_echeance_rappel` | Échéance déclarative paie à déposer | **aucun émetteur trouvé** | personne | app, push | oui |
| `chantier_assigne` | Nouveau chantier assigné | installations/services.py | `technicien` | app, push | oui |
| `da_decidee` | Demande d'achat décidée | installations/revision_achats.py, installations/views/demande_achat.py | `responsable`, `demandeur` | app, push | oui |
| `da_soumise_stale` | Demande d'achat en attente (SLA) | notifications/sweeps.py | `mgr` | app, push | oui |
| `intervention_assignee` | Intervention assignée | installations/services.py | `destinataire` | app, push | oui |
| `intervention_replanifiee` | Intervention replanifiée | installations/gps_tracking_service.py, installations/services.py | `destinataires`, `destinataire` | app, push | oui |
| `intervention_annulee` | Intervention annulée | installations/services.py | `dest` | app, push | oui |
| `tranche_a_facturer` | Tranche d'échéancier à facturer | installations/services.py | `recipients` | app, push | oui |
| `chantier_materiel_confirme` | Matériel du chantier confirmé | ventes/views/bon_commande.py | `responsable` | app, push | oui |
| `snooze_reveil` | ⏰ De retour | notifications/sweeps.py, records/services.py | `item.user`, `activity.assigned_to` | app, push | oui |
| `security_alert` | Alerte de sécurité | authentication/device.py, authentication/management/commands/desactiver_comptes_dormants.py | `user`, `recipient` | app, push | oui |
| `security_change` | Changement de sécurité | authentication/views.py, authentication/services.py | la personne concernée | app, push | non (obligatoire ; interrupteurs sans effet) |
| `idea_vote` | Vote reçu sur une idée | **aucun émetteur trouvé** | personne | app, push | oui |
| `innovation_campagne` | Campagne d'innovation lancée | **aucun émetteur trouvé** | personne | app, push | oui |
| `feedback_digest` | Récapitulatif feedback produit | **aucun émetteur trouvé** | personne | app, push | oui |
| `feedback_starred` | Feedback marqué important | **aucun émetteur trouvé** | personne | app, push | oui |
| `education_reinscription_relance` | Relance réinscription à traiter | **aucun émetteur trouvé** | personne | app, push | oui |
| `idea_received` | Idée reçue (bienvenue) | **aucun émetteur trouvé** | personne | app, push | oui |
| `idea_retenue` | Idée retenue | **aucun émetteur trouvé** | personne | app, push | oui |
| `idea_realisee` | Idée réalisée | **aucun émetteur trouvé** | personne | app, push | oui |
| `impersonation_requested` | Demande de session support | adminops/impersonation_service.py | `admin` | app, push | oui |
| `product_announcement` | Nouveauté produit | adminops/views_annonces.py | `user` | app, push | oui |
| `veille_ao_nouveaux_avis` | Nouveaux avis d'appel d'offres | **aucun émetteur trouvé** | personne | app, push | oui |
| `veille_ao_alarme_silence` | Veille appels d'offres muette | **aucun émetteur trouvé** | personne | app, push | oui |
| `uxviews_favoris_obsoletes` | Favoris pointant vers des éléments supprimés | uxviews/tasks.py | `owner` | app, push | oui |
| `uxviews_vue_equipe_modifiee` | Vue d'équipe modifiée | uxviews/views.py | `destinataires` | app, push | oui |
| `transport_etape_retard` | Étape de transport en retard | **aucun émetteur trouvé** | personne | app, push | oui |
| `scm_previsions_generees` | Prévisions de demande générées (mensuel) | **aucun émetteur trouvé** | personne | app, push | oui |
| `scm_cycle_sop_ouvert` | Cycle S&OP ouvert automatiquement | **aucun émetteur trouvé** | personne | app, push | oui |
| `caisse_ecart_anormal` | Écart de caisse anormal | **aucun émetteur trouvé** | personne | app, push | oui |
| `scm_ecart_prevision_important` | Écart de prévision important (MAPE) | **aucun émetteur trouvé** | personne | app, push | oui |
| `visiteur_appareil_partage` | Nouvelle demande depuis un appareil déjà connu | crm/visites.py | `destinataires` | app, push | oui |
| `visiteur_concurrent_suspecte` | Appareil suivant plusieurs prospects (concurrent suspecté) | crm/visites.py | `destinataires` | app, push | oui |
| `visite_terrain_validee` | Visite technique validée (feu vert) | visites/services.py | non relu | app, push | oui |
| `visite_terrain_a_refaire` | Visite technique à refaire | visites/services.py | non relu | app, push | oui |
| `consentement_retire_traite` | Traitement d'une personne ayant retiré son consentement | **aucun émetteur trouvé** | personne | app, push | oui |
| `api_webhook_desactive` | Webhook désactivé automatiquement | publicapi/webhook_health.py | `destinataires` | app, push | oui |
| `api_taux_erreur_eleve` | Taux d'erreur élevé sur une intégration | **aucun émetteur trouvé** | personne | app, push | oui |
| `export_reversibilite_pret` | Export de vos données prêt | core/tasks.py, stock/tasks.py | `demandeur`, `job.user` | app, push | oui |
| `maintenance_window_announced` | Fenêtre de maintenance annoncée | core/maintenance_windows.py | `admin` | app, push | oui |
| `usage_quota_seuil_franchi` | Seuil de quota atteint | core/usage_limits.py | `admin` | app, push | oui |
| `visite_terrain_assignee` | Visite technique assignée | visites/services.py | non relu | app, push | oui |
| `visite_retour_terrain` | Retour de visite technique | crm/receivers_cadence.py | `destinataire` | app, push | oui |
| `visite_terrain_a_valider` | Visite technique à valider | visites/services.py | `list(destinataires)` | app, push | oui |
| `fetes_mobiles_a_saisir` | Fêtes mobiles à saisir | notifications/tasks.py | `admin` | app, push | oui |
| `portail_devis_pret` | Votre devis est prêt | **aucun émetteur trouvé** | personne | app, push, e-mail | oui |
| `portail_facture_echue` | Facture échue | **aucun émetteur trouvé** | personne | app, push, e-mail | oui |
| `portail_jalon_chantier_atteint` | Jalon de chantier atteint | installations/services.py | `installation.company` | app, push, e-mail | oui |
| `portail_ticket_maj` | Mise à jour de votre ticket | sav/notifications_client.py | `ticket.company` | app, push, e-mail | oui |
| `dossier_echeance_depassee` | Dossier en retard (échéance dépassée) | notifications/signals.py | `proprietaire` | app, push | oui |
| `outillage_calibration_proche` | Calibration d'outil proche | outillage/tasks.py | `user` | app, push | oui |
| `appointment_reminder` | Rappel de rendez-vous / visite réservée | crm/visites_rdv.py | `destinataires` | app, push | oui |
| `adsengine_alert` | Alerte du moteur de publicité | adsengine/alerts.py | `recipients` | app, push | oui |
| `sla_credit_recalcule` | Crédit SLA recalculé | core/sla.py | `admin` | app, push | oui |
| `monitoring_sous_performance` | Sous-performance détectée sur un système | monitoring/services.py | `notif_services.resolve_recip` | app, push | oui |
| `portail_demande_client` | Demande ou dépôt du client (portail) | portail/services.py | `resolve_recipients(company,` | app, push | oui |
| `coherence_violation` | Incohérence détectée (audit de cohérence) | ventes/coherence/notification.py | `admin` | app, push | oui |
| `sav_demande_contrat_portail` | Demande portail sur un contrat de maintenance | sav/services.py | règle de routage, sinon responsables | app, push | oui |
| `fournisseur_candidature` | Nouvelle candidature fournisseur | stock/services.py | `list(admins)` | app, push | oui |
| `trust_center_audit_expire` | Audit Trust Center expiré | core/tasks.py | `admin` | app, push | oui |
| `travail_de_fond_echoue` | Travail de fond interrompu | core/tasks.py | `demandeur` | app, push | oui |
| `taches_plan_du_jour` | Tâches : plan du jour | taches/balayage.py | la personne (ses tâches) | app, push | oui |
| `taches_bilan_soir` | Tâches : bilan du soir | taches/balayage.py | la personne | app, push | oui |
| `taches_relance` | Tâches : relance | taches/balayage.py | la personne | app, push | oui |
| `taches_rappel` | Tâches : rappel | taches/balayage.py | `user` | app, push | oui |

## Canaux et réglages

| Canal | Comment il part | Ce qu'il faut | Remarques |
|---|---|---|---|
| App (cloche) | ligne `Notification` en base ; la cloche interroge (compteur toutes les 30 s, tout toutes les 3 min, pause si onglet caché), bip + petit message | rien | pas de temps réel |
| E-mail | `services.py::_dispatch_email`, HTML | e-mail configuré (`ventes.email_service.is_email_configured`) et adresse de la personne | échec silencieux, pas de nouvel essai |
| Push | `services.py::_dispatch_webpush` (pywebpush) | clés VAPID (variables d'environnement, sinon créées seules si `VAPID_AUTOGENERATE`, actif hors tests) + abonnement de l'appareil | abonnement supprimé sur 404/410 ; autre erreur : journal seulement |
| WhatsApp | `services.py::_dispatch_whatsapp` renvoie toujours `False` | sans objet | jamais envoyé. Les campagnes `whatsapp_bsp.py` sont un autre circuit |
| SMS | déclaré dans `models.py::Channel` | sans objet | aucun envoi vu |

- **Heures de travail** : hors fenêtre (jours ouvrés, fériés, Ramadan), la notification est créée mais retardée (`programmee_pour`), livrée par `notifications.livrer_differees` toutes les 5 min (500 par passage). Actif en production par défaut (`settings/base.py`, `NOTIFICATIONS_QUIET_HOURS_ENABLED` = '1' hors tests ; valeur réelle du serveur non vérifiée). Partent tout de suite : `lead_new`, `lead_assigned`, `lead_callback_requested`, `taches_rappel`, et les appels avec `respect_quiet_hours=False` (sécurité). La gravité « critique » n'échappe pas au report. Un push retardé perd ses boutons Approuver / Refuser.
- **Résumés** : chaque jour à 07:30 et le lundi à 07:30 (`digests.py`, `erp_agentique/celery.py`).
- **Balayages** : chaque jour ouvré à 08:00 (`sweeps.py::sweep_daily` : garanties, maintenances, SAV, chantiers, factures, approbations, annonces, achats, lots) ; leads chauds toutes les 15 min ; réveil des éléments reportés toutes les 30 min.
- **Regroupement** : pas de regroupement à l'envoi. La cloche plie les éléments de même lien (×N).
- **Nettoyage** : à 02:45, lues de plus de 60 jours supprimées, non lues de plus de 60 jours archivées.
- **Nouvel essai** : aucun vu, pour aucun canal.

## Serveur

Modèles (18, `models.py`) :
- `Notification` : la ligne de la cloche (titre, texte, lien, lu, archivé, report).
- `NotificationPreference` : canaux par personne et par type.
- `PushSubscription` : un appareil abonné.
- `NotificationRoutingRule` : qui reçoit un type (rôle ou personne).
- `VapidKeyPair` : clés push, globales.
- `WorkingHoursConfig` : jours ouvrés.
- `Holiday` : jours fériés.
- `WhatsAppTemplate` : modèles de messages.
- `WhatsAppMessageLog` : journal des envois WhatsApp.
- `Annonce` : annonce interne.
- `AnnonceLecture` : qui a lu.
- `AnnonceRelance` : relances de lecture.
- `ApprovalReminderConfig` : délais de relance et d'escalade (2 et 6 jours ouvrés).
- `ApprovalReminderState` : où en est chaque approbation.
- `SnoozedItem` : élément reporté.
- `MessageAccueil` : message plein écran (pas une notification).
- `WhatsAppInboundMessage` : message WhatsApp reçu.
- `MarqueurEmissionBalayage` : évite qu'un balayage envoie deux fois.

Points d'accès sous `/notifications/` (environ 48 verbes + chemins, comptés sur `urls.py` et `views.py`) :
- `notifications/` : liste, détail, `unread-count`, `read`, `unread`, `read-all` (6).
- `preferences/` : lire, écrire (2).
- `routing-rules/` : gestion complète, écriture admin (5).
- `working-hours/` : lire, écrire (2).
- `holidays/` : gestion complète (5).
- `whatsapp-templates/` : gestion, `submit`, `decision` (7).
- `annonces/` : gestion, `publier`, `accuser-lecture`, `conformite` (8).
- `messages-accueil/` : liste, détail, créer, supprimer, `a-lire`, `lu` (6).
- `push/vapid-public-key/` (public), `push/subscribe/`, `push/unsubscribe/` (3).
- `whatsapp/webhook/` : public, jeton + signature (2).
- `calendar/check/` : jour ouvré ou non (1).
- `attention-summary/` : nombre d'approbations (1).

La cloche utilise aussi `/reporting/notifications/` (éléments calculés) et l'API adminops (annonces produit).

## Les 3 parcours les plus probables

Lus dans le code, **pas joués à l'écran**.

1. **Lire et arriver sur la fiche** : (1) toucher la cloche, (2) toucher l'élément. Il passe lu et le lien s'ouvre. Sans lien : seulement « lu ». Avec un lien mort (voir plus bas) : page introuvable. Au-delà des 20 derniers : aucune liste complète pour le retrouver.
2. **Couper un type** : (1) cloche, (2) « Régler » sous l'élément (arrive sur la ligne) ou la roue dentée (puis chercher à la main parmi une centaine de lignes, sans recherche ni groupes), (3) éteindre App, (4) E-mail si allumé, (5) Push. Soit 3 à 5 gestes par type. Aucun « tout couper » pour un type ou un module.
3. **Recevoir un push sur téléphone** : (1) cloche, (2) roue dentée, (3) activer sur la carte push, (4) accepter la demande du navigateur. Ensuite toucher la notification ouvre son lien. Le bouton proposé dans la cloche demande la permission mais n'abonne pas (l'abonnement n'arrive qu'au prochain chargement de l'application, `Layout.jsx`). Conditions iPhone (application installée) : non vérifiées.

## Incohérences vues

Liens et arrivée
1. `/sav/tickets/{id}` n'a pas de route (404) : `sav/tasks.py::scan_sla_breaches` et autres balayages SAV, `sav/services.py`, `sav/views.py` (6 endroits). La fiche s'ouvre ailleurs par `/sav?id=`.
2. `/approbations/automation/{id}` et `/approbations/workflow/{id}` : seule la route `/approbations` existe. Relances et escalades mènent à une page introuvable, push compris. `notifications/services.py::sweep_approval_reminders`, `::sweep_workflow_step_reminders`.
3. Autres liens sans route : `/chantiers/consultations` (`installations/tasks.py`), `/crm/clients` (`sav/receivers.py`), `/parametres/api` (`publicapi/webhook_health.py`). Aucune route trouvée dans `frontend/src` pour ces chemins.
4. `/crm?client={id}` : la liste clients lit `?id=`, pas `?client=` (`hooks/useDeepLinkId.js`).
5. 33 appels d'envoi sur 123 sans aucun lien (ex. `adminops/views.py::_audit_et_notifier`, `identity/anomaly.py::_notify_directeurs`, `authentication/device.py::_alert_new_device`, `stock/services.py::notify_bcf_en_retard`). Compte fait par lecture automatique.
6. Les éléments calculés de la cloche mènent à une liste générale, pas à la fiche (`NotificationBell.jsx` : équipements, factures, contrats).

Types et canaux
7. 30 types sans émetteur : modules absents ou parqués pour la plupart, mais aussi `portail_devis_pret`, `portail_facture_echue` (`notifications/services.py::EVENT_DEFAULT_OVERRIDES` les prépare, personne ne les envoie), `api_taux_erreur_eleve` (`services.py::notify_integration_health` n'a aucun appelant), `nps_promoteur`, `post_social_rappel`, `consentement_retire_traite`.
8. WhatsApp : colonne, préférences, modèles à approuver, mais rien ne part (`services.py::_dispatch_whatsapp`). SMS déclaré sans envoi.
9. `security_change` apparaît dans les préférences mais ses interrupteurs n'ont aucun effet ; il n'envoie pas de push (`services.py::notify_security_change`, `::merged_preferences`).
10. `digest` (« Récapitulatif ») sert de type fourre-tout pour de vraies alertes (`adminops/tasks.py`, `adminops/views.py`, `reporting/kpi_alertes.py::_notify_kpi_alerte`, `parametres/scheduled.py`, `ventes/coherence/notification.py`). Couper le résumé coupe ces alertes.

Écrans
11. Les comptes portail n'ont pas de cloche : aucune trace de notifications dans `features/portail/PortalLayout.jsx` ni `features/portail/`. Pourtant `services.py::notifier_portail_client` leur en crée (jalon chantier, ticket).
12. Bouton push de la cloche : `NotificationBell.jsx::askPush` n'abonne pas. La cloche ne le propose que si `VITE_VAPID_PUBLIC_KEY` est posée à la construction, alors que le serveur peut créer ses clés seul.
13. La note des préférences dit que l'in-app reste toujours disponible, mais son interrupteur peut être éteint (`NotificationsPreferences.jsx`).
14. `/annonces` : après rechargement, « J'ai lu » réapparaît (`AnnoncesPage.jsx::AnnoncesPage`, état gardé seulement en mémoire). Aucune entrée de menu vers `/annonces` trouvée.
15. Deux écrans de réglages séparés pour les messages de Tâches (préférences générales et réglages Tâches).
16. Pas de liste complète des notifications (pas de route, 20 éléments dans la cloche).
17. La liste serveur montre 90 jours (`views.py::NotificationViewSet`) mais le nettoyage enlève à 60 (`sweeps.py::NOTIFICATION_RETENTION_DAYS`).
18. Admin : le serveur permet de viser une personne ou un rôle (annonce, règle), l'écran non : annonce toujours « tous », pas de date, règle par rôle seulement, pas de modification, pas de rapport de lecture (`NotificationsAdminSection.jsx`). La cible « département » n'atteint personne (`models.py::Annonce`, d'après sa description).
19. `attention_summary` compte toutes les approbations de la société, alors que sa description dit « pour l'utilisateur courant » (`views.py::attention_summary`). Non testé.

Doublons possibles (dédoublonnage entre les deux émetteurs non vérifié)
20. Même type émis par deux balayages : `facture_overdue` (`notifications/sweeps.py`, `ventes/scheduled.py`), `sav_ticket_breaching` (`notifications/sweeps.py`, `sav/tasks.py`), `stock_expiration_soon` (`notifications/sweeps.py`, `stock/tasks.py`).

## Non lu

- `serializers.py`, `calendar_utils.py`, `whatsapp_bsp.py`, `views_whatsapp_bsp.py`, `approval_tokens.py`, `signup_hooks.py`, `dsr_provider.py`, migrations, commandes, tous les `tests_*.py` du serveur.
- `services.py` au-delà de la ligne 1009 : seulement des passages.
- `signals.py` et `sweeps.py` : surtout les appels d'envoi, pas toute la logique de choix des destinataires.
- Règle exacte des destinataires dans les modules émetteurs (colonne « Qui reçoit »).
- Contenu des tests front.
- Aucun écran affiché, aucun push reçu, aucun réglage de production lu. Les numéros 1 à 4 viennent d'une recherche des routes, pas d'un clic.
