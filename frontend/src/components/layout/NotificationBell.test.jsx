import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'

/* VX204 — `checkUnread()` (sondage léger toutes les 30 s du compteur de
   notifications) n'avait AUCUNE détection de série d'échecs
   (`.catch(() => {})`, silence total). ≥3 échecs consécutifs doivent afficher
   un indicateur discret « Mise à jour interrompue », levé au premier succès. */

vi.mock('../../api/reportingApi', () => ({
  default: {
    getNotifications: vi.fn(() => Promise.resolve({ data: { total: 0 } })),
    approbationsEnAttente: vi.fn(() => Promise.resolve({ data: { items: [] } })),
    deciderApprobation: vi.fn(),
  },
}))
vi.mock('../../api/notificationsApi', () => ({
  default: {
    list: vi.fn(() => Promise.resolve({ data: { results: [] } })),
    unreadCount: vi.fn(),
    markRead: vi.fn(() => Promise.resolve({ data: {} })),
    markUnread: vi.fn(() => Promise.resolve({ data: {} })),
    markAllRead: vi.fn(),
    terminer: vi.fn(() => Promise.resolve({ data: {} })),
    rouvrir: vi.fn(() => Promise.resolve({ data: {} })),
    reporter: vi.fn(() => Promise.resolve({ data: {} })),
    choixDeReport: vi.fn(),
    approbationsAMoi: vi.fn(() => Promise.resolve({ data: [] })),
    marquerVues: vi.fn(() => Promise.resolve({ data: {} })),
    attentionSummary: vi.fn(() => Promise.resolve({ data: { approbations: 0 } })),
  },
}))
vi.mock('../../api/crmApi', () => ({ default: { noterLead: vi.fn() } }))
// NTADM19 — la cloche charge paresseusement les annonces produit à
// l'ouverture : on la mocke pour garder ce test hors réseau et déterministe.
vi.mock('../../api/adminopsApi', () => ({
  default: {
    listAnnonces: vi.fn(() => Promise.resolve({ data: { results: [], non_lues: 0 } })),
    marquerAnnonceLue: vi.fn(() => Promise.resolve({ data: {} })),
  },
}))

import notificationsApi from '../../api/notificationsApi'
import reportingApi from '../../api/reportingApi'
import crmApi from '../../api/crmApi'
import { choisirSon, clesDe } from '../../features/notifications/son'
import NotificationBell from './NotificationBell'
import { annonceArrivee, messageTermine } from './clocheVues'
import NotificationsPage from '../../features/notifications/NotificationsPage'
import { signalerNotificationsRecues } from '../../lib/evenementsNotification'
import * as push from '../../features/pwa/pushSubscribe'
import InvitePush from '../../features/notifications/InvitePush'
import { nombreErreursEmises } from '../../lib/toast'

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

// Le serveur rend chaque vue à part : ces lignes sont celles de « À faire ».
const servir = (lignes) => notificationsApi.list.mockImplementation(
  ({ vue }) => Promise.resolve({ data: { results: vue === 'a_faire' ? lignes : [] } }))

describe('NotificationBell — panne prolongée du sondage léger (VX204)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('affiche « Mise à jour interrompue » après 3 échecs consécutifs, la lève après un succès', async () => {
    notificationsApi.unreadCount.mockRejectedValue(new Error('boom'))
    renderBell()

    // Ouvrir la cloche pour voir le panneau.
    fireEvent.click(screen.getByRole('button', { name: /Notifications/ }))

    // Amorçage immédiat (1er échec) + 2 ticks d'intervalle (30s) => 3 échecs.
    await act(async () => { await Promise.resolve() })
    await act(async () => {
      vi.advanceTimersByTime(30 * 1000)
      await Promise.resolve()
    })
    await act(async () => {
      vi.advanceTimersByTime(30 * 1000)
      await Promise.resolve()
    })

    expect(screen.getByText(/Mise à jour interrompue/)).toBeInTheDocument()

    // Reprise manuelle : un succès lève l'indicateur.
    notificationsApi.unreadCount.mockResolvedValue({ data: { unread: 0 } })
    await act(async () => {
      fireEvent.click(screen.getByText(/Mise à jour interrompue/))
      await Promise.resolve()
    })

    expect(screen.queryByText(/Mise à jour interrompue/)).not.toBeInTheDocument()
  })
})

