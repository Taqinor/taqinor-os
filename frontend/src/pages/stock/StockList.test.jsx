import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { configureStore } from '@reduxjs/toolkit'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'

/* ============================================================================
   STKCAT14 — le rail de catégories filtre par ID, jamais par nom.
   Régression 851e1e3c (2026-06-21) : le rail posait `activeCat` (nom) mais le
   memo `filtered` ne le lisait plus jamais — cliquer une catégorie ne
   filtrait rien. Ce fichier est le PREMIER test d'écran de StockList.

   Harnais copié du patron `MouvementsPage.test.jsx` / `FournisseursStock.test.jsx`
   (store redux minimal `{ auth, stock }`, stockSlice mocké en actions noop) —
   étendu ici avec les mocks nécessaires aux dépendances lourdes de StockList
   (PilotageStock, vues enregistrées serveur) qui n'ont rien à voir avec le
   rail de catégories.
   ========================================================================== */

// ASTK252 — stockApi RÉEL : seule la frontière HTTP `../../api/axios` est
// simulée ; les assertions portent sur la méthode et l'URL réellement appelées.
const http = vi.hoisted(() => ({
  get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn(),
}))
vi.mock('../../api/axios', () => ({ default: http }))
vi.mock('../../api/stockApi', () => vi.importActual('../../api/stockApi'))
const URL_INVENTAIRE = '/stock/produits/inventaire/'
const postsInventaire = () => http.post.mock.calls.filter(([url]) => url === URL_INVENTAIRE)

// ASTK83 — capture le rappel « Annuler » du toast de désarchivage.
vi.mock('../../lib/toast', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, toastWithUndo: vi.fn() }
})

vi.mock('../../features/stock/store/stockSlice', () => ({
  fetchProduits: vi.fn(() => ({ type: 'stock/fetchProduits/noop' })),
  fetchProduitsArchived: () => ({ type: 'stock/fetchProduitsArchived/noop' }),
  fetchCategories: () => ({ type: 'stock/fetchCategories/noop' }),
  fetchFournisseurs: () => ({ type: 'stock/fetchFournisseurs/noop' }),
  updateProduit: () => ({ type: 'stock/updateProduit/noop' }),
  deleteProduit: vi.fn(() => ({ type: 'stock/deleteProduit/noop' })),
  // ASTK83 — thunk simulé : `dispatch(unarchiveProduit(id)).unwrap()`.
  unarchiveProduit: vi.fn(() => () => ({ unwrap: () => Promise.resolve({}) })),
  forceDeleteArchivedProduit: () => ({ type: 'stock/forceDeleteArchivedProduit/noop' }),
}))

// PilotageStock (VX33) tire son propre store singleton + stockApi + charts :
// hors sujet pour le rail de catégories, ouvert par défaut sur StockList
// (`showPilotage` initial `true`) — un stub évite tout ce bruit.
vi.mock('./PilotageStock', () => ({ default: () => null }))

// Vues enregistrées serveur (NTUX2) : `createViewMock` exporté par le mock
// pour espionner l'appel de `saveCurrentStockView` (aller-retour de vue).
vi.mock('../../features/uxviews/useServerSavedViews', () => {
  const createView = vi.fn().mockResolvedValue({})
  return {
    __esModule: true,
    createViewMock: createView,
    useServerSavedViews: () => ({ createView }),
    default: () => ({ createView }),
  }
})

// Stub du popover réel (liste/gère les vues serveur) : deux boutons de test
// simulent l'application d'une vue déjà enregistrée — nouveau format
// (`activeCatIds`) et ancien format hérité (`activeCat`, nom).
vi.mock('../../features/uxviews/ViewsManagerPopover', () => ({
  default: ({ onApply }) => (
    <div>
      <button type="button" onClick={() => onApply({ activeCatIds: [2] })}>
        __apply_view_activeCatIds__
      </button>
      <button type="button" onClick={() => onApply({ activeCat: 'Onduleurs' })}>
        __apply_view_legacy_onduleurs__
      </button>
      <button type="button" onClick={() => onApply({ activeCat: 'Categorie Disparue' })}>
        __apply_view_legacy_inconnue__
      </button>
    </div>
  ),
}))

