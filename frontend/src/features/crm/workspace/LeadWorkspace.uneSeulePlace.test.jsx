import { describe, it, expect, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderLeadWorkspace } from '../../../test/leadWorkspaceHarness'
import { LEAD_A, installerHooksLeadWorkspace } from '../../../test/leadWorkspaceMocks'
import crmApi from '../../../api/crmApi'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../pages/crm/leads/LeadDevisPanel', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/SigneDialog', () => ({ default: () => null }))
vi.mock('../../../api/crmApi', async () => (await import('../../../test/leadWorkspaceMocks')).crmApiLeadWorkspace())

installerHooksLeadWorkspace()

// L'étape part de l'exemple de contrat ; seuls les champs lus par ces cas sont posés.
const ETAPE = {
  ...exempleContrat('crm', 'relance_etape_v2').results[0],
  id: 5, lead_id: 1, cadence: 'contact', canal: 'appel', statut: 'a_faire', libelle: 'Rappel',
  due_date: '2026-12-28', due_at: '2026-12-28T17:30:00Z', overdue: true,
}

function ouvrir() {
  crmApi.getRelanceEtapesLead.mockResolvedValue({ data: { results: [ETAPE] } })
  const lead = {
    ...LEAD_A,
    next_activity: { summary: 'Relance commerciale', due_date: '2027-01-04', state: 'planned' },
  }
  crmApi.getLead.mockResolvedValue({ data: lead })
  renderLeadWorkspace({ lead }, 42, { permissions: ['crm_modifier'] })
}
const toutOuvrir = async () => fireEvent.click(await screen.findByRole('button', { name: /Tout ouvrir/ }))

describe('« Prochaine action » et l’historique n’ont qu’une place chacun', () => {
  it('le reste de la fiche ne répète ni la prochaine action ni l’historique', async () => {
    ouvrir()
    await toutOuvrir()
    await waitFor(() => expect(document.querySelector('[data-geste="reporter"]')).not.toBeNull())
    const reste = document.querySelector('.lw-center')
    const frise = await within(reste).findByTestId('cadence-frise')

    expect(within(reste).queryByText('Prochaine activité')).toBeNull()
    expect(within(reste).queryByText(/Historique en un coup d’œil/)).toBeNull()
    expect(within(reste).queryByTestId('journal-relance')).toBeNull()
    expect(within(reste).queryByText(/Journal du plan de relance/)).toBeNull()
    // Le plan reste lisible ; les gestes de la touche sont au panneau seul.
    expect(within(frise).queryByRole('button', { name: /^(Appeler|WhatsApp|Fait|Reporter|Sauter)/ })).toBeNull()
  })

  it('le journal du plan de relance se lit dans le fil, à la demande', async () => {
    ouvrir()
    const fil = await waitFor(() => {
      const el = document.querySelector('.lw-context-timeline')
      expect(el).not.toBeNull()
      return el
    })
    const bouton = within(fil).getByRole('button', { name: 'Journal du plan de relance' })
    expect(bouton).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(bouton)
    expect(bouton).toHaveAttribute('aria-expanded', 'true')
    await waitFor(() => expect(fil.textContent).toMatch(/Journal du plan de relance indisponible|Ce qui s’est passé/))
  })
})