describe('NotificationBell — sondage du fil rejeté (AERR127)', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('sondage rejeté : le fil reste, jamais Rien à signaler', async () => {
    notificationsApi.unreadCount.mockResolvedValue({ data: { unread: 0 } })
    servir([
      { id: 1, title: 'Devis D-1 accepté', read: true, is_action: true, link: '/a' },
      { id: 2, title: 'Facture F-2 payée', read: true, is_action: true, link: '/b' },
      { id: 3, title: 'Lead L-3 assigné', read: true, is_action: true, link: '/c' },
    ])
    renderBell()
    await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve() })

    notificationsApi.list.mockRejectedValue(new Error('boom'))
    await act(async () => {
      vi.advanceTimersByTime(3 * 60 * 1000)
      for (let i = 0; i < 8; i++) await Promise.resolve()
    })
    fireEvent.click(screen.getByRole('button', { name: /Notifications/ }))
    await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve() })

    expect(screen.getByText('Devis D-1 accepté')).toBeInTheDocument()
    expect(screen.getByText('Facture F-2 payée')).toBeInTheDocument()
    expect(screen.getByText('Lead L-3 assigné')).toBeInTheDocument()
    expect(screen.queryByText('Rien à signaler 🎉')).not.toBeInTheDocument()
  })

  it('deux alertes qui ouvrent la même LISTE restent deux lignes ; même OBJET = une (NT-09)', async () => {
    notificationsApi.unreadCount.mockResolvedValue({ data: { unread: 0 } })
    servir([
      { id: 1, title: 'Câble 6 mm² bas', read: true, is_action: true, link: '/stock' },
      { id: 2, title: 'Disjoncteur bas', read: true, is_action: true, link: '/stock' },
      { id: 3, title: 'Ticket résolu', read: true, is_action: true, link: '/sav?id=9' },
      { id: 4, title: 'Ticket ouvert', read: true, is_action: true, link: '/sav?id=9' },
      { id: 5, title: 'Chraibi attend depuis 5 min', read: true, is_action: true, link: '/crm/leads?lead=7' },
      { id: 6, title: 'Nouveau lead assigné', objet: 'Ghita Chraibi, Tanger', read: true, is_action: true, link: '/crm/leads?lead=7' },
    ])
    renderBell()
    await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve() })
    fireEvent.click(screen.getByRole('button', { name: /Notifications/ }))
    await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve() })

    expect(screen.getByText('Câble 6 mm² bas')).toBeInTheDocument()
    expect(screen.getByText('Disjoncteur bas')).toBeInTheDocument()
    expect(screen.getByText('Ticket résolu')).toBeInTheDocument()
    expect(screen.queryByText('Ticket ouvert')).not.toBeInTheDocument()
    // SEM-16 — la ligne nomme l'autre fait qu'elle réunit : « Terminé » le ferme aussi.
    expect(screen.getByText('Aussi : Ticket ouvert')).toBeInTheDocument()
    // Le lundi à 8 h 45 : le nom entier et la ville restent lisibles.
    expect(screen.getByText('Aussi : Nouveau lead assigné — Ghita Chraibi, Tanger')).toBeInTheDocument()
  })

  it('une ligne dit le dossier, la phrase, l’auteur et l’heure ; un nom arabe reste dans le sens de la ligne (NT-11)', async () => {
    notificationsApi.unreadCount.mockResolvedValue({ data: { unread: 1 } })
    servir([{
      id: 1, title: 'Nouveau lead assigné', read: false, is_action: true, link: '/crm/leads?lead=4',
      objet: 'كريم بناني, Fès', phrase: 'Yassine vous confie ce prospect.',
      auteur_nom: 'Yassine Alami', category: 'ventes',
      created_at: new Date(Date.now() - 28 * 60000).toISOString(),
      retenue_le: '2026-12-30T22:10:00',
    }])
    renderBell()
    await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve() })
    fireEvent.click(screen.getByRole('button', { name: /Notifications/ }))
    await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve() })

    expect(screen.getByText('كريم بناني, Fès')).toHaveAttribute('dir', 'ltr')
    expect(screen.getByText('Yassine vous confie ce prospect.')).toBeInTheDocument()
    expect(screen.getByText('YA')).toBeInTheDocument()
    expect(screen.getByText('il y a 28 min')).toBeInTheDocument()
    expect(screen.getByText(/Reçu pendant vos heures calmes$/)).toBeInTheDocument()
    expect(screen.queryByText('Nouveau lead assigné')).not.toBeInTheDocument()
  })

  it('la ligne montre aussi le texte servi, jamais le titre seul', async () => {
    notificationsApi.unreadCount.mockResolvedValue({ data: { unread: 4 } })
    const l = (id, plus) => ({ id, read: false, is_action: true, link: `/visites/${id}`, ...plus })
    servir([
      l(1, { title: 'Garantie bientôt finie', objet: 'Villa Bennani', body: '\nOnduleur : 12 jours restants.\nAppeler le client.' }),
      l(2, { title: 'Visite à confirmer', objet: 'Karim Alaoui', body: '' }),
      l(3, { title: 'Stock bas', body: 'Disjoncteur 16 A : 2 restants.' }),
      l(4, { title: 'Facture en retard', objet: 'FAC-12', body: 'Facture en retard de 8 jours.' }),
    ])
    renderBell()
    await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve() })
    fireEvent.click(screen.getByRole('button', { name: /Notifications/ }))
    await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve() })
    expect(screen.getByText('Garantie bientôt finie : Onduleur : 12 jours restants. Appeler le client.')).toBeInTheDocument()
    expect(screen.getByText('Visite à confirmer')).toBeInTheDocument()
    expect(screen.getByText('Disjoncteur 16 A : 2 restants.')).toBeInTheDocument()
    expect(screen.getByText('Facture en retard de 8 jours.')).toBeInTheDocument()
  })

  it('« Terminé » sur le rappel d’une tâche ne laisse pas croire la tâche faite', () => {
    expect(messageTermine({ event_type: 'taches_rappel' })).toBe('Rappel rangé. La tâche reste à faire.')
    expect(messageTermine({ event_type: 'visite_a_confirmer' })).toBe('Terminé.')
  })

  it('arrivée depuis un push ou un e-mail : lue, le canal est noté, l’adresse est nettoyée', async () => {
    notificationsApi.unreadCount.mockResolvedValue({ data: { unread: 1 } })
    const Adresse = () => { const l = useLocation(); return <p data-testid="adresse">{l.pathname + l.search + l.hash}</p> }
    render(
      <Provider store={ody27Store}>
        <MemoryRouter initialEntries={['/crm/leads?lead=4&notif=12-13.push#notes']}><NotificationBell /><Adresse /></MemoryRouter>
      </Provider>,
    )
    await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve() })
    expect(screen.getByTestId('adresse')).toHaveTextContent('/crm/leads?lead=4#notes')
    expect(notificationsApi.markRead.mock.calls).toEqual([['12', 'push'], ['13', 'push']])
  })

  it('la pastille ignore les informations, et le compteur suit le geste sans attendre le sondage (NT-13)', async () => {
    notificationsApi.unreadCount.mockResolvedValue(
      { data: { unread: 42, actions: 2, infos: 40, non_vues: 0, a_faire: 2 } })
    notificationsApi.markRead.mockResolvedValue({})
    servir([
      { id: 1, title: 'Ticket confié', read: false, is_action: true, link: '/sav?id=1' },
      { id: 2, title: 'Visite à valider', read: false, is_action: true, link: '/visites/2' },
    ])
    renderBell()
    await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve() })
    fireEvent.click(screen.getByLabelText('Notifications : 0'))
    await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve() })

    expect(screen.getByRole('tab', { name: 'À faire · 2' })).toBeInTheDocument()
    await act(async () => {
      const lu = screen.getAllByRole('button', { name: 'Marquer comme lu' })[0]
      expect(lu).toHaveTextContent('Marquer comme lu') // écrit, pas une icône à deviner
      fireEvent.click(lu)
      for (let i = 0; i < 4; i++) await Promise.resolve()
    })
    expect(screen.getAllByLabelText('Non lue')).toHaveLength(1)
  })

  it('« Régler » est un bouton à part : la ligne ouvre la fiche, jamais les réglages (NT-14)', async () => {
    notificationsApi.unreadCount.mockResolvedValue({ data: { unread: 0 } })
    servir([
      { id: 1, title: 'Lead assigné', read: true, is_action: true, link: '/crm/leads?lead=4', event_type: 'lead_assigned' },
    ])
    renderBell()
    await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve() })
    fireEvent.click(screen.getByRole('button', { name: /Notifications/ }))
    await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve() })

    const ouvrir = screen.getByText('Lead assigné').closest('button')
    const regler = screen.getByRole('button', { name: 'Régler' })
    expect(ouvrir.contains(regler)).toBe(false)
    expect(regler.parentElement.closest('button')).toBeNull()
  })

  it('panne au premier chargement : la pastille ne dit pas 0, « Réessayer » relit la liste (NT-23)', async () => {
    notificationsApi.unreadCount.mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue({ data: { unread: 0 } })
    notificationsApi.list.mockRejectedValueOnce(new Error('boom'))
    renderBell()
    fireEvent.click(screen.getByRole('button', { name: /Notifications/ }))
    await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve() })

    const cloche = screen.getByRole('button', { name: 'Notifications : compte indisponible' })
    expect(cloche).toHaveTextContent('!')
    expect(screen.getByRole('alert')).toHaveTextContent('Vos notifications ne sont pas perdues.')
    expect(screen.queryByText('Vous êtes à jour')).not.toBeInTheDocument()

    servir([])
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await act(async () => { for (let i = 0; i < 12; i++) await Promise.resolve() })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText('Vous êtes à jour')).toBeInTheDocument()
    expect(cloche).toHaveAccessibleName('Notifications : 0')
  })
})

