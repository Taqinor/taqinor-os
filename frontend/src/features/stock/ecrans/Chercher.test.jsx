import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, render, screen, cleanup, fireEvent } from '@testing-library/react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { MemoryRouter, Routes, Route, Link, useLocation } from 'react-router-dom'
import Chercher from './Chercher'
import { prochainArrivage } from './chercher/donnees'
import { ContexteStock } from '../coque/contexteCoque'
import api from '../../../api/axios'
import promisEchantillon from '../../../../../backend/django_core/apps/stock/contract_samples/promis_et_compteurs.json'
import jourEchantillon from '../../../../../backend/django_core/apps/stock/contract_samples/aujourdhui_stock.json'
import lieuxEchantillon from '../../../../../backend/django_core/apps/stock/contract_samples/lieux_stock.json'
import stockApi from '../../../api/stockApi'

vi.mock('../../pwa/BarcodeScanner', () => ({
  default: ({ onDetected }) => <button type="button" onClick={() => onDetected('6111')}>lire le code</button>,
}))

const PRODUIT = {
  id: 9, nom: 'Onduleur réseau Huawei 6 kW', sku: 'OND-HW-6K', unite: 1, unite_stock: 'u', image_url: null, seuil_alerte: 3,
  quantite_stock: 5, quantite_reservee: 4, quantite_disponible: 1, quantite_en_route: 0, bcf_sources_en_commande: [],
  stock_par_emplacement: [{ emplacement_id: 1, emplacement_nom: 'Dépôt principal', is_principal: true, quantite: 5 }],
}
const promis = promisEchantillon.exemple ?? promisEchantillon.promis.exemple
const jour = (charger) => ({ ...jourEchantillon.exemple, droits: { ...jourEchantillon.exemple.droits, charger, gerer_le_magasin: false } })

function servir({ charger = true, panne = false, series = [], sections = {}, droits = {}, produit = {}, reponses, lignes, total, chargement } = {}) {
  const article = { ...PRODUIT, ...produit }
  return vi.spyOn(api, 'get').mockImplementation((url, options) => {
    if (url.endsWith('/promis/')) {
      if (panne) return Promise.reject({ response: { status: 500, data: {} } })
      return Promise.resolve({ data: { ...promis, lignes: lignes ?? promis.lignes.map((l) => ({ ...l, votre_chantier: !('a_charger' in sections) })) } })
    }
    if (url === '/stock/aujourdhui/') {
      const d = jour(charger)
      return Promise.resolve({ data: { ...d, droits: { ...d.droits, demander_au_bureau: false, ...droits }, ...sections } })
    }
    if (url === '/stock/lieux/') return Promise.resolve({ data: lieuxEchantillon.exemple })
    if (url === '/installations/series-entrepot/') {
      const { statut, page } = options.params
      const toutes = series.filter((n) => n.statut === statut)
      const results = toutes.slice((page - 1) * 2, page * 2)
      return Promise.resolve({ data: { count: toutes.length, next: page * 2 < toutes.length ? 'suite' : null, results } })
    }
    if (url === '/stock/gestes/a-charger/' && chargement) return Promise.resolve({ data: chargement })
    if (url === '/stock/produits/9/') return Promise.resolve({ data: article })
    return Promise.resolve({ data: reponses ?? { count: total ?? 1, results: [article] } })
  })
}
function Ici() {
  const l = useLocation()
  return <p data-testid="ici">{l.pathname + l.search}</p>
}
const monter = (adresse = '/stock/produits/9') => render(
  <ContexteStock.Provider value={{}}>
    <MemoryRouter initialEntries={[adresse]}>
      <Routes>
        <Route path="/stock/produits/:id" element={<Chercher />} />
        <Route path="/stock/chercher" element={<Chercher />} />
        <Route path="*" element={null} />
      </Routes>
      <Ici />
      <Link to="/stock/chercher">onglet Chercher</Link>
    </MemoryRouter>
  </ContexteStock.Provider>,
)

