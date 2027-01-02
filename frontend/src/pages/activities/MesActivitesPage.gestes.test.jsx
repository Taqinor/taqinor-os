import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'

const vide = () => ({ en_retard: [], aujourdhui: [], a_venir: [] })
const serveur = vi.hoisted(() => ({ mine: null, file: null, api: {} }))

vi.mock('../../api/recordsApi', () => ({
  default: {
    getMyActivities: () => Promise.resolve({ data: serveur.mine }),
    getMaFile: () => serveur.file(),
    getActivities: () => Promise.resolve({ data: { count: 0, next: null, results: [] } }),
  },
}))

import MesActivitesPage from './MesActivitesPage'

const fileAvec = (items) => () => Promise.resolve({ data: { items, total: items.length, resume: {} } })

beforeEach(() => {
  serveur.mine = vide()
  serveur.file = fileAvec([])
})
afterEach(() => cleanup())

const rendre = () => {
  const store = configureStore({
    reducer: { auth: (s = { role: 'responsable', role_nom: 'Technicien', permissions: [], user: { id: 1 } }) => s },
  })
  return render(<Provider store={store}><MemoryRouter><MesActivitesPage /></MemoryRouter></Provider>)
}

const TOUT_A_JOUR = /Tout est à jour/

describe('TT-48 — « Tout est à jour » jamais avec des éléments en retard à l’écran', () => {
  it('7 retards dans la file, aucune activité : aucune phrase « Tout est à jour »', async () => {
    serveur.file = fileAvec(Array.from({ length: 7 }, (_, i) => (
      { kind: 'intervention_du_jour', title: `Retard ${i}`, urgency: 'overdue', due: '2020-01-01' })))
    rendre()
    await screen.findByText('Retard 6')
    expect(await screen.findByText('Aucune activité planifiée')).toBeInTheDocument()
    expect(screen.queryByText(TOUT_A_JOUR)).toBeNull()
  })

  it('file vide : la phrase reste', async () => {
    rendre()
    expect(await screen.findByText(TOUT_A_JOUR)).toBeInTheDocument()
  })

  it('file illisible : on n’affirme pas que tout est à jour', async () => {
    serveur.file = () => Promise.reject(new Error('panne'))
    rendre()
    await screen.findByText('Aucune activité planifiée')
    await waitFor(() => expect(screen.queryByText(TOUT_A_JOUR)).toBeNull())
  })
})

describe('TT-51 — une tâche sans date est dite « Sans date »', () => {
  it('liste : sous « Sans date », pas sous « À venir »', async () => {
    serveur.mine = { ...vide(), a_venir: [
      { id: 1, summary: 'Notée sans date', due_date: null },
      { id: 2, summary: 'Prévue', due_date: '2099-03-01' },
    ] }
    rendre()
    const sansDate = await screen.findByRole('table', { name: 'Sans date' })
    expect(sansDate).toHaveTextContent('Notée sans date')
    expect(screen.getByRole('table', { name: 'À venir' })).not.toHaveTextContent('Notée sans date')
  })

  it('file de travail : la pastille d’une activité sans date dit « Sans date »', async () => {
    serveur.file = fileAvec([{ kind: 'activite', title: 'Sans échéance', urgency: 'upcoming', due: null, activity_id: 1 }])
    rendre()
    const ligne = (await screen.findByText('Sans échéance')).closest('tr')
    expect(ligne).toHaveTextContent('Sans date')
    expect(ligne).not.toHaveTextContent('À venir')
  })
})

describe('TT-52 — les dates sont écrites en clair', () => {
  it('liste et file de travail : JJ/MM/AAAA, jamais « 2027-01-01 »', async () => {
    serveur.mine = { ...vide(), a_venir: [{ id: 1, summary: 'Prévue', due_date: '2027-01-01' }] }
    serveur.file = fileAvec([
      { kind: 'activite', title: 'En file', urgency: 'overdue', due: '2026-12-28', activity_id: 2 },
      { kind: 'approbation', title: 'Avec heure', urgency: 'today', due: '2026-12-29T10:00:00Z' },
    ])
    const { container } = rendre()
    await screen.findByText('Prévue')
    await screen.findByText('En file')
    expect(container.textContent).not.toMatch(/\d{4}-\d{2}-\d{2}/)
    for (const jour of ['01/01/2027', '28/12/2026', '29/12/2026']) expect(screen.getByText(jour)).toBeInTheDocument()
  })
})
