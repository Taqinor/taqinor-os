// NTMOB25 — accueil mobile « Technicien responsable » : vue d'équipe du jour
// + réaffectation, redirection desktop.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { isMobileMock } from '../../../test/mobileMocks'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import userEvent from '@testing-library/user-event'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

const { coreApiMock, crmApiMock, installationsApiMock } = vi.hoisted(() => ({
  crmApiMock: { getAssignableUsers: vi.fn() },
  coreApiMock: { utilisateurs: { list: vi.fn() } },
  installationsApiMock: {
    getInterventions: vi.fn(),
    getConflitsAffectation: vi.fn(),
    updateIntervention: vi.fn(),
  },
}))
vi.mock('../../../api/coreApi', () => ({ default: coreApiMock }))
vi.mock('../../../api/crmApi', () => ({ default: crmApiMock }))
vi.mock('../../../api/installationsApi', () => ({ default: installationsApiMock }))

import EquipeTerrainHome from './EquipeTerrainHome'

// Le Responsable de chantier : le seul profil ici qui réaffecte.
const RESPONSABLE = {
  user: { id: 7, portee: 'interne' }, role: 'responsable', role_nom: 'Responsable',
  permissions: ['intervention_gerer', 'technicien_assign'],
}
let auth = RESPONSABLE

beforeEach(() => {
  auth = RESPONSABLE
  vi.clearAllMocks()
  isMobileMock.mockReturnValue(true)
  coreApiMock.utilisateurs.list.mockResolvedValue({
    data: [
      { id: 11, username: 'karim', supervisor: 7 },
      { id: 12, username: 'said', supervisor: 7 },
      // Hors équipe : rattaché à un autre responsable.
      { id: 13, username: 'autre', supervisor: 99 },
    ],
  })
  installationsApiMock.getInterventions.mockResolvedValue({
    data: {
      results: [
        { id: 1, technicien: 11, client_nom: 'Client A', site_ville: 'Casablanca', peut_redater: true },
        { id: 2, technicien: 13, client_nom: 'Client hors équipe' },
      ],
    },
  })
  installationsApiMock.getConflitsAffectation.mockResolvedValue({ data: { conflits: [] } })
  installationsApiMock.updateIntervention.mockResolvedValue({ data: {} })
})

function renderPage() {
  const store = configureStore({ reducer: { auth: () => auth } })
  return render(
    <Provider store={store}><MemoryRouter initialEntries={['/mobile/equipe-terrain']}>
      <Routes>
        <Route path="/mobile/equipe-terrain" element={<EquipeTerrainHome />} />
        <Route path="/dashboard" element={<div>Dashboard desktop</div>} />
      </Routes>
    </MemoryRouter></Provider>,
  )
}

