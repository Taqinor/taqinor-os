// L5F-268 — réception de l'adresse du suivi `?lead=<id>&file=suivi&etape=<id>` (écrite par `relances/useFicheACote.js`).
// Deux lectures pures, sans réseau : ce que dit l'adresse, puis l'étape à montrer dans « Prochaine action ».
const entier = (texte) => (/^\d+$/.test(texte ?? '') ? Number(texte) : null)

/** `{ lead, etape }` quand l'adresse vient du suivi ; `null` sinon (sans ces paramètres, rien ne change). */
export function lireLienSuivi(params) {
  if (params?.get?.('file') !== 'suivi') return null
  const lead = entier(params.get('lead'))
  return lead === null ? null : { lead, etape: entier(params.get('etape')) }
}

/** L'étape nommée par le lien, cherchée dans les étapes SERVIES de la fiche ouverte. Étape d'un autre lead, inconnue ou
 *  absente du lien : `null` (la fiche s'ouvre quand même). `traitee` : elle n'est plus à faire, la fiche le dit. */
export function etapeDuLien(lien, leadId, etapes) {
  if (!lien || lien.etape === null || String(lien.lead) !== String(leadId)) return null
  const etape = (etapes ?? []).find((e) => String(e?.id) === String(lien.etape))
  if (!etape || (etape.lead != null && String(etape.lead) !== String(leadId))) return null
  return { etape, traitee: etape.statut !== 'a_faire' }
}

/** La page du suivi : où revient une fiche ouverte depuis sa file quand on la ferme. */
export const CHEMIN_SUIVI = '/crm/relances'
export const vientDuSuivi = (params) => params?.get?.('file') === 'suivi'

/** L5F-269 — la file du suivi pour les flèches de la fiche : les leads des étapes SERVIES, dans leur ordre, une fois
 *  chacun (sa première étape). L'ordre n'est jamais recalculé. */
export function fileDuSuivi(etapes) {
  const vus = new Set()
  return (etapes ?? []).filter((e) => e?.lead != null && !vus.has(e.lead) && vus.add(e.lead))
    .map((e) => ({ id: e.lead, etape: e.id }))
}
