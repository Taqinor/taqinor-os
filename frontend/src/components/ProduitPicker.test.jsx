// QP1 — Filtre du picker produit par type de slot (via classifyProduct). On
// vérifie que `typeFilter` restreint bien la liste affichée au type attendu
// (ex. seuls les onduleurs hybrides pour une ligne « Onduleur hybride ») et
// que sans typeFilter (ligne non typée) la liste reste complète.
//
// QG6 — le picker consulte maintenant le hook de rôle (useCanCreateProduit,
// via react-redux) pour afficher/masquer « + Nouveau ». Les rendus passent
// donc par un Provider Redux minimal (voir renderPicker + ProduitPicker.qg6).

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import authReducer from '../features/auth/store/authSlice'
import ProduitPicker from './ProduitPicker'
import ProduitQuickCreateModal from './ProduitQuickCreateModal'
import stockApi from '../api/stockApi'

// jsdom n'implémente pas scrollIntoView (utilisé par le picker pour garder le
// curseur visible pendant la navigation clavier) — no-op suffisant en test.
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {}
}

const PRODUITS = [
  { id: 1, nom: 'Onduleur Hybride Deye 6kW', prix_vente: 8000, tva: 20, is_archived: false },
  { id: 2, nom: 'Onduleur Réseau Huawei 5kW', prix_vente: 6000, tva: 20, is_archived: false },
  { id: 3, nom: 'Panneau Solaire 550W', prix_vente: 900, tva: 10, is_archived: false },
  { id: 4, nom: 'Batterie Lithium 5kWh', prix_vente: 15000, tva: 20, is_archived: false },
]

function makeStore({ role_nom = 'Magasinier', permissions = [] } = {}) {
  return configureStore({
    reducer: { auth: authReducer },
    preloadedState: {
      auth: {
        user: { id: 1 }, role: 'normal', role_nom, permissions,
        isAuthenticated: true, loading: false,
      },
    },
  })
}

function renderPicker(props, authState) {
  return render(
    <Provider store={makeStore(authState)}><ProduitPicker {...props} /></Provider>,
  )
}

function openPicker() {
  fireEvent.click(screen.getByRole('button'))
}

describe('ProduitPicker typeFilter (QP1)', () => {
  it('sans typeFilter, affiche tous les produits', () => {
    renderPicker({ produits: PRODUITS, value: '', onChange: () => {} })
    openPicker()
    expect(screen.getByText('Onduleur Hybride Deye 6kW')).toBeInTheDocument()
    expect(screen.getByText('Onduleur Réseau Huawei 5kW')).toBeInTheDocument()
    expect(screen.getByText('Panneau Solaire 550W')).toBeInTheDocument()
    expect(screen.getByText('Batterie Lithium 5kWh')).toBeInTheDocument()
  })

  it('avec typeFilter="onduleur_hybride", ne montre que les onduleurs hybrides', () => {
    renderPicker({ produits: PRODUITS, value: '', onChange: () => {}, typeFilter: 'onduleur_hybride' })
    openPicker()
    expect(screen.getByText('Onduleur Hybride Deye 6kW')).toBeInTheDocument()
    expect(screen.queryByText('Onduleur Réseau Huawei 5kW')).not.toBeInTheDocument()
    expect(screen.queryByText('Panneau Solaire 550W')).not.toBeInTheDocument()
    expect(screen.queryByText('Batterie Lithium 5kWh')).not.toBeInTheDocument()
  })

  it('avec typeFilter="panneau", ne montre que les panneaux', () => {
    renderPicker({ produits: PRODUITS, value: '', onChange: () => {}, typeFilter: 'panneau' })
    openPicker()
    expect(screen.getByText('Panneau Solaire 550W')).toBeInTheDocument()
    expect(screen.queryByText('Onduleur Hybride Deye 6kW')).not.toBeInTheDocument()
  })

  it('avec typeFilter="batterie", ne montre que les batteries', () => {
    renderPicker({ produits: PRODUITS, value: '', onChange: () => {}, typeFilter: 'batterie' })
    openPicker()
    expect(screen.getByText('Batterie Lithium 5kWh')).toBeInTheDocument()
    expect(screen.queryByText('Onduleur Réseau Huawei 5kW')).not.toBeInTheDocument()
  })
})