describe('NotificationBell — gestes d’une ligne « À faire » (NT-20)', () => {
  const attendre = () => act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve() })
  const deux = [
    { id: 1, title: 'Ticket confié', read: false, is_action: true, link: '/sav?id=1' },
    { id: 2, title: 'Visite à valider', read: true, is_action: true, link: '/visites/2' },
    // SEM-13 — même fiche : une seule ligne, donc une seule au compte.
    { id: 3, title: 'Visite demandée', read: true, is_action: true, link: '/visites/2' },
  ]
  beforeEach(async () => {
    vi.useFakeTimers()
    notificationsApi.unreadCount.mockResolvedValue(
      { data: { unread: 1, actions: 1, infos: 0, non_vues: 1, a_faire: 2 } })
    servir(deux)
    renderBell()
    await attendre()
    fireEvent.click(screen.getByRole('button', { name: /Notifications/ }))
    await attendre()
  })
  afterEach(() => { cleanup(); vi.useRealTimers() })

  it('« Terminé » retire la ligne tout de suite ; refusé par le serveur, elle revient', async () => {
    notificationsApi.terminer.mockResolvedValueOnce({ data: {} })
    fireEvent.click(screen.getAllByRole('button', { name: 'Terminé' })[0])
    expect(screen.queryByText('Ticket confié')).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'À faire · 1' })).toBeInTheDocument()
    await attendre()
    expect(notificationsApi.terminer).toHaveBeenCalledWith(1)

    notificationsApi.terminer.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce({ data: {} })
    fireEvent.click(screen.getByRole('button', { name: 'Terminé' }))
    expect(screen.queryByText('Visite à valider')).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'À faire' })).toBeInTheDocument()
    await attendre()
    expect(screen.getByText('Visite à valider')).toBeInTheDocument()
  })

  it('« Reporter » offre les heures du serveur et envoie le choix', async () => {
    notificationsApi.choixDeReport.mockResolvedValue({ data: [
      { report: 'demain', libelle: 'Demain', quand: '2027-01-05T08:30:00+01:00' }] })
    fireEvent.click(screen.getAllByRole('button', { name: 'Reporter' })[0])
    await attendre()
    fireEvent.click(screen.getByRole('button', { name: /^Demain/ }))
    expect(screen.queryByText('Ticket confié')).not.toBeInTheDocument()
    await attendre()
    expect(notificationsApi.reporter).toHaveBeenCalledWith(1, 'demain')
  })

  it('un clic dans le message « Annuler » laisse la cloche ouverte, un clic ailleurs la ferme', () => {
    const message = document.createElement('div')
    message.setAttribute('data-sonner-toaster', '')
    document.body.appendChild(message)
    fireEvent.mouseDown(message)
    expect(screen.getByText('Ticket confié')).toBeInTheDocument()
    message.remove()
    fireEvent.mouseDown(document.body)
    expect(screen.queryByText('Ticket confié')).not.toBeInTheDocument()
  })

  it('le voile du téléphone ferme la cloche, le panneau non', () => {
    fireEvent.mouseDown(screen.getByRole('dialog'))
    expect(screen.getByText('Ticket confié')).toBeInTheDocument()
    fireEvent.mouseDown(screen.getByRole('dialog').parentElement)
    expect(screen.queryByText('Ticket confié')).not.toBeInTheDocument()
  })

  it('« Marquer comme lu » vaut pour toutes les notifications du dossier réuni', async () => {
    notificationsApi.markRead.mockReset().mockResolvedValue({ data: {} })
    servir(deux.map((n) => ({ ...n, read: false })))
    cleanup()
    renderBell()
    await attendre()
    fireEvent.click(screen.getByRole('button', { name: /Notifications/ }))
    await attendre()
    fireEvent.click(screen.getAllByRole('button', { name: 'Marquer comme lu' })[1])
    await attendre()
    expect(notificationsApi.markRead.mock.calls.map(([id]) => id).sort()).toEqual([2, 3])
    expect(screen.getAllByRole('button', { name: 'Marquer non lu' })).toHaveLength(1)
  })

  it('une arrivée attend qu’on la demande, aucune ligne ne bouge (NT-35)', async () => {
    const neuve = { id: 3, title: 'Lead confié', read: false, is_action: true, link: '/crm/leads?lead=3', created_at: '2027-01-02T09:00:00Z' }
    servir([neuve, ...deux])
    notificationsApi.unreadCount.mockResolvedValue(
      { data: { unread: 2, actions: 2, infos: 0, non_vues: 1, a_faire: 3 } })
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000) })
    await attendre()
    expect(screen.queryByText('Lead confié')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '1 nouvelle · Afficher' }))
    expect(screen.getByText('Lead confié')).toBeInTheDocument()
    expect(screen.getByText('Ticket confié')).toBeInTheDocument()
  })

  it('un client à rappeler, même lu, reste au-dessus de ce qui arrive (L1)', async () => {
    const rappel = { id: 1, title: 'Rappel demandé', read: true, en_tete: true, is_action: true,
      link: '/crm/leads?lead=1', created_at: '2026-12-20T09:00:00Z' }
    const neuve = { id: 30, title: 'Lead confié', read: false, is_action: true, link: '/crm/leads?lead=3', created_at: '2027-01-02T09:00:00Z' }
    servir([rappel, neuve, ...deux])
    notificationsApi.unreadCount.mockResolvedValue({ data: { unread: 4, actions: 4, non_vues: 1, a_faire: 4 } })
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000) })
    await attendre()
    fireEvent.click(screen.getByRole('button', { name: '2 nouvelles · Afficher' }))
    expect(within(screen.getByRole('region', { name: 'À rappeler' })).getByText('Rappel demandé')).toBeInTheDocument()
    const titres = [...document.querySelectorAll('.nb-section')].map((t) => t.textContent)
    expect(titres.slice(0, 2)).toEqual(['À rappeler', 'Nouveau'])
  })

  it('une information n’émet pas de son, l’urgent oui, sauf si la personne l’a coupé (NT-54)', async () => {
    const jouer = vi.fn()
    const noeud = () => ({ connect: vi.fn(), start: jouer, stop: vi.fn(), frequency: {},
      gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() } })
    vi.stubGlobal('AudioContext', class { createOscillator = noeud; createGain = noeud })
    const arriver = async (id, severity) => {
      servir([{ id, title: `L${id}`, read: false, severity, created_at: '2027-01-02T09:00:00Z' }, ...deux])
      notificationsApi.unreadCount.mockResolvedValue({ data: { unread: id, a_faire: id } })
      await act(async () => { await vi.advanceTimersByTimeAsync(30_000) })
      await attendre()
    }
    await arriver(10, 'info')
    expect(jouer).not.toHaveBeenCalled()
    await arriver(11, 'critique')
    expect(jouer).toHaveBeenCalledTimes(1)
    choisirSon(false)
    await arriver(12, 'critique')
    expect(jouer).toHaveBeenCalledTimes(1)
    choisirSon(true)
    vi.unstubAllGlobals()
  })

  it('Échap ferme la cloche et rend le focus à son bouton (NT-37)', () => {
    expect(screen.getByRole('dialog', { name: 'Notifications' })).toBeInTheDocument()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Notifications/ })).toHaveFocus()
  })

  it('« Non lues seulement » ne garde que les non lues', () => {
    fireEvent.click(screen.getByLabelText('Non lues seulement'))
    expect(screen.getByText('Ticket confié')).toBeInTheDocument()
    expect(screen.queryByText('Visite à valider')).not.toBeInTheDocument()
  })
})

