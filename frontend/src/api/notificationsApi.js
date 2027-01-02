import api from './axios'

// N75 — moteur de notifications unifié : in-app persisté + préférences de canaux
// par événement (in-app / WhatsApp / email). Toutes les routes sont propres à
// l'utilisateur courant (portée côté serveur).
const notificationsApi = {
  // ── Mes notifications in-app ──
  // `options.suppressErrorToast` : la cloche et la page disent elles-mêmes la panne.
  list: (params, options) => api.get('/notifications/notifications/', { params, ...options }),
  unreadCount: () => api.get('/notifications/notifications/unread-count/', { suppressErrorToast: true }),
  // `par` : 'push' ou 'email', quand la personne est entrée par là.
  markRead: (id, par) => api.post(`/notifications/notifications/${id}/read/`, par ? { par } : {}, { suppressErrorToast: Boolean(par) }),
  markUnread: (id) => api.post(`/notifications/notifications/${id}/unread/`),
  markAllRead: () => api.post('/notifications/notifications/read-all/'),
  // NT-22 — parmi celles que l'appareil affiche, celles qui attendent encore.
  encoreDues: (ids) => api.post('/notifications/notifications/encore-dues/', { ids }),
  // NT-21 — les approbations que je peux décider, depuis la cloche.
  approbationsAMoi: () => api.get('/notifications/approbations-a-moi/'),
  // NT-20 — gestes sur une ligne ; `rouvrir` annule l'un ou l'autre.
  terminer: (id) => api.post(`/notifications/notifications/${id}/terminer/`),
  rouvrir: (id) => api.post(`/notifications/notifications/${id}/rouvrir/`),
  choixDeReport: () => api.get('/notifications/notifications/choix-de-report/'),
  reporter: (id, report) => api.post(`/notifications/notifications/${id}/reporter/`, { report }),
  // NT-13 — la cloche vient d'être ouverte : la pastille se vide.
  marquerVues: () => api.post('/notifications/notifications/vues/'),

  // ── Préférences de canaux par événement ──
  getPreferences: () => api.get('/notifications/preferences/'),
  // NT-30 — plusieurs réglages en un geste ; rend la liste à jour.
  regler: (reglages) => api.post('/notifications/preferences/lot/', { reglages }),

  // NT-40 — { debut, fin, personnelles, societe_debut, societe_fin } en « HH:MM », et
  // `a_toute_heure` (ce qui sonne quand même) ;
  // un corps vide reprend les heures de la société.
  mesHeures: () => api.get('/notifications/mes-heures/'),
  reglerMesHeures: (heures) => api.put('/notifications/mes-heures/', heures),

  // NT-43 — { etat: 'parti' | 'echec' | 'non_envoye', motif }.
  essai: (canal, endpoint = '') => api.post('/notifications/essai/', { canal, endpoint }),

  // NT-44 — [{ event_type, event_label, domaine, volume, suivies, coupees }], 30 jours.
  chiffres: () => api.get('/notifications/chiffres/'),
  // { suite, lignes: [{ id, event_label, personne, creee_le, cloche, push, email, reprise }] } ;
  // chaque canal : { etat, le, motif } ; `reprise` : { le, canaux, essai, sur } ou null.
  suivi: (filtre = 'tout', avant, personne) => api.get('/notifications/suivi/', {
    params: { filtre, ...(avant ? { avant } : {}), ...(personne ? { personne } : {}) },
  }),
  // NT-45 — { roles: [{ id, nom }], types } ; `types` a la forme des préférences.
  defautsRole: (role = '') => api.get('/notifications/defauts-role/', { params: role ? { role } : {} }),
  reglerDefautsRole: (role, reglages) => api.post('/notifications/defauts-role/', { role, reglages }),

  // VX207 — décompte canonique unique d'attention (cloche/badge sidebar/
  // en-tête Ma file convergent tous sur ce seul endpoint) :
  // { actions_dues, en_retard, aujourdhui, approbations, mentions_non_lues }.
  attentionSummary: () => api.get('/notifications/attention-summary/'),

  // ── N92 — Web push (PWA), opt-in par appareil ──
  // Clé publique VAPID (chaîne vide tant que le push n'est pas configuré).
  getVapidPublicKey: () => api.get('/notifications/push/vapid-public-key/'),
  // `subscription` = objet PushSubscription.toJSON() ({ endpoint, keys }).
  pushSubscribe: (subscription) =>
    api.post('/notifications/push/subscribe/', subscription),
  pushUnsubscribe: (endpoint) =>
    api.post('/notifications/push/unsubscribe/', { endpoint }),
  // NT-29 — { push_configure, appareil_connu, email_configure, adresse }.
  etatCanaux: (endpoint = '') =>
    api.post('/notifications/etat-canaux/', { endpoint }),

  // ── WIR154 — administration Notifications (admin) ──
  // FG4 — règles de routage par événement/rôle.
  getRoutingRules: (params) => api.get('/notifications/routing-rules/', { params }),
  saveRoutingRule: (id, data) => id
    ? api.patch(`/notifications/routing-rules/${id}/`, data)
    : api.post('/notifications/routing-rules/', data),
  deleteRoutingRule: (id) => api.delete(`/notifications/routing-rules/${id}/`),
  // FG5 — calendrier ouvré (singleton société) + jours fériés + diagnostic.
  getWorkingHours: () => api.get('/notifications/working-hours/'),
  saveWorkingHours: (data) =>
    api.patch('/notifications/working-hours/current/', data),
  getHolidays: (params) => api.get('/notifications/holidays/', { params }),
  createHoliday: (data) => api.post('/notifications/holidays/', data),
  deleteHoliday: (id) => api.delete(`/notifications/holidays/${id}/`),
  calendarCheck: (params) => api.get('/notifications/calendar/check/', { params }),
  // XKB5/XKB6 — annonces internes (créer/publier/cibler + accusé de lecture).
  getAnnonces: (params) => api.get('/notifications/annonces/', { params }),
  ciblesAnnonce: () => api.get('/notifications/annonces/cibles/'),
  createAnnonce: (data) => api.post('/notifications/annonces/', data),
  updateAnnonce: (id, data) => api.patch(`/notifications/annonces/${id}/`, data),
  deleteAnnonce: (id) => api.delete(`/notifications/annonces/${id}/`),
  nombreDestinatairesAnnonce: (id) =>
    api.get(`/notifications/annonces/${id}/nombre-destinataires/`),
  publierAnnonce: (id) => api.post(`/notifications/annonces/${id}/publier/`),
  conformiteAnnonce: (id) => api.get(`/notifications/annonces/${id}/conformite/`),
  accuserLectureAnnonce: (id) =>
    api.post(`/notifications/annonces/${id}/accuser-lecture/`),
  // XMKT25 — registre des gabarits WhatsApp (créer/soumettre/décider).
  getWhatsAppTemplates: (params) =>
    api.get('/notifications/whatsapp-templates/', { params }),
  createWhatsAppTemplate: (data) =>
    api.post('/notifications/whatsapp-templates/', data),
  deleteWhatsAppTemplate: (id) =>
    api.delete(`/notifications/whatsapp-templates/${id}/`),
  submitWhatsAppTemplate: (id) =>
    api.post(`/notifications/whatsapp-templates/${id}/submit/`),
  decisionWhatsAppTemplate: (id, statut_approbation, motif_rejet) =>
    api.post(`/notifications/whatsapp-templates/${id}/decision/`, {
      statut_approbation, motif_rejet,
    }),

  // ── MSGACC1 — Messages d'accueil (PAS des notifications, cf. backend). ──
  // Modale d'accueil : mes messages dus et non lus.
  messagesAccueilALire: () => api.get('/notifications/messages-accueil/a-lire/'),
  marquerMessageAccueilLu: (id) =>
    api.post(`/notifications/messages-accueil/${id}/lu/`),
  // Écran d'envoi (Paramètres) : mes envois (ou toute la société si
  // Responsable/Admin), créer, supprimer (refusé côté serveur si déjà lu).
  getMessagesAccueil: (params) =>
    api.get('/notifications/messages-accueil/', { params }),
  createMessageAccueil: (data) =>
    api.post('/notifications/messages-accueil/', data),
  deleteMessageAccueil: (id) =>
    api.delete(`/notifications/messages-accueil/${id}/`),
}

export default notificationsApi
