import api from './axios'

// GED — gestion documentaire (apps.ged). Cabinets (armoires racines) →
// dossiers arborescents (chemin matérialisé) → documents versionnés. Tout est
// scopé société côté serveur (jamais lu du corps de requête).
// DT-18 — pages publiques : l'erreur se lit dans la page, à sa place ; un
// message passager par-dessus couvrait le titre au téléphone.
const SANS_TOAST = { suppressErrorToast: true }
// Un fichier de 10 Mo sur un réseau mobile dépasse le délai commun (20 s).
const DELAI_FICHIER_MS = 120000

const gedApi = {
  // ── Cabinets (armoires racines) ──
  getCabinets: (params) => api.get('/ged/cabinets/', { params }),
  // Crée une armoire racine. `company` est posée côté serveur (jamais envoyée).
  createCabinet: (data) => api.post('/ged/cabinets/', data),

  // ── Dossiers arborescents ──
  // `params` : { cabinet, parent } — `parent='null'` pour les racines d'un
  // cabinet. Sans filtre, renvoie tous les dossiers de la société.
  getDossier: (id) => api.get(`/ged/dossiers/${id}/`),
  getDossiers: (params) => api.get('/ged/dossiers/', { params }),
  getDescendants: (id) => api.get(`/ged/dossiers/${id}/descendants/`),
  // Crée un dossier. `data` : { cabinet, nom, parent? }. `company`/`path`
  // posés côté serveur ; le parent doit vivre dans le même cabinet.
  createDossier: (data) => api.post('/ged/dossiers/', data),
  // Renomme un dossier (PATCH partiel — seul `nom` change).
  renameDossier: (id, nom) => api.patch(`/ged/dossiers/${id}/`, { nom }),
  // ADOC26 — mise à jour d'un dossier (nom + alias e-mail XGED9).
  updateDossier: (id, data) => api.patch(`/ged/dossiers/${id}/`, data),
  // Déplace un dossier sous un nouveau parent (null = remise à la racine).
  // Le backend recalcule le chemin matérialisé du sous-arbre + refuse les cycles.
  moveDossier: (id, parent) =>
    api.post(`/ged/dossiers/${id}/deplacer/`, { parent }),

  // ── Documents ──
  // `params` : { folder, coffre, tag } pour filtrer les documents (GED8/GED9).
  getDocument: (id) => api.get(`/ged/documents/${id}/`),
  getDocuments: (params) => api.get('/ged/documents/', { params }),
  // Téléverse un fichier et crée le document + sa version 1 en UN appel
  // (multipart). `data` : { folder, file, nom?, description? }. Le fichier est
  // stocké via le pipeline MinIO partagé ; company/créateur posés côté serveur.
  uploadDocument: ({ folder, file, nom, description }) => {
    const fd = new FormData()
    fd.append('folder', folder)
    fd.append('file', file)
    if (nom) fd.append('nom', nom)
    if (description) fd.append('description', description)
    return api.post('/ged/documents/televerser/', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: DELAI_FICHIER_MS,
    })
  },

  // ADOC20 — Geste « Modifier » d'un document (nom, description) : PATCH des
  // seuls champs changés ; les refus (ACL lecture → 403) remontent tels quels.
  updateDocument: (documentId, data) =>
    api.patch(`/ged/documents/${documentId}/`, data),

  // ADOC18 — Geste « Nouvelle version » : téléverse `file` comme NOUVELLE
  // version du document (stockage, empreinte, gardes côté serveur ; aucune
  // file_key fournie à la main). Renvoie la version créée.
  nouvelleVersionDocument: (documentId, file) => {
    const fd = new FormData()
    fd.append('file', file)
    return api.post(`/ged/documents/${documentId}/nouvelle-version/`, fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },

  // XGED12 — Capture mobile photo → PDF multi-pages classé en GED. `photos`
  // : tableau de `File`/`Blob` (déjà recadrées/pivotées côté client via
  // canvas), une par page dans l'ordre de capture. `folder` cible ; `nom`/
  // `description` optionnels. L'assemblage PDF (Pillow) est CÔTÉ SERVEUR ;
  // le résultat passe par le MÊME chemin que `televerser` (document + v1).
  assemblerPhotos: ({ folder, photos, nom, description }) => {
    const fd = new FormData()
    fd.append('folder', folder)
    photos.forEach((photo) => fd.append('photos', photo))
    if (nom) fd.append('nom', nom)
    if (description) fd.append('description', description)
    return api.post('/ged/documents/assembler-photos/', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },

  // GED31/WIR249 — Numérisation par LOT (scan-to-DMS) : N fichiers en un
  // appel, un Document + version 1 PAR fichier (pas d'assemblage, contrairement
  // à `assemblerPhotos`). `files` : tableau de `File`. Renvoie
  // `{documents, erreurs}` — un fichier au format refusé n'interrompt pas le lot.
  scanLot: ({ folder, files }) => {
    const fd = new FormData()
    fd.append('folder', folder)
    files.forEach((f) => fd.append('files', f))
    return api.post('/ged/documents/scan-lot/', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
  // ADOC27/XGED11 — Lot SÉPARÉ : les images d'un lot sont découpées en
  // plusieurs documents PDF à chaque page séparatrice (page blanche / QR).
  // Renvoie `{documents, …}` — un document par sous-lot détecté.
  deposerLotScansSepare: ({ folder, files }) => {
    const fd = new FormData()
    fd.append('folder', folder)
    files.forEach((f) => fd.append('files', f))
    return api.post('/ged/documents/deposer-lot-scans-separe/', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
  // GED32/WIR249 — Import en MASSE depuis un CSV de métadonnées (+ ZIP
  // optionnel des binaires, apparié par la colonne `fichier`). Renvoie
  // `{crees, documents, erreurs}` — une ligne en erreur n'interrompt pas l'import.
  importerEnMasse: ({ folder, csv, zip }) => {
    const fd = new FormData()
    fd.append('folder', folder)
    fd.append('csv', csv)
    if (zip) fd.append('zip', zip)
    return api.post('/ged/documents/import-masse/', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },

  // ── GED13 — Recherche & filtres avancés ──
  // Recherche plein-texte Postgres (GED11) : `params` = { q }.
  searchDocuments: (params) => api.get('/ged/documents/recherche/', { params }),
  // Recherche sémantique (GED12, dégrade en plein-texte sans clé) : { q }.
  semanticSearch: (params) => api.get('/ged/documents/semantique/', { params }),
  // FG352/WIR249 — DocQA : fragments GED les plus proches d'une question
  // (RAG, KEY-GATED — `enabled:false` + `results:[]` sans clé d'embedding,
  // jamais une erreur). `params` : { q, k? }.
  docqa: (params) => api.get('/ged/documents/docqa/', { params }),
  // Taxonomie de tags (GED9) pour le filtre par tag.
  getTags: (params) => api.get('/ged/tags/', { params }),

  // ══════════════════════════════════════════════════════════════════════
  // WIR164 — Checklist de pièces (XGED8), validation OCR (XGED13) & tampons
  // société (XGED16) : groupe (a) monté côté backend, écran de gestion.
  // ══════════════════════════════════════════════════════════════════════
  // XGED8 — Modèles de pièces requises (par cabinet ou par dossier précis).
  getExigences: (params) => api.get('/ged/exigences-dossier/', { params }),
  createExigence: (data) => api.post('/ged/exigences-dossier/', data),
  deleteExigence: (id) => api.delete(`/ged/exigences-dossier/${id}/`),
  // XGED8 — Demandes de pièces nommées (placeholder + relances).
  // `params` : { folder, statut }.
  getDemandesDocument: (params) => api.get('/ged/demandes-document/', { params }),
  createDemandeDocument: (data) => api.post('/ged/demandes-document/', data),
  relancerDemandeDocument: (id) =>
    api.post(`/ged/demandes-document/${id}/relancer/`),
  // XGED8 — État requis/présent/manquant combiné d'un dossier.
  getChecklist: (folderId) =>
    api.get('/ged/demandes-document/checklist/', { params: { folder: folderId } }),
  // XGED13 — File de validation d'extraction OCR (lecture + décision).
  getValidationsOcr: (params) => api.get('/ged/validations-ocr/', { params }),
  validerOcr: (id, data) =>
    api.post(`/ged/validations-ocr/${id}/valider/`, data ?? {}),
  // XGED16/WIR164 — Tampons PROPRES à la société (en plus des 3 tampons
  // système, toujours renvoyés par `getStampsDisponibles`).
  getTamponsSociete: (params) => api.get('/ged/tampons-societe/', { params }),
  createTamponSociete: (data) => api.post('/ged/tampons-societe/', data),
  deleteTamponSociete: (id) => api.delete(`/ged/tampons-societe/${id}/`),
  // Catalogue combiné (3 tampons système + tampons société) — labels bruts.
  getStampsDisponibles: () => api.get('/ged/annotations/tampons/'),
  // Appose un tampon (ou une note) sur une VERSION de document (couche
  // séparée, l'original n'est jamais modifié). `data` : { version,
  // type_annotation:'tampon'|'note', page?, x?, y?, contenu }.
  createAnnotation: (data) => api.post('/ged/annotations/', data),
  // XGED16/WIR249 — Exporte un PDF ANNOTÉ APLATI (nouveau fichier séparé,
  // l'original n'est jamais modifié) : `versionId` = la version tamponnée.
  // Sans PyMuPDF installé côté serveur : 400 explicite (jamais un 500).
  exportPdfAnnote: (versionId) =>
    api.get('/ged/annotations/export-annote/',
      { params: { version: versionId }, responseType: 'blob' }),

  // ══════════════════════════════════════════════════════════════════════
  // UX45 — Approbation & signature électronique.
  // ══════════════════════════════════════════════════════════════════════
  // GED18 — Demandes d'approbation / revue (lecture seule en CRUD ; création
  // via `documents/<id>/demander-revue/`, décision via approuver/rejeter).
  // `params` : { document, statut, en_attente }.
  getDemandesApprobation: (params) =>
    api.get('/ged/demandes-approbation/', { params }),
  // Lance une demande d'approbation sur un document.
  // `data` : { approbateur?, commentaire? }.
  demanderRevue: (documentId, data) =>
    api.post(`/ged/documents/${documentId}/demander-revue/`, data ?? {}),
  // Approuve une demande (avance le document revue→approuvé). `data` : { commentaire? }.
  approuverDemande: (id, data) =>
    api.post(`/ged/demandes-approbation/${id}/approuver/`, data ?? {}),
  // Rejette une demande (renvoie le document en correction). `data` : { commentaire? }.
  rejeterDemande: (id, data) =>
    api.post(`/ged/demandes-approbation/${id}/rejeter/`, data ?? {}),

  // GED27/28 — Modèles de documents (fusion → PDF). `params` : { actif }.
  getModelesDocument: (params) =>
    api.get('/ged/modeles-document/', { params }),
  createModeleDocument: (data) => api.post('/ged/modeles-document/', data),
  // Fusionne + rend le PDF, sans stocker (renvoie un blob PDF).
  rendreModele: (id, contexte) =>
    api.post(`/ged/modeles-document/${id}/rendre/`, { contexte: contexte ?? {} },
      { responseType: 'blob' }),
  // Fusionne, rend le PDF et le DÉPOSE comme document GED. Renvoie { document, created }.
  genererModele: (id, contexte) =>
    api.post(`/ged/modeles-document/${id}/generer/`, { contexte: contexte ?? {} }),

  // GED30 — Demandes de signature électronique (stub no-op sans provider).
  // `params` : { document, statut }.
  getDemandesSignature: (params) =>
    api.get('/ged/demandes-signature/', { params }),
  // Crée une demande de signature. `data` : { document, signataire_nom, signataire_email }.
  createDemandeSignature: (data) => api.post('/ged/demandes-signature/', data),
  // Enregistre la complétion d'une signature (webhook/manuel). `data` : { provider_ref? }.
  marquerSigne: (id, data) =>
    api.post(`/ged/demandes-signature/${id}/marquer-signe/`, data ?? {}),
  // XGED3/PACT185 — Télécharge le PDF final signé (champs aplatis), UNIQUEMENT
  // pour une demande déjà `signe` (sinon 409 — message serveur affiché tel
  // quel, jamais un défaut inventé côté client).
  pdfSigneDemande: (id) =>
    api.get(`/ged/demandes-signature/${id}/pdf-signe/`, { responseType: 'blob' }),
  // La page de preuve : qui a signé, quand, d'où.
  preuveDeSignature: (id) =>
    api.get(`/ged/demandes-signature/${id}/preuve/`, { responseType: 'blob' }),
  // ZGED14 — Prolonge l'échéance d'une demande `en_attente` (versant émetteur
  // des relances). `data` : { expires_at: '<iso>' }.
  prolongerDemandeSignature: (id, data) =>
    api.post(`/ged/demandes-signature/${id}/prolonger/`, data),

  // ══════════════════════════════════════════════════════════════════════
  // UX46 — Rétention, archivage légal & partage.
  // ══════════════════════════════════════════════════════════════════════
  // GED22 — Politiques de rétention. `params` : { actif }.
  getPolitiquesRetention: (params) =>
    api.get('/ged/politiques-retention/', { params }),
  createPolitiqueRetention: (data) =>
    api.post('/ged/politiques-retention/', data),
  updatePolitiqueRetention: (id, data) =>
    api.patch(`/ged/politiques-retention/${id}/`, data),
  deletePolitiqueRetention: (id) =>
    api.delete(`/ged/politiques-retention/${id}/`),
  // Documents ÉCHUS au regard de leur politique (consultatif — ne supprime rien).
  getDocumentsEchus: () => api.get('/ged/politiques-retention/echus/'),

  // GED23 — Archivages légaux (write-once). `params` : { document }.
  getArchivagesLegaux: (params) =>
    api.get('/ged/archivages-legaux/', { params }),
  // Archive légalement un document. `data` : { document, motif?, retain_until? }.
  createArchivageLegal: (data) => api.post('/ged/archivages-legaux/', data),
  // XGED6/WIR249 — Dossier de PREUVE JSON d'un archivage légal (hash au
  // dépôt, contrôles d'intégrité successifs, horodatages loi 43-20) +
  // déclenchement d'un contrôle d'intégrité immédiat (hors sweep planifié).
  // NON CONSOMMÉS PAR UN ÉCRAN dans cette tâche : ces deux routes vivent
  // conceptuellement dans la gestion de l'archivage légal (onglet dédié de
  // `RetentionPage.jsx`, hors périmètre fichiers de WIR249) — wrappers prêts
  // pour ce futur câblage, jamais appelés depuis GedNavigator/NumeriserPage/
  // ChecklistPage.
  dossierPreuveArchivage: (archivageId) =>
    api.get(`/ged/archivages-legaux/${archivageId}/dossier-preuve/`),
  verifierIntegriteArchives: () =>
    api.post('/ged/archivages-legaux/verifier-integrite/'),

  // GED24 — Legal holds (gel anti-suppression). `params` : { document, actif }.
  getLegalHolds: (params) => api.get('/ged/legal-holds/', { params }),
  // Pose un legal hold. `data` : { document, motif? }.
  createLegalHold: (data) => api.post('/ged/legal-holds/', data),
  // Lève ce hold (et tout hold actif du même document). Renvoie { leves }.
  leverLegalHold: (id) => api.post(`/ged/legal-holds/${id}/lever/`),

  // Ce qui est branché sur ce serveur : { office, ocr, assistant }.
  getOutils: () => api.get('/ged/outils/', SANS_TOAST),
  // GED20 — Partages publics tokenisés. `params` : { document, actif }.
  getPartages: (params) => api.get('/ged/partages/', { params }),
  // Crée un partage. `data` : { document, expires_at?, password?, quota_max?, watermark? }.
  createPartage: (data) => api.post('/ged/partages/', data),
  // DT-13 — change la date de fin (`expires_at`) d'un partage ouvert.
  updatePartage: (id, data) => api.patch(`/ged/partages/${id}/`, data),
  // Révoque un partage (kill-switch actif=False).
  revoquerPartage: (id) => api.post(`/ged/partages/${id}/revoquer/`),

  // GED36 — Quota de stockage société. Lecture d'état + réglage admin.
  getQuotaStockage: (params) => api.get('/ged/quotas-stockage/', { params }),
  getQuotaEtat: () => api.get('/ged/quotas-stockage/etat/'),
  // Fixe le quota (idempotent par société). `data` : { quota_octets }.
  setQuotaStockage: (data) => api.post('/ged/quotas-stockage/', data),

  // GED35 — Journal d'audit d'accès (lecture seule, responsable/admin).
  // `params` : { document, utilisateur, type_acces }.
  getJournalAcces: (params) => api.get('/ged/journal-acces/', { params }),

  // ══════════════════════════════════════════════════════════════════════
  // UX47 — Tags & liens transverses.
  // ══════════════════════════════════════════════════════════════════════
  // GED9 — Taxonomie de tags. `params` : { parent }.
  createTag: (data) => api.post('/ged/tags/', data),
  updateTag: (id, data) => api.patch(`/ged/tags/${id}/`, data),
  deleteTag: (id) => api.delete(`/ged/tags/${id}/`),
  // Documents portant ce tag (option `?descendants=1`).
  getTagDocuments: (id, params) =>
    api.get(`/ged/tags/${id}/documents/`, { params }),

  // GED9 — Affectations tag↔document (M2M explicite). `params` : { document, tag }.
  getTagAssignments: (params) =>
    api.get('/ged/tag-assignments/', { params }),
  // Affecte un tag à un document. `data` : { document, tag }.
  createTagAssignment: (data) => api.post('/ged/tag-assignments/', data),
  deleteTagAssignment: (id) => api.delete(`/ged/tag-assignments/${id}/`),

  // DT-35 — toutes les pièces d'une fiche, jointes et bibliothèque : { model, id }.
  getPieces: (params) => api.get('/ged/pieces/', { params }),
  // DT-50 — pièces attendues par une fiche : { model, id } ; créer ajoute { libelle, echeance }.
  // DT-49 — ce qu'un chantier attend : [{ libelle, presente }].
  getPiecesAttendues: (params) => api.get('/ged/pieces/attendues/', { params }),
  getPiecesDemandees: (params) => api.get('/ged/pieces/demandes/', { params }),
  demanderPiece: (data) => api.post('/ged/pieces/demandes/', data),
  annulerDemandePiece: (id) => api.post(`/ged/pieces/demandes/${id}/annuler/`),
  // DT-39 — bibliothèque et pièces jointes des fiches : { q }.
  rechercherPieces: (params) => api.get('/ged/pieces/recherche/', { params }),
  // DT-55 — le document visible qui a déjà ce contenu (SHA-256), ou `null`.
  getDocumentDejaLa: (empreinte) => api.get('/ged/pieces/deja-la/', { params: { empreinte }, suppressErrorToast: true }),
  // DT-54 — documents sans fiche, chacun avec trois fiches proposées au plus.
  getDocumentsAClasser: () => api.get('/ged/pieces/a-classer/'),
  // « Ne concerne aucune fiche », et son annulation.
  neConcerneAucuneFiche: (id) => api.post(`/ged/pieces/a-classer/${id}/aucune-fiche/`),
  remettreAClasser: (id) => api.delete(`/ged/pieces/a-classer/${id}/aucune-fiche/`),
  // GED6 — Liens polymorphes document↔objet métier. `params` : { document } OU
  // reverse lookup { model, id } (ex. model='ventes.devis').
  getLiens: (params) => api.get('/ged/liens/', { params }),
  // Crée un lien. `data` : { document, model, id }.
  createLien: (data) => api.post('/ged/liens/', data),
  deleteLien: (id) => api.delete(`/ged/liens/${id}/`),

  // Documents (réutilisé par les écrans avancés pour peupler les sélecteurs).
  getDocumentsList: (params) => api.get('/ged/documents/', { params }),

  // ══════════════════════════════════════════════════════════════════════
  // XGED1/XGED2 — Cérémonie de signature PUBLIQUE (sans login, loi 53-05).
  // Résolue par jeton uniquement ; ces routes sont AllowAny côté serveur.
  // ══════════════════════════════════════════════════════════════════════
  // Consulte une demande de signature mono-signataire (métadonnées + champs).
  getSignaturePublique: (token) => api.get(`/ged/signature/${token}/`, SANS_TOAST),
  // Signe : { consentement, signature_texte?, signature_tracee?, valeurs_champs? }.
  signerPublique: (token, data) =>
    api.post(`/ged/signature/${token}/`, { action: 'signer', ...(data ?? {}) }, SANS_TOAST),
  // Refuse : { motif }.
  refuserPublique: (token, data) =>
    api.post(`/ged/signature/${token}/`, { action: 'refuser', ...(data ?? {}) }, SANS_TOAST),

  // XGED2 — jeton PROPRE à un destinataire du circuit multi-signataires.
  getSignatairePublique: (token) => api.get(`/ged/signataire/${token}/`, SANS_TOAST),
  signerSignataire: (token, data) =>
    api.post(`/ged/signataire/${token}/`, { action: 'signer', ...(data ?? {}) }, SANS_TOAST),
  refuserSignataire: (token, data) =>
    api.post(`/ged/signataire/${token}/`, { action: 'refuser', ...(data ?? {}) }, SANS_TOAST),
  // ZGED2 — code d'authentification extra (OTP) avant de débloquer la signature.
  envoyerCodeSignataire: (token) =>
    api.post(`/ged/signataire/${token}/`, { action: 'envoyer-code' }, SANS_TOAST),
  validerCodeSignataire: (token, code) =>
    api.post(`/ged/signataire/${token}/`, { action: 'valider-code', code }, SANS_TOAST),

  // ══════════════════════════════════════════════════════════════════════
  // XGED7 — Lien PUBLIC de DÉPÔT (upload-request, sans login).
  // ══════════════════════════════════════════════════════════════════════
  // Infos du lien (message d'instruction + quota restant).
  getDepotPublic: (token) => api.get(`/ged/depot/${token}/`, SANS_TOAST),
  // DT-16 — qui envoie quoi, et jusqu'à quand (ne compte aucun téléchargement).
  getPartagePublic: (token) => api.get(`/ged/public/${token}/infos/`, SANS_TOAST),
  // ASEC77 — ouvre un partage public (page /ged/partage/:token) : GET direct
  // sans mot de passe, POST `{password}` sinon (jamais en query string —
  // ASEC39). Réponse en blob ; un corps d'erreur JSON est relu pour que
  // `errMessage` affiche le message du serveur (dont « Trop d'essais »).
  // DT-52 — `voulu` : { document } en choisit un, { tout: 1 } les rend en ZIP.
  ouvrirPartagePublic: (token, password, voulu) => {
    const url = `/ged/public/${token}/`
    const req = password
      ? api.post(url, { password }, { ...SANS_TOAST, params: voulu, responseType: 'blob', timeout: DELAI_FICHIER_MS })
      : api.get(url, { ...SANS_TOAST, params: voulu, responseType: 'blob', timeout: DELAI_FICHIER_MS })
    return req.catch(async (err) => {
      const data = err?.response?.data
      if (data && typeof data.text === 'function') {
        try { err.response.data = JSON.parse(await data.text()) } catch { /* corps non JSON */ }
      }
      throw err
    })
  },
  // Le bon mot de passe d'un lien à plusieurs documents en montre la liste (aucun téléchargement compté).
  listerPartagePublic: (token, password) => api.post(`/ged/public/${token}/`, { password }, { ...SANS_TOAST, params: { liste: 1 } }),
  // Dépose un fichier via le lien. `data` : { file, nom?, email? }.
  deposerPublique: (token, { file, nom, email }) => {
    const fd = new FormData()
    fd.append('file', file)
    if (nom) fd.append('nom', nom)
    if (email) fd.append('email', email)
    return api.post(`/ged/depot/${token}/`, fd, {
      ...SANS_TOAST,
      timeout: DELAI_FICHIER_MS,
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },

  // XGED2 — circuit multi-signataires (ordre/rôle) sur une demande.
  // Création groupée : `data` = { document, destinataires:[{nom,email?,
  // telephone?,role?,ordre?,role_signataire?}], routage?, expires_at?,
  // relance_cadence_jours? } → services.creer_demande_multi_signataires.
  creerDemandeMultiSignataires: (data) =>
    api.post('/ged/demandes-signature/creer-multi/', data),
  // Destinataires (LECTURE SEULE — créés via creer-multi).
  getSignatairesDemande: (params) =>
    api.get('/ged/signataires-demande/', { params }),
  // Rôles de signataire réutilisables (approbateur/témoin/…), CRUD.
  getRolesSignataire: (params) => api.get('/ged/roles-signataire/', { params }),
  // XGED3 — champs de signature positionnés (page/x/y) sur une demande, CRUD.
  getChampsSignature: (params) => api.get('/ged/champs-signature/', { params }),
  createChampSignature: (data) => api.post('/ged/champs-signature/', data),
  deleteChampSignature: (id) => api.delete(`/ged/champs-signature/${id}/`),
  getTypesChampSignature: (params) =>
    api.get('/ged/types-champ-signature/', { params }),
  // ZGED3 — tableau de bord / kanban des demandes de signature.
  getTableauBordSignatures: (params) =>
    api.get('/ged/demandes-signature/tableau-bord/', { params }),
  // XGED2 — annuler une demande (action émetteur).
  annulerDemandeSignature: (id) =>
    api.post(`/ged/demandes-signature/${id}/annuler/`),

  // GED14 — aperçu inline même-origine d'une version (proxy binaire Django).
  // URL directe (consommée par <iframe>/<img> src, pas un appel axios JSON).
  apercuVersionUrl: (versionId) =>
    `/api/django/ged/versions/${versionId}/apercu/`,
  // DT-14 — octets d'une version, pour « Télécharger ».
  telechargerVersion: (versionId) =>
    api.get(`/ged/versions/${versionId}/apercu/`, { responseType: 'blob' }),
  // Versions d'un document (pour choisir la version à prévisualiser).
  getVersions: (params) => api.get('/ged/versions/', { params }),
  // ADOC11 — nombre de pages d'une version PDF (`{ pages }`) : l'écran
  // Caviarder propose les pages 1..N au lieu d'une saisie libre.
  getVersionPages: (versionId) => api.get(`/ged/versions/${versionId}/pages/`),

  // XGED24 — Caviardage (rédaction) définitif de zones d'un PDF, sur une
  // COPIE publiée (l'original n'est JAMAIS modifié). `zones` : liste de
  // { page (0-based), x0, y0, x1, y1 } en POURCENTAGE (0-100) de la page —
  // même convention que les annotations (XGED16). Renvoie le nouveau
  // document créé (`custom_data.caviarde_depuis` trace l'original).
  caviarderDocument: (documentId, { zones, version } = {}) =>
    api.post(`/ged/documents/${documentId}/caviarder/`, {
      zones: zones ?? [], ...(version ? { version } : {}),
    }),

  // XGED10 — Scission : `pointsDeCoupe` = numéros de PAGE 1-based où
  // commence chaque nouveau segment (ex. [1,3] sur 6 pages → [1-2],[3-6]).
  // Renvoie la liste des documents créés (l'original n'est jamais modifié).
  scinderDocument: (documentId, { pointsDeCoupe, version } = {}) =>
    api.post(`/ged/documents/${documentId}/scinder/`, {
      points_de_coupe: pointsDeCoupe ?? [], ...(version ? { version } : {}),
    }),
  // XGED10 — Fusion de plusieurs PDF (ordonnés). Sans `cible` : nouveau
  // document dans le dossier du 1er source. Avec `cible` : nouvelle version
  // du document existant.
  fusionnerDocuments: ({ documents, cible, nom } = {}) =>
    api.post('/ged/documents/fusionner/', {
      documents: documents ?? [], ...(cible ? { cible } : {}), ...(nom ? { nom } : {}),
    }),
  // XGED17 — Diff de métadonnées (+ texte si OCR/plein-texte dispo) entre
  // deux versions d'un même document.
  comparerVersions: (documentId, v1, v2) =>
    api.get(`/ged/documents/${documentId}/comparer/`, { params: { v1, v2 } }),
  // GED15 — Restaure le document à une version antérieure (non destructif :
  // crée une NOUVELLE version copiée depuis `versionId`, historique préservé).
  restaurerVersionDocument: (documentId, versionId) =>
    api.post(`/ged/documents/${documentId}/restaurer/`, { version: versionId }),

  // ══════════════════════════════════════════════════════════════════════
  // GED26 — Corbeille (soft-delete réversible + purge définitive).
  // ══════════════════════════════════════════════════════════════════════
  getCorbeille: (params) => api.get('/ged/documents/corbeille/', { params }),
  mettreEnCorbeille: (id) =>
    api.post(`/ged/documents/${id}/mettre-en-corbeille/`),
  restaurerCorbeille: (id) =>
    api.post(`/ged/documents/${id}/restaurer-corbeille/`),
  purgerDocument: (id) => api.post(`/ged/documents/${id}/purger/`),

  // GED16 — Check-out / check-in (verrou d'extraction).
  checkOutDocument: (id) => api.post(`/ged/documents/${id}/check-out/`),
  checkInDocument: (id) => api.post(`/ged/documents/${id}/check-in/`),
  // ZGED9/WIR249 — Verrou d'AVERTISSEMENT léger (« en cours d'édition »),
  // DISTINCT du check-out GED16 : n'empêche jamais la lecture, affiche un
  // bandeau à tous. `data` : { motif? }. 409 si déjà posé par un autre.
  verrouillerDocument: (id, data) =>
    api.post(`/ged/documents/${id}/verrouiller/`, data ?? {}),
  deverrouillerDocument: (id) =>
    api.post(`/ged/documents/${id}/deverrouiller/`),
  // GED33/WIR249 — OCR ce document (pièce CIN/facture/BL) → métadonnées
  // typées fusionnées ADDITIVEMENT dans `custom_data` (jamais d'écrasement).
  // `data` : { type_piece? }. Renvoie { document, metadonnees, ocr_enabled }.
  ocrPiece: (id, data) => api.post(`/ged/documents/${id}/ocr-piece/`, data ?? {}),
  // GED17/WIR249 — Fait avancer le document dans son cycle de vie documentaire
  // LOCAL à la GED (brouillon→revue→approuvé→archivé→obsolète), SÉPARÉ du
  // funnel STAGES.py. `statut` : la cible ; 400 si transition non autorisée.
  cycleVieDocument: (id, statut) =>
    api.post(`/ged/documents/${id}/cycle-vie/`, { statut }),
  // XGED30/WIR249 — Éditeur Office embarqué (Collabora/OnlyOffice), KEY-GATED
  // (`GED_OFFICE_URL`) : 400 explicite sans URL configurée. Pose le check-out
  // (GED16) et renvoie { editor_url, document_id }.
  officeOuvrir: (id) => api.post(`/ged/documents/${id}/office-ouvrir/`),
  // XGED14 — Opérations en lot sur une multi-sélection de documents.
  // `data` : { documents:[<id>,...], operation:'tagger'|'detaguer'|'deplacer'|
  // 'corbeille'|'partager'|'demander_signature'|'demander_revue', params?:{} }.
  // JAMAIS `telecharger_zip` par ce wrapper (réponse JSON) : voir
  // `telechargerZipLot` dédié ci-dessous (réponse blob binaire).
  operationsLot: (data) => api.post('/ged/documents/operations-lot/', data),
  // XGED14 — wrapper DÉDIÉ pour `telecharger_zip` : SEULE variante de
  // operations-lot qui renvoie un ZIP binaire (jamais via `operationsLot`
  // générique, qui n'attend jamais de blob). `documentIds` : [<id>,...].
  telechargerZipLot: (documentIds) =>
    api.post('/ged/documents/operations-lot/',
      { documents: documentIds, operation: 'telecharger_zip' },
      { responseType: 'blob' }),

  // ══════════════════════════════════════════════════════════════════════
  // WIR70 — surfaces GED déjà exposées mais sans consommateur frontend.
  // ══════════════════════════════════════════════════════════════════════
  // Timeline d'un document (audit chronologique).
  getTimeline: (id) => api.get(`/ged/documents/${id}/timeline/`),
  // Rapport ACL « qui voit ce document et pourquoi » (+ export CSV).
  getPermissionsEffectives: (id) =>
    api.get(`/ged/documents/${id}/permissions-effectives/`),
  exportPermissionsEffectivesCsv: (id) =>
    api.get(`/ged/documents/${id}/permissions-effectives/`,
      { params: { format: 'csv' }, responseType: 'blob' }),
  // ZGED7 — favori personnel (toggle) : renvoie { favori: bool } après bascule.
  toggleFavoriDocument: (id, favori) =>
    api.post(`/ged/documents/${id}/favori/`, { favori }),
  // GED35 — mes documents récents / mes favoris (personnels, jamais d'un collègue).
  getMesRecents: (params) => api.get('/ged/mes-recents/', { params }),
  getMesFavoris: () => api.get('/ged/mes-favoris/'),
  // XGED26 — analytique workflow & signature (gestion/admin).
  getAnalytique: (params) => api.get('/ged/analytique/', { params }),

  // ══════════════════════════════════════════════════════════════════════
  // WIR163 — Gestion des droits d'accès GED19 (AclGed) : accorder/révoquer
  // une entrée sur un dossier/document (lecture : tout rôle ; écriture :
  // responsable/admin). Effet immédiat sur `documents_visible_to_user` —
  // aucun cache.
  // ══════════════════════════════════════════════════════════════════════
  // `params` : { folder, document, niveau }.
  getAcls: (params) => api.get('/ged/acls/', { params }),
  // `data` : { folder? , document?, utilisateur?, role?, niveau, herite? }
  // (exactement un dossier OU document ; au moins un utilisateur OU rôle).
  createAcl: (data) => api.post('/ged/acls/', data),
  updateAcl: (id, data) => api.patch(`/ged/acls/${id}/`, data),
  deleteAcl: (id) => api.delete(`/ged/acls/${id}/`),
  // Réutilise l'endpoint /users/ existant (portée société côté serveur) —
  // même patron que `messagesApi.listCompanyMembers` — pour peupler le
  // sélecteur « utilisateur » du formulaire d'octroi ACL.
  getUsers: (params) => api.get('/users/', { params }),
  // ZGED8 — Vues enregistrées (recherches/filtres sauvegardés, partageables).
  // Lecture : ses vues privées + les vues partagées de la société.
  getVues: (params) => api.get('/ged/vues/', { params }),
  // `data` : { nom, criteres:{query?,tagId?,semantic?}, partagee? }.
  createVue: (data) => api.post('/ged/vues/', data),
  deleteVue: (id) => api.delete(`/ged/vues/${id}/`),
  // Lien de dépôt public tokenisé (la page publique PublicDepotPage fonctionne).
  getDepotsPublics: (params) => api.get('/ged/depots-publics/', { params }),
  createDepotPublic: (data) => api.post('/ged/depots-publics/', data),
  // DT-03 — change la date de fin (`expires_at`) d'un lien de dépôt ouvert.
  updateDepotPublic: (id, data) => api.patch(`/ged/depots-publics/${id}/`, data),
  // DT-04 — coupe un lien de dépôt (la page publique le dit révoqué).
  revoquerDepotPublic: (id) => api.post(`/ged/depots-publics/${id}/revoquer/`),

  // ══════════════════════════════════════════════════════════════════════
  // PACT131 — Coffres-forts documentaires (GED8, employé OU client).
  // ══════════════════════════════════════════════════════════════════════
  // `params` : pas de filtre serveur particulier — la liste est déjà bornée
  // par ACL (`selectors.coffres_for_user`, employé = ses coffres, admin = tous).
  getCoffres: (params) => api.get('/ged/coffres/', { params }),
  // Crée un coffre. `data` : { nom, description?, proprietaire? , client? }
  // (exactement l'un des deux, jamais les deux — revalidé côté serveur).
  createCoffre: (data) => api.post('/ged/coffres/', data),
  deleteCoffre: (id) => api.delete(`/ged/coffres/${id}/`),
  // Documents classés dans ce coffre (ACL déjà appliquée par `get_queryset`).
  getCoffreDocuments: (id) => api.get(`/ged/coffres/${id}/documents/`),

  // ══════════════════════════════════════════════════════════════════════
  // PACT132 — Règles de dossier : action automatique au dépôt (XGED19).
  // ══════════════════════════════════════════════════════════════════════
  // `params` : { folder }.
  getReglesDossier: (params) => api.get('/ged/regles-dossier/', { params }),
  // `data` : { folder, nom, condition_group, actions, actif?, ordre? } —
  // `condition_group` validé côté serveur (`core.rules`), `actions` = liste
  // ordonnée `[{type, params}]` exécutée en séquence.
  createRegleDossier: (data) => api.post('/ged/regles-dossier/', data),
  updateRegleDossier: (id, data) => api.patch(`/ged/regles-dossier/${id}/`, data),
  deleteRegleDossier: (id) => api.delete(`/ged/regles-dossier/${id}/`),
  // Journal des 20 dernières exécutions de cette règle (le plus récent d'abord).
  getExecutionsRegleDossier: (id) => api.get(`/ged/regles-dossier/${id}/executions/`),

  // ══════════════════════════════════════════════════════════════════════
  // PACT133 — Règles ACL par métadonnée (XGED21, couche dynamique).
  // ══════════════════════════════════════════════════════════════════════
  getReglesAclMetadonnee: (params) =>
    api.get('/ged/regles-acl-metadonnee/', { params }),
  // `data` : { nom, condition_group, role, niveau, priorite?, actif? }.
  createRegleAclMetadonnee: (data) =>
    api.post('/ged/regles-acl-metadonnee/', data),
  updateRegleAclMetadonnee: (id, data) =>
    api.patch(`/ged/regles-acl-metadonnee/${id}/`, data),
  deleteRegleAclMetadonnee: (id) =>
    api.delete(`/ged/regles-acl-metadonnee/${id}/`),

  // ══════════════════════════════════════════════════════════════════════
  // PACT134 — Demandes de disposition en fin de rétention (XGED23).
  // ══════════════════════════════════════════════════════════════════════
  // `params` : { statut }.
  getDemandesDisposition: (params) =>
    api.get('/ged/demandes-disposition/', { params }),
  // Propose un lot. `data` : { libelle, action:'detruire'|'archiver', documents:[<id>,...] }.
  createDemandeDisposition: (data) =>
    api.post('/ged/demandes-disposition/', data),
  approuverDisposition: (id, data) =>
    api.post(`/ged/demandes-disposition/${id}/approuver/`, data ?? {}),
  rejeterDisposition: (id, data) =>
    api.post(`/ged/demandes-disposition/${id}/rejeter/`, data ?? {}),
  // Exécute une demande APPROUVÉE : détruit/archive le lot, émet un
  // certificat immuable par document réellement détruit.
  executerDisposition: (id) =>
    api.post(`/ged/demandes-disposition/${id}/executer/`),

  // ══════════════════════════════════════════════════════════════════════
  // PACT135 — Envoi en masse de demandes de signature (XGED27).
  // ══════════════════════════════════════════════════════════════════════
  getLotsEnvoi: (params) => api.get('/ged/lots-envoi/', { params }),
  // Un modèle + N destinataires (CSV `nom,email,…` OU une sélection de
  // clients CRM) → un document + une demande de signature PAR destinataire,
  // suivis sous CE lot (compteurs envoyé/vu/signé/refusé).
  envoyerLotSignature: ({ modele, libelle, csvFile, clientIds }) => {
    if (csvFile) {
      const fd = new FormData()
      fd.append('modele', modele)
      if (libelle) fd.append('libelle', libelle)
      fd.append('csv', csvFile)
      return api.post('/ged/lots-envoi/envoi-masse/', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
    }
    return api.post('/ged/lots-envoi/envoi-masse/', {
      modele, libelle, clients: clientIds ?? [],
    })
  },

  // ══════════════════════════════════════════════════════════════════════
  // PACT136 — Routage documentaire automatique (ZGED6).
  // ══════════════════════════════════════════════════════════════════════
  getRoutagesDocumentaires: (params) =>
    api.get('/ged/routages-documentaires/', { params }),
  // `data` : { source, cabinet_cible, dossier_cible, tags_defaut?, actif? }.
  createRoutageDocumentaire: (data) =>
    api.post('/ged/routages-documentaires/', data),
  updateRoutageDocumentaire: (id, data) =>
    api.patch(`/ged/routages-documentaires/${id}/`, data),
  deleteRoutageDocumentaire: (id) =>
    api.delete(`/ged/routages-documentaires/${id}/`),

  // ══════════════════════════════════════════════════════════════════════
  // PACT137 — Planifications de document (XGED15, notification J-échéance).
  // ══════════════════════════════════════════════════════════════════════
  // `params` : { document }.
  getPlanificationsDocument: (params) =>
    api.get('/ged/planifications/', { params }),
  // `data` : { document, libelle, echeance, assigne_a? }.
  createPlanificationDocument: (data) =>
    api.post('/ged/planifications/', data),
  updatePlanificationDocument: (id, data) =>
    api.patch(`/ged/planifications/${id}/`, data),
  deletePlanificationDocument: (id) =>
    api.delete(`/ged/planifications/${id}/`),
}

export default gedApi
