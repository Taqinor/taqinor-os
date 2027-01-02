from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import dashboard
from .search import global_search, notifications, suggest
from .pipeline import pipeline, funnel_velocity, probabilites_etape
from .reports import (
    kpi_federes, sales_report, stock_report, service_report,
)
from .insights import (
    recurring_revenue, audit_log, job_costing, analytics, commissions,
    sales_leaderboard, cf_group_by, cohorts, profitability,
)
from .archive import archive_client, archive_chantier
from .calendar import (
    calendar_events, calendar_reschedule, calendar_ics,
    calendar_ics_subscription,
)
from .diffusion_views import rapport_partage_public
from .geo import geo_points
from .balance_export import balance_agee_export
from .saved_reports_api import EnvoiRapportViewSet, SavedReportViewSet
from .commercial import commercial_dashboard, win_loss_by_source
from .dashboard_config_api import DashboardConfigViewSet
from .sav_sla import sav_sla_insight
from .approbations import (
    approbations_en_attente, decider_approbation, decider_en_masse,
    decider_approbation_via_push,
)
from .approbations_fiche import (
    demander_complement, fiche_approbation, piece_de_la_demande)
from .kpi_alertes import KpiAlerteViewSet
from .a_traiter import a_traiter
from .classeur import ClasseurViewSet
from .rapport_builder import RapportDefinitionViewSet
from .integrity_views import integrite_insight
from .sav_pivot import sav_tickets_pivot, sav_tickets_cout_moyen, sav_taux_attache
from .reports_field import field_service_report
from .reports_chantier import pilotage_chantiers_report
from .p2p_kpi import kpi_p2p
from .technicien_scorecard import technicien_scorecard
from .vitals import collect_vital, vitals_p75
from .demo_views import demo_resume_view, kpi_onboarding_interne  # NTDMO21/41
from .assistant_diagnostic import DiagnosticAssistantView
from .views_assistant import ca_trois_chiffres  # RPT3
from .regard_matin import regard_du_matin, regard_du_matin_detail  # L5 D8
from .mes_chiffres import mes_chiffres, mes_chiffres_detail  # L5 D9
from .journal_problemes import resume_problemes_service, signaler_probleme
from .paquet_comptable import paquet_comptable, paquet_comptable_fichier  # L5 F7

# N79 — CRUD des rapports sauvegardés (router DRF, ajouté en additif).
# FG96 — CRUD + effective/ pour la config tableau de bord.
router = DefaultRouter()
router.register(r'saved-reports', SavedReportViewSet, basename='saved-report')
# NTDATA40 — historique de diffusion (email/WhatsApp), lecture seule : un
# échec d'envoi est visible avec son motif.
router.register(r'envois-rapports', EnvoiRapportViewSet,
                basename='envoi-rapport')
router.register(r'dashboard-config', DashboardConfigViewSet,
                basename='dashboard-config')
# XPLT6 — CRUD des alertes de seuil sur KPI agrégés.
router.register(r'kpi-alertes', KpiAlerteViewSet, basename='kpi-alerte')
# XPLT22 — classeur léger embarqué avec données live (mini-spreadsheet BI).
router.register(r'classeurs', ClasseurViewSet, basename='classeur')
# NTEXT10 — report-builder : définitions de rapport croisé sauvegardées
# (+ POST <id>/executer/ qui rejoue la spec sur les données du jour).
router.register(r'rapport-definitions', RapportDefinitionViewSet,
                basename='rapport-definition')