import { toastWithUndo } from '../../lib/toast'
import { deleteProduit, fetchProduits, unarchiveProduit } from '../../features/stock/store/stockSlice'
import { createViewMock } from '../../features/uxviews/useServerSavedViews'
import StockList from './StockList.jsx'
import { produitStockBase } from './catalogue.testHelpers.js'
import { installJsdomPolyfills } from './__tests__/jsdomPolyfills.js'

const CAT_PANNEAUX = { id: 1, nom: 'Panneaux', ordre: 1 }
const CAT_ONDULEURS = { id: 2, nom: 'Onduleurs', ordre: 2 }

const baseProduit = (over = {}) => ({
  ...produitStockBase,
  categorie: CAT_PANNEAUX,
  ...over,
})

const panneau = baseProduit({ id: 1, nom: 'Panneau 550 Wc', sku: 'PAN-550', categorie: CAT_PANNEAUX })
const onduleur = baseProduit({
  id: 2, nom: 'Onduleur Deye 5 kW', sku: 'OND-DEY-5', categorie: CAT_ONDULEURS,
})
const orphelin = baseProduit({
  id: 3, nom: 'Produit Sans Categorie', sku: 'ORPH-1', categorie: null,
})

function makeStore({
  role = 'admin', permissions = [],
  produits = [panneau, onduleur, orphelin],
  categories = [CAT_PANNEAUX, CAT_ONDULEURS],
  produitsArchived = [], error = null,
} = {}) {
  return configureStore({
    reducer: {
      auth: (s = { role, role_nom: role, permissions }) => s,
      stock: (s = {
        produits, produitsArchived, categories, fournisseurs: [], loading: false, error,
      }) => s,
    },
  })
}

function renderPage(opts, url = null) {
  return render(
    <Provider store={makeStore(opts)}>
      <MemoryRouter initialEntries={url ? [url] : undefined}>
        <ThemeProvider><StockList /></ThemeProvider>
      </MemoryRouter>
    </Provider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  http.get.mockResolvedValue({ data: [] })
  http.post.mockImplementation(async (url) => ({
    data: url === '/stock/produits/export-xlsx/' ? new Blob(['x']) : {} }))
  http.patch.mockResolvedValue({ data: {} })
  http.delete.mockResolvedValue({ status: 204, data: {} })
  URL.createObjectURL = vi.fn(() => 'blob:mock-url')
  URL.revokeObjectURL = vi.fn()
  installJsdomPolyfills()
})

describe('StockList — rail de catégories filtre par ID (STKCAT14)', () => {
  it('clic sur une catégorie → seuls ses produits restent affichés', () => {
    renderPage()
    // Le catalogue complet est visible au départ (chaque produit peut être
    // rendu deux fois : ligne de tableau + carte mobile — DataTable engine).
    expect(screen.queryAllByText('Onduleur Deye 5 kW').length).toBeGreaterThan(0)
    expect(screen.queryAllByText('Panneau 550 Wc').length).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole('button', { name: /Onduleurs/ }))

    expect(screen.queryAllByText('Onduleur Deye 5 kW').length).toBeGreaterThan(0)
    expect(screen.queryAllByText('Panneau 550 Wc').length).toBe(0)
    expect(screen.queryAllByText('Produit Sans Categorie').length).toBe(0)
  })

  it('la facette « Sans catégorie » ne montre que les produits sans catégorie', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /Sans catégorie/ }))
    expect(screen.queryAllByText('Produit Sans Categorie').length).toBeGreaterThan(0)
    expect(screen.queryAllByText('Panneau 550 Wc').length).toBe(0)
    expect(screen.queryAllByText('Onduleur Deye 5 kW').length).toBe(0)
  })

  it('« Tout le catalogue » réaffiche tout après une catégorie active', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /Onduleurs/ }))
    expect(screen.queryAllByText('Panneau 550 Wc').length).toBe(0)

    fireEvent.click(screen.getByRole('button', { name: /Tout le catalogue/ }))
    expect(screen.queryAllByText('Panneau 550 Wc').length).toBeGreaterThan(0)
    expect(screen.queryAllByText('Onduleur Deye 5 kW').length).toBeGreaterThan(0)
    expect(screen.queryAllByText('Produit Sans Categorie').length).toBeGreaterThan(0)
  })

  it('la recherche court-circuite le rail : une catégorie active n\'empêche pas un résultat d\'une AUTRE catégorie', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /Onduleurs/ }))
    expect(screen.queryAllByText('Panneau 550 Wc').length).toBe(0)

    fireEvent.change(screen.getByPlaceholderText('Chercher partout…'), {
      target: { value: 'Panneau 550' },
    })
    // Recherche active : le résultat traverse TOUT le catalogue, la catégorie
    // « Onduleurs » sélectionnée dans le rail est court-circuitée.
    expect(screen.queryAllByText('Panneau 550 Wc').length).toBeGreaterThan(0)
  })
})

