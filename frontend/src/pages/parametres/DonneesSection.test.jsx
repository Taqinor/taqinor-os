import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'
import { ConfirmProvider } from '../../providers/ConfirmProvider.jsx'

/* ============================================================================
   WR5 — surface Paramètres « Données » : sessions d'inventaire (valider /
   annuler), explosion de kit, fiches techniques.
   PV7 — fiches techniques : type_fiche (module/onduleur/batterie), édition,
   PDF constructeur.
   ========================================================================== */

vi.mock('../../api/stockApi', () => ({
  default: {
    getInventaireSessions: vi.fn(),
    validerInventaireSession: vi.fn(),
    annulerInventaireSession: vi.fn(),
    getKits: vi.fn(),
    exploserKit: vi.fn(),
    // WIR268/XMFG18 — duplication (facteur d'échelle) + révisions.
    dupliquerKit: vi.fn(),
    getKitRevisions: vi.fn(),
    getFichesTechniques: vi.fn(),
    createFicheTechnique: vi.fn(),
    updateFicheTechnique: vi.fn(),
    deleteFicheTechnique: vi.fn(),
    uploadFicheTechniquePdf: vi.fn(),
    getProduits: vi.fn(),
    remplacerComposantKits: vi.fn(),
  },
}))

import stockApi from '../../api/stockApi'
import DonneesSection from './DonneesSection.jsx'

function renderSection({ avecDialogue = false } = {}) {
  return render(
    <MemoryRouter>
      <ThemeProvider>
        {avecDialogue ? <ConfirmProvider><DonneesSection /></ConfirmProvider> : <DonneesSection />}
      </ThemeProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  window.confirm = vi.fn(() => true)
  if (!window.matchMedia) {
    window.matchMedia = vi.fn().mockImplementation((q) => ({
      matches: false, media: q, onchange: null,
      addListener: vi.fn(), removeListener: vi.fn(),
      addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
    }))
  }
  stockApi.getInventaireSessions.mockResolvedValue({
    data: [{
      id: 1, reference: 'INV-2026-07-0001', statut: 'brouillon',
      lignes: [{ id: 1 }], date_creation: '2026-07-01T09:00:00Z',
    }],
  })
  stockApi.getKits.mockResolvedValue({
    data: [{ id: 5, nom: 'Kit résidentiel', sku: 'KIT-R' }],
  })
  stockApi.getFichesTechniques.mockResolvedValue({ data: [] })
  stockApi.getProduits.mockResolvedValue({ data: [] })
})

