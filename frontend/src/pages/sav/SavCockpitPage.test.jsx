import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'

/* ODY19 — Cockpit Après-vente : identité (ModuleHero) + actions rapides +
   bandeau KPI (réutilise savApi.getSavFileAction(), déjà mocké de la même
   façon que SavActionBoardPage.test.jsx). */

vi.mock('../../api/savApi', () => ({
  default: { getSavFileAction: vi.fn(), getReglesADistance: vi.fn(() => Promise.resolve({ data: { regles_a_distance: 7 } })) },
}))

import savApi from '../../api/savApi'
import SavCockpitPage from './SavCockpitPage'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const rendre = (role = 'responsable') => render(
  <Provider store={configureStore({ reducer: { auth: () => ({ role, permissions: [] }) } })}>
    <MemoryRouter><SavCockpitPage /></MemoryRouter>
  </Provider>,
)

describe('SavCockpitPage', () => {
  it('affiche l’identité, les KPI par bucket et les actions rapides', async () => {
    savApi.getSavFileAction.mockResolvedValue({
      data: {
        buckets: {
          a_repondre: { count: 2, ids: [1, 2] },
          a_planifier: { count: 1, ids: [3] },
          a_relancer: { count: 0, ids: [] },
          a_cloturer: { count: 1, ids: [4] },
          sans_action: { count: 5, ids: [] },
        },
      },
    })
    rendre()

    expect(await screen.findByRole('heading', { name: 'Après-vente' })).toBeInTheDocument()
    // 4 tickets répartis sur les buckets actionnables (2+1+0+1), sans_action exclu.
    expect(await screen.findByText(/4 tickets ouverts à traiter/)).toBeInTheDocument()
    expect(screen.getByText('À répondre')).toBeInTheDocument()
    expect(screen.getByText('À planifier')).toBeInTheDocument()
    expect(screen.getByText('À relancer')).toBeInTheDocument()
    expect(screen.getByText('À clôturer')).toBeInTheDocument()
    // D21 — compte à part des tickets réglés sans visite.
    expect(await screen.findByText('Réglés à distance')).toBeInTheDocument()

    expect(screen.getByRole('link', { name: /Tickets SAV/ })).toHaveAttribute('href', '/sav')
    expect(screen.getByRole('link', { name: /Équipements/ })).toHaveAttribute('href', '/equipements')
    expect(screen.getByRole('link', { name: /Contrats maintenance/ })).toHaveAttribute('href', '/sav/contrats')
  })

  it('affiche un sous-titre neutre pendant le chargement', () => {
    savApi.getSavFileAction.mockReturnValue(new Promise(() => {})) // jamais résolu
    rendre()
    expect(screen.getByText('Tickets SAV, équipements et contrats de maintenance')).toBeInTheDocument()
  })

  it.each([['responsable', true], ['admin', true], ['normal', false]])(
    'XS-S10 — palier %s : les chiffres ne sont des liens que si la page visée est ouverte',
    async (role, ouvert) => {
      savApi.getSavFileAction.mockResolvedValue({ data: { buckets: { a_repondre: { count: 7 } } } })
      rendre(role)
      expect(await screen.findByText(/7 tickets ouverts à traiter/)).toBeInTheDocument()
      expect(screen.getByText('À répondre')).toBeInTheDocument()
      const vers = screen.queryAllByRole('link')
        .filter((a) => a.getAttribute('href') === '/sav/action-requise')
      expect(vers).toHaveLength(ouvert ? 4 : 0)
    },
  )
})
