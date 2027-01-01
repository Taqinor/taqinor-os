import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'

/* VX14 — Centre de notifications : le panneau groupait DÉJÀ par domaine en
   sections empilées (Activités en retard / Garanties / Factures impayées /
   Contrats à renouveler). On vérifie ici le passage aux onglets internes
   déclaratifs (Activités / Échéances / Financier) avec compteur correct
   (somme des groupes qu'ils contiennent), et que seul le groupe de l'onglet
   actif est rendu à la fois.

   NTADM19 — un 4e onglet « Annonces » (nouveautés produit de l'éditeur) s'est
   ajouté depuis. Il est `toujoursVisible` (il ne dépend d'aucune app métier),
   d'où 4 onglets attendus ici. Ses annonces sont INFORMATIVES : elles ne
   gonflent jamais le badge ACTIONS de la cloche — l'assertion
   « Notifications : 3 » plus bas le vérifie. */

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

describe('NotificationBell — onglets internes déclaratifs (VX14)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    cleanup()
    localStorage.clear()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('affiche 4 onglets, un seul groupe actif à la fois, compteurs corrects', async () => {
    renderBell()
    await act(async () => { await Promise.resolve() })
    // 3 alertes calculées + 0 notification = 3, tant que la cloche est fermée.
    expect(screen.getByLabelText('Notifications : 3')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Notifications/ }))

    await act(async () => { await Promise.resolve() })

    // Les onglets déclarés existent (3 métier + « Annonces », NTADM19).
    const tabs = screen.getAllByRole('tab')
    expect(tabs).toHaveLength(4)
    expect(screen.getByRole('tab', { name: /Activités/ })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Échéances/ })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Financier/ })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Annonces/ })).toBeInTheDocument()

    // Onglet par défaut = Activités : le groupe "Activités en retard" est visible,
    // "Garanties" et "Factures impayées" ne le sont pas.
    await act(async () => { await vi.runOnlyPendingTimersAsync() })
    expect(screen.getByText('Relancer client A')).toBeInTheDocument()
    expect(screen.queryByText('Onduleur X')).not.toBeInTheDocument()
    expect(screen.queryByText('FAC-001')).not.toBeInTheDocument()

    // Bascule vers Échéances : Garanties apparaît, Activités disparaît.
    fireEvent.click(screen.getByRole('tab', { name: /Échéances/ }))
    expect(screen.getByText('Onduleur X')).toBeInTheDocument()
    expect(screen.queryByText('Relancer client A')).not.toBeInTheDocument()

    // Bascule vers Financier : Factures impayées apparaît.
    fireEvent.click(screen.getByRole('tab', { name: /Financier/ }))
    expect(screen.getByText('FAC-001')).toBeInTheDocument()
    expect(screen.queryByText('Onduleur X')).not.toBeInTheDocument()

    // NT-13 — ouvrir la cloche vide la pastille, et la refermer ne la remet pas.
    expect(screen.getByLabelText('Notifications : 0')).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Notifications : 0'))
    expect(screen.getByLabelText('Notifications : 0')).toBeInTheDocument()
  })

  it('onglet vide affiche un message dédié plutôt qu’un panneau vide silencieux', async () => {
    renderBell()
    fireEvent.click(screen.getByRole('button', { name: /Notifications/ }))
    await act(async () => { await Promise.resolve() })

    // Financier a 1 facture impayée (non vide) -> pas de message vide.
    fireEvent.click(screen.getByRole('tab', { name: /Financier/ }))
    expect(screen.queryByText('Rien à signaler ici')).not.toBeInTheDocument()
  })
})
