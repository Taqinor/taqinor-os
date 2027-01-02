import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderLeadWorkspace } from '../../../test/leadWorkspaceHarness'
import { LEAD_A, installerHooksLeadWorkspace, ouvrirGroupe } from '../../../test/leadWorkspaceMocks'
import { render, screen, act, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import crmApi from '../../../api/crmApi'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import crmReducer from '../store/crmSlice'
import { readRecentEntities } from '../../../providers/commandActions'
import LeadWorkspace from './LeadWorkspace'
import { creerFicheExemple, retirerFicheExemple } from '../../onboarding/priseEnMain/priseEnMainApi'

/* LW26 — actions contextuelles ⌘K (taqinor:lead-workspace-actions) + Récents.
   Mêmes neutralisations que LeadWorkspaceCreate.test.jsx, sauf LeadDevisPanel
   (exposé pour vérifier le mode passé par « Devis automatique »). */
vi.mock('../../../pages/crm/leads/LeadDevisPanel', () => ({
  default: (props) => <div data-testid="devis-panel" data-mode={props.mode} data-kwc={props.targetKwc ?? ''} />,
}))
vi.mock('../../../pages/crm/leads/SigneDialog', () => ({ default: () => null }))

// `getLeadPhotoToit` : le tracé du toit (section Site) le lit après le montage.
vi.mock('../../../api/crmApi', async () => (await import('../../../test/leadWorkspaceMocks')).crmApiLeadWorkspace({
  getLeadPhotoToit: vi.fn(() => Promise.resolve({ data: { visite_id: null, url: null, texture_calage: null } })),
}))

vi.mock('../../onboarding/priseEnMain/priseEnMainApi', () => ({
  lireFicheExemple: vi.fn(),
  creerFicheExemple: vi.fn(() => Promise.resolve({ fiche: { lead: 12, avis: null } })),
  retirerFicheExemple: vi.fn(() => Promise.resolve({})),
}))

installerHooksLeadWorkspace()

function renderEdit(lead = LEAD_A) {
  return renderLeadWorkspace({ lead })
}

describe('LW26 — actions contextuelles ⌘K + Récents', () => {
  it('poste taqinor:lead-workspace-actions au montage avec les actions attendues, le retire au démontage', () => {
    const onEvt = vi.fn()
    window.addEventListener('taqinor:lead-workspace-actions', onEvt)
    const { unmount } = renderEdit()
    expect(onEvt).toHaveBeenCalled()
    const actions = onEvt.mock.calls[onEvt.mock.calls.length - 1][0].detail.actions
    const ids = actions.map((a) => a.id)
    expect(ids).toEqual(expect.arrayContaining([
      'lw-wa-devis', 'lw-devis-auto', 'lw-archive', 'lw-convert', 'lw-note', 'lw-goto-toiture',
    ]))
    unmount()
    const lastCall = onEvt.mock.calls[onEvt.mock.calls.length - 1][0]
    expect(lastCall.detail.actions).toEqual([])
    window.removeEventListener('taqinor:lead-workspace-actions', onEvt)
  })

  // L5F-211 — fige les repères « Aller à … » (ordre, identifiants, libellés).
  it('les actions « Aller à … » gardent leurs repères et leurs libellés', () => {
    let captured = null
    const onEvt = (e) => { captured = e.detail.actions }
    window.addEventListener('taqinor:lead-workspace-actions', onEvt)
    renderEdit()
    window.removeEventListener('taqinor:lead-workspace-actions', onEvt)
    const reperes = captured.filter((a) => a.id.startsWith('lw-goto-')).map((a) => [a.id, a.label])
    expect(reperes).toEqual([
      ['lw-goto-contact', 'Aller à : Contact'],
      ['lw-goto-pipeline', 'Aller à : Suivi commercial'],
      ['lw-goto-energie', 'Aller à : Profil énergétique'],
      ['lw-goto-toiture', 'Aller à : Toiture & site'],
      ['lw-goto-visite', 'Aller à : Visite technique'],
      ['lw-goto-divers', 'Aller à : Compléments'],
    ])
  })

  it('pousse le lead dans les Récents à l’ouverture, AVEC le vrai nom (jamais vide)', () => {
    renderEdit()
    const recent = readRecentEntities()
    // LW44 — avant le fix, le libellé était TOUJOURS vide à la 1re ouverture
    // (`nomTitreRef` pas encore resynchronisé quand ce push lisait sa valeur).
    expect(recent[0]).toMatchObject({ type: 'lead', id: 1, label: 'Lead — Ali Ben' })
  })

  it('navigation vers un autre lead → les Récents portent le nom du NOUVEAU lead, jamais le précédent', () => {
    const store = configureStore({ reducer: { crm: crmReducer, auth: (s = { user: { id: 42 } }) => s } })
    const wrap = (lead) => (
      <Provider store={store}>
        <MemoryRouter>
          <LeadWorkspace lead={lead} onClose={vi.fn()} onSaved={vi.fn()} />
        </MemoryRouter>
      </Provider>
    )
    const { rerender } = render(wrap(LEAD_A))
    expect(readRecentEntities()[0]).toMatchObject({ id: 1, label: 'Lead — Ali Ben' })
    const LEAD_B = { id: 2, nom: 'Zohra', prenom: 'Idrissi', stage: 'NEW', is_archived: false }
    rerender(wrap(LEAD_B))
    // LW44 — avant le fix, ce push lisait encore le nom du lead PRÉCÉDENT
    // (A), le réducteur n'ayant pas encore rejoué LOAD_LEAD au moment où
    // l'ancien effet lisait sa ref.
    expect(readRecentEntities()[0]).toMatchObject({ type: 'lead', id: 2, label: 'Lead — Zohra Idrissi' })
  })

  it('l’action « Devis automatique » ouvre le panneau devis en mode auto', async () => {
    let captured = null
    const onEvt = (e) => { captured = e.detail.actions }
    window.addEventListener('taqinor:lead-workspace-actions', onEvt)
    renderEdit()
    window.removeEventListener('taqinor:lead-workspace-actions', onEvt)
    const devisAuto = captured.find((a) => a.id === 'lw-devis-auto')
    expect(devisAuto).toBeDefined()
    act(() => { devisAuto.run() })
    expect(await screen.findByTestId('devis-panel')).toHaveAttribute('data-mode', 'auto')
  })

  it('QJR599 — l’action « Nouveau devis (édition complète) » ouvre le panneau devis en mode edit', async () => {
    let captured = null
    const onEvt = (e) => { captured = e.detail.actions }
    window.addEventListener('taqinor:lead-workspace-actions', onEvt)
    renderEdit()
    window.removeEventListener('taqinor:lead-workspace-actions', onEvt)
    const edition = captured.find((a) => a.id === 'lw-devis-edition')
    expect(edition).toBeDefined()
    act(() => { edition.run() })
    expect(await screen.findByTestId('devis-panel')).toHaveAttribute('data-mode', 'edit')
  })

  it('l’action « Aller à : Toiture & site » fait défiler jusqu’à la section', () => {
    let captured = null
    const onEvt = (e) => { captured = e.detail.actions }
    window.addEventListener('taqinor:lead-workspace-actions', onEvt)
    renderEdit()
    window.removeEventListener('taqinor:lead-workspace-actions', onEvt)
    const goToToiture = captured.find((a) => a.id === 'lw-goto-toiture')
    expect(goToToiture).toBeDefined()
    const section = document.querySelector('[data-nav-id="toiture"]')
    expect(section).not.toBeNull()
    const scrollSpy = vi.fn()
    section.scrollIntoView = scrollSpy
    act(() => { goToToiture.run() })
    expect(scrollSpy).toHaveBeenCalled()
  })
})

/* D-ACAL-154 — la taille visée tapée dans l'onglet Devis est lue aussi par la
   palette de commandes (le rail est couvert dans LeadWorkspace.onAction.test). */
describe('D-ACAL-154 — la palette « Devis automatique » lit la taille tapée', () => {
  const FICHE = (id) => ({
    id, nom: 'Ali', prenom: 'Ben', stage: 'NEW', is_archived: false,
    devis_auto: { pret: true, manquants: [] },
  })
  let actions = null
  const ecoute = (e) => { actions = e.detail.actions }

  const monter = async (lead = LEAD_A) => {
    crmApi.getLead.mockImplementation((id) => Promise.resolve({ data: FICHE(id) }))
    window.addEventListener('taqinor:lead-workspace-actions', ecoute)
    renderLeadWorkspace({ lead })
    await ouvrirGroupe('devis')
    return screen.findByTestId('lw-devis-kwc')
  }
  const lancerPalette = () => act(() => { actions.find((a) => a.id === 'lw-devis-auto').run() })
  const nettoyer = () => { window.removeEventListener('taqinor:lead-workspace-actions', ecoute); sessionStorage.clear() }

  it('cible refusée (« 1.234,5 ») → la palette retient le devis et remontre le champ, même groupe replié', async () => {
    const user = userEvent.setup()
    const champ = await monter()
    fireEvent.change(champ, { target: { value: '3.5' } })
    fireEvent.blur(champ)
    fireEvent.change(champ, { target: { value: '1.234,5' } })
    fireEvent.blur(champ)
    await user.click(document.querySelector('button[data-groupe="devis"]')) // replié
    expect(document.getElementById('lw-devis-kwc')).not.toBeVisible()
    lancerPalette()
    expect(screen.queryByTestId('devis-panel')).toBeNull()
    expect(await screen.findByText(/Écrivez par exemple 1234,5/)).toBeInTheDocument()
    await waitFor(() => expect(document.getElementById('lw-devis-kwc')).toBeVisible())
    // La saisie corrigée libère le devis.
    fireEvent.change(document.getElementById('lw-devis-kwc'), { target: { value: '4' } })
    lancerPalette()
    expect(await screen.findByTestId('devis-panel')).toHaveAttribute('data-kwc', '4')
    nettoyer()
  })

  it('taille tapée → la palette ouvre le devis automatique avec cette taille', async () => {
    const champ = await monter()
    fireEvent.change(champ, { target: { value: '3.5' } })
    lancerPalette()
    expect(await screen.findByTestId('devis-panel')).toHaveAttribute('data-kwc', '3.5')
    nettoyer()
  })

  it('taille tapée puis effacée → aucune taille envoyée', async () => {
    const champ = await monter()
    fireEvent.change(champ, { target: { value: '3' } })
    fireEvent.change(champ, { target: { value: '' } })
    lancerPalette()
    expect(await screen.findByTestId('devis-panel')).toHaveAttribute('data-kwc', '')
    nettoyer()
  })

  it('groupe Devis jamais ouvert → aucune taille (comportement d’avant)', async () => {
    window.addEventListener('taqinor:lead-workspace-actions', ecoute)
    renderEdit()
    lancerPalette()
    expect(await screen.findByTestId('devis-panel')).toHaveAttribute('data-kwc', '')
    nettoyer()
  })

  it('taille tapée sur le lead A → jamais lue pour le lead B', async () => {
    const store = configureStore({ reducer: { crm: crmReducer, auth: (s = { user: { id: 42 } }) => s } })
    crmApi.getLead.mockImplementation((id) => Promise.resolve({ data: FICHE(id) }))
    window.addEventListener('taqinor:lead-workspace-actions', ecoute)
    const wrap = (lead) => (
      <Provider store={store}>
        <MemoryRouter>
          <LeadWorkspace lead={lead} onClose={vi.fn()} onSaved={vi.fn()} />
        </MemoryRouter>
      </Provider>
    )
    const { rerender } = render(wrap(LEAD_A))
    await ouvrirGroupe('devis')
    fireEvent.change(await screen.findByTestId('lw-devis-kwc'), { target: { value: '7' } })
    rerender(wrap({ id: 2, nom: 'Zohra', prenom: 'Idrissi', stage: 'NEW', is_archived: false }))
    lancerPalette()
    expect(await screen.findByTestId('devis-panel')).toHaveAttribute('data-kwc', '')
    nettoyer()
  })
})

describe('PEM21 (A-14) — la fiche d’exemple se retire depuis son bandeau', () => {
  const EXEMPLE = { ...LEAD_A, exemple: true }
  // La fiche se relit au serveur après le montage : il la sert avec son drapeau.
  beforeEach(() => { crmApi.getLead.mockResolvedValue({ data: EXEMPLE }) })
  afterEach(() => { crmApi.getLead.mockResolvedValue({ data: {} }) })

  it('ni « Archiver » ni « Convertir » dans ⌘K', () => {
    let actions = []
    const onEvt = (e) => { if (e.detail.actions.length) actions = e.detail.actions }
    window.addEventListener('taqinor:lead-workspace-actions', onEvt)
    renderEdit(EXEMPLE)
    window.removeEventListener('taqinor:lead-workspace-actions', onEvt)
    const ids = actions.map((a) => a.id)
    expect(ids).toContain('lw-devis-auto')
    expect(ids).not.toContain('lw-archive')
    expect(ids).not.toContain('lw-convert')
  })

  it('« Retirer ma fiche d’exemple » retire puis ferme la fiche, sans confirmation', async () => {
    const onClose = vi.fn()
    renderLeadWorkspace({ lead: EXEMPLE, onClose })
    await userEvent.click(screen.getByRole('button', { name: 'Retirer ma fiche d’exemple' }))
    expect(retirerFicheExemple).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(creerFicheExemple).not.toHaveBeenCalled()
  })

  it('« Reprendre une fiche neuve » retire puis en crée une', async () => {
    renderEdit(EXEMPLE)
    await userEvent.click(screen.getByRole('button', { name: 'Reprendre une fiche neuve' }))
    await waitFor(() => expect(creerFicheExemple).toHaveBeenCalledTimes(1))
    expect(retirerFicheExemple).toHaveBeenCalledTimes(1)
  })

  it('un refus du serveur est écrit dans le bandeau, la fiche reste ouverte', async () => {
    retirerFicheExemple.mockRejectedValueOnce({ response: { status: 409, data: { detail: 'Refus servi.' } } })
    const onClose = vi.fn()
    renderLeadWorkspace({ lead: EXEMPLE, onClose })
    await userEvent.click(screen.getByRole('button', { name: 'Retirer ma fiche d’exemple' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Refus servi.')
    expect(onClose).not.toHaveBeenCalled()
  })
})

describe('D-CHL5-61 — client qui ne veut plus être contacté : la palette', () => {
  it('« Envoyer les devis par WhatsApp » n’est plus proposé, le reste demeure', () => {
    let captured = null
    const onEvt = (e) => { captured = e.detail.actions }
    window.addEventListener('taqinor:lead-workspace-actions', onEvt)
    renderEdit({ ...LEAD_A, ne_plus_contacter: true })
    window.removeEventListener('taqinor:lead-workspace-actions', onEvt)
    const ids = captured.map((a) => a.id)
    expect(ids).not.toContain('lw-wa-devis')
    expect(ids).toEqual(expect.arrayContaining(['lw-devis-auto', 'lw-note']))
  })
})
