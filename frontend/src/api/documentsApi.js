import api from './axios'

// Gestes sur un acte : l'écran dit lui-même, sur l'acte, le refus du serveur ou la réponse perdue
// (`direReponsePerdue` : « vérifiez l'état de l'acte avant de recommencer »). Le message global
// « Connexion perdue … réessayez » dirait le contraire : il se tait pour eux.
const DIT_PAR_L_ECRAN = { suppressErrorToast: true }

// N21–N24 — Générateurs de PDF après-vente (régénérés à la demande).
// Chaque appel renvoie un blob PDF ; aucun prix d'achat n'y figure.
const documentsApi = {
  pvReception: (chantierId) =>
    api.get(`/documents/chantiers/${chantierId}/pv-reception/`, { responseType: 'blob' }),
  // ACSV32 — PV de réception DÉFINITIVE (figé en GED, 409 tant que non prononcée).
  pvReceptionDefinitive: (chantierId) =>
    api.get(`/documents/chantiers/${chantierId}/pv-reception/`, {
      params: { definitive: 1 }, responseType: 'blob' }),
  bonLivraison: (chantierId) =>
    api.get(`/documents/chantiers/${chantierId}/bon-livraison/`, { responseType: 'blob' }),
  // DT-53 — `pieces` : les clés gardées, parmi celles de `piecesDossierRemise`.
  dossierRemise: (chantierId, pieces) =>
    api.get(`/documents/chantiers/${chantierId}/dossier-remise/`, {
      params: { pieces: pieces.join(',') }, responseType: 'blob' }),
  piecesDossierRemise: (chantierId) => api.get(`/documents/chantiers/${chantierId}/dossier-remise/pieces/`),
  // `regenerer` : nouvelle version datée du jour, au nom du client d'aujourd'hui.
  attestation: (chantierId, type = 'installation', { regenerer = false } = {}) =>
    api.get(`/documents/chantiers/${chantierId}/attestation/`, {
      params: regenerer ? { type, regenerer: 1 } : { type }, responseType: 'blob',
    }),
  // Dossier contractuel du chantier (4 actes, 5 lignes) — contrat :
  // apps/documents/contract_samples/{dossier_contractuel,acte_contractuel}.json.
  // Un GET prépare le dossier s'il manque ; aucun montant n'est recalculé ici.
  // `config` : la relecture après une réponse perdue coupe le message global (ratée, la même phrase le dit).
  dossierContrats: (chantierId, config) =>
    api.get(`/documents/chantiers/${chantierId}/contrats/`, config),
  // `langue` : 'fr' (défaut) | 'ar' — l'arabe est la traduction qui accompagne l'acte.
  acte: (id, langue = 'fr') => api.get(`/documents/actes/${id}/`, { params: { langue } }),
  // `surcharges` : { <section>: valeur | null } — null remet le défaut.
  modifierActe: (id, surcharges, langue = 'fr') =>
    api.patch(`/documents/actes/${id}/`, { langue, surcharges }, DIT_PAR_L_ECRAN),
  pdfActe: (id, langue = 'fr') =>
    api.get(`/documents/actes/${id}/pdf/`, { params: { langue }, responseType: 'blob' }),
  emettreActe: (id) => api.post(`/documents/actes/${id}/emettre/`, undefined, DIT_PAR_L_ECRAN),
  rouvrirActe: (id) => api.post(`/documents/actes/${id}/rouvrir/`, undefined, DIT_PAR_L_ECRAN),
  // Refait un acte émis non signé avec les textes et les données du jour
  // (version suivante) ; tout ou rien côté serveur.
  regenererActe: (id) => api.post(`/documents/actes/${id}/regenerer/`, undefined, DIT_PAR_L_ECRAN),
  // corps : { signature_client, signataire_nom, lieu }
  signerActe: (id, corps) => api.post(`/documents/actes/${id}/signer/`, corps, DIT_PAR_L_ECRAN),
  // corps : { signataire_nom, signe_le }
  marquerActeSigne: (id, corps) => api.post(`/documents/actes/${id}/marquer-signe/`, corps, DIT_PAR_L_ECRAN),
  enregistrerModeleActe: (id) => api.post(`/documents/actes/${id}/modele/`, undefined, DIT_PAR_L_ECRAN),
  // Remettre un acte émis ou signé au client par WhatsApp : le serveur n'envoie
  // rien, il rend { wa_url, phone, message, url, signable } — url = la page
  // publique /acte/<jeton> ; signable = le client peut y signer.
  // (les appels de la page publique elle-même : api/actePublicApi.js)
  whatsappActe: (id, langue = 'fr') => api.post(`/documents/actes/${id}/whatsapp/`, { langue }),
}

export default documentsApi
