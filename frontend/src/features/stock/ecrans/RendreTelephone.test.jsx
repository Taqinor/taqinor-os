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

const api = vi.hoisted(() => ({ get: vi.fn(), request: vi.fn() }))
vi.mock('../../../api/axios', () => ({ default: api }))

const clone = (v) => JSON.parse(JSON.stringify(v))
const bilan = gestes.autres_routes.bilan.reponse_200
let auj
const servir = (url) => Promise.resolve({
  data: url.includes('aujourdhui') ? auj : url.includes('bilan') ? clone(bilan) : url.includes('lieux') ? clone(lieux.exemple)
    : { id: 12, nom: bilan.lignes[0].nom, unite: 'u', rangement: 'allée B, B1' },
})
const envois = () => api.request.mock.calls.map(([c]) => c).filter((c) => c.url.endsWith('/gestes/rendre/'))

function ouvrir() {
  const store = configureStore({ reducer: { auth: (s = { user: { id: 7, active_company_id: 1 } }) => s } })
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/?chantier=37']}>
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
})
