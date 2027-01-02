/* Nouveau fichier car : ConvertirClientDialog.jsx et PlanActiviteDialog.jsx
   n'avaient que des tests lisant leur source ; les suites LeadWorkspace*
   regardées remplacent ces deux fenêtres par du vide, IdentityRail.test.jsx et
   ContextRail.test.jsx s'arrêtent à `onAction('convert' | 'plan')`. */
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { LEAD_A, installerHooksLeadWorkspace } from '../../../test/leadWorkspaceMocks'
import crmApi from '../../../api/crmApi'

vi.mock('../../../api/crmApi', async () => (await import('../../../test/leadWorkspaceMocks'))
  .crmApiLeadWorkspace({
    searchClients: vi.fn(),
    convertirLeadEnClient: vi.fn(),
    getPlansActivite: vi.fn(),
    appliquerPlanActivite: vi.fn(),
  }))
vi.mock('../../../features/crm/workspace/IdentityRail', async () => (
  await import('../../../test/leadWorkspaceMocks')).identityRailMock([
  [['convert'], 'menu-convertir'],
  [['plan'], 'menu-plan'],
]))
vi.mock('./LeadDevisPanel', () => ({ default: () => null }))
vi.mock('./SigneDialog', () => ({ default: () => null }))

// Les neutralisations communes vident ces deux fenêtres : on les rétablit ici,
// puis on charge le reste APRÈS.
vi.doUnmock('../../../features/crm/workspace/ConvertirClientDialog')
vi.doUnmock('../../../features/crm/workspace/PlanActiviteDialog')
const { default: ConvertirClientDialog } = await import('../../../features/crm/workspace/ConvertirClientDialog')
const { default: PlanActiviteDialog } = await import('../../../features/crm/workspace/PlanActiviteDialog')
const { renderLeadWorkspace } = await import('../../../test/leadWorkspaceHarness')

installerHooksLeadWorkspace()

const LEAD = { id: 12, nom: 'Exemple', prenom: 'Fiche' }
const bouton = (name) => screen.getByRole('button', { name })
const repondre = (data) => () => Promise.resolve({ data })

describe('ConvertirClientDialog', () => {
  const monter = () => {
    crmApi.convertirLeadEnClient.mockImplementation((_id, { mode }) => Promise.resolve({
      data: { mode, client: { id: 8, nom: 'Société Démo' } },
    }))
    const onConverted = vi.fn()
    render(<ConvertirClientDialog lead={LEAD} onClose={vi.fn()} onConverted={onConverted} />)
    return onConverted
  }

  it('propose les trois choix', () => {
    monter()
    expect(screen.getAllByRole('radio').map((r) => r.value)).toEqual(['nouveau', 'lier', 'aucun'])
    for (const nom of ['Créer un nouveau client', 'Lier à un client existant', 'Aucun (qualifier sans client)']) {
      expect(screen.getByRole('radio', { name: nom })).toBeInTheDocument()
    }
  })

  it.each([
    ['Créer un nouveau client', 'nouveau'],
    ['Aucun (qualifier sans client)', 'aucun'],
  ])('« %s » envoie le seul mode', async (nom, mode) => {
    const onConverted = monter()
    fireEvent.click(screen.getByRole('radio', { name: nom }))
    fireEvent.click(bouton('Confirmer'))
    await screen.findByRole('status')
    expect(crmApi.convertirLeadEnClient.mock.calls).toEqual([[12, { mode }]])
    expect(onConverted).toHaveBeenCalledTimes(1)
  })

  it('« Lier » sans client choisi n\'envoie rien et le dit', () => {
    monter()
    fireEvent.click(screen.getByRole('radio', { name: 'Lier à un client existant' }))
    fireEvent.click(bouton('Confirmer'))
    expect(screen.getByRole('alert')).toHaveTextContent('Choisissez un client existant à lier.')
    expect(crmApi.convertirLeadEnClient).not.toHaveBeenCalled()
  })

  it('« Lier » ne propose que des clients, et envoie celui choisi', async () => {
    crmApi.searchClients.mockImplementation(repondre({
      results: [
        { source: 'lead', id: 3, nom: 'Piste Démo' },
        { source: 'client', id: 8, nom: 'Société Démo' },
        { source: 'fournisseur', id: 4, nom: 'Grossiste Démo' },
      ],
    }))
    monter()
    fireEvent.click(screen.getByRole('radio', { name: 'Lier à un client existant' }))
    fireEvent.click(screen.getByRole('combobox'))
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Démo' } })
    const choix = await screen.findByRole('option', { name: /Société Démo/ })
    expect(screen.getAllByRole('option')).toHaveLength(1)
    fireEvent.click(choix)
    fireEvent.click(bouton('Confirmer'))
    await screen.findByRole('status')
    expect(crmApi.convertirLeadEnClient.mock.calls).toEqual([[12, { mode: 'lier', client_id: 8 }]])
  })
})

