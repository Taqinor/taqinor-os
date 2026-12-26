import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import api from '../../../api/axios'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { ContexteStock } from '../coque/contexteCoque'
import FicheArticle from './FicheArticle'

vi.mock('../../../api/axios', () => ({ default: { get: vi.fn(), request: vi.fn() } }))

const PROMIS = exempleContrat('stock', 'promis_et_compteurs')
const JOURNAL = exempleContrat('stock', 'journal_stock')
const LIEUX = exempleContrat('stock', 'lieux_stock')
const REFUS = exempleContrat('stock', 'gestes_stock', 'exemple_409_depassement')
const ARTICLE = exempleContrat('stock', 'article_stock')
const PRODUIT = {
  ...exempleContrat('stock', 'produit_champs_maitres'), nom: 'Onduleur réseau 6 kW', sku: 'OND-6K',
  quantite_stock: 5, quantite_reservee: 4, quantite_disponible: 1, seuil_alerte: 3, quantite_en_commande: 0,
  quantite_suggeree: 5, quantite_reappro_cible: 6, garantie_mois: 120,
  fournisseur: { id: 2, nom: 'Atlas Solaire' }, ...ARTICLE,
  stock_par_emplacement: [{ emplacement_id: 1, emplacement_nom: 'Dépôt principal', is_principal: true, quantite: 5 }],
}
const SERIE = exempleContrat('installations', 'series_d_un_article').results[0]
const LIBERE = exempleContrat('installations', 'promesses_chantier')
const SERIES = [SERIE]
const page = (results) => ({ count: results.length, next: null, results })

function servir(remplace = {}) {
  const reponses = {
    '/stock/produits/5/': PRODUIT, '/stock/produits/5/promis/': PROMIS, '/stock/journal/': JOURNAL,
    '/stock/lieux/': LIEUX, '/installations/series-entrepot/': page(SERIES), ...remplace,
  }
  api.get.mockImplementation((url) => {
    const r = reponses[url]
    if (r instanceof Error) return Promise.reject(r)
    return Promise.resolve({ data: r })
  })
}
const erreur = (status, data = {}) => Object.assign(new Error('refus'), { response: { status, data } })

const STOCK = { categories: [], fournisseurs: [], produits: [] }
function ouvrir(auth = { role: 'admin', role_nom: '', permissions: [] }) {
  const sous = document.body.appendChild(document.createElement('div'))
  const action = document.body.appendChild(document.createElement('div'))
  return render(
    <Provider store={configureStore({ reducer: { auth: (s = auth) => s, stock: (s = STOCK) => s } })}>
      <MemoryRouter initialEntries={['/stock/produits/5']}>
        <ContexteStock.Provider value={{ placeSousTitre: sous, placeAction: action, poserTitre: vi.fn() }}>
          <Routes><Route path="/stock/produits/:id" element={<FicheArticle />} /></Routes>
        </ContexteStock.Provider>
      </MemoryRouter>
    </Provider>,
  )
}
// L'aperçu du mouvement inverse : « Annuler » dans la boîte l'écrit.
const confirmerAnnulation = () => fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Annuler' }))
const zone = async (nom) => within(await screen.findByRole('region', { name: nom }))

