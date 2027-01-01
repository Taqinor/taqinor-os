// V-E-12 — LA CLÉ DU BROUILLON LOCAL D'UN DEVIS (module PUR, hors `window`).
// ---------------------------------------------------------------------------
// La clé suit la PORTE D'ENTRÉE de l'écran (`?edit=`, `?lead=`, `?client=`, ou
// rien), jamais le lead ou le client choisi ENSUITE : elle changeait alors en
// cours de saisie, et un rechargement de la même adresse cherchait le brouillon
// sous une autre clé que celle où il venait d'être écrit — saisie introuvable.
const PREFIXE = 'taqinor:draft:'

const lire = (magasin, cle) => {
  try { return JSON.parse(magasin?.getItem(PREFIXE + cle) ?? 'null') } catch { return null }
}

/** @param {{edit?, lead?, client?}} entree  la porte d'entrée de l'écran */
export function cleDeBase({ edit, lead, client } = {}) {
  if (edit) return `devis:edit:${edit}`
  if (lead) return `devis:lead:${lead}`
  return client ? `devis:client:${client}` : 'devis:new'
}

/**
 * La clé du compte connecté. Poste partagé : quand la clé de base porte la
 * saisie d'un AUTRE compte, celui-ci écrit à côté (`…:u<id>`) — elle n'est ni
 * montrée ni écrasée, et chacun retrouve la sienne.
 */
export function cleBrouillon(entree, utilisateur, magasin) {
  const base = cleDeBase(entree)
  if (utilisateur == null) return base
  const sienne = `${base}:u${utilisateur}`
  if (lire(magasin, sienne)) return sienne
  const auteur = lire(magasin, base)?.auteur
  return auteur != null && String(auteur) !== String(utilisateur) ? sienne : base
}