describe('StockList — vue enregistrée : aller-retour + migration héritée (STKCAT14)', () => {
  it('sauvegarde la vue courante avec activeCatIds, puis la réapplique (aller-retour)', () => {
    const promptSpy = vi.spyOn(window, 'prompt').mockReturnValue('Ma vue Onduleurs')
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: /Onduleurs/ }))
    fireEvent.click(screen.getByText('⭐ Enregistrer cette vue'))
    expect(createViewMock).toHaveBeenCalledWith(expect.objectContaining({
      configuration: expect.objectContaining({ activeCatIds: [2] }),
    }))

    // Retour à « tout le catalogue », puis on réapplique la vue enregistrée
    // (simulée par le stub de ViewsManagerPopover) — le filtre doit revenir.
    fireEvent.click(screen.getByRole('button', { name: /Tout le catalogue/ }))
    expect(screen.queryAllByText('Panneau 550 Wc').length).toBeGreaterThan(0)

    fireEvent.click(screen.getByText('__apply_view_activeCatIds__'))
    expect(screen.queryAllByText('Onduleur Deye 5 kW').length).toBeGreaterThan(0)
    expect(screen.queryAllByText('Panneau 550 Wc').length).toBe(0)

    promptSpy.mockRestore()
  })

  it('migre une vue héritée `activeCat` (nom) vers l\'id à la lecture', () => {
    renderPage()
    fireEvent.click(screen.getByText('__apply_view_legacy_onduleurs__'))
    expect(screen.queryAllByText('Onduleur Deye 5 kW').length).toBeGreaterThan(0)
    expect(screen.queryAllByText('Panneau 550 Wc').length).toBe(0)
  })

  it('un nom de catégorie inconnu (vue héritée) est ignoré — le filtre courant ne bouge pas', () => {
    renderPage()
    fireEvent.click(screen.getByText('__apply_view_legacy_onduleurs__'))
    expect(screen.queryAllByText('Panneau 550 Wc').length).toBe(0)

    fireEvent.click(screen.getByText('__apply_view_legacy_inconnue__'))
    // Nom introuvable dans `categories` : ignoré, la sélection « Onduleurs »
    // reste active — jamais un repli silencieux sur « tout le catalogue ».
    expect(screen.queryAllByText('Onduleur Deye 5 kW').length).toBeGreaterThan(0)
    expect(screen.queryAllByText('Panneau 550 Wc').length).toBe(0)
  })
})

/* ============================================================================
   STKCAT26 — Catalogue sur le moteur DataTable : export unique (le bouton
   d'export dupliqué de l'en-tête a disparu, `onExport` de CatalogueTable
   délègue au même endpoint xlsx serveur) + bascule groupement par catégorie.
   viewBuilder et la recherche moteur (`searchable`) ne sont PAS câblés — cf.
   CatalogueTable.jsx (raison documentée en commentaire) : incompatibles sans
   refonte plus large avec, respectivement, le format de vue de STKCAT14 et le
   court-circuit recherche/rail déjà testé plus haut. Le mode kanban n'existe
   pas dans le moteur (aucune trace de « kanban » dans DataTable.jsx).
   ========================================================================== */
