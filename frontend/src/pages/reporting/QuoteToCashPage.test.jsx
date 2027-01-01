import { describe, it, expect, vi } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'

/* WIR84 — l'écran Quote-to-Cash est le CONSOMMATEUR des trois agrégateurs de
   `apps/ventes` restés sans appelant (`/ventes/dashboard/` FG45,
   `/ventes/insights/cash-flow/` FG47, `/ventes/etats/analyse-facturation/`
   ZFAC10). Ce test verrouille les trois appels + le rendu de chaque source :
   si un endpoint redevenait orphelin (appel retiré), il devient rouge. */

vi.mock('../../api/ventesApi', () => ({
  default: {
    getDashboardQuoteToCash: vi.fn(() => Promise.resolve({
      data: {
        devis: {
          total: 10, envoyes: 8, acceptes: 4, refuses: 2, expires: 1,
          taux_acceptation_pct: 50.0, envoyes_periode: 8, acceptes_periode: 4,
          valeur_pipeline: '120000.00',
        },
        factures: {
          total: 6, emises: 3, payees: 2, en_retard: 1, annulees: 0,
          montant_facture: '90000.00', montant_encaisse: '55000.00',
        },
        conversion: {
          devis_envoye_vers_accepte_pct: 50.0,
          devis_accepte_vers_facture_pct: 75.0,
          devis_envoye_vers_facture_pct: 37.5,
        },
        dso_jours: 21.5,
        cycle_moyen_jours: 42.0,
        par_commercial: [
          { commercial: 'Sami Bennani', devis_actifs: 3, valeur_pipeline: '60000.00' },
        ],
      },
    })),
    getCashFlowForecast: vi.fn(() => Promise.resolve({
      data: {
        buckets: {
          en_retard: { montant: '12000.00', count: 2 },
          cette_semaine: { montant: '5000.00', count: 1 },
          semaine_suivante: { montant: '0.00', count: 0 },
          ce_mois: { montant: '0.00', count: 0 },
          mois_suivant: { montant: '0.00', count: 0 },
          au_dela: { montant: '0.00', count: 0 },
          sans_echeance: { montant: '0.00', count: 0 },
        },
        total_en_cours: '17000.00',
        rows: [],
      },
    })),
    getAnalyseFacturation: vi.fn(() => Promise.resolve({
      data: [
        {
          mois: '2026-07', client_id: 42, client_nom: 'ACME SARL',
          statut: 'emise', nb_factures: 2,
          total_ht: '10000.00', total_tva: '2000.00', total_ttc: '12000.00',
        },
      ],
    })),
  },
}))

import ventesApi from '../../api/ventesApi'
import QuoteToCashPage from './QuoteToCashPage'

describe('QuoteToCashPage (WIR84 — consommateur des agrégateurs ventes)', () => {
  it('appelle les trois endpoints ventes et rend chaque source', async () => {
    render(<MemoryRouter><QuoteToCashPage /></MemoryRouter>)

    await waitFor(() => {
      expect(ventesApi.getDashboardQuoteToCash).toHaveBeenCalled()
    })
    expect(ventesApi.getCashFlowForecast).toHaveBeenCalled()
    expect(ventesApi.getAnalyseFacturation).toHaveBeenCalled()

    // FG45 — KPI + pipeline par commercial.
    expect(await screen.findByText('Sami Bennani')).toBeInTheDocument()
    expect(screen.getByText('50 %')).toBeInTheDocument()
    // AANA57 — le hint lit les deux effectifs SERVIS du taux (acceptes_periode / envoyes_periode).
    expect(screen.getByText('4 / 8 devis envoyés')).toBeInTheDocument()
    expect(screen.getByText('21,5 j')).toBeInTheDocument()

    // FG47 — buckets d'encaissement.
    expect(screen.getByText('En retard')).toBeInTheDocument()
    expect(screen.getByText('Total en cours')).toBeInTheDocument()

    // ZFAC10 — analyse de facturation.
    expect(screen.getByText('ACME SARL')).toBeInTheDocument()
    expect(screen.getByText('2026-07')).toBeInTheDocument()
  })

  const monter = (adresse) => render(
    <MemoryRouter initialEntries={[adresse]}><QuoteToCashPage /></MemoryRouter>)

  it('garde 365 jours quand seule la fin est choisie', async () => {
    monter('/?to=2024-06-30')
    await waitFor(() => expect(ventesApi.getDashboardQuoteToCash).toHaveBeenCalledWith(
      { start: '2023-07-01', end: '2024-06-30' }))
  })

  it('une fin saisie depuis la vue par défaut ne garde pas le début par défaut', async () => {
    monter('/')
    fireEvent.change(await screen.findByLabelText('Au'), { target: { value: '2024-06-30' } })
    await waitFor(() => expect(ventesApi.getDashboardQuoteToCash).toHaveBeenLastCalledWith(
      { start: '2023-07-01', end: '2024-06-30' }))
  })

  it('envoie start/end aux deux routes qui les lisent, et écrit la base des montants', async () => {
    monter('/?from=2026-01-01&to=2026-03-31')
    const bornes = { start: '2026-01-01', end: '2026-03-31' }
    await waitFor(() => expect(ventesApi.getDashboardQuoteToCash).toHaveBeenLastCalledWith(bornes))
    expect(ventesApi.getAnalyseFacturation).toHaveBeenLastCalledWith(bornes)
    expect(ventesApi.getCashFlowForecast).toHaveBeenLastCalledWith()
    expect((await screen.findAllByText(/brut, TTC/)).length).toBe(2)
    expect(screen.getByText(/à ce jour : ne suit pas la période/)).toBeInTheDocument()
  })

  it('une source en échec propose Réessayer sans masquer les autres', async () => {
    ventesApi.getCashFlowForecast.mockRejectedValueOnce(new Error('500'))
    monter('/')
    const bouton = await screen.findByRole('button', { name: 'Réessayer' })
    expect(await screen.findByText('Sami Bennani')).toBeInTheDocument()
    const avant = ventesApi.getCashFlowForecast.mock.calls.length
    fireEvent.click(bouton)
    await waitFor(() => expect(ventesApi.getCashFlowForecast.mock.calls.length).toBe(avant + 1))
  })
})

