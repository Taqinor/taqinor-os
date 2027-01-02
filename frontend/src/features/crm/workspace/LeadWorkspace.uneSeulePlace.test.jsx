// Nouveau fichier car : « un seul champ » par donnée et « une seule place » par bloc (responsable, relance, prochaine
// action, historique, compte de devis) se jugent sur la fiche entière, panneau de devis simulé.
import { describe, it, expect, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderLeadWorkspace } from '../../../test/leadWorkspaceHarness'
import { LEAD_A, installerHooksLeadWorkspace } from '../../../test/leadWorkspaceMocks'
import crmApi from '../../../api/crmApi'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import api from '../../../api/axios'
import { QUOTE_SENT_STAGE } from '../stages'

vi.mock('../../../pages/crm/leads/LeadDevisPanel', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/SigneDialog', () => ({ default: () => null }))
vi.mock('../../../api/crmApi', async () => (await import('../../../test/leadWorkspaceMocks')).crmApiLeadWorkspace())

installerHooksLeadWorkspace()

// L'étape part de l'exemple de contrat ; seuls les champs lus par ces cas sont posés.
const ETAPE = {
  ...exempleContrat('crm', 'relance_etape_v2').results[0],
  id: 5, lead_id: 1, canal: 'appel', statut: 'a_faire', libelle: 'Rappel',
  due_date: '2026-12-28', due_at: '2026-12-28T17:30:00Z',
}
const ISO = /\d{4}-\d{2}-\d{2}/
const HISTORIQUE = [{
  id: 9, kind: 'modification', field_label: 'Relance le', old_value: '', new_value: '2026-12-28',
  created_at: '2026-12-01T10:00:00Z',
}]

function ouvrir(etapes) {
  crmApi.getRelanceEtapesLead.mockResolvedValue({ data: { results: etapes } })
  api.get.mockImplementation((url) => Promise.resolve({ data: url.includes('/historique/') ? HISTORIQUE : [] }))
  const lead = { ...LEAD_A, relance_date: '2026-12-28' }
  crmApi.getLead.mockResolvedValue({ data: lead })
  renderLeadWorkspace({ lead }, 42, { permissions: ['crm_modifier'] })
}
const toutOuvrir = async () => fireEvent.click(await screen.findByRole('button', { name: /Tout ouvrir/ }))
const champsRelance = () => document.querySelectorAll('#lf-relance-date, [data-geste="reporter"]').length

describe('L5F-216 — un seul responsable, un seul champ de relance', () => {
  it('étape ouverte : « Reporter » est le seul champ de relance', async () => {
    ouvrir([ETAPE])
    await toutOuvrir()
    await waitFor(() => expect(document.querySelector('[data-geste="reporter"]')).not.toBeNull())
    await waitFor(() => expect(champsRelance()).toBe(1))
    expect(document.querySelectorAll('#lf-owner')).toHaveLength(1)
  })

  it('aucune étape : le champ « Relance le » reste le seul', async () => {
    ouvrir([])
    await toutOuvrir()
    await waitFor(() => expect(champsRelance()).toBe(1))
    expect(document.getElementById('lf-relance-date')).not.toBeNull()
  })

  it('aucune date au format 2026-12-28 dans la page, détail du fil compris', async () => {
    ouvrir([ETAPE])
    await toutOuvrir()
    fireEvent.click(await screen.findByRole('button', { name: /Tout le détail/ }))
    await waitFor(() => expect(document.body.textContent).toMatch(/Relance le.*lundi 28 décembre/))
    expect(document.body.textContent).not.toMatch(ISO)
  })

  it('la touche « d » mène au responsable du bandeau', () => {
    ouvrir([])
    fireEvent.keyDown(document, { key: 'd' })
    expect(document.activeElement.closest('#lf-owner, .lw-bandeau')).not.toBeNull()
  })
})

describe('L5F-216 — les gestes visent la fiche ouverte', () => {
  it('étape ouverte : « Relance non planifiée » mène à l’étape du panneau', async () => {
    crmApi.getRelanceEtapesLead.mockResolvedValue({ data: { results: [ETAPE] } })
    const lead = { ...LEAD_A, stage: QUOTE_SENT_STAGE, relance_date: null }
    crmApi.getLead.mockResolvedValue({ data: lead })
    renderLeadWorkspace({ lead }, 42, { permissions: ['crm_modifier'] })
    await waitFor(() => expect(document.querySelector('[data-geste="reporter"]')).not.toBeNull())
    fireEvent.click(await screen.findByRole('button', { name: 'Compléter : Relance non planifiée' }))
    await waitFor(() => expect(document.activeElement.closest('.lw-action')).not.toBeNull())
  })

  it('« d » ne prend pas le responsable d’une carte placée avant la fiche', () => {
    // Le picker est simulé par le harnais : on pose son bouton dans la fiche, et un leurre avant elle.
    ouvrir([])
    const leurre = document.createElement('button')
    leurre.className = 'ap-trigger'
    const vrai = leurre.cloneNode()
    document.querySelector('[role="dialog"]').prepend(leurre)
    document.getElementById('lf-owner').appendChild(vrai)
    fireEvent.keyDown(document, { key: 'd' })
    const actif = document.activeElement
    leurre.remove()
    vrai.remove()
    expect(actif).toBe(vrai)
  })
})

// La même étape, dite en retard : le panneau porte alors ses gestes.
const ETAPE_EN_RETARD = { ...ETAPE, cadence: 'contact', overdue: true }

function ouvrirAvecRetard() {
  crmApi.getRelanceEtapesLead.mockResolvedValue({ data: { results: [ETAPE_EN_RETARD] } })
  const lead = {
    ...LEAD_A,
    next_activity: { summary: 'Relance commerciale', due_date: '2027-01-04', state: 'planned' },
  }
  crmApi.getLead.mockResolvedValue({ data: lead })
  renderLeadWorkspace({ lead }, 42, { permissions: ['crm_modifier'] })
}

describe('« Prochaine action » et l’historique n’ont qu’une place chacun', () => {
  it('le reste de la fiche ne répète ni la prochaine action ni l’historique', async () => {
    ouvrirAvecRetard()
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

  it('la touche du panneau n’est pas relistée dans « Origine et suivi » (N° 9)', async () => {
    const suivante = { ...ETAPE, id: 6, cadence: 'contact', libelle: 'Relance suivante', due_at: '2027-01-08T10:00:00Z' }
    crmApi.getRelanceEtapesLead.mockResolvedValue({ data: { results: [ETAPE_EN_RETARD, suivante] } })
    crmApi.getLead.mockResolvedValue({ data: LEAD_A })
    renderLeadWorkspace({ lead: LEAD_A }, 42, { permissions: ['crm_modifier'] })
    await toutOuvrir()
    const frise = await within(document.querySelector('.lw-center')).findByTestId('cadence-frise')
    await waitFor(() => expect(within(frise).getAllByTestId('cadence-frise-etape')).toHaveLength(1))
    expect(frise.textContent).toContain('Relance suivante')
    expect(frise.textContent).not.toContain('Rappel')
  })

  it('le journal du plan de relance se lit dans le fil, à la demande', async () => {
    ouvrirAvecRetard()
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

// L5F-229 — « Devis » porte UN nombre : les devis actifs (une version remplacée n'en est plus un).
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
