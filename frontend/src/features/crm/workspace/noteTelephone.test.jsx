// Nouveau fichier car : la place de la zone de note au téléphone n'est couverte par aucune suite.
// jsdom ne calcule pas de mise en page : ce fichier prouve la STRUCTURE (la note est avant les
// sections qui grandissent pendant le chargement), pas les pixels.
import { describe, it, expect, vi } from 'vitest'
import { screen, fireEvent, waitFor } from '@testing-library/react'
import { renderLeadWorkspace } from '../../../test/leadWorkspaceHarness'
import { LEAD_A, installerHooksLeadWorkspace } from '../../../test/leadWorkspaceMocks'

vi.mock('../../../pages/crm/leads/LeadDevisPanel', () => ({ default: () => null }))
vi.mock('../../../api/crmApi', async () => (await import('../../../test/leadWorkspaceMocks')).crmApiLeadWorkspace())

installerHooksLeadWorkspace()

// Seule la requête du téléphone répond oui : la tablette (768-1023) doit rester fausse.
const auTelephone = () => {
  window.matchMedia = (q) => ({
    matches: q === '(max-width: 767px)', media: q,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
  })
}

const DROITS = { permissions: ['crm_voir', 'crm_modifier'], role: 'admin' }

async function ouvrir() {
  renderLeadWorkspace({ lead: LEAD_A }, 42, DROITS)
  const note = await screen.findByPlaceholderText(/Écrire une note/, {}, { timeout: 4000 })
  const pipeline = document.querySelector('[data-nav-id="pipeline"]')
  return { note, pipeline }
}

const avant = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

describe('Zone de note de la fiche', () => {
  it('au téléphone, elle est avant les sections : leur croissance ne la déplace pas', async () => {
    auTelephone()
    const { note, pipeline } = await ouvrir()
    expect(avant(note, pipeline)).toBe(true)
    expect(note.closest('[data-testid="lw-identity-rail"]')).not.toBeNull()
    // « Ajouter un point de contact » reste avec l'historique.
    expect(screen.getByRole('button', { name: /Ajouter un point de contact/ }).closest('.lw-context-timeline')).not.toBeNull()
  })

  it('au téléphone, la saisie tient et le geste « Note » y met le curseur', async () => {
    auTelephone()
    const { note } = await ouvrir()
    fireEvent.change(note, { target: { value: 'Rappeler demain' } })
    window.dispatchEvent(new CustomEvent('lw:open-note-composer', { detail: { leadId: LEAD_A.id } }))
    await waitFor(() => expect(document.activeElement).toBe(note))
    expect(note.value).toBe('Rappeler demain')
  })

  it('sur ordinateur, elle reste dans l’historique, après les sections', async () => {
    const { note, pipeline } = await ouvrir()
    expect(avant(pipeline, note)).toBe(true)
    expect(note.closest('.lw-context-timeline')).not.toBeNull()
  })
})
