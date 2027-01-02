import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'

/* NT-19 — la cloche a deux vues. « À faire » s'ouvre d'abord et contient aussi
   les échéances calculées (ex-onglets Activités, Échéances, Financier) ; les
   nouveautés de l'ERP sont dans « Pour information » et ne comptent jamais dans
   la pastille. */

vi.mock('../../api/reportingApi', () => ({
  default: {
    getNotifications: vi.fn(() => Promise.resolve({
      data: {
        total: 3,
        activites_en_retard: [{ id: 1, label: 'Relancer client A', date: '2026-01-01' }],
        garanties_expirantes: [{ id: 2, label: 'Onduleur X', date: '2026-02-01' }],
        factures_impayees: [{ id: 3, label: 'FAC-001', sublabel: '10 000 MAD', overdue: true }],
        contrats_a_renouveler: [],
        visites_dues: [],
      },
    })),
    approbationsEnAttente: vi.fn(() => Promise.resolve({ data: { items: [] } })),
  },
}))
vi.mock('../../api/notificationsApi', () => ({
  default: {
    list: vi.fn(() => Promise.resolve({ data: { results: [] } })),
    unreadCount: vi.fn(() => Promise.resolve({ data: { unread: 0 } })),
    markRead: vi.fn(),
    markAllRead: vi.fn(),
    attentionSummary: vi.fn(() => Promise.resolve({ data: { approbations: 0 } })),
  },
}))
// NTADM19 — la cloche charge paresseusement les annonces produit à
// l'ouverture : on la mocke pour garder ce test hors réseau et déterministe.
vi.mock('../../api/adminopsApi', () => ({
  default: {
    listAnnonces: vi.fn(() => Promise.resolve({ data: { results: [], non_lues: 0 } })),
    marquerAnnonceLue: vi.fn(() => Promise.resolve({ data: {} })),
  },
}))

import NotificationBell from './NotificationBell'
import notificationsApi from '../../api/notificationsApi'
import reportingApi from '../../api/reportingApi'

// ODY27 — la palette/la cloche interrogent desormais la source UNIQUE des
// apps visibles (`useInstalledApps`, ODY1), qui lit le store : un Provider
// Redux minimal est donc necessaire pour monter le composant. Role admin et
// aucun module desactive = toutes les apps visibles, donc AUCUN filtrage :
// les assertions de ce fichier restent celles d'avant ODY27.
const ody27Store = configureStore({
  reducer: { auth: (s = { role: 'admin', permissions: [], modulesDesactives: [], user: null }) => s },
})
function ShellWrapper({ children }) {
  return (
    <Provider store={ody27Store}>
      <MemoryRouter>{children}</MemoryRouter>
    </Provider>
  )
}


function renderBell() {
  return render(
    <ShellWrapper><NotificationBell /></ShellWrapper>,
  )
}

describe('NotificationBell — deux vues (NT-19)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    cleanup()
    localStorage.clear()
    vi.useRealTimers()
  })
  const attendre = () => act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve() })

  it('« À faire » d’abord, échéances calculées comprises, avec leur nombre', async () => {
    renderBell()
    await attendre()
    expect(screen.getByLabelText('Notifications : 3')).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Notifications : 3'))
    await attendre()

    expect(screen.getAllByRole('tab').map((t) => t.textContent))
      .toEqual(['À faire · 3', 'Pour information'])
    for (const ligne of ['Relancer client A', 'Onduleur X', 'FAC-001']) {
      expect(screen.getByText(ligne)).toBeInTheDocument()
    }
    // SEM-10 — des dates lisibles ; le détail d'une facture reste un texte.
    for (const detail of ['01/01/2026', '01/02/2026', '10 000 MAD']) {
      expect(screen.getByText(detail)).toBeInTheDocument()
    }
    // Jamais « rien n'attend » au-dessus de lignes affichées (NOT-05).
    expect(screen.queryByText(/Rien n’attend/)).not.toBeInTheDocument()

    // NT-13 — ouvrir la cloche vide la pastille, et la refermer ne la remet pas.
    fireEvent.click(screen.getByLabelText('Notifications : 0'))
    expect(screen.getByLabelText('Notifications : 0')).toBeInTheDocument()
  })

  it('une information n’est que dans sa vue, et chaque vue vide le dit', async () => {
    notificationsApi.list.mockImplementation(({ vue }) => Promise.resolve({
      data: { results: vue === 'info' ? [{ id: 9, title: 'Devis ouvert', is_action: false, read: false }] : [] },
    }))
    reportingApi.getNotifications.mockResolvedValue({ data: {} })
    renderBell()
    await attendre()
    fireEvent.click(screen.getByRole('button', { name: /Notifications/ }))
    await attendre()
    expect(screen.getByText('Rien n’attend un geste de vous.')).toBeInTheDocument()
    expect(screen.queryByText('Devis ouvert')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: 'Pour information' }))
    expect(screen.getByText('Devis ouvert')).toBeInTheDocument()
    expect(screen.queryByText('Aucune information récente.')).not.toBeInTheDocument()
  })
})
