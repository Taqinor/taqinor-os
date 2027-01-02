# I1 - Carte serveur du module SAV (`backend/django_core/apps/sav`)

Lecture seule du dépôt. Aucun test lancé : les affirmations viennent de la lecture du code et de recherches texte.

## 1. Modèles (`models.py`)

| Modèle | A quoi il sert | Champs clés | Statuts |
|---|---|---|---|
| `SavSlaSettings` | Réglages SAV d'une société (délais, alertes, automatismes) | `sla_response_days`, `sla_resolution_days`, `sla_par_priorite`, `sla_breach_enabled`, `notifications_client_sav`, `auto_cloture_jours`, `escalade_activee`, `affectation_auto_sav`, `generation_auto_visites` | - |
| `Ticket` | La demande de dépannage ou de visite | `reference`, `client`, `installation`, `equipement`, `technicien_responsable`, `priorite`, `type`, `sla_due_at`, `sla_breach`, `couverture`, `canal_ouverture`, `facture_id_ext`, `annule` | nouveau, planifie, en_cours, resolu, cloture (`OPEN_STATUTS` = les 3 premiers) |
| `TicketActivity`, `TicketActiviteAFaire`, `TicketFollower`, `TicketChecklistItem` | Fil d'historique, choses à faire, suiveurs, points de contrôle du ticket | - | - |
| `Equipement` | Appareil installé chez un client | `produit`, `numero_serie`, `installation`, `client_vente`, `date_pose`, `date_fin_garantie`, `public_token` | en_service, remplace, hors_service |
| `ReleveCompteurEquipement` | Relevé de compteur (heures, kWh, m3) | valeur croissante | - |
| `EquipementDowntime` | Période d'arrêt d'un appareil | `debut`, `fin`, `ticket`, `motif` | - |
| `CompatibilitePiece` | Quelle pièce va sur quel appareil | `produit_equipement`, `piece`, `remplace_par` | - |
| `CategorieEquipement`, `EquipeMaintenance` | Familles d'appareils et équipes | `responsable`, `membres`, `capacite_max_tickets_ouverts` | - |
| `CategorieTicket`, `CauseDefaillance`, `RemedeDefaillance`, `ReponseType` | Listes de choix et réponses toutes faites | - | - |
| `PieceConsommee` | Pièce posée sur un ticket | `ticket` (`related_name='pieces'`), `produit`, `quantite`, `stock_decremente` | - |
| `PieceRetiree` | Pièce démontée | destination, `restockee`, `warranty_claim` | - |
| `PretEquipement` | Appareil prêté au client | `date_retour_prevue`, `stock_sorti`, `alerte_depassement_notifiee` | en_cours, retourne |
| `WarrantyClaim` | Réclamation de garantie chez le fournisseur (RMA) | `rma_ref`, `fournisseur_id_ext`, `resolution`, `cout_recupere` | ouvert, envoye, en_attente, resolu, refuse (aucune machine d'états) |
| `ContratMaintenance`, `PrestationContrat` | Contrat d'entretien et ses prestations | `periodicite`, `visites_incluses_an`, `pieces_couvertes_pct`, `delai_intervention_heures`, `origine_devis_id` | `actif_pour_client` |
| `MaintenanceChecklistTemplate` / `Item` | Modèles de liste de contrôle | - | - |
| `WorksheetMaintenanceModele`, `TicketWorksheet` | Fiche de visite à champs libres | `champs` (JSON), type | complétée ou non |
| `AlarmeOnduleur` | Alarme ou défaut d'onduleur | `code`, `gravite` (info, warning, critique), `ticket` | active, acquittee, resolue, escaladee |
| `KbArticle` | Base de connaissances | `titre`, `corps`, `tags`, `produit`, `actif` | - |
| `Probleme`, `ProblemeIncident` | Cause commune à plusieurs tickets | `cause_racine` | identifie, en_analyse, resolu |
| `TicketSatisfaction` | Note du client (1 à 5) | `note`, `commentaire`, `sous_notes` | - |
| `TicketEmailThread` | Fil des e-mails d'un ticket | `message_id`, `direction` | - |
| `EscaladeSlaNiveau` | Paliers d'alerte après échéance | `ordre`, `seuil_jours_apres_echeance`, `notifier_role` | actif |

Machine d'états (`machine_etats.py::_transitions`) :

- nouveau -> planifie, en_cours
- planifie -> en_cours, nouveau
- en_cours -> resolu, planifie
- resolu -> cloture, en_cours, nouveau, planifie
- cloture -> en_cours, nouveau, planifie
- Réservé au système : nouveau ou planifie -> resolu (intervention terminée).

Toute transition passe par `services.py::appliquer_transition_ticket`. Il refuse la clôture si une intervention est ouverte, si un prêt est en cours, ou si le ticket est facturable sans facture (forçage motivé par un responsable).

## 2. Routes (`urls.py`, `public_urls.py`)

### Tickets (`views.py::TicketViewSet`)

Lecture = `sav_voir`. Ecriture = `sav_gerer` (plus `sav_reassign` pour équipe ou technicien). La liste par défaut montre les tickets ouverts non annulés (`?ouvert=tous` pour tout). La suppression répond 405 (le Directeur peut passer).

| Méthode et chemin (`tickets/...`) | Droit | Effet |
|---|---|---|
| GET, POST, PATCH `tickets/` | `sav_voir` / `sav_gerer` | Lister, créer, modifier |
| POST `{id}/planifier`, `demarrer`, `resoudre`, `cloturer`, `reouvrir` | `sav_gerer` | Changer le statut |
| POST `{id}/replanifier` | `sav_gerer` | Change `date_tournee` seulement |
| POST `actions-groupees` | `sav_gerer` (+ `sav_reassign`) | Statut, technicien, priorité ou annulation en lot |
| GET `{id}/historique`, `similaires`, `emails`, `rapport-pdf`, `fiche-pdf`, `lien-client`, `triage-ia` | `sav_voir` | Lire |
| GET `{id}/pieces-compatibles`, `pieces-unifiees` | `sav_gerer` | Aide au choix de pièce |
| GET, POST `{id}/pieces`, DELETE `pieces/{id}` | `sav_gerer` (+ `stock_mouvement` si le stock bouge) | Pièces consommées |
| GET, POST `{id}/pieces-retirees`, `prets-equipement` (+ `retourner`) | `sav_gerer` | Démontage et prêts |
| GET, POST `{id}/activites` (+ `{activite_id}/cocher`), POST `{id}/noter` | `sav_gerer` | Choses à faire et notes |
| POST `{id}/annuler`, `reactiver` | `sav_gerer` | Annuler ou réactiver le ticket |
| GET, POST, PATCH `{id}/checklist`, `worksheet` | `sav_gerer` | Contrôles et fiche de visite |
| POST `{id}/suivre`, `ne-plus-suivre` | `sav_voir` | Abonnement |
| POST `{id}/premier-reponse`, `log-appel`, `reaffecter-equipe` | `sav_gerer` (dernière : + `sav_reassign`) | Suivi |
| POST `{id}/repondre-email` | `sav_repondre_client_externe` | E-mail au client |
| POST `{id}/attente-client`, `reprendre`, `fusionner` | `sav_gerer` | Pause SLA, doublons |
| POST `{id}/creer-devis`, `facturer`, `generer-facture` | `sav_gerer` + `ventes_creer` | Vers le devis ou la facture |
| POST `{id}/planifier-intervention`, `creer-lead` | `sav_gerer` | Vers le chantier ou le CRM |
| GET `file-action/`, `file-attente/` | `IsResponsableOrAdmin` | Files de travail |

### Assistant (`views_assistant.py`)

| Chemin | Droit | Effet |
|---|---|---|
| GET `assistant/parc/`, `assistant/tickets/`, `assistant/tickets/{pk}/fiche` | `sav_voir` | Lire le parc et les tickets |
| POST `assistant/tickets/{pk}/transition`, `resoudre` | `sav_gerer` (+ `_garde_de_la_transition`) | Changer le statut |

### Equipements (`views.py::EquipementViewSet`)

Lecture `equipement_voir`, écriture `equipement_gerer`, suppression `IsAdminRole`.

| Chemin (`equipements/...`) | Droit | Effet |
|---|---|---|
| POST `{id}/mettre-au-rebut`, `reactiver-rebut` | `IsResponsableOrAdmin` | Fin de vie |
| `partage-qr`, `etiquettes` | écriture / lecture | QR et étiquettes |
| GET `registre-garanties`, `{id}/fiabilite`, `estimations-maintenance`, `disponibilite` | lecture | Rapports (coûts seulement avec `prix_achat_voir`) |
| GET, POST `{id}/downtime` (+ `cloturer`), `releves-compteur` | `IsAdminRole` | Arrêts et relevés |

### Contrats, garanties, connaissances, problèmes, alarmes, réglages

| Chemin | Droit | Effet |
|---|---|---|
| `contrats-maintenance/` (`maintenance.py::ContratMaintenanceViewSet`) | lecture `LectureDuModule`, écriture `IsResponsableOrAdmin` | Contrats |
| POST `contrats-maintenance/generer-dus`, `planifier-tournee` ; GET `tournee` | selon l'action | Visites dues et tournée |
| GET `contrats-maintenance/{id}/rapport-pdf`, `rentabilite` | `IsResponsableOrAdmin` | PDF et rentabilité |
| `warranty-claims/` | lecture module, écriture `IsResponsableOrAdmin` | Réclamations fournisseur |
| `kb-articles/`, `causes-defaillance/`, `remedes-defaillance/`, `reponses-type/`, `categories-ticket/`, `equipes-maintenance/`, `worksheet-modeles/`, `checklist-templates/`, `compatibilites-piece/` | idem | Listes et connaissances |
| `categories-equipement/` | écriture aussi `equipement_gerer` | Familles |
| `problemes/` (+ `lier-ticket`, `delier-ticket`, `tickets`, `regroupements-suggeres`, `creer-depuis-regroupement`) | `sav_voir` / `sav_probleme_gerer` | Problèmes récurrents |
| `alarmes-onduleur/` (+ POST `acquitter`, `escalader`) | lecture module, écriture `IsResponsableOrAdmin` | Alarmes, ouverture d'un ticket |
| `sla-settings/` | écriture `IsResponsableOrAdmin` + `parametres_modifier` | Réglages |
| `insights/sav-parts-forecast`, `sav-pannes`, `sav-fiabilite` | `LectureDuModule` | Analyses |
| `insights/sav-resume-equipe`, `sav-fcr`, `sav-performance-agent` | `IsResponsableOrAdmin` (xlsx : `sav_export`) | Pilotage |
| POST `webhooks/whatsapp-inbound/` | public, signé (404 sans clé) | Message WhatsApp -> ticket |
| POST `portail/tickets/` | public | Retiré : répond toujours 410 |

### Pages publiques (`public_urls.py`, montées sur `/api/django/public/sav/`)

Toutes `AllowAny`, limitées à 30 requêtes par minute et par adresse (`SavPublicThrottle`).

| Chemin | Effet |
|---|---|
| GET `ticket/<token>/` | Suivi : référence, statut, date, annulation, fusion |
| POST `ticket/<token>/satisfaction/` | Note du client |
| POST `equipement/<token>/signaler/` | Signaler une panne depuis le QR (`public_views.py::equipement_public_signaler`) : piège à robots, plafond 24 h, photo, anti double envoi |

## 3. Tâches planifiées et réactions

| Tâche (`tasks.py`, planning `erp_agentique/celery.py`) | Quand | Quoi |
|---|---|---|
| `generer_visites_dues_quotidien` | 07h45 | Crée les visites dues si `generation_auto_visites` |
| `scan_sla_pre_alerts_and_escalations_quotidien` | toutes les 15 min (le nom dit « quotidien ») | Pré-alerte avant échéance, puis paliers d'escalade |
| `scan_sla_breaches_quart_heure` | min 7, 22, 37, 52 | Marque `sla_breach`, notifie si `sla_breach_enabled` |
| `scan_auto_cloture_quotidien` | 06h50 | Clôture les tickets résolus sans activité depuis `auto_cloture_jours` |

Un verrou de cache empêche deux balayages en même temps (`tasks.py::_verrou_scan`).

| Réaction (`receivers.py`) | Effet |
|---|---|
| Ticket créé (`post_save`) | Historique et détection de récidive |
| `intervention_completed` | Ticket -> resolu, canal sur_site, note |
| `devis_accepted` | Crée le contrat d'entretien si le module est actif |
| `devis_acceptation_annulee` / `chantier_annule` | Désactive le contrat |
| `facture_annulee` | Vide `facture_id_ext` |
| `chantier_receptionne` | Tâche « Proposer le contrat d'entretien » à J+14 et notification |

## 4. Messages au client

- Réglage `notifications_client_sav`, éteint par défaut (`notifications_client.py::notify_ticket_transition`). Rien si le client s'est opposé.
- Statuts avec message (`STATUT_TO_CLE`) : nouveau -> `ticket_recu`, planifie -> `ticket_planifie`, resolu -> `ticket_resolu`. Rien pour en_cours et cloture.
- Seul déclencheur : un changement de statut (`services.py::appliquer_transition_ticket`).
- WhatsApp : brouillon à envoyer à la main (`remettre_brouillon_whatsapp` crée une tâche). E-mail : envoyé seulement si la messagerie est configurée. Cloche du portail client.
- Réponse manuelle par e-mail : `views.py::TicketViewSet.repondre_email`.
- Le lien donné au client est la page publique de suivi `/suivi/<token>`.

## 5. PDF (`pdf.py`)

| Fonction | Gabarit | Contenu |
|---|---|---|
| `rapport_intervention_pdf` | `sav_intervention.html` | Rapport d'intervention (interventions, pièces sans prix d'achat, signature) |
| `fiche_synthese_ticket_pdf` | `sav_fiche_ticket.html` | Fiche de synthèse du ticket (historique, signature) |
| `rapport_maintenance_pdf` | `maintenance.html` | Rapport court de visite d'un contrat |

