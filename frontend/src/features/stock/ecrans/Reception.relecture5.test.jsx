import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'

/* Seul le transport est simulé ; la file d'envoi, le magasin et les écrans sont réels. Formes : le contrat du serveur. */
const request = vi.fn()
const get = vi.fn()
vi.mock('../../../api/axios', () => ({ default: { request: (...a) => request(...a), get: (...a) => get(...a) } }))

import { documentContrat } from '../../../test/fixtures/contractSamples'
import { ContexteStock } from '../coque/contexteCoque'
import Reception from './Reception'
import { abandonner, lireEtat } from '../commun/fileEnvois'

const CONTRAT = documentContrat('stock', 'reception_abimes')
const LU = CONTRAT.corps.modifiee_le_lu
const PLUS_TARD = LU.replace('08:54', '08:57')
const REFUS_409 = CONTRAT.correction.reponse_409.detail
const PANNE = Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' })
const refus409 = () => Object.assign(new Error('409'), { response: { status: 409, data: { detail: REFUS_409 } } })
const COMMANDE = {
  id: 31, reference: 'CF-0031', fournisseur_nom: 'Atlas Solaire', statut: 'envoye', date_livraison_prevue: '2026-12-28',
  emplacement_destination: null,
  lignes: [{ id: 311, produit: 1, produit_nom: 'Panneau 710', produit_sku: 'PAN-710', quantite: 72, quantite_recue: 0 }],
}
let receptions
let enLigne
let reseau // 'ok' | 'perdu' (le serveur écrit, la réponse se perd) | 'coupe'
let compte = 900

const fiche = (id) => receptions.find((r) => r.id === id)
/* Le serveur : créer, corriger (409 si la version lue n'est plus la sienne), recevoir. */
function servir({ method, url, data }) {
  if (reseau === 'coupe') return Promise.reject(PANNE)
  const rendre = (d) => (reseau === 'perdu' ? Promise.reject(PANNE) : Promise.resolve({ data: d }))
  const lignes = (l) => l.map((x, i) => ({ ...x, id: 900 + i }))
  if (method === 'patch') {
    const r = fiche(Number(/(\d+)\/$/.exec(url)[1]))
    if (data.modifiee_le_lu && data.modifiee_le_lu !== r.modifiee_le) return Promise.reject(refus409())
    Object.assign(r, { lignes: lignes(data.lignes), numero_bon: data.numero_bon, autres: data.autres, modifiee_le: PLUS_TARD })
    return rendre({ ...r })
  }
  if (url.endsWith('/receptions-fournisseur/')) {
    const r = brouillon(data.lignes[0].quantite, { id: 80 + receptions.length, modifiee_le: LU })
    receptions.push(r)
    return rendre({ ...r })
  }
  if (url.endsWith('/recevoir/')) {
    const r = data.brouillon && fiche(data.brouillon)
    if (r && data.modifiee_le_lu !== r.modifiee_le) return Promise.reject(refus409())
    receptions.push(brouillon(data.receptions[0].quantite, { id: 200, reference: 'REC-0200', statut: 'confirme', date_creation: PLUS_TARD }))
    return rendre({ reception: CONTRAT.exemple.reception, trop_recu: [], brouillon_annule: true, abimes: [] })
  }
  return rendre({})
}
function brouillon(quantite, champs = {}) {
  return {
    id: 77, reference: 'REC-0077', statut: 'brouillon', created_by_username: 'omar', date_creation: LU, modifiee_le: LU,
    numero_bon: '', abimes: [], autres: [], lignes: [{ id: 901, ligne_commande: 311, quantite }], ...champs,
  }
}

beforeEach(() => {
  localStorage.clear()
  receptions = []
  reseau = 'ok'
  enLigne = true
  compte += 1
  request.mockReset()
  request.mockImplementation(servir)
  get.mockReset()
  get.mockImplementation((url) => {
    const f = /receptions-fournisseur\/(\d+)\/$/.exec(url)
    if (f) return Promise.resolve({ data: structuredClone(fiche(Number(f[1]))) })
    if (url.includes('/receptions-fournisseur/')) return Promise.resolve({ data: { results: structuredClone(receptions) } })
    if (url.includes('/bons-commande-fournisseur/31/')) return Promise.resolve({ data: COMMANDE })
    if (url.includes('/produits/?') || url.endsWith('/produits/')) return Promise.resolve({ data: { results: [{ id: 1, nom: 'Panneau 710' }, { id: 9, nom: 'Câble 6 mm²' }] } })
    return Promise.resolve({ data: { id: Number(/(\d+)\/$/.exec(url)?.[1] ?? 1), nom: 'Panneau 710', prix_achat: 'SECRET', stock_par_emplacement: [] } })
  })
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => enLigne)
})
afterEach(async () => {
  await act(async () => { window.dispatchEvent(new Event('taqinor:auth-logout')) })
  cleanup()
  vi.restoreAllMocks()
})

