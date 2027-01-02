import api from '../../api/axios'

/* ============================================================================
   API du module Administration (Groupe NTADM) — préfixe `/adminops/`. Reflète
   exactement `apps/adminops/urls.py`. Société posée côté serveur.
   ========================================================================== */

const adminopsApi = {
  healthScore: () => api.get('/adminops/health-score/'),
  adoption: (periode = 30) => api.get('/adminops/adoption/', { params: { periode } }),
  trackerUsage: (module, ecran) =>
    api.post('/adminops/tracker-usage/', { module, ecran }, { suppressErrorToast: true }), // appel de fond : jamais un message
  // WIR69 — export PDF du journal d'administration (IsAdministrateur).
  journalAdminPdf: () =>
    api.get('/adminops/rapports/journal-admin/', { responseType: 'blob' }),
  getSettings: () => api.get('/adminops/settings/'),
  updateSettings: (data) => api.patch('/adminops/settings/', data),
  diagnostic: () => api.get('/adminops/diagnostic/'),

  // Sandbox (NTADM12)
  listSandbox: (params) => api.get('/adminops/sandbox/', { params }),
  creerSandbox: () => api.post('/adminops/sandbox/creer/'),
  prolongerSandbox: (id) => api.post(`/adminops/sandbox/${id}/prolonger/`),

  // Packages de configuration (NTADM15/31)
  listPackages: (params) => api.get('/adminops/config-packages/', { params }),
  exporterPackage: (nom) => api.post('/adminops/config-packages/exporter/', { nom }),
  previsualiserPackage: (contenu) =>
    api.post('/adminops/config-packages/previsualiser/', { contenu }),
  appliquerPackage: (contenu) =>
    api.post('/adminops/config-packages/appliquer/', { contenu }),

  // Licences & sièges (NTADM8/9) — plan, modules inclus, sièges utilisés/max,
  // historique des changements de plan.
  // Un refus se tait : la page Licences dit le sien, la liste des personnes s'en passe.
  licenceStatut: () => api.get('/adminops/licences/', { suppressErrorToast: true }),
  // NTADM29 — export PDF imprimable (instantané daté, RH/direction interne).
  licencePdf: () => api.get('/adminops/licences/pdf/', { responseType: 'blob' }),
}

export default adminopsApi
