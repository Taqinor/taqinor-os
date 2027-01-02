/* L5S-189 — « Numéro à corriger » : le champ servi `numero_a_corriger`, ou le geste fait à l'instant sur CETTE
   ligne. La marque locale tient à l'objet servi : la prochaine lecture de la file redonne la parole au serveur. */
import { useSyncExternalStore } from 'react'

const signalees = new WeakSet()
const abonnes = new Set()
const abonner = (rappel) => { abonnes.add(rappel); return () => abonnes.delete(rappel) }

export const numeroACorriger = (etape) => Boolean(etape) && (etape.numero_a_corriger === true || signalees.has(etape))

export function marquerNumeroACorriger(etape) {
  signalees.add(etape)
  abonnes.forEach((rappel) => rappel())
}

export const useNumeroACorriger = (etape) => useSyncExternalStore(abonner, () => numeroACorriger(etape))
