import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const api = vi.hoisted(() => ({
  getLienClientIntervention: vi.fn(),
  getLienRapportIntervention: vi.fn(() => Promise.resolve({ data: { url: 'https://x/r/abc' } })),
  couperLienRapportIntervention: vi.fn(() => Promise.resolve({})),
}))
vi.mock('../../api/installationsApi', () => ({ default: api }))
vi.mock('../../lib/monitoring', () => ({
  captureException: vi.fn(), initMonitoring: vi.fn(), suivreSocieteDuStore: vi.fn(),
}))

import InterventionLiensPublicsPanel from './InterventionLiensPublicsPanel'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const generer = () => screen.getByRole('button', { name: 'Générer le lien du compte-rendu' })
const ouvrir = (cles) => render(
  <InterventionLiensPublicsPanel intervention={{ id: 4, peut_partager_rapport: true, ...cles }} />)

describe('P48-02 — lien du compte-rendu d’une intervention non terminée', () => {
  it('faux : bouton inactif, raison en clair, « Couper le lien » reste actif', async () => {
    const user = userEvent.setup()
    ouvrir({ rapport_partageable: false })
    expect(generer()).toBeDisabled()
    expect(generer()).toHaveAccessibleDescription('Disponible quand l’intervention est terminée.')
    await user.click(screen.getByRole('button', { name: 'Couper le lien' }))
    expect(api.couperLienRapportIntervention).toHaveBeenCalledWith(4)
    expect(api.getLienRapportIntervention).not.toHaveBeenCalled()
  })

  it('terminée mais fermée au client (annulée, plus de 90 jours) : la vraie raison', () => {
    ouvrir({ rapport_partageable: false, statut: 'validee' })
    expect(generer()).toBeDisabled()
    expect(generer()).toHaveAccessibleDescription(/ne peut plus ouvrir ce compte-rendu/)
  })

  it.each([[{ rapport_partageable: true }], [{}]])('%o : comme avant', (cles) => {
    ouvrir(cles)
    expect(generer()).toBeEnabled()
    expect(screen.queryByText('Disponible quand l’intervention est terminée.')).not.toBeInTheDocument()
  })
})