beforeEach(() => { localStorage.clear() })
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('Chercher au téléphone', () => {
  it('dit ce qui est disponible, à qui c’est promis, et mène au chargement', async () => {
    servir({ series: [{ id: 1, numero_serie: 'HW6K-2611-0412', statut: 'en_stock' }, { id: 2, numero_serie: 'X', statut: 'sorti' }] })
    monter()
    expect(await screen.findByText('OND-HW-6K')).toBeTruthy()
    expect(screen.getByText('Sous le seuil de 3. Les 4 autres sont promis.')).toBeTruthy()
    expect(screen.getByText('rien de prévu')).toBeTruthy()
    expect(await screen.findByText('Villa Idrissi')).toBeTruthy()
    fireEvent.click(await screen.findByRole('button', { name: /Le numéro/ }))
    expect(screen.getByRole('link', { name: 'HW6K-2611-0412' }).getAttribute('href')).toBe('/stock/numero?n=HW6K-2611-0412')
    fireEvent.click(await screen.findByRole('link', { name: 'Charger pour Villa Idrissi' }))
    expect(screen.getByTestId('ici').textContent).toBe('/stock/charger?chantier=41')
  })

  it('sans le droit de charger : ni « Charger » ni « Rendre » ; une panne laisse le reste', async () => {
    servir({ charger: false, panne: true })
    monter()
    expect(await screen.findByRole('button', { name: 'Réessayer' })).toBeTruthy()
    expect(screen.getByText('OND-HW-6K')).toBeTruthy()
    expect(screen.queryByRole('link', { name: /Charger|Rendre/ })).toBeNull()
    expect(screen.queryByText('Promis à')).toBeNull()
  })

  it('une section `null` ne s’écrit pas : ni camionnette à soi, ni zéro', async () => {
    servir({ sections: { a_charger: null } })
    monter()
    expect(await screen.findByRole('link', { name: 'Charger pour un chantier' })).toBeTruthy()
    expect(screen.getByText('Dépôt')).toBeTruthy()
    expect(screen.queryByText('Votre camionnette')).toBeNull()
  })

  it('cherche par le nom et ouvre l’article', async () => {
    const lire = servir()
    monter('/stock/chercher')
    fireEvent.change(screen.getByLabelText('Article cherché'), { target: { value: 'onduleur' } })
    fireEvent.click(await screen.findByRole('link', { name: /Onduleur réseau Huawei 6 kW/ }))
    expect(lire).toHaveBeenCalledWith('/stock/produits/', expect.objectContaining({ params: { search: 'onduleur' } }))
    expect(screen.getByTestId('ici').textContent).toBe('/stock/produits/9?q=onduleur')
  })

  it('scanner un article (`type: produit`) ouvre sa fiche', async () => {
    servir()
    vi.spyOn(stockApi, 'resolveCode').mockResolvedValue({ data: { type: 'produit', id: 9 } })
    monter('/stock/chercher')
    fireEvent.click(screen.getByRole('button', { name: 'Scanner' }))
    fireEvent.click(screen.getByRole('button', { name: 'lire le code' }))
    expect(await screen.findByText('OND-HW-6K')).toBeTruthy()
    expect(screen.getByTestId('ici').textContent).toBe('/stock/produits/9')
  })

  it('écrit l’unité de stock, jamais son numéro, et la sépare du grand chiffre', async () => {
    servir({ produit: { unite: 3, unite_stock: 'm', quantite_disponible: 160, quantite_reservee: 480, quantite_stock: 640, seuil_alerte: 0 } })
    monter()
    expect((await screen.findByText('160')).tagName).toBe('STRONG')
    expect(screen.getByText('m').tagName).toBe('SMALL')
    expect(screen.getByText('640 m')).toBeTruthy()
    expect(screen.getByText('Le reste, 480 m, est promis.')).toBeTruthy()
  })

  it('accorde « L’autre est promis » et ne passe jamais sous zéro', async () => {
    servir({ produit: { quantite_disponible: 1, quantite_reservee: 1, seuil_alerte: 0 } })
    monter()
    expect(await screen.findByText("L'autre est promis.")).toBeTruthy()
    cleanup()
    servir({ produit: { quantite_disponible: -2, seuil_alerte: 0 } })
    monter()
    expect(await screen.findByText('Il en manque 2. Tout est promis.')).toBeTruthy()
    expect(screen.queryByText('-2')).toBeNull()
  })

  it('une valeur absente n’est jamais un zéro', async () => {
    servir({ produit: { quantite_disponible: null, quantite_reservee: null, stock_par_emplacement: null } })
    monter()
    expect(await screen.findByText('Disponible à renseigner')).toBeTruthy()
    expect(screen.queryByText('Où')).toBeNull()
    expect(screen.getByText('Promis').nextSibling.textContent).toBe('à renseigner')
    expect(screen.queryByText(/promis\./)).toBeNull()
  })

  it('dit le nom court et le rangement', async () => {
    servir({ produit: { nom_court: 'Onduleur Huawei 6 kW', rangement: 'allée B, B1' } })
    monter()
    expect(await screen.findByRole('heading', { name: 'Onduleur Huawei 6 kW' })).toBeTruthy()
    expect(screen.getByText('Dépôt, allée B, B1')).toBeTruthy()
  })

  it('montre mon chantier même troisième', async () => {
    const l = (n, mien) => ({ ...promis.lignes[0], installation_id: n, nom: `Chantier ${n}`, votre_chantier: mien })
    servir({ lignes: [l(1, false), l(2, false), l(3, true)] })
    monter()
    expect(await screen.findByText('Chantier 3')).toBeTruthy()
    expect(screen.queryByText('Chantier 2')).toBeNull()
  })

  it('dit « Un autre chantier » pour ceux que le compte ne lit pas, chacun sur sa ligne', async () => {
    const tu = { ...promis.lignes[0], installation_id: null, reference: null, nom: 'un autre chantier', ville: null, equipe: null, votre_chantier: false }
    servir({ lignes: [tu, { ...tu, quantite: 2 }] })
    monter()
    expect(await screen.findAllByText('Un autre chantier')).toHaveLength(2)
    expect(screen.queryByRole('link', { name: /un autre chantier/ })).toBeNull()
  })

  it('compte les numéros avec `count`, toutes pages lues', async () => {
    const n = (id, statut) => ({ id, numero_serie: `HW-${id}`, statut })
    servir({ series: [n(1, 'en_stock'), n(2, 'en_stock'), n(3, 'en_stock'), n(4, 'reserve'), n(5, 'sorti')] })
    monter()
    fireEvent.click(await screen.findByRole('button', { name: 'Les 4 numéros' }))
    expect(screen.getAllByRole('link', { name: /HW-/ })).toHaveLength(4)
  })

  it('dit qu’il reste des réponses au-delà de la première page', async () => {
    servir({ total: 73 })
    monter('/stock/chercher?q=cable')
    expect(await screen.findByText('Encore 72 : précisez le nom.')).toBeTruthy()
  })

  it('corriger le nom depuis un article garde chaque lettre', async () => {
    servir()
    monter()
    await screen.findByText('OND-HW-6K')
    const champ = screen.getByLabelText('Article cherché')
    fireEvent.change(champ, { target: { value: 'ond' } })
    expect(screen.getByLabelText('Article cherché')).toBe(champ)
    fireEvent.change(champ, { target: { value: '' } })
    expect(champ.value).toBe('')
    expect(screen.getByTestId('ici').textContent).toBe('/stock/produits/9?q=&cherche=1')
  })

  it('« Demander au bureau » passe par la pièce commune, au nom de mon chantier', async () => {
    servir({ droits: { demander_au_bureau: true } })
    const ecrire = vi.spyOn(api, 'request').mockResolvedValue({ data: { id: 1 } })
    monter()
    fireEvent.click(await screen.findByRole('button', { name: 'Demander au bureau' }))
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer au bureau' }))
    expect(await screen.findByText('Demande envoyée au bureau.')).toBeTruthy()
    expect(ecrire).toHaveBeenCalledTimes(1)
    expect(ecrire.mock.calls[0][0].data).toEqual({ installation: promis.lignes[0].installation_id, lignes: [{ produit: 9, quantite: 1 }] })
  })

  it('A : corriger au milieu du nom laisse le curseur en place', async () => {
    servir()
    monter('/stock/chercher?q=onduleur')
    const champ = screen.getByLabelText('Article cherché')
    // Une frappe comme le navigateur la fait : la valeur et le curseur changent, puis l'événement part.
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(champ, 'ondXuleur')
    champ.setSelectionRange(4, 4)
    fireEvent.input(champ)
    await screen.findByRole('link', { name: /Onduleur/ })
    expect(champ.value).toBe('ondXuleur')
    expect(champ.selectionStart).toBe(4)
    expect(screen.getByTestId('ici').textContent).toBe('/stock/chercher?q=ondXuleur')
  })

  it('C : toucher l’onglet « Chercher » après une frappe vide le champ', async () => {
    servir()
    monter('/stock/chercher')
    const champ = screen.getByLabelText('Article cherché')
    fireEvent.change(champ, { target: { value: 'zzz' } })
    await vi.waitFor(() => expect(screen.getByTestId('ici').textContent).toBe('/stock/chercher?q=zzz'))
    expect(champ.value).toBe('zzz')
    fireEvent.click(screen.getByRole('link', { name: 'onglet Chercher' }))
    await vi.waitFor(() => expect(champ.value).toBe(''))
  })

  it('B : scanner un numéro de série ouvre son histoire', async () => {
    servir()
    vi.spyOn(stockApi, 'resolveCode').mockResolvedValue({ data: { type: 'serie_entrepot', id: 3, numero_serie: 'HW6K-2611-0412' } })
    monter('/stock/chercher')
    fireEvent.click(screen.getByRole('button', { name: 'Scanner' }))
    fireEvent.click(screen.getByRole('button', { name: 'lire le code' }))
    await vi.waitFor(() => expect(screen.getByTestId('ici').textContent).toBe('/stock/numero?n=HW6K-2611-0412'))
  })

  it('sans ce droit, pas de « Demander au bureau »', async () => {
    servir()
    monter()
    await screen.findByRole('link', { name: /Charger pour/ })
    expect(screen.queryByRole('button', { name: 'Demander au bureau' })).toBeNull()
  })
})

