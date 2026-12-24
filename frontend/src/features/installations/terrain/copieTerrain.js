// Nouveau fichier car : la même lecture sans réseau sert « Sur le toit », ses panneaux et « Ma journée ».
import installationsApi from '../../../api/installationsApi'
import { readCache } from '../../offlinesync/readCache'

/* Verdict du tour 2 — sur un toit sans réseau, un écran relit la dernière copie gardée sur le téléphone au lieu de
   se vider. Lecture seule : les saisies partent par les files existantes. Un refus du serveur (401, 403, 404) reste
   un refus : il n'est jamais couvert par une copie. */
const REFUS = [401, 403, 404]

/** `{ data, copieDu }` ; `copieDu` = instant de la copie, ou `null` pour une réponse du serveur.
    Rejette sans réponse ni copie. */
export async function lireAvecCopie(type, id, appel) {
  try {
    const data = (await appel())?.data
    Promise.resolve(readCache.put(type, id, data)).catch(() => undefined)
    return { data, copieDu: null }
  } catch (err) {
    if (REFUS.includes(err?.response?.status)) throw err
    const copie = await Promise.resolve(readCache.get(type, id)).catch(() => null)
    if (!copie) throw err
    return { data: copie.data, copieDu: copie.cachedAt }
  }
}

export const lirePhotos = (id) => lireAvecCopie('photos', id, () => installationsApi.getPhotos(id))
export const lireSecurite = (id) => lireAvecCopie('securite', id, () => installationsApi.getSafety(id))
export const lireSeries = (id) => lireAvecCopie('series', id, () => installationsApi.getSerials(id))
export const lireSeriesAttendues = (id) => lireAvecCopie('series-attendues', id, () => installationsApi.getSerialsAttendus(id))

/** Avec du réseau, garde d'avance ce qu'il faut pour travailler sur le toit de chaque arrêt du jour. */
export function garderCopiesTerrain(stops) {
  return Promise.allSettled((stops ?? []).flatMap((s) => [lirePhotos, lireSecurite, lireSeries, lireSeriesAttendues]
    .map((lire) => lire(s.id))))
}
