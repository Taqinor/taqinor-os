// Une photo de téléphone (25 Mo, ou au format HEIC) devient un fichier que le
// serveur accepte. Ce qui n'y arrive pas est refusé avec la raison et la suite.
import { compressImage, estHeic, estPhoto } from '../ui/file-utils'

const refuser = (motif) => { throw Object.assign(new Error(motif), { motif }) }

/** Rend le fichier à envoyer. `toujours` : alléger même une photo déjà sous
    `max` ; sinon elle part telle quelle. Un PDF passe intact. */
export async function photoAEnvoyer(file, max, { toujours = false } = {}) {
  if (!estPhoto(file)) return file
  const heic = estHeic(file)
  let pret = file
  if (toujours || heic || file.size > max) {
    pret = await compressImage(file, toujours ? { forcer: heic } : { maxDimension: 3200, quality: 0.85, forcer: heic })
  }
  if (estHeic(pret)) refuser('Photo au format HEIC, que ce navigateur ne sait pas convertir. Envoyez-la en JPEG, ou une capture d’écran de la photo.')
  if (pret.size > max) refuser('Photo trop lourde, même allégée. Envoyez une capture d’écran de la photo.')
  return pret
}
