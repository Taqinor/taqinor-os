import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import accueil from '../../../../../backend/django_core/apps/stock/contract_samples/aujourdhui_stock.json'
import gestes from '../../../../../backend/django_core/apps/stock/contract_samples/gestes_stock.json'
import lieux from '../../../../../backend/django_core/apps/stock/contract_samples/lieux_stock.json'
import { ContexteStock } from '../coque/contexteCoque'
import RendreTelephone from './RendreTelephone'
import { CODE_CHANTIER } from './gestestelephone/useGeste'

const api = vi.hoisted(() => ({ get: vi.fn(), request: vi.fn() }))
vi.mock('../../../api/axios', () => ({ default: api }))

const clone = (v) => JSON.parse(JSON.stringify(v))
const bilan = gestes.autres_routes.bilan.reponse_200
let auj
const servir = (url) => Promise.resolve({
  data: url.includes('aujourdhui') ? auj : url.includes('bilan') ? clone(bilan) : url.includes('lieux') ? clone(lieux.exemple)
    : { id: 12, nom: bilan.lignes[0].nom, unite: 1, unite_stock: 'u', rangement: 'allée B, B1' },
})
const envois = () => api.request.mock.calls.map(([c]) => c).filter((c) => c.url.endsWith('/gestes/rendre/'))

function ouvrir(adresse = '/?chantier=37') {
  const store = configureStore({ reducer: { auth: (s = { user: { id: 7, active_company_id: 1 } }) => s } })
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[adresse]}>
        <ContexteStock.Provider value={{}}><RendreTelephone /></ContexteStock.Provider>
      </MemoryRouter>
    </Provider>,
  )
}
async function dire() {
  await userEvent.click(await screen.findByRole('button', { name: 'Bon' }))
  return screen.getByRole('button', { name: /^Rendre 1 article/ })
}

beforeEach(() => {
  localStorage.clear()
  auj = clone(accueil.exemple)
  api.get.mockReset().mockImplementation(servir)
  api.request.mockReset().mockImplementation(() => Promise.resolve({ data: { ...clone(gestes.exemple), a_verifier: 1 } }))
})
afterEach(() => {
  act(() => { window.dispatchEvent(new Event('taqinor:auth-logout')) })
  cleanup()
})

