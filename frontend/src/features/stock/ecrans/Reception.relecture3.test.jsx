import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'

/* Seul le transport est simulé ; la file d'envoi, le magasin et les écrans sont réels. */
const request = vi.fn()
const get = vi.fn()
vi.mock('../../../api/axios', () => ({ default: { request: (...a) => request(...a), get: (...a) => get(...a) } }))
const toastError = vi.fn()
vi.mock('../../../lib/toast', async (reel) => ({ ...(await reel()), toastError: (...a) => toastError(...a) }))

import { ContexteStock } from '../coque/contexteCoque'
import Reception from './Reception'
import RecevoirTelephone from './RecevoirTelephone'

const PANNE = Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' })
const COMMANDE = {
  id: 31, reference: 'CF-0031', fournisseur_nom: 'Atlas Solaire', statut: 'envoye', date_livraison_prevue: '2026-12-28',
  emplacement_destination: null,
  lignes: [{ id: 311, produit: 1, produit_nom: 'Panneau 710', produit_sku: 'PAN-710', quantite: 72, quantite_recue: 0 }],
}
let commande
let receptions
let reponseRecevoir
let magasin = 100

beforeEach(() => {
  localStorage.clear()
  commande = COMMANDE
  receptions = []
  reponseRecevoir = { brouillon_annule: true, abimes: [] }
  magasin += 1
  toastError.mockReset()
  request.mockReset()
  request.mockImplementation(() => Promise.resolve({ data: {
    id: 31, reception: { id: 90, reference: 'REC-0090' }, ...reponseRecevoir,
    trop_recu: reponseRecevoir.trop_recu ?? [],
  } }))
  get.mockReset()
  get.mockImplementation((url) => {
    const fiche = /receptions-fournisseur\/(\d+)\/$/.exec(url)
    if (fiche) return Promise.resolve({ data: receptions.find((r) => r.id === Number(fiche[1])) })
    if (url.includes('/receptions-fournisseur/')) return Promise.resolve({ data: { results: receptions } })
    if (url.includes('/bons-commande-fournisseur/32/')) return Promise.resolve({ data: { ...commande, id: 32, reference: 'CF-0032' } })
    if (url.includes('/bons-commande-fournisseur/31/')) return Promise.resolve({ data: commande })
    if (url.includes('/bons-commande-fournisseur/')) return Promise.resolve({ data: { results: [commande] } })
    if (url.includes('/produits/?') || url.endsWith('/produits/')) return Promise.resolve({ data: { results: [{ id: 9, nom: 'Câble 6 mm²' }] } })
    return Promise.resolve({ data: { id: 1, nom: 'Panneau 710', quantite_stock: 148, quantite_disponible: 52, quantite_en_route: 72, stock_par_emplacement: [] } })
  })
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
})
afterEach(async () => {
  await act(async () => { window.dispatchEvent(new Event('taqinor:auth-logout')) })
  cleanup()
  vi.restoreAllMocks()
})

function monter(Ecran, { url = '/stock/recevoir?commande=31', permissions = ['achats_receptionner'] } = {}) {
  const user = { id: magasin, active_company_id: 1 }
  const store = configureStore({ reducer: { auth: () => ({ user, role: 'normal', permissions }) } })
  const sous = document.body.appendChild(document.createElement('div'))
  render(
    <Provider store={store}><MemoryRouter initialEntries={[url]}>
      <ContexteStock.Provider value={{ placeSousTitre: sous, poserTitre: () => {} }}><Ecran /></ContexteStock.Provider>
    </MemoryRouter></Provider>,
  )
}
const envois = () => request.mock.calls.map(([c]) => [c.method, c.url, c.data])
const valider = () => screen.getByRole('button', { name: /^Valider/ })
const tout = () => userEvent.click(screen.getByRole('button', { name: /Tout est arrivé comme commandé/ }))

const BROUILLON = {
  id: 77, reference: 'REC-0077', statut: 'brouillon', date_creation: '2026-12-28T08:52:00Z',
  lignes: [{ id: 901, ligne_commande: 311, quantite: 70 }], abimes: [],
}

const champBon = () => screen.findByRole('textbox', { name: 'En bon état, Panneau 710' })
const garder = () => screen.getByRole('button', { name: 'Garder en brouillon' })
const abimes = () => screen.getByRole('group', { name: 'Abîmés, Panneau 710' })
const ecrireBon = async (n) => { const bon = await champBon(); await userEvent.clear(bon); await userEvent.type(bon, String(n)) }
const refus409 = (detail) => Object.assign(new Error('409'), { response: { status: 409, data: { detail }, headers: {} } })