/* AANA57 — le tunnel de conversion de /reporting n'affiche aucun pourcentage
   calculé à l'écran (effectifs seuls, largeur bornée) : {10 devis, 3 acceptés,
   15 factures} ne rend ni « 150 % » ni taux recalculé ; le seul pourcentage est
   `conversion.taux_acceptation_pct` SERVI. Données CHARGÉES du contrat partagé. */

const fetchDashboardMock = vi.fn(() => ({ type: 'reporting/noop' }))
vi.mock('../../features/reporting/store/reportingSlice', () => ({
  fetchDashboard: (...a) => fetchDashboardMock(...a),
  default: (s = null) => s,
}))
vi.mock('../../api/reportingApi', () => ({
  default: {
    kpiFederes: vi.fn(() => Promise.resolve({ data: { tuiles: [] } })),
    getPipeline: vi.fn(() => new Promise(() => {})),
  },
}))
vi.mock('../../features/reporting/KpiP2pCard', () => ({ default: () => null }))
vi.mock('../../api/axios', () => ({ default: { get: vi.fn(() => Promise.resolve({ data: {} })) } }))

import { Component as Reporting } from '../Reporting'

const contrat = JSON.parse(readFileSync(join(
  import.meta.dirname, '..', '..', '..', '..', 'backend', 'django_core', 'apps', 'reporting',
  'contract_samples', 'dashboard.json'), 'utf8')).exemple

describe('Reporting — tunnel de conversion', () => {
  it('tunnel sans pourcentage recalculé', () => {
    const data = {
      ...contrat,
      conversion: { ...contrat.conversion, nb_devis: 10, nb_acceptes: 3, nb_factures: 15 },
    }
    const store = configureStore({
      // ADRG73 — la page lit `state.auth` (bouton Exporter sous `reporting_export`).
      reducer: { reporting: () => ({ data, loading: false, error: null }), auth: (s = { role: 'admin' }) => s },
    })
    render(
      <Provider store={store}><MemoryRouter><Reporting /></MemoryRouter></Provider>,
    )
    const carte = screen.getByText('Tunnel de conversion').parentElement.parentElement
    const texte = carte.textContent
    expect(texte).not.toContain('150')
    // aucune barre n'affiche « (NN %) » : le seul pourcentage est le taux servi.
    const pourcentages = texte.match(/\d+(?:[.,]\d+)?\s*%/g) || []
    expect(pourcentages).toHaveLength(1)
    expect(texte).toMatch(/Devis acceptés \/ envoyés/)
    expect(texte).toMatch(/60\s*%/)
    // largeur bornée à 100 % même avec plus de factures que de devis.
    carte.querySelectorAll('[role="progressbar"]').forEach((el) => {
      expect(Number(el.getAttribute('aria-valuenow'))).toBeLessThanOrEqual(100)
    })
  })
})

describe('Reporting — tableau selon la lecture des ventes (ADRG145)', () => {
  const rendre = (auth) => {
    fetchDashboardMock.mockClear()
    const store = configureStore({
      reducer: { reporting: () => ({ data: contrat, loading: false, error: null }), auth: (s = auth) => s },
    })
    render(<Provider store={store}><MemoryRouter><Reporting /></MemoryRouter></Provider>)
  }

  it("Admin RH : aucun appel du tableau, message, pas d'Exporter Excel", () => {
    rendre({ role: 'responsable', role_nom: 'Admin RH', permissions: ['reporting_voir', 'rh_gerer'] })
    expect(fetchDashboardMock).not.toHaveBeenCalled()
    expect(screen.getByText(/Tableau réservé aux rôles des ventes/)).toBeInTheDocument()
    expect(screen.queryByText(/Exporter Excel/)).not.toBeInTheDocument()
  })

  it('Directeur : tableau chargé et bouton Exporter Excel', () => {
    rendre({ role: 'responsable', role_nom: 'Directeur', permissions: ['reporting_voir', 'reporting_export', 'ventes_voir'] })
    expect(fetchDashboardMock).toHaveBeenCalled()
    expect(screen.getByText(/Exporter Excel/)).toBeInTheDocument()
  })
})
