import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest'
import { render, screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'

/* PACT123 — Onglet « Exports planifiés » : `core.ScheduledExport` (FG383) était
   exposé sans aucun appelant frontend. Le point le plus important prouvé ici :
   sans identifiants provisionnés, l'exécution renvoie « non_configure » et
   l'écran l'AFFICHE explicitement au lieu de planter ou de mentir. */

const { get, post, patch, del } = vi.hoisted(() => ({
  get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn(),
}))
vi.mock('../../api/axios', () => ({
  default: { get, post, patch, delete: del },
}))

import ExportsPlanifiesSection from './ExportsPlanifiesSection'
import { installerShimsJsdom } from '../../test/shimsEcran'

beforeAll(() => installerShimsJsdom({ pointerCapture: true }))

const choisir = async (user, liste, option) => {
  await user.click(screen.getByRole('combobox', { name: liste }))
  await user.click(await screen.findByRole('option', { name: option }))
}

const EXPORTS = [
  {
    id: 4, titre: 'Ventes du mois', dataset: 'devis', format: 'csv',
    destination: 'sftp', cron: '0 6 * * 1', actif: true,
    dernier_statut: '', derniere_execution_le: null,
  },
]
const DATASETS = [{ name: 'devis', label: 'Devis', fields: [] }]

// Les deux GET de l'écran : la liste et le catalogue de jeux de données.
function mockGets(exports_ = EXPORTS) {
  get.mockImplementation((url) => {
    if (url === '/core/saved-queries/datasets/') return Promise.resolve({ data: DATASETS })
    return Promise.resolve({ data: exports_ })
  })
}

afterEach(() => { cleanup(); vi.clearAllMocks() })

function renderAvecRole(role) {
  const store = configureStore({ reducer: { auth: (state = { role }) => state } })
  return render(<Provider store={store}><ExportsPlanifiesSection /></Provider>)
}

describe('ExportsPlanifiesSection (PACT123)', () => {
  it('liste les exports planifiés avec un statut explicite « Jamais exécuté »', async () => {
    mockGets()
    renderAvecRole('admin')

    const ligne = await screen.findByTestId('export-planifie-4')
    expect(within(ligne).getByText('Ventes du mois')).toBeInTheDocument()
    expect(await within(ligne).findByText('Devis')).toBeInTheDocument()
    expect(within(ligne).getByText('CSV')).toBeInTheDocument()
    expect(within(ligne).getByText('SFTP')).toBeInTheDocument()

    const statut = screen.getByTestId('export-statut-4')
    expect(within(statut).getByText('Jamais exécuté')).toBeInTheDocument()
    expect(within(statut).getByText('Chaque lundi à 6 h 35')).toBeInTheDocument()
  })

  it('un refus se lit sous son champ et la saisie reste', async () => {
    const user = userEvent.setup()
    mockGets([])
    post.mockRejectedValue({ response: { status: 400, data: { cron: ['Planification non valide.'] } } })
    renderAvecRole('admin')
    const titre = await screen.findByPlaceholderText('Titre (ex. Ventes du mois vers le comptable)')
    await user.type(titre, 'Ventes')
    await user.type(screen.getByPlaceholderText('Jeu de données'), 'devis')
    await user.click(screen.getByRole('button', { name: /Créer l'export/ }))
    expect(await screen.findByTestId('erreur-cron')).toHaveTextContent('Planification non valide.')
    expect(titre).toHaveValue('Ventes')
  })

  it('crée un export complet sans jamais envoyer company', async () => {
    const user = userEvent.setup()
    mockGets([])
    post.mockResolvedValue({ data: {} })
    renderAvecRole('admin')
    await screen.findByText('Aucun export planifié')

    await user.type(
      screen.getByPlaceholderText('Titre (ex. Ventes du mois vers le comptable)'),
      'Ventes du mois')
    await user.type(screen.getByPlaceholderText('Jeu de données'), 'devis')
    await choisir(user, 'Fréquence', 'Chaque semaine')
    await user.click(screen.getByRole('button', { name: /Créer l'export/ }))

    await waitFor(() => expect(post).toHaveBeenCalledWith('/core/scheduled-exports/', {
      titre: 'Ventes du mois', dataset: 'devis', format: 'csv',
      destination: 'sftp', cron: '0 6 * * 1',
    }))
    expect(Object.keys(post.mock.calls[0][1])).not.toContain('company')
  })

  it('affiche « Non configuré » après une exécution sans identifiants, sans planter', async () => {
    const user = userEvent.setup()
    mockGets()
    post.mockResolvedValue({
      data: {
        ...EXPORTS[0], dernier_statut: 'non_configure',
        derniere_execution_le: '2026-08-13T06:00:00Z',
      },
    })
    renderAvecRole('admin')
    await screen.findByTestId('export-planifie-4')

    await user.click(screen.getByRole('button', { name: /Exécuter maintenant/ }))

    await waitFor(() => expect(post).toHaveBeenCalledWith(
      '/core/scheduled-exports/4/executer/'))
    const statut = await screen.findByTestId('export-statut-4')
    expect(within(statut).getByText('Non configuré')).toBeInTheDocument()
    expect(within(statut).getByText(/ne sont pas encore fournis/)).toBeInTheDocument()
  })

  it("un compte qui n'est pas Directeur n'a aucune commande d'écriture", async () => {
    mockGets()
    renderAvecRole('responsable')

    await screen.findByTestId('export-planifie-4')
    expect(screen.queryByRole('button', { name: /Exécuter maintenant/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Créer l'export/ })).toBeNull()
  })

  it('affiche une erreur de chargement sans planter', async () => {
    get.mockRejectedValue(new Error('boom'))
    renderAvecRole('admin')
    expect(await screen.findByText(/Impossible de charger les exports planifiés/))
      .toBeInTheDocument()
  })
})

describe('Exports planifiés à 320 px', () => {
  it('les actions d’un export passent à la ligne', async () => {
    mockGets()
    renderAvecRole('admin')
    const ligne = await screen.findByTestId('export-planifie-4')
    expect(within(ligne).getByRole('button', { name: 'Exécuter maintenant' }).parentElement)
      .toHaveClass('flex-wrap')
  })
})

describe('Planification en clair', () => {
  it('dit chaque planification en mots, et garde telle quelle celle qui sort des choix', async () => {
    const cas = [
      ['0 6 * * *', 'Chaque jour à 6 h 35'], ['0 18 * * 0', 'Chaque dimanche à 18 h 35'],
      ['0 0 1 * *', 'Chaque mois le 1er à 0 h 35'], ['0 7 28 * *', 'Chaque mois le 28 à 7 h 35'],
      ...['0 6 29 * *', '0 24 * * *', '0 6 * * 7', '0 6 1 * 1', '30 6 * * *', '0 */2 * * *', 'tous les lundis']
        .map((cron) => [cron, `Planification particulière : ${cron}`]),
    ]
    mockGets(cas.map(([cron], id) => ({ ...EXPORTS[0], id, cron })))
    renderAvecRole('admin')
    await screen.findByTestId('export-statut-0')
    cas.forEach(([, phrase], id) => {
      expect(within(screen.getByTestId(`export-statut-${id}`)).getByText(phrase)).toBeInTheDocument()
    })
  })

  it('envoie les cinq champs du serveur, ou rien sans planification', async () => {
    const user = userEvent.setup()
    mockGets([])
    post.mockResolvedValue({ data: {} })
    renderAvecRole('admin')
    const creer = async () => {
      await user.type(await screen.findByPlaceholderText(/^Titre/), 'Ventes')
      await user.type(screen.getByPlaceholderText('Jeu de données'), 'Devis')
      await user.click(screen.getByRole('button', { name: /Créer l'export/ }))
      return post.mock.lastCall[1]
    }
    expect(await creer()).toMatchObject({ dataset: 'devis', cron: '' })
    await choisir(user, 'Fréquence', 'Chaque mois')
    await choisir(user, 'Jour du mois', 'Le 15')
    await choisir(user, 'Heure', 'À 18 h 35')
    expect((await creer()).cron).toBe('0 18 15 * *')
    await choisir(user, 'Fréquence', 'Chaque semaine')
    await choisir(user, 'Jour de la semaine', 'Le dimanche')
    expect((await creer()).cron).toBe('0 6 * * 0')
    await choisir(user, 'Fréquence', 'Chaque jour')
    expect((await creer()).cron).toBe('0 6 * * *')
  })

  it('sans titre ni données, le dit sous chaque champ et n’envoie rien', async () => {
    const user = userEvent.setup()
    mockGets([])
    renderAvecRole('admin')
    await user.click(await screen.findByRole('button', { name: /Créer l'export/ }))
    expect(screen.getByTestId('erreur-titre')).toHaveTextContent('Donnez un titre')
    expect(screen.getByTestId('erreur-dataset')).toHaveTextContent('Choisissez les données')
    expect(post).not.toHaveBeenCalled()
    await user.type(screen.getByPlaceholderText(/^Titre/), 'Ventes')
    expect(screen.queryByTestId('erreur-titre')).toBeNull()
  })

  it('l’introduction se lit sans jargon, et au téléphone les commandes font 44 px', async () => {
    mockGets([])
    renderAvecRole('admin')
    const intro = await screen.findByText(/un serveur de fichiers/)
    expect(intro).toHaveClass('text-sm')
    expect(intro).not.toHaveTextContent(/S3|SFTP/)
    expect(intro.parentElement).toHaveClass('max-sm:[--control-h:2.75rem]', 'max-sm:[--control-h-sm:2.75rem]')
  })
})