// QG6 — « + Nouveau produit » n'apparaît que pour Directeur/Commercial
// responsable (hook QG5) ; sélection auto sur la ligne après création.
// STKCAT13 — `getCategories` par défaut résout une liste VIDE (silencieux) :
// un test qui ne s'intéresse pas à la catégorie n'a rien à configurer pour
// que « Nouveau » reste utilisable (les tests STKCAT13 ci-dessous surchargent
// cette résolution pour leurs propres assertions).
vi.mock('../api/stockApi', () => ({
  default: {
    createProduit: vi.fn(),
    getCategories: vi.fn(() => Promise.resolve({ data: { results: [] } })),
  },
}))

// STKCAT13 — jsdom n'ouvre pas de façon fiable le Radix Select (portail +
// pointer events) : pattern déjà établi du dépôt (paie/PaieDeclarations.test.jsx,
// monitoring/ClientPortalPage.test.jsx, sav/TicketWorksheetPanel.test.jsx) — on
// remplace ses primitives par un <select> natif ; le reste de `../ui` (Dialog,
// Button, Input, Label…) reste RÉEL, donc le test continue de valider la vraie
// modale.
vi.mock('../ui', async (importActual) => {
  const actual = await importActual()
  const Passthrough = ({ children }) => <>{children}</>
  return {
    ...actual,
    Select: ({ value, onValueChange, children }) => (
      <select role="combobox" aria-label="Catégorie" value={value}
        onChange={(e) => onValueChange(e.target.value)}>
        {children}
      </select>
    ),
    SelectTrigger: Passthrough,
    SelectValue: () => null,
    SelectContent: Passthrough,
    SelectItem: ({ value, children }) => <option value={value}>{children}</option>,
  }
})

describe('ProduitPicker — QG6 quick-create (rôle-gated)', () => {
  it("n'affiche pas « Nouveau » pour un rôle non autorisé (Magasinier)", () => {
    renderPicker({ produits: PRODUITS, value: '', onChange: () => {} },
      { role_nom: 'Magasinier', permissions: ['stock_creer'] })
    openPicker()
    expect(screen.queryByTitle('Nouveau produit')).not.toBeInTheDocument()
  })

  it('affiche « Nouveau » pour Directeur et crée + sélectionne le produit', async () => {
    stockApi.createProduit.mockResolvedValue({
      data: { id: 99, nom: 'Onduleur Test', prix_vente: 5000, is_archived: false },
    })
    const onChange = vi.fn()
    const onProduitCreated = vi.fn()
    renderPicker(
      { produits: PRODUITS, value: '', onChange, onProduitCreated },
      { role_nom: 'Directeur', permissions: ['stock_creer'] },
    )
    openPicker()
    fireEvent.click(screen.getByTitle('Nouveau produit'))
    fireEvent.change(screen.getByLabelText(/Nom du produit/), { target: { value: 'Onduleur Test' } })
    await waitFor(() => expect(screen.getByRole('button', { name: /Créer et sélectionner/ })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: /Créer et sélectionner/ }))
    await waitFor(() => expect(stockApi.createProduit).toHaveBeenCalled())
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('99'))
    expect(onProduitCreated).toHaveBeenCalledWith(
      expect.objectContaining({ id: 99, nom: 'Onduleur Test' }))
  })

  it('affiche « Nouveau » pour Commercial responsable', () => {
    renderPicker({ produits: PRODUITS, value: '', onChange: () => {} },
      { role_nom: 'Commercial responsable', permissions: ['stock_creer'] })
    openPicker()
    expect(screen.getByTitle('Nouveau produit')).toBeInTheDocument()
  })
})