## 6. SLA : calcul et escalade

- Réglage : `SavSlaSettings.days_for(priorite)` ; le contrat peut imposer son délai.
- Échéance de résolution : `services.py::compute_sla_echeance` (jours calendaires, jours ouvrés si `sla_jours_ouvres`, heures ouvrées si `sla_heures_ouvrees_actif` et clé `resolution_heures` ; calcul en heures dans `selectors.py::echeance_sla_heures_ouvrees`).
- Première réponse : `services.py::compute_sla_reponse_due_at`, posée par `poser_premiere_reponse`.
- Pose à la création : `views.py::TicketViewSet.perform_create` et `services.py::poser_sla_due_at` (producteurs automatiques).
- Pause « attente client » : `models.py::Ticket.mettre_en_attente_client`, `reprendre_apres_attente`, `sla_due_at_effectif`.
- Retard : `selectors.py::ticket_en_retard_sla` ; respect : `sla_respecte`, `premiere_reponse_respectee`.
- Réouverture : le délai repart de la date de réouverture (`appliquer_transition_ticket`).
- Alerte : `tasks.py::scan_sla_breaches`, `scan_sla_pre_alerts_and_escalations`, `_paliers_escalade_par_company`, `_notifier_paliers`.
- `sla_breach_enabled` gouverne seulement les notifications ; l'échéance est toujours calculée.

