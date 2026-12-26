import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { AUTH_LOGOUT_EVENT } from '../../../providers/session-bridge'
import { lectures } from '../commun/api'
import { ajouter, deux, monter, preparer } from '../../../test/mouvementsStockHarness'
import { envoyer, file } from '../../../test/mouvementsStockMocks'

vi.mock('../../pwa/BarcodeScanner', async () => (await import('../../../test/mouvementsStockMocks')).scanner)
vi.mock('../../../api/stockApi', async () => (await import('../../../test/mouvementsStockMocks')).stockApi)
vi.mock('../commun/useEnvois', async () => (await import('../../../test/mouvementsStockMocks')).envois)
vi.mock('../commun/api', async (original) => (await import('../../../test/mouvementsStockMocks')).api(original))

beforeEach(preparer)

/* Relecture 2 : la clé survit à l'écran, le même geste ne compte pas deux fois. */
describe('Mouvements — envoi resté sans réponse', () => {
  const CASSE = '/stock/mouvements?geste=casse&article=1'
  const casse = () => screen.findByRole('button', { name: 'Déclarer la casse' })
  const appuyer = async (bouton) => {
    await waitFor(() => expect(bouton.disabled).toBe(false))
    const n = envoyer.mock.calls.length
    fireEvent.click(bouton)
    await waitFor(() => expect(envoyer.mock.calls.length).toBeGreaterThan(n))
  }
  const cle = (i) => envoyer.mock.calls[i][0].cle

  it('casse : réponse perdue, panneau rouvert, le renvoi garde sa clé et le dit ; jamais mise en attente', async () => {
    deux()
    envoyer.mockRejectedValueOnce(new Error('coupé'))
    const premier = monter(CASSE)
    await appuyer(await casse())
    await screen.findByRole('alert')
    premier.unmount()
    monter(CASSE)
    await casse()
    expect(await screen.findByText(/Un envoi précédent est resté sans réponse\. Le renvoyer/)).toBeTruthy()
    await appuyer(await casse())
    expect(cle(1)).toBe(cle(0))
    expect(envoyer.mock.calls[0][0].gardable).toBe(false)
  })

  it('après une réponse (réussite ou refus 4xx), le même geste voulu porte une clé neuve', async () => {
    deux()
    envoyer.mockRejectedValueOnce({ response: { status: 409, data: { detail: 'Non.' } } })
    for (let i = 0; i < 3; i += 1) {
      const vue = monter(CASSE)
      await appuyer(await casse())
      await waitFor(() => expect(screen.queryByRole('status') || screen.queryByRole('alert')).toBeTruthy())
      vue.unmount()
    }
    expect(new Set([cle(0), cle(1), cle(2)]).size).toBe(3)
  })

  it('la déconnexion efface les clés gardées', async () => {
    deux()
    envoyer.mockRejectedValueOnce(new Error('coupé'))
    monter(CASSE)
    await appuyer(await casse())
    await screen.findByRole('alert')
    expect(Object.keys(localStorage).some((k) => k.startsWith('stock-gestes:'))).toBe(true)
    window.dispatchEvent(new Event(AUTH_LOGOUT_EVENT))
    expect(Object.keys(localStorage).some((k) => k.startsWith('stock-gestes:'))).toBe(false)
  })

  it('chargement qui attend : dit et bloqué au retour sur le même chantier', async () => {
    file.gardes = [{ cle: 'k', url: '/stock/gestes/charger/', corps: { installation: 41 } }]
    monter('/stock/mouvements?geste=charger&chantier=41')
    expect(await screen.findByText(/il attend sur ce poste/)).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Charger \d+ article/ }).disabled).toBe(true)
  })

  it('pendant l’envoi, le bouton doré est éteint : un double appui n’envoie qu’une fois', async () => {
    envoyer.mockReturnValue(new Promise(() => {}))
    monter('/stock/mouvements?geste=charger&chantier=41')
    const bouton = await screen.findByRole('button', { name: /^Charger \d+ article/ })
    await appuyer(bouton)
    expect(bouton.disabled).toBe(true)
    fireEvent.click(bouton)
    expect(envoyer).toHaveBeenCalledTimes(1)
  })

  const deuxVans = () => lectures.aRendre.mockResolvedValue([{ installation: { id: 37, nom: 'Usine' }, lignes: [
    { produit_id: 1, nom: 'Câble A', unite: 'm', a_rendre: 2, emplacement: { id: 7, nom: 'Van A' } },
    { produit_id: 1, nom: 'Câble A', unite: 'm', a_rendre: 3, emplacement: { id: 8, nom: 'Van B' } }] }])
  const RENDRE = '/stock/mouvements?geste=rendre&chantier=37'
  const rendre = () => screen.findByRole('button', { name: 'Rendre 2 articles' })

  it('retour de deux camionnettes : un envoi par lieu, chacun sa clé', async () => {
    deuxVans()
    monter(RENDRE)
    await appuyer(await rendre())
    await waitFor(() => expect(envoyer).toHaveBeenCalledTimes(2))
    const [a, b] = envoyer.mock.calls.map(([e]) => e)
    expect([a.corps.source, b.corps.source]).toEqual([7, 8])
    expect([a.corps.lignes[0].quantite, b.corps.lignes[0].quantite]).toEqual([2, 3])
    expect(a.cle).not.toBe(b.cle)
  })

  it('retour qui attend : dit et bloqué à la réouverture', async () => {
    deuxVans()
    file.gardes = [{ cle: 'k', url: '/stock/gestes/rendre/', corps: { installation: 37, source: 8 } }]
    monter(RENDRE)
    expect(await screen.findByText(/il attend sur ce poste/)).toBeTruthy()
    expect((await rendre()).disabled).toBe(true)
  })

  it.each([
    ['sortie', async () => { await ajouter(1); return screen.getByRole('button', { name: 'Sortir 1 article' }) }, 'sortir'],
    ['entrée', async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Entrée sans commande' }))
      fireEvent.change(screen.getByLabelText('Raison (obligatoire)'), { target: { value: 'don' } })
      await ajouter(1)
      return screen.getByRole('button', { name: 'Entrer 1 article' })
    }, 'recevoir'],
  ])('%s : réponse perdue, panneau rouvert, même clé', async (_, preparer, geste) => {
    deux()
    envoyer.mockRejectedValueOnce(new Error('coupé'))
    const premier = monter(`/stock/mouvements?geste=${geste}`)
    await appuyer(await preparer())
    await screen.findByRole('alert')
    premier.unmount()
    monter(`/stock/mouvements?geste=${geste}`)
    await appuyer(await preparer())
    expect(cle(1)).toBe(cle(0))
  })
})
