import { describe, it, expect, vi } from 'vitest'
import { render, screen, within, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { Component as Reporting } from '../Reporting'
import reportingApi from '../../api/reportingApi'

vi.mock('../../api/reportingApi', () => ({
  default: { kpiFederes: vi.fn(), getPipeline: vi.fn() },
}))
vi.mock('../../features/reporting/KpiP2pCard', () => ({ default: () => null }))

const ligne = { count: 2, valeur: '1200' }
reportingApi.kpiFederes.mockResolvedValue({ data: { tuiles: [] } })
reportingApi.getPipeline.mockResolvedValue({
  data: {
    prevision_ponderee: '1000',
    gagnes: { ...ligne, sans_devis_signe: 1 },
    par_etape: [{ stage: 'a', label: 'A', ...ligne }],
    devis_par_statut: [{ statut: 'envoye', label: 'Envoyé', ...ligne }],
    perdus_par_motif: [{ motif: 'Prix', ...ligne }],
  },
})

const monter = () => {
  const data = {
    kpis: {
      ca_paye: 5000, ca_paye_du: '2027-01-01', ca_paye_au: '2027-01-01',
      ca_attente: 700, ca_attente_echu: 250, nb_clients: 3, valeur_stock: 900,
    },
    ca_mensuel: [{ mois: 'Jan 2026', ca: 5000 }],
    top_produits: [{ nom: 'Panneau', qte: 12 }],
    statuts_factures: [{ name: 'Payée', value: 4, color: '#22c55e' }],
    creances: [{ client: 'X', nb_factures: 1, montant_total: 840, jours_retard_max: 0 }],
  }
  const store = configureStore({
    reducer: {
      auth: (s = { user: { id: 1 }, role_nom: 'Commercial', permissions: ['ventes_voir', 'ventes_creer', 'reporting_voir'] }) => s,
      reporting: (s = { data, loading: false, error: null }) => s,
      parametres: (s = { profile: null }) => s,
    },
  })
  return render(<Provider store={store}><MemoryRouter><Reporting /></MemoryRouter></Provider>)
}

describe('Reporting — unités, bases et en-têtes', () => {
  it('écrit MAD, jamais DH, et titre les colonnes', async () => {
    const { container } = monter()
    const pertes = await screen.findByRole('table', { name: 'Pertes par motif' })
    expect(screen.getByText(/dont 1 sans devis signé, comptés sans valeur/)).toBeInTheDocument()
    for (const nom of ['Motif', 'Leads', 'Valeur TTC']) {
      expect(within(pertes).getByRole('columnheader', { name: nom })).toBeInTheDocument()
    }
    expect(screen.getByRole('columnheader', { name: 'Étape' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Statut' })).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/\bDH\b/)
    expect(container.textContent).toMatch(/MAD/)
  })

  it('« Encaissé » dit TTC et sa période, et mène aux paiements', () => {
    monter()
    expect(screen.getByText('TTC, le 1er janvier')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voir les paiements' }))
      .toHaveAttribute('href', '/ventes/paiements')
    expect(screen.getByRole('link', { name: 'Voir la balance âgée' }))
      .toHaveAttribute('href', '/reporting/balance-agee')
  })
})

describe('Reporting — créances (D12)', () => {
  it('une ligne : total dû et en retard, vers la balance âgée, sans liste de clients', () => {
    monter()
    const lien = screen.getByRole('link', { name: 'Détail par client' })
    expect(lien).toHaveAttribute('href', '/reporting/balance-agee')
    expect(lien.closest('p').textContent).toMatch(/700.*à recevoir, dont.*250.*en retard/)
    expect(screen.queryByRole('table', { name: 'Créances clients' })).not.toBeInTheDocument()
  })
})

describe('Reporting — tout graphique se lit en tableau', () => {
  it.each([
    ['Encaissé par mois', 'Jan 2026'],
    ['Top 5 produits vendus', 'Panneau'],
    ['Répartition des factures', 'Payée'],
  ])('%s', (titre, cellule) => {
    monter()
    fireEvent.click(screen.getByRole('button', { name: `${titre} : voir en tableau` }))
    expect(within(screen.getByRole('table', { name: titre })).getByRole('cell', { name: cellule }))
      .toBeInTheDocument()
  })
})