describe('Rendre du matériel', () => {
  it('montre le bilan et envoie ce qui revient avec son état', async () => {
    ouvrir()
    expect(await screen.findByText('Se range : allée B, B1')).toBeInTheDocument()
    const b = await screen.findByRole('button', { name: 'Dites l’état de chaque article' })
    expect(b).toBeDisabled()
    await userEvent.click(await dire())
    expect(await screen.findByText('Le magasinier vérifiera ce retour et le rangera.')).toBeInTheDocument()
    expect(envois()[0].data).toEqual(gestes.autres_routes.rendre.corps)
    expect(envois()[0].headers['Idempotency-Key']).toBeTruthy()
  })

  it('deux appuis = un seul geste', async () => {
    let repondre
    api.request.mockImplementation(() => new Promise((ok) => { repondre = ok }))
    ouvrir()
    const b = await dire()
    act(() => { b.click(); b.click() })
    await waitFor(() => expect(envois()).toHaveLength(1))
    await act(async () => { repondre({ data: clone(gestes.exemple) }) }) // la file est commune aux tests : on la libère
    expect(envois()).toHaveLength(1)
  })

  it('un refus s’affiche et la liste reste', async () => {
    api.request.mockRejectedValueOnce({ response: { status: 400, data: { detail: 'Retour refusé.' }, headers: {} } })
    ouvrir()
    await userEvent.click(await dire())
    expect(await screen.findByRole('alert')).toHaveTextContent('Retour refusé.')
    expect(screen.getByRole('button', { name: /^Rendre 1 article/ })).toBeEnabled()
  })

  it('sans le droit, aucun bouton d’envoi', async () => {
    auj.droits.charger = false
    ouvrir()
    expect(await screen.findByText(/ne permet pas de rendre/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Rendre \d/ })).not.toBeInTheDocument()
  })

  it('fermer, rouvrir, second appui = un seul retour', async () => {
    api.request.mockImplementation(() => Promise.reject(new Error('Network Error')))
    ouvrir()
    await userEvent.click(await dire())
    expect(await screen.findByText('Retour gardé · 1 article')).toBeInTheDocument()
    cleanup()
    ouvrir()
    await userEvent.click(await screen.findByRole('button', { name: 'Bon' }))
    expect(screen.getByText('Déjà fait, en attente d’envoi')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Rendre 1 article/ })).toBeDisabled()
    expect(new Set(envois().map((c) => c.headers['Idempotency-Key'])).size).toBe(1)
  })

  it('une fiche illisible ne bloque pas le retour', async () => {
    api.get.mockImplementation((url) => (url.includes('produits') ? Promise.reject({ response: { status: 500, data: {} } }) : servir(url)))
    ouvrir()
    await userEvent.click(await dire())
    await waitFor(() => expect(envois()).toHaveLength(1))
    expect(envois()[0].data).toEqual(gestes.autres_routes.rendre.corps)
  })

  it('pièces entières, et le maximum est dit', async () => {
    ouvrir()
    await userEvent.click(await screen.findByRole('button', { name: /^Quantité de/ }))
    const champ = screen.getByRole('textbox', { name: 'Quantité' })
    await userEvent.clear(champ)
    await userEvent.type(champ, '50')
    expect(screen.getByRole('alert')).toHaveTextContent(`Trop : ${bilan.lignes[0].a_rendre} au plus`)
    await userEvent.clear(champ)
    await userEvent.type(champ, '2.5')
    expect(screen.getByRole('button', { name: 'Garder cette quantité' })).toBeDisabled()
  })

  it('au mètre aussi, 12,5 est refusé en clair', async () => {
    api.get.mockImplementation((url) => (url.includes('bilan') ? Promise.resolve({ data: { ...clone(bilan), lignes: [{ ...bilan.lignes[0], unite: 'm' }] } }) : servir(url)))
    ouvrir()
    await userEvent.click(await screen.findByRole('button', { name: /^Quantité de/ }))
    const champ = screen.getByRole('textbox', { name: 'Quantité' })
    await userEvent.clear(champ)
    await userEvent.type(champ, '12,5')
    expect(screen.getByRole('alert')).toHaveTextContent('Un nombre entier seulement')
    expect(screen.getByRole('button', { name: 'Garder cette quantité' })).toBeDisabled()
  })

  it('la liste à rendre servie par pages : toutes les pages', async () => {
    const autre = { ...clone(bilan), installation: { ...bilan.installation, id: 38, nom: 'Ferme Zniber' } }
    api.get.mockImplementation((url, { params } = {}) => (url.includes('a-rendre')
      ? Promise.resolve({ data: params?.page === 2 ? { count: 2, next: null, previous: 'p1', results: [autre] } : { count: 2, next: 'p2', previous: null, results: [clone(bilan)] } })
      : servir(url)))
    ouvrir('/')
    expect(await screen.findByText(bilan.installation.nom)).toBeInTheDocument()
    expect(screen.getByText('Ferme Zniber')).toBeInTheDocument()
  })

  it('retour sans chantier : le serveur le demande, on choisit, le même envoi repart', async () => {
    api.get.mockImplementation((url) => {
      if (url.includes('a-rendre')) return Promise.resolve({ data: [clone(bilan)] })
      if (url.endsWith('/produits/')) return Promise.resolve({ data: { results: [{ id: 12, nom: 'Rail aluminium', unite: 1, unite_stock: 'u' }] } })
      return servir(url)
    })
    api.request.mockRejectedValueOnce({ response: { status: 409, data: { detail: 'Dites le chantier.', code: CODE_CHANTIER }, headers: {} } })
    ouvrir('/?reserve=3')
    await userEvent.click(await screen.findByRole('button', { name: 'Un autre article revient' }))
    await userEvent.type(screen.getByRole('searchbox'), 'rail')
    await userEvent.click(await screen.findByRole('button', { name: 'Rail aluminium' }))
    await userEvent.click(await dire())
    await userEvent.click(await screen.findByRole('button', { name: bilan.installation.nom }))
    await waitFor(() => expect(envois()).toHaveLength(2))
    expect(envois()[1].data).toEqual({ ...envois()[0].data, installation: 37 })
    expect(envois()[1].headers['Idempotency-Key']).toBe(envois()[0].headers['Idempotency-Key'])
  })
})
