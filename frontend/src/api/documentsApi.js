import api from './axios'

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
  dossierRemise: (chantierId) =>
    api.get(`/documents/chantiers/${chantierId}/dossier-remise/`, { responseType: 'blob' }),
  attestation: (chantierId, type = 'installation') =>
    api.get(`/documents/chantiers/${chantierId}/attestation/`, {
      params: { type }, responseType: 'blob',
    }),
  // Dossier contractuel du chantier (4 actes, 5 lignes) — contrat :
  // apps/documents/contract_samples/{dossier_contractuel,acte_contractuel}.json.
  // Un GET prépare le dossier s'il manque ; aucun montant n'est recalculé ici.
  dossierContrats: (chantierId) =>
    api.get(`/documents/chantiers/${chantierId}/contrats/`),
  // `langue` : 'fr' (défaut) | 'ar' — l'arabe est la traduction qui accompagne l'acte.
  acte: (id, langue = 'fr') => api.get(`/documents/actes/${id}/`, { params: { langue } }),
  // `surcharges` : { <section>: valeur | null } — null remet le défaut.
  modifierActe: (id, surcharges, langue = 'fr') =>
    api.patch(`/documents/actes/${id}/`, { langue, surcharges }),
  pdfActe: (id, langue = 'fr') =>
    api.get(`/documents/actes/${id}/pdf/`, { params: { langue }, responseType: 'blob' }),
  emettreActe: (id) => api.post(`/documents/actes/${id}/emettre/`),
  rouvrirActe: (id) => api.post(`/documents/actes/${id}/rouvrir/`),
  // Refait un acte émis non signé avec les textes et les données du jour
  // (version suivante) ; tout ou rien côté serveur.
  regenererActe: (id) => api.post(`/documents/actes/${id}/regenerer/`),
  // corps : { signature_client, signataire_nom, lieu }
  signerActe: (id, corps) => api.post(`/documents/actes/${id}/signer/`, corps),
  // corps : { signataire_nom, signe_le }
  marquerActeSigne: (id, corps) => api.post(`/documents/actes/${id}/marquer-signe/`, corps),
  enregistrerModeleActe: (id) => api.post(`/documents/actes/${id}/modele/`),
  // Remettre un acte émis ou signé au client par WhatsApp : le serveur n'envoie
  // rien, il rend { wa_url, phone, message, url, signable } — url = la page
  // publique /acte/<jeton> ; signable = le client peut y signer.
  whatsappActe: (id, langue = 'fr') => api.post(`/documents/actes/${id}/whatsapp/`, { langue }),
  // Page publique /acte/:token (client sans compte) — contrat :
  // apps/documents/contract_samples/acte_public.json. La page dit elle-même
  // ses erreurs, dans la langue du lien : jamais le toast de l'ERP.
  etatActePublic: (token) =>
    api.get(`/public/documents/acte/${token}/etat/`, { suppressErrorToast: true }),
  pdfActePublic: (token) =>
    api.get(`/public/documents/acte/${token}/`, {
      responseType: 'blob', timeout: 60000, suppressErrorToast: true,
    }),
  // corps : { signataire_nom, signature_client, consentement, empreinte }
  signerActePublic: (token, corps) =>
    api.post(`/public/documents/acte/${token}/signer/`, corps, {
      timeout: 60000, suppressErrorToast: true,
    }),
}

export default documentsApi
