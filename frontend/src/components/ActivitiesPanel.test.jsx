import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

vi.mock('../api/recordsApi', () => ({
  default: {
    getActivities: vi.fn(),
    getActivityTypes: vi.fn(() => Promise.resolve({ data: [] })),
    createActivity: vi.fn(),
    updateActivity: vi.fn(),
    deleteActivity: vi.fn(),
    markActivityDone: vi.fn(),
  },
}))

import recordsApi from '../api/recordsApi'
import ActivitiesPanel from './ActivitiesPanel'
import { ConfirmProvider } from '../providers/ConfirmProvider'

/* VX204 — `load()` avalait ses échecs (`.catch(() => {})`) : l'état `error`
   existait déjà (ligne 26) mais n'était jamais alimenté, rendant un échec de
   chargement INDISCERNABLE de « aucune relance due ». */
describe('ActivitiesPanel (VX204)', () => {
  it('un échec de chargement affiche un message + Réessayer, jamais le vide muet', async () => {
    recordsApi.getActivities.mockRejectedValueOnce(new Error('boom'))
    render(<ActivitiesPanel model="crm.lead" id={1} />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de charger les activités.')
    expect(screen.queryByText('Aucune activité planifiée.')).not.toBeInTheDocument()
  })

  it('Réessayer relance le chargement et efface l\'erreur en cas de succès', async () => {
    recordsApi.getActivities.mockRejectedValueOnce(new Error('boom'))
    render(<ActivitiesPanel model="crm.lead" id={1} />)
    await screen.findByRole('alert')

    recordsApi.getActivities.mockResolvedValueOnce({ data: [] })
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))

    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })
    expect(await screen.findByText('Aucune activité planifiée.')).toBeInTheDocument()
  })

  it('un chargement réussi sans activité affiche le vide normal (pas d\'erreur)', async () => {
    recordsApi.getActivities.mockResolvedValueOnce({ data: [] })
    render(<ActivitiesPanel model="crm.lead" id={1} />)
    expect(await screen.findByText('Aucune activité planifiée.')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('ActivitiesPanel (L5F-216)', () => {
  const activite = (id, extra = {}) => ({ id, done: false, state: 'planned', activity_type_nom: 'Appel', ...extra })

  it.each([
    [0, 'Aucune activité ouverte'], [1, '1 activité ouverte'], [2, '2 activités ouvertes'],
  ])('%i activité(s) : le nombre est accordé en toutes lettres', async (n, attendu) => {
    recordsApi.getActivities.mockResolvedValueOnce({ data: Array.from({ length: n }, (_, i) => activite(i + 1)) })
    render(<ActivitiesPanel model="crm.lead" id={1} />)
    expect(await screen.findByText(attendu)).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('(s)')
  })

  it('l’échéance s’écrit en clair, jamais en 2027-01-01', async () => {
    recordsApi.getActivities.mockResolvedValueOnce({ data: [activite(1, { due_date: '2027-01-01' })] })
    render(<ActivitiesPanel model="crm.lead" id={1} />)
    expect(await screen.findByText('échéance 1 janvier 2027')).toBeInTheDocument()
  })
})

describe('ActivitiesPanel (AERR68)', () => {
  it('Supprimer puis Annuler : aucune suppression, la boîte nomme l’activité', async () => {
    recordsApi.deleteActivity.mockClear()
    recordsApi.getActivities.mockResolvedValueOnce({ data: [
      { id: 5, done: false, state: 'planned', activity_type_nom: 'Appel', summary: 'Rappeler Karim' },
    ] })
    render(<ConfirmProvider><ActivitiesPanel model="crm.lead" id={1} /></ConfirmProvider>)
    fireEvent.click(await screen.findByTitle('Supprimer'))
    expect(await screen.findByText(/Appel — Rappeler Karim sera supprimée/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByText('Supprimer cette activité ?')).not.toBeInTheDocument())
    expect(recordsApi.deleteActivity).not.toHaveBeenCalled()
  })
})

describe('ActivitiesPanel (CONC)', () => {
  it('« Fait » sur une activité déjà faite ailleurs : refus 409 non doublé, la liste se relit', async () => {
    recordsApi.getActivities.mockResolvedValueOnce({ data: [
      { id: 5, done: false, state: 'planned', activity_type_nom: 'Appel', summary: 'Rappeler' },
    ] })
    recordsApi.getActivities.mockResolvedValueOnce({ data: [] })
    recordsApi.markActivityDone.mockRejectedValueOnce({ response: { status: 409, data: {} } })
    render(<ConfirmProvider><ActivitiesPanel model="crm.lead" id={1} /></ConfirmProvider>)
    fireEvent.click(await screen.findByRole('button', { name: /Fait/ }))
    expect(await screen.findByText('Aucune activité planifiée.')).toBeInTheDocument()
    expect(screen.queryByText('Action impossible — réessayez.')).toBeNull()
  })
})