// La file des envois demande un compte connecté : sans lui, l'envoi part en direct et rien n'est gardé.
describe('Demander au bureau, sans réseau (fiche au téléphone)', () => {
  const coupe = { response: { status: 503, data: {} } }
  const CONFLIT = 'Cette « Idempotency-Key » a déjà été utilisée avec un corps de requête différent.'
  const conflit = { response: { status: 409, data: { detail: CONFLIT, error: { code: 'api_error', message: CONFLIT } } } }
  const connecte = () => {
    cleanup()
    return render(
      <Provider store={configureStore({ reducer: { auth: () => ({ user: { id: 3 } }) } })}>
        <ContexteStock.Provider value={{}}>
          <MemoryRouter initialEntries={['/stock/produits/9']}>
            <Routes><Route path="/stock/produits/:id" element={<Chercher />} /></Routes>
          </MemoryRouter>
        </ContexteStock.Provider>
      </Provider>,
    )
  }
  const demander = async (combien) => {
    fireEvent.click(await screen.findByRole('button', { name: 'Demander au bureau' }))
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Combien' }), { target: { value: combien } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Envoyer au bureau' })) })
  }
  const reseau = async () => { await act(async () => { window.dispatchEvent(new Event('online')) }) }
  const garde = () => screen.findByText('Gardé sur le téléphone : la demande partira avec le réseau.')
  beforeEach(() => { servir({ droits: { demander_au_bureau: true } }) })
  afterEach(async () => { await act(async () => { window.dispatchEvent(new Event('taqinor:auth-logout')) }) })

  it('une fois la demande gardée partie, dit qu’elle est envoyée', async () => {
    const ecrire = vi.spyOn(api, 'request').mockRejectedValue(coupe)
    connecte()
    await demander('2')
    await garde()
    ecrire.mockResolvedValue({ data: {} })
    await reseau()
    expect(await screen.findByText('Demande envoyée au bureau.')).toBeTruthy()
  })

  it('refusée au renvoi, elle n’est pas dite envoyée', async () => {
    const ecrire = vi.spyOn(api, 'request').mockRejectedValue(coupe)
    connecte()
    await demander('2')
    await garde()
    ecrire.mockRejectedValue({ response: { status: 403, data: { detail: 'Réservé au bureau.' } } })
    await reseau()
    expect(await screen.findByRole('button', { name: 'Demander au bureau' })).toBeTruthy()
    expect(screen.queryByText('Demande envoyée au bureau.')).toBeNull()
  })

  it('quantité corrigée alors que la première est arrivée : le dit, et ne repart pas sous une autre clé', async () => {
    // Le serveur a reçu « 2 » (réponse perdue) : la même clé avec « 3 » lui est refusée.
    const ecrire = vi.spyOn(api, 'request').mockImplementation((c) => Promise.reject(c.data.lignes[0].quantite === 2 ? coupe : conflit))
    connecte()
    await demander('2')
    await garde()
    connecte()
    await demander('3')
    const dit = await screen.findByRole('alert')
    expect(dit.textContent).toMatch(/^La première demande \(2 [^)]+\) est déjà au bureau\. Pour changer la quantité, appelez le bureau\.$/)
    expect(document.body.textContent).not.toMatch(/Idempotency/i)
    const appels = ecrire.mock.calls.length
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Envoyer au bureau' })) })
    connecte()
    await demander('3')
    expect(screen.getByRole('alert').textContent).toBe(dit.textContent)
    expect(ecrire).toHaveBeenCalledTimes(appels)
  })

  it('le même refus reçu au renvoi : la demande refaite ne repart pas', async () => {
    const ecrire = vi.spyOn(api, 'request').mockRejectedValue(coupe)
    connecte()
    await demander('2')
    await garde()
    connecte()
    await demander('3')
    await garde()
    ecrire.mockRejectedValue(conflit)
    await reseau()
    const appels = ecrire.mock.calls.length
    connecte()
    await demander('3')
    expect(screen.getByRole('alert').textContent).toBe('La première demande est déjà au bureau. Pour changer la quantité, appelez le bureau.')
    expect(ecrire).toHaveBeenCalledTimes(appels)
  })
})