urlpatterns = [
    path('', include(router.urls)),
    path('dashboard/', dashboard, name='reporting-dashboard'),
    path('demo-resume/', demo_resume_view, name='reporting-demo-resume'),  # NTDMO21
    path('kpi-onboarding-interne/', kpi_onboarding_interne,
         name='reporting-kpi-onboarding-interne'),  # NTDMO41/42
    path('search/', global_search, name='global-search'),
    # NTPLT34 — autocomplétion tolérante aux fautes (barre ⌘K).
    path('search/suggest/', suggest, name='global-search-suggest'),
    path('notifications/', notifications, name='in-app-notifications'),
    path('calendar/', calendar_events, name='reporting-calendar'),
    path('calendar/reschedule/', calendar_reschedule,
         name='reporting-calendar-reschedule'),
    # FG6 — flux ICS/iCal par utilisateur (abonnement Google/Outlook). Le flux
    # est authentifié par jeton signé (?token=) — pas de session.
    # headless: flux .ics colle dans Google/Outlook, telecharge par eux
    path('calendar.ics', calendar_ics, name='reporting-calendar-ics'),
    path('calendar/subscription/', calendar_ics_subscription,
         name='reporting-calendar-ics-subscription'),
    # NTDATA39 — rendu PUBLIC d'un rapport résolu depuis le SEUL jeton signé
    # (lien diffusé par WhatsApp ; expirant, débit limité, jamais de session).
    # headless: telechargement .xlsx ouvert depuis un message WhatsApp
    path('rapports-partages/<str:token>/', rapport_partage_public,
         name='reporting-rapport-partage-public'),
    path('geo/', geo_points, name='reporting-geo'),
    path('pipeline/', pipeline, name='reporting-pipeline'),
    path('pipeline/velocity/', funnel_velocity, name='reporting-funnel-velocity'),  # FG29
    # AANA66 — table des probabilités par étape (tout rôle de la société).
    path('probabilites-etape/', probabilites_etape, name='reporting-probabilites-etape'),
    path('reports/sales/', sales_report, name='report-sales'),
    path('reports/stock/', stock_report, name='report-stock'),
    path('reports/service/', service_report, name='report-service'),
    # ARC40 — KPI fédérés pilotés par le registre plateforme (kpi_providers).
    path('reports/kpi-federes/', kpi_federes, name='report-kpi-federes'),
    path('insights/recurring-revenue/', recurring_revenue,
         name='insights-recurring-revenue'),
    path('insights/audit-log/', audit_log, name='insights-audit-log'),
    path('insights/job-costing/', job_costing, name='insights-job-costing'),
    path('insights/analytics/', analytics, name='insights-analytics'),
    path('insights/commissions/', commissions, name='insights-commissions'),
    # FG93 — classement commerciaux (CA signé, taux victoire, deal moyen, kWc).
    path('insights/sales-leaderboard/', sales_leaderboard,
         name='insights-sales-leaderboard'),
    # FG94 — group-by sur un champ personnalisé visible_liste.
    # ?module=lead|client|produit|devis|installation|ticket &code=<code>.
    path('insights/cf-group-by/', cf_group_by, name='insights-cf-group-by'),
    # FG98 — cohortes leads par mois d'acquisition (taux signature + délai).
    path('insights/cohorts/', cohorts, name='insights-cohorts'),
    # FG99 — rentabilité par segment (ADMIN ; prix achat interne, jamais client-facing).
    path('insights/profitability/', profitability, name='insights-profitability'),
    path('archive/client/<int:pk>/', archive_client,
         name='reporting-archive-client'),
    path('archive/chantier/<int:pk>/', archive_chantier,
         name='reporting-archive-chantier'),
    # Export .xlsx de la balance âgée (créances par client + tranches d'âge),
    # borné à la société (miroir de l'export journal des ventes).
    path('balance-agee/export/', balance_agee_export,
         name='reporting-balance-agee-export'),
    # QJ18 — Tableau de bord commercial (entonnoir, vélocité, classement).
    path('commercial/dashboard/', commercial_dashboard,
         name='reporting-commercial-dashboard'),
    # QJ19 — Win/loss par canal/source + top motifs de perte.
    path('commercial/win-loss-by-source/', win_loss_by_source,
         name='reporting-win-loss-by-source'),
    # XSAV8 — conformité SLA + KPI SAV avancés (backlog vieilli, préventif vs
    # correctif, ponctualité des visites, réouvertures si disponibles).
    path('insights/sav-sla/', sav_sla_insight, name='insights-sav-sla'),
    # L5 accueil — la bande « À traiter » (personnelle).
    path('a-traiter/', a_traiter, name='reporting-a-traiter'),
    # XKB1 — boîte d'approbations centralisée cross-app.
    path('approbations-en-attente/', approbations_en_attente,
         name='reporting-approbations-en-attente'),
    path('approbations-en-attente/decider/', decider_approbation,
         name='reporting-approbations-decider'),
    path('approbations-en-attente/decider-en-masse/', decider_en_masse,
         name='reporting-approbations-decider-masse'),
    # NTMOB7 — approbation en un geste depuis l'action d'une notification
    # push (service worker, sw.js) : décision scellée dans un jeton signé
    # court-vécu, AllowAny délibéré (voir docstring de la vue).
    path('approbations-en-attente/decider-push/',
         decider_approbation_via_push,
         name='reporting-approbations-decider-push'),
    path('approbations-en-attente/complement/', demander_complement,
         name='reporting-approbations-complement'),
    path('approbations-en-attente/demande_libre/<int:pk>/pieces/<int:piece>/',
         piece_de_la_demande, name='reporting-approbations-piece'),
    path('approbations-en-attente/<str:source>/<int:pk>/', fiche_approbation,
         name='reporting-approbations-fiche'),
    # YSERV13 — contrôle d'intégrité inter-documents (états orphelins).
    path('insights/integrite/', integrite_insight, name='insights-integrite'),
    # ZSAV7 — pivot tickets SAV (dataset core.data_explorer sav_tickets).
    path('insights/sav-tickets-pivot/', sav_tickets_pivot,
         name='insights-sav-tickets-pivot'),
    path('insights/sav-tickets-cout-moyen/', sav_tickets_cout_moyen,
         name='insights-sav-tickets-cout-moyen'),
    # YSERV10 — KPI taux d'attache (chantiers réceptionnés avec contrat
    # d'entretien actif ≤90j).
    path('insights/sav-taux-attache/', sav_taux_attache,
         name='insights-sav-taux-attache'),
    # XFSM16 — analytics field service consolidés (FTF, MTTR, ponctualité,
    # récidive, trajet vs sur site, interventions par type/statut).
    path('reports/field/', field_service_report, name='report-field-service'),
    # CHT27 — cockpit KPI chantier (cycle time par étape, taux de reprise
    # post-MES, chantiers en retard).
    path('reports/chantier/', pilotage_chantiers_report,
         name='report-pilotage-chantiers'),
    # XFSM17 — scorecard coaching par technicien vs moyenne équipe.
    path('insights/technicien-scorecard/', technicien_scorecard,
         name='insights-technicien-scorecard'),
    # NTP2P46 — dashboard KPI Procure-to-Pay (cycle time, budgets
    # département, conformité fournisseur moyenne).
    path('p2p/kpi/', kpi_p2p, name='reporting-p2p-kpi'),
    # VX61 — beacon Web Vitals RÉELS (POST, une ligne/métrique) + agrégat p75.
    path('vitals/', collect_vital, name='reporting-vitals'),
    path('vitals/p75/', vitals_p75, name='reporting-vitals-p75'),
    # YJPB1 — journal des problèmes VÉCUS par les utilisateurs (requête
    # sans réponse, 5xx, erreur JavaScript). Posté par
    # frontend/src/lib/journalProblemes.js, lu par
    # `manage.py problemes_utilisateurs` (aucun écran : la lecture est
    # une commande serveur, pas une page de l'ERP).
    path('problemes-client/', signaler_probleme,
         name='reporting-problemes-client'),
    # BPQ4 — résumé pour la routine de tri quotidien (jeton de service seul).
    path('problemes/resume/', resume_problemes_service,
         name='reporting-problemes-resume'),
    # COP-G6 — le même résumé, pour l'ADMINISTRATEUR, borné à sa société
    # (carte « diagnostic » de l'assistant).
    path('assistant/diagnostic/', DiagnosticAssistantView.as_view(),
         name='reporting-assistant-diagnostic'),
    # RPT3 — « combien on a fait ? » : signé, facturé et encaissé HT, étiquetés
    # (carte « chiffres_ca » de l'assistant).
    path('assistant/ca/', ca_trois_chiffres,
         name='reporting-assistant-ca'),
    # L5 F7/D15 — paquet du mois pour le comptable (aperçu et ZIP).
    path('paquet-comptable/', paquet_comptable,
         name='reporting-paquet-comptable'),
    path('paquet-comptable/fichier/', paquet_comptable_fichier,
         name='reporting-paquet-comptable-fichier'),
    # L5 D8 — « Le regard du matin » et la liste derrière chacun de ses chiffres.
    path('regard-du-matin/', regard_du_matin, name='reporting-regard-matin'),
    path('regard-du-matin/detail/', regard_du_matin_detail,
         name='reporting-regard-matin-detail'),
    # L5 D9 — « Mes chiffres » : une personne, sans commission ni rang.
    path('mes-chiffres/', mes_chiffres, name='reporting-mes-chiffres'),
    path('mes-chiffres/detail/', mes_chiffres_detail,
         name='reporting-mes-chiffres-detail'),
]
