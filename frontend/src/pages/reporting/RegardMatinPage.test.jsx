import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import { documentContrat, exempleContrat } from '../../test/fixtures/contractSamples'
import { polyfillResizeObserver } from '../../test/selectNatif'

vi.mock('../../api/reportingApi', () => ({
  default: { regardMatin: vi.fn(), regardMatinDetail: vi.fn() },
}))

import reportingApi from '../../api/reportingApi'
import RegardMatinPage from './RegardMatinPage'

beforeAll(polyfillResizeObserver)
afterEach(cleanup)

// Charge utile = le contrat committé ; l'exemple liste « chantiers » comme absent,
// retiré ici pour voir les sept cartes (le droit absent a son propre test).
const page = (patch = {}) => ({ ...exempleContrat('reporting', 'regard_matin'), absents: [], ...patch })
const detail = () => documentContrat('reporting', 'regard_matin').detail.exemple

beforeEach(() => {
  vi.clearAllMocks()
  reportingApi.regardMatin.mockResolvedValue({ data: page() })
  reportingApi.regardMatinDetail.mockResolvedValue({ data: detail() })
})

const DIRECTION = { role: 'admin', role_nom: 'Directeur', permissions: ['ventes_voir'] }
const TERRAIN = { role: 'normal', role_nom: 'Technicien', permissions: ['installation_voir'] }
const monter = (auth = DIRECTION, url = '/reporting/matin') => render(
  <Provider store={configureStore({ reducer: { auth: (s = auth) => s } })}>
    <MemoryRouter initialEntries={[url]}><RegardMatinPage /></MemoryRouter>
  </Provider>,
)
// Les espaces de `formatMAD` sont insécables : on compare à l'espace simple.
const texte = () => document.body.textContent.replace(/\s/g, ' ')
const pret = () => screen.findByRole('region', { name: 'Ventes' })