describe('NotificationBell — traiter depuis la ligne (NT-21)', () => {
  const attendre = () => act(async () => { for (let i = 0; i < 12; i++) await Promise.resolve() })
  const ouvrir = async () => {
    renderBell()
    await attendre()
    fireEvent.click(screen.getByRole('button', { name: /^Notifications/ }))
    await attendre()
  }
  beforeEach(() => {
    vi.useFakeTimers()
    notificationsApi.unreadCount.mockResolvedValue({ data: { unread: 0 } })
    servir([])
  })
  afterEach(() => { cleanup(); vi.useRealTimers() })

  it('une approbation se refuse avec son motif ; un refus du serveur garde la saisie', async () => {
    notificationsApi.attentionSummary.mockResolvedValue({ data: { approbations: 1 } })
    notificationsApi.approbationsAMoi.mockResolvedValue({ data: [
      { source: 'installations', id: 7, libelle: 'Réquisition DA-7', demandeur: 'Hamza', montant: null }] })
    reportingApi.deciderApprobation.mockRejectedValueOnce({ response: { status: 403, data: { detail: 'Accès refusé.' } } })
    await ouvrir()
    fireEvent.click(screen.getByRole('button', { name: 'Refuser' }))
    const motif = screen.getByLabelText('Motif du refus')
    expect(screen.getByRole('button', { name: 'Refuser' })).toBeDisabled()
    fireEvent.change(motif, { target: { value: 'Doublon' } })
    fireEvent.click(screen.getByRole('button', { name: 'Refuser' }))
    await attendre()
    expect(motif).toHaveValue('Doublon')

    reportingApi.deciderApprobation.mockResolvedValueOnce({ data: {} })
    fireEvent.click(screen.getByRole('button', { name: 'Refuser' }))
    await attendre()
    expect(reportingApi.deciderApprobation).toHaveBeenLastCalledWith('installations', 7, 'refuser', 'Doublon')
    expect(screen.queryByText('Réquisition DA-7')).not.toBeInTheDocument()
    notificationsApi.attentionSummary.mockResolvedValue({ data: { approbations: 0 } })
  })

  it('un refus que le serveur explique ne se redit pas ; un échec muet se dit une fois', async () => {
    const reporterLeTicket = async (statut) => {
      // Deux notifications de la même fiche : un seul refus, aucune à moitié reportée.
      servir([1, 2].map((id) => ({ id, title: `Ticket ${id}`, read: false, is_action: true, link: '/sav?id=9' })))
      notificationsApi.choixDeReport.mockResolvedValue({ data: [
        { report: 'semaine', libelle: 'La semaine prochaine', quand: '2027-01-11T08:30:00+01:00' }] })
      notificationsApi.reporter.mockClear()
      notificationsApi.reporter.mockRejectedValueOnce({ response: { status: statut, data: {} } })
      const avant = nombreErreursEmises()
      await ouvrir()
      fireEvent.click(screen.getByRole('button', { name: 'Reporter' }))
      await attendre()
      fireEvent.click(screen.getByRole('button', { name: /La semaine prochaine/ }))
      await attendre()
      expect(notificationsApi.reporter).toHaveBeenCalledTimes(1)
      expect(screen.getByText('Ticket 1')).toBeInTheDocument()
      cleanup()
      return nombreErreursEmises() - avant
    }
    expect(await reporterLeTicket(409)).toBe(0) // `api/axios.js` a montré la phrase du serveur
    expect(await reporterLeTicket(404)).toBe(1)
  })

  it('on répond à une citation sur la fiche du prospect, sans quitter la page', async () => {
    servir([{ id: 3, title: 'Cité', event_type: 'chat_mention', read: false, is_action: true,
      link: '/crm/leads?lead=12', auteur_nom: 'Nadia Alami', auteur_compte: 'nadia' }])
    crmApi.noterLead.mockResolvedValue({ data: {} })
    await ouvrir()
    fireEvent.click(screen.getByRole('button', { name: 'Répondre' }))
    fireEvent.change(screen.getByLabelText('Votre réponse à Nadia Alami, sur la fiche'), { target: { value: 'Je le rappelle.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer' }))
    await vi.waitFor(() => expect(crmApi.noterLead).toHaveBeenCalledWith('12', '@nadia Je le rappelle.'))
    await attendre()
    expect(screen.queryByText('Cité')).not.toBeInTheDocument()
  })
})

