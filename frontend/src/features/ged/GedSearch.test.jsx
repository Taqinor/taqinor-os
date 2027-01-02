import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import gedApi from '../../api/gedApi'
import { ThemeProvider } from '../../design/ThemeProvider'
import GedSearch from './GedSearch.jsx'

/* GED13, DT-39, DT-42, DT-43 — la recherche de la bibliothèque. */
vi.mock('../../api/gedApi', () => ({
  default: {
    getTags: vi.fn(), rechercherPieces: vi.fn(), getMesFavoris: vi.fn(), getMesRecents: vi.fn(),
    getVues: vi.fn(), createVue: vi.fn(), deleteVue: vi.fn(),
  },
}))
const droit = vi.hoisted(() => ({ envoyer: false }))
vi.mock('./droits', () => ({ usePeutEnvoyerUnLien: () => droit.envoyer }))
vi.mock('../../lib/search/entityRoutes', async (original) => ({
  ...(await original()),
  useEntitySearch: (terme) => ({
    loading: false, failed: false,
    groups: terme ? [
      { type: 'client', label: 'Clients', results: [{ id: 4, label: 'Benzorgati Karim' }] },
      { type: 'devis', label: 'Devis', results: [{ id: 12, label: 'DEV-202701-0007' }] }] : [],
  }),
}))

const PHOTO = {
  source: 'piece', id: 9, nom: 'facade.jpg', mime: 'image/jpeg', date: '2026-12-30T10:00:00Z', auteur: 'Salma', url: '/x/9',
  client_nom: 'Benzorgati', origine: { model: 'crm.lead', id: 7, libelle: 'lead Benzorgati' },
}
const FACTURE = {
  source: 'document', id: 2, nom: 'FAC-202701-0007.pdf', mime: 'application/pdf', date: '2027-01-02T10:00:00Z',
  client_nom: 'Benzorgati', origine: { model: 'crm.client', id: 4, libelle: 'client Benzorgati' },
}
const trouve = (...pieces) => gedApi.rechercherPieces.mockResolvedValue({ data: { total: pieces.length, pieces } })
const ouvrir = (props) => render(
  <MemoryRouter><ThemeProvider><GedSearch {...props}><p>dossier choisi</p></GedSearch></ThemeProvider></MemoryRouter>)
const chercher = (mots) => userEvent.type(screen.getByLabelText('Rechercher une pièce'), mots)
const demandees = () => gedApi.rechercherPieces.mock.lastCall[0]

beforeEach(() => {
  vi.clearAllMocks()
  gedApi.getTags.mockResolvedValue({ data: [] })
  gedApi.getVues.mockResolvedValue({ data: [] })
  gedApi.getMesFavoris.mockResolvedValue({ data: { dossiers: [], documents: [] } })
  gedApi.getMesRecents.mockResolvedValue({ data: { consultes: [], deposes: [] } })
  gedApi.createVue.mockResolvedValue({ data: { id: 1 } })
  gedApi.deleteVue.mockResolvedValue({ data: {} })
  trouve()
  droit.envoyer = false
})

