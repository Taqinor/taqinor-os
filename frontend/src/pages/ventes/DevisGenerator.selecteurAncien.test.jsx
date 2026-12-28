// Lot 93 (G1, après ALEA40) — le générateur ne lit plus tout le portefeuille à l'ouverture : la recherche interroge
// le serveur à la frappe (20 résultats), une fiche choisie est lue par son id, une lecture en échec se relance.
//
// Run : npx vitest run src/pages/ventes/DevisGenerator.selecteurAncien.test.jsx
import { describe, it, expect, vi } from 'vitest'
import { cycleEcran } from '../../test/cycleEcran'
import { act, fireEvent, waitFor } from '@testing-library/react'

import { DATE_FIGEE, monter, attendreStable } from './DevisGeneratorGoldenHarnais'

vi.mock('../../api/crmApi', async () => (await import('../../test/mocksApiDevis.js')).apiAutoMock())
vi.mock('../../api/stockApi', async () => (await import('../../test/mocksApiDevis.js')).apiAutoMock())
vi.mock('../../api/parametresApi', async () => (await import('../../test/mocksApiDevis.js')).apiAutoMock())
vi.mock('../../api/ventesApi', async () => (await import('../../test/mocksApiDevis.js')).apiAutoMock())

// 60 enregistrements, id 60 = le plus récent, id 1 = le plus ancien.
const LEADS = Array.from({ length: 60 }, (_, k) => ({
  id: 60 - k, nom: `Lead${60 - k}`, prenom: '', societe: '', facture_hiver: null,
}))
const CLIENTS = Array.from({ length: 60 }, (_, k) => ({
  id: 60 - k, nom: `Client${60 - k}`, adresse: `Adresse ${60 - k}`, telephone: '',
}))

// Le serveur : `?search=` sur le nom, `page_size` résultats, plus récents d'abord.
const chercher = (items) => (params) => {
  const trouves = items.filter((x) => !params?.search || x.nom.toLowerCase().includes(params.search.toLowerCase()))
  const results = trouves.slice(0, params?.page_size || 50)
  return Promise.resolve({ data: { count: trouves.length, next: null, results } })
}
const parId = (items) => (id) => {
  const trouve = items.find((x) => String(x.id) === String(id))
  return trouve ? Promise.resolve({ data: trouve }) : Promise.reject(Object.assign(new Error('404'), { response: { status: 404 } }))
}

cycleEcran({ date: DATE_FIGEE })

const serveur = ({ crmApi }) => {
  crmApi.getLeads.mockImplementation(chercher(LEADS))
  crmApi.getClients.mockImplementation(chercher(CLIENTS))
  crmApi.getLead.mockImplementation(parId(LEADS))
  crmApi.getClient.mockImplementation(parId(CLIENTS))
}
const lectures = ({ crmApi }) => ['getLeads', 'getClients', 'getLead', 'getClient', 'searchClients']
  .reduce((n, nom) => n + crmApi[nom].mock.calls.length, 0)
const options = () => [...document.querySelectorAll('[role="option"]')].map((o) => o.textContent)
const ouvrir = (id) => act(async () => { fireEvent.click(document.getElementById(id)) })
const taper = (texte) => act(async () => {
  fireEvent.change(document.querySelector('[role="searchbox"]'), { target: { value: texte } })
})
const cliquer = (el) => act(async () => { fireEvent.click(el) })
const bouton = (nom) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === nom)

describe('Lot 93 (G1) — leads et clients du générateur, lus à la demande', () => {
  it('rien n’est lu d’avance ; un lead ancien se trouve à la frappe, une recherche par saisie, 20 au plus', async () => {
    const vue = await monter('/ventes/devis/nouveau', { avant: serveur })
    await attendreStable(vue.container, act)
    expect(lectures(vue)).toBe(0)
    await ouvrir('gen-lead')
    await waitFor(() => expect(options()).toHaveLength(20))
    expect(options().some((o) => o === 'Lead1')).toBe(false)
    await taper('Le')
    await taper('Lead1')
    await waitFor(() => expect(options()).toContain('Lead1'))
    expect(vue.crmApi.getLeads.mock.calls.map(([p]) => p)).toEqual([{ page_size: 20 }, { search: 'Lead1', page_size: 20 }])
    await cliquer([...document.querySelectorAll('[role="option"]')].find((o) => o.textContent === 'Lead1'))
    await attendreStable(vue.container, act)
    expect(document.getElementById('gen-lead').textContent).toContain('Lead1')
    expect(vue.crmApi.getLeads).toHaveBeenCalledTimes(2) // choisir ne relance rien
  }, 60000)

  it('?client= et ?lead= : la fiche est lue par son id, dix lectures au plus', async () => {
    let vue = await monter('/ventes/devis/nouveau?client=1', { avant: serveur })
    await attendreStable(vue.container, act)
    expect(document.getElementById('gen-adresse')?.value).toBe('Adresse 1')
    expect(lectures(vue)).toBe(1)
    vue.unmount()
    // Le client lié et le client de même e-mail se lisent aussi un par un.
    const lie = { ...LEADS[59], client_id: 2, client_nom: 'Client2' }
    vue = await monter('/ventes/devis/nouveau?lead=1', { avant: (apis) => {
      serveur(apis)
      apis.crmApi.getLead.mockImplementation(parId([lie]))
    } })
    await attendreStable(vue.container, act)
    expect(document.getElementById('gen-lead').textContent).toContain('Lead1')
    expect(vue.crmApi.getClient).toHaveBeenCalledWith(2)
    expect(lectures(vue)).toBeLessThanOrEqual(10)
  }, 60000)

  it('une recherche en échec garde la liste affichée et se relance', async () => {
    const vue = await monter('/ventes/devis/nouveau', { avant: serveur })
    await attendreStable(vue.container, act)
    await ouvrir('gen-lead')
    await waitFor(() => expect(options()).toHaveLength(20))
    vue.crmApi.getLeads.mockRejectedValueOnce(Object.assign(new Error('timeout of 20000ms exceeded'), { code: 'ECONNABORTED' }))
    await taper('Lead1')
    await waitFor(() => expect(document.body.textContent).toContain('La recherche n’a pas abouti.'))
    expect(options()).toHaveLength(20)
    await cliquer(bouton('Réessayer'))
    await waitFor(() => expect(options()).toContain('Lead1'))
    expect(document.body.textContent).not.toContain('La recherche n’a pas abouti.')
  }, 60000)

  it('la lecture du lead d’arrivée en échec est dite, puis relancée', async () => {
    const vue = await monter('/ventes/devis/nouveau?lead=1', { avant: (apis) => {
      serveur(apis)
      apis.crmApi.getLead.mockRejectedValueOnce(Object.assign(new Error('timeout of 20000ms exceeded'), { code: 'ECONNABORTED' }))
    } })
    await waitFor(() => expect(document.body.textContent).toContain('Lecture impossible : le lead.'))
    expect(document.body.textContent).not.toContain('Lead introuvable')
    await cliquer(bouton('Réessayer'))
    await attendreStable(vue.container, act)
    expect(document.getElementById('gen-lead').textContent).toContain('Lead1')
    expect(document.body.textContent).not.toContain('Lecture impossible')
  }, 60000)
})
