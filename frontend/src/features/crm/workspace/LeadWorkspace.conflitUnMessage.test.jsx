// Nouveau fichier car : seul fichier de la fiche qui fait passer les écritures par le vrai client HTTP, message global
// compris ; seul le transport est simulé.
/* L5F-280 — deux écritures sur la même fiche : le bandeau « Cette fiche a changé » est le SEUL message.
   Avec le vrai client HTTP (son message global compris) ; seul le transport est simulé. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, waitFor, cleanup } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import { AxiosError } from 'axios'
import crmReducer from '../store/crmSlice'
import crmApi from '../../../api/crmApi'
import api from '../../../api/axios'
import { toastError } from '../../../lib/toast'
import LeadWorkspace from './LeadWorkspace'

vi.mock('../useCanaux', () => ({ default: () => ({ labels: {} }) }))
vi.mock('./IdentityRail', () => ({ default: () => null }))
vi.mock('../../../components/AssigneePicker', () => ({ default: () => null }))
vi.mock('../../../components/CustomFieldsInput', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/AppointmentBooker', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/PlanActiviteDialog', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/ConvertirClientDialog', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/LeadDevisPanel', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/SigneDialog', () => ({ default: () => null }))
// Le client HTTP reste le VRAI (son message global compris) : pas le harnais commun, qui le simule.
vi.mock('../../../api/crmApi', () => {
  const vide = () => vi.fn(() => Promise.resolve({ data: [] }))
  const objet = () => vi.fn(() => Promise.resolve({ data: {} }))
  return {
    default: {
      getAssignableUsers: vide(), getTags: vide(), getMotifsPerte: vide(),
      getLead: objet(), getLeadDuplicates: vide(), getLeadClientMatch: vide(),
      getLeadPointsContact: objet(), getLeadJalonsDevis: objet(),
      getRelanceEtapesLead: objet(), getLeadPhotoToit: objet(), updateLead: vi.fn(),
      checkDuplicates: vide(), villeStatut: objet(),
    },
  }
})
vi.mock('../../../lib/toast', async (orig) => ({ ...(await orig()), toastError: vi.fn() }))

const FICHE = { id: 1, nom: 'Ali', prenom: 'Ben', stage: 'NEW', is_archived: false, ville: 'Fès', lock_version: 7 }
const AUTRE = 'Cet enregistrement a été modifié par quelqu’un d’autre. Rechargez-le avant d’enregistrer.'
const transportDOrigine = api.defaults.adapter
let refus

// Le serveur refuse la seconde écriture : l'autre onglet a déjà posé « Rabat ».
const transport = (config) => {
  // Les lectures de l'écran répondent : seule l'écriture est refusée.
  if (config.method !== 'patch') return Promise.resolve({ status: 200, data: '[]', headers: {}, config, request: {} })
  const data = JSON.stringify(refus)
  return Promise.reject(new AxiosError(
    'refus', 'ERR_BAD_REQUEST', config, {},
    { status: refus.status, data, headers: {}, config, request: {} },
  ))
}

beforeEach(() => {
  sessionStorage.clear()
  localStorage.setItem('taqinor.lw.collapsed', JSON.stringify({ contact: false }))
  api.defaults.adapter = transport
  crmApi.updateLead.mockImplementation((id, corps, config) => api.patch(`/crm/leads/${id}/`, corps, config))
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  localStorage.clear()
  api.defaults.adapter = transportDOrigine
})

async function ecrireEnSecond() {
  crmApi.getLead.mockImplementation(() => Promise.resolve({ data: FICHE }))
  render(
    <Provider store={configureStore({ reducer: { crm: crmReducer, auth: (e = { user: { id: 42 }, role: 'admin' }) => e } })}>
      <MemoryRouter><LeadWorkspace lead={FICHE} onClose={vi.fn()} onSaved={vi.fn()} /></MemoryRouter>
    </Provider>,
  )
  await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(1))
  await act(async () => {})
  fireEvent.change(document.querySelector('#lf-ville'), { target: { value: 'Oujda' } })
  await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalled(), { timeout: 5000 })
  await act(() => new Promise((r) => setTimeout(r, 50)))
}

describe('L5F-280 — un conflit, un seul message', () => {
  it('refus de version : le bandeau, et aucun message global', async () => {
    refus = {
      status: 409, code: 'conflit_version', detail: AUTRE, lock_version: 8,
      actuel: { ...FICHE, ville: 'Rabat', lock_version: 8 },
    }
    await ecrireEnSecond()
    expect(await screen.findByText(/Cette fiche a changé pendant votre saisie/)).toBeInTheDocument()
    expect(toastError).not.toHaveBeenCalled()
    expect(document.body.textContent).not.toContain('quelqu’un d’autre')
  })

  it('tout autre refus garde son message global', async () => {
    refus = { status: 409, detail: 'Étape refusée.' }
    await ecrireEnSecond()
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Étape refusée.'))
  })
})
