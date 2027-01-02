/* NT-53 — ce que l'annonce envoie : sa cible, et rien d'autre. */
export const AUCUNE_CIBLE = { type: 'tous', ids: [] }
export const cibleIncomplete = ({ type, ids }) => type !== 'tous' && ids.length === 0
export const cibleEnvoyee = ({ type, ids }) => ({
  cible_type: type,
  cible_roles: type === 'role' ? ids : [],
  cible_personnes: type === 'personnes' ? ids : [],
})
export const cibleDe = (a) => ({
  type: a.cible_type ?? 'tous',
  ids: (a.cible_type === 'role' ? a.cible_roles : a.cible_type === 'personnes' ? a.cible_personnes : null) ?? [],
})