describe('GedSearch — ce que la recherche trouve', () => {
  it('DT-39 — le nom d’un client ramène sa facture et la photo de son lead, chacune dit d’où elle vient', async () => {
    trouve(FACTURE, PHOTO)
    const onOpenDocument = vi.fn()
    ouvrir({ onOpenDocument })
    await chercher('benzorgati')
    expect(await screen.findByText('2 pièces trouvées pour « benzorgati »')).toBeInTheDocument()
    expect(screen.getByText(/jointe : lead Benzorgati/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ouvrir la fiche : lead Benzorgati' })).toHaveAttribute('href', '/crm/leads?lead=7')
    await userEvent.click(screen.getByRole('button', { name: /^FAC-202701-0007.pdf, / }))
    expect(onOpenDocument).toHaveBeenCalledWith({ id: 2, nom: 'FAC-202701-0007.pdf' }, [{ id: 2, nom: 'FAC-202701-0007.pdf' }])
    await userEvent.click(screen.getByRole('button', { name: /^facade.jpg, / }))
    expect(await screen.findByRole('img', { name: 'facade.jpg' })).toHaveAttribute('src', '/x/9')
  })

  it('MQ-6 — un document trouvé se partage de la ligne, par ceux qui envoient des liens', async () => {
    trouve(FACTURE, PHOTO)
    const { unmount } = ouvrir()
    await chercher('benz')
    expect(await screen.findByText('PDF · Benzorgati · 02/01/2027')).toBeInTheDocument() // le client, une seule fois
    expect(screen.queryByRole('button', { name: /^Partager/ })).toBeNull()
    unmount()
    droit.envoyer = true
    ouvrir()
    await chercher('benz')
    await userEvent.click(await screen.findByRole('button', { name: 'Partager FAC-202701-0007.pdf' }))
    expect(await screen.findByRole('dialog')).toHaveTextContent('FAC-202701-0007.pdf')
    expect(screen.queryByRole('button', { name: 'Partager facade.jpg' })).toBeNull()
  })

  it('une recherche refusée se dit, et « Réessayer » la relance', async () => {
    gedApi.rechercherPieces.mockRejectedValueOnce(new Error('coupé'))
    ouvrir()
    await chercher('fact')
    expect(await screen.findByRole('alert')).toHaveTextContent('La recherche a échoué')
    trouve(FACTURE)
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('1 pièce trouvée pour « fact »')).toBeInTheDocument()
  })
})

describe('DT-42 — trois puces qui se cumulent', () => {
  it('Client, Type et Date ensemble, puis « Tout effacer » rend le dossier', async () => {
    trouve(PHOTO)
    ouvrir()
    expect(screen.getByText('dossier choisi')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Client' }))
    await userEvent.type(await screen.findByLabelText('Nom de la fiche'), 'Benz')
    expect(screen.queryByRole('button', { name: 'DEV-202701-0007' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Benzorgati Karim' }))
    await userEvent.click(screen.getByRole('button', { name: 'Type' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Photos' }))
    await userEvent.click(screen.getByRole('button', { name: 'Date' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Cette année' }))
    await chercher('toit')
    await waitFor(() => expect(demandees()).toEqual(
      { q: 'toit', client: 4, type: 'photo', depuis: expect.stringMatching(/^\d{4}-01-01$/) }))
    expect(screen.queryByText('dossier choisi')).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Enlever le filtre Type : Photos' }))
    await waitFor(() => expect(demandees()).not.toHaveProperty('type'))
    await userEvent.click(screen.getByRole('button', { name: 'Tout effacer' }))
    expect(screen.getByText('dossier choisi')).toBeInTheDocument()
    expect(screen.getByLabelText('Rechercher une pièce')).toHaveValue('')
  })
})

describe('DT-43 — sans résultat', () => {
  it('les mots restent, un filtre s’enlève, les dossiers se parcourent', async () => {
    ouvrir()
    await userEvent.click(screen.getByRole('button', { name: 'Type' }))
    await userEvent.click(await screen.findByRole('button', { name: 'PDF' }))
    await chercher('zzz')
    const vide = (await screen.findByText('Aucune pièce trouvée pour « zzz »')).parentElement
    expect(screen.getByLabelText('Rechercher une pièce')).toHaveValue('zzz')
    await userEvent.click(within(vide).getByRole('button', { name: 'Enlever « Type : PDF »' }))
    await waitFor(() => expect(demandees()).toEqual({ q: 'zzz' }))
    await screen.findByText(/Essayez un morceau du nom/)
    await userEvent.click(screen.getByRole('button', { name: 'Parcourir les dossiers' }))
    expect(screen.getByText('dossier choisi')).toBeInTheDocument()
  })
})

describe('ZGED7/8/13 — favoris, récents et recherches enregistrées', () => {
  it('un document connu s’ouvre sans rien taper', async () => {
    gedApi.getMesFavoris.mockResolvedValue({ data: { dossiers: [], documents: [{ id: 8, nom: 'facture.pdf', favori_id: 1 }] } })
    gedApi.getMesRecents.mockResolvedValue({ data: { consultes: [{ id: 9, nom: 'devis.pdf' }], deposes: [] } })
    const onOpenDocument = vi.fn()
    ouvrir({ onOpenDocument })
    // Au téléphone, une ligne les déplie.
    const ligne = await screen.findByRole('button', { name: 'Favoris, récents et recherches' })
    expect(ligne).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(ligne)
    expect(ligne).toHaveAttribute('aria-expanded', 'true')
    await userEvent.click(await screen.findByText('facture.pdf'))
    expect(onOpenDocument).toHaveBeenCalledWith({ id: 8, nom: 'facture.pdf', favori_id: 1 }, expect.any(Array))
    await userEvent.click(screen.getByText('devis.pdf'))
    expect(onOpenDocument).toHaveBeenCalledWith({ id: 9, nom: 'devis.pdf' }, expect.any(Array))
  })

  it('enregistre la recherche courante, filtres compris', async () => {
    ouvrir()
    await userEvent.click(screen.getByRole('button', { name: 'Type' }))
    await userEvent.click(await screen.findByRole('button', { name: 'PDF' }))
    await chercher('facture')
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await userEvent.type(screen.getByLabelText('Nom de la recherche'), 'Mes factures')
    await userEvent.click(screen.getByRole('checkbox', { name: /Partagée/i }))
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(gedApi.createVue).toHaveBeenCalledWith({
      nom: 'Mes factures', criteres: expect.objectContaining({ q: 'facture', type: 'pdf' }), partagee: true })
  })

  it('une ancienne vue (mots et étiquette) se relance au premier clic', async () => {
    gedApi.getTags.mockResolvedValue({ data: [{ id: 7, nom: 'Comptabilité' }] })
    gedApi.getVues.mockResolvedValue({ data: [{
      id: 5, nom: 'Factures 2026', partagee: false, criteres: { query: 'facture', tagId: 7, semantic: false } }] })
    ouvrir()
    await userEvent.click(await screen.findByText('Factures 2026'))
    await waitFor(() => expect(demandees()).toEqual({ q: 'facture', tag: 7 }))
    await userEvent.click(screen.getByRole('button', { name: 'Enlever le filtre Étiquette : Comptabilité' }))
    await waitFor(() => expect(demandees()).toEqual({ q: 'facture' }))
  })

  // ADOC195 (C-ADOC-VER4-011) — vues lues EN ENTIER (51 > page de 50).
  it('lit toutes les vues, et en supprime une', async () => {
    const vues = Array.from({ length: 51 }, (_, i) => ({ id: 800 + i, nom: `Vue ${i + 1}`, criteres: {}, partagee: false }))
    gedApi.getVues.mockImplementation(({ page = 1 } = {}) => Promise.resolve({ data: {
      count: 51, next: page < 2 ? '?page=2' : null, results: vues.slice((page - 1) * 50, page * 50) } }))
    ouvrir()
    await userEvent.click(await screen.findByRole('button', { name: 'Supprimer la recherche Vue 51' }))
    expect(gedApi.deleteVue).toHaveBeenCalledWith(850)
  })
})