describe('Fiche article (bureau)', () => {
  beforeEach(() => { document.body.innerHTML = ''; vi.clearAllMocks(); servir() })

  it('montre les nombres servis, les promis, les numéros, et la commande proposée', async () => {
    ouvrir()
    expect(await (await zone('Promis à')).findByText('Villa Idrissi')).toBeTruthy()
    expect(await screen.findByText('HW6K-2611-0412')).toBeTruthy()
    const combien = await zone('Combien')
    expect(combien.getByText(/au dépôt, allée B, B1/)).toBeTruthy()
    expect(combien.getByText("Prix d'achat moyen")).toBeTruthy()
    expect(combien.getByText('10 ans', { exact: false })).toBeTruthy()
    expect(combien.getByText('visible par vous seulement')).toBeTruthy()
    expect(combien.getByRole('link', { name: 'Commander 5' }).getAttribute('href')).toBe('/stock/achats?article=5&quantite=5')
    expect(screen.getByRole('link', { name: 'Sortir' }).getAttribute('href')).toBe('/stock/mouvements?geste=sortir&article=5')
  })

  it('annule un geste ; au dépassement, propose de passer outre avec la même clé', async () => {
    api.request.mockRejectedValueOnce(erreur(409, REFUS)).mockResolvedValueOnce({ data: {} })
    ouvrir()
    fireEvent.click((await screen.findAllByRole('button', { name: 'Annuler' }))[0])
    confirmerAnnulation()
    expect(await screen.findByText(REFUS.lignes[0].message)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Annuler quand même' }))
    expect(await screen.findByText('Annulation enregistrée.')).toBeTruthy()
    const [premier, second] = api.request.mock.calls.map((c) => c[0])
    expect(premier.url).toBe('/stock/gestes/12/annuler/')
    expect(second.data).toEqual({ accepter_depassement: true })
    expect(second.headers['Idempotency-Key']).toBe(premier.headers['Idempotency-Key'])
  })

  it('cache le prix et les gestes sans le droit ; les champs absents ne sont pas inventés', async () => {
    const { cout_moyen: _cout, ...sansPrix } = PRODUIT
    servir({ '/stock/produits/5/': { ...sansPrix, garantie_mois: null, quantite_suggeree: null, rangement: null } })
    ouvrir({ role: 'normal', role_nom: 'Lecteur', permissions: ['stock_voir'] })
    const combien = await zone('Combien')
    expect(combien.getByText('à renseigner')).toBeTruthy()
    expect(combien.queryByText(/allée/)).toBeNull()
    expect(combien.queryByText('visible par vous seulement')).toBeNull()
    expect(combien.queryByText(/Rien à commander/)).toBeNull()
    expect(combien.queryByRole('link', { name: /Commander/ })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Sortir' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Annuler' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Libérer/ })).toBeNull()
  })

  it('dit la lecture qui n’a pas répondu et propose de réessayer', async () => {
    servir({ '/stock/produits/5/promis/': erreur(500) })
    ouvrir()
    expect(await (await zone('Promis à')).findByRole('button', { name: /Réessayer/ })).toBeTruthy()
  })

  it('dit qu’un article inconnu n’existe pas', async () => {
    servir({ '/stock/produits/5/': erreur(404) })
    ouvrir()
    expect(await screen.findByText(/n'existe pas/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Voir les produits' }).getAttribute('href')).toBe('/stock')
  })

  const avec = (cles) => servir({ '/stock/produits/5/': { ...PRODUIT, ...cles } })
  const texte = async () => (await screen.findByRole('region', { name: 'Combien' })).textContent

  it('dit « libre, rendu le 11 déc. » quand la frise le sert', async () => {
    const frise = exempleContrat('stock', 'frise_serie')
    const numero = 'HW6K-2611-0414'
    servir({
      '/installations/series-entrepot/': page([{ ...SERIE, numero_serie: numero, statut: 'en_stock', installation: null, installation_nom: null }]),
      '/stock/series/frise/': { ...frise, numero, appareil: { ...frise.appareil, numero_serie: numero, etat: 'libre', frise: [{ ...frise.appareil.frise[1], etape: 'rendu', date: '2026-12-11' }] } },
    })
    ouvrir()
    expect(await (await zone('Numéros de série')).findByText('libre, rendu le 11 déc.')).toBeTruthy()
  })

  it('ne compte pas en stock un numéro rendu au fournisseur, et ne dit pas « posé » une vente au comptoir', async () => {
    servir({ '/installations/series-entrepot/': page([
      SERIE, { ...SERIE, id: 2, numero_serie: 'HW6K-2611-0413', statut: 'retourne', installation: null },
      { ...SERIE, id: 3, numero_serie: 'HW6K-2611-0414', statut: 'sorti', installation: null },
    ]) })
    ouvrir()
    const numeros = await zone('Numéros de série')
    expect(await numeros.findByRole('button', { name: 'En stock 1' })).toBeTruthy()
    expect(numeros.getByRole('button', { name: 'Posés 0' })).toBeTruthy()
    fireEvent.click(numeros.getByRole('button', { name: 'Tous 3' }))
    expect(numeros.getByText('rendu au fournisseur')).toBeTruthy()
    expect(numeros.getByText('sorti')).toBeTruthy()
    expect(numeros.queryByText('posé')).toBeNull()
  })

  it('écrit la mise de côté dans l’égalité', async () => {
    avec({ quantite_disponible: 0, quantite_mise_de_cote: 1 })
    ouvrir()
    expect(await texte()).toContain('5 en stock − 4 promis − 1 mis de côté = 0 disponible')
  })

  it('n’écrit pas une égalité qui ne tombe pas juste', async () => {
    avec({ quantite_disponible: 0 })
    ouvrir()
    expect(await texte()).not.toContain('en stock −')
  })

  it('dit « Au seuil » à égalité', async () => {
    avec({ quantite_reservee: 2, quantite_disponible: 3, is_low_stock_disponible: true })
    ouvrir()
    expect(await texte()).toContain('Au seuil : 3 pour un seuil de 3')
  })

  it('« Régler » ouvre la fiche sur le champ du seuil', async () => {
    ouvrir()
    fireEvent.click((await zone('Combien')).getByRole('button', { name: 'Régler' }))
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('pf-seuil'), { timeout: 8000 })
  }, 20000)

  it('libère une promesse après confirmation, puis la repose avec « Annuler »', async () => {
    api.request.mockResolvedValue({ data: LIBERE })
    ouvrir()
    fireEvent.click(await screen.findByRole('button', { name: 'Libérer Villa Idrissi' }))
    expect(await screen.findByText(/sera promis à nouveau/)).toBeTruthy()
    expect(api.request).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Libérer' }))
    const status = await screen.findByText(/Libéré : Villa Idrissi/)
    fireEvent.click(within(status).getByRole('button', { name: 'Annuler' }))
    await vi.waitFor(() => expect(api.request).toHaveBeenCalledTimes(2))
    const [lache, repose] = api.request.mock.calls.map((c) => c[0])
    const chantier = PROMIS.lignes[0].installation_id
    expect(lache.url).toBe(`/installations/chantiers/${chantier}/promesses/liberer/`)
    expect(lache.data).toEqual({ produit: PRODUIT.id, motif: '' })
    expect(repose.url).toBe(`/installations/chantiers/${chantier}/promesses/reserver/`)
  })

  it('écrit les numéros dans l’historique', async () => {
    const [premier] = JOURNAL.results
    const article = { ...premier.articles[0], produit_id: 5, numeros_serie: ['S-0409', 'S-0410', 'S-0411', 'S-0416'] }
    servir({ '/stock/journal/': page([{ ...premier, articles: [article] }]) })
    ouvrir()
    expect(await screen.findByText(/^0409 à 0411, 0416 · par /)).toBeTruthy()
  })

  const moi = (id, permissions = []) => ({ user: { id, company_id: 1 }, role: permissions.length ? 'normal' : 'admin', role_nom: '', permissions })
  const coupure = () => Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' })
  const unGeste = { ...JOURNAL.results[0], cle: 'geste-12', annulable: true, annulee_par: null, par: { id: 7, nom: 'Omar' } }

  it('après « Libérer », un « Annuler » qui échoue reste à refaire, avec la même clé', async () => {
    api.request.mockResolvedValueOnce({ data: LIBERE }).mockRejectedValueOnce(erreur(500)).mockResolvedValueOnce({ data: LIBERE })
    ouvrir()
    fireEvent.click(await screen.findByRole('button', { name: 'Libérer Villa Idrissi' }))
    fireEvent.click(screen.getByRole('button', { name: 'Libérer' }))
    const status = await screen.findByText(/Libéré : Villa Idrissi/)
    fireEvent.click(within(status).getByRole('button', { name: 'Annuler' }))
    const carte = await zone('Promis à')
    expect(await carte.findByRole('alert')).toBeTruthy()
    fireEvent.click(within(carte.getByText(/Libéré : Villa Idrissi/)).getByRole('button', { name: 'Annuler' }))
    await vi.waitFor(() => expect(carte.queryByText(/Libéré : Villa Idrissi/)).toBeNull())
    const [, rate, reussi] = api.request.mock.calls.map((c) => c[0])
    expect(reussi.headers['Idempotency-Key']).toBe(rate.headers['Idempotency-Key'])
  })

  const lecturesDuJournal = () => api.get.mock.calls.filter((c) => c[0] === '/stock/journal/').length
  const garderUneAnnulation = async () => {
    servir({ '/stock/journal/': page([unGeste]) })
    api.request.mockRejectedValue(coupure())
    const vue = ouvrir(moi(7))
    fireEvent.click(await (await zone('Historique')).findByRole('button', { name: 'Annuler' }))
    confirmerAnnulation()
    expect(await screen.findByText(/gardée sur cet appareil/)).toBeTruthy()
    return vue
  }
  const vider = () => act(async () => { window.dispatchEvent(new Event('taqinor:auth-logout')) })

  it('annulation gardée : pas de nouvel « Annuler » page rouverte, puis relecture au départ', async () => {
    (await garderUneAnnulation()).unmount()
    document.body.innerHTML = ''
    ouvrir(moi(7))
    const histo = await zone('Historique')
    expect(await histo.findByText(/gardée sur cet appareil/)).toBeTruthy()
    expect(histo.queryByRole('button', { name: 'Annuler' })).toBeNull()
    const avant = lecturesDuJournal()
    api.request.mockReset().mockResolvedValue({ data: {} })
    await act(async () => { window.dispatchEvent(new Event('online')) })
    await vi.waitFor(() => expect(lecturesDuJournal()).toBeGreaterThan(avant))
    await vider()
  })

  it('annulation gardée puis refusée au retour : la raison est écrite', async () => {
    await garderUneAnnulation()
    api.request.mockReset().mockRejectedValue(erreur(409, { detail: 'Ce geste est déjà annulé.' }))
    await act(async () => { window.dispatchEvent(new Event('online')) })
    expect(await screen.findByText(/déjà annulé/)).toBeTruthy()
    await vider()
  })

  it('propose « Annuler » comme le serveur : le magasin, ou l’auteur d’un geste (jamais d’un mouvement)', async () => {
    const lignes = [unGeste, { ...unGeste, cle: 'mouvement-77' }]
    const boutons = async (auth) => {
      document.body.innerHTML = ''
      servir({ '/stock/journal/': page(lignes) })
      const vue = ouvrir(auth)
      const histo = await zone('Historique')
      await histo.findByRole('list')
      const n = histo.queryAllByRole('button', { name: 'Annuler' }).length
      vue.unmount()
      return n
    }
    expect(await boutons(moi(3, ['stock_voir', 'stock_mouvement']))).toBe(0)
    expect(await boutons(moi(7, ['stock_voir', 'stock_mouvement']))).toBe(1)
    expect(await boutons(moi(3, ['stock_voir', 'stock_magasin']))).toBe(2)
  })

  it.each([['stock_mouvement', 0], ['stock_magasin', 1]])('« Charger une camionnette » suit la garde de Mouvements : %s', async (droit, n) => {
    servir({})
    ouvrir(moi(3, ['stock_voir', droit]))
    await zone('Historique')
    expect(screen.queryAllByRole('link', { name: /Charger une camionnette/ })).toHaveLength(n)
  })

  it('écrit les promesses dans l’unité de l’article', async () => {
    const ligne = { ...PROMIS.lignes[0], quantite: 90, numeros_serie: [] }
    servir({
      '/stock/produits/5/': { ...PRODUIT, unite_stock: 'm', suivi_serie: false },
      '/stock/produits/5/promis/': { ...PROMIS, total: 360, lignes: [ligne] },
    })
    ouvrir()
    const carte = await zone('Promis à')
    expect(await carte.findByText('360 m, 1 chantier')).toBeTruthy()
    expect(carte.getByText('90 m')).toBeTruthy()
  })
})
