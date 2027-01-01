// L5F-229 — « Devis » porte UN nombre : les devis actifs (une version remplacée n'en est plus un).
import { describe, it, expect, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { renderLeadWorkspace } from '../../../test/leadWorkspaceHarness'
import { LEAD_A, installerHooksLeadWorkspace } from '../../../test/leadWorkspaceMocks'
import crmApi from '../../../api/crmApi'

vi.mock('../../../pages/crm/leads/LeadDevisPanel', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/SigneDialog', () => ({ default: () => null }))
vi.mock('../../../api/crmApi', async () => (await import('../../../test/leadWorkspaceMocks')).crmApiLeadWorkspace())

installerHooksLeadWorkspace()

describe('L5F-229 — un seul compte de devis', () => {
  it('le chiffre du dossier et le groupe « Devis et conception » disent le même nombre', async () => {
    const lead = {
      ...LEAD_A,
      devis: [
        { id: 1, reference: 'DEV-1', statut: 'envoye' },
        { id: 2, reference: 'DEV-2', statut: 'brouillon' },
        { id: 3, reference: 'DEV-3', statut: 'brouillon', is_active: false },
      ],
    }
    crmApi.getLead.mockResolvedValue({ data: lead })
    renderLeadWorkspace({ lead }, 42, { permissions: ['crm_modifier'] })
    const chiffre = await screen.findByTestId('chiffre-devis')
    expect(chiffre.textContent).toMatch(/^Devis2 dont 1 /)
    expect(document.querySelector('.lead-devis-badge').textContent).toBe('2 devis')
  })
})