describe('PlanActiviteDialog', () => {
  const PAGES = {
    1: { count: 3, results: [{ id: 1, nom: 'Ancien plan', actif: false, etapes: [] }] },
    2: { count: 3, results: [{ id: 2, nom: 'Nouveau contact', actif: true, etapes: [{ id: 9, delai_jours: 1 }] }] },
    3: { count: 3, results: [{ id: 3, nom: 'Après visite', etapes: [] }] },
  }

  it('lit toutes les pages, ne propose que les plans actifs, applique le choisi et dit combien', async () => {
    crmApi.getPlansActivite.mockImplementation(({ page }) => Promise.resolve({ data: PAGES[page] }))
    crmApi.appliquerPlanActivite.mockImplementation(repondre([{ id: 1 }, { id: 2 }]))
    const onApplied = vi.fn()
    const vue = render(<PlanActiviteDialog lead={LEAD} onClose={vi.fn()} onApplied={onApplied} />)
    const liste = await screen.findByRole('combobox', { name: 'Plan d\'activité' })
    expect(screen.getAllByRole('option').map((o) => o.textContent))
      .toEqual(['Nouveau contact (1 étape(s))', 'Après visite (0 étape(s))'])
    expect(crmApi.getPlansActivite).toHaveBeenCalledTimes(3)
    // Un gabarit, pas une date : aucun champ de date libre dans la fenêtre.
    expect(vue.baseElement.querySelector('input[type="date"], input[type="datetime-local"]')).toBeNull()
    fireEvent.change(liste, { target: { value: '3' } })
    fireEvent.click(bouton('Appliquer le plan'))
    expect(await screen.findByRole('status'))
      .toHaveTextContent('2 activité(s) planifiée(s) sur Exemple Fiche.')
    expect(crmApi.appliquerPlanActivite.mock.calls).toEqual([[12, 3]])
    expect(onApplied).toHaveBeenCalledTimes(1)
    expect(crmApi.updateLead).not.toHaveBeenCalled()
  })
})

describe('La fiche lead monte ces fenêtres', () => {
  it('« convertir » ouvre la fenêtre et la fiche est relue après conversion', async () => {
    crmApi.convertirLeadEnClient.mockImplementation(repondre({ mode: 'nouveau', client: { nom: 'Ali' } }))
    renderLeadWorkspace({ lead: LEAD_A })
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalled())
    expect(screen.queryByRole('radio', { name: 'Créer un nouveau client' })).toBeNull()
    fireEvent.click(screen.getByText('menu-convertir'))
    expect(screen.getByRole('radio', { name: 'Créer un nouveau client' })).toBeInTheDocument()
    const lectures = crmApi.getLead.mock.calls.length
    fireEvent.click(bouton('Confirmer'))
    await screen.findByText(/est maintenant lié au client/)
    await waitFor(() => expect(crmApi.getLead.mock.calls.length).toBeGreaterThan(lectures))
  })

  it('« plan » ouvre la fenêtre du plan d\'activité', async () => {
    crmApi.getPlansActivite.mockImplementation(repondre({ count: 0, results: [] }))
    renderLeadWorkspace({ lead: LEAD_A })
    expect(crmApi.getPlansActivite).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('menu-plan'))
    expect(await screen.findByText('Aucun plan d\'activité actif. Créez-en un dans Paramètres.'))
      .toBeInTheDocument()
  })
})
