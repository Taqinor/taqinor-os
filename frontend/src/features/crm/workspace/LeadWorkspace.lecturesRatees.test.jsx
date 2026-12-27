/* Nouveau fichier car : aucune suite de la fiche ne faisait ÉCHOUER ses lectures
   (journal, référentiels) sur le vrai `LeadWorkspace` — les suites existantes
   les simulent toutes réussies. */
import {
  installerHooksLeadWorkspace, crmApiLeadWorkspace, LEAD_A,
} from '../../../test/leadWorkspaceMocks'
import { describe, it, expect, vi } from 'vitest'
import { screen, waitFor, fireEvent } from '@testing-library/react'
import api from '../../../api/axios'
import { renderLeadWorkspace } from '../../../test/leadWorkspaceHarness'

vi.mock('../../../pages/crm/leads/LeadDevisPanel', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/SigneDialog', () => ({ default: () => null }))
vi.mock('../../../api/crmApi', () => crmApiLeadWorkspace({
  getLeadPhotoToit: vi.fn(() => Promise.resolve({ data: { visite_id: null, url: null, texture_calage: null } })),
  villeStatut: vi.fn(() => Promise.resolve({ data: { statut: 'connue' } })),
}))

installerHooksLeadWorkspace()

const journalEnPanne = () => api.get.mockImplementation((url) => (
  String(url).includes('/historique/')
    ? Promise.reject({ response: { status: 500 } })
    : Promise.resolve({ data: [] })))

describe('Fiche lead — journal illisible', () => {
  it('la colonne et la section disent « Non chargé », puis « Réessayer » relit', async () => {
    journalEnPanne()
    renderLeadWorkspace({ lead: LEAD_A })
    await waitFor(() => expect(screen.getAllByText(/Non chargé : journal/)).toHaveLength(2))
    expect(screen.queryByText(/Aucun échange enregistré/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Aucune activité pour le moment/)).not.toBeInTheDocument()

    api.get.mockImplementation(() => Promise.resolve({ data: [] }))
    fireEvent.click(screen.getAllByRole('button', { name: 'Réessayer' })[0])
    await waitFor(() => expect(screen.queryByText(/Non chargé/)).not.toBeInTheDocument())
    expect(screen.getByText(/Aucun échange enregistré/)).toBeInTheDocument()
  })
})
