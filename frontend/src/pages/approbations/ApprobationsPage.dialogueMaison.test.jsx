import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'
import { ConfirmProvider } from '../../providers/ConfirmProvider'

/* APAR41 — refus unitaire et demande de complément passent par le dialogue
   de motif MAISON (plus de window.prompt) : motif réel transmis (jamais
   « Refusé » codé), confirmation inerte tant que le motif est vide, Annuler
   n'envoie aucune requête. Oracle = dialogue rendu + appels réseau. */

beforeAll(polyfillResizeObserver)

vi.mock('../../api/reportingApi', () => ({
  default: {
    approbationsEnAttente: vi.fn(() => Promise.resolve({
      data: {
        items: [{
          source: 'automation', id: 1, libelle: 'Règle X', demandeur: 'sami',
          priorite: null, anciennete_jours: 2, en_retard: false,
        }],
        total: 1,
      },
    })),
    deciderApprobation: vi.fn(() => Promise.resolve({ data: { detail: 'ok' } })),
    deciderApprobationsEnMasse: vi.fn(() => Promise.resolve({ data: { resultats: [] } })),
  },
}))

vi.mock('../../api/automationApi', () => ({
  default: {
    getDelegations: vi.fn(() => Promise.resolve({ data: { results: [] } })),
  },
}))

// Un vrai client (ses intercepteurs servent à l'envoi différé), sa lecture simulée.
vi.mock('../../api/axios', async () => {
  const { default: axios } = await vi.importActual('axios')
  return {
    default: Object.assign(axios.create(), {
      get: vi.fn(() => Promise.resolve({ data: { results: [] } })),
    }),
  }
})

import reportingApi from '../../api/reportingApi'
import ApprobationsPage from './ApprobationsPage'
import { polyfillResizeObserver } from '../../test/selectNatif'

function renderPage() {
  const store = configureStore({
    reducer: { auth: (s = { user: { id: 1 }, role: 'admin', permissions: [] }) => s },
  })
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <ThemeProvider>
          <ConfirmProvider><ApprobationsPage /></ConfirmProvider>
        </ThemeProvider>
      </MemoryRouter>
    </Provider>,
  )
}

describe('APAR41 — refus unitaire (file)', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks() })

  it('ouvre le dialogue de motif ; motif réel transmis', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click((await screen.findAllByTestId('approbation-reject-automation-1'))[0])
    const dialogue = await screen.findByRole('dialog')
    const confirmer = within(dialogue).getByRole('button', { name: 'Confirmer le refus' })
    expect(confirmer).toBeDisabled()
    await user.type(within(dialogue).getByLabelText('Motif du refus'), 'Hors budget')
    await user.click(confirmer)
    await waitFor(() => expect(reportingApi.deciderApprobation).toHaveBeenCalledWith(
      'automation', 1, 'refuser', 'Hors budget'))
  })

  it('Annuler n’envoie aucune requête', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click((await screen.findAllByTestId('approbation-reject-automation-1'))[0])
    const dialogue = await screen.findByRole('dialog')
    await user.click(within(dialogue).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(reportingApi.deciderApprobation).not.toHaveBeenCalled()
  })
})

describe('APAR41 — demande libre, décidée dans la file', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks() })

  it('refus : motif réel, jamais « Refusé »', async () => {
    const user = userEvent.setup()
    reportingApi.approbationsEnAttente.mockResolvedValueOnce({ data: { total: 1, items: [
      { source: 'demande_libre', id: 9, libelle: 'Achat', demandeur: 'sami' }] } })
    renderPage()
    await user.click(await screen.findByTestId('approbation-reject-demande_libre-9'))
    const dialogue = await screen.findByRole('dialog')
    await user.type(within(dialogue).getByLabelText('Motif du refus'), 'Doublon')
    await user.click(within(dialogue).getByRole('button', { name: 'Confirmer le refus' }))
    await waitFor(() => expect(reportingApi.deciderApprobation).toHaveBeenCalledWith(
      'demande_libre', 9, 'refuser', 'Doublon'))
  })
})