// STKCAT12 — UNION jamais substitution : un produit hors mot-clé mais dont la
// CATÉGORIE est typée (ex. « Pergola » rangée en catégorie structure) doit
// être visible et sélectionnable dans la section « Recommandé pour cette
// ligne » — c'était le bug (« Pergola introuvable ») : avant STKCAT12, un
// typeFilter FILTRAIT `actifs` par seul mot-clé et la rendait invisible pour
// toujours, même en cherchant.
const PRODUITS_STKCAT12 = [
  ...PRODUITS,
  {
    id: 5, nom: 'Pergola', prix_vente: '500', tva: 20, is_archived: false,
    categorie_type: 'structure',
    categorie: { nom: 'Structures & fixation', type_equipement: 'structure' },
  },
  {
    id: 6, nom: 'Socles', prix_vente: 300, tva: 20, is_archived: false,
    categorie: { nom: 'Structures & fixation' },
  },
]

describe('ProduitPicker — STKCAT12 sections Recommandé / Tout le catalogue', () => {
  it('« Pergola » (catégorie typée structure, pas de mot-clé) est visible et sélectionnable dans Recommandé pour typeFilter="structure"', () => {
    renderPicker({ produits: PRODUITS_STKCAT12, value: '', onChange: () => {}, typeFilter: 'structure' })
    openPicker()
    expect(screen.getByText('Recommandé pour cette ligne')).toBeInTheDocument()
    const btn = screen.getByText('Pergola').closest('button')
    expect(btn).not.toBeNull()
    expect(btn).not.toBeDisabled()
  })

  it('« Pergola » reste dans Recommandé pour typeFilter="structure_acier" (même famille)', () => {
    renderPicker({ produits: PRODUITS_STKCAT12, value: '', onChange: () => {}, typeFilter: 'structure_acier' })
    openPicker()
    const btn = screen.getByText('Pergola').closest('button')
    expect(btn).not.toBeDisabled()
  })

  it('une ligne « socle » liste « Socles » dans Recommandé ; le reste (ex. panneaux) reste atteignable via la recherche, jamais perdu', () => {
    renderPicker({ produits: PRODUITS_STKCAT12, value: '', onChange: () => {}, typeFilter: 'socle' })
    openPicker()
    // Sans recherche : seule la section Recommandé (comportement historique).
    expect(screen.getByText('Socles')).toBeInTheDocument()
    expect(screen.queryByText('Panneau Solaire 550W')).not.toBeInTheDocument()
    expect(screen.queryByText(/Tout le catalogue/)).not.toBeInTheDocument()
    // Indice honnête : annonce le total du catalogue, pas le seul sous-compte.
    expect(screen.getByText(/Tapez pour chercher dans \d+ produits/)).toBeInTheDocument()
    // Dès la recherche : le panneau (hors prédicat socle) redevient visible,
    // groupé sous « Tout le catalogue » — jamais une substitution permanente.
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'panneau' } })
    expect(screen.getByText(/Tout le catalogue/)).toBeInTheDocument()
    expect(screen.getByText('Panneau Solaire 550W')).toBeInTheDocument()
  })

  it('requête vide n\'affiche jamais « Aucun produit pour «  » » — même quand Recommandé est vide (0 ligne)', () => {
    // typeFilter sans aucune correspondance mot-clé NI famille dans PRODUITS :
    // Recommandé est vide et, requête vide, « Tout le catalogue » ne s'affiche
    // pas non plus → 0 ligne. L'état vide doit rester honnête (juste l'indice
    // de recherche), jamais « Aucun produit pour «  » » (pas de recherche tapée).
    renderPicker({ produits: PRODUITS, value: '', onChange: () => {}, typeFilter: 'batterie_gel_inconnue' })
    openPicker()
    expect(screen.queryByText(/Aucun produit pour/)).not.toBeInTheDocument()
    expect(screen.getByText(/Tapez pour chercher dans \d+ produits/)).toBeInTheDocument()
  })

  it('une recherche sans résultat affiche « Aucun produit pour « <query> » »', () => {
    renderPicker({ produits: PRODUITS, value: '', onChange: () => {} })
    openPicker()
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'zzz-inexistant' } })
    expect(screen.getByText(/Aucun produit pour/)).toBeInTheDocument()
  })
})

