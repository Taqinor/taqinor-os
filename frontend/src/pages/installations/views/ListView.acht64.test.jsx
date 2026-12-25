import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { configureStore } from '@reduxjs/toolkit'
import { ThemeProvider } from '../../../design/ThemeProvider.jsx'
import installationsReducer from '../../../features/installations/store/installationsSlice'

/* ACHT64 — l'action groupée « Changer le statut » distingue modifiés / refusés
   (avec la raison du serveur) / inchangés, avec UNE seule relecture en fin de
   lot. Composant réel (InstallationsPage + ListView) devant un faux serveur qui
   renvoie le 400 réel `{statut: [raison]}` des chantiers sans acompte. */

beforeAll(polyfillResizeObserver)

vi.mock('../../../ui', async (importActual) => (
  (await import('../../../test/selectNatif')).avecSelectNatif(await importActual())
))

const RAISON = 'Planification refusée : l’acompte n’a pas été reçu.'
const serveur = vi.hoisted(() => ({ lectures: 0, patchs: [], peut: {}, sansReference: [] }))

vi.mock('../../../api/installationsApi', () => ({
  default: {
    getInstallations: () => {
      serveur.lectures += 1
      return Promise.resolve({ data: { count: 4, results: [
        { id: 1, reference: 'CH-A1', client_nom: 'A', statut: 'materiel_commande' },
        { id: 2, reference: 'CH-A2', client_nom: 'B', statut: 'materiel_commande' },
        { id: 3, reference: 'CH-A3', client_nom: 'C', statut: 'materiel_commande' },
        { id: 4, reference: 'CH-A4', client_nom: 'D', statut: 'planifie' },
      ].map((c) => (serveur.sansReference.includes(c.id) ? { ...c, reference: null } : c)).map((c) => (c.id in serveur.peut ? { ...c, peut_modifier: serveur.peut[c.id] } : c)) } })
    },
    updateInstallation: (id, data) => {
      serveur.patchs.push({ id, data })
      return Promise.reject({ response: { data: { statut: [RAISON] } } })
    },
  },
}))
vi.mock('../../../api/crmApi', () => ({
  default: { getAssignableUsers: () => Promise.resolve({ data: [] }) },
}))

import InstallationsPage from '../InstallationsPage'
import { polyfillResizeObserver } from '../../../test/selectNatif'

const rendre = (auth = { user: { id: 1 }, role: 'responsable' }) => render(
  <Provider store={configureStore({
    reducer: {
      installations: installationsReducer,
      auth: (s = auth) => s,
      stock: (s = { produits: [] }) => s,
    },
  })}>
    <MemoryRouter initialEntries={['/chantiers']}>
      <ThemeProvider><InstallationsPage /></ThemeProvider>
    </MemoryRouter>
  </Provider>,
)

afterEach(() => {
  cleanup()
  serveur.lectures = 0
  serveur.patchs = []
  serveur.peut = {}
  serveur.sansReference = []
  try { localStorage.clear() } catch { /* indisponible */ }
})

describe('ListView — action groupée ACHT64', () => {
  it('un lot entièrement refusé le dit, avec la raison, et relit la liste une fois', async () => {
    const user = userEvent.setup()
    rendre()
    await waitFor(() => expect(screen.getAllByText('CH-A1').length).toBeGreaterThan(0))
    await user.click(screen.getAllByLabelText('Tout sélectionner sur cette page')[0])
    await user.click(await screen.findByRole('button', { name: /Changer le statut/ }))

    await user.selectOptions(await screen.findByLabelText('Nouveau statut'), 'planifie')
    expect(await screen.findByText(/3 seront modifiés, 1 déjà à ce statut/)).toBeInTheDocument()

    const lecturesAvant = serveur.lectures
    await user.click(screen.getByRole('button', { name: 'Appliquer' }))

    const bilan = await screen.findByTestId('bulk-result')
    expect(bilan).toHaveTextContent('0 mis à jour, 3 refusés')
    expect(bilan).toHaveTextContent(RAISON)
    expect(bilan).not.toHaveTextContent(/3 chantier\(s\) mis à jour/)
    expect(serveur.patchs).toHaveLength(3)
    await waitFor(() => expect(serveur.lectures - lecturesAvant).toBe(1))
  })

  it('chantiers refusés sans référence : nommés par leur client, jamais par un numéro interne', async () => {
    const user = userEvent.setup()
    serveur.sansReference = [2, 3]
    rendre()
    await waitFor(() => expect(screen.getAllByText('CH-A1').length).toBeGreaterThan(0))
    await user.click(screen.getAllByLabelText('Tout sélectionner sur cette page')[0])
    await user.click(await screen.findByRole('button', { name: /Changer le statut/ }))
    await user.selectOptions(await screen.findByLabelText('Nouveau statut'), 'planifie')
    await user.click(screen.getByRole('button', { name: 'Appliquer' }))
    const lignes = [...(await screen.findByTestId('bulk-result')).querySelectorAll('li')].map((l) => l.textContent)
    expect(lignes).toEqual(['CH-A1', 'Chantier sans référence · B', 'Chantier sans référence · C'].map((nom) => `${nom} : ${RAISON}`))
  })

  it('n’écrit que sur les chantiers permis : `peut_modifier` faux est laissé de côté', async () => {
    const user = userEvent.setup()
    serveur.peut = { 1: false, 2: true }
    rendre()
    await waitFor(() => expect(screen.getAllByText('CH-A1').length).toBeGreaterThan(0))
    await user.click(screen.getAllByLabelText('Tout sélectionner sur cette page')[0])
    await user.click(await screen.findByRole('button', { name: /Changer le statut/ }))
    await user.selectOptions(await screen.findByLabelText('Nouveau statut'), 'planifie')
    expect(await screen.findByText(/2 seront modifiés, 1 déjà à ce statut/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Appliquer' }))
    await screen.findByTestId('bulk-result')
    expect(serveur.patchs.map((p) => p.id)).toEqual([2, 3])
  })

  it('aucun chantier permis : ni « Changer le statut » ni « Réassigner »', async () => {
    const user = userEvent.setup()
    serveur.peut = { 1: false, 2: false, 3: false, 4: false }
    rendre()
    await waitFor(() => expect(screen.getAllByText('CH-A1').length).toBeGreaterThan(0))
    await user.click(screen.getAllByLabelText('Tout sélectionner sur cette page')[0])
    expect((await screen.findAllByRole('button', { name: /Copier/ })).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /Changer le statut|Réassigner/ })).toBeNull()
  })

  // ADRG149 — le « Exporter » du tableau suit la case `installation_export`.
  it('sans installation_export : pas de bouton Exporter du tableau', async () => {
    rendre({ user: { id: 1 }, role: 'responsable', role_nom: 'Commercial responsable',
      permissions: ['ventes_voir', 'ventes_creer', 'crm_voir', 'crm_modifier'] })
    await waitFor(() => expect(screen.getAllByText('CH-A1').length).toBeGreaterThan(0))
    expect(screen.queryByRole('button', { name: /Exporter/ })).not.toBeInTheDocument()
  })

  it('avec installation_export : le bouton Exporter du tableau est présent', async () => {
    rendre({ user: { id: 1 }, role: 'responsable', role_nom: 'Directeur',
      permissions: ['ventes_voir', 'installation_export', 'installation_gerer'] })
    await waitFor(() => expect(screen.getAllByText('CH-A1').length).toBeGreaterThan(0))
    expect(screen.getAllByRole('button', { name: /Exporter/ }).length).toBeGreaterThan(0)
  })
})
