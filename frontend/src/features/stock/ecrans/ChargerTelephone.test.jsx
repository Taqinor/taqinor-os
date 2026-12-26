/* global process */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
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

const coupe = () => Promise.reject(new Error('Network Error'))
const saisir = async (nom, texte) => { const c = screen.getByRole('textbox', { name: nom }); await userEvent.clear(c); await userEvent.type(c, texte) }
const mettre = async (article, n) => {
  await userEvent.click(await screen.findByRole('button', { name: new RegExp(`^Quantité de ${article}`) }))
  await saisir('Quantité', n)
}

function ouvrir(adresse = '/?chantier=41') {
  const store = configureStore({ reducer: { auth: (s = { user: { id: 7, active_company_id: 1 } }) => s } })
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[adresse]}>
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

  it('au-delà du besoin du chantier, le titre le dit et « quand même » reste possible', async () => {
    const refus = gestes.exemple_409_depassement_du_besoin
    api.request.mockRejectedValueOnce({ response: { status: 409, data: refus, headers: {} } })
    ouvrir()
    await userEvent.click(await bouton())
    expect(await screen.findByText(refus.lignes[0].message)).toBeInTheDocument()
    expect(screen.getByText('Plus que le besoin du chantier')).toBeInTheDocument()
    expect(screen.queryByText('Plus que le disponible')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Charger quand même' }))
    await waitFor(() => expect(envois()).toHaveLength(2))
    expect(envois()[1].data.accepter_depassement).toBe(true)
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

  it.each([
    ['plusieurs', 'Deux camionnettes sont possibles : choisissez celle qui part.'],
    ['aucune', `Pas de camionnette désignée pour ${aCharger.exemple.equipe} : choisissez celle qui part.`],
  ])('camionnette_raison « %s » : la phrase dit laquelle des deux', async (raison, phrase) => {
    expect(Object.keys(aCharger.exemple)).toContain('camionnette_raison')
    liste.camionnette = null
    liste.camionnette_raison = raison
    ouvrir()
    expect(await screen.findByText(phrase)).toBeInTheDocument()
  })

  it('fermer, rouvrir, second appui = un seul chargement', async () => {
    api.request.mockImplementation(coupe)
    ouvrir()
    await userEvent.click(await bouton())
    expect(await screen.findByText('Chargement gardé · 1 article')).toBeInTheDocument()
    cleanup()
    ouvrir()
    expect(await screen.findByText('Déjà fait, en attente d’envoi')).toBeInTheDocument()
    expect(await bouton()).toBeDisabled()
    expect(new Set(cles()).size).toBe(1)
  })

  it('la clé survit à la fermeture : même contenu, même clé', async () => {
    api.request.mockRejectedValueOnce({ response: { status: 400, data: { detail: 'Camionnette fermée.' }, headers: {} } })
    ouvrir()
    await userEvent.click(await bouton())
    expect(await screen.findByRole('alert')).toHaveTextContent('Camionnette fermée.')
    cleanup()
    expect(localStorage.getItem('stock-l5:charger:7:c41:cles')).toContain(cles()[0])
  })

  it('refusé au retour du réseau : « Passer quand même », jamais « Camionnette chargée »', async () => {
    api.request.mockImplementationOnce(coupe)
      .mockRejectedValueOnce({ response: { status: 409, data: gestes.exemple_409_depassement, headers: {} } })
    ouvrir()
    await userEvent.click(await bouton())
    await screen.findByText('Chargement gardé · 1 article')
    act(() => { window.dispatchEvent(new Event('online')) })
    const passer = await screen.findByRole('button', { name: /^Passer quand même/ })
    expect(screen.getByText('Envoi refusé')).toBeInTheDocument()
    expect(screen.queryByText(/Camionnette chargée/)).not.toBeInTheDocument()
    await userEvent.click(passer)
    await waitFor(() => expect(envois()).toHaveLength(3))
    expect(envois()[2].data.accepter_depassement).toBe(true)
    expect(cles()[2]).toBe(cles()[0])
  })

  it('une annulation gardée n’est pas « Annulé » ; elle le devient une fois partie', async () => {
    ouvrir()
    await userEvent.click(await bouton())
    const annuler = await screen.findByRole('button', { name: 'Annuler' })
    api.request.mockImplementationOnce(coupe)
    await userEvent.click(annuler)
    expect(await screen.findByText('Annulation gardée')).toBeInTheDocument()
    expect(screen.queryByText('Annulé')).not.toBeInTheDocument()
    act(() => { window.dispatchEvent(new Event('online')) })
    expect(await screen.findByText('Annulé')).toBeInTheDocument()
  })

  it('une marque « Prêt » restée en file se voit après rechargement, et la liste se relit quand elle part', async () => {
    liste.lignes.forEach((l) => { l.pret = false })
    api.request.mockImplementation(coupe)
    ouvrir()
    await userEvent.click((await screen.findAllByRole('button', { name: / : Pas encore$/ }))[0])
    cleanup()
    ouvrir()
    expect(await screen.findByText(/^1 prêt sur/)).toBeInTheDocument()
    const lues = () => api.get.mock.calls.filter(([u]) => u.includes('a-charger')).length
    const avant = lues()
    liste.lignes[0].pret = true
    api.request.mockImplementation(() => Promise.resolve({ data: {} }))
    act(() => { window.dispatchEvent(new Event('online')) })
    await waitFor(() => expect(lues()).toBeGreaterThan(avant))
    expect(await screen.findByText(/^1 prêt sur/)).toBeInTheDocument()
  })

  it('dit ce qui manque', async () => {
    Object.assign(liste.lignes[0], { au_depot: 0, reste_au_depot_apres: 0, manque: 1 })
    ouvrir()
    expect(await screen.findByText('il en manque 1')).toBeInTheDocument()
  })

  it('un article ajouté montre le code de son unité, pas son identifiant', async () => {
    const cable = { id: 99, nom: 'Câble 6 mm²', unite: 2, unite_stock: 'm', stock_par_emplacement: [{ is_principal: true, quantite: '600' }] }
    api.get.mockImplementation((url) => (url.includes('produits') ? Promise.resolve({ data: { count: 1, results: [cable] } }) : servir(url)))
    ouvrir()
    await userEvent.click(await screen.findByRole('button', { name: 'Chercher par nom' }))
    await userEvent.type(screen.getByRole('searchbox'), 'cab')
    await userEvent.click(await screen.findByRole('button', { name: 'Câble 6 mm²' }))
    expect(screen.getByText('599 m au dépôt après')).toBeInTheDocument()
  })

  it('une pièce se compte en entiers, et la correction non partie reste', async () => {
    ouvrir()
    await mettre('Huawei', '2.5')
    expect(screen.getByText('Un nombre entier seulement')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Garder cette quantité' })).toBeDisabled()
    await saisir('Quantité', '2')
    await userEvent.click(screen.getByRole('button', { name: 'Garder cette quantité' }))
    await userEvent.click(await bouton())
    await screen.findByText('Camionnette chargée · 1 article')
    expect(JSON.parse(localStorage.getItem('stock-l5:charger:7:c41')).qtes).toEqual({ 9: 2 })
  })

  it('« Continuer sans numéro » laisse « à compléter »', async () => {
    ouvrir()
    await userEvent.click(await screen.findByRole('button', { name: 'Sans scanner' }))
    await userEvent.click(screen.getByRole('button', { name: 'Continuer sans numéro' }))
    expect(screen.getByText('à compléter')).toBeInTheDocument()
  })

  it('deux pièces, deux numéros de série', async () => {
    ouvrir()
    await mettre('Huawei', '2')
    await userEvent.click(screen.getByRole('button', { name: 'Garder cette quantité' }))
    for (const numero of ['SN-1', 'SN-2']) {
      await userEvent.click(screen.getByRole('button', { name: 'Sans scanner' }))
      await userEvent.type(screen.getByRole('textbox', { name: 'Taper le numéro' }), numero)
      await userEvent.click(screen.getByRole('button', { name: 'Garder ce numéro' }))
    }
    expect(screen.getByText('2 sur 2')).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: /^Charger 2 articles/ }))
    await screen.findByText('Camionnette chargée · 2 articles')
    expect(envois()[0].data.lignes[1].numeros_serie).toEqual(['SN-1', 'SN-2'])
  })

  it('parti au retour du réseau, le même geste redit ensuite est un NOUVEAU chargement', async () => {
    api.request.mockImplementation(coupe)
    ouvrir()
    await userEvent.click(await bouton())
    expect(await screen.findByText('Chargement gardé · 1 article')).toBeInTheDocument()
    cleanup()
    ouvrir()
    expect(await screen.findByText('Déjà fait, en attente d’envoi')).toBeInTheDocument()
    const premiere = cles()[0]
    api.request.mockImplementation(() => Promise.resolve({ data: clone(gestes.exemple) }))
    act(() => { window.dispatchEvent(new Event('online')) })
    await waitFor(() => expect(screen.queryByText('Déjà fait, en attente d’envoi')).not.toBeInTheDocument())
    const avant = envois().length
    await userEvent.click(await bouton())
    await waitFor(() => expect(envois()).toHaveLength(avant + 1))
    expect(cles().at(-1)).not.toBe(premiere)
  })

  it('écran quitté pendant l’envoi puis refusé : le refus reste, avec « Passer quand même »', async () => {
    let refuser
    api.request.mockImplementation(() => new Promise((_ok, ko) => { refuser = ko }))
    ouvrir()
    await userEvent.click(await bouton())
    await waitFor(() => expect(envois()).toHaveLength(1))
    cleanup()
    await act(async () => { refuser({ response: { status: 409, data: gestes.exemple_409_depassement, headers: {} } }) })
    ouvrir()
    expect(await screen.findByRole('button', { name: /^Passer quand même/ })).toBeInTheDocument()
    expect(await bouton()).toBeDisabled()
  })

  it('hors ligne, un geste gardé ne bloque pas les autres articles', async () => {
    api.request.mockImplementation(coupe)
    ouvrir()
    await userEvent.click(await bouton())
    expect(await screen.findByText('Chargement gardé · 1 article')).toBeInTheDocument()
    cleanup()
    ouvrir()
    await userEvent.click(await screen.findByRole('button', { name: /Huawei.* : Pas encore/ }))
    expect(screen.getByText('Déjà fait')).toBeInTheDocument()
    await userEvent.click(await bouton())
    expect(await screen.findByText('Chargement gardé · 1 article')).toBeInTheDocument()
    cleanup()
    ouvrir()
    expect(await screen.findByText('Déjà fait, en attente d’envoi')).toBeInTheDocument()
    expect(screen.getAllByText('Déjà fait')).toHaveLength(2)
  })

  const COFFRET = { id: 55, nom: 'Coffret DC', unite: 1, unite_stock: 'u' }
  /* Un coffret ajouté à la main, « Charger » sur réseau lent ; rend la fonction qui fait répondre le serveur. */
  const chargerUnCoffret = async () => {
    let repondre
    api.get.mockImplementation((url) => (url.endsWith('/produits/') ? Promise.resolve({ data: { results: [COFFRET] } }) : servir(url)))
    api.request.mockImplementation(() => new Promise((ok) => { repondre = ok }))
    ouvrir('/?reserve=3')
    await userEvent.click(await screen.findByRole('button', { name: 'Chercher par nom' }))
    await userEvent.type(screen.getByRole('searchbox'), 'coffret')
    await userEvent.click(await screen.findByRole('button', { name: 'Coffret DC' }))
    await userEvent.click(await bouton())
    await waitFor(() => expect(envois()).toHaveLength(1))
    return () => act(async () => { repondre({ data: clone(gestes.exemple) }) })
  }
  const vide = async () => expect(await screen.findByText('Ajoutez les articles à mettre dans la camionnette.')).toBeInTheDocument()

  it('écran quitté pendant l’envoi : l’article ajouté et compté n’est pas reproposé', async () => {
    const repondre = await chargerUnCoffret()
    cleanup()
    await repondre()
    ouvrir('/?reserve=3')
    await vide()
  })

  it('page rechargée pendant l’envoi : l’article ajouté et compté n’est pas reproposé', async () => {
    const repondre = await chargerUnCoffret()
    const telephone = Object.entries({ ...localStorage }).filter(([k]) => k.startsWith('stock-l5:charger:'))
    await repondre()
    cleanup()
    localStorage.clear() // la page rechargée retrouve le brouillon et la clé ; l'envoi, lui, est parti
    telephone.forEach(([k, v]) => localStorage.setItem(k, v))
    ouvrir('/?reserve=3')
    await vide()
  })
})

