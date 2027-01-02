# I1a — Routes serveur de reporting qui servent des chiffres (vente, argent, pipeline)

Lu sur `main` (6376250d). Préfixe : `/api/django/reporting/` (`reporting/urls.py::urlpatterns`). Aucun test lancé, aucun code modifié.
Aucun `apps/reporting/selectors.py` n'existe.

Abréviations : ROA = `IsResponsableOrAdmin` ; LS(x) = `gardes_lecture.py::lecture_source(x)` ; DG = `DroitDeLaGrille('reporting_export', export=…)` (droit en plus pour l'export) ;
**portée** = `services.py::borner_portee` (rôle restreint : ses devis/factures/leads/chantiers ; « tout » : inchangé) ;
**co** = filtre `company=request.user.company` (`views.py::_co` et jumeaux ; superutilisateur SANS société : `{}` = toutes les sociétés).

## 1. Routes

| URL | vue | droit | paramètres | tests (le chemin ou la fonction y est cité ; contenu non relu) |
|---|---|---|---|---|
| `dashboard/` | `views.py::dashboard` | ROA, LS(ventes), DG(xlsx) | `compare=prev\|yoy`, `from`, `to`, `export=xlsx` | tests_aana_ca_dashboard, _stock_achat, _taux_acceptation, tests_aprf13_dashboard_requetes, tests_reports, tests_views |
| `reports/sales/` | `reports.py::sales_report` | ROA, LS(ventes), DG(xlsx,pdf) | `from`, `to`, `compare`, `export` | tests_aana_devis_revises, _funnel_perdu, tests_commercial, tests_reports |
| `reports/stock/` | `reports.py::stock_report` | ROA, LS(stock), DG + `stock_export` (xlsx,pdf) | `export` (`from`/`to` annoncés au schéma, jamais lus) | tests_aana_stock_achat, tests_astk42_valorisation_t14, tests_ntdata37, tests_reports, tests_reports_field |
| `reports/service/` | `reports.py::service_report` | ROA, LS(installations), DG(xlsx,pdf) | `from`, `to`, `export` | tests_aana_sav_annules, tests_commercial, tests_reports, tests_reports_field |
| `reports/kpi-federes/` | `reports.py::kpi_federes` | ROA seul | `vue=badges` | tests_commercial, tests_kpi_federes, tests_ody10_badges ; tuiles calepinage : tests_cal218_kpis |
| `insights/recurring-revenue/` | `insights.py::recurring_revenue` | ROA, LS(sav), DG(xlsx) | `export` | tests_insights, tests_reports_field |
| `insights/audit-log/` | `insights.py::audit_log` | ROA, `CanViewActivityLog`, DG(xlsx) | `limit`, `since`, `type`, `user`, `export` | tests_commercial, tests_insights |
| `insights/job-costing/` | `insights.py::job_costing` | `IsAdminRole`, DG(xlsx) | `export` | tests_aana_marge_commission, tests_insights |
| `insights/analytics/` | `insights.py::analytics` | ROA, LS(ventes), DG(xlsx) | `export` (aucune période) | tests_aana_devis_revises, tests_commercial, tests_reports |
| `insights/commissions/` | `insights.py::commissions` | `IsAdminRole`, DG(xlsx) | `from`, `to`, `export` | tests_aana_devis_revises, tests_commercial |
| `insights/sales-leaderboard/` | `insights.py::sales_leaderboard` | ROA, LS(ventes), DG(xlsx) | `from`, `to`, `export` | tests_aana_classement, _devis_revises, _funnel_perdu, tests_commercial, tests_insights, tests_reports |
| `insights/cf-group-by/` | `insights.py::cf_group_by` | ROA, DG(xlsx) (pas de LS) | `module`, `code`, `export` | tests_insights |
| `insights/cohorts/` | `insights.py::cohorts` | ROA, LS(crm), DG(xlsx) | `from`, `to`, `group_by=canal`, `export` | tests_aana_funnel_perdu, tests_insights, tests_reports |
| `insights/profitability/` | `insights.py::profitability` | `IsAdminRole`, DG(xlsx) | `segment`, `from`, `to`, `export` | tests_insights |
| `balance-agee/export/` | `balance_export.py::balance_agee_export` | ROA, LS(ventes), `DroitDeLaGrille('reporting_export')` (toujours) | aucun (xlsx seul) | tests_balance_export, tests_reports |
| `commercial/dashboard/` | `commercial.py::commercial_dashboard` | ROA, LS(crm) | `from`, `to` | tests_aana_classement, _devis_revises, _funnel_perdu, tests_aprf14, tests_commercial, tests_insights, tests_reports |
| `commercial/win-loss-by-source/` | `commercial.py::win_loss_by_source` | ROA, LS(crm) | `from`, `to` | tests_aana_funnel_perdu, tests_commercial, tests_reports |
| `pipeline/` | `pipeline.py::pipeline` | ROA, LS(crm) | aucun | tests_aprf14_pipeline_requetes, tests_xsal7_forecast |
| `pipeline/velocity/` | `pipeline.py::funnel_velocity` | ROA, LS(crm) | aucun | tests_aprf14, tests_commercial, tests_reports |
| `probabilites-etape/` | `pipeline.py::probabilites_etape` | `IsAuthenticatedInterne` | aucun | tests_aprf14, tests_xsal7_forecast |
| `p2p/kpi/` | `p2p_kpi.py::kpi_p2p` | ROA seul (budgets vidés sans `can_view_buy_prices`) | `debut`, `fin` | tests_ntp2p46_kpi |
| `assistant/ca/` | `views_assistant.py::ca_trois_chiffres` | ROA, LS(ventes) | `du`, `au` obligatoires (≤ 366 j) | tests_aana_ca_dashboard |
| `demo-resume/` | `demo_views.py::demo_resume_view` | `IsAuthenticatedInterne` ; société démo sinon 404 | aucun | tests_views |
| `kpi-onboarding-interne/` | `demo_views.py::kpi_onboarding_interne` | superutilisateur | aucun | tests_views |

`calepinage_kpis.py` n'a pas de route : il alimente `reports/kpi-federes/` (`reporting/platform.py`).

## 2. Chiffres servis

Source : **SEL** = selectors/services de l'app propriétaire ; **DIR** = requête directe sur les modèles d'une autre app ; **UTIL** = autre module interne d'une autre app.

### 2.1 `dashboard/` (`views.py::dashboard`)
Factures de base : co + portée. « Factures du CA » = statuts `emise`, `en_retard`, `payee` (`metriques_ca.py::STATUTS_CA`). **`from`/`to` ne bornent PAS les `kpis` (tout l'historique).**

| clé | définition | source |
|---|---|---|
| `kpis.ca_paye` | Σ HT encaissé : min(`montant_paye`, TTC) × HT/TTC, factures du CA (`metriques_ca.py::ca_encaisse_ht`, `_part_ht`). `montant_paye` = paiements non rejetés + escomptes + avances ventilées | DIR `ventes.Facture` + SEL `facturation.selectors.factures_avec_montant_du` |
| `kpis.ca_attente` | Σ part HT de `montant_du` (TTC + notes de débit − payé − retenues − avoirs − abandons), mêmes factures, `payee` comprises (`views.py::_ca_attente_ht`) | idem |
| `kpis.nb_clients` | tous les `Client` de la société, sans portée ni filtre d'archivage/activité (libellé xlsx « Clients actifs ») | DIR `crm.Client` |
| `kpis.valeur_stock` | Σ `quantite_stock × prix_vente`, produits non archivés ; `null` sans `services.py::lit_la_valeur_du_stock` | DIR `stock.Produit` |
| `ca_mensuel[].ca` | même HT encaissé, rangé au mois d'`date_emission` (pas la date du paiement), 12 mois calendaires (`views.py::_ca_mensuel`) | comme `ca_paye` |
| `top_produits[].qte` | 5 plus fortes Σ `quantite` des lignes de factures `payee`, groupées par nom de produit, tout l'historique, réplica analytique | DIR `ventes.LigneFacture` |
| `statuts_factures[].value` | nombre de factures par statut (tous, brouillon et annulée compris) | DIR `ventes.Facture` |
| `conversion.nb_devis` | tous les devis (toutes versions, inactives comprises), portée | DIR `ventes.Devis` |
| `conversion.nb_acceptes` | signés en vigueur, tout l'historique (`pipeline.py::_devis_signes`), portée | SEL `ventes.selectors.devis_signes_en_vigueur` |
| `conversion.nb_factures` | factures hors brouillon et annulée | DIR |
| `conversion.taux_acceptation_pct`, `nb_envoyes_periode`, `nb_acceptes_periode` | devis dont `date_envoi` ∈ [`from`,`to`] (défaut 365 j), en vigueur ; acceptés = ceux parmi eux signés en vigueur ; 1 décimale, `null` sans envoi ; portée par `created_by` seulement | SEL `ventes.selectors.taux_acceptation_periode` |
| `stock_alerte[]` (`quantite_stock`, `seuil_alerte`) | non archivés, alerte non coupée, seuil ≠ 0, quantité ≤ seuil, 15 max ; sans portée | DIR `stock.Produit` + UTIL `stock.selectors_promis.sans_les_muets` |
| `creances[].montant_total` / `nb_factures` | Σ `montant_du` TTC > 0 des factures `emise`+`en_retard`, par client, 10 plus gros | DIR |
| `creances[].jours_retard_max` | max(aujourd'hui − `date_echeance`) | DIR |
| `comparison.ca_paye` {current, previous, delta_pct} | HT encaissé filtré sur `date_emission`. previous = `prev` : fenêtre de même longueur juste avant (`views.py::_prior_period`) ; `yoy` : un an avant. current = `from`/`to` **seulement s'ils sont fournis** | DIR |
| `comparison.nb_leads` | leads non archivés par `date_creation`, mêmes fenêtres, portée | DIR `crm.Lead` |

**Constat** : sans `from`/`to`, `previous` couvre une fenêtre de la longueur du mois en cours, mais `current` couvre TOUT l'historique (`views.py::dashboard`, bloc `curr_fqs_f`). Même défaut dans `reports.py::sales_report` (`total`/`leads` non bornés face à `_prior_window`). Lu dans le code, non exécuté.

Export xlsx : `ca_paye` (détail « Factures payées », alors que le calcul est la part encaissée de toutes les factures du CA), `ca_attente`, `nb_clients`, `valeur_stock`, créances.

### 2.2 `reports/sales/` (`reports.py::sales_report`)
Leads : co, non archivés, `date_creation` ∈ [`from`,`to`], portée. DIR `crm.Lead`, `ventes.Devis`.

| clé | définition |
|---|---|
| `funnel[].count` | leads par étape (`crm.stages.STAGES`), `perdu=False` |
| `total_leads` | tous les leads de la fenêtre, perdus compris |
| `par_responsable[].count` / `.gagnes` | par `owner__username` ; gagnés = SIGNED non perdu (`services.py::q_lead_gagne`) |
| `par_canal[].count`, `perdus_par_motif[].count` | par `canal` ; leads `perdu=True` par `motif_perte` |
| `devis_par_statut[].count` | devis `is_active=True`, `date_creation` dans la fenêtre ; « expire » calculé (UTIL `ventes.utils.expiry.is_expired`) |
| `comparison.total_leads`, `.leads_signes` | leads / gagnés, fenêtre précédente ou N-1 (voir constat 2.1) |

XLSX = funnel ; PDF = funnel, canaux, motifs.

### 2.3 `reports/stock/` (`reports.py::stock_report`) — pas de portée, pas de période
| clé | définition | source |
|---|---|---|
| `valorisation_vente` | Σ `prix_vente × quantite_stock` HT, non archivés ; absente sans droit | DIR `stock.Produit` |
| `valorisation_achat` (interne) | Σ valeur au coût (coût moyen/FIFO, repli catalogue) × quantité par emplacement, hors marchandise de tiers ; seulement `can_view_buy_prices` | SEL `stock.selectors.valeur_stock_par_produit` |
| `par_categorie[].nb` / `.valeur_vente` | nombre d'articles et valeur vente par catégorie | DIR |
| `bas_stock[]` | mêmes règles que `stock_alerte`, 200 max | DIR |

### 2.4 `reports/service/` (`reports.py::service_report`) — pas de portée
Source DIR (`installations.Installation/Intervention`, `sav.Ticket/Equipement`).
`chantiers_par_statut` (par `date_creation`, **chantiers `annule` non exclus**) ; `interventions_par_technicien` (par `date_prevue`) ; `tickets_par_statut`, `tickets_ouverts` (`Ticket.OPEN_STATUTS`), `tickets_resolus` (= tout le reste), tickets `annule=False` par `date_creation` ; `garanties_expirantes_90j` (fin de garantie entre aujourd'hui et +90 j, sans période) ; `resolution_a_distance` {resolus, a_distance, taux_pct, par technicien} = SEL `sav.selectors.taux_resolution_a_distance` (fenêtre sur **`date_resolution`**, statuts RESOLU/CLOTURE, canal renseigné).

### 2.5 `reports/kpi-federes/` (`reports.py::kpi_federes`)
`count` = nombre de tuiles (de badges si `vue=badges`) ; `badges[]` = première tuile numérique > 0 par app (`_badges_depuis_tuiles`). Société de l'utilisateur, aucune portée de rôle, aucune lecture du module source exigée.
Aucun des fournisseurs ci-dessous ne reçoit l'utilisateur (appel `provider(company)`) :

| tuiles | définition | fournisseur |
|---|---|---|
| `crm_leads_actifs`, `crm_funnel_<étape>`, `crm_leads_perdus` | leads non archivés, **hors « ne plus contacter » et étiquette `test`** ; actifs = non perdus | `crm/kpis.py::kpi_crm` (`q_lead_compte`) |
| `ventes_kwc_concus`, `ventes_kwc_signes` | kWc (lignes, sinon calepinage, sinon étude, ×N villas) des devis en jeu / signés en vigueur **avec `roof_layout`** | `ventes/reports.py::kpi_ventes` |
| `ventes_taux_conversion_concus` | nb signés conçus ÷ nb conçus, 2 déc., 0.0 sans donnée | idem |
| `calepinage_total`, `_kwc_concus`, `_devis_signes`, `_delai_devis_median` | nombre de calepinages ; Σ kWc mesurés ; calepinages dont le devis lié a le statut `accepte` (pas la règle « en vigueur ») ; médiane jours création calepinage → devis (≥ 0) ; tout l'historique | `calepinage_kpis.py::kpi_calepinage` (SEL `calepinage.selectors`) |
| `adsengine_spend_7j` (MAD), `adsengine_leads_7j` | Σ dépense campagnes 7 j ; leads Meta 7 j | `adsengine/selectors.py::kpi_publicite` |
| `visites_a_venir`, `_attente_feu_vert`, `_validees_30j` | compteurs | `visites/selectors.py::kpi_visites` |
| `adminops_*`, `ux_*` | santé/adoption produit (pas de vente ni d'argent) | `adminops/selectors.py::kpi_adminops`, `uxviews/selectors.py::kpi_adoption_ux` |

`calepinage_kpis.py::indicateurs_calepinage` calcule aussi `par_statut`, `kwc_mesures`, `delai….moyenne`, `taux_signature_pct`, non servis par les tuiles.

### 2.6 Insights
**recurring-revenue** (co, sans portée ; DIR `sav.ContratMaintenance`) : `monthly_total` = Σ contrats actifs `prix × 1/MONTHS[periodicite]` ; `annual_total` = ×12 ; `active_count` ; `lapsed_count` = contrats `actif=False` ; `upcoming_count`/`upcoming` = prochaine visite ≤ 90 j ; `contracts[].prix`, `.monthly_equivalent`. HT/TTC de `prix` : non établi.

**audit-log** : `count` = nombre de lignes rendues (≤ `limit`, défaut 200). Aucun chiffre de vente ; les montants dans les textes sont masqués selon le droit (`_activity_summary`, `_resume_reglage`). DIR sur 5 journaux.

**job-costing** (co, sans portée ni période, tous les chantiers, `annule` compris) :
`chantiers[].invoiced_ht` = Σ HT net d'avoirs des factures ÉMISES de la vente du devis (`insights.py::_facture_ht_vente`, SEL `ventes.selectors.factures_de_la_vente`) ; `cost_estimate` = Σ `prix_achat` × quantité vendue (`_marge_devis`, DIR + UTIL `ventes.utils.options`) ; `margin` = facturé − coût total (coût compté même sans facture) ; `margin_pct` (0.0 sans facturé) ; `total_invoiced_ht`, `total_cost_estimate`, `total_margin` ; `margin_by_month[]` au mois de réception, sinon clôture, signature, création.

**analytics** (DIR `installations.Installation` ; portée ; aucune période) : `avg_days_lead_to_signature` = moyenne (`date_acceptation` − création du lead), jours ≥ 0, devis signés en vigueur avec lead ; `lead_to_signature_count` = nombre de **devis** (pas de leads) ; `avg_days_signature_to_commissioning` = (réception ou clôture) − (signature chantier, sinon acceptation) ; `…_count` ; `kwc_by_month[]` = Σ `puissance_installee_kwc` au mois de réception, sinon clôture, sinon **signature**.

**commissions** (co, sans portée ; devis signés en vigueur, `from`/`to` sur `date_acceptation` ; commercial = owner du lead sinon créateur) : `rows[].count` ; `.base` = `Devis.total_ht`, ou kWc du chantier, ou marge (`_marge_devis`) selon `PlanCommission` (SEL `resoudre_plan_commission`) puis mode société (DIR `parametres.CompanyProfile`) ; `.commission` ; `total` ; `valeur`, `mode`, `enabled`, `base_label`. Les bases d'un même commercial suivent son plan ; `base_label` reste « HT signé »/« kWc installé » selon le mode société même si un plan change la base (lu dans le code).

**sales-leaderboard** (`services.py::build_leaderboard`) : `rows[].ca_ht` = Σ HT remisé de l'option acceptée (UTIL `option_totaux`) des devis signés en vigueur, `date_acceptation` ∈ fenêtre, crédit owner du lead sinon créateur ; `nb_devis_signes` ; `avg_deal_ht` ; `kwc` (chantiers, DIR) ; `win_rate_pct` = leads gagnés ÷ non perdus (leads CRÉÉS dans la fenêtre) ; `total_commerciaux`. Montants des collègues hors portée à `null`. Un commercial sans devis signé n'a pas de ligne.

**cf-group-by** (DIR, modèle résolu par `customfields.registry`, sans portée) : `rows[].count`, `total` = enregistrements par valeur de `custom_data[code]` (archivés/inactifs compris).

**cohorts** (DIR `crm.Lead`, portée ; défaut 12 mois ; mois en heure de Casablanca) : `nb_leads`, `nb_signes` (SIGNED non perdu), `taux_signature` (÷ non perdus, 0.0 sinon), `avg_days_to_sign` = `date_modification` − création (**approximation**, annoncée dans le code).

**profitability** (co, sans portée ; `from`/`to` sur **création du chantier**) : `rows[].count` (chantiers), `revenue_ht` (comme `invoiced_ht`), `cost_estimate`, `margin`, `margin_pct`, `total_revenue_ht`, `total_cost_estimate`, `total_margin`.
**Constat** : `rows.sort(key=lambda r: r['revenue_ht'], reverse=True)` trie des CHAÎNES (ordre alphabétique : « 9000 » avant « 10000 »).

### 2.7 `balance-agee/export/` (`balance_export.py::balance_agee_rows`)
Colonnes `0–30`, `31–60`, `61–90`, `90+`, `Total dû` par client + ligne Total. TTC = `montant_du`. Factures : co + `scope_queryset(created_by)`, hors `payee`/`annulee`/`brouillon`, **hors `exclu_relances`, hors contestées, hors exigible ≤ 0** (`facturation/recouvrement.py::factures_dues_qs`, `facture_relancable`). Âge = `Facture.jours_retard` (échéance de la part exigible). Source : UTIL `ventes.recouvrement._facture_due_rows` (fonction privée, définie dans `facturation`). Même fonction et même découpage que l'écran `ventes/balance-agee/` (`recouvrement.py::balance_agee`).

### 2.8 Commercial et pipeline (DIR `crm.Lead`, `crm.LeadActivity` ; portée)
**commercial/dashboard** (`from`/`to` sur création du lead) : `funnel[].count` (non perdus), `.valeur` = Σ TTC du devis **le plus récent** de chaque lead, quel que soit son statut (`pipeline.py::_lead_value`), `.conversion_pct` = part de l'étape dans les non perdus ; `win_rate_pct` (0.0 sans lead) ; `total_leads` (perdus compris) ; `total_signes` ; `time_in_stage[].avg_days/.sample_count` (`pipeline.py::durees_par_etape`, 0–730 j) ; `sales_velocity.avg_days/.sample_count` = lead→acceptation, 0–730 j, devis filtrés sur `date_acceptation` ; `leaderboard[]` = comme sales-leaderboard ; `time_to_first_touch` = minutes création → 1re activité appel/e-mail (≤ 30 j), global et `by_seller` (l'agrégat par vendeur n'est PAS masqué par la portée, mais les leads le sont).

**win-loss-by-source** : `by_canal[]` / `by_source_technique[]` {`total`, `won`, `close_rate_pct` = gagnés ÷ non perdus} ; `top_loss_reasons[].count` ; `summary.nb_total/nb_won/nb_lost/overall_close_rate_pct` (0.0 sans lead).

**pipeline** (tous les leads non archivés, sans période) : `par_etape[].count` (non perdus), `.valeur` (dernier devis TTC) ; `prevision_ponderee` = Σ (dernier devis TTC si un devis actif non refusé non expiré existe, sinon `montant_estime`) × probabilité du lead (`core.win_probability`) ; toutes étapes, SIGNED comprise ; `pipeline.py::_lead_win_weight` n'utilise pas la table recalibrée de la société, que `probabilites-etape` sert ; `devis_par_statut[].count/.valeur` (devis `is_active=True`, TTC) ; `gagnes.count/.valeur` ; `perdus_par_motif[].count/.valeur`.

**pipeline/velocity** : `velocity[].avg_days`, `.sample_count`, `.currently_in_stage` (**perdus compris**, à la différence des funnels).

**probabilites-etape** : `probabilites{étape}` (`core.win_probability`, recalibrées par société). Aucun nom de clé de 2.8 ne dit que les valeurs sont TTC.

### 2.9 `p2p/kpi/`
`delai_demande_bcf_jours`, `budgets_departement[]` (alloué, engagé, réalisé, consommé, restant, %, **mois courant** quelle que soit la période) = SEL `stock.selectors.tableau_bord_achats` ; `conformite_fournisseur_moyenne` = moyenne des `score_risque` (SEL `conformite_fournisseurs`) ; `taux_conversion_pct` = commandées ÷ (commandées + refusées), SEL `installations.selectors.comptes_demandes_achat_par_statut`.

### 2.10 `assistant/ca/` (`views_assistant.py::ca_trois_chiffres`, portée, 2 décimales)
| clé | définition (`metriques_ca.py`) | source |
|---|---|---|
| `signe_ht` | `ca_signe_ht` : HT remisé de l'option acceptée, signés en vigueur, `date_acceptation` ∈ [du, au] | SEL + UTIL |
| `facture_ht` | `ca_facture_ht_periode` : HT net d'avoirs (TTC − avoirs, prorata HT/TTC), statuts du CA, `date_emission` | DIR `ventes.Facture` + SEL facturation |
| `encaisse_ht` | `encaisse_ht` : comme `dashboard.ca_paye`, borné sur `date_emission` | idem |
`a_faire` = `voir_impayes` si facturé > encaissé.

### 2.11 Démo et onboarding
`demo-resume/` (`demo_resume.py::calculer_resume`, cache 26 h) : `devis_envoyes` (SEL `devis_envoyes_periode`, mois civil, sans `en_vigueur`, sans portée ; `null` sans droit `ventes_voir`), `chantiers_receptionnes` (SEL installations, annulés exclus), `ca_facture_ht` (`metriques_ca.ca_ht` = même définition que `facture_ht`, société entière ; `null` sans droit), `phrase`.
`kpi-onboarding-interne/` (`onboarding_kpi.py`, toutes sociétés non démo, DIR `onboarding.*`, `authentication.*`) : délai médian, adoption des tours. Aucun chiffre de vente.

## 3. Lectures inter-apps hors `selectors.py`/`services.py`

Imports directs de `models` :
- `views.py` : `ventes.models` (Facture, LigneFacture, Devis), `stock.models.Produit`, `crm.models` (Client, Lead)
- `reports.py` : `crm.Lead`, `ventes.Devis`, `parametres.CompanyProfile`, `stock.Produit`, `installations` (Installation, Intervention), `sav` (Equipement, Ticket), `authentication.Company`
- `insights.py` : `sav` (ContratMaintenance, TicketActivity), `crm` (Lead, LeadActivity), `ventes` (DevisActivity, LigneDevis, PlanCommission), `installations` (Installation, InstallationActivity), `parametres` (SettingsAuditLog, CompanyProfile), `customfields.CustomFieldDef` (+ modèles résolus par le registre)
- `pipeline.py` : `crm` (Lead, LeadActivity), `ventes.Devis`
- `commercial.py` : `crm` (Lead, LeadActivity), `installations.Installation`
- `services.py` : `crm.Lead` · `metriques_ca.py` : `ventes.Facture` · `onboarding_kpi.py` : `onboarding`, `authentication`

Autres modules internes (ni selectors ni services) : `ventes.utils.options`, `ventes.utils.expiry`, `ventes.recouvrement._facture_due_rows`, `apps.audit.views.CanViewActivityLog`, `installations.activity.corps_lu`, `parametres.montants_reglages`, `stock.selectors_promis` (lecture, nom proche d'un selector), `crm.exports`, `crm.stages`.
Si l'import-linter les tolère (liste d'exceptions) : non vérifié.

## 4. Définitions qui se contredisent entre routes

1. **« CA »** : `dashboard.ca_paye` = encaissé HT daté par émission ; `sales-leaderboard.ca_ht` = signé HT (`services.py::build_leaderboard`) ; `profitability.revenue_ht` (xlsx « CA facturé HT ») = facturé net des ventes ayant un chantier, daté par création du chantier (`insights.py::profitability`) ; `assistant/ca` les étiquette tous les trois.
2. **Créances** : `dashboard.creances` garde les factures contestées, exclues des relances et la retenue non libérée, âge depuis `date_echeance` (`views.py::dashboard`) ; la balance âgée les écarte et compte l'âge par `jours_retard` (`balance_export.py::balance_agee_rows`).
3. **Devis « acceptés »** : `dashboard.conversion.nb_acceptes` = signés en vigueur (V1 acceptée révisée en brouillon comptée) ; `pipeline.devis_par_statut` et `sales_report.devis_par_statut` = `is_active=True` (cette V1 sort, et une révision acceptée puis dés-acceptée se lit autrement) (`pipeline.py::pipeline` vs `pipeline.py::_devis_signes`).
4. **Taux de « conversion/signature/victoire »** : acceptés÷envoyés (`views.py::dashboard`), leads gagnés÷non perdus (`services.py::taux_gain`), calepinages au devis `accepte`÷tous (`calepinage_kpis.py::indicateurs_calepinage`), conçus signés÷conçus (`ventes/reports.py::kpi_ventes`). Sans donnée : `null` (leaderboard) ou 0.0 (`commercial_dashboard`, `cohorts`, `kpi_ventes`).
5. **Funnel / leads** : les tuiles `kpi_crm` excluent « ne plus contacter » et `test` (`crm/kpis.py::kpi_crm`) ; `sales_report`, `pipeline`, `commercial_dashboard` ne les excluent pas.
6. **Délai lead → signature** : trois calculs (`insights.py::analytics` sans plafond ni période ; `commercial.py::commercial_dashboard` 0–730 j avec période ; `insights.py::cohorts` via `date_modification`).
7. **Chantiers annulés** : comptés par `service_report`, `job_costing`, `profitability`, `analytics` ; exclus par `demo_resume` (via `installations.selectors.chantiers_receptionnes`).
8. **Devis envoyés** : `dashboard.nb_envoyes_periode` inclut la V1 en vigueur (`en_vigueur=True`) ; `demo_resume.devis_envoyes` non.
9. **Valeur pipeline** : `_lead_value` prend le devis le plus récent même refusé/expiré, alors que la prévision vérifie qu'un devis actif existe (pas forcément celui-là) (`pipeline.py::_lead_forecast_value`).
10. **Portée du rôle** appliquée à dashboard, sales, leaderboard, analytics, cohorts, commercial, pipeline, assistant ; pas à stock, service, recurring-revenue, job-costing, profitability, commissions, cf-group-by, kpi-federes (les trois « admin » sont réservés `IsAdminRole`).

Accord constaté : `valeur_stock` (dashboard) et `valorisation_vente` (rapport stock) ont la même formule ; le classement est un calcul unique (`build_leaderboard`).

## 5. Non établi

- Aucun constat exécuté (ni test ni requête) : tout vient de la lecture du code.
- Couverture de tests : établie par recherche du chemin dans les fichiers de test, pas par lecture des assertions.
- Égalité avec les chiffres AFFICHÉS par les écrans ventes : non vérifiée (hors mission), sauf la balance âgée (même fonction serveur).
- Non lus : `valuation_cost_with_source`, `decomposition_du` des retenues, `score_risque_fournisseur`, `_budgets_departement_du_mois`, `core.win_probability`, `ventes.utils.options.option_totaux` (docstring seulement), `is_expired`/`date_expiration` complet.
- HT/TTC de `ContratMaintenance.prix` et de `montant_estime` : non établi.
- Routes de `urls.py` hors liste de fichiers, non inventoriées ici, dont certaines peuvent servir des chiffres : `saved-reports`, `envois-rapports`, `dashboard-config`, `kpi-alertes`, `classeurs`, `rapport-definitions`, `rapports-partages/`, `insights/sav-*`, `integrite`, `technicien-scorecard`, `reports/field`, `reports/chantier`, `calendar`, `geo`, `search`, `approbations`.
