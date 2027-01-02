import { describe, it, expect, vi } from 'vitest'
import { screen, waitFor, fireEvent } from '@testing-library/react'
import { declarerResizeObserver, renderPage } from './pageThemee.testHelpers.jsx'

declarerResizeObserver()

/* NTOBS8 — page « Limites & usage » unifiée (lecture seule). */

vi.mock('../../api/parametresApi', () => ({
  default: { getUsageLimites: vi.fn() },
}))

import parametresApi from '../../api/parametresApi'
import LimitesUsagePage from './LimitesUsagePage'

describe('LimitesUsagePage (NTOBS8)', () => {
  it('affiche au moins 3 ressources avec compteur courant/limite', async () => {
    parametresApi.getUsageLimites.mockResolvedValueOnce({
      data: {
        ressources: [
          { nom: 'Stockage documentaire', utilise: 1024 * 1024, limite: 1024 * 1024 * 10, unite: 'octets' },
          { nom: 'Requêtes API (mois courant)', utilise: 40, limite: 1000, unite: 'requêtes' },
          { nom: 'Utilisateurs actifs', utilise: 3, limite: null, unite: 'comptes' },
        ],
      },
    })
    renderPage(<LimitesUsagePage />)
    await waitFor(() => expect(screen.getByText('Stockage documentaire')).toBeInTheDocument())
    expect(screen.getByText('Requêtes API (mois courant)')).toBeInTheDocument()
    expect(screen.getByText('Utilisateurs actifs')).toBeInTheDocument()
    expect(screen.getByText(/illimité/)).toBeInTheDocument()
  })

  it('affiche un badge "Proche du seuil" à 80% et au-delà', async () => {
    parametresApi.getUsageLimites.mockResolvedValueOnce({
      data: {
        ressources: [
          { nom: 'Stockage documentaire', utilise: 90, limite: 100, unite: 'octets' },
        ],
      },
    })
    renderPage(<LimitesUsagePage />)
    await waitFor(() => expect(screen.getByText('Proche du seuil')).toBeInTheDocument())
  })

  it('affiche un badge "Atteint" à 100%', async () => {
    parametresApi.getUsageLimites.mockResolvedValueOnce({
      data: {
        ressources: [
          { nom: 'Stockage documentaire', utilise: 100, limite: 100, unite: 'octets' },
        ],
      },
    })
    renderPage(<LimitesUsagePage />)
    await waitFor(() => expect(screen.getByText('Atteint')).toBeInTheDocument())
  })
})

describe('LimitesUsagePage — lecture en échec', () => {
  it('dit l’échec sans liste vide, puis « Réessayer » relit', async () => {
    parametresApi.getUsageLimites.mockReset()
    parametresApi.getUsageLimites.mockRejectedValueOnce(new Error('boom'))
    parametresApi.getUsageLimites.mockResolvedValue({ data: { ressources: [] } })
    renderPage(<LimitesUsagePage />)
    const bouton = await screen.findByRole('button', { name: 'Réessayer' })
    expect(screen.getByRole('alert')).toHaveTextContent('Chargement impossible.')
    expect(screen.queryByText(/Aucune ressource/)).not.toBeInTheDocument()
    fireEvent.click(bouton)
    expect(await screen.findByText(/Aucune ressource/)).toBeInTheDocument()
  })
})
