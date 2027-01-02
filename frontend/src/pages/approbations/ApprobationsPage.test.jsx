import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, fireEvent, act, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'
import { ConfirmProvider } from '../../providers/ConfirmProvider'

beforeAll(polyfillResizeObserver)

// L5 H8 — « Approuver » attend 8 s : on laisse le délai s'écouler.
async function approuverEtLaisserPartir(bouton) {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  fireEvent.click(bouton)
  await act(() => vi.advanceTimersByTimeAsync(8000))
  vi.useRealTimers()
}

function renderPage(ui, url = '/') {
  const store = configureStore({
    reducer: { auth: (s = { user: { id: 1 }, role: 'admin', permissions: [] }) => s },
  })
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[url]}>
        <ThemeProvider>
          <ConfirmProvider>{ui}</ConfirmProvider>
        </ThemeProvider>
      </MemoryRouter>
    </Provider>,
  )
}

/* XKB1/ZCTR7-9 — La boîte d'approbations centralisée charge TOUTES les
   sources (aucun filtre `source=` par défaut), contrairement à la vue étroite
   de WorkflowsScreen (source=workflow uniquement). */

// AERR125 — Select natif (Radix ne s'ouvre pas sous jsdom).
vi.mock('../../ui', async (importActual) => ({
  ...(await import('../../test/selectNatif')).avecSelectNatif(await importActual()),
}))

vi.mock('../../api/reportingApi', () => ({
  default: {
    deciderMaDemande: vi.fn(() => Promise.resolve({ data: {} })),
    approbationsEnAttente: vi.fn(() => Promise.resolve({
      data: {
        items: [
          {
            source: 'automation', id: 1, libelle: 'Règle X', demandeur: 'sami',
            priorite: null, anciennete_jours: 2, en_retard: false,
          },
          {
            source: 'installations', id: 7, libelle: 'Réquisition R-007',
            demandeur: null, priorite: 'haute', anciennete_jours: 5, en_retard: true,
          },
        ],
        total: 2,
      },
    })),
    deciderApprobation: vi.fn(() => Promise.resolve({ data: { detail: 'ok' } })),
    deciderApprobationsEnMasse: vi.fn(() => Promise.resolve({
      data: { resultats: [{ source: 'automation', id: 1, ok: true }] },
    })),
    approuverEnQuittant: vi.fn(() => Promise.resolve()),
    ficheApprobation: vi.fn(() => Promise.reject({ response: { status: 404 } })),
    complementApprobation: vi.fn(() => Promise.resolve({ data: {} })),
  },
}))

// VX103 — Onglet Délégations : suppléant + plage de dates, pur câblage sur
// `automation/approval-delegations/` (aucune décision UI, tout est serveur).
const mockDelegations = [
  {
    id: 5, delegant: 1, delegant_nom: 'reda', suppleant: 2, suppleant_nom: 'meryem',
    date_debut: '2020-01-01T00:00:00Z', date_fin: '2099-01-01T00:00:00Z',
    date_creation: '2020-01-01T00:00:00Z',
  },
]

vi.mock('../../api/automationApi', () => ({
  default: {
    getDelegations: vi.fn(() => Promise.resolve({ data: { results: mockDelegations } })),
    createDelegation: vi.fn(() => Promise.resolve({ data: mockDelegations[0] })),
    deleteDelegation: vi.fn(() => Promise.resolve({ data: {} })),
    // WIR62 — onglet Demandes ad-hoc (chargé seulement à l'activation du tab).
    getApprovalRequestTypes: vi.fn(() => Promise.resolve({ data: { results: [] } })),
    getApprovalRequests: vi.fn(() => Promise.resolve({ data: { results: [] } })),
    saveApprovalRequestType: vi.fn(() => Promise.resolve({ data: {} })),
    createApprovalRequest: vi.fn(() => Promise.resolve({ data: {} })),
    approveApprovalRequest: vi.fn(() => Promise.resolve({ data: {} })),
    rejectApprovalRequest: vi.fn(() => Promise.resolve({ data: {} })),
  },
}))

// Un vrai client (ses intercepteurs servent à l'envoi différé), sa lecture simulée.
vi.mock('../../api/axios', async () => {
  const { default: axios } = await vi.importActual('axios')
  return {
    default: Object.assign(axios.create(), {
      get: vi.fn(() => Promise.resolve({ data: { results: [{ id: 1, username: 'reda' }, { id: 2, username: 'meryem' }] } })),
    }),
  }
})

import api from '../../api/axios'
import reportingApi from '../../api/reportingApi'
import automationApi from '../../api/automationApi'
import ApprobationsPage from './ApprobationsPage'
import reportingConfig from '../../features/reporting/module.config'
import { toast } from '../../ui/confirm'
import { polyfillResizeObserver } from '../../test/selectNatif'