// STKCAT13 — Création rapide : select Catégorie optionnel + `defaultCategorieId`.
// Directeur/Commercial responsable seulement (même garde QG6) ; la catégorie
// n'est JAMAIS requise, et n'est pré-sélectionnée que quand la famille de la
// ligne désigne SANS AMBIGÜITÉ (exactement une) catégorie typée de la société.
async function ouvrirNouveau(authState) {
  renderPicker(
    { produits: PRODUITS, value: '', onChange: () => {} },
    authState ?? { role_nom: 'Directeur', permissions: ['stock_creer'] },
  )
  openPicker()
  fireEvent.click(screen.getByTitle('Nouveau produit'))
  // Le select Catégorie est affiché dès l'ouverture, AVANT l'arrivée des
  // catégories : un test qui en choisit une (ou juge la pré-sélection) doit
  // attendre ses options.
  await waitFor(() => expect(screen.getByRole('combobox', { name: 'Catégorie' })).toBeInTheDocument())
  // L'envoi attend la liste des catégories.
  await waitFor(() => expect(screen.getByRole('button', { name: /Créer et sélectionner/ })).toBeEnabled())
}

describe('ProduitPicker — STKCAT13 création rapide : catégorie optionnelle', () => {
  it('payload SANS choix de catégorie : pas de clé categorie_id (jamais requise)', async () => {
    stockApi.getCategories.mockResolvedValue({ data: { results: [] } })
    stockApi.createProduit.mockResolvedValueOnce({
      data: { id: 101, nom: 'Sans Catégorie', prix_vente: 100, is_archived: false },
    })
    await ouvrirNouveau()
    fireEvent.change(screen.getByLabelText(/Nom du produit/), { target: { value: 'Sans Catégorie' } })
    fireEvent.click(screen.getByRole('button', { name: /Créer et sélectionner/ }))
    await waitFor(() => expect(stockApi.createProduit).toHaveBeenCalled())
    const payload = stockApi.createProduit.mock.calls.at(-1)[0]
    expect(payload).not.toHaveProperty('categorie_id')
  })

  it('payload AVEC catégorie choisie manuellement : categorie_id porte l\'id choisi', async () => {
    stockApi.getCategories.mockResolvedValue({
      data: {
        results: [
          { id: 7, nom: 'Structures & fixation', type_equipement: 'structure' },
          { id: 8, nom: 'Onduleurs', type_equipement: null },
        ],
      },
    })
    stockApi.createProduit.mockResolvedValueOnce({
      data: { id: 102, nom: 'Avec Catégorie', prix_vente: 100, is_archived: false },
    })
    await ouvrirNouveau()
    await screen.findByRole('option', { name: 'Onduleurs' })
    fireEvent.change(screen.getByRole('combobox', { name: 'Catégorie' }), { target: { value: '8' } })
    fireEvent.change(screen.getByLabelText(/Nom du produit/), { target: { value: 'Avec Catégorie' } })
    fireEvent.click(screen.getByRole('button', { name: /Créer et sélectionner/ }))
    await waitFor(() => expect(stockApi.createProduit).toHaveBeenCalled())
    const payload = stockApi.createProduit.mock.calls.at(-1)[0]
    expect(payload.categorie_id).toBe(8)
  })

  it('defaultCategorieId pré-sélectionne SEULEMENT quand la famille désigne EXACTEMENT une catégorie typée', async () => {
    // typeFilter="structure" → famille="structure" ; UNE SEULE catégorie
    // société porte type_equipement="structure" → pré-sélection automatique,
    // sans que le test touche le select.
    stockApi.getCategories.mockResolvedValue({
      data: {
        results: [
          { id: 7, nom: 'Structures & fixation', type_equipement: 'structure' },
          { id: 8, nom: 'Onduleurs', type_equipement: 'onduleur' },
        ],
      },
    })
    stockApi.createProduit.mockResolvedValueOnce({
      data: { id: 103, nom: 'Pergola Auto', prix_vente: 100, is_archived: false },
    })
    renderPicker(
      { produits: PRODUITS, value: '', onChange: () => {}, typeFilter: 'structure' },
      { role_nom: 'Directeur', permissions: ['stock_creer'] },
    )
    openPicker()
    fireEvent.click(screen.getByTitle('Nouveau produit'))
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Catégorie' })).toHaveValue('7'))
    fireEvent.change(screen.getByLabelText(/Nom du produit/), { target: { value: 'Pergola Auto' } })
    fireEvent.click(screen.getByRole('button', { name: /Créer et sélectionner/ }))
    await waitFor(() => expect(stockApi.createProduit).toHaveBeenCalled())
    const payload = stockApi.createProduit.mock.calls.at(-1)[0]
    expect(payload.categorie_id).toBe(7)
  })

  it('defaultCategorieId reste ABSENT quand 2 catégories partagent la même famille (ambigu → l\'utilisateur choisit)', async () => {
    // Deux catégories "structure" (ex. société avec Structures acier ET alu
    // toutes deux typées "structure") : aucune n'est promue par défaut.
    stockApi.getCategories.mockResolvedValue({
      data: {
        results: [
          { id: 7, nom: 'Structures acier', type_equipement: 'structure' },
          { id: 9, nom: 'Structures alu', type_equipement: 'structure' },
        ],
      },
    })
    stockApi.createProduit.mockResolvedValueOnce({
      data: { id: 104, nom: 'Ambigu', prix_vente: 100, is_archived: false },
    })
    renderPicker(
      { produits: PRODUITS, value: '', onChange: () => {}, typeFilter: 'structure' },
      { role_nom: 'Directeur', permissions: ['stock_creer'] },
    )
    openPicker()
    fireEvent.click(screen.getByTitle('Nouveau produit'))
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Catégorie' })).toBeInTheDocument())
    // Sans ses deux options, « aucune pré-sélection » serait vrai à vide.
    await screen.findByRole('option', { name: 'Structures alu' })
    fireEvent.change(screen.getByLabelText(/Nom du produit/), { target: { value: 'Ambigu' } })
    fireEvent.click(screen.getByRole('button', { name: /Créer et sélectionner/ }))
    await waitFor(() => expect(stockApi.createProduit).toHaveBeenCalled())
    const payload = stockApi.createProduit.mock.calls.at(-1)[0]
    expect(payload).not.toHaveProperty('categorie_id')
  })
})

