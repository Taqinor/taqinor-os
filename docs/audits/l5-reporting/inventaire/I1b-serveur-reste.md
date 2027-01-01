# I1b — Inventaire serveur de `reporting` hors chiffres de vente

Lu dans le code (HEAD 6376250d), sans exécuter de test ni modifier de code. Les ancres sont `fichier::symbole`, relatives à `backend/django_core/apps/reporting/` sauf mention contraire. Préfixe des routes : `/api/django/reporting/` (`urls.py`).

Abréviations des droits : RespAdmin = `IsResponsableOrAdmin` ; Export = `DroitDeLaGrille('reporting_export')` sur l'export ; Source(m) = `gardes_lecture.py::lecture_source(m)` (il faut au moins un droit de lecture du module m).

## 0. Constats à vérifier en priorité (observés dans le code, non reproduits à l'écran)

| # | Constat | Ancre |
|---|---|---|
| C1 | Un classeur visible (partagé société, sans propriétaire ou partagé en « lecture ») peut être modifié ou supprimé par tout compte interne : `perform_update` enregistre sans contrôle, `perform_destroy` n'est pas redéfini, le `niveau` n'est lu nulle part dans la vue. | `classeur.py::ClasseurViewSet` |
| C2 | La cloche sert à tout rôle interne les garanties qui expirent, les contrats à renouveler et les visites dues (noms d'équipements et de clients), sans droit de module ni portée de rôle pour ces trois listes. | `search.py::notifications` |
| C3 | Le calendrier sert à tout rôle les visites de maintenance de toute la société (noms de clients) sans droit SAV ; le flux ICS aussi. | `calendar.py::calendar_events` |
| C4 | `sav_tickets_pivot`, `sav_tickets_cout_moyen` et `sav_taux_attache` n'exigent pas Source('sav'), alors que `sav_sla_insight` l'exige. `integrite_insight` n'exige aucune garde de source (liste des identifiants de devis, factures, chantiers, tickets). | `sav_pivot.py`, `integrity_views.py::integrite_insight` |
| C5 | Aucun moyen trouvé de créer un `RapportAbonnement` : ni serializer, ni viewset, ni écran (recherche texte ; l'app n'a pas d'`admin.py`). La tâche horaire tourne sur une table que seuls les tests remplissent. | `rapport_abonnements.py::envoyer_rapports_planifies` |
| C6 | Le partage fin d'un classeur (`ClasseurPartageInterne`) n'est créé que par les tests : aucune route de partage trouvée. Si une ligne visait un utilisateur avec `role` vide, le filtre `Q(role=role)` la montrerait aussi aux comptes sans `role_legacy`. | `classeur.py::ClasseurViewSet.get_queryset`, `models.py::ClasseurPartageInterne` |

## 1. Modèles (`models.py`)

Tous ont un FK `company`.

| Modèle | Rôle | Champs clés | FK `company` |
|---|---|---|---|
| `SavedReport` | Rapport ou tableau de bord enregistré, avec envoi programmé | owner, name, definition, target_kind (sales, stock, service, dashboard, query), cible_id, schedule (none, daily, weekly, monthly), heure_envoi, jour_du_mois (1-28), canal (email, whatsapp), recipients, destinataires_whatsapp, last_sent_at, pinned, partage_revoque_le | oui (nullable) |
| `AccesRapportPartage` | Trace des ouvertures d'un lien public | saved_report, ip, consulte_le | oui (TenantModel) |
| `EnvoiRapport` | Journal des envois | canal, destinataires, statut (envoye, echec, non_configure, sans_destinataire), erreur, envoye_le | oui |
| `DashboardConfig` | Cartes affichées sur le tableau de bord | user (nullable), menu_tier, cards | oui |
| `KpiAlerte` | Alerte sur un indicateur | source (catalogue, metrique), kpi, metric_definition, mode_detection (seuil, variation, anomalie), operateur, seuil, destinataire_role, destinataires_utilisateurs, actif, deja_notifie, derniere_valeur, derniere_evaluation_le | oui |
| `Classeur` | Petit tableur | proprietaire, titre, cellules, liens (plage → saved_query_id), partage | oui |
| `ClasseurPartageInterne` | Partage fin d'un classeur | classeur, utilisateur, role, niveau (lecture, edition) | oui |
| `ApprobationSlaConfig` | Délai cible des approbations | sla_jours (défaut 3 jours ouvrés), une ligne par société | oui |
| `WebVitalMetric` | Mesures de vitesse des écrans | utilisateur, route, metric (LCP, INP, CLS, TTFB), value, rating | oui |
| `ProblemeClient` | Erreur vécue par un utilisateur | genre (reseau, serveur, script, ecran), methode, route, ecran, statut_reponse, code, message, navigateur, request_id | oui |
| `RapportDefinition` | Rapport du constructeur | owner, titre, dataset, spec, pivot_spec, partage (prive, societe) | oui |
| `RapportAbonnement` | Envoi programmé d'un rapport du constructeur | rapport_def, cron (5 champs), destinataires {users, emails}, format (csv, xlsx), actif, derniere_execution_le, dernier_statut, dernier_detail | oui |
| `JetonCalendrier` | Version du lien d'agenda ICS | user, version | oui (nullable) |

Les champs d'un `DashboardConfig` : kpis, ca_mensuel, top_produits, statuts_factures, conversion, stock_alerte, creances, pipeline, commercial, integrite, kpi_federes, sante_donnees. Défaut du palier « normal » : kpis, ca_mensuel, conversion, pipeline.

## 2. Routes

Les routes des fichiers confiés à l'autre lane (dashboard, pipeline, pipeline/velocity, probabilites-etape, reports/{sales,stock,service,kpi-federes}, insights/{recurring-revenue,audit-log,job-costing,analytics,commissions,sales-leaderboard,cf-group-by,cohorts,profitability}, balance-agee/export, commercial/*, p2p/kpi, assistant/ca) ne sont pas analysées ici.

| Chemin | Vue | Droit | Sert ou fait | Export | Tests |
|---|---|---|---|---|---|
| saved-reports/ (+ `couper-partage`) | `saved_reports_api.py::SavedReportViewSet` | RespAdmin ; couper le partage : + `reporting_export` | CRUD des rapports enregistrés et de leur envoi. Société et propriétaire posés côté serveur. Cible et droit de lecture du contenu vérifiés. | non (voir envois) | tests_saved_reports, tests_aud803_partage_revocation, tests_ntdata37, tests_ntdata38, tests_asec11, tests_aana_rapport_sans_societe |
| envois-rapports/ | `saved_reports_api.py::EnvoiRapportViewSet` | RespAdmin, lecture seule | Journal des envois, filtres saved_report et statut | non | tests_ntdata40_envois |
| dashboard-config/ (+ `effective/`) | `dashboard_config_api.py::DashboardConfigViewSet` | RespAdmin ; `effective` : connecté | Cartes du tableau de bord. Priorité : utilisateur, puis palier, puis défaut du code | non | tests_dashboard_config, tests_aana_fk_societe |
| kpi-alertes/ | `kpi_alertes.py::KpiAlerteViewSet` | RespAdmin | CRUD des alertes ; la valeur du stock est masquée sans le droit de la lire | non | tests_kpi_alertes, tests_ntdata13, tests_ntdata41, tests_ntobs31, tests_nti18n52 |
| classeurs/ (+ `rafraichir`, `evaluer`) | `classeur.py::ClasseurViewSet` | tout rôle interne (C1) | CRUD, recalcul, formules (`SOMME` ou `core.formula`) ; les plages liées rejouent une requête avec les droits du lecteur | non | tests_classeur |
| rapport-definitions/ (+ `executer`, `export`) | `rapport_builder.py::RapportDefinitionViewSet` | `ScopedPermission` ; export : + Export et droit du dataset | Constructeur de rapport (dataset, filtres, tableau croisé), privé ou société ; créations et suppressions journalisées | csv, xlsx | tests_ntext10, tests_ntext11, tests_aana_colonnes_achat |
| demo-resume/ | `demo_views.py::demo_resume_view` | interne ; société démo sinon 404 | 3 chiffres du mois | non | non établi |
| kpi-onboarding-interne/ | `demo_views.py::kpi_onboarding_interne` | super-utilisateur | Adoption de la prise en main, toutes sociétés hors démo | non | tests_views |
| search/ | `search.py::global_search` | tout rôle, filtré groupe par groupe | Recherche globale (2 caractères minimum, 6 par groupe) | non | tests_search, tests_search_arc29, tests_search_portee, tests_ntext35, tests_acal_recherche_* |
| search/suggest/ | `search.py` | tout rôle | Noms proches (similarité > 0,3), 10 maximum | non | tests_search |
| notifications/ | `search.py::notifications` | tout rôle (C2) | Cloche : activités en retard, garanties ≤ 90 jours, factures impayées (droit ventes), contrats et visites ; 20 par liste | non | non établi |
| calendar/ | `calendar.py::calendar_events` | tout rôle | Poses, mises en service, interventions, visites, activités ; défaut −31 / +92 jours | non | tests_calendar, tests_asec11 |
| calendar/reschedule/ | `calendar.py::calendar_reschedule` | `PeutReplanifierCalendrier` | Déplace un événement ; portée du technicien respectée | non | tests_calendar, tests_asec11 |
| calendar.ics, calendar/subscription/ | `calendar.py` | public à jeton signé et versionné (180 jours par défaut, 30/min) ; abonnement : tout rôle | Agenda externe (−31 / +366 jours) | ics | tests_calendar_ics, tests_asec45 |
| rapports-partages/<token>/ | `diffusion_views.py::rapport_partage_public` | public à jeton signé (7 jours, 20/min, révocable) | Rapport partagé ; chaque accès tracé | pdf ou xlsx selon le genre | tests_aud803, tests_ntdata37, tests_ntdata39 |
| geo/ | `geo.py::geo_points` | tout rôle ; chaque couche filtrée (CRM + données personnelles, chantiers, visites) | Carte : prospects, chantiers, installés, visites | non | tests_geo |
| approbations-en-attente/ (+ `decider`, `decider-en-masse`) | `approbations.py` | tout rôle ; source installations : responsable | Boîte unique d'approbations (automation, GED, demandes d'achat, workflow), via selectors et services | non | tests_approbations, tests_wfl16 |
| approbations-en-attente/decider-push/ | `approbations.py` | public à jeton signé, 60/h par IP | Décision depuis la notification | non | tests_ntmob7_decider_push |
| archive/client/<pk>/ | `archive.py::archive_client` | RespAdmin + Source('ventes') ; xlsx : Export | Liste des documents d'un client (portée du rôle) | xlsx | tests_archive |
| archive/chantier/<pk>/ | `archive.py::archive_chantier` | RespAdmin + Source('installations') ; xlsx : Export | Idem par chantier | xlsx | tests_archive |
| insights/sav-sla/ | `sav_sla.py::sav_sla_insight` | RespAdmin + Source('sav') ; xlsx : Export | Délais SAV | xlsx | tests_sav_sla, tests_asav18 |
| insights/sav-tickets-pivot/ | `sav_pivot.py::sav_tickets_pivot` | RespAdmin ; xlsx : Export (C4) | Tableau croisé des tickets | xlsx | tests_sav_pivot |
| insights/sav-tickets-cout-moyen/ | `sav_pivot.py::sav_tickets_cout_moyen` | RespAdmin + droit de voir les prix d'achat | Coût moyen par technicien | non | tests_sav_pivot |
| insights/sav-taux-attache/ | `sav_pivot.py::sav_taux_attache` | RespAdmin | Taux de contrats de maintenance à la réception | non | tests_sav_pivot |
| insights/integrite/ | `integrity_views.py::integrite_insight` | RespAdmin | Anomalies de cohérence entre modules | non | tests_integrity, tests_aprf13 |
| reports/field/ | `reports_field.py::field_service_report` | RespAdmin + Source('installations') ; xlsx : Export | Rapport terrain | xlsx | tests_reports_field, tests_aana_sav_annules |
| reports/chantier/ | `reports_chantier.py::pilotage_chantiers_report` | RespAdmin + Source('installations') | Pilotage des chantiers | non | tests_reports_chantier |
| insights/technicien-scorecard/ | `technicien_scorecard.py::technicien_scorecard` | RespAdmin + `IsAdminOrResponsableTier` + Source('installations') ; xlsx : Export | Fiche d'un technicien comparée à l'équipe | xlsx | tests_technicien_scorecard |
| vitals/ | `vitals.py::collect_vital` | connecté | Collecte de mesures | non | tests_vitals |
| vitals/p75/ | `vitals.py::vitals_p75` | connecté (tout rôle) | 75e centile par écran | non | tests_vitals |
| problemes-client/ | `journal_problemes.py::signaler_probleme` | connecté, limité en débit | Enregistre une erreur vécue | non | tests_vitals |
| problemes/resume/ | `journal_problemes.py::resume_problemes_service` | jeton de service `PROBLEMES_RESUME_TOKEN` (fermé si vide), toutes sociétés | Résumé des problèmes, 1 à 90 jours | non | tests_vitals |
| assistant/diagnostic/ | `assistant_diagnostic.py::DiagnosticAssistantView` | administrateur ; faits plateforme : super-utilisateur | Problèmes de sa société, santé, assistant ; 1 à 7 jours | non | non établi |

Les fichiers de tests sont repérés par recherche de texte, non exécutés.

## 3. Chiffres servis

### 3.1 SAV (`sav_sla.py::sav_sla_insight`)
Source : import direct de `apps.sav.models.Ticket` (société, `annule=False`) + selectors SAV. Filtres : `date_creation` (from, to), technicien, priorité. Un super-utilisateur sans société n'a pas de filtre société.

| Clé | Définition |
|---|---|
| total_tickets | Tickets non annulés de la période |
| par_priorite | total, % première réponse à temps, % résolution à temps, sur les seuls tickets mesurables (`premiere_reponse_respectee`, `sla_respecte` avec pauses) |
| par_technicien | total, mêmes %, reouvertures = somme de `reopen_count` |
| delai_moyen_premiere_reponse_jours, delai_moyen_resolution_jours | Moyenne en jours calendaires (minimum 0, 1 décimale) |
| backlog_vieilli | Tickets ouverts (`Ticket.OPEN_STATUTS`) par âge 0-2, 3-7, plus de 7 jours, avec leurs identifiants |
| preventif_vs_correctif | pct_preventif = préventif / (préventif + correctif) |
| visites préventives à temps | `date_resolution` ≤ `date_tournee` |
| reouverture | Total et taux pour 100 tickets |

L'export xlsx ne contient que le tableau par priorité.

### 3.2 SAV, autres (`sav_pivot.py`)

| Chiffre | Définition | Source |
|---|---|---|
| Tableau croisé | Compte par défaut technicien × statut, dimensions de `PIVOT_CHAMPS` | dataset `core.data_explorer` « sav_tickets » |
| Coût moyen | Moyenne de `Ticket.cout` et nombre, par technicien | import direct SAV |
| taux_pct d'attache | avec_contrat / total ; total = chantiers réceptionnés dans la période ; avec_contrat = le client a un contrat actif dont `date_debut` tombe entre la réception et réception + 90 jours ; 0,0 si total nul. Les chantiers encore dans leurs 90 jours comptent au dénominateur | `apps.sav.selectors.taux_attache` |

### 3.3 Terrain (`reports_field.py::field_service_report`)
Source : import direct `Intervention`, `Ticket` ; selectors installations pour la portée et la ponctualité. Périodes : `date_prevue` (interventions), `date_creation` (tickets).

| Clé | Définition |
|---|---|
| total_interventions, par_type, par_statut | Interventions `annulee=False`, portée du rôle |
| total_tickets | Tickets `annule=False`, sans portée de rôle |
| first_time_fix | Tickets résolus (`date_resolution`) avec exactement 1 intervention liée ; le compte inclut les interventions annulées |
| mttr_jours_moyen | Jours moyens jusqu'à la résolution |
| ponctualite | Arrivées dans la fenêtre / arrivées avec fenêtre (2 décimales, `None` si aucune). Le selector ne filtre ni annulation, ni rôle, ni équipe |
| recidive | Tickets `est_recidive` / total |
| temps_trajet_vs_site | Moyennes de `trajet_aller_min` et `duree_sur_site_min` |
| par_technicien | Ventilation par technicien |

### 3.4 Fiche technicien (`technicien_scorecard.py::technicien_scorecard`)
- interventions_total : technicien, non annulées, `date_prevue` dans la période.
- interventions_terminees : statuts TERMINEE ou VALIDEE.
- duree_reelle_moyenne_jours : `labour_days_for_intervention`.
- nb_recidives, taux_recidive_pct : récidives / tickets non annulés du technicien.
- ponctualite_pct : selector installations.
- utilisation_pct : `charge_pct` du plan de charge, seulement si from et to sont fournis.
- moyenne_equipe : moyenne simple des techniciens ayant au moins une intervention non annulée dans la période.

### 3.5 Chantiers (`reports_chantier.py::pilotage_chantiers_report`)
Source : import direct `Installation`, `InstallationActivity`, `Intervention` ; portée du rôle (`services.py::borner_portee`).
- cycle_time : jours médians et moyens par étape signé → planifié → en cours → installé → réceptionné (première entrée de chaque statut dans l'historique, deltas > 0), par type et par équipe. Période : `date_creation` du chantier.
- taux_reprise_post_mes : chantiers non annulés mis en service depuis au moins `fenetre_jours` (30) ayant un dépannage réalisé entre 0 et `fenetre_jours` jours après.
- chantiers_en_retard : total et liste (référence, client, date de pose prévue, jours de retard), via `apps.installations.selectors_lot.chantiers_en_retard_qs`.

### 3.6 Alertes KPI (`kpi_alertes.py`)

| Clé | Définition | Source |
|---|---|---|
| encours_echu_total | Ligne « Total » de la balance âgée, tranches 31-60 + 61-90 + plus de 90 jours (donc plus de 30 jours), vue par un compte représentant (premier administrateur, sinon premier responsable, sinon aucune valeur) | `balance_export.py::balance_agee_rows` |
| valeur_stock_totale | Somme de `prix_vente` × `quantite_stock`, produits non archivés (au prix de VENTE) | import direct `apps.stock.models` |
| couverture_i18n_pct | Dernier instantané de couverture | `i18n_kpi.py::couverture_i18n_pct` |
| documents_non_fr_pct | Toujours `None` : une alerte sur cette clé ne se déclenche jamais | `i18n_kpi.py::documents_non_fr_pct` |
| uptime_moyen_12_mois | Moyenne de `SlaSnapshot.uptime_pct` depuis le 1er du mois d'il y a 12 mois | `core.sla` |
| jours_depuis_dernier_drill_reussi | Jours depuis le dernier test de restauration terminé ; sinon depuis la plus ancienne sauvegarde système ; sinon aucune valeur | modèle `BackupRun` |
| quota_le_plus_charge_pct | Maximum de utilisé / limite | `core.usage_limits.usage_summary` |
| source « metrique » | Valeur, variation entre les deux dernières périodes complètes, ou anomalie (score z) | services et selectors de la couche sémantique |

Évaluation chaque jour à 06 h 30, sociétés actives. Une seule notification par franchissement, réarmée au retour sous le seuil. Destinataires : utilisateurs choisis + comptes du rôle ; la valeur du stock est retirée pour ceux qui n'y ont pas droit.

### 3.7 Approbations (`approbations.py`)
- anciennete_jours : jours ouvrés depuis `cree_le`.
- en_retard : ancienneté ≥ `sla_jours` (3 par défaut).
- score_ia : 5 si en retard + 3 (escalade) ou 1,5 (relance) + min(ancienneté, 30)/30 + min(montant, 1 M)/1 M. Calcul fixe, aucun modèle d'IA.
- montant : `DemandeAchat.montant_estime`, masqué sans le droit aux prix d'achat.
- total : nombre d'éléments.
- La liste montre à tout rôle les éléments en attente de toute la société (dont les noms de documents GED).

### 3.8 Intégrité (`integrity.py`)
`total_anomalies` = somme des identifiants des familles (un élément peut compter deux fois). Une famille en erreur renvoie une liste vide, sans signal.
Familles : devis acceptés sans chantier (selector ventes) ; chantiers réceptionnés ou clôturés sans équipement au parc ; réservations non libérées sur chantier clos ou annulé ; interventions non terminées sur chantier clos ou annulé ; tickets clôturés avec intervention ouverte ; contrats de maintenance actifs à renouvellement dépassé ; factures « payées » avec solde non nul (selector facturation + import direct `Facture`).

### 3.9 Autres chiffres
- Démo (`demo_resume.py`), mois en cours : devis envoyés (selector ventes), chantiers réceptionnés (selector installations), CA facturé HT (`metriques_ca.py::ca_ht`, statuts émise, en retard, payée). Cache 26 h.
- Adoption (`onboarding_kpi.py`) : jours médians entre création de société et fin de la liste de démarrage (seules les sociétés l'ayant finie) ; par visite guidée : éligibles, vus ou fermés, terminés, fermés, taux de complétion.
- Calepinage (`calepinage_kpis.py::indicateurs_calepinage`), servi en tuiles par `reports/kpi-federes/` : nombre de calepinages, kWc conçus (somme des seuls calculés), devenus devis signés, délai médian conception → devis (jours). Tout l'historique, sans période. Source : selectors calepinage.
- Performance (`vitals.py::vitals_p75`) : valeur triée à l'indice arrondi 0,75 × (n − 1), avec le compte, sur les lignes conservées (30 jours par défaut).
- Problèmes (`journal_problemes.py::resume_json`) : par signature, occurrences, personnes, premier et dernier, classe (déploiement, connectivité, maintenance, réel), tendance contre la semaine précédente ; échecs d'envois, sauvegardes, tâches et déploiements (100 maximum). Conservation 90 jours.
- Carte (`geo.py::geo_points`) : points et compte par type.

## 4. Exports et envois

| Quoi | Formats | Déclenchement | Canal | Droit | Limites |
|---|---|---|---|---|---|
| Rapport du constructeur, à la demande | csv (UTF-8 avec BOM, formules neutralisées), xlsx (503 si indisponible) | bouton | téléchargement | Export + droit du dataset ; colonnes d'achat et de marge retirées | 1000 lignes par défaut, 5000 maximum (`core/data_explorer.py::run_query`) |
| `SavedReport` genre dashboard | pdf | quotidien, hebdomadaire (lundi), mensuel (jour 1-28), à l'heure choisie entre 6 et 23 h | email, ou lien WhatsApp | RespAdmin | champs sensibles retirés ; propriétaire inactif = suspendu |
| `SavedReport` genre query | xlsx | idem | idem | droit d'export du dataset | 5000 lignes au plus |
| `SavedReport` genres sales, stock, service | contenu de `render_sales` (prospects par étape hors perdu), `render_stock` (nom, référence, quantité, sans prix), `render_service` (tickets par statut, aucun filtre sur les annulés observé) | idem | idem | droit de lecture du module (ventes, SAV) ou d'export (stock) | une ligne de journal par jour |
| Lien public d'un rapport | selon le genre | partage | URL à jeton, 7 jours | révocable | 20 requêtes/min |
| `RapportAbonnement` | csv ou xlsx | cron, à l'heure près (minutes ignorées), heure de Casablanca | email seul | droits du propriétaire | voir C5 : non alimentable |
| Alertes KPI | notification | 06 h 30 | `notifications` (type DIGEST) | destinataires | une par franchissement |
| Intégrité | notification | lundi 03 h 00 (`tasks.py`) | notification aux administrateurs et responsables | — | — |
| Archive client ou chantier | xlsx (Type, Référence, Date) | bouton | téléchargement | Export | pas de PDF |
| SAV délais, SAV croisé, terrain, fiche technicien | xlsx | bouton | téléchargement | Export | SAV délais : tableau par priorité seulement |
| Agenda | ics | abonnement | URL à jeton | tout rôle | −31 / +366 jours |

Sans export : pilotage des chantiers, coût moyen SAV, taux d'attache, intégrité, carte, approbations, classeurs.

Envoi : sans email configuré, l'envoi est journalisé « non_configure ». WhatsApp automatique seulement si `WHATSAPP_BSP_ENABLED` et identifiants présents (éteint par défaut, `diffusion_views.py`). `report_pdf.py::render_report_pdf` (logo de la société) n'a d'appelant trouvé que dans `reports.py` (autre lane).

Planifications (Celery Beat) : `reporting-email-saved-reports` (chaque heure de 6 à 23), `reporting-envoyer-rapports-planifies` (chaque heure), `reporting-evaluate-kpi-alertes` (06 h 30), `reporting-controle-integrite-hebdo` (lundi 03 h 00), recalcul démo et prise en main (02 h 40).

Commandes : `management/commands/controle_integrite.py`, `problemes_utilisateurs.py` (--jours 7, --company, --json). Purges : `apps.py` déclare les conservations des mesures et des problèmes.

## 5. Éteint ou sans écran — tous « à vérifier »

Méthode : recherche texte dans `frontend/src` hors tests ; une URL construite dynamiquement pourrait échapper.

| Élément | Observation |
|---|---|
| `RapportAbonnement` | Ni API ni écran (C5) |
| `ClasseurPartageInterne` | Aucune route pour créer un partage (C6) |
| `search/suggest/` | Aucun appelant front trouvé |
| `kpi-onboarding-interne/` | Aucun appelant front trouvé |
| `vitals/p75/` | Collecte branchée (`lib/vitals.js`), lecture sans écran |
| `problemes/resume/` | Lu par jeton de service ; éteint si le jeton est vide |
| `rapports-partages/<token>/` | Consommé par URL directe ; rien trouvé dans `apps/web` |
| `assistant/diagnostic/` | Pas d'écran ; appelé comme outil de l'assistant (`apps/agent/registry.py`) |
| `ApprobationSlaConfig` | Aucune API pour le régler : le délai reste à 3 jours |
| WhatsApp automatique | Éteint par défaut |
| `documents_non_fr_pct` | Proposable comme alerte mais toujours vide |

## 6. Lectures (et écritures) inter-apps hors `selectors.py` / `services.py`

| Fichier | Accès direct |
|---|---|
| `scheduled_reports.py` | `crm.models.Lead`, `stock.models.Produit`, `sav.models.Ticket` |
| `search.py` | modèles CRM, ventes, installations, SAV, stock, adsengine, customfields, calepinage, visites |
| `calendar.py` | modèles et vues de `records`, modèles et permissions installations, `sav.models.ContratMaintenance` ; écrit directement `Activity.due_date` et `Installation.date_mise_en_service` |
| `geo.py` | `crm.Lead`, `installations.Installation`, `Intervention`, `crm.stages` |
| `archive.py` | `crm.Client`, `ventes.Devis/Facture/Avoir/BonCommande`, `installations.Installation`, `documents.views.AttestationView`, `ventes.gardes_lecture` |
| `integrity.py` | modèles installations, SAV, stock, `ventes.models.Facture` |
| `sav_sla.py`, `sav_pivot.py` (coût moyen) | `sav.models.Ticket` |
| `reports_field.py`, `technicien_scorecard.py` | `Intervention`, `Ticket` |
| `reports_chantier.py` | `Installation`, `InstallationActivity`, `Intervention` |
| `kpi_alertes.py` | `stock.models.Produit` |
| `onboarding_kpi.py` | `onboarding.models` |
| `diffusion_views.py`, `report_pdf.py` | `ventes.utils.*` |
| `calepinage_kpis.py` | selectors pour les lignes, mais `get_model('ventes','Devis')` et lecture de `ligne.devis` |

## 7. Non établi

- Comportement de `reports/chantier/` avec une date `from` ou `to` invalide (chaînes passées telles quelles).
- Valeurs en production : email configuré, `WHATSAPP_BSP_ENABLED`, `PROBLEMES_RESUME_TOKEN`.
- C1 à C6 : lus dans le code, non reproduits par une requête ; aucun test exécuté.
- Couverture réelle des tests (fichiers repérés par leur nom et par recherche de texte) ; tests de `demo-resume/`, `notifications/` et `assistant/diagnostic/` non localisés.
- `query_params.py`, `schema_fields.py` : simples aides de validation et de schéma, non détaillés.
- Détail des routes et chiffres des fichiers confiés à l'autre lane.
