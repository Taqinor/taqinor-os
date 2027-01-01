import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import gedApi from '../../api/gedApi'
import { ThemeProvider } from '../../design/ThemeProvider'
import GedSearch from './GedSearch.jsx'

// Régression GED13 : l'état vide passait un ÉLÉMENT JSX (`icon={<Inbox/>}`) au
// composant EmptyState, qui attend un TYPE de composant (`const Icon = icon`).
// Résultat : « Element type is invalid » → la page GED plantait dès qu'une
// recherche ne renvoyait aucun résultat. Ce test rend GedSearch, déclenche une
// recherche sans résultat, et vérifie que l'état vide s'affiche sans planter.
vi.mock('../../api/gedApi', () => ({
  default: {
    getTags: vi.fn(() => Promise.resolve({ data: [] })),
    rechercherPieces: vi.fn(() => Promise.resolve({ data: { total: 0, pieces: [] } })),
    searchDocuments: vi.fn(() => Promise.resolve({ data: [] })),
    semanticSearch: vi.fn(() => Promise.resolve({ data: [] })),
    getDocuments: vi.fn(() => Promise.resolve({ data: [] })),
    // ZGED7/8/13 — favoris, récents, vues enregistrées.
    getMesFavoris: vi.fn(() => Promise.resolve({ data: { dossiers: [], documents: [] } })),
    getMesRecents: vi.fn(() => Promise.resolve({ data: { consultes: [], deposes: [] } })),
    getVues: vi.fn(() => Promise.resolve({ data: [] })),
    createVue: vi.fn(() => Promise.resolve({ data: { id: 1 } })),
    deleteVue: vi.fn(() => Promise.resolve({ data: {} })),
  },
}))

describe('GedSearch — état vide', () => {
  it("affiche l'état vide sans planter quand la recherche ne renvoie aucun résultat", async () => {
    render(<GedSearch />)

    await userEvent.type(screen.getByLabelText('Recherche plein-texte'), 'facture')
    await userEvent.click(screen.getByRole('button', { name: /Rechercher/i }))

    expect(await screen.findByText('Aucun résultat')).toBeInTheDocument()
    expect(
      screen.getByText('Aucun document ne correspond à ces critères.'),
    ).toBeInTheDocument()
    expect(gedApi.rechercherPieces).toHaveBeenCalledWith({ q: 'facture' })
  })
})

