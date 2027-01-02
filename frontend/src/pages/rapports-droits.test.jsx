import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, fireEvent, render, screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'

/* ADRG118 / ADRG119 — `/rapports` ne charge ni n'affiche une carte dont la
   route serveur refuse le compte (403 + console.error + « Rapport
   indisponible ») : coût de revient, commissions, rentabilité au palier admin
   (IsAdminRole) ; Service (chantiers + SAV) à la lecture des chantiers. */

const { apiGet, reporting } = vi.hoisted(() => {
  const refus = () => Promise.reject(new Error('hors test'))
  const fns = {}
  return {
    apiGet: vi.fn(refus),
    reporting: new Proxy(fns, { get: (t, k) => (t[k] ??= vi.fn(refus)) }),
  }
})

vi.mock('../api/axios', () => ({ default: { get: apiGet } }))
vi.mock('../api/reportingApi', () => ({ default: reporting }))
vi.mock('../api/crmApi', () => ({
  default: { getAttributionLeads: vi.fn(() => Promise.reject(new Error('hors test'))) },
}))
vi.mock('../utils/fetchAllPages', () => ({ default: vi.fn(() => Promise.resolve([])) }))

import crmApi from '../api/crmApi'
import fetchAllPages from '../utils/fetchAllPages'
import { Component as Rapports } from './Rapports'

afterEach(() => { cleanup(); vi.clearAllMocks() })

function monter(auth) {
  const store = configureStore({
    reducer: { auth: (state = { permissions: [], role: null, ...auth }) => state },
  })
  return render(
    <Provider store={store}>
      <MemoryRouter><Rapports /></MemoryRouter>
    </Provider>,
  )
}

const CARTES_ADMIN = ['Coût de revient par chantier', 'Commissions commerciales', 'Rentabilité par segment']

async function exporter(bouton, choix = /À lire/) {
  const user = userEvent.setup()
  await user.click(bouton)
  await user.click(await screen.findByRole('menuitem', { name: choix }))
}

async function ouvrir(onglet) {
  await userEvent.setup().click(screen.getByRole('tab', { name: onglet }))
}

