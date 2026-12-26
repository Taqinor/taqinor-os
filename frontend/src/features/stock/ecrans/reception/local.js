/* Stock L5 — la saisie gardée sur CET appareil (« Garder » sans réponse du serveur) : une seule par commande et par
   compte, la dernière remplace. Ni prix ni photo. Le préfixe `stock-gestes:` est vidé à la déconnexion. */
export const nomLocal = (user, commande) => `stock-gestes:brouillon:${user?.active_company_id ?? user?.company_id ?? ''}:${user?.id ?? ''}:${commande}`
export const lireLocal = (nom) => {
  try { return JSON.parse(localStorage.getItem(nom) || 'null') } catch { return null }
}
/** Faux s'il n'y tient pas : on ne dit jamais « gardé » à tort. */
export const ecrireLocal = (nom, entree) => {
  try { localStorage.setItem(nom, JSON.stringify(entree)); return true } catch { return false }
}
export const oublierLocal = (nom) => {
  try { localStorage.removeItem(nom) } catch { /* stockage refusé : rien n'y a été gardé */ }
}
/** La saisie sans ses photos (un fichier ne se garde pas). */
export const sansPhotos = (saisie) => Object.fromEntries(Object.entries(saisie).map(([id, ligne]) => [id, { ...ligne, photos: [] }]))
