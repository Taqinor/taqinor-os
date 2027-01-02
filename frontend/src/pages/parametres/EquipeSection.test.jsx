import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, waitFor, render, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ConfirmProvider } from '../../providers/ConfirmProvider'

/* Dialogues d'Équipe : bouton au premier changement, refus sous le champ, et
   relecture avant écriture quand un collègue a changé le même champ. */

const api = vi.hoisted(() => ({
  getDepartements: vi.fn(), saveDepartement: vi.fn(), deleteDepartement: vi.fn(),
}))
vi.mock('../../api/rolesApi', () => ({
  default: {
    ...api,
    getOrganisation: async () => ({ data: {
      direction: [], departements: [{ id: 2, nom: 'Commercial', equipes: [], membres: [] }],
      equipes_orphelines: [], a_completer: [], equipes_archivees: [],
    } }),
    getPostes: async () => ({ data: [] }),
    getRoles: async () => ({ data: [] }),
  },
}))
vi.mock('../../api/axios', () => ({ default: { get: async () => ({ data: [] }) } }))

import EquipeSection from './EquipeSection'

const ligne = (nom) => ({ data: [{ id: 2, nom, responsable: null, ordre: 1, est_direction: false }] })

const ouvrir = async () => {
  const user = userEvent.setup()
  render(
    <MemoryRouter><ConfirmProvider><EquipeSection canManageSensitive /></ConfirmProvider></MemoryRouter>)
  await user.click(await screen.findByRole('button', { name: 'Modifier le département Commercial' }))
  const nom = await screen.findByLabelText('Nom')
  return { user, nom, bouton: () => screen.queryByRole('button', { name: 'Enregistrer' }) }
}

beforeEach(() => {
  vi.clearAllMocks()
  api.getDepartements.mockResolvedValue(ligne('Commercial'))
  api.saveDepartement.mockResolvedValue({ data: {} })
})

describe('Dialogue département', () => {
  it('bouton au premier changement seulement, refus sous le champ, saisie gardée', async () => {
    api.saveDepartement.mockRejectedValue({
      response: { status: 400, data: { nom: ['Ce nom existe déjà.'] } } })
    const { user, nom, bouton } = await ouvrir()
    expect(bouton()).toBeNull()
    await user.type(nom, 'x')
    expect(bouton()).not.toBeNull()
    await user.type(nom, '{Backspace}')
    expect(bouton()).toBeNull()
    await user.type(nom, ' B')
    await user.click(bouton())
    const refus = await screen.findByTestId('erreur-nom')
    expect(refus).toHaveTextContent('Ce nom existe déjà.')
    expect(screen.getAllByText(/Ce nom existe déjà/)).toHaveLength(1)
    expect(nom).toHaveValue('Commercial B')
    expect(api.saveDepartement).toHaveBeenCalledWith(2, { nom: 'Commercial B' })
  })

  it.each([
    ['Ne pas enregistrer', 0], ['Garder ma version', 1],
  ])('conflit — « %s » : %i écriture', async (reponse, ecritures) => {
    const { user, nom, bouton } = await ouvrir()
    api.getDepartements.mockResolvedValue(ligne('Ventes'))
    await user.type(nom, ' B')
    await user.click(bouton())
    const question = await screen.findByRole('alertdialog')
    await user.click(within(question).getByRole('button', { name: reponse }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    await waitFor(() => expect(api.saveDepartement).toHaveBeenCalledTimes(ecritures))
    expect(nom).toHaveValue('Commercial B')
  })
})

describe('Équipe : lecture ratée', () => {
  it('montre l’échec, jamais « Aucun département »', async () => {
    api.getDepartements.mockRejectedValueOnce(new Error('boom'))
    const user = userEvent.setup()
    render(
      <MemoryRouter><ConfirmProvider><EquipeSection canManageSensitive /></ConfirmProvider></MemoryRouter>)
    expect(await screen.findByText('Chargement impossible.')).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Départements' }))
    expect(screen.queryByText('Aucun département')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Commercial')).toBeInTheDocument()
  })
})

describe('Dialogue département : supprimer', () => {
  it('demande confirmation avant de supprimer', async () => {
    api.deleteDepartement.mockResolvedValue({})
    const { user } = await ouvrir()
    await user.click(screen.getByRole('button', { name: 'Supprimer le département' }))
    const question = await screen.findByRole('alertdialog')
    expect(question).toHaveTextContent('Supprimer le département « Commercial » ?')
    expect(api.deleteDepartement).not.toHaveBeenCalled()
    await user.click(within(question).getByRole('button', { name: /Supprimer/ }))
    await waitFor(() => expect(api.deleteDepartement).toHaveBeenCalledWith(2))
  })
})