describe('StockList — export unique sur le moteur DataTable (STKCAT26)', () => {
  it('le bouton d\'export dupliqué de l\'en-tête a disparu', () => {
    renderPage()
    expect(screen.queryByText('Exporter Excel')).toBeNull()
  })

  it('l\'export de CatalogueTable délègue au xlsx serveur avec les produits affichés', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /Onduleurs/ }))

    fireEvent.click(screen.getByRole('button', { name: 'Exporter' }))

    await waitFor(() => expect(http.post).toHaveBeenCalledWith(
      '/stock/produits/export-xlsx/', { ids: [onduleur.id] }, { responseType: 'blob' }))
  })

  it('la bascule « Grouper par catégorie » change son propre libellé', () => {
    renderPage()
    const toggle = screen.getByRole('button', { name: /Grouper par catégorie/ })
    fireEvent.click(toggle)
    expect(screen.getByRole('button', { name: /Catégories groupées/ })).toBeInTheDocument()
  })
})

/* ============================================================================
   ASTK83 (C-ASTK-017, S1) — « Annuler » un désarchivage RÉ-ARCHIVE le produit
   (PATCH is_archived=true) ; il ne le SUPPRIME jamais (l'ancien onUndo
   appelait deleteProduit : un produit sans relation disparaissait pour de bon).
   ========================================================================== */
/* ASTK209 (C-ASTK-053, MVT-22) — l'inventaire physique ne tronque plus 7.5
   en 7 (parseInt muet) : l'erreur s'affiche sous le champ fautif et rien
   n'est envoyé tant qu'une ligne est invalide. */
describe('StockList — inventaire physique : quantités entières (ASTK209)', () => {
  const ouvrirInventaire = async () => {
    fireEvent.click(screen.getAllByRole('button', { name: /^Inventaire$/ })[0])
    return screen.findByRole('dialog')
  }

  it("7.5 affiche une erreur et n'envoie rien", async () => {
    renderPage()
    await ouvrirInventaire()
    const champ = screen.getByLabelText('Compté — Panneau 550 Wc')
    fireEvent.change(champ, { target: { value: '7.5' } })
    fireEvent.click(screen.getByRole('button', { name: "Valider l'inventaire" }))
    expect(await screen.findByText('Quantité entière ≥ 0 attendue.')).toBeInTheDocument()
    expect(champ).toHaveAttribute('aria-invalid', 'true')
    expect(postsInventaire()).toHaveLength(0)
  })

  it('un négatif est refusé ; une saisie entière part telle quelle', async () => {
    renderPage()
    await ouvrirInventaire()
    fireEvent.change(screen.getByLabelText('Compté — Panneau 550 Wc'), { target: { value: '-3' } })
    fireEvent.change(screen.getByLabelText('Compté — Onduleur Deye 5 kW'), { target: { value: '7' } })
    fireEvent.click(screen.getByRole('button', { name: "Valider l'inventaire" }))
    expect(await screen.findByText('Quantité entière ≥ 0 attendue.')).toBeInTheDocument()
    expect(postsInventaire()).toHaveLength(0)

    fireEvent.change(screen.getByLabelText('Compté — Panneau 550 Wc'), { target: { value: '7' } })
    fireEvent.click(screen.getByRole('button', { name: "Valider l'inventaire" }))
    await waitFor(() => expect(http.post).toHaveBeenCalledWith(URL_INVENTAIRE, {
      motif: '',
      lignes: [{ produit: 1, quantite_comptee: 7 }, { produit: 2, quantite_comptee: 7 }],
    }))
  })

  it('le 400 serveur par ligne est affiché sous le champ du produit', async () => {
    http.post.mockRejectedValueOnce({
      response: { status: 400, data: { error: 'x', lignes: { 0: ['Quantité entière ≥ 0 attendue.'] } } },
    })
    renderPage()
    await ouvrirInventaire()
    fireEvent.change(screen.getByLabelText('Compté — Panneau 550 Wc'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: "Valider l'inventaire" }))
    expect(await screen.findByText('Quantité entière ≥ 0 attendue.')).toBeInTheDocument()
    expect(screen.getByLabelText('Compté — Panneau 550 Wc')).toHaveAttribute('aria-invalid', 'true')
  })
})

