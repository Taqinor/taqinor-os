// Nouveau fichier car : monte la fiche entière pour les gestes du menu et leurs fenêtres, toutes simulées pour le
// fichier entier.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup, screen, fireEvent, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import crmReducer from '../store/crmSlice'
import crmApi from '../../../api/crmApi'
import LeadWorkspace from './LeadWorkspace'

/* L5F-200 — fige les actions de la fiche qu'aucune autre suite ne tient :
   dialogues ouverts par le rail, panneau devis sur un devis existant,
   restauration d'un lead archivé et fermeture gardée.
   Sans le harnais commun : il neutralise `ConvertirClientDialog` et
   `PlanActiviteDialog` et écraserait les témoins ci-dessous. */
vi.mock('../../../hooks/useDuplicateCheck', () => ({ useDuplicateCheck: () => [] }))
vi.mock('../useCanaux', () => ({ default: () => ({ labels: {} }) }))
vi.mock('../../../components/AssigneePicker', () => ({ default: () => null }))
vi.mock('../../../components/CustomFieldsInput', () => ({ default: () => null }))
vi.mock('./AppointmentBooker', () => ({ default: () => null }))
vi.mock('../../../api/axios', () => ({ default: { get: vi.fn(() => Promise.resolve({ data: [] })) } }))
vi.mock('../../../pages/crm/leads/LeadDevisPanel', () => ({
  default: (p) => (
    <div
      data-testid="panneau-devis" data-mode={p.mode}
      data-devis={p.existingDevisId ?? ''} data-pdf={p.pdfInitial ?? ''}
    />
  ),
}))
vi.mock('../../../pages/crm/leads/SigneDialog', () => ({ default: () => null }))
vi.mock('./QuestionnaireDialog', () => ({ default: () => <div data-testid="dlg-questionnaire" /> }))

vi.mock('./ConvertirClientDialog', () => ({ default: () => <div data-testid="dlg-convertir" /> }))
vi.mock('./PlanActiviteDialog', () => ({ default: () => <div data-testid="dlg-plan" /> }))

const BOUTONS = vi.hoisted(() => [
  [['questionnaire'], 'questionnaire'],
  [['convert'], 'convertir'],
  [['plan'], 'planifier'],
  [['view-devis', { id: 12, pdf: 'onepage' }], 'voir-devis-onepage'],
  [['view-devis', 13], 'voir-devis'],
  [['edit-devis', 14], 'modifier-devis'],
  [['archive'], 'archiver'],
  [['set-field', { key: 'ville', value: 'Rabat' }], 'saisir-ville'],
  [['close'], 'fermer-rail'],
])
vi.mock('./IdentityRail', () => ({
  default: ({ onAction }) => (
    <div>
      {BOUTONS.map(([args, libelle]) => (
        <button key={libelle} type="button" onClick={() => onAction(...args)}>{libelle}</button>
      ))}
    </div>
  ),
}))

vi.mock('../../../api/crmApi', () => {
  const vide = () => vi.fn(() => Promise.resolve({ data: [] }))
  return {
    default: {
      getAssignableUsers: vide(), getTags: vide(), getMotifsPerte: vide(), getLeadDuplicates: vide(),
      getLeadClientMatch: vide(), getLeadPointsContact: vide(), getLeadJalonsDevis: vide(),
      getRelanceEtapesLead: vide(), getMessagePremiereTouche: vide(),
      getLead: vi.fn(() => Promise.resolve({ data: {} })),
      updateLead: vi.fn(() => Promise.resolve({ data: {} })),
      restaurerLead: vi.fn(() => Promise.resolve({ data: {} })),
    },
  }
})

const LEAD_A = { id: 1, nom: 'Ali', prenom: 'Ben', stage: 'NEW', is_archived: false }

beforeEach(() => {
  window.matchMedia = (query) => ({
    matches: false, media: query, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })
  localStorage.clear()
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

function renderLeadWorkspace(props) {
  const store = configureStore({ reducer: { crm: crmReducer, auth: (s = { user: { id: 42 } }) => s } })
  return render(
    <Provider store={store}>
      <MemoryRouter><LeadWorkspace onClose={vi.fn()} onSaved={vi.fn()} {...props} /></MemoryRouter>
    </Provider>,
  )
}

const panneau = () => screen.getByTestId('panneau-devis')

describe('L5F-200 — actions de la fiche', () => {
  it('« questionnaire » ouvre son dialogue', () => {
    renderLeadWorkspace({ lead: LEAD_A })
    expect(screen.queryByTestId('dlg-questionnaire')).toBeNull()
    fireEvent.click(screen.getByText('questionnaire'))
    expect(screen.getByTestId('dlg-questionnaire')).toBeTruthy()
  })

  it.each([['convertir', 'dlg-convertir'], ['planifier', 'dlg-plan']])('« %s » ouvre son dialogue', (bouton, dialogue) => {
    renderLeadWorkspace({ lead: LEAD_A })
    expect(screen.queryByTestId(dialogue)).toBeNull()
    fireEvent.click(screen.getByText(bouton))
    expect(screen.getByTestId(dialogue)).toBeTruthy()
  })

  it('« view-devis » et « edit-devis » ouvrent le panneau SUR le devis visé', async () => {
    renderLeadWorkspace({ lead: LEAD_A })
    fireEvent.click(screen.getByText('voir-devis-onepage'))
    // L5F-246 : le panneau de devis est chargé à la première ouverture.
    await waitFor(() => expect(panneau()).toBeInTheDocument())
    expect(panneau().dataset).toMatchObject({ mode: 'view', devis: '12', pdf: 'onepage' })
    fireEvent.click(screen.getByText('voir-devis'))
    expect(panneau().dataset).toMatchObject({ mode: 'view', devis: '13', pdf: '' })
    fireEvent.click(screen.getByText('modifier-devis'))
    expect(panneau().dataset).toMatchObject({ mode: 'edit', devis: '14' })
  })

  it('lead archivé : restauration sans question, liste prévenue puis fiche fermée', async () => {
    const onSaved = vi.fn()
    const onClose = vi.fn()
    renderLeadWorkspace({ lead: { ...LEAD_A, is_archived: true }, onSaved, onClose })
    fireEvent.click(screen.getByText('archiver'))
    await waitFor(() => expect(crmApi.restaurerLead).toHaveBeenCalledWith(1))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(onSaved).toHaveBeenCalledWith(undefined, 1)
    expect(screen.queryByRole('button', { name: 'Archiver' })).toBeNull()
  })

  it('« close » enregistre la saisie en cours avant de fermer', async () => {
    const onClose = vi.fn()
    renderLeadWorkspace({ lead: LEAD_A, onClose })
    fireEvent.click(screen.getByText('saisir-ville'))
    fireEvent.click(screen.getByText('fermer-rail'))
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalledWith(
      1, expect.objectContaining({ ville: 'Rabat' })))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })
})
