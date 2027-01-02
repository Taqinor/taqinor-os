import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, within, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'
import { mockMatchMedia } from '../../test/matchMedia'
import { ConfirmProvider } from '../../providers/ConfirmProvider'
import savApi from '../../api/savApi'
import api from '../../api/axios'
import { toast } from '../../ui'
import installationsApi from '../../api/installationsApi'

// ADRG22 — doublures réseau de la fiche et de la liste (aucun effet sur les
// briques de présentation testées plus bas, qui n'appellent aucune API).
vi.mock('../../features/sav/store/ticketsSlice', async (io) => ({
  ...(await import('./__tests__/ticketDetailMocks.js')).ticketsSliceMock(await io()),
  fetchTickets: () => ({ type: 'sav/fetchTickets/noop' }),
}))
vi.mock('../../api/savApi', async () => (await import('./__tests__/ticketDetailMocks.js')).savApiMock())
vi.mock('../../api/axios', async () => (await import('./__tests__/ticketDetailMocks.js')).axiosMock())
vi.mock('../../api/installationsApi', async () => (await import('./__tests__/ticketDetailMocks.js')).installationsApiMock())
// XS-S1 — clients proposés par la recherche de la fenêtre « Nouveau ticket ».
vi.mock('../../features/crm/rechercheEntreprises', async (io) => ({
  ...(await io()),
  rechercherClients: () => Promise.resolve([
    { value: 7, label: 'Client Sept' }, { value: 8, label: 'Client Huit' }]),
}))

import TicketsPage, { KanbanColumn } from './TicketsPage.jsx'
import { appliquerLot } from '../../components/sav/actionsLotTickets'
import { FileMessages } from '../../components/sav/MessageClient.jsx'
import { TicketDetail } from '../../components/sav/TicketDetail.jsx'
import {
  StatutPill,
  PrioriteBadge,
  TicketSlaBadge,
  TicketSlaEcheanceChip,
  TicketPremiereReponseChip,
  TicketDelai,
} from '../../components/sav/TicketBadges.jsx'
import {
  TICKET_STATUSES,
  TICKET_STATUS_LABELS,
  TICKET_PRIORITE_LABELS,
} from '../../features/sav/ticketStatuses'

/* J144 — refonte SAV : les écrans tickets passent à StatusPill + DataTable, avec
   états vide / chargement et passe mobile. Ces tests verrouillent les briques de
   présentation (ton de statut, badge SLA, colonne Kanban) qui encodent cette
   refonte — la couleur n'est jamais le seul signal : le LIBELLÉ reste toujours. */

// XS-B3 — un état se lit par le mot, l'icône ET la couleur (jetons partagés).
const CLASSE_TON = {
  nouveau: 'bg-muted', planifie: 'text-info', en_cours: 'text-warning-text',
  resolu: 'text-success-text', cloture: 'bg-muted',
}

describe('StatutPill (J144 — statut ticket → ton + libellé FR)', () => {
  it('XS-B3 — chaque statut : mot FR, icône et ton (clôturé en gris)', () => {
    const icones = new Set()
    for (const k of TICKET_STATUSES) {
      const { container, unmount } = render(<StatutPill statut={k} />)
      // Libellé FR visible (jamais la clé brute).
      expect(screen.getByText(TICKET_STATUS_LABELS[k])).toBeInTheDocument()
      expect(container.firstChild.className).toContain(CLASSE_TON[k])
      expect(container.firstChild.className).not.toMatch(/destructive/)
      icones.add(container.querySelector('svg')?.getAttribute('class'))
      unmount()
    }
    expect(icones.size).toBe(TICKET_STATUSES.length)
  })

  it('statut inconnu → ton neutre (jamais une erreur)', () => {
    const { container } = render(<StatutPill statut="zzz" />)
    expect(container.firstChild.className).toContain('bg-muted')
  })
})

describe('PrioriteBadge (J144)', () => {
  it('XS-B3 — la priorité se lit par un signe propre, jamais en rouge', () => {
    const signes = new Set()
    for (const k of Object.keys(TICKET_PRIORITE_LABELS)) {
      const { container, unmount } = render(<PrioriteBadge value={k} />)
      expect(container.firstChild.className).not.toMatch(/destructive/)
      signes.add(container.querySelector('svg')?.getAttribute('class'))
      unmount()
    }
    expect(signes.size).toBe(Object.keys(TICKET_PRIORITE_LABELS).length)
  })

  it('affiche le libellé FR de la priorité', () => {
    render(<PrioriteBadge value="urgente" />)
    expect(screen.getByText(TICKET_PRIORITE_LABELS.urgente)).toBeInTheDocument()
  })

  it('chaque priorité connue rend son libellé FR', () => {
    for (const k of Object.keys(TICKET_PRIORITE_LABELS)) {
      const { unmount } = render(<PrioriteBadge value={k} />)
      expect(screen.getByText(TICKET_PRIORITE_LABELS[k])).toBeInTheDocument()
      unmount()
    }
  })
})

