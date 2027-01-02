import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../../design/ThemeProvider.jsx'
import contrat from '../../../../../backend/django_core/apps/portail/contract_samples/activite_clients.json'

vi.mock('../../../api/portailApi', () => ({ default: { admin: { activiteClients: { liste: vi.fn() } } } }))
import portailApi from '../../../api/portailApi'
import ActiviteClientsAdmin from './ActiviteClientsAdmin'

const { liste } = portailApi.admin.activiteClients
const ouvrir = () => render(<MemoryRouter><ThemeProvider><ActiviteClientsAdmin /></ThemeProvider></MemoryRouter>)
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('ACT-1 — ce que les clients ont fait', () => {
  it('dit qui a fait quoi, mène à l’objet, et se trie par vue comptée', async () => {
    const panne = { ...contrat.exemple, geste: 'panne_signalee', client_nom: 'Omar Tazi', objet: 'Ticket SAV-1', lien: '/sav?id=1' }
    liste.mockResolvedValue({ data: [contrat.exemple, panne] })
    ouvrir()
    expect((await screen.findAllByText('A annoncé un virement')).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('link', { name: contrat.exemple.objet })[0]).toHaveAttribute('href', contrat.exemple.lien)
    fireEvent.click(screen.getByRole('button', { name: 'Problèmes · 1' }))
    expect(screen.queryAllByText('Omar Tazi').length).toBeGreaterThan(0)
    expect(screen.queryByText(contrat.exemple.client_nom)).toBeNull()
  })

  it('une panne de lecture se réessaie ; sans activité, l’écran le dit', async () => {
    liste.mockRejectedValueOnce(new Error('réseau')).mockResolvedValue({ data: [] })
    ouvrir()
    fireEvent.click(await screen.findByRole('button', { name: /Réessayer/ }))
    expect(await screen.findByText('Aucune activité')).toBeInTheDocument()
  })
})

describe('F4 — la recherche', () => {
  it('trouve par le nom du client et par le geste lu à l’écran', async () => {
    liste.mockResolvedValue({ data: [contrat.exemple, { ...contrat.exemple, geste: 'panne_signalee', client_nom: 'Omar Tazi', objet: 'Ticket SAV-1' }] })
    ouvrir()
    await screen.findAllByText('Omar Tazi')
    fireEvent.change(screen.getAllByPlaceholderText('Rechercher…')[0], { target: { value: 'Omar Tazi' } })
    await waitFor(() => expect(screen.queryByText(contrat.exemple.client_nom)).toBeNull())
    expect(screen.getAllByText('Omar Tazi').length).toBeGreaterThan(0)
    fireEvent.change(screen.getAllByPlaceholderText('Rechercher…')[0], { target: { value: 'virement' } })
    await waitFor(() => expect(screen.queryByText('Omar Tazi')).toBeNull())
    expect(screen.getAllByText(contrat.exemple.client_nom).length).toBeGreaterThan(0)
  })
})
