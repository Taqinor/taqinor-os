import api from './axios'
import { ENVOI_FICHIER } from '../features/lien/envoi'
import { tourneeRapide } from '../features/offlinesync/lectureRapide'

// Corps multipart d'une photo d'intervention (F7) ; geo = lat, lng,
// accuracy_m, client_ts best-effort (revue chantier 26/10/2026).
function formulairePhoto(file, slot, phase, geo) {
  const fd = new FormData()
  fd.append('file', file)
  if (slot) fd.append('slot', slot)
  if (phase) fd.append('phase', phase)
  const g = geo || {}
  if (g.lat != null) fd.append('lat', String(g.lat))
  if (g.lng != null) fd.append('lng', String(g.lng))
  if (g.accuracy_m != null) fd.append('accuracy_m', String(g.accuracy_m))
  if (g.client_ts) fd.append('client_ts', g.client_ts)
  return fd
}

// L'écran dit lui-même le refus, en clair : le message commun nommait en plus le champ technique.
const MUET = { suppressErrorToast: true }

const installationsApi = {
  // Chantiers
  getInstallations: (params) => api.get('/installations/chantiers/', { params }),
  getInstallation: (id, config) => api.get(`/installations/chantiers/${id}/`, config),
  // ACAL589 — plan de pose (SVG) du calepinage retenu, pour le terrain ;
  // contrat `installations/calepinage_plan_pose.json`.
  getPlanPose: (id) => api.get(`/installations/chantiers/${id}/plan-pose/`),
  createInstallation: (data) => api.post('/installations/chantiers/', data),
  updateInstallation: (id, data, config) => api.patch(`/installations/chantiers/${id}/`, data, config),
  // Glisser du tableau « Tous les chantiers » : l'écran dit lui-même le refus, dans son bandeau (pas de seconde bulle).
  deplacerChantier: (id, statut) => api.patch(`/installations/chantiers/${id}/`, { statut }, { suppressErrorToast: true, passeOutreCourt: true }),
  deleteInstallation: (id, config) => api.delete(`/installations/chantiers/${id}/`, config),
  createFromDevis: (devisId) =>
    api.post('/installations/chantiers/creer-depuis-devis/', { devis: devisId }),
  getHistorique: (id) => api.get(`/installations/chantiers/${id}/historique/`),
  noter: (id, body) => api.post(`/installations/chantiers/${id}/noter/`, { body }),
  // ACHT1200 — fiche v2 : l'argent (403 pour le technicien, sans toast : le bloc
  // n'est simplement pas rendu) et le fil paginé ; contrats chantier_argent / chantier_fil.
  getChantierArgent: (id) => api.get(`/installations/chantiers/${id}/argent/`, { suppressErrorToast: true }),
  getChantierFil: (id, page = 1) =>
    api.get(`/installations/chantiers/${id}/fil/`, { params: { page }, suppressErrorToast: true }),
  // « Ce que voit le client » (contrat chantier_suivi_client) : lecture seule, refus dit dans l'aperçu.
  getSuiviClient: (id) => api.get(`/installations/chantiers/${id}/suivi-client/`, { suppressErrorToast: true }),
  // Devis accepté et reçu de l'acompte, au bureau seulement (contrat chantier_documents_vente).
  getDocumentsVente: (id) => api.get(`/installations/chantiers/${id}/documents-vente/`, { suppressErrorToast: true }),
  // Photo de l'aperçu : l'adresse signée (dix minutes) est servie par `suivi-client/` ; lue en blob.
  getPhotoApercuClient: (url) => api.get(url, { responseType: 'blob', suppressErrorToast: true }),
  miseEnService: (id, data) =>
    api.post(`/installations/chantiers/${id}/mise-en-service/`, data),
  annuler: (id, motif) => api.post(`/installations/chantiers/${id}/annuler/`, { motif }),
  reactiver: (id) => api.post(`/installations/chantiers/${id}/reactiver/`),
  // ACSV4 — annule UNE intervention (motif obligatoire).
  annulerIntervention: (id, motif) => api.post(`/installations/interventions/${id}/annuler/`, { motif }),
  // N4/N9 — checklist d'exécution + saisie de n° de série.
  getChecklist: (id, config) => api.get(`/installations/chantiers/${id}/checklist/`, config),
  cocherChecklist: (id, payload) =>
    api.post(`/installations/chantiers/${id}/cocher-checklist/`, payload),
  // NTMOB11 — métadonnées (étape + géoloc/horodatage) d'une photo de
  // checklist déjà uploadée via recordsApi.uploadAttachment.
  ajouterChecklistPhotoMeta: (id, payload) =>
    api.post(`/installations/chantiers/${id}/checklist-photo/`, payload),
  // NTMOB16 — signature client tracée sur le bon de livraison chantier
  // (distinct de installationsApi.signerClient, réservé aux interventions).
  // CIQ637 — signataire nommé (fonction, société) et co-signataire facultatif :
  // seuls les champs fournis partent (le serveur ignore ceux qui manquent).
  signerClientChantier: (id, { signature_client, signataire_nom, ...extra }) =>
    api.post(`/installations/chantiers/${id}/signer-client/`,
      { signature_client, signataire_nom, ...extra }),
  // CIQ637 — réception définitive (réserves toutes levées) : 400 FR listant
  // les réserves ouvertes en cas de refus.
  prononcerReceptionDefinitive: (id, motif) => // ACSV35 — motif de dérogation Directeur (facultatif)
    api.post(`/installations/chantiers/${id}/reception-definitive/`, motif ? { motif_derogation: motif } : {}),
  // N4 — étapes modèle de checklist (Paramètres → Chantiers).
  getChecklistEtapes: (templateId, params) =>
    api.get('/installations/checklist-etapes/',
      templateId || params ? { params: { ...(templateId ? { template: templateId } : {}), ...params } } : undefined),
  saveChecklistEtape: (id, data) => id
    ? api.patch(`/installations/checklist-etapes/${id}/`, data)
    : api.post('/installations/checklist-etapes/', data),
  deleteChecklistEtape: (id) => api.delete(`/installations/checklist-etapes/${id}/`),

  // N74 — modèles nommés de checklist, auto-sélectionnés par type d'installation.
  getChecklistTemplates: () => api.get('/installations/checklist-templates/'),
  saveChecklistTemplate: (id, data) => id
    ? api.patch(`/installations/checklist-templates/${id}/`, data)
    : api.post('/installations/checklist-templates/', data),
  deleteChecklistTemplate: (id) => api.delete(`/installations/checklist-templates/${id}/`),

  // CH1/CH5 — étapes/gates configurables du cycle de vie chantier (Directeur).
  getStagesChantier: (params) => api.get('/installations/etapes-chantier/', { params }),
  // ZB-1 — MUET : l'onglet « Étapes chantier » dit lui-même le refus (une bulle).
  saveStageChantier: (id, data) => id
    ? api.patch(`/installations/etapes-chantier/${id}/`, data, MUET)
    : api.post('/installations/etapes-chantier/', data, MUET),
  deleteStageChantier: (id) => api.delete(`/installations/etapes-chantier/${id}/`, MUET),

  // CH2 — parcours d'étapes du chantier + état de gate par étape (timeline).
  getEtapesChantier: (id) => api.get(`/installations/chantiers/${id}/etapes/`),
  // CH2 — avance à l'étape `cle` donnée, ou à la suivante si omise. Rejet 400
  // avec `{detail, raisons[]}` si un gate bloquant n'est pas satisfait.
  avancerEtape: (id, cle, motifOverrideAcompte) =>
    api.post(`/installations/chantiers/${id}/avancer-etape/`, {
      ...(cle ? { etape: cle } : {}),
      // ACHT60 — dérogation « acompte non reçu » lue par le serveur.
      ...(motifOverrideAcompte ? { motif_override_acompte: motifOverrideAcompte } : {}),
    }),

  // CH3 — fiche de recette IEC 62446-1 (mise en service structurée).
  getRecette: (id) => api.get(`/installations/chantiers/${id}/recette/`),
  ouvrirRecette: (id) => api.post(`/installations/chantiers/${id}/recette/`, {}),
  // WIR202/CH3 — la fiche s'ouvrait VIDE et rien ne pouvait la remplir : le
  // ViewSet `recettes-commissioning` (écriture Responsable/Admin) n'avait
  // aucun appelant côté client. `recetteId` est l'id de la FICHE (pas du
  // chantier). Aucun prix ni marge n'est manipulé ici — essais uniquement.
  getRecetteRecord: (recetteId) =>
    api.get(`/installations/recettes-commissioning/${recetteId}/`),
  updateRecette: (recetteId, data) =>
    api.patch(`/installations/recettes-commissioning/${recetteId}/`, data),
  // CH3/FG275 — relevé I-V par string ; l'écart de Pmax et le drapeau de
  // défaut sont calculés CÔTÉ SERVEUR (jamais recalculés ici).
  ajouterReleveIv: (recetteId, data) =>
    api.post(`/installations/recettes-commissioning/${recetteId}/ajouter-iv/`, data),
  // ACAL668 — Voc / Isc / Pmax attendus par chaîne, lus sur le calepinage
  // retenu (ACAL667, contrat `installations/recette_valeurs_attendues.json`).
  valeursAttendues: (recetteId, params) =>
    api.get(`/installations/recettes-commissioning/${recetteId}/valeurs-attendues/`, { params }),

  // CIQ636 — réserves du CHANTIER (recette / réception, contrat
  // `recette_ci.json` bloc `reserves`) : liste, ajout, levée.
  getReservesChantier: (id) => api.get(`/installations/chantiers/${id}/reserves/`),
  ajouterReserveChantier: (id, payload) =>
    api.post(`/installations/chantiers/${id}/reserves/`, payload, { suppressErrorToast: true }),
  leverReserveChantier: (id, reserveId, payload = {}) =>
    api.post(`/installations/chantiers/${id}/reserves/${reserveId}/lever/`, payload),
  // AGR613 — recette POMPAGE d'un chantier agricole (contrat
  // `recette_pompage.json`) : `{installation, record}`. `recetteId` = id de la
  // FICHE ; le PATCH renvoie l'enveloppe (comparaison au devis recalculée
  // CÔTÉ SERVEUR, jamais ici).
  getRecettePompage: (id) =>
    api.get(`/installations/chantiers/${id}/recette-pompage/`),
  ouvrirRecettePompage: (id) =>
    api.post(`/installations/chantiers/${id}/recette-pompage/`, {}),
  // L'écran dit lui-même le refus (sous le champ ou en bandeau, RecettePompageDialog) : le toast global le
  // répéterait et, cliquable depuis AERR179, couvrirait « Enregistrer la fiche » au pied de la fenêtre (AGR624).
  updateRecettePompage: (recetteId, data) =>
    api.patch(`/installations/recettes-pompage/${recetteId}/`, data, { suppressErrorToast: true }),

  // CH4 — pack de remise client (handover). GET aperçoit à blanc si absent.
  getPackRemise: (id) => api.get(`/installations/chantiers/${id}/pack-remise/`),
  genererPackRemise: (id) =>
    api.post(`/installations/chantiers/${id}/pack-remise/`, {}),

  // Rapport de production énergétique ESTIMÉE (PDF client-facing).
  // `params` : nb_mois, date_debut, date_fin, production_annuelle_kwh,
  // rendement, tarif, co2. Réponse en blob PDF.
  rapportEnergie: (id, params) =>
    api.get(`/installations/chantiers/${id}/rapport-energie/`,
      { params, responseType: 'blob' }),

  // N13 — besoin matériel (lecture seule) + création d'un BCF brouillon.
  besoinMateriel: (id) => api.get(`/installations/chantiers/${id}/besoin-materiel/`),
  // Le 2e argument reste compatible : un nombre = id fournisseur (historique) ;
  // un objet `{ produits: [ids], fournisseurs: { "<produit_id>": <fournisseur_id> } }`
  // est transmis tel quel (revue chantier 26/10/2026).
  commanderBesoin: (id, body = {}) =>
    api.post(`/installations/chantiers/${id}/commander-besoin/`,
      body && typeof body === 'object' ? body : { fournisseur: body }),
  // Revue chantier 26/10/2026 — UNE réponse « approvisionnement » : lignes
  // (requis/réservé/commandé/reçu/manque), BCF, DA, réservations, verdict
  // « prêt à poser ». Contrat : contract_samples/chantier_approvisionnement.json.
  getApprovisionnement: (id) =>
    api.get(`/installations/chantiers/${id}/approvisionnement/`),

  // FG74 — Gantt multi-chantier (lecture seule, jalons par chantier actif).
  getGanttChantiers: () => api.get('/installations/chantiers/gantt/'),

  // YSERV7/CHT14 — chantiers ayant une tranche d'échéancier due (jalon
  // atteint) non encore facturée. Consommé par la carte « Chantiers à
  // facturer » du board Action requise (ventes) — un second fetch vers cet
  // endpoint EXISTANT, aucun nouveau backend.
  getChantiersAFacturer: () => api.get('/installations/chantiers/a-facturer/'),

  // N43 — régime loi 82-21 suggéré pour une puissance (kWc) donnée.
  getRegimeSuggestion: (kwc) =>
    api.get('/installations/chantiers/regime-suggestion/', { params: { kwc } }),

  // FG79 — matérialise la chaîne d'interventions standard du chantier (idempotent).
  creerInterventionsStandard: (id) =>
    api.post(`/installations/chantiers/${id}/creer-interventions-standard/`, {}),

  // FG71 — synthèse coût / marge du chantier. STRICTEMENT INTERNE (admin) : ne
  // jamais afficher hors écran admin, jamais sur un document client.
  getChantierCout: (id, tarifJour) =>
    api.get(`/installations/chantiers/${id}/cout/`,
      { params: tarifJour ? { tarif_jour: tarifJour } : undefined }),

  // Interventions (sorties chantier) — F3/F4
  getInterventions: (params, config) => api.get('/installations/interventions/', { params, ...config }),
  getIntervention: (id) => api.get(`/installations/interventions/${id}/`),
  createIntervention: (data) => api.post('/installations/interventions/', data),
  updateIntervention: (id, data, config) => api.patch(`/installations/interventions/${id}/`, data, config),
  deleteIntervention: (id) => api.delete(`/installations/interventions/${id}/`),
  getInterventionHistorique: (id) =>
    api.get(`/installations/interventions/${id}/historique/`),
  noterIntervention: (id, body) =>
    api.post(`/installations/interventions/${id}/noter/`, { body }),

  // WIR264/XFSM7 + ZFSM2 — liens PUBLICS tokenisés d'une intervention : suivi
  // « technicien en route » et compte-rendu signé. Les deux jetons sont
  // DISTINCTS ; le serveur renvoie `{token, path, url}` où `url` pointe sur la
  // PAGE (`/intervention/<token>`, `/intervention-rapport/<token>`).
  getLienClientIntervention: (id) =>
    api.get(`/installations/interventions/${id}/lien-client/`),
  getLienRapportIntervention: (id) =>
    api.get(`/installations/interventions/${id}/lien-rapport/`),
  // APUB6 — coupe le lien public du compte-rendu (jeton vidé ; le suivant est neuf).
  couperLienRapportIntervention: (id) =>
    api.post(`/installations/interventions/${id}/couper-lien-rapport/`),
  // Les DEUX pages publiques lisent leur payload SANS session (aucun loader
  // d'auth) : le jeton EST l'autorisation.
  getInterventionPublique: (token) =>
    api.get(`/public/installations/intervention/${token}/`),
  // fin-ecrans — même lecture, SANS le toast global « Erreur » : la page publique
  // du client dit elle-même ce qui se passe (lien expiré / souci passager).
  getInterventionPubliqueSilencieuse: (token) =>
    api.get(`/public/installations/intervention/${token}/`, { suppressErrorToast: true }),
  getInterventionRapportPublic: (token) =>
    api.get(`/public/installations/intervention-rapport/${token}/`),

  // F5 — Liste de préparation (matériel du chantier + outils du kit).
  getPreparation: (id) => api.get(`/installations/interventions/${id}/preparation/`),
  choisirKit: (id, kit) =>
    api.post(`/installations/interventions/${id}/choisir-kit/`, { kit }),
  cocherMateriel: (id, ligne, charge) =>
    api.post(`/installations/interventions/${id}/cocher-materiel/`, { ligne, charge }),
  cocherOutil: (id, ligne, coche) =>
    api.post(`/installations/interventions/${id}/cocher-outil/`, { ligne, coche }),
  confirmerCharge: (id) =>
    api.post(`/installations/interventions/${id}/confirmer-charge/`, {}),
  commanderManques: (id, fournisseur) =>
    api.post(`/installations/interventions/${id}/commander-manques/`,
      fournisseur ? { fournisseur } : {}),

  // F6 — Trajet & check-in GPS (géolocalisation navigateur, aucun service externe).
  departDepot: (id) => api.post(`/installations/interventions/${id}/depart-depot/`, {}),
  checkin: (id, lat, lng) =>
    api.post(`/installations/interventions/${id}/checkin/`, { lat, lng }),
  retourDepot: (id) => api.post(`/installations/interventions/${id}/retour/`, {}),

  // F7/F8 — Photos guidées par shot list (stockage objet générique).
  getPhotos: (id, config) => api.get(`/installations/interventions/${id}/photos/`, config),
  // Revue chantier 26/10/2026 — geo optionnel : lat, lng, accuracy_m,
  // client_ts (best-effort, jamais requis).
  ajouterPhoto: (id, file, slot, phase, geo) => {
    const fd = formulairePhoto(file, slot, phase, geo)
    return api.post(`/installations/interventions/${id}/ajouter-photo/`, fd,
      { headers: { 'Content-Type': 'multipart/form-data' } })
  },
  supprimerPhoto: (id, photo, motif) =>
    api.post(`/installations/interventions/${id}/supprimer-photo/`, motif ? { photo, motif } : { photo }, MUET),

  // F7/F8 — Créneaux de shot list (Paramètres → Documentation terrain).
  getShotlistSlots: () => api.get('/installations/shotlist-slots/'),
  saveShotlistSlot: (id, data) => id
    ? api.patch(`/installations/shotlist-slots/${id}/`, data)
    : api.post('/installations/shotlist-slots/', data),
  deleteShotlistSlot: (id) => api.delete(`/installations/shotlist-slots/${id}/`),

  // Types d'intervention gérés (Paramètres → Chantiers). Types système protégés.
  getTypesIntervention: (params) => api.get('/installations/types-intervention/', { params }),
  saveTypeIntervention: (id, data) => id
    ? api.patch(`/installations/types-intervention/${id}/`, data)
    : api.post('/installations/types-intervention/', data),
  deleteTypeIntervention: (id) => api.delete(`/installations/types-intervention/${id}/`),

  // ── F9 — N° de série par composant (+ OCR swappable no-op) ──
  getSerials: (id, config) => api.get(`/installations/interventions/${id}/serials/`, config),
  ajouterSerial: (id, {
    produit, designation, slot, numero_serie, file, client_op_id,
    caracteristiques, capture_source,
  }) => {
    const fd = new FormData()
    // ADEP45 — clé d'idempotence (contrat op_terrain_en_ligne.json).
    if (client_op_id) fd.append('client_op_id', client_op_id)
    if (produit) fd.append('produit', produit)
    if (designation) fd.append('designation', designation)
    if (slot) fd.append('slot', slot)
    if (numero_serie != null) fd.append('numero_serie', numero_serie)
    // Revue chantier 26/10/2026 — caractéristiques (JSON) + source.
    if (caracteristiques && Object.keys(caracteristiques).length) {
      fd.append('caracteristiques', JSON.stringify(caracteristiques))
    }
    if (capture_source) fd.append('capture_source', capture_source)
    if (file) fd.append('file', file)
    // Muet : la feuille dit elle-même le refus (il s'affichait deux fois, dont « Numero serie : … »).
    return api.post(`/installations/interventions/${id}/ajouter-serial/`, fd,
      { headers: { 'Content-Type': 'multipart/form-data' }, suppressErrorToast: true })
  },
  modifierSerial: (id, payload) =>
    api.post(`/installations/interventions/${id}/modifier-serial/`, payload),
  supprimerSerial: (id, serial, motif) =>
    api.post(`/installations/interventions/${id}/supprimer-serial/`, motif ? { serial, motif } : { serial }, MUET),

  // ── F10 — Annotation d'une photo (dessin + légende) ──
  annoterPhoto: (id, payload) =>
    api.post(`/installations/interventions/${id}/annoter-photo/`, payload),

  // ── F11/F12 — Réconciliation du matériel consommé ──
  getConsommation: (id) =>
    api.get(`/installations/interventions/${id}/consommation/`),
  ajouterLigneConsommation: (id, payload) =>
    api.post(`/installations/interventions/${id}/ajouter-ligne-consommation/`, payload),
  modifierLigneConsommation: (id, payload) =>
    api.post(`/installations/interventions/${id}/modifier-ligne-consommation/`, payload, MUET),
  supprimerLigneConsommation: (id, ligne, motif) =>
    api.post(`/installations/interventions/${id}/supprimer-ligne-consommation/`, motif ? { ligne, motif } : { ligne }),
  validerConsommation: (id) =>
    api.post(`/installations/interventions/${id}/valider-consommation/`, {}),
  overageReview: () =>
    api.get('/installations/interventions/overage-review/'),

  // ── F13/F14 — Mémos vocaux (+ transcription swappable no-op) ──
  getMemos: (id) => api.get(`/installations/interventions/${id}/memos/`),
  ajouterMemo: (id, file, cible) => {
    const fd = new FormData()
    fd.append('file', file)
    if (cible) fd.append('cible', cible)
    return api.post(`/installations/interventions/${id}/ajouter-memo/`, fd,
      { headers: { 'Content-Type': 'multipart/form-data' } })
  },
  modifierMemo: (id, memo, transcript) =>
    api.post(`/installations/interventions/${id}/modifier-memo/`, { memo, transcript }),
  supprimerMemo: (id, memo, motif) =>
    api.post(`/installations/interventions/${id}/supprimer-memo/`, motif ? { memo, motif } : { memo }, MUET),

  // ── F15 — Temps d'équipe ──
  getCrewTime: (id) => api.get(`/installations/interventions/${id}/crew-time/`),

  // ── F16 — Réserves (punch-list) ──
  getReserves: (id) => api.get(`/installations/interventions/${id}/reserves/`),
  ajouterReserve: (id, payload) =>
    api.post(`/installations/interventions/${id}/ajouter-reserve/`, payload),
  modifierReserve: (id, payload) =>
    api.post(`/installations/interventions/${id}/modifier-reserve/`, payload),
  resoudreReserve: (id, payload) =>
    api.post(`/installations/interventions/${id}/resoudre-reserve/`, payload),

  // ── F17 — Retour d'outillage ──
  getToolReturn: (id) => api.get(`/installations/interventions/${id}/tool-return/`),
  cocherToolReturn: (id, payload) =>
    api.post(`/installations/interventions/${id}/cocher-tool-return/`, payload),
  confirmerToolReturn: (id) =>
    api.post(`/installations/interventions/${id}/confirmer-tool-return/`, {}),

  // ── F18 — Consignes de sécurité (sign-off) ──
  getSafety: (id, config) => api.get(`/installations/interventions/${id}/safety/`, config),
  cocherSafety: (id, cle, coche) =>
    api.post(`/installations/interventions/${id}/cocher-safety/`, { cle, coche }),
  signerSafety: (id) =>
    api.post(`/installations/interventions/${id}/signer-safety/`, {}),
  // ACSV91 — fiche d'intervention (relevé du gabarit) : lecture + saisie par champ.
  getFiche: (id) => api.get(`/installations/interventions/${id}/fiche/`),
  renseignerFiche: (id, valeurId, valeur) =>
    api.post(`/installations/interventions/${id}/renseigner-fiche/`, { valeur_id: valeurId, valeur }, MUET),
  // ── FG69 — signature client sur le compte-rendu d'intervention ──
  signerClient: (id, { signature_client, signataire_nom }) =>
    api.post(`/installations/interventions/${id}/signer-client/`,
      { signature_client, signataire_nom }),
  getConsignesSecurite: () => api.get('/installations/consignes-securite/'),
  saveConsigneSecurite: (id, data) => id
    ? api.patch(`/installations/consignes-securite/${id}/`, data)
    : api.post('/installations/consignes-securite/', data),
  deleteConsigneSecurite: (id) => api.delete(`/installations/consignes-securite/${id}/`),

  // ── F19 — Compte-rendu PDF (client-facing) ──
  compteRenduUrl: (id) =>
    `/api/django/installations/interventions/${id}/compte-rendu/`,

  // ── F20 — Contrôle qualité IA des photos (vision swappable, no-op) ──
  getPhotoQa: (id) => api.get(`/installations/interventions/${id}/photo-qa/`),

  // ── F23 — Code/QR de l'intervention ──
  getCode: (id) => api.get(`/installations/interventions/${id}/code/`),

  // ── FG68 — Calendrier dispatch techniciens (groupé par technicien) ──
  getCalendrierInterventions: (dateFrom, dateTo) =>
    api.get('/installations/interventions/calendrier/',
      { params: { date_from: dateFrom, date_to: dateTo } }),

  // ── FG73 — « Ma tournée » : interventions du jour du technicien, ordonnées
  // géographiquement (plus proche voisin) avec lien Itinéraire Google Maps. ──
  // NTMOB21 — météo terrain du jour au point GPS (cache serveur 1 h).
  // Erreur silencieuse : le widget est informatif, jamais bloquant.
  getMeteoTerrain: (lat, lon) =>
    api.get('/installations/meteo/', {
      params: { lat, lon }, suppressErrorToast: true,
    }),
  // Tour 9 — réseau muet : un écran qui dit lui-même ses pannes (`suppressErrorToast`) reçoit vite la main pour montrer
  // sa copie. `sansRepli` : une lecture de fond, sans copie à montrer, attend la réponse.
  getMaTournee: (date, config) => {
    const lire = () => api.get('/installations/interventions/ma-tournee/',
      { params: date ? { date } : undefined, ...config })
    return date && config?.suppressErrorToast && !config.sansRepli ? tourneeRapide(date, lire) : lire()
  },

  // ── FG299 — Plan de charge des équipes (capacité vs affecté) ──
  getPlanDeCharge: (params) =>
    api.get('/installations/interventions/plan-de-charge/', { params }),

  // ── FG300 — Conflits d'affectation (double-booking technicien/camionnette) ──
  getConflitsAffectation: (params) =>
    api.get('/installations/interventions/conflits-affectation/', { params }),

  // ── FG301 — Nivellement de charge (proposition de rééquilibrage, lecture seule) ──
  getNivellementCharge: (params) =>
    api.get('/installations/interventions/nivellement-charge/', { params }),

  // ── FG303 — Planning des camionnettes (capacité véhicule) ──
  getPlanningCamionnettes: (params) =>
    api.get('/installations/interventions/planning-camionnettes/', { params }),

  // ── N91/F21 — Synchro idempotente de la capture terrain hors-ligne ──
  // `ops` : [{ client_op_id, op_type, payload }]. Sûr à rejouer en entier
  // (la même clé est un no-op côté serveur). suppressErrorToast : le flush se
  // fait en arrière-plan, on ne veut pas spammer l'utilisateur si le réseau
  // retombe pendant l'envoi (l'outbox réessaiera).
  syncField: (ops) =>
    api.post('/installations/sync/', { ops }, { suppressErrorToast: true }),

  // ── XSTK1 — Magasin : casiers, put-away, pick-lists, colisage ──

  // FG319 — casiers de rangement (zone/allée/casier) sous un emplacement.
  getBinLocations: (params) => api.get('/installations/bin-locations/', { params }),
  getBinLocation: (id) => api.get(`/installations/bin-locations/${id}/`),
  createBinLocation: (data) => api.post('/installations/bin-locations/', data),
  updateBinLocation: (id, data) => api.patch(`/installations/bin-locations/${id}/`, data),
  deleteBinLocation: (id) => api.delete(`/installations/bin-locations/${id}/`),

  // FG319 — affectation produit ↔ casier (quantité indicative).
  getBinAffectations: (params) => api.get('/installations/bin-affectations/', { params }),
  createBinAffectation: (data) => api.post('/installations/bin-affectations/', data),
  updateBinAffectation: (id, data) => api.patch(`/installations/bin-affectations/${id}/`, data),
  deleteBinAffectation: (id) => api.delete(`/installations/bin-affectations/${id}/`),

  // FG320 — rangement guidé (put-away). `bin_suggere` calculé serveur à la
  // création ; `ranger(id, bin)` confirme (bin optionnel = casier suggéré).
  getPutAways: (params) => api.get('/installations/putaways/', { params }),
  getPutAway: (id) => api.get(`/installations/putaways/${id}/`),
  createPutAway: (data) => api.post('/installations/putaways/', data),
  rangerPutAway: (id, binId) =>
    api.post(`/installations/putaways/${id}/ranger/`, binId ? { bin: binId } : {}),

  // FG321 — bons de prélèvement par chantier. Les lignes sont générées
  // serveur depuis les réservations actives du chantier à la création.
  getPickLists: (params) => api.get('/installations/pick-lists/', { params }),
  getPickList: (id) => api.get(`/installations/pick-lists/${id}/`),
  createPickList: (data) => api.post('/installations/pick-lists/', data),
  demarrerPickList: (id) => api.post(`/installations/pick-lists/${id}/demarrer/`, {}),
  terminerPickList: (id) => api.post(`/installations/pick-lists/${id}/terminer/`, {}),

  // FG321 — lignes de prélèvement (cocher `preleve` / `quantite_prelevee`).
  getPickListLignes: (params) => api.get('/installations/pick-list-lignes/', { params }),
  updatePickListLigne: (id, data) => api.patch(`/installations/pick-list-lignes/${id}/`, data),

  // FG322 — colis de préparation (référence anti-collision posée serveur).
  getColisList: (params) => api.get('/installations/colis/', { params }),
  getColis: (id) => api.get(`/installations/colis/${id}/`),
  createColis: (data) => api.post('/installations/colis/', data),
  updateColis: (id, data) => api.patch(`/installations/colis/${id}/`, data),
  controlerColis: (id) => api.post(`/installations/colis/${id}/controler/`, {}),
  expedierColis: (id) => api.post(`/installations/colis/${id}/expedier/`, {}),

  // FG322 — lignes de colis (articles emballés + `controle_ok`).
  getColisLignes: (params) => api.get('/installations/colis-lignes/', { params }),
  createColisLigne: (data) => api.post('/installations/colis-lignes/', data),
  updateColisLigne: (id, data) => api.patch(`/installations/colis-lignes/${id}/`, data),
  deleteColisLigne: (id) => api.delete(`/installations/colis-lignes/${id}/`),

  // ── XSTK2 — Logistique : livraisons, transporteurs, tournée, POD,
  // comptages cycliques, demandes de transfert ──

  // FG329 — livraisons planifiées (dépôt/direct site → chantier). Cycle :
  // planifiée → en transit (`expedier`) → livrée (`livrer`) / annulée (`annuler`).
  getLivraisons: (params) => api.get('/installations/livraisons/', { params }),
  getLivraison: (id) => api.get(`/installations/livraisons/${id}/`),
  createLivraison: (data) => api.post('/installations/livraisons/', data),
  updateLivraison: (id, data) => api.patch(`/installations/livraisons/${id}/`, data),
  deleteLivraison: (id) => api.delete(`/installations/livraisons/${id}/`),
  expedierLivraison: (id) => api.post(`/installations/livraisons/${id}/expedier/`, {}),
  livrerLivraison: (id) => api.post(`/installations/livraisons/${id}/livrer/`, {}),
  annulerLivraison: (id) => api.post(`/installations/livraisons/${id}/annuler/`, {}),

  // FG329 — lignes de livraison (SKU + quantité).
  getLivraisonLignes: (params) => api.get('/installations/livraison-lignes/', { params }),
  createLivraisonLigne: (data) => api.post('/installations/livraison-lignes/', data),
  updateLivraisonLigne: (id, data) => api.patch(`/installations/livraison-lignes/${id}/`, data),
  deleteLivraisonLigne: (id) => api.delete(`/installations/livraison-lignes/${id}/`),

  // FG331 — transporteurs (interne/tiers) + tarif de base (INTERNE, jamais
  // affiché client). Filtrable par `active`.
  getTransporteurs: (params) => api.get('/installations/transporteurs/', { params }),
  createTransporteur: (data) => api.post('/installations/transporteurs/', data),
  updateTransporteur: (id, data) => api.patch(`/installations/transporteurs/${id}/`, data),
  deleteTransporteur: (id) => api.delete(`/installations/transporteurs/${id}/`),

  // FG332 — tournée de livraison proposée pour un jour (lecture seule,
  // consultative — n'exécute rien). `jour` = 'YYYY-MM-DD' requis.
  getTourneeLivraison: (jour, { departLat, departLng } = {}) =>
    api.get('/installations/tournee-livraison/', {
      params: {
        jour,
        ...(departLat != null ? { depart_lat: departLat } : {}),
        ...(departLng != null ? { depart_lng: departLng } : {}),
      },
    }),

  // FG330 — preuve de livraison (POD) : signature + photo + GPS horodaté.
  // Une seule preuve par livraison (OneToOne côté serveur). La signature est
  // une data-URL PNG (canvas) ; la photo passe par `recordsApi.uploadAttachment`
  // puis son id est posé sur `photo`.
  getPreuvesLivraison: (params) => api.get('/installations/preuves-livraison/', { params }),
  getPreuveLivraison: (id) => api.get(`/installations/preuves-livraison/${id}/`),
  createPreuveLivraison: (data) => api.post('/installations/preuves-livraison/', data),
  updatePreuveLivraison: (id, data) => api.patch(`/installations/preuves-livraison/${id}/`, data),

  // FG324 — sessions de comptage tournant (cycle count ABC), DISTINCTES des
  // `inventaire-sessions` one-shot (stockApi, câblées par WR5). Cycle :
  // planifié → en cours (`demarrer`) → terminé (`terminer`, poste l'écart
  // constaté en ajustement de stock, idempotent).
  getSessionsComptage: (params) => api.get('/installations/sessions-comptage/', { params }),
  getSessionComptage: (id) => api.get(`/installations/sessions-comptage/${id}/`),
  createSessionComptage: (data) => api.post('/installations/sessions-comptage/', data),
  updateSessionComptage: (id, data) => api.patch(`/installations/sessions-comptage/${id}/`, data),
  ajouterLigneComptage: (id, produitId) =>
    api.post(`/installations/sessions-comptage/${id}/ajouter-ligne/`, { produit: produitId }),
  demarrerComptage: (id) => api.post(`/installations/sessions-comptage/${id}/demarrer/`, {}),
  terminerComptage: (id) => api.post(`/installations/sessions-comptage/${id}/terminer/`, {}),

  // FG324 — lignes de comptage (saisie de `quantite_comptee` / `compte`).
  getComptageLignes: (params) => api.get('/installations/comptage-lignes/', { params }),
  updateComptageLigne: (id, data) => api.patch(`/installations/comptage-lignes/${id}/`, data),

  // FG325 — demandes de transfert inter-emplacements. Cycle : demandé →
  // approuvé (`approuver`) / refusé (`refuser`) → exécuté (`executer`, poste
  // RÉELLEMENT le mouvement de stock ; 409 si source insuffisante).
  getDemandesTransfert: (params) => api.get('/installations/demandes-transfert/', { params }),
  getDemandeTransfert: (id) => api.get(`/installations/demandes-transfert/${id}/`),
  createDemandeTransfert: (data) => api.post('/installations/demandes-transfert/', data),
  updateDemandeTransfert: (id, data) => api.patch(`/installations/demandes-transfert/${id}/`, data),
  approuverDemandeTransfert: (id) =>
    api.post(`/installations/demandes-transfert/${id}/approuver/`, {}),
  refuserDemandeTransfert: (id, motifRefus) =>
    api.post(`/installations/demandes-transfert/${id}/refuser/`,
      motifRefus ? { motif_refus: motifRefus } : {}),
  executerDemandeTransfert: (id) =>
    api.post(`/installations/demandes-transfert/${id}/executer/`, {}),

  // FG310 — demandes d'achat (réquisitions chantier) → approbation. Cycle :
  // brouillon → soumise (`soumettre`) → approuvée (`approuver`) / refusée
  // (`refuser`) → commandée (`marquer-commandee` / `generer-bcf`). Les lignes
  // ont leur propre endpoint (la réponse demande expose `lignes` en lecture
  // seule) ; référence/société/created_by sont posées côté serveur.
  getDemandesAchat: (params, config) => api.get('/installations/demandes-achat/', { ...config, params }),
  getDemandeAchat: (id) => api.get(`/installations/demandes-achat/${id}/`),
  createDemandeAchat: (data) => api.post('/installations/demandes-achat/', data),
  updateDemandeAchat: (id, data) => api.patch(`/installations/demandes-achat/${id}/`, data),
  deleteDemandeAchat: (id) => api.delete(`/installations/demandes-achat/${id}/`),
  soumettreDemandeAchat: (id) =>
    api.post(`/installations/demandes-achat/${id}/soumettre/`, {}),
  approuverDemandeAchat: (id) =>
    api.post(`/installations/demandes-achat/${id}/approuver/`, {}),
  refuserDemandeAchat: (id, motifRefus) =>
    api.post(`/installations/demandes-achat/${id}/refuser/`,
      motifRefus ? { motif_refus: motifRefus } : {}),
  createDemandeAchatLigne: (data) =>
    api.post('/installations/demandes-achat-lignes/', data),
  deleteDemandeAchatLigne: (id) =>
    api.delete(`/installations/demandes-achat-lignes/${id}/`),

  // NTP2P2/NTP2P32 — règles d'approbation des demandes d'achat (seuil de
  // montant + périmètre chantier optionnel + nombre d'approbateurs). Lecture
  // tout rôle, écriture responsable/admin (reflète `IsAnyRole`/
  // `IsResponsableOrAdmin` côté serveur, `RegleApprobationAchatViewSet`).
  getReglesApprobationAchat: (params) =>
    api.get('/installations/regles-approbation-achat/', { params }),
  saveRegleApprobationAchat: (id, data) => id
    ? api.patch(`/installations/regles-approbation-achat/${id}/`, data)
    : api.post('/installations/regles-approbation-achat/', data),
  deleteRegleApprobationAchat: (id) =>
    api.delete(`/installations/regles-approbation-achat/${id}/`),

  // ── XMFG1-16 — Atelier MRP-lite : ordres d'assemblage / démontage (kitting) ──

  // FG328 — ordres d'assemblage (kits → composite). Référence/société posées
  // serveur ; le statut avance via demarrer/terminer/annuler. Filtrable par
  // `statut`, `kit`, `responsable`, `date_prevue`.
  getOrdresAssemblage: (params) =>
    api.get('/installations/ordres-assemblage/', { params }),
  getOrdreAssemblage: (id) => api.get(`/installations/ordres-assemblage/${id}/`),
  createOrdreAssemblage: (data) =>
    api.post('/installations/ordres-assemblage/', data),
  updateOrdreAssemblage: (id, data) =>
    api.patch(`/installations/ordres-assemblage/${id}/`, data),
  deleteOrdreAssemblage: (id) =>
    api.delete(`/installations/ordres-assemblage/${id}/`),
  // XMFG2 — disponibilité par ligne de composant (réservation-aware).
  getDisponibiliteAssemblage: (id) =>
    api.get(`/installations/ordres-assemblage/${id}/disponibilite/`),
  // FG328/XMFG2 — passe l'ordre en cours (backflush différé à la clôture).
  demarrerAssemblage: (id) =>
    api.post(`/installations/ordres-assemblage/${id}/demarrer/`, {}),
  // FG328/XMFG1 — clôture + backflush stock. `quantite_produite`, emplacements,
  // forçage QC (`forcer`+`motif_forcage`) éditables au moment de la clôture.
  terminerAssemblage: (id, data) =>
    api.post(`/installations/ordres-assemblage/${id}/terminer/`, data ?? {}),
  // XMFG4 — annulation motivée (refusée si stock déjà mouvementé).
  annulerAssemblage: (id, motif) =>
    api.post(`/installations/ordres-assemblage/${id}/annuler/`,
      { motif_annulation: motif }),
  // XMFG4 — chatter de l'ordre (logs auto + notes).
  getHistoriqueAssemblage: (id) =>
    api.get(`/installations/ordres-assemblage/${id}/historique/`),
  noterAssemblage: (id, body) =>
    api.post(`/installations/ordres-assemblage/${id}/noter/`, { body }),
  // XMFG13 — checklist QC de l'ordre (gate de clôture).
  getControleQualiteAssemblage: (id) =>
    api.get(`/installations/ordres-assemblage/${id}/controle-qualite/`),
  enregistrerControleQualiteAssemblage: (id, itemModeleId, payload) =>
    api.post(
      `/installations/ordres-assemblage/${id}/controle-qualite/${itemModeleId}/`,
      payload),
  // XMFG14 — gamme d'exécution (étapes) de l'ordre.
  getEtapesAssemblage: (id) =>
    api.get(`/installations/ordres-assemblage/${id}/etapes/`),
  cocherEtapeAssemblage: (id, etapeModeleId, payload) =>
    api.post(
      `/installations/ordres-assemblage/${id}/etapes/${etapeModeleId}/cocher/`,
      payload),
  // ZMFG10 — bon d'assemblage PDF (worksheet atelier, aucun prix).
  bonAssemblageUrl: (id) =>
    `/api/django/installations/ordres-assemblage/${id}/bon-pdf/`,

  // XMFG6 — lignes de composant personnalisables (éditables tant que planifié).
  getLignesAssemblage: (ordreId, params) =>
    api.get('/installations/ordre-assemblage-lignes/', { params: { ordre: ordreId, ...params } }),
  createLigneAssemblage: (data) =>
    api.post('/installations/ordre-assemblage-lignes/', data),
  updateLigneAssemblage: (id, data) =>
    api.patch(`/installations/ordre-assemblage-lignes/${id}/`, data),
  deleteLigneAssemblage: (id) =>
    api.delete(`/installations/ordre-assemblage-lignes/${id}/`),

  // WIR248/XMFG11 — rebut de production rattaché à un ordre : une SORTIE
  // typée REBUT, MOTIVÉE (le motif est obligatoire côté serveur). Le mini-
  // rapport agrège les rebuts par produit sur une période. Quantités
  // uniquement — aucun coût d'achat n'est demandé ni affiché.
  declarerRebutAssemblage: (id, data) =>
    api.post(`/installations/ordres-assemblage/${id}/declarer-rebut/`, data),
  getRapportRebuts: (params) =>
    api.get('/installations/ordres-assemblage/rapport-rebuts/', { params }),

  // XMFG12 — ordres de démontage (unbuild) : composite → composants.
  getOrdresDemontage: (params) =>
    api.get('/installations/ordres-demontage/', { params }),
  getOrdreDemontage: (id) => api.get(`/installations/ordres-demontage/${id}/`),
  createOrdreDemontage: (data) =>
    api.post('/installations/ordres-demontage/', data),
  updateOrdreDemontage: (id, data) =>
    api.patch(`/installations/ordres-demontage/${id}/`, data),
  deleteOrdreDemontage: (id) =>
    api.delete(`/installations/ordres-demontage/${id}/`),
  // XMFG12 — clôture : sort le composite, restocke les composants récupérés.
  terminerDemontage: (id) =>
    api.post(`/installations/ordres-demontage/${id}/terminer/`, {}),

  // XMFG12 — lignes de démontage (quantité récupérée éditable avant clôture).
  updateLigneDemontage: (id, data) =>
    api.patch(`/installations/ordre-demontage-lignes/${id}/`, data),

  // FG328 — kits d'assemblage (en-tête + nomenclature) : source des ordres.
  // Filtrable par `active`.
  getKitsAssemblage: (params) => api.get('/installations/kits/', { params }),

  // XMFG5 — nomenclature indentée + disponibilité d'un kit produit (stock app).
  getKitStructure: (kitId) => api.get(`/stock/kits/${kitId}/structure/`),

  // WIR110 — approvisionnement avancé (consultation lecture seule) : les 6
  // familles d'endpoints FG310-318 qui n'avaient aucun écran.
  getSeuilsApprobationBcf: (params) =>
    api.get('/installations/seuils-approbation-bcf/', { params }),
  getApprobationsBcf: (params) =>
    api.get('/installations/approbations-bcf/', { params }),
  getCommandesCadre: (params) =>
    api.get('/installations/commandes-cadre/', { params }),
  getAppelsCommande: (params) =>
    api.get('/installations/appels-commande/', { params }),
  getContratsPrixFournisseur: (params) =>
    api.get('/installations/contrats-prix-fournisseur/', { params }),
  getReceptionsNonFacturees: (params) =>
    api.get('/installations/receptions-non-facturees/', { params }),

  // WIR114 — ZFSM3 : modèles de fiche d'intervention + leurs champs (Paramètres).
  getFicheTemplates: (params) =>
    api.get('/installations/fiche-intervention-templates/', { params }),
  saveFicheTemplate: (id, data) => id
    ? api.patch(`/installations/fiche-intervention-templates/${id}/`, data)
    : api.post('/installations/fiche-intervention-templates/', data),
  deleteFicheTemplate: (id) =>
    api.delete(`/installations/fiche-intervention-templates/${id}/`),
  saveFicheChamp: (id, data) => id
    ? api.patch(`/installations/fiche-intervention-champs/${id}/`, data)
    : api.post('/installations/fiche-intervention-champs/', data),
  deleteFicheChamp: (id) =>
    api.delete(`/installations/fiche-intervention-champs/${id}/`),

  // WIR112 — équipes terrain canoniques (DC40). CRUD depuis Paramètres ;
  // `membres` (M2M utilisateurs) + `chef` optionnel. Société posée serveur.
  getEquipesTerrain: (params, config) => api.get('/installations/equipes/', { ...config, params }),
  saveEquipeTerrain: (id, data) => id
    ? api.patch(`/installations/equipes/${id}/`, data)
    : api.post('/installations/equipes/', data),
  deleteEquipeTerrain: (id) => api.delete(`/installations/equipes/${id}/`),

  // WIR113 — suivi GPS terrain (XFSM23), web-first. Consentement explicite
  // AVANT toute position : `positions-techniciens/ping/` refuse (403) sans
  // consentement actif. Les positions et les alertes de géofence sont en
  // LECTURE SEULE côté API (jamais de PATCH), leurs seules mutations passent
  // par les actions dédiées `revoquer` / `acquitter`.
  getGpsConsentements: (params) =>
    api.get('/installations/gps-consentements/', { params }),
  createGpsConsentement: (data) =>
    api.post('/installations/gps-consentements/', data),
  revoquerGpsConsentement: (id, reason) =>
    api.post(`/installations/gps-consentements/${id}/revoquer/`,
      reason ? { reason } : {}),
  getPositionsTechniciens: (params) =>
    api.get('/installations/positions-techniciens/', { params }),
  // NTMOB9 — remontée périodique de position (watchPosition « Ma journée »,
  // limitée à la session d'intervention ouverte) : distance/géofencing
  // calculés SERVEUR (jamais fournis ici) ; 403 si consentement absent —
  // le client doit alors basculer sur le pointage manuel, jamais réessayer
  // en boucle.
  pingPosition: (data) =>
    api.post('/installations/positions-techniciens/ping/', data),
  getCarteLivePositions: (params) =>
    api.get('/installations/positions-techniciens/carte-live/', { params }),
  // NTMOB9 — franchissements du rayon chantier, journalisés SERVEUR
  // (`GeofenceAlertViewSet`, jamais dérivés côté écran) ; filtrable par
  // `intervention`, `chantier` et `type_franchissement` (`entree`/`sortie`).
  // Deux écrans le consomment avec des filtres différents : l'onglet Alertes
  // (`type_franchissement: 'sortie'` — seules les sorties sont actionnables)
  // et l'onglet Historique de présence (`chantier` + `type_franchissement`
  // optionnel — entrées ET sorties, informatives).
  getGeofenceAlertes: (params) =>
    api.get('/installations/geofence-alertes/', { params }),
  acquitterGeofenceAlerte: (id) =>
    api.post(`/installations/geofence-alertes/${id}/acquitter/`, {}),

  // DC34 — annuaire des sous-traitants (référentiel UNIFIÉ FG304), consommé
  // aussi par btp_chantier (NouveauChantierBtpWizard) et gestion_projet
  // (RisquesPage — via ses propres appels `/installations/sous-traitants/`).
  getSousTraitants: (params) => api.get('/installations/sous-traitants/', { params }),
  getSousTraitant: (id) => api.get(`/installations/sous-traitants/${id}/`),
  createSousTraitant: (data) => api.post('/installations/sous-traitants/', data),
  updateSousTraitant: (id, data) => api.patch(`/installations/sous-traitants/${id}/`, data),

  // ── PACT56 — Import et douane : dossiers d'import (FG315), frais et coût de
  // revient débarqué (FG316). Donnée interne, jamais montrée au client. ──
  getDossiersImport: (params) => api.get('/installations/dossiers-import/', { params }),
  getDossierImport: (id) => api.get(`/installations/dossiers-import/${id}/`),
  createDossierImport: (data) => api.post('/installations/dossiers-import/', data),
  updateDossierImport: (id, data) => api.patch(`/installations/dossiers-import/${id}/`, data),
  avancerDossierImport: (id, statutDouane) =>
    api.post(`/installations/dossiers-import/${id}/avancer/`,
      statutDouane ? { statut_douane: statutDouane } : {}),
  getLandedCostDossier: (id) =>
    api.get(`/installations/dossiers-import/${id}/landed-cost/`),
  appliquerCoutStockDossier: (id) =>
    api.post(`/installations/dossiers-import/${id}/appliquer-cout-stock/`, {}),

  getFraisImport: (params) => api.get('/installations/frais-import/', { params }),
  createFraisImport: (data) => api.post('/installations/frais-import/', data),
  deleteFraisImport: (id) => api.delete(`/installations/frais-import/${id}/`),

  getLandedCostLignes: (params) => api.get('/installations/landed-cost-lignes/', { params }),
  createLandedCostLigne: (data) => api.post('/installations/landed-cost-lignes/', data),
  deleteLandedCostLigne: (id) => api.delete(`/installations/landed-cost-lignes/${id}/`),

  // ── PACT61 — Paramétrage des kits d'assemblage : le kit lui-même (FG328),
  // sa nomenclature (composants), sa gamme d'étapes (XMFG14) et son modèle
  // de contrôle qualité (XMFG13). L'Atelier existant ne fait que SÉLECTIONNER
  // un kit déjà créé — cette capacité manquait en amont. ──
  createKit: (data) => api.post('/installations/kits/', data),
  updateKit: (id, data) => api.patch(`/installations/kits/${id}/`, data),

  getKitComposants: (params) => api.get('/installations/kit-composants/', { params }),
  createKitComposant: (data) => api.post('/installations/kit-composants/', data),
  updateKitComposant: (id, data) => api.patch(`/installations/kit-composants/${id}/`, data),
  deleteKitComposant: (id) => api.delete(`/installations/kit-composants/${id}/`),

  // Gamme d'étapes du KIT (mode opératoire, XMFG14) — distinct de
  // `getEtapesAssemblage(ordreId)` qui lit la gamme INSTANCIÉE d'un ordre.
  getEtapesAssemblageKit: (params) => api.get('/installations/etapes-assemblage/', { params }),
  createEtapeAssemblageKit: (data) => api.post('/installations/etapes-assemblage/', data),
  updateEtapeAssemblageKit: (id, data) => api.patch(`/installations/etapes-assemblage/${id}/`, data),
  deleteEtapeAssemblageKit: (id) => api.delete(`/installations/etapes-assemblage/${id}/`),

  getControleQualiteModeles: (params) =>
    api.get('/installations/controle-qualite-modeles/', { params }),
  createControleQualiteModele: (data) =>
    api.post('/installations/controle-qualite-modeles/', data),
  updateControleQualiteModele: (id, data) =>
    api.patch(`/installations/controle-qualite-modeles/${id}/`, data),

  // Demandes d'achat — génération du BCF + plan d'approbation par étapes.
  genererBcfDemandeAchat: (id, body) =>
    api.post(`/installations/demandes-achat/${id}/generer-bcf/`, body ?? {}),
  getEtapesApprobationDA: (id) =>
    api.get(`/installations/demandes-achat/${id}/etapes-approbation/`),
  approuverEtapeDA: (id, body) =>
    api.post(`/installations/demandes-achat/${id}/approuver-etape/`, body ?? {}),
  rejeterEtapeDA: (id, body) =>
    api.post(`/installations/demandes-achat/${id}/rejeter-etape/`, body ?? {}),

  // Revue chantier 26/10/2026 — séries attendues vs relevées d'une
  // intervention (contrat intervention_serials_attendus.json).
  getSerialsAttendus: (id, config) =>
    api.get(`/installations/interventions/${id}/serials-attendus/`, config),

  // ── Revue chantier 26/10/2026 — suivi GPS automatique (loi 09-08 / CNDP
  // 17-2014). Le technicien lit la notice et en accuse réception UNE fois ;
  // ensuite sa position part toute seule pendant les interventions « en
  // route » / « sur site » (bandeau visible), avec rattrapage hors-ligne par
  // lot ; il consulte ses propres positions (droit d'accès). Contrats :
  // apps/installations/contract_samples/gps_mon_consentement.json et
  // intervention_presence.json. ──
  getMonConsentementGps: (config) =>
    api.get('/installations/gps-consentements/mon-consentement/', config),
  accepterConsentementGps: () =>
    api.post('/installations/gps-consentements/mon-consentement/accepter/', {}),
  // `positions` : [{ lat, lng, accuracy_m, captured_at }] (≤ 20) ; les
  // doublons (même intervention + même heure) sont ignorés serveur.
  pingPositionsBatch: (interventionId, positions) =>
    api.post('/installations/positions-techniciens/ping-lot/',
      { intervention: interventionId, positions }),
  getMesPositions: (date) =>
    api.get('/installations/positions-techniciens/mes-positions/',
      { params: date ? { date } : {} }),
  getPresenceIntervention: (id) =>
    api.get(`/installations/interventions/${id}/presence/`),
  // ACHT1311 — vue « Aujourd'hui » (contrat chantiers_aujourdhui, ACHT1310).
  getChantiersAujourdhui: () => api.get('/installations/chantiers/aujourdhui/'),

  // ACHT1321 — vue « Matériel » de tous les chantiers (lecture seule, aucun
  // prix). Contrat : contract_samples/chantiers_materiel.json.
  getChantiersMateriel: (config) => api.get('/installations/chantiers/materiel/', config),
  // ACHT1301 — compteurs serveur (par étape, filtres, à encaisser) sur TOUS les chantiers.
  getChantiersSynthese: () => api.get('/installations/chantiers/synthese/'),

  // ACHT1331 — vue « Planning » de la semaine (contrat
  // chantiers_planning_semaine.json, lecture seule ; `debut` absent = lundi courant).
  getPlanningSemaine: (debut) =>
    api.get('/installations/chantiers/planning-semaine/', { params: debut ? { debut } : {} }),
  // Planifier passe par la route EXISTANTE (chantier_planifier_pose.json, garde
  // d'acompte serveur) ; l'écran dit lui-même le refus, le passe-outre reste
  // celui de l'intercepteur commun.
  // ACRM50 — lien WhatsApp du message, bâti par le serveur derrière la garde de contact (409).
  getLienWhatsappChantier: (id, message) =>
    api.get(`/installations/chantiers/${id}/lien-whatsapp/`, { params: { message }, suppressErrorToast: true }),
  planifierPose: (id, corps) =>
    api.post(`/installations/chantiers/${id}/planifier-pose/`, corps, { suppressErrorToast: true }),
  // ACHT1935 — tous les jours d'une pose, ou aucun (contrat chantier_deplacer_pose.json).
  deplacerPose: (id, corps) =>
    api.post(`/installations/chantiers/${id}/deplacer-pose/`, corps, { suppressErrorToast: true }),
  // ACHT1902 — réponse du CLIENT sur sa page publique (jeton du lien, sans compte) :
  // confirmer la date de pose ou en proposer une autre (contrat
  // chantier_confirmation_date_pose.json) ; la page dit elle-même un refus.
  repondreDatePosePublique: (token, corps) =>
    api.post(`/public/installations/intervention/${token}/date-de-pose/`, corps, { suppressErrorToast: true }),
  // PT-35 — panne signalée par le client (FormData : description, photo facultative).
  signalerPannePublique: (token, corps) =>
    api.post(`/public/installations/intervention/${token}/panne/`, corps, { suppressErrorToast: true, timeout: ENVOI_FICHIER.timeout }),
  // PT-18 — lien de suivi mort : demander un nouveau lien ; rien n'est saisi ni envoyé
  // d'autre que le jeton, et la réponse est la même que le dossier soit reconnu ou non.
  demanderNouveauLienPublic: (token) =>
    api.post(`/public/installations/intervention/${token}/nouveau-lien/`, null, { suppressErrorToast: true }),
  // ACHT1900 — indisponibilité d'ÉQUIPE saisie par le responsable (contrat
  // chantiers_planning_semaine.json, bloc `saisie_indisponibilite`) ; l'écran dit le refus.
  saisirIndisponibiliteEquipe: (equipeId, corps) =>
    api.post(`/installations/equipes/${equipeId}/indisponibilites/`, corps, { suppressErrorToast: true }),
  retirerIndisponibilitesEquipe: (equipeId, ids) =>
    api.post(`/installations/equipes/${equipeId}/indisponibilites/retirer/`, { ids }, { suppressErrorToast: true }),
  // ACHT1902 — confirmations de la date de pose, en lot pour le planning (contrat
  // chantier_confirmation_date_pose.json, `exemple_lot`) ; lecture seule.
  getConfirmationsDatePose: () =>
    api.get('/installations/chantiers/confirmations-date-pose/', { suppressErrorToast: true }),
  // ACHT1405 — Réception (contrat chantier_reception.json, lecture seule) : date de pose, équipe,
  // signature, photo et mémo des réserves. L'écran dit lui-même une lecture refusée (aucun toast).
  getChantierReception: (id) => api.get(`/installations/chantiers/${id}/reception/`, { suppressErrorToast: true }),
  // ACHT1903 (technicien) — trois photos pour le client, relues par le bureau
  // (contrat intervention_photos_client.json) ; l'écran dit lui-même le refus.
  getPhotosClient: (id) =>
    api.get(`/installations/interventions/${id}/photos-client/`, { suppressErrorToast: true }),
  choisirPhotosClient: (id, photos) =>
    api.post(`/installations/interventions/${id}/photos-client/`, { photos }, { suppressErrorToast: true }),
  // ACHT1902 (bureau, fiche) — confirmation de la date de pose d'UN chantier et coche d'une
  // confirmation reçue par téléphone (contrat chantier_confirmation_date_pose.json).
  getConfirmationDatePose: (id) =>
    api.get(`/installations/chantiers/${id}/confirmation-date-pose/`, { suppressErrorToast: true }),
  confirmerDatePose: (id, date) =>
    api.post(`/installations/chantiers/${id}/confirmation-date-pose/`, { date }, { suppressErrorToast: true }),
  // PT-12 (bureau, fiche) — la date annoncée au client (contrat chantier_prochaine_nouvelle.json) ; `null` la retire.
  getProchaineNouvelle: (id) =>
    api.get(`/installations/chantiers/${id}/prochaine-nouvelle/`, { suppressErrorToast: true }),
  fixerProchaineNouvelle: (id, date) =>
    api.post(`/installations/chantiers/${id}/prochaine-nouvelle/`, { date }, { suppressErrorToast: true }),
  // ACHT1903 (bureau, fiche) — photos proposées du chantier et décision (« accepter » / « retirer ») ;
  // contrat intervention_photos_client.json, `exemple_bureau`. L'écran dit le refus.
  getPhotosClientChantier: (id) =>
    api.get(`/installations/chantiers/${id}/photos-client/`, { suppressErrorToast: true }),
  relirePhotoClient: (id, photoId, decision) =>
    api.post(`/installations/chantiers/${id}/photos-client/${photoId}/relire/`, { decision }, { suppressErrorToast: true }),
  // ACHT1528 — retirer une réserve saisie par erreur (contrat chantier_reserve_retirer.json) ; le refus
  // est dit par l'écran, le passe-outre du Directeur reste celui de l'intercepteur commun.
  retirerReserveChantier: (id, reserveId, motif) =>
    api.post(`/installations/chantiers/${id}/reserves/${reserveId}/retirer/`, { motif }, { suppressErrorToast: true }),
  // RC7-3 — corriger le texte et la gravité d'une réserve ouverte (contrat chantier_reserve_modifier.json).
  modifierReserveChantier: (id, reserveId, corps) =>
    api.post(`/installations/chantiers/${id}/reserves/${reserveId}/modifier/`, corps, { suppressErrorToast: true }),
  // Lot 4 — cocher ou décocher une pièce remise au client (contrat chantier_remise_client.json) ; le
  // refus est dit par l'écran.
  noterRemiseClient: (id, piece, remis) =>
    api.post(`/installations/chantiers/${id}/remise-client/`, { piece, remis }, { suppressErrorToast: true }),
  // D-CHL5-46 — créer l'accès du client à son espace (contrat chantier_acces_client.json) ; le refus est dit par l'écran.
  creerAccesClient: (id) =>
    api.post(`/installations/chantiers/${id}/acces-client/`, {}, { suppressErrorToast: true }),
  // Déposer le dossier as-built (contrat chantier_dossier_as_built.json) ; le refus est dit par l'écran.
  deposerAsBuilt: (id, type, fichier) => {
    const corps = new FormData()
    corps.append('type_doc', type)
    corps.append('file', fichier)
    return api.post(`/installations/chantiers/${id}/dossier-as-built/`, corps, { suppressErrorToast: true })
  },
  // ACHT1509 — rattacher une photo déjà envoyée (pièce jointe du chantier) à une réserve
  // (contrat chantier_reserve_photo.json).
  joindrePhotoReserveChantier: (id, reserveId, photo) =>
    api.post(`/installations/chantiers/${id}/reserves/${reserveId}/photo/`, { photo }, { suppressErrorToast: true }),
  // ACHT1904 (S7) — « Donner des nouvelles » : note le geste au journal du chantier ;
  // la ligne « client sans nouvelle » d'« Aujourd'hui » disparaît à la relecture.
  noterNouvelleDonnee: (id) =>
    api.post(`/installations/chantiers/${id}/nouvelle-donnee/`, null, { suppressErrorToast: true }),
  // « Fin de journée » : l'écran garde le geste dans la file et le dit lui-même, jamais « Connexion perdue, réessayez ».
  retourDepotMuet: (id) => api.post(`/installations/interventions/${id}/retour/`, {}, { suppressErrorToast: true }),
  // `cle` : clé d'idempotence du téléphone ; un second envoi de la même note rend la première.
  noterMuet: (id, body, cle) => api.post(`/installations/chantiers/${id}/noter/`, { body, client_op_id: cle }, { suppressErrorToast: true }),
  noterInterventionMuet: (id, body, cle) =>
    api.post(`/installations/interventions/${id}/noter/`, { body, client_op_id: cle }, { suppressErrorToast: true }),
  getHistoriqueMuet: (id) => api.get(`/installations/chantiers/${id}/historique/`, { suppressErrorToast: true }),
  getInterventionHistoriqueMuet: (id) =>
    api.get(`/installations/interventions/${id}/historique/`, { suppressErrorToast: true }),
  // P45-03 — suppression par le Directeur : la fiche dit elle-même un refus ; le passe-outre
  // (intervention signée ou validée) et son motif restent ceux de l'intercepteur commun.
  supprimerIntervention: (id) =>
    api.delete(`/installations/interventions/${id}/`, { suppressErrorToast: true }),
  // Photo rejouée par la file : gardée sur le téléphone, sa panne ne dit jamais « réessayez ».
  ajouterPhotoMuet: (id, file, slot, phase, geo) =>
    api.post(`/installations/interventions/${id}/ajouter-photo/`, formulairePhoto(file, slot, phase, geo),
      { headers: { 'Content-Type': 'multipart/form-data' }, suppressErrorToast: true }),
  // PLA7-F1 — « Retirer du planning » : le chantier perd sa date de pose (tracé au fil), il revient dans « À placer ».
  retirerDatePose: (id) =>
    api.patch(`/installations/chantiers/${id}/`, { date_pose_prevue: null, date_pose_fin_prevue: null }, { suppressErrorToast: true }),
  // Tour 8 — l'écran dit lui-même le refus d'une coche, et retire son message quand le renvoi réussit.
  cocherChecklistMuet: (id, payload) =>
    api.post(`/installations/chantiers/${id}/cocher-checklist/`, payload, { suppressErrorToast: true }),
  // PLA6-M1b — position d'un chantier saisie au Planning, qui dit lui-même les refus. Le résolveur
  // (lien Google Maps, lien court compris) n'écrit rien ; l'écriture est le PATCH du chantier.
  lirePositionSansAvis: (lien) =>
    api.post('/crm/leads/resoudre-gps/', { lien }, { timeout: 20000, suppressErrorToast: true }),
  enregistrerPosition: (id, { gps_lat, gps_lng }) =>
    api.patch(`/installations/chantiers/${id}/`, { gps_lat, gps_lng }, { suppressErrorToast: true }),
}

export default installationsApi
