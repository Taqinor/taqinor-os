import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, cleanup, screen, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import crmReducer from '../../../features/crm/store/crmSlice'
import { PIPELINE_STAGES } from '../../../features/crm/stages'

// ADRG152 — `/crm/leads` ne laisse aux vues que les gestes que la route accepte :
// « Responsable » = `crm_reassign` ; champs, étape, « Perdu », glisser = `crm_modifier`.
const dnd = vi.hoisted(() => ({ onDragEnd: null }))
// Le vrai DndContext, dont on garde le gestionnaire de dépôt pour le rejouer à la main.
vi.mock('@dnd-kit/core', async (original) => {
  const reel = await original()
  const DndContext = (props) => { dnd.onDragEnd = props.onDragEnd; return <reel.DndContext {...props} /> }
  return { ...reel, DndContext }
})
vi.mock('../../../api/crmApi', () => {
  const vide = () => Promise.resolve({ data: [] })
  const defaut = {
    getLeads: vi.fn(() => Promise.resolve({ data: { results: [], next: null } })),
    updateLead: vi.fn(() => Promise.resolve({ data: {} })),
  }
  return { default: new Proxy(defaut, { get: (t, k) => (k in t ? t[k] : (t[k] = vi.fn(vide))) }) }
})

import crmApi from '../../../api/crmApi'
import LeadsPage from './LeadsPage'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

// La vue liste est `lazy` : elle se transforme ici, pas sous le délai d'un `findBy` (1 s) du premier test qui l'ouvre.
await import('./views/ListView')

const [PREMIERE, DEUXIEME] = PIPELINE_STAGES
// Lignes tirées de l'exemple de contrat committé (crm/lead_list), champs utiles au test surchargés.
const LISTE = exempleContrat('crm', 'lead_list')
const LEADS = [
  { ...LISTE.results[0], id: 1, nom: 'Alpha', stage: PREMIERE, owner: null, devis: [], stage_since_days: 1 },
  { ...LISTE.results[0], id: 2, nom: 'Bravo', stage: PREMIERE, owner: null, devis: [], stage_since_days: 1 },
]
// Codes des stores `init_roles` (permissions_registre.py) — seuls les codes CRM comptent ici.
const COMMERCIAL = ['crm_voir', 'crm_creer', 'crm_modifier', 'crm_export']
const VIEWER = ['crm_voir']
const DIRECTEUR = [...COMMERCIAL, 'crm_reassign']

function monter(permissions, vue) {
  sessionStorage.setItem('taqinor.leads.view', vue)
  const auth = { role: 'responsable', permissions, user: { id: 5, username: 'moi', is_staff: false } }
  const store = configureStore({
    reducer: { crm: crmReducer, auth: (s = auth) => s },
    middleware: (gdm) => gdm({ serializableCheck: false, immutableCheck: false }),
  })
  return render(
    <Provider store={store}>
      <MemoryRouter><LeadsPage /></MemoryRouter>
    </Provider>,
  )
}

// Le geste « Marquer perdu » d'une carte kanban vit dans son menu « Actions du lead … ».
async function menuPerdu() {
  await userEvent.click((await screen.findAllByRole('button', { name: /^Actions du lead / }))[0])
  return screen.queryByRole('menuitem', { name: /Marquer perdu/ })
}

// Le premier montage à froid de la page dépasse la seconde par défaut (~2,1 s mesurées sous charge).
const pickers = () => screen.findAllByTitle('Assigner un responsable', {}, { timeout: 10000 })

beforeEach(() => {
  // L5F-169 — « Actions » et « Priorité » sont des colonnes au choix : tout montré ici.
  localStorage.setItem('taqinor.leads.columns.v2.columnPrefs', JSON.stringify({
    order: [], pinned: {}, widths: {}, hidden: {},
  }))
  crmApi.getLeads.mockResolvedValue({ data: { ...LISTE, results: LEADS, next: null } })
})
afterEach(() => { cleanup(); vi.clearAllMocks(); sessionStorage.clear(); localStorage.clear() })

