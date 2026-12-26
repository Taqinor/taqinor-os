import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { configureStore } from '@reduxjs/toolkit'
import { exempleContrat } from '../../test/fixtures/contractSamples'
import { Component as Reporting } from '../Reporting.jsx'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(() => Promise.resolve({ data: {} })) } }))

/* Le serveur sert `kpis.valeur_stock: null` à un compte sans le droit aux montants du stock
   de la société : la tuile est absente, jamais « — » ni « 0 DH ». */
const monter = (valeurStock) => {
  const contrat = exempleContrat('reporting', 'dashboard')
  const data = { ...contrat, kpis: { ...contrat.kpis, valeur_stock: valeurStock } }
  const store = configureStore({
    reducer: {
      auth: (s = { user: { id: 1 }, role: 'normal', role_nom: 'Commercial', permissions: ['ventes_voir', 'ventes_creer', 'reporting_voir'] }) => s,
      reporting: (s = { data, loading: false, error: null }) => s,
      parametres: (s = { profile: null }) => s,
    },
  })
  return render(<Provider store={store}><MemoryRouter><Reporting /></MemoryRouter></Provider>)
}

describe('Reporting — valeur du stock selon le droit', () => {
  it('servie : la tuile s\'affiche', () => {
    monter(310000)
    expect(screen.getByText('Valeur du stock')).toBeInTheDocument()
  })
  it('retirée par le serveur (null) : aucune tuile, les autres restent', () => {
    monter(null)
    expect(screen.queryByText('Valeur du stock')).toBeNull()
    expect(screen.getByText('Clients actifs')).toBeInTheDocument()
  })
})