## 7. Tests

157 fichiers `tests*.py` dans `apps/sav`. Rattachement par nom et recherche texte ; aucun test lancé, couverture non mesurée.

| Geste | Fichiers |
|---|---|
| Créer un ticket | `tests_asav23_creation_unique`, `tests_asav24_signalement_idempotent`, `tests_aud519`, `tests_ag8` |
| Changer de statut | `tests_asav12_transition_unique`, `tests_asav75_garde_statut`, `tests_asav43_statuts_suivants`, `tests_ydocf1` |
| Clôturer | `tests_yserv2`, `tests_xsav16`, `tests_reouvrir_ticket`, `tests_asav33_balayages` |
| Pièce consommée | `tests_pieces`, `tests_asav8_retrait_borne` |
| Garantie fournisseur | `tests_asav37_dates_rma`, `tests_asav9_remplacement`, `tests_fg81_fg90` |
| Contrat | `tests_maintenance`, `tests_asav26_contrat_valide`, `tests_asav5_quotas_contrat`, `tests_asav6_contrat_chantier_devis` |
| Page publique | `tests_fg86`, `tests_asav28_photo_publique`, `tests_asav30_suivi_annule` |
| SLA | `tests_asav15_sla_edition`, `tests_asav16_cycle_sla`, `tests_asav17_retard_sla_unique` |

