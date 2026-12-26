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
import RecevoirTelephone from './RecevoirTelephone'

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
let compte = 500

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

function monter(ecran = Reception) {
  const Vue = ecran
  const user = { id: compte, username: 'omar', active_company_id: 1 }
  const store = configureStore({ reducer: { auth: () => ({ user, role: 'normal', permissions: ['achats_receptionner'] }) } })
  const sous = document.body.appendChild(document.createElement('div'))
  return render(
    <Provider store={store}><MemoryRouter initialEntries={['/stock/recevoir?commande=31']}>
      <ContexteStock.Provider value={{ placeSousTitre: sous, poserTitre: () => {} }}><Vue /></ContexteStock.Provider>
    </MemoryRouter></Provider>,
  )
}
const champ = () => screen.findByRole('textbox', { name: 'En bon état, Panneau 710' })
const ecrireBon = async (n) => { const c = await champ(); await userEvent.clear(c); await userEvent.type(c, String(n)) }
const bouton = (nom) => screen.getByRole('button', { name: nom })
const garder = () => userEvent.click(bouton('Garder en brouillon'))
const valider = () => userEvent.click(bouton(/^Valider/))
const envois = (methode) => request.mock.calls.map(([c]) => c).filter((c) => c.method === methode)
const gardeLocale = () => Object.keys(localStorage).filter((k) => k.startsWith('stock-gestes:brouillon:'))
const pasSurLaCommande = () => screen.findByText(/pas encore sur la commande\./)
const retour = async () => { enLigne = true; reseau = 'ok'; await act(async () => { window.dispatchEvent(new Event('online')) }) }

describe('« Garder » sans réseau : sur l’appareil, jamais dans la file', () => {
  for (const [nom, Ecran] of [['bureau', Reception], ['téléphone', RecevoirTelephone]]) {
    it(`${nom} : deux fois hors ligne = un seul brouillon, le dernier nombre`, async () => {
      monter(Ecran)
      await champ()
      enLigne = false
      await ecrireBon(70)
      await garder()
      await screen.findByText('Gardé sur cet appareil, pas encore sur la commande.')
      await ecrireBon(71)
      await garder()
      expect(request).not.toHaveBeenCalled()
      expect(gardeLocale()).toHaveLength(1)
      await retour()
      await waitFor(() => expect(gardeLocale()).toHaveLength(0))
      expect(envois('post')).toHaveLength(1)
      expect(receptions.map((r) => r.lignes[0].quantite)).toEqual([71])
    })
  }

  it('rouvert : la saisie est reprise, l’écran le dit, puis l’enregistre ; aucun prix sur l’appareil', async () => {
    const vue = monter()
    await champ()
    enLigne = false
    await ecrireBon(64)
    await garder()
    await pasSurLaCommande()
    expect(localStorage.getItem(gardeLocale()[0])).not.toMatch(/prix|SECRET/)
    vue.unmount()
    enLigne = true
    reseau = 'coupe' // le serveur ne répond pas : la saisie reste, et l'écran le dit
    monter()
    await screen.findByText('Repris de ce que vous aviez gardé sur cet appareil, pas encore sur la commande.')
    expect((await champ()).value).toBe('64')
    await retour()
    await waitFor(() => expect(receptions.map((r) => r.lignes[0].quantite)).toEqual([64]))
    expect(await screen.findByText(/enregistré sur la commande/)).toBeTruthy()
  })

  it('brouillon existant : 71 puis 72 hors ligne, un seul PATCH de 72', async () => {
    receptions = [brouillon(70)]
    monter()
    await champ()
    enLigne = false
    await ecrireBon(71)
    await garder()
    await ecrireBon(72)
    await garder()
    await retour()
    await waitFor(() => expect(receptions[0].lignes[0].quantite).toBe(72))
    expect(envois('patch')).toHaveLength(1)
    expect(envois('post')).toHaveLength(0)
  })

  it('réponse perdue puis autre nombre : le 409 contre soi-même se résout sans retaper', async () => {
    receptions = [brouillon(70)]
    monter()
    await ecrireBon(71)
    reseau = 'perdu'
    await garder()
    await pasSurLaCommande()
    reseau = 'ok'
    await ecrireBon(72)
    await garder()
    await waitFor(() => expect(receptions[0].lignes[0].quantite).toBe(72))
    expect(screen.queryByText(REFUS_409)).toBeNull()
    expect((await champ()).value).toBe('72')
    expect(gardeLocale()).toHaveLength(0)
  })

  it('création restée sans réponse : on relit avant de créer, jamais deux brouillons', async () => {
    monter()
    await ecrireBon(71)
    reseau = 'perdu'
    await garder()
    await pasSurLaCommande()
    reseau = 'ok'
    await ecrireBon(72)
    await garder()
    await waitFor(() => expect(receptions[0].lignes[0].quantite).toBe(72))
    expect(receptions).toHaveLength(1)
    expect(envois('post')).toHaveLength(1)
  })

  it('un collègue a modifié entre-temps : rien n’est écrasé, c’est dit', async () => {
    receptions = [brouillon(70)]
    monter()
    await ecrireBon(71)
    Object.assign(receptions[0], { modifiee_le: PLUS_TARD, lignes: [{ id: 901, ligne_commande: 311, quantite: 40 }] })
    await garder()
    await screen.findByText(REFUS_409)
    expect(receptions[0].lignes[0].quantite).toBe(40)
  })

  it('« Valider » hors ligne part dans la file avec le brouillon, et efface la saisie de l’appareil', async () => {
    receptions = [brouillon(70)]
    monter()
    await champ()
    enLigne = false
    await ecrireBon(71)
    await garder()
    await pasSurLaCommande()
    reseau = 'coupe'
    await valider()
    await screen.findByText('Réception gardée sur cet appareil.')
    expect(gardeLocale()).toHaveLength(0)
    await retour()
    await waitFor(() => expect(envois('post').length).toBeGreaterThan(1)) // l'essai hors ligne, puis celui qui passe
    expect(envois('post').filter((c) => !c.url.endsWith('/recevoir/'))).toHaveLength(0)
    expect(envois('post').at(-1).data).toMatchObject({ brouillon: 77, modifiee_le_lu: LU, receptions: [{ ligne: 311, quantite: 71 }] })
  })

  it('la déconnexion vide la saisie gardée (préfixe `stock-gestes:`)', async () => {
    const { PREFIXES_VIDES_A_LA_DECONNEXION } = await import('../../../providers/session-bridge')
    monter()
    enLigne = false
    await ecrireBon(3)
    await garder()
    expect(PREFIXES_VIDES_A_LA_DECONNEXION.some((p) => gardeLocale()[0].startsWith(p))).toBe(true)
  })
})

