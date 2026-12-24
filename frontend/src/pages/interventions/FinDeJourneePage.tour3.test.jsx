// Nouveau fichier car : la page « Fin de journée » ouverte par son adresse n'avait aucun test.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const h = vi.hoisted(() => ({ api: { getMaTournee: vi.fn(), getMonConsentementGps: vi.fn() }, terminee: null }))
vi.mock('../../api/installationsApi', () => ({ default: h.api }))
vi.mock('../../features/installations/terrain/FinDeJournee', () => ({
  default: ({ stop, onTerminee }) => { h.terminee = onTerminee; return <p>Fin de journée de {stop.client_nom}</p> },
}))

import { FinDeJourneePage } from './MaJourneePage'
import { readCache } from '../../features/offlinesync/readCache'

const panne = () => Promise.reject(new Error('Network Error'))
const ouvrir = () => render(
  <MemoryRouter initialEntries={['/ma-journee/fin-de-journee/4']}>
    <Routes><Route path="/ma-journee/fin-de-journee/:id" element={<FinDeJourneePage />} /></Routes>
  </MemoryRouter>)

beforeEach(async () => {
  vi.clearAllMocks()
  await readCache.vider()
  h.api.getMonConsentementGps.mockResolvedValue({ data: null })
  h.api.getMaTournee.mockResolvedValue({ data: { stops: [{ id: 4, client_nom: 'Usine Atlas', statut: 'sur_site' }] } })
})

describe('Fin de journée ouverte par son adresse (tour 3)', () => {
  it('terminer sans réseau ne vide pas l’écran, et la rouvrir sans réseau la montre', async () => {
    const { unmount } = ouvrir()
    await screen.findByText('Fin de journée de Usine Atlas')
    h.api.getMaTournee.mockImplementation(panne)
    await act(() => h.terminee(null))
    expect(screen.getByText('Fin de journée de Usine Atlas')).toBeInTheDocument()
    unmount()
    ouvrir()
    expect(await screen.findByText('Fin de journée de Usine Atlas')).toBeInTheDocument()
  })

  it('jamais lue et sans réseau : la panne est dite, pas « pas dans votre journée »', async () => {
    h.api.getMaTournee.mockImplementationOnce(panne)
    ouvrir()
    expect(await screen.findByText(/Journée non chargée/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.getByText('Fin de journée de Usine Atlas')).toBeInTheDocument())
  })
})