describe('Relecture 3', () => {
  it('1 : un nombre d’abîmés à 3 chiffres se resserre au lieu d’être coupé', async () => {
    commande = { ...COMMANDE, lignes: [{ ...COMMANDE.lignes[0], quantite: 200 }] }
    monter(Reception)
    await champBon()
    await userEvent.type(screen.getByRole('textbox', { name: 'Abîmés, Panneau 710' }), '188')
    expect(abimes().className).toContain('rec-pas--long')
  })

  it.each([['bureau', Reception], ['téléphone', RecevoirTelephone]])('2 : un nombre refusé éteint « Valider » et « Garder » (%s)', async (_, Ecran) => {
    monter(Ecran)
    await champBon()
    await tout()
    if (Ecran === RecevoirTelephone) await userEvent.click(screen.getByRole('button', { name: 'Signaler un abîmé' }))
    const champ = screen.getByRole('textbox', { name: 'Abîmés, Panneau 710' })
    await userEvent.clear(champ)
    await userEvent.type(champ, '1.5')
    expect(valider().disabled).toBe(true)
    expect(garder().disabled).toBe(true)
    await userEvent.click(abimes().querySelector('[aria-label="Un de plus"]'))
    expect(valider().disabled).toBe(false)
    expect(garder().disabled).toBe(false)
  })

  it('3 : un brouillon se remplace en une seule écriture, au même numéro', async () => {
    receptions = [{ ...BROUILLON, modifiee_le: '2026-12-28T08:54:00Z' }]
    monter(Reception)
    await waitFor(async () => expect((await champBon()).value).toBe('70'))
    await ecrireBon(71)
    await userEvent.click(garder())
    await waitFor(() => expect(envois()).toEqual([['patch', '/stock/receptions-fournisseur/77/', {
      lignes: [{ ligne_commande: 311, quantite: 71, numeros_serie: [], abimes: null }],
      note: '', numero_bon: '', autres: [], modifiee_le_lu: '2026-12-28T08:54:00Z',
    }]]))
  })

  it('3 : modifié par un collègue, rien n’est écrasé ; on dit qui, quand, et on relit', async () => {
    receptions = [BROUILLON]
    request.mockRejectedValue(refus409('Modifié par Sara à 09:12, après votre lecture.'))
    monter(Reception)
    await waitFor(async () => expect((await champBon()).value).toBe('70'))
    await ecrireBon(71)
    await userEvent.click(garder())
    await screen.findByText('Modifié par Sara à 09:12, après votre lecture.')
    expect(envois()).toHaveLength(1)
    expect(valider().disabled).toBe(true)
    receptions = [{ ...BROUILLON, lignes: [{ ...BROUILLON.lignes[0], quantite: 68 }] }]
    await userEvent.click(screen.getByRole('button', { name: /Relire/ }))
    await waitFor(async () => expect((await champBon()).value).toBe('68'))
    expect(valider().disabled).toBe(false)
  })

  it.each([['bureau', Reception], ['téléphone', RecevoirTelephone]])('4 : « Autre chose » part avec la réception, puis se règle (%s)', async (_, Ecran) => {
    reponseRecevoir = { abimes: [], trop_recu: [{ produit_id: 9, nom: 'Câble 6 mm²', attendu: 0, compte: 3, entre: 0, en_trop: 3, point_id: 12 }] }
    monter(Ecran)
    await champBon()
    await tout()
    await userEvent.click(screen.getByRole('button', { name: 'Autre chose est arrivé' }))
    await userEvent.type(screen.getByRole('searchbox', { name: "Chercher l'article arrivé" }), 'cab')
    await userEvent.click(await screen.findByRole('button', { name: 'Câble 6 mm²' }))
    expect(valider().disabled).toBe(true)
    await userEvent.type(screen.getByRole('textbox', { name: 'Quantité arrivée, Câble 6 mm²' }), '3')
    await userEvent.click(valider())
    await screen.findByText('Câble 6 mm² : 3, pas sur la commande, non ajouté au stock.')
    expect(envois()[0][2]).toEqual({ receptions: [{ ligne: 311, quantite: 72 }], autres: [{ produit: 9, quantite: 3, numeros_serie: [] }] })
    await userEvent.click(screen.getByRole('button', { name: 'Rendre' }))
    await screen.findByText('Noté : à rendre.')
    expect(envois()[1]).toEqual(['post', '/stock/a-verifier/12/regler/', { note: '', decision: 'rendre' }])
  })

  it('4 : « Autre chose » se garde dans le brouillon', async () => {
    receptions = [BROUILLON]
    monter(Reception)
    await waitFor(async () => expect((await champBon()).value).toBe('70'))
    await userEvent.click(screen.getByRole('button', { name: 'Autre chose est arrivé' }))
    await userEvent.type(screen.getByRole('searchbox'), 'cab')
    await userEvent.click(await screen.findByRole('button', { name: 'Câble 6 mm²' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Quantité arrivée, Câble 6 mm²' }), '2')
    await userEvent.click(garder())
    await waitFor(() => expect(envois()[0]?.[2].autres).toEqual([{ produit: 9, quantite: 2, numeros_serie: [] }]))
  })
})
