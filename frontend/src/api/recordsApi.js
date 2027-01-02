import api from './axios'

// Activités planifiées + pièces jointes génériques (apps.records).
const recordsApi = {
  // ── Activités ──
  // ALEA20 — `extra` (page, page_size…) : lecture COMPLÈTE par `fetchAllPages`.
  getActivities: (model, id, extra) =>
    api.get('/records/activities/', { params: { model, id, ...extra } }),
  getActivity: (id) => api.get(`/records/activities/${id}/`),
  getMyActivities: () => api.get('/records/activities/mine/'),
  // VX83 — « Ma file » : file de travail unifiée cross-module.
  getMaFile: () => api.get('/records/activities/ma-file/'),
  getActivityTypes: () => api.get('/records/activity-types/'),
  createActivity: (data) => api.post('/records/activities/', data),
  updateActivity: (id, data) => api.patch(`/records/activities/${id}/`, data),
  deleteActivity: (id) => api.delete(`/records/activities/${id}/`),
  markActivityDone: (id, next) =>
    api.post(`/records/activities/${id}/done/`, next ? { next } : {}),
  // TT-50 — annuler un « Fait », et revoir ce qui a été fait cette semaine.
  reopenActivity: (id) => api.post(`/records/activities/${id}/rouvrir/`),
  getDoneActivities: () => api.get('/records/activities/faites/'),
  // VX210 — « ⏰ Plus tard » actif : `snoozed_until` (null pour annuler) +
  // `snooze_trigger_event` optionnel (ex. 'client_reply:42') qui réveille
  // l'item dès que l'événement survient, même avant l'échéance.
  snoozeActivity: (id, snoozedUntil, triggerEvent) =>
    api.post(`/records/activities/${id}/snooze/`, {
      snoozed_until: snoozedUntil || null,
      snooze_trigger_event: triggerEvent || '',
    }),
  // VX210(b) — snooze/annule le snooze d'une approbation hétérogène (5
  // sources) depuis « Ma file ». `snoozedUntil` absent = annule.
  snoozeApprobation: (source, id, snoozedUntil) =>
    api.post('/records/activities/snooze-approbation/', {
      source, id, snoozed_until: snoozedUntil || null,
    }),

  // ── Abonnements / followers (XKB34, WIR72) — mêmes ALLOWED_TARGETS ──
  // `mine` filtre côté serveur sur l'utilisateur courant (jamais d'id client).
  getMyFollow: (model, id) =>
    api.get('/records/followers/', { params: { model, id, mine: 1 } }),
  follow: (model, id) => api.post('/records/followers/', { model, id }),
  unfollow: (followerId) => api.delete(`/records/followers/${followerId}/`),

  // ── Tags (FG9) ──
  getTags: (q) => api.get('/records/tags/', { params: q ? { q } : {} }),
  createTag: (nom, couleur) => api.post('/records/tags/', { nom, couleur: couleur || '' }),
  deleteTag: (id) => api.delete(`/records/tags/${id}/`),
  getTaggedItems: (model, id) =>
    api.get('/records/tagged-items/', { params: { model, id } }),
  addTag: (model, id, tagId) =>
    api.post('/records/tagged-items/', { model, id, tag: tagId }),
  removeTag: (taggedItemId) => api.delete(`/records/tagged-items/${taggedItemId}/`),

  // ── Commentaires (FG7) ──
  getComments: (model, id) =>
    api.get('/records/comments/', { params: { model, id } }),
  createComment: (model, id, body) =>
    api.post('/records/comments/', { model, id, body }),
  updateComment: (id, body) => api.patch(`/records/comments/${id}/`, { body }),
  deleteComment: (id) => api.delete(`/records/comments/${id}/`),

  // FG10 — Centre de pièces jointes société (toutes, paginées).
  getAllAttachments: (params) =>
    api.get('/records/attachments/all/', { params }),

  // ── Pièces jointes ──
  getAttachments: (model, id, extra) =>
    api.get('/records/attachments/', { params: { model, id, ...extra } }),
  uploadAttachment: (model, id, file, phase, options) => {
    const fd = new FormData()
    fd.append('model', model)
    fd.append('id', id)
    fd.append('file', file)
    if (phase) fd.append('phase', phase)
    // Un fichier lourd sur un réseau de chantier dépasse le délai ordinaire.
    return api.post('/records/attachments/', fd, { timeout: 120000, ...options })
  },
  deleteAttachment: (id) => api.delete(`/records/attachments/${id}/`),
  // DT-08 — remet sur sa fiche une pièce retirée d'un lead ou d'un client.
  // DT-56 — change le nom lu ; l'extension reste celle du fichier.
  renommerAttachment: (id, nom) => api.post(`/records/attachments/${id}/renommer/`, { nom }),
  restaurerAttachment: (id) => api.post(`/records/attachments/${id}/restaurer/`),
  // N5/L5 — re-tague la phase (avant/pendant/après) sans ré-uploader.
  setAttachmentPhase: (id, phase) =>
    api.patch(`/records/attachments/${id}/phase/`, { phase }),
}

export default recordsApi
