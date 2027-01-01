// Nouveau fichier car : doublons et WhatsApp dans la fiche entière, sans simuler le bandeau ni le panneau qui les
// portent.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, within, fireEvent, cleanup } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import crmReducer from '../store/crmSlice'
import crmApi from '../../../api/crmApi'
import LeadWorkspace from './LeadWorkspace'

/* L5F-212 — fiche montée en entier (rail, sections, barre-pouce) : ce que
   chaque endroit affiche des doublons, et le numéro des deux boutons WhatsApp.
   Sans le harnais commun : il neutralise `useDuplicateCheck`, que cette suite
   doit laisser réel pour compter les appels au serveur. */
vi.mock('../useCanaux', () => ({ default: () => ({ labels: {} }) }))
vi.mock('../../../components/AssigneePicker', () => ({ default: () => null }))
vi.mock('../../../components/CustomFieldsInput', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/AppointmentBooker', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/PlanActiviteDialog', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/ConvertirClientDialog', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/LeadDevisPanel', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/SigneDialog', () => ({ default: () => null }))
vi.mock('../../../api/axios', () => ({ default: { get: vi.fn(() => Promise.resolve({ data: [] })) } }))
vi.mock('../../../api/crmApi', () => {
  const vide = () => vi.fn(() => Promise.resolve({ data: [] }))
  const objet = () => vi.fn(() => Promise.resolve({ data: {} }))
  return {
    default: {
      getAssignableUsers: vide(), getTags: vide(), getMotifsPerte: vide(),
      getLead: objet(), getLeadDuplicates: vide(), getLeadClientMatch: vide(),
      getLeadPointsContact: objet(), getLeadJalonsDevis: objet(),
      getRelanceEtapesLead: objet(), getLeadPhotoToit: objet(), updateLead: objet(),
      getMessageTemplates: vi.fn(() => Promise.resolve({ data: [{ id: 3, nom: 'Premier contact', corps: 'Bonjour', langue: 'fr' }] })),
      renderMessageTemplate: vi.fn(() => Promise.resolve({ data: { texte: 'Bonjour' } })),
      journaliserDiscussionOuverte: objet(),
      checkDuplicates: vi.fn(() => Promise.resolve({ data: [{ id: 99, nom: 'Doublon', prenom: 'Test' }] })),
    },
  }
})

const LEAD = { id: 1, nom: 'Ali', prenom: 'Ben', stage: 'NEW', is_archived: false, telephone: '0612345678', whatsapp: '' }
const matchMediaDOrigine = window.matchMedia
let ouvrir

beforeEach(() => {
  localStorage.setItem('taqinor.lw.collapsed', JSON.stringify({ contact: false }))
  window.matchMedia = (media) => ({
    media, matches: media === '(max-width: 767px)',
    addEventListener: () => {}, removeEventListener: () => {},
  })
  crmApi.getLead.mockImplementation(() => Promise.resolve({ data: LEAD }))
  ouvrir = vi.spyOn(window, 'open').mockImplementation(() => null)
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  window.matchMedia = matchMediaDOrigine
  localStorage.clear()
  ouvrir.mockRestore()
})

const monter = (lead = LEAD) => render(
  <Provider store={configureStore({ reducer: { crm: crmReducer, auth: (e = { user: { id: 42 }, role: 'admin' }) => e } })}>
    <MemoryRouter>
      <LeadWorkspace lead={lead} onClose={vi.fn()} onSaved={vi.fn()} />
    </MemoryRouter>
  </Provider>,
)

const attendreDoublons = async () => {
  await screen.findByText(/1 doublon probable/, {}, { timeout: 5000 })
  await screen.findByText(/Un lead avec ce numéro existe déjà/, {}, { timeout: 5000 })
}

describe('L5F-212 — doublons et WhatsApp de la fiche', () => {
  it('le rail et la section contact annoncent le doublon', async () => {
    monter()
    await attendreDoublons()
    expect(crmApi.checkDuplicates).toHaveBeenLastCalledWith({ telephone: '0612345678', exclude: 1 })
  })

  it('un seul appel à check-duplicates à l’ouverture de la fiche', async () => {
    monter()
    await attendreDoublons()
    await new Promise((fin) => setTimeout(fin, 600)) // au-delà du délai de saisie (400 ms)
    expect(crmApi.checkDuplicates).toHaveBeenCalledTimes(1)
  })

  it('E-5 — sous huit chiffres, la fiche ne cherche aucun doublon sur le numéro', async () => {
    const court = { ...LEAD, telephone: '0612' }
    crmApi.getLead.mockImplementation(() => Promise.resolve({ data: court }))
    monter(court)
    await new Promise((fin) => setTimeout(fin, 900)) // au-delà du délai de saisie (400 ms)
    expect(crmApi.checkDuplicates).not.toHaveBeenCalled()
  })

  // L5F-069 — chaque bouton ouvre le message préparé : le modèle, puis « Ouvrir WhatsApp ».
  const ouvrirParLeMessagePrepare = async () => {
    const dialogue = await screen.findByRole('dialog', { name: 'Message préparé, relu avant l’ouverture' })
    fireEvent.click(await within(dialogue).findByRole('button', { name: 'Premier contact' }))
    await within(dialogue).findByRole('textbox', { name: 'Message' })
    fireEvent.click(within(dialogue).getByRole('button', { name: 'Ouvrir WhatsApp' }))
  }

  it('les deux boutons WhatsApp ouvrent le même numéro', async () => {
    // Un seul bouton à la fois : le panneau d'action à l'ordinateur, la barre du pouce au téléphone.
    const telephone = window.matchMedia
    window.matchMedia = (media) => ({ ...telephone(media), matches: false })
    const ordinateur = monter()
    await attendreDoublons()
    fireEvent.click(await within(screen.getByTestId('lw-identity-rail')).findByRole('button', { name: 'WhatsApp' }))
    await ouvrirParLeMessagePrepare()
    ordinateur.unmount()
    window.matchMedia = telephone
    monter()
    await attendreDoublons()
    const barre = screen.getByRole('toolbar', { name: 'Actions rapides', hidden: true })
    fireEvent.click(within(barre).getByRole('button', { name: /WhatsApp/, hidden: true }))
    await ouvrirParLeMessagePrepare()
    expect(ouvrir).toHaveBeenCalledTimes(2)
    expect(ouvrir.mock.calls[0][0]).toContain('212612345678')
    expect(ouvrir.mock.calls[1][0]).toBe(ouvrir.mock.calls[0][0])
  })
})
