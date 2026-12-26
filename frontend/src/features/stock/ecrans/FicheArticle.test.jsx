import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import api from '../../../api/axios'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { ContexteStock } from '../coque/contexteCoque'
import FicheArticle from './FicheArticle'

vi.mock('../../../api/axios', () => ({ default: { get: vi.fn(), request: vi.fn() } }))

const PROMIS = exempleContrat('stock', 'promis_et_compteurs')
const JOURNAL = exempleContrat('stock', 'journal_stock')
const LIEUX = exempleContrat('stock', 'lieux_stock')
const REFUS = exempleContrat('stock', 'gestes_stock', 'exemple_409_depassement')
const PRODUIT = {
  ...exempleContrat('stock', 'produit_champs_maitres'), nom: 'Onduleur réseau 6 kW', sku: 'OND-6K',
  quantite_stock: 5, quantite_reservee: 4, quantite_disponible: 1, seuil_alerte: 3, quantite_en_commande: 0,
  quantite_suggeree: 5, quantite_reappro_cible: 6, garantie_mois: 120, prix_achat: '7850.00',
  fournisseur: { id: 2, nom: 'Atlas Solaire' }, rangement: 'allée B',
  stock_par_emplacement: [{ emplacement_id: 1, emplacement_nom: 'Dépôt principal', is_principal: true, quantite: 5 }],
}
const SERIES = [{ id: 1, numero_serie: 'HW6K-2611-0412', statut: 'en_stock', bin_code: 'B1', date_creation: '2026-11-12' }]
const page = (results) => ({ count: results.length, next: null, results })

function servir(remplace = {}) {
  const reponses = {
    '/stock/produits/5/': PRODUIT, '/stock/produits/5/promis/': PROMIS, '/stock/journal/': JOURNAL,
    '/stock/lieux/': LIEUX, '/installations/series-entrepot/': page(SERIES), ...remplace,
  }
  api.get.mockImplementation((url) => {
    const r = reponses[url]
    if (r instanceof Error) return Promise.reject(r)
    return Promise.resolve({ data: r })
  })
}
const erreur = (status, data = {}) => Object.assign(new Error('refus'), { response: { status, data } })

function ouvrir(auth = { role: 'admin', role_nom: '', permissions: [] }) {
  const sous = document.body.appendChild(document.createElement('div'))
  const action = document.body.appendChild(document.createElement('div'))
  return render(
    <Provider store={configureStore({ reducer: { auth: (s = auth) => s } })}>
      <MemoryRouter initialEntries={['/stock/produits/5']}>
        <ContexteStock.Provider value={{ placeSousTitre: sous, placeAction: action, poserTitre: vi.fn() }}>
          <Routes><Route path="/stock/produits/:id" element={<FicheArticle />} /></Routes>
        </ContexteStock.Provider>
      </MemoryRouter>
    </Provider>,
  )
}
const zone = async (nom) => within(await screen.findByRole('region', { name: nom }))

describe('Fiche article (bureau)', () => {
  beforeEach(() => { document.body.innerHTML = ''; vi.clearAllMocks(); servir() })

  it('montre les nombres servis, les promis, les numéros, et la commande proposée', async () => {
    ouvrir()
    expect(await (await zone('Promis à')).findByText('Villa Idrissi')).toBeTruthy()
    expect(await screen.findByText('HW6K-2611-0412')).toBeTruthy()
    const combien = await zone('Combien')
    expect(combien.getByText(/au dépôt, allée B/)).toBeTruthy()
    expect(combien.getByText('10 ans', { exact: false })).toBeTruthy()
    expect(combien.getByText('visible par vous seulement')).toBeTruthy()
    expect(combien.getByRole('link', { name: 'Commander 5' }).getAttribute('href')).toBe('/stock/achats?article=5&quantite=5')
    expect(screen.queryByRole('button', { name: /Libérer/ })).toBeNull()
    expect(screen.getByRole('link', { name: 'Sortir' }).getAttribute('href')).toBe('/stock/mouvements?geste=sortir&article=5')
  })

  it('annule un geste ; au dépassement, propose de passer outre avec la même clé', async () => {
    api.request.mockRejectedValueOnce(erreur(409, REFUS)).mockResolvedValueOnce({ data: {} })
    ouvrir()
    fireEvent.click((await screen.findAllByRole('button', { name: 'Annuler' }))[0])
    expect(await screen.findByText(REFUS.lignes[0].message)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Annuler quand même' }))
    expect(await screen.findByText('Annulation enregistrée.')).toBeTruthy()
    const [premier, second] = api.request.mock.calls.map((c) => c[0])
    expect(premier.url).toBe('/stock/gestes/12/annuler/')
    expect(second.data).toEqual({ accepter_depassement: true })
    expect(second.headers['Idempotency-Key']).toBe(premier.headers['Idempotency-Key'])
  })

  it('cache le prix et les gestes sans le droit ; les champs absents ne sont pas inventés', async () => {
    servir({ '/stock/produits/5/': { ...PRODUIT, garantie_mois: null, quantite_suggeree: null, rangement: null } })
    ouvrir({ role: 'normal', role_nom: 'Lecteur', permissions: ['stock_voir'] })
    const combien = await zone('Combien')
    expect(combien.getByText('à renseigner')).toBeTruthy()
    expect(combien.queryByText(/allée/)).toBeNull()
    expect(combien.queryByText('visible par vous seulement')).toBeNull()
    expect(combien.queryByText(/Rien à commander/)).toBeNull()
    expect(combien.queryByRole('link', { name: /Commander/ })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Sortir' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Annuler' })).toBeNull()
  })

  it('dit la lecture qui n’a pas répondu et propose de réessayer', async () => {
    servir({ '/stock/produits/5/promis/': erreur(500) })
    ouvrir()
    expect(await (await zone('Promis à')).findByRole('button', { name: /Réessayer/ })).toBeTruthy()
  })

  it('dit qu’un article inconnu n’existe pas', async () => {
    servir({ '/stock/produits/5/': erreur(404) })
    ouvrir()
    expect(await screen.findByText(/n'existe pas/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Voir les produits' }).getAttribute('href')).toBe('/stock')
  })
})
