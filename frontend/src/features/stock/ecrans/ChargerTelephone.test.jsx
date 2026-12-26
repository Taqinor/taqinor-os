import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { configureStore } from '@reduxjs/toolkit'
import aCharger from '../../../../../backend/django_core/apps/stock/contract_samples/a_charger.json'
import accueil from '../../../../../backend/django_core/apps/stock/contract_samples/aujourdhui_stock.json'
import gestes from '../../../../../backend/django_core/apps/stock/contract_samples/gestes_stock.json'
import lieux from '../../../../../backend/django_core/apps/stock/contract_samples/lieux_stock.json'
import { ContexteStock } from '../coque/contexteCoque'
import ChargerTelephone from './ChargerTelephone'

const api = vi.hoisted(() => ({ get: vi.fn(), request: vi.fn() }))
vi.mock('../../../api/axios', () => ({ default: api }))

const clone = (v) => JSON.parse(JSON.stringify(v))
let auj
let liste
const servir = (url) => Promise.resolve({
  data: url.includes('aujourdhui') ? auj : url.includes('a-charger') ? liste : url.includes('lieux') ? clone(lieux.exemple) : {},
})
const envois = () => api.request.mock.calls.map(([c]) => c).filter((c) => c.url.endsWith('/gestes/charger/'))
const cles = () => envois().map((c) => c.headers['Idempotency-Key'])

function ouvrir() {
  const store = configureStore({ reducer: { auth: (s = { user: { id: 7, active_company_id: 1 } }) => s } })
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/?chantier=41']}>
        <ContexteStock.Provider value={{}}><ChargerTelephone /></ContexteStock.Provider>
      </MemoryRouter>
    </Provider>,
  )
}
const bouton = () => screen.findByRole('button', { name: /^Charger 1 article/ })

beforeEach(() => {
  localStorage.clear()
  auj = clone(accueil.exemple)
  liste = clone(aCharger.exemple)
  api.get.mockReset().mockImplementation(servir)
  api.request.mockReset().mockImplementation(() => Promise.resolve({ data: clone(gestes.exemple) }))
})
afterEach(() => {
  act(() => { window.dispatchEvent(new Event('taqinor:auth-logout')) })
  cleanup()
})

describe('Charger la camionnette', () => {
  it('montre les lignes du serveur et envoie ce qui est prêt, avec une clé', async () => {
    ouvrir()
    expect(await screen.findByText('1 prêt sur 2')).toBeInTheDocument()
    expect(screen.getByText('102 au dépôt après')).toBeInTheDocument()
    await userEvent.click(await bouton())
    expect(await screen.findByText('Camionnette chargée · 1 article')).toBeInTheDocument()
    expect(envois()).toHaveLength(1)
    expect(envois()[0].data).toEqual({ ...gestes.corps, lignes: [gestes.corps.lignes[0]] })
    expect(cles()[0]).toBeTruthy()
  })

  it('deux appuis = un seul geste', async () => {
    let repondre
    api.request.mockImplementation(() => new Promise((ok) => { repondre = ok }))
    ouvrir()
    const b = await bouton()
    act(() => { b.click(); b.click() })
    await waitFor(() => expect(envois()).toHaveLength(1))
    await act(async () => { repondre({ data: clone(gestes.exemple) }) }) // la file est commune aux tests : on la libère
    expect(envois()).toHaveLength(1)
  })

  it('après un refus, le second appui garde la même clé', async () => {
    api.request.mockRejectedValueOnce({ response: { status: 400, data: { detail: 'Camionnette fermée.' }, headers: {} } })
    ouvrir()
    await userEvent.click(await bouton())
    expect(await screen.findByRole('alert')).toHaveTextContent('Camionnette fermée.')
    await userEvent.click(await bouton())
    await waitFor(() => expect(envois()).toHaveLength(2))
    expect(cles()[1]).toBe(cles()[0])
  })

  it('au-delà du disponible, « quand même » renvoie avec la même clé', async () => {
    api.request.mockRejectedValueOnce({ response: { status: 409, data: gestes.exemple_409_depassement, headers: {} } })
    ouvrir()
    await userEvent.click(await bouton())
    expect(await screen.findByText(gestes.exemple_409_depassement.lignes[0].message)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Charger quand même' }))
    await waitFor(() => expect(envois()).toHaveLength(2))
    expect(envois()[1].data.accepter_depassement).toBe(true)
    expect(cles()[1]).toBe(cles()[0])
  })

  it('sans le droit de charger, aucun bouton d’envoi', async () => {
    auj.droits.charger = false
    ouvrir()
    expect(await screen.findByText(/ne permet pas de charger/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Charger \d/ })).not.toBeInTheDocument()
  })

  it('sans camionnette ni équipe, propose de choisir et n’envoie rien', async () => {
    liste.camionnette = null
    liste.equipe = null
    ouvrir()
    expect(await screen.findByRole('button', { name: 'Choisir la camionnette' })).toBeInTheDocument()
    expect(await bouton()).toBeDisabled()
  })
})