describe('Rapports — cartes selon le droit de leur route', () => {
  it('hors palier admin : ni coût de revient, ni commissions, ni rentabilité', async () => {
    for (const auth of [
      { role: 'responsable', permissions: ['ventes_voir', 'crm_voir'] },
      { role: 'responsable', role_nom: 'Admin Ventes', permissions: ['ventes_voir', 'ventes_creer'] },
    ]) {
      monter(auth)
      await waitFor(() => expect(reporting.analytics).toHaveBeenCalled())
      expect(reporting.jobCosting).not.toHaveBeenCalled()
      expect(reporting.commissions).not.toHaveBeenCalled()
      expect(reporting.profitability).not.toHaveBeenCalled()
      await ouvrir('Insights')
      await screen.findByText('Analytics (délais & kWc installés)')
      for (const titre of CARTES_ADMIN) expect(screen.queryByText(titre)).toBeNull()
      cleanup(); vi.clearAllMocks()
    }
  })

  it('palier admin : les trois cartes chargées et rendues', async () => {
    monter({ role: 'admin', permissions: [] })
    await waitFor(() => expect(reporting.jobCosting).toHaveBeenCalled())
    expect(reporting.commissions).toHaveBeenCalled()
    expect(reporting.profitability).toHaveBeenCalled()
    await ouvrir('Insights')
    for (const titre of CARTES_ADMIN) expect(await screen.findByText(titre)).toBeInTheDocument()
  })

  it('D5 : un coût non saisi s’écrit « coût manquant », les totaux sont ceux du serveur', async () => {
    reporting.jobCosting.mockResolvedValueOnce({ data: {
      total_invoiced_ht: '1000', total_cost_estimate: '600', total_margin: '400', nb_cout_manquant: 1,
      chantiers: [
        { ref: 'CH-1', client: 'A', invoiced_ht: '1000', cost_estimate: '600', margin: '400', margin_pct: 40, cout_manquant: false },
        { ref: 'CH-2', client: 'B', invoiced_ht: '5000', cost_estimate: null, margin: null, margin_pct: null, cout_manquant: true },
      ],
    } })
    monter({ role: 'admin', permissions: [] })
    await ouvrir('Insights')
    const ligne = (await screen.findByText('CH-2')).closest('tr')
    expect(within(ligne).getAllByText('coût manquant')).toHaveLength(3)
    const pied = screen.getByText('Total (1)').closest('tr')
    expect(within(pied).queryByText(/6\s?000/)).toBeNull()
    expect(screen.getByText('1 chantier au coût manquant, écarté des montants.')).toBeInTheDocument()
  })

  it('une réponse de l’ancienne période ne remplace jamais la nouvelle', async () => {
    const attente = {}
    apiGet.mockImplementation((url, { params } = {}) => new Promise((ok) => {
      if (url === '/reporting/reports/sales/') attente[params.from ?? 'tout'] = ok
    }))
    const ventes = (total) => ({ data: {
      funnel: [{ label: 'Nouveau', count: total }], devis_par_statut: [], par_responsable: [], perdus_par_motif: [],
    } })
    monter({ role: 'admin', permissions: [] })
    await waitFor(() => expect(attente.tout).toBeDefined())
    fireEvent.change(document.querySelectorAll('input[type="date"]')[0], { target: { value: '2026-06-01' } })
    await waitFor(() => expect(attente['2026-06-01']).toBeDefined())
    attente['2026-06-01'](ventes(7))
    expect((await screen.findAllByText('7')).length).toBeGreaterThan(0)
    await act(async () => { attente.tout(ventes(999)) })
    expect(screen.queryByText('999')).toBeNull()
    expect(screen.getAllByText('7').length).toBeGreaterThan(0)
    apiGet.mockImplementation(() => Promise.reject(new Error('hors test')))
  })

  const SERVICE = '/reporting/reports/service/'
  const demandes = () => apiGet.mock.calls.map(([url]) => url)

  it('sans lecture des chantiers : ni requête ni carte Service', async () => {
    monter({ role: 'normal', permissions: ['ventes_voir', 'crm_voir', 'stock_voir'] })
    await waitFor(() => expect(demandes()).toContain('/reporting/reports/sales/'))
    expect(demandes()).not.toContain(SERVICE)
    await ouvrir('Service')
    expect(screen.queryByText('Service (chantiers + SAV)')).toBeNull()
    expect(screen.queryByText('Rapport indisponible')).toBeNull()
  })

  const SANS_ACCES = /Votre rôle n’a pas accès à ce rapport/
  it('R12 : un onglet que le rôle ne lit pas le dit, jamais un onglet vide', async () => {
    servirStock()
    monter({ role: 'normal', role_nom: 'Technicien', permissions: ['stock_voir', 'installation_voir', 'sav_voir'] })
    expect(screen.getByText(SANS_ACCES)).toBeInTheDocument() // Ventes, l'onglet ouvert
    await ouvrir('Service')
    expect(screen.getByText(SANS_ACCES)).toBeInTheDocument()
    await ouvrir('Stock')
    await screen.findByText('Par catégorie')
    expect(screen.queryByText(SANS_ACCES)).toBeNull()
  })

  it('R12 : un commercial lit ses ventes, sans ce message', async () => {
    monter({ role: 'normal', role_nom: 'Commercial', permissions: ['ventes_voir', 'crm_voir', 'crm_creer'] })
    await waitFor(() => expect(demandes()).toContain('/reporting/reports/sales/'))
    expect(screen.queryByText(SANS_ACCES)).toBeNull()
  })

  it('R11 : taux et délais avec la virgule française', async () => {
    crmApi.getAttributionLeads.mockResolvedValueOnce({ data: {
      par_commercial: [{ commercial: 'salma', nb_leads: 12, nb_signes: 1, taux_conversion_pct: 8.5, ca_signe: 1000 }],
      par_source: [],
    } })
    reporting.analytics.mockResolvedValueOnce({ data: {
      avg_days_lead_to_signature: 5.5, avg_days_signature_to_commissioning: null, kwc_by_month: [],
    } })
    monter({ role: 'responsable', permissions: ['ventes_voir', 'crm_voir'] })
    expect(await screen.findByText('8,5 %')).toBeInTheDocument()
    await ouvrir('Insights')
    expect(await screen.findByText('5,5 j')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/— j/)
  })

  it('sans lecture ventes : pas de GET sales (Technicien responsable) ; Admin RH : ni sales ni stock', async () => {
    monter({ role: 'responsable', role_nom: 'Technicien responsable', permissions: ['installation_voir', 'sav_voir'] })
    await waitFor(() => expect(demandes()).toContain(SERVICE))
    expect(demandes()).not.toContain('/reporting/reports/sales/')
    cleanup(); vi.clearAllMocks()
    monter({ role: 'responsable', role_nom: 'Admin RH', permissions: ['rh_voir'] })
    await waitFor(() => expect(reporting.integriteInsight).toHaveBeenCalled())
    expect(demandes()).not.toContain('/reporting/reports/sales/')
    expect(demandes()).not.toContain('/reporting/reports/stock/')
    expect(screen.queryByText('Ventes & pipeline', { selector: 'h3,h2,h4' })).toBeNull()
  })

  it('Admin RH : ni attribution ni insights ; Technicien responsable : ni attribution, ni analytics, ni revenu récurrent (prix de vente)', async () => {
    monter({ role: 'responsable', role_nom: 'Admin RH', permissions: ['rh_voir'] })
    await waitFor(() => expect(reporting.integriteInsight).toHaveBeenCalled())
    expect(crmApi.getAttributionLeads).not.toHaveBeenCalled()
    expect(reporting.recurringRevenue).not.toHaveBeenCalled()
    expect(reporting.analytics).not.toHaveBeenCalled()
    cleanup(); vi.clearAllMocks()
    monter({ role: 'responsable', role_nom: 'Technicien responsable', permissions: ['installation_voir', 'sav_voir'] })
    await waitFor(() => expect(reporting.integriteInsight).toHaveBeenCalled())
    expect(reporting.recurringRevenue).not.toHaveBeenCalled()
    await ouvrir('Insights')
    expect(screen.queryByText('Revenu récurrent (contrats de maintenance)')).toBeNull()
    expect(crmApi.getAttributionLeads).not.toHaveBeenCalled()
    expect(reporting.analytics).not.toHaveBeenCalled()
  })

  it('Directeur : attribution, revenu récurrent et analytics demandés', async () => {
    monter({ role: 'admin', role_nom: 'Directeur', permissions: ['ventes_voir', 'prix_vente_voir'] })
    await waitFor(() => expect(reporting.analytics).toHaveBeenCalled())
    expect(crmApi.getAttributionLeads).toHaveBeenCalled()
    expect(reporting.recurringRevenue).toHaveBeenCalled()
  })

  it('Directeur : ventes, stock et service demandés', async () => {
    monter({ role: 'admin', role_nom: 'Directeur', permissions: ['ventes_voir', 'stock_voir', 'installation_voir'] })
    await waitFor(() => expect(demandes()).toEqual(expect.arrayContaining(
      ['/reporting/reports/sales/', '/reporting/reports/stock/', SERVICE])))
  })

  // ADRG158 / D-ADRG-15 — l'export du rapport Stock exige `stock_export`.
  const STOCK_VIDE = { valorisation_vente: 0, valorisation_achat: null, par_categorie: [], bas_stock: [] }
  const servirStock = () => apiGet.mockImplementation((url) => (url === '/reporting/reports/stock/'
    ? Promise.resolve({ data: STOCK_VIDE }) : Promise.reject(new Error('hors test'))))

  it('sans stock_export (Commercial responsable) : carte Stock sans export, option Stock grisée', async () => {
    servirStock()
    monter({ role: 'responsable', role_nom: 'Commercial responsable', permissions: ['stock_voir', 'reporting_export'] })
    await ouvrir('Stock')
    await screen.findByText('Valorisation (vente) :', { exact: false })
    expect(screen.queryByRole('button', { name: /Exporter Excel/ })).toBeNull()
    await ouvrir('Mes rapports')
    await userEvent.setup().click(await screen.findByRole('button', { name: /Nouveau rapport/ }))
    const option = screen.getByRole('option', { name: "Stock (droit d'export du stock requis)" })
    expect(option).toBeDisabled()
  })

  it('avec stock_export (Directeur) : export de la carte Stock et option Stock présents', async () => {
    servirStock()
    monter({ role: 'admin', role_nom: 'Directeur', permissions: ['stock_voir', 'stock_export'] })
    await ouvrir('Stock')
    expect(await screen.findByRole('button', { name: /Exporter Excel/ })).toBeInTheDocument()
    await ouvrir('Mes rapports')
    await userEvent.setup().click(await screen.findByRole('button', { name: /Nouveau rapport/ }))
    expect(screen.getByRole('option', { name: 'Stock' })).toBeEnabled()
  })

  it('Technicien responsable (installation_voir) : Service demandé, carte rendue', async () => {
    monter({ role: 'responsable', permissions: ['installation_voir', 'sav_voir'] })
    await waitFor(() => expect(demandes()).toContain(SERVICE))
    await ouvrir('Service')
    expect(await screen.findByText('Service (chantiers + SAV)')).toBeInTheDocument()
  })
})