// D1/D2 — la liste des catégories arrive APRÈS l'ouverture de la modale : ni
// création silencieusement non rangée, ni liste obtenue puis perdue.
const STRUCTURE = { data: { results: [{ id: 7, nom: 'Structures & fixation', type_equipement: 'structure' }] } }
const boutonCreer = () => screen.getByRole('button', { name: /Créer et sélectionner/ })

function differee() {
  let resolve
  const promise = new Promise((r) => { resolve = r })
  return { promise, resolve }
}

function ouvrirNouveauSurStructure() {
  renderPicker(
    { produits: PRODUITS, value: '', onChange: () => {}, typeFilter: 'structure' },
    { role_nom: 'Directeur', permissions: ['stock_creer'] },
  )
  openPicker()
  fireEvent.click(screen.getByTitle('Nouveau produit'))
  fireEvent.change(screen.getByLabelText(/Nom du produit/), { target: { value: 'Rail' } })
}

describe('ProduitPicker — création rapide et chargement des catégories', () => {
  const listeVide = () => stockApi.getCategories.mockReset()
    .mockImplementation(() => Promise.resolve({ data: { results: [] } }))
  beforeEach(() => { listeVide(); stockApi.createProduit.mockReset() })
  afterEach(listeVide)

  it('liste pas encore arrivée : envoi impossible et annoncé ; arrivée : la pré-sélection part avec le produit', async () => {
    const liste = differee()
    stockApi.getCategories.mockReturnValue(liste.promise)
    stockApi.createProduit.mockResolvedValue({ data: { id: 105, nom: 'Rail' } })
    ouvrirNouveauSurStructure()
    expect(boutonCreer()).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent('Chargement des catégories…')
    // Entrée dans un champ (soumission du formulaire) ne passe pas non plus.
    fireEvent.submit(boutonCreer().closest('form'))
    expect(stockApi.createProduit).not.toHaveBeenCalled()

    liste.resolve(STRUCTURE)
    await waitFor(() => expect(boutonCreer()).toBeEnabled())
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    fireEvent.click(boutonCreer())
    await waitFor(() => expect(stockApi.createProduit).toHaveBeenCalled())
    expect(stockApi.createProduit.mock.calls[0][0].categorie_id).toBe(7)
  })

  it('chargement en échec : l\'écran le dit et la création sans catégorie reste possible', async () => {
    stockApi.getCategories.mockRejectedValue(new Error('panne'))
    stockApi.createProduit.mockResolvedValue({ data: { id: 106, nom: 'Rail' } })
    ouvrirNouveauSurStructure()
    await waitFor(() => expect(screen.getByRole('status'))
      .toHaveTextContent('Les catégories n’ont pas pu être chargées'))
    expect(boutonCreer()).toBeEnabled()
    fireEvent.click(boutonCreer())
    await waitFor(() => expect(stockApi.createProduit).toHaveBeenCalled())
    expect(stockApi.createProduit.mock.calls[0][0]).not.toHaveProperty('categorie_id')
  })

  it('modale sans prop `categories` (BCF, création globale) : même attente', async () => {
    const liste = differee()
    stockApi.getCategories.mockReturnValue(liste.promise)
    render(<ProduitQuickCreateModal open onClose={() => {}} />)
    expect(boutonCreer()).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent('Chargement des catégories…')
    liste.resolve(STRUCTURE)
    await waitFor(() => expect(boutonCreer()).toBeEnabled())
  })

  it('un échec tardif n\'efface jamais une liste déjà obtenue', async () => {
    stockApi.getCategories
      .mockResolvedValueOnce(STRUCTURE)
      .mockRejectedValue(new Error('panne'))
    ouvrirNouveauSurStructure()
    await screen.findByRole('option', { name: 'Structures & fixation' })
    await new Promise((r) => setTimeout(r, 0))
    expect(screen.getByRole('option', { name: 'Structures & fixation' })).toBeInTheDocument()
  })

  it('après un échec, la réouverture retente le chargement', async () => {
    stockApi.getCategories.mockRejectedValue(new Error('panne'))
    ouvrirNouveauSurStructure()
    await waitFor(() => expect(stockApi.getCategories).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 0))
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))

    const liste = differee()
    stockApi.getCategories.mockReturnValue(liste.promise)
    openPicker()
    fireEvent.click(screen.getByTitle('Nouveau produit'))
    // Le nouvel essai est en cours : l'échec précédent ne laisse pas envoyer.
    expect(boutonCreer()).toBeDisabled()
    liste.resolve(STRUCTURE)
    await screen.findByRole('option', { name: 'Structures & fixation' })
    expect(screen.getByRole('combobox', { name: 'Catégorie' })).toHaveValue('7')
  })
})

