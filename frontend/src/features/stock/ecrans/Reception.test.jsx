import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useEffect } from 'react'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { documentContrat } from '../../../test/fixtures/contractSamples'

/* Seul le transport est simulé ; la file d'envoi, le magasin et les écrans sont réels. */
const request = vi.fn()
const get = vi.fn()
vi.mock('../../../api/axios', () => ({ default: { request: (...a) => request(...a), get: (...a) => get(...a) } }))

import { ContexteStock } from '../coque/contexteCoque'
import Reception from './Reception'
import RecevoirTelephone from './RecevoirTelephone'

const PANNE = Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' })
const COMMANDE = {
  id: 31, reference: 'CF-0031', fournisseur_nom: 'Atlas Solaire', statut: 'envoye', date_livraison_prevue: '2026-12-28',
  emplacement_destination: null,
  lignes: [{ id: 311, produit: 1, produit_nom: 'Panneau 710', produit_sku: 'PAN-710', quantite: 72, quantite_recue: 0 }],
}
// Le trop reçu tel que le serveur le rend (échantillon) ; `reception` s'ajoute à la réponse de « recevoir ».
const SERVI = documentContrat('stock', 'envoi_fournisseur').reception_confirmer.cle_neuve
let commande
let receptions
let reponseRecevoir
let articleEnPanne
let magasin = 100

beforeEach(() => {
  localStorage.clear()
  commande = COMMANDE
  articleEnPanne = false
  receptions = []
  reponseRecevoir = { brouillon_annule: true, abimes: [] }
  magasin += 1
  request.mockReset()
  request.mockImplementation((c) => Promise.resolve({ data: {
    id: 31, reception: { id: 90, reference: 'REC-0090' }, ...reponseRecevoir,
    trop_recu: c.data.receptions?.[0].quantite > 72 ? SERVI.trop_recu : [],
  } }))
  get.mockReset()
  get.mockImplementation((url) => {
    const fiche = /receptions-fournisseur\/(\d+)\/$/.exec(url)
    if (fiche) return Promise.resolve({ data: receptions.find((r) => r.id === Number(fiche[1])) })
    if (url.includes('/receptions-fournisseur/')) return Promise.resolve({ data: { results: receptions } })
    if (url.includes('/bons-commande-fournisseur/32/')) return Promise.resolve({ data: { ...commande, id: 32, reference: 'CF-0032' } })
    if (url.includes('/bons-commande-fournisseur/31/')) return Promise.resolve({ data: commande })
    if (url.includes('/bons-commande-fournisseur/')) return Promise.resolve({ data: { results: [commande] } })
    if (articleEnPanne) return Promise.reject(PANNE)
    return Promise.resolve({ data: { id: 1, nom: 'Panneau 710', quantite_stock: 148, quantite_disponible: 52, quantite_en_route: 72, stock_par_emplacement: [] } })
  })
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
})
afterEach(async () => {
  await act(async () => { window.dispatchEvent(new Event('taqinor:auth-logout')) })
  cleanup()
  vi.restoreAllMocks()
})

let allerA
function Aller() {
  const navigate = useNavigate()
  useEffect(() => { allerA = navigate }, [navigate])
  return null
}
function monter(Ecran, { url = '/stock/recevoir?commande=31', permissions = ['achats_receptionner'] } = {}) {
  const user = { id: magasin, active_company_id: 1 }
  const store = configureStore({ reducer: { auth: () => ({ user, role: 'normal', permissions }) } })
  const sous = document.body.appendChild(document.createElement('div'))
  render(
    <Provider store={store}><MemoryRouter initialEntries={[url]}>
      <ContexteStock.Provider value={{ placeSousTitre: sous, poserTitre: () => {} }}><Ecran /><Aller /></ContexteStock.Provider>
    </MemoryRouter></Provider>,
  )
}
const envois = () => request.mock.calls.map(([c]) => [c.method, c.url, c.data])
const valider = () => screen.getByRole('button', { name: /^Valider/ })
const tout = () => userEvent.click(screen.getByRole('button', { name: /Tout est arrivé comme commandé/ }))