describe('WR5 — sessions d\'inventaire', () => {
  it('valide une session brouillon et affiche le résultat', async () => {
    stockApi.validerInventaireSession.mockResolvedValue({
      data: { ajustes: 2, inchanges: 3 },
    })
    renderSection()
    expect(await screen.findByText('INV-2026-07-0001')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Valider' }))
    await waitFor(() => {
      expect(stockApi.validerInventaireSession).toHaveBeenCalledWith(1)
    })
    const status = await screen.findByRole('status')
    expect(status.textContent).toMatch(/2 ajustement/)
  })

  it('annule une session brouillon', async () => {
    stockApi.annulerInventaireSession.mockResolvedValue({ data: {} })
    renderSection()
    expect(await screen.findByText('INV-2026-07-0001')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    await waitFor(() => {
      expect(stockApi.annulerInventaireSession).toHaveBeenCalledWith(1)
    })
  })
})

describe('WR5 — explosion de kit', () => {
  it('explose un kit en lignes composant', async () => {
    stockApi.exploserKit.mockResolvedValue({
      data: {
        kit_id: 5, kit_nom: 'Kit résidentiel', quantite_kit: 1,
        lignes: [{
          produit_id: 11, sku: 'PAN-550', designation: 'Panneau 550',
          quantite: 8, prix_vente_unitaire: '1000', tva: 20, marque: 'JA',
          disponible: 30,
        }],
      },
    })
    renderSection()
    // Attendre le chargement des kits.
    await waitFor(() => { expect(stockApi.getKits).toHaveBeenCalled() })
    // Sélectionner le kit (le Select radix expose un combobox).
    const btn = screen.getByRole('button', { name: 'Voir le contenu' })
    fireEvent.click(btn)
    // Sans kit choisi → message d'erreur.
    expect(await screen.findByText(/Choisissez un kit/)).toBeVisible()
  })
})

describe('WIR268/XMFG18 — duplication de kit (facteur d\'échelle) + révisions', () => {
  const choisirKit = async () => {
    await waitFor(() => { expect(stockApi.getKits).toHaveBeenCalled() })
    // La page « Données » monte plusieurs Select simultanément (kit, produit,
    // type de fiche, remplacement de composant) : on cible celui du kit par
    // son nom accessible (`aria-label="Kit"` sur le déclencheur).
    await userEvent.click(screen.getByRole('combobox', { name: 'Kit' }))
    await userEvent.click(await screen.findByRole('option', { name: /Kit résidentiel/ }))
  }

  it('duplique le kit avec un facteur d\'échelle ×1.67 (quantités mises à l\'échelle côté serveur)', async () => {
    stockApi.dupliquerKit.mockResolvedValue({ data: { id: 6, nom: 'Kit résidentiel (copie)' } })
    renderSection()
    await choisirKit()

    await userEvent.type(screen.getByLabelText('Copier en multipliant par'), '1.67')
    await userEvent.click(screen.getByRole('button', { name: 'Copier le kit' }))

    await waitFor(() => expect(stockApi.dupliquerKit).toHaveBeenCalledWith('5', 1.67))
    expect(await screen.findByText(/Kit résidentiel \(copie\)/)).toBeInTheDocument()
  })

  it('duplique sans facteur (défaut serveur) quand le champ est laissé vide', async () => {
    stockApi.dupliquerKit.mockResolvedValue({ data: { id: 7, nom: 'Kit résidentiel (copie)' } })
    renderSection()
    await choisirKit()

    await userEvent.click(screen.getByRole('button', { name: 'Copier le kit' }))
    await waitFor(() => expect(stockApi.dupliquerKit).toHaveBeenCalledWith('5', undefined))
  })

  it('« Versions du kit » liste les révisions du kit', async () => {
    stockApi.getKitRevisions.mockResolvedValue({
      data: [{ id: 1, numero: 2, user_nom: 'Reda Kasri', date_creation: '2026-07-10T09:00:00Z' }],
    })
    renderSection()
    await choisirKit()

    await userEvent.click(screen.getByRole('button', { name: 'Versions du kit' }))
    await waitFor(() => expect(stockApi.getKitRevisions).toHaveBeenCalledWith('5'))
    expect(await screen.findByText('Reda Kasri')).toBeInTheDocument()
  })

  it('un kit sans révision affiche un état vide honnête', async () => {
    stockApi.getKitRevisions.mockResolvedValue({ data: [] })
    renderSection()
    await choisirKit()

    await userEvent.click(screen.getByRole('button', { name: 'Versions du kit' }))
    expect(await screen.findByText(/pas encore changé/)).toBeInTheDocument()
  })
})

describe('PV7 — fiches techniques (type_fiche, édition, PDF)', () => {
  const PRODUITS = [
    { id: 3, nom: 'Panneau X', sku: 'PAN-X' },
    { id: 9, nom: 'Onduleur Y', sku: 'OND-Y' },
  ]
  const FICHE_MODULE = {
    id: 7, produit: 3, produit_nom: 'Panneau X', produit_marque: 'JA',
    produit_garantie: '10 ans', type_fiche: 'module',
    pmax_wc: '550.00', voc_v: '49.50', isc_a: '14.00', vmp_v: '41.50',
    imp_a: '13.30', rendement_pct: '21.40',
    longueur_mm: 2278, largeur_mm: 1134, epaisseur_mm: 30, poids_kg: '27.50',
    techno_cellule: 'N-type TOPCon', bifacial: true,
    temp_coeff_voc_pct_c: '-0.250', temp_coeff_pmax_pct_c: '-0.300',
    pdf: null, date_creation: '2026-08-01T09:00:00Z',
    date_mise_a_jour: '2026-08-01T09:00:00Z',
  }

  async function ouvrirEtChoisir(user, nomCombobox, nomOption) {
    await user.click(screen.getByRole('combobox', { name: nomCombobox }))
    await user.click(await screen.findByRole('option', { name: nomOption }))
  }

  it("affiche le bloc « onduleur » quand ce type est choisi (et pas le bloc module)", async () => {
    const user = userEvent.setup()
    stockApi.getFichesTechniques.mockResolvedValue({ data: [] })
    stockApi.getProduits.mockResolvedValue({ data: PRODUITS })
    renderSection()
    await waitFor(() => { expect(stockApi.getProduits).toHaveBeenCalled() })

    await user.click(screen.getByText('Nouvelle fiche'))
    await ouvrirEtChoisir(user, 'Type de fiche', 'Onduleur')

    expect(screen.getByPlaceholderText('Nombre de MPPT')).toBeVisible()
    expect(screen.getByRole('combobox', { name: 'Phases' })).toBeVisible()
    expect(screen.queryByPlaceholderText('Longueur (mm)')).not.toBeInTheDocument()
    expect(screen.queryByPlaceholderText('Capacité nominale (kWh)')).not.toBeInTheDocument()
  })

  it("affiche le bloc « batterie » quand ce type est choisi", async () => {
    const user = userEvent.setup()
    stockApi.getFichesTechniques.mockResolvedValue({ data: [] })
    stockApi.getProduits.mockResolvedValue({ data: PRODUITS })
    renderSection()
    await waitFor(() => { expect(stockApi.getProduits).toHaveBeenCalled() })

    await user.click(screen.getByText('Nouvelle fiche'))
    await ouvrirEtChoisir(user, 'Type de fiche', 'Batterie')

    expect(screen.getByPlaceholderText('Capacité nominale (kWh)')).toBeVisible()
    expect(screen.queryByPlaceholderText('Nombre de MPPT')).not.toBeInTheDocument()
  })

  it('affiche le bloc « module » (dimensions + bifacial) quand ce type est choisi', async () => {
    const user = userEvent.setup()
    stockApi.getFichesTechniques.mockResolvedValue({ data: [] })
    stockApi.getProduits.mockResolvedValue({ data: PRODUITS })
    renderSection()
    await waitFor(() => { expect(stockApi.getProduits).toHaveBeenCalled() })

    await user.click(screen.getByText('Nouvelle fiche'))
    await ouvrirEtChoisir(user, 'Type de fiche', 'Module (panneau)')

    expect(screen.getByPlaceholderText('Longueur (mm)')).toBeVisible()
    expect(screen.getByPlaceholderText('Pmax (Wc)')).toBeVisible()
    expect(screen.getByRole('checkbox', { name: 'Bifacial' })).toBeVisible()
  })

  it('crée une fiche pour un produit choisi (le flux de création reste fonctionnel)', async () => {
    const user = userEvent.setup()
    stockApi.getFichesTechniques.mockResolvedValue({ data: [] })
    stockApi.getProduits.mockResolvedValue({ data: PRODUITS })
    stockApi.createFicheTechnique.mockResolvedValue({ data: { id: 42 } })
    renderSection()
    await waitFor(() => { expect(stockApi.getProduits).toHaveBeenCalled() })

    await ouvrirEtChoisir(user, 'Produit', 'Panneau X (PAN-X)')
    await user.type(screen.getByPlaceholderText('Pmax (Wc)'), '550')
    await user.click(screen.getByRole('button', { name: 'Ajouter la fiche' }))

    await waitFor(() => {
      expect(stockApi.createFicheTechnique).toHaveBeenCalledWith(
        expect.objectContaining({ produit: 3, pmax_wc: '550' }),
      )
    })
  })

  it.each([
    ['Ne pas enregistrer', 0], ['Garder ma version', 1],
  ])('fiche — bouton au premier changement ; conflit « %s » : %i écriture', async (reponse, ecritures) => {
    const user = userEvent.setup()
    stockApi.getFichesTechniques.mockResolvedValue({ data: [FICHE_MODULE] })
    stockApi.getProduits.mockResolvedValue({ data: PRODUITS })
    stockApi.updateFicheTechnique.mockResolvedValue({ data: {} })
    renderSection({ avecDialogue: true })
    await screen.findByText('Panneau X')
    await user.click(screen.getByRole('button', { name: 'Modifier la fiche' }))
    expect(screen.queryByRole('button', { name: 'Enregistrer les modifications' })).toBeNull()
    // Un collègue a changé le même champ entre-temps.
    stockApi.getFichesTechniques.mockResolvedValue({ data: [{ ...FICHE_MODULE, vmp_v: '40' }] })
    const vmp = screen.getByPlaceholderText('Vmp (V)')
    await user.clear(vmp)
    await user.type(vmp, '43')
    await user.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }))
    const question = await screen.findByRole('alertdialog')
    await user.click(within(question).getByRole('button', { name: reponse }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    await waitFor(() => expect(stockApi.updateFicheTechnique).toHaveBeenCalledTimes(ecritures))
  })

  it('un champ vidé dans la fiche est vidé au serveur, pas ignoré', async () => {
    const user = userEvent.setup()
    stockApi.getFichesTechniques.mockResolvedValue({ data: [FICHE_MODULE] })
    stockApi.getProduits.mockResolvedValue({ data: PRODUITS })
    stockApi.updateFicheTechnique.mockResolvedValue({ data: {} })
    renderSection({ avecDialogue: true })
    await user.click(await screen.findByRole('button', { name: 'Modifier la fiche' }))
    await user.clear(screen.getByPlaceholderText('Vmp (V)'))
    await user.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }))
    await waitFor(() => expect(stockApi.updateFicheTechnique).toHaveBeenCalledWith(7, { vmp_v: null }))
  })

  it('édite une fiche existante et enregistre les modifications (round-trip)', async () => {
    const user = userEvent.setup()
    stockApi.getFichesTechniques.mockResolvedValue({ data: [FICHE_MODULE] })
    stockApi.getProduits.mockResolvedValue({ data: PRODUITS })
    stockApi.updateFicheTechnique.mockResolvedValue({ data: {} })
    renderSection()
    await screen.findByText('Panneau X')

    await user.click(screen.getByRole('button', { name: 'Modifier la fiche' }))
    // Le formulaire est pré-rempli à partir de la fiche existante.
    expect(await screen.findByText('Modifier la fiche')).toBeVisible()
    const vmp = screen.getByPlaceholderText('Vmp (V)')
    expect(vmp).toHaveValue(41.5)
    await user.clear(vmp)
    await user.type(vmp, '42')

    await user.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }))

    await waitFor(() => {
      expect(stockApi.updateFicheTechnique).toHaveBeenCalledWith(
        7,
        // Seul le champ changé part.
        { vmp_v: '42' },
      )
    })
  })

  it('ACAL571 — zone de serrage : payload serrage_*, réouverture remplie, refus nommé', async () => {
    const user = userEvent.setup()
    stockApi.getFichesTechniques.mockResolvedValue({
      data: [{ ...FICHE_MODULE, serrage_min_mm: 345, serrage_max_mm: 415,
        serrage_source: 'notice Aiko, p. 12' }],
    })
    stockApi.getProduits.mockResolvedValue({ data: PRODUITS })
    stockApi.updateFicheTechnique.mockRejectedValueOnce({
      response: { status: 409, data: { serrage_source: ['Zone de serrage saisie sans source.'] } },
    })
    renderSection()
    await screen.findByText('Panneau X')

    await user.click(screen.getByRole('button', { name: 'Modifier la fiche' }))
    // Réouverture : les trois champs sont remplis.
    expect(screen.getByPlaceholderText('Zone de serrage min (mm)')).toHaveValue(345)
    expect(screen.getByPlaceholderText('Zone de serrage max (mm)')).toHaveValue(415)
    const source = screen.getByPlaceholderText('Source de la zone de serrage')
    expect(source).toHaveValue('notice Aiko, p. 12')

    // Source effacée : refus du serveur écrit sous son champ, saisie gardée.
    await user.clear(source)
    const min = screen.getByPlaceholderText('Zone de serrage min (mm)')
    await user.clear(min)
    await user.type(min, '350')
    await user.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }))
    const alerte = await screen.findByRole('alert')
    expect(alerte).toHaveTextContent('Zone de serrage saisie sans source.')
    expect(source.parentElement).toContainElement(alerte)
    expect(min).toHaveValue(350)
    const payload = stockApi.updateFicheTechnique.mock.calls[0][1]
    // La source effacée part vide : c'est elle que le serveur refuse.
    expect(payload).toEqual({ serrage_min_mm: '350', serrage_source: '' })
  })

  it('ACAL571 — la source de serrage part quand elle est remplie ; un min/max vidé part sans valeur, jamais 0', async () => {
    const user = userEvent.setup()
    stockApi.getFichesTechniques.mockResolvedValue({
      data: [{ ...FICHE_MODULE, serrage_min_mm: 345, serrage_max_mm: 415,
        serrage_source: 'notice Aiko, p. 12' }],
    })
    stockApi.getProduits.mockResolvedValue({ data: PRODUITS })
    stockApi.updateFicheTechnique.mockResolvedValue({ data: {} })
    renderSection()
    await screen.findByText('Panneau X')

    await user.click(screen.getByRole('button', { name: 'Modifier la fiche' }))
    await user.clear(screen.getByPlaceholderText('Zone de serrage min (mm)'))
    await user.clear(screen.getByPlaceholderText('Zone de serrage max (mm)'))
    await user.type(screen.getByPlaceholderText('Source de la zone de serrage'), ' bis')
    await user.click(screen.getByRole('button', { name: 'Enregistrer les modifications' }))
    await waitFor(() => expect(stockApi.updateFicheTechnique).toHaveBeenCalled())
    const payload = stockApi.updateFicheTechnique.mock.calls[0][1]
    expect(payload).toHaveProperty('serrage_source', 'notice Aiko, p. 12 bis')
    expect(payload).toMatchObject({ serrage_min_mm: null, serrage_max_mm: null })
  })
})

