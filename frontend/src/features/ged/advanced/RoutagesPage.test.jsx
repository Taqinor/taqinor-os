import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../../design/ThemeProvider.jsx'
import gedApi from '../../../api/gedApi'
import { toast } from '../../../ui'
import RoutagesPage from './RoutagesPage.jsx'

/* PACT136 — Routage documentaire automatique (ZGED6) : liste source →
   dossier cible avec un aperçu des SEGMENTS (statiques vs jetons `{{ }}`,
   jamais une valeur résolue inventée puisqu'aucun contexte réel n'existe
   côté écran), création, activation. Mocks alignés sur
   `RoutageDocumentaireSerializer` (id, source, cabinet_cible, cabinet_cible_nom,
   dossier_cible, tags_defaut, actif). Comme `CorbeillePage.test.jsx` :
   ListShell rend une vue table + une vue carte, donc toute assertion sur une
   cellule/action de ligne passe par `findAllByText`/`getAllByRole(...)`. */

vi.mock('../../../api/gedApi', () => ({
  default: {
    getRoutagesDocumentaires: vi.fn(),
    getCabinets: vi.fn(() => Promise.resolve({ data: [{ id: 1, nom: 'Paie' }] })),
    getTags: vi.fn(() => Promise.resolve({ data: [{ id: 2, nom: 'Confidentiel', slug: 'confidentiel' }] })),
    createRoutageDocumentaire: vi.fn(() => Promise.resolve({ data: { id: 9 } })),
    updateRoutageDocumentaire: vi.fn(() => Promise.resolve({ data: {} })),
    deleteRoutageDocumentaire: vi.fn(() => Promise.resolve({ data: {} })),
  },
}))

vi.mock('../../../ui', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }
})

function renderPage() {
  return render(
    <MemoryRouter><ThemeProvider><RoutagesPage /></ThemeProvider></MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  gedApi.getRoutagesDocumentaires.mockResolvedValue({
    data: [{
      id: 6, source: 'paie_bulletin', cabinet_cible: 1, cabinet_cible_nom: 'Paie',
      dossier_cible: 'Paie/{{ annee }}', tags_defaut: [2], actif: true,
    }],
  })
})

describe('PACT136 RoutagesPage', () => {
  it('liste les routages avec un aperçu des segments (statique vs jeton)', async () => {
    renderPage()
    expect((await screen.findAllByText('Bulletins de paie')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Paie').length).toBeGreaterThan(0)
    expect(screen.getAllByText(String(new Date().getFullYear())).length).toBeGreaterThan(0)
    expect(document.body.textContent).not.toMatch(/paie_bulletin|\{\{|code de module/)
  })

  it('crée un routage', async () => {
    renderPage()
    await screen.findAllByText('Bulletins de paie')

    await userEvent.click(screen.getAllByRole('button', { name: /Nouveau rangement/i })[0])
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Fichiers à ranger' }))
    await userEvent.click(within(await screen.findByRole('listbox')).getByText('Avoirs clients'))
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Choisir une armoire cible' }))
    await userEvent.click(within(await screen.findByRole('listbox')).getByText('Paie'))
    await userEvent.type(within(dialog).getByLabelText('Dossier de rangement'), 'Avoirs')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Ajouter l’année' }))
    expect(within(dialog).getByText(`Avoirs/${new Date().getFullYear()}`)).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Créer' }))

    await waitFor(() => {
      expect(gedApi.createRoutageDocumentaire).toHaveBeenCalledWith({
        source: 'ventes_avoir', cabinet_cible: '1', dossier_cible: 'Avoirs/{{ annee }}', tags_defaut: [],
      })
      expect(toast.success).toHaveBeenCalledWith('Rangement créé.')
    })
  })

  it('une seule règle par sorte de fichiers : celles déjà réglées se modifient', async () => {
    gedApi.getRoutagesDocumentaires.mockResolvedValue({ data: [
      { id: 7, source: 'ventes_remise', cabinet_cible: 1, cabinet_cible_nom: 'Paie', dossier_cible: 'Remises/{{ annee }}', tags_defaut: [2], actif: true },
      ...['ventes_facture', 'ventes_avoir', 'ventes_note_debit'].map((source, i) => (
        { id: 10 + i, source, cabinet_cible: 1, cabinet_cible_nom: 'Paie', dossier_cible: 'X', tags_defaut: [], actif: true })),
    ] })
    renderPage()
    await screen.findAllByText('Bordereaux de remise')
    expect(screen.queryByRole('button', { name: /Nouveau rangement/i })).toBeNull()
    await userEvent.click(screen.getAllByRole('button', { name: 'Modifier' })[0])
    const dialog = await screen.findByRole('dialog', { name: 'Ranger : Bordereaux de remise' })
    const chemin = within(dialog).getByLabelText('Dossier de rangement')
    expect(chemin).toHaveValue('Remises/[année]')
    expect(within(dialog).queryByRole('button', { name: 'Ajouter le nom du client' })).toBeNull()
    await userEvent.type(chemin, '/Banque')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(gedApi.updateRoutageDocumentaire).toHaveBeenCalledWith(7, {
      cabinet_cible: '1', dossier_cible: 'Remises/{{ annee }}/Banque', tags_defaut: ['2'],
    }))
  })

  it('désactive un routage actif', async () => {
    renderPage()
    await screen.findAllByText('Bulletins de paie')

    await userEvent.click(screen.getAllByRole('button', { name: 'Désactiver' })[0])
    await waitFor(() => {
      expect(gedApi.updateRoutageDocumentaire).toHaveBeenCalledWith(6, { actif: false })
      expect(toast.success).toHaveBeenCalledWith('Rangement désactivé.')
    })
  })
})