// STKCAT24 — Recommandé lit AUSSI le rôle EFFECTIF résolu côté serveur
// (`role_devis_effectif`, STKCAT21), en UNION avec les deux termes historiques
// (mot-clé du nom, famille de catégorie) : un produit dont le NOM ne dit rien
// (aucun mot-clé) mais dont le rôle est résolu (déclaré sur la fiche, ou
// catégorie sans ambiguïté) doit être Recommandé.
const PRODUITS_STKCAT24 = [
  ...PRODUITS,
  {
    // Aucun mot-clé « panneau » dans le nom — seul `role_devis_effectif` le
    // désigne. Avant STKCAT24, ce produit n'aurait jamais été Recommandé.
    id: 7, nom: 'Module ABC-550', prix_vente: 900, tva: 10, is_archived: false,
    role_devis_effectif: 'panneau', role_devis_source: 'declare',
  },
  {
    // Rôle EFFECTIF générique `structure` (résolu par la catégorie ou le nom,
    // jamais par une déclaration acier/alu) — doit rester Recommandé sur une
    // ligne `structure_acier` OU `structure_alu` (même famille).
    id: 8, nom: 'Pergola sans mot-clé matière', prix_vente: 400, tva: 20, is_archived: false,
    role_devis_effectif: 'structure', role_devis_source: 'categorie',
  },
  {
    // Vice-versa : rôle EFFECTIF spécifique déclaré (`structure_acier`) — doit
    // rester Recommandé sur une ligne `structure` générique.
    id: 9, nom: 'Charpente sur mesure', prix_vente: 600, tva: 20, is_archived: false,
    role_devis_effectif: 'structure_acier', role_devis_source: 'declare',
  },
]