function monter() {
  const user = { id: compte, username: 'omar', active_company_id: 1 }
  const store = configureStore({ reducer: { auth: () => ({ user, role: 'normal', permissions: ['achats_receptionner'] }) } })
  const sous = document.body.appendChild(document.createElement('div'))
  return render(
    <Provider store={store}><MemoryRouter initialEntries={['/stock/recevoir?commande=31']}>
      <ContexteStock.Provider value={{ placeSousTitre: sous, poserTitre: () => {} }}><Reception /></ContexteStock.Provider>
    </MemoryRouter></Provider>,
  )
}
const champ = () => screen.findByRole('textbox', { name: 'En bon état, Panneau 710' })
const ecrireBon = async (n) => { const c = await champ(); await userEvent.clear(c); await userEvent.type(c, String(n)) }
const bouton = (nom) => screen.getByRole('button', { name: nom })
const garder = () => userEvent.click(bouton('Garder en brouillon'))
const valider = () => userEvent.click(bouton(/^Valider/))
const envois = (methode) => request.mock.calls.map(([c]) => c).filter((c) => c.method === methode)
const pasSurLaCommande = () => screen.findByText(/pas encore sur la commande\./)
const retour = async () => { enLigne = true; reseau = 'ok'; await act(async () => { window.dispatchEvent(new Event('online')) }) }

/* La réponse au « Garder » se perd (le serveur a écrit), puis « Valider » hors ligne. */
async function garderPerduPuisValider(garde, valide) {
  monter()
  if (receptions.length) await waitFor(async () => expect((await champ()).value).toBe('70'))
  await ecrireBon(garde)
  reseau = 'perdu'
  await garder()
  await pasSurLaCommande()
  enLigne = false
  reseau = 'coupe'
  await ecrireBon(valide)
  await valider()
  await screen.findByText('Réception gardée sur cet appareil.')
  await retour()
}
const recus = () => envois('post').filter((c) => c.url.endsWith('/recevoir/'))
async function abandonnerLeRefus() {
  await screen.findByText('Réception refusée par le serveur.')
  await act(() => abandonner(lireEtat().refuses[0].cle))
}

describe('relecture 5', () => {
  it('1. refus abandonné : la commande est relue, 69 reste, « Valider » part en un geste', async () => {
    receptions = [brouillon(70)]
    await garderPerduPuisValider(71, 69)
    await abandonnerLeRefus()
    expect(await screen.findByText('Votre brouillon a été enregistré à 71 entre-temps.')).toBeTruthy()
    expect((await champ()).value).toBe('69')
    await valider()
    await waitFor(() => expect(receptions.some((r) => r.statut === 'confirme')).toBe(true))
    expect(recus().at(-1).data).toMatchObject({ brouillon: 77, modifiee_le_lu: PLUS_TARD, receptions: [{ ligne: 311, quantite: 69 }] })
  })

  it('1. modifié par un collègue : 69 reste, mais « Relire » avant d’écrire', async () => {
    receptions = [brouillon(70)]
    monter()
    await waitFor(async () => expect((await champ()).value).toBe('70'))
    enLigne = false
    reseau = 'coupe'
    await ecrireBon(69)
    await valider()
    await screen.findByText('Réception gardée sur cet appareil.')
    Object.assign(receptions[0], { modifiee_le: PLUS_TARD, lignes: [{ id: 901, ligne_commande: 311, quantite: 40 }] })
    await retour()
    await abandonnerLeRefus()
    expect(await screen.findByRole('button', { name: /^Relire/ })).toBeTruthy()
    expect((await champ()).value).toBe('69')
    expect(bouton(/^Valider/).disabled).toBe(true)
    expect(screen.queryByText(/Votre brouillon a été enregistré/)).toBeNull()
  })

  it('2. création sans réponse puis « Valider » hors ligne : le message de succès propose d’annuler le brouillon', async () => {
    await garderPerduPuisValider(71, 71)
    await screen.findByText(/Votre brouillon REC-0077 est resté ouvert/)
    await userEvent.click(bouton('Annuler le brouillon'))
    await waitFor(() => expect(envois('post').some((c) => c.url.endsWith('/80/annuler/'))).toBe(true))
    expect(screen.queryByRole('button', { name: /^Annuler le brouillon/ })).toBeNull()
  })

  for (const [article, serie] of [['Onduleur Deye 12 kW', true], ['Crochet de toiture', false]]) {
    it(`3. « Garder » ${article} : ${serie ? 'les' : 'pas de'} numéros de série`, async () => {
      const [trop] = CONTRAT.autre_arrive.trop_recu
      get.mockImplementation((url) => {
        if (url.includes('/receptions-fournisseur/')) return Promise.resolve({ data: { results: [] } })
        if (url.includes('/bons-commande-fournisseur/31/')) return Promise.resolve({ data: COMMANDE })
        return Promise.resolve({ data: { id: trop.produit_id, nom: url.includes(`/produits/${trop.produit_id}/`) ? article : 'Panneau 710' } })
      })
      request.mockImplementation(({ url }) => Promise.resolve({ data: url.endsWith('/recevoir/')
        ? { reception: CONTRAT.exemple.reception, trop_recu: [trop], abimes: [] } : {} }))
      monter()
      await ecrireBon(1)
      await valider()
      await userEvent.click(await screen.findByRole('button', { name: 'Garder' }))
      expect(await screen.findByText(/Noté : à garder\./)).toBeTruthy()
      expect(Boolean(screen.queryByText(/numéros de série ne sont pas encore enregistrés au stock/))).toBe(serie)
    })
  }
})
