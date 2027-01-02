// DT-36, DT-39 — ce qu'une ligne dit d'une pièce, dans le volet d'une fiche
// comme dans la recherche de la bibliothèque.
import { formatDate } from '../lib/format'

export const estPhoto = (p) => (p.mime || '').startsWith('image/')
const VIENT = {
  'ventes.devis': 'vient du', 'installations.installation': 'vient du', 'crm.lead': 'vient du',
  'crm.client': 'vient du', 'facturation.facture': 'vient de la', 'sav.equipement': 'vient du',
}

export const typeDe = (p) => (estPhoto(p) ? 'Photo' : (p.mime === 'application/pdf' && 'PDF'))

/** « PDF · vient du chantier CHT-202701-0003 · Hamza, 2 janvier ». */
export function provenance(p) {
  const origine = p.origine
    ? `${VIENT[p.origine.model] ?? 'vient de'} ${p.origine.libelle}`
    : (p.source === 'document' && 'liée depuis la bibliothèque')
  return [typeDe(p), origine, [p.auteur, formatDate(p.date)].filter(Boolean).join(', ')].filter(Boolean).join(' · ')
}

/** Une ligne de dossier : « PDF · Bennani · v2 · Salma, 2 janvier ». */
export const detailsDuDocument = (d) => [
  typeDe({ mime: d.derniere_mime }), d.client_nom, d.derniere_version > 1 && `v${d.derniere_version}`,
  [d.created_by_nom, formatDate(d.updated_at)].filter(Boolean).join(', '),
].filter(Boolean).join(' · ')

/** La même, dans la recherche : le client d'abord, et rien sur un lien. */
export function provenanceTrouvee(p) {
  // Le client est déjà nommé juste avant : on ne l'écrit pas deux fois.
  const duClient = p.origine?.model === 'crm.client' && p.client_nom
  const origine = p.source === 'piece'
    ? p.origine && (duClient ? 'jointe à sa fiche' : `jointe : ${p.origine.libelle}`)
    : !duClient && p.origine?.libelle
  return [typeDe(p), p.client_nom, origine, [p.auteur, formatDate(p.date)].filter(Boolean).join(', ')]
    .filter(Boolean).join(' · ')
}