describe('ProduitPicker — STKCAT24 Recommandé via le rôle effectif', () => {
  it('un produit sans mot-clé mais avec role_devis_effectif="panneau" est Recommandé pour typeFilter="panneau"', () => {
    renderPicker({ produits: PRODUITS_STKCAT24, value: '', onChange: () => {}, typeFilter: 'panneau' })
    openPicker()
    expect(screen.getByText('Recommandé pour cette ligne')).toBeInTheDocument()
    const btn = screen.getByText('Module ABC-550').closest('button')
    expect(btn).not.toBeNull()
    expect(btn).not.toBeDisabled()
  })

  it('role_devis_effectif="structure" (générique) reste Recommandé sur typeFilter="structure_acier" (même famille)', () => {
    renderPicker({ produits: PRODUITS_STKCAT24, value: '', onChange: () => {}, typeFilter: 'structure_acier' })
    openPicker()
    const btn = screen.getByText('Pergola sans mot-clé matière').closest('button')
    expect(btn).not.toBeNull()
    expect(btn).not.toBeDisabled()
  })

  it('vice-versa : role_devis_effectif="structure_acier" (déclaré) reste Recommandé sur typeFilter="structure" (générique)', () => {
    renderPicker({ produits: PRODUITS_STKCAT24, value: '', onChange: () => {}, typeFilter: 'structure' })
    openPicker()
    const btn = screen.getByText('Charpente sur mesure').closest('button')
    expect(btn).not.toBeNull()
    expect(btn).not.toBeDisabled()
  })

  it('sans role_devis_effectif (champ absent) : comportement inchangé — un produit hors mot-clé/famille reste hors Recommandé', () => {
    renderPicker({ produits: PRODUITS_STKCAT24, value: '', onChange: () => {}, typeFilter: 'batterie' })
    openPicker()
    expect(screen.queryByText('Module ABC-550')).not.toBeInTheDocument()
    expect(screen.queryByText('Pergola sans mot-clé matière')).not.toBeInTheDocument()
    expect(screen.queryByText('Charpente sur mesure')).not.toBeInTheDocument()
  })
})

// T4-U3-005 — une pompe sans prix : son NOM et la RAISON de l'option
// désactivée restent lisibles (jamais coupés par la puce de spécifications).
describe('T4-U3-005 — option sans prix lisible', () => {
  const POMPE = {
    id: 9, nom: 'Pompe immergée OSP 30/11 — 12.5 CV / 9.3 kW (3", 380V)', prix_vente: 0, tva: 20,
    is_archived: false, pompe_cv: 12.5, courbe_pompe: { debits_m3h: [0, 30], hmt_m: [125, 40] },
  }
  it('le nom est sur sa propre ligne (jamais tronqué) et la raison est écrite et dans le title', () => {
    renderPicker({ produits: [POMPE], value: '', onChange: () => {} })
    openPicker()
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'OSP 30/11' } })
    const option = screen.getByRole('option', { name: /OSP 30\/11/ })
    expect(option).toBeDisabled()
    const nom = within(option).getByText(POMPE.nom)
    expect(nom.className).not.toMatch(/\btruncate\b/)
    expect(option.textContent).toContain('prix à renseigner')
    expect(option.getAttribute('title')).toMatch(/sans prix de vente/)
  })
})

