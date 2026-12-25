import { apiErrorMessage } from '../../../lib/apiError'

// Phrase toute faite du serveur (« Ce champ est obligatoire. ») : sans le nom du champ elle ne dit rien.
const TOUTE_FAITE = /^(ce champ|cette valeur|cette liste|this field|this value)\b/i
const premierTexte = (v) => {
  if (typeof v === 'string') return v.trim() || null
  if (!v || typeof v !== 'object') return null
  for (const x of Object.values(v)) { const texte = premierTexte(x); if (texte) return texte }
  return null
}

/* Un refus rangé sous un nom de champ (`{ produit: 'Produit inconnu.' }`) se dit par sa phrase seule : le nom
   technique (« Capture source : … ») ne veut rien dire au technicien. Tout le reste suit le contrat commun. */
export function phraseDuRefus(err, repli) {
  const data = err?.response?.data
  const parChamp = data && typeof data === 'object' && !(data instanceof Blob) && !data.detail && !data.non_field_errors
    && err.response.status < 500
  if (!parChamp) return apiErrorMessage(err, repli)
  const texte = premierTexte(data)
  return texte && !TOUTE_FAITE.test(texte) ? texte : repli
}

/* Verdict du tour 1 (G1) — pour un geste qui n'a PAS de file hors ligne. Le message commun d'une panne de réseau
   promet « Vos saisies sont conservées et repartiront » : c'est faux ici, rien n'est mis en attente. Sans réponse du
   serveur, on dit donc seulement qu'il est injoignable ; un refus du serveur garde sa phrase. */
export const INJOIGNABLE = 'pas de réseau, ou serveur injoignable'
export const raisonEchec = (err, repli) => (err?.response ? phraseDuRefus(err, repli) : INJOIGNABLE)
