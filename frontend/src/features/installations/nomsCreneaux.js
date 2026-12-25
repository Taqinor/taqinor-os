// Le nom lisible d'un créneau de photo, partagé par la fin de journée, la galerie et l'historique.
// La clé perd ses accents : le nom est réécrit ici.
const NOMS_CRENEAUX = { chantier_nettoye: 'Chantier nettoyé' }
export const nomCreneau = (cle) => {
  if (Object.hasOwn(NOMS_CRENEAUX, cle ?? '')) return NOMS_CRENEAUX[cle]
  const mots = String(cle || '').replaceAll('_', ' ').trim()
  return mots ? mots[0].toUpperCase() + mots.slice(1) : ''
}

/** Les noms servis par `photos/` : { clé: libellé }. Un créneau retiré est servi avec sa clé pour libellé. */
export const nomsDesCreneaux = (data) => Object.fromEntries(
  Object.values(data?.groupes ?? {}).flat().filter((c) => c?.libelle && c.libelle !== c.cle).map((c) => [c.cle, c.libelle]))

// Les lignes déjà écrites gardent la clé : « Photo ajoutée — chantier_nettoye. », « Photo supprimée — cablage — par … ».
const LIGNE_PHOTO = /^(Photo (?:ajoutée|supprimée) — )([a-z0-9]+(?:_[a-z0-9]+)*)(?=\.?$| — )/
export const porteUneCle = (texte) => LIGNE_PHOTO.test(texte ?? '')
export const direLigne = (texte, noms) => (typeof texte === 'string'
  ? texte.replace(LIGNE_PHOTO, (_, debut, cle) => debut + (noms?.[cle] ?? nomCreneau(cle))) : texte)