describe('Regard du matin', () => {
  it('écrit les sept chiffres par famille, dates du serveur, HT, soldes sans comparaison', async () => {
    monter()
    await pret()
    expect(screen.getAllByRole('region').map((r) => r.getAttribute('aria-label')))
      .toEqual(['Ventes', 'Argent', 'Chantiers'])
    const t = texte()
    expect(t).toContain('Du 1er au 10 janvier 2027, comparé du 1er au 10 décembre 2026')
    expect(t).toContain('À jour au 10/01 à 08:12')
    expect(t).toContain('89 000 MAD HT, du 1er au 10 janvier')
    expect(t).toContain('87 088 MAD encaissé (TTC) · 89 000 MAD signé (HT)')
    expect(t).toContain('1 718 400 MAD')
    expect(t).toContain('TTC, au 10 janvier')
    // Devis signés : 2 contre 3 (moins de 5 dossiers) : pas de %.
    expect(t).toContain('−1contre 3défavorable')
    // CA facturé : base de 5 dossiers : écart en valeur et %.
    expect(t).toContain('−153 300 MAD (−71,6 %)défavorable')
    expect(t).toContain('+4 (+57,1 %)favorable')
    // Trois soldes : aucun écart écrit sur leur carte.
    const chantiers = screen.getByRole('region', { name: 'Chantiers' })
    expect(chantiers.textContent).not.toMatch(/favorable|contre/)
    expect(t).not.toMatch(/commission|à ce rythme/i)
    expect(screen.getByRole('link', { name: 'Ancien écran' })).toHaveAttribute('href', '/reporting')
  })

  it('relance au téléphone, tranches vers la balance âgée, à traiter', async () => {
    monter()
    await pret()
    expect(screen.getByRole('link', { name: '06 00 00 00 01' })).toHaveAttribute('href', 'tel:0600000001')
    expect(screen.getByRole('link', { name: 'Voir la balance âgée' }))
      .toHaveAttribute('href', '/reporting/balance-agee')
    expect(texte()).toContain('Total en retard, 8 clients')
    expect(texte()).toContain('Expire dans 3 jours')
    expect(texte()).toContain('Suivi commercial : 3 relances en retard.')
    fireEvent.click(screen.getByRole('button', { name: 'Plus de 90 jours' }))
    await waitFor(() => expect(reportingApi.regardMatinDetail)
      .toHaveBeenCalledWith({ chiffre: 'retard_90_plus', du: '2027-01-01', au: '2027-01-10' }))
  })

  it('le volet montre les lignes et un total égal à la carte', async () => {
    monter()
    await pret()
    fireEvent.click(screen.getByRole('button', { name: 'Voir les 4 paiements' }))
    const total = await screen.findByTestId('total-volet')
    expect(total.textContent.replace(/\s/g, ' ')).toBe('87 088,00 MAD')
    expect(reportingApi.regardMatinDetail)
      .toHaveBeenCalledWith({ chiffre: 'encaisse', du: '2027-01-01', au: '2027-01-10' })
    expect(within(screen.getByRole('dialog')).getByRole('link', { name: 'Ferme, Settat' }))
      .toHaveAttribute('href', '/ventes/factures?id=31')
  })

  it('R4 : les lignes affichées retombent sur le total affiché', async () => {
    const lignes = ['5699.17', '5699.17', '5699.16'].map((montant, i) => (
      { ...detail().lignes[0], id: i + 1, montant }))
    reportingApi.regardMatinDetail.mockResolvedValue({
      data: { ...detail(), lignes, nombre: 3, montant: '17097.50' } })
    monter()
    await pret()
    fireEvent.click(screen.getByRole('button', { name: 'Voir les 4 paiements' }))
    const total = await screen.findByTestId('total-volet')
    const lire = (el) => Number(el.textContent.replace(/[^\d,]/g, '').replace(',', '.'))
    const cellules = [...total.closest('table').querySelectorAll('tbody td:last-child')]
    expect(cellules).toHaveLength(3)
    expect(cellules.reduce((s, c) => s + lire(c), 0)).toBeCloseTo(lire(total), 2)
  })

  it.each([
    ['2026-12-01', '2026-12-31', 'que le mois précédent'],
    ['2026-10-01', '2026-12-31', 'que le trimestre précédent'],
    ['2026-01-01', '2026-12-31', "que l'année précédente"],
    ['2026-11-15', '2027-01-10', 'que sur la période précédente'],
    ['2026-11-01', '2027-01-31', 'que sur la période précédente'],
  ])('N3 : du %s au %s, la courbe dit « plus vite %s »', async (du, au, mots) => {
    reportingApi.regardMatin.mockResolvedValue({ data: page({ periode: { du, au } }) })
    monter()
    await pret()
    expect(screen.getByText(`Encaisse-t-on plus vite ${mots} ?`)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Comparaison'), { target: { value: 'an' } })
    expect(await screen.findByText("Encaisse-t-on plus vite qu'un an plus tôt ?")).toBeInTheDocument()
  })

  it('changer la période et la comparaison change l’appel, puis celui du volet', async () => {
    monter()
    await pret()
    expect(reportingApi.regardMatin).toHaveBeenLastCalledWith({})
    reportingApi.regardMatin.mockResolvedValue({ data: page({ periode: { du: '2026-12-01', au: '2026-12-31' } }) })
    fireEvent.change(screen.getByLabelText('Choisir la période'), { target: { value: 'libre' } })
    fireEvent.change(screen.getByLabelText('Du'), { target: { value: '2026-12-01' } })
    await waitFor(() => expect(reportingApi.regardMatin)
      .toHaveBeenLastCalledWith({ du: '2026-12-01', au: '2027-01-10' }))
    fireEvent.change(screen.getByLabelText('Comparaison'), { target: { value: 'an' } })
    await waitFor(() => expect(reportingApi.regardMatin)
      .toHaveBeenLastCalledWith({ du: '2026-12-01', au: '2027-01-10', comparer: 'an' }))
    await pret()
    fireEvent.click(screen.getByRole('button', { name: 'Voir les 4 paiements' }))
    await waitFor(() => expect(reportingApi.regardMatinDetail)
      .toHaveBeenLastCalledWith({ chiffre: 'encaisse', du: '2026-12-01', au: '2026-12-31' }))
  })

  it('droit absent : pas de carte ni de famille vide ; palier normal : pas d’« Ancien écran »', async () => {
    const absents = [{ cle: 'chantiers_en_cours', motif: 'Votre rôle ne lit pas les chantiers.' }]
    reportingApi.regardMatin.mockResolvedValue({ data: page({ absents }) })
    monter(TERRAIN)
    await pret()
    expect(screen.queryByRole('region', { name: 'Chantiers' })).toBeNull()
    expect(screen.queryByText('Chantiers en cours')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Ancien écran' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Plus de 90 jours' })).toBeNull()
  })

  it('aucun chiffre : une phrase dit pourquoi', async () => {
    const absents = [{ cle: 'encaisse', motif: 'Votre rôle ne lit pas les ventes.' }]
    reportingApi.regardMatin.mockResolvedValue({ data: page({ chiffres: [], absents }) })
    monter()
    await screen.findByText('Aucun chiffre à afficher pour votre compte.')
    screen.getByText('Votre rôle ne lit pas les ventes.')
  })

  it('le 1er du mois sans rien : « Voir décembre », jamais 0 %', async () => {
    const vide = { cle: 'encaisse', famille: 'argent', nombre: 0, montant: '0.00', base: 'TTC', solde: false,
      avant: { nombre: 0, montant: '0.00' } }
    reportingApi.regardMatin.mockResolvedValue({ data: page({
      periode: { du: '2027-01-01', au: '2027-01-01' }, aujourdhui: '2027-01-01', chiffres: [vide],
      encaisse_cumule: null, tranches: null, qui_relancer: null, a_traiter: null,
    }) })
    monter()
    await screen.findByText('Mois commencé, rien encore.')
    expect(texte()).not.toContain('%')
    fireEvent.click(screen.getByRole('button', { name: 'Voir décembre' }))
    await waitFor(() => expect(reportingApi.regardMatin)
      .toHaveBeenLastCalledWith({ du: '2026-12-01', au: '2026-12-31' }))
  })

  it('un échec propose « Réessayer », sans aucun zéro', async () => {
    reportingApi.regardMatin.mockRejectedValueOnce(new Error('500'))
    monter()
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    await pret()
    expect(reportingApi.regardMatin).toHaveBeenCalledTimes(2)
  })
})
