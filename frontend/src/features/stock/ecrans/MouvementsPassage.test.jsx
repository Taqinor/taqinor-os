import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { adresses, lectures } from '../commun/api'
import { ajouter, charge, deux, monter, preparer } from '../../../test/mouvementsStockHarness'
import { envoyer, file, garder, publier } from '../../../test/mouvementsStockMocks'

vi.mock('../../pwa/BarcodeScanner', async () => (await import('../../../test/mouvementsStockMocks')).scanner)
vi.mock('../../../api/stockApi', async () => (await import('../../../test/mouvementsStockMocks')).stockApi)
vi.mock('../commun/useEnvois', async () => (await import('../../../test/mouvementsStockMocks')).envois)
vi.mock('../commun/api', async (original) => (await import('../../../test/mouvementsStockMocks')).api(original))

beforeEach(preparer)

/* Relecture 3 : l'envoi gardé passe tout seul pendant que sa liste est à l'écran. */
describe('Mouvements — l’envoi gardé quitte la file', () => {
  const attend = (url, corps) => ({ cle: 'k', url, corps })
  const quitte = (refuses) => act(async () => { publier([], refuses) })
  const CHARGER = '/stock/mouvements?geste=charger&chantier=41'
  const bouton = () => screen.getByRole('button', { name: /^Charger \d+ article/ })
  const garde = async () => {
    publier([attend(adresses.charger, { installation: 41 })])
    monter(CHARGER)
    expect(await screen.findByText(/il attend sur ce poste/)).toBeTruthy()
    await waitFor(() => expect(lectures.aCharger).toHaveBeenCalledTimes(1))
    await screen.findByRole('button', { name: /^Charger [1-9]/ })
  }

  it('charger : liste, journal et aujourd’hui relus, bouton éteint jusque-là, ce qui est chargé disparaît', async () => {
    await garde()
    let servir
    lectures.aCharger.mockReturnValue(new Promise((r) => { servir = r }))
    const [journal, auj] = [lectures.journal.mock.calls.length, lectures.aujourdhui.mock.calls.length]
    await quitte()
    expect(bouton().disabled).toBe(true)
    await waitFor(() => expect(lectures.aCharger).toHaveBeenCalledTimes(2))
    expect(lectures.journal.mock.calls.length).toBeGreaterThan(journal)
    expect(lectures.aujourdhui.mock.calls.length).toBeGreaterThan(auj)
    await act(async () => servir({ ...charge, lignes: [] }))
    expect(await screen.findByText('Le chargement est passé.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Charger 0 article' }).disabled).toBe(true)
  })

  it('charger : relecture en échec, bouton éteint et « Réessayer » ; la relecture réussie le rend', async () => {
    await garde()
    lectures.aCharger.mockRejectedValueOnce(new Error('coupé'))
    await quitte()
    expect(await screen.findByText(/La liste n’a pas pu être relue/)).toBeTruthy()
    expect(bouton().disabled).toBe(true)
    lectures.aCharger.mockResolvedValue({ ...charge })
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Le chargement est passé.')).toBeTruthy()
    await waitFor(() => expect(bouton().disabled).toBe(false))
  })

  it('charger : envoi refusé, c’est dit et la liste redevient active', async () => {
    await garde()
    lectures.aCharger.mockResolvedValue({ ...charge })
    await quitte([{ cle: 'k', raison: 'Stock insuffisant.' }])
    expect(await screen.findByText('Le chargement a été refusé : Stock insuffisant.')).toBeTruthy()
    await waitFor(() => expect(bouton().disabled).toBe(false))
  })

  it('rendre : les lignes rendues ne sont plus proposées', async () => {
    const bilan = [{ installation: { id: 37, nom: 'Usine' },
      lignes: [{ produit_id: 1, nom: 'Câble A', unite: 'm', a_rendre: 2, emplacement: { id: 7, nom: 'Van A' } }] }]
    lectures.aRendre.mockResolvedValue(bilan)
    publier([attend(adresses.rendre, { installation: 37, source: 7 })])
    monter('/stock/mouvements?geste=rendre&chantier=37')
    expect((await screen.findByRole('button', { name: 'Rendre 1 article' })).disabled).toBe(true)
    lectures.aRendre.mockResolvedValue([])
    await quitte()
    expect(await screen.findByText('Le retour est passé.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Rendre \d/ })).toBeNull()
  })

  const sortie = { source: null, installation: null, accepter_depassement: false, note: 'Dépannage', lignes: [{ produit: 1, quantite: 1 }] }
  const entree = { produit: 1, type_mouvement: 'entree', quantite: 1, note: 'don' }
  it.each([
    ['sortir', adresses.sortir, sortie, 'Sortir 1 article', 'La sortie est passée.'],
    ['recevoir', adresses.mouvement, entree, 'Entrer 1 article', 'L’entrée est passée.'],
  ])('%s : la même saisie refaite pendant l’attente est retirée', async (geste, url, corps, nom, phrase) => {
    deux()
    publier([attend(url, corps)])
    monter(`/stock/mouvements?geste=${geste}`)
    if (geste === 'recevoir') {
      fireEvent.click(await screen.findByRole('button', { name: 'Entrée sans commande' }))
      fireEvent.change(screen.getByLabelText('Raison (obligatoire)'), { target: { value: 'don' } })
    }
    await ajouter(1)
    expect(screen.getByRole('button', { name: nom }).disabled).toBe(true)
    await quitte()
    expect(await screen.findByText(phrase)).toBeTruthy()
    expect(screen.queryByRole('button', { name: nom })).toBeNull()
  })

  const bandeau = () => screen.getByText('Charger une autre camionnette').closest('[role="status"]')
  const appuyer = async (nom) => {
    const b = await screen.findByRole('button', { name: nom })
    await waitFor(() => expect(b.disabled).toBe(false))
    await act(async () => { fireEvent.click(b) })
  }
  const passe = (cles, refuses = []) => act(async () => {
    publier(file.gardes.filter((g) => !cles.includes(g.cle)), [...file.refuses, ...refuses])
  })
  const cle = (i) => envoyer.mock.calls[i][0].cle

  it('bandeau : le refus d’un envoi quitté ne se dit pas sur le suivant', async () => {
    garder()
    monter(CHARGER)
    await appuyer(/^Charger [1-9]/)
    fireEvent.click(screen.getByRole('button', { name: 'Charger une autre camionnette' }))
    await passe([cle(0)], [{ cle: cle(0), raison: 'Stock insuffisant.' }])
    await appuyer(/^Charger [1-9]/)
    await passe([cle(1)])
    await waitFor(() => expect(bandeau().textContent).toContain('Le chargement est passé.'))
    expect(bandeau().textContent).not.toContain('refusé')
  })

  it('bandeau : un autre chargement qui passe ne dit pas « passé » pour le mien', async () => {
    publier([{ cle: 'autre', url: adresses.charger, corps: { installation: 999 } }])
    garder()
    monter(CHARGER)
    await appuyer(/^Charger [1-9]/)
    await passe(['autre'])
    await act(() => new Promise((fin) => setTimeout(fin, 400)))
    expect(bandeau().textContent).toContain('En attente d\'envoi')
    expect(bandeau().textContent).not.toContain('passé')
  })

  it('bandeau refusé : la raison, sans la coche verte', async () => {
    garder()
    monter(CHARGER)
    await appuyer(/^Charger [1-9]/)
    expect(bandeau().className).toBe('mv-fait')
    await passe([cle(0)], [{ cle: cle(0), raison: 'Stock insuffisant.' }])
    expect(bandeau().textContent).toContain('Le chargement a été refusé : Stock insuffisant.')
    expect(bandeau().textContent).not.toContain('En attente')
    expect(bandeau().className).toContain('mv-fait--refus')
  })

  it('bandeau de Sortir : « En attente d’envoi » s’efface quand c’est passé, dit une seule fois', async () => {
    deux()
    garder()
    monter('/stock/mouvements?geste=sortir')
    await ajouter(1)
    await appuyer('Sortir 1 article')
    await passe([cle(0)])
    expect(await screen.findByText('La sortie est passée.')).toBeTruthy()
    await act(() => new Promise((fin) => setTimeout(fin, 400)))
    expect(screen.queryByText(/En attente d'envoi/)).toBeNull()
    expect(screen.getAllByText('La sortie est passée.')).toHaveLength(1)
  })

  it('rendre, deux camionnettes, la 1re refusée et la 2e passée : les deux se disent et le refus reste', async () => {
    const ligne = (a, id, nom) => ({ produit_id: 1, nom: 'Câble A', unite: 'm', a_rendre: a, emplacement: { id, nom } })
    lectures.aRendre.mockResolvedValue([{ installation: { id: 37, nom: 'Usine' }, lignes: [ligne(2, 7, 'Van A'), ligne(3, 8, 'Van B')] }])
    garder()
    monter('/stock/mouvements?geste=rendre&chantier=37')
    await appuyer('Rendre 2 articles')
    await passe([cle(0)], [{ cle: cle(0), raison: 'Stock insuffisant.' }])
    await passe([cle(1)])
    await act(() => new Promise((fin) => setTimeout(fin, 400)))
    expect(screen.getByText('Van A : Le retour a été refusé : Stock insuffisant.')).toBeTruthy()
    expect(screen.getByText('Van B : Le retour est passé.')).toBeTruthy()
    expect(screen.queryByText(/En attente d'envoi/)).toBeNull()
  })

  it('charger : relecture en échec puis autre chantier, le bouton suit le chantier montré', async () => {
    const auj = exempleContrat('stock', 'aujourdhui_stock')
    lectures.aujourdhui.mockResolvedValue({ ...auj,
      a_charger: [auj.a_charger[0], { ...auj.a_charger[0], installation: { ...auj.a_charger[0].installation, id: 99, nom: 'Autre' } }] })
    await garde()
    lectures.aCharger.mockRejectedValueOnce(new Error('coupé'))
    await quitte()
    expect(await screen.findByText(/La liste n’a pas pu être relue/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Changer de chantier'), { target: { value: '99' } })
    await waitFor(() => expect(bouton().disabled).toBe(false))
    expect(screen.queryByText(/n’a pas pu être relue/)).toBeNull()
  })
})