describe('Rapports — un export raté le dit (S4)', () => {
  const MESSAGE = "L'export n'a pas pu être fait. Réessayez."
  const DIRECTEUR = { role: 'admin', role_nom: 'Directeur', permissions: ['ventes_voir', 'stock_voir', 'prix_vente_voir'] }

  it('carte de rapport : message exact', async () => {
    apiGet.mockImplementation((url, config) => (
      url === '/reporting/reports/stock/' && !config?.params?.export
        ? Promise.resolve({ data: { valorisation_vente: 0, valorisation_achat: null, par_categorie: [], bas_stock: [] } })
        : Promise.reject(new Error('500'))))
    monter({ ...DIRECTEUR, permissions: ['stock_voir', 'stock_export'] })
    await ouvrir('Stock')
    await exporter(await screen.findByRole('button', { name: /Exporter Excel/ }))
    expect(await screen.findByText(MESSAGE)).toBeInTheDocument()
  })

  it('carte insight : message exact', async () => {
    apiGet.mockImplementation(() => Promise.reject(new Error('500')))
    reporting.recurringRevenue.mockResolvedValue({ data: { upcoming: [] } })
    monter(DIRECTEUR)
    await ouvrir('Insights')
    const boutons = await screen.findAllByRole('button', { name: /Exporter Excel/ })
    await exporter(boutons[0], /Données/)
    expect(await screen.findByText(MESSAGE)).toBeInTheDocument()
    expect(reporting.insightXlsx).toHaveBeenCalledWith('recurring-revenue', undefined, 'donnees')
  })
})

