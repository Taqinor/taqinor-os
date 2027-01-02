import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'

// D12 — « Mes rapports » : une adresse, deux onglets.
vi.mock('../../utils/fetchAllPages', () => ({ default: vi.fn() }))
vi.mock('./RapportBuilderPage', () => ({ default: () => <p>générateur croisé</p> }))

import fetchAllPages from '../../utils/fetchAllPages'
import MesRapportsPage from './MesRapportsPage'

const monter = (adresse, permissions = ['reporting_voir']) => {
  const store = configureStore({ reducer: { auth: (s = { role: 'responsable', permissions }) => s } })
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[adresse]}><MesRapportsPage /></MemoryRouter>
    </Provider>,
  )
}
const nouveau = async () => userEvent.click(await screen.findByRole('button', { name: /Nouveau rapport/ }))
const ENREGISTRES = '/reporting/rapport-builder?onglet=enregistres'

describe('MesRapportsPage (D12)', () => {
  beforeEach(() => { fetchAllPages.mockReset(); fetchAllPages.mockResolvedValue([]) })
  afterEach(cleanup)

  it('ouvre les rapports croisés par défaut et passe aux enregistrés', async () => {
    monter('/reporting/rapport-builder')
    expect(screen.getByText('générateur croisé')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Rapports enregistrés' }))
    expect(await screen.findByText('Aucun rapport sauvegardé')).toBeInTheDocument()
  })

  it('type et cadence en français', async () => {
    fetchAllPages.mockResolvedValue([{ id: 1, name: 'Synthèse', target_kind: 'dashboard', schedule: 'monthly' }])
    monter(ENREGISTRES)
    expect(await screen.findByText(/Envoi : Mensuel/)).toBeInTheDocument()
    expect(screen.getByText(/Tableau de bord/)).toBeInTheDocument()
  })

  it('R1 — Modifier et Supprimer seulement à qui le serveur les accorde', async () => {
    const r = { target_kind: 'sales', schedule: 'none' }
    fetchAllPages.mockResolvedValue([
      { ...r, id: 1, name: 'Le mien', peut_modifier: true },
      { ...r, id: 2, name: 'Celui du directeur', peut_modifier: false },
    ])
    monter(ENREGISTRES)
    expect(await screen.findByText('Celui du directeur')).toBeInTheDocument()
    expect(screen.getAllByTitle('Épingler')).toHaveLength(2)
    expect(screen.getAllByRole('button', { name: 'Modifier' })).toHaveLength(1)
    expect(screen.getAllByTitle('Supprimer')).toHaveLength(1)
  })

  it('erreur et Réessayer, jamais une liste vide', async () => {
    fetchAllPages.mockRejectedValueOnce(new Error('500'))
    monter(ENREGISTRES)
    const reessayer = await screen.findByRole('button', { name: 'Réessayer' })
    expect(screen.queryByText('Aucun rapport sauvegardé')).toBeNull()
    await userEvent.click(reessayer)
    expect(await screen.findByText('Aucun rapport sauvegardé')).toBeInTheDocument()
  })

  it('D16 — aucun réglage d’envoi ici, un lien vers « Envois programmés »', async () => {
    monter(ENREGISTRES)
    await nouveau()
    expect(screen.queryByText('Envoi automatique')).toBeNull()
    expect(screen.getByRole('link', { name: 'Envois programmés' })).toHaveAttribute('href', '/reporting/envois-programmes')
  })

  it('ADRG158 — option Stock grisée sans stock_export', async () => {
    monter(ENREGISTRES)
    await nouveau()
    expect(screen.getByRole('option', { name: "Stock (droit d'export du stock requis)" })).toBeDisabled()
  })

  it('ADRG158 — option Stock présente avec stock_export', async () => {
    monter(ENREGISTRES, ['reporting_voir', 'stock_export'])
    await nouveau()
    expect(screen.getByRole('option', { name: 'Stock' })).toBeEnabled()
  })
})