describe('TicketSlaBadge (J144 — âge SLA, calculé à la lecture)', () => {
  const openTicket = {
    statut: 'nouveau',
    priorite: 'normale',
    annule: false,
    date_ouverture: '2000-01-01', // très ancien → forcément ouvert depuis N j
  }

  it('affiche « ouvert depuis X j » pour un ticket ouvert', () => {
    render(<TicketSlaBadge ticket={openTicket} />)
    expect(screen.getByText(/ouvert depuis/i)).toBeInTheDocument()
  })

  it('ne rend rien pour un ticket clôturé', () => {
    const { container } = render(
      <TicketSlaBadge ticket={{ ...openTicket, statut: 'cloture' }} />,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('ne rend rien pour un ticket annulé', () => {
    const { container } = render(
      <TicketSlaBadge ticket={{ ...openTicket, annule: true }} />,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('ne rend rien sans date exploitable', () => {
    const { container } = render(
      <TicketSlaBadge ticket={{ statut: 'nouveau', priorite: 'normale', annule: false }} />,
    )
    expect(container).toBeEmptyDOMElement()
  })
})

/* APX30 — les DEUX horloges SLA rendues. Les dates sont calculées à partir
   d'un « aujourd'hui » lu au moment du test (jamais une date figée dans le
   futur qui périmerait) : c'est l'écart en jours qui est vérifié, pas une
   chaîne de date absolue. */
describe('TicketSlaEcheanceChip (APX30 — échéance de résolution)', () => {
  const dansNJours = (n) => {
    const d = new Date()
    d.setDate(d.getDate() + n)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  const ouvert = { statut: 'en_cours', priorite: 'normale', annule: false }

  it('ne rend rien quand la société n’a pas activé le SLA (aucune échéance)', () => {
    const { container } = render(<TicketSlaEcheanceChip ticket={ouvert} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('annonce le délai restant sur un ticket ouvert dans les temps', () => {
    render(<TicketSlaEcheanceChip ticket={{ ...ouvert, sla_due_at: dansNJours(3) }} />)
    expect(screen.getByText(/à résoudre sous 3 j/i)).toBeInTheDocument()
  })

  it('dit « aujourd’hui » le jour de l’échéance', () => {
    render(<TicketSlaEcheanceChip ticket={{ ...ouvert, sla_due_at: dansNJours(0) }} />)
    expect(screen.getByText(/à résoudre aujourd'hui/i)).toBeInTheDocument()
  })

  it('passe en dépassement avec le nombre de jours de retard', () => {
    render(<TicketSlaEcheanceChip ticket={{ ...ouvert, sla_due_at: dansNJours(-2) }} />)
    expect(screen.getByText(/En retard de 2 j/)).toBeInTheDocument()
  })

  it('GARDE la marque « Hors délai » après résolution (traçabilité)', () => {
    render(
      <TicketSlaEcheanceChip
        ticket={{ ...ouvert, statut: 'resolu', sla_due_at: dansNJours(-9), sla_breach: true }}
      />,
    )
    expect(screen.getByText(/Hors délai/)).toBeInTheDocument()
  })

  it('ne marque JAMAIS un ticket résolu dans les temps', () => {
    const { container } = render(
      <TicketSlaEcheanceChip
        ticket={{ ...ouvert, statut: 'resolu', sla_due_at: dansNJours(-9), sla_breach: false }}
      />,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('une pause client (XSAV5) décale l’échéance au lieu de compter un retard', () => {
    render(
      <TicketSlaEcheanceChip
        ticket={{
          ...ouvert,
          sla_due_at: dansNJours(-4),
          sla_due_at_effectif: dansNJours(3),
          en_attente_client: true,
        }}
      />,
    )
    expect(screen.getByText(/en pause/i)).toBeInTheDocument()
    expect(screen.queryByText(/En retard/)).toBeNull()
  })
})

describe('TicketPremiereReponseChip (APX30 — l’autre horloge)', () => {
  const ouvert = { statut: 'nouveau', priorite: 'normale', annule: false }

  it('réclame la 1ʳᵉ réponse tant qu’elle n’est pas posée', () => {
    render(<TicketPremiereReponseChip ticket={ouvert} />)
    expect(screen.getByText(/1ʳᵉ réponse à faire/i)).toBeInTheDocument()
  })

  it('disparaît dès que la 1ʳᵉ réponse est enregistrée', () => {
    const { container } = render(
      <TicketPremiereReponseChip
        ticket={{ ...ouvert, date_premiere_reponse: '2026-07-31T09:00:00Z' }}
      />,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('ne réclame rien sur un ticket fermé ou annulé', () => {
    for (const t of [{ ...ouvert, statut: 'cloture' }, { ...ouvert, annule: true }]) {
      const { container } = render(<TicketPremiereReponseChip ticket={t} />)
      expect(container).toBeEmptyDOMElement()
    }
  })
})

describe('KanbanColumn (J144 — vue Kanban par statut)', () => {
  const tickets = [
    { id: 1, reference: 'SAV-001', client_nom: 'ACME', priorite: 'haute', statut: 'nouveau' },
    { id: 2, reference: 'SAV-002', client_nom: 'Globex', priorite: 'basse', statut: 'nouveau' },
  ]

  it('rend le libellé FR du statut en en-tête et le compte des cartes', () => {
    render(<KanbanColumn statut="nouveau" tickets={tickets} onSelect={() => {}} />)
    expect(screen.getByText(TICKET_STATUS_LABELS.nouveau)).toBeInTheDocument()
    expect(screen.getByText('2')).toBeInTheDocument()
    expect(screen.getByText('SAV-001')).toBeInTheDocument()
    expect(screen.getByText('SAV-002')).toBeInTheDocument()
  })

  it('affiche un « — » quand la colonne est vide (état vide)', () => {
    render(<KanbanColumn statut="resolu" tickets={[]} onSelect={() => {}} />)
    expect(screen.getByText('—')).toBeInTheDocument()
  })

  it('un ticket résolu sans cause ni remède le dit sur sa carte', () => {
    render(<KanbanColumn statut="resolu" onSelect={() => {}}
                         tickets={[{ ...tickets[0], statut: 'resolu', a_renseigner: ['cause', 'remede'] }]} />)
    expect(screen.getByText('Cause et remède à renseigner avant clôture')).toBeInTheDocument()
  })

  it('appelle onSelect avec le ticket cliqué', async () => {
    const onSelect = vi.fn()
    render(<KanbanColumn statut="nouveau" tickets={tickets} onSelect={onSelect} />)
    await userEvent.click(screen.getByText('SAV-001'))
    expect(onSelect).toHaveBeenCalledWith(tickets[0])
  })
})

/* ADRG22 (C-ADRG-047) — l'écran n'offre que les gestes que la route accepte :
   écriture du ticket = `sav_gerer` ; réaffectation (« Technicien responsable »,
   « Assigner à … » en masse) = `sav_reassign`. Codes recopiés du registre
   (`apps/roles/permissions_registre.py`, rôles LIVRÉS Technicien / Commercial). */
const TECHNICIEN = ['installation_voir', 'equipement_voir', 'sav_voir', 'sav_gerer', 'sav_repondre_client_externe']
const COMMERCIAL = ['equipement_voir', 'sav_voir', 'ventes_creer']
const T1 = {
  id: 1, reference: 'SAV-1', statut: 'en_cours', type: 'correctif', priorite: 'normale',
  sous_garantie: 'non', sous_garantie_effectif: 'non', couverture: 'a_determiner',
  devis_id_ext: null, facture_id_ext: null, instructions: '', annule: false,
  technicien_responsable: 7, technicien_nom: 'Karim', client_nom: 'ACME',
}
const T2 = { ...T1, id: 2, reference: 'SAV-2', technicien_responsable: 8, technicien_nom: 'Yassine' }

function storeAdrg22(permissions, role = 'normal') {
  return configureStore({
    reducer: {
      tickets: (state = { items: [T1, T2], loading: false, error: null }) => state,
      auth: (state = { role, permissions }) => state,
    },
  })
}

function renderFiche(permissions) {
  return render(<Provider store={storeAdrg22(permissions)}><MemoryRouter>
    <TicketDetail ticket={T1} onClose={() => {}} onSaved={() => {}} />
  </MemoryRouter></Provider>)
}

const comboTechnicien = () => screen.getAllByRole('combobox')
  .find((c) => c.textContent === '— Non assigné —' || c.textContent === 'Karim')

describe("TicketDetail — ADRG22 gestes d'écriture selon les droits de la route", () => {
  it('Technicien (sav_gerer sans sav_reassign) : technicien en lecture, transitions et enregistrement présents', async () => {
    renderFiche(TECHNICIEN)
    await screen.findByText('SAV-1', { exact: false })
    expect(comboTechnicien()).toBeDisabled()
    expect(screen.getAllByRole('combobox').find((c) => c.textContent === 'En cours')).not.toBeDisabled()
    expect(screen.getByRole('button', { name: 'Mettre à jour' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Annuler le ticket/ })).toBeInTheDocument()
  }, 60000)

  it("Commercial (sav_voir sans sav_gerer) : aucun geste d'écriture du ticket", async () => {
    renderFiche(COMMERCIAL)
    await screen.findByText('SAV-1', { exact: false })
    for (const nom of [/^Enregistrer$/, /Annuler le ticket/, /^Noter$/, /Ajouter la pièce/,
      /Retirer une pièce/, /Ajouter une intervention/, /Planifier une intervention/,
      /Créer un devis/, /^Facturer$/, /Mettre en attente/]) {
      expect(screen.queryByRole('button', { name: nom })).toBeNull()
    }
    expect(screen.getAllByRole('combobox').find((c) => c.textContent === 'En cours')).toBeDisabled()
    expect(comboTechnicien()).toBeDisabled()
  }, 60000)

  /* ADRG115 — pièces, pièces unifiées, compatibles, checklist et prêts sont
     des routes `sav_gerer` (même en GET) ; les interventions exigent la
     lecture des chantiers : aucun 403 à l'ouverture pour le Commercial. */
  const LECTURES = () => [savApi.getTicketPieces, savApi.getTicketPiecesUnifiees, savApi.getPiecesCompatibles,
    savApi.getTicketChecklist, savApi.getPretsEquipement, installationsApi.getInterventions]
  // Le mock partagé n'a pas `getPiecesCompatibles` : on le pose par test et on le retire après.
  let compatiblesAvant
  beforeEach(() => {
    compatiblesAvant = savApi.getPiecesCompatibles
    savApi.getPiecesCompatibles = vi.fn(() => Promise.resolve({ data: { results: [] } }))
  })
  afterEach(() => { savApi.getPiecesCompatibles = compatiblesAvant })
  it("Commercial : aucune lecture réservée à sav_gerer ni aux chantiers à l'ouverture", async () => {
    vi.clearAllMocks()
    renderFiche(COMMERCIAL)
    await screen.findByText('SAV-1', { exact: false })
    await waitFor(() => expect(savApi.getTicketHistorique).toHaveBeenCalled())
    for (const lecture of LECTURES()) expect(lecture).not.toHaveBeenCalled()
  }, 60000)

  it('Technicien : pièces, checklist, prêts et interventions lus', async () => {
    vi.clearAllMocks()
    renderFiche(TECHNICIEN)
    await screen.findByText('SAV-1', { exact: false })
    for (const lecture of LECTURES()) await waitFor(() => expect(lecture).toHaveBeenCalled())
  }, 60000)
})

// Coche les deux tickets et rend la barre d'actions groupées.
async function barreDeLot(permissions, role) {
  const user = userEvent.setup()
  render(<ThemeProvider><Provider store={storeAdrg22(permissions, role)}><MemoryRouter>
    <TicketsPage />
  </MemoryRouter></Provider></ThemeProvider>)
  const cases = await screen.findAllByRole('checkbox', { name: /^Sélectionner la ligne/ })
  await user.click(cases[0])
  await user.click(cases[1])
  const barre = await screen.findByRole('region', { name: /ligne\(s\) sélectionnée\(s\)/ })
  return { user, barre }
}
async function boiteDeLot(permissions, role, action = 'Affecter et dater') {
  const { user, barre } = await barreDeLot(permissions, role)
  await user.click(within(barre).getByRole('button', { name: action }))
  return { user, boite: await screen.findByRole('dialog') }
}
async function techniciensProposes(user, boite) {
  await user.click(within(boite).getByRole('combobox', { name: 'Technicien' }))
  return (await screen.findAllByRole('option')).map((o) => o.textContent)
}

describe('TicketsPage — ADRG22 affectation en masse', () => {
  it('responsable (palier) : le technicien se choisit', async () => {
    const { user, boite } = await boiteDeLot([], 'responsable')
    expect(await techniciensProposes(user, boite)).toContain('Karim')
  }, 60000)

  it('sans sav_reassign : la date seule, aucun technicien à choisir', async () => {
    const { boite } = await boiteDeLot(TECHNICIEN, 'normal', 'Date de tournée')
    expect(within(boite).queryByRole('combobox', { name: 'Technicien' })).toBeNull()
    expect(within(boite).getByLabelText('Date de tournée')).toBeInTheDocument()
  }, 60000)
})

/* XS-S11 — le lot propose tous les techniciens actifs et une date de tournée ;
   les échecs sont nommés par référence. */
describe('TicketsPage — XS-S11 affecter et dater en lot', () => {
  const UTILISATEURS = [
    { id: 9, username: 'Amine', is_active: true },
    { id: 7, username: 'Karim', is_active: true },
    { id: 5, username: 'Ancien', is_active: false },
    // `GET /users/` rend aussi les comptes de portail : jamais techniciens.
    { id: 11, username: 'ClientPortail', is_active: true, portee: 'client' },
  ]
  beforeEach(() => {
    api.get.mockImplementation((url) => Promise.resolve({ data: url === '/users/' ? UTILISATEURS : [] }))
    savApi.actionsGroupeesTickets = vi.fn(() => Promise.resolve({ data: { traites: [1, 2], echecs: [] } }))
  })
  afterEach(() => {
    api.get.mockImplementation(() => Promise.resolve({ data: [] }))
    delete savApi.actionsGroupeesTickets
    vi.restoreAllMocks()
  })

  it('tous les techniciens actifs, une date, une seule confirmation', async () => {
    const { user, boite } = await boiteDeLot([], 'admin')
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/users/', expect.anything()))
    expect(await techniciensProposes(user, boite)).toEqual(['Ne pas changer', 'Amine', 'Karim'])
    await user.click(screen.getByRole('option', { name: 'Amine' }))
    fireEvent.change(within(boite).getByLabelText('Date de tournée'), { target: { value: '2027-01-05' } })
    await user.click(within(boite).getByRole('button', { name: 'Appliquer' }))
    await waitFor(() => expect(savApi.actionsGroupeesTickets).toHaveBeenCalledTimes(2))
    expect(savApi.actionsGroupeesTickets).toHaveBeenCalledWith(['1', '2'], 'technicien', { technicien: '9' })
    expect(savApi.actionsGroupeesTickets).toHaveBeenCalledWith(['1', '2'], 'date_tournee', { date_tournee: '2027-01-05' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  }, 60000)

  it('« Retirer la date » envoie null', async () => {
    const { user, boite } = await boiteDeLot([], 'admin')
    await user.click(within(boite).getByRole('checkbox', { name: 'Retirer la date de tournée' }))
    await user.click(within(boite).getByRole('button', { name: 'Appliquer' }))
    await waitFor(() => expect(savApi.actionsGroupeesTickets)
      .toHaveBeenCalledWith(['1', '2'], 'date_tournee', { date_tournee: null }))
    expect(savApi.actionsGroupeesTickets).toHaveBeenCalledTimes(1)
  }, 60000)

  it('un échec est nommé par la référence du ticket', async () => {
    const erreur = vi.spyOn(toast, 'error')
    savApi.actionsGroupeesTickets = vi.fn(() => Promise.resolve({
      data: { traites: [1], echecs: [{ id: 2, raison: 'Ticket clôturé.' }] } }))
    const { user, boite } = await boiteDeLot([], 'admin')
    fireEvent.change(within(boite).getByLabelText('Date de tournée'), { target: { value: '2027-01-05' } })
    await user.click(within(boite).getByRole('button', { name: 'Appliquer' }))
    await waitFor(() => expect(erreur).toHaveBeenCalled())
    expect(erreur.mock.calls[0][0]).toBe('1 ticket(s) sur 2 non mis à jour : SAV-2.')
    expect(erreur.mock.calls[0][1].description).toBe('SAV-2 : Ticket clôturé.')
  }, 60000)

  it('sans droit de lister les comptes : les techniciens des tickets chargés', async () => {
    api.get.mockClear()
    const { user, boite } = await boiteDeLot([], 'responsable')
    expect(await techniciensProposes(user, boite)).toEqual(['Ne pas changer', 'Karim', 'Yassine'])
    expect(api.get).not.toHaveBeenCalledWith('/users/', expect.anything())
  }, 60000)
})

/* AERR27 — J/K/Entrée/Échap de l'écran se taisent quand une boîte est posée
   par-dessus ou qu'une liste déroulante est ouverte. */
describe('TicketsPage — AERR27 raccourcis clavier gardés', () => {
  async function ouvrirFiche() {
    mockMatchMedia(true)
    render(<ThemeProvider><Provider store={storeAdrg22([], 'admin')}><MemoryRouter>
      <TicketsPage />
    </MemoryRouter></Provider></ThemeProvider>)
    await screen.findAllByText('SAV-1', { exact: false })
    fireEvent.keyDown(document.body, { key: 'j' })
    await waitFor(() => expect(document.querySelector('aside')?.getAttribute('aria-label')).toMatch(/SAV-1/))
  }

  it("Échap sur la boîte d'annulation : la fiche reste ouverte", async () => {
    await ouvrirFiche()
    fireEvent.click(screen.getByRole('button', { name: /Annuler le ticket/ }))
    const boite = await screen.findByRole('alertdialog')
    fireEvent.keyDown(boite, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(document.querySelector('aside')?.getAttribute('aria-label')).toMatch(/SAV-1/)
  }, 60000)

  it('AERR170 — Entrée sur un bouton focalisé : aucun ticket ouvert', async () => {
    mockMatchMedia(true)
    render(<ThemeProvider><Provider store={storeAdrg22([], 'admin')}><MemoryRouter>
      <TicketsPage />
    </MemoryRouter></Provider></ThemeProvider>)
    await screen.findAllByText('SAV-1', { exact: false })
    const bouton = screen.getAllByRole('button')[0]
    bouton.focus()
    fireEvent.keyDown(bouton, { key: 'Enter' })
    expect(document.querySelector('aside')).toBeNull()
  }, 60000)

  it('AERR170 — J sous Annuler ce ticket ? : même ticket', async () => {
    await ouvrirFiche()
    fireEvent.click(screen.getByRole('button', { name: /Annuler le ticket/ }))
    const boite = await screen.findByRole('alertdialog')
    fireEvent.keyDown(boite, { key: 'j' })
    expect(document.querySelector('aside')?.getAttribute('aria-label')).toMatch(/SAV-1/)
  }, 60000)

  it('k dans une listbox ouverte : sélection inchangée', async () => {
    await ouvrirFiche()
    fireEvent.keyDown(document.body, { key: 'j' })
    await waitFor(() => expect(document.querySelector('aside')?.getAttribute('aria-label')).toMatch(/SAV-2/))
    // Liste déroulante ouverte (contenu Radix porté dans <body>).
    const liste = document.createElement('div')
    liste.setAttribute('role', 'listbox')
    liste.tabIndex = 0
    document.body.appendChild(liste)
    fireEvent.keyDown(liste, { key: 'k' })
    expect(document.querySelector('aside')?.getAttribute('aria-label')).toMatch(/SAV-2/)
    liste.remove()
  }, 60000)
})

/* AERR32 — une relecture ratée (store `error`) garde les lignes déjà chargées
   et offre « Réessayer » ; l'écran d'erreur seul n'existe que sans ticket. */
describe('TicketsPage — AERR32 liste gardée pendant/après une relecture', () => {
  function rendre(etat) {
    const store = configureStore({
      reducer: {
        tickets: (state = etat) => state,
        auth: (state = { role: 'admin', permissions: [] }) => state,
      },
    })
    render(<ThemeProvider><Provider store={store}><MemoryRouter>
      <TicketsPage />
    </MemoryRouter></Provider></ThemeProvider>)
  }

  it('store error avec 2 tickets chargés : lignes visibles + Réessayer', async () => {
    rendre({ items: [T1, T2], loading: false, error: 'Erreur réseau' })
    expect(await screen.findAllByText('SAV-1', { exact: false })).not.toHaveLength(0)
    expect(screen.getAllByText('SAV-2', { exact: false })).not.toHaveLength(0)
    expect(screen.getByText(/Liste pas à jour/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Réessayer/ })).toBeInTheDocument()
  }, 60000)

  it('relecture en cours avec tickets chargés : pas de squelette, lignes visibles', async () => {
    rendre({ items: [T1, T2], loading: true, error: null })
    expect(await screen.findAllByText('SAV-1', { exact: false })).not.toHaveLength(0)
  }, 60000)
})

/* P49-03 — un refus de droit (403, sans `sav_voir`) n'est pas une panne. */
describe('TicketsPage — tickets réservés au SAV (P49-03)', () => {
  function rendre(tickets, permissions) {
    const store = configureStore({ reducer: {
      tickets: (state = tickets) => state, auth: (state = { role: 'normal', permissions }) => state } })
    render(<ThemeProvider><Provider store={store}><MemoryRouter><TicketsPage /></MemoryRouter></Provider></ThemeProvider>)
  }
  const REFUS = { items: [], loading: false, error: { detail: 'Accès réservé aux rôles du module.' }, refuse: true }

  it('sans sav_voir : la phrase, ni « Réessayer » ni « 0 ticket »', async () => {
    rendre(REFUS, ['crm_voir', 'ventes_voir'])
    expect(await screen.findByText('Tickets SAV : réservés au SAV.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Réessayer/ })).toBeNull()
    expect(screen.queryByText(/0 ticket/)).toBeNull()
    expect(screen.queryByText(/Chargement impossible/)).toBeNull()
  }, 60000)

  it('une vraie panne garde « Réessayer »', async () => {
    rendre({ ...REFUS, error: 'Erreur réseau', refuse: false }, ['crm_voir'])
    expect(await screen.findByRole('button', { name: /Réessayer/ })).toBeInTheDocument()
    expect(screen.queryByText(/réservés au SAV/)).toBeNull()
  }, 60000)

  it('le store distingue le 403 de la panne', async () => {
    const { default: reducer } = await vi.importActual('../../features/sav/store/ticketsSlice')
    const apres = (statut) => reducer(undefined, {
      type: 'tickets/fetchAll/rejected', payload: { detail: 'x' }, meta: { statut } }).refuse
    expect([apres(403), apres(500), apres(undefined)]).toEqual([true, false, false])
  })
})

/* T4-U2-016 — liste vide : avec le droit d'ouvrir un ticket, le chemin est un lien vers les chantiers ; sans, l'écran
   dit QUI peut (jamais un renvoi vers la fiche du chantier qui renvoie ici). */
describe('TicketsPage — liste vide, qui peut ouvrir un ticket (T4-U2-016)', () => {
  function rendreVide(auth) {
    const store = configureStore({
      reducer: { tickets: (state = { items: [], loading: false, error: null }) => state, auth: (state = auth) => state },
    })
    render(<ThemeProvider><Provider store={store}><MemoryRouter>
      <TicketsPage />
    </MemoryRouter></Provider></ThemeProvider>)
  }

  it('Commercial (sans sav_gerer) : « réservé » + qui, aucun renvoi vers le chantier', async () => {
    rendreVide({ role: 'normal', permissions: ['sav_voir', 'installation_voir'] })
    expect(await screen.findByText(/Ouvrir un ticket SAV est réservé/)).toBeInTheDocument()
    expect(screen.queryByText(/Ouvrez-en un depuis la fiche d.un chantier/)).toBeNull()
  }, 60000)

  it('avec sav_gerer : un lien vers les chantiers, là où le ticket s’ouvre', async () => {
    rendreVide({ role: 'normal', permissions: ['sav_voir', 'sav_gerer', 'installation_voir'] })
    const lien = await screen.findByRole('link', { name: /Choisir le chantier/ })
    expect(lien.getAttribute('href')).toBe('/chantiers')
  }, 60000)

  // T4-V2-025 — liste NON vide : aucun bouton de création, même pour un Directeur/Administrateur.
  it('liste non vide : « Nouveau ticket » avec sav_gerer (ouvre la fenêtre de création), absent sans', async () => {
    const monter = (permissions) => {
      const store = configureStore({ reducer: {
        tickets: (state = { items: [T1], loading: false, error: null }) => state,
        auth: (state = { role: 'normal', permissions }) => state } })
      return render(<ThemeProvider><Provider store={store}><MemoryRouter><TicketsPage /></MemoryRouter></Provider></ThemeProvider>)
    }
    const { unmount } = monter(['sav_voir', 'sav_gerer'])
    fireEvent.click(await screen.findByRole('button', { name: /Nouveau ticket/ }))
    expect(await screen.findByRole('dialog', { name: 'Nouveau ticket' })).toBeInTheDocument()
    unmount()
    monter(['sav_voir'])
    await screen.findAllByText('SAV-1', { exact: false })
    expect(screen.queryByRole('button', { name: /Nouveau ticket/ })).toBeNull()
  }, 60000)
})

/* XS-S1 / XS-F16 — la fenêtre « Nouveau ticket » : tout se remplit en une fois,
   les tickets déjà ouverts du client s'affichent, le ticket créé s'ouvre. */
describe('TicketsPage — XS-S1 fenêtre « Nouveau ticket »', () => {
  const OUVERT = {
    id: 31, reference: 'SAV-31', statut: 'en_cours', client: 7, equipement: 5,
    date_ouverture: '2026-12-29', description: 'Onduleur éteint, code F24',
  }
  const CREE = { ...OUVERT, id: 99, reference: 'SAV-99', statut: 'nouveau', description: 'Batterie bloquée' }

  beforeEach(() => {
    savApi.getTickets = vi.fn(({ client }) => Promise.resolve({ data: client === 7 ? [OUVERT] : [] }))
    savApi.createTicket = vi.fn(() => Promise.resolve({ data: CREE }))
    savApi.getEquipements = vi.fn(() => Promise.resolve({
      data: [{ id: 5, produit_nom: 'Onduleur 12 kW', numero_serie: 'SN-4471' }] }))
    installationsApi.getInstallations = vi.fn(() => Promise.resolve({ data: [
      { id: 3, client: 7, reference: 'CH-3', site_ville: 'Bouskoura' },
      { id: 4, client: 8, reference: 'CH-4' }] }))
    api.get.mockClear()
    api.get.mockImplementation((url) => Promise.resolve({
      data: url === '/users/' ? [{ id: 12, username: 'Hamza' },
        { id: 13, username: 'compte_client', portee: 'portail_client' },
        { id: 14, username: 'parti', is_active: false }] : [] }))
  })

  async function ouvrir(permissions = [], role = 'admin') {
    mockMatchMedia(true)
    const user = userEvent.setup()
    render(<ThemeProvider><Provider store={storeAdrg22(permissions, role)}><MemoryRouter>
      <TicketsPage />
    </MemoryRouter></Provider></ThemeProvider>)
    await user.click(await screen.findByRole('button', { name: /Nouveau ticket/ }))
    const fenetre = await screen.findByRole('dialog', { name: 'Nouveau ticket' })
    return { user, fenetre, f: within(fenetre) }
  }
  const choisirClient = async (user, f, nom) => {
    await user.click(f.getByRole('combobox', { name: /Client/ }))
    await user.click(await screen.findByRole('option', { name: nom }))
  }

  // D1 — après la création, le brouillon WhatsApp se propose, jamais tout seul.
  async function creer(reponse) {
    savApi.getMessageClient = vi.fn(() => Promise.resolve({ data: reponse }))
    savApi.traceMessageClient = vi.fn(() => Promise.resolve({ data: { trace: true } }))
    const { user, f } = await ouvrir()
    await choisirClient(user, f, 'Client Sept')
    await user.type(f.getByLabelText(/Description/), 'Panne')
    await user.click(f.getByRole('button', { name: 'Créer et ouvrir le ticket' }))
    await waitFor(() => expect(savApi.getMessageClient).toHaveBeenCalledWith(99, { cas: 'recue' }))
    return user
  }
  const PRET = { texte: 'Bonjour, demande SAV-99 reçue.', lien_wa: 'https://wa.me/212600000000?text=x' }

  it('D1 — le message prêt se lit ; le clic ouvre WhatsApp et note la trace', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    const user = await creer(PRET)
    const boite = await screen.findByRole('dialog', { name: 'Message « demande reçue » prêt' })
    expect(boite).toHaveTextContent(PRET.texte)
    expect(open).not.toHaveBeenCalled()
    await user.click(within(boite).getByRole('button', { name: 'Envoyer sur WhatsApp' }))
    expect(open).toHaveBeenCalledWith(PRET.lien_wa, '_blank', 'noopener')
    expect(savApi.traceMessageClient).toHaveBeenCalledWith(99, { cas: 'recue', texte: PRET.texte })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Message/ })).toBeNull())
    open.mockRestore()
  }, 60000)

  it('D1 — « Ne pas envoyer » : rien ne s’ouvre, aucune trace', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    const user = await creer(PRET)
    await user.click(await screen.findByRole('button', { name: 'Ne pas envoyer' }))
    expect(screen.queryByRole('dialog', { name: /Message/ })).toBeNull()
    expect(open).not.toHaveBeenCalled()
    expect(savApi.traceMessageClient).not.toHaveBeenCalled()
    open.mockRestore()
  }, 60000)

  it('D1 — texte vide dans les réglages : aucun message ne s’affiche', async () => {
    await creer({ code: 'texte_vide', raison: 'Aucun texte réglé.' })
    await waitFor(() => expect(document.querySelector('aside')?.getAttribute('aria-label')).toMatch(/SAV-99/))
    expect(screen.queryByRole('dialog', { name: /Message/ })).toBeNull()
    expect(screen.queryByText('Aucun texte réglé.')).toBeNull()
  }, 60000)

  it('ticket complet : une seule fenêtre, le bon envoi, le ticket créé s’ouvre', async () => {
    const { user, f } = await ouvrir()
    expect(f.getByRole('combobox', { name: /Client/ })).toHaveFocus()
    await choisirClient(user, f, 'Client Sept')
    await waitFor(() => expect(f.getByLabelText(/Description/)).toHaveFocus())
    await user.keyboard('Batterie bloquée')
    const priorites = within(f.getByRole('group', { name: /Priorité/ }))
    for (const b of priorites.getAllByRole('button')) expect(b).toHaveAttribute('aria-pressed', 'false')
    await user.click(priorites.getByRole('button', { name: 'Haute' }))
    const chantiers = within(await f.findByRole('group', { name: /Chantier/ }))
    expect(chantiers.queryByRole('button', { name: /CH-4/ })).toBeNull()
    await user.click(chantiers.getByRole('button', { name: /CH-3/ }))
    await user.click(within(await f.findByRole('group', { name: /Équipement/ }))
      .getByRole('button', { name: /Onduleur 12 kW/ }))
    // Ni compte de portail, ni compte fermé : seul Hamza peut être choisi.
    const techniciens = within(await f.findByRole('group', { name: /Technicien/ }))
    expect(techniciens.getAllByRole('button').map((b) => b.textContent)).toEqual(['Hamza'])
    await user.click(techniciens.getByRole('button', { name: 'Hamza' }))
    await user.click(f.getByRole('button', { name: 'Créer et ouvrir le ticket' }))
    expect(savApi.createTicket).toHaveBeenCalledWith({
      client: 7, type: 'correctif', description: 'Batterie bloquée', priorite: 'haute',
      installation: 3, equipement: 5, technicien_responsable: 12,
    })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Nouveau ticket' })).toBeNull())
    await waitFor(() => expect(document.querySelector('aside')?.getAttribute('aria-label')).toMatch(/SAV-99/))
  }, 60000)

  it('XS-F16 — client choisi : son ticket ouvert en une ligne avec un lien, rien de bloqué', async () => {
    const { user, f } = await ouvrir()
    await choisirClient(user, f, 'Client Sept')
    const deja = await f.findByRole('region', { name: /Déjà ouvert/ })
    expect(within(deja).getAllByRole('listitem')).toHaveLength(1)
    expect(deja).toHaveTextContent('29/12/2026')
    expect(deja).toHaveTextContent('En cours')
    expect(deja).toHaveTextContent('Onduleur éteint, code F24')
    const lien = within(deja).getByRole('link', { name: /SAV-31/ })
    expect(lien).toHaveAttribute('href', '/sav?id=31')
    expect(f.getByRole('button', { name: 'Créer et ouvrir le ticket' })).toBeEnabled()
    await user.click(lien)
    await waitFor(() => expect(document.querySelector('aside')?.getAttribute('aria-label')).toMatch(/SAV-31/))
    expect(savApi.createTicket).not.toHaveBeenCalled()
  }, 60000)

  it('changer de client vide le chantier et l’équipement', async () => {
    const { user, f } = await ouvrir()
    await choisirClient(user, f, 'Client Sept')
    await user.click(await f.findByRole('button', { name: /CH-3/ }))
    await user.click(await f.findByRole('button', { name: /Onduleur 12 kW/ }))
    await choisirClient(user, f, 'Client Huit')
    expect(await f.findByRole('button', { name: /CH-4/ })).toHaveAttribute('aria-pressed', 'false')
    expect(f.queryByRole('group', { name: /Équipement/ })).toBeNull()
    await user.type(f.getByLabelText(/Description/), 'Panne')
    await user.click(f.getByRole('button', { name: 'Créer et ouvrir le ticket' }))
    expect(savApi.createTicket).toHaveBeenCalledWith({ client: 8, type: 'correctif', description: 'Panne' })
  }, 60000)

  it('sans droit de lire chantiers et utilisateurs : champs absents, aucune lecture', async () => {
    const { user, f } = await ouvrir(['sav_voir', 'sav_gerer', 'sav_reassign'], 'normal')
    await choisirClient(user, f, 'Client Sept')
    await f.findByRole('region', { name: /Déjà ouvert/ })
    expect(f.queryByRole('group', { name: /Chantier/ })).toBeNull()
    expect(f.queryByRole('group', { name: /Technicien/ })).toBeNull()
    expect(installationsApi.getInstallations).not.toHaveBeenCalled()
    expect(api.get.mock.calls.filter(([url]) => url === '/users/')).toHaveLength(0)
    expect(f.queryByRole('alert')).toBeNull()
  }, 60000)

  it('un échec garde toute la saisie ; la lecture des tickets en panne ne gêne pas', async () => {
    savApi.getTickets = vi.fn(() => Promise.reject(new Error('panne')))
    savApi.createTicket = vi.fn(() => Promise.reject({ response: { status: 500, data: {} } }))
    const { user, f } = await ouvrir()
    await choisirClient(user, f, 'Client Sept')
    await user.type(f.getByLabelText(/Description/), 'Panne')
    await user.click(f.getByRole('button', { name: 'Haute' }))
    await user.click(f.getByRole('button', { name: 'Créer et ouvrir le ticket' }))
    expect(await f.findByRole('alert')).toBeInTheDocument()
    expect(f.getByLabelText(/Description/)).toHaveValue('Panne')
    expect(f.getByRole('button', { name: 'Haute' })).toHaveAttribute('aria-pressed', 'true')
    expect(f.getByRole('combobox', { name: /Client/ })).toHaveTextContent('Client Sept')
  }, 60000)
})

/* AERR82 — retirer une pièce (déjà sortie du stock) d'un ticket passe par une
   confirmation qui nomme la pièce et sa quantité. */
describe('TicketDetail — AERR82 retrait de pièce confirmé', () => {
  it('Retirer puis Annuler : aucun retrait ; Retirer confirmé : un appel', async () => {
    savApi.getTicketPieces.mockResolvedValue({
      data: [{ id: 31, produit_nom: 'Fusible 15 A', quantite: 2, stock_decremente: true }],
    })
    savApi.removeTicketPiece = vi.fn(() => Promise.resolve({ data: {} }))
    render(<Provider store={storeAdrg22([], 'admin')}><MemoryRouter><ConfirmProvider>
      <TicketDetail ticket={T1} onClose={() => {}} onSaved={() => {}} />
    </ConfirmProvider></MemoryRouter></Provider>)
    const ligne = (await screen.findByText(/Fusible 15 A/)).closest('li')
    fireEvent.click(within(ligne).getByRole('button', { name: /Retirer/ }))
    const boite = await screen.findByRole('alertdialog')
    expect(boite.textContent).toContain('Fusible 15 A × 2')
    fireEvent.click(within(boite).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(savApi.removeTicketPiece).not.toHaveBeenCalled()

    // CAD177 — le verrou anti-double-clic du Button tombe après 400 ms sans
    // rendu du bouton (Annuler ne le re-rend pas).
    await new Promise((r) => setTimeout(r, 450))
    fireEvent.click(within(ligne).getByRole('button', { name: /Retirer/ }))
    const boite2 = await screen.findByRole('alertdialog')
    fireEvent.click(within(boite2).getByRole('button', { name: 'Retirer' }))
    await waitFor(() => expect(savApi.removeTicketPiece).toHaveBeenCalledWith(1, 31))
    savApi.getTicketPieces.mockReset()
    savApi.getTicketPieces.mockImplementation(() => Promise.resolve({ data: [] }))
  }, 60000)
})

/* ACNC26 — « Retirer » d'une pièce est désactivé pendant l'envoi (un double
   clic ne lance jamais deux retraits de la même pièce). */
describe('TicketDetail — ACNC26 retrait de pièce non doublé', () => {
  it('« Retirer » désactivé pendant l’envoi', async () => {
    savApi.getTicketPieces.mockResolvedValue({
      data: [{ id: 31, produit_nom: 'Fusible 15 A', quantite: 2, stock_decremente: true }],
    })
    let finir
    savApi.removeTicketPiece = vi.fn(() => new Promise((ok) => { finir = ok }))
    render(<Provider store={storeAdrg22([], 'admin')}><MemoryRouter><ConfirmProvider>
      <TicketDetail ticket={T1} onClose={() => {}} onSaved={() => {}} />
    </ConfirmProvider></MemoryRouter></Provider>)
    const ligne = (await screen.findByText(/Fusible 15 A/)).closest('li')
    fireEvent.click(within(ligne).getByRole('button', { name: /Retirer/ }))
    const boite = await screen.findByRole('alertdialog')
    fireEvent.click(within(boite).getByRole('button', { name: 'Retirer' }))
    await waitFor(() => expect(savApi.removeTicketPiece).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(within(ligne).getByRole('button', { name: /Retirer/ })).toBeDisabled())
    finir({ data: {} })
    savApi.getTicketPieces.mockReset()
    savApi.getTicketPieces.mockImplementation(() => Promise.resolve({ data: [] }))
  }, 60000)
})

/* Liste des tickets montée à une adresse donnée ; `adresse()` rend la
   recherche courante de l'URL (vues et filtres y vivent). */
function SondeAdresse() {
  return <output data-testid="adresse">{useLocation().search}</output>
}
const adresse = () => screen.getByTestId('adresse').textContent
function rendreListe(url = '/sav', role = 'admin') {
  mockMatchMedia(true)
  return render(<ThemeProvider><Provider store={storeAdrg22([], role)}>
    <MemoryRouter initialEntries={[url]}><TicketsPage /><SondeAdresse /></MemoryRouter>
  </Provider></ThemeProvider>)
}
const visibles = (ref) => screen.queryAllByText(ref, { exact: false }).length > 0

/* XS-S3 — les vues « En retard », « À risque », « Aujourd'hui », « En
   attente » : le serveur seul définit chaque vue et son nombre. */
describe('TicketsPage — XS-S3 vues en un clic', () => {
  const vues = () => screen.getByRole('group', { name: 'Vues des tickets' })
  const vueBouton = (nom) => within(vues()).getByRole('button', { name: nom })

  beforeEach(() => {
    savApi.getCompteursVuesTickets = vi.fn(() => Promise.resolve({
      data: { en_retard: 3, a_risque: 0, aujourdhui: 1, action_requise: 2, en_attente: 12 } }))
    savApi.getTickets = vi.fn(() => Promise.resolve({ data: [T2] }))
  })
  afterEach(() => { delete savApi.getCompteursVuesTickets; delete savApi.getTickets })

  it('chaque vue porte le nombre du serveur, « Tous » sans nombre', async () => {
    rendreListe()
    await waitFor(() => expect(vueBouton(/En retard/)).toHaveTextContent('3'))
    expect(vueBouton(/À risque/)).toHaveTextContent('0')
    expect(vueBouton(/Aujourd/)).toHaveTextContent('1')
    expect(vueBouton(/En attente/)).toHaveTextContent('12')
    expect(vueBouton(/Action requise/)).toHaveTextContent('2')
    expect(vueBouton(/^Tous$/)).toHaveAttribute('aria-pressed', 'true')
  }, 60000)

  it('D5 : « Action requise » est une vue du serveur', async () => {
    rendreListe()
    fireEvent.click(vueBouton(/Action requise/))
    expect(adresse()).toBe('?vue=action_requise')
    await waitFor(() => expect(savApi.getTickets)
      .toHaveBeenCalledWith(expect.objectContaining({ vue: 'action_requise' })))
  }, 60000)

  it('D5 : un ticket en attente porte la date de relance dans la liste', async () => {
    savApi.getTickets = vi.fn(() => Promise.resolve({ data: [
      { ...T2, attente_motif: 'piece', attente_retour_le: '2027-01-07' }] }))
    rendreListe('/sav?vue=en_attente')
    expect((await screen.findAllByText('En attente, relance jeudi 7')).length).toBeGreaterThan(0)
  }, 60000)

  it('un clic : la liste est celle du serveur et l’adresse garde la vue', async () => {
    rendreListe()
    fireEvent.click(vueBouton(/En retard/))
    expect(adresse()).toBe('?vue=en_retard')
    await waitFor(() => expect(visibles('SAV-1')).toBe(false))
    await waitFor(() => expect(visibles('SAV-2')).toBe(true))
    expect(savApi.getTickets).toHaveBeenCalledWith(expect.objectContaining({ vue: 'en_retard' }))
    expect(vueBouton(/En retard/)).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(vueBouton(/^Tous$/))
    expect(adresse()).toBe('')
    await waitFor(() => expect(visibles('SAV-1')).toBe(true))
  }, 60000)

  it('nombres indisponibles : la vue reste cliquable, sans nombre inventé', async () => {
    savApi.getCompteursVuesTickets = vi.fn(() => Promise.reject(new Error('500')))
    rendreListe()
    await waitFor(() => expect(savApi.getCompteursVuesTickets).toHaveBeenCalled())
    expect(vues().textContent).not.toMatch(/\d/)
    fireEvent.click(vueBouton(/À risque/))
    expect(adresse()).toBe('?vue=a_risque')
  }, 60000)

  it('la vue compose avec la recherche et garde /sav?id=', async () => {
    savApi.getTickets = vi.fn(() => Promise.resolve({ data: [T1, T2] }))
    rendreListe('/sav?vue=en_retard&id=2')
    await waitFor(() => expect(document.querySelector('aside')?.getAttribute('aria-label')).toMatch(/SAV-2/))
    expect(adresse()).toContain('vue=en_retard')
    expect(adresse()).toContain('id=2')
    fireEvent.change(screen.getByPlaceholderText(/^Rechercher/), { target: { value: 'SAV-2' } })
    await waitFor(() => expect(visibles('SAV-1')).toBe(false))
  }, 60000)

  it('vue en échec : une erreur et « Réessayer », jamais « aucun ticket »', async () => {
    savApi.getTickets = vi.fn(() => Promise.reject(new Error('500')))
    rendreListe('/sav?vue=aujourdhui')
    expect(await screen.findByRole('button', { name: /Réessayer/ })).toBeInTheDocument()
    expect(screen.queryByText(/Aucun ticket/)).toBeNull()
  }, 60000)

  it('vue vide : le dit et ramène à tous les tickets', async () => {
    savApi.getTickets = vi.fn(() => Promise.resolve({ data: [] }))
    rendreListe('/sav?vue=en_attente')
    fireEvent.click(await screen.findByRole('button', { name: 'Voir tous les tickets' }))
    expect(adresse()).toBe('')
  }, 60000)
})

/* XS-S8 — filtres actifs visibles en étiquettes, gardés dans l'adresse. */
describe('TicketsPage — XS-S8 filtres actifs', () => {
  const actifs = () => screen.getByRole('group', { name: 'Filtres actifs' })
  const saisir = (valeur) => fireEvent.change(
    screen.getByPlaceholderText(/^Rechercher/), { target: { value: valeur } })

  it('un filtre posé va dans l’adresse et devient une étiquette', () => {
    rendreListe()
    expect(screen.queryByRole('group', { name: 'Filtres actifs' })).toBeNull()
    saisir('SAV-2')
    expect(adresse()).toBe('?q=SAV-2')
    expect(actifs()).toHaveTextContent('Recherche : « SAV-2 »')
    fireEvent.click(screen.getByRole('button', { name: /Urgent & sous garantie/ }))
    expect(adresse()).toContain('urgent_garantie=1')
    expect(actifs()).toHaveTextContent('Urgent et sous garantie')
  }, 60000)

  it('au rechargement l’adresse rend les mêmes filtres, qu’on retire un à un', () => {
    rendreListe('/sav?statut=en_cours&priorite=normale&ouvert=tous')
    expect(actifs()).toHaveTextContent('Statut : En cours')
    expect(actifs()).toHaveTextContent('Priorité : Normale')
    expect(actifs()).toHaveTextContent('Clôturés et annulés inclus')
    fireEvent.click(screen.getByRole('button', { name: 'Retirer le filtre Statut : En cours' }))
    expect(adresse()).toBe('?priorite=normale&ouvert=tous')
    expect(actifs()).not.toHaveTextContent('Statut :')
  }, 60000)

  it('« Tout effacer » garde la vue et la fiche ouverte', async () => {
    savApi.getTickets = vi.fn(() => Promise.resolve({ data: [T1, T2] }))
    rendreListe('/sav?vue=a_risque&id=1&q=SAV&technicien=Karim')
    fireEvent.click(within(actifs()).getByRole('button', { name: 'Tout effacer' }))
    expect(adresse()).toBe('?vue=a_risque&id=1')
    delete savApi.getTickets
  }, 60000)

  it('liste vide à cause d’un filtre : le dit et propose « Tout effacer »', () => {
    rendreListe('/sav?q=introuvable')
    expect(screen.getByText('Aucun ticket ne correspond aux filtres.')).toBeInTheDocument()
    const boutons = screen.getAllByRole('button', { name: 'Tout effacer' })
    fireEvent.click(boutons[boutons.length - 1])
    expect(adresse()).toBe('')
    expect(visibles('SAV-1')).toBe(true)
  }, 60000)

  it('ouvrir puis fermer la fiche : les mêmes filtres', async () => {
    rendreListe('/sav?priorite=normale')
    fireEvent.keyDown(document.body, { key: 'j' })
    await waitFor(() => expect(document.querySelector('aside')?.getAttribute('aria-label')).toMatch(/SAV-1/))
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitFor(() => expect(document.querySelector('aside')).toBeNull())
    expect(adresse()).toBe('?priorite=normale')
  }, 60000)
})

describe('TicketsPage — XS-B1/B3 lisibilité de la liste', () => {
  it('un ticket annulé est marqué en gris, jamais en rouge', () => {
    render(<KanbanColumn statut="nouveau" onSelect={() => {}}
      tickets={[{ id: 3, reference: 'SAV-3', statut: 'nouveau', priorite: 'urgente', annule: true }]} />)
    expect(screen.getByText('Annulé').className).not.toMatch(/destructive/)
  })

  it('en-tête de colonne Kanban : icône et jetons, aucune couleur posée à la main', () => {
    const { container } = render(<KanbanColumn statut="en_cours" tickets={[]} onSelect={() => {}} />)
    expect(container.querySelector('[style]')).toBeNull()
    expect(container.querySelector('svg')).not.toBeNull()
  })

  it('comptes par statut avec icône ; chiffres de même largeur ; « Délai » en français', async () => {
    rendreListe()
    expect(await screen.findByRole('columnheader', { name: /Délai/ })).toBeInTheDocument()
    const groupe = screen.getByRole('group', { name: 'Comptes par statut' })
    for (const puce of within(groupe).getAllByRole('button')) {
      expect(puce.querySelector('svg')).not.toBeNull()
    }
    expect(groupe.querySelector('[style]')).toBeNull()
    expect(document.querySelector('.ui-root').className).toMatch(/tabular-nums/)
  }, 60000)
})

describe('TicketsPage — XS-S9 filtres repliés sur téléphone', () => {
  it('un bouton « Filtres » déplie les listes et compte les filtres actifs', async () => {
    rendreListe('/sav?priorite=urgente&type=correctif')
    const bouton = await screen.findByRole('button', { name: 'Filtres (2)' })
    expect(bouton.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(bouton)
    expect(bouton.getAttribute('aria-expanded')).toBe('true')
  }, 60000)
})

/* Densité — une ligne de ticket = une pastille de délai, filtres sur une ligne. */
describe('TicketsPage — densité de la liste', () => {
  const dansNJours = (n) => {
    const d = new Date()
    d.setDate(d.getDate() + n)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  const ouvert = { statut: 'en_cours', priorite: 'normale', annule: false, date_ouverture: '2000-01-01' }

  it('une pastille de délai, la 1ʳᵉ réponse seulement si elle est due, ni âge ni jargon', () => {
    const { container, rerender } = render(<TicketDelai ticket={{ ...ouvert, sla_due_at: dansNJours(-3), sla_breach: true }} />)
    expect(screen.getByText(/En retard de 3 j/)).toBeInTheDocument()
    expect(screen.getByText(/1ʳᵉ réponse à faire/)).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/ouvert depuis|SLA/)
    rerender(<TicketDelai ticket={{ ...ouvert, sla_due_at: dansNJours(2), date_premiere_reponse: 'x' }} />)
    expect(container.textContent.trim()).toBe('À résoudre sous 2 j')
    rerender(<TicketDelai ticket={{ ...ouvert, date_premiere_reponse: 'x' }} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('retard marqué par le serveur sans date à compter : « En retard »', () => {
    render(<TicketDelai ticket={{ ...ouvert, sla_breach: true, date_premiere_reponse: 'x' }} />)
    expect(screen.getByText('En retard')).toBeInTheDocument()
  })

  function rendreAvec(url, tickets, mobile = false) {
    mockMatchMedia(mobile)
    const store = configureStore({ reducer: {
      tickets: (state = { items: tickets, loading: false, error: null }) => state,
      auth: (state = { role: 'admin', permissions: [] }) => state } })
    return render(<ThemeProvider><Provider store={store}>
      <MemoryRouter initialEntries={[url]}><TicketsPage /><SondeAdresse /></MemoryRouter>
    </Provider></ThemeProvider>)
  }

  it('« Type » et « Garantie » masquées par défaut, « Technicien » affiché, âge en infobulle de la référence', async () => {
    rendreAvec('/sav', [{ ...T1, date_ouverture: dansNJours(-4) }])
    expect(await screen.findByRole('columnheader', { name: /Technicien/ })).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: /^Type/ })).toBeNull()
    expect(document.querySelector('[title="Ouvert depuis 4 j"]')).not.toBeNull()
    expect(screen.queryByRole('columnheader', { name: /^Garantie/ })).toBeNull()
  }, 60000)

  it('« Autres filtres » porte le nombre actif et se déplie', async () => {
    rendreAvec('/sav?type=correctif&annule=only&priorite=normale', [T1])
    const bouton = await screen.findByRole('button', { name: 'Autres filtres (2)' })
    expect(bouton.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(bouton)
    expect(bouton.getAttribute('aria-expanded')).toBe('true')
  }, 60000)

  it('choisir « Clôturé » dans « Statut » élargit le périmètre comme la pastille', async () => {
    const user = userEvent.setup()
    rendreAvec('/sav', [T1, { ...T2, statut: 'cloture' }])
    await user.click(await screen.findByRole('combobox', { name: 'Statut' }))
    await user.click(await screen.findByRole('option', { name: TICKET_STATUS_LABELS.cloture }))
    expect(adresse()).toBe('?statut=cloture&ouvert=tous')
    expect(visibles('SAV-2')).toBe(true)
  }, 60000)

  it('téléphone : affichage et export dans « Autres actions »', async () => {
    rendreAvec('/sav', [T1], true)
    expect(screen.queryByText('Calendrier')).toBeNull()
    fireEvent.click(await screen.findByRole('button', { name: 'Autres actions' }))
    expect(await screen.findByText('Calendrier')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Exporter Excel/ })).toBeInTheDocument()
  }, 60000)
})

describe('D18 — en lot : une liste à ouvrir un par un, jamais de rafale', () => {
  const LIGNES = [
    { id: 1, reference: 'SAV-1', date_tournee: '2099-03-04' },
    { id: 2, reference: 'SAV-2', date_tournee: null },
    { id: 3, reference: 'SAV-3', date_tournee: null },
  ]

  it('seuls les tickets réellement changés sont à prévenir', async () => {
    savApi.actionsGroupeesTickets = vi.fn(() => Promise.resolve({
      data: { traites: 2, echecs: [{ id: 3, raison: 'refusé' }] } }))
    const prevenir = vi.fn()
    await appliquerLot([1, 2, 3], LIGNES, [['date_tournee', { date_tournee: '2099-03-06' }]], prevenir)
    expect(prevenir).toHaveBeenCalledWith([
      { id: 1, reference: 'SAV-1', cas: 'rdv_deplace', ancienne: '2099-03-04', nouvelle: '2099-03-06' },
      { id: 2, reference: 'SAV-2', cas: 'rdv_pose', ancienne: null, nouvelle: '2099-03-06' },
    ])
    await appliquerLot([1, 2], LIGNES.slice(0, 2), [['annuler', {}]], prevenir)
    expect(prevenir).toHaveBeenLastCalledWith([
      { id: 1, reference: 'SAV-1', cas: 'rdv_annule', ancienne: '2099-03-04', nouvelle: null },
    ])
  })

  it('la liste s’affiche ; rien ne s’ouvre avant le clic', async () => {
    savApi.getMessageClient = vi.fn((id) => Promise.resolve({
      data: { texte: `Texte ${id}`, lien_wa: 'https://wa.me/212600000000' } }))
    const user = userEvent.setup()
    render(<FileMessages setMessages={() => {}} messages={[
      { id: 1, reference: 'SAV-1', cas: 'rdv_pose', nouvelle: '2099-03-06' },
      { id: 2, reference: 'SAV-2', cas: 'rdv_pose', nouvelle: '2099-03-06' },
    ]} />)
    const liste = await screen.findByRole('dialog', { name: 'Clients à prévenir' })
    expect(within(liste).getAllByRole('listitem')).toHaveLength(2)
    expect(liste).not.toHaveTextContent('Texte 1')
    await user.click(within(liste).getByRole('button', { name: 'Ouvrir SAV-2' }))
    expect(await screen.findByRole('dialog', { name: 'Message « rendez-vous posé » prêt' }))
      .toHaveTextContent('Texte 2')
  })
})