// D-ACAL-152 — un Technicien (sans `prix_vente_voir`) choisit un équipement de
// chantier : le serveur ne sert aucun prix, l'option reste choisissable et
// n'affiche aucun prix (ni « prix à renseigner », ni NaN).
describe('D-ACAL-152 — picker sans prix de vente servi', () => {
  const SANS_PRIX = PRODUITS.map((p) => { const q = { ...p }; delete q.prix_vente; return q })
  const TECHNICIEN = { role_nom: 'Technicien', permissions: ['stock_voir', 'installation_voir'] }

  it('technicien : options choisissables, aucun prix affiché', () => {
    const onChange = vi.fn()
    renderPicker({ produits: SANS_PRIX, value: '', onChange }, TECHNICIEN)
    openPicker()
    const option = screen.getByRole('option', { name: /Onduleur Hybride Deye 6kW/ })
    expect(option).not.toBeDisabled()
    expect(option.textContent).not.toMatch(/DH|prix à renseigner|NaN/)
    fireEvent.click(option)
    expect(onChange).toHaveBeenCalled()
  })

  it('avec les prix servis : le prix TTC reste affiché (rien ne change)', () => {
    renderPicker({ produits: PRODUITS, value: '', onChange: () => {} }, TECHNICIEN)
    openPicker()
    const option = screen.getByRole('option', { name: /Onduleur Hybride Deye 6kW/ })
    expect(option.textContent).toMatch(/DH/)
  })
})

// T4-V1-002 — « Parafoudre » tapé : la liste montrait les onduleurs dont la FICHE
// cite un parafoudre (« Onduleurs réseau » en tête), le premier surligné, et
// Entrée l'ajoutait au devis (78 000 DH en une touche). Entrée n'ajoute que
// l'article surligné par la frappe (nom, marque, référence) ou par les flèches.
describe('T4-V1-002 — Entrée n’ajoute jamais un article que la frappe n’a pas désigné', () => {
  const ONDULEUR = {
    id: 21, nom: 'Onduleur réseau Huawei 100kW Triphasé', prix_vente: 78000, tva: 20, is_archived: false,
    description: 'Protection parafoudre DC intégrée, IP66.',
  }
  const PARAFOUDRE = { id: 22, nom: 'Parafoudre AC 40 kA', prix_vente: 450, tva: 20, is_archived: false }
  const WIFI = { id: 23, nom: 'Clé Wifi monitoring', prix_vente: 300, tva: 20, is_archived: false }
  const taper = (texte) => fireEvent.change(screen.getByRole('combobox'), { target: { value: texte } })
  const entree = () => fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' })

  it('seule la fiche cite le mot : rien de surligné, Entrée n’ajoute rien ; ↓ puis Entrée l’ajoute', () => {
    const onChange = vi.fn()
    renderPicker({ produits: [ONDULEUR, WIFI], value: '', onChange })
    openPicker()
    taper('Parafoudre')
    expect(screen.getByText(/Cités seulement dans la fiche produit \(1\)/)).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /Huawei 100kW/ })).not.toHaveAttribute('data-cursor')
    entree()
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'ArrowDown' })
    entree()
    expect(onChange).toHaveBeenCalledWith('21')
  })

  it('un article dont le NOM correspond passe devant et c’est lui qu’Entrée ajoute', () => {
    const onChange = vi.fn()
    renderPicker({ produits: [ONDULEUR, PARAFOUDRE, WIFI], value: '', onChange })
    openPicker()
    taper('Parafoudre')
    expect(screen.getByRole('option', { name: /Parafoudre AC/ })).toHaveAttribute('data-cursor', 'true')
    entree()
    expect(onChange).toHaveBeenCalledWith('22')
  })

  it('aucun article : « Aucun produit » et Entrée n’ajoute rien ; sans frappe, Entrée n’ajoute rien', () => {
    const onChange = vi.fn()
    renderPicker({ produits: [ONDULEUR, WIFI], value: '', onChange })
    openPicker()
    entree()
    taper('zzz-inexistant')
    expect(screen.getByText(/Aucun produit pour/)).toBeInTheDocument()
    entree()
    expect(onChange).not.toHaveBeenCalled()
  })
})