describe('le reste', () => {
  it('2. recevoir envoie `modifiee_le_lu` tel que servi ; 409 : dit, et « Relire »', async () => {
    receptions = [brouillon(70)]
    monter()
    await champ()
    Object.assign(receptions[0], { modifiee_le: PLUS_TARD })
    await valider()
    expect(envois('post')[0].data).toMatchObject({ brouillon: 77, modifiee_le_lu: LU })
    await screen.findByText(REFUS_409)
    expect(bouton(/^Relire/)).toBeTruthy()
  })

  for (const [nom, Ecran] of [['bureau', Reception], ['téléphone', RecevoirTelephone]]) {
    it(`4. ${nom} : un article non commandé seul n'est pas accepté, hors ligne compris`, async () => {
      monter(Ecran)
      await champ()
      enLigne = false
      await userEvent.click(bouton('Autre chose est arrivé'))
      await userEvent.type(screen.getByRole('searchbox'), 'câble')
      await userEvent.click(await screen.findByRole('button', { name: /Câble 6 mm²/ }))
      await userEvent.type(screen.getByRole('textbox', { name: 'Quantité arrivée, Câble 6 mm²' }), '2')
      expect(screen.getByText(/au moins un article de la commande/)).toBeTruthy()
      expect(bouton(/^Valider/).disabled).toBe(true)
      await ecrireBon(1)
      expect(bouton(/^Valider/).disabled).toBe(false)
    })
  }

  it('5. la recherche montre les articles de la commande éteints, « Déjà sur la commande »', async () => {
    monter()
    await champ()
    await userEvent.click(bouton('Autre chose est arrivé'))
    await userEvent.type(screen.getByRole('searchbox'), 'a')
    const deja = await screen.findByRole('button', { name: /Panneau 710.*Déjà sur la commande/ })
    expect(deja.disabled).toBe(true)
    expect(screen.getByRole('button', { name: /Câble 6 mm²/ }).disabled).toBe(false)
  })

  it('6. « Relire » remet le champ à la valeur relue, sans « 1.5 » resté affiché', async () => {
    receptions = [brouillon(50)]
    monter()
    await waitFor(async () => expect((await champ()).value).toBe('50'))
    Object.assign(receptions[0], { modifiee_le: PLUS_TARD })
    await valider()
    await screen.findByText(REFUS_409)
    await ecrireBon('1.5')
    await userEvent.click(bouton(/^Relire/))
    await waitFor(async () => expect((await champ()).value).toBe('50'))
    expect(screen.queryByText('Un nombre entier seulement')).toBeNull()
  })

  it('« Garder » un article non commandé dit que ses numéros de série ne sont pas au stock', async () => {
    const [trop] = CONTRAT.autre_arrive.trop_recu
    request.mockImplementation(({ url }) => Promise.resolve({ data: url.endsWith('/recevoir/')
      ? { reception: CONTRAT.exemple.reception, trop_recu: [trop], abimes: [] } : {} }))
    monter()
    await ecrireBon(1)
    await valider()
    await userEvent.click(await screen.findByRole('button', { name: 'Garder' }))
    expect(await screen.findByText(/numéros de série ne sont pas encore enregistrés au stock/)).toBeTruthy()
  })
})
