// Le nom lisible d'un créneau de photo, partagé par la fin de journée et la galerie.
// La clé perd ses accents : le nom est réécrit ici.
const NOMS_CRENEAUX = { chantier_nettoye: 'Chantier nettoyé' }
export const nomCreneau = (cle) => {
  if (Object.hasOwn(NOMS_CRENEAUX, cle ?? '')) return NOMS_CRENEAUX[cle]
  const mots = String(cle || '').replaceAll('_', ' ').trim()
  return mots ? mots[0].toUpperCase() + mots.slice(1) : ''
}