describe('Chercher au téléphone : rejeu contre un vrai serveur', () => {
  it('la fiche ouverte directement revient à l’accueil du téléphone', async () => {
    servir()
    monter()
    await screen.findByText('OND-HW-6K')
    fireEvent.click(screen.getByRole('button', { name: /Revenir|Retour/ }))
    expect(screen.getByTestId('ici').textContent).toBe('/stock/aujourdhui')
  })

  it('dit les articles mis de côté, pour que le compte tombe juste', async () => {
    servir({ produit: { quantite_stock: 7, quantite_disponible: 1, quantite_reservee: 4, quantite_mise_de_cote: 2 } })
    monter()
    expect(await screen.findByText('Sous le seuil de 3. 4 sont promis, 2 mis de côté.')).toBeTruthy()
  })

  it('tout étant chargé, pas de bouton doré « Charger pour… »', async () => {
    const api_ = servir({ chargement: { charge: true, lignes: [] } })
    monter()
    await screen.findByText('OND-HW-6K')
    await screen.findByText('Villa Idrissi')
    await vi.waitFor(() => expect(api_.mock.calls.some(([u]) => u === '/stock/gestes/a-charger/')).toBe(true))
    await vi.waitFor(() => expect(screen.queryByRole('link', { name: /^Charger pour/ })).toBeNull())
  })
})

describe('Chercher — commande confirmée à une autre date', () => {
  it('annonce la date confirmée, et la plus proche se juge sur elle', () => {
    const sources = [
      { quantite_restante: 10, date_livraison_prevue: '2026-12-26', date_confirmee_fournisseur: '2027-01-04' },
      { quantite_restante: 4, date_livraison_prevue: '2026-12-28' },
    ]
    expect(prochainArrivage({ bcf_sources_en_commande: sources })).toEqual({ date: '2026-12-28', quantite: 4 })
    expect(prochainArrivage({ bcf_sources_en_commande: [sources[0]] })).toEqual({ date: '2027-01-04', quantite: 10 })
  })
})
