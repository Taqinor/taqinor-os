// Nouveau fichier car : monte la fiche entière à l'ordinateur et au téléphone : tout bouton WhatsApp doit journaliser
// une seule ligne.
/* L5F-069 / L5F-235 — TOUT bouton « WhatsApp » de la fiche ouvre le message préparé : une ligne « Discussion ouverte »
   par ouverture, jamais deux, jamais zéro. Fichier à part : il monte la fiche entière (rail, panneau, barre du pouce). */
import {
  installerHooksLeadWorkspace, crmApiLeadWorkspace, mockMatchMedia, LEAD_A,
} from '../../../test/leadWorkspaceMocks'
import {
  describe, it, expect, vi, beforeEach,
} from 'vitest'
import { screen, waitFor, fireEvent, within } from '@testing-library/react'
import crmApi from '../../../api/crmApi'
import { renderLeadWorkspace } from '../../../test/leadWorkspaceHarness'

vi.mock('../../../pages/crm/leads/LeadDevisPanel', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/SigneDialog', () => ({ default: () => null }))
vi.mock('../../../api/crmApi', () => crmApiLeadWorkspace({
  getMessageTemplates: vi.fn(),
  renderMessageTemplate: vi.fn(),
  journaliserDiscussionOuverte: vi.fn(() => Promise.resolve({ data: {} })),
}))

installerHooksLeadWorkspace()

const LEAD = { ...LEAD_A, prenom: 'Yasmine', nom: 'El Exemple', telephone: '0612345678' }
const MODELES = [{ id: 3, nom: 'Premier contact', corps: 'Bonjour', langue: 'fr', archived: false }]
let ouvrir
beforeEach(() => {
  ouvrir = vi.fn()
  vi.spyOn(window, 'open').mockImplementation(ouvrir)
  crmApi.getMessageTemplates.mockResolvedValue({ data: { results: MODELES } })
  crmApi.renderMessageTemplate.mockResolvedValue({ data: { texte: 'Bonjour Yasmine' } })
})

const ficheOuverte = async (lead, telephone) => {
  mockMatchMedia(telephone)
  crmApi.getLead.mockResolvedValue({ data: lead })
  renderLeadWorkspace({ lead })
  await waitFor(() => expect(document.querySelector('.lw-action [role="status"]')).toBeNull())
  await waitFor(() => expect(document.querySelector('.lw-action')).not.toBeNull())
}
const boutonWhatsApp = (telephone) => (telephone
  ? within(screen.getByRole('toolbar', { name: 'Actions rapides' })).queryByRole('button', { name: /WhatsApp/ })
  : within(document.querySelector('.lw-action')).queryByRole('button', { name: /^WhatsApp/ }))

describe.each([['ordinateur', false], ['téléphone', true]])('WhatsApp au journal — %s', (_nom, telephone) => {
  it('le bouton ouvre le message préparé, puis UNE seule ligne « Discussion ouverte »', async () => {
    await ficheOuverte(LEAD, telephone)
    fireEvent.click(boutonWhatsApp(telephone))
    fireEvent.click(await screen.findByRole('button', { name: 'Premier contact' }))
    expect(ouvrir).not.toHaveBeenCalled()
    await screen.findByRole('textbox', { name: 'Message' })
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir WhatsApp' }))
    expect(ouvrir.mock.calls.map(([u]) => u)).toEqual(['https://wa.me/212612345678?text=Bonjour%20Yasmine'])
    await waitFor(() => expect(crmApi.journaliserDiscussionOuverte).toHaveBeenCalledWith(1, 3))
    expect(crmApi.journaliserDiscussionOuverte).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['perdu', { perdu: true, motif_perte: 'Prix' }],
    ['archivé', { is_archived: true }],
    ['« ne plus contacter »', { ne_plus_contacter: true }],
  ])('lead %s : aucun bouton WhatsApp ni « Message préparé »', async (_etat, drapeaux) => {
    await ficheOuverte({ ...LEAD, ...drapeaux }, telephone)
    expect(boutonWhatsApp(telephone)).toBeNull()
    expect(screen.queryByRole('button', { name: /^Message préparé/ })).toBeNull()
  })
})
