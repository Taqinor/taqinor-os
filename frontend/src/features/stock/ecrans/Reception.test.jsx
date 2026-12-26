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
  toastError.mockReset()
  request.mockReset()
  request.mockImplementation((c) => Promise.resolve({ data: {
    id: 31, reception: { id: 90, reference: 'REC-0090' }, ...reponseRecevoir,
    trop_recu: reponseRecevoir.trop_recu ?? (c.data.receptions?.[0].quantite > 72 ? SERVI.trop_recu : []),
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

const BROUILLON = {
  id: 77, reference: 'REC-0077', statut: 'brouillon', date_creation: '2026-12-28T08:52:00Z',
  lignes: [{ id: 901, ligne_commande: 311, quantite: 70 }], abimes: [],
}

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

/* Les brouillons comme le lot 2 les tient : une clé rejouée rend la première réponse, un brouillon annulé sort. */
function serveurDeBrouillons(refuser = () => false) {
  const rejeux = new Map()
  let suivant = 500
  request.mockImplementation((c) => {
    const cle = c.headers['Idempotency-Key']
    if (rejeux.has(cle)) return Promise.resolve(rejeux.get(cle))
    const annule = /receptions-fournisseur\/(\d+)\/annuler\/$/.exec(c.url)
    let data = { ok: true }
    if (annule) receptions = receptions.filter((r) => r.id !== Number(annule[1]))
    else if (c.method === 'post') {
      if (refuser(c.data)) return Promise.reject(Object.assign(new Error('409'), { response: { status: 409, data: { detail: 'Dépasse le reste dû.' }, headers: {} } }))
      suivant += 1
      data = {
        id: suivant, reference: `REC-${suivant}`, statut: 'brouillon', date_creation: '2026-12-28T09:00:00Z',
        lignes: c.data.lignes.map((l, i) => ({ id: suivant * 10 + i, ...l })), abimes: [],
      }
      receptions = [...receptions, data]
    }
    rejeux.set(cle, { data })
    return Promise.resolve({ data })
  })
}
const champBon = () => screen.findByRole('textbox', { name: 'En bon état, Panneau 710' })
async function ecrireEtGarder(n) {
  const bon = await champBon()
  await userEvent.clear(bon)
  await userEvent.type(bon, String(n))
  const garder = screen.getByRole('button', { name: 'Garder en brouillon' })
  await userEvent.click(garder)
  await waitFor(() => expect(garder.disabled).toBe(false))
}

describe('Brouillon, reste dû et photos', () => {
  it('A : un brouillon gardé se corrige, un seul reste', async () => {
    receptions = [BROUILLON]
    serveurDeBrouillons(() => receptions.length > 0) // le reste dû est pris par le brouillon encore là
    monter(Reception)
    await waitFor(async () => expect((await champBon()).value).toBe('70'))
    await ecrireEtGarder(71)
    expect(receptions.map((r) => r.lignes[0].quantite)).toEqual([71])
    expect(screen.queryByText('Dépasse le reste dû.')).toBeNull()
  })

  it("A : un nouveau refusé remet l'ancien", async () => {
    receptions = [BROUILLON]
    serveurDeBrouillons((corps) => corps.lignes[0].quantite === 71)
    monter(Reception)
    await waitFor(async () => expect((await champBon()).value).toBe('70'))
    await ecrireEtGarder(71)
    expect(receptions.map((r) => r.lignes[0].quantite)).toEqual([70])
    screen.getByText('Dépasse le reste dû.')
  })

  it('A : la suite des abîmés seule se modifie sur place', async () => {
    receptions = [{ ...BROUILLON, abimes: [{ id: 5, ligne_reception: 901, quantite: 2, suite: 'garde', attente: 'a_decider', numeros_serie: [], note: 'coin fendu', photos: [] }] }]
    monter(Reception)
    await userEvent.click(await screen.findByRole('button', { name: 'Un remplacement' }))
    await userEvent.click(screen.getByRole('button', { name: 'Garder en brouillon' }))
    await waitFor(() => expect(envois()).toEqual([['patch', '/stock/receptions-fournisseur/77/', {
      numero_bon: '',
      lignes: [{ ligne_commande: 311, quantite: 70, numeros_serie: [], abimes: { quantite: 2, suite: 'garde', attente: 'remplacement', numeros_serie: [], note: 'coin fendu' } }],
    }]]))
  })

  it("B : ce qu'un avoir a réglé n'est plus attendu", async () => {
    commande = { ...COMMANDE, lignes: [{ ...COMMANDE.lignes[0], quantite_recue: 70, quantite_restante: 0 }] }
    monter(Reception)
    await screen.findByText(/Tout est déjà reçu/)
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('C : « Reçu » dit ce qui est entré', async () => {
    reponseRecevoir = { abimes: [], trop_recu: [{ produit_id: 1, nom: 'Panneau 710', attendu: 2, compte: 72, entre: 2, en_trop: 70, point_id: 4 }] }
    monter(Reception)
    await champBon()
    await tout()
    await userEvent.click(valider())
    await screen.findByText('Reçu : 2 panneaux.')
    screen.getByText('Panneau 710 : 70 en trop, non ajouté au stock.')
  })

  const photo = () => new File(['x'], 'bon.jpg', { type: 'image/jpeg' })
  const sansPhotos = (attendre = Promise.resolve()) => {
    const normal = request.getMockImplementation()
    request.mockImplementation((c) => (c.url.includes('/photos/') ? attendre.then(() => Promise.reject(PANNE)) : normal(c)))
  }

  it("G : une photo ratée se dit même après avoir quitté l'écran", async () => {
    let lacher
    sansPhotos(new Promise((r) => { lacher = r }))
    monter(Reception)
    await champBon()
    await userEvent.upload(screen.getByLabelText('Photo du bon'), photo())
    await tout()
    await userEvent.click(valider())
    await screen.findByText('Reçu : 72 panneaux.')
    await act(async () => allerA('/stock/recevoir?commande=32'))
    await act(async () => lacher())
    await waitFor(() => expect(toastError).toHaveBeenCalledWith(expect.stringContaining('CF-0031 non envoyée')))
  })

  it('G : après Annuler, plus de « Réessayer » ; 0 abîmé avec une photo, on prévient', async () => {
    sansPhotos()
    monter(Reception)
    await champBon()
    const abimes = screen.getByRole('group', { name: 'Abîmés, Panneau 710' })
    await userEvent.click(abimes.querySelector('[aria-label="Un de plus"]'))
    await userEvent.upload(screen.getByLabelText('Photos des abîmés, Panneau 710'), photo())
    await userEvent.click(abimes.querySelector('[aria-label="Un de moins"]'))
    screen.getByText(/ne partiront pas : 0 abîmé/)
    await userEvent.upload(screen.getByLabelText('Photo du bon'), photo())
    await tout()
    await userEvent.click(valider())
    await screen.findByRole('button', { name: 'Réessayer les photos' })
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    await screen.findByText("Annulé : la réception n'est plus en stock.")
    expect(screen.queryByRole('button', { name: 'Réessayer les photos' })).toBeNull()
  })

  it("H : un brouillon périmé s'annule ici", async () => {
    receptions = [BROUILLON, { id: 80, reference: 'REC-0080', statut: 'confirme', date_creation: '2026-12-28T09:30:00Z' }]
    monter(Reception)
    await userEvent.click(await screen.findByRole('button', { name: 'Annuler le brouillon REC-0077' }))
    await waitFor(() => expect(screen.queryByText(/brouillon antérieur/)).toBeNull())
    expect(envois()).toEqual([['post', '/stock/receptions-fournisseur/77/annuler/', { statut_vu: 'brouillon' }]])
  })

  it('I : 70, puis 71, puis 70 laisse un brouillon à 70', async () => {
    serveurDeBrouillons()
    monter(Reception)
    for (const n of [70, 71, 70]) await ecrireEtGarder(n)
    expect(receptions.map((r) => r.lignes[0].quantite)).toEqual([70])
  })

  it('J : la réception gardée qui part dit ce qui est entré', async () => {
    monter(Reception)
    await champBon()
    await tout()
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const normal = request.getMockImplementation()
    request.mockRejectedValue(PANNE)
    await userEvent.click(valider())
    await screen.findByText('Réception gardée sur le téléphone.')
    receptions = [{
      id: 91, reference: 'REC-0091', statut: 'confirme', date_creation: '2026-12-28T10:00:00Z', lignes: [{ ligne_commande: 311, quantite: 72 }],
      trop_recu: [{ produit_id: 1, nom: 'Panneau 710', attendu: 2, compte: 72, entre: 2, en_trop: 70 }],
    }]
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
    request.mockImplementation(normal)
    await act(async () => { window.dispatchEvent(new Event('online')) })
    await screen.findByText('La réception gardée est partie : 2 panneaux en stock. Voici ce qui reste.')
    screen.getByText('Panneau 710 : 70 en trop, non ajouté au stock.')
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
