import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'

/* K13 — la file du téléphone. Seul le transport (`api.request`) est simulé ; file, magasin et composant sont réels.
   « Fermer l'appli » = démonter puis recharger les modules : il ne reste que ce qui est écrit sur le téléphone. */
const request = vi.fn()
vi.mock('../../../api/axios', () => ({ default: { request: (...a) => request(...a), get: vi.fn() } }))

const CLE_MAGASIN = 'taqinor-field-outbox:module:stock-gestes'
const PANNE = Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' })
const refus = (status, data) => Object.assign(new Error(`HTTP ${status}`), { response: { status, data, headers: {} } })
const parti = (config) => Promise.resolve({ data: { url: config.url } })
const sortie = (n, plus = {}) => ({ titre: `Sortie ${n}`, url: `/stock/gestes/${n}/`, corps: { n }, cle: `cle-${n}`, ...plus })
const surTelephone = () => JSON.parse(localStorage.getItem(CLE_MAGASIN) || '[]')
const envois = () => request.mock.calls.map(([c]) => [c.url, c.headers['Idempotency-Key']])
const reseau = (oui) => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(oui)
  return act(async () => { window.dispatchEvent(new Event(oui ? 'online' : 'offline')) })
}
const magasinDe = (id, societe = 1) => configureStore({
  reducer: { auth: (s = { user: id ? { id, active_company_id: societe } : null }, a) => (a.type === 'qui' ? { user: a.user } : s) },
})

let api
let ecouteurs = []
for (const cible of [window, document]) {
  const poser = cible.addEventListener.bind(cible)
  cible.addEventListener = (...a) => { ecouteurs.push([cible, a]); poser(...a) }
}
/** Ferme la page : plus d'écran, et ses écouteurs de fenêtre meurent avec elle. */
function fermer() {
  cleanup()
  ecouteurs.forEach(([cible, a]) => cible.removeEventListener(...a))
  ecouteurs = []
}
async function ouvrir(store = magasinDe(7)) {
  vi.resetModules() // une page neuve : aucune mémoire de l'ancienne
  const { default: useEnvois } = await import('./useEnvois')
  const { EtatEnvoi } = await import('./Pieces')
  function Ecran() { api = useEnvois(); return <EtatEnvoi /> }
  render(<Provider store={store}><Ecran /></Provider>)
  await act(async () => {})
  return store
}
const envoyer = async (geste) => {
  let r
  await act(async () => { r = await api.envoyer(geste).catch((err) => ({ err })) })
  return r
}