describe('ApprobationsPage (XKB1/ZCTR7-9 — boîte d’approbations centralisée)', () => {
  it('charge TOUTES les sources sans filtre par défaut', async () => {
    renderPage(<ApprobationsPage />)

    expect((await screen.findAllByText('Règle X')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Réquisition R-007').length).toBeGreaterThan(0)

    await waitFor(() => expect(reportingApi.approbationsEnAttente).toHaveBeenCalledWith({ trier: 'urgence' }))
  })

  it('affiche le badge « En retard » pour les items au-delà du SLA', async () => {
    renderPage(<ApprobationsPage />)
    expect(await screen.findAllByText(/^En retard · attend depuis 5 jours ouvrés$/))
      .not.toHaveLength(0)
  })

  it('approuver une ligne appelle deciderApprobation avec sa source/id', async () => {
    renderPage(<ApprobationsPage />)
    await screen.findAllByText('Règle X')

    const approveButtons = await screen.findAllByTestId('approbation-approve-automation-1')
    await approuverEtLaisserPartir(approveButtons[0])

    await waitFor(() => expect(reportingApi.deciderApprobation).toHaveBeenCalledWith(
      'automation', 1, 'approuver', '',
    ))
  })
})

describe('ApprobationsPage — AERR59 relecture rejetée', () => {
  it('après une décision, une relecture rejetée garde les demandes restantes + Réessayer', async () => {
    const erreur = vi.spyOn(toast, 'error').mockImplementation(() => {})
    renderPage(<ApprobationsPage />)
    await screen.findAllByText('Règle X')
    reportingApi.approbationsEnAttente.mockRejectedValueOnce(new Error('boom'))
    const boutons = await screen.findAllByTestId('approbation-approve-automation-1')
    await approuverEtLaisserPartir(boutons[0])
    expect(await screen.findByTestId('approbations-pas-a-jour')).toBeInTheDocument()
    expect(screen.getAllByText('Réquisition R-007').length).toBeGreaterThan(0)
    expect(screen.queryByText('Aucune demande en attente')).toBeNull()
    expect(erreur).not.toHaveBeenCalledWith('Chargement des approbations impossible.')
    erreur.mockRestore()
  })
})

describe('ApprobationsPage — AERR125 période de délégation', () => {
  async function creerDelegation() {
    renderAt('/approbations')
    await userEvent.click(await screen.findByRole('tab', { name: 'Délégations' }))
    await screen.findByTestId('delegation-revoke-5')
    fireEvent.change(document.getElementById('delegation-suppleant'), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText(/^Du/), { target: { value: '2026-11-10' } })
    fireEvent.change(screen.getByLabelText(/^Au(\s|\*|$)/), { target: { value: '2026-11-12' } })
    await userEvent.click(screen.getByRole('button', { name: 'Activer la délégation' }))
  }

  it('délégation du 10 au 12 : date_fin en fin de journée locale', async () => {
    automationApi.createDelegation.mockClear()
    await creerDelegation()
    await waitFor(() => expect(automationApi.createDelegation).toHaveBeenCalledTimes(1))
    const { date_debut: debut, date_fin: fin } = automationApi.createDelegation.mock.calls[0][0]
    const d = new Date(debut)
    const f = new Date(fin)
    expect([d.getDate(), d.getHours(), d.getMinutes()]).toEqual([10, 0, 0])
    expect([f.getDate(), f.getHours(), f.getMinutes(), f.getSeconds(), f.getMilliseconds()])
      .toEqual([12, 23, 59, 59, 999])
  })

  it('un 400 sur date_fin est nommé sous la période', async () => {
    automationApi.createDelegation.mockRejectedValueOnce({
      response: { status: 400, data: { date_fin: ['La fin doit suivre le début.'] } } })
    await creerDelegation()
    expect(await screen.findByText('La fin doit suivre le début.')).toBeInTheDocument()
  })
})

describe('ApprobationsPage — onglet Délégations (VX103)', () => {
  it('affiche l’onglet Délégations et charge les délégations à l’activation', async () => {
    renderAt('/approbations')

    const tab = await screen.findByRole('tab', { name: 'Délégations' })
    await userEvent.click(tab)

    await waitFor(() => expect(automationApi.getDelegations).toHaveBeenCalled())
    expect((await screen.findAllByText('meryem', { exact: false })).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Active').length).toBeGreaterThan(0)
  })

  it('révoquer une délégation appelle deleteDelegation avec son id', async () => {
    renderAt('/approbations')

    const tab = await screen.findByRole('tab', { name: 'Délégations' })
    await userEvent.click(tab)

    const revokeBtn = await screen.findByTestId('delegation-revoke-5')
    await userEvent.click(revokeBtn)

    // Confirmation Radix maison (jamais window.confirm) : on cherche le bouton
    // de confirmation destructif dans la boîte de dialogue qui s'ouvre.
    const confirmBtn = await screen.findByRole('button', { name: 'Révoquer', exact: true })
    await userEvent.click(confirmBtn)

    await waitFor(() => expect(automationApi.deleteDelegation).toHaveBeenCalledWith(5))
  })
})

/* L5 accueil — chemins d'erreur et options manquantes. */
const COMPTE_ADMIN = { user: { id: 1 }, role: 'admin', permissions: [] }

function renderAt(url, chemin = '/approbations', auth = COMPTE_ADMIN) {
  const store = configureStore({
    reducer: { auth: (st = auth) => st },
  })
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[url]}>
        <ThemeProvider>
          <ConfirmProvider>
            <Routes><Route path={chemin} element={<ApprobationsPage />} /></Routes>
          </ConfirmProvider>
        </ThemeProvider>
      </MemoryRouter>
    </Provider>,
  )
}

describe('ApprobationsPage — L5 F1 lien de notification /approbations/:source/:id', () => {
  const chemin = '/approbations/:source/:id'

  it('la route est déclarée et ouvre la même page', () => {
    const base = reportingConfig.routes.find((r) => r.path === '/approbations')
    const lien = reportingConfig.routes.find((r) => r.path === chemin)
    expect(lien?.component).toBe(base.component)
  })

  it('le chemin ouvre la fiche de la demande, sans filtrer la file', async () => {
    reportingApi.approbationsEnAttente.mockClear()
    renderAt('/approbations/installations/7', chemin)
    const fiche = await screen.findByRole('dialog')
    await waitFor(() => expect(fiche).toHaveTextContent('Réquisition R-007'))
    expect(reportingApi.ficheApprobation).toHaveBeenCalledWith('installations', 7)
    expect(reportingApi.approbationsEnAttente).toHaveBeenCalledWith({ trier: 'urgence' })
    await userEvent.click(within(fiche).getByRole('button', { name: 'Fermer' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('« ?source= » pré-règle toujours le filtre « Source »', async () => {
    reportingApi.approbationsEnAttente.mockClear()
    renderAt('/approbations?source=workflow')
    await waitFor(() => expect(reportingApi.approbationsEnAttente)
      .toHaveBeenCalledWith({ source: 'workflow', trier: 'urgence' }))
  })

  it('demande invisible pour ce compte : le dit, sans bouton', async () => {
    renderAt('/approbations/workflow/12', chemin)
    const fiche = await screen.findByRole('dialog')
    await within(fiche).findByText('Cette demande n’est pas visible pour ce compte.')
    expect(within(fiche).queryByRole('button', { name: /Approuver|Refuser/ })).toBeNull()
  })
})

describe('ApprobationsPage — L5 F2 priorité « Urgente »', () => {
  it('le filtre Priorité propose « Urgente » et l’envoie au serveur', async () => {
    renderAt('/approbations')
    await screen.findAllByText('Règle X')
    fireEvent.change(screen.getByRole('combobox', { name: 'Filtrer par priorité' }),
      { target: { value: 'urgente' } })
    await waitFor(() => expect(reportingApi.approbationsEnAttente)
      .toHaveBeenCalledWith({ priorite: 'urgente', trier: 'urgence' }))
  })
})

describe('ApprobationsPage — L5 F3 chargement en échec', () => {
  it('file : un premier chargement raté ne parle pas d’un chargement réussi', async () => {
    reportingApi.approbationsEnAttente.mockRejectedValueOnce(new Error('boom'))
    renderAt('/approbations')
    expect(await screen.findByTestId('approbations-echec-chargement')).toBeInTheDocument()
    expect(screen.queryByText(/dernier chargement réussi/)).toBeNull()
    expect(screen.queryByText('Aucune demande en attente')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect((await screen.findAllByText('Règle X')).length).toBeGreaterThan(0)
  })

  it('mes demandes : échec ≠ « Aucune demande »', async () => {
    renderAt('/approbations')
    await screen.findAllByText('Règle X')
    reportingApi.approbationsEnAttente.mockRejectedValueOnce(new Error('boom'))
    await userEvent.click(screen.getByRole('tab', { name: 'Mes demandes' }))
    await screen.findByText('Chargement de vos demandes impossible')
    expect(screen.queryByText('Aucune demande')).toBeNull()
  })

  it('délégations : échec ≠ « Aucune délégation »', async () => {
    renderAt('/approbations')
    await screen.findAllByText('Règle X')
    automationApi.getDelegations.mockRejectedValueOnce(new Error('boom'))
    await userEvent.click(screen.getByRole('tab', { name: 'Délégations' }))
    await screen.findByText('Chargement des délégations impossible')
    expect(screen.queryByText('Aucune délégation')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId('delegation-revoke-5')).toBeInTheDocument()
  })
})

describe('ApprobationsPage — L5 F4 le message du serveur est affiché', () => {
  async function approuver(erreurServeur) {
    reportingApi.deciderApprobation.mockRejectedValueOnce(erreurServeur)
    const erreur = vi.spyOn(toast, 'error').mockImplementation(() => {})
    renderAt('/approbations')
    await approuverEtLaisserPartir(await screen.findByTestId('approbation-approve-automation-1'))
    await waitFor(() => expect(erreur).toHaveBeenCalled())
    const message = erreur.mock.calls[0][0]
    erreur.mockRestore()
    return message
  }

  it('detail du serveur repris tel quel', async () => {
    expect(await approuver({ response: { data: { detail: 'Réservé à un autre approbateur.' } } }))
      .toBe('Réservé à un autre approbateur.')
  })

  it('sans detail : phrase générique, sans hypothèse entre parenthèses', async () => {
    expect(await approuver(new Error('boom'))).toBe('Action impossible.')
  })
})

describe('ApprobationsPage — L5 F5 échec partiel d’une décision en masse', () => {
  async function toutSelectionner() {
    renderAt('/approbations')
    await screen.findAllByText('Règle X')
    await userEvent.click(screen.getAllByRole('checkbox', { name: /Tout sélectionner/i })[0])
  }

  it('approbation : le motif de chaque échec est montré', async () => {
    reportingApi.deciderApprobationsEnMasse.mockResolvedValueOnce({ data: { resultats: [
      { source: 'automation', id: 1, ok: true },
      { source: 'installations', id: 7, ok: false, detail: 'Accès refusé.' },
    ] } })
    const erreur = vi.spyOn(toast, 'error').mockImplementation(() => {})
    await toutSelectionner()
    await userEvent.click(screen.getByRole('button', { name: 'Approuver les 2' }))
    await userEvent.click(within(screen.getByRole('dialog'))
      .getByRole('button', { name: 'Approuver les 2' }))
    await waitFor(() => expect(erreur).toHaveBeenCalledWith(
      '1 traitée(s), 1 échec(s). Réquisition R-007 : Accès refusé.'))
    erreur.mockRestore()
  })

  it('refus : la ligne en échec reste ouverte avec son motif saisi et la raison', async () => {
    reportingApi.deciderApprobation.mockImplementationOnce(() => Promise.resolve({ data: {} }))
      .mockImplementationOnce(() => Promise.reject({ response: { data: { detail: 'Accès refusé.' } } }))
    const erreur = vi.spyOn(toast, 'error').mockImplementation(() => {})
    await toutSelectionner()
    await userEvent.click(screen.getByRole('button', { name: 'Refuser les 2' }))
    await userEvent.type(screen.getByLabelText('Motif du refus — Règle X'), 'Doublon')
    await userEvent.type(screen.getByLabelText('Motif du refus — Réquisition R-007'), 'Hors budget')
    await userEvent.click(screen.getByRole('button', { name: 'Confirmer le refus' }))
    expect(await screen.findByText('Accès refusé.')).toBeInTheDocument()
    expect(screen.queryByLabelText('Motif du refus — Règle X')).toBeNull()
    expect(screen.getByLabelText('Motif du refus — Réquisition R-007')).toHaveValue('Hors budget')
    erreur.mockRestore()
  })
})

// La délégation 5 va de « reda » (1) vers « meryem » (2).
describe('ApprobationsPage — L5 L2-1 qui peut révoquer une délégation', () => {
  async function ouvrir(id, role) {
    renderAt('/approbations', '/approbations', { user: { id }, role, permissions: [] })
    await userEvent.click(await screen.findByRole('tab', { name: 'Délégations' }))
    await screen.findByText('Active')
    return screen.queryByTestId('delegation-revoke-5')
  }

  it('le suppléant lit la délégation sans pouvoir la révoquer', async () => {
    expect(await ouvrir(2, 'responsable')).toBeNull()
  })

  it('le délégant peut la révoquer, quel que soit son palier', async () => {
    expect(await ouvrir(1, 'normal')).toBeInTheDocument()
  })

  it('un responsable tiers ne le peut pas', async () => {
    expect(await ouvrir(9, 'responsable')).toBeNull()
  })

  it('un compte tiers de palier limité ne le peut pas', async () => {
    expect(await ouvrir(9, 'normal')).toBeNull()
  })

  it('un administrateur tiers peut la révoquer', async () => {
    expect(await ouvrir(9, 'admin')).toBeInTheDocument()
  })
})

describe('ApprobationsPage — L5 L2-2 liste des comptes refusée (palier limité)', () => {
  const INDISPONIBLE = /^Seuls les responsables et les administrateurs choisissent un suppléant/

  it('palier limité : la liste des comptes n’est jamais demandée, un seul message', async () => {
    // Le bandeau « Vous remplacez… » les lit aussi.
    automationApi.getDelegations.mockResolvedValueOnce({ data: [] }).mockResolvedValueOnce({ data: [] })
    api.get.mockClear()
    renderAt('/approbations', '/approbations', { user: { id: 1 }, role: 'normal', permissions: [] })
    await userEvent.click(await screen.findByRole('tab', { name: 'Délégations' }))
    expect(await screen.findByText('Personne ne vous a choisi comme suppléant.')).toBeInTheDocument()
    expect(screen.getByText(INDISPONIBLE)).toBeInTheDocument()
    expect(screen.queryByText(/Créez une délégation/)).toBeNull()
    expect(api.get.mock.calls.filter(([url]) => url === '/users/')).toEqual([])
  })

  it('la liste des délégations s’affiche, le formulaire le dit simplement', async () => {
    renderAt('/approbations', '/approbations', { user: { id: 1 }, role: 'normal', permissions: [] })
    await userEvent.click(await screen.findByRole('tab', { name: 'Délégations' }))
    expect(await screen.findByTestId('delegation-revoke-5')).toBeInTheDocument()
    expect(screen.getByText(INDISPONIBLE)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Activer la délégation' })).toBeNull()
    expect(screen.queryByText('Chargement des délégations impossible')).toBeNull()
  })

  it('une panne (hors refus) reste une erreur avec « Réessayer »', async () => {
    api.get.mockRejectedValueOnce({ response: { status: 500 } })
    renderAt('/approbations')
    await userEvent.click(await screen.findByRole('tab', { name: 'Délégations' }))
    await screen.findByText('Chargement des délégations impossible')
    expect(screen.queryByText(INDISPONIBLE)).toBeNull()
  })
})

describe('ApprobationsPage — A9 la file se relit sans démonter la table', () => {
  const NOM = 'Approbations en attente'
  const recherche = () => screen.getByPlaceholderText('Rechercher une demande…')
  const approuver = async (cle) => approuverEtLaisserPartir(
    (await screen.findAllByTestId(`approbation-approve-${cle}`))[0])
  const reponse = (...items) => ({ data: { items, total: items.length } })
  const A = { source: 'automation', id: 1, libelle: 'Règle X', anciennete_jours: 2 }
  const B = { source: 'installations', id: 7, libelle: 'Réquisition R-007', anciennete_jours: 5 }
  const C = { source: 'installations', id: 8, libelle: 'Réquisition R-008', anciennete_jours: 1 }

  it('après « Approuver » : la recherche saisie reste et la table est le même nœud', async () => {
    renderPage(<ApprobationsPage />)
    await screen.findAllByText('Règle X')
    await userEvent.type(recherche(), 'Règle')
    const table = screen.getAllByLabelText(NOM)[0]
    // La relecture est retenue : on regarde l'écran PENDANT puis APRÈS elle.
    let livrer
    reportingApi.approbationsEnAttente.mockImplementationOnce(() => new Promise((r) => { livrer = r }))
    await approuver('automation-1')
    await waitFor(() => expect(livrer).toBeDefined())
    expect(screen.getAllByLabelText(NOM)[0]).toBe(table)
    await act(async () => { livrer(reponse(A, B)) })
    expect(screen.getAllByLabelText(NOM)[0]).toBe(table)
    expect(recherche()).toHaveValue('Règle')
  })

  it('une relecture en retard ne ramène pas une demande décidée ensuite', async () => {
    reportingApi.approbationsEnAttente.mockResolvedValueOnce(reponse(A, B, C))
    renderPage(<ApprobationsPage />)
    await screen.findAllByText('Règle X')
    let livrer
    reportingApi.approbationsEnAttente
      .mockImplementationOnce(() => new Promise((r) => { livrer = r }))
      .mockResolvedValueOnce(reponse(C))
    await approuver('automation-1')
    await approuver('installations-7')
    await waitFor(() => expect(screen.queryByText('Réquisition R-007')).toBeNull())
    await act(async () => { livrer(reponse(B, C)) })
    expect(screen.queryByText('Réquisition R-007')).toBeNull()
    expect(screen.getAllByText('Réquisition R-008').length).toBeGreaterThan(0)
  })

  it('après un changement de filtre, la relecture qui suit « Approuver » garde ce filtre', async () => {
    renderPage(<ApprobationsPage />)
    await screen.findAllByText('Règle X')
    fireEvent.change(screen.getByRole('combobox', { name: 'Filtrer par priorité' }),
      { target: { value: 'urgente' } })
    await waitFor(() => expect(reportingApi.approbationsEnAttente)
      .toHaveBeenLastCalledWith({ priorite: 'urgente', trier: 'urgence' }))
    const avant = reportingApi.approbationsEnAttente.mock.calls.length
    await approuver('automation-1')
    await waitFor(() => expect(reportingApi.approbationsEnAttente.mock.calls.length).toBe(avant + 1))
    expect(reportingApi.approbationsEnAttente)
      .toHaveBeenLastCalledWith({ priorite: 'urgente', trier: 'urgence' })
  })

  it('une ligne cochée puis décidée à l’unité ne reste pas comptée dans la sélection', async () => {
    renderPage(<ApprobationsPage />)
    await screen.findAllByText('Règle X')
    // La 1re case est « tout sélectionner » ; la 2e est la 1re ligne (Règle X).
    await userEvent.click(screen.getByRole('checkbox', { name: 'Choisir Règle X' }))
    await screen.findByRole('region', { name: '1 ligne(s) sélectionnée(s)' })
    reportingApi.approbationsEnAttente.mockResolvedValueOnce(reponse(B))
    await approuver('automation-1')
    await waitFor(() => expect(screen.queryByText('Règle X')).toBeNull())
    expect(screen.queryByRole('region', { name: '1 ligne(s) sélectionnée(s)' })).toBeNull()
  })
})

describe('ApprobationsPage — L5 E4 « en retard » d’abord, et le mot est défini', () => {
  const reponse = (extra) => ({ data: { total: 1, ...extra,
    items: [{ source: 'automation', id: 1, libelle: 'Règle X', anciennete_jours: 2 }] } })

  it('sans choix de l’utilisateur : « trier=urgence », et l’option par défaut le dit', async () => {
    reportingApi.approbationsEnAttente.mockClear()
    renderAt('/approbations')
    await screen.findAllByText('Règle X')
    expect(reportingApi.approbationsEnAttente).toHaveBeenCalledWith({ trier: 'urgence' })
    const tri = screen.getByRole('combobox', { name: 'Trier' })
    expect(tri).toHaveValue('urgence')
    expect(tri.selectedOptions[0].textContent).toBe('Par défaut : en retard d’abord, puis le plus ancien')
    fireEvent.change(tri, { target: { value: 'anciennete' } })
    await waitFor(() => expect(reportingApi.approbationsEnAttente)
      .toHaveBeenLastCalledWith({ trier: 'anciennete' }))
  })

  it('le seuil affiché est celui du serveur (`sla_jours`)', async () => {
    reportingApi.approbationsEnAttente.mockResolvedValueOnce(reponse({ sla_jours: 5 }))
    renderAt('/approbations')
    expect(await screen.findByText('En retard : 5 jours ouvrés ou plus')).toBeInTheDocument()
  })

  it('un seuil d’un jour s’écrit au singulier', async () => {
    reportingApi.approbationsEnAttente.mockResolvedValueOnce(reponse({ sla_jours: 1 }))
    renderAt('/approbations')
    expect(await screen.findByText('En retard : 1 jour ouvré ou plus')).toBeInTheDocument()
  })

  it('sans `sla_jours` : aucune phrase, aucun nombre supposé', async () => {
    reportingApi.approbationsEnAttente.mockResolvedValueOnce(reponse())
    renderAt('/approbations')
    await screen.findAllByText('Règle X')
    expect(screen.queryByText(/En retard :/)).toBeNull()
  })
})

describe('ApprobationsPage — L5 B6 l’attente dite en mots', () => {
  const ligne = (id, jours, retard = false) => ({
    source: 'automation', id, libelle: `Demande ${id}`, anciennete_jours: jours, en_retard: retard })

  it('0, 1, 3 jours et en retard ; aucune couleur avant le retard', async () => {
    reportingApi.approbationsEnAttente.mockResolvedValueOnce({ data: { total: 4,
      items: [ligne(1, 0), ligne(2, 1), ligne(3, 3), ligne(4, 6, true)] } })
    renderAt('/approbations')
    for (const texte of ['demandé aujourd’hui', 'attend depuis 1 jour ouvré',
      'attend depuis 3 jours ouvrés']) {
      const [noeud] = await screen.findAllByText(texte)
      expect(noeud.className).not.toMatch(/destructive|warning/)
      expect(noeud.querySelector('[class*="destructive"], [class*="warning"]')).toBeNull()
    }
    const [retard] = screen.getAllByText('En retard · attend depuis 6 jours ouvrés')
    expect(retard.className).toMatch(/text-destructive/)
    expect(screen.queryByText(/j ouvré\(s\)/)).toBeNull()
  })
})

describe('ApprobationsPage — L5 B2 la demande d’abord, la source ensuite', () => {
  async function ouvrir() {
    reportingApi.approbationsEnAttente.mockResolvedValueOnce({ data: { total: 2, items: [
      { source: 'automation', id: 1, libelle: 'Règle X', demandeur: 'sami', anciennete_jours: 2 },
      { source: 'installations', id: 7, libelle: 'Réquisition R-007', demandeur: 'nadia',
        montant: 1200, anciennete_jours: 1 },
    ] } })
    renderAt('/approbations')
    await screen.findAllByText('Règle X')
    return ['automation-1', 'installations-7']
      .map((cle) => screen.getByTestId(`approbation-ligne-${cle}`).textContent)
  }

  it('la demande, puis qui et d’où, puis combien', async () => {
    const [, texte] = await ouvrir()
    const rang = ['Réquisition R-007', 'nadia', 'Installations', 'MAD'].map((m) => texte.indexOf(m))
    expect(rang.every((r) => r >= 0)).toBe(true)
    expect([...rang].sort((a, b) => a - b)).toEqual(rang)
    expect(texte).toMatch(/1.?200/)
  })

  it('sans montant : aucun « — » ni chiffre inventé', async () => {
    const [sansMontant] = await ouvrir()
    expect(sansMontant).not.toMatch(/—|MAD/)
  })
})

describe('ApprobationsPage — L5 B3 le rouge est réservé au retard et à l’urgent', () => {
  it('relances et priorité « haute » pas rouges, « urgente » rouge, chaque état en mots', async () => {
    reportingApi.approbationsEnAttente.mockResolvedValueOnce({ data: { total: 2, items: [
      { source: 'automation', id: 1, libelle: 'Règle X', priorite: 'haute',
        niveau_escalade: 'escalade', anciennete_jours: 2 },
      { source: 'installations', id: 7, libelle: 'Réquisition R-007', priorite: 'urgente',
        niveau_escalade: 'relance', anciennete_jours: 1 },
    ] } })
    renderAt('/approbations')
    await screen.findAllByText('Règle X')

    for (const mot of ['Escaladée', 'Relancée', 'haute']) {
      for (const pastille of screen.getAllByText(mot)) {
        expect(pastille.className).not.toMatch(/destructive/)
      }
    }
    for (const pastille of screen.getAllByText('urgente')) {
      expect(pastille.className).toMatch(/destructive/)
    }
    expect(screen.getAllByTestId('approbation-approve-automation-1')[0])
      .toHaveTextContent('Approuver')
    expect(screen.getAllByTestId('approbation-reject-automation-1')[0])
      .toHaveTextContent('Refuser')
  })
})

describe('ApprobationsPage — L5 A10 « Approuver » et « Refuser » visables au doigt', () => {
  // jsdom ne mesure rien : on vérifie les classes. 48 px sous 768 px ; au
  // bureau, la règle commune « pointer: coarse » donne déjà 44 px.
  function verifier(approuver, refuser) {
    expect(approuver).toHaveClass('max-md:min-h-12')
    expect(refuser).toHaveClass('max-md:min-h-12')
    expect(approuver.parentElement).toBe(refuser.parentElement)
    expect(approuver.parentElement).toHaveClass('gap-2')
  }

  it('dans la file, à la ligne comme sur la carte', async () => {
    renderAt('/approbations')
    await screen.findAllByText('Règle X')
    const approuver = screen.getAllByTestId('approbation-approve-automation-1')
    const refuser = screen.getAllByTestId('approbation-reject-automation-1')
    expect(approuver).toHaveLength(1)
    approuver.forEach((bouton, i) => verifier(bouton, refuser[i]))
  })

  it('sur « Nouvelle demande » dans mes demandes', async () => {
    renderAt('/approbations')
    await userEvent.click(await screen.findByRole('tab', { name: 'Mes demandes' }))
    expect(await screen.findByRole('button', { name: 'Nouvelle demande' })).toHaveClass('max-md:min-h-12')
  })
})

// Réponse d'une vue du contrat du Lot 5 (`?vue=`), simulée avec ses clés.
function serveurAvecVues(parVue) {
  const appel = ({ vue = 'a_decider' } = {}) => Promise.resolve({
    data: { vue, voit_tout: false, items: parVue[vue] ?? [], total: (parVue[vue] ?? []).length } })
  reportingApi.approbationsEnAttente.mockImplementation(appel)
}

describe('ApprobationsPage — L5 H4/H6 quatre onglets et boutons selon le droit', () => {
  const origine = reportingApi.approbationsEnAttente.getMockImplementation()
  afterEach(() => reportingApi.approbationsEnAttente.mockImplementation(origine))

  const ligne = (extra) => ({ source: 'demande_libre', id: 3, libelle: 'Congé exceptionnel',
    demandeur: 'omar', cree_le: '2026-12-31T09:00:00Z', anciennete_jours: 1, ...extra })

  it('« À décider (n) », « Mes demandes », « Décidées », « Délégations » ; plus d’onglet ad-hoc', async () => {
    renderAt('/approbations')
    expect(await screen.findByRole('tab', { name: 'À décider (2)' })).toBeInTheDocument()
    expect(screen.getAllByRole('tab').map((t) => t.textContent))
      .toEqual(['À décider (2)', 'Mes demandes', 'Décidées', 'Délégations'])
  })

  it('le nombre de l’onglet est celui des demandes décidables, pas de la liste du Directeur', async () => {
    reportingApi.approbationsEnAttente.mockResolvedValue({
      data: { items: [{ source: 'ged', id: 3, libelle: 'Plan' }], total: 7, a_decider: 5 },
    })
    renderAt('/approbations')
    expect(await screen.findByRole('tab', { name: 'À décider (5)' })).toBeInTheDocument()
  })

  it('peut_decider refusé : aucun bouton, la raison est écrite', async () => {
    serveurAvecVues({ a_decider: [ligne({ peut_decider: false, motif_blocage: 'Réservé à Reda.' })] })
    renderAt('/approbations')
    expect(await screen.findByText('Réservé à Reda.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Approuver|Refuser/ })).toBeNull()
    expect(screen.queryByRole('checkbox', { name: 'Choisir Congé exceptionnel' })).toBeNull()
  })

  it('« Nouvelle demande » nomme les champs, demande les facultatifs, tait les masqués', async () => {
    automationApi.getApprovalRequestTypes.mockResolvedValueOnce({ data: { results: [] } })
    automationApi.getApprovalRequestTypes.mockResolvedValueOnce({ data: { results: [{
      id: 4, nom: 'Congé', enabled: true, champs_requis: ['date_debut', 'motif'],
      champs_optionnels: ['tiers', 'quantite'], champs_config: { quantite: 'masque' } }] } })
    automationApi.createApprovalRequest.mockResolvedValue({ data: {} })
    renderAt('/approbations')
    await userEvent.click(await screen.findByRole('tab', { name: 'Mes demandes' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Nouvelle demande' }))
    const boite = within(await screen.findByRole('dialog'))
    fireEvent.change(await boite.findByRole('combobox', { name: 'Type de demande' }), { target: { value: '4' } })
    expect(await boite.findByLabelText(/Date de début/)).toHaveAttribute('type', 'date')
    expect(boite.getByLabelText('Fournisseur ou personne')).toBeInTheDocument()
    expect(boite.queryByLabelText('Quantité')).toBeNull()
    fireEvent.change(boite.getByLabelText(/Date de début/), { target: { value: '2027-01-12' } })
    fireEvent.change(boite.getByLabelText(/Motif/), { target: { value: 'Mariage' } })
    fireEvent.click(boite.getByRole('button', { name: 'Soumettre' }))
    await waitFor(() => expect(automationApi.createApprovalRequest).toHaveBeenCalledWith({
      request_type: '4', payload: { date_debut: '2027-01-12', motif: 'Mariage' } }))
  })

  it('« Nouvelle demande » joint le justificatif, exigé quand le type l’exige', async () => {
    automationApi.getApprovalRequestTypes.mockResolvedValueOnce({ data: { results: [] } })
    automationApi.getApprovalRequestTypes.mockResolvedValueOnce({ data: { results: [{
      id: 5, nom: 'Note de frais', enabled: true, piece_jointe_obligatoire: true }] } })
    automationApi.createApprovalRequest.mockResolvedValue({ data: {} })
    renderAt('/approbations')
    await userEvent.click(await screen.findByRole('tab', { name: 'Mes demandes' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Nouvelle demande' }))
    const boite = within(await screen.findByRole('dialog'))
    fireEvent.change(await boite.findByRole('combobox', { name: 'Type de demande' }), { target: { value: '5' } })
    expect(boite.getByRole('button', { name: 'Soumettre' })).toBeDisabled()
    const recu = new File(['x'], 'recu.png', { type: 'image/png' })
    fireEvent.change(boite.getByLabelText(/Pièce jointe/), { target: { files: [recu] } })
    fireEvent.click(boite.getByRole('button', { name: 'Soumettre' }))
    await waitFor(() => expect(automationApi.createApprovalRequest).toHaveBeenCalledWith({
      request_type: '5', payload: {}, fichier: recu }))
  })

  it('« Mes demandes » et « Décidées » disent ce qu’elles ne montrent pas', async () => {
    serveurAvecVues({ a_decider: [], mes_demandes: [], decidees: [] })
    renderAt('/approbations')
    await userEvent.click(await screen.findByRole('tab', { name: 'Mes demandes' }))
    expect(await screen.findByText(/quitte cette liste une fois décidé/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Décidées' }))
    expect(await screen.findByText(/circuits décidés n’y figurent pas encore/)).toBeInTheDocument()
  })

  it('un type se crée avec des cases, sans mot-clé à connaître', async () => {
    automationApi.saveApprovalRequestType.mockResolvedValue({ data: {} })
    renderAt('/approbations')
    await userEvent.click(await screen.findByRole('tab', { name: 'Mes demandes' }))
    fireEvent.change(await screen.findByLabelText('Nom'), { target: { value: 'Note de frais' } })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Montant (MAD)' }))
    fireEvent.change(screen.getByLabelText(/Autres champs/), { target: { value: 'Motif, ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Créer le type' }))
    await waitFor(() => expect(automationApi.saveApprovalRequestType).toHaveBeenCalledWith(
      null, expect.objectContaining({ champs_requis: ['montant', 'Motif'] })))
  })

  it('« Mes demandes » dit l’état de chacune et offre « Nouvelle demande »', async () => {
    serveurAvecVues({ mes_demandes: [
      ligne({ etat: 'en_attente', attend: ['Reda'] }),
      ligne({ id: 4, libelle: 'Achat pince', etat: 'refusee', decide_par: 'Reda',
        decide_le: '2026-12-31T10:00:00Z', motif: 'Trop cher', attend: [] }),
    ] })
    renderAt('/approbations')
    await userEvent.click(await screen.findByRole('tab', { name: 'Mes demandes' }))
    expect(await screen.findByText('En attente · attend la décision de Reda')).toBeInTheDocument()
    expect(screen.getByText(/^Refusée par Reda/)).toBeInTheDocument()
    expect(screen.getByText('Motif : « Trop cher »')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Nouvelle demande' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Approuver$/ })).toBeNull()
    expect(reportingApi.approbationsEnAttente).toHaveBeenCalledWith({ vue: 'mes_demandes' })
  })

  it('un montant illisible (« 1.250 ») se relit tel qu’il a été écrit, dans les deux vues', async () => {
    const ecrite = ligne({ montant: null, detail: 'Montant (MAD) : 1.250', etat: 'approuvee', decide_par: 'Karim' })
    serveurAvecVues({ mes_demandes: [ecrite], decidees: [ecrite] })
    renderAt('/approbations')
    for (const onglet of ['Mes demandes', 'Décidées']) {
      await userEvent.click(await screen.findByRole('tab', { name: onglet }))
      expect(await screen.findByText('Montant (MAD) : 1.250')).toBeInTheDocument()
    }
  })

  it('« Décidées » : décision, auteur, au nom de qui', async () => {
    serveurAvecVues({ decidees: [ligne({ etat: 'approuvee', decide_par: 'Karim',
      decide_le: '2026-12-31T10:00:00Z', au_nom_de: { id: 2, nom: 'Reda' } })] })
    renderAt('/approbations')
    await userEvent.click(await screen.findByRole('tab', { name: 'Décidées' }))
    expect(await screen.findByText(/par Karim au nom de Reda/)).toBeInTheDocument()
    expect(screen.getByText('Approuvée')).toBeInTheDocument()
  })

  it('ancien serveur (sans `vue`) : la file en attente n’est pas montrée comme « mes demandes »', async () => {
    renderAt('/approbations')
    await userEvent.click(await screen.findByRole('tab', { name: 'Mes demandes' }))
    expect(await screen.findByText('Cette vue n’est pas encore disponible.')).toBeInTheDocument()
    expect(screen.queryByText('Règle X')).toBeNull()
  })
})

// L5 H8 — « Approuvé · Annuler » : rien ne part avant la fin du délai, et rien
// ne se perd si l'on s'en va.
describe('ApprobationsPage — L5 H8 délai d’annulation', () => {
  const LIGNES = [
    { source: 'automation', id: 1, libelle: 'Règle X', demandeur: 'sami' },
    { source: 'installations', id: 7, libelle: 'Réquisition R-007', demandeur: 'nadia', montant: 1200 },
  ]
  const parDefaut = reportingApi.approbationsEnAttente.getMockImplementation()

  async function ouvrir(lignes = LIGNES) {
    reportingApi.approbationsEnAttente.mockImplementation(() => Promise.resolve(
      { data: { items: lignes, total: lignes.length } }))
    const vue = renderAt('/approbations')
    await screen.findByText(lignes[0].libelle)
    vi.useFakeTimers({ shouldAdvanceTime: true })
    return vue
  }
  const approuver = (cle) => fireEvent.click(screen.getByTestId(`approbation-approve-${cle}`))
  const passer = (ms) => act(() => vi.advanceTimersByTimeAsync(ms))
  const parti = () => reportingApi.deciderApprobation.mock.calls

  beforeEach(() => vi.clearAllMocks())
  afterEach(() => {
    vi.useRealTimers()
    reportingApi.approbationsEnAttente.mockImplementation(parDefaut)
  })

  it('le serveur n’est appelé qu’au bout de 8 secondes', async () => {
    await ouvrir()
    approuver('automation-1')
    expect(screen.getByRole('status')).toHaveTextContent(/Approuvé ·\s*Annuler/)
    expect(screen.queryByTestId('approbation-approve-automation-1')).toBeNull()
    expect(screen.getByRole('button', { name: 'Annuler' })).toHaveFocus()
    await passer(7000)
    expect(parti()).toEqual([])
    await passer(1100)
    expect(parti()).toEqual([['automation', 1, 'approuver', '']])
  })

  it('« Annuler » n’envoie rien et rend la ligne', async () => {
    await ouvrir()
    approuver('automation-1')
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    await passer(20000)
    expect(parti()).toEqual([])
    expect(reportingApi.approuverEnQuittant).not.toHaveBeenCalled()
    expect(screen.getByTestId('approbation-approve-automation-1')).toHaveFocus()
  })

  it('deux approbations de suite ont chacune leur délai', async () => {
    await ouvrir()
    approuver('automation-1')
    await passer(3000)
    approuver('installations-7')
    await passer(5100)
    expect(parti()).toEqual([['automation', 1, 'approuver', '']])
    await passer(3000)
    expect(parti()).toHaveLength(2)
  })

  it('quitter la page (pagehide) envoie aussitôt, une seule fois', async () => {
    const vue = await ouvrir()
    approuver('automation-1')
    act(() => { window.dispatchEvent(new Event('pagehide')) })
    expect(reportingApi.approuverEnQuittant.mock.calls).toEqual([['automation', 1]])
    await passer(20000)
    vue.unmount()
    expect(reportingApi.approuverEnQuittant).toHaveBeenCalledTimes(1)
    expect(parti()).toEqual([])
  })

  it('démonter l’écran envoie aussitôt', async () => {
    const vue = await ouvrir()
    approuver('automation-1')
    vue.unmount()
    expect(reportingApi.approuverEnQuittant.mock.calls).toEqual([['automation', 1]])
  })

  it('échec à l’envoi : la ligne revient avec la raison', async () => {
    await ouvrir()
    reportingApi.deciderApprobation.mockRejectedValueOnce(
      { response: { data: { detail: 'Déjà décidée.' } } })
    const erreur = vi.spyOn(toast, 'error').mockImplementation(() => {})
    approuver('automation-1')
    await passer(8100)
    const ligne = screen.getByTestId('approbation-ligne-automation-1')
    expect(ligne).toHaveTextContent('Déjà décidée.')
    expect(screen.getByTestId('approbation-approve-automation-1')).toBeInTheDocument()
    erreur.mockRestore()
  })

  it('irréversible : confirmation qui nomme effet, montant, personne ; envoi sans délai', async () => {
    await ouvrir([{ source: 'installations', id: 7, libelle: 'Remise R-7', demandeur: 'nadia',
      montant: 1200, irreversible: true, effet: 'Le devis part au client.' }])
    approuver('installations-7')
    const boite = screen.getByRole('dialog')
    expect(boite).toHaveTextContent('Le devis part au client.')
    expect(boite).toHaveTextContent(/1.?200/)
    expect(boite).toHaveTextContent('nadia')
    expect(parti()).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Approuver' }))
    await passer(0)
    expect(parti()).toEqual([['installations', 7, 'approuver', '']])
  })

  it('en lot : confirmation, puis les échecs restent cochés avec leur raison', async () => {
    await ouvrir()
    reportingApi.deciderApprobationsEnMasse.mockResolvedValueOnce({ data: { resultats: [
      { source: 'automation', id: 1, ok: true },
      { source: 'installations', id: 7, ok: false, detail: 'à décider seule, avec un motif' },
    ] } })
    const erreur = vi.spyOn(toast, 'error').mockImplementation(() => {})
    fireEvent.click(screen.getByRole('checkbox', { name: 'Tout sélectionner' }))
    fireEvent.click(screen.getByRole('button', { name: 'Approuver les 2' }))
    const boite = screen.getByRole('dialog')
    expect(boite).toHaveTextContent('Approuver 2 demandes ?')
    expect(boite).toHaveTextContent(/sami.*nadia|nadia.*sami/)
    expect(boite).toHaveTextContent(/1.?200/)
    expect(reportingApi.deciderApprobationsEnMasse).not.toHaveBeenCalled()
    fireEvent.click(within(boite).getByRole('button', { name: 'Approuver les 2' }))
    await passer(0)
    expect(screen.getByRole('checkbox', { name: 'Choisir Réquisition R-007' })).toBeChecked()
    expect(screen.getByTestId('approbation-ligne-installations-7'))
      .toHaveTextContent('à décider seule, avec un motif')
    erreur.mockRestore()
  })

  it('« Tout cocher » laisse ce qui ne passe pas en lot, avec la raison, et compte juste', async () => {
    await ouvrir([...LIGNES, { source: 'demande_libre', id: 4, libelle: 'Mon achat',
      passe_outre: true, motif_hors_lot: 'À décider seule, avec un motif.' }])
    fireEvent.click(screen.getByRole('checkbox', { name: 'Tout sélectionner' }))
    expect(screen.getByRole('checkbox', { name: 'Choisir Mon achat' })).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: 'Choisir Mon achat' })).not.toBeChecked()
    expect(screen.getByTestId('approbation-ligne-demande_libre-4'))
      .toHaveTextContent('À décider seule, avec un motif.')
    fireEvent.click(screen.getByRole('button', { name: 'Approuver les 2' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Approuver 2 demandes ?')
  })

  it('en lot : le total dit combien de demandes n’y sont pas comptées', async () => {
    await ouvrir([450, null, null].map((montant, i) => ({ source: 'demande_libre', id: i + 1, libelle: `Achat ${i}`,
      demandeur: 'omar', montant, detail: montant ? '' : 'Montant (MAD) : 1.250' })))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Tout sélectionner' }))
    fireEvent.click(screen.getByRole('button', { name: 'Approuver les 3' }))
    expect(screen.getByRole('dialog')).toHaveTextContent(
      /450,00.MAD au total pour 3 demandes, dont 2 sans montant lisible, demandées par omar \(3\)/)
  })

  it('une décision enregistrée fait relire le nombre du menu, pas avant', async () => {
    const relu = vi.fn()
    window.addEventListener('taqinor:approbation-decidee', relu)
    await ouvrir()
    approuver('automation-1')
    await passer(7000)
    expect(relu).not.toHaveBeenCalled()
    await passer(1000)
    expect(relu).toHaveBeenCalled()
    window.removeEventListener('taqinor:approbation-decidee', relu)
  })

  it('ma propre demande (Directeur) part sans délai : le passe-outre se demande tout de suite', async () => {
    await ouvrir([{ source: 'demande_libre', id: 4, libelle: 'Mon achat', ma_demande: true }])
    approuver('demande_libre-4')
    await passer(0)
    expect(parti()).toEqual([['demande_libre', 4, 'approuver', '']])
  })

  it.each(['/auth/logout/', '/auth/switch-company/'])('%s : l’approbation en attente part avant', async (url) => {
    const ordre = []
    reportingApi.approuverEnQuittant.mockImplementation(async () => { ordre.push('approbation') })
    await ouvrir([{ source: 'ged', id: 3, libelle: 'Plan' }])
    approuver('ged-3')
    await act(async () => {
      await api.post(url, {}, {
        adapter: async (config) => { ordre.push(url); return { status: 200, data: {}, headers: {}, config } },
      })
    })
    expect(ordre).toEqual(['approbation', url])
  })

  it('ma propre demande en passe-outre : rien ne part sans motif, puis il part avec l’accord', async () => {
    await ouvrir([{
      source: 'demande_libre', id: 4, libelle: 'Mon achat', ma_demande: true, passe_outre: true,
    }])
    approuver('demande_libre-4')
    await passer(0)
    const boite = screen.getByRole('dialog', { name: 'Approuver votre propre demande ?' })
    const bouton = within(boite).getByRole('button', { name: 'Approuver' })
    expect(bouton).toBeDisabled()
    fireEvent.change(within(boite).getByLabelText('Pourquoi la décider vous-même'), {
      target: { value: 'Seul présent cette semaine' },
    })
    fireEvent.click(bouton)
    await passer(0)
    expect(reportingApi.deciderMaDemande)
      .toHaveBeenCalledWith('demande_libre', 4, 'approuver', 'Seul présent cette semaine')
    expect(parti()).toEqual([])
  })
})

describe('reportingApi — L5 H8 envoi qui survit à la fermeture', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('fetch keepalive avec les cookies, sur la route « decider »', async () => {
    const envoi = vi.fn(() => Promise.resolve({ ok: true, status: 200 }))
    vi.stubGlobal('fetch', envoi)
    const { default: reel } = await vi.importActual('../../api/reportingApi')
    await reel.approuverEnQuittant('ged', 3)
    const [url, options] = envoi.mock.calls[0]
    expect(url).toContain('/api/django/reporting/approbations-en-attente/decider/')
    expect(options).toMatchObject({ method: 'POST', keepalive: true, credentials: 'include' })
    expect(JSON.parse(options.body)).toEqual({ source: 'ged', id: 3, decision: 'approuver', motif: '' })
  })
})

// L5 H10 / A17 — la fiche : tout ce qui sert à décider, boutons sous la main.
describe('ApprobationsPage — L5 H10 la fiche', () => {
  const parDefaut = reportingApi.approbationsEnAttente.getMockImplementation()
  const ACHAT = { source: 'demande_libre', id: 9, libelle: 'Achat', demandeur: 'omar', montant: 1200 }
  const FICHE = {
    ...ACHAT,
    complement_possible: true,
    champs: [{ libelle: 'Fournisseur', valeur: 'Atlas' }],
    message: 'Besoin avant lundi.',
    pieces: [{ nom: 'devis.pdf', url: '/f/devis.pdf' }],
    alertes: [],
    historique: [{ quand: '2026-12-30T10:00:00Z', texte: 'Envoyée' }],
    lien: '/achats/9',
  }

  async function ouvrir(ligne = ACHAT, fiche = FICHE) {
    reportingApi.approbationsEnAttente.mockImplementation(() => Promise.resolve(
      { data: { items: [ligne], total: 1 } }))
    reportingApi.ficheApprobation.mockResolvedValueOnce({ data: fiche })
    renderAt('/approbations')
    await userEvent.click(await screen.findByRole('button', { name: ligne.libelle }))
    return screen.findByRole('dialog')
  }

  beforeEach(() => vi.clearAllMocks())
  afterEach(() => {
    vi.useRealTimers()
    reportingApi.approbationsEnAttente.mockImplementation(parDefaut)
  })

  it('champs, alertes, message, pièce, historique, origine et boutons', async () => {
    const boite = await ouvrir()
    await within(boite).findByText('Fournisseur')
    for (const texte of ['Atlas', 'Aucune alerte', 'Envoyée']) {
      expect(boite).toHaveTextContent(texte)
    }
    expect(boite).toHaveTextContent('Besoin avant lundi.')
    expect(within(boite).getByRole('link', { name: /devis\.pdf/ })).toHaveAttribute('href', '/f/devis.pdf')
    expect(within(boite).getByRole('link', { name: 'Voir l’écran d’origine' })).toHaveAttribute('href', '/achats/9')
    for (const nom of ['Approuver', 'Refuser', 'Demander un complément']) {
      expect(within(boite).getByRole('button', { name: nom })).toHaveClass('max-md:min-h-12')
    }
  })

  it('« Demander un complément » envoie le motif', async () => {
    const boite = await ouvrir()
    await userEvent.click(await within(boite).findByRole('button', { name: 'Demander un complément' }))
    await userEvent.type(screen.getByLabelText('Motif du complément demandé'), 'Quel modèle ?')
    await userEvent.click(screen.getByRole('button', { name: 'Demander le complément' }))
    await waitFor(() => expect(reportingApi.complementApprobation).toHaveBeenCalledWith(9, 'Quel modèle ?'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('« Approuver » depuis la fiche : même délai d’annulation', async () => {
    const boite = await ouvrir()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    fireEvent.click(within(boite).getByRole('button', { name: 'Approuver' }))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', { name: 'Annuler' })).toHaveFocus()
    expect(reportingApi.deciderApprobation).not.toHaveBeenCalled()
    await act(() => vi.advanceTimersByTimeAsync(7100))
    expect(reportingApi.deciderApprobation).toHaveBeenCalledWith('demande_libre', 9, 'approuver', '')
  })

  it('sans le droit de décider : la raison, aucun bouton', async () => {
    const bloquee = { ...ACHAT, peut_decider: false, motif_blocage: 'Réservé à Reda.' }
    const boite = await ouvrir(bloquee, { ...FICHE, ...bloquee })
    await within(boite).findByText('Réservé à Reda.')
    expect(within(boite).queryByRole('button', { name: /Approuver|Refuser|complément/ })).toBeNull()
  })

  it('ancien serveur (pas de fiche) : la ligne suffit, sans erreur', async () => {
    reportingApi.approbationsEnAttente.mockImplementation(() => Promise.resolve(
      { data: { items: [ACHAT], total: 1 } }))
    renderAt('/approbations')
    await userEvent.click(await screen.findByRole('button', { name: 'Achat' }))
    const boite = await screen.findByRole('dialog')
    await waitFor(() => expect(reportingApi.ficheApprobation).toHaveBeenCalled())
    expect(boite).toHaveTextContent('omar')
    expect(boite).not.toHaveTextContent('pas visible')
    expect(boite).not.toHaveTextContent('Aucune alerte')
    expect(within(boite).getByRole('button', { name: 'Approuver' })).toBeInTheDocument()
  })
})

// L5 H5 — le suppléant sait qui il remplace ; la délégation a toujours une fin.
describe('ApprobationsPage — L5 H5 suppléant', () => {
  const parDefaut = reportingApi.approbationsEnAttente.getMockImplementation()
  afterEach(() => reportingApi.approbationsEnAttente.mockImplementation(parDefaut))
  const compte = (id) => ({ user: { id }, role: 'responsable', permissions: [] })

  it('bandeau « Vous remplacez … du … au … » pour le suppléant en titre', async () => {
    renderAt('/approbations', '/approbations', compte(2))
    const bandeau = await screen.findByTestId('approbations-remplacement')
    expect(bandeau).toHaveTextContent(/Vous remplacez reda du .+ au .+/)
    expect(bandeau).toHaveTextContent('« au nom de reda »')
  })

  it('le délégant ne voit aucun bandeau', async () => {
    renderAt('/approbations', '/approbations', compte(1))
    await screen.findByText('Règle X')
    expect(screen.queryByTestId('approbations-remplacement')).toBeNull()
  })

  it('« Au nom de … » sur la ligne et sur la fiche', async () => {
    reportingApi.approbationsEnAttente.mockImplementation(() => Promise.resolve({ data: { total: 1,
      items: [{ source: 'workflow', id: 3, libelle: 'Bon 3', au_nom_de: { id: 1, nom: 'Reda' } }] } }))
    renderAt('/approbations', '/approbations', compte(2))
    expect(await screen.findByTestId('approbation-ligne-workflow-3')).toHaveTextContent('Au nom de Reda')
    await userEvent.click(screen.getByRole('button', { name: 'Bon 3' }))
    expect(await screen.findByRole('dialog')).toHaveTextContent('Au nom de Reda')
  })

  it('sans date de fin, la délégation ne peut pas être activée', async () => {
    renderAt('/approbations')
    await userEvent.click(await screen.findByRole('tab', { name: 'Délégations' }))
    await screen.findByTestId('delegation-revoke-5')
    fireEvent.change(document.getElementById('delegation-suppleant'), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText(/^Du/), { target: { value: '2026-11-10' } })
    expect(screen.getByRole('button', { name: 'Activer la délégation' })).toBeDisabled()
    expect(screen.getByText(/Sans date de fin, la délégation ne peut pas être activée/)).toBeInTheDocument()
  })
})

describe('le lien d’une notification ouvre le bon onglet', () => {
  it.each([
    ['/approbations?vue=mes_demandes', 'Mes demandes'],
    ['/approbations?vue=decidees', 'Décidées'],
    ['/approbations?vue=nimporte', /^À décider/],
    ['/approbations', /^À décider/],
  ])('%s', async (url, nom) => {
    renderPage(<ApprobationsPage />, url)
    expect(await screen.findByRole('tab', { name: nom })).toHaveAttribute('aria-selected', 'true')
  })

  it('changer d’onglet reste possible', async () => {
    renderPage(<ApprobationsPage />, '/approbations?vue=mes_demandes')
    await userEvent.click(await screen.findByRole('tab', { name: 'Décidées' }))
    expect(screen.getByRole('tab', { name: 'Décidées' })).toHaveAttribute('aria-selected', 'true')
  })
})
