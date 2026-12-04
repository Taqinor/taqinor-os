import api from './axios'

// Page publique /acte/:token (client sans compte) — contrat :
// apps/documents/contract_samples/acte_public.json. La page dit elle-même ses
// erreurs, dans la langue du lien : jamais le toast de l'ERP. Module à part de
// documentsApi : la page publique ne charge pas le client des documents de l'ERP.
const actePublicApi = {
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

export default actePublicApi
