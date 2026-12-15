// VTA8 — Client HTTP de l'app autonome VISITES (`apps/visites`, sortie du CRM).
//
// Les 13 fonctions de l'agrégat visite vivaient dans `api/crmApi.js` et
// tapaient `/crm/visites/...` ; elles sont désormais ICI et tapent
// `/visites/...`. Rien d'autre n'a changé : la FORME des réponses est celle
// committée dans `backend/django_core/apps/visites/contract_samples/` (PACT10)
// — `visite_terrain.json` pour l'agrégat (rendu à l'identique par TOUTES les
// actions mutantes, leçon #96) et `ma_journee.json` pour l'accueil terrain.
//
// `getLeadPhotoToit` N'EST PAS ici : la texture calée est une lecture du LEAD
// (`/crm/leads/<id>/photo-toit/`), elle reste dans `crmApi` — le builder 3D
// peint le toit sans rien connaître du module visite.
import api from './axios'

const visitesApi = {
  // VTA6 — accueil de l'app : la journée de l'utilisateur (jour + retards).
  // Contrat `ma_journee.json` : {date, en_retard_count, visites:[...]}.
  // `?tous=1` (valideurs seulement) élargit à l'équipe ; sans
  // `visites_valider`, le SERVEUR impose commercial=self de toute façon.
  getMaJournee: (params, config) => api.get('/visites/ma-journee/', { params, ...config }),

  // VTA16 — recherche lead MINIMALE, servie par l'app Visites (proxy des
  // selectors crm) : {id, nom, ville, telephone} et RIEN d'autre — jamais la
  // liste CRM. La permission `visites_valider` est portée par L'ENDPOINT
  // lui-même côté serveur (Fable I2 : sinon un commercial terrain énumère
  // l'annuaire leads au moteur de recherche) ; l'écran ne fait que refléter
  // cette porte, il ne la remplace pas.
  rechercherLeads: (q, config) =>
    api.get('/visites/leads-recherche/', { params: { q }, ...config }),

  // T4-X8-017 — le champ « assigner à » ne propose QUE les comptes qui peuvent
  // ouvrir une visite : le sélecteur de collègues existant, filtré côté serveur
  // sur `visites_voir` (`apps/crm/collegues.py::filtrer_par_permission`, même
  // prédicat que le viewset des visites). Comptes actifs de la société, sans
  // donnée CRM ; une liste nue, sans pagination.
  getAssignables: (config) =>
    api.get('/crm/assignable-users/', { ...config, params: { permission: 'visites_voir' } }),

  getVisites: (params, config) => api.get('/visites/visites/', { params, ...config }),
  // AVIS3 — forme courte `{count, results}` (contrat visite_resume.json) : ?lead= / ?client= / ?installation=,
  // même portée que la liste (`mine=1` compris).
  getVisitesResume: (params, config) => api.get('/visites/visites/resume/', { params, ...config }),
  getVisite: (id) => api.get(`/visites/visites/${id}/`),
  createVisite: (data) => api.post('/visites/visites/', data),

  // `fichier` est un File (CameraCapture/FileUpload) ; `slotCode` = le code du
  // slot ciblé (checklist[].slots[].code) — jamais un slot inventé côté écran.
  uploadVisitePhoto: (id, { slotCode, fichier, gpsLat, gpsLng, commentaire }) => {
    const form = new FormData()
    form.append('slot_code', slotCode)
    form.append('fichier', fichier)
    if (gpsLat != null) form.append('gps_lat', gpsLat)
    if (gpsLng != null) form.append('gps_lng', gpsLng)
    if (commentaire) form.append('commentaire', commentaire)
    return api.post(`/visites/visites/${id}/photos/`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
  deleteVisitePhoto: (id, mediaId) => api.delete(`/visites/visites/${id}/photos/${mediaId}/`),
  // AVIS44 — couche d'annotation d'une photo (remplace la précédente ; `[]`
  // l'efface) ; rend l'agrégat. L'original de la photo n'est jamais modifié.
  annoterVisitePhoto: (id, mediaId, formes) => api.patch(
    `/visites/visites/${id}/photos/${mediaId}/annotation/`, { formes }),

  // AVIS150 — pré-visite à distance (contrat `visite_pre_visite.json`) :
  // {lien|null, photos, reponses, message|null}. `creerPreVisite` rend l'actif
  // (200) ou en crée un (201) ; `{ regenerer: true }` révoque l'ancien.
  getPreVisite: (id) => api.get(`/visites/visites/${id}/pre-visite/`),
  creerPreVisite: (id, data = {}) => api.post(`/visites/visites/${id}/pre-visite/`, data),
  revoquerPreVisite: (id) => api.delete(`/visites/visites/${id}/pre-visite/`),
  journaliserPreVisite: (id, langue) =>
    api.post(`/visites/visites/${id}/pre-visite/journaliser/`, { langue }),
  // Page PUBLIQUE du client (contrat `pre_visite_public.json`), sans login.
  getPreVisitePublique: (token) => api.get(`/public/visites/pre-visite/${encodeURIComponent(token)}/`),
  envoyerPhotoPreVisite: (token, demande, fichier) => {
    const form = new FormData()
    form.append('demande', demande)
    form.append('fichier', fichier)
    return api.post(`/public/visites/pre-visite/${encodeURIComponent(token)}/photos/`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
  envoyerReponsesPreVisite: (token, reponses) =>
    api.post(`/public/visites/pre-visite/${encodeURIComponent(token)}/reponses/`, { reponses }),

  // `valeurs` : objet plat des champs de la catégorie (mêmes clés que
  // `mesures.<categorie>` du contrat). 400 possible : `{erreurs:{champ:msg}}`.
  // AVIS301 — `config` facultatif (toutes les écritures de fin de visite ci-dessous) : le
  // branchement hors ligne y passe `silencieuxExpiration` + `suppressErrorToast`.
  patchVisiteMesures: (id, categorie, valeurs, config) =>
    api.patch(`/visites/visites/${id}/mesures/`, { categorie, valeurs }, config),

  // ACVI55 — PATCH d'entête (retour terrain). 400 : visite déjà terminée.
  updateVisite: (id, payload, config) => api.patch(`/visites/visites/${id}/`, payload, config),

  // VISITE-QUALIF — qualification client à un tap, juste avant de terminer.
  // `payload` : {temperature, devis, devis_details, decideur, frein,
  // declencheur, rappel, conseil_closing} (clés/valeurs EXACTES du contrat).
  // 400 possible : `{champ: message}` par champ fautif, affiché SOUS le champ
  // — jamais un message générique (règle fondateur erreurs).
  qualifierVisite: (id, payload, config) =>
    api.post(`/visites/visites/${id}/qualification/`, payload, config),

  // 400 possible : `{manquants:[...], message}` — l'écran affiche la liste du
  // serveur, jamais une re-dérivation locale.
  terminerVisite: (id, config) => api.post(`/visites/visites/${id}/terminer/`, undefined, config),
  // CADV133 — « Visite faite » sans relevé (`ajout_cadv133_constat`) : en
  // ligne seulement, jamais par la file hors ligne ; 409 `{detail}` en clair.
  constaterVisite: (id) => api.post(`/visites/visites/${id}/terminer/`, { constat: true }),
  // AVIS29 (D-VIS-4) — signature facultative du client : `{nom, data_url}`
  // (PNG « data:image/png;base64,… ») → l'agrégat complet ; 400 `{erreurs}`.
  signerVisite: (id, payload) => api.post(`/visites/visites/${id}/signature/`, payload),
  // AVIS30 — compte rendu PDF de visite, SANS aucun prix (pas un devis).
  getCompteRenduPdf: (id) => api.get(`/visites/visites/${id}/compte-rendu.pdf/`, {
    responseType: 'blob', timeout: 60000,
  }),
  validerVisite: (id) => api.post(`/visites/visites/${id}/valider/`),
  // CSV14 — après le feu vert d'une visite C&I : recompose le devis préliminaire
  // du lead avec les mesures de la visite (service CORC2, contrat
  // `ventes/contract_samples/devis_revise_visite.json`). Réservé responsable /
  // admin. 200 : {devis_id, reference, version, cree, lignes_changees,
  // mesures_utilisees, alertes} ; 409 : {detail, field}. Aucun statut écrit.
  reviserDevisApresVisite: (devis) => api.post('/ventes/etude-ci/reviser-apres-visite/', { devis }),
  // `payload` : {photos:[slot_code,...], mesures:[{categorie,champ},...], motif}
  // — `motif` OBLIGATOIRE côté serveur ET côté écran (VT8).
  renvoyerVisite: (id, payload) => api.post(`/visites/visites/${id}/renvoyer/`, payload),

  // VT9/VT11 — assemblage serveur (Celery) des photos du slot toiture ;
  // `photo_toit.assemblage_etat` passe en_cours→ok/echec, à relire par polling
  // (GET visite) — cet appel ne fait que déclencher la tâche.
  assemblerPhotosVisite: (id) => api.post(`/visites/visites/${id}/assembler-photos/`),
  // VT11 — sauvegarde du calage (4 coins [lat,lng] du drapage sur le contour).
  patchVisiteCalage: (id, coins) =>
    api.patch(`/visites/visites/${id}/calage/`, { texture_calage: { coins } }),

  // VTA6 — progression terrain. Horodatage SERVEUR (`en_route_le`/`arrivee_le`
  // de l'agrégat), idempotentes, réservées à l'assigné : l'écran n'invente
  // JAMAIS l'heure localement, il réaffiche celle que le serveur renvoie.
  // AVIS20 — corps FACULTATIF `{gps: {lat, lng, precision_m}}` quand l'appareil
  // donne une position (le serveur l'ignore tant qu'il ne le lit pas).
  demarrerRouteVisite: (id, corps, config) =>
    api.post(`/visites/visites/${id}/demarrer-route/`, corps, config),
  arriverVisite: (id, corps, config) => api.post(`/visites/visites/${id}/arriver/`, corps, config),

  // AVIS300/AVIS45 — tableau de bord des DÉLAIS du responsable. Contrat
  // `delais.json` : {jours, du, au, leads, seuils, etapes, par_technicien,
  // par_commercial, en_retard, en_retard_total}. `visites_valider` côté serveur.
  getDelaisVisites: (params, config) =>
    api.get('/visites/visites/delais/', { params, ...config }),

  // AVIS70 — tableau de bord du responsable (visites_valider), lecture seule.
  // Contrats `tableau_de_bord.json` ({periode_jours, delais, totaux, par_semaine,
  // par_technicien, …}) et `tableau_de_bord_liste.json` ({indicateur, titre,
  // count, results}) : la liste sert EXACTEMENT les visites que le chiffre compte.
  getTableauDeBord: (params, config) =>
    api.get('/visites/tableau-de-bord/', { params, ...config }),
  getTableauDeBordListe: (params, config) =>
    api.get('/visites/tableau-de-bord/liste/', { params, ...config }),
}

export default visitesApi
