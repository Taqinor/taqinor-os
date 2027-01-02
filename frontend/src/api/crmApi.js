import api from './axios'
import { dedupeInFlight } from '../lib/thunkHelpers.js'

const crmApi = {
  // VX55 — `config` optionnel (ex. { signal }) pour l'annulation
  // AbortController câblée depuis les thunks (createAsyncThunk {signal}).
  getClients: (params, config) => api.get('/crm/clients/', { params, ...config }),
  getClient: (id) => api.get(`/crm/clients/${id}/`),
  // QC1 — autocomplete entreprise sur les données PROPRES de la société
  // (clients + fournisseurs + leads, recherche floue nom/ICE, scopée société).
  searchClients: (q) => api.get('/crm/clients/search/', { params: { q } }),
  createClient: (data) => api.post('/crm/clients/', data),
  updateClient: (id, data) => api.put(`/crm/clients/${id}/`, data),
  patchClient: (id, data, config) => api.patch(`/crm/clients/${id}/`, data, config),
  deleteClient: (id) => api.delete(`/crm/clients/${id}/`),
  exportClientsXlsx: (ids) =>
    api.post('/crm/clients/export-xlsx/', { ids }, { responseType: 'blob' }),
  // FG26 — RGPD : bundle d'accès du sujet (lecture, responsable/admin) et
  // anonymisation irréversible des PII (admin uniquement, côté serveur).
  clientDataExport: (id) => api.get(`/crm/clients/${id}/data-export/`),
  anonymizeClient: (id) => api.post(`/crm/clients/${id}/anonymize/`),
  // XSAL9 — rollup CA groupe (société mère + filiales, récursif).
  getClientConsolidation: (id) => api.get(`/crm/clients/${id}/consolidation/`),
  // NTCRM14/15 — comptes dormants : au moins un devis/facture passé, aucune
  // activité (devis/facture/LeadActivity/PointContact) depuis `seuil` jours.
  getComptesDormants: (seuil) =>
    api.get('/crm/clients/dormants/', { params: seuil ? { seuil } : {} }),
  // NTCRM15 — bouton one-click « créer une activité de relance » du widget
  // comptes dormants (journalise une note sur le lead le plus récent lié).
  relancerDormance: (clientId) =>
    api.post(`/crm/clients/${clientId}/relancer-dormance/`),
  // NTCRM29 — widget « portefeuille de comptes » : comptes du commercial
  // connecté (owner via leads liés), triés par score d'engagement croissant.
  getMonPortefeuille: () => api.get('/crm/clients/mon-portefeuille/'),

  // Leads / opportunities
  // VX55 — même `config` optionnel (signal d'annulation) que getClients.
  getLeads: (params, config) => api.get('/crm/leads/', { params, ...config }),
  // L5F-299 — les nombres de la liste, comptés par le serveur.
  leadCompteurs: (params, config) => api.get('/crm/leads/compteurs/', { params, ...config }),
  getLead: (id, config) => api.get(`/crm/leads/${id}/`, config),
  createLead: (data) => api.post('/crm/leads/', data),
  updateLead: (id, data, config) => (config
    ? api.patch(`/crm/leads/${id}/`, data, config)
    : api.patch(`/crm/leads/${id}/`, data)),
  // Garde serveur du « Devis auto » : 200 {ok:true} si le lead est prêt, 400 {detail:'Manque : …'} sinon. Plus aucun
  // écran ne l'appelle (la fiche lit `lead.devis_auto`) : à retirer AVEC la route du serveur (L5F-157, D-ACRM-6).
  checkDevisAuto: (id) => api.post(`/crm/leads/${id}/devis-auto/`),
  // Archivage réversible (Commerciale) + suppression RÉVERSIBLE (admin, VX96 :
  // soft-delete + corbeille 30 min). `deleteLead` renvoie { corbeille_id } ;
  // `restaurerCorbeille` annule la suppression via le TrashViewSet partagé.
  archiverLead: (id) => api.post(`/crm/leads/${id}/archiver/`),
  restaurerLead: (id) => api.post(`/crm/leads/${id}/restaurer/`),
  deleteLead: (id) => api.delete(`/crm/leads/${id}/`),
  restaurerCorbeille: (corbeilleId) =>
    api.post(`/core/corbeille/${corbeilleId}/restaurer/`),
  getHistoriqueLead: (id) => api.get(`/crm/leads/${id}/historique/`),
  // ALEA50 — note chatter manuelle (même route que le compositeur du fil) :
  // « Demander au responsable » nomme les postes C&I sans prix.
  noterLead: (id, body) => api.post(`/crm/leads/${id}/noter/`, { body }),
  // CRX37 — jalons du cycle de vie des devis du lead (envoyé / ouvert / signé /
  // refusé), fusionnés dans la timeline par `TimelineTab`. Réponse
  // `{ results: [{ id, kind: 'devis_*', body, created_at, devis_id, reference,
  // user_nom, pinned }] }` — contrat committé dans
  // `apps/crm/contract_samples/lead_jalons_devis.json`.
  getLeadJalonsDevis: (id) => api.get(`/crm/leads/${id}/jalons-devis/`),
  // AGR517 — réalisations de pompage proches d'un lead agricole (lecture
  // seule). Contrat : `apps/crm/contract_samples/lead_references_proches.json`.
  getLeadReferencesProches: (id) => api.get(`/crm/leads/${id}/references-proches/`),
  // WIR227/QJ25 — contour OSM du bâtiment épinglé (roof_views.lead_roof_footprint) :
  // { polygon: [{lat,lng}, ...], source: 'osm' } ou polygon vide + `message` FR
  // (« Aucun bâtiment trouvé… ») quand Overpass ne renvoie rien — jamais une
  // erreur bloquante, l'atelier toiture retombe sur le tracé manuel.
  getRoofFootprint: (id) => api.get(`/crm/leads/${id}/roof-footprint/`),
  // ACAL421 (décision fondateur du 21/11 : tâche de fond) — la même recherche hors requête :
  // POST → 202 { job_id, statut: 'en_cours' }, puis GET du statut (en_cours | pret | refus nommé).
  // Contrat : `apps/crm/contract_samples/lead_emprise_recherche.json`.
  lancerRechercheEmprise: (id) => api.post(`/crm/leads/${id}/roof-footprint/recherche/`, {}),
  getRechercheEmprise: (jobId) => api.get(`/crm/leads/roof-footprint/recherche/${jobId}/`),
  // VT12/VT13 — texture du toit CALÉE du lead (dernière visite terrain
  // VALIDÉE) : {visite_id, url, texture_calage} — les TROIS clés à null quand
  // il n'y a rien à montrer (jamais un 404). L'atelier 3D et la fiche lead
  // peignent le toit réel sans rien connaître du module visite. Contrat :
  // apps/crm/contract_samples/lead_photo_toit.json.
  getLeadPhotoToit: (id) => api.get(`/crm/leads/${id}/photo-toit/`),
  // NTMOB4 — file de relance du jour (FG31/VX83, crm.selectors.relances_du_jour).
  // ?scope=overdue|today|week (défaut today). {count, results:[Lead]}.
  // `config` optionnel (NTMOB19) : permet à un widget d'arrière-plan de
  // passer `suppressErrorToast` sans forker l'appel.
  getRelances: (params, config) => api.get('/crm/leads/relances/', { params, ...config }),
  // RELANCE FOUNDATION — file « Relances du jour » (plan structuré multi-
  // touches, distincte de getRelances ci-dessus qui liste des LEADS via leur
  // relance_date unique) : ici la granularité est l'ÉTAPE de cadence.
  // ?scope=overdue|today|all (défaut today) + ?owner=<id>. {count, results}.
  getRelanceEtapesDues: (params, config) =>
    api.get('/crm/relance-etapes/', { params, ...config }),
  // MRY30/MRY31 — file « Suivi des relances » : TOUS statuts, `due_date` dans
  // [date_debut, date_fin] (62 j max), portée via le lead, `resume` compté
  // serveur AVANT le filtre `statut`. `params` OBLIGATOIRES `date_debut`/
  // `date_fin` (YYYY-MM-DD, Africa/Casablanca) + `owner`/`statut` optionnels.
  // Forme : `contract_samples/relance_etapes_suivi.json` (PACT10).
  getRelanceEtapesSuivi: (params) =>
    api.get('/crm/relance-etapes/suivi/', { params }),
  // Initialise (à la demande) le plan de relance d'un lead à partir de la
  // cadence par défaut de la société — idempotent PAR CADENCE (ré-appel = pas
  // de doublon). MRY15 — `payload` optionnel `{cadence}` (contact/après
  // devis/réveil), défaut serveur = 'contact'. CAD51 — `config` optionnel
  // (`suppressErrorToast`) : le 409 « confirmation requise » n'est pas une
  // erreur à toaster, l'écran l'affiche (contrat lead_relance_initialiser).
  initialiserRelance: (leadId, payload, config) =>
    api.post(`/crm/leads/${leadId}/relance/initialiser/`, payload || {}, config),
  // MRY15 — frise de la fiche lead : TOUTES les étapes du lead (tous statuts,
  // toutes cadences), tri serveur cadence puis ordre (`?lead=` de MRY5).
  getRelanceEtapesLead: (leadId) =>
    api.get('/crm/relance-etapes/', { params: { lead: leadId, scope: 'lead' } }),
  // Texte préparé de la PREMIÈRE touche d'un lead (WhatsApp de la fiche
  // d'exemple). La liste des touches d'un lead arrive entière
  // (`RelanceEtapeViewSet.pagination_class = None`) : un seul appel suffit.
  // Prise en main (A3-09) — la fiche d'exemple a-t-elle une touche à faire sur
  // la période ? `suivi/` sert sa liste calculée entière (ENF15, jamais paginée).
  aToucheExempleAFaire: (params) =>
    api.get('/crm/relance-etapes/suivi/', { params })
      .then(({ data }) => (data.results ?? []).some((t) => t.exemple && t.statut === 'a_faire')),
  getMessagePremiereTouche: (leadId) =>
    api.get('/crm/relance-etapes/', { params: { lead: leadId, scope: 'lead' } })
      .then(({ data }) => api.get(`/crm/relance-etapes/${data.results[0].id}/message/`)),
  // MRY9/MRY15 — arrête la ou les cadences en cours du lead. `motif`
  // OBLIGATOIRE côté serveur (400 sinon) ; `cadences` optionnel (liste).
  // CADV35 — le client d'un lead au Froid recontacte (`lead_recontact.json`).
  recontacterLead: (leadId, payload, config) => api.post(`/crm/leads/${leadId}/recontact/`, payload, config),
  arreterCadence: (leadId, payload) =>
    api.post(`/crm/leads/${leadId}/relance/arreter/`, payload),
  // MRY14 — `payload` accepte soit une simple note (compat historique), soit
  // l'objet complet {note?, outcome?, body?, rappel_le?, rappel_heure?} du
  // mini-formulaire « Fait » (MRY10 : `outcome` déclenche les règles d'arrêt
  // de MRY9, `rappel_le`/`rappel_heure` reportent la touche suivante).
  // SUIVI-BLOCAGE (30/09/2026) — `suppressErrorToast` : ces gestes sont gérés
  // LOCALEMENT par la ligne (refus sous le champ fautif, rôle, réseau) et par
  // ses parents ; le toast générique du pont axios (« Une erreur est
  // survenue. ») venait EN PLUS et masquait le message exact.
  marquerRelanceEtapeFait: (id, payload) => {
    const body = typeof payload === 'string'
      ? (payload ? { note: payload } : {})
      : (payload || {})
    return api.post(`/crm/relance-etapes/${id}/fait/`, body, { suppressErrorToast: true })
  },
  marquerRelanceEtapeSautee: (id, note) =>
    api.post(`/crm/relance-etapes/${id}/sauter/`, note ? { note } : {},
      { suppressErrorToast: true }),
  // RLC2 — le journal « ce qui s'est passé » du plan de relance d'un lead +
  // son état courant en une phrase. LECTURE PURE (le sélecteur serveur n'écrit
  // rien). Forme : `contract_samples/journal_relance.json` (PACT10).
  getJournalRelance: (leadId) =>
    api.get('/crm/relance-etapes/journal/', { params: { lead: leadId } }),
  // RLC1 — annule une touche traitée par erreur (< 24 h) : elle redevient à
  // faire à son échéance d'origine et les effets encore défaisables de son
  // issue sont retirés. Refus motivé en 400 `{erreurs: {champ: message}}` —
  // la fenêtre de 24 h, comme toutes les règles, est tranchée SERVEUR.
  annulerRelanceEtape: (id) =>
    api.post(`/crm/relance-etapes/${id}/annuler/`),
  // MRY13 — message rendu côté serveur (forme `relance_etape_message`) : lu
  // AVANT ouverture de WhatsApp (aperçu), jamais un envoi.
  // CAD-A — `cle` (facultative) : le texte de RÉPONSE convenu (`stop_contact`,
  // `rappel_plus_tard`) rendu pour le client de cette touche, même forme.
  getRelanceEtapeMessage: (id, cle) => (cle
    ? api.get(`/crm/relance-etapes/${id}/message/`, { params: { cle } })
    : api.get(`/crm/relance-etapes/${id}/message/`)),
  // MRY13 — LE CLIC qui ouvre WhatsApp : marque la touche faite côté serveur
  // (jamais d'envoi réseau — décision D5).
  whatsappRelanceEtape: (id) => api.post(`/crm/relance-etapes/${id}/whatsapp/`),
  // CAD178 — LE CLIC qui compose l'appel (`tel:`) : n'écrit rien sur la
  // touche ni sur le lead, compte seulement le geste par famille d'appareil
  // pour `mesure_cadence`. Best-effort côté écran (jamais bloquant pour
  // l'appel — voir `RelanceEtapeRow.appeler`).
  appelerRelanceEtape: (id) =>
    api.post(`/crm/relance-etapes/${id}/appel-compose/`),
  // MRY10 — reporte cette touche (et décale les suivantes du même delta).
  // F1 (2026-09) — forme SÛRE `{rappel_le, rappel_heure}` ancrée Casablanca
  // CÔTÉ SERVEUR (`RelanceEtapeViewSet.reporter` → `_parse_rappel`, comme
  // `marquerRelanceEtapeFait` ci-dessus) : jamais un `due_at` calculé côté
  // écran depuis le fuseau du NAVIGATEUR (incident — l'heure demandée par
  // l'agent dérivait de son fuseau local, pas de Casablanca).
  // CAD26 — `mode: 'veille'` (facultatif) : « Mettre en veille jusqu'au… »
  // au lieu du décalage historique ; absent, le corps est inchangé.
  // L5F-297 — `note` (facultative, 500 caractères au plus, refus 400
  // `erreurs.note`) ; vide, le corps est inchangé.
  reporterRelanceEtape: (id, { rappel_le, rappel_heure, mode, note }) =>
    api.post(`/crm/relance-etapes/${id}/reporter/`, {
      rappel_le, rappel_heure, ...(mode ? { mode } : {}), ...(note ? { note } : {}),
    }, { suppressErrorToast: true }),
  // Employés assignables (id, username, poste, avatar_url) — ouvert à la
  // Commerciale (le sélecteur de responsable doit marcher pour elle aussi).
  getAssignableUsers: (params) => api.get('/crm/assignable-users/', { params }),
  // Actions EN MASSE sur une sélection de leads (liste + kanban). Le corps
  // porte {ids, action, …paramètres} ; la règle métier vit côté serveur.
  // Passe-outre du directeur : `config` porte l'en-tête au rejeu d'un lot.
  bulkLeads: (payload, config) => api.post('/crm/leads/bulk/', payload, config),
  // « Déléguer mes dossiers » (17/11/2026) — contrat `lead_deleguer.json` :
  // GET = l'aperçu (dossiers / étapes ouvertes / en retard), POST = l'écriture.
  apercuDelegation: (params) => api.get('/crm/leads/deleguer/', { params }),
  deleguerDossiers: (payload) => api.post('/crm/leads/deleguer/', payload),
  // « Liste froide » du cockpit (17/11/2026) — contrat `liste_froide.json` :
  // GET = l'état de l'appelant, POST `{ nombre }` = prendre ces dossiers.
  getListeFroide: () => api.get('/crm/leads/liste-froide/'),
  prendreListeFroide: (nombre) => api.post('/crm/leads/liste-froide/', { nombre }),
  // Export Excel (.xlsx) d'une sélection — réponse binaire (blob).
  exportLeadsXlsx: (ids) =>
    api.post('/crm/leads/export-xlsx/', { ids }, { responseType: 'blob' }),
  // Contrôle pré-création/édition des doublons par téléphone/email (société
  // côté serveur). Avertissement NON bloquant dans le formulaire de lead.
  checkDuplicates: (params) => api.get('/crm/leads/check-duplicates/', { params }),
  // MRY30/MRY33 — placement des anciens leads dans les cadences du moteur de
  // relances (décision fondateur 06/09/2026). `{apply: false}` = APERÇU,
  // n'écrit rien ; `{apply: true, limite}` = applique PAR LOTS (`limite`
  // leads, défaut serveur 40) et renvoie le même rapport avec `applique` +
  // `restants` (perf, incident du 07/09 — timeout axios 20 s). `limite` omise
  // du corps quand `undefined` (aperçu). Forme :
  // `contract_samples/placement_anciens_leads.json` (PACT10) — carte Cockpit
  // `PlacementAnciensLeadsCard.jsx`.
  placerAnciensLeads: ({ apply, limite } = {}) => {
    const corps = { apply }
    if (limite !== undefined) corps.limite = limite
    // Aperçu/lot sur des centaines de dossiers : plus long que le timeout global
    // de 20 s (VX55) — 90 s pour CET appel seulement (mesuré 24 s en prod le 07/09
    // avant la mise en cache des fenêtres d'appel).
    return api.post('/crm/leads/placement-cadences/', corps, { timeout: 90000 })
  },
  // VREF — statut d'une ville tapée + villes ERP proches (PUR, n'écrit
  // rien) : {ville, gps_lat?, gps_lng?} → {statut, ville_canonique,
  // candidats, position, proches}. Écran « Vérifier la ville ».
  villeStatut: (data) => api.post('/crm/leads/ville-statut/', data, { timeout: 20000 }),
  // GPS7 — résolveur GPS PUR (n'écrit rien) : {lien} (lien Google Maps,
  // liens courts inclus — résolus côté serveur) OU {adresse, ville}.
  // Renvoie {gps_lat, gps_lng, precision: 'lien'|'adresse'|'ville'} ;
  // l'écran remplit les champs et l'enregistrement normal persiste.
  resoudreGps: (data) => api.post('/crm/leads/resoudre-gps/', data, { timeout: 20000 }),
  // XSAL8 — scan de carte de visite (photo) → pré-remplissage du lead
  // express. Ne crée jamais de lead ; renvoie {nom, prenom, societe,
  // telephone, email, doublons}. 503 si l'OCR n'est pas configuré (clé absente).
  scanCarteVisite: (file) => {
    const form = new FormData()
    form.append('file', file)
    return api.post('/crm/leads/scan-carte/', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
  // Doublons + fusion de leads (sans perte).
  getLeadDuplicates: (id) => api.get(`/crm/leads/${id}/duplicates/`),
  // Atelier doublons : tous les clusters de la société (survivant suggéré).
  // L5F-168 — la recherche compare toutes les fiches (12 à 14 s mesurées) : plus long que les
  // 20 s communes ; deux demandes identiques en même temps (pastille, fenêtre) n'en font qu'une.
  getDoublons: (params) => dedupeInFlight(`crm/doublons:${JSON.stringify(params ?? {})}`,
    () => api.get('/crm/leads/doublons/', { params, timeout: 90000 })),
  mergeLeads: (id, others) => api.post(`/crm/leads/${id}/merge/`, { others }),
  // Envoyer par WhatsApp : construit un lien wa.me prêt à envoyer pour un ou
  // plusieurs devis du lead (le commercial appuie lui-même sur Envoyer).
  // QJR538 — c'est le COMMIT (marque les devis envoyés) : appelé par
  // « Ouvrir WhatsApp » seulement, jamais pour remplir l'aperçu.
  whatsappDevis: (id, payload) =>
    api.post(`/crm/leads/${id}/whatsapp-devis/`, payload),
  // AGR535 (contrat lead_resume_associe.json) — PRÉPARE le lien WhatsApp du
  // résumé de la proposition pour l'associé (contact secondaire) ; n'envoie
  // rien. Corps {devis_id, accord_client, langue?}. 400 nommant le champ.
  resumeAssocie: (id, payload, config) =>
    api.post(`/crm/leads/${id}/resume-associe/`, payload, config),
  // QJR590 (contrat lead_client_ecart.json) — « Mettre à jour la fiche client ».
  synchroniserClient: (id) => api.post(`/crm/leads/${id}/synchroniser-client/`),
  // QJR538 (contrat whatsapp_devis_apercu.json) — APERÇU sans aucun effet.
  whatsappDevisApercu: (id, payload) =>
    api.post(`/crm/leads/${id}/whatsapp-devis-apercu/`, payload),
  // FG30 — Interaction typée (appel/email) dans le chatter du lead.
  logInteraction: (id, payload) =>
    api.post(`/crm/leads/${id}/log-interaction/`, payload),
  // FG36 — Modèles de messages WhatsApp/SMS.
  getMessageTemplates: (params) => api.get('/crm/message-templates/', { params }),
  getMessageTemplate: (id) => api.get(`/crm/message-templates/${id}/`),
  saveMessageTemplate: (id, data) =>
    id ? api.patch(`/crm/message-templates/${id}/`, data)
       : api.post('/crm/message-templates/', data),
  deleteMessageTemplate: (id) => api.delete(`/crm/message-templates/${id}/`),
  renderMessageTemplate: (id, payload) =>
    api.post(`/crm/message-templates/${id}/render/`, payload),

  // Listes gérées (Paramètres → CRM).
  getTags: (params) => api.get('/crm/tags/', { params }),
  saveTag: (id, data) => id ? api.patch(`/crm/tags/${id}/`, data) : api.post('/crm/tags/', data),
  deleteTag: (id) => api.delete(`/crm/tags/${id}/`),
  getMotifsPerte: (params) => api.get('/crm/motifs-perte/', { params }),
  saveMotifPerte: (id, data) => id ? api.patch(`/crm/motifs-perte/${id}/`, data) : api.post('/crm/motifs-perte/', data),
  deleteMotifPerte: (id) => api.delete(`/crm/motifs-perte/${id}/`),
  // Canaux / sources de lead gérés (Paramètres → CRM). 'site_web' est protégé.
  getCanaux: (params) => api.get('/crm/canaux/', { params }),
  saveCanal: (id, data) => id ? api.patch(`/crm/canaux/${id}/`, data) : api.post('/crm/canaux/', data),
  deleteCanal: (id) => api.delete(`/crm/canaux/${id}/`),

  // N98 — parrainage / programme de recommandation.
  getParrainages: (params) => api.get('/crm/parrainages/', { params }),
  saveParrainage: (id, data) => id
    ? api.patch(`/crm/parrainages/${id}/`, data)
    : api.post('/crm/parrainages/', data),
  deleteParrainage: (id) => api.delete(`/crm/parrainages/${id}/`),
  parrainageStats: () => api.get('/crm/parrainages/stats/'),

  // FG204 — journal multi-touch du lead (timeline + résumé d'attribution).
  getLeadPointsContact: (id) => api.get(`/crm/leads/${id}/points-contact/`),
  // FG38 — correspondance lead ↔ client existant (retour client / doublon).
  getLeadClientMatch: (id) => api.get(`/crm/leads/${id}/client-match/`),
  // FG34 — ROI agrégé par canal / campagne UTM (surface consultative).
  getRoiSources: (params) => api.get('/crm/leads/roi-sources/', { params }),
  // FG28 — leads NEW non contactés au-delà du SLA société.
  // `resume=1` : nombre, ids et premières lignes, sans les fiches.
  getSlaBreach: () => api.get('/crm/leads/sla-breach/', { params: { resume: 1 } }),
  // FG39 — objectifs commerciaux : atteinte (réalisé vs cible).
  getObjectifsAttainment: (params) =>
    api.get('/crm/objectifs/attainment/', { params }),
  getObjectifAttainment: (id) => api.get(`/crm/objectifs/${id}/attainment/`),
  // Cockpit d'équipe (28/10/2026) : contrat crm/contract_samples/cockpit_equipe.json.
  getCockpitEquipe: (params) => api.get('/crm/cockpit-equipe/', { params }),
  saveObjectif: (id, data) =>
    id ? api.patch(`/crm/objectifs/${id}/`, data) : api.post('/crm/objectifs/', data),
  deleteObjectif: (id) => api.delete(`/crm/objectifs/${id}/`),
  // MRY29 — panneau KPI du Cockpit : premier contact (forme
  // `kpi_premier_contact`) + bilan des cadences (forme `kpi_cadences`).
  // `?jours=` (défaut 30 côté serveur). `null` partout quand le dénominateur
  // est 0 — jamais un 0 % inventé.
  getKpiPremierContact: (params) =>
    api.get('/crm/leads/kpi-premier-contact/', { params }),
  getKpiCadences: (params) => api.get('/crm/leads/kpi-cadences/', { params }),
  // PARAM-CADENCE (décision fondateur 25/09/2026) — les trois compteurs de
  // la chaîne appel → visite → devis → suivi (« joints sans devis »,
  // « visites à venir », « devis à préparer »), PERSONNELS (même portée que
  // la file du jour). Forme `chaine_commerciale` (contrat committé
  // `apps/crm/contract_samples/chaine_commerciale.json`, PACT10). Aucun
  // paramètre — le serveur dérive le commercial de `request.user`.
  getChaineCommerciale: () => api.get('/crm/relance-etapes/chaine-commerciale/'),
  // COCKPIT-CONTRÔLE (fondateur, 30/09/2026) — le bloc « Contrôle du suivi » :
  // verdict, frise d'un jour par case, exceptions de l'instant, détail par type
  // d'étape, premier contact, résultats. `params` : `jours` ∈ {7, 14, 30}
  // (défaut serveur 14) + `owner` (identifiant d'un responsable de lead,
  // facultatif — sans lui, toute la portée). Forme `controle_suivi` (contrat
  // committé `apps/crm/contract_samples/controle_suivi.json`, PACT10). Lisible
  // par TOUS les rôles (transparence) ; 400 `{erreurs: {jours|owner}}`.
  getControleSuivi: (params) =>
    api.get('/crm/relance-etapes/controle/', { params }),
  // CAD87/CAD100 — les trois mesures maison à côté de CKP3 : taux de joint
  // par (ordre de touche × canal × heure × jour de semaine), signatures par
  // nombre de touches consommées, part WhatsApp-seulement/darija. Forme
  // `mesure_cadence` (contrat committé `apps/crm/contract_samples/
  // mesure_cadence.json`, PACT10). `?jours=` (défaut serveur 90, [1, 365]).
  // LECTURE SEULE — aucun seuil/couleur, le jugement reste humain.
  getMesureCadence: (params) =>
    api.get('/crm/leads/mesure-cadence/', { params }),

  // QJ20 — Rendez-vous (visites commerciales/techniques).
  getAppointments: (leadId, params) => api.get('/crm/appointments/', { params: { lead: leadId, ...params } }),
  createAppointment: (data) => api.post('/crm/appointments/', data),
  updateAppointment: (id, data) => api.patch(`/crm/appointments/${id}/`, data),
  deleteAppointment: (id) => api.delete(`/crm/appointments/${id}/`),
  // VX245(a) — `.ics` d'événement unique pour CE rendez-vous (blob : le
  // téléchargement authentifié passe par axios, jamais un `<a href>` brut
  // qui n'enverrait pas le jeton Bearer).
  getAppointmentIcs: (id) =>
    api.get(`/crm/appointments/${id}/ics/`, { responseType: 'blob' }),
  // VX245(b) — aperçu du message de confirmation WhatsApp (date/heure +
  // lien .ics) ; n'envoie RIEN, ouvre wa.me seulement après confirmation.
  confirmerAppointmentWhatsapp: (id) =>
    api.post(`/crm/appointments/${id}/confirmer-whatsapp/`),

  // ZSAL2 — Plans d'activité (checklists commerciales applicables en un clic).
  getPlansActivite: (params) => api.get('/crm/plans-activite/', { params }),
  appliquerPlanActivite: (leadId, planId) =>
    api.post(`/crm/leads/${leadId}/appliquer-plan/`, { plan_id: planId }),

  // ZSAL3 — Tableau de bord « Mes équipes ».
  getEquipesStatistiques: () => api.get('/crm/equipes/statistiques/', { suppressErrorToast: true }),
  // ZSAL3 — Équipes commerciales (admin CRUD, Paramètres → CRM).
  getEquipes: (params) => api.get('/crm/equipes/', { params }),
  saveEquipe: (id, data) =>
    id ? api.patch(`/crm/equipes/${id}/`, data) : api.post('/crm/equipes/', data),
  deleteEquipe: (id) => api.delete(`/crm/equipes/${id}/`),

  // Attribution des leads par le responsable d'équipe (27/10/2026).
  getDispatch: () => api.get('/crm/dispatch/'),
  attribuerLead: (leadId, owner) =>
    api.post(`/crm/dispatch/${leadId}/attribuer/`, { owner }),
  // Réglages d'attribution d'une équipe (responsable, directeur commercial, Direction/Admin).
  saveReglagesDispatch: (equipeId, data) => api.patch(`/crm/dispatch/reglages/${equipeId}/`, data),
  // CADV104 — permanences d'équipe (demi-journée, week-end compris) proposées en premier.
  getPermanences: (equipeId, params) => api.get(`/crm/dispatch/permanences/${equipeId}/`, { params }),
  savePermanences: (equipeId, data) => api.put(`/crm/dispatch/permanences/${equipeId}/`, data),
  // CADV33 — journal des changements de cadence (repères de la courbe hebdomadaire).
  getExperiencesCadence: (params) => api.get('/crm/experiences-cadence/', { params }),
  creerExperienceCadence: (data) => api.post('/crm/experiences-cadence/', data),
  majExperienceCadence: (id, data) => api.patch(`/crm/experiences-cadence/${id}/`, data),
  getReglesAttribution: (equipe, params = {}) =>
    api.get('/crm/regles-attribution/', { params: { equipe, ...params } }),
  saveRegleAttribution: (id, data) =>
    id ? api.patch(`/crm/regles-attribution/${id}/`, data) : api.post('/crm/regles-attribution/', data),
  deleteRegleAttribution: (id) => api.delete(`/crm/regles-attribution/${id}/`),

  // ZSAL4 — Conversion lead → client explicite (nouveau / lier / aucun).
  convertirLeadEnClient: (leadId, payload) =>
    api.post(`/crm/leads/${leadId}/convertir-client/`, payload),

  // ZSAL6 — Rapport d'attribution des leads (par commercial + par source).
  getAttributionLeads: (params) =>
    api.get('/crm/rapports/attribution/', { params }),

  // QX16 — Payloads leads site web (« jamais perdre un lead ») : rejeu des
  // captures dont le mapping a échoué ou qui n'ont jamais été rattachées.
  getWebsiteLeadPayloads: (params) =>
    api.get('/crm/website-lead-payloads/', { params }),
  replayWebsiteLeadPayload: (id) =>
    api.post(`/crm/website-lead-payloads/${id}/replay/`),

  // LB48/LB49 — vues enregistrées DE COMPTE (plus jamais localStorage) : la
  // liste vit sur le serveur (par user+company), la n°1 (rank 0) est la vue
  // par défaut appliquée à toute nouvelle connexion.
  listSavedViews: (page) =>
    api.get('/crm/vues-enregistrees/', { params: { page } }),
  createSavedView: (data) =>
    api.post('/crm/vues-enregistrees/', data),
  deleteSavedView: (id) =>
    api.delete(`/crm/vues-enregistrees/${id}/`),
  reorderSavedViews: (page, ids) =>
    api.post('/crm/vues-enregistrees/reorder/', { page, ids }),

  // WIR99/DC12 — Profil site/énergie RÉUTILISABLE par client (SiteProfile) :
  // source unique du profil énergie / toiture / pompage, qui pré-remplit le
  // générateur pour les devis SANS lead. `company` est posée côté serveur.
  getSiteProfiles: (params) => api.get('/crm/site-profiles/', { params }),
  createSiteProfile: (data) => api.post('/crm/site-profiles/', data),
  updateSiteProfile: (id, data) =>
    api.patch(`/crm/site-profiles/${id}/`, data),

  // PACT103 — Concurrents sur affaires perdues (FG242) : `?lead=<id>` filtre.
  // Lecture tout rôle, écriture responsable/admin (serveur) ; `company` et
  // `saisi_par` posés côté serveur.
  getConcurrentsPerte: (params) => api.get('/crm/concurrents-perte/', { params }),
  createConcurrentPerte: (data) => api.post('/crm/concurrents-perte/', data),

  // NTCRM23/24 — défis d'équipe (gamification) : CRUD + classement.
  getDefis: (params) => api.get('/crm/defis/', { params }),
  createDefi: (data) => api.post('/crm/defis/', data),
  getDefiClassement: (id) => api.get(`/crm/defis/${id}/classement/`),

  // NTCRM19 — résumé de consultation salle de vente pour la fiche lead
  // (« le client a consulté N fois, dernière fois <date> »).
  getLeadSalleVenteAnalytics: (leadId) =>
    api.get(`/crm/leads/${leadId}/salle-vente-analytics/`),

  // PACT104 — Points de contact (FG204) : la lecture agrégée (`getLead
  // PointsContact`, ci-dessus) est déjà câblée ; la collection racine
  // (créer manuellement un point de contact) n'avait aucun appelant.
  // `data` : { lead, canal, source?, date_contact?, detail?, cout? } —
  // `ordre` auto-incrémenté et `date_contact` par défaut (maintenant) posés
  // côté serveur si absents.
  createPointContact: (data) => api.post('/crm/points-contact/', data),

  // LANE Q-C — dialogue « Envoyer un questionnaire » (fiche lead) : mint (ou
  // réutilise — idempotent côté serveur) le lien questionnaire du lead.
  // `payload` optionnel : omis → renvoie l'état déjà stocké (manquantes +
  // questions) sans rien changer ; `{questions:{<cle>:bool}}` → choisit/
  // change les sections demandées. Réponse : {url, url_interne, token,
  // expires_at, questions, manquantes} — `url` seul part au client,
  // `url_interne` est l'aperçu commercial sans notification.
  mintQuestionnaireLien: (leadId, payload) =>
    api.post(`/crm/leads/${leadId}/questionnaire-lien/`, payload ?? {}),

  // VIS1 (fondateur 14/09/2026) — écran « Visiteurs & alertes » : les
  // notifications anti-fraude (« un même appareil consulte plusieurs
  // prospects », « devis ouvert par le client »…) n'avaient aucun écran
  // derrière elles. `getVisitesExternes` liste les événements bruts (filtrable
  // par appareil/lead/point) ; `getAppareilsVisites` agrège par appareil
  // (visites, durée, leads touchés, `equipe: bool`) — c'est CETTE liste qui
  // porte le signal « Multi-prospects » (leads.length >= 2 et pas équipe).
  getVisitesExternes: (params) => api.get('/crm/visites-externes/', { params }),
  getAppareilsVisites: (params) => api.get('/crm/visites-externes/appareils/', { params }),
  // VIS2 — registre des appareils équipe (exclusion PERMANENTE et
  // RÉTROACTIVE du comptage/des alertes, décidée côté serveur). Écriture
  // réservée responsable/admin (403 pour un rôle normal) — le bouton est
  // caché côté écran, la garde réelle reste serveur.
  getAppareilsEquipe: (params) => api.get('/crm/appareils-equipe/', { params }),
  createAppareilEquipe: (data) => api.post('/crm/appareils-equipe/', data),
  // QJ-EQUIPE-3 — reconnaissance AUTOMATIQUE : tout navigateur connecté à
  // l'ERP est un appareil équipe (plus besoin du marquage manuel ci-dessus
  // pour l'usage courant — il reste le filet pour un appareil externe, ex.
  // le téléphone perso d'un commercial). `data` : { appareil_id, navigateur }
  // — la réponse pose ELLE-MÊME le cookie partagé `tq_appareil` sur le
  // domaine du site (jamais `tq_equipe`, non scopé société : l'exclusion vient
  // du registre serveur, scopé société) ; rien à faire côté client.
  enregistrerNavigateurEquipe: (data) => api.post('/crm/appareils-equipe/ce-navigateur/', data, { suppressErrorToast: true }), // appel de fond
  deleteAppareilEquipe: (id) => api.delete(`/crm/appareils-equipe/${id}/`),

  // VTA13 — les 13 fonctions de la VISITE TECHNIQUE ont quitté ce client : la
  // visite est une app à part (`apps/visites`), servie par `api/visitesApi.js`
  // sur `/visites/…`. Elles ne sont pas dupliquées ici — un deuxième client
  // vers l'ancien préfixe `/crm/visites/…` serait une route morte au premier
  // changement de contrat. `getLeadPhotoToit` ci-dessus RESTE : la texture
  // calée est une lecture du LEAD, le builder 3D la peint sans rien connaître
  // du module visite.

  // VISCAD (fondateur 15/09/2026) — « la visite technique devient une étape
  // du suivi commercial » : trois routes LEAD-SCOPÉES, jointes au contexte du
  // lead (statut_libelle, commercial_nom, retour_disponible…) — DISTINCTES de
  // `visitesApi.getVisites({lead})` (VTA13 ci-dessus, la liste brute de l'app
  // visites pour l'onglet Visite du rail) : ce sont deux VUES du même module,
  // jamais une réécriture — planifier ici crée la VRAIE visite (apps/visites).
  // Consommées par CadenceFrise (frise mêlée touches+visites),
  // SectionVisite (liste réelle + CTA planifier) et le panneau de coaching
  // « Proposer la visite » (features/crm/relances/PanneauProposerVisite.jsx).
  getLeadVisites: (leadId) => api.get(`/crm/leads/${leadId}/visites/`),
  // SUIVI-PARCOURS — `payload` porte aussi `etape` (la touche qui a demandé
  // la planification : le serveur la clôt « visite acceptée » avec
  // `note_etape`) et `replanifier` (déplacer la visite existante). Réponse :
  // `{visite, prochaine_touche}` (contrat `lead_visite_planifier`). Erreurs
  // gérées par la modale (sous le champ) — jamais le toast générique en plus.
  planifierVisiteLead: (leadId, payload) =>
    api.post(`/crm/leads/${leadId}/visites/planifier/`, payload, { suppressErrorToast: true }),
  // Message WhatsApp prêt (proposition/confirmation de visite) — MÊME patron
  // que `getRelanceEtapeMessage` (aperçu avant ouverture, jamais un envoi) ;
  // `cle`: 'visite_proposition' | 'visite_confirmation'.
  getMessageVisite: (leadId, cle) =>
    api.get(`/crm/leads/${leadId}/message-visite/`, { params: { cle } }),
  // CAD63 — le message d'une touche dans la langue CHOISIE à l'aperçu
  // (`langue`: 'fr' | 'darija'), sans toucher la fiche ; `cle` facultative
  // (texte de réponse, comme `getRelanceEtapeMessage`). Même forme
  // `relance_etape_message`.
  getRelanceEtapeMessageLangue: (id, { cle, langue } = {}) => {
    const params = {}
    if (cle) params.cle = cle
    if (langue) params.langue = langue
    return api.get(`/crm/relance-etapes/${id}/message/`, { params })
  },
  // CAD63 — le clic « Ouvrir WhatsApp » quand la langue a été basculée à
  // l'aperçu : le serveur vérifie le MÊME rendu que celui qui vient d'être
  // ouvert (jamais d'envoi — décision D5).
  whatsappRelanceEtapeLangue: (id, langue) =>
    api.post(`/crm/relance-etapes/${id}/whatsapp/`, langue ? { langue } : {}),
  // CAD63 — enregistre la langue du CLIENT de cette touche (`Lead.
  // langue_preferee`) en un geste. Réponse : la touche (`relance_etape_v2`).
  definirLangueRelanceEtape: (id, langue) =>
    api.post(`/crm/relance-etapes/${id}/langue/`, { langue }),
  // CAD99 — « cadences échues à clore » (sélecteur CAD75) : LECTURE PURE.
  // `params.jours` OBLIGATOIRE (le seuil que l'écran affiche). Forme :
  // `contract_samples/cadences_echues.json` (PACT10).
  getCadencesEchues: (params) =>
    api.get('/crm/relance-etapes/cadences-echues/', { params }),
  // CAD101 — « pièce reçue » (facture / adresse / localisation) : clôt la
  // touche (client joint), attache le document, pose « préparer le devis ».
  // Multipart quand un fichier est joint, JSON sinon. Forme :
  // `contract_samples/relance_piece_recue.json` (PACT10).
  enregistrerPieceRecue: (id, { type_piece, note, fichier } = {}) => {
    const url = `/crm/relance-etapes/${id}/piece-recue/`
    if (fichier) {
      const form = new FormData()
      form.append('type_piece', type_piece)
      if (note) form.append('note', note)
      form.append('fichier', fichier)
      return api.post(url, form, {
        headers: { 'Content-Type': 'multipart/form-data' }, suppressErrorToast: true,
      })
    }
    return api.post(url, note ? { type_piece, note } : { type_piece }, { suppressErrorToast: true })
  },
  // CAD111 — le message de VISITE vient d'être ouvert dans WhatsApp :
  // journalisé « ouvert » (jamais « fait ») au chatter, en best-effort APRÈS
  // `window.open`. `payload` : {cle, langue, etape?}. Forme :
  // `contract_samples/lead_message_visite_ouvert.json` (PACT10).
  journaliserMessageVisiteOuvert: (leadId, payload) =>
    api.post(`/crm/leads/${leadId}/message-visite/ouvert/`, payload),
  // L5F-069 — un message préparé (modèle des Paramètres) vient d'ouvrir WhatsApp : « Discussion ouverte »
  // au journal, jamais « envoyé ». En best-effort APRÈS l'ouverture, donc sans message d'erreur.
  journaliserDiscussionOuverte: (leadId, modele) =>
    api.post(`/crm/leads/${leadId}/discussion-ouverte/`, { modele }, { suppressErrorToast: true }),
  // CAD152 — le PANNEAU D'APPEL GUIDÉ d'un lead : LECTURE PURE (segment,
  // touche en cours, script rendu, questions encore à poser, pré-remplissage,
  // drapeaux d'équipement). Aucun effet de bord, aucun « WhatsApp ouvert ».
  // Les réponses s'écrivent par le chemin de la fiche (`updateLead`). Forme :
  // `contract_samples/panneau_appel.json` (CAD147, PACT10).
  getPanneauAppel: (leadId) => api.get(`/crm/leads/${leadId}/panneau-appel/`),
  // CAD164 — le client est LOCATAIRE : ce que l'écran PROPOSE (créer la
  // fiche du propriétaire, ou « Perdu — Locataire ») — LECTURE PURE. Forme :
  // `contract_samples/lead_locataire.json` (PACT10).
  getLeadLocataire: (leadId) => api.get(`/crm/leads/${leadId}/locataire/`),
  // CAD164 — `{proprietaire: {nom, prenom?, telephone}}` crée (ou relie, s'il
  // est déjà connu au même numéro) la fiche du propriétaire, liée au
  // locataire ; `{proprietaire_inconnu: true}` clôt la fiche du locataire
  // avec le motif EXISTANT « Locataire ». Chaque refus NOMME son champ. Forme :
  // `contract_samples/lead_locataire.json` (PACT10).
  postLeadLocataire: (leadId, payload) => api.post(`/crm/leads/${leadId}/locataire/`, payload),
}

export default crmApi