describe('L’invite de la cloche abonne vraiment l’appareil (NT-29)', () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks() })

  it('« Réactiver » refait l’abonnement, puis l’invite disparaît', async () => {
    vi.spyOn(push, 'pushSupported').mockReturnValue(true)
    vi.spyOn(push, 'lireCanaux').mockResolvedValue({ push: 'perdu' })
    const abonner = vi.spyOn(push, 'subscribeToPush').mockResolvedValue({ ok: true })
    render(<InvitePush />)
    fireEvent.click(await screen.findByRole('button', { name: 'Réactiver' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Réactiver' })).toBeNull())
    expect(abonner).toHaveBeenCalledTimes(1)
  })
})

describe('La cloche sans souris ni écran (NT-37)', () => {
  const lignes = [
    { id: 9, title: 'Lead confié', objet: 'Villa Alaoui', phrase: 'Salma vous confie ce prospect.', read: false, is_action: true, created_at: '2027-01-02T09:00:00Z', link: '/crm/leads?lead=9' },
    { id: 8, title: 'Ticket ouvert', read: false, is_action: true, created_at: '2027-01-01T09:00:00Z', link: '/sav?id=8' },
    { id: 7, title: 'Stock bas', read: false, is_action: true, created_at: '2026-12-31T09:00:00Z', link: '/stock' },
  ]
  const ouvrir = async () => {
    vi.clearAllMocks()
    notificationsApi.unreadCount.mockResolvedValue({ data: { unread: 3, actions: 3, infos: 0, a_faire: 3 } })
    notificationsApi.choixDeReport.mockResolvedValue({ data: [{ report: 'demain', libelle: 'Demain', quand: '2027-01-03T08:30:00Z' }] })
    servir(lignes)
    renderBell()
    await waitFor(() => expect(notificationsApi.list).toHaveBeenCalled())
    fireEvent.click(screen.getByRole('button', { name: /Notifications/ }))
    await screen.findByText('Villa Alaoui')
  }
  const presser = (nom, rang = 0) => {
    const bouton = screen.getAllByRole('button', { name: nom })[rang]
    bouton.focus()
    fireEvent.keyDown(bouton, { key: 'Enter' })
    fireEvent.click(bouton)
  }
  const surLigne = (id) => waitFor(() => expect(
    document.activeElement.closest('[data-ligne]')?.dataset.ligne).toBe(id))
  afterEach(cleanup)

  it('ouverte, la cloche prend le focus ; « Fermer » le rend à son bouton', async () => {
    await ouvrir()
    expect(screen.getByRole('dialog', { name: 'Notifications' })).toHaveFocus()
    presser('Fermer')
    await waitFor(() => expect(screen.getByRole('button', { name: /Notifications/ })).toHaveFocus())
  })

  it('« Terminé » puis « Reporter » : le focus va à la ligne qui prend la place', async () => {
    await ouvrir()
    presser('Terminé')
    await surLigne('8')
    presser('Reporter')
    await waitFor(() => expect(screen.getByRole('button', { name: /Demain/ })).toHaveFocus())
    presser(/Demain/)
    await surLigne('7')
  })

  it('« Marquer comme lu » garde la même ligne ; à la souris, rien ne bouge', async () => {
    await ouvrir()
    presser('Marquer comme lu', 1)
    await surLigne('8')
    const bouton = screen.getAllByRole('button', { name: 'Terminé' })[0]
    fireEvent.pointerDown(bouton)
    bouton.focus()
    fireEvent.click(bouton)
    await waitFor(() => expect(screen.queryByText('Villa Alaoui')).toBeNull())
    expect(document.body).toHaveFocus()
  })

  it('chaque ligne a son nom, et l’onglet désigne la liste qu’il montre', async () => {
    await ouvrir()
    expect(screen.getByRole('group', { name: 'Villa Alaoui' })).toHaveAttribute('data-ligne', '9')
    const onglet = screen.getByRole('tab', { name: /À faire/ })
    expect(onglet).toHaveAttribute('aria-controls', screen.getByRole('tabpanel', { name: /À faire/ }).id)
    fireEvent.keyDown(onglet, { key: 'End' })
    expect(screen.getByRole('tab', { name: /Pour information/ })).toHaveFocus()
    fireEvent.keyDown(document.activeElement, { key: 'Home' })
    expect(screen.getByRole('tab', { name: /À faire/ })).toHaveFocus()
  })

  it('l’arrivée dit le dossier et la phrase ; à plusieurs, leur nombre', () => {
    expect(annonceArrivee(lignes, clesDe(lignes.slice(1)))).toEqual(
      ['Nouvelle notification', { description: 'Villa Alaoui : Salma vous confie ce prospect.' }])
    expect(annonceArrivee(lignes, clesDe([]))).toEqual(['3 nouvelles notifications'])
    expect(annonceArrivee([], null)).toEqual(['Nouvelle notification'])
  })
})

describe('La page « Toutes les notifications » (NT-34 à NT-36)', () => {
  const lignes = [
    { id: 13, title: 'Visite à valider', read: false, is_action: true, created_at: '2027-01-03T09:00:00Z', link: '/visites/3' },
    { id: 12, title: 'Ticket confié', read: false, is_action: true, created_at: '2027-01-02T09:00:00Z', link: '/sav?id=2' },
    { id: 11, title: 'Lead confié', read: false, is_action: true, created_at: '2027-01-01T09:00:00Z', link: '/crm/leads?lead=1' },
  ]
  const ouvrir = async () => {
    vi.clearAllMocks()
    notificationsApi.unreadCount.mockResolvedValue({ data: { a_faire: 3, infos: 0 } })
    notificationsApi.list.mockImplementation(({ avant, vue }) => Promise.resolve({
      data: vue !== 'a_faire' ? { results: [], next: null }
        : avant ? { results: [{ ...lignes[2], id: 1, title: 'Il y a un mois', created_at: '2026-12-01T09:00:00Z', link: '' }], next: null }
          : { results: lignes, next: 'suite' } }))
    render(<ShellWrapper><NotificationsPage /></ShellWrapper>)
    await screen.findByText('Visite à valider')
  }
  const touche = (key) => fireEvent.keyDown(document.activeElement, { key })
  const courante = () => document.activeElement.closest('[data-ligne]')?.dataset.ligne
  afterEach(cleanup)

  it('« Voir les plus anciennes » repart de la dernière ligne lue', async () => {
    await ouvrir()
    fireEvent.click(screen.getByRole('button', { name: 'Voir les plus anciennes' }))
    expect(await screen.findByText('Il y a un mois')).toBeInTheDocument()
    expect(notificationsApi.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ vue: 'a_faire', avant: 11 }), { suppressErrorToast: false })
    expect(screen.queryByRole('button', { name: 'Voir les plus anciennes' })).toBeNull()
  })

  it('« Reportées » dit quand la ligne revient et annule le report', async () => {
    await ouvrir()
    notificationsApi.list.mockImplementation(({ vue }) => Promise.resolve({ data: { next: null, results: vue === 'reportees'
      ? [{ ...lignes[0], title: 'Visite reportée', programmee_pour: new Date(2027, 0, 4, 8, 30).toISOString() }] : [] } }))
    fireEvent.click(screen.getByRole('tab', { name: 'Reportées' }))
    expect(await screen.findByText(/Reportée : retour/)).toHaveTextContent(/8 h 30|4 janv/)
    expect(screen.queryByRole('button', { name: 'Terminé' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Annuler le report' }))
    await waitFor(() => expect(notificationsApi.rouvrir).toHaveBeenCalledWith(lignes[0].id))
    expect(screen.queryByText('Visite reportée')).toBeNull()
  })

  it('J, K, E, U et Z : la liste se traite sans souris, et Z annule', async () => {
    await ouvrir()
    touche('j'); touche('j')
    expect(courante()).toBe('12')
    touche('e')
    await waitFor(() => expect(screen.queryByText('Ticket confié')).toBeNull())
    expect(notificationsApi.terminer).toHaveBeenCalledWith(12)
    expect(courante()).toBe('11')
    touche('u')
    await waitFor(() => expect(notificationsApi.markRead).toHaveBeenCalledWith(11))
    expect(courante()).toBe('11')
    await waitFor(() => { touche('z'); expect(notificationsApi.markUnread).toHaveBeenCalledWith(11) })
    touche('z')
    expect(await screen.findByText('Ticket confié')).toBeInTheDocument()
    expect(notificationsApi.rouvrir).toHaveBeenCalledWith(12)
    // Dans la recherche, une lettre est du texte.
    notificationsApi.terminer.mockClear()
    screen.getByRole('searchbox').focus()
    touche('e')
    expect(notificationsApi.terminer).not.toHaveBeenCalled()
  })

  it('une touche pressée dès que la ligne apparaît la vise bien (SEM-14)', async () => {
    const guet = new MutationObserver(() => {
      const ligne = document.querySelector('[data-ligne="13"] .nb-ligne-ouvrir')
      if (!ligne) return
      guet.disconnect()
      ligne.focus()
      touche('u')
    })
    guet.observe(document.body, { childList: true, subtree: true })
    await ouvrir()
    await waitFor(() => expect(notificationsApi.markRead).toHaveBeenCalledWith(13))
  })

  it('la densité choisie tient après rechargement (NT-56)', async () => {
    await ouvrir()
    fireEvent.click(screen.getByRole('radio', { name: 'Compact' }))
    cleanup()
    await ouvrir()
    expect(screen.getByRole('radio', { name: 'Compact' })).toBeChecked()
    expect(screen.getByText('Visite à valider').closest('.nl-compact')).not.toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: 'Confort' }))
  })

  it('une arrivée n’entre qu’à la demande', async () => {
    await ouvrir()
    notificationsApi.list.mockResolvedValue({ data: { results: [
      { id: 20, title: 'Arrivée à l’instant', read: false, is_action: true, created_at: '2027-01-04T09:00:00Z' }, ...lignes], next: null } })
    act(() => signalerNotificationsRecues([]))
    const afficher = await screen.findByRole('button', { name: '1 nouvelle · Afficher' })
    expect(screen.queryByText('Arrivée à l’instant')).toBeNull()
    fireEvent.click(afficher)
    expect(screen.getByText('Arrivée à l’instant')).toBeInTheDocument()
  })

  it('un client à rappeler reste en tête, arrivées et suite comprises (L1)', async () => {
    const rappel = { id: 2, title: 'Rappel demandé', read: true, en_tete: true, is_action: true, created_at: '2026-11-02T09:00:00Z' }
    await ouvrir()
    notificationsApi.list.mockResolvedValue({ data: { results: [rappel], next: null } })
    fireEvent.click(screen.getByRole('button', { name: 'Voir les plus anciennes' }))
    await screen.findByText('Rappel demandé')
    expect([...document.querySelectorAll('.nb-section')].map((t) => t.textContent)[0]).toBe('À rappeler')
    expect(document.querySelector('[data-ligne]').textContent).toContain('Rappel demandé')
  })
})
