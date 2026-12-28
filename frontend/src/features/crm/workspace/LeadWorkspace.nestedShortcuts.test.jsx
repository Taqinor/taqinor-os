import { describe, it, expect, vi } from 'vitest'
import { renderLeadWorkspace } from '../../../test/leadWorkspaceHarness'
import { installerHooksLeadWorkspace } from '../../../test/leadWorkspaceMocks'
import { screen, fireEvent, waitFor } from '@testing-library/react'
import { createPortal } from 'react-dom'
import crmApi from '../../../api/crmApi'
import { toastWithUndo } from '../../../lib/toast'

/* INCIDENT 02/10/2026 — lead réel archivé sans le vouloir.
   Meryem modifiait le devis du lead dans le panneau devis ouvert DEPUIS la
   fiche (LeadDevisPanel, une Sheet posée par-dessus la fiche). La fiche
   restait montée, son écouteur clavier `window` aussi : une touche « a »
   tapée dans le panneau devis hors d'un champ texte (après un clic sur un
   bouton, une case, un sélecteur…) archivait le lead sans confirmation et
   refermait tout. Les touches 1-4 (étape) avaient le même défaut.
   Garde : une touche tapée dans une boîte de dialogue posée PAR-DESSUS la
   fiche n'atteint jamais les raccourcis de la fiche ; et l'archivage n'a
   plus de raccourci à une touche. */
// Le panneau devis réel est une Sheet Radix rendue en PORTAIL sur <body>, hors
// de la boîte de dialogue de la fiche — on reproduit exactement cette forme.
vi.mock('../../../pages/crm/leads/LeadDevisPanel', () => ({
  default: () => createPortal(
    <div role="dialog" data-state="open" data-testid="devis-panel">
      <button type="button" data-testid="devis-btn">Option 2</button>
    </div>,
    document.body,
  ),
}))
vi.mock('../../../pages/crm/leads/SigneDialog', () => ({ default: () => null }))

vi.mock('../../../api/crmApi', async () => (await import('../../../test/leadWorkspaceMocks')).crmApiLeadWorkspace())
vi.mock('../../../lib/toast', async (importOriginal) => ({
  ...(await importOriginal()),
  toastWithUndo: vi.fn(),
}))

const LEAD = { id: 1569, nom: 'karim essai', stage: 'FOLLOW_UP', is_archived: false }

installerHooksLeadWorkspace()

// ADRG20 — « Archiver » exige `crm_modifier` : Meryem (Commercial du registre) le porte.
function renderLead({ initialDevis = null, lead = LEAD, ...props } = {}) {
  return renderLeadWorkspace({ lead, initialDevis, ...props }, 4, { permissions: ['crm_modifier'] })
}
const renderWithDevisPanel = () => renderLead({ initialDevis: 'edit' })

const archiverParLeMenu = async () => {
  fireEvent.keyDown(screen.getByRole('button', { name: /Plus d'actions/ }), { key: 'Enter' })
  fireEvent.click(await screen.findByRole('menuitem', { name: /Archiver/ }))
}

const flush = () => new Promise((r) => setTimeout(r, 0))

describe('Incident 02/10 — touches tapées dans le panneau devis ouvert depuis la fiche lead', () => {
  it('« a » dans le panneau devis n’archive JAMAIS le lead', async () => {
    const { findByTestId } = renderWithDevisPanel()
    const btn = await findByTestId('devis-btn')
    btn.focus()
    fireEvent.keyDown(btn, { key: 'a' })
    await flush()
    expect(crmApi.archiverLead).not.toHaveBeenCalled()
  })

  it('« j » dans le panneau devis ne fait JAMAIS changer la fiche de lead dessous', async () => {
    const onNavigateLead = vi.fn()
    const queue = [LEAD, { id: 1570, nom: 'suivant', stage: 'NEW' }]
    renderLead({ initialDevis: 'edit', leadsQueue: queue, onNavigateLead })
    const btn = await screen.findByTestId('devis-btn')
    btn.focus()
    fireEvent.keyDown(btn, { key: 'j' })
    await flush()
    expect(onNavigateLead).not.toHaveBeenCalled()
  })

  it('« 3 » dans le panneau devis ne change JAMAIS l’étape du lead', async () => {
    const { findByTestId } = renderWithDevisPanel()
    const btn = await findByTestId('devis-btn')
    btn.focus()
    fireEvent.keyDown(btn, { key: '3' })
    await flush()
    expect(crmApi.updateLead).not.toHaveBeenCalled()
  })
})

describe('Incident 02/10 — la fiche seule garde ses raccourcis, l’archivage est toujours demandé', () => {
  it('sans panneau par-dessus, « n » agit toujours (la garde ne coupe pas tout) et « 2 » ne change pas l’étape', async () => {
    renderLead({ lead: { ...LEAD, stage: 'NEW' } })
    const noter = vi.fn()
    window.addEventListener('lw:open-note-composer', noter)
    fireEvent.keyDown(document, { key: '2' })
    fireEvent.keyDown(document, { key: 'n' })
    await new Promise((r) => setTimeout(r, 0))
    window.removeEventListener('lw:open-note-composer', noter)
    expect(noter).toHaveBeenCalledTimes(1)
    expect(crmApi.updateLead).not.toHaveBeenCalled()
  })

  it('« a » sur la fiche seule n’archive plus le lead', async () => {
    renderLead()
    fireEvent.keyDown(document, { key: 'a' })
    await flush()
    expect(crmApi.archiverLead).not.toHaveBeenCalled()
  })

  it('archiver depuis le menu pose la question en NOMMANT le lead ; « Annuler » ne touche à rien', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false)
    renderLead()
    await archiverParLeMenu()
    await waitFor(() => expect(confirmSpy).toHaveBeenCalled())
    expect(confirmSpy.mock.calls[0][0]).toMatch(/pipeline/)
    await flush()
    expect(crmApi.archiverLead).not.toHaveBeenCalled()
    confirmSpy.mockRestore()
  })

  it('archivage confirmé → archive + toast « Annuler » qui restaure le lead', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderLead()
    await archiverParLeMenu()
    await waitFor(() => expect(crmApi.archiverLead).toHaveBeenCalledWith(1569))
    await waitFor(() => expect(toastWithUndo).toHaveBeenCalledTimes(1))
    const opts = toastWithUndo.mock.calls[0][0]
    expect(opts.message).toContain('karim essai')
    expect(opts.duration).toBeGreaterThanOrEqual(10000)
    opts.onUndo()
    await waitFor(() => expect(crmApi.restaurerLead).toHaveBeenCalledWith(1569))
    confirmSpy.mockRestore()
  })
})
