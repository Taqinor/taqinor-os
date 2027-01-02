// Réponses vides de la fiche facture (détail, relances, historique), partagées par les
// tests qui montent FacturePanneau sans s'intéresser à ce qu'il lit.
import { vi } from 'vitest'

export const ventesApiFiche = () => ({
  default: {
    getFacture: vi.fn(() => Promise.resolve({ data: {} })),
    getRelancesFacture: vi.fn(() => Promise.resolve({ data: [] })),
  },
})
export const axiosVide = () => ({
  default: { get: vi.fn(() => Promise.resolve({ data: [] })), post: vi.fn(), delete: vi.fn() },
})
