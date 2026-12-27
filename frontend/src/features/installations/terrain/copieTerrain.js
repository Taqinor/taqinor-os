// Nouveau fichier car : la même lecture sans réseau sert « Sur le toit », ses panneaux et « Ma journée ».
import installationsApi from '../../../api/installationsApi'
import { lectureRapide } from '../../offlinesync/lectureRapide'
import { readCache } from '../../offlinesync/readCache'

/* Verdict du tour 2 — sur un toit sans réseau, un écran relit la dernière copie gardée sur le téléphone au lieu de
   se vider. Lecture seule : les saisies partent par les files existantes. Un refus du serveur (401, 403, 404) reste
   un refus : il n'est jamais couvert par une copie. */
const REFUS = [401, 403, 404]

/** `{ data, copieDu }` ; `copieDu` = instant de la copie, ou `null` pour une réponse du serveur.
    Rejette sans réponse ni copie. `tard(data)` : réseau muet, la copie est rendue vite et la réponse, si elle vient,
    arrive par là (tour 9). Sans `tard`, la lecture attend la réponse. */
export async function lireAvecCopie(type, id, appel, tard) {
  try {
    const data = (await (tard ? lectureRapide(type, id, appel, { garder: (r) => r?.data, tard: (r) => tard(r?.data) }) : appel()))?.data
    Promise.resolve(readCache.put(type, id, data)).catch(() => undefined)
    return { data, copieDu: null }
  } catch (err) {
    if (REFUS.includes(err?.response?.status)) throw err
    const copie = await Promise.resolve(readCache.get(type, id)).catch(() => null)
    if (!copie) throw err
    return { data: copie.data, copieDu: copie.cachedAt }
  }
}

const MUET = { suppressErrorToast: true } // l'écran dit lui-même ce qui n'a pas pu être lu
export const lirePhotos = (id, tard) => lireAvecCopie('photos', id, () => installationsApi.getPhotos(id, MUET), tard)
export const lirePhotosClient = (id, tard) => lireAvecCopie('photos-client', id, () => installationsApi.getPhotosClient(id, MUET), tard)
export const lirePreparation = (id) => lireAvecCopie('preparation', id, () => installationsApi.getPreparation(id, MUET))
// D-CHL5-75 — chaque lecture de la sécurité se dit aux écrans ouverts : la signature libère la photo sans les quitter.
const suiveursSecurite = new Set()
const direSecurite = (id, data) => suiveursSecurite.forEach((f) => f(id, data))
export const suivreSecurite = (f) => { suiveursSecurite.add(f); return () => { suiveursSecurite.delete(f) } }
export async function lireSecurite(id, tard) {
  const enRetard = tard && ((data) => { direSecurite(id, data); tard(data) })
  const lue = await lireAvecCopie('securite', id, () => installationsApi.getSafety(id, MUET), enRetard)
  direSecurite(id, lue.data)
  return lue
}

/* Numéros relevés et attendus partagent UNE fiche `{ lignes, attendus }`, gardée d'avance par « Ma journée » (la copie
   locale est limitée à 30 fiches). Les écritures passent l'une après l'autre pour ne pas s'effacer. */
let ecritures = Promise.resolve()
const garderSeries = (id, partie) => {
  ecritures = ecritures.then(async () => {
    const copie = await readCache.get('series', id)
    await readCache.put('series', id, { lignes: [], attendus: null, ...copie?.data, ...partie })
  }).catch(() => undefined)
}
async function lirePartie(id, partie, appel) {
  try {
    const data = (await appel())?.data
    garderSeries(id, { [partie]: data })
    return { data, copieDu: null }
  } catch (err) {
    if (REFUS.includes(err?.response?.status)) throw err
    const copie = await Promise.resolve(readCache.get('series', id)).catch(() => null)
    if (!copie?.data?.[partie]) throw err
    return { data: copie.data[partie], copieDu: copie.cachedAt }
  }
}
export const lireSeries = (id) => lirePartie(id, 'lignes', () => installationsApi.getSerials(id, MUET))
export const lireSeriesAttendues = (id) => lirePartie(id, 'attendus', () => installationsApi.getSerialsAttendus(id, MUET))