beforeEach(() => { localStorage.clear(); request.mockReset(); request.mockImplementation(parti); vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true) })
afterEach(async () => {
  await act(async () => { window.dispatchEvent(new Event('taqinor:auth-logout')) }) // arrête aussi les minuteries
  fermer()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('envoi direct', () => {
  it('rend la réponse du serveur et ne laisse rien sur le téléphone', async () => {
    await ouvrir()
    expect(await envoyer(sortie(1))).toEqual({ etat: 'envoye', donnees: { url: '/stock/gestes/1/' } })
    expect(surTelephone()).toEqual([])
    expect(screen.getByRole('status')).toHaveTextContent('Tout est envoyé')
  })

  it('le geste est écrit sur le téléphone AVANT la réponse', async () => {
    let repondre
    request.mockImplementation(() => new Promise((ok) => { repondre = ok }))
    await ouvrir()
    let p
    await act(async () => { p = api.envoyer(sortie(1)) })
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1))
    expect(surTelephone().map((o) => o.client_op_id)).toEqual(['cle-1'])
    await act(async () => { repondre({ data: 1 }); await p })
    expect(surTelephone()).toEqual([])
  })

  it('un refus 4xx est levé tel quel, rien n’est gardé, et la même clé peut repartir corrigée', async () => {
    await ouvrir()
    const err = refus(409, { detail: 'Un article dépasse.', code: 'depassement', lignes: [] })
    request.mockRejectedValueOnce(err)
    expect((await envoyer(sortie(1))).err).toBe(err)
    expect(surTelephone()).toEqual([])
    expect((await envoyer(sortie(1, { corps: { n: 1, accepter_depassement: true } }))).etat).toBe('envoye')
    expect(request.mock.calls[1][0].data.accepter_depassement).toBe(true)
  })

  it('double appui : un seul envoi', async () => {
    await ouvrir()
    await act(async () => { await Promise.all([api.envoyer(sortie(1)), api.envoyer(sortie(1))]) })
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('mémoire du téléphone pleine : la panne est levée, jamais « gardé » à tort', async () => {
    await ouvrir()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota') })
    request.mockRejectedValue(PANNE)
    expect((await envoyer(sortie(1))).err).toBe(PANNE)
  })
})

describe('sans réseau', () => {
  it('un écran rouvert sait quel geste attend déjà', async () => {
    await ouvrir()
    await reseau(false)
    request.mockRejectedValue(PANNE)
    await envoyer(sortie(4))
    fermer()
    await ouvrir()
    await waitFor(() => expect(api.gardes).toEqual([{ cle: 'cle-4', titre: 'Sortie 4', url: '/stock/gestes/4/', corps: { n: 4 } }]))
  })

  it('un geste non gardable lève la panne et ne laisse rien sur le téléphone', async () => {
    await ouvrir()
    request.mockRejectedValue(PANNE)
    const { err } = await envoyer(sortie(1, { gardable: false }))
    expect(err).toBe(PANNE)
    expect(surTelephone()).toEqual([])
    expect(envois()).toEqual([['/stock/gestes/1/', 'cle-1']])
  })

  it('garde, le dit, et repart au retour du réseau dans l’ordre avec les clés d’origine', async () => {
    await ouvrir()
    await reseau(false)
    request.mockRejectedValue(PANNE)
    for (const n of [1, 2, 3]) expect(await envoyer(sortie(n))).toEqual({ etat: 'garde' })
    expect(screen.getByRole('status')).toHaveTextContent('Sans réseau : gardé sur le téléphone')
    request.mockReset()
    request.mockImplementation(parti)
    await reseau(true)
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Tout est envoyé'))
    expect(envois()).toEqual([1, 2, 3].map((n) => [`/stock/gestes/${n}/`, `cle-${n}`]))
    expect(surTelephone()).toEqual([])
  })

  it('appli fermée puis rouverte : rien n’est perdu, même clé', async () => {
    await ouvrir()
    await reseau(false)
    request.mockRejectedValue(PANNE)
    await envoyer(sortie(1))
    fermer()
    request.mockReset()
    request.mockImplementation(parti)
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
    await ouvrir()
    await waitFor(() => expect(surTelephone()).toEqual([]))
    expect(envois()).toEqual([['/stock/gestes/1/', 'cle-1']])
  })

  it.each([[503, {}], [401, {}], [409, { code: 'idempotency_en_cours', detail: 'En cours' }]])('HTTP %s : gardé, et le geste suivant attend derrière', async (status, data) => {
    await ouvrir()
    request.mockRejectedValue(refus(status, data))
    for (let i = 0; i < 5; i += 1) expect(await envoyer(sortie(i))).toEqual({ etat: 'garde' })
    expect(new Set(envois().map(([, cle]) => cle))).toEqual(new Set(['cle-0'])) // l'ordre tient, jamais marqué refusé
    expect(screen.getByRole('status')).toHaveTextContent('5 à envoyer')
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('réessaie seul, de plus en plus tard', async () => {
    await ouvrir()
    vi.useFakeTimers()
    request.mockRejectedValue(refus(503, {}))
    await envoyer(sortie(1))
    const apres = async (s) => { await act(async () => { await vi.advanceTimersByTimeAsync(s * 1000) }); return request.mock.calls.length }
    expect([await apres(14), await apres(2), await apres(20), await apres(12)]).toEqual([1, 2, 2, 3])
  })
})

describe('refus au rejeu', () => {
  const garderPuisRefuser = async () => {
    await ouvrir()
    request.mockRejectedValue(PANNE)
    await envoyer(sortie(1))
    await envoyer(sortie(2))
    request.mockReset()
    request.mockImplementation((c) => (c.url.includes('/1/') ? Promise.reject(refus(409, { detail: 'Il n’en reste qu’un de libre.' })) : parti(c)))
    await reseau(true)
    await screen.findByText('Il n’en reste qu’un de libre.')
  }

  it('reste visible avec sa phrase sans retenir les suivants ; « Réessayer » repart avec la même clé', async () => {
    await garderPuisRefuser()
    expect(envois().map(([, c]) => c)).toEqual(['cle-1', 'cle-2'])
    expect(screen.getByText('Refusé : Sortie 1')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('1 à envoyer')
    await reseau(true) // un refusé ne repart jamais seul
    expect(request).toHaveBeenCalledTimes(2)
    request.mockImplementation(parti)
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer : Sortie 1' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Tout est envoyé'))
    expect(envois().at(-1)).toEqual(['/stock/gestes/1/', 'cle-1'])
  })

  it('« Abandonner » demande confirmation ; annuler garde le geste', async () => {
    await garderPuisRefuser()
    await userEvent.click(screen.getByRole('button', { name: 'Abandonner : Sortie 1' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Annuler' }))
    expect(surTelephone()).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Abandonner : Sortie 1' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Abandonner' }))
    await waitFor(() => expect(surTelephone()).toEqual([]))
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('parti sans réponse depuis plus d’un jour : pas de rejeu seul (le serveur a oublié la clé)', async () => {
    await ouvrir()
    request.mockRejectedValue(PANNE)
    await envoyer(sortie(1))
    fermer()
    localStorage.setItem(CLE_MAGASIN, JSON.stringify(surTelephone().map((o) => ({ ...o, essaye_le: o.essaye_le - 24 * 3600 * 1000 }))))
    request.mockReset()
    await ouvrir()
    expect(await screen.findByText(/Parti il y a plus d'un jour/)).toBeInTheDocument()
    expect(request).not.toHaveBeenCalled()
  })
})

describe('comptes et onglets', () => {
  it('le geste d’un autre compte n’est ni envoyé ni montré, puis repart pour le sien', async () => {
    await ouvrir(magasinDe(7))
    request.mockRejectedValue(PANNE)
    await envoyer(sortie(1))
    fermer()
    request.mockReset()
    request.mockImplementation(parti)
    const store = await ouvrir(magasinDe(8))
    await reseau(true)
    expect(screen.getByRole('status')).toHaveTextContent('Tout est envoyé')
    expect(request).not.toHaveBeenCalled()
    expect(surTelephone()).toHaveLength(1)
    await act(async () => { store.dispatch({ type: 'qui', user: { id: 7, active_company_id: 1 } }) })
    await waitFor(() => expect(envois()).toEqual([['/stock/gestes/1/', 'cle-1']]))
  })

  it('la déconnexion vide la file', async () => {
    await ouvrir()
    request.mockRejectedValue(PANNE)
    await envoyer(sortie(1))
    await act(async () => { window.dispatchEvent(new Event('taqinor:auth-logout')) })
    await waitFor(() => expect(surTelephone()).toEqual([]))
    expect(screen.getByRole('status')).toHaveTextContent('Tout est envoyé')
  })

  it('deux onglets : un seul envoi du même geste', async () => {
    let suite = Promise.resolve()
    const locks = { request: (_, fn) => { const p = suite.then(fn); suite = p.catch(() => {}); return p } }
    Object.defineProperty(navigator, 'locks', { value: locks, configurable: true })
    try {
      await ouvrir()
      const premier = api
      request.mockRejectedValue(PANNE)
      await act(async () => { await premier.envoyer(sortie(1)) })
      request.mockReset()
      request.mockImplementation((c) => new Promise((ok) => { setTimeout(() => ok({ data: c.url }), 20) }))
      await ouvrir() // second onglet, même téléphone ; il envoie en s'ouvrant
      await act(async () => { await Promise.all([premier.rejouer(), api.rejouer()]) })
      await waitFor(() => expect(surTelephone()).toEqual([]))
      expect(request).toHaveBeenCalledTimes(1)
    } finally { delete navigator.locks }
  })
})