describe('Rapports — « Mes rapports » sans code brut (S8)', () => {
  it('type et cadence en français', async () => {
    fetchAllPages.mockResolvedValueOnce([
      { id: 1, name: 'Synthèse', target_kind: 'dashboard', schedule: 'monthly' },
    ])
    monter({ role: 'admin', role_nom: 'Directeur', permissions: [] })
    await ouvrir('Mes rapports')
    expect(await screen.findByText(/Envoi : Mensuel/)).toBeInTheDocument()
    expect(screen.getByText(/Tableau de bord/)).toBeInTheDocument()
  })
})

describe('Rapports — la période posée est écrite (S2)', () => {
  it('écrite sur Ventes et Insights ; retirée et annoncée sans effet sur Stock', async () => {
    monter({ role: 'admin', role_nom: 'Directeur', permissions: ['ventes_voir', 'stock_voir'] })
    expect(screen.getByText('Depuis le début')).toBeInTheDocument()
    await userEvent.setup().type(screen.getByLabelText('Du'), '2026-03-01')
    expect(screen.getByText('Depuis le 01/03/2026')).toBeInTheDocument()
    await ouvrir('Insights')
    expect(screen.getByLabelText('Du')).toHaveValue('2026-03-01')
    expect(screen.getByText('Depuis le 01/03/2026')).toBeInTheDocument()
    await ouvrir('Stock')
    expect(screen.queryByLabelText('Du')).toBeNull()
    expect(screen.getByText(/il montre le stock actuel/)).toBeInTheDocument()
  })
})