describe('LeadsPage — droits métier (ADRG152)', () => {
  it("Commercial : Responsable inerte, « Marquer perdu » offert", async () => {
    for (const vue of ['liste', 'kanban']) {
      monter(COMMERCIAL, vue)
      const lignes = await pickers()
      expect(lignes).toHaveLength(2)
      for (const b of lignes) expect(b).toBeDisabled()
      cleanup()
    }
    // Commercial (`crm_modifier`) : « Marquer perdu » reste offert sur la carte.
    monter(COMMERCIAL, 'kanban')
    expect(await menuPerdu()).not.toBeNull()
  })

  // Deux tests, pas un : à quatre montages de la page, le cumul dépassait sous charge les 20 s d'un seul test.
  it("Viewer en kanban : « Responsable » inerte, aucun « Perdu », un glisser n'envoie aucun PATCH", async () => {
    monter(VIEWER, 'kanban')
    for (const b of await pickers()) expect(b).toBeDisabled()
    expect(await menuPerdu()).toBeNull()
    await waitFor(() => expect(dnd.onDragEnd).toBeTypeOf('function'))
    await act(async () => {
      await dnd.onDragEnd({
        active: { data: { current: { lead: LEADS[0] } } },
        over: { id: DEUXIEME },
      })
    })
    expect(crmApi.updateLead).not.toHaveBeenCalled()
  })

  it('Directeur : Responsable actif', async () => {
    for (const vue of ['liste', 'kanban']) {
      monter(DIRECTEUR, vue)
      for (const b of await pickers()) expect(b).not.toBeDisabled()
      cleanup()
    }
  })
})

// Vue liste — champs et étape = cellules `InlineEdit` (bouton « Cliquer pour modifier » quand actives,
// simple texte quand inertes) ; « Marquer perdu » = bouton de chaque ligne non perdue.
describe('LeadsPage — vue liste, droits métier (ADRG152)', () => {
  const editables = () => screen.queryAllByTitle('Cliquer pour modifier')
  const perdus = () => screen.queryAllByRole('button', { name: 'Marquer perdu' })

  it('Viewer : champs et étape inertes, aucun « Marquer perdu » sur les lignes', async () => {
    monter(VIEWER, 'liste')
    for (const b of await pickers()) expect(b).toBeDisabled()
    expect(editables()).toHaveLength(0)
    expect(perdus()).toHaveLength(0)
  })

  it('Commercial et Directeur : champs actifs et « Marquer perdu » sur chaque ligne', async () => {
    for (const permissions of [COMMERCIAL, DIRECTEUR]) {
      monter(permissions, 'liste')
      await pickers()
      expect(editables().length).toBeGreaterThanOrEqual(2)
      expect(perdus()).toHaveLength(2)
      cleanup()
    }
  })
})

// T4-U3-014 / T4-U2-018 — la liste ne se lit pas (délai dépassé) : message français + « Réessayer », et la fiche
// demandée par son lien s'ouvre quand même (elle ne dépend jamais de la liste).
describe('LeadsPage — liste en échec, fiche par son lien (T4-U3-014)', () => {
  it('« timeout of 20000ms exceeded » jamais affiché ; la fiche ?lead= est ouverte', async () => {
    crmApi.getLeads.mockRejectedValue({ code: 'ECONNABORTED', message: 'timeout of 20000ms exceeded' })
    crmApi.getLead.mockResolvedValue({ data: { ...LEADS[0], id: 42, nom: 'Lead par lien' } })
    const auth = { role: 'responsable', permissions: COMMERCIAL, user: { id: 5, username: 'moi', is_staff: false } }
    const store = configureStore({
      reducer: { crm: crmReducer, auth: (s = auth) => s },
      middleware: (gdm) => gdm({ serializableCheck: false, immutableCheck: false }),
    })
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/crm/leads?lead=42']}><LeadsPage /></MemoryRouter>
      </Provider>,
    )
    expect(await screen.findByText(/Le serveur met plus de temps que prévu/)).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/timeout of/)
    expect(screen.getByRole('button', { name: /Réessayer/ })).toBeInTheDocument()
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith('42'))
    expect(await screen.findByRole('button', { name: 'Fermer' }, { timeout: 15000 })).toBeInTheDocument()
  })
})

// T4-X8-016 — un 403 sur la liste dit le droit manquant : l'état « droit refusé » du produit, sans « Réessayer ».
describe('LeadsPage — liste refusée (T4-X8-016)', () => {
  it('403 : la phrase du droit (Forbidden::RefusDeDroit), jamais « Erreur » ni « Réessayer »', async () => {
    crmApi.getLeads.mockRejectedValue({
      response: { status: 403, data: { error: { code: 'permission_denied', message: "Vous n'avez pas la permission d'effectuer cette action." } } },
    })
    monter(COMMERCIAL, 'liste')
    expect(await screen.findByText('Accès refusé')).toBeInTheDocument()
    expect(screen.getByText(/Vous n'avez pas le droit d'ouvrir les leads\./)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Réessayer/ })).toBeNull()
    expect(document.body.textContent).not.toMatch(/Erreur :/)
  })
})
