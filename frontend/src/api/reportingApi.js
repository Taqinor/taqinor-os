import api from './axios'
import { originFrom } from './origin'
import { CHAMP_MOTIF_PASSE_OUTRE, avecPasseOutre } from '../lib/passeOutre'

// Reporting + recherche globale + notifications in-app (lecture seule).
const reportingApi = {
  getDashboard: () => api.get('/reporting/dashboard/'),
  // L5 lot 7 — « Regard du matin » et « Mes chiffres » : la page et la liste
  // DERRIÈRE un chiffre (`detail/?chiffre=`), même période et même portée.
  regardMatin: (params) => api.get('/reporting/regard-du-matin/', { params }),
  regardMatinDetail: (params) => api.get('/reporting/regard-du-matin/detail/', { params }),
  mesChiffres: (params) => api.get('/reporting/mes-chiffres/', { params }),
  mesChiffresDetail: (params) => api.get('/reporting/mes-chiffres/detail/', { params }),
  // L5 F7 — paquet du mois pour le comptable : aperçu, puis le ZIP.
  paquetComptable: (params) =>
    api.get('/reporting/paquet-comptable/', { params, suppressErrorToast: true }),
  paquetComptableFichier: (params) =>
    api.get('/reporting/paquet-comptable/fichier/',
      { params, responseType: 'blob', suppressErrorToast: true }),
  // Recherche transverse : ?q=<terme> → résultats groupés par type.
  search: (q) => api.get('/reporting/search/', { params: { q } }),
  // Cloche de notifications (activités en retard, garanties, impayés).
  getNotifications: (config) => api.get('/reporting/notifications/', config),
  // Tableau de bord valeur du pipeline (par étape, prévision, devis, pertes).
  getPipeline: () => api.get('/reporting/pipeline/'),
  // AANA66 — LA table serveur des probabilités par étape (tout rôle).
  getProbabilitesEtape: () => api.get('/reporting/probabilites-etape/'),
  // Insights (N49/N70/N95/N78/N80) — lecture seule.
  recurringRevenue: () => api.get('/reporting/insights/recurring-revenue/'),
  auditLog: (params) => api.get('/reporting/insights/audit-log/', { params }),
  jobCosting: () => api.get('/reporting/insights/job-costing/'),
  analytics: () => api.get('/reporting/insights/analytics/'),
  // N99 — commissions commerciales (admin). Période optionnelle ?from=&to=.
  commissions: (params) =>
    api.get('/reporting/insights/commissions/', { params }),
  // Export xlsx d'un insight donné (recurring-revenue, audit-log, analytics).
  insightXlsx: (slug, params, sortie) =>
    api.get(`/reporting/insights/${slug}/`,
      { params: { ...(params || {}), export: 'xlsx', sortie }, responseType: 'blob' }),
  // Export .xlsx de la balance âgée (créances par client + tranches d'âge),
  // borné à la société côté serveur. `bucket` : la tranche choisie à l'écran.
  balanceAgeeXlsx: (bucket, sortie) =>
    api.get('/reporting/balance-agee/export/', {
      params: { ...(bucket && bucket !== 'all' ? { bucket } : {}), sortie },
      responseType: 'blob', suppressErrorToast: true,
    }),
  // N32 — Archive documentaire (lecture seule) par client / par chantier.
  getArchiveClient: (id) => api.get(`/reporting/archive/client/${id}/`),
  getArchiveChantier: (id) => api.get(`/reporting/archive/chantier/${id}/`),
  // N84 — Calendrier / agenda. Fenêtre ?from=&to=, filtres ?assignee=&types=.
  getCalendar: (params) => api.get('/reporting/calendar/', { params }),
  rescheduleCalendar: (payload) =>
    api.post('/reporting/calendar/reschedule/', payload),
  // FG6 — URL d'abonnement ICS de l'utilisateur (Google/Outlook). Réponse
  // {token, url}. L'URL .ics est authentifiée par jeton signé (sans session).
  getCalendarSubscription: () =>
    api.get('/reporting/calendar/subscription/'),
  // ASEC82 — régénère le jeton (ASEC45) : l'ancien lien .ics est refusé.
  regenererCalendarSubscription: () => api.post('/reporting/calendar/subscription/'),
  // N85 — Vue carte. Points géolocalisés ; filtres optionnels ?types=&statuts=.
  getGeoPoints: (params) => api.get('/reporting/geo/', { params }),
  // FG91 — Rapports sauvegardés (CRUD). company + owner posés côté serveur.
  listSavedReports: (params) => api.get('/reporting/saved-reports/', { params }),
  createSavedReport: (data) => api.post('/reporting/saved-reports/', data),
  updateSavedReport: (id, data) =>
    api.patch(`/reporting/saved-reports/${id}/`, data),
  deleteSavedReport: (id) => api.delete(`/reporting/saved-reports/${id}/`),
  // APUB41 — coupe le lien public du rapport (idempotent, sans retour).
  couperPartageSavedReport: (id) => api.post(`/reporting/saved-reports/${id}/couper-partage/`),
  // D16 — envoi à la demande, aperçu avant enregistrement, collègues
  // destinataires, anciens abonnements (lecture seule) et cibles par leur nom.
  envoyerMaintenant: (id) => api.post(`/reporting/saved-reports/${id}/envoyer-maintenant/`),
  apercuEnvoi: (params) => api.get('/reporting/saved-reports/apercu/', { params }),
  listDestinataires: () => api.get('/reporting/saved-reports/destinataires/'),
  listAnciensEnvois: () => api.get('/reporting/saved-reports/anciens/'),
  listCiblesTableaux: () => api.get('/core/dashboards/'),
  listCiblesRequetes: () => api.get('/core/saved-queries/'),
  // AANA45 / D-AANA-036-BRANCHER — historique de diffusion des rapports
  // programmés (lecture seule ; ?saved_report=, ?statut=) et KPI achats →
  // paiement (?debut=&fin=, contrats kpi_p2p.json / rapports_programmes.json, envois_rapports.json).
  listEnvoisRapports: (params) => api.get('/reporting/envois-rapports/', { params }),
  kpiP2p: (params) => api.get('/reporting/p2p/kpi/', { params }),
  // NTDMO21 — résumé « Ce que vous avez accompli ce mois-ci » (société démo
  // uniquement, 404 sinon ; contrat demo_resume.json).
  getDemoResume: () => api.get('/reporting/demo-resume/'),
  // FG96 — Config de tableau de bord (par utilisateur / palier de rôle).
  //   listDashboardConfigs → CRUD ; effectiveDashboardConfig → la config
  //   résolue pour l'utilisateur courant (per-user > palier > défaut Python).
  //   company forcée côté serveur.
  listDashboardConfigs: (params) => api.get('/reporting/dashboard-config/', { params }),
  effectiveDashboardConfig: () =>
    api.get('/reporting/dashboard-config/effective/'),
  saveDashboardConfig: (id, data) => id
    ? api.patch(`/reporting/dashboard-config/${id}/`, data)
    : api.post('/reporting/dashboard-config/', data),
  deleteDashboardConfig: (id) =>
    api.delete(`/reporting/dashboard-config/${id}/`),
  // FG94 — Données custom-field pour reporting (group-by, filtres ?cf_<code>=).
  cfGroupBy: (module, code, params) =>
    api.get('/reporting/insights/cf-group-by/', {
      params: { module, code, ...(params || {}) },
    }),
  // WIR101 — export xlsx de la répartition d'un champ personnalisé.
  cfGroupByXlsx: (module, code) =>
    api.get('/reporting/insights/cf-group-by/', {
      params: { module, code, export: 'xlsx' }, responseType: 'blob',
    }),
  // FG97 — Analytiques du Journal.
  // WIR20 — préfixe corrigé : l'endpoint est monté sous `apps.audit.urls`
  // (`/audit/analytics/`), jamais sous `/reporting/` (404 avant ce fix).
  auditAnalytics: (params) =>
    api.get('/audit/analytics/', { params }),
  // FG98 — Cohortes / saisonnalité.
  cohorts: (params) =>
    api.get('/reporting/insights/cohorts/', { params }),
  // FG99 — Rentabilité par segment (admin).
  profitability: (params) =>
    api.get('/reporting/insights/profitability/', { params }),
  // FG29 — Vélocité par étape du pipeline (durée moyenne + leads en attente
  // par étape). Distinct de `sales_velocity` (délai global lead→signature).
  funnelVelocity: () => api.get('/reporting/pipeline/velocity/'),
  // ARC40 — KPI fédérés : tuiles agrégées des providers `kpi_providers`
  // déclarés par les modules actifs (rh/paie/contrats/compta…).
  kpiFederes: () => api.get('/reporting/reports/kpi-federes/'),
  // QJ18 — Tableau de bord commercial (entonnoir, vélocité, classement).
  commercialDashboard: (params) =>
    api.get('/reporting/commercial/dashboard/', { params }),
  // QJ19 — Win/loss par canal/source + top motifs de perte.
  winLossBySource: (params) =>
    api.get('/reporting/commercial/win-loss-by-source/', { params }),
  // XKB1/ZCTR7-9 — Boîte d'approbations centralisée (5 sources : automation,
  // contrats, ged, installations, workflow), UNFILTRÉE par défaut.
  // ?source=/?categorie=, ?priorite=, ?trier=urgence|anciennete|montant.
  approbationsEnAttente: (params, config) =>
    api.get('/reporting/approbations-en-attente/', { params, ...config }),
  deciderApprobation: (source, id, decision, motif) =>
    api.post('/reporting/approbations-en-attente/decider/', {
      source, id, decision, motif,
    }),
  // L5 H7 — le Directeur sur SA demande : notre dialogue a déjà demandé le motif
  // (obligatoire ici), l'accord de passe-outre part donc d'emblée.
  deciderMaDemande: (source, id, decision, motif) =>
    api.post('/reporting/approbations-en-attente/decider/', {
      source, id, decision, motif, [CHAMP_MOTIF_PASSE_OUTRE]: motif,
    }, avecPasseOutre()),
  // L5 H8 — approbation encore en attente quand l'écran se ferme : la requête
  // doit survivre à la page, ce qu'axios (XHR) ne permet pas. Même
  // authentification (cookies httpOnly) ; session expirée : le client axios,
  // qui la renouvelle, reprend la main.
  approuverEnQuittant: async (source, id) => {
    const corps = { source, id, decision: 'approuver', motif: '' }
    const chemin = '/reporting/approbations-en-attente/decider/'
    const res = await fetch(`${originFrom(import.meta.env.VITE_API_URL)}/api/django${chemin}`, {
      method: 'POST',
      credentials: 'include',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corps),
    })
    if (res.status === 401) return api.post(chemin, corps)
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      throw Object.assign(new Error('Envoi refusé.'), { response: { status: res.status, data } })
    }
    return res
  },
  // L5 H10 — la fiche ; 404 traité par l'écran (aucun message global).
  ficheApprobation: (source, id) =>
    api.get(`/reporting/approbations-en-attente/${source}/${id}/`, { suppressErrorToast: true }),
  // Demande de complément (demandes libres).
  complementApprobation: (id, motif) =>
    api.post('/reporting/approbations-en-attente/complement/', { id, motif }),
  deciderApprobationsEnMasse: (items, decision, motif) =>
    api.post('/reporting/approbations-en-attente/decider-en-masse/', {
      items, decision, motif,
    }),
  // XPLT6 — CRUD des alertes de seuil sur KPI agrégés.
  listKpiAlertes: (params) => api.get('/reporting/kpi-alertes/', { params }),
  createKpiAlerte: (data) => api.post('/reporting/kpi-alertes/', data),
  updateKpiAlerte: (id, data) => api.patch(`/reporting/kpi-alertes/${id}/`, data),
  deleteKpiAlerte: (id) => api.delete(`/reporting/kpi-alertes/${id}/`),
  // XPLT22 — classeur léger embarqué (mini-spreadsheet BI, données live).
  listClasseurs: (params) => api.get('/reporting/classeurs/', { params }),
  getClasseur: (id) => api.get(`/reporting/classeurs/${id}/`),
  createClasseur: (data) => api.post('/reporting/classeurs/', data),
  updateClasseur: (id, data) => api.patch(`/reporting/classeurs/${id}/`, data),
  deleteClasseur: (id) => api.delete(`/reporting/classeurs/${id}/`),
  rafraichirClasseur: (id) => api.get(`/reporting/classeurs/${id}/rafraichir/`),
  // XSAV8 — conformité SLA + KPI SAV avancés.
  savSlaInsight: (params) => api.get('/reporting/insights/sav-sla/', { params }),
  // WIR102 — analytique SAV : pivot tickets (technicien×statut), coût interne
  // moyen (permission prix_achat_voir), taux d'attache contrat (YSERV10).
  savTicketsPivot: (params) =>
    api.get('/reporting/insights/sav-tickets-pivot/', { params }),
  savTicketsCoutMoyen: () =>
    api.get('/reporting/insights/sav-tickets-cout-moyen/'),
  savTauxAttache: (params) =>
    api.get('/reporting/insights/sav-taux-attache/', { params }),
  // XFSM16 — analytics field service consolidés (FTF, MTTR, ponctualité…).
  fieldServiceReport: (params) => api.get('/reporting/reports/field/', { params }),
  // XFSM17 — scorecard coaching par technicien vs moyenne équipe.
  technicienScorecard: (params) =>
    api.get('/reporting/insights/technicien-scorecard/', { params }),
  // PACT146/NTEXT10 — définitions de rapport CROISÉ sauvegardées (report
  // builder) : CRUD + rejeu. `executer` renvoie `{rows}` — et `{rows, pivot}`
  // quand la définition porte un `pivot_spec` (croisement fait par le serveur,
  // `core.pivot.build_pivot`, jamais recalculé à l'écran).
  listRapportDefinitions: (params) => api.get('/reporting/rapport-definitions/', { params }),
  createRapportDefinition: (data) =>
    api.post('/reporting/rapport-definitions/', data),
  updateRapportDefinition: (id, data) =>
    api.patch(`/reporting/rapport-definitions/${id}/`, data),
  deleteRapportDefinition: (id) =>
    api.delete(`/reporting/rapport-definitions/${id}/`),
  executerRapportDefinition: (id) =>
    api.post(`/reporting/rapport-definitions/${id}/executer/`),
  // WIR253/NTEXT11 — export fichier (csv|xlsx) de la définition rejouée.
  // xlsx peut renvoyer 503 si openpyxl est indisponible sur le serveur —
  // l'appelant lit le detail via un blob d'erreur (`messageErreurBlob`).
  exportRapportDefinition: (id, format, sortie) =>
    api.get(`/reporting/rapport-definitions/${id}/export/`, {
      params: { format, sortie }, responseType: 'blob',
    }),

  // WIR22 — contrôle d'intégrité inter-documents (YSERV13) : anomalies
  // détectées AUJOURD'HUI, sans attendre la notification Beat hebdomadaire
  // ni lire les logs serveur. Réservé responsable/admin (backend).
  integriteInsight: () => api.get('/reporting/insights/integrite/'),

  // L5 H1 — ce qui attend ce compte (bande « À traiter » de l'accueil).
  aTraiter: () => api.get('/reporting/a-traiter/'),
}

export default reportingApi