describe('Charger : rejeu contre un vrai serveur', () => {
  const PHRASE = '2 mis de côté, 69 seulement peuvent partir.'

  it('la raison du refus a sa place à elle, et la ligne ne contredit pas le serveur', async () => {
    Object.assign(liste.lignes[0], { manque: 3, reste_au_depot_apres: -3 })
    api.request.mockRejectedValueOnce({ response: { status: 400, data: { detail: PHRASE, lignes: [{ produit_id: gestes.corps.lignes[0].produit, message: PHRASE }] }, headers: {} } })
    ouvrir()
    expect(await screen.findByText('il en manque 3')).toBeInTheDocument()
    await userEvent.click(await bouton())
    expect((await screen.findByRole('alert')).closest('.st-cha__pied')).toHaveClass('st-cha__pied--alerte')
    expect(screen.queryByText('il en manque 3')).toBeNull()
    expect(screen.getAllByText(PHRASE)).toHaveLength(2)
    // jsdom ne met rien en page : en refus, le pied s'empile, la phrase ne passe plus sous le bouton.
    const css = readFileSync(resolve(process.cwd(), 'src/styles/stock/85-charger-telephone-l5.css'), 'utf8')
    expect(css).toMatch(/\.st-cha__pied--alerte \{[^}]*height: auto;[^}]*flex-direction: column;/)
  })

  it('l’envoi passé, le titre « Chargement gardé » disparaît', async () => {
    api.request.mockImplementationOnce(coupe)
    ouvrir()
    await userEvent.click(await bouton())
    await screen.findByText('Chargement gardé · 1 article')
    act(() => { window.dispatchEvent(new Event('online')) })
    expect(await screen.findByText('Plus rien en attente')).toBeInTheDocument()
    expect(screen.queryByText('Chargement gardé · 1 article')).toBeNull()
  })
})

describe('Charger la camionnette — un numéro refusé', () => {
  it('met la phrase du serveur sur la ligne de l’article désigné et montre le numéro fautif', async () => {
    const body = gestes.refus_de_numero.etat_409
    liste.lignes = [{ ...liste.lignes[0], produit_id: body.produit, pret: true, quantite: 1, numeros_serie: [body.numero] }]
    api.request.mockImplementation((c) => (c.url.endsWith('/gestes/charger/')
      ? Promise.reject(Object.assign(new Error('409'), { response: { status: 409, data: body } }))
      : Promise.resolve({ data: {} })))
    ouvrir()
    await userEvent.click(await screen.findByRole('button', { name: 'Sans scanner' }))
    await saisir('Taper le numéro', body.numero)
    await userEvent.click(screen.getByRole('button', { name: 'Garder ce numéro' }))
    await userEvent.click(await bouton())
    expect((await screen.findByText(body.detail)).closest('li')).not.toBeNull()
    expect(screen.getByText("Rien n'est parti : voyez l'article en cause.")).toBeInTheDocument()
    expect(screen.getByText(body.numero, { selector: '.st-cha__fautif' })).toBeInTheDocument()
  })
})