describe('EquipeTerrainHome (NTMOB25)', () => {
  it('redirige vers le dashboard en desktop', () => {
    isMobileMock.mockReturnValue(false)
    renderPage()
    expect(screen.getByText('Dashboard desktop')).toBeTruthy()
  })

  it("n'affiche que les interventions des subordonnés directs", async () => {
    renderPage()
    expect(await screen.findByText('Client A')).toBeTruthy()
    expect(screen.queryByText('Client hors équipe')).toBeNull()
    expect(screen.queryByText('Voici vos interventions du jour.')).toBeNull()
    // Le nom du technicien de l'équipe est affiché sous l'intervention.
    expect(screen.getByText(/karim — Casablanca/)).toBeTruthy()
  })

  it('personne de rattaché : toutes les interventions servies, réaffectables aux comptes de terrain', async () => {
    // Défaut attrapé (REV6A-03) : « tous techniciens : Aucune intervention », le serveur en servait six.
    auth = { ...RESPONSABLE, permissions: [...RESPONSABLE.permissions, 'crm_voir'] }
    coreApiMock.utilisateurs.list.mockResolvedValue({ data: [{ id: 13, username: 'autre', supervisor: 99 }] })
    crmApiMock.getAssignableUsers.mockResolvedValue({ data: [{ id: 12, username: 'said', nom: 'Saïd Amrani' }] })
    installationsApiMock.getInterventions.mockResolvedValue({
      data: { results: [
        { id: 1, technicien: 11, technicien_nom: 'Karim Alaoui', client_nom: 'Client A', peut_redater: true },
        { id: 2, technicien: null, client_nom: 'Client B' },
      ] },
    })
    const user = userEvent.setup()
    renderPage()
    expect(await screen.findByText('Client A')).toBeTruthy()
    expect(screen.getByText('Client B')).toBeTruthy()
    expect(screen.getByText('Karim Alaoui')).toBeTruthy()
    expect(screen.getByText("Aujourd'hui, tous techniciens")).toBeTruthy()
    expect(crmApiMock.getAssignableUsers).toHaveBeenCalledWith({ permission: 'intervention_gerer' })
    await user.click(screen.getByLabelText("Réaffecter l'intervention 1"))
    await user.click(await screen.findByRole('option', { name: 'Saïd Amrani' }))
    expect(installationsApiMock.updateIntervention).toHaveBeenCalledWith(1, { technicien: 12 })
  })

  it('propose de réaffecter à un collègue de l\'équipe', async () => {
    renderPage()
    await screen.findByText('Client A')
    expect(screen.getByLabelText("Réaffecter l'intervention 1")).toBeTruthy()
  })

  it('affiche les conflits d\'affectation quand il y en a', async () => {
    installationsApiMock.getConflitsAffectation.mockResolvedValue({
      data: { conflits: [{ id: 5, libelle: 'karim : 2 interventions à 9h' }] },
    })
    renderPage()
    await waitFor(() => {
      expect(screen.getByText('karim : 2 interventions à 9h')).toBeTruthy()
    })
  })

  it("panne de lecture : état d'erreur, jamais « Aucune intervention d'équipe »", async () => {
    installationsApiMock.getInterventions.mockRejectedValue(new Error('Network Error'))
    renderPage()
    expect(await screen.findByText('Lecture impossible')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeTruthy()
    expect(screen.queryByText("Aucune intervention d'équipe aujourd'hui")).toBeNull()
  })

  const GESTE = "Réaffecter l'intervention 1"

  it('Technicien : geste absent, la raison est écrite', async () => {
    auth = { ...RESPONSABLE, role: 'normal', role_nom: 'Technicien', permissions: ['intervention_gerer'] }
    installationsApiMock.getInterventions.mockResolvedValue({
      data: { results: [{ id: 1, technicien: 11, client_nom: 'Client A', peut_redater: false }] },
    })
    renderPage()
    await screen.findByText('Client A')
    expect(screen.queryByLabelText(GESTE)).toBeNull()
    expect(screen.getByText(/Vous ne pouvez pas réaffecter/)).toBeTruthy()
  })

  it('Technicien : aucune lecture de l\'annuaire (403), la raison s\'écrit même sans intervention', async () => {
    auth = { ...RESPONSABLE, role: 'normal', role_nom: 'Technicien', permissions: ['intervention_gerer'] }
    coreApiMock.utilisateurs.list.mockRejectedValue({ response: { status: 403 } })
    installationsApiMock.getInterventions.mockResolvedValue({ data: { results: [] } })
    renderPage()
    expect(await screen.findByText(/Vous ne pouvez pas réaffecter/)).toBeTruthy()
    expect(screen.queryByText('Lecture impossible')).toBeNull()
    expect(coreApiMock.utilisateurs.list).not.toHaveBeenCalled()
  })

  it('conflit servi : ressource, chantiers concernés et date en français', async () => {
    installationsApiMock.getConflitsAffectation.mockResolvedValue({
      data: {
        conflits: [{
          type: 'technicien', ressource_id: 11, ressource_nom: 'Karim Alaoui', date: '2026-12-25', count: 2,
          interventions: [{ id: 1, chantier: 'Omar Tazi (CHT-1)' }, { id: 2, chantier: 'Sara Idrissi (CHT-2)' }],
        }],
      },
    })
    renderPage()
    expect(await screen.findByText(
      'Karim Alaoui — Omar Tazi (CHT-1), Sara Idrissi (CHT-2) — 25/12/2026')).toBeTruthy()
  })

  it.each([
    ['technicien', 2, 'un autre chantier occupe la même équipe ce jour-là'],
    ['technicien', 3, '2 autres chantiers occupent la même équipe ce jour-là'],
    ['camionnette', 2, 'un autre chantier occupe la même camionnette ce jour-là'],
  ])('Technicien : %s, %i interventions dont une seule lisible, l\'autre est dite sans être nommée', async (type, count, dit) => {
    auth = { ...RESPONSABLE, role: 'normal', role_nom: 'Technicien', permissions: ['intervention_gerer'] }
    installationsApiMock.getConflitsAffectation.mockResolvedValue({
      data: {
        conflits: [{
          type, ressource_id: 11, ressource_nom: 'Karim Alaoui', date: '2026-12-25', count,
          interventions: [{ id: 1, chantier: 'Omar Tazi (CHT-1)' }],
        }],
      },
    })
    renderPage()
    expect(await screen.findByText(`Karim Alaoui — Omar Tazi (CHT-1) — 25/12/2026 — ${dit}`)).toBeTruthy()
  })

  it('sans le droit d\'assigner des techniciens : geste absent', async () => {
    auth = { ...RESPONSABLE, permissions: ['intervention_gerer'] }
    renderPage()
    await screen.findByText('Client A')
    expect(screen.queryByLabelText(GESTE)).toBeNull()
  })

  it('un refus 403 du serveur est écrit à l\'écran', async () => {
    const refus = 'Modifier une intervention est réservé au bureau.'
    installationsApiMock.updateIntervention.mockRejectedValue({
      response: { status: 403, data: { detail: refus, code: 'droit_manquant' } },
    })
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Client A')
    await user.click(screen.getByLabelText(GESTE))
    await user.click(await screen.findByRole('option', { name: 'said' }))
    expect(installationsApiMock.updateIntervention).toHaveBeenCalledWith(1, { technicien: 12 })
    expect(await screen.findByRole('alert')).toHaveTextContent(refus)
  })
})