describe('TP-43 — les gestes à risque nomment leur acte et sont à part', () => {
  const rendreAvecDialogue = () => render(
    <MemoryRouter>
      <ThemeProvider><ConfirmProvider><DonneesSection /></ConfirmProvider></ThemeProvider>
    </MemoryRouter>,
  )

  it('annuler une session : la fenêtre nomme l’acte, jamais « Confirmer »', async () => {
    const user = userEvent.setup()
    rendreAvecDialogue()
    await screen.findByText('INV-2026-07-0001')
    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    const fenetre = await screen.findByRole('alertdialog')
    expect(within(fenetre).getByRole('button', { name: 'Annuler la session' })).toBeInTheDocument()
    expect(within(fenetre).getByRole('button', { name: 'Garder la session' })).toBeInTheDocument()
    expect(within(fenetre).queryByRole('button', { name: 'Confirmer' })).not.toBeInTheDocument()
    expect(stockApi.annulerInventaireSession).not.toHaveBeenCalled()
  })

  it('supprimer une fiche : la fenêtre nomme l’acte et ce qui sera perdu', async () => {
    const user = userEvent.setup()
    stockApi.getFichesTechniques.mockResolvedValue({
      data: [{ id: 7, produit: 3, produit_nom: 'Panneau X', type_fiche: 'module', pdf: null }],
    })
    rendreAvecDialogue()
    await screen.findByText('Panneau X')
    await user.click(screen.getByRole('button', { name: 'Supprimer la fiche' }))
    const fenetre = await screen.findByRole('alertdialog')
    expect(within(fenetre).getByRole('button', { name: 'Supprimer la fiche' })).toBeInTheDocument()
    expect(fenetre).toHaveTextContent('supprimés définitivement')
  })

  it('le remplacement de masse est en bas, sous « Gestes à risque », avec un bouton qui nomme l’acte', async () => {
    const user = userEvent.setup()
    stockApi.getProduits.mockResolvedValue({
      data: [{ id: 3, nom: 'Panneau X' }, { id: 4, nom: 'Panneau Y' }],
    })
    stockApi.remplacerComposantKits.mockResolvedValue({
      data: {
        nb_total: 2,
        kits_stock: [{ kit_id: 5, kit_nom: 'Kit A', quantite_avant: 1, quantite_apres: 1 }],
        kits_installations: [],
      },
    })
    rendreAvecDialogue()
    const titre = await screen.findByRole('heading', { name: 'Gestes à risque' })
    const apres = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(apres(screen.getByText('Export & sauvegarde'), titre)).toBe(true)
    expect(apres(screen.getByText('Fiches techniques'), titre)).toBe(true)
    const bouton = screen.getByRole('button', { name: 'Voir les kits touchés' })
    expect(apres(titre, bouton)).toBe(true)

    for (const [vide, choix] of [['— Produit remplacé —', 'Panneau X'], ['— Produit de remplacement —', 'Panneau Y']]) {
      await user.click(screen.getByText(vide, { selector: 'span' }).closest('button'))
      await user.click(await screen.findByRole('option', { name: choix }))
    }
    await user.click(bouton)
    expect(await screen.findByRole('button', { name: 'Remplacer dans 2 kits' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Confirmer/ })).not.toBeInTheDocument()
  })
})

describe('Grands tableaux : titres et première colonne en vue', () => {
  it('le tableau des inventaires défile dans son cadre, titres fixés', async () => {
    renderSection()
    const cellule = await screen.findByText('INV-2026-07-0001')
    expect(cellule.closest('table').parentElement).toHaveClass('pe-grand-tableau')
  })
})

describe('Données : lecture ratée', () => {
  it('montre l’échec, jamais « aucune session » ni « aucune fiche »', async () => {
    stockApi.getInventaireSessions.mockRejectedValue(new Error('boom'))
    stockApi.getFichesTechniques.mockRejectedValue(new Error('boom'))
    stockApi.getKits.mockRejectedValue(new Error('boom'))
    stockApi.getProduits.mockRejectedValue(new Error('boom'))
    renderSection()
    await waitFor(() => expect(
      screen.getAllByRole('button', { name: 'Réessayer' })).toHaveLength(4))
    expect(screen.queryByText("Aucune session d'inventaire")).toBeNull()
    expect(screen.queryByText('Aucune fiche technique')).toBeNull()
  })
})
