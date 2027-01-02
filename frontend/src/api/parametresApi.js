import api from './axios'

const parametresApi = {
  // `config` facultatif (ex. `suppressErrorToast` pour une lecture d'appoint qui se tait en cas d'échec) ; sans lui,
  // l'appel est exactement celui d'avant (`api.get(url)`).
  getProfile: (config) => (config ? api.get('/parametres/', config) : api.get('/parametres/')),
  // Les réglages vides qui servent aux documents (« Il reste à régler »).
  getResteARegler: () => api.get('/parametres/reste-a-regler/'),
  // Les huit étapes de la première mise en route (Directeur).
  getMiseEnRoute: () => api.get('/parametres/mise-en-route/'),
  confirmerEtape: (etape) => api.post('/parametres/mise-en-route/', { etape }),
  updateProfile: (data, config) => api.patch('/parametres/update/', data, config),
  uploadLogo: (formData) => api.post('/parametres/upload-logo/', formData),
  deleteLogo: () => api.delete('/parametres/delete-logo/'),
  uploadSignature: (formData) => api.post('/parametres/upload-signature/', formData),
  deleteSignature: () => api.delete('/parametres/delete-signature/'),
  // Modèles de message WhatsApp (FR + Darija) éditables.
  getMessages: () => api.get('/parametres/messages/'),
  saveMessage: (data) => api.put('/parametres/messages/', data),
  // N55 / L765 — journal d'audit des changements de paramètres (lecture seule).
  // Filtres possibles : { section: 'profil'|'messages', user, limit }.
  getAudit: (params) => api.get('/parametres/audit/', { params }),
  // VX233 — sections réellement présentes du journal d'audit (curées + extra en
  // base), pour construire le filtre dynamiquement (≥ 6 sections, dont
  // « tarification ») au lieu d'un <Select> à 2 options codées en dur.
  getAuditSections: () => api.get('/parametres/audit/sections/'),
  // TP-46 — dernière modification de chaque écran des Paramètres.
  getAuditDernieres: () => api.get('/parametres/audit/dernieres/'),
  // N58 — statuts métier configurables (libellé/ordre/visibilité) par domaine.
  // Couche d'AFFICHAGE : les clés canoniques et les transitions restent figées.
  getStatutsEffective: (domaine) =>
    api.get('/parametres/statuts/effective/', { params: { domaine } }),
  saveStatuts: (domaine, statuts) =>
    api.put('/parametres/statuts/bulk/', { domaine, statuts }),
  // ZSAL5 — modèles d'e-mail éditables par clé (envoi_devis, etc.), parité
  // WhatsApp (getMessages/saveMessage). RENDU uniquement — jamais de statut
  // touché ici (apps/parametres/views_email.py EmailTemplateViewSet).
  getEmailTemplates: () => api.get('/parametres/email-templates/effective/'),
  saveEmailTemplates: (templates) =>
    api.put('/parametres/email-templates/bulk/', { templates }),
  // TP-57 — aperçu rendu par le serveur, sans rien enregistrer.
  apercuEmail: (texte) => api.post('/parametres/email-templates/apercu/', texte),
  // TP-56 — essai à l'adresse du compte connecté, lue par le serveur.
  essaiEmail: (texte) => api.post('/parametres/email-templates/essai/', texte),
  // TP-47 — ce que l'application envoie d'elle-même aux clients (lecture).
  getEnvoisClients: () => api.get('/parametres/envois-clients/'),
  // TP-48 — coupe ou remet un seul de ces messages.
  reglerEnvoiClient: (cle, actif) => api.patch('/parametres/envois-clients/', { cle, actif }),
  // D2/N60/N67/N26/N59 — modèles de documents éditables (textes du devis).
  // Tout champ vide = repli moteur sur le littéral historique (PDF identique).
  getDocumentTemplates: () => api.get('/parametres/document-templates/'),
  updateDocumentTemplates: (data) =>
    api.patch('/parametres/document-templates/update/', data),
  // N64/N65 — tarification ONEE + hypothèses ROI/productible éditables.
  // Barème seedé sur les défauts ONEE TTC ; rien n'est codé en dur ailleurs.
  getTariffSettings: () => api.get('/parametres/tarification/'),
  // L'écran dit chaque refus sous son champ, avec son nom.
  updateTariffSettings: (data) =>
    api.patch('/parametres/tarification/update/', data, { suppressErrorToast: true }),
  computeRoi: (data) => api.post('/parametres/tarification/roi/', data),
  getProductible: (params) =>
    api.get('/parametres/tarification/productible/', { params }),
  // N94 — surcharges de traduction de l'interface (par langue/clé), company-scopé.
  // `effective` renvoie { overrides: { locale: { key: value } } } — utilisé au
  // login pour fusionner par-dessus les catalogues statiques N93.
  getTranslationOverrides: () =>
    api.get('/parametres/traductions/effective/'),
  // Upsert/suppression en masse : items = [{ locale, key, value }] ;
  // value vide ("" / null) supprime la surcharge (retour au catalogue statique).
  saveTranslationOverrides: (items) =>
    api.put('/parametres/traductions/bulk/', { items }),
  // WIR66 — référentiels société (ARC23/24/27) : taux de TVA, conditions de
  // paiement, unités de mesure. Lecture pour tout rôle ; écriture réservée
  // admin/responsable côté serveur. `company` toujours forcée serveur.
  getTauxTva: (params) => api.get('/parametres/taux-tva/', { params }),
  createTauxTva: (data) => api.post('/parametres/taux-tva/', data),
  updateTauxTva: (id, data) => api.patch(`/parametres/taux-tva/${id}/`, data),
  deleteTauxTva: (id) => api.delete(`/parametres/taux-tva/${id}/`),
  getConditionsPaiement: (params) => api.get('/parametres/conditions-paiement/', { params }),
  createConditionPaiement: (data) =>
    api.post('/parametres/conditions-paiement/', data),
  updateConditionPaiement: (id, data) =>
    api.patch(`/parametres/conditions-paiement/${id}/`, data),
  deleteConditionPaiement: (id) =>
    api.delete(`/parametres/conditions-paiement/${id}/`),
  getUnitesMesure: (params) => api.get('/parametres/unites-mesure/', { params }),
  createUniteMesure: (data) => api.post('/parametres/unites-mesure/', data),
  updateUniteMesure: (id, data) =>
    api.patch(`/parametres/unites-mesure/${id}/`, data),
  deleteUniteMesure: (id) => api.delete(`/parametres/unites-mesure/${id}/`),
  // MRY28 — gabarit des trois cadences de relance (contact/apres_devis/reveil),
  // forme `cadence_relance_v2` (MRY25/MRY4). `?cadence=` filtre une seule
  // cadence ; sans lui, toutes les cadences confondues.
  getCadenceRelance: (cadence, extra = {}) =>
    api.get('/parametres/cadence-relance/', { params: { ...(cadence ? { cadence } : {}), ...extra } }),
  updateCadenceRelanceEtape: (id, data) =>
    api.patch(`/parametres/cadence-relance/${id}/`, data),
  // CAD53 — l'éditeur peut AJOUTER et SUPPRIMER un barreau (décision fondateur
  // du 21/09/2026). Jamais rétroactif : le gabarit est copié barreau par
  // barreau à l'initialisation d'un plan, donc un plan déjà lancé garde ses
  // touches. `ordre` est calculé côté serveur quand il n'est pas fourni.
  createCadenceRelanceEtape: (data) =>
    api.post('/parametres/cadence-relance/', data),
  deleteCadenceRelanceEtape: (id) =>
    api.delete(`/parametres/cadence-relance/${id}/`),
  // Catalogue « Réalisations » (08/09/2026) — installations RÉELLES de la
  // société et leur page publique. Source de la preuve de la touche J4 :
  // le serveur y choisit celle de la ville du lead. `company` n'est jamais
  // envoyée (forcée côté serveur).
  getRealisations: (params) => api.get('/parametres/realisations/', { params }),
  createRealisation: (data) => api.post('/parametres/realisations/', data),
  updateRealisation: (id, data) =>
    api.patch(`/parametres/realisations/${id}/`, data),
  deleteRealisation: (id) => api.delete(`/parametres/realisations/${id}/`),
  // NTOBS5 — écran self-service « Sauvegardes » (Paramètres → Fiabilité) :
  // lecture seule des BackupRun déjà produits par le moteur interne (YOPSB1/2),
  // scopé côté serveur sur la société de l'appelant.
  getMesSauvegardes: () => api.get('/core/mes-sauvegardes/'),
  // NTOBS6/NTOBS7 — export de réversibilité complet (Directeur/Administrateur
  // déclenche, tout le monde de la société consulte l'historique).
  declencherExportReversibilite: (datasets) =>
    api.post('/core/export-reversibilite/', datasets ? { datasets } : {}),
  getHistoriqueExportReversibilite: () =>
    api.get('/core/export-reversibilite/historique/'),
  // APUB3 — coupe le lien public d'un export avant ses 7 jours (APUB2).
  couperLienExportReversibilite: (id) =>
    api.post(`/core/export-reversibilite/${id}/couper-lien/`),
  // NTOBS8 — page « Limites & usage » unifiée (lecture seule, scopé société).
  getUsageLimites: () => api.get('/core/usage-limites/'),
  // NTOBS3/NTOBS16 — rapport SLA mensuel (historique 12 mois, scopé société).
  getSlaSnapshots: () => api.get('/core/sla/'),
  // NTOBS21 — réglages « Fiabilité » de la société (singleton GET/PATCH).
  // Lu aussi par le badge SLA de l'accueil (tous rôles) : un 403 = défaut, sans toast.
  getReliabilitySettings: () => api.get('/core/fiabilite/reglages/', { suppressErrorToast: true }),
  saveReliabilitySettings: (data) => api.patch('/core/fiabilite/reglages/', data),
}

export default parametresApi
