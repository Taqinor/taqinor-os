// DT-42 — les filtres de la recherche, dits en mots.
import { formatDate } from '../../lib/format'

export const TYPES = [['photo', 'Photos'], ['pdf', 'PDF'], ['autre', 'Autres fichiers']]

function laDate({ depuis, jusqua }) {
  if (depuis && jusqua) return `du ${formatDate(depuis)} au ${formatDate(jusqua)}`
  if (depuis) return `depuis le ${formatDate(depuis)}`
  return jusqua ? `jusqu'au ${formatDate(jusqua)}` : ''
}

/** Les filtres posés, en mots : `[{cle, libelle, vide}]` ; `vide` les enlève. */
export function filtresPoses(c) {
  return [
    c.client && { cle: 'client', libelle: `Client : ${c.client.nom}`, vide: { client: null } },
    c.type && { cle: 'type', libelle: `Type : ${TYPES.find(([t]) => t === c.type)?.[1] ?? c.type}`, vide: { type: '' } },
    (c.depuis || c.jusqua) && { cle: 'date', libelle: `Date : ${laDate(c)}`, vide: { depuis: '', jusqua: '' } },
    c.tag && { cle: 'tag', libelle: `Étiquette : ${c.tag.nom}`, vide: { tag: null } },
  ].filter(Boolean)
}
