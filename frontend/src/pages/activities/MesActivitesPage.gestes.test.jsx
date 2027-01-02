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