describe('Recevoir au bureau', () => {
  it('ne préremplit rien, puis reçoit en un appel, les abîmés à part', async () => {
    monter(Reception)
    const bon = await screen.findByRole('textbox', { name: 'En bon état, Panneau 710' })
    expect(bon.value).toBe('')
    expect(screen.getByRole('button', { name: /Écrivez ce qui est arrivé/ }).disabled).toBe(true)
    await tout()
    expect(bon.value).toBe('72')
    const abimes = screen.getByRole('group', { name: 'Abîmés, Panneau 710' })
    await userEvent.click(abimes.querySelector('[aria-label="Un de plus"]'))
    expect(bon.value).toBe('71')
    await userEvent.click(valider())
    await screen.findByText('Reçu : 71 panneaux.')
    expect(envois()).toEqual([['post', '/stock/bons-commande-fournisseur/31/recevoir/', {
      receptions: [{ ligne: 311, quantite: 71, abimes: { quantite: 1, suite: 'garde', attente: 'a_decider', numeros_serie: [], note: '' } }],
    }]])
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(envois()[1]).toEqual(['post', '/stock/receptions-fournisseur/90/annuler/', { statut_vu: 'confirme' }])
  })

  it('envoie le nombre compté et montre le trop reçu servi', async () => {
    monter(Reception)
    const bon = await screen.findByRole('textbox', { name: 'En bon état, Panneau 710' })
    await userEvent.type(bon, '80')
    await userEvent.click(valider())
    await screen.findByText('Panneau Jinko Tiger Neo 710 Wc : 8 en trop, non ajouté au stock.')
    expect(envois()[0][2].receptions).toEqual([{ ligne: 311, quantite: 80 }])
  })

  it('montre le refus du serveur et garde la saisie', async () => {
    request.mockRejectedValue(Object.assign(new Error('409'), { response: { status: 409, data: { detail: 'Contrôle qualité requis.' }, headers: {} } }))
    monter(Reception)
    await screen.findByRole('textbox', { name: 'En bon état, Panneau 710' })
    await tout()
    await userEvent.click(valider())
    expect((await screen.findByRole('alert')).textContent).toContain('Contrôle qualité requis.')
    expect(screen.getByRole('textbox', { name: 'En bon état, Panneau 710' }).value).toBe('72')
  })

  it('sans le droit, rien ne se saisit', async () => {
    monter(Reception, { permissions: ['stock_voir'] })
    await screen.findByText(/Vous n'avez pas le droit de réceptionner/)
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('tient sans la fiche article', async () => {
    articleEnPanne = true
    monter(Reception)
    await screen.findByRole('textbox', { name: 'En bon état, Panneau 710' })
    expect(screen.queryByText('En stock')).toBeNull()
  })

  const BROUILLON = {
    id: 77, reference: 'REC-0077', statut: 'brouillon', date_creation: '2026-12-28T08:52:00Z',
    lignes: [{ id: 901, ligne_commande: 311, quantite: 70 }], abimes: [],
  }

  it('le brouillon repris part avec la réception ; non annulé, on le dit', async () => {
    receptions = [BROUILLON]
    reponseRecevoir = {}
    monter(Reception)
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'En bon état, Panneau 710' }).value).toBe('70'))
    await userEvent.click(valider())
    await screen.findByText(/L'ancien brouillon REC-0077 n'a pas été annulé/)
    expect(envois()).toEqual([['post', '/stock/bons-commande-fournisseur/31/recevoir/', { brouillon: 77, receptions: [{ ligne: 311, quantite: 70 }] }]])
  })

  it('un brouillon plus ancien que la dernière réception ne se repropose pas', async () => {
    receptions = [BROUILLON, { id: 80, reference: 'REC-0080', statut: 'confirme', date_creation: '2026-12-28T09:30:00Z' }]
    monter(Reception)
    await screen.findByText(/REC-0077 : brouillon antérieur à la dernière réception/)
    expect(screen.getByRole('textbox', { name: 'En bon état, Panneau 710' }).value).toBe('')
  })

  it('le résultat et la saisie ne passent pas à la commande suivante', async () => {
    monter(Reception)
    await screen.findByRole('textbox', { name: 'En bon état, Panneau 710' })
    await tout()
    await userEvent.click(valider())
    await screen.findByText('Reçu : 72 panneaux.')
    await act(async () => allerA('/stock/recevoir?commande=32'))
    expect((await screen.findByRole('textbox', { name: 'En bon état, Panneau 710' })).value).toBe('')
    expect(screen.queryByText('Reçu : 72 panneaux.')).toBeNull()
    await tout()
    await userEvent.click(valider())
    await screen.findByText('Reçu : 72 panneaux.')
    const cles = request.mock.calls.map(([c]) => c.headers['Idempotency-Key'])
    expect(cles[0]).not.toBe(cles[1])
  })

  it('une livraison toute abîmée se valide', async () => {
    monter(Reception)
    await screen.findByRole('textbox', { name: 'En bon état, Panneau 710' })
    await userEvent.type(screen.getByRole('textbox', { name: 'Abîmés, Panneau 710' }), '72')
    await userEvent.click(screen.getByRole('button', { name: 'Un avoir' }))
    await userEvent.click(screen.getByRole('button', { name: 'Valider : 72 panneaux abîmés, rien en stock' }))
    await screen.findByText('Enregistré : 72 panneaux abîmés, rien en stock.')
    expect(envois()[0][2].receptions[0]).toMatchObject({ quantite: 0, abimes: { quantite: 72, attente: 'avoir' } })
  })

  it('sans commande, liste les livraisons attendues', async () => {
    monter(Reception, { url: '/stock/recevoir' })
    expect((await screen.findByRole('link', { name: 'Recevoir' })).getAttribute('href')).toBe('/stock/recevoir?commande=31')
  })
})

describe('Recevoir au téléphone', () => {
  it('en ligne : un seul appel avec la clé', async () => {
    monter(RecevoirTelephone)
    await screen.findByRole('textbox', { name: 'En bon état, Panneau 710' })
    await tout()
    await userEvent.dblClick(valider())
    await screen.findByText('Reçu : 72 panneaux.')
    expect(envois()).toEqual([['post', '/stock/bons-commande-fournisseur/31/recevoir/', { receptions: [{ ligne: 311, quantite: 72 }] }]])
    expect(request.mock.calls[0][0].headers['Idempotency-Key']).toBeTruthy()
  })

  it('sans réseau : la réception gardée se voit à la réouverture et ne se ressaisit pas', async () => {
    monter(RecevoirTelephone)
    await screen.findByRole('textbox', { name: 'En bon état, Panneau 710' })
    await tout()
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    request.mockRejectedValue(PANNE)
    await userEvent.click(valider())
    await screen.findByText('Réception gardée sur le téléphone.')
    expect(screen.queryByRole('button', { name: /^Valider/ })).toBeNull()
    cleanup()
    monter(RecevoirTelephone)
    await screen.findByText(/Ne la ressaisissez pas/)
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(JSON.parse(localStorage.getItem('taqinor-field-outbox:module:stock-gestes'))).toHaveLength(1)
    cleanup()
    monter(Reception)
    await screen.findByText('Réception gardée sur le téléphone.')
    expect(screen.queryByRole('textbox')).toBeNull()
  })
})