describe('ADOC33 GedSearch — vues et ouverture des résultats', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('applique une vue enregistrée au premier clic', async () => {
    gedApi.getTags.mockResolvedValue({ data: [{ id: 7, nom: 'Comptabilité' }] })
    gedApi.getVues.mockResolvedValueOnce({ data: [{
      id: 5, nom: 'Factures 2026',
      criteres: { query: 'facture', tagId: 7, semantic: false }, partagee: false,
    }] })
    gedApi.searchDocuments.mockResolvedValueOnce({ data: [
      { id: 1, nom: 'facture-1.pdf', tags: [{ id: 7, nom: 'Comptabilité' }] },
    ] })
    render(<MemoryRouter><ThemeProvider><GedSearch /></ThemeProvider></MemoryRouter>)

    await userEvent.click(await screen.findByText('Factures 2026'))
    expect(await screen.findByText('1 résultat')).toBeInTheDocument()
    expect(gedApi.searchDocuments).toHaveBeenCalledTimes(1)
    expect(gedApi.searchDocuments).toHaveBeenCalledWith({ q: 'facture' })
  })

  it('un clic sur un résultat ouvre le document', async () => {
    gedApi.rechercherPieces.mockResolvedValueOnce({ data: { total: 1, pieces: [
      { source: 'document', id: 2, nom: 'devis-9.pdf', mime: 'application/pdf', date: '2027-01-02T10:00:00Z' }] } })
    const onOpenDocument = vi.fn()
    render(<MemoryRouter><ThemeProvider>
      <GedSearch onOpenDocument={onOpenDocument} />
    </ThemeProvider></MemoryRouter>)

    await userEvent.type(screen.getByLabelText('Recherche plein-texte'), 'devis')
    await userEvent.click(screen.getByRole('button', { name: /^Rechercher$/i }))
    await userEvent.click(await screen.findByRole('button', { name: 'devis-9.pdf' }))
    expect(onOpenDocument).toHaveBeenCalledWith({ id: 2, nom: 'devis-9.pdf' })
  })

  it('DT-39 — le nom d’un client ramène sa facture et la photo de son lead, chacune dit d’où elle vient', async () => {
    gedApi.rechercherPieces.mockResolvedValueOnce({ data: { total: 2, pieces: [
      { source: 'document', id: 2, nom: 'FAC-202701-0007.pdf', mime: 'application/pdf', date: '2027-01-02T10:00:00Z',
        client_nom: 'Benzorgati', origine: { model: 'crm.client', id: 4, libelle: 'client Benzorgati' } },
      { source: 'piece', id: 9, nom: 'facade.jpg', mime: 'image/jpeg', date: '2026-12-30T10:00:00Z', auteur: 'Salma', url: '/x/9',
        client_nom: 'Benzorgati', origine: { model: 'crm.lead', id: 7, libelle: 'lead Benzorgati' } }] } })
    render(<MemoryRouter><ThemeProvider><GedSearch onOpenDocument={vi.fn()} /></ThemeProvider></MemoryRouter>)
    await userEvent.type(screen.getByLabelText('Recherche plein-texte'), 'benzorgati{Enter}')
    expect(await screen.findByText('2 résultats')).toBeInTheDocument()
    expect(screen.getByText(/jointe : lead Benzorgati/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ouvrir lead Benzorgati' })).toHaveAttribute('href', '/crm/leads?lead=7')
    await userEvent.click(screen.getByRole('button', { name: 'facade.jpg' }))
    expect(await screen.findByRole('img', { name: 'facade.jpg' })).toHaveAttribute('src', '/x/9')
  })
})

describe('ADOC30 GedSearch — liste par tag complète', () => {
  it('filtre tag sur deux pages', async () => {
    gedApi.getTags.mockResolvedValue({ data: [{ id: 4, nom: 'Compta' }] })
    const docs = Array.from({ length: 60 }, (_, i) => ({
      id: 400 + i, nom: `facture-${i + 1}.pdf`, tags: [{ id: 4, nom: 'Compta' }],
    }))
    gedApi.getDocuments.mockImplementation((params = {}) => {
      const page = params.page || 1
      const debut = (page - 1) * 50
      return Promise.resolve({ data: {
        count: docs.length,
        next: debut + 50 < docs.length ? `?page=${page + 1}` : null,
        results: docs.slice(debut, debut + 50),
      } })
    })
    render(<MemoryRouter><ThemeProvider><GedSearch /></ThemeProvider></MemoryRouter>)

    await userEvent.click(await screen.findByRole('combobox', { name: 'Filtrer par tag' }))
    await userEvent.click(within(await screen.findByRole('listbox')).getByText('Compta'))
    await userEvent.click(screen.getByRole('button', { name: /^Rechercher$/i }))

    expect(await screen.findByText('60 résultats')).toBeInTheDocument()
    expect(gedApi.getDocuments).toHaveBeenCalledWith(
      expect.objectContaining({ tag: 4, page: 2 }))
  })

  // ADOC195 (C-ADOC-VER4-011) — tags et vues lus EN ENTIER (51 > page de 50).
  it('lit tous les tags et toutes les vues', async () => {
    const pagine = (items) => (params = {}) => {
      const page = params.page || 1
      const debut = (page - 1) * 50
      return Promise.resolve({ data: {
        count: items.length,
        next: debut + 50 < items.length ? `?page=${page + 1}` : null,
        results: items.slice(debut, debut + 50),
      } })
    }
    const tags = Array.from({ length: 51 }, (_, i) => ({ id: 700 + i, nom: `Tag ${i + 1}` }))
    const vues = Array.from({ length: 51 }, (_, i) => ({
      id: 800 + i, nom: `Vue ${i + 1}`, criteres: {}, partagee: false,
    }))
    gedApi.getTags.mockImplementation(pagine(tags))
    gedApi.getVues.mockImplementation(pagine(vues))
    try {
      render(<MemoryRouter><ThemeProvider><GedSearch /></ThemeProvider></MemoryRouter>)

      expect(await screen.findByText('Vue 51')).toBeInTheDocument()
      await userEvent.click(await screen.findByRole('combobox', { name: 'Filtrer par tag' }))
      const liste = within(await screen.findByRole('listbox'))
      expect(liste.getByText('Tag 51')).toBeInTheDocument()
      expect(liste.getAllByRole('option').filter((o) => /^Tag \d+$/.test(o.textContent))).toHaveLength(51)
    } finally {
      gedApi.getTags.mockImplementation(() => Promise.resolve({ data: [] }))
      gedApi.getVues.mockImplementation(() => Promise.resolve({ data: [] }))
    }
  })
})

describe('ZGED7/8/13 GedSearch — favoris, récents & vues enregistrées', () => {
  it('liste les favoris et récents personnels, ouvre le document au clic', async () => {
    gedApi.getMesFavoris.mockResolvedValueOnce({
      data: { dossiers: [], documents: [{ id: 8, nom: 'facture.pdf', favori_id: 1 }] },
    })
    gedApi.getMesRecents.mockResolvedValueOnce({
      data: { consultes: [{ id: 9, nom: 'devis.pdf' }], deposes: [] },
    })
    const onOpenDocument = vi.fn()
    render(<GedSearch onOpenDocument={onOpenDocument} />)

    await userEvent.click(await screen.findByText('facture.pdf'))
    expect(onOpenDocument).toHaveBeenCalledWith({ id: 8, nom: 'facture.pdf', favori_id: 1 })

    await userEvent.click(screen.getByText('devis.pdf'))
    expect(onOpenDocument).toHaveBeenCalledWith({ id: 9, nom: 'devis.pdf' })
  })

  it('enregistre la recherche courante comme une vue réutilisable', async () => {
    render(<GedSearch />)
    await userEvent.type(screen.getByLabelText('Recherche plein-texte'), 'facture')

    await userEvent.click(screen.getByRole('button', { name: /Enregistrer/i }))
    await userEvent.type(screen.getByLabelText('Nom de la vue'), 'Mes factures')
    await userEvent.click(screen.getByRole('checkbox', { name: /Partagée/i }))
    const enregistrerButtons = screen.getAllByRole('button', { name: /^Enregistrer$/i })
    await userEvent.click(enregistrerButtons[enregistrerButtons.length - 1])

    expect(gedApi.createVue).toHaveBeenCalledWith({
      nom: 'Mes factures',
      criteres: { query: 'facture', tagId: null, semantic: false },
      partagee: true,
    })
  })

  it('applique une vue enregistrée et relance la recherche', async () => {
    gedApi.getVues.mockResolvedValueOnce({
      data: [{ id: 3, nom: 'Mes factures', criteres: { query: 'facture', tagId: null, semantic: false }, partagee: false }],
    })
    render(<GedSearch />)

    await userEvent.click(await screen.findByText('Mes factures'))
    await vi.waitFor(() => expect(gedApi.rechercherPieces).toHaveBeenCalledWith({ q: 'facture' }))
  })

  it('supprime une vue enregistrée', async () => {
    gedApi.getVues.mockResolvedValueOnce({
      data: [{ id: 3, nom: 'Mes factures', criteres: {}, partagee: false }],
    })
    render(<GedSearch />)

    await userEvent.click(await screen.findByRole('button', { name: /Supprimer la vue Mes factures/i }))
    expect(gedApi.deleteVue).toHaveBeenCalledWith(3)
  })
})
