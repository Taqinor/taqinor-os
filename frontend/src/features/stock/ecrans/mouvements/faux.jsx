/* Les doublures des tests de Mouvements (sans importer l'écran : les fabriques `vi.mock` les chargent). */
import { vi } from 'vitest'

export const envoyer = vi.fn()
export const file = { gardes: [] }
export const scanner = { default: ({ onDetected }) => <button type="button" onClick={() => onDetected('X1')}>lire</button> }
export const stockApi = { default: { resolveCode: () => Promise.resolve({ data: { type: 'emplacement', id: 1 } }) } }
export const envois = { default: () => ({ envoyer, aEnvoyer: [], sansReseau: false, refuses: [], gardes: file.gardes }) }
export const api = async (original) => ({
  ...(await original()),
  exporterJournal: vi.fn(),
  lectures: {
    aujourdhui: vi.fn(), journal: vi.fn(), aCharger: vi.fn(), aRendre: vi.fn(), lieux: vi.fn(), produits: vi.fn(),
  },
})