## 8. Vu en passant

1. Liens de notification morts (à confirmer à l'écran). `services.py::appliquer_transition_ticket`, `tasks.py::scan_sla_breaches` et `views.py::TicketViewSet` envoient `/sav/tickets/{pk}`. Aucune route de ce chemin n'a été trouvée dans `frontend/src/features/sav/module.config.jsx` ni `router/index.jsx` (seul `/sav` existe).
2. « Ticket reçu » part au mauvais moment. `notifications_client.py::STATUT_TO_CLE` lie `ticket_recu` au statut nouveau, mais le seul appel est dans `appliquer_transition_ticket`. A la création rien ne part ; à la réouverture vers nouveau le client reçoit « reçu ».
3. Auto-clôture : `tasks.py::scan_auto_cloture_tickets_resolus` annonce une notification client, mais `cloture` n'a pas de clé. Rien ne part jamais.
4. Prêts en retard jamais signalés. `services.py::prets_en_retard` n'est appelé que par `tests_xsav27`, et `PretEquipement.alerte_depassement_notifiee` n'est écrit nulle part.
5. Paliers d'escalade inconfigurables. `models.py::EscaladeSlaNiveau` est lu par `tasks.py`, mais je n'ai trouvé ni route, ni serializer, ni écriture.
6. Alarme « resolue » inatteignable par l'API. `serializers.py::AlarmeOnduleurSerializer` met `statut` en lecture seule, et les seules actions sont `acquitter` et `escalader`.
7. Canal d'ouverture faux pour le QR. `public_views.py::equipement_public_signaler` ne pose pas `canal_ouverture` : le ticket reste « manuel ».
8. Canal « portail » jamais écrit : dans le code hors tests, seuls e-mail et WhatsApp posent `canal_ouverture` (`services.py`).
9. Affectation automatique partielle. `affectation_auto_sav` n'est lue que dans la création manuelle (`views.py::TicketViewSet.perform_create`). Les tickets QR, e-mail, WhatsApp ou venus d'autres modules (`services.py::create_corrective_ticket`) ne sont pas affectés par ce réglage.
10. Ticket créé par QR : aucune notification à l'équipe trouvée dans `public_views.py` ni `receivers.py` (à vérifier : autres abonnés à `post_save`).
11. `models.py::Ticket.reclamation_id_ext` n'est plus jamais écrit (champ mort, lecture seule dans `serializers.py::TicketSerializer`).
12. Documentation contradictoire. Le texte de `machine_etats.py` dit que cloture n'a pas de sortie ; `_transitions` lui en donne trois.
13. Relevés de compteur et arrêts réservés à `IsAdminRole` (`views.py::EquipementViewSet.get_permissions`) : le technicien sur place ne peut pas les saisir. A confirmer avec le métier.
14. Réclamation fournisseur sans machine d'états (`serializers.py::WarrantyClaimSerializer`) : on peut passer d'un statut à n'importe quel autre (à vérifier : garde ailleurs).
15. Deux routes pour facturer, `generer-facture` et `facturer` (`views.py::TicketViewSet._facturer_ticket`) : doublon d'API.