describe('StockList — annuler un désarchivage (ASTK83)', () => {
  it('annuler un désarchivage ré-archive sans supprimer', async () => {
    const archive = baseProduit({ id: 7, nom: 'Ancien câble', sku: 'CAB-OLD', is_archived: true })
    vi.spyOn(window, 'confirm')
    renderPage({ produitsArchived: [archive] })
    fireEvent.click(screen.getByRole('button', { name: /Archivés/ }))
    fireEvent.click((await screen.findAllByLabelText('Désarchiver'))[0])
    // ASTK231 — l'AlertDialog commune remplace la boîte native.
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Désarchiver' }))
    expect(window.confirm).not.toHaveBeenCalled()
    await waitFor(() => expect(toastWithUndo).toHaveBeenCalled())
    const { onUndo } = toastWithUndo.mock.calls[0][0]
    await onUndo()
    // ASTK252 — vérifié à la frontière HTTP : un PATCH de ré-archivage, aucun DELETE.
    expect(http.patch).toHaveBeenCalledWith('/stock/produits/7/', { is_archived: true })
    expect(http.delete).not.toHaveBeenCalled()
    expect(deleteProduit).not.toHaveBeenCalled()
    window.confirm.mockRestore()
  })

  // VX95 — un produit qui a des mouvements n'est pas supprimé mais archivé.
  it('supprimer un produit que le serveur archive : « Annuler » le désarchive', async () => {
    toastWithUndo.mockClear()
    deleteProduit.mockReturnValueOnce(() => ({ unwrap: async () => ({ archived: true, detail: 'Archivé.' }) }))
    renderPage({ produits: [baseProduit({ id: 8, nom: 'Panneau bougé', sku: 'PAN-8' })] })
    await userEvent.click((await screen.findAllByRole('button', { name: "Plus d'actions sur la ligne" }))[0])
    await userEvent.click(await screen.findByRole('menuitem', { name: /Supprimer/ }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Supprimer' }))
    await waitFor(() => expect(toastWithUndo).toHaveBeenCalledTimes(1))
    expect(toastWithUndo.mock.calls[0][0].message).toBe('Produit archivé.')
    await toastWithUndo.mock.calls[0][0].onUndo()
    expect(unarchiveProduit).toHaveBeenCalledWith(8)
  })
})

describe('StockList — derniers transferts : page 1 demandée, total affiché (ENF15)', () => {
  it('demande les 8 plus récents au serveur et dit combien il y en a en tout', async () => {
    const recents = Array.from({ length: 8 }, (_, i) => ({
      id: i + 1, produit_nom: `Produit ${i + 1}`, source_nom: 'Dépôt', destination_nom: 'Van', quantite: 1,
    }))
    http.get.mockImplementation(async (url) => (url === '/stock/transferts/'
      ? { data: { count: 23, next: '/stock/transferts/?page=2', results: recents } }
      : { data: [] }))
    renderPage()
    fireEvent.click(screen.getAllByRole('button', { name: /Transférer/ })[0])
    expect(await screen.findByText(/Derniers transferts \(8 sur 23\)/)).toBeInTheDocument()
    expect(http.get).toHaveBeenCalledWith('/stock/transferts/', {
      params: { ordering: '-date', page: 1, page_size: 8 },
    })
  })
})

// Ouvre « Transférer » et remplit Panneau / Dépôt principal → Camionnette / 3, puis valide.
async function transfererTrois() {
  http.get.mockImplementation(async (url) => {
    if (url === '/stock/emplacements/') {
      return { data: { count: 2, next: null, results: [
        { id: 5, nom: 'Dépôt principal', is_principal: true, archived: false },
        { id: 6, nom: 'Camionnette', is_principal: false, archived: false },
      ] } }
    }
    if (url === '/stock/produits/1/emplacements/') {
      return { data: [
        { emplacement_id: 5, emplacement_nom: 'Dépôt principal', is_principal: true, quantite: 10 },
        { emplacement_id: 6, emplacement_nom: 'Camionnette', is_principal: false, quantite: 0 },
      ] }
    }
    return { data: [] }
  })
  renderPage()
  fireEvent.click(screen.getAllByRole('button', { name: /Transférer/ })[0])
  const dialog = await screen.findByRole('dialog')
  const choisir = async (nom, option) => {
    await userEvent.click(within(dialog).getByRole('combobox', { name: nom }))
    await userEvent.click(await screen.findByRole('option', { name: option }))
  }
  await choisir('Produit', /Panneau 550 Wc/)
  await waitFor(() => expect(http.get).toHaveBeenCalledWith('/stock/produits/1/emplacements/'))
  await choisir('De', 'Dépôt principal')
  await choisir('Vers', 'Camionnette')
  fireEvent.change(within(dialog).getByLabelText('Quantité'), { target: { value: '3' } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Transférer' }))
  return dialog
}

describe('StockList — dialogue « Transférer » : identifiants envoyés en entiers (AAPV74)', () => {
  it('POST stock/transferts/ porte produit/source/destination en nombres, jamais en chaînes', async () => {
    await transfererTrois()
    await waitFor(() => expect(http.post).toHaveBeenCalledWith('/stock/transferts/', {
      produit: 1, source: 5, destination: 6, quantite: 3, note: '',
    }, { headers: { 'Idempotency-Key': expect.any(String) } }))  // ACNC23 — clé d'idempotence en en-tête
  })
})

describe('StockList — refus serveur du transfert sous le champ (AERR84)', () => {
  it('transfert refusé sur la quantité : message sous le champ', async () => {
    http.post.mockImplementation(async (url) => {
      if (url === '/stock/transferts/') {
        return Promise.reject({ response: { status: 400, data: { quantite: ['Quantité insuffisante à la source.'] } } })
      }
      return { data: {} }
    })
    const dialog = await transfererTrois()
    expect(await within(dialog).findByText('Quantité insuffisante à la source.')).toBeInTheDocument()
    expect(within(dialog).queryByText('Échec du transfert.')).toBeNull()
    expect(within(dialog).getByLabelText('Quantité')).toHaveValue(3)
  })
})

describe('StockList — relecture ratée du catalogue (AERR33)', () => {
  it('store `error` avec 3 produits : produits visibles + Réessayer', () => {
    renderPage({ error: 'Network Error' })
    expect(screen.queryAllByText('Panneau 550 Wc').length).toBeGreaterThan(0)
    expect(screen.queryAllByText('Onduleur Deye 5 kW').length).toBeGreaterThan(0)
    expect(screen.queryAllByText('Produit Sans Categorie').length).toBeGreaterThan(0)
    const avis = screen.getByTestId('catalogue-pas-a-jour')
    expect(avis.textContent).toMatch(/Catalogue pas à jour/)
    const avant = fetchProduits.mock.calls.length
    fireEvent.click(within(avis).getByRole('button', { name: 'Réessayer' }))
    expect(fetchProduits.mock.calls.length).toBe(avant + 1)
  })

  it('aucun produit chargé : écran d’erreur plein avec Réessayer', () => {
    renderPage({ error: 'Network Error', produits: [] })
    expect(screen.getByText('Erreur de chargement')).toBeTruthy()
    expect(screen.queryByTestId('catalogue-pas-a-jour')).toBeNull()
    const avant = fetchProduits.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(fetchProduits.mock.calls.length).toBe(avant + 1)
  })
})

describe('R42-11 — `/stock?produit=<id>` (lien « Compléter la fiche … » du calepinage) ouvre LA fiche', () => {
  it('le produit demandé : sa fiche s’ouvre en édition ; un id inconnu laisse la liste', async () => {
    const vue = renderPage({}, '/stock?produit=2')
    expect(await screen.findByRole('dialog', { name: 'Éditer — Onduleur Deye 5 kW' })).toBeInTheDocument()
    vue.unmount()
    renderPage({}, '/stock?produit=99')
    await screen.findByRole('grid')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  /* L92K-5 — « Renseigner » du calepinage arrivait sur « Produits en stock 222 », ni fiche ni champ ouverts. */
  it('ACAL700 : `&champ=temp_coeff_pmax_pct_c` ouvre la fiche, curseur DANS le coefficient de Pmax', async () => {
    renderPage({}, '/stock?produit=1&champ=temp_coeff_pmax_pct_c')
    const fiche = await screen.findByRole('dialog', { name: 'Éditer — Panneau 550 Wc' })
    const case_ = await within(fiche).findByLabelText(/^Coefficient de température Pmax/)
    expect(case_).toHaveFocus() // dès que le champ existe, sans minuterie
  })
  it('ACAL700 : un article hors de la liste chargée est lu seul ; introuvable, l’écran le dit', async () => {
    const reponses = http.get.getMockImplementation()
    http.get.mockImplementation((url, ...reste) => (url === '/stock/produits/1273/'
      ? Promise.resolve({ data: { ...panneau, id: 1273, nom: 'Panneau 715 Wc' } })
      : url === '/stock/produits/1274/' ? Promise.reject({ response: { status: 404 } }) : reponses?.(url, ...reste) ?? Promise.resolve({ data: [] })))
    vi.useFakeTimers({ toFake: ['setInterval'] }) // machine chargée : aucune minuterie ne passe, le curseur est quand même posé
    const vue = renderPage({}, '/stock?produit=1273&champ=temp_coeff_pmax_pct_c')
    const fiche = await screen.findByRole('dialog', { name: 'Éditer — Panneau 715 Wc' })
    expect(await within(fiche).findByLabelText(/^Coefficient de température Pmax/)).toHaveFocus()
    vi.useRealTimers()
    vue.unmount()
    renderPage({}, '/stock?produit=1274')
    expect(await screen.findByText(/L’article demandé n’est plus au catalogue/)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('ADRG106 — « Supprimer » du catalogue suit `stock_supprimer`', () => {
  const menuDeLigne = async () => {
    const grid = await screen.findByRole('grid')
    const row = within(grid).getByText('Panneau 550 Wc', { exact: true }).closest('tr')
    await userEvent.click(within(row).getByRole('button', { name: "Plus d'actions sur la ligne" }))
    await screen.findByRole('menu')
  }
  it('Admin Ventes (stock_supprimer, palier normal) : « Supprimer » ; Responsable sans le code : absent', async () => {
    const vue = renderPage({ role: 'normal', permissions: ['stock_voir', 'stock_modifier', 'stock_supprimer'] })
    await menuDeLigne()
    expect(screen.getByRole('menuitem', { name: /Supprimer/ })).toBeInTheDocument()
    vue.unmount()
    renderPage({ role: 'responsable', permissions: ['stock_voir', 'stock_modifier'] })
    await menuDeLigne()
    expect(screen.queryByRole('menuitem', { name: /Supprimer/ })).toBeNull()
  })
})

describe('StockList — mise au rebut suit `stock_magasin`', () => {
  const ouvrirMenu = async () => {
    const grille = await screen.findByRole('grid')
    const ligne = within(grille).getByText('Panneau 550 Wc', { exact: true }).closest('tr')
    await userEvent.click(within(ligne).getByRole('button', { name: "Plus d'actions sur la ligne" }))
    return screen.findByRole('menu')
  }
  it('Magasin : « Mettre au rebut » au menu de la ligne ; rôle sans `stock_magasin` : absent', async () => {
    const vue = renderPage({ role: 'normal', permissions: ['stock_voir', 'stock_magasin'] })
    await ouvrirMenu()
    expect(screen.getByRole('menuitem', { name: /Mettre au rebut/ })).toBeInTheDocument()
    vue.unmount()
    renderPage({ role: 'normal', permissions: ['stock_voir', 'stock_modifier', 'stock_mouvement'] })
    await ouvrirMenu()
    expect(screen.queryByRole('menuitem', { name: /Mettre au rebut/ })).toBeNull()
  })
})

describe('StockList — « Transférer » suit `stock_magasin` (ASTK283)', () => {
  it('`stock_modifier` et `stock_mouvement` sans `stock_magasin` : absent ; avec : présent', () => {
    const vue = renderPage({ role: 'responsable', permissions: ['stock_voir', 'stock_modifier', 'stock_mouvement'] })
    expect(screen.queryByRole('button', { name: /Transférer/ })).toBeNull()
    vue.unmount()
    renderPage({ role: 'normal', permissions: ['stock_voir', 'stock_magasin'] })
    expect(screen.getAllByRole('button', { name: /Transférer/ }).length).toBeGreaterThan(0)
  })
})

describe('ADRG129 — export xlsx serveur de la table catalogue suit `stock_export`', () => {
  // Sans `stock_export`, la table ne reçoit plus l'export serveur ; le repli CSV
  // navigateur du moteur DataTable (bouton générique) relève d'ADRG77 (D-ADRG-4).
  const exportsServeur = () => http.post.mock.calls.filter(([url]) => url === '/stock/produits/export-xlsx/')
  beforeEach(() => {
    if (!URL.createObjectURL) URL.createObjectURL = () => 'blob:test'
    if (!URL.revokeObjectURL) URL.revokeObjectURL = () => {}
  })
  it('sans stock_export : table catalogue sans Exporter', async () => {
    const vue = renderPage({ role: 'responsable', permissions: ['stock_voir', 'crm_voir'] })  // Commercial responsable
    fireEvent.click(screen.getByRole('button', { name: 'Exporter' }))
    await new Promise((r) => { setTimeout(r, 0) })
    expect(exportsServeur()).toHaveLength(0)
    vue.unmount()
    renderPage({ role: 'responsable', permissions: ['stock_voir', 'stock_export'] })  // Technicien responsable
    fireEvent.click(screen.getByRole('button', { name: 'Exporter' }))
    await waitFor(() => expect(exportsServeur()).toHaveLength(1))
  })
})

describe('D-ACAL-152 — Technicien : aucun prix de vente à l’écran du stock', () => {
  const sansPrixServi = (p) => { const { prix_vente: _pv, ...reste } = p; return reste }
  const TECH = {
    role: 'normal', permissions: ['stock_voir', 'stock_mouvement'],
    produits: [panneau, onduleur, orphelin].map(sansPrixServi),
  }
  const entetes = () => screen.getAllByRole('columnheader').map((h) => h.textContent)

  it('technicien : ni colonnes de prix, ni filtre « Sans prix », ni jauge de prix ; les produits restent listés', () => {
    renderPage(TECH)
    expect(entetes().some((t) => /Prix vente HT|Prix TTC/.test(t))).toBe(false)
    expect(screen.queryByText('Sans prix (à renseigner)')).toBeNull()
    expect(screen.queryByText('Prix renseigné')).toBeNull()
    expect(screen.queryByText(/NaN/)).toBeNull()
    expect(screen.getAllByText(/Onduleur Deye 5 kW/).length).toBeGreaterThan(0)
  })

  it('compte avec le droit (`prix_vente_voir`) : colonnes de prix et filtre rendus', () => {
    renderPage({ role: 'normal', permissions: ['stock_voir', 'prix_vente_voir'] })
    expect(entetes().some((t) => /Prix vente HT/.test(t))).toBe(true)
    expect(entetes().some((t) => /Prix TTC/.test(t))).toBe(true)
    expect(screen.getByText('Sans prix (à renseigner)')).toBeInTheDocument()
  })
})