describe('Rapports — la période sur Insights (S2)', () => {
  const ADMIN = { role: 'admin', role_nom: 'Directeur', permissions: ['ventes_voir', 'prix_vente_voir'] }

  it('commissions et rentabilité suivent la période, leur export aussi', async () => {
    reporting.commissions.mockResolvedValue({ data: { enabled: true, rows: [], total: '0', base_label: 'HT signé' } })
    reporting.profitability.mockResolvedValue({ data: {
      rows: [{ segment_value: 'residentiel', count: 1, revenue_ht: '0', margin: '0', margin_pct: 0 }],
    } })
    reporting.insightXlsx.mockRejectedValue(new Error('500'))
    monter({ ...ADMIN, permissions: ['journal_activite_voir', 'prix_vente_voir'] })
    await userEvent.setup().type(screen.getByLabelText('Du'), '2026-03-01')
    const periode = { from: '2026-03-01' }
    await waitFor(() => expect(reporting.commissions).toHaveBeenLastCalledWith(periode))
    expect(reporting.profitability).toHaveBeenLastCalledWith(periode)
    await ouvrir('Insights')
    expect(screen.getByText(/Période sur la date d’acceptation du devis/)).toBeInTheDocument()
    expect(screen.getByText(/Période sur la date de création du chantier/)).toBeInTheDocument()
    // Les autres cartes disent qu'elles l'ignorent.
    expect(screen.getAllByText(/La période ne s’applique pas/).length).toBe(5)
    for (const [titre, slug] of [['Commissions commerciales', 'commissions'],
      ['Rentabilité par segment', 'profitability']]) {
      // Le plus proche ancêtre du titre qui porte le bouton : SA carte.
      let carte = screen.getByText(titre)
      while (!within(carte).queryByRole('button', { name: /Exporter Excel/ })) carte = carte.parentElement
      await exporter(within(carte).getByRole('button', { name: /Exporter Excel/ }))
      expect(reporting.insightXlsx).toHaveBeenLastCalledWith(slug, periode, 'lire')
    }
  })
})

describe('Rapports — lecture ratée et statuts de chantier (S3)', () => {
  it('« Mes rapports » : erreur et Réessayer, jamais une liste vide', async () => {
    fetchAllPages.mockRejectedValueOnce(new Error('500'))
    monter({ role: 'admin', role_nom: 'Directeur', permissions: [] })
    await ouvrir('Mes rapports')
    const reessayer = await screen.findByRole('button', { name: 'Réessayer' })
    expect(screen.queryByText('Aucun rapport sauvegardé')).toBeNull()
    await userEvent.setup().click(reessayer)
    expect(await screen.findByText('Aucun rapport sauvegardé')).toBeInTheDocument()
  })

  it('statuts de chantier en français', async () => {
    apiGet.mockImplementation((url) => (url === '/reporting/reports/service/'
      ? Promise.resolve({ data: {
        chantiers_par_statut: [{ statut: 'materiel_commande', count: 2 }],
        interventions_par_technicien: [],
      } })
      : Promise.reject(new Error('hors test'))))
    monter({ role: 'admin', role_nom: 'Directeur', permissions: ['installation_voir'] })
    await ouvrir('Service')
    expect(await screen.findByRole('link', { name: 'Matériel commandé' }))
      .toHaveAttribute('href', '/chantiers?statut=materiel_commande')
    expect(screen.queryByText('materiel_commande')).toBeNull()
  })
})
