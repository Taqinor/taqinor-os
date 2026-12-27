/* Les doublures des tests de Mouvements (sans importer l'écran : les fabriques `vi.mock` les chargent). */
import { useSyncExternalStore } from 'react'
import { vi } from 'vitest'

export const envoyer = vi.fn()
export const file = { gardes: [], refuses: [] }
const ecrans = new Set()
/** La file change sous l'écran : ce qui attend, ce qui a été refusé. */
export const publier = (gardes, refuses = []) => { Object.assign(file, { gardes, refuses }); ecrans.forEach((f) => f()) }
/** Le prochain geste (et les suivants) reste sur le poste : il entre dans la file. */
export const garder = () => envoyer.mockImplementation(async ({ cle, url, corps }) => {
  publier([...file.gardes, { cle, url, corps }], file.refuses)
  return { etat: 'garde' }
})
const observer = (f) => { ecrans.add(f); return () => ecrans.delete(f) }
const useFile = () => {
  const gardes = useSyncExternalStore(observer, () => file.gardes)
  return { envoyer, aEnvoyer: [], sansReseau: false, refuses: file.refuses, gardes }
}
export const scanner = { default: ({ onDetected }) => <button type="button" onClick={() => onDetected('X1')}>lire</button> }
export const stockApi = { default: { resolveCode: () => Promise.resolve({ data: { type: 'emplacement', id: 1 } }) } }
export const envois = { default: useFile }
export const api = async (original) => ({
  ...(await original()),
  exporterJournal: vi.fn(),
  bonDePose: vi.fn(),
  lectures: {
    aujourdhui: vi.fn(), journal: vi.fn(), aCharger: vi.fn(), aRendre: vi.fn(), lieux: vi.fn(), produits: vi.fn(),
  },
})
